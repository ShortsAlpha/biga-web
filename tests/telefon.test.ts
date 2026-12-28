import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STEP, forward, makeCar, stepCar, type Car } from '../client/src/game/car';
import { SPECS } from '../client/src/game/specs';
import { RUN, WALK, makeWalker, stepWalker } from '../client/src/game/walker';
import type { Ground } from '../client/src/game/worldApi';
import { bos as bomBos, karar, type Depo, type Kayit } from '../client/src/telefon/kutu';
import { TEL } from '../client/src/telefon/butce';
import { eksik, iosSurum, kademeSec, telefonMu, uygulama, type Cihaz } from '../client/src/telefon/cihaz';
import { Parmaklar, YARICAP, direksiyon, yuru } from '../client/src/telefon/parmak';
import { bayt, dokuBoyu } from '../client/src/telefon/glSayac';
import { genislet } from '../client/src/telefon/goz';
import { BASAMAK, ILK, Yonetici } from '../client/src/telefon/yonetici';
import { pack, roughen, smoothOut, unpack } from '../client/src/world/pack';

const flat: Ground = { groundAt: () => 0, collide: (x, z) => ({ x, z, hit: false, nx: 0, nz: 0 }) };
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const cihaz = (q: Partial<Cihaz>): Cihaz => ({ ua: IPHONE, kisa: 390, uzun: 844, oran: 3, parmak: true, dokunma: 5, bellek: undefined, cekirdek: 4, kart: 'Apple GPU', ...q });

describe('cihaz', () => {
  const android = (kart: string, bellek = 8) => cihaz({ ua: 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36', kisa: 384, uzun: 832, kart, bellek });
  it('telefonu bilgisayardan ayırır', () => {
    expect(telefonMu(cihaz({}))).toBe(true);
    expect(telefonMu(android('Mali-G68'))).toBe(true);
    // iPad kendini Mac gibi tanıtır; gerçek Mac'te parmak yoktur.
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
    expect(telefonMu(cihaz({ ua: mac, kisa: 834, uzun: 1194 }))).toBe(true);
    expect(telefonMu(cihaz({ ua: mac, kisa: 900, uzun: 1440, dokunma: 0, parmak: false }))).toBe(false);
    // Dokunmatik ekranlı dizüstü.
    expect(telefonMu(cihaz({ ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0', kisa: 864, uzun: 1536, dokunma: 10, parmak: false }))).toBe(false);
  });
  it('iPhone kuşağını ekrandan, Android’i karttan ve bellekten seçer', () => {
    for (const [k, u, n] of [[375, 667, 2], [414, 736, 1], [320, 568, 1], [375, 812, 2], [414, 896, 2], [390, 844, 3], [393, 852, 3], [428, 926, 3], [402, 874, 3], [440, 956, 3]] as const) expect(kademeSec(cihaz({ kisa: k, uzun: u })), `${k}x${u}`).toBe(n);
    expect(kademeSec(android('ANGLE (Qualcomm, Adreno (TM) 740, OpenGL ES 3.2)'))).toBe(3);
    expect(kademeSec(android('ANGLE (Qualcomm, Adreno (TM) 619, OpenGL ES 3.2)'))).toBe(2);
    expect(kademeSec(android('Adreno (TM) 506'))).toBe(1);
    expect(kademeSec(android('ANGLE (ARM, Mali-G68 MC4, OpenGL ES 3.2)'))).toBe(2);
    expect(kademeSec(android('Mali-G715-Immortalis MC11'))).toBe(3);
    expect(kademeSec(android('Adreno (TM) 740', 4))).toBe(2);
    expect(kademeSec(android('Mali-G57', 2))).toBe(1);
    expect(kademeSec(android(''))).toBe(2);
  });
  it('tarayıcıyı ve eksiği bilir', () => {
    expect(uygulama(`${IPHONE} Instagram 361.0.0.35.82 (iPhone15,2; iOS 18_5; tr_TR; tr; scale=3.00; 1179x2556)`)).toBe('Instagram');
    expect(uygulama(IPHONE)).toBe('');
    expect(iosSurum(cihaz({}))).toBeCloseTo(18.05);
    const tam = { webgl2: true, doku: 16384, katman: 2048, birim: 16, acma: true, tuval: true };
    expect(eksik(tam)).toBe('');
    expect(eksik({ ...tam, webgl2: false })).toBe('webgl');
    expect(eksik({ ...tam, acma: false })).toBe('eski');
    expect(eksik({ ...tam, doku: 2048 })).toBe('kart');
  });
  it('işçide ve sınamada kapalıdır, bilgisayarda hiçbir pay değişmez', () => {
    expect(TEL.on).toBe(false);
    expect(new Set(Object.values(TEL.pay))).toEqual(new Set([1]));
  });
});

describe('merdiven', () => {
  const bos = (): Depo => ({ ...bomBos(), surum: 'dev' });
  const T = 1_800_000_000_000;
  const kayit = (q: Partial<Kayit>): Kayit => ({ t: T, son: T + 20_000, seviye: 1, hal: 'yukleniyor', oyun: 0, cihaz: '', iz: [], ...q });
  /** Art arda açılışlar: her birinin nasıl bittiği. */
  const sur = (d: Depo, ...son: Partial<Kayit>[]) => {
    const iz: string[] = [];
    let t = T;
    for (const s of [...son, null]) {
      const k = karar(d, t, 1, 3);
      iz.push(k.dur ? 'dur' : String(k.seviye));
      if (!s) break;
      d = { ...k.depo, simdi: k.dur ? null : kayit({ seviye: k.seviye, t, son: t + 20_000, ...s }) };
      t += 30_000;
    }
    return iz;
  };
  const ol: Partial<Kayit> = { hal: 'yukleniyor' }, iyi: Partial<Kayit> = { hal: 'gizli', oyun: 200 }, kisa: Partial<Kayit> = { hal: 'gizli', oyun: 3 };
  it('bir kez yarıda kalınca en hafifi açar, ikincide kendiliğinden açmaz', () => {
    expect(sur(bos(), ol, ol, kisa)).toEqual(['1', '0', 'dur', 'dur']);
  });
  it('kapatılan ya da arkaya giden sayfayı yarıda kalmış saymaz', () => {
    expect(sur(bos(), kisa, kisa, kisa)).toEqual(['1', '1', '1', '1']);
  });
  it('en hafifi de ölürse hemen durur', () => {
    const k = karar({ ...bos(), seviye: 0, simdi: kayit({ seviye: 0 }) }, T + 30_000, 1, 3);
    expect(k.dur).toBe(true);
    // Elle yenilemek yeniden başlatmaz; düğme başlatır, sağlam bir oyun da engeli kaldırır.
    expect(karar(k.depo, T + 40_000, 1, 3).dur).toBe(true);
    const z = karar({ ...k.depo, zorla: true }, T + 50_000, 1, 3);
    expect(z.dur).toBe(false);
    expect(karar({ ...z.depo, simdi: kayit({ seviye: 0, hal: 'gizli', oyun: 90, son: T + 200_000 }) }, T + 300_000, 1, 3).dur).toBe(false);
  });
  it('iki sağlam oyundan sonra bir basamak çıkar; orada ölürse bir hafta çıkmaz', () => {
    expect(sur(bos(), iyi, iyi, kisa)).toEqual(['1', '1', '2', '2']);
    const k = karar({ ...bos(), seviye: 2, simdi: kayit({ seviye: 2 }) }, T + 30_000, 1, 3);
    expect([k.seviye, k.yeni, k.depo.tavan]).toEqual([0, true, 1]);
    const d = { ...k.depo, seviye: 3 as const };
    expect(karar(d, T + 86_400_000, 1, 3).seviye).toBe(1);
    expect(karar(d, T + 8 * 86_400_000, 1, 3).seviye).toBe(3);
  });
  it('uzun süre iyi giden oyundan sonraki kopma yeniden bir sayılır', () => {
    const k = karar({ ...bos(), olum: 1, olumT: T, seviye: 1, simdi: kayit({ hal: 'oynuyor', oyun: 300 }) }, T + 30_000, 1, 3);
    expect([k.depo.olum, k.dur, k.seviye]).toEqual([1, false, 0]);
  });
  it('oyuncu isterse en hafifiyle bir kez daha dener', () => {
    const k = karar({ ...bos(), olum: 2, olumT: T, seviye: 0, zorla: true }, T + 30_000, 1, 3);
    expect([k.dur, k.seviye]).toEqual([false, 0]);
    expect(karar({ ...k.depo, simdi: kayit({ seviye: 0 }) }, T + 60_000, 1, 3).dur).toBe(true);
  });
  const betik = readFileSync('client/public/kapi.js', 'utf8');
    /** kapi.js'i sahte bir sayfada çalıştırır. */
    const kos = (d: Depo, simdi: number, arama = '') => {
      const kutu = new Map([['biga-kutu', JSON.stringify(d)]]);
      let dur = 0;
      const el = (): Record<string, unknown> => ({ appendChild() {}, insertBefore() {}, setAttribute() {}, style: {} });
      class Saat extends Date { getTime() { return simdi; } }
      const window: Record<string, unknown> = {};
      new Function('window', 'document', 'localStorage', 'sessionStorage', 'location', 'navigator', 'Date', 'DecompressionStream', betik)(
        window, { getElementById: () => null, createElement: (n: string) => (n === 'script' ? { noModule: true } : el()), createTextNode: () => ({}), head: el(), body: el(), documentElement: el(), readyState: 'loading', write: () => dur++, addEventListener() {} },
        { getItem: (k: string) => kutu.get(k) ?? null, setItem: (k: string, v: string) => kutu.set(k, v), removeItem: (k: string) => kutu.delete(k) }, { getItem: () => null, setItem() {}, removeItem() {} }, { search: arama, pathname: '/', hash: '', protocol: 'https:', host: 'x' }, {}, Saat, class {});
      return { dur: dur > 0, depo: JSON.parse(kutu.get('biga-kutu')!) as Depo };
    };
  /** Telefondaki sıra: önce küçük betik, o geçirirse oyunun kendi kararı ve yeni bir kayıt. `son`: bu açılış nasıl bitti. */
  const sayfa = (d: Depo, simdi: number, son: Partial<Kayit> | null): { acildi: boolean; d: Depo } => {
    const k = kos(d, simdi);
    if (k.dur) return { acildi: false, d: k.depo };
    const q = karar(k.depo, simdi, 0, 3);
    return { acildi: !q.dur, d: { ...q.depo, simdi: son && kayit({ seviye: q.seviye, t: simdi, son: simdi + 5000, ...son }) } };
  };
  /** 6.1'de en hafifi oynarken ölmüş, düz sayfada kalmış telefon. */
  const eski = (): Depo => { const { surum: _, ...d } = bos(); void _; return { ...d, seviye: 0, olum: 2, olumT: T, durdu: true, tavan: 0, tavanT: T, yarim: kayit({ seviye: 0, hal: 'oynuyor', oyun: 30, iz: ['1', '2', '3', '4', 'araba'] }) }; };
  it('yeni sürüm eskisinde ölen telefonu kapıda bırakmaz, son kaydı saklar', () => {
    const a = sayfa(eski(), T + 60_000, null);
    expect([a.acildi, a.d.durdu, a.d.olum, a.d.tavan, a.d.surum, a.d.yarim?.iz.at(-1)]).toEqual([true, false, 0, 3, 'dev', 'araba']);
    // Eski sürüm tam ölmüşken gelen yenisi de baştan başlar; o ölüm yalnız okunur.
    const b = sayfa({ ...eski(), surum: '20261228165100', simdi: kayit({ seviye: 0, son: T + 59_000, iz: ['son'] }) }, T + 60_000, null);
    expect([b.acildi, b.d.olum, b.d.yarim?.iz.at(-1)]).toEqual([true, 0, 'son']);
  });
  it('en hafifinde haber vermeden kapatılan sayfa sonra yine açılır, gerçek çöküş durdurur', () => {
    const DK = 60_000, acik = { hal: 'oynuyor' as const, oyun: 45 };
    // Instagram penceresi kapatıldı, beş dakika sonra yine açıldı; bekletilmez, basamağı da düşmez. Günde kaç kez olursa olsun.
    let q = sayfa(bos(), T, acik);
    for (let i = 1; i <= 4; i++) (q = sayfa(q.d, T + i * 15 * DK, acik)), expect([q.acildi, q.d.durdu, q.d.olum, q.d.tavan], String(i)).toEqual([true, false, 1, 3]);
    expect(sayfa(sayfa(bos(), T, acik).d, T + 5 * DK, null).acildi).toBe(true);
    expect(karar(sayfa(bos(), T, acik).d, T + 5 * DK, 0, 3).yeni).toBe(false);
    // Çöktü, Safari üç saniyede yeniledi.
    expect(sayfa(sayfa(bos(), T, acik).d, T + 8_000, null).acildi).toBe(false);
    // İki çöküş iki dakika arayla, arada ve sonra elle açılmış; ikincisi bir dakikadan uzun oynanmış olsa da.
    for (const oyun of [0, 45, 90]) {
      const ilk = sayfa(bos(), T, { hal: 'yukleniyor' }), iki = sayfa(ilk.d, T + 45_000, { hal: 'oynuyor', oyun, son: T + 5_000 + 2 * DK });
      expect(iki.acildi).toBe(true);
      const uc = sayfa(iki.d, T + 4 * DK, null);
      expect([uc.acildi, uc.d.durdu]).toEqual([false, true]);
      // Düğme her zaman içeri alır.
      expect(sayfa({ ...uc.d, zorla: true, simdi: null }, T + 5 * DK, null).acildi).toBe(true);
    }
  });
  it('oyuncunun isteğiyle açılan sayfayı zararsız bir yenileme kapatmaz, yeni bir ölüm kapatır', () => {
    for (const olum of [1, 2, 5]) {
      const dur: Depo = { ...eski(), surum: 'dev', olum };
      expect(sayfa(dur, T + 60_000, null).acildi).toBe(false);
      // Düğme; sonra sırayla: kopan bağlantı ya da eksik dosya, sayfayı çekerek yenileme, kayıt başlamadan yenileme, arkadan dönüş.
      let q = sayfa({ ...dur, zorla: true, simdi: null }, T + 70_000, { hal: 'gizli' }), t = T + 80_000;
      expect([q.acildi, q.d.durdu]).toEqual([true, false]);
      for (const son of [{ hal: 'gizli' as const, oyun: 40 }, null, { hal: 'gizli' as const }, null, { hal: 'yukleniyor' as const }]) (q = sayfa(q.d, (t += 10_000), son)), expect(q.acildi, `${olum} ${t}`).toBe(true);
      // Sonuncusu yarıda kaldı.
      expect(sayfa(q.d, t + 10_000, null).acildi).toBe(false);
    }
  });
  it('sayfanın başındaki küçük betik aynı kararı verir, oyunu hiç yüklemeden', () => {
    let kez = 0;
    for (const seviye of [0, 1, 2] as const) for (const hal of ['yukleniyor', 'oynuyor', 'gizli'] as const) for (const oyun of [0, 30, 90]) for (const olum of [0, 1, 2]) for (const durdu of [false, true]) for (const zorla of [false, true]) for (const once of [3_000, 30_000, 90_000_000]) {
      const d: Depo = { ...bos(), seviye, olum, olumT: T - 60_000, durdu, zorla, simdi: kayit({ seviye, hal, oyun, son: T }) }, simdi = T + once;
      const a = karar(d, simdi, 0, 3), b = kos(d, simdi);
      expect(b.dur, JSON.stringify({ seviye, hal, oyun, olum, durdu, zorla, once })).toBe(a.dur);
      // Durduysa kayıt da aynı kalır: sonraki açılışta oyunun kendi kararı değişmez.
      if (a.dur) expect([b.depo.olum, b.depo.durdu, b.depo.seviye, b.depo.tavan, b.depo.simdi, b.depo.yarim]).toEqual([a.depo.olum, a.depo.durdu, a.depo.seviye, a.depo.tavan, null, a.depo.yarim]);
      if (a.dur) expect(b.depo.olumS).toBe(a.depo.olumS);
      kez++;
    }
    expect(kez).toBe(972);
    // Yeniden başlarken ölen kısa kayıt, arabada ölenin üstüne yazılmaz; oyunun ve betiğin ikisi de böyle yapar.
    const araba = kayit({ seviye: 0, iz: ['1', '2', '3', '4', 'bindi golf8'] }), d: Depo = { ...bos(), olum: 1, olumT: T, yarim: araba, simdi: kayit({ seviye: 0, son: T, iz: ['bekleme'] }) };
    expect(karar(structuredClone(d), T + 1000, 0, 3).depo.yarim?.iz.at(-1)).toBe('bindi golf8');
    expect(kos(d, T + 1000).depo.yarim?.iz.at(-1)).toBe('bindi golf8');
    expect(kos({ ...bos(), durdu: true, olumT: T }, T + 1000, '?telefon=0').dur).toBe(false);
  });
  it('bir gün sonra eski kopmaları unutur', () => {
    expect(karar({ ...bos(), olum: 2, olumT: T, seviye: 0 }, T + 2 * 86_400_000, 1, 3).dur).toBe(false);
  });
});

describe('ekran ve dosya', () => {
  it('dik telefonda görüş açılır, bilgisayarda değişmez', () => {
    expect(genislet(60, 16 / 9)).toBe(60);
    expect(genislet(60, 1)).toBe(60);
    const dik = genislet(60, 390 / 844);
    expect(dik).toBeGreaterThan(70);
    expect(dik).toBeLessThanOrEqual(78);
    expect(genislet(77, 390 / 844)).toBeLessThan(90);
  });
  it('ayrılan belleği doğru sayar', () => {
    expect(dokuBoyu(512, 512, 18, 10, bayt(0x8058), true)).toBe((18 * 4 * (4 ** 10 - 1)) / 3);
    expect(dokuBoyu(2048, 2048, 1, 1, bayt(0x8229), true)).toBe(2048 * 2048);
  });
  it('yükseklikler küçük yazılır ve bire bir geri gelir', () => {
    const w = 37, a = Int16Array.from({ length: w * 29 }, (_, i) => (i % 91 ? Math.round(3000 * Math.sin(i / 40) + (i % 7)) : i % 2 ? 32767 : -32768));
    expect(roughen(smoothOut(a, w), w)).toEqual(a);
    const b = pack({ grid: { a, cols: w }, q: Float32Array.of(1, 2.5), s: 'x' }, new Map([[a, w]]));
    const o = unpack<{ grid: { a: Int16Array; cols: number }; q: Float32Array; s: string }>(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    expect(o.grid.a).toEqual(a);
    expect([o.grid.cols, o.s, ...o.q]).toEqual([w, 'x', 1, 2.5]);
  });
});

describe('yönetici', () => {
  const sur = (y: Yonetici, kare: (b: number) => number, saniye: number) => {
    const iz: number[] = [];
    for (let t = 0; t < saniye;) {
      const k = kare(y.basamak);
      if (y.gecen(k)) iz.push(y.basamak);
      t += k;
    }
    return iz;
  };
  it('yavaş telefonda iner, 30 kareyi bulunca durur', () => {
    const y = new Yonetici();
    const iz = sur(y, (b) => 0.052 * BASAMAK[b]!.piksel, 60);
    expect(iz.length).toBeGreaterThan(0);
    expect(0.052 * BASAMAK[y.basamak]!.piksel).toBeLessThan(0.038);
    expect(new Set(iz).size).toBe(iz.length); // gidip gelmez
  });
  it('düşük güç kipindeki sabit 30 kareyi yavaşlık saymaz', () => {
    const y = new Yonetici();
    expect(sur(y, () => 1 / 30, 120)).toEqual([]);
    expect(y.basamak).toBe(ILK);
  });
  it('bol gücü olan telefonda çıkar, tek tük takılmaya aldırmaz', () => {
    const y = new Yonetici();
    let n = 0;
    sur(y, () => (++n % 30 ? 1 / 60 : 0.3), 60);
    expect(y.basamak).toBe(0);
  });
  it('ısınıp yavaşlayan telefonda basamaklar arasında gidip gelmez', () => {
    const y = new Yonetici();
    // Üst basamak 45 ms, alttaki 16 ms: çıkınca hep yavaşlar.
    const iz = sur(y, (b) => (b < 2 ? 0.045 : 1 / 60), 900);
    expect(iz.length).toBeLessThan(12);
    expect(y.basamak).toBeGreaterThanOrEqual(1);
  });
  it('en hafifin altına inmez, ışınlanınca bekler', () => {
    const y = new Yonetici();
    sur(y, () => 0.12, 60);
    expect(y.basamak).toBe(BASAMAK.length - 1);
    const z = new Yonetici();
    z.bekle(5);
    expect(sur(z, () => 0.1, 4)).toEqual([]);
  });
});

describe('parmaklar', () => {
  it('çubuk klavyenin iki hızını verir, yönü serbesttir', () => {
    for (const [cek, top] of [[0.6, WALK], [1, RUN]] as const)
      for (let a = 0; a < 6.28; a += 0.4) {
        const p = new Parmaklar();
        p.bas(1, 'cubuk', 100, 500);
        p.git(1, 100 + Math.sin(a) * YARICAP * cek, 500 - Math.cos(a) * YARICAP * cek);
        const { guc } = p.al();
        const g = (k: string) => guc.get(k) ?? 0;
        const [f, r] = [g('KeyW') - g('KeyS'), g('KeyD') - g('KeyA')];
        // Game.simulate ile aynı hesap.
        const l = Math.hypot(f, r) || 1;
        const w = makeWalker(0, 0, 0, 0);
        for (let i = 0; i < 2 / STEP; i++) stepWalker(w, { dx: r / l, dz: -f / l, run: !!g('ShiftLeft'), jump: false }, flat, [], null, STEP);
        expect(Math.hypot(w.vx, w.vz)).toBeCloseTo(top, 1);
        expect(Math.atan2(w.vx, -w.vz)).toBeCloseTo(a > Math.PI ? a - 2 * Math.PI : a, 1);
      }
  });
  it('titreyen parmak yürütmez, koşu sınırında titremez', () => {
    expect(yuru(0.1, 0.05, false)).toEqual({ ileri: 0, yana: 0, kos: false });
    expect(yuru(0, -0.8, false).kos).toBe(false);
    expect(yuru(0, -0.8, true).kos).toBe(true);
    expect(yuru(0, -0.7, true).kos).toBe(false);
  });
  it('aynı anda yürür, bakar ve yakınlaşır', () => {
    const p = new Parmaklar();
    p.bas(1, 'cubuk', 90, 600);
    p.bas(2, 'bak', 300, 400);
    p.git(1, 90, 560);
    p.git(2, 320, 390);
    let t = p.al();
    expect(t.guc.get('KeyW')).toBeCloseTo(1);
    expect([t.dx, t.dy, t.bakiyor]).toEqual([20, -10, true]);
    expect(p.al().dx).toBe(0); // bir kez verilir
    p.bas(3, 'bak', 340, 390); // iki parmak: bakmaz, yakınlaşır
    p.git(3, 400, 390);
    t = p.al();
    expect(t.dx).toBe(0);
    expect(t.yakin).toBeLessThan(0);
    expect(t.guc.get('KeyW')).toBeCloseTo(1);
    p.kalk(1);
    expect(p.al().guc.size).toBe(0);
    p.birak();
    expect(p.sayi).toBe(0);
  });
  it('ikinci parmak çubuğu çalmaz, uzağa kayan parmak çubuğu götürür', () => {
    const p = new Parmaklar();
    p.bas(1, 'cubuk', 90, 600);
    p.bas(2, 'cubuk', 40, 640);
    expect(p.yeri(2)).toBe('bak');
    p.git(1, 90, 300);
    expect(p.cubuk!.y).toBeLessThan(600);
    p.git(1, 90, 300 + YARICAP * 3);
    expect(p.al().guc.get('KeyS')).toBeCloseTo(1);
  });
  it('gazdan frene kayar, direksiyon bırakılınca ortalanır', () => {
    const p = new Parmaklar();
    p.arac = true;
    p.bas(1, 'cubuk', 90, 600);
    p.git(1, 90 - YARICAP / 2, 640);
    p.bas(2, 'gaz', 340, 600);
    const { guc } = p.al();
    expect(guc.get('KeyW')).toBe(1);
    expect(guc.get('KeyA')).toBeGreaterThan(0.2);
    expect(guc.get('KeyA')).toBeLessThan(0.6);
    p.tasi(2, 'fren');
    expect(p.al().guc.get('KeyS')).toBe(1);
    p.kalk(1);
    expect(p.al().guc.has('KeyA')).toBe(false);
    p.birak();
    p.bas(3, 'sol', 40, 600);
    expect(p.al().guc.get('KeyA')).toBe(1);
  });
});

/** Aynı sürücü (0,18 sn gecikmeyle) aynı kıvrımlı yolda: çubukla mı, iki düğmeyle mi daha düzgün gider? */
describe('direksiyon', () => {
  const surucu = (cubuk: boolean) => {
    const c: Car = makeCar(SPECS.sedan, 0, 0, 0, 0);
    const yol = (z: number) => 7 * Math.sin(-z / 32);
    const gorulen: number[] = [];
    let [hata, salla, onceki, n] = [0, 0, 0, 0];
    for (let t = 0; t < 40; t += STEP) {
      const v = forward(c), on = 5 + v * 0.75;
      const [hx, hz] = [c.x - Math.sin(c.yaw) * on, c.z - Math.cos(c.yaw) * on];
      const hedef = Math.atan2(c.x - yol(hz), c.z - hz); // yaw 0 = -z
      void hx;
      gorulen.push(Math.atan2(Math.sin(hedef - c.yaw), Math.cos(hedef - c.yaw)));
      const g = gorulen[Math.max(0, gorulen.length - 1 - Math.round(0.18 / STEP))]!;
      const steer = cubuk ? direksiyon(-Math.max(-1, Math.min(1, g * 3.2))) : Math.abs(g) > 0.05 ? Math.sign(g) : 0;
      stepCar(c, { throttle: v < 13 ? 1 : 0, steer, hand: false }, flat);
      if (t > 5) (hata += Math.abs(c.x - yol(c.z))), (salla += Math.abs(c.w - onceki) / STEP), n++;
      onceki = c.w;
    }
    return { hata: hata / n, salla: salla / n };
  };
  it('çubuk iki düğmeden daha düzgün sürer', () => {
    const [a, b] = [surucu(true), surucu(false)];
    console.info('çubuk', a, 'düğme', b);
    expect(a.hata).toBeLessThan(2.5);
    expect(a.salla).toBeLessThan(b.salla);
  });
});
