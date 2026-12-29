import { expect, it } from 'vitest';
import { gridAt } from '../client/src/world/surface';

it('telefonda santimetre olarak kalan yükseklikler aynı zemini verir', () => {
  const cm = Int16Array.from({ length: 36 }, (_, i) => Math.round(Math.sin(i * 1.7) * 900)), g = { cols: 6, rows: 6, minX: -10, minZ: 5 };
  for (let i = 0; i < 200; i++) {
    const x = -10 + (i * 0.37) % 25, z = 5 + (i * 0.91) % 25;
    expect(gridAt({ ...g, a: cm, u: 0.01 }, x, z)).toBeCloseTo(gridAt({ ...g, a: Float32Array.from(cm, (v) => v / 100) }, x, z), 4);
  }
});
