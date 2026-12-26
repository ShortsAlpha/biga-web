import { afterEach, expect, it, vi } from 'vitest';
import { gzipSync } from 'node:zlib';
import { flatten, readTraffic, unfold } from '../client/src/game/prepared';
import { pack } from '../client/src/world/pack';
import { place, type Loop } from '../client/src/game/traffic';

/** The published traffic is squeezed into steps; a car has to be where the worker would have put it. */
it('sıkıştırılmış trafik aynı yerde sürer', () => {
  const n = 900;
  const at = (f: (i: number) => number) => Float32Array.from({ length: n }, (_, i) => f(i % (n - 1)));
  const loop: Loop = {
    id: 't7', kind: 'sedan', color: '#fff', phase: 12.5, period: 480, pace: 0.8, line: 2, fixed: true,
    t: Float32Array.from({ length: n }, (_, i) => (i / (n - 1)) ** 1.1 * 480),
    x: at((i) => 2400 + Math.cos((i / (n - 1)) * Math.PI * 2) * 700),
    z: at((i) => -1700 + Math.sin((i / (n - 1)) * Math.PI * 2) * 400),
    v: at((i) => 9 + Math.sin(i / 20) * 4),
    bridge: Uint8Array.from({ length: n }, (_, i) => (i > 100 && i < 120 ? 1 : 0)),
  };
  const back = unfold(flatten(loop));
  expect({ ...back, t: 0, x: 0, z: 0, v: 0, bridge: 0 }).toEqual({ ...loop, t: 0, x: 0, z: 0, v: 0, bridge: 0 });
  expect(back.t[n - 1]).toBe(480);
  const a = { x: 0, z: 0, yaw: 0, v: 0, bridge: false };
  const b = { ...a };
  for (let s = 0; s < 960; s += 0.37) {
    place(loop, s, a);
    place(back, s, b);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.03);
    expect(Math.abs(Math.sin((a.yaw - b.yaw) / 2))).toBeLessThan(0.005);
    expect(b.bridge).toBe(a.bridge);
  }
});

it('uzun bekleme ve uzun düz yol da bozulmaz', () => {
  const list = (...a: number[]) => Float32Array.from(a);
  const back = unfold(flatten({ id: 't1', kind: 'sedan', color: '#fff', phase: 0, period: 480, pace: 1, t: list(0, 102.75, 480), x: list(-1200, 900, -1200), z: list(4, 5, 4), v: list(1, 0, 1), bridge: Uint8Array.of(0, 0, 0) }));
  expect([...back.t]).toEqual([0, 102.75, 480]);
  expect([...back.x]).toEqual([-1200, 900, -1200]);
});

afterEach(() => void vi.unstubAllGlobals());
it('trafik dosyası gelmezse yeniden istenir', async () => {
  const file = gzipSync(new Uint8Array(pack({ loops: [flatten({ id: 't1', kind: 'sedan', color: '#fff', phase: 0, period: 480, pace: 1, t: Float32Array.of(0, 480), x: Float32Array.of(1, 1), z: Float32Array.of(2, 2), v: Float32Array.of(0, 0), bridge: Uint8Array.of(0, 0) })], own: 0, lines: [] })));
  const answers = (...list: (() => Response)[]) => {
    const f = vi.fn(() => Promise.resolve().then(list.shift() ?? (() => new Response('', { status: 503 }))));
    vi.stubGlobal('fetch', f);
    return f;
  };
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const lost = () => { throw new TypeError('Failed to fetch'); };
  const good = () => new Response(file);
  const page = () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } });
  const half = () => new Response(file.subarray(0, 40));
  let f = answers(good);
  expect((await readTraffic('/a', [1, 1]))?.loops.map((l) => l.id)).toEqual(['t1']);
  expect(f).toHaveBeenCalledTimes(1);
  f = answers(lost, half, good);
  expect((await readTraffic('/a', [1, 1]))?.loops).toHaveLength(1);
  expect(f).toHaveBeenCalledTimes(3);
  f = answers(page, page, page, good);
  expect(await readTraffic('/a', [1, 1])).toBeNull();
  expect(f).toHaveBeenCalledTimes(3);
  warn.mockRestore();
});
