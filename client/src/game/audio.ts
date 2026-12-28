import type { WorldData } from '@shared/world';
import type { Point } from './audio/nodes';
import type { Kim, Konu } from './audio/speech';
import { Stage, type Ear, type Mix, type Own, type Signal } from './audio/stage';
import type { Heard } from './audio/vehicle';
import { files } from '../files';
import { TEL } from '../telefon/butce';
import { clamp, lerp } from './math';
import type { CarSpec } from './specs';

export type { Heard, Kim, Konu, Signal };

/** Gear and revs from the speed, for the ear: the note climbs and falls back when shifting. */
export function revs(spec: CarSpec, speed: number, throttle: number): number {
  const v = Math.abs(speed) / spec.top;
  const gears = [0.16, 0.31, 0.5, 0.74, 1.05];
  const g = Math.max(0, gears.findIndex((x) => v < x));
  const low = g ? gears[g - 1]! : 0;
  const r = (v - low) / (gears[g]! - low);
  return clamp((g ? lerp(0.42, 0.92, r) : lerp(0.1, 0.9, r)) + throttle * 0.08, 0.05, 1);
}

/** What the game calls. The recordings are in client/public/ses/ (made by tools/audio/), the parts of the player in `audio/`. */
export class Sound {
  private ctx: AudioContext | null = null;
  private stage: Stage | null = null;
  private world: { data: WorldData; slots?: readonly Point[] } | null = null;
  private level = 0.7;
  private parts: Mix = { vehicle: 1, ambience: 1, people: 1, ui: 1 };
  private quiet = 0;
  private tame = true;
  private clock: (() => number) | null = null;
  /** Recordings are unpacked only after this; phones wait until one is in the street. */
  after: Promise<void> = Promise.resolve();

  /** Browsers allow sound only after a click or key. */
  start(): void {
    if (document.hidden) return;
    if (this.ctx && this.stage) {
      clearTimeout(this.quiet);
      void this.ctx.resume();
      this.stage.volume(this.level, 0.12);
      return;
    }
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    const stage = (this.stage = new Stage(ctx, files('ses')));
    stage.volume(this.level);
    stage.mix(this.parts);
    if (this.clock) stage.speech.clock = this.clock;
    stage.wild = !this.tame;
    if (this.world) stage.town(this.world.data, this.world.slots);
    // Without recordings the game stays playable, only silent.
    this.after.then(() => stage.bank.load()).then(() => (TEL.sesAz ? undefined : stage.bank.rest())).catch((e: unknown) => console.warn('Sesler yüklenemedi', e));
    // Whoever hides the page wants silence, on the entry screen too.
    document.addEventListener('visibilitychange', () => (document.hidden ? this.mute() : this.start()));
  }
  /** Heard at this moment? On phones calls, other apps and the lock screen stop it; the next touch starts it again. */
  get awake(): boolean {
    return this.ctx?.state === 'running';
  }
  /** Surroundings and the ground under the feet follow from the world data; `slots` are the stands of the village buses. */
  town(data: WorldData, slots?: readonly Point[]): void {
    this.world = { data, ...(slots ? { slots } : {}) };
    this.stage?.town(data, slots);
  }
  /** Server time in ms, so that friends side by side hear the same shopkeeper. */
  time(clock: () => number): void {
    this.clock = clock;
    if (this.stage) this.stage.speech.clock = clock;
  }
  volume(v: number): void {
    this.level = v;
    if (this.ctx?.state === 'running') this.stage!.volume(v);
  }
  /** Shares of vehicles, surroundings, people and interface, 0..1 each. */
  mix(m: Partial<Mix>): void {
    this.parts = { ...this.parts, ...m };
    this.stage?.mix(this.parts);
  }
  private get live(): Stage | null {
    return this.ctx?.state === 'running' ? this.stage : null;
  }
  /** docs/sesler.md: the game reports what happened, here it is decided whether somebody comments on it. */
  say(konu: Konu, at: { x: number; y: number; z: number }, kim?: Kim, seed?: number): { text: string; sure: number } | null {
    return this.live?.say(konu, at, kim, seed) ?? null;
  }
  /** Voice of an animal at its place. */
  animal(c: Parameters<Stage['animal']>[0]): void {
    this.live?.animal(c);
  }
  /** Animals are about; see Stage.wild. */
  set wild(on: boolean) {
    this.tame = !on;
    if (this.stage) this.stage.wild = on;
  }
  /** `at` for the feet of somebody else, or for the ground under the own ones. */
  step(run: boolean, at?: Point): void {
    this.live?.step(run, at);
  }
  jump(): void {
    this.live?.jump();
  }
  land(v: number): void {
    this.live?.land(v);
  }
  /** A blow: in a vehicle a collision, on foot a landing. */
  thud(v: number): void {
    this.live?.thud(v);
  }
  bump(v: number): void {
    this.live?.bump(v);
  }
  splash(v: number, at?: Point): void {
    this.live?.splash(v, at);
  }
  door(spec?: CarSpec): void {
    this.live?.door(spec);
  }
  ui(kind: Signal): void {
    this.live?.ui(kind);
  }
  /** Once a frame. `own` is null on foot; without `hour` it is noon or night, following `day`. */
  update(dt: number, own: Own | null, heard: Heard[], ear: Ear, day: number, hour?: number): void {
    this.live?.update(dt, own, heard, ear, hour ?? (day > 0.5 ? 13 : 23));
  }
  stats() {
    return this.stage ? { state: this.ctx!.state, ...this.stage.stats() } : null;
  }
  mute(): void {
    const { ctx, stage } = this;
    if (!ctx || !stage || ctx.state !== 'running') return;
    stage.volume(0, 0.015);
    clearTimeout(this.quiet);
    this.quiet = window.setTimeout(() => void ctx.suspend(), 90);
  }
}
