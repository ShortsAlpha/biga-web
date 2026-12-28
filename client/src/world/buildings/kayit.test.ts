// Cephe kayıtları: derlenen dosya güncel mi, kaydı olan her bina üç uzaklıkta da çiziliyor mu, üçgen sayısı makul mü.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { WorldData } from '@shared/world';
import { describe, expect, it } from 'vitest';
import { newOut } from './geo';
import { kayitli, type Kayit } from './kayit';
import { prepare } from './prep';
import { landmarkFor } from './registry';
import type { Kati } from './builder';

const ROOT = join(import.meta.dirname, '../../../..');
const VERI = JSON.parse(readFileSync(join(ROOT, 'client/src/world/cepheler.json'), 'utf8')) as Record<string, Kayit[]>;
describe('cephe kayıtları', () => {
  it('tools/cepheler ile aynı', () => {
    const d = mkdtempSync(join(tmpdir(), 'biga-cephe-'));
    try {
      execFileSync(process.execPath, [join(ROOT, 'tools/cepheler/derle.mjs'), `--cikti=${d}`], { stdio: 'pipe' });
      expect(JSON.parse(readFileSync(join(d, 'cepheler.json'), 'utf8'))).toEqual(VERI);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 60_000);
  it('her bina çizilir', () => {
    const W = JSON.parse(readFileSync(join(ROOT, 'client/public/world/world.json'), 'utf8')) as WorldData;
    const B = W.buildings.filter((b) => b.id in VERI);
    expect(B.length).toBe(Object.keys(VERI).length);
    const bad: string[] = [];
    for (const P of prepare(B, new Float32Array(B.reduce((s, b) => s + b.p.length / 2, 0)))) for (const lod of [0, 1, 2]) {
      const o = newOut(); const sink: Kati[] = [];
      kayitli(P.b.id)!({ o, P, lod, places: W.places, hAt: () => 0, solidRing: (p) => { sink.push({ p }); }, zeminKat() {}, onRoad: () => false });
      const n = (o.solid.ni + o.cut.ni + o.text.ni) / 3, v = o.solid.raw().position;
      if (v.some((q) => !Number.isFinite(q))) bad.push(`${P.b.id} sayı değil`);
      if (n < 8 || n > [26_000, 14_000, 2_500][lod]!) bad.push(`${P.b.id} lod ${lod}: ${n} üçgen`);
    }
    expect(bad).toEqual([]);
  }, 60_000);
  it('çarşının elle yapılmış yapıları çizilir, Sağlık Lokali yoktur', () => {
    const W = JSON.parse(readFileSync(join(ROOT, 'client/public/world/world.json'), 'utf8')) as WorldData, id = ['w1323975170', 'w1323975862', 'w1258522292', 'm658009c1b8'], B = W.buildings.filter((b) => id.includes(b.id));
    expect(B.length).toBe(id.length); expect(W.places.some((p) => p.name === 'Sağlık Lokali')).toBe(false);
    for (const P of prepare(B, new Float32Array(B.reduce((s, b) => s + b.p.length / 2, 0)))) for (const lod of [0, 1, 2]) {
      const o = newOut(); landmarkFor(P)!({ o, P, lod, places: W.places, hAt: () => 0, solidRing() {}, zeminKat() {}, onRoad: () => false });
      const n = (o.solid.ni + o.cut.ni + o.text.ni) / 3; expect(n, `${P.b.id} ${lod}`).toBeGreaterThan(50); expect(o.solid.raw().position.some((q) => !Number.isFinite(q)), P.b.id).toBe(false);
      if (lod === 0) console.log(P.b.id, n);
    }
  }, 60_000);
});
