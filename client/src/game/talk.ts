import * as THREE from 'three';
import type { WorldData } from '@shared/world';
import { FACE } from './models/body/paint';
import type { Look } from './models/human';

/** What people have to say; docs/sesler.md holds the lines, the sound layer picks them and decides how often. */
export type Topic = 'selam' | 'kacis' | 'korna' | 'kaza' | 'drift' | 'cay' | 'esnaf' | 'muavin' | 'binis' | 'viraj' | 'fren' | 'hiz' | 'tumsek' | 'durak' | 'carpma' | 'taksi' | 'surucu' | 'kahve' | 'minibus';
export interface Who { kadin?: boolean; yasli?: boolean; tur?: string; /** Same person, same value. */ id?: unknown }
export interface Place3 { x: number; y: number; z: number }
type Voice = { say?: (konu: Topic, at: Place3, kim?: Who, seed?: number) => { text: string; sure: number } | null };

/** The voice has to match the person one sees. */
export const whoIs = (l: Look): Who => ({ kadin: l.shape.fem > 0.5, yasli: l.wear.face === FACE.yasli });

interface Bubble { el: HTMLElement; at: () => Place3 | null; until: number }

/** Passes events on to the sound layer and shows what was said above the one who said it. */
export class Talk {
  private readonly box = document.createElement('div');
  private bubbles: Bubble[] = [];
  private readonly v = new THREE.Vector3();
  show = true;

  constructor(private readonly sound: object) {
    this.box.className = 'bubbles';
    this.box.setAttribute('aria-hidden', 'true');
    // Below the interface, so that nothing said covers the map or the chat.
    const ui = document.querySelector('#ui');
    if (ui) ui.before(this.box);
    else document.body.append(this.box);
  }

  /** `at` may move with the speaker; null ends the bubble. */
  say(topic: Topic, at: () => Place3 | null, who?: Who, seed?: number, begun?: (sure: number) => void): boolean {
    const p = at();
    // The sound layer is written elsewhere and may not have this yet.
    const line = p && (this.sound as Voice).say?.(topic, p, who, seed);
    if (!line) return false;
    begun?.(line.sure);
    if (!this.show) return true;
    const el = document.createElement('p');
    el.textContent = line.text;
    this.box.append(el);
    this.bubbles.push({ el, at, until: performance.now() + Math.max(1.2, line.sure) * 1000 + 400 });
    if (this.bubbles.length > 5) this.bubbles.shift()!.el.remove();
    return true;
  }

  update(camera: THREE.PerspectiveCamera, w: number, h: number): void {
    const now = performance.now();
    this.bubbles = this.bubbles.filter((b) => {
      const p = this.show && now < b.until ? b.at() : null;
      if (!p) {
        b.el.remove();
        return false;
      }
      this.v.set(p.x, p.y + 0.55, p.z);
      const d = this.v.distanceTo(camera.position);
      this.v.project(camera);
      const seen = this.v.z < 1 && d < 45 && Math.abs(this.v.x) < 1.1 && Math.abs(this.v.y) < 1.2;
      b.el.style.visibility = seen ? 'visible' : 'hidden';
      if (seen) b.el.style.transform = `translate(${((this.v.x + 1) / 2) * w}px, ${((1 - this.v.y) / 2) * h}px) translate(-50%, -100%) scale(${Math.min(1, Math.max(0.62, 9 / d))})`;
      return true;
    });
  }
  clear(): void {
    for (const b of this.bubbles) b.el.remove();
    this.bubbles = [];
  }
}

/** Where the river runs. */
export class River {
  /** Pieces: ax, az, bx, bz, half width. */
  private readonly river: number[][] = [];
  constructor(data: WorldData) {
    for (const w of data.water) for (let i = 0; i + 3 < w.p.length; i += 2) this.river.push([w.p[i]!, w.p[i + 1]!, w.p[i + 2]!, w.p[i + 3]!, w.w / 2]);
  }
  /** Over the bed of the river, seen from above. */
  wet(x: number, z: number): boolean {
    return this.river.some(([ax, az, bx, bz, w]) => {
      const dx = bx! - ax!;
      const dz = bz! - az!;
      const t = Math.min(1, Math.max(0, ((x - ax!) * dx + (z - az!) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(x - ax! - dx * t, z - az! - dz * t) < w! * 0.85;
    });
  }
}

/** Turns what a bus does into what its passengers feel. Works from positions only, so the driver and the passengers feel the same. */
export class Ride {
  private last: { vx: number; vz: number; y: number; vy: number } | null = null;
  private side = 0;
  private along = 0;
  private bend = 0;
  private quick = false;
  private went = false;
  private halt = 0;
  private aboard = 0;

  /** Events of this frame. */
  feel(dt: number, v: { vx: number; vz: number; y: number; yaw: number; seats: number[] }, hit: number): Topic[] {
    const out: Topic[] = [];
    const speed = Math.hypot(v.vx, v.vz);
    const people = v.seats.filter(Boolean).length;
    if (people > this.aboard) out.push('binis');
    this.aboard = people;
    const l = this.last;
    if (l) {
      const ax = (v.vx - l.vx) / dt;
      const az = (v.vz - l.vz) / dt;
      const k = 1 - Math.exp(-6 * dt);
      this.along += (-ax * Math.sin(v.yaw) - az * Math.cos(v.yaw) - this.along) * k;
      this.side += (ax * Math.cos(v.yaw) - az * Math.sin(v.yaw) - this.side) * k;
      const vy = l.vy + ((v.y - l.y) / dt - l.vy) * (1 - Math.exp(-14 * dt));
      if (speed > 4 && Math.abs(vy - l.vy) / dt > 9) out.push('tumsek');
      this.last = { vx: v.vx, vz: v.vz, y: v.y, vy };
    } else this.last = { vx: v.vx, vz: v.vz, y: v.y, vy: 0 };
    if (hit > 2.2 || this.along < -16) out.push('carpma');
    else if (this.along < -4.2) out.push('fren');
    this.bend = Math.abs(this.side) > 3 ? this.bend + dt : 0;
    if (this.bend > 0.4) {
      out.push('viraj');
      this.bend = -1.5;
    }
    const quick = speed > (this.quick ? 17 : 19.5);
    if (quick && !this.quick) out.push('hiz');
    this.quick = quick;
    if (speed > 6) this.went = true;
    this.halt = speed < 0.4 ? this.halt + dt : 0;
    if (this.went && this.halt > 0.6) {
      out.push('durak');
      this.went = false;
    }
    return out;
  }
}
