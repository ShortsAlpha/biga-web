import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Missing, addressOf, again, arrived, guardWorkers, must, part, renewOnce, take, whole } from '../client/src/yukle';

const quick = [1, 1];
const store = new Map<string, string>();
const reload = vi.fn();
beforeEach(() => {
  store.clear();
  reload.mockClear();
  again();
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  vi.stubGlobal('location', { reload, href: 'https://x/' });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const answers = (...codes: number[]) => {
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (u: string) => {
    asked.push(u);
    const c = codes[Math.min(asked.length, codes.length) - 1]!;
    if (!c) throw new TypeError('network');
    return new Response(c === 200 ? 'tamam' : 'Yok', { status: c });
  });
  return asked;
};

describe('a file that is missing for a moment', () => {
  it('is asked for again under another address', async () => {
    const asked = answers(404, 200);
    expect((await take('/h/a.bin', {}, quick)).ok).toBe(true);
    expect(asked[0]).toBe('/h/a.bin');
    expect(asked[1]).toMatch(/^\/h\/a\.bin\?y=/);
  });
  it('also when there was no answer at all; three times at most', async () => {
    answers(0, 503, 200);
    expect((await take('/a', {}, quick)).ok).toBe(true);
    const asked = answers(404);
    expect((await take('/a', {}, quick)).status).toBe(404);
    expect(asked.length).toBe(3);
  });
  it('is not asked for again when the answer is a clear no', async () => {
    const asked = answers(403);
    expect((await take('/a', {}, quick)).status).toBe(403);
    expect(asked.length).toBe(1);
  });
});

describe('a part of the program', () => {
  const built = Object.assign(async () => { throw new TypeError('Failed to fetch dynamically imported module'); }, { toString: () => '()=>p(()=>import(`./world-Ab_1.js`),__vite__mapDeps([0,1]))' }) as unknown as () => Promise<number>;
  const never = async () => { throw new Error('404'); };
  it('has its address read from what the build has written', () => {
    expect(addressOf(built, 'https://x/assets/index-1.js')).toBe('https://x/assets/world-Ab_1.js');
    expect(addressOf(() => 1)).toBeNull();
  });
  it('comes at the second try from another address', async () => {
    const asked: string[] = [];
    expect(await part(built, async (u) => (asked.push(u), 7), quick)).toBe(7);
    expect(asked[0]).toMatch(/world-Ab_1\.js\?y=/);
  });
  it('renews the page once, then says so', async () => {
    let later = 0;
    void part(built, never, quick).then(() => later++, () => later++);
    await vi.waitFor(() => expect(store.size).toBe(1));
    await new Promise((r) => setTimeout(r, 2700));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(later).toBe(0); // nobody goes on building on a page that is about to go
    // The renewed page: the note is still there.
    await expect(part(built, never, quick)).rejects.toBeInstanceOf(Missing);
    expect(reload).toHaveBeenCalledTimes(1);
  });
  it('never renews the page of somebody who is playing', async () => {
    arrived();
    await expect(part(built, never, quick)).rejects.toBeInstanceOf(Missing);
    expect(renewOnce()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
  it('does not renew when no note can be left', async () => {
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => { throw new Error('no'); }, removeItem: () => {} });
    expect(renewOnce()).toBe(false);
    answers(404);
    await expect(must('/world.json')).rejects.toBeInstanceOf(Missing);
  }, 10_000);
});

describe('the start page', () => {
  it('forgets that it was renewed only when the game itself has come', () => {
    // kapi.js comes every time; if that counted, a missing game would renew the page for ever.
    const forget = /addEventListener\('load',[\s\S]*?\}, true\)/.exec(readFileSync('client/index.html', 'utf8'))![0];
    expect(forget).toContain("e.target.type === 'module'");
  });
});

describe('a worker whose script stays away', () => {
  /** Starts one behind the guard and lets it fail; says whether the page is loaded anew. */
  const fail = (url: string | URL, message = '') => {
    vi.useFakeTimers();
    store.clear();
    reload.mockClear();
    vi.stubGlobal('location', { reload, href: 'https://biga.example.com/?a=1', origin: 'https://biga.example.com' });
    vi.stubGlobal('Worker', class extends EventTarget {});
    guardWorkers();
    new Worker(url).dispatchEvent(Object.assign(new Event('error'), message ? { message } : {}));
    vi.advanceTimersByTime(5000);
    vi.useRealTimers();
    return reload.mock.calls.length;
  };
  it('renews the page when it is one of ours', () => {
    expect(fail(new URL('https://biga.example.com/assets/world.worker-AbCd.js'))).toBe(1);
    expect(fail('/h/1a2b/tex/pbr/isci.js')).toBe(1);
  });
  it('but not for a mistake inside it', () => expect(fail('/assets/x.js', 'x is not defined')).toBe(0));
  it.each(['https://ads.example/w.js', '/cdn-cgi/challenge-platform/w.js', 'blob:https://biga.example.com/1234', 'chrome-extension://abc/w.js', 'http://['])('and not when somebody else has started it: %s', (url) => expect(fail(url)).toBe(0));
});

describe('yarıda kesilen dosya', () => {
  /** `n` kez gövdenin ortasında kopar, sonra tamam. */
  const breaks = (n: number) => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (u: string) => {
      asked.push(u);
      return new Response(asked.length <= n ? new ReadableStream({ start(c) { c.enqueue(new Uint8Array([1, 2])); c.error(new TypeError('network error')); } }) : 'tamam');
    });
    return asked;
  };
  it('yeniden istenir', async () => {
    const asked = breaks(2);
    expect(await whole('/h/zemin.bin', (r) => r.text(), {}, quick)).toBe('tamam');
    expect(asked.length).toBe(3);
    expect(asked[1]).toMatch(/^\/h\/zemin\.bin\?y=/);
  });
  it('üçüncüde de koparsa açık bir hata verir, kendiliğinden bir kez yenilenmişse bir daha yenilenmez', async () => {
    breaks(9);
    store.set('biga-dosya', String(Date.now()));
    await expect(whole('/h/zemin.bin', (r) => r.text(), {}, quick)).rejects.toBeInstanceOf(Missing);
    expect(reload).not.toHaveBeenCalled();
  });
});
