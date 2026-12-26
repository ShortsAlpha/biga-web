import { describe, expect, it } from 'vitest';
import { FIELDS, PRESETS, countOf, tidy, type LookData } from '@shared/look';
import { cut } from '../client/src/game/look/cut';
import { Line } from '../client/src/game/look/line';
import { OWN } from '../client/src/game/models/body/loft';

// Every choice at least once, on a man and on a woman: all fields go through their choices at the same time.
const most = Math.max(...FIELDS.map(([f]) => countOf(f)));
const looks: LookData[] = PRESETS.map((p) => p.look);
for (const figur of [0, 1]) for (let v = 0; v < most; v++) looks.push(tidy({ ...(Object.fromEntries(FIELDS.map(([f]) => [f, v % countOf(f)])) as unknown as LookData), figur }));

describe('a dressed player', () => {
  it('is whole in every look: finite, inside a sensible space, every colour known, not too heavy', () => {
    let heaviest = 0;
    for (const l of looks) {
      const { corners: c, colours } = cut(l);
      const n = c.slot.length;
      const name = JSON.stringify(l);
      expect(n % 3).toBe(0);
      expect(c.pos.length === n * 3 && c.nor.length === n * 3 && c.uv.length === n * 2 && c.weight.length === n && c.bone.length === n * 2, name).toBe(true);
      expect(c.pos.every(Number.isFinite) && c.nor.every(Number.isFinite) && c.uv.every(Number.isFinite), name).toBe(true);
      let [lo, hi, far] = [9, -9, 0];
      for (let i = 0; i < n; i++) (lo = Math.min(lo, c.pos[i * 3 + 1]!)), (hi = Math.max(hi, c.pos[i * 3 + 1]!)), (far = Math.max(far, Math.hypot(c.pos[i * 3]!, c.pos[i * 3 + 2]!)));
      expect(lo, name).toBeGreaterThan(-0.006);
      expect(hi, name).toBeLessThan(1.86);
      expect(far, name).toBeLessThan(0.62);
      for (const s of new Set(c.slot)) expect(s < 10 || colours.has(s), `${s} ${name}`).toBe(true);
      // Places in the own picture stay inside it.
      let out = 0;
      for (let i = 0; i < n; i++) if (c.uv[i * 2]! >= OWN && (c.uv[i * 2]! - OWN > 1024.01 || c.uv[i * 2 + 1]! > 1024.01)) out++;
      expect(out, name).toBe(0);
      heaviest = Math.max(heaviest, n / 3);
    }
    console.info('en çok üçgen', heaviest);
    expect(heaviest).toBeLessThan(30_000);
  });
});

describe('the queue at the tailor', () => {
  it('sews only the newest of what a player asked for while he waited', async () => {
    const sewn: string[] = [];
    let finish: () => void = () => {};
    const line = new Line<string, string>((job) => new Promise((done, fail) => (sewn.push(job), (finish = () => (job === 'broken' ? fail(new Error(job)) : done(job))))));
    const [ali, veli] = [{}, {}];
    const all = [line.ask('a1', ali), line.ask('a2', ali), line.ask('v1', veli), line.ask('a3', ali), line.ask('picture'), line.ask('broken', veli), line.ask('picture 2'), line.ask('a4', ali)];
    const ends = Promise.allSettled(all);
    for (let i = 0; i < 6; i++) {
      finish();
      await new Promise((go) => setTimeout(go));
    }
    // The first was already being made; Avatar throws it away itself.
    expect(sewn).toEqual(['a1', 'a4', 'broken', 'picture', 'picture 2']);
    expect((await ends).map((r) => (r.status === 'fulfilled' ? r.value : 'failed'))).toEqual(['a1', null, null, null, 'picture', 'failed', 'picture 2', 'a4']);
  });
});
