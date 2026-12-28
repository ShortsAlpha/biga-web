import { countdown, light, walkLight, type Colour, type Group, type Junction } from './signals';

/** What the world shows; the same words as in world/signals.ts. */
export interface LampHeads {
  arms: readonly { id: string; x: number; z: number; dx: number; dz: number }[];
  set(id: string, lamp: 'kirmizi' | 'kirmizi-sari' | 'yesil' | 'sari' | 'kapali', walk?: 'yesil' | 'kirmizi', /** Seconds on the counters, where there are any. */ count?: { cars: number; people: number }): void;
}
const WORDS = { kirmizi: 'kirmizi', hazir: 'kirmizi-sari', yesil: 'yesil', sari: 'sari' } as const satisfies Record<Colour, string>;

/** Switches the lamps of the town by the server's clock, the same moment that the timetable of the traffic uses. */
export class Lamps {
  private readonly list: { id: string; j: Junction; g: Group; now: string }[] = [];
  constructor(private readonly heads: LampHeads, junctions: readonly Junction[]) {
    for (const a of heads.arms) {
      // The line that lies nearest and is driven the same way; a post further off belongs to the junction it looks at.
      let best = 60;
      let hit: { j: Junction; g: Group } | null = null;
      for (const j of junctions)
        for (const l of j.lines) {
          const same = l.dx * a.dx + l.dz * a.dz;
          const d = Math.hypot(l.x - a.x, l.z - a.z) + (same > 0.7 ? 0 : 25);
          if (d < best) (best = d), (hit = { j, g: same > 0.7 || Math.abs(same) > 0.7 ? l.group : ((1 - l.group) as Group) });
        }
      if (hit) this.list.push({ id: a.id, ...hit, now: '' });
      else heads.set(a.id, 'kapali');
    }
  }
  /** For tests: what every lamp shows. */
  get shown(): Record<string, string> {
    return Object.fromEntries(this.list.map((q) => [q.id, q.now]));
  }
  update(seconds: number): void {
    for (const q of this.list) {
      const lamp = WORDS[light(q.j, q.g, seconds)];
      const walk = walkLight(q.j, q.g, seconds) ? 'yesil' : 'kirmizi';
      if (q.j.count) {
        const c = countdown(q.j, q.g, seconds);
        const count = { cars: Math.ceil(c.cars), people: Math.ceil(c.people) };
        const now = `${lamp}${walk} ${count.cars} ${count.people}`;
        if (q.now === now) continue;
        q.now = now;
        this.heads.set(q.id, lamp, walk, count);
        continue;
      }
      if (q.now === lamp + walk) continue;
      q.now = lamp + walk;
      this.heads.set(q.id, lamp, walk);
    }
  }
}
