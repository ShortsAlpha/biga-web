/**
 * Files that do not arrive. In the first minute after an update the edge may answer 404 for a file that is there a moment later, and
 * a browser keeps a module that failed for as long as the page lives. So: once more after a short wait, under another address;
 * then the page is loaded anew, once; then whoever asked gets an error and the player a plain message. Never again and again.
 */
import { kapaniyor } from './telefon/kutu';

const NOTE = 'biga-dosya';
/** For so long after one renewal there is no second one. */
const ONCE_MS = 600_000;
const WAITS = [700, 2200];

const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** The town is not there yet: only then may the page be renewed without taking anything from anybody. */
let loading = true;
export const arrived = (): void => {
  loading = false;
  try {
    sessionStorage.removeItem(NOTE);
  } catch {
    // Private windows may refuse.
  }
};
/** For tests. */
export const again = (): void => void (loading = true);

let going = false;
/** Loads the page anew, if that has not just been tried. True: it is on its way, nothing else needs to happen. */
export function renewOnce(reload: () => void = () => (kapaniyor(), location.reload())): boolean {
  if (going) return true;
  if (!loading || typeof sessionStorage === 'undefined') return false;
  try {
    const at = Number(sessionStorage.getItem(NOTE));
    if (at && Date.now() - at < ONCE_MS) return false;
    sessionStorage.setItem(NOTE, String(Date.now()));
    // Without a place for the note nobody could tell the second time from the first.
    if (!sessionStorage.getItem(NOTE)) return false;
  } catch {
    return false;
  }
  going = true;
  setTimeout(() => ((going = false), reload()), 2500);
  return true;
}
/** Waits for the renewed page; it never comes back. */
const forGood = <T>() => new Promise<T>(() => {});

const other = (url: string, k: number) => `${url}${url.includes('?') ? '&' : '?'}y=${k}${Date.now().toString(36)}`;
/** A file; asked for up to three times. Gives the last answer, good or bad; throws only when there was none at all. */
export async function take(url: string, init: RequestInit = {}, waits: readonly number[] = WAITS): Promise<Response> {
  for (let k = 0; ; k++) {
    try {
      const r = await fetch(k ? other(url, k) : url, k ? { ...init, cache: 'reload' } : init);
      if (r.ok || k >= waits.length || !(r.status === 404 || r.status === 408 || r.status === 429 || r.status >= 500)) return r;
    } catch (e) {
      if (k >= waits.length) throw e;
    }
    await pause(waits[k]!);
  }
}
/** A file without which there is no town. */
export async function must(url: string, init: RequestInit = {}): Promise<Response> {
  const r = await take(url, init).catch(() => null);
  if (r?.ok) return r;
  if (renewOnce()) return forGood();
  throw new Missing(url);
}
/** The same, with what is in it: on a poor line a file can break off in the middle, and then it is asked for again. */
export async function whole<T>(url: string, read: (r: Response) => Promise<T>, init: RequestInit = {}, waits: readonly number[] = WAITS): Promise<T> {
  for (let k = 0; ; k++) {
    const r = await must(k ? other(url, k) : url, k ? { ...init, cache: 'reload' } : init);
    try {
      return await read(r);
    } catch {
      if (k >= waits.length) break;
      await pause(waits[k]!);
    }
  }
  if (renewOnce()) return forGood();
  throw new Missing(url);
}
export class Missing extends Error {
  constructor(what: string) {
    super(`Dosya inemedi: ${what.split('/').pop()}`);
  }
}

/** Where the browser looks for what `f` imports; the build writes the address into the function. Null while developing. */
export function addressOf(f: () => unknown, base: string = import.meta.url): string | null {
  const m = /import\(\s*(["'`])(\.{0,2}\/[^"'`]+\.js)\1\s*\)/.exec(String(f));
  return m ? new URL(m[2]!, base).href : null;
}
/** `await part(() => import('./x'))`. While the town is loading a part that stays away renews the page; later it is an error like any other. */
export async function part<T>(f: () => Promise<T>, load: (url: string) => Promise<unknown> = (url) => import(/* @vite-ignore */ url), waits: readonly number[] = WAITS): Promise<T> {
  let why: unknown;
  try {
    return await f();
  } catch (e) {
    why = e;
  }
  const at = addressOf(f);
  for (const [k, ms] of waits.entries()) {
    await pause(ms);
    try {
      return (await (at ? load(other(at, k + 1)) : f())) as T;
    } catch (e) {
      why = e;
    }
  }
  if (renewOnce()) return forGood();
  console.error('Oyunun bir parçası inemedi', why);
  throw new Missing(at ?? 'modül');
}

const ours = (url: string | URL): boolean => {
  try {
    const u = new URL(url, location.href);
    return u.origin === location.origin && u.protocol !== 'blob:' && !u.pathname.startsWith('/cdn-cgi/');
  } catch {
    return false;
  }
};
/**
 * The script of a worker can be missing too. That is an error event without a text; a mistake inside the script has one. Only our own
 * files count: scripts of the browser around us, of extensions and of Cloudflare start workers as well, and blockers stop them.
 */
export function guardWorkers(): void {
  const Plain = globalThis.Worker;
  if (typeof Plain === 'undefined') return;
  globalThis.Worker = class extends Plain {
    constructor(url: string | URL, o?: WorkerOptions) {
      super(url, o);
      if (!ours(url)) return;
      this.addEventListener('error', (e) => {
        if (!(e as ErrorEvent).message) renewOnce();
      });
    }
  };
}
