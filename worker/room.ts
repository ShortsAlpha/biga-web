import { DurableObject } from 'cloudflare:workers';
import {
  Bucket, CLOSE, FIXES_MAX, MAX_PLAYERS, PROTOCOL, NAME_MAX, SEAT_HELD_MS, SPEED_MAX, VEHICLES_MAX, askedFor, bigaHour, parseClient,
  type ChatLine, type ClientMsg, type ErrorCode, type Fix, type Kind, type PlayerInfo, type Pose, type ServerMsg, type VehicleInfo,
} from '../shared/protocol';
import { decode } from '../shared/look';
import { SPECS } from '../client/src/game/specs';
import type { Env } from './index';
import { PHOTOS, PLATE } from './ozel/fotolar';

const seatsOf = (kind: Kind) => SPECS[kind]?.seats.length ?? 4;

/** Kept on the socket, so that a room that was asleep still knows who is here. */
interface Saved { info: PlayerInfo; sid: string; v: string; /** Opens the personal pictures for as long as this line is up; empty for a guest. */ key: string; /** Came with the invitation link. */ friend?: boolean; /** Household, see `network`. */ net?: string; /** Put out by the room; the socket may linger for a while. */ dead?: boolean }
interface Conn {
  info: PlayerInfo;
  sid: string;
  key: string;
  friend?: boolean;
  net?: string;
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
  fix: Bucket;
  /** Every other browser sews the new clothes. */
  look: Bucket;
}
interface Vehicle extends VehicleInfo { used: number; /** Sessions on its seats: only they get back in after a restart without standing beside it. */ sids?: string[]; /** Last driven by a friend; guests do not push it out of the list. */ kept?: boolean }
/** What all guests of one household may do together; coming back with a new name does not refill it. */
interface Household { joins: Bucket; chat: Bucket; cars: Bucket }

/** A background tab may only get one timer a minute; whoever is silent for longer than this is gone. */
const SILENT_MS = 100_000;
const HELLO_MS = 10_000;
const CHAT_KEPT = 30;
const SAVE_MS = 20_000;
/** Cars and chat are written together at most this often. */
const WRITE_MS = 2_000;
/** An empty car that nobody has used for this long is back where the town has it, once somebody enters the empty room. */
const STALE_MS = 30 * 60_000;
/** Guests from one address at a time. Mobile networks put many people behind one, so not too few. */
const GUESTS = 6;
/** Lines from one address that have not said who they are. */
const SILENT = 4;
/** Guests may turn the room's clock this often, all of them together. */
const HOUR_MS = 60_000;
/** One entry of the storage per note, so that a new one does not write all the others again. */
const FIX = 'fix:';
/** How far from a car one may be to get in, and how far from it one can end up getting out. */
const REACH = 14;

/**
 * The one city. It only wakes for messages, so Cloudflare can put it to sleep while nobody plays, and it passes states on as they
 * come in. Its one timer runs for two seconds at most, while something still has to be written.
 */
export class CityRoom extends DurableObject<Env> {
  private readonly conns = new Map<WebSocket, Conn>();
  private readonly waiting = new Map<WebSocket, number>();
  private vehicles = new Map<string, Vehicle>();
  private chat: ChatLine[] = [];
  private readonly houses = new Map<string, Household>();
  private turned = 0;
  /** Wrong keys per address. Forgotten with the memory, which is enough to make guessing slow. */
  private readonly wrong = new Map<string, Bucket>();
  private storedAt = 0;
  /** What has changed since it was last written. */
  private readonly dirty = new Set<'vehicles' | 'chat'>();
  private writtenAt = 0;
  private writer: ReturnType<typeof setTimeout> | null = null;
  /** Seats of people whose line broke, by session. */
  private readonly held = new Map<string, { v: string; seat: number; until: number }>();
  /** Build of the page that belongs to this worker; '' while developing. */
  private build = '';
  /** Hours between the room's clock and the real one. Ends with the evening: an empty room goes back to the real time. */
  private shift = 0;
  private emptied = 0;
  /** What the players found wrong in the town, oldest first. */
  private readonly fixes = new Map<string, Fix>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      const [vehicles, chat, shift, turned, fixes, build] = await Promise.all([
        ctx.storage.get<Vehicle[]>('vehicles'), ctx.storage.get<ChatLine[]>('chat'), ctx.storage.get<number>('shift'), ctx.storage.get<number>('turned'), ctx.storage.list<Fix>({ prefix: FIX }),
        env.ASSETS.fetch('https://assets.local/surum.json').then((r) => (r.ok ? r.json<{ build?: string }>() : null)).catch(() => null),
      ]);
      this.build = build?.build ?? '';
      for (const v of vehicles ?? []) this.vehicles.set(v.id, v);
      for (const f of [...fixes.values()].sort((a, b) => a.c - b.c)) this.fixes.set(f.id, f);
      this.chat = chat ?? [];
      this.shift = shift ?? 0;
      this.turned = turned ?? 0;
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
    return { ...s, rolling: false, seen: now, moved: 0, jumped: 0, savedAt: now, strikes: 0, floods: 0, state: new Bucket(16, 24), other: new Bucket(4, 12), chat: new Bucket(0.7, 5), fix: new Bucket(0.5, 10), look: new Bucket(0.2, 3) };
  }

  override async fetch(req: Request): Promise<Response> {
    const now = Date.now();
    const { pathname } = new URL(req.url);
    if (pathname.startsWith('/api/foto/')) return this.photo(pathname.slice(10), req.headers.get('X-Anahtar') ?? '');
    this.sweep(now);
    const net = network(req.headers.get('CF-Connecting-IP'));
    // Whoever opens lines and says nothing loses the oldest of them; nobody is turned away because of him. A Map keeps the order.
    const silent = [...this.waiting.keys()].filter((ws) => this.ctx.getTags(ws)[0] === net);
    if (silent.length >= SILENT * (net === LOCAL ? 4 : 1)) this.refuse(silent[0]!, 'mesaj');
    else if (this.waiting.size >= 64) this.refuse(this.waiting.keys().next().value!, 'mesaj');
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [net]);
    this.waiting.set(server, now);
    return new Response(null, { status: 101, webSocket: client });
  }

  private photo(name: string, key: string): Response {
    if (key.length < 20 || ![...this.conns.values()].some((c) => c.friend && c.key === key)) return new Response('Yasak', { status: 403 });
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
      if (!quiet) c.floods = Math.max(0, c.floods - 0.1);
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
    const net = this.ctx.getTags(ws)[0] ?? LOCAL;
    const friend = this.invited(m.key, net, now);
    const most = setting(this.env.GUESTS, GUESTS);
    // 0 shuts the door for guests altogether.
    if (!friend && !most) return this.refuse(ws, 'dolu');
    if (!friend && !this.house(net).joins.take(now)) return this.refuse(ws, 'bekle');
    if (!this.conns.size) {
      if (now - this.emptied > 60_000) this.setShift(0);
      this.tidy(now);
    }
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
      if (!friend) {
        let guests = 0;
        for (const c of this.conns.values()) if (!c.friend && c.net === net) guests++;
        if (this.conns.size >= MAX_PLAYERS || guests >= most) return this.refuse(ws, 'dolu');
      }
      const used = new Set([...this.conns.values()].map((c) => c.info.id));
      for (id = 1; used.has(id); id++);
    }
    this.waiting.delete(ws);
    const info: PlayerInfo = { id, name: this.nameFor(m.name), color: m.color, woman: m.look ? decode(m.look)?.figur === 1 : m.woman, ...(m.look ? { look: m.look } : {}), away: false, p: m.p ?? old?.info.p ?? [0, 0, 0, 0], a: 0 };
    const c = this.conn({ info, sid: m.sid, v: old?.v ?? '', key: friend ? crypto.randomUUID() : '', friend, net }, now);
    this.conns.set(ws, c);
    const seat = this.resume(c, m.p, now);
    this.remember(ws, c, now);
    this.send(ws, {
      // What was said before belongs to those who know each other.
      t: 'welcome', you: id, now, chat: friend ? this.chat : [], shift: this.shift, friend, key: c.key, plate: PLATE,
      players: [...this.conns.values()].map((o) => o.info),
      vehicles: [...this.vehicles.values()].map(wire),
    });
    this.others(ws, { t: 'join', p: info });
    if (seat) this.others(ws, { t: 'veh', v: wire(seat) });
  }

  /** For the first one in an empty room: cars left behind long ago are home again. */
  private tidy(now: number): void {
    const before = this.vehicles.size;
    for (const v of this.vehicles.values()) if (now - v.used > setting(this.env.STALE_MS, STALE_MS)) this.vehicles.delete(v.id);
    if (this.vehicles.size !== before) this.store(now);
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
      (v.sids ??= [])[h.seat] = c.sid;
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

  /** Nobody can pass for somebody who is here already: the one who comes later gets a number. */
  private nameFor(name: string): string {
    const taken = new Set([...this.conns.values()].map((c) => plain(c.info.name)));
    let own = name;
    for (let n = 2; taken.has(plain(own)); n++) own = `${[...name].slice(0, NAME_MAX - 1 - String(n).length).join('').trimEnd()} ${n}`;
    return own;
  }

  private house(net: string): Household {
    if (this.houses.size > 500) this.houses.clear();
    let h = this.houses.get(net);
    // At home and in the tests everybody has the same address.
    const k = net === LOCAL ? 20 : 1;
    if (!h) this.houses.set(net, (h = { joins: new Bucket(0.1 * k, 8 * k), chat: new Bucket(0.3, 4), cars: new Bucket(0.1 * k, 6 * k) }));
    return h;
  }
  /** Did he come with the invitation link? Whoever guesses too often is not told that a guess was right. */
  private invited(key: string | undefined, net: string, now: number): boolean {
    if (!key || this.wrong.get(net)?.empty(now)) return false;
    if (this.sameKey(key)) return true;
    if (this.wrong.size > 500) this.wrong.clear();
    const g = this.wrong.get(net) ?? new Bucket(0.1, 8);
    g.take(now);
    this.wrong.set(net, g);
    return false;
  }
  private sameKey(code: string): boolean {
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
      case 'map':
        if (!!c.info.map === m.on) return;
        c.info.map = m.on;
        return this.others(ws, { t: 'map', i: c.info.id, on: m.on });
      case 'look':
        if (c.info.look === m.x) return;
        if (!c.look.take(now)) return;
        c.info.look = m.x;
        c.info.woman = decode(m.x)?.figur === 1;
        this.remember(ws, c, now);
        return this.others(ws, { t: 'look', i: c.info.id, x: m.x });
      case 'chat': {
        if (!c.chat.take(now) || (!c.friend && !this.house(c.net ?? LOCAL).chat.take(now))) return;
        const line: ChatLine = { i: c.info.id, n: c.info.name, c: c.info.color, x: m.x, s: now };
        this.chat = [...this.chat, line].slice(-CHAT_KEPT);
        this.write('chat', now);
        return this.all({ t: 'chat', ...line });
      }
      case 'q':
        // Everybody sees a held-up car where a friend beside it does. A stranger could make cars leap; around him each computer works it out.
        if (!c.friend) return;
        return this.others(ws, { t: 'q', i: c.info.id, k: clock(m.k, now), l: m.l });
      case 'hour':
        if (!c.friend) {
          if (now - this.turned < HOUR_MS) return this.send(ws, { t: 'wait' });
          this.turned = now;
          void this.ctx.storage.put('turned', now);
        }
        this.setShift(m.h === null ? 0 : (((m.h - bigaHour(now)) % 24) + 24) % 24);
        return this.all({ t: 'hour', n: c.info.name, h: m.h, shift: this.shift });
      case 'fixes':
        if (!c.friend) return;
        return this.send(ws, { t: 'fixes', list: [...this.fixes.values()] });
      case 'fix': {
        if (!c.friend) return;
        const old = this.fixes.get(m.d.id);
        // Sent again because the receipt got lost.
        if (old) return this.send(ws, { t: 'fix', f: old });
        // No answer: the page asks again a little later.
        if (!c.fix.take(now)) return;
        if (this.fixes.size >= FIXES_MAX) return this.send(ws, { t: 'fixno', id: m.d.id });
        const f: Fix = { ...m.d, n: c.info.name, c: now };
        this.fixes.set(f.id, f);
        void this.ctx.storage.put(FIX + f.id, f);
        return this.friends({ t: 'fix', f });
      }
      case 'fixdel':
        if (!c.friend) return;
        if (!this.fixes.delete(m.id)) return this.send(ws, { t: 'fixdel', id: m.id });
        void this.ctx.storage.delete(FIX + m.id);
        return this.friends({ t: 'fixdel', id: m.id });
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
    // The room does not know the town. If a guest took a car as another kind, or from somewhere else, a friend's word counts more.
    if (v && c.friend && !v.kept && !v.seats.some(Boolean) && (v.kind !== m.kind || apart(v.p, m.p) > 60)) {
      this.vehicles.delete(v.id);
      v = undefined;
    }
    // The room was restarted and has forgotten who sat where. Nobody has moved the car since if it is empty.
    // Only for somebody who really sat in it: otherwise anybody could call every car to himself.
    const back = m.back && !c.moved && v?.sids?.includes(c.sid);
    if (!back && !near(v?.p ?? m.p, c.info.p)) return this.send(ws, { t: 'deny', id: m.id, why: 'uzak' });
    const taken = (i: number) => (v?.seats[i] ?? 0) !== 0 || this.kept(m.id, i, c.sid, now);
    const free = m.seat === 'surucu' && !taken(0) ? 0 : Array.from({ length: seatsOf(v?.kind ?? m.kind) }, (_, i) => i).find((i) => i > 0 && !taken(i));
    // Somebody aboard who asks for the wheel while it is taken or kept stays where he is.
    if (free === undefined || (free > 0 && v?.seats.includes(c.info.id))) return this.send(ws, { t: 'deny', id: m.id, why: 'dolu' });
    if (back && v && !v.seats.some(Boolean)) v.p = m.p;
    if (!v) {
      if (!c.friend && !this.house(c.net ?? LOCAL).cars.take(now)) return this.send(ws, { t: 'deny', id: m.id, why: 'olmaz' });
      if (!this.makeRoom(!!c.friend)) return this.send(ws, { t: 'deny', id: m.id, why: 'olmaz' });
    }
    if (c.v) this.getOut(c, now);
    if (!v) {
      v = { id: m.id, kind: m.kind, color: m.color, p: m.p, seats: Array(seatsOf(m.kind)).fill(0), used: now };
      this.vehicles.set(v.id, v);
    }
    v.seats[free] = c.info.id;
    (v.sids ??= [])[free] = c.sid;
    if (!free) v.kept = !!c.friend;
    v.used = now;
    c.v = v.id;
    c.info.p = v.p;
    c.rolling = false;
    this.remember(ws, c, now);
    this.store(now);
    this.all({ t: 'veh', v: wire(v) });
  }

  /** `hold`: the line broke; the session may come back into the seat. */
  private getOut(c: Conn, now: number, hold = false): void {
    const v = this.vehicles.get(c.v);
    c.v = '';
    if (!v) return;
    if (!hold && v.sids) v.sids = v.sids.map((s) => (s === c.sid ? '' : s));
    v.seats = v.seats.map((i) => (i === c.info.id ? 0 : i));
    v.used = now;
    this.store(now);
    this.all({ t: 'veh', v: wire(v) });
  }

  /** Forgets the vehicle that has been empty for longest, borrowed traffic first. A guest cannot make a friend's disappear. */
  private makeRoom(friend: boolean): boolean {
    if (this.vehicles.size < VEHICLES_MAX) return true;
    const empty = [...this.vehicles.values()].filter((v) => !v.seats.some(Boolean) && (friend || !v.kept));
    empty.sort((a, b) => Number(b.id[0] === 't') - Number(a.id[0] === 't') || a.used - b.used);
    const old = empty[0];
    if (!old) return false;
    this.vehicles.delete(old.id);
    this.all({ t: 'gone', id: old.id });
    return true;
  }

  private store(now: number): void {
    this.storedAt = now;
    this.write('vehicles', now);
  }
  /** At once if the last time was long enough ago, otherwise together with whatever else changes until then. */
  private write(what: 'vehicles' | 'chat', now: number): void {
    this.dirty.add(what);
    const wait = this.writtenAt + WRITE_MS - now;
    if (wait <= 0) this.flush(now);
    else this.writer ??= setTimeout(() => this.flush(Date.now()), wait);
  }
  private flush(now: number): void {
    clearTimeout(this.writer);
    this.writer = null;
    if (!this.dirty.size) return;
    this.writtenAt = now;
    const all: Record<string, unknown> = {};
    if (this.dirty.has('vehicles')) all.vehicles = [...this.vehicles.values()];
    if (this.dirty.has('chat')) all.chat = this.chat;
    this.dirty.clear();
    void this.ctx.storage.put(all);
  }

  private remember(ws: WebSocket, c: Conn, now: number, every = 0): void {
    if (every && now - c.savedAt < every) return;
    c.savedAt = now;
    ws.serializeAttachment({ info: c.info, sid: c.sid, v: c.v, key: c.key, friend: !!c.friend, net: c.net ?? LOCAL } satisfies Saved);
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
    this.getOut(c, now, hold);
    this.all({ t: 'leave', i: c.info.id });
    if (this.conns.size) return;
    this.emptied = now;
    this.flush(now);
  }

  private sweep(now: number): void {
    for (const [ws, since] of this.waiting) if (now - since > HELLO_MS) this.refuse(ws, 'mesaj');
    for (const [ws, c] of this.conns) if (now - c.seen > setting(this.env.SILENT_MS, SILENT_MS)) this.drop(ws, 'sessiz', true);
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
  private friends(m: ServerMsg): void {
    const text = JSON.stringify(m);
    for (const [ws, c] of this.conns) if (c.friend) this.raw(ws, text);
  }
  private others(me: WebSocket, m: ServerMsg): void {
    const text = JSON.stringify(m);
    for (const ws of this.conns.keys()) if (ws !== me) this.raw(ws, text);
  }
}

/** Senders stamp their states themselves, which hides network jitter; a clock that is far off is corrected. */
const clock = (k: number, now: number) => (Math.abs(k - now) < 2_000 ? k : now);
const apart = (a: Pose, b: Pose) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const near = (a: Pose, b: Pose) => apart(a, b) < REACH;
/** A number from the settings; 0 is one too. */
const setting = (v: string | undefined, usual: number) => (v === undefined || v.trim() === '' || !Number.isFinite(Number(v)) ? usual : Number(v));
/** Capitals do not matter, and neither does the dot: BIGA, biga and bıga are the same on a phone's keyboard. */
const plain = (s: string) => s.normalize('NFC').trim().toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/\u0307/g, '');
/** Without Cloudflare in front there is no address: at home and in the tests. */
export const LOCAL = 'yerel';
/** One household: the address itself, or for IPv6 its first half, because the rest changes at will. */
export function network(ip: string | null): string {
  if (!ip || /^(127\.|::1$)/.test(ip)) return LOCAL;
  if (!ip.includes(':')) return ip;
  const [head = '', tail] = ip.split('::');
  const a = head.split(':').filter(Boolean);
  const b = (tail ?? '').split(':').filter(Boolean);
  const all = tail === undefined ? a : [...a, ...Array<string>(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return all.slice(0, 4).map((x) => x.toLowerCase().replace(/^0+(?=.)/, '')).join(':');
}
const wire = ({ id, kind, color, p, seats }: Vehicle): VehicleInfo => ({ id, kind, color, p, seats });
