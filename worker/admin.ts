import { Bucket, FIX_ID, NOTE_KINDS, NOTE_STATES, type NoteKind, type NoteState } from '../shared/protocol';
import type { Cevrim, Deneme, Durum, Gruplar, Kayit, NotOzeti, OlcumOzeti } from '../shared/yonetim';

/**
 * The owner's page. Whoever he is, the worker decides here and nowhere else: Clerk's session token is checked with Clerk's public
 * keys, then the verified address in it is compared with ADMIN_EMAILS. The page itself knows nothing before that.
 */
export interface Ayar { CLERK_PUBLISHABLE_KEY?: string; ADMIN_EMAILS?: string; ASSETS: { fetch(r: Request): Promise<Response> } }
interface Suzgec { durum?: NoteState; konu?: NoteKind; ara?: string; sirala?: 'kisi' | 'yeni' | 'eski'; bas?: number; adet?: number }
interface GrupIstek { durum?: NoteState; bos?: boolean; sade?: boolean; ara?: string; sirala?: 'kisi' | 'yeni' | 'eski'; acik?: string[]; adet?: number }
/** What the page is allowed to reach once the owner is known; worker/index.ts brings it along. */
export interface Kapilar {
  defter: {
    liste(s: Suzgec): Promise<{ notlar: Kayit[]; toplam: number }>;
    gruplu(s: GrupIstek): Promise<Gruplar>;
    ozet(): Promise<NotOzeti>;
    isaretle(ids: string[], h: NoteState): Promise<Kayit[]>;
    sil(ids: string[]): Promise<{ silinen: string[]; geri: number }>;
    geriAl(ids: string[]): Promise<Kayit[]>;
    adlariKabulEt(enAz: number): Promise<Kayit[]>;
    engelle(id: string): Promise<boolean>;
    engelleriKaldir(): Promise<void>;
  };
  sayac: { olcum(days: number): Promise<OlcumOzeti>; denemeler(): Promise<Deneme[]>; denendi(email: string, sid: string): Promise<void>; goruldu(until: number): Promise<void> };
  /** The friends who play at the moment. */
  kimler(): Promise<Cevrim[]>;
}

// ---------------------------------------------------------------- Clerk

/** The host of Clerk's own addresses; it is written into the publishable key. '' if the key is none. */
export function clerkEvi(key: string | undefined): string {
  const m = /^pk_(?:test|live)_([A-Za-z0-9+/_-]+={0,2})$/.exec(key?.trim() ?? '');
  if (!m) return '';
  try {
    const host = atob(m[1]!.replace(/-/g, '+').replace(/_/g, '/'));
    // It goes into addresses and into the rules of the page: nothing but a host name.
    return /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+\$$/.test(host) ? host.slice(0, -1) : '';
  } catch {
    return '';
  }
}

export interface Jeton { email: string | null; dogru: boolean; sid: string }
const SAAT_MS = 3_600_000;
/** Clocks may differ by this much, in seconds. */
const PAY = 5;

const b64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
function parca(s: string): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(b64(s)));
    return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Clerk's public keys, asked for once an hour, and once more when a token names a key that is not among them. Workers know no
 * `redirect: 'error'`; with `manual` a redirect is an answer that is not ok, and is refused as well.
 */
export class Anahtarlar {
  private readonly keys = new Map<string, CryptoKey>();
  private host = '';
  private at = -Infinity;
  private asked = -Infinity;
  private going: Promise<void> | null = null;
  constructor(private readonly get: (url: string) => Promise<Response> = (url) => fetch(url, { signal: AbortSignal.timeout(5000), redirect: 'manual' })) {}

  async find(host: string, kid: string, now: number): Promise<CryptoKey | null> {
    if (host !== this.host) (this.keys.clear(), (this.host = host), (this.at = this.asked = -Infinity));
    const stale = now - this.at > SAAT_MS;
    // Invented key names must not turn into a flood of questions.
    if ((stale || !this.keys.has(kid)) && now - this.asked > (this.keys.size && !stale ? 60_000 : 5000)) {
      this.asked = now;
      this.going = this.load(host, now).finally(() => (this.going = null));
    }
    await this.going;
    // Clerk out of reach for a while: the known keys serve for a day.
    return now - this.at < 24 * SAAT_MS ? (this.keys.get(kid) ?? null) : null;
  }
  private async load(host: string, now: number): Promise<void> {
    try {
      const r = await this.get(`https://${host}/.well-known/jwks.json`);
      const list = r.ok ? ((await r.json()) as { keys?: unknown }).keys : null;
      if (!Array.isArray(list)) return;
      const fresh = new Map<string, CryptoKey>();
      for (const k of list.slice(0, 10) as (JsonWebKey & { kid?: unknown })[]) {
        if (k?.kty !== 'RSA' || typeof k.kid !== 'string' || (k.alg !== undefined && k.alg !== 'RS256') || (k.use !== undefined && k.use !== 'sig')) continue;
        fresh.set(k.kid, await crypto.subtle.importKey('jwk', { kty: 'RSA', n: k.n!, e: k.e!, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']));
      }
      if (!fresh.size) return;
      this.keys.clear();
      for (const [kid, k] of fresh) this.keys.set(kid, k);
      this.at = now;
    } catch {
      console.warn('yonetim: Clerk anahtarları alınamadı');
    }
  }
}

/** Null unless it is a session token of our own Clerk, made for this very page, and valid now. */
export async function jetonOku(token: string, host: string, origin: string, keys: Anahtarlar, now: number): Promise<Jeton | null> {
  if (!host || token.length > 8192 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return null;
  const [h, p, s] = token.split('.') as [string, string, string];
  const head = parca(h);
  // The algorithm is ours to choose, not the token's.
  if (!head || head.alg !== 'RS256' || typeof head.kid !== 'string' || head.crit !== undefined) return null;
  const c = parca(p);
  if (!c || c.iss !== `https://${host}` || c.azp !== origin) return null;
  const sec = now / 1000;
  if (typeof c.exp !== 'number' || typeof c.nbf !== 'number' || !(c.exp > sec - PAY) || !(c.nbf <= sec + PAY)) return null;
  // Only a session has a `sid`. Not one that is still incomplete, and not somebody acting for another.
  if (typeof c.sid !== 'string' || !c.sid || typeof c.sub !== 'string' || !c.sub || c.sts === 'pending' || c.act !== undefined) return null;
  const key = await keys.find(host, head.kid, now);
  let good = false;
  try {
    good = !!key && (await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64(s), new TextEncoder().encode(`${h}.${p}`)));
  } catch {
    good = false;
  }
  if (!good) return null;
  return { email: typeof c.email === 'string' && c.email ? c.email : null, dogru: c.email_verified === true, sid: c.sid };
}

/** Only A to Z become small: there are signs whose small form is an ordinary letter (the Kelvin sign is a k). */
const kucuk = (s: string) => s.trim().replace(/[A-Z]/g, (x) => x.toLowerCase());
/** Letter by letter: a dot, a plus or a letter that only looks alike is somebody else. */
export function sahibiMi(j: Jeton, setting: string | undefined): boolean {
  const list = (setting ?? '').split(/[,;\s]+/).map(kucuk).filter((e) => e.includes('@'));
  return j.dogru && j.email !== null && list.includes(kucuk(j.email));
}
/** As Clerk gives it, on one line and not too long. */
export const gosterilen = (email: string | null): string =>
  [...(email ?? '').replace(/[\p{C}\p{Zl}\p{Zp}\s]+/gu, ' ').trim()].slice(0, 120).join('') || 'Adresi bilinmeyen hesap';

/** Who else signed in: at most 200, for 30 days. */
export class Denemeler {
  static readonly EN_COK = 200;
  static readonly SURE_MS = 30 * 86_400_000;
  /** The last session of each, so that one visit counts once. */
  private readonly sids = new Map<string, string>();
  constructor(private list: Deneme[] = [], private goruldu = 0) {}
  /** False if nothing has changed. */
  ekle(email: string, sid: string, now: number): boolean {
    const old = this.list.find((d) => d.e === email);
    if (old && this.sids.get(email) === sid) return false;
    this.sids.set(email, sid);
    if (old) old.n++, (old.son = now);
    else this.list.push({ e: email, n: 1, ilk: now, son: now });
    this.eskit(now);
    return true;
  }
  /** Those since the last "Gördüm", the newest first. */
  yeni(now: number): Deneme[] {
    return this.list.filter((d) => d.son > this.goruldu && d.son > now - Denemeler.SURE_MS).sort((a, b) => b.son - a.son).map((d) => ({ ...d }));
  }
  /** Never moves back, and never hides what came after the page was drawn. */
  gordum(until: number, now: number): void {
    this.goruldu = Math.max(this.goruldu, Math.min(until, now));
  }
  /** False if nothing was too old. */
  eskit(now: number): boolean {
    const before = this.list.length;
    this.list = this.list.filter((d) => d.son > now - Denemeler.SURE_MS).sort((a, b) => a.son - b.son);
    // What he has seen goes first, then the oldest.
    while (this.list.length > Denemeler.EN_COK) this.list.splice(Math.max(0, this.list.findIndex((d) => d.son <= this.goruldu)), 1);
    for (const e of this.sids.keys()) if (!this.list.some((d) => d.e === e)) this.sids.delete(e);
    return this.list.length !== before;
  }
  get kayit(): { list: Deneme[]; goruldu: number } {
    return { list: this.list, goruldu: this.goruldu };
  }
}

// ---------------------------------------------------------------- the page and its data

/** Only ourselves and Clerk, as its documentation asks for; without Clerk's key nothing but ourselves. */
export function kurallar(host: string): string {
  const clerk = host ? ` https://${host}` : '';
  const guard = 'https://*.protect.clerk.com';
  return [
    "default-src 'none'",
    `script-src 'self'${clerk}${host ? ` https://challenges.cloudflare.com ${guard}` : ''}`,
    `connect-src 'self'${clerk}${host ? ` ${guard}:*` : ''}`,
    `img-src 'self' data:${host ? ' https://img.clerk.com' : ''}`,
    // Clerk writes its styles while it runs.
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "worker-src 'self' blob:",
    ...(host ? [`frame-src https://challenges.cloudflare.com ${guard}`] : []),
    "form-action 'self'", "base-uri 'none'", "object-src 'none'", "frame-ancestors 'none'",
  ].join('; ');
}
const KAPALI = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY' };
export const adminYolu = (path: string) => path === '/admin' || path === '/admin/' || path === '/admin.html' || path.startsWith('/api/admin/');

const json = (v: unknown, status = 200) => Response.json(v, { status, headers: KAPALI });
const bos = (status: number, more: Record<string, string> = {}) => new Response(null, { status, headers: { ...KAPALI, ...more } });

const keys = new Anahtarlar();
/** Per address: tokens that were refused, and questions of the owner. Forgotten with the memory of this worker, which is enough. */
const redler = new Map<string, Bucket>();
const sorular = new Map<string, Bucket>();
function kova(m: Map<string, Bucket>, net: string, rate: number, burst: number): Bucket {
  let b = m.get(net);
  if (!b) {
    if (m.size > 500) m.clear();
    m.set(net, (b = new Bucket(rate, burst)));
  }
  return b;
}

async function sayfa(req: Request, env: Ayar): Promise<Response> {
  if (req.method !== 'GET' && req.method !== 'HEAD') return bos(405);
  // The assets know the page as /admin; the parameters Clerk adds are not their business.
  const r = await env.ASSETS.fetch(new Request(new URL('/admin', req.url)));
  if (!r.ok) return bos(404);
  const headers = new Headers({ ...KAPALI, 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': kurallar(clerkEvi(env.CLERK_PUBLISHABLE_KEY)) });
  headers.set('Referrer-Policy', 'strict-origin');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  return new Response(req.method === 'HEAD' ? null : r.body, { headers });
}

async function govde(req: Request): Promise<Record<string, unknown> | null> {
  const text = await req.text();
  try {
    const m: unknown = text.length <= 65_536 ? JSON.parse(text) : null;
    return typeof m === 'object' && m !== null && !Array.isArray(m) ? (m as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
const tam = (v: string | null, usual: number, least: number, most: number) => (v !== null && /^\d{1,6}$/.test(v) ? Math.min(most, Math.max(least, Number(v))) : usual);

/** Everything under /admin and /api/admin/. `keyring` and `now` are for the tests. */
export async function yonetim(req: Request, env: Ayar, net: string, k: Kapilar, { keyring = keys, now = Date.now() } = {}): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;
  if (!path.startsWith('/api/')) return sayfa(req, env);
  // Stricter than for the game: exactly this page, also while developing.
  const origin = req.headers.get('Origin');
  const site = req.headers.get('Sec-Fetch-Site');
  if ((origin && origin !== url.origin) || (site && site !== 'same-origin') || (req.method === 'POST' && !origin)) return bos(403);
  const host = clerkEvi(env.CLERK_PUBLISHABLE_KEY);
  if (req.method === 'GET' && path === '/api/admin/giris') return host ? json({ anahtar: env.CLERK_PUBLISHABLE_KEY!.trim(), ev: host }) : bos(503);

  const red = kova(redler, net, 0.2, 20);
  if (red.empty(now)) return bos(429, { 'Retry-After': '30' });
  const token = /^Bearer (\S+)$/.exec(req.headers.get('Authorization') ?? '')?.[1];
  const who = token ? await jetonOku(token, host, url.origin, keyring, now) : null;
  if (!who) {
    red.take(now);
    return bos(401);
  }
  if (!sahibiMi(who, env.ADMIN_EMAILS)) {
    red.take(now);
    // Without the address nobody can say whose fault it is; the log gets no address in any case.
    if (who.email === null) console.warn('yonetim: jetonda email alanı yok (Clerk, Sessions, Claims)');
    else if (!who.dogru) console.warn('yonetim: jetonda email_verified true değil (Clerk, Sessions, Claims)');
    await k.sayac.denendi(gosterilen(who.email), who.sid).catch(() => console.warn('yonetim: deneme yazılamadı'));
    return bos(403);
  }
  if (!kova(sorular, net, 4, 60).take(now)) return bos(429, { 'Retry-After': '10' });
  try {
    return await cevap(req, url, path, k, now);
  } catch {
    // Without the reason: it could contain words of visitors.
    console.error('yonetim: veri okunamadı', path);
    return bos(503);
  }
}

async function cevap(req: Request, url: URL, path: string, k: Kapilar, now: number): Promise<Response> {
  const q = url.searchParams;
  if (req.method === 'GET' && path === '/api/admin/durum') {
    const gun = [1, 7, 30].find((g) => String(g) === q.get('gun')) ?? 1;
    const [olcum, denemeler, cevrim, notlar] = await Promise.all([k.sayac.olcum(gun), k.sayac.denemeler(), k.kimler().catch(() => null), k.defter.ozet()]);
    return json({ gun, olcum, denemeler, cevrim, notlar, an: now } satisfies Durum);
  }
  if (req.method === 'GET' && path === '/api/admin/notlar') {
    const [durum, konu, sirala] = [q.get('durum'), q.get('konu'), q.get('sirala')];
    const order = sirala === 'yeni' || sirala === 'eski' ? sirala : 'kisi';
    const state = NOTE_STATES.includes(durum as NoteState) ? { durum: durum as NoteState } : {};
    const ara = (q.get('ara') ?? '').slice(0, 60);
    if (q.get('grup') === '1') {
      const [bos, acik] = [q.get('bos'), q.get('acik')];
      return json(await k.defter.gruplu({ ...state, ...(bos === '1' || bos === '0' ? { bos: bos === '1' } : {}), ...(q.get('sade') === '1' ? { sade: true } : {}), ...(acik === null ? {} : { acik: acik.slice(0, 2000).split('|').slice(0, 60) }), ara, sirala: order, adet: tam(q.get('adet'), 50, 1, 1500) }));
    }
    return json(await k.defter.liste({
      ...state, ...(NOTE_KINDS.includes(konu as NoteKind) ? { konu: konu as NoteKind } : {}),
      ara, sirala: order, bas: tam(q.get('bas'), 0, 0, 10_000), adet: tam(q.get('adet'), 50, 1, 1500),
    }));
  }
  if (req.method !== 'POST') return bos(404);
  const m = await govde(req);
  if (path === '/api/admin/gordum') {
    if (typeof m?.en !== 'number' || !Number.isFinite(m.en)) return bos(400);
    await k.sayac.goruldu(m.en);
    return json({ tamam: 1 });
  }
  if (path !== '/api/admin/notlar') return bos(404);
  const ids = Array.isArray(m?.ids) && m.ids.length <= 1500 && m.ids.every((i) => typeof i === 'string' && FIX_ID.test(i)) ? (m.ids as string[]) : null;
  if (m?.is === 'adlar' && Number.isInteger(m.enAz) && (m.enAz as number) >= 1 && (m.enAz as number) <= 1000) return json({ degisen: await k.defter.adlariKabulEt(m.enAz as number) });
  if (m?.is === 'engelleriKaldir') return await k.defter.engelleriKaldir(), json({ tamam: 1 });
  if (!ids?.length) return bos(400);
  if (m?.is === 'isaretle' && NOTE_STATES.includes(m.h as NoteState)) return json({ degisen: await k.defter.isaretle(ids, m.h as NoteState) });
  if (m?.is === 'sil') return json(await k.defter.sil(ids));
  if (m?.is === 'geriAl') return json({ degisen: await k.defter.geriAl(ids) });
  if (m?.is === 'engelle' && ids.length === 1) return json({ tamam: (await k.defter.engelle(ids[0]!)) ? 1 : 0 });
  return bos(400);
}
