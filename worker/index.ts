import { CityRoom } from './room';

export { CityRoom };

export interface Env {
  CITY: DurableObjectNamespace<CityRoom>;
  ASSETS: Fetcher;
  ROOM_CODE: string;
  /** Shorter patience with silent lines, for the tests. */
  SILENT_MS?: string;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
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
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
