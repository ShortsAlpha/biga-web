/**
 * The town is open to everybody, each for himself. Whoever opens it once through the invitation link (`#davet=<key>`) is a friend
 * from then on and plays together with the others:
 * the key stays in this browser and leaves the address bar at once, so that nobody passes it on by copying the address.
 */
const KEEP = 'biga-davet';
let key = '';
try {
  key = localStorage.getItem(KEEP) ?? '';
  // Friends from the time of the group code, which was the same key.
  const me = JSON.parse(localStorage.getItem('biga-oyuncu') ?? '{}') as { code?: unknown };
  if ('code' in me) {
    if (!key && typeof me.code === 'string') key = me.code;
    delete me.code;
    localStorage.setItem('biga-oyuncu', JSON.stringify(me));
  }
} catch {
  // Without storage the link counts for this visit.
}
const from = new URLSearchParams(location.hash.slice(1)).get('davet')?.trim();
if (from !== undefined) {
  if (from) key = from.slice(0, 128);
  history.replaceState(history.state, '', location.pathname + location.search);
}
if (key) {
  try {
    localStorage.setItem(KEEP, key);
  } catch {
    // As above.
  }
}
// Opened in a tab where the game already runs: only the end of the address changes then, and the page stays.
addEventListener('hashchange', () => /^#davet=./.test(location.hash) && location.reload());
export const invitation = (): string | undefined => key || undefined;
/** The server does not know the key. It stays in the browser: after too many wrong ones the right one is refused for a while, too. */
export const refused = (): void => void (key = '');
