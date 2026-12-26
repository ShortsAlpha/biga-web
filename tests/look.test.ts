import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLOURS, COLOUR_NAMES, CODE_LENGTH, FIELDS, PRESETS, SAC, SAPKA, UST, WORK, countOf, decode, encode, fromOld, isLook, randomLook, tidy, type LookData } from '@shared/look';
import { parseClient } from '@shared/protocol';
import { JOBS, READY, TABS, read, shown, write } from '../client/src/game/look';
import { random } from '../client/src/game/math';

const hello = { t: 'hello', v: 7, name: 'Şule', color: '#aabbcc', woman: true, sid: 'abcdefgh-1', b: 'dev' };
const code = encode(PRESETS[0]!.look);

describe('the code of a look', () => {
  it('comes back as it was, for every choice of every field', () => {
    const base = PRESETS[3]!.look;
    for (const [f] of FIELDS)
      for (let v = 0; v < countOf(f); v++) {
        const l = { ...base, [f]: v };
        expect(decode(encode(l))).toEqual(l);
      }
    expect(code).toMatch(/^1[0-9a-z]{24}$/);
    expect(code).toHaveLength(CODE_LENGTH);
  });
  it('refuses everything else', () => {
    for (const bad of [undefined, null, 5, '', code + '0', code.slice(1), '2' + code.slice(1), code.toUpperCase().replace(/[0-9]/g, 'A'), '1' + 'z'.repeat(24), code.slice(0, 5) + '-' + code.slice(6), `${code.slice(0, -1)}\u0661`, {}, [code]]) expect(isLook(bad)).toBe(false);
    for (let i = 0; i < FIELDS.length; i++) expect(isLook(code.slice(0, i + 1) + countOf(FIELDS[i]![0]).toString(36) + code.slice(i + 2))).toBe(false);
  });
  /** These are saved in browsers all over the town: if this fails, old codes have changed their meaning. */
  it('means the same as on the first day', () => {
    expect(FIELDS.map(([f]) => f).join()).toBe('figur,beden,boy,ten,yuz,sac,sacRenk,sakal,ust,ustRenk,alt,altRenk,ayakkabi,ayakkabiRenk,sapka,sapkaRenk,gozluk,boyun,boyunRenk,sirt,sirtRenk,onluk,onlukRenk,taki');
    expect(PRESETS.slice(0, 3).map((p) => encode(p.look)).sort()).toEqual(["1011155107e03100400914000","1021262929713071300904002","111107c706h0f100400936001"]);
    expect(encode({ ...PRESETS[2]!.look, sac: SAC.dalgali, ust: UST.reflektor }).slice(1, 11)).toBe('02126c92d7');
  });
});

describe('what is offered', () => {
  it('has at least what was asked for', () => {
    const least: [string, number][] = [['beden', 3], ['yuz', 6], ['ten', 6], ['sac', 12], ['sakal', 6], ['ust', 10], ['alt', 6], ['ayakkabi', 5]];
    for (const [f, n] of least) expect(countOf(f as keyof LookData), f).toBeGreaterThanOrEqual(n);
    const extras = ['sapka', 'gozluk', 'boyun', 'sirt', 'onluk', 'taki'].reduce((a, f) => a + countOf(f as keyof LookData) - 1, 0);
    expect(extras).toBeGreaterThanOrEqual(10);
    expect(READY.length).toBeGreaterThanOrEqual(12);
    expect(WORK.map((w) => w.ad)).toEqual(['Balıkçı', 'Simitçi', 'Esnaf', 'Belediye', 'Kurye', 'Çiftçi', 'Usta', 'Garson']);
    for (const p of ['ten', 'sac', 'kumas'] as const) expect(COLOUR_NAMES[p]).toHaveLength(COLOURS[p].length);
  });
  it('shows every field in exactly one tab', () => {
    expect(TABS.flatMap((t) => t.fields.map((f) => f.key)).sort()).toEqual(FIELDS.map(([f]) => f).sort());
  });
  it('gives only looks that are valid and go together', () => {
    const all = [...READY.map((r) => r.look), ...READY.flatMap((r) => JOBS.map((j) => j.giy(r.look))), fromOld(true, '#1f6fd6'), fromOld(false, 'red'), ...Array.from({ length: 300 }, (_, i) => randomLook(random(i)))];
    for (const l of all) {
      const d = decode(l)!;
      expect(d, l).toBeTruthy();
      expect(tidy(d)).toEqual(d);
    }
    expect(new Set(all).size).toBeGreaterThan(300);
  });
  it('work clothes leave body, face and hair alone', () => {
    for (const r of READY) for (const j of JOBS) for (const f of ['figur', 'beden', 'boy', 'ten', 'yuz', 'sac', 'sacRenk', 'sakal']) expect(read(j.giy(r.look), f)).toEqual(read(r.look, f));
  });
  it('changes one thing at a time, and what does not fit gives way', () => {
    const scarf = write(write(code, 'sapka', SAPKA.kep), 'sac', SAC.ortu);
    expect(read(scarf, 'sapka')).toEqual([0]);
    expect(shown(scarf, 'sapka')).toBe(false);
    expect(shown(scarf, 'sapkaRenk')).toBe(true);
    expect(write('unsinn', 'ust', 999)).toSatisfy(isLook);
    expect(read(write(code, 'ustRenk', 5), 'ustRenk')).toEqual([5]);
  });
  it('names nobody real', () => {
    const file = 'data/ref/gizli-sozler.txt';
    const secret = existsSync(file) ? readFileSync(file, 'utf8').split(/\r?\n/).map((l) => l.trim().toLocaleLowerCase('tr')).filter(Boolean) : [];
    // Only true or false, so that a failure does not print the name.
    expect(PRESETS.some((p) => secret.some((s) => s.split(/\s+/).includes(p.ad.toLocaleLowerCase('tr'))))).toBe(false);
  });
});

describe('on the line', () => {
  const parse = (m: object) => parseClient(JSON.stringify(m));
  it('passes a known look and leaves out an unknown one, without turning the player away', () => {
    expect(parse({ ...hello, look: code })).toMatchObject({ look: code });
    for (const look of ['<script>', '1' + 'z'.repeat(24), 7, null, { a: 1 }]) {
      const m = parse({ ...hello, look });
      expect(m).toBeTruthy();
      expect(m).not.toHaveProperty('look');
    }
    // A page from before.
    expect(parse(hello)).not.toHaveProperty('look');
  });
  it('takes other clothes only as a valid code', () => {
    expect(parse({ t: 'look', x: code, extra: 1 })).toEqual({ t: 'look', x: code });
    for (const x of [undefined, '', code + 'a', 12]) expect(parse({ t: 'look', x })).toBeNull();
  });
});
