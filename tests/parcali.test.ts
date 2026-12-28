import { expect, it } from 'vitest';
import { Pick } from '../client/src/world/parcali';

it('pieces are joined over small gaps, but never over something that must not be drawn', () => {
  const p = new Pick(16, 2, 180);
  p.begin();
  p.put(0, 30);
  p.put(60, 30); // a small gap is drawn along
  p.cut();
  p.put(150, 30); // what lies between is shown by its near version
  p.put(180, 30); // follows directly
  p.cut();
  p.put(210, 30);
  expect(p.n).toBe(2);
  expect([...p.starts.slice(0, 2)]).toEqual([0, 300]);
  expect([...p.counts.slice(0, 2)]).toEqual([90, 90]);
});
