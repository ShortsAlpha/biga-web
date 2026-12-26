import { sew, type Sewn } from './sew';

/** Bodies and clothes are made here, so that nobody's game stops when somebody comes in. */
addEventListener('message', (e: MessageEvent<{ id: number; code: string }>) => {
  const { id, code } = e.data;
  try {
    const { arrays, paint } = sew(code);
    const colour = paint ? (paint.colour.canvas as unknown as OffscreenCanvas).transferToImageBitmap() : null;
    const sewn: Sewn = { arrays, colour, normal: paint?.normal ?? null };
    postMessage({ id, sewn }, { transfer: [...Object.values(arrays).map((a: Float32Array | Uint16Array) => a.buffer as ArrayBuffer), ...(colour ? [colour] : []), ...(sewn.normal ? [sewn.normal.buffer as ArrayBuffer] : [])] });
  } catch (error) {
    postMessage({ id, error: String((error as Error)?.stack ?? error) });
  }
});
