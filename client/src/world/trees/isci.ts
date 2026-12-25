import { buildModels, GREEN_SHAPES, TREE_SHAPES } from './uret';

/** Grows the tree meshes away from the main thread. */
self.onmessage = (e: MessageEvent<{ set: 'agac' | 'cali'; light: number; only: string[] }>) => {
  const b = buildModels(e.data.set === 'agac' ? TREE_SHAPES : GREEN_SHAPES, 11, e.data.light, e.data.only);
  (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(b, [b.pos.buffer, b.nrm.buffer, b.uv.buffer, b.dat.buffer, b.idx.buffer] as Transferable[]);
};
