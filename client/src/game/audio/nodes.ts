import type { Bank } from './bank';
import { clamp, smooth } from '../math';

export type Ground = 'asfalt' | 'parke' | 'cim' | 'toprak';
export interface Point { x: number; z: number }
export interface Shot { sound: string; volume: number; rate?: number; at?: Point; ref?: number; echo?: number; to?: AudioNode; /** Seconds in which it comes and goes, for a piece out of a loop. */ fade?: number }

/** What the parts of the sound share. */
export interface Desk {
  ctx: BaseAudioContext;
  bank: Bank;
  /** Sums: own vehicle, everything outside it, surroundings, people, interface; `echo` returns from the house fronts. */
  own: AudioNode;
  street: AudioNode;
  nature: AudioNode;
  people: AudioNode;
  screen: AudioNode;
  echo: AudioNode;
  ear: { x: number; z: number; yaw: number };
}

const last = new WeakMap<AudioParam, number>();
/** Moves a value smoothly; a change too small to hear costs nothing. */
export function glide(p: AudioParam, v: number, t: number, tau: number): void {
  const was = last.get(p);
  if (was !== undefined && Math.abs(v - was) <= Math.abs(was) * 0.004 + 1e-5) return;
  last.set(p, v);
  p.setTargetAtTime(v, t, tau);
}
/** Once per block of 128 samples instead of for every one: a moving filter otherwise costs more than all recordings together. */
function coarse(p: AudioParam): void {
  try {
    p.automationRate = 'k-rate';
  } catch {
    // Some browsers fix the rate; then it only costs more.
  }
}
export function panner(ctx: BaseAudioContext, pan: number, to: AudioNode): StereoPannerNode {
  const p = ctx.createStereoPanner();
  coarse(p.pan);
  p.pan.value = pan;
  p.connect(to);
  return p;
}
export function gain(ctx: BaseAudioContext, v: number, ...to: AudioNode[]): GainNode {
  const g = ctx.createGain();
  coarse(g.gain);
  g.gain.value = v;
  for (const n of to) g.connect(n);
  return g;
}
export function filter(ctx: BaseAudioContext, type: BiquadFilterType, hz: number, q: number, to: AudioNode): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  for (const p of [f.frequency, f.Q, f.gain, f.detune]) coarse(p);
  f.frequency.value = hz;
  f.Q.value = q;
  f.connect(to);
  return f;
}
export function once(ctx: BaseAudioContext, buffer: AudioBuffer, to: AudioNode, rate = 1, wait = 0): AudioBufferSourceNode {
  const s = ctx.createBufferSource();
  s.buffer = buffer;
  s.playbackRate.value = rate;
  s.connect(to);
  s.start(ctx.currentTime + wait);
  return s;
}
/** Starts a loop somewhere in its middle; null while its recording is on the way. */
export function loop(desk: Desk, name: string, to: AudioNode, rate = 1, where = Math.random()): AudioBufferSourceNode | null {
  const buffer = desk.bank.get(name);
  if (!buffer) return null;
  const s = desk.ctx.createBufferSource();
  s.buffer = buffer;
  s.loop = true;
  const [a, b] = desk.bank.list[name]?.dongu ?? [0, buffer.duration];
  s.loopStart = a;
  s.loopEnd = b;
  s.playbackRate.value = rate;
  s.connect(to);
  s.start(0, a + (b - a) * where * 0.999);
  return s;
}
/** Beyond this nothing on the street is heard. */
export const FAR = 140;
export const nearness = (d: number, ref = 6) => (1 / (1 + (Math.max(0, d - 2) / ref) ** 1.25)) * (1 - smooth(FAR * 0.65, FAR, d));
/** -0.9 left .. 0.9 right, and how much it is behind, 0..1. */
export function side(ear: Desk['ear'], x: number, z: number, d: number): { pan: number; back: number } {
  const dx = x - ear.x;
  const dz = z - ear.z;
  const k = 1 / Math.max(5, d);
  return { pan: clamp((dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) * k, -1, 1) * 0.88, back: clamp((dx * Math.sin(ear.yaw) + dz * Math.cos(ear.yaw)) * k, 0, 1) };
}
/** Air swallows the high notes, and the ear hears them less from behind. */
export const airCut = (d: number, back: number) => clamp((16000 / (1 + d / 28)) * (1 - 0.45 * back), 500, 16000);
