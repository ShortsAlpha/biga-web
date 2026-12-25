// Notes about what is wrong in the town, written out for tools/bina.mjs and whoever corrects the data.
// Only types are imported and nothing needs translating, so that Node can read this file as it is (tools/duzeltmeler.mjs).
import type { Fix } from './protocol';

const WINDS = ['kuzey', 'kuzeydogu', 'dogu', 'guneydogu', 'guney', 'guneybati', 'bati', 'kuzeybati'];
const r = (v: number, k: number) => Math.round(v * k) / k;

export function exportFixes(list: readonly Fix[], now: number): object {
  return {
    olusturma: new Date(now).toISOString(),
    adet: list.length,
    aciklama: 'Oyunda "Binayı düzelt" (B) ile yazılanlar. bina: tools/bina.mjs kimliği, null ise nokta. dogrusu: olması gereken değer ("-": artık yok). kenar: bakılan duvarın kenar numarası, oran 0..1.',
    duzeltmeler: list.map((f) => ({
      kimlik: f.id,
      konu: f.k,
      bina: f.b || null,
      dogrusu: f.v || null,
      dukkan: f.s || null,
      metin: f.x || null,
      nokta: { x: r(f.at[0], 10), y: r(f.at[1], 10), z: r(f.at[2], 10), enlem: r(40.227 - f.at[2] / 111039, 1e6), boylam: r(27.2428 + f.at[0] / 85111, 1e6) },
      ...(f.e >= 0 ? { kenar: f.e, oran: r(f.t, 100) } : {}),
      oyuncu: { ad: f.n, x: f.p[0], y: f.p[1], z: f.p[2], yaw: f.p[3], egim: f.p[4], baktigi: WINDS[Math.round((((-f.p[3] * 180) / Math.PI + 720) % 360) / 45) % 8] },
      simdiki: f.now && { kat: f.now.f, yukseklik: f.now.h, tur: f.now.kind, kaplama: f.now.look || null, duvar: f.now.wc, cati: f.now.roof, catiRengi: f.now.rc, ad: f.now.name || null, tabelalar: f.now.signs || null },
      zaman: new Date(f.c).toISOString(),
      komut: f.b ? `node tools/bina.mjs ${f.b}` : `node tools/bina.mjs ${r(f.at[0], 10)} ${r(f.at[2], 10)}`,
    })),
  };
}
