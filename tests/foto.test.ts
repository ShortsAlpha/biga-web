import { describe, expect, it } from 'vitest';
import { newPose } from '../client/src/game/models/human';
import { POSES, strike, type PoseName } from '../client/src/game/pozlar';
import { PhotoCam, REACH, UP, type Point, type Space } from '../client/src/game/photocam';
import { CREDITS, FORMATS, SITE, firstFormat, fit, sharper, sheet } from '../client/src/ui/photo/formats';
import { LOOKS, grade, matrixOf, styleOf, together } from '../client/src/ui/photo/looks';
import { wayFor } from '../client/src/ui/photo/share';

describe('the shapes', () => {
  it.each(FORMATS.map((f) => [f.ratio, f] as const))('%s is what it says', (_, f) => {
    const [a, b] = f.ratio.split(':').map(Number) as [number, number];
    expect(f.w / f.h).toBeCloseTo(a / b, 4);
    expect(Math.min(f.w, f.h)).toBeGreaterThanOrEqual(1080);
  });
  it('has the four that were asked for', () => expect(FORMATS.map((f) => f.ratio)).toEqual(['9:16', '4:5', '1:1', '16:9']));
  it('starts with the one that fits the screen', () => expect([firstFormat(390, 844), firstFormat(1600, 900)]).toEqual(['hikaye', 'genis']));
  for (const f of FORMATS)
    for (const paper of [false, true])
      it(`${f.ratio}${paper ? ' on paper' : ''}: everything written is on it, large enough, and nothing covers anything`, () => {
        const s = sheet(f, paper);
        const lines = [...(s.greeting ? [s.greeting] : []), s.site, s.credits];
        // As in the game: 11 of 390 pixels on a phone.
        expect(s.credits.size).toBeGreaterThanOrEqual(Math.min(f.w, f.h) * (11 / 430));
        // Letters of this typeface are about half as wide as high.
        expect(s.credits.x + CREDITS.length * s.credits.size * 0.56).toBeLessThan(f.w);
        expect(s.site.x + SITE.length * s.site.size * 0.6).toBeLessThan(f.w);
        for (const [i, l] of lines.entries()) {
          expect(l.y + l.size / 2).toBeLessThan(f.h);
          // The address stands on a small sign, half as high again as its letters.
          const half = (q: typeof l) => q.size * (q === s.site ? 0.75 : 0.5);
          if (i) expect(l.y - half(l)).toBeGreaterThan(lines[i - 1]!.y + half(lines[i - 1]!));
        }
        expect(s.town.x + s.town.w).toBeLessThanOrEqual(f.w);
        // On paper the words are on the paper, not in the picture.
        if (paper) expect(s.greeting!.y - s.greeting!.size / 2).toBeGreaterThan(s.town.y + s.town.h);
      });
  it('fits into a box without changing the shape', () => {
    const r = fit(1080, 1920, { x: 10, y: 50, w: 370, h: 500 });
    expect(r.w / r.h).toBeCloseTo(1080 / 1920);
    expect(r.h).toBeCloseTo(500);
    expect(r.x + r.w / 2).toBeCloseTo(195);
  });
  it('never asks the graphics chip for more than it can do', () => {
    expect(1920 * sharper(1080, 1920, true, 2048)).toBeLessThanOrEqual(2048);
    expect(sharper(1080, 1920, false, 4096)).toBe(1);
  });
});

describe('the looks', () => {
  it('natural leaves the colours alone', () => {
    const px = new Uint8ClampedArray([10, 120, 250, 255]);
    grade(px, LOOKS[0]!.steps);
    expect([...px]).toEqual([10, 120, 250, 255]);
    expect(styleOf(LOOKS[0]!)).toBe('none');
  });
  it('keeps grey grey and white in range', () => {
    for (const l of LOOKS) {
      const px = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]);
      grade(px, l.steps);
      expect(px[0]!).toBeGreaterThan(200);
      expect(px[4]!).toBeLessThan(40);
    }
  });
  it('one step for all is the same as one after the other', () => {
    const steps = LOOKS.find((l) => l.id === 'kart')!.steps;
    let c = [0.5, 0.45, 0.4];
    for (const s of steps) {
      const m = matrixOf(s);
      c = [0, 4, 8].map((r) => m[r]! * c[0]! + m[r + 1]! * c[1]! + m[r + 2]! * c[2]! + m[r + 3]!);
    }
    const m = together(steps);
    [0, 4, 8].forEach((r, i) => expect(m[r]! * 0.5 + m[r + 1]! * 0.45 + m[r + 2]! * 0.4 + m[r + 3]!).toBeCloseTo(c[i]!, 6));
  });
});

describe('the camera', () => {
  /** Flat ground and a wall at x = 3 that nothing gets through. */
  const wall: Space = { groundAt: () => 0, clearance: (a: Point, b: Point) => ((a.x - 3) * (b.x - 3) < 0 ? Math.abs((3 - a.x) / (b.x - a.x)) : 1) };
  const who = { x: 0, y: 1.5, z: 0 };
  const start = { x: 0, y: 1.8, z: 3, yaw: 0, pitch: 0, fov: 60 };
  it('stays in front of a wall behind it', () => {
    const c = new PhotoCam(wall, start);
    c.look(Math.PI / 2, 0);
    c.zoom(20, who);
    for (let i = 0; i < 200; i++) expect(c.update(0.05, who).x).toBeLessThan(3);
  });
  it('does not go through it by hand either, but along it', () => {
    const c = new PhotoCam(wall, start);
    c.update(0.05, who);
    c.show(false);
    c.look(-Math.PI / 4, 0);
    for (let i = 0; i < 200; i++) c.move(0, 0, 0.2, who);
    const p = c.update(0.05, who);
    expect(p.x).toBeLessThan(3);
    expect(p.x).toBeGreaterThan(2);
    expect(p.z).toBeLessThan(-5);
  });
  it('goes neither far away nor into the ground nor to the clouds', () => {
    const open: Space = { groundAt: () => 0, clearance: () => 1 };
    const c = new PhotoCam(open, start);
    c.show(false);
    for (let i = 0; i < 500; i++) c.move(0.3, 0.3, 0.3, who);
    let p = c.update(0.05, who);
    expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(REACH + 1e-6);
    expect(p.y).toBeLessThanOrEqual(who.y + UP);
    for (let i = 0; i < 500; i++) c.move(0, -0.3, 0, who);
    p = c.update(0.05, who);
    expect(p.y).toBeGreaterThan(0.2);
  });
  it('shows the whole of a bus, not only its back door', () => {
    const c = new PhotoCam({ groundAt: () => 0, clearance: () => 1 }, start, 9);
    let p = c.update(0.05, who);
    for (let i = 0; i < 100; i++) p = c.update(0.05, who);
    expect(Math.hypot(p.x, p.z)).toBeGreaterThan(9);
    c.zoom(-50, who);
    for (let i = 0; i < 100; i++) p = c.update(0.05, who);
    expect(Math.hypot(p.x, p.z)).toBeGreaterThan(4.5);
  });
  it('with the person in the picture never gets under the ground', () => {
    const c = new PhotoCam({ groundAt: () => 0, clearance: () => 1 }, start);
    c.look(0, 5);
    c.zoom(10, who);
    for (let i = 0; i < 50; i++) expect(c.update(0.05, who).y).toBeGreaterThan(0.2);
  });
});

describe('how a picture gets out', () => {
  it.each([
    ['a phone that can share', { touch: true, inside: false, share: true }, 'paylas'], ['Instagram’s own browser', { touch: true, inside: true, share: false }, 'bas'],
    ['Instagram with sharing', { touch: true, inside: true, share: true }, 'paylas'], ['an old phone', { touch: true, inside: false, share: false }, 'indir'], ['a computer', { touch: false, inside: false, share: true }, 'indir'],
  ] as const)('%s', (_, o, way) => expect(wayFor(o)).toBe(way));
});

describe('the poses', () => {
  it.each(Object.keys(POSES) as PoseName[])('%s: every joint has a place, and none jumps between two pictures', (name) => {
    let before: number[] | null = null;
    for (let t = 0; t < 9; t += 1 / 30) {
      const p = [...strike(newPose(), name, t).r];
      expect(p.every(Number.isFinite)).toBe(true);
      if (before) expect(Math.max(...p.map((v, i) => Math.abs(v - before![i]!)))).toBeLessThan(0.35);
      before = p;
    }
  });
});
