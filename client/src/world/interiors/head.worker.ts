import { buildHead, paintHair, paintHead, type HeadMesh } from './head';
import { HEADS } from './heads';

/** Sculpts and paints a head away from the page: near and far shape, one sheet of colour. */
export interface HeadParts { near: HeadMesh; far: HeadMesh; sheet: Uint8Array; size: number; strands: Uint8Array }
addEventListener('message', (e: MessageEvent<{ id: string; size: number }>) => {
  const { id, size } = e.data, spec = HEADS[id]!, near = buildHead(spec, true), far = buildHead(spec, false), sheet = paintHead(spec, size), strands = paintHair(spec, 512), parts: HeadParts = { near, far, sheet, size, strands };
  postMessage({ id, parts }, { transfer: [sheet.buffer, strands.buffer, ...[near, far].flatMap((m) => [m.hair.pos.buffer, m.hair.nor.buffer, m.hair.uv.buffer, m.hair.idx.buffer, m.pos.buffer, m.nor.buffer, m.uv.buffer, m.idx.buffer, ...m.morphs.flatMap((q) => [q.pos.buffer, q.nor.buffer])])] as Transferable[] });
});
