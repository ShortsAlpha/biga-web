import { signal } from '@preact/signals';
import type { ErrorCode } from '@shared/protocol';
import type { Line as BusLine } from '../game/lines';
import type { Quality } from '../game/worldApi';
import type { NetStatus } from '../net/net';

export interface Settings { quality: Quality; /** Nobody has chosen the quality yet, so the game may measure and choose. */ auto: boolean; volume: number; mouse: number; bubbles: boolean }
export interface Person { id: number; name: string; color: string; away: boolean; me: boolean; where: string; far: number }
export interface Line { key: number; name: string; color: string; text: string; system?: boolean }
export type Panel = 'yok' | 'harita' | 'ayar' | 'yardim' | 'sohbet';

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

export const settings = signal<Settings>(read(KEY, { quality: 'orta', auto: true, volume: 0.7, mouse: 1, bubbles: true }));
export const change = (s: Partial<Settings>) => {
  settings.value = { ...settings.value, ...s };
  save(KEY, settings.value);
};
export const me = signal(read('biga-oyuncu', { code: '', name: '', color: '#1f6fd6', woman: false }));

export const phase = signal<'giris' | 'oyun'>('giris');
export const progress = signal(0);
export const ready = signal(false);
export const failure = signal('');
export const net = signal<NetStatus>('kapali');
export const netError = signal<ErrorCode | null>(null);
export const solo = signal(false);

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
