import { afterEach, expect, it, vi } from 'vitest';
import { Bank } from '../client/src/game/audio/bank';

afterEach(() => void vi.unstubAllGlobals());

/** The town comes over the same line: sounds must never fill it. */
it('en çok üç ses birden iner, adımlar önce; o an duyulacak olan öne geçer', async () => {
  const names = ['yol-tas', 'benzin-orta', 'zil', 'carsi', 'adim-tas-1', 'adim-tas-2', 'kapi-ac'];
  const asked: string[] = [];
  const open: (() => void)[] = [];
  let most = 0;
  let now = 0;
  vi.stubGlobal('fetch', (url: string) => {
    if (url.endsWith('liste.json')) return Promise.resolve({ ok: true, json: () => Promise.resolve(Object.fromEntries(names.map((n) => [n, { g: 'yol', once: n !== 'zil' }]))) });
    asked.push(url.replace('.mp3', ''));
    most = Math.max(most, ++now);
    return new Promise((done) => open.push(() => (now--, done({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)) }))));
  });
  const bank = new Bank({ currentTime: 0, decodeAudioData: () => Promise.resolve({ length: 1, numberOfChannels: 1 }) } as unknown as BaseAudioContext, '');
  const settle = () => new Promise((r) => setTimeout(r));
  const loaded = bank.load();
  await settle();
  expect(asked).toEqual(['adim-tas-1', 'adim-tas-2', 'carsi']);
  void bank.need('zil');
  while (open.length) {
    open.shift()!();
    await settle();
  }
  await loaded;
  expect(asked[3]).toBe('zil');
  expect([asked.length, most]).toEqual([7, 3]);
});

/** Unpacked all at once they took 66 MB of a phone in the seconds in which somebody gets into his first car. */
it('telefonda sesler tek tek, tek kanal açılır ve kısa sürede bırakılır', async () => {
  const list = { 'adim-tas-1': 1, 'benzin-orta': 1, 'mars': 1 }, ctx = { currentTime: 0, createBuffer: (_: number, n: number) => ({ length: n, numberOfChannels: 1, getChannelData: () => new Float32Array(n) }) };
  let now = 0, most = 0, opened = 0;
  vi.stubGlobal('fetch', () => Promise.resolve({ ok: true, json: () => Promise.resolve(Object.fromEntries(Object.keys(list).map((n) => [n, { g: 'motor', once: 1 }]))), arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)) }));
  vi.stubGlobal('OfflineAudioContext', class {
    async decodeAudioData() {
      opened++;
      most = Math.max(most, ++now);
      await new Promise((r) => setTimeout(r));
      now--;
      return { length: 100, numberOfChannels: 2, sampleRate: 24_000, getChannelData: () => new Float32Array(100) };
    }
  });
  const bank = new Bank(ctx as unknown as BaseAudioContext, '', true);
  await bank.load();
  expect([opened, bank.unpacked]).toEqual([1, 400]);
  await Promise.all([bank.need('benzin-orta'), bank.need('mars')]);
  expect([opened, most, bank.unpacked]).toEqual([3, 1, 1200]);
  ctx.currentTime = 13;
  bank.get('mars');
  bank.sweep((n) => n === 'benzin-orta');
  expect(bank.unpacked).toBe(800);
});
