import { CityRoom, LOCAL, network } from './room';

export { CityRoom };

export interface Env {
  CITY: DurableObjectNamespace<CityRoom>;
  ASSETS: Fetcher;
  /** Key in the invitation link: whoever has it is a friend. */
  ROOM_CODE: string;
  /** Requests of one household to /api/, see wrangler.jsonc. */
  LIMIT: RateLimit;
  /** Guests from one address at a time; 0 lets friends in only. */
  GUESTS?: string;
  /** Shorter patience with silent lines, for the tests. */
  SILENT_MS?: string;
  /** Cars go home earlier, for the tests. */
  STALE_MS?: string;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      const net = network(req.headers.get('CF-Connecting-IP'));
      // Before the room is woken: a flood costs nothing but this line. At home there is no address.
      if (net !== LOCAL && !(await env.LIMIT.limit({ key: net })).success) return new Response('Çok sık', { status: 429, headers: { 'Retry-After': '60' } });
    }
    if (url.pathname === '/api/ws') {
      if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('WebSocket gerekli', { status: 426 });
      // Another site must not be able to use a visitor's browser to knock on the door. Vite's proxy keeps the page's own origin.
      // Programs without a browser send none; they have no visitor to misuse.
      const origin = req.headers.get('Origin');
      const from = origin && URL.canParse(origin) ? new URL(origin).hostname : '';
      if (origin && ![url.hostname, '127.0.0.1', 'localhost'].includes(from)) return new Response('Yasak', { status: 403 });
      // One city for everybody; close to Türkiye because the first player usually is.
      return env.CITY.get(env.CITY.idFromName('biga'), { locationHint: 'eeur' }).fetch(req);
    }
    // Personal pictures: the room knows who is in.
    if (req.method === 'GET' && url.pathname.startsWith('/api/foto/')) return env.CITY.get(env.CITY.idFromName('biga'), { locationHint: 'eeur' }).fetch(req);
    if (url.pathname.startsWith('/api/')) return new Response('Yok', { status: 404 });
    // Only what is not a file gets here. The start page for any other address somebody types; for a missing file an answer nobody keeps.
    if (/^\/(assets|h)\//.test(url.pathname) || /\.\w+$/.test(url.pathname)) return new Response('Yok', { status: 404, headers: { 'Cache-Control': 'no-store' } });
    return env.ASSETS.fetch(new Request(new URL('/', url), req));
  },
} satisfies ExportedHandler<Env>;
