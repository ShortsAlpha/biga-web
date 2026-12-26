import { describe, expect, it } from 'vitest';
import { random } from '../client/src/game/math';
import { FACE } from '../client/src/game/models/body/paint';
import { randomLook } from '../client/src/game/models/human';
import { stubData } from '../client/src/game/stub';
import { Ride, River, whoIs } from '../client/src/game/talk';

const dt = 1 / 60;
/** Drives along -z with the given acceleration, sideways push and height. */
function drive(parts: { s: number; a?: number; side?: number; y?: (t: number) => number }[], ride = new Ride()) {
  const heard: string[] = [];
  const v = { vx: 0, vz: 0, y: 0, yaw: 0, seats: [1, 0, 2] };
  for (const p of parts)
    for (let t = 0; t < p.s; t += dt) {
      v.vz = Math.min(0, v.vz - (p.a ?? 0) * dt);
      v.vx += (p.side ?? 0) * dt;
      v.y = p.y?.(t) ?? 0;
      heard.push(...ride.feel(dt, v, 0));
    }
  return heard;
}

describe('bus passengers', () => {
  it('say nothing on a calm ride but the greeting, and want to get off when it stops', () => {
    expect(drive([{ s: 8, a: 1.5 }, { s: 10 }])).toEqual(['binis']);
    expect(drive([{ s: 8, a: 1.5 }, { s: 6, a: -2.2 }, { s: 1 }])).toEqual(['binis', 'durak']);
  });
  it('feel hard braking, bends, speed and bumps', () => {
    expect(drive([{ s: 8, a: 1.7 }, { s: 1, a: -6 }])).toContain('fren');
    expect(drive([{ s: 6, a: 1.7 }, { s: 1.5, side: 5 }])).toContain('viraj');
    expect(drive([{ s: 14, a: 1.7 }]).filter((t) => t === 'hiz')).toHaveLength(1);
    expect(drive([{ s: 6, a: 1.7 }, { s: 0.5, y: (t) => Math.min(0.3, t * 3) }])).toContain('tumsek');
  });
  it('are startled by a crash', () => {
    const r = new Ride();
    r.feel(dt, { vx: 0, vz: -5, y: 0, yaw: 0, seats: [1] }, 0);
    expect(r.feel(dt, { vx: 0, vz: -4, y: 0, yaw: 0, seats: [1] }, 4)).toContain('carpma');
  });
});

describe('talking', () => {
  it('knows where the river is', () => {
    const river = new River(stubData());
    expect(river.wet(225, 40)).toBe(true);
    expect(river.wet(205, 40)).toBe(false);
  });
  it('matches the voice to the person', () => {
    for (let i = 0; i < 300; i++) {
      const l = randomLook(random(i));
      expect(whoIs(l)).toEqual({ kadin: l.style === 1 || l.style === 2 || l.style === 4, yasli: l.wear.face === FACE.yasli });
      // A flat cap belongs to an old man here, and nobody is dressed in something that does not exist.
      if (l.style === 3) expect(whoIs(l)).toEqual({ kadin: false, yasli: true });
    }
  });
});
