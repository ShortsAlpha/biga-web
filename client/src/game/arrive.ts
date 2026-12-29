/** Right before one's eyes, m. Further off somebody more in the street is hardly noticed. */
const CLOSE = 14;
/** Seconds after which he comes all the same: a tea house one walks towards must not stay empty. */
const PATIENCE = 8;
/** Newcomers a second in view. */
const PACE = 8;
const SETTLED = 30;

/**
 * Phones: people are there only when somebody has been walking for a while. Instead of all of them at one stroke they come one after
 * another, the nearest first, those outside the view at once; and whoever would stand up right before his eyes waits until he looks elsewhere.
 * After a jump on the map, behind the curtain, everybody is there at once.
 */
export class Arrivals<T extends object> {
  private readonly here = new WeakSet<T>();
  private readonly since = new Map<T, number>();
  private next: { who: T; d: number }[] = [];
  private at: { x: number; z: number; t: number } | null = null;
  private room = 0;
  private age = 0;
  /** Nobody waits any more. */
  over = false;

  begin(t: number, x: number, z: number): void {
    const dt = this.at ? Math.max(0, t - this.at.t) : 0;
    if (this.at && Math.hypot(x - this.at.x, z - this.at.z) > 30) this.over = true;
    this.at = { x, z, t };
    this.room = Math.min(2, this.room + dt * PACE);
    // From then on people come and go at the edge of what is drawn, as always.
    if ((this.age += dt) > SETTLED) this.over = true;
    if (this.over) this.since.clear();
  }
  /** Not yet? `ahead`: somewhere before the camera. */
  hold(who: T, d: number, ahead: boolean): boolean {
    if (this.over || this.here.has(who)) return false;
    if (!ahead) return this.come(who), false;
    const t = this.at?.t ?? 0;
    let from = this.since.get(who);
    if (from === undefined) this.since.set(who, (from = t));
    if (d > CLOSE || t - from > PATIENCE) this.next.push({ who, d });
    return true;
  }
  end(): void {
    if (this.next.length > 1) this.next.sort((a, b) => a.d - b.d);
    for (const q of this.next) {
      if (this.room < 1) break;
      this.room--;
      this.come(q.who);
    }
    this.next = [];
  }
  private come(who: T): void {
    this.here.add(who);
    this.since.delete(who);
  }
}
