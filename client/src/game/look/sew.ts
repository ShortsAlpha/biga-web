import { decode, fromOld, tidy, type Look } from '@shared/look';
import { gather, type Arrays } from '../models/body/gather';
import { SIZE, draw } from './cloth';
import { cut } from './cut';

/** A dressed player ready for the graphics card. Runs in the worker, or on the page where a browser has no drawing in workers. */
export interface Sewn { arrays: Arrays; colour: ImageBitmap | HTMLCanvasElement | null; normal: Uint8Array | null }
export function sew(code: Look): { arrays: Arrays; paint: ReturnType<typeof draw> } {
  const l = tidy(decode(code) ?? decode(fromOld(false, ''))!);
  const { corners, look, colours } = cut(l);
  return { arrays: gather(corners, look, colours, SIZE), paint: draw(l) };
}
