import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fromProtocols } from '@shared/davet';
import { bigaHour, type ErrorCode, type ServerMsg } from '@shared/protocol';

/** The line to the friends' room without a browser: who opens it, and how the game goes on when nobody answers. */
class Line {
  static readonly OPEN = 1;
  static all: Line[] = [];
  readyState = 1;
  bufferedAmount = 0;
  sent: Record<string, unknown>[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(readonly url: string, readonly protocols: string[] = []) {
    Line.all.push(this);
  }
  send(x: string) {
    this.sent.push(JSON.parse(x) as Record<string, unknown>);
  }
  closed = false;
  close() {
    this.closed = true;
  }
  hear(m: object) {
    this.onmessage?.({ data: JSON.stringify(m) });
  }
  refuse(code?: ErrorCode) {
    if (code) this.hear({ t: 'err', code });
    this.onclose?.();
  }
}
const store = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
let local: ReturnType<typeof store>;
let tab: ReturnType<typeof store>;
let heard: Record<string, () => void>;
let doc: { hidden: boolean; addEventListener(k: string, f: () => void): void };
/** Loads the page at this address and goes into the town. */
async function page(hash = '') {
  vi.resetModules();
  Line.all = [];
  const location = { hash, protocol: 'https:', host: 'biga.example.com', pathname: '/', search: '', reload() {} };
  vi.stubGlobal('location', location);
  vi.stubGlobal('history', { state: null, replaceState: () => void (location.hash = '') });
  const { Net } = await import('../client/src/net/net');
  const told: string[] = [];
  const got: ServerMsg[] = [];
  const line = new Net({ message: (m) => got.push(m), status: (s, why) => told.push(why ? `${s}:${why}` : s), pose: () => undefined });
  line.join({ name: 'Ali', color: '#336699', woman: false });
  return { line, told, got, location, last: () => Line.all.at(-1)! };
}
const welcome = (now = Date.now()) => ({ t: 'welcome', now });

beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2026, 11, 28, 18) });
  local = store();
  tab = store();
  heard = {};
  doc = { hidden: false, addEventListener: (k, f) => void (heard[k] = f) };
  vi.stubGlobal('localStorage', local);
  vi.stubGlobal('sessionStorage', tab);
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('addEventListener', (k: string, f: () => void) => void (heard[k] = f));
  vi.stubGlobal('WebSocket', Line);
  vi.stubGlobal('__BUILD__', 'dev');
});
afterEach(() => (vi.useRealTimers(), vi.unstubAllGlobals()));

describe('without the invitation', () => {
  it('no line is ever opened, whatever happens', async () => {
    const p = await page();
    heard.online!();
    heard.visibilitychange!();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(Line.all).toHaveLength(0);
    expect(p.told).toEqual([]);
    expect(p.line.send({ t: 'ping', c: 1 })).toBe(false);
  });

  it('the clock is that of the device in the time of Biga, also after the phone has slept', async () => {
    const p = await page();
    expect(bigaHour(p.line.now())).toBeCloseTo(21, 5);
    // The page's own clock stood still for two hours, the world did not.
    vi.setSystemTime(Date.now() + 2 * 3_600_000);
    expect(bigaHour(p.line.now())).toBeCloseTo(23, 5);
    const a = p.line.now();
    await vi.advanceTimersByTimeAsync(1000);
    expect(p.line.now() - a).toBeCloseTo(1000, -1);
  });
});

describe('a friend', () => {
  it('brings his key where no address and no log shows it', async () => {
    const p = await page('#davet=Çınar (1)');
    expect(p.location.hash).toBe('');
    expect(p.last().url).toBe('wss://biga.example.com/api/ws');
    expect(fromProtocols(p.last().protocols.join(', '))).toBe('Çınar (1)');
    // Signs a browser accepts as a protocol.
    for (const x of p.last().protocols) expect(x).toMatch(/^[\w!#$%&'*+.^`|~-]+$/);
    p.last().onopen!();
    expect(JSON.stringify(p.last().sent)).not.toContain('nar');
  });

  it('who came through the link before the update is still a friend, with nothing to do', async () => {
    local.setItem('biga-davet', 'eski ama doğru');
    let p = await page();
    expect(fromProtocols(p.last().protocols.join(', '))).toBe('eski ama doğru');
    // From the time of the group code.
    local.removeItem('biga-davet');
    local.setItem('biga-oyuncu', JSON.stringify({ name: 'Ali', code: 'grup-kodu' }));
    p = await page();
    expect(fromProtocols(p.last().protocols.join(', '))).toBe('grup-kodu');
    expect(local.getItem('biga-davet')).toBe('grup-kodu');
  });

  it('with an invitation that is no longer right plays as everybody else, and does not knock again', async () => {
    const p = await page('#davet=eski');
    p.last().refuse('davet');
    expect(p.told.at(-1)).toBe('yalniz:davet');
    heard.online!();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(Line.all).toHaveLength(1);
  });

  it('goes on alone when the line breaks, and is back as soon as somebody answers', async () => {
    const p = await page('#davet=x');
    p.last().hear(welcome());
    expect(p.told.at(-1)).toBe('acik');
    p.last().refuse();
    expect(p.told.at(-1)).toBe('koptu');
    for (let i = 0; i < 3 && p.told.at(-1) !== 'yalniz'; i++) {
      await vi.advanceTimersByTimeAsync(4_000);
      p.last().refuse();
    }
    expect(p.told.at(-1)).toBe('yalniz');
    // Tried again without a word, for as long as it takes.
    const words = p.told.length;
    for (let i = 0; i < 10; i++) {
      await vi.advanceTimersByTimeAsync(40_000);
      p.last().refuse();
    }
    expect(Line.all.length).toBeGreaterThan(10);
    expect(p.told).toHaveLength(words);
    // The one that is waiting for an answer at the moment.
    while (p.last().closed) await vi.advanceTimersByTimeAsync(1000);
    p.last().hear(welcome());
    expect(p.told.at(-1)).toBe('acik');
    expect(p.line.open_).toBe(true);
  });

  it('is in the town after some seconds also if the server does not answer at all', async () => {
    const p = await page('#davet=x');
    await vi.advanceTimersByTimeAsync(40_000);
    expect(p.told).toContain('yalniz');
    expect(p.told.indexOf('yalniz')).toBe(p.told.lastIndexOf('yalniz'));
  });

  it('back in sight on the phone he does not wait for the next try', async () => {
    const p = await page('#davet=x');
    p.last().hear(welcome());
    p.last().refuse();
    const n = Line.all.length;
    doc.hidden = true;
    heard.visibilitychange!();
    expect(Line.all).toHaveLength(n);
    doc.hidden = false;
    heard.visibilitychange!();
    expect(Line.all).toHaveLength(n + 1);
  });

  it('keeps the time of the room while the line is down', async () => {
    const p = await page('#davet=x');
    // The clock of this computer is ten minutes slow.
    p.last().hear(welcome(Date.now() + 600_000));
    p.last().refuse();
    vi.setSystemTime(Date.now() + 3_600_000);
    expect(p.line.now() - Date.now()).toBeCloseTo(600_000, -3);
  });

  it('with an old page or a second tab is told, and it is not tried again', async () => {
    for (const why of ['surum', 'baska'] as const) {
      const p = await page('#davet=x');
      p.last().refuse(why);
      expect(p.told.at(-1)).toBe(`kapali:${why}`);
      await vi.advanceTimersByTimeAsync(600_000);
      expect(Line.all).toHaveLength(1);
    }
  });
});
