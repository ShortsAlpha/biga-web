/**
 * Pictures that only friends may see. The room hands them a key at the door and forgets it when the player
 * leaves; guests get none and are never asked for the pictures again; the pictures themselves are never on the public part of the site.
 */
let key = '';
let waiting: (() => void)[] = [];
export function setPhotoKey(k: string): void {
  key = k;
  if (k) for (const go of waiting.splice(0)) go();
}
const cache = new Map<string, Promise<ImageBitmap | null>>();

/** Waits until the player is in; null if there is no such picture or nobody lets us see it. */
export function photo(name: string): Promise<ImageBitmap | null> {
  let p = cache.get(name);
  if (!p) cache.set(name, (p = load(name)));
  return p;
}
async function load(name: string): Promise<ImageBitmap | null> {
  if (!key) await new Promise<void>((go) => waiting.push(go));
  try {
    const r = await fetch(`/api/foto/${encodeURIComponent(name)}`, { headers: { 'X-Anahtar': key } });
    if (r.ok) return await createImageBitmap(await r.blob());
  } catch {
    // Tried again below the next time somebody asks.
  }
  cache.delete(name);
  return null;
}
