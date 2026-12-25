/** Modelleri düğümde kurup dosyaya yazar; döner tabla sayfası beklemeden açılsın diye (yalnız deneme, oyun kullanmaz). */
import type * as THREE from 'three';
import { buildCar, buildWheel } from '../../carbody';
import type { CarKind } from '../../../specs';
import type { Level } from '../body';

type Write = (name: string, head: unknown, arrays: ArrayBufferView[]) => void;
const NAMES = ['position', 'normal', 'aCol', 'aStuff', 'aMove'];
const list = (g: THREE.BufferGeometry) => [...NAMES.map((n) => g.getAttribute(n).array as unknown as ArrayBufferView), g.index!.array as unknown as ArrayBufferView];
export function bake(kinds: CarKind[], write: Write, log: (s: string) => void): void {
  for (const kind of kinds)
    for (const level of [1, 2, 3] as Level[]) {
      const t = performance.now();
      const m = buildCar(kind, level);
      const w = level > 1 ? m.wheels.reduce((a, q) => a + buildWheel(level > 2 ? 2 : 1, q.style).index!.count / 3, 0) : m.wheels.length * 120;
      write(`${kind}${level}`, { wheels: m.wheels, signs: m.signs, glass: !!m.glass }, [...list(m.body), ...(m.glass ? list(m.glass) : [])]);
      log(`${kind}${level}: ${m.body.index!.count / 3 + (m.glass?.index!.count ?? 0) / 3} + teker ${w}, ${Math.round(performance.now() - t)} ms`);
    }
}
