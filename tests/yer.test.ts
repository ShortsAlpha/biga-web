import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Kit, made } from '../client/src/world/kit';
import { kitGeometry, smallGeometry } from '../client/src/world/models';
import { unpack } from '../client/src/world/pack';
import { forPhones, half, shrink, type PartFile } from '../client/src/world/yer';
import type { Baked } from '../client/src/world/bake';

const FILE = 'client/public/zemin/zemin.bin';
const open = (b: Uint8Array) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

describe('telefonun küçük ağı', () => {
  const k = new Kit();
  k.box(3, 1, -2, 0.4, 1.2, 0.2, made(0x8a8d90, 'leaf'), 0.7);
  k.tube([0, 0, 0], [1, 4, 0.3], 0.1, 0.05, made(0x102030, 'leaf'), 7);
  const d = k.done(), big = kitGeometry(d), small = smallGeometry(shrink(d)), ix = small.index!;
  it('bilgisayardakiyle aynı üçgenleri çizer', () => {
    expect(ix.count).toBe(big.getAttribute('position').count);
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = 0; i < ix.count; i++) {
      const j = ix.getX(i);
      for (const [name, most] of [['position', 0], ['normal', 0.012], ['color', 0.004]] as const) expect(a.fromBufferAttribute(big.getAttribute(name), i).distanceTo(b.fromBufferAttribute(small.getAttribute(name), j))).toBeLessThanOrEqual(most);
      expect(small.getAttribute('mt').getX(j)).toBe(big.getAttribute('mt').getX(i));
    }
  });
});
it('lamba haritası yarıya iner', () => expect([...half(Uint8Array.from([0, 4, 100, 100, 9, 8, 4, 0, 100, 100, 9, 8]), 6, 2)]).toEqual([2, 100, 9]));

describe.skipIf(!existsSync(FILE))('telefonun zemini', () => {
  const raw = open(gunzipSync(readFileSync(FILE))), b = unpack<Baked>(raw), y = forPhones(raw), s = unpack<Baked>(open(y.start));
  it('aynı şehirdir: anahtar, yükseklik, köprü, duvar, ağaç ve eşya yerinde', () => {
    expect([s.key, s.tiles, s.decks.length, s.frame.walls.length, s.frame.piers.length]).toEqual([b.key, b.tiles, b.decks.length, b.frame.walls.length, b.frame.piers.length]);
    expect(Buffer.from(s.grid.a.buffer, s.grid.a.byteOffset, s.grid.a.byteLength).equals(Buffer.from(b.grid.a.buffer, b.grid.a.byteOffset, b.grid.a.byteLength))).toBe(true);
    expect(s.layout.trees.length).toBe(b.layout.trees.length);
    let worst = 0;
    for (let i = 0; i < b.layout.trees.length; i++) worst = Math.max(worst, Math.abs(s.layout.trees[i]! - b.layout.trees[i]!));
    for (const [k, a] of Object.entries(b.layout.items)) for (let i = 0; i < a!.length; i++) worst = Math.max(worst, Math.abs(s.layout.items[k as keyof typeof s.layout.items]![i]! - a![i]!));
    expect(worst).toBeLessThan(0.003);
  });
  it('her yapı kendi dosyasında ve eksiksiz, başlangıçta yok', () => {
    expect(y.parts.length).toBe(b.frame.parts.length);
    y.parts.forEach((q, i) => {
      const p = unpack<PartFile>(open(q)), o = b.frame.parts[i]!;
      expect([p.ground.idx.length, p.paint?.idx.length ?? 0, p.kit?.idx.length ?? 0, !!p.panels]).toEqual([o.ground.idx.length, o.paint?.idx.length ?? 0, o.kit.pos.length / 3, !!o.panels]);
      expect((s.frame.parts[i] as { ground?: unknown }).ground).toBeUndefined();
      expect(s.frame.parts[i]!.water?.pos.length).toBe(o.water?.pos.length);
    });
  });
  it('başlangıcın belleği üçte birin altında', () => expect(y.start.length).toBeLessThan(raw.byteLength / 3));
});
