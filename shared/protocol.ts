/**
 * Messages between the browser and the CityRoom, where only the owner and his friends play together, and the notes that everybody
 * else sends over plain HTTP. Everything a client sends passes through `parseClient` or `parseNote`.
 */

import { isLook, type Look } from './look';

/** Raise it whenever messages or the lists both sides derive from the world change. */
export const PROTOCOL = 9;
export const STATE_HZ = 12;
/** Others are drawn this far in the past, so that there is nearly always a next state to move towards; it follows the measured delay. */
export const INTERP_MS = { start: 220, least: 150, most: 300 };
/** A seat waits this long for somebody whose line broke. */
export const SEAT_HELD_MS = 30_000;
export const NAME_MAX = 16;
export const CHAT_MAX = 200;
/** Longest message a client may send, in UTF-16 units. */
export const MSG_MAX = 1024;
/** Far longer than anything the game ever sends: not a mistake. */
export const MSG_ABSURD = 8192;
export const VEHICLES_MAX = 64;
/** Metres per second. The fastest car does about 47; the rest is slack for falling and jitter. */
export const SPEED_MAX = 75;
/** A little outside `meta.bounds` of the world data, which the server does not load; protocol.test.ts compares them. */
export const EDGE = { minX: -2900, maxX: 4100, minZ: -3400, maxZ: 2950, minY: -500, maxY: 2000 };

export const KINDS = ['hatchback', 'sedan', 'suv', 'ticari', 'traktor', 'minibus', 'taksi', 'otobus', 'eski', 'pikap', 'motor', 'belediye', 'ikikapili', 'golf8', 'temsa', 'otokar'] as const;
export type Kind = (typeof KINDS)[number];

/** What somebody found wrong while walking through the town: storeys, wall colour, roof, a sign, a kind of shop, no such building, one missing; for a spot ground, tree, street or thing. */
export const FIX_KINDS = ['kat', 'renk', 'cati', 'tabela', 'tur', 'yok', 'eksik', 'zemin', 'agac', 'yol', 'esya', 'diger'] as const;
export type FixKind = (typeof FIX_KINDS)[number];
export const FIX_TEXT_MAX = 200;
export const FIXES_MAX = 400;
/** The building as the town has it at the moment, so that an old note can still be understood later. */
export interface FixNow { f: number; h: number; kind: string; look: string; wc: string; roof: string; rc: string; name: string; /** Signs of its shops, one after the other. */ signs: string }
export interface FixDraft {
  /** Made by the writer's browser: sent twice after a broken line it is still one note. */
  id: string;
  /** Building, '' for a spot. */
  b: string;
  k: FixKind;
  /** The spot looked at. */
  at: [number, number, number];
  /** Where the writer stood, and where he looked: x, y, z, yaw, pitch. */
  p: [number, number, number, number, number];
  /** Side of the outline looked at and how far along it, 0..1; -1 for none. */
  e: number;
  t: number;
  /** How it should be: "4", "#d6b872", "flat", the right name. */
  v: string;
  /** The shop it is about. */
  s: string;
  x: string;
  now: FixNow | null;
}
/** With the writer's name and the room's time. */
export interface Fix extends FixDraft { n: string; c: number }

/**
 * "Burası böyle değil": what anybody may say about a place. A business that wants to be taken out, a wrong sign, wrong colour or
 * storeys, something else is here now, closed for good, a wrong road, the name of a street, or a sentence.
 */
export const NOTE_KINDS = ['kaldir', 'tabela', 'gorunus', 'baska', 'kapandi', 'yol', 'sokak', 'diger'] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];
/** Longest name of a street. */
export const STREET_MAX = 40;
/** Without a name or anything else about the writer. */
export interface NoteDraft extends Omit<FixDraft, 'k' | 'v'> {
  k: NoteKind;
  /** Only for `sokak`: the street as `roadNames` in tools/overrides.json knows it, and how it is called. `s` is the name the town has now. */
  y?: string;
  ad?: string;
}
/** New, accepted (will be corrected), done (is in a published town). */
export const NOTE_STATES = ['yeni', 'kabul', 'bitti'] as const;
export type NoteState = (typeof NOTE_STATES)[number];
/** What several people said about the same thing, as the friends see it on /notlar. */
export interface Note extends Omit<NoteDraft, 'x'> {
  /** How many said it, when first and when last. */
  n: number;
  c: number;
  u: number;
  /** Their sentences, the newest last. */
  x: string[];
  /** Build of the page it was seen in. */
  ver: string;
  h: NoteState;
  /** Since when it is accepted or done. */
  ht: number;
}

/** What a walking body is doing. */
export const ANIMS = ['dur', 'yuru', 'kos', 'zipla', 'otur'] as const;
export type Anim = (typeof ANIMS)[number];

export const FLAG = { brake: 1, hand: 2, horn: 4, lights: 8, reverse: 16, skid: 32 } as const;

/** x, y, z, yaw */
export type Pose = [number, number, number, number];
export type Speed = [number, number];
/** x, y, z, yaw, pitch, roll, vx, vz, steer */
export type Drive = [number, number, number, number, number, number, number, number, number];

export interface PlayerInfo { id: number; name: string; color: string; /** Woman's figure; the player chooses. */ woman: boolean; /** Code of shared/look.ts; not there for a page from before it existed. */ look?: Look; away: boolean; /** Is looking at the map at the moment. */ map?: boolean; p: Pose; a: number }
/** A vehicle someone has used; it has as many seats as its kind has in specs.ts. Untouched ones exist only in the clients, which all compute the same list. */
export interface VehicleInfo { id: string; kind: Kind; color: string; p: Pose; seats: number[] }

export type ClientMsg =
  | { t: 'hello'; v: number; name: string; color: string; woman: boolean; look?: Look; sid: string; /** Build of the page: old and new pages compute different towns. */ b: string; p?: Pose }
  /** Walking, with the speed along x and z. `k` is the sender's idea of the server clock, `tp` marks a deliberate jump. */
  | { t: 's'; k: number; p: Pose; a: number; v: Speed; tp?: 1 }
  /** Driving; the vehicle is the one the server has the sender in. */
  | { t: 'd'; k: number; d: Drive; f: number; tp?: 1 }
  | { t: 'in'; id: string; seat: 'surucu' | 'yolcu'; kind: Kind; color: string; p: Pose; /** Sat there before the line broke. */ back?: 1 }
  | { t: 'out'; p: Pose }
  | { t: 'chat'; x: string }
  | { t: 'away'; on: boolean }
  /** Looks at the town from above while the body stands in the street. */
  | { t: 'map'; on: boolean }
  /** Changed clothes while playing. */
  | { t: 'look'; x: Look }
  /** Sets the time of day for the whole room; null goes back to the real one. */
  | { t: 'hour'; h: number | null }
  /** Traffic cars that are held up around this player, see `Held` in client/src/game/flow.ts. */
  | { t: 'q'; k: number; l: number[][] }
  | { t: 'fix'; d: FixDraft }
  | { t: 'fixdel'; id: string }
  /** Asks for the whole list. */
  | { t: 'fixes' }
  | { t: 'ping'; c: number };

/** `davet`: the invitation is not the right one (any more). */
export type ErrorCode = 'surum' | 'baska' | 'hiz' | 'mesaj' | 'sessiz' | 'davet';
export type ServerMsg =
  | { t: 'welcome'; you: number; now: number; players: PlayerInfo[]; vehicles: VehicleInfo[]; chat: ChatLine[]; shift: number; /** For /api/foto/, valid while the line is up. */ key: string; /** What really stands on the plates of the friend's car. */ plate: string }
  | { t: 'err'; code: ErrorCode }
  | { t: 'join'; p: PlayerInfo }
  | { t: 'leave'; i: number }
  | { t: 's'; i: number; k: number; p: Pose; a: number; v: Speed; tp?: 1 }
  | { t: 'd'; i: number; v: string; k: number; d: Drive; f: number; tp?: 1 }
  /** Somebody got in or out; `seats[0]` is the driver, 0 an empty seat. */
  | { t: 'veh'; v: VehicleInfo }
  /** The server forgot an old vehicle: it is back where the clients compute it. */
  | { t: 'gone'; id: string }
  | { t: 'deny'; id: string; why: 'dolu' | 'uzak' | 'olmaz' }
  /** The sender's last state was refused; go back to `p`. */
  | { t: 'back'; p: Pose }
  | ({ t: 'chat' } & ChatLine)
  | { t: 'away'; i: number; on: boolean }
  | { t: 'map'; i: number; on: boolean }
  | { t: 'look'; i: number; x: Look }
  /** `shift`: hours by which the room's clock is ahead of the one in Biga; `h` is what player `n` asked for. */
  | { t: 'hour'; n: string; h: number | null; shift: number }
  /** To everybody; for the writer it is also the receipt. */
  | { t: 'fix'; f: Fix }
  | { t: 'fixdel'; id: string }
  | { t: 'fixes'; list: Fix[] }
  /** The list is full. */
  | { t: 'fixno'; id: string }
  | { t: 'q'; i: number; k: number; l: number[][] }
  | { t: 'pong'; c: number; s: number };
/** Time of day in Biga, which keeps UTC+3 all year. */
export const bigaHour = (unixMs: number) => (unixMs / 3.6e6 + 3) % 24;
export interface ChatLine { i: number; n: string; c: string; x: string; s: number }

/** Close codes; the client does not come back by itself after these. */
export const CLOSE: Record<ErrorCode, number> = { surum: 4003, baska: 4004, hiz: 4005, mesaj: 4007, sessiz: 4008, davet: 4009 };

const num = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && v >= lo && v <= hi;
const COLOR = /^#[0-9a-f]{6}$/;
const VEHICLE = /^[pt]\d{1,6}$/;
export const FIX_ID = /^[a-z0-9]{8,24}$/;
const BUILDING = /^\w{0,24}$/;
const STREET = /^(w\d{1,12}(b\d{1,6})?(\.\d{1,4})?|donus\d{1,4})$/;
export const BUILD = /^[\w.:-]{1,40}$/;
export const SID = /^[0-9a-zA-Z-]{8,40}$/;
const TURN = Math.PI * 4;

const isPose = (v: unknown): v is Pose =>
  Array.isArray(v) && v.length === 4 && num(v[0], EDGE.minX, EDGE.maxX) && num(v[1], EDGE.minY, EDGE.maxY) && num(v[2], EDGE.minZ, EDGE.maxZ) && num(v[3], -TURN, TURN);
const isDrive = (v: unknown): v is Drive =>
  Array.isArray(v) && v.length === 9 && isPose(v.slice(0, 4)) && num(v[4], -2, 2) && num(v[5], -2, 2) &&
  num(v[6], -SPEED_MAX, SPEED_MAX) && num(v[7], -SPEED_MAX, SPEED_MAX) && num(v[8], -1, 1);

const isSpeed = (v: unknown): v is Speed => Array.isArray(v) && v.length === 2 && num(v[0], -SPEED_MAX, SPEED_MAX) && num(v[1], -SPEED_MAX, SPEED_MAX);

/** Without control characters, zero-width and direction marks, and with single spaces. */
export function cleanText(v: unknown, max: number): string {
  if (typeof v !== 'string') return '';
  // Letters and signs without a shape count as nothing: a name of them would be invisible.
  // Piles of accents would grow over the lines above.
  const s = v.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}\p{Cn}\u115f\u1160\u2800\u3164\uffa0]/gu, ' ').replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/\s+/gu, ' ').trim();
  return [...s].slice(0, max).join('').trim();
}

const place = (v: unknown): v is number[] => Array.isArray(v) && num(v[0], EDGE.minX, EDGE.maxX) && num(v[1], EDGE.minY, EDGE.maxY) && num(v[2], EDGE.minZ, EDGE.maxZ);
function parseNow(v: unknown): FixNow | null {
  if (typeof v !== 'object' || v === null) return null;
  const m = v as Record<string, unknown>;
  if (!num(m.f, 0, 60) || !num(m.h, 0, 200)) return null;
  return { f: m.f, h: m.h, kind: cleanText(m.kind, 12), look: cleanText(m.look, 12), wc: cleanText(m.wc, 7), roof: cleanText(m.roof, 12), rc: cleanText(m.rc, 7), name: cleanText(m.name, 60), signs: cleanText(m.signs, 300) };
}
/** What notes of friends and of visitors have in common. */
function parsePlace(v: unknown): (Omit<FixDraft, 'k' | 'v'> & { m: Record<string, unknown> }) | null {
  if (typeof v !== 'object' || v === null) return null;
  const m = v as Record<string, unknown>;
  if (typeof m.id !== 'string' || !FIX_ID.test(m.id) || typeof m.b !== 'string' || !BUILDING.test(m.b)) return null;
  if (!place(m.at) || m.at.length !== 3 || !place(m.p) || m.p.length !== 5 || !num(m.p[3], -TURN, TURN) || !num(m.p[4], -2, 2)) return null;
  if (!num(m.e, -1, 500) || !Number.isInteger(m.e) || !num(m.t, 0, 1)) return null;
  return {
    m, id: m.id, b: m.b, at: m.at as FixDraft['at'], p: m.p as FixDraft['p'], e: m.e, t: m.t,
    s: cleanText(m.s, 60), x: cleanText(m.x, FIX_TEXT_MAX), now: m.b ? parseNow(m.now) : null,
  };
}
export function parseFix(v: unknown): FixDraft | null {
  const f = parsePlace(v);
  if (!f || !FIX_KINDS.includes(f.m.k as FixKind)) return null;
  const { m, ...d } = f;
  // "Something else" without a word helps nobody.
  return m.k === 'diger' && !d.x ? null : { ...d, k: m.k as FixKind, v: cleanText(m.v, 60) };
}
export function parseNote(v: unknown): NoteDraft | null {
  const f = parsePlace(v);
  if (!f || !NOTE_KINDS.includes(f.m.k as NoteKind)) return null;
  const { m, ...d } = f;
  if (m.k === 'sokak') {
    const ad = cleanText(m.ad, STREET_MAX);
    // About the street, not the house; and nothing but its name.
    return ad && typeof m.y === 'string' && STREET.test(m.y) ? { ...d, k: 'sokak', b: '', e: -1, t: 0, x: '', now: null, y: m.y, ad } : null;
  }
  // Without a word it still says where; the owner finds those apart from the others (shared/gruplar.ts, `yalnizYer`).
  return { ...d, k: m.k as NoteKind };
}

/** The message with exactly the known fields, or null. */
export function parseClient(raw: unknown): ClientMsg | null {
  if (typeof raw !== 'string' || raw.length > MSG_MAX) return null;
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof m !== 'object' || m === null || Array.isArray(m)) return null;
  const tp = m.tp === 1 ? { tp: 1 as const } : {};
  switch (m.t) {
    case 'hello': {
      const name = cleanText(m.name, NAME_MAX);
      if (!num(m.v, 0, 1e6) || !name) return null;
      if (typeof m.color !== 'string' || !COLOR.test(m.color) || typeof m.sid !== 'string' || !SID.test(m.sid)) return null;
      if (typeof m.b !== 'string' || !BUILD.test(m.b)) return null;
      return { t: 'hello', v: m.v, name, color: m.color, woman: m.woman === true, ...(isLook(m.look) ? { look: m.look } : {}), sid: m.sid, b: m.b, ...(isPose(m.p) ? { p: m.p } : {}) };
    }
    case 's':
      return num(m.k, 0, 1e14) && isPose(m.p) && num(m.a, 0, ANIMS.length - 1) && Number.isInteger(m.a) && isSpeed(m.v) ? { t: 's', k: m.k, p: m.p, a: m.a, v: m.v, ...tp } : null;
    case 'd':
      return num(m.k, 0, 1e14) && isDrive(m.d) && num(m.f, 0, 63) && Number.isInteger(m.f) ? { t: 'd', k: m.k, d: m.d, f: m.f, ...tp } : null;
    case 'in':
      return typeof m.id === 'string' && VEHICLE.test(m.id) && (m.seat === 'surucu' || m.seat === 'yolcu') && KINDS.includes(m.kind as Kind) &&
        typeof m.color === 'string' && COLOR.test(m.color) && isPose(m.p)
        ? { t: 'in', id: m.id, seat: m.seat, kind: m.kind as Kind, color: m.color, p: m.p, ...(m.back === 1 ? { back: 1 } : {}) }
        : null;
    case 'out':
      return isPose(m.p) ? { t: 'out', p: m.p } : null;
    case 'chat': {
      const x = cleanText(m.x, CHAT_MAX);
      return x ? { t: 'chat', x } : null;
    }
    case 'look':
      return isLook(m.x) ? { t: 'look', x: m.x } : null;
    case 'away':
    case 'map':
      return typeof m.on === 'boolean' ? { t: m.t, on: m.on } : null;
    case 'hour':
      return m.h === null || num(m.h, 0, 23.999) ? { t: 'hour', h: m.h } : null;
    case 'q':
      return num(m.k, 0, 1e14) && Array.isArray(m.l) && m.l.length <= 24 && m.l.every((h) => Array.isArray(h) && h.length === 4 && Number.isInteger(h[0]) && num(h[0], 0, 999) && num(h[1], 0, 1e5) && num(h[2], 0, 100) && num(h[3], -400, 400))
        ? { t: 'q', k: m.k, l: m.l as number[][] }
        : null;
    case 'fix': {
      const d = parseFix(m.d);
      return d ? { t: 'fix', d } : null;
    }
    case 'fixdel':
      return typeof m.id === 'string' && FIX_ID.test(m.id) ? { t: 'fixdel', id: m.id } : null;
    case 'fixes':
      return { t: 'fixes' };
    case 'ping':
      return num(m.c, 0, 1e14) ? { t: 'ping', c: m.c } : null;
    default:
      return null;
  }
}

/** The vehicle an `in` message that failed the check was about, so that the player gets an answer instead of silence. */
export function askedFor(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > MSG_MAX) return null;
  try {
    const m = JSON.parse(raw) as { t?: unknown; id?: unknown } | null;
    return m?.t === 'in' && typeof m.id === 'string' ? m.id.slice(0, 16) : null;
  } catch {
    return null;
  }
}

/** Fills at `rate` per second up to `burst`; `take` says whether there was one left. */
export class Bucket {
  private left: number;
  private at = 0;
  constructor(private readonly rate: number, private readonly burst: number) {
    this.left = burst;
  }
  take(now: number): boolean {
    if (this.empty(now)) return false;
    this.left -= 1;
    return true;
  }
  empty(now: number): boolean {
    if (this.at) this.left = Math.min(this.burst, this.left + ((now - this.at) / 1000) * this.rate);
    this.at = now;
    return this.left < 1;
  }
}

/** Shorter JSON: centimetres for places, thousandths for angles. */
export const cm = (v: number) => Math.round(v * 100) / 100;
export const mil = (v: number) => Math.round(v * 1000) / 1000;
