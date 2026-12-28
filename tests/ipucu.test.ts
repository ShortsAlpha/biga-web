import { describe, expect, it } from 'vitest';
import { AT, Guide, WORDS, type Seen, type Situation, type TipId } from '../client/src/ui/guide';
import { crowdLine } from '../client/src/ui/crowd';
import { oyunda } from '../client/src/admin/metin';
import { guestName } from '../client/src/ui/guest';
import { placeHash, readPlace } from '../client/src/ui/send';
import { NAME_MAX, cleanText } from '@shared/protocol';

const still: Situation = { walked: 0, drove: false, mapped: false, busy: false, found: false };
/** Plays for a while and writes down what was shown, each once. */
function play(seen: Seen, seconds: number, s: (t: number) => Partial<Situation> = () => ({})) {
  let kept: Seen = { ...seen };
  const g = new Guide({ ...seen }, (v) => (kept = { ...v }));
  const shown: { id: TipId; from: number; to: number }[] = [];
  for (let t = 0; t < seconds; t += 0.1) {
    const id = g.tick(0.1, { ...still, ...s(t) });
    if (!id) continue;
    const last = shown.at(-1);
    if (last?.id === id && t - last.to < 1) last.to = t;
    else shown.push({ id, from: t, to: t });
  }
  return { shown, kept, ids: shown.map((x) => x.id) };
}

describe('the first seconds', () => {
  it('show three things and are over after about twenty', () => {
    const { shown, ids } = play({}, 60);
    expect(ids).toEqual(['yuru', 'arac', 'harita']);
    expect(shown.at(-1)!.to).toBeLessThan(22);
  });
  it('never come back, even for somebody who left in between', () => {
    const { kept } = play({}, 6);
    expect(kept.ilk).toBe(true);
    expect(play(kept, 60).ids).toEqual([]);
  });
  it('go on as soon as a thing is done, and leave out what is known', () => {
    const { shown, ids } = play({}, 60, (t) => ({ walked: t > 5 ? 5 : 0, drove: t > 5.5 }));
    expect(ids).toEqual(['yuru', 'harita']);
    expect(shown[0]!.to).toBeLessThan(7);
  });
  it('wait while a window is open', () => {
    const { shown } = play({}, 60, (t) => ({ busy: t > 5 && t < 30 }));
    expect(shown.some((x) => x.from > 5 && x.from < 30)).toBe(false);
    expect(shown.at(-1)!.id).toBe('harita');
  });
});

describe('later', () => {
  it('each thing comes once, over all visits', () => {
    let seen: Seen = { ilk: true };
    const all: TipId[] = [];
    for (let visit = 0; visit < 12; visit++) {
      const r = play(seen, 100);
      seen = r.kept;
      all.push(...r.ids);
    }
    expect(all).toEqual(['esek', 'davet', 'iz']);
    expect(play(seen, 2000).ids).toEqual([]);
  });
  it('nothing in the first two minutes', () => expect(play({ ilk: true }, AT.esek - 5).ids).toEqual([]));
  it('says nothing of the donkey to somebody who has found it', () => expect(play({ ilk: true }, 900, () => ({ found: true })).ids).toEqual(['davet']));
  it('gives no place away', () => {
    for (const { touch, keys } of [WORDS.esek, WORDS.iz]) expect(touch + keys).not.toMatch(/(kenar|köy|tarla|sokağı|caddesi|mahalle)/i);
  });
});

it('a guest gets a name the room accepts', () => {
  for (const r of [0, 0.5, 0.9999]) expect(cleanText(guestName(r), NAME_MAX)).toBe(guestName(r));
});

it.each([[0, ''], [2, ''], [3, 'Bugüne kadar 3 kez gezildi'], [1240, 'Bugüne kadar 1.240 kez gezildi']])('%i visits', (toplam, line) => expect(crowdLine({ toplam })).toBe(line));

describe('the address of a place', () => {
  it('leads back to where it was made', () => {
    expect(placeHash(-160, -102, 0.9)).toBe('#yer=-160.0,-102.0,0.90');
    expect(readPlace(placeHash(-160.04, 1234.56, -3.14159))).toEqual({ x: -160, z: 1234.6, yaw: -3.14 });
  });
  it('is the one the admin page writes', () => expect(readPlace(oyunda({ p: [10, 3, -20, 1.234, 0] }).slice(1))).toEqual({ x: 10, z: -20, yaw: 1.23 }));
  it('survives apps that rewrite commas, and needs no direction', () => {
    expect(readPlace('#yer=10.0%2C-20.0%2c1.20')).toEqual({ x: 10, z: -20, yaw: 1.2 });
    expect(readPlace('#yer=10,-20')).toEqual({ x: 10, z: -20 });
  });
  it.each(['', '#', '#davet=abc', '#hakkinda', '#yer=', '#yer=1', '#yer=a,b,c', '#yer=NaN,1,1', '#yer=1e9,1,1', '#yer=99999,0,0', '#yer=0,-99999,0', '#yer=1,2,3,4', '#yer=1,2,<b>', '#yer=Infinity,0'])('ignores %j', (h) => expect(readPlace(h)).toBeNull());
});
