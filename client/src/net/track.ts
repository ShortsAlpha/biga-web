import { INTERP_MS, STATE_HZ } from '@shared/protocol';
import { clamp, lerp, lerpAngle, wrap } from '../game/math';

/** What a friend sent, with the moment it was true on the server's clock. */
export interface Snap { k: number; x: number; y: number; z: number; yaw: number; pitch: number; roll: number; vx: number; vz: number; steer: number; a: number; f: number; v: string }
export type State = Omit<Snap, 'k'>;

/**
 * How far in the past friends are drawn: as little as the line allows. Late enough that nearly every state is there before it is
 * needed, which is its delay plus one interval between two states.
 */
export class Lag {
  private readonly late: number[] = [];
  private want = INTERP_MS.start;
  private now = INTERP_MS.start;
  /** A state arrived `ms` after it was true. */
  note(ms: number): void {
    if (ms < -500 || ms > 2000) return;
    this.late.push(ms);
    if (this.late.length > 120) this.late.shift();
    if (this.late.length < 15) return;
    const sorted = [...this.late].sort((a, b) => a - b);
    // A sender at 30 pictures a second sends some of his states one picture late.
    this.want = clamp(sorted[Math.floor(sorted.length * 0.95)]! + 1000 / STATE_HZ + 30, INTERP_MS.least, INTERP_MS.most);
  }
  /** Changes slowly, so that nobody seems to speed up or hesitate. */
  ms(dt: number): number {
    this.now += clamp(this.want - this.now, -25 * dt, 60 * dt);
    return this.now;
  }
}

/** The recent states of one player, read a little in the past so that there are two to move between. */
export class Track {
  private readonly list: Snap[] = [];

  push(s: Snap, jump = false): void {
    const last = this.list.at(-1);
    if (last && s.k <= last.k) {
      // A clock that was corrected backwards would otherwise stop the picture for as long.
      if (last.k - s.k < 1500) return;
      this.list.length = 0;
    }
    if (last && (jump || last.v !== s.v || Math.hypot(s.x - last.x, s.z - last.z) > 40)) this.list.length = 0;
    // Nothing is sent while standing still: the way starts shortly before the new state, not at the old one.
    else if (last && s.k - last.k > 260) this.list.push({ ...last, k: s.k - 90, vx: 0, vz: 0 });
    this.list.push(s);
    if (this.list.length > 40) this.list.splice(0, 20);
  }
  get last(): Snap | undefined {
    return this.list.at(-1);
  }
  clear(): void {
    this.list.length = 0;
  }

  at(t: number, out: State): boolean {
    const l = this.list;
    if (!l.length) return false;
    let i = l.length - 1;
    while (i > 0 && l[i]!.k > t) i--;
    const a = l[i]!;
    const b = l[i + 1];
    if (!b || t <= a.k) {
      // Nothing newer: roll on for a moment, then wait.
      const dt = t > a.k ? Math.min(0.25, (t - a.k) / 1000) : 0;
      Object.assign(out, a);
      // Along the bend he was in.
      const p = l[i - 1];
      const w = p && a.k - p.k < 400 && a.k > p.k ? clamp((wrap(a.yaw - p.yaw) / (a.k - p.k)) * 1000, -3, 3) : 0;
      const s = Math.sin((w * dt) / 2);
      const c = Math.cos((w * dt) / 2);
      out.x += (a.vx * c + a.vz * s) * dt;
      out.z += (a.vz * c - a.vx * s) * dt;
      if (a.vx || a.vz) out.yaw = wrap(a.yaw + w * dt);
      return true;
    }
    const T = (b.k - a.k) / 1000;
    const u = (t - a.k) / (b.k - a.k);
    // Cubic with the speeds at both ends.
    if (T < 0.4) {
      const u2 = u * u;
      const u3 = u2 * u;
      const h1 = u3 - 2 * u2 + u;
      const h2 = u3 - u2;
      const h = 3 * u2 - 2 * u3;
      out.x = lerp(a.x, b.x, h) + (h1 * a.vx + h2 * b.vx) * T;
      out.z = lerp(a.z, b.z, h) + (h1 * a.vz + h2 * b.vz) * T;
    } else {
      out.x = lerp(a.x, b.x, u);
      out.z = lerp(a.z, b.z, u);
    }
    out.y = lerp(a.y, b.y, u);
    out.yaw = lerpAngle(a.yaw, b.yaw, u);
    out.pitch = lerp(a.pitch, b.pitch, u);
    out.roll = lerp(a.roll, b.roll, u);
    out.vx = lerp(a.vx, b.vx, u);
    out.vz = lerp(a.vz, b.vz, u);
    out.steer = lerp(a.steer, b.steer, u);
    out.a = u < 0.5 ? a.a : b.a;
    out.f = u < 0.5 ? a.f : b.f;
    out.v = b.v;
    return true;
  }
}
