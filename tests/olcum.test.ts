import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KARE, SURE, basamak, temizAd, temizArama, temizHata, ziyaretOku, type Geldi, type Gitti } from '@shared/olcum';
import { ortanca, tarayici, uzunKalinan } from '../client/src/net/olcum';
import { Olcum, gunAdi, type Depo } from '../worker/olcum';

const NOW = Date.UTC(2026, 11, 28, 15, 30);
const DAY = 86_400_000;
const geldi = (more: Partial<Geldi> = {}): Geldi => ({ t: 'geldi', v: '20261228120000', c: 'telefon', b: 'instagram', y: 1, k: 'telefon-2', ...more });
const gitti = (more: Partial<Gitti> = {}): Gitti => ({ t: 'gitti', v: '20261228120000', c: 'telefon', b: 'instagram', h: true, s: 2, f: 3, ara: [], yok: [], yer: [], arac: [], foto: 0, hata: [], ...more });
const parse = (m: unknown) => ziyaretOku(JSON.stringify(m));

describe('a message', () => {
  it('is taken when it says only what is in the lists', () => {
    expect(parse(geldi())).toEqual(geldi());
    expect(parse(gitti({ arac: ['taksi', 'taksi'], ara: ['Çarşı Camii'], foto: 3 }))).toEqual(gitti({ arac: ['taksi'], ara: ['Çarşı Camii'], foto: 3 }));
    expect(parse({ ...geldi(), ad: 'Biri', ip: '1.2.3.4' })).toEqual(geldi());
    // From a page that was opened before the donkey was no longer counted.
    expect(parse({ ...gitti(), esek: true })).toEqual(gitti());
  });
  it('may say how loading went, on phones only and in the same steps', () => {
    expect(parse(geldi({ a: [0, 1, 2, 3] }))).toEqual(geldi({ a: [0, 1, 2, 3] }));
    expect(parse(gitti({ h: false, s: -1, f: -1, a: [0, 1, -1, -1] }))).toEqual(gitti({ h: false, s: -1, f: -1, a: [0, 1, -1, -1] }));
    for (const a of [[0, 1, 2], [0, 1, 2, 9], [0, 1, 2, 3.5], [0, 1, 2, '3'], 'x', null]) expect(parse({ ...geldi(), a })).toBeNull();
    expect(parse(geldi({ c: 'bilgisayar', a: [0, 0, 0, 0] }))).toBeNull();
  });
  it('is refused when anything is nonsense', () => {
    for (const m of [null, [], 'x', { ...geldi(), t: 'x' }, { ...geldi(), b: 'Mozilla/5.0' }, { ...geldi(), y: 9 }, { ...geldi(), y: 1.5 }, { ...geldi(), k: 'x' }, { ...geldi(), v: '<b>' }, { ...gitti(), s: 99 }, { ...gitti(), foto: 1e6 }, { ...gitti(), foto: -1 }, { ...gitti(), arac: ['tank'] }, { ...gitti(), ara: 'x' }, { ...gitti(), ara: Array(6).fill('a b') }, { ...gitti(), h: false }]) expect(parse(m)).toBeNull();
    expect(ziyaretOku('{')).toBeNull();
    expect(ziyaretOku(JSON.stringify(gitti({ hata: ['x'.repeat(5000)] })))).toBeNull();
  });
  it('carries no numbers or addresses of people', () => {
    for (const s of ['0532 123 45 67', 'ali@ornek.com', 'www.ornek.com', 'https://x.y', '12345', '..', '', 5]) expect([s, temizAd(s)]).toEqual([s, '']);
    expect(temizAd(' 451.  Sokak\u202e ')).toBe('451. Sokak');
    expect([temizArama('GÜL Sokağı'), temizArama('IŞIK'), temizArama('gü')]).toEqual(['gül sokağı', 'ışık', '']);
    expect([...temizAd('uzun '.repeat(30))].length).toBeLessThanOrEqual(40);
    expect(temizHata('Failed to fetch https://biga.example.com/assets/index-AbCd1234.js?x=1 for ali@ornek.com 5321234567')).toBe('Failed to fetch index.js for [e-posta] #');
  });
});

describe('the browser side', () => {
  it('names the browser and forgets the rest', () => {
    const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
    expect(tarayici(`${ios} Mobile/22B83 Instagram 360.0`)).toBe('instagram');
    expect(tarayici(`${ios} Version/18.1 Mobile/15E148 Safari/604.1`)).toBe('safari');
    expect(tarayici(`${ios} CriOS/131.0 Mobile/15E148 Safari/604.1`)).toBe('chrome');
    expect(tarayici(`${ios} Mobile/15E148`)).toBe('uygulama');
    expect(tarayici('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36 Edg/143.0')).toBe('edge');
    expect(tarayici('curl/8')).toBe('diger');
  });
  it('sorts into steps', () => {
    expect([0, 59, 60, 1800, 9999].map((s) => basamak(s, SURE))).toEqual([0, 0, 1, 4, 4]);
    expect(basamak(ortanca([60, 10, 30]), KARE)).toBe(2);
    expect(uzunKalinan(new Map([['A', 5], ['B', 30], ['C', 90]]))).toEqual(['C', 'B']);
  });
});

describe('the counters', () => {
  let kept: Map<string, unknown>;
  let writes: number;
  const store = (): Depo => ({
    get: <T,>(k: string) => Promise.resolve(structuredClone(kept.get(k)) as T | undefined),
    list: <T,>({ prefix }: { prefix: string }) => Promise.resolve(new Map([...kept].filter(([k]) => k.startsWith(prefix))) as Map<string, T>),
    put: (e) => (writes++, Object.entries(e).forEach(([k, v]) => kept.set(k, structuredClone(v))), Promise.resolve()),
    delete: (keys) => (keys.forEach((k) => kept.delete(k)), Promise.resolve()),
  });
  let o: Olcum;
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    kept = new Map();
    writes = 0;
    o = new Olcum(store());
  });
  it('count each step of loading for itself, and how far those came who left', async () => {
    await o.say(geldi({ a: [0, 1, 2, 3] }), NOW);
    await o.say(geldi({ a: [0, 2, 2, 4] }), NOW);
    await o.say(gitti({ h: false, s: -1, f: -1, a: [0, 1, -1, -1] }), NOW);
    await o.say(gitti({ h: false, s: -1, f: -1, a: [-1, -1, -1, -1] }), NOW);
    await o.say(gitti({ h: false, s: -1, f: -1 }), NOW);
    const { n, yarida } = await o.ozet(1, NOW);
    expect(yarida).toBe(3);
    expect(n['adim-tabela']).toEqual([{ ad: '0', n: 2 }]);
    expect(n['adim-veri']).toEqual([{ ad: '1', n: 1 }, { ad: '2', n: 1 }]);
    expect(n['adim-evler']).toEqual([{ ad: '2', n: 2 }]);
    expect(n.kaldi).toEqual([{ ad: 'veri', n: 1 }, { ad: 'hic', n: 1 }]);
  });
  it('count visits, those who came through and those who left before', async () => {
    await o.say(geldi(), NOW);
    await o.say(gitti({ arac: ['taksi'], foto: 2 }), NOW);
    await o.say(geldi({ c: 'bilgisayar', b: 'chrome', k: 'orta', y: 0 }), NOW - DAY);
    await o.say(gitti({ h: false, s: -1, f: -1, hata: ['Error: WebGL'] }), NOW);
    const today = await o.ozet(1, NOW);
    expect(today).toMatchObject({ ziyaret: 2, ulasti: 1, yarida: 1, foto: 2 });
    expect(today.n).toMatchObject({ c: [{ ad: 'telefon', n: 2 }], s: [{ ad: '2', n: 1 }], arac: [{ ad: 'taksi', n: 1 }], k: [{ ad: 'telefon-2', n: 1 }] });
    // 15:30 UTC is half past six in Biga.
    expect(today.seri[18]).toEqual({ ad: '18:00', n: 2 });
    expect(today.hatalar).toMatchObject([{ v: '20261228120000', x: 'Error: WebGL', n: 1 }]);
    const week = await o.ozet(7, NOW);
    expect(week.ziyaret).toBe(3);
    expect(week.seri.map((r) => r.n)).toEqual([0, 0, 0, 0, 0, 1, 2]);
  });
  it('show a word from the second visit on', async () => {
    await o.say(gitti({ yok: ['gül sokak', 'ahmetin evi'], ara: ['Fırın'] }), NOW);
    await o.say(gitti({ yok: ['gül sokak'] }), NOW - 2 * DAY);
    expect(await o.ozet(1, NOW)).toMatchObject({ yok: [], ara: [] });
    expect((await o.ozet(7, NOW)).yok).toEqual([{ ad: 'gül sokak', n: 2 }]);
  });
  it('invented words and versions neither fill the store nor push out what many ask for', async () => {
    await o.say(gitti({ yok: ['gül sokak'] }), NOW);
    await o.say(gitti({ yok: ['gül sokak'] }), NOW);
    for (let i = 0; i < 600; i++) await o.say(gitti({ yok: [`uydurma ${i}`] }), NOW);
    for (let i = 0; i < 30; i++) await o.say(geldi({ v: String(20260101000000 + i) }), NOW);
    await o.say(gitti({ yok: ['__proto__', 'constructor'] }), NOW);
    await o.yaz();
    expect((kept.get(`gun:${gunAdi(NOW)}`) as { yok: Map<string, number> }).yok.size).toBeLessThanOrEqual(400);
    const s = await o.ozet(1, NOW);
    expect(s.yok).toEqual([{ ad: 'gül sokak', n: 2 }]);
    expect(s.n.v!.length).toBeLessThanOrEqual(13);
  });
  it('are written once for a rush, survive a sleep, and are gone after a month', async () => {
    for (let i = 0; i < 100; i++) await o.say(geldi(), NOW);
    expect(writes).toBe(0);
    await vi.advanceTimersByTimeAsync(5000);
    expect(writes).toBe(1);
    const later = new Olcum(store());
    await later.say(geldi(), NOW);
    expect((await later.ozet(1, NOW)).ziyaret).toBe(101);
    await later.temizle(NOW + 30 * DAY);
    expect([...kept.keys()].some((k) => k.startsWith('gun:'))).toBe(true);
    await later.temizle(NOW + 31 * DAY);
    expect([...kept.keys()].filter((k) => k.startsWith('gun:'))).toEqual([]);
  });
  it('have an end for one address in an hour, and nothing of it is written', async () => {
    let n = 0;
    for (let i = 0; i < 700; i++) if (o.izin('198.51.100.7', NOW)) n++;
    expect(n).toBe(600);
    expect(o.izin('198.51.100.8', NOW)).toBe(true);
    expect(o.izin('198.51.100.7', NOW + 3_600_000)).toBe(true);
    await o.say(geldi(), NOW);
    await o.yaz();
    expect(JSON.stringify([...kept], (_, v: unknown) => (v instanceof Map ? [...v] : v))).not.toContain('198.51');
  });
});
