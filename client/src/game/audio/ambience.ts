import { clamp, ease, lerp, smooth } from '../math';
import { type Desk, type Point, type Shot, filter, gain, glide, loop, panner, side } from './nodes';
import { NOWHERE, type Place, type Places } from './place';

/** Slow wandering between about -1 and 1 that never repeats. */
class Drift {
  private v = 0;
  private to = 0;
  private left = 0;
  constructor(private readonly pace: number) {}
  next(dt: number): number {
    if ((this.left -= dt) <= 0) (this.left = this.pace * (0.5 + Math.random())), (this.to = Math.random() * 2 - 1);
    return (this.v += (this.to - this.v) * ease(2.2 / this.pace, dt));
  }
}
/**
 * One recorded surrounding, played twice at slightly different speeds, now one louder, now the other: twenty seconds of
 * recording do not come round again in a way one would notice.
 */
class Bed {
  private srcs: AudioBufferSourceNode[] = [];
  private mix: GainNode[] = [];
  private out: GainNode | null = null;
  private f: BiquadFilterNode | null = null;
  private pan: StereoPannerNode | null = null;
  private readonly sway = new Drift(11);
  constructor(private readonly desk: Desk, readonly sound: string) {}
  set(dt: number, volume: number, cut = 20000, pan = 0): void {
    const { ctx, nature } = this.desk;
    const t = ctx.currentTime;
    if (!this.out) {
      if (volume < 0.004 || !this.desk.bank.get(this.sound)) return;
      this.pan = panner(ctx, pan, nature);
      this.out = gain(ctx, 0, this.pan);
      this.f = filter(ctx, 'lowpass', cut, 0.4, this.out);
      const at = Math.random();
      this.mix = [0, 1].map(() => gain(ctx, 0.7, this.f!));
      this.srcs = this.mix.map((g, i) => loop(this.desk, this.sound, g, i ? 1.017 : 0.985, (at + i * 0.47) % 1)!);
    }
    if (volume < 0.004 && this.out.gain.value < 0.005) return this.stop();
    glide(this.out.gain, volume < 0.004 ? 0 : volume, t, 0.6);
    glide(this.f!.frequency, cut, t, 0.5);
    glide(this.pan!.pan, pan, t, 0.15);
    const a = (Math.PI / 4) * (1 + 0.95 * clamp(this.sway.next(dt) * 1.4, -1, 1));
    glide(this.mix[0]!.gain, Math.cos(a), t, 0.5);
    glide(this.mix[1]!.gain, Math.sin(a), t, 0.5);
  }
  get on(): boolean {
    return !!this.out;
  }
  private stop(): void {
    const { ctx } = this.desk;
    const pan = this.pan!;
    this.out!.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
    this.srcs.forEach((s) => s.stop(ctx.currentTime + 0.1));
    this.srcs[0]!.onended = () => pan.disconnect();
    this.out = this.f = this.pan = null;
    this.srcs = this.mix = [];
  }
}

export interface Hours { shops: number; cars: number; birds: number; dark: number; dawn: number; school: number; work: number; shutter: number; tea: number }
const span = (h: number, a: number, b: number, c: number, d: number) => smooth(a, b, h) * (1 - smooth(c, d, h));
export const hoursAt = (h: number): Hours => ({
  shops: span(h, 7, 9.5, 19, 22.5),
  cars: 0.16 + 0.84 * span(h, 5.5, 8.5, 19.5, 24),
  birds: clamp(span(h, 4.8, 5.8, 9, 11) + 0.45 * span(h, 6, 7, 17.5, 19.6), 0, 1),
  dark: clamp(smooth(18, 20, h) + 1 - smooth(4.6, 6, h), 0, 1),
  dawn: span(h, 4.6, 5.4, 8, 9.5),
  school: span(h, 8.2, 8.6, 15.2, 15.8),
  work: span(h, 7.6, 8.6, 17.8, 19),
  shutter: span(h, 7.4, 8, 9, 10) + span(h, 18.8, 19.5, 21, 22),
  tea: span(h, 6.5, 8, 22.5, 24),
});

/** Something that makes itself heard now and then, from a place of its own. */
interface Caller {
  sound: string;
  volume: number;
  /** How often: 1 = with the pauses below, 0 = never. */
  much(p: Place, h: Hours): number;
  /** Seconds between two of them. */
  rest: [number, number];
  where(x: number, z: number): Point | null;
  /** Distance at which it has half its loudness. */
  ref: number;
}
const around = (near: number, far: number) => (x: number, z: number): Point => {
  const a = Math.random() * Math.PI * 2;
  const r = lerp(near, far, Math.random());
  return { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r };
};

/** The town around the listener: what is there, at this hour. */
export class Ambience {
  places: Places | null = null;
  /** The animals one sees have their own voices (game/hayvan/). */
  wild = false;
  place: Place = NOWHERE;
  private look = 0;
  private now = 0;
  private readonly beds: Record<string, Bed>;
  private readonly gust = new Drift(6);
  private readonly callers: Caller[];
  private readonly next: number[] = [];

  constructor(private readonly desk: Desk, private readonly shot: (s: Shot) => boolean) {
    this.beds = Object.fromEntries(['carsi', 'carsi-ugultu', 'trafik', 'cevreyolu', 'dere', 'gece-dere', 'kuslar', 'ruzgar', 'kahvehane', 'sanayi', 'otobus-alani', 'okul', 'gece'].map((n) => [n, new Bed(desk, n)]));
    this.callers = [
      { sound: 'cay-kasigi', volume: 0.3, much: (p, h) => h.tea * p.shops, rest: [6, 24], where: (x, z) => this.places?.table(x, z) ?? null, ref: 7 },
      { sound: 'zar', volume: 0.32, much: (p, h) => h.tea * (1 - smooth(18, 34, p.tea.d)), rest: [7, 26], where: () => this.place.tea, ref: 7 },
      { sound: 'kepenk', volume: 0.45, much: (p, h) => h.shutter * p.shops, rest: [16, 60], where: around(15, 60), ref: 13 },
      { sound: 'kedi', volume: 0.3, much: (p) => (this.wild ? 0 : p.town), rest: [50, 170], where: around(8, 30), ref: 10 },
      { sound: 'kopek', volume: 0.8, much: (p, h) => (0.12 + 0.88 * h.dark) * (1 - 0.7 * p.shops), rest: [20, 80], where: around(120, 300), ref: 60 },
      { sound: 'kopek-uzak', volume: 0.7, much: (p, h) => (this.wild ? h.dark * (1 - 0.6 * p.shops) : 0), rest: [35, 130], where: around(140, 320), ref: 60 },
      { sound: 'kedi-kavga', volume: 0.5, much: (p, h) => (this.wild ? h.dark * p.town : 0), rest: [110, 380], where: around(45, 110), ref: 26 },
      { sound: 'horoz', volume: 0.7, much: (p, h) => h.dawn * (1 - p.shops) * smooth(0.02, 0.3, p.town), rest: [18, 70], where: around(80, 220), ref: 60 },
      { sound: 'guvercin', volume: 0.35, much: (p, h) => (this.wild ? 0 : (1 - h.dark) * p.town * (0.3 + 0.7 * p.shops)), rest: [40, 130], where: around(10, 30), ref: 12 },
      { sound: 'uzak-korna', volume: 0.6, much: (p, h) => h.cars * p.town, rest: [22, 90], where: around(90, 220), ref: 60 },
      { sound: 'can', volume: 0.5, much: (p, h) => (1 - h.dark) * p.open, rest: [14, 60], where: around(70, 190), ref: 50 },
    ];
    this.next = this.callers.map((c) => Math.random() * c.rest[1]);
  }
  /** Beds that are sounding now. */
  get on(): string[] {
    return Object.keys(this.beds).filter((n) => this.beds[n]!.on);
  }
  update(dt: number, hour: number): void {
    const { ear } = this.desk;
    this.now += dt;
    if (this.places && (this.look -= dt) <= 0) (this.look = 0.4), (this.place = this.places.at(ear.x, ear.z));
    const p = this.place;
    const h = hoursAt(((hour % 24) + 24) % 24);
    const gust = this.gust.next(dt);
    const b = this.beds;
    const pan = (o: Point & { d: number }) => side(ear, o.x, o.z, o.d).pan * 0.75 * smooth(3, 25, o.d);
    const fall = (d: number, ref: number, end: number) => (d < end ? (1 - smooth(end * 0.5, end, d)) / (1 + (d / ref) ** 1.4) : 0);

    b['carsi']!.set(dt, 0.62 * p.shops * h.shops * (1 - 0.85 * p.works));
    // People talking and strolling, on top of the bustle, where the shops stand close.
    b['carsi-ugultu']!.set(dt, 0.55 * smooth(0.35, 0.85, p.shops) * h.shops * (1 - p.works));
    b['trafik']!.set(dt, 0.42 * p.town * h.cars * (1 - 0.35 * p.shops));
    b['cevreyolu']!.set(dt, 0.75 * h.cars * (1 - smooth(40, 650, p.road.d)) ** 1.5, 1200 + 9000 / (1 + p.road.d / 60), pan(p.road));
    const night = h.dark * (1 - smooth(40, 90, p.water.d));
    b['dere']!.set(dt, 0.8 * fall(p.water.d, 15, 90) * (1 - 0.4 * night), 1500 + 14000 / (1 + p.water.d / 20), pan(p.water));
    b['gece-dere']!.set(dt, 0.75 * h.dark * Math.max(fall(p.water.d, 35, 110), 0.3 * p.green, 0.35 * p.open), 20000, pan(p.water) * night);
    b['kuslar']!.set(dt, 0.7 * h.birds * clamp(p.trees * 0.55 + p.green * 0.5 + p.open * 0.35 - 0.25 * p.shops, 0, 1));
    b['ruzgar']!.set(dt, 1.1 * clamp(p.open * 0.8 + p.green * 0.25, 0, 1) * (1 + 0.45 * gust), 5000 + 3000 * gust);
    b['kahvehane']!.set(dt, 0.8 * h.tea * fall(p.tea.d, 9, 40), 1500 + 14000 / (1 + p.tea.d / 8), pan(p.tea));
    b['sanayi']!.set(dt, 0.6 * h.work * p.works);
    b['otobus-alani']!.set(dt, 0.7 * h.cars * fall(p.buses.d, 30, 130), 2000 + 14000 / (1 + p.buses.d / 30), pan(p.buses));
    b['okul']!.set(dt, 0.7 * h.school * fall(p.school.d, 60, 190), 1500 + 12000 / (1 + p.school.d / 45), pan(p.school));
    b['gece']!.set(dt, 0.8 * h.dark * p.town, 4500);

    this.callers.forEach((c, i) => {
      if (this.now < this.next[i]!) return;
      const much = clamp(c.much(p, h), 0, 1);
      const wait = lerp(c.rest[0], c.rest[1], Math.random());
      // Rare things stay rare, impossible ones are looked at again a little later.
      this.next[i] = this.now + (much > 0.05 ? wait / Math.max(0.25, much) : 4 + Math.random() * 6);
      const at = Math.random() < much * 4 ? c.where(ear.x, ear.z) : null;
      if (at) this.shot({ sound: c.sound, volume: c.volume * (0.65 + Math.random() * 0.35), rate: 0.95 + Math.random() * 0.1, at, ref: c.ref, echo: 0.2, to: this.desk.nature });
    });
  }
}
