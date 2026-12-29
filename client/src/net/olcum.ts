import { effect, untracked } from '@preact/signals';
import { ADIM, EN_COK, KARE, SURE, YUKLEME, basamak, temizAd, temizArama, temizHata, type Adim, type Kalite, type Tarayici, type Ziyaret } from '@shared/olcum';
import type { Kind } from '@shared/protocol';
import type { Game } from '../game/game';
import { TEL } from '../telefon/butce';
import * as ui from '../ui/state';

/**
 * Tells the server that somebody was here: once when the town is there, once when he leaves, never more. No cookie, no number, no
 * name goes along and nothing is kept on the device, so two visits cannot be told to be the same person's. If nobody answers, the
 * game does not notice.
 */
const YOL = '/api/ziyaret';
/** A street counts as visited after this many seconds in it. */
const ZIYARET_S = 20;

/** Only which browser it is; its full name stays here. */
export function tarayici(ua: string): Tarayici {
  const list: [RegExp, Tarayici][] = [
    [/Instagram/, 'instagram'], [/FBAN|FBAV|FB_IAB/, 'facebook'], [/musical_ly|TikTok|BytedanceWebview/, 'tiktok'], [/WhatsApp/, 'whatsapp'], [/; wv\)/, 'uygulama'],
    [/SamsungBrowser/, 'samsung'], [/Edg(A|iOS)?\//, 'edge'], [/OPR\/|OPT\/|Opera/, 'opera'], [/Firefox|FxiOS/, 'firefox'], [/Chrome|CriOS/, 'chrome'], [/Version\/.*Safari/, 'safari'],
  ];
  return list.find(([r]) => r.test(ua))?.[1] ?? (/iPhone|iPad/.test(ua) ? 'uygulama' : 'diger');
}
/** The places with the longest stay, longest first. */
export const uzunKalinan = (stay: ReadonlyMap<string, number>): string[] => [...stay].filter(([, s]) => s >= ZIYARET_S).sort((a, b) => b[1] - a[1]).slice(0, EN_COK.yer).map(([n]) => n);
export const ortanca = (list: readonly number[]): number => (list.length ? [...list].sort((a, b) => a - b)[list.length >> 1]! : -1);

let on = false;
let ready = false;
let done = false;
let seconds = 0;
let photos = 0;
const [found, missing, errors] = [new Set<string>(), new Set<string>(), new Set<string>()];
const stay = new Map<string, number>();
const driven = new Set<Kind>();
const rates: number[] = [];

const add = (to: Set<string>, text: string, most: number) => void (on && text && to.size < most && to.add(text));
/** Chosen in the search of the start screen. */
export const arandi = (name: string): void => add(found, temizAd(name), EN_COK.ara);
/** Typed there, and nothing in the town is called so. Telephone numbers and addresses do not leave the page. */
export const bulunamadi = (text: string): void => {
  const t = temizArama(text);
  // Whoever types on has not searched for two things.
  for (const old of missing) if (t.startsWith(old) || old.startsWith(t)) missing.delete(old);
  add(missing, t, EN_COK.yok);
};
/** A picture was taken; the picture itself goes nowhere. */
export const cekildi = (): void => void photos++;

const reached = new Map<Adim, number>();
/** Loading has come this far; the first time counts. */
export const vardi = (a: Adim): void => void (reached.has(a) || reached.set(a, basamak(performance.now() / 1000, YUKLEME)));
const steps = () => (TEL.on ? { a: ADIM.map((a) => reached.get(a) ?? -1) } : {});
const kalite = (): Kalite => (TEL.on ? `telefon-${TEL.kademe}` : ui.settings.peek().quality);
const kim = () => ({ v: __BUILD__, c: TEL.on ? 'telefon' as const : 'bilgisayar' as const, b: tarayici(navigator.userAgent) });
function send(m: Ziyaret): void {
  try {
    const text = JSON.stringify(m);
    if (!navigator.sendBeacon?.(YOL, text)) void fetch(YOL, { method: 'POST', body: text, keepalive: true }).catch(() => {});
  } catch {
    // Then this visit is not counted.
  }
}
function leave(): void {
  if (done) return;
  done = true;
  const fps = ortanca(rates);
  send({
    t: 'gitti', ...kim(), ...(ready ? {} : steps()), h: ready, s: ready ? basamak(seconds, SURE) : -1, f: ready && fps > 0 ? basamak(fps, KARE) : -1, ara: [...found], yok: [...missing], yer: ready ? uzunKalinan(stay) : [],
    arac: ready ? [...driven].slice(0, EN_COK.arac) : [], foto: ready ? Math.min(photos, EN_COK.foto) : 0, hata: [...errors],
  });
}

function begin(): void {
  const q = new URLSearchParams(location.search);
  // Not while developing, and not the browser of a test unless it asks for it.
  on = import.meta.env.PROD && !q.has('solo') && !q.has('stub') && (!navigator.webdriver || q.has('olcum'));
  if (!on) return;
  const wrong = (e: unknown) => add(errors, temizHata(e instanceof Error ? `${e.name}: ${e.message}` : e), EN_COK.hata);
  addEventListener('error', (e) => (!e.filename || e.filename.startsWith(location.origin)) && e.message !== 'Script error.' && wrong(e.error ?? e.message));
  addEventListener('unhandledrejection', (e) => wrong(e.reason));
  addEventListener('pagehide', leave);
  // Phones close a page in the background without telling it; there the first look away is the end of the visit.
  document.addEventListener('visibilitychange', () => document.hidden && TEL.on && leave());
}
// At once, not with the game: whoever leaves while it is loading counts too, and so does a device that cannot draw the town.
if (typeof document !== 'undefined') begin();

/** Looks on while somebody plays. */
export function olcum(game: Pick<Game, 'state' | 'stats'>): void {
  if (!on) return;
  effect(() => {
    if (!ui.ready.value || ready || done) return;
    ready = true;
    vardi('sokak');
    send({ t: 'geldi', ...kim(), ...steps(), y: basamak(performance.now() / 1000, YUKLEME), k: kalite() });
  });
  effect(() => void (ui.failure.value && add(errors, temizHata(ui.failure.value), EN_COK.hata)));
  effect(() => {
    if (!ui.vehicle.value) return;
    const s = untracked(() => game.state()) as { kind: Kind | null; seat: number };
    if (s.kind && s.seat === 0) driven.add(s.kind);
  });
  setInterval(() => {
    if (document.hidden || done || ui.phase.peek() !== 'oyun') return;
    seconds++;
    if (ui.air.peek()) return;
    const street = temizAd(ui.street.peek());
    if (street) stay.set(street, (stay.get(street) ?? 0) + 1);
    // Not the first seconds, in which the town is still arriving.
    if (seconds > 8 && seconds % 5 === 0 && rates.length < 400) rates.push(game.stats().fps);
  }, 1000);
}
