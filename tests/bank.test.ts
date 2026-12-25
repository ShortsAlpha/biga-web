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
