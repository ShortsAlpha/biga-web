import { EDGE } from '@shared/protocol';
import type { Game } from '../game/game';
import type { Place } from './places';
import * as ui from './state';

/**
 * "Arkadaşına gönder": the address of a place in the town, `#yer=<x>,<z>,<yaw>` in metres and radians. Whoever opens it comes down
 * there. The admin page writes the same address for its notes (admin/metin.ts).
 */
export const placeHash = (x: number, z: number, yaw: number): string => `#yer=${x.toFixed(1)},${z.toFixed(1)},${yaw.toFixed(2)}`;
/** The place in an address; null when there is none or it cannot be in Biga. Whether one may walk there is asked when the town is there. */
export function readPlace(hash: string): Place | null {
  // Some apps write the commas as signs when they pass an address on.
  const m = /^#yer=(-?\d{1,5}(?:\.\d{1,3})?),(-?\d{1,5}(?:\.\d{1,3})?)(?:,(-?\d(?:\.\d{1,4})?))?$/.exec(hash.replace(/%2C/gi, ','));
  if (!m) return null;
  const [x, z, yaw] = [Number(m[1]), Number(m[2]), m[3] === undefined ? undefined : Number(m[3])];
  return x < EDGE.minX || x > EDGE.maxX || z < EDGE.minZ || z > EDGE.maxZ ? null : { x, z, ...(yaw === undefined ? {} : { yaw }) };
}
/** After one has come down there: a reload leads to where one stands then, not back again. */
export const forgetPlace = (): void => void (location.hash.startsWith('#yer=') && history.replaceState(history.state, '', location.pathname + location.search));

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Browsers inside other apps often allow only the old way.
    const t = document.createElement('textarea');
    t.value = text;
    t.style.cssText = 'position:fixed;opacity:0;font-size:16px';
    document.body.append(t);
    t.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      // Not even that.
    }
    t.remove();
    return ok;
  }
}
/** Inside the tap: browsers open their window only there. */
export async function sendHere(game: Pick<Game, 'standing'>): Promise<void> {
  const at = game.standing();
  const url = `${location.origin}/${placeHash(at[0], at[2], at[3])}`;
  if (matchMedia('(pointer: coarse)').matches && typeof navigator.share === 'function') {
    try {
      return await navigator.share({ title: 'Biga', text: 'Bak bakalım, burası Biga’da neresi?', url });
    } catch (e) {
      // Closing the window without sending is an answer, too.
      if ((e as DOMException | null)?.name === 'AbortError') return;
    }
  }
  ui.tell((await copy(url)) ? 'Durduğun yerin bağlantısı kopyalandı, arkadaşına yapıştır' : 'Bağlantı kopyalanamadı', 5000);
}
