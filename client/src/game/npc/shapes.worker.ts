import type { BufferAttribute } from 'three';
import { SHAPES } from './shapeList';
import type { Part } from './shapes';

/** Makes the bodies of the town aside and hands them over one by one; nothing of them stays here. */
addEventListener('message', () => {
  try {
    for (const [name, make] of SHAPES) {
      const parts = Object.entries(make().attributes).map(([k, a]): Part => [k, (a as BufferAttribute).array as Float32Array, a.itemSize]);
      postMessage({ name, parts }, { transfer: [...new Set(parts.map((p) => p[1].buffer))] as ArrayBuffer[] });
    }
  } catch (error) {
    postMessage({ error: String(error) });
  }
});
