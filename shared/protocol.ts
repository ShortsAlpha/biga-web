/** Messages between the browser and the CityRoom. Everything a client sends passes through `parseClient`. */

/** Raise it whenever messages or the lists both sides derive from the world change. */
export const PROTOCOL = 4;
export const MAX_PLAYERS = 8;
export const STATE_HZ = 12;
/** Others are drawn this far in the past, so that there is nearly always a next state to move towards; it follows the measured delay. */
export const INTERP_MS = { start: 220, least: 150, most: 300 };
/** A seat waits this long for somebody whose line broke. */
export const SEAT_HELD_MS = 30_000;
export const NAME_MAX = 16;
export const CHAT_MAX = 200;
/** Longest message a client may send, in UTF-16 units. */
export const MSG_MAX = 1024;
export const VEHICLES_MAX = 64;
/** Metres per second. The fastest car does about 47; the rest is slack for falling and jitter. */
export const SPEED_MAX = 75;
/** Only a sanity check, far outside the town: the real border is `meta.play` in the world data, which the server does not load. */
export const EDGE = { minX: -20000, maxX: 20000, minZ: -20000, maxZ: 20000, minY: -500, maxY: 2000 };

export const KINDS = ['hatchback', 'sedan', 'suv', 'ticari', 'traktor', 'minibus', 'taksi', 'otobus', 'eski', 'pikap', 'motor', 'belediye', 'ikikapili', 'golf8'] as const;
export type Kind = (typeof KINDS)[number];

/** What a walking body is doing. */
export const ANIMS = ['dur', 'yuru', 'kos', 'zipla', 'otur'] as const;
export type Anim = (typeof ANIMS)[number];

export const FLAG = { brake: 1, hand: 2, horn: 4, lights: 8, reverse: 16, skid: 32 } as const;

/** x, y, z, yaw */
export type Pose = [number, number, number, number];
export type Speed = [number, number];
/** x, y, z, yaw, pitch, roll, vx, vz, steer */
export type Drive = [number, number, number, number, number, number, number, number, number];

export interface PlayerInfo { id: number; name: string; color: string; /** Woman's figure; the player chooses. */ woman: boolean; away: boolean; p: Pose; a: number }
/** A vehicle someone has used; it has as many seats as its kind has in specs.ts. Untouched ones exist only in the clients, which all compute the same list. */
export interface VehicleInfo { id: string; kind: Kind; color: string; p: Pose; seats: number[] }

export type ClientMsg =
  | { t: 'hello'; v: number; code: string; name: string; color: string; woman: boolean; sid: string; /** Build of the page: old and new pages compute different towns. */ b: string; p?: Pose }
  /** Walking, with the speed along x and z. `k` is the sender's idea of the server clock, `tp` marks a deliberate jump. */
  | { t: 's'; k: number; p: Pose; a: number; v: Speed; tp?: 1 }
  /** Driving; the vehicle is the one the server has the sender in. */
  | { t: 'd'; k: number; d: Drive; f: number; tp?: 1 }
  | { t: 'in'; id: string; seat: 'surucu' | 'yolcu'; kind: Kind; color: string; p: Pose; /** Sat there before the line broke. */ back?: 1 }
  | { t: 'out'; p: Pose }
  | { t: 'chat'; x: string }
  | { t: 'away'; on: boolean }
  /** Sets the time of day for the whole room; null goes back to the real one. */
  | { t: 'hour'; h: number | null }
  | { t: 'ping'; c: number };

export type ErrorCode = 'kod' | 'dolu' | 'surum' | 'baska' | 'hiz' | 'bekle' | 'mesaj' | 'sessiz';
export type ServerMsg =
  | { t: 'welcome'; you: number; now: number; players: PlayerInfo[]; vehicles: VehicleInfo[]; chat: ChatLine[]; shift: number; /** For /api/foto/, valid while the line is up. */ key: string; /** What stands on the plates of the friend's car; empty: made up. */ plate: string }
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
  /** `shift`: hours by which the room's clock is ahead of the one in Biga; `h` is what player `n` asked for. */
  | { t: 'hour'; n: string; h: number | null; shift: number }
  | { t: 'pong'; c: number; s: number };
/** Time of day in Biga, which keeps UTC+3 all year. */
export const bigaHour = (unixMs: number) => (unixMs / 3.6e6 + 3) % 24;
export interface ChatLine { i: number; n: string; c: string; x: string; s: number }

/** Close codes; the client does not come back by itself after these. */
export const CLOSE: Record<ErrorCode, number> = { kod: 4001, dolu: 4002, surum: 4003, baska: 4004, hiz: 4005, bekle: 4006, mesaj: 4007, sessiz: 4008 };

const num = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && v >= lo && v <= hi;
const COLOR = /^#[0-9a-f]{6}$/;
const VEHICLE = /^[pt]\d{1,6}$/;
const BUILD = /^[\w.:-]{1,40}$/;
const SID = /^[0-9a-zA-Z-]{8,40}$/;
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
  const s = v.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}\p{Cn}]/gu, ' ').replace(/\s+/gu, ' ').trim();
  return [...s].slice(0, max).join('').trim();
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
      if (!num(m.v, 0, 1e6) || typeof m.code !== 'string' || m.code.length > 64 || !name) return null;
      if (typeof m.color !== 'string' || !COLOR.test(m.color) || typeof m.sid !== 'string' || !SID.test(m.sid)) return null;
      if (typeof m.b !== 'string' || !BUILD.test(m.b)) return null;
      return { t: 'hello', v: m.v, code: m.code, name, color: m.color, woman: m.woman === true, sid: m.sid, b: m.b, ...(isPose(m.p) ? { p: m.p } : {}) };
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
    case 'away':
      return typeof m.on === 'boolean' ? { t: 'away', on: m.on } : null;
    case 'hour':
      return m.h === null || num(m.h, 0, 23.999) ? { t: 'hour', h: m.h } : null;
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
