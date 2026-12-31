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
