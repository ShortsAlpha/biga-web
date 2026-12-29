import { clamp, ease, lerp, smooth } from '../math';
import type { CarSpec } from '../specs';
import { TEL } from '../../telefon/butce';
import { type Desk, type Ground, FAR, airCut, filter, gain, glide, loop, nearness, once, panner, side } from './nodes';
import { ENGINES, Gearbox, profileOf, type Profile } from './profiles';

const SOUND = 343;
const ROLL: Record<Ground, string> = { asfalt: 'yol-asfalt', parke: 'yol-tas', cim: 'yol-toprak', toprak: 'yol-toprak' };
const LAYERS = ['ralanti', 'orta', 'yuksek'] as const;
const ROADS = [...new Set(Object.values(ROLL))];
interface Part { src: AudioBufferSourceNode; g: GainNode; f?: BiquadFilterNode }
/** `wet` 0..1: driving through water; `scrape` 0..1: along a wall. */
export interface Turning { speed: number; pedal: number; skid: number; horn: boolean; ground: Ground; wet?: boolean; scrape?: number }

/** One running vehicle, the own one or somebody else's. */
export class VehicleVoice {
  readonly profile: Profile;
  readonly box: Gearbox;
  private readonly out: GainNode;
  private readonly far: BiquadFilterNode | null = null;
  private readonly pan: StereoPannerNode | null = null;
  private readonly tone: BiquadFilterNode;
  private readonly engine: GainNode;
  private readonly layers: (Part | null)[] = [null, null, null];
  private readonly parts = new Map<string, Part>();
  private horn: Part | null = null;
  private tuneEnd = 0;
  private fastest = 0;
  private doors = 0;
  private readonly wake: number;
  private hold = false;
  dead = false;

  static ready(desk: Desk, spec: CarSpec): boolean {
    const { engine } = profileOf(spec);
    // Asks for all three at once, so that they are on their way together.
    return LAYERS.map((r) => desk.bank.get(`${engine}-${r}`)).every(Boolean);
  }
  constructor(private readonly desk: Desk, readonly spec: CarSpec, private readonly own: boolean, starting: boolean, speed: number) {
    const { ctx, bank } = desk;
    const p = (this.profile = profileOf(spec));
    this.box = new Gearbox(spec, p);
    // Heard for the first time in the middle of a drive: straight into the right gear.
    for (let i = 0; i < 40; i++) this.box.step(0.1, speed, 0.25);
    this.out = gain(ctx, 0);
    if (own) this.out.connect(desk.own);
    else {
      this.pan = panner(ctx, 0, desk.street);
      this.far = filter(ctx, 'lowpass', 6000, 0.5, this.pan);
      this.out.connect(this.far);
      this.far.connect(gain(ctx, 0.2, desk.echo));
    }
    this.engine = gain(ctx, 0, this.out);
    this.tone = filter(ctx, 'lowpass', p.bright[0], 0.6, this.engine);
    const starter = starting ? bank.get('mars') : null;
    this.wake = ctx.currentTime + (starter ? Math.min(0.8, starter.duration * 0.6) : 0);
    if (starter) this.once('mars', 0.55, p.size * 1.02);
  }
  private once(name: string, volume: number, rate = 1, wait = 0): void {
    const { ctx, bank } = this.desk;
    const b = bank.get(bank.any(name));
    if (!b) return;
    const g = gain(ctx, volume, this.out);
    once(ctx, b, g, rate, wait).onended = () => g.disconnect();
  }
  /** A loop that exists only while it is heard. */
  private part(name: string, volume: number, rate: number, cut = 0, tau = 0.08): void {
    const { ctx } = this.desk;
    const t = ctx.currentTime;
    let p = this.parts.get(name);
    if (!p) {
      if (volume < 0.003) return;
      const g = gain(ctx, 0, this.out);
      const f = cut ? filter(ctx, 'lowpass', cut, 0.5, g) : undefined;
      const src = loop(this.desk, name, f ?? g, rate);
      if (!src) return;
      this.parts.set(name, (p = { src, g, ...(f ? { f } : {}) }));
    }
    glide(p.g.gain, volume, t, tau);
    glide(p.src.playbackRate, rate, t, 0.07);
    if (p.f && cut) glide(p.f.frequency, cut, t, 0.05);
    if (volume < 0.003 && p.g.gain.value < 0.002) this.end(p, 0.02), this.parts.delete(name);
  }
  private end(p: Part, tau: number): void {
    const t = this.desk.ctx.currentTime;
    p.g.gain.cancelScheduledValues(t);
    p.g.gain.setTargetAtTime(0, t, tau);
    p.src.stop(t + tau * 8);
    p.src.onended = () => p.g.disconnect();
  }
  /** A recording that is not heard at the present revs does not run: it would cost as much as a loud one. */
  private layer(i: number, volume: number, rate: number): void {
    const { ctx } = this.desk;
    let l = this.layers[i]!;
    if (!l) {
      if (volume < 0.01) return;
      const g = gain(ctx, 0, this.tone);
      const src = loop(this.desk, `${this.profile.engine}-${LAYERS[i]}`, g, rate);
      if (!src) return;
      this.layers[i] = l = { src, g };
    }
    glide(l.g.gain, volume, ctx.currentTime, 0.04);
    glide(l.src.playbackRate, rate, ctx.currentTime, 0.035);
    if (volume < 0.01 && l.g.gain.value < 0.004) this.end(l, 0.01), (this.layers[i] = null);
  }
  /** `at` is left out for the own vehicle; `away` is the speed at which it moves away. */
  update(dt: number, s: Turning, at?: { x: number; z: number; d: number; away: number }): void {
    const { ctx, ear } = this.desk;
    const t = ctx.currentTime;
    const p = this.profile;
    const v = Math.abs(s.speed);
    const running = t >= this.wake;
    const changed = this.box.step(dt, s.speed, running ? s.pedal : 0);
    const { rpm, load, spool } = this.box;
    const bend = at ? SOUND / (SOUND + clamp(at.away, -60, 60)) : 1;

    if (at) {
      const { pan, back } = side(ear, at.x, at.z, at.d);
      glide(this.pan!.pan, pan, t, 0.05);
      glide(this.far!.frequency, airCut(at.d, back), t, 0.08);
      glide(this.out.gain, nearness(at.d), t, 0.07);
    } else glide(this.out.gain, 1, t, 0.02);

    // Three recordings, each moved to the present revs; the nearest one or two are heard.
    const { at: taken, max } = ENGINES[p.engine];
    const turns = lerp(taken[0], max, rpm);
    const [a, b, c] = [Math.log(taken[0]), Math.log(taken[1]), Math.log(taken[2])];
    const l = Math.log(turns);
    const place = l < b ? (l - a) / (b - a) : 1 + (l - b) / (c - b);
    taken.forEach((turn, i) => {
      const w = i === 2 ? clamp(place - 1, 0, 1) : clamp(1 - Math.abs(place - i), 0, 1);
      this.layer(i, Math.sin((w * Math.PI) / 2), (turns / turn) * p.pitch * bend);
    });
    glide(this.tone.frequency, lerp(p.bright[0], p.bright[1], clamp(load * 0.6 + rpm * 0.4, 0, 1)), t, 0.05);
    glide(this.engine.gain, running ? p.loud * (0.34 + 0.4 * load + 0.26 * rpm) : 0, t, running ? 0.08 : 0.02);
    if (p.turbo && (this.own || p.turbo > 0.5)) this.part('turbo', p.turbo * 0.3 * smooth(0.12, 0.85, spool), (0.42 + 0.7 * spool) * bend);
    // Lifting off after a hard pull lets the turbo sigh.
    if (p.turbo > 0.4 && this.hold && s.pedal < 0.1 && spool > 0.4) this.once('havali-fren', 0.09 * p.turbo, 1.7);
    this.hold = s.pedal > 0.5;
    if (changed && this.own) this.once('vites', 0.13, 0.85 + 0.2 * p.size);
    if (p.air) {
      this.fastest = Math.max(this.fastest, v);
      if (v < 0.4 && this.fastest > 2.2) {
        this.fastest = 0;
        this.once('havali-fren', p.stops ? 0.3 : 0.6, 0.94 + Math.random() * 0.1);
        if (p.stops) this.doors = t + 0.5;
      }
      // The tone first, then the doors; whoever drives on at once keeps them shut.
      if (this.doors && t > this.doors) {
        if (v < 0.4) {
          for (const wait of [0, 0.36, 0.72]) this.once('kapi-bip', 0.45, 1, wait);
          this.once('kapi-otobus', 0.5, 1.12, 1);
        }
        this.doors = 0;
      }
    }

    const road = s.wet ? '' : ROLL[s.ground];
    const soft = s.ground === 'cim';
    const rolling = smooth(0.5, 26, v) ** 0.8 * (s.ground === 'asfalt' ? 0.62 : soft ? 0.4 : 0.8);
    const turn = clamp(0.55 + v / 26, 0.5, 1.9) * (0.62 + 0.38 * p.size) * bend;
    for (const name of ROADS) this.part(name, name === road ? rolling : 0, turn, soft ? 1100 : 12000);
    if (this.own) this.part('ruzgar-hiz', smooth(10, 48, v) * 0.55, 0.8 + v / 130, 0, 0.15);
    this.part('suda', s.wet ? 0.25 + 0.55 * smooth(0, 9, v) : 0, 0.85 + v / 60);
    this.part('surtunme', (s.scrape ?? 0) * 0.6 * smooth(0.5, 8, v), 0.75 + v / 45, 0, 0.04);
    const slide = s.skid > 0.08 ? s.skid * (s.ground === 'asfalt' ? 0.62 : s.ground === 'parke' ? 0.45 : 0.16) : 0;
    // On soft ground the rubber only tears at the grass.
    this.part('lastik', slide, (0.8 + 0.3 * smooth(0, 24, v) + 0.1 * s.skid) * (0.55 + 0.45 * p.size) * bend, s.ground === 'asfalt' || s.ground === 'parke' ? 9000 : 500, 0.05);
    this.toot(s.horn, bend);
  }
  private toot(on: boolean, bend: number): void {
    const { ctx, bank } = this.desk;
    const t = ctx.currentTime;
    const h = this.profile.horn;
    if (h.tune) {
      // A tune that has begun is played to its end, and again while the button is held.
      const b = on && t > this.tuneEnd ? bank.get(h.sound) : null;
      if (!b) return;
      this.once(h.sound, 0.9, h.rate);
      this.tuneEnd = t + b.duration / h.rate + 0.05;
    } else if (on) {
      if (!this.horn) {
        const g = gain(ctx, 0, this.out);
        const src = loop(this.desk, h.sound, g, h.rate);
        if (!src) return;
        this.horn = { src, g };
        g.gain.setTargetAtTime(0.95, t, 0.008);
      }
      glide(this.horn.src.playbackRate, h.rate * bend, t, 0.05);
    } else if (this.horn) this.end(this.horn, 0.02), (this.horn = null);
  }
  /** The engine is switched off (`tau` long) or the voice is needed elsewhere (short). */
  stop(tau: number): void {
    if (this.dead) return;
    this.dead = true;
    const t = this.desk.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(0, t, tau);
    const end = t + tau * 9;
    const layers = this.layers.filter((l) => l !== null);
    for (const l of layers) {
      // The engine runs down as it falls silent.
      if (this.own) l.src.playbackRate.setTargetAtTime(l.src.playbackRate.value * 0.4, t, tau * 1.6);
      l.src.stop(end);
    }
    for (const x of [...this.parts.values(), ...(this.horn ? [this.horn] : [])]) x.src.stop(end);
    const clear = () => {
      this.out.disconnect();
      this.far?.disconnect();
      this.pan?.disconnect();
    };
    if (layers[0]) layers[0].src.onended = clear;
    else clear();
  }
}

export interface Heard { /** Whose sound it is, so that a car keeps its voice even after a picture that took long. */ who?: object; x: number; z: number; speed: number; spec: CarSpec; horn: boolean; skid: boolean }
interface Followed { who: object | undefined; voice: VehicleVoice; x: number; z: number; d: number; away: number; speed: number; pedal: number; ground: Ground; look: number }

/** Gives the few voices to the vehicles that are loudest at the ear. */
export class Street {
  private list: Followed[] = [];
  constructor(private readonly desk: Desk, private readonly most: number, private readonly groundAt: (x: number, z: number) => Ground) {}
  get count(): number {
    return this.list.length;
  }
  /** Somebody else's running engine at the ear: the driver takes over, no starter needed. */
  running(spec: CarSpec): boolean {
    return this.list.some((f) => f.voice.spec === spec && f.d < 9);
  }
  update(dt: number, heard: Heard[]): void {
    const { ear } = this.desk;
    const all = heard.map((h) => {
      const d = Math.hypot(h.x - ear.x, h.z - ear.z);
      return { h, d, old: null as Followed | null, score: nearness(d) * profileOf(h.spec).loud * (h.horn ? 4 : 1) };
    }).filter((o) => o.d < FAR);
    const lost: Followed[] = [];
    for (const f of this.list) {
      const same = f.who && all.find((o) => !o.old && o.h.who === f.who && o.h.spec === f.voice.spec);
      if (same) (same.old = f), (same.score *= 1.5);
      else lost.push(f);
    }
    // Otherwise (somebody has just taken it over) it is the same model about where that one must be by now.
    for (const f of lost) {
      let best: (typeof all)[number] | null = null;
      let near = 2.5 + (Math.abs(f.speed) + 6) * dt * 1.6;
      for (const o of all) {
        const m = Math.hypot(o.h.x - f.x, o.h.z - f.z);
        if (!o.old && o.h.spec === f.voice.spec && m < near) (near = m), (best = o);
      }
      if (best) (best.old = f), (best.score *= 1.5);
    }
    const chosen = all.filter((o) => o.score > 0.004 && (o.old || VehicleVoice.ready(this.desk, o.h.spec))).sort((a, b) => b.score - a.score).slice(0, this.most);
    // Phones: one voice at a time. A dozen parts for each of eight cars at once made one picture three times as long; the loudest comes first.
    const fresh = TEL.sesAz ? chosen.find((o) => !o.old) : null;
    if (fresh) chosen.splice(0, chosen.length, ...chosen.filter((o) => o.old || o === fresh));
    const kept = new Set(chosen.map((o) => o.old));
    for (const f of this.list) if (!kept.has(f)) f.voice.stop(0.07);
    this.list = chosen.map(({ h, d, old }) => {
      const f = old ?? { who: h.who, voice: new VehicleVoice(this.desk, h.spec, false, false, h.speed), x: h.x, z: h.z, d, away: 0, speed: h.speed, pedal: 0.25, ground: 'asfalt' as Ground, look: 0 };
      const away = (d - f.d) / dt;
      f.away += ((Math.abs(away) > 90 ? 0 : away) - f.away) * ease(9, dt);
      const push = (Math.abs(h.speed) - Math.abs(f.speed)) / dt / h.spec.accel;
      f.pedal += (clamp(push > -0.12 ? 0.22 + push * 1.2 : 0, 0, 1) * (Math.abs(h.speed) > 0.3 ? 1 : 0) - f.pedal) * ease(5, dt);
      if ((f.look -= dt) <= 0) (f.look = 0.3), (f.ground = this.groundAt(h.x, h.z));
      Object.assign(f, { who: h.who, x: h.x, z: h.z, d, speed: h.speed });
      f.voice.update(dt, { speed: h.speed, pedal: f.pedal, skid: h.skid ? 0.75 : 0, horn: h.horn, ground: f.ground }, f);
      return f;
    });
  }
}
