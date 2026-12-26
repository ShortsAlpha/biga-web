import type { WorldData } from '@shared/world';
import { ChunkBuilder } from './chunk';
import { buildLayout } from './layout';
import { structures } from './bake';
import { Surface, type Shape } from './surface';
import { paintTile } from './textures';

export type Job = { t: 'init'; json: string; from: Int16Array | Shape } | { t: 'chunk'; x: number; z: number } | { t: 'layout' } | { t: 'structures' } | { t: 'tile'; k: number };
let s: Surface, b: ChunkBuilder | null = null;

/** Every buffer inside a result, so it can be moved instead of copied. */
const buffers = (o: unknown, out = new Set<ArrayBuffer>()): Set<ArrayBuffer> => { if (ArrayBuffer.isView(o)) out.add(o.buffer as ArrayBuffer); else if (Array.isArray(o)) { if (typeof o[0] === 'object') o.forEach((v) => buffers(v, out)); } else if (o && typeof o === 'object') Object.values(o).forEach((v) => buffers(v, out)); return out; };

function run(j: Job): unknown {
  switch (j.t) {
    case 'init': s = new Surface(JSON.parse(j.json) as WorldData, j.from); b = null; return j.from instanceof Int16Array ? { grid: { ...s.grid, a: s.grid.a.slice() }, decks: s.decks, flats: s.flats.slice(), ramps: s.ramps.slice() } satisfies Shape : null;
    case 'chunk': return (b ??= new ChunkBuilder(s)).build(j.x, j.z);
    case 'layout': return buildLayout(s);
    case 'structures': return structures(s);
    case 'tile': return paintTile(j.k);
  }
}
addEventListener('message', (e: MessageEvent<{ id: number; job: Job }>) => {
  try { const r = run(e.data.job); postMessage({ id: e.data.id, r }, { transfer: [...buffers(r)] }); }
  catch (err) { postMessage({ id: e.data.id, error: String((err as Error)?.stack ?? err) }); }
});
