import { fromProtocols, LINE } from '../shared/davet';
import { DISI, QUARTERS, YAPILIYOR } from '../shared/mahalle';
import { BUILD, Bucket, CLOSE, FIX_ID, MSG_ABSURD, NOTE_STATES, SID, parseNote, type ErrorCode, type NoteState } from '../shared/protocol';
import { ILETI_MAX, ziyaretOku } from '../shared/olcum';
import { adminYolu, yonetim, type Kapilar } from './admin';
import { LOCAL, network, plain, same } from './ag';
import { Defter } from './defter';
import { CityRoom } from './room';
import { Sayac } from './sayac';
import { streetName } from './sokakadi';
import { rude } from './suzgec';

export { CityRoom, Defter, Sayac };

export interface Env {
  /** The room in which the owner and his friends play together. */
  CITY: DurableObjectNamespace<CityRoom>;
  /** Visits. */
  SAYAC: DurableObjectNamespace<Sayac>;
  /** The book for "Burası böyle değil". */
  DEFTER: DurableObjectNamespace<Defter>;
  ASSETS: Fetcher;
  /** Key in the invitation link: whoever has it is a friend. */
  ROOM_CODE: string;
  /** For tools/duzeltmeler.mjs only; without it, or with a short one, that door stays shut. */
  ARAC_ANAHTARI?: string;
  /** The owner's page (admin.ts): Clerk's public key, and who gets in, separated by commas. Without them nobody does. */
  CLERK_PUBLISHABLE_KEY?: string;
  ADMIN_EMAILS?: string;
  /** Requests of one household to /api/, see wrangler.jsonc. */
  LIMIT: RateLimit;
  /** Notes that are kept, for the tests. */
  NOTLAR?: string;
  /** Shorter patience with silent lines, for the tests. */
  SILENT_MS?: string;
  /** Cars go home earlier, for the tests. */
  STALE_MS?: string;
}

// Close to Türkiye, wherever the first one comes from.
const NEAR = { locationHint: 'eeur' } as const;
const city = (env: Env) => env.CITY.get(env.CITY.idFromName('biga'), NEAR);
const sayac = (env: Env) => env.SAYAC.get(env.SAYAC.idFromName('sayac'), NEAR);
/** Its functions for the owner may only be called after a check who asks. */
export const defter = (env: Env) => env.DEFTER.get(env.DEFTER.idFromName('defter'), NEAR);
/** One answer about the numbers serves a whole data centre for this many seconds. */
const NUMBERS_S = 60;

const json = (v: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(v, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

/** Says why over the line itself: a browser does not tell a page why its line was not opened. The room sleeps on. */
function turnAway(code: ErrorCode, invited: boolean): Response {
  const { 0: client, 1: server } = new WebSocketPair();
  server.accept();
  server.send(JSON.stringify({ t: 'err', code }));
  server.close(CLOSE[code], code);
  return new Response(null, { status: 101, webSocket: client, ...(invited ? { headers: { 'Sec-WebSocket-Protocol': LINE } } : {}) });
}

/** Wrong keys per address. Forgotten with the memory of this worker, which is enough to make guessing slow. */
const wrong = new Map<string, Bucket>();
/** Whoever guesses too often is not told that a guess was right. */
function invited(env: Env, key: string, net: string): boolean {
  const now = Date.now();
  if (wrong.get(net)?.empty(now)) return false;
  if (key.length <= 128 && same(plain(env.ROOM_CODE ?? ''), plain(key))) return true;
  if (wrong.size > 500) wrong.clear();
  const b = wrong.get(net) ?? new Bucket(0.1, 8);
  b.take(now);
  wrong.set(net, b);
  return false;
}

async function numbers(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL('/api/sayi', req.url);
  // While developing and in the tests nobody wants to wait.
  const cache = /^(127\.|localhost$)/.test(url.hostname) ? null : (caches as unknown as { default: Cache }).default;
  const known = await cache?.match(url.href);
  if (known) return known;
  const r = json(await sayac(env).sayilar(), 200, { 'Cache-Control': `public, max-age=${NUMBERS_S}` });
  if (cache) ctx.waitUntil(cache.put(url.href, r.clone()));
  return r;
}

/** The body as an object, null if it is too long or nonsense. */
async function read(req: Request): Promise<Record<string, unknown> | null> {
  if (Number(req.headers.get('Content-Length') ?? 0) > MSG_ABSURD) return null;
  const text = await req.text();
  try {
    const m: unknown = text.length <= MSG_ABSURD ? JSON.parse(text) : null;
    return typeof m === 'object' && m !== null && !Array.isArray(m) ? (m as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
/** A note about a place, from anybody. */
async function note(req: Request, env: Env, net: string): Promise<Response> {
  const m = await read(req);
  const d = parseNote(m?.d);
  if (!d || typeof m?.sid !== 'string' || !SID.test(m.sid) || typeof m.b !== 'string' || !BUILD.test(m.b)) return json({ neden: 'bozuk' }, 400);
  if (rude(d.x, true)) return json({ neden: 'soz' }, 400);
  if (d.k === 'sokak' && !(d.ad = streetName(d.ad ?? ''))) return json({ neden: 'ad' }, 400);
  // Names of shops come from the map, not from a keyboard.
  if (rude(d.s, true)) d.s = '';
  const { s, gelen, duzelen } = await defter(env).ekle(d, m.b, m.sid, net);
  return s === 'ok' ? json({ tamam: 1, gelen, duzelen }) : json({ neden: 'cok' }, 429);
}

/** What the owner's page may reach. The types of a stub forget how long a tuple is. */
const owner = (env: Env): Kapilar => ({ defter: defter(env) as unknown as Kapilar['defter'], sayac: sayac(env), kimler: () => city(env).kimler() });
/** What a page tells about a visit (shared/olcum.ts). Browsers always say where such a message comes from. */
async function visit(req: Request, env: Env, net: string): Promise<Response> {
  if (!req.headers.get('Origin') || Number(req.headers.get('Content-Length') ?? 0) > ILETI_MAX * 3) return json({ neden: 'bozuk' }, 400);
  const z = ziyaretOku(await req.text());
  if (!z) return json({ neden: 'bozuk' }, 400);
  return (await sayac(env).ziyaret(net, z)) ? json({ tamam: 1 }) : json({ neden: 'cok' }, 429);
}

/** For tools/duzeltmeler.mjs on the owner's computer: the notes, and marking them as done after a release. */
async function tool(req: Request, env: Env): Promise<Response> {
  const key = /^Bearer (\S{32,200})$/.exec(req.headers.get('Authorization') ?? '')?.[1];
  if (!key || !same(env.ARAC_ANAHTARI, key)) return json({ neden: 'yasak' }, 403);
  if (req.method === 'GET') {
    // ?grup=1: by quarter and card, as on /admin; ?durum=yeni for one state only. Without it the plain list, as always.
    const q = new URL(req.url).searchParams;
    const durum = NOTE_STATES.find((h) => h === q.get('durum'));
    if (q.get('grup') !== '1') return json(await defter(env).liste({ adet: Infinity, ...(durum ? { durum } : {}) }));
    return json(await defter(env).gruplu({ adet: Infinity, acik: [...QUARTERS.map(([name]) => name), ...YAPILIYOR.map((y) => y.ad), DISI], ...(durum ? { durum } : {}) }));
  }
  const m = (await req.json().catch(() => null)) as { ids?: unknown; h?: unknown } | null;
  if (!Array.isArray(m?.ids) || !m.ids.every((i) => typeof i === 'string' && FIX_ID.test(i)) || !NOTE_STATES.includes(m.h as NoteState)) return json({ neden: 'bozuk' }, 400);
  return json({ degisen: (await defter(env).isaretle(m.ids as string[], m.h as NoteState)).length });
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const path = url.pathname;
    const net = network(req.headers.get('CF-Connecting-IP'));
    if (path.startsWith('/api/')) {
      // Before anything is woken: a flood costs nothing but this line. At home there is no address.
      if (net !== LOCAL && !(await env.LIMIT.limit({ key: net })).success) return new Response('Çok sık', { status: 429, headers: { 'Retry-After': '60' } });
      // Another site must not be able to use a visitor's browser. Vite's proxy keeps the page's own origin.
      // Programs without a browser send none; they have no visitor to misuse.
      const origin = req.headers.get('Origin');
      const from = origin && URL.canParse(origin) ? new URL(origin).hostname : '';
      if (origin && ![url.hostname, '127.0.0.1', 'localhost'].includes(from)) return new Response('Yasak', { status: 403 });
    }
    if (path === '/api/ws') {
      if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('WebSocket gerekli', { status: 426 });
      const key = fromProtocols(req.headers.get('Sec-WebSocket-Protocol'));
      // Today's page does not even try without an invitation: this one is from before, and is asked to load again.
      if (key === null) return turnAway('surum', false);
      if (!invited(env, key, net)) return turnAway('davet', true);
      return city(env).fetch(req);
    }
    // Personal pictures: the room knows who is in.
    if (req.method === 'GET' && path.startsWith('/api/foto/')) return city(env).fetch(req);
    // If one of these fails, the game does not notice.
    const shut = () => json({ neden: 'kapali' }, 503);
    if (req.method === 'GET' && path === '/api/sayi') return numbers(req, env, ctx).catch(shut);
    if (req.method === 'POST' && path === '/api/ziyaret') return visit(req, env, net).catch(shut);
    if (adminYolu(path)) return yonetim(req, env, net, owner(env));
    if (req.method === 'POST' && path === '/api/not') return note(req, env, net).catch(shut);
    if ((req.method === 'GET' || req.method === 'POST') && path === '/api/arac/notlar') return tool(req, env).catch(shut);
    if (path.startsWith('/api/')) return new Response('Yok', { status: 404 });
    // Only what is not a file gets here. The start page for any other address somebody types; for a missing file an answer nobody keeps.
    if (/^\/(assets|h)\//.test(path) || /\.\w+$/.test(path)) return new Response('Yok', { status: 404, headers: { 'Cache-Control': 'no-store' } });
    return env.ASSETS.fetch(new Request(new URL('/', url), req));
  },
} satisfies ExportedHandler<Env>;
