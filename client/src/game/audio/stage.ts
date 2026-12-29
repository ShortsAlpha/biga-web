import type { WorldData } from '@shared/world';
import { TEL } from '../../telefon/butce';
import { clamp, lerp, smooth } from '../math';
import type { CarSpec } from '../specs';
import { Ambience } from './ambience';
import { Bank } from './bank';
import { type Desk, type Ground, type Point, type Shot, airCut, filter, gain, glide, once, panner, side } from './nodes';
import { Places } from './place';
import { profileOf } from './profiles';
import { ABOARD, Speech, type Kim, type Konu } from './speech';
import { Street, VehicleVoice, type Heard } from './vehicle';

/** `x`, `z`: the vehicle itself, when it is not where the camera is; `wet`: driving through the river. */
export interface Own { spec: CarSpec; speed: number; throttle: number; skid: number; horn: boolean; inside: boolean; x?: number; z?: number; wet?: boolean }
export interface Mix { vehicle: number; ambience: number; people: number; ui: number }
export interface Ear { x: number; z: number; yaw: number }
export type Signal = 'katildi' | 'ayrildi' | 'mesaj' | 'harita' | 'hata';

/** Other vehicles, and single sounds, at the same time. */
export const VOICES = 8;
export const SHOTS = 22;
const TICK = 1 / 40;
const STEPS: Record<Ground, string> = { asfalt: 'adim-tas', parke: 'adim-tas', cim: 'adim-cim', toprak: 'adim-cakil' };
/** Others' vehicles against the own one. */
const STREET = 0.95;
/** Brings the sum to an ordinary loudness; the limiter behind it catches the rest. */
const LIFT = 1.9;

/** The whole sound of the game in one audio context; also runs in an offline one, for measuring. */
export class Stage {
  readonly bank: Bank;
  readonly speech: Speech;
  readonly desk: Desk;
  private readonly master: GainNode;
  private readonly cars: GainNode;
  private readonly others: GainNode;
  private readonly people: GainNode;
  private readonly nature: GainNode;
  private readonly screen: GainNode;
  private readonly outside: { cut: BiquadFilterNode; g: GainNode };
  private readonly cabin: BiquadFilterNode;
  private readonly street: Street;
  private readonly around: Ambience;
  private places: Places | null = null;
  private mine: VehicleVoice | null = null;
  private ground: Ground = 'asfalt';
  private hour = 12;
  private lookAt = 0;
  private due = 0;
  private playing = 0;
  private sweepAt = 0;
  private owed = 0;
  private other = false;
  private wet = false;
  private crashed = { at: -1, v: 0 };
  private scrape = 0;

  constructor(readonly ctx: BaseAudioContext, from: string, to: AudioNode = ctx.destination) {
    this.bank = new Bank(ctx, from);
    this.speech = new Speech(this.bank);
    // Everything ends in a limiter and then a curve that cannot give more than 0.97: no clipping, whatever happens at once.
    const last = ctx.createWaveShaper();
    const curve = new Float32Array(2049);
    for (let i = 0; i < curve.length; i++) {
      const x = i / 1024 - 1;
      const a = Math.abs(x);
      curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27));
    }
    last.curve = curve;
    last.connect(to);
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -12;
    limit.knee.value = 8;
    limit.ratio.value = 10;
    limit.attack.value = 0.003;
    limit.release.value = 0.2;
    // The browser's compressor raises everything by a fixed amount; this takes it back.
    limit.connect(gain(ctx, 0.54, last));
    this.master = gain(ctx, 0.7, gain(ctx, LIFT, limit));
    this.cars = gain(ctx, 1, this.master);
    this.screen = gain(ctx, 0.7, this.master);
    this.cabin = filter(ctx, 'lowpass', 20000, 0.5, gain(ctx, 0.62, this.cars));
    const out = gain(ctx, 1, this.master);
    const cut = filter(ctx, 'lowpass', 20000, 0.4, out);
    this.outside = { cut, g: out };
    // Other people's vehicles obey the vehicle volume and the closed window.
    this.others = gain(ctx, STREET, cut);
    this.nature = gain(ctx, 1, cut);
    this.people = gain(ctx, 1, cut);
    const room = ctx.createConvolver();
    room.buffer = echo(ctx);
    room.connect(gain(ctx, 0.5, cut));
    this.desk = { ctx, bank: this.bank, own: this.cabin, street: this.others, nature: this.nature, people: this.people, screen: this.screen, echo: room, ear: { x: 0, z: 0, yaw: 0 } };
    this.street = new Street(this.desk, VOICES, (x, z) => this.groundAt(x, z));
    this.around = new Ambience(this.desk, (s) => this.shot(s));
  }

  town(data: WorldData, slots?: readonly Point[]): void {
    this.places = this.around.places = new Places(data, slots);
  }
  volume(v: number, tau = 0.05): void {
    glide(this.master.gain, clamp(v, 0, 1), this.ctx.currentTime, tau);
  }
  mix(m: Mix): void {
    const t = this.ctx.currentTime;
    glide(this.cars.gain, m.vehicle, t, 0.05);
    glide(this.others.gain, STREET * m.vehicle, t, 0.05);
    glide(this.nature.gain, m.ambience, t, 0.05);
    glide(this.people.gain, m.people, t, 0.05);
    glide(this.screen.gain, 0.7 * m.ui, t, 0.05);
  }
  private groundAt(x: number, z: number): Ground {
    return this.places?.ground(x, z) ?? 'asfalt';
  }
  stats() {
    const box = this.mine?.box;
    return {
      vehicles: this.street.count + (this.mine ? 1 : 0), beds: this.around.on, shots: this.playing, ground: this.ground, place: this.around.place,
      rpm: box?.rpm ?? 0, gear: box?.gear ?? 0, load: box?.load ?? 0, unpackedMB: Math.round(this.bank.unpacked / 1e5) / 10,
    };
  }

  /** One single sound; false when too many are playing already, it would not be heard, or it is not loaded yet. */
  shot(s: Shot): boolean {
    const { ctx, ear } = this.desk;
    if (this.playing >= (s.to === this.nature ? SHOTS - 8 : SHOTS)) return false;
    const buffer = this.bank.get(this.bank.any(s.sound));
    if (!buffer) return false;
    let volume = s.volume;
    const to = s.to ?? this.cars;
    let out: AudioNode = to;
    const chain: AudioNode[] = [];
    if (s.at) {
      const d = Math.hypot(s.at.x - ear.x, s.at.z - ear.z);
      volume /= 1 + (d / (s.ref ?? 6)) ** 1.4;
      if (volume < 0.0015) return false;
      const { pan, back } = side(ear, s.at.x, s.at.z, d);
      const p = panner(ctx, pan, to);
      out = filter(ctx, 'lowpass', airCut(d, back), 0.5, p);
      chain.push(p, out);
    }
    const g = gain(ctx, volume, out);
    chain.push(g);
    if (s.echo) {
      const e = gain(ctx, s.echo, this.desk.echo);
      (out === to ? g : out).connect(e);
      chain.push(e);
    }
    if (s.fade) {
      // k-rate is fine here: a second of it has hundreds of steps.
      const [from, end] = [ctx.currentTime, ctx.currentTime + buffer.duration / (s.rate ?? 1)];
      g.gain.setValueAtTime(0, from);
      g.gain.linearRampToValueAtTime(volume, from + s.fade);
      g.gain.setValueAtTime(volume, Math.max(from + s.fade, end - s.fade - 0.12));
      g.gain.linearRampToValueAtTime(0, end - 0.1);
    }
    this.playing++;
    once(ctx, buffer, g, s.rate).onended = () => {
      this.playing--;
      for (const n of chain) n.disconnect();
    };
    return true;
  }
  /** Somebody says something; null when it is not the moment. */
  say(konu: Konu, at: Point, kim: Kim = {}, seed?: number): { text: string; sure: number } | null {
    const { ctx, ear } = this.desk;
    const now = ctx.currentTime;
    const inside = ABOARD.has(konu) && !!this.mine;
    if (!inside && Math.hypot(at.x - ear.x, at.z - ear.z) > 45) return null;
    const line = this.speech.pick(now, konu, at, kim, seed, this.hour);
    if (!line) return null;
    this.speech.done(now, konu, at, kim, line.name);
    void this.bank.need(line.name).then((b) => {
      // Too late is worse than silent.
      if (!b || ctx.currentTime - now > 1) return;
      // Passengers sit in the same bus: no distance, no window in between.
      this.shot(inside ? { sound: line.name, volume: 0.8, echo: 0, to: this.cars } : { sound: line.name, volume: 1, at, ref: 9, echo: 0.12, to: this.people });
    });
    return { text: line.text, sure: line.sure };
  }
  /** An animal (game/hayvan/). Its recording is fetched when one of its kind is near for the first time; then the voice may come a moment late, but not more. */
  animal(c: { sound: string; x: number; z: number; volume: number; ref: number; fade?: number; echo?: number }): void {
    const { ctx, ear } = this.desk;
    if (Math.hypot(c.x - ear.x, c.z - ear.z) > c.ref * 9) return;
    const now = ctx.currentTime;
    const sound = this.bank.any(c.sound);
    void this.bank.need(sound).then((b) => {
      if (b && ctx.currentTime - now < 0.7) this.shot({ sound, volume: c.volume, rate: 0.95 + Math.random() * 0.1, at: c, ref: c.ref, echo: c.echo ?? 0.06, to: this.nature, ...(c.fade ? { fade: c.fade } : {}) });
    });
  }
  /** Real animals are about: the ambience does not add any in the neighbourhood by chance. */
  set wild(on: boolean) {
    this.around.wild = on;
  }
  step(run: boolean, at?: Point): void {
    const on = at ? this.groundAt(at.x, at.z) : this.ground;
    // At the own feet there is no side to hear it from.
    const near = !at || Math.hypot(at.x - this.desk.ear.x, at.z - this.desk.ear.z) < 7;
    this.shot({ sound: STEPS[on], volume: (run ? 0.62 : 0.34) * (0.8 + Math.random() * 0.4), rate: (run ? 1.08 : 0.97) * (0.94 + Math.random() * 0.12), echo: 0.05, ...(near ? {} : { at: at!, ref: 6 }), to: near ? this.master : this.people });
  }
  jump(): void {
    this.shot({ sound: 'zipla', volume: 0.5, rate: 0.95 + Math.random() * 0.1, to: this.master });
  }
  land(v: number): void {
    this.shot({ sound: 'inis', volume: clamp(0.3 + v * 0.07, 0.3, 1), rate: 1.05 - Math.min(0.2, v * 0.02), echo: 0.08, to: this.master });
  }
  /** Somebody or something falls into the water. */
  splash(v: number, at?: Point): void {
    this.shot({ sound: 'suya-dusme', volume: clamp(0.25 + v * 0.06, 0.25, 1), rate: 1.15 - Math.min(0.3, v * 0.02), echo: 0.15, ...(at ? { at, ref: 12 } : {}), to: this.master });
  }
  door(spec?: CarSpec): void {
    const p = spec ? profileOf(spec) : null;
    if (p?.open) return;
    if (p?.air) return void this.shot({ sound: 'kapi-otobus', volume: 0.7, echo: 0.1 });
    const rate = (p?.size ?? 1) * (0.96 + Math.random() * 0.08);
    this.shot({ sound: 'kapi-ac', volume: 0.6, rate, echo: 0.08 });
    setTimeout(() => this.shot({ sound: 'kapi-kapa', volume: 0.75, rate, echo: 0.12 }), 380);
  }
  /** Hitting something at `v` m/s. Blows in quick succession are one long scrape. */
  crash(v: number): void {
    const t = this.ctx.currentTime;
    const again = t - this.crashed.at;
    if (again < 0.35) this.scrape = 1;
    if (again < 0.3 && v < this.crashed.v * 1.6) return void (this.crashed.at = t);
    this.crashed = { at: t, v };
    const rate = (this.mine?.profile.size ?? 1) * (0.94 + Math.random() * 0.12);
    this.shot({ sound: v < 4 ? 'carpma-hafif' : v < 10 ? 'carpma-orta' : 'carpma-agir', volume: clamp(v < 4 ? 0.25 + v * 0.15 : v < 10 ? 0.35 + v * 0.06 : 0.6 + (v - 10) * 0.03, 0, 1), rate, echo: 0.2 });
    if (v > 9) this.shot({ sound: 'cam', volume: clamp((v - 7) * 0.06, 0, 0.7), rate: 0.95 + Math.random() * 0.1, echo: 0.2 });
  }
  /** Coming down on the springs. */
  bump(v: number): void {
    this.shot({ sound: 'suspansiyon', volume: clamp(0.25 + v * 0.1, 0, 1), rate: this.mine?.profile.size ?? 1, echo: 0.05 });
  }
  thud(v: number): void {
    if (this.mine) this.crash(v);
    else this.land(v);
  }
  ui(kind: Signal): void {
    this.shot({ sound: `ui-${kind}`, volume: 0.8, to: this.screen });
  }

  /** Once a frame; the work itself happens 40 times a second at most. */
  update(dt: number, own: Own | null, heard: Heard[], ear: Ear, hour: number): void {
    this.due += dt;
    if (this.due < TICK - 0.002) return;
    const step = Math.min(this.due, 0.25);
    this.due = 0;
    this.hour = ((hour % 24) + 24) % 24;
    const t = this.ctx.currentTime;
    Object.assign(this.desk.ear, ear);
    if ((this.lookAt -= step) <= 0) (this.lookAt = 0.15), (this.ground = this.groundAt(own?.x ?? ear.x, own?.z ?? ear.z));

    if (this.mine && this.mine.spec !== own?.spec) this.mine.stop(own ? 0.05 : 0.2), (this.mine = null);
    if (own && !this.mine && VehicleVoice.ready(this.desk, own.spec)) this.mine = new VehicleVoice(this.desk, own.spec, true, Math.abs(own.speed) < 1 && !this.street.running(own.spec), own.speed);
    this.scrape = Math.max(0, this.scrape - step * 3);
    if (own && this.mine) {
      const driving = Math.abs(own.speed) < 0.6 || Math.sign(own.throttle) === Math.sign(own.speed);
      this.mine.update(step, { speed: own.speed, pedal: driving ? Math.abs(own.throttle) : 0, skid: own.skid, horn: own.horn, ground: this.ground, wet: !!own.wet, scrape: this.scrape });
    }
    if (own?.wet && !this.wet) this.splash(Math.abs(own.speed));
    this.wet = !!own?.wet;
    // Windows closed: the street is dull and the own engine comes through the floor.
    const shut = own && !profileOf(own.spec).open ? (own.inside ? 1 : 0.3) : 0;
    glide(this.outside.cut.frequency, shut ? lerp(9000, 850, smooth(0.3, 1, shut)) : 20000, t, 0.12);
    glide(this.outside.g.gain, lerp(1, 0.55, shut), t, 0.12);
    glide(this.cabin.frequency, shut === 1 ? 1900 : 20000, t, 0.12);
    // Phones hear the street in every second step only; each voice glides to where it is told to be.
    this.owed += step;
    if (TEL.sesAz && (this.other = !this.other)) return;
    this.street.update(this.owed, heard);
    this.around.update(this.owed, this.hour);
    this.owed = 0;
    if (t > this.sweepAt) (this.sweepAt = t + (TEL.sesAz ? 4 : 20)), this.bank.sweep((n) => this.around.on.includes(n));
  }
}

/** What house fronts send back: a few single reflections and a short, dull rest. Not a recording but a property of the room. */
function echo(ctx: BaseAudioContext): AudioBuffer {
  const n = Math.round(ctx.sampleRate * 0.8);
  const b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (const c of [0, 1]) {
    const x = b.getChannelData(c);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / ctx.sampleRate;
      low += (Math.random() * 2 - 1 - low) * lerp(0.6, 0.12, Math.min(1, t * 1.6));
      x[i] = t < 0.012 ? 0 : low * Math.exp(-t / 0.15);
    }
    for (let k = 0; k < 6; k++) x[Math.round((0.012 + Math.random() * 0.075) * ctx.sampleRate)]! += (Math.random() < 0.5 ? -1 : 1) * (0.9 - k * 0.1);
  }
  return b;
}
