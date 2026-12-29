import { describe, expect, it } from 'vitest';
import { Arrivals } from '../client/src/game/arrive';
import { SHAPES } from '../client/src/game/npc/shapeList';
import { bake, baking, CLIPS } from '../client/src/game/npc/poses';

/** One picture: asks for everybody, as crowd.ts and npc/index.ts do, and says who is shown. */
const picture = (a: Arrivals<object>, t: number, who: { d: number; ahead: boolean }[], x = 0) => { a.begin(t, x, 0); const out = who.filter((q) => !a.hold(q, q.d, q.ahead)); a.end(); return out; };

describe('people who come while somebody walks already', () => {
  it('those outside the view are there at once, the others one after another, the nearest first', () => {
    const a = new Arrivals<object>(), behind = { d: 5, ahead: false }, far = [40, 20, 30, 16].map((d) => ({ d, ahead: true })), all = [behind, ...far]; let t = 0;
    expect(picture(a, t, all)).toEqual([behind]);
    const order: number[] = []; for (let i = 0; i < 60; i++) for (const q of picture(a, (t += 1 / 30), all)) if (q !== behind && !order.includes(q.d)) order.push(q.d);
    expect(order).toEqual([16, 20, 30, 40]);
  });
  it('nobody stands up right before one\'s eyes, but he does not stay away for ever either', () => {
    const a = new Arrivals<object>(), near = { d: 6, ahead: true }; let t = 0;
    for (; t < 7.5; t += 0.1) expect(picture(a, t, [near])).toEqual([]);
    for (; t < 9; t += 0.1) picture(a, t, [near]); expect(picture(a, t, [near])).toEqual([near]);
    const b = new Arrivals<object>(), other = { d: 6, ahead: true }; picture(b, 0, [other]); other.ahead = false; expect(picture(b, 0.1, [other])).toEqual([other]); other.ahead = true; expect(picture(b, 0.2, [other])).toEqual([other]);
  });
  it('after a jump on the map everybody is there', () => {
    const a = new Arrivals<object>(), crowd = Array.from({ length: 30 }, (_, i) => ({ d: 3 + i, ahead: true })); expect(picture(a, 0, crowd)).toEqual([]); expect(picture(a, 0.1, crowd, 400)).toEqual(crowd); expect(a.over).toBe(true);
  });
  it('a street full of people fills within a few seconds', () => {
    const a = new Arrivals<object>(), crowd = Array.from({ length: 24 }, (_, i) => ({ d: 15 + i, ahead: true })); let t = 0; while (picture(a, t, crowd).length < 24) t += 1 / 30; expect(t).toBeLessThan(4);
  });
});
describe('made in small steps', () => {
  it('the list for the worker names every body and table once', () => { const names = SHAPES.map(([k]) => k); expect(new Set(names).size).toBe(names.length); expect([...names].sort()).toEqual(['bank', 'boya', 'caylar', 'crowdFar', 'crowdNear', 'far', 'kare', 'low', 'men', 'mid', 'okey', 'sergi', 'simit', 'tabure', 'tavla', 'women']); });
  it('poses are the same as in one piece', () => { const one = bake(), clips = JSON.stringify(CLIPS), work = baking(); let r = work.next(), n = 0; while (!r.done) (r = work.next()), n++; expect(n).toBeGreaterThan(20); expect(r.value.image.data).toEqual(one.image.data); expect(JSON.stringify(CLIPS)).toBe(clips); });
});
