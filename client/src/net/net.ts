import { LINE, asProtocol } from '@shared/davet';
import { invitation, refused } from './invite';
import { PROTOCOL, type ClientMsg, type ErrorCode, type Pose, type ServerMsg } from '@shared/protocol';

export interface Who { name: string; color: string; woman: boolean; /** Code of shared/look.ts. */ look?: string }
/** `yalniz`: nobody answers. The game goes on alone, and the line is tried again without a word. */
export type NetStatus = 'kapali' | 'baglaniyor' | 'acik' | 'koptu' | 'yalniz';
export interface NetEvents {
  message(m: ServerMsg): void;
  status(s: NetStatus, why?: ErrorCode): void;
  /** Where the player is, for the greeting after a lost connection. */
  pose(): Pose | undefined;
}

/** These need the player; everything else is tried again. */
const FINAL: ErrorCode[] = ['surum', 'baska'];
const PING_MS = 10_000;
/** So many tries in a row without an answer, then alone. */
const TRIES = 3;
/** Nobody waits longer than this at the door. */
const DOOR_MS = 7_000;

/** The line to the friends' room. Only for those with the invitation; for everybody else it is never opened. */
export class Net {
  private ws: WebSocket | null = null;
  private who: Who | null = null;
  private tries = 0;
  private retry = 0;
  private pinger = 0;
  private heard = 0;
  private welcome = false;
  private why: ErrorCode | undefined;
  /** Let in at least once since `join`. */
  private been = false;
  /** Plays without the others until somebody answers. */
  private alone = false;
  /** Server clock minus performance.now(). The shortest round trip of the last ones tells the truth best. */
  private offset = Date.now() - performance.now();
  private shown = this.offset;
  /** Server clock minus the clock of the device. */
  private skew = 0;
  private slewed = performance.now();
  private samples: { rtt: number; offset: number }[] = [];
  private readonly sid = sessionId();
  ping = 0;

  constructor(private readonly on: NetEvents) {
    addEventListener('online', () => this.who && !this.welcome && this.open());
    // A phone cuts the line of a page that is not in sight. Back in sight he does not wait for the next try.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || !this.who) return;
      if (this.welcome) this.poke();
      else if (this.retry) this.open();
    });
  }

  /** Server time in ms, without jumps while playing. Without a server it is the time of the device, and everything that lives by the clock goes on. */
  now(): number {
    const t = performance.now();
    // This clock stands still while a phone sleeps, that of the device does not.
    if (!this.welcome) this.offset = Date.now() - t + this.skew;
    const step = ((t - this.slewed) / 1000) * 40;
    this.slewed = t;
    const d = this.offset - this.shown;
    this.shown = Math.abs(d) > 1500 ? this.offset : this.shown + Math.max(-step, Math.min(step, d));
    return t + this.shown;
  }
  get open_(): boolean {
    return this.welcome;
  }

  join(who: Who): void {
    this.who = who;
    this.been = this.alone = false;
    this.tries = 0;
    this.open();
  }
  leave(): void {
    this.who = null;
    this.ws?.close(1000);
    this.drop();
    this.on.status('kapali');
  }
  /** Other clothes: told now, and again after a broken line. */
  dress(look: string): void {
    if (this.who) this.who = { ...this.who, look };
    this.send({ t: 'look', x: look });
  }
  send(m: ClientMsg): boolean {
    // A full buffer means the line is stuck: states are worthless later, so they are not queued.
    if (!this.welcome || this.ws?.readyState !== WebSocket.OPEN || (this.ws.bufferedAmount > 8000 && (m.t === 's' || m.t === 'd'))) return false;
    this.ws.send(JSON.stringify(m));
    return true;
  }

  private open(): void {
    this.drop();
    const key = invitation();
    if (!this.who || !key) return;
    if (!this.alone) this.on.status(this.tries ? 'koptu' : 'baglaniyor');
    this.why = undefined;
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/ws`, [LINE, asProtocol(key)]);
    this.ws = ws;
    this.heard = performance.now();
    ws.onopen = () => {
      const p = this.on.pose();
      ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, ...this.who!, sid: this.sid, b: __BUILD__, ...(p ? { p } : {}) } satisfies ClientMsg));
    };
    ws.onmessage = (e) => {
      this.heard = performance.now();
      const m = JSON.parse(e.data as string) as ServerMsg;
      if (m.t === 'err') this.why = m.code;
      else if (m.t === 'pong') this.pong(m.c, m.s);
      else {
        if (m.t === 'welcome') this.welcomed(m.now);
        this.on.message(m);
      }
    };
    ws.onclose = () => this.ws === ws && this.closed();
    this.pinger = window.setInterval(() => this.beat(), 2_500);
  }

  private welcomed(now: number): void {
    this.welcome = this.been = true;
    this.alone = false;
    this.tries = 0;
    if (!this.samples.length) this.offset = this.shown = now - performance.now();
    this.skew = now - Date.now();
    this.samples = [];
    this.on.status('acik');
    for (const ms of [0, 250, 600, 1200, 2000]) setTimeout(() => this.poke(), ms);
  }
  private poked = 0;
  private poke(): void {
    this.poked = performance.now();
    this.send({ t: 'ping', c: Math.round(performance.now() * 10) / 10 });
  }
  private pong(c: number, s: number): void {
    const t = performance.now();
    const rtt = t - c;
    this.ping = Math.round(rtt);
    this.samples = [...this.samples, { rtt, offset: s + rtt / 2 - t }].slice(-8);
    this.offset = this.samples.reduce((a, b) => (b.rtt < a.rtt ? b : a)).offset;
    this.skew = this.offset + t - Date.now();
  }
  private beat(): void {
    const t = performance.now();
    if (!this.welcome && !document.hidden && t - this.heard > DOOR_MS) return this.closed();
    if (this.welcome && t - this.poked > PING_MS) this.poke();
    // Two answers missing: the line is dead even if the browser has not noticed. In a hidden tab timers are rare, so it gets longer.
    if (t - this.heard > (document.hidden ? 150_000 : PING_MS * 2 + 4_000)) this.closed();
  }

  private closed(): void {
    this.drop();
    if (!this.who) return;
    // A greeting that was not understood will not be understood the next time either.
    if (this.why && (FINAL.includes(this.why) || (this.why === 'mesaj' && !this.been))) {
      this.who = null;
      this.on.status('kapali', this.why);
      return;
    }
    // The invitation is not the right one (any more): from now on he plays as everybody else does.
    if (this.why === 'davet') {
      refused();
      this.who = null;
      this.on.status('yalniz', 'davet');
      return;
    }
    this.tries++;
    if (this.tries >= TRIES && !this.alone) {
      this.alone = true;
      this.on.status('yalniz');
    } else if (!this.alone) this.on.status('koptu');
    const wait = Math.min(this.alone ? 30_000 : 10_000, 400 * 2 ** Math.min(6, this.tries)) * (0.7 + Math.random() * 0.6);
    this.retry = window.setTimeout(() => this.open(), wait);
  }
  private drop(): void {
    clearTimeout(this.retry);
    this.retry = 0;
    clearInterval(this.pinger);
    this.welcome = false;
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      ws.onopen = ws.onmessage = ws.onclose = null;
      ws.close();
    }
  }
}

/** The same for this tab after a reload, another one for a second tab. */
export function sessionId(): string {
  try {
    const old = sessionStorage.getItem('biga-sid');
    if (old) return old;
    const id = crypto.randomUUID();
    sessionStorage.setItem('biga-sid', id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}
