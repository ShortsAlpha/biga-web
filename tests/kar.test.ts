import { describe, expect, it } from 'vitest';
import { karli, karMiktari } from '../client/src/render/kar';

/** Snow for New Year: it has to come and to go by itself, nobody publishes anything that night. */
describe('yılbaşı karı', () => {
  const at = (s: string) => karMiktari(Date.parse(s + '+03:00'));
  it('starts at eight on New Year\'s Eve and is gone 24 hours later', () => {
    expect(at('2026-12-31T19:59:59')).toBe(0);
    expect(at('2026-12-31T20:03:00')).toBeCloseTo(0.5, 2);
    for (const t of ['2026-12-31T20:06:00', '2027-01-01T00:00:00', '2027-01-01T13:00:00', '2027-01-01T19:30:00']) expect(at(t), t).toBe(1);
    expect(at('2027-01-01T19:50:00')).toBeCloseTo(0.4, 2);
    for (const t of ['2027-01-01T20:00:00', '2027-01-02T12:00:00', '2027-12-31T21:00:00']) expect(at(t), t).toBe(0);
  });
  it('is laid once, before the light of the lamps is counted', () => {
    const s = karli('#include <fog_pars_fragment>\nvoid main(){\n#include <emissivemap_fragment>\n}', 'room=.5;');
    expect(s.match(/float karOrt/g)).toHaveLength(1); expect(s.indexOf('room=.5;')).toBeLessThan(s.lastIndexOf('#include <emissivemap_fragment>'));
  });
});

/** The sky is changed twice for one picture, by the hour and by the clouds; afterwards it has to be as it was, or it grows darker with every picture. */
describe('gökyüzü', () => {
  it('gets its colours back after a picture under snow clouds', async () => {
    const [{ Mood }, THREE] = await Promise.all([import('../client/src/render/mood'), import('three')]);
    const u = { zen: { value: new THREE.Color(0.2, 0.4, 0.8) }, hor: { value: new THREE.Color(0.7, 0.8, 0.9) }, sunCol: { value: new THREE.Color(1, 0.9, 0.8) }, sun: { value: new THREE.Vector3(0.3, 0.7, 0.2) } };
    const sun = new THREE.DirectionalLight(0xffeedd, 3), hemi = new THREE.HemisphereLight(0xddeeff, 0x888888, 1), m = new Mood();
    const now = () => JSON.stringify([u.zen.value, u.hor.value, u.sunCol.value, sun.color, hemi.color].map((c) => c.toArray().map((v) => +v.toFixed(6))).concat([[sun.intensity, hemi.intensity]]));
    const before = now();
    for (let i = 0; i < 50; i++) { m.look(0.7); m.apply(u, sun, hemi); m.kapali(u, sun, hemi, 1, 0); expect(now()).not.toBe(before); m.restore(); expect(now(), `kare ${i}`).toBe(before); }
  });
});
