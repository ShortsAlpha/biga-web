/**
 * The key of the invitation on its way to the server. A page cannot send headers with a WebSocket, but it can name protocols; there
 * the key stands in no address and in no log, and the server sees it before it wakes the room.
 */
export const LINE = 'biga';
const KEY = 'davet.';
/** Only signs that a protocol may be made of. */
export const asProtocol = (key: string): string => KEY + encodeURIComponent(key).replace(/[()]/g, (c) => (c === '(' ? '%28' : '%29'));
/** From the header `Sec-WebSocket-Protocol`; null if there is no invitation in it, '' if it is broken. */
export function fromProtocols(header: string | null): string | null {
  const p = header?.split(',').map((x) => x.trim()).find((x) => x.startsWith(KEY));
  if (p === undefined) return null;
  try {
    return decodeURIComponent(p.slice(KEY.length));
  } catch {
    return '';
  }
}
