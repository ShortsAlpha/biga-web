import { signal } from '@preact/signals';
import type { ErrorCode } from '@shared/protocol';
import type { WorldData } from '@shared/world';
import type { Line as BusLine } from '../game/lines';
import type { Quality } from '../game/worldApi';
import type { NetStatus } from '../net/net';

export interface Settings { quality: Quality; /** Nobody has chosen the quality yet, so the game may measure and choose. */ auto: boolean; volume: number; mouse: number; bubbles: boolean; /** Light streaks at speed. */ blur: boolean; /** Phones: the picture follows what the phone can do, or stays light or rich. */ telefon: 'kendi' | 'hafif' | 'guzel'; /** Phones: steering with the stick or with two buttons. */ direksiyon: 'cubuk' | 'dugme'; /** Phones: 30 pictures a second at most, for the battery. */ kare30: boolean }
export interface Person { id: number; name: string; color: string; away: boolean; me: boolean; where: string; far: number }
export interface Line { key: number; name: string; color: string; text: string; system?: boolean }
export type Panel = 'yok' | 'harita' | 'ayar' | 'yardim' | 'sohbet' | 'duzelt' | 'notlar' | 'karakter' | 'foto' | 'hakkinda' | 'esek';

const KEY = 'biga-ayar';
function read<T extends object>(key: string, fallback: T): T {
  try {
    return { ...fallback, ...(JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<T>) };
  } catch {
    return fallback;
  }
}
export const save = (key: string, v: object) => {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    // Private windows may refuse; then it lasts as long as the page.
  }
};

export const settings = signal<Settings>(read(KEY, { quality: 'orta', auto: true, volume: 0.7, mouse: 1, bubbles: true, blur: true, telefon: 'kendi', direksiyon: 'cubuk', kare30: false }));
export const change = (s: Partial<Settings>) => {
  settings.value = { ...settings.value, ...s };
  save(KEY, settings.value);
};
export const me = signal(read<{ name: string; color: string; woman: boolean; /** Code of shared/look.ts; missing for whoever has never made a character. */ look?: string }>('biga-oyuncu', { name: '', color: '#1f6fd6', woman: false }));

export const phase = signal<'giris' | 'oyun'>('giris');
/** Loading: share that is done, 0..1, and what is being prepared at the moment. Written by main.ts, drawn by the entry screen. */
export const load = signal(0);
export const loadText = signal('');
export const progress = load;
export const ready = signal(false);
/** The town's data as soon as it is there: streets and shops can be searched before the town itself is ready. */
export const town = signal<WorldData | null>(null);
export const failure = signal('');
export const net = signal<NetStatus>('kapali');
export const netError = signal<ErrorCode | null>(null);
/** No others: without an invitation always, for a friend as long as nobody answers. */
export const solo = signal(false);
/** Came with the invitation link: plays with the others, writes and corrects buildings. */
export const friend = signal(false);

export const street = signal('');
export const speed = signal<number | null>(null);
export const vehicle = signal('');
export const hint = signal('');
export const note = signal('');
export const border = signal(false);
export const clock = signal('');
/** Hours between the room's time of day and the real one in Biga; the same for everybody. */
export const shift = signal(0);
export const people = signal<Person[]>([]);
export const lines = signal<Line[]>([]);
export const panel = signal<Panel>('yok');
export const locked = signal(false);
/** The last hand on the game was a finger: buttons and stick are on the screen (telefon/). */
export const dokunma = signal(false);
/** What one is doing at the moment; the buttons for fingers follow it. */
export const halim = signal<'yaya' | 'surucu' | 'yolcu' | 'oturan'>('yaya');
/** The camera has left the street: on its way up, over the town, or on its way down. */
export const air = signal(false);
/** Share of the map's own signs, 0..1: they come when one is nearly up and go at once on the way down. */
export const above = signal(0);
/** Name of the place where one has just come down. */
export const arrival = signal('');
/** Chosen on the entry screen: the map opens as soon as one is in the street. */
export const mapFirst = signal(false);
/** The animal that was stroked last, and how many it have been. */
export const stroked = signal<{ what: string; n: number }>({ what: '', n: 0 });
export const mark = signal<{ x: number; z: number } | null>(null);
export const markFar = signal(0);
/** Lines of the municipal minibuses, for the large map. */
export const lines2 = signal<BusLine[]>([]);

let keys = 0;
export function say(name: string, color: string, text: string, system = false): void {
  lines.value = [...lines.value, { key: ++keys, name, color, text, ...(system ? { system } : {}) }].slice(-60);
}
let noteTimer = 0;
export function tell(text: string, ms = 3500): void {
  note.value = text;
  clearTimeout(noteTimer);
  noteTimer = window.setTimeout(() => (note.value = ''), ms);
}
