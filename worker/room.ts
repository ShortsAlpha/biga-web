import { DurableObject } from 'cloudflare:workers';
import {
  Bucket, CLOSE, MAX_PLAYERS, PROTOCOL, SEAT_HELD_MS, SPEED_MAX, VEHICLES_MAX, askedFor, bigaHour, parseClient,
  type ChatLine, type ClientMsg, type ErrorCode, type Kind, type PlayerInfo, type Pose, type ServerMsg, type VehicleInfo,
} from '../shared/protocol';
import { SPECS } from '../client/src/game/specs';
import type { Env } from './index';
import { PHOTOS, PLATE } from './ozel/fotolar';

const seatsOf = (kind: Kind) => SPECS[kind]?.seats.length ?? 4;

/** Kept on the socket, so that a room that was asleep still knows who is here. */
interface Saved { info: PlayerInfo; sid: string; v: string; /** Opens the personal pictures for as long as this line is up. */ key: string; /** Put out by the room; the socket may linger for a while. */ dead?: boolean }
interface Conn {
  info: PlayerInfo;
  sid: string;
  key: string;
  /** Vehicle the player sits in, '' on foot. */
  v: string;
  /** The car was moving at its last state. */
  rolling: boolean;
  /** Last message and last accepted state, server clock. */
  seen: number;
  moved: number;
  jumped: number;
  savedAt: number;
  /** Nonsense and too many requests; states over the limit count apart. */
  strikes: number;
  floods: number;
  state: Bucket;
  other: Bucket;
  chat: Bucket;
}
interface Vehicle extends VehicleInfo { used: number }

/** A background tab may only get one timer a minute; whoever is silent for longer than this is gone. */
const SILENT_MS = 100_000;
const HELLO_MS = 10_000;
const CHAT_KEPT = 30;
const SAVE_MS = 20_000;
/** How far from a car one may be to get in, and how far from it one can end up getting out. */
const REACH = 14;

/**
 * The one city. It has no timers: it only wakes for messages, so Cloudflare can put it to sleep while nobody plays, and it
 * passes states on as they come in.
 */
export class CityRoom extends DurableObject<Env> {
  private readonly conns = new Map<WebSocket, Conn>();
  private readonly waiting = new Map<WebSocket, number>();
  private vehicles = new Map<string, Vehicle>();
  private chat: ChatLine[] = [];
  /** Wrong codes per address. Forgotten with the memory, which is enough to make guessing slow. */
  private readonly wrong = new Map<string, Bucket>();
  private storedAt = 0;
  /** Seats of people whose line broke, by session. */
  private readonly held = new Map<string, { v: string; seat: number; until: number }>();
  /** Build of the page that belongs to this worker; '' while developing. */
  private build = '';
  /** Hours between the room's clock and the real one. Ends with the evening: an empty room goes back to the real time. */
  private shift = 0;
  private emptied = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      const [vehicles, chat, shift, build] = await Promise.all([
        ctx.storage.get<Vehicle[]>('vehicles'), ctx.storage.get<ChatLine[]>('chat'), ctx.storage.get<number>('shift'),
        env.ASSETS.fetch('https://assets.local/surum.json').then((r) => (r.ok ? r.json<{ build?: string }>() : null)).catch(() => null),
      ]);
      this.build = build?.build ?? '';
      for (const v of vehicles ?? []) this.vehicles.set(v.id, v);
      this.chat = chat ?? [];
      this.shift = shift ?? 0;
      const now = Date.now();
      for (const ws of ctx.getWebSockets()) {
        const s = ws.deserializeAttachment() as Saved | null;
        if (s?.dead || ws.readyState !== WebSocket.OPEN) continue;
        if (s?.info) this.conns.set(ws, this.conn(s, now));
        else this.waiting.set(ws, now);
      }
      // Seats of people who vanished together with the old memory. A driver's socket knows better than the storage where the car is.
      const here = new Map([...this.conns.values()].map((c) => [c.info.id, c]));
      for (const v of this.vehicles.values()) {
        v.seats = Array.from({ length: seatsOf(v.kind) }, (_, i) => (here.get(v.seats[i] ?? 0)?.v === v.id ? v.seats[i]! : 0));
        const driver = here.get(v.seats[0]!);
        if (driver) v.p = driver.info.p;
      }
    });
  }

  private conn(s: Saved, now: number): Conn {
    return { ...s, rolling: false, seen: now, moved: 0, jumped: 0, savedAt: now, strikes: 0, floods: 0, state: new Bucket(16, 24), other: new Bucket(4, 12), chat: new Bucket(0.7, 5) };
  }

  override async fetch(req: Request): Promise<Response> {
    const now = Date.now();
    const { pathname } = new URL(req.url);
    if (pathname.startsWith('/api/foto/')) return this.photo(pathname.slice(10), req.headers.get('X-Anahtar') ?? '');
    this.sweep(now);
    if (this.waiting.size >= 16) return new Response('Kalabalık', { status: 503 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [network(req.headers.get('CF-Connecting-IP'))]);
    this.waiting.set(server, now);
    return new Response(null, { status: 101, webSocket: client });
  }

  private photo(name: string, key: string): Response {
    if (key.length < 20 || ![...this.conns.values()].some((c) => c.key === key)) return new Response('Yasak', { status: 403 });
    const text = Object.hasOwn(PHOTOS, name) ? PHOTOS[name] : undefined;
    if (!text) return new Response('Yok', { status: 404 });
    return new Response(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
  }

  override webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): void {
    const now = Date.now();
    const c = this.conns.get(ws);
    const m = parseClient(raw);
    if (!c) {
      if (m?.t === 'hello') this.hello(ws, m, now);
      else this.refuse(ws, 'mesaj');
      return;
    }
    c.seen = now;
    if (!m || m.t === 'hello') {
      const id = askedFor(raw);
      if (id !== null) this.send(ws, { t: 'deny', id, why: 'olmaz' });
      if (++c.strikes > 10) this.drop(ws, 'mesaj');
      return;
    }
    if (m.t === 's' || m.t === 'd') {
      // After a stall in the line everything arrives at once. The place counts, but the others only need the newest ones.
      const quiet = !c.state.take(now);
      if (quiet && ++c.floods > 400) return this.drop(ws, 'hiz');
      if (!quiet && c.floods) c.floods--;
      this.move(ws, c, m, now, quiet);
      return;
    }
    if (!c.other.take(now)) {
      if (++c.strikes > 60) this.drop(ws, 'hiz');
      return;
    }
    if (c.strikes) c.strikes -= 0.25;
    this.handle(ws, c, m, now);
    // A room asleep has no sweep; the messages of those who are here do it.
    if (m.t === 'ping') this.sweep(now);
  }

  override webSocketClose(ws: WebSocket, code: number): void {
    // A goodbye (1000) or a closed tab (1001). Everything else may be a broken line, whose seat is kept for a while.
    this.leave(ws, code !== 1000 && code !== 1001);
    try {
      // The answer to the other side's goodbye; without it the browser waits for a while.
      ws.close(1000);
    } catch {
      // Already closed on both sides.
    }
  }
  override webSocketError(ws: WebSocket): void {
    this.leave(ws, true);
  }

  private hello(ws: WebSocket, m: Extract<ClientMsg, { t: 'hello' }>, now: number): void {
    if (m.v !== PROTOCOL || (this.build && m.b !== 'dev' && m.b !== this.build)) return this.refuse(ws, 'surum');
    const ip = this.ctx.getTags(ws)[0] ?? 'yerel';
    const guesses = this.wrong.get(ip);
    // Checked before the code itself: whoever has guessed too often does not learn that this one was right.
    if (guesses?.empty(now)) return this.refuse(ws, 'bekle');
    if (!this.sameCode(m.code)) {
      if (this.wrong.size > 500) this.wrong.clear();
      const g = guesses ?? new Bucket(0.1, 8);
      g.take(now);
      this.wrong.set(ip, g);
      return this.refuse(ws, 'kod');
    }
    if (!this.conns.size && now - this.emptied > 60_000) this.setShift(0);
    // The same browser tab again: after a lost connection the old socket often still looks alive.
    let id = 0;
    let old: Conn | undefined;
    for (const [other, c] of this.conns) {
      if (c.sid !== m.sid) continue;
      old = c;
      id = c.info.id;
      this.conns.delete(other);
      this.bye(other, 'baska');
    }
    if (!id) {
      if (this.conns.size >= MAX_PLAYERS) return this.refuse(ws, 'dolu');
      const used = new Set([...this.conns.values()].map((c) => c.info.id));
      for (id = 1; used.has(id); id++);
    }
    this.waiting.delete(ws);
    const info: PlayerInfo = { id, name: m.name, color: m.color, woman: m.woman, away: false, p: m.p ?? old?.info.p ?? [0, 0, 0, 0], a: 0 };
    const c = this.conn({ info, sid: m.sid, v: old?.v ?? '', key: crypto.randomUUID() }, now);
    this.conns.set(ws, c);
    const seat = this.resume(c, m.p, now);
    this.remember(ws, c, now);
    this.send(ws, {
      t: 'welcome', you: id, now, chat: this.chat, shift: this.shift, key: c.key, plate: PLATE,
      players: [...this.conns.values()].map((o) => o.info),
      vehicles: [...this.vehicles.values()].map(wire),
    });
    this.others(ws, { t: 'join', p: info });
    if (seat) this.others(ws, { t: 'veh', v: wire(seat) });
  }

  /** Back in the seat that was kept, wherever the car is by now. */
  private resume(c: Conn, p: Pose | undefined, now: number): Vehicle | null {
    const h = this.held.get(c.sid);
    this.held.delete(c.sid);
    const v = this.vehicles.get(h?.v ?? c.v);
    if (!v) {
      c.v = '';
      return null;
    }
    if (h) {
      if (h.until < now || v.seats[h.seat]) return null;
      v.seats[h.seat] = c.info.id;
      c.v = v.id;
    }
    // Nobody else moved the car meanwhile, so its driver knows best where it is; passengers are where the car is.
    if (v.seats[0] === c.info.id && p) v.p = p;
    c.info.p = v.p;
    v.used = now;
    return v;
  }
  /** Is a seat kept for somebody other than this session? */
  private kept(v: string, seat: number, sid: string, now: number): boolean {
    for (const [s, h] of this.held) {
      if (h.until < now) this.held.delete(s);
      else if (s !== sid && h.v === v && h.seat === seat) return true;
    }
    return false;
  }

  private sameCode(code: string): boolean {
    const enc = new TextEncoder();
    const want = enc.encode(plain(this.env.ROOM_CODE ?? ''));
    const got = enc.encode(plain(code));
    return want.length > 0 && want.length === got.length && crypto.subtle.timingSafeEqual(want, got);
  }

  private handle(ws: WebSocket, c: Conn, m: Exclude<ClientMsg, { t: 'hello' | 's' | 'd' }>, now: number): void {
    switch (m.t) {
      case 'ping':
        return this.send(ws, { t: 'pong', c: m.c, s: now });
      case 'away':
        if (c.info.away === m.on) return;
        c.info.away = m.on;
        this.remember(ws, c, now);
        // The room may fall asleep now; the car has to be where it stands when it wakes.
        if (c.v) this.store(now);
        return this.others(ws, { t: 'away', i: c.info.id, on: m.on });
      case 'chat': {
        if (!c.chat.take(now)) return;
        const line: ChatLine = { i: c.info.id, n: c.info.name, c: c.info.color, x: m.x, s: now };
        this.chat = [...this.chat, line].slice(-CHAT_KEPT);
        void this.ctx.storage.put('chat', this.chat);
        return this.all({ t: 'chat', ...line });
      }
      case 'hour':
        this.setShift(m.h === null ? 0 : (((m.h - bigaHour(now)) % 24) + 24) % 24);
        return this.all({ t: 'hour', n: c.info.name, h: m.h, shift: this.shift });
      case 'in':
        return this.getIn(ws, c, m, now);
      case 'out': {
        const v = this.vehicles.get(c.v);
        if (!v) return;
        this.getOut(c, now);
        // Beside the car, whatever the client believes.
        c.info.p = near(m.p, v.p) ? m.p : v.p;
        c.info.a = 0;
        c.moved = now;
        this.remember(ws, c, now);
        if (c.info.p !== m.p) this.send(ws, { t: 'back', p: c.info.p });
        return this.others(ws, { t: 's', i: c.info.id, k: now, p: c.info.p, a: 0, v: [0, 0], tp: 1 });
      }
    }
  }

  private move(ws: WebSocket, c: Conn, m: Extract<ClientMsg, { t: 's' | 'd' }>, now: number, quiet: boolean): void {
    const v = this.vehicles.get(c.v);
    if (m.t === 's') {
      // Whoever sits in a car is where the car is. This also drops late steps from before getting in.
      if (v?.seats.includes(c.info.id)) return;
      if (!this.moveOk(ws, c, m.p, m.tp, now)) return;
      c.info.p = m.p;
      c.info.a = m.a;
      if (!quiet) this.others(ws, { ...m, k: clock(m.k, now), i: c.info.id });
      return this.remember(ws, c, now, 2_000);
    }
    if (v?.seats[0] !== c.info.id) return;
    const p: Pose = [m.d[0], m.d[1], m.d[2], m.d[3]];
    if (!this.moveOk(ws, c, p, m.tp, now)) return;
    v.p = p;
    v.used = now;
    for (const o of this.conns.values()) if (o.v === v.id) (o.info.p = p), (o.moved = now);
    if (!quiet) this.others(ws, { ...m, k: clock(m.k, now), i: c.info.id, v: v.id });
    const rolling = Math.hypot(m.d[6], m.d[7]) > 0.3;
    const stopped = c.rolling && !rolling;
    c.rolling = rolling;
    this.remember(ws, c, now, stopped ? 0 : 2_000);
    if (now - this.storedAt > (stopped ? 1_000 : SAVE_MS)) this.store(now);
  }

  /** Speed limit between two states. A deliberate jump (map, "back to the road") is fine every two seconds. */
  private moveOk(ws: WebSocket, c: Conn, p: Pose, tp: 1 | undefined, now: number): boolean {
    const last = c.info.p;
    const first = !c.moved;
    const dt = Math.min(2, (now - c.moved) / 1000);
    const far = Math.hypot(p[0] - last[0], p[2] - last[2]);
    if (!first && far > SPEED_MAX * dt + 12) {
      if (!tp || now - c.jumped < 2_000) {
        this.send(ws, { t: 'back', p: last });
        return false;
      }
      c.jumped = now;
    }
    c.moved = now;
    return true;
  }

  private getIn(ws: WebSocket, c: Conn, m: Extract<ClientMsg, { t: 'in' }>, now: number): void {
    let v = this.vehicles.get(m.id);
    // The room was restarted and has forgotten who sat where. Nobody has moved the car since if it is empty.
    const back = m.back && !c.moved;
    if (!back && !near(v?.p ?? m.p, c.info.p)) return this.send(ws, { t: 'deny', id: m.id, why: 'uzak' });
    const taken = (i: number) => (v?.seats[i] ?? 0) !== 0 || this.kept(m.id, i, c.sid, now);
    const free = m.seat === 'surucu' && !taken(0) ? 0 : Array.from({ length: seatsOf(v?.kind ?? m.kind) }, (_, i) => i).find((i) => i > 0 && !taken(i));
    // Somebody aboard who asks for the wheel while it is taken or kept stays where he is.
    if (free === undefined || (free > 0 && v?.seats.includes(c.info.id))) return this.send(ws, { t: 'deny', id: m.id, why: 'dolu' });
    if (back && v && !v.seats.some(Boolean)) v.p = m.p;
    if (c.v) this.getOut(c, now);
    if (!v) {
      this.makeRoom();
      v = { id: m.id, kind: m.kind, color: m.color, p: m.p, seats: Array(seatsOf(m.kind)).fill(0), used: now };
      this.vehicles.set(v.id, v);
    }
    v.seats[free] = c.info.id;
    v.used = now;
    c.v = v.id;
    c.info.p = v.p;
    c.rolling = false;
    this.remember(ws, c, now);
    this.store(now);
    this.all({ t: 'veh', v: wire(v) });
  }

  private getOut(c: Conn, now: number): void {
    const v = this.vehicles.get(c.v);
    c.v = '';
    if (!v) return;
    v.seats = v.seats.map((i) => (i === c.info.id ? 0 : i));
    v.used = now;
    this.store(now);
    this.all({ t: 'veh', v: wire(v) });
  }

  /** Forgets the vehicle that has been empty for longest, borrowed traffic first. */
  private makeRoom(): void {
    if (this.vehicles.size < VEHICLES_MAX) return;
    const empty = [...this.vehicles.values()].filter((v) => !v.seats.some(Boolean));
    empty.sort((a, b) => Number(b.id[0] === 't') - Number(a.id[0] === 't') || a.used - b.used);
    const old = empty[0];
    if (!old) return;
    this.vehicles.delete(old.id);
    this.all({ t: 'gone', id: old.id });
  }

  private store(now: number): void {
    this.storedAt = now;
    void this.ctx.storage.put('vehicles', [...this.vehicles.values()]);
  }

  private remember(ws: WebSocket, c: Conn, now: number, every = 0): void {
    if (every && now - c.savedAt < every) return;
    c.savedAt = now;
    ws.serializeAttachment({ info: c.info, sid: c.sid, v: c.v, key: c.key } satisfies Saved);
  }

  private setShift(shift: number): void {
    if (shift === this.shift) return;
    this.shift = shift;
    void this.ctx.storage.put('shift', shift);
  }

  private leave(ws: WebSocket, hold = false): void {
    this.waiting.delete(ws);
    const c = this.conns.get(ws);
    if (!c) return;
    this.conns.delete(ws);
    const now = Date.now();
    const seat = this.vehicles.get(c.v)?.seats.indexOf(c.info.id) ?? -1;
    if (hold && seat >= 0) this.held.set(c.sid, { v: c.v, seat, until: now + SEAT_HELD_MS });
    this.getOut(c, now);
    this.all({ t: 'leave', i: c.info.id });
    if (!this.conns.size) this.emptied = now;
  }

  private sweep(now: number): void {
    for (const [ws, since] of this.waiting) if (now - since > HELLO_MS) this.refuse(ws, 'mesaj');
    for (const [ws, c] of this.conns) if (now - c.seen > (Number(this.env.SILENT_MS) || SILENT_MS)) this.drop(ws, 'sessiz', true);
  }

  private refuse(ws: WebSocket, code: ErrorCode): void {
    this.waiting.delete(ws);
    this.bye(ws, code);
  }
  private drop(ws: WebSocket, code: ErrorCode, hold = false): void {
    this.leave(ws, hold);
    this.bye(ws, code);
  }
  private bye(ws: WebSocket, code: ErrorCode): void {
    this.send(ws, { t: 'err', code });
    try {
      // A line that died without a goodbye stays listed for a long time; a room that wakes up must not take it for a player.
      ws.serializeAttachment({ dead: true });
      ws.close(CLOSE[code], code);
    } catch {
      // Already closed.
    }
  }

  private send(ws: WebSocket, m: ServerMsg): void {
    this.raw(ws, JSON.stringify(m));
  }
  private raw(ws: WebSocket, text: string): void {
    try {
      ws.send(text);
    } catch {
      // Its close event cleans up.
    }
  }
  private all(m: ServerMsg): void {
    const text = JSON.stringify(m);
    for (const ws of this.conns.keys()) this.raw(ws, text);
  }
  private others(me: WebSocket, m: ServerMsg): void {
    const text = JSON.stringify(m);
    for (const ws of this.conns.keys()) if (ws !== me) this.raw(ws, text);
  }
}

/** Senders stamp their states themselves, which hides network jitter; a clock that is far off is corrected. */
const clock = (k: number, now: number) => (Math.abs(k - now) < 2_000 ? k : now);
const near = (a: Pose, b: Pose) => Math.hypot(a[0] - b[0], a[2] - b[2]) < REACH;
/** Capitals do not matter, and neither does the dot: BIGA, biga and bıga are the same on a phone's keyboard. */
const plain = (s: string) => s.normalize('NFC').trim().toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/\u0307/g, '');
/** One household: the address itself, or for IPv6 its first half, because the rest changes at will. */
function network(ip: string | null): string {
  if (!ip?.includes(':')) return ip ?? 'yerel';
  const [head = '', tail] = ip.split('::');
  const a = head.split(':').filter(Boolean);
  const b = (tail ?? '').split(':').filter(Boolean);
  const all = tail === undefined ? a : [...a, ...Array<string>(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return all.slice(0, 4).map((x) => x.toLowerCase().replace(/^0+(?=.)/, '')).join(':');
}
const wire = ({ id, kind, color, p, seats }: Vehicle): VehicleInfo => ({ id, kind, color, p, seats });
