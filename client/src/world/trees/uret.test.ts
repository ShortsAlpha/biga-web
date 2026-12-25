import { expect, test } from 'vitest';
import { LEAF_MEAN } from './ort';
import { buildModels, GREEN_SHAPES, LAYER, TREE_SHAPES } from './uret';

const KINDS = ['cinar', 'fistikcami', 'cam', 'sedir', 'ladin', 'servi', 'palmiye', 'akcaagac', 'ihlamur', 'kavak', 'sogut', 'akasya', 'zeytin', 'meyve', 'fidan'];

test('her türün en az iki biçimi, her katmanın rengi var', () => {
  for (const k of KINDS) expect(TREE_SHAPES.filter((s) => s.name === k).length, k).toBeGreaterThan(1);
  expect(LEAF_MEAN.length).toBe(Object.keys(LAYER).length);
});
test('ağ sağlam, aynı tohumla aynı ve bütçe içinde', () => {
  const only = ['fistikcami', 'fidan', 'servi', 'palmiye'], a = buildModels(TREE_SHAPES, 11, 1, only), b = buildModels(TREE_SHAPES, 11, 1, only); expect(a.pos).toEqual(b.pos);
  expect(a.pos.every(Number.isFinite)).toBe(true); const n = a.pos.length / 3; expect(a.idx.every((i) => i < n)).toBe(true);
  for (const m of a.models) { expect(m.near[1] / 3).toBeLessThan(30000); expect(m.mid[1] / 3).toBeLessThan(7000); expect(m.mid[1]).toBeLessThan(m.near[1] * 0.6); expect(m.h).toBeGreaterThan(1); expect(m.box[1]).toBeGreaterThan(m.h * 0.45); }
}, 60_000);
test('budanmış bitkiler ölçüsünde', () => { for (const m of buildModels(GREEN_SHAPES).models) { expect(m.h, m.name).toBeLessThan(3.2); expect(m.r, m.name).toBeLessThan(1.6); } }, 60_000);
