import { buildHead, paintHead, type HeadMesh } from './head';
import { HEADS } from './heads';

/** Sculpts and paints a head away from the page: near and far shape, one sheet of colour. */
export interface HeadParts { near: HeadMesh; far: HeadMesh; sheet: Uint8Array; size: number }
addEventListener('message', (e: MessageEvent<{ id: string; size: number }>) => {
  const { id, size } = e.data, spec = HEADS[id]!, near = buildHead(spec, true), far = buildHead(spec, false), sheet = paintHead(spec, size), parts: HeadParts = { near, far, sheet, size };
  postMessage({ id, parts }, { transfer: [sheet.buffer, ...[near, far].flatMap((m) => [m.pos.buffer, m.nor.buffer, m.uv.buffer, m.idx.buffer, ...m.morphs.flatMap((q) => [q.pos.buffer, q.nor.buffer])])] as Transferable[] });
});
