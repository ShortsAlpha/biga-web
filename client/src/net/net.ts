import { invitation } from './invite';
import { PROTOCOL, type ClientMsg, type ErrorCode, type Pose, type ServerMsg } from '@shared/protocol';

export interface Who { name: string; color: string; woman: boolean; /** Code of shared/look.ts. */ look?: string }
export type NetStatus = 'kapali' | 'baglaniyor' | 'acik' | 'koptu';
export interface NetEvents {
  message(m: ServerMsg): void;
  status(s: NetStatus, why?: ErrorCode): void;
  /** Where the player is, for the greeting after a lost connection. */
  pose(): Pose | undefined;
}

/** These need the player; everything else is tried again. */
const FINAL: ErrorCode[] = ['dolu', 'surum', 'baska', 'bekle'];
const PING_MS = 10_000;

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
  /** Server clock minus performance.now(). The shortest round trip of the last ones tells the truth best. */
  private offset = Date.now() - performance.now();
  private shown = this.offset;
  private slewed = performance.now();
  private samples: { rtt: number; offset: number }[] = [];
  private readonly sid = sessionId();
  ping = 0;

  constructor(private readonly on: NetEvents) {
    addEventListener('online', () => this.who && !this.welcome && this.open());
  }

  /** Server time in ms, without jumps while playing. */
  now(): number {
    const t = performance.now();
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
    this.been = false;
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
    if (!this.who) return;
    this.on.status(this.tries ? 'koptu' : 'baglaniyor');
    this.why = undefined;
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/ws`);
    this.ws = ws;
    this.heard = performance.now();
    ws.onopen = () => {
      const p = this.on.pose();
      const key = invitation();
      ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, ...this.who!, ...(key ? { key } : {}), sid: this.sid, b: __BUILD__, ...(p ? { p } : {}) } satisfies ClientMsg));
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
    this.tries = 0;
    if (!this.samples.length) this.offset = this.shown = now - performance.now();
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
  }
  private beat(): void {
    const t = performance.now();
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
    this.tries++;
    this.on.status('koptu');
    const wait = Math.min(10_000, 400 * 2 ** Math.min(6, this.tries)) * (0.7 + Math.random() * 0.6);
    this.retry = window.setTimeout(() => this.open(), wait);
  }
  private drop(): void {
    clearTimeout(this.retry);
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
function sessionId(): string {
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
