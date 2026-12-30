import { describe, expect, it } from 'vitest';
import { ayniSoz, ek, kartlar, sicakYerler, sozler, yalnizYer } from '@shared/gruplar';
import { DISI, QUARTERS, YAPILIYOR, mahalle, yapilan } from '@shared/mahalle';
import { EDGE, parseNote, type Note } from '@shared/protocol';
import { dugme, soru, tesekkur } from '../client/src/ui/notsoru';

let c = 0;
const note = (more: Partial<Note> = {}): Note => ({ id: `n${String(++c).padStart(8, '0')}`, b: '', k: 'baska', at: [0, 0, 0], p: [0, 0, 0, 0, 0], e: -1, t: 0, s: '', now: null, n: 1, c, u: c, x: [], ver: '1', h: 'yeni', ht: 0, ...more });
const sizes = (list: Note[]) => kartlar(list).map((k) => k.notlar.length).sort((a, b) => b - a);

describe('what is about the same thing', () => {
  it('stands on one card: the same building, whatever kind of note', () => {
    const [k, ...more] = kartlar([note({ b: 'w1' }), note({ b: 'w1', k: 'tabela', s: 'Fırın', x: ['Ahmet Bakkal olacak'], n: 2 }), note({ b: 'w1', k: 'diger' })]);
    expect(more).toEqual([]);
    // Whoever has said something stands first, and the empty ones only add their voices.
    expect(k).toMatchObject({ kisi: 4, bos: false, notlar: [{ k: 'tabela' }, {}, {}] });
  });
  it('two shops of one building are two cards, unless the words are the same', () => {
    expect(sizes([note({ b: 'w1', s: 'Fırın', x: ['kapandı'] }), note({ b: 'w1', s: 'Kasap', x: ['taşındı'] })])).toEqual([1, 1]);
    expect(sizes([note({ b: 'w1', s: 'Fırın', x: ['Burada İnan Optik var'] }), note({ b: 'w1', s: 'Kasap', x: ['İNAN OPTİK'] })])).toEqual([2]);
  });
  it('the same words up to 25 metres apart, not farther', () => {
    const at = (x: number, text: string) => note({ at: [x, 0, 0], x: [text] });
    expect(sizes([at(0, 'Dumlupınar Ortaokulu eksik'), at(24, 'burada dumlupınar ortaokulu var')])).toEqual([2]);
    expect(sizes([at(0, 'Dumlupınar Ortaokulu eksik'), at(26, 'Dumlupınar Ortaokulu')])).toEqual([1, 1]);
    expect(sizes([at(0, 'Ahmet Bakkal'), at(5, 'Kuaför')])).toEqual([1, 1]);
    // Words that everybody uses are no words.
    expect(sizes([at(0, 'burada başka bir yer var'), at(5, 'burada böyle bir yer yok')])).toEqual([1, 1]);
  });
  it('keeps names of streets, removals and other states for themselves', () => {
    expect(sizes([note({ k: 'sokak', y: 'w1', ad: 'Gül Sokak' }), note({ k: 'sokak', y: 'w1', ad: 'Lale Sokak' })])).toEqual([1, 1]);
    expect(sizes([note({ b: 'w1', k: 'kaldir' }), note({ b: 'w1' })])).toEqual([1, 1]);
    expect(sizes([note({ b: 'w1', h: 'kabul' }), note({ b: 'w1' })])).toEqual([1, 1]);
  });
  it('counts somebody who wrote twice once', () => {
    const list = [note({ b: 'w1', n: 2 }), note({ b: 'w1', k: 'yol', n: 1 })];
    expect(kartlar(list, () => 1)[0]!.kisi).toBe(2);
    expect(kartlar(list, () => 9)[0]!.kisi).toBe(2);
  });
  it('knows the words through their endings', () => {
    expect([...sozler('Ayazma Caddesi’nin 3 katlı kuaförü yok')]).toEqual(['ayazm', '3', 'katli', 'kuafo']);
    expect(ayniSoz(sozler('Kuaförün yeri'), sozler('kuaför'))).toBe(true);
    expect(ayniSoz(sozler(''), sozler(''))).toBe(false);
  });
  it('is quick enough for a full book', () => {
    const words = ['Ahmet Bakkal', 'Kuaför', 'İnan Optik', 'okul eksik', '4 katlı', 'park var', 'çeşme'];
    const list = Array.from({ length: 1500 }, (_, i) => note({ at: [(i * 37) % 900, 0, (i * 53) % 900], x: i % 3 ? [words[i % 7]!] : [], b: i % 5 ? '' : `w${i % 90}` }));
    const t = performance.now();
    const cards = kartlar(list);
    sicakYerler(cards);
    expect(cards.reduce((n, k) => n + k.notlar.length, 0)).toBe(1500);
    // Far below a second, also on a busy computer.
    expect(performance.now() - t).toBeLessThan(3000);
  });
});

it('a note without a word says only where, if the kind says nothing either', () => {
  expect([yalnizYer(note()), yalnizYer(note({ k: 'diger' })), yalnizYer(note({ x: ['x'] })), yalnizYer(note({ k: 'kapandi' }))]).toEqual([true, true, false, false]);
  expect(kartlar([note({ b: 'w1' }), note({ b: 'w1', k: 'diger' })])[0]!.bos).toBe(true);
  // Both can be sent now.
  const d = { id: 'abcdefgh1', b: '', at: [0, 0, 0], p: [0, 0, 0, 0, 0], e: -1, t: 0, s: '', x: '', now: null };
  for (const k of ['baska', 'diger']) expect(parseNote({ ...d, k })).toMatchObject({ k, x: '' });
});

describe('quarters', () => {
  // The list itself is empty while nothing is in work.
  const WORK = [{ ad: 'Örnek Meydanı', x: -115, z: 320, r: 140, metin: 'Örnek Meydanı’nı şu an yapıyoruz.' }];
  it('a note goes to the nearest one, to the place in work first, and outside the town to neither', () => {
    for (const [name, x, z] of QUARTERS) if (!yapilan(x, z)) expect(mahalle(x, z)).toBe(name);
    for (const y of YAPILIYOR) expect(mahalle(y.x, y.z)).toBe(y.ad);
    expect([mahalle(-115, 320, WORK), mahalle(-115, 320, [])]).toEqual(['Örnek Meydanı', 'Gazikemal']);
    expect(mahalle(-2800, 2800)).toBe(DISI);
  });
  it('every place in work lies in the town and has something to say to the visitor', () => {
    for (const y of YAPILIYOR) {
      expect(y.x > EDGE.minX && y.x < EDGE.maxX && y.z > EDGE.minZ && y.z < EDGE.maxZ && y.r > 5 && y.r < 600).toBe(true);
      expect(y.ad.length).toBeGreaterThan(2);
      expect(y.ad).not.toContain('|');
      expect(y.metin).toMatch(/^\p{Lu}.{10,120}\.$/u);
    }
    expect(yapilan(-115, 320, WORK)?.metin).toContain('Örnek Meydanı');
    expect([yapilan(-115 + 139, 320, WORK), yapilan(-115 + 141, 320, WORK)].map(Boolean)).toEqual([true, false]);
  });
  it('the busiest places come first, a single note is none', () => {
    const cards = kartlar([note({ at: [500, 0, 0], p: [500, 0, 5, 1, 0], s: 'Kasap', n: 3 }), note({ at: [530, 0, 0], k: 'yol', s: 'Fırın' }), note({ at: [0, 0, 900], n: 2 }), note({ at: [900, 0, 900] })]);
    expect(sicakYerler(cards)).toEqual([expect.objectContaining({ x: 500, z: 5, yaw: 1, ad: 'Kasap, Fırın', kisi: 4, not: 2 }), expect.objectContaining({ kisi: 2, not: 1 })]);
  });
});

describe('the panel asks', () => {
  it('one question, with the cursor in the field where the answer is what counts', () => {
    expect(soru('baska', false)).toMatchObject({ sor: 'Ne olmalı?', ornek: 'Örneğin: Ahmet Bakkal', odak: true });
    expect(['diger', 'tabela', 'sokak', 'kapandi', 'kaldir'].map((k) => soru(k as 'diger', true).odak)).toEqual([true, true, true, false, false]);
    expect(soru('kaldir', false).sor).toBe('İşletmenin adı');
    expect([soru('sokak', true).sor, soru('sokak', false).sor]).toEqual(['Doğrusu ne?', 'Bu sokağın adı']);
  });
  it('and wants a word before anything goes out, except from a shop that has closed or wants to leave', () => {
    const ONCE = 'Önce ne olması gerektiğini yaz';
    expect([dugme('baska', ' ', ''), dugme('yol', '?!', ''), dugme('kapandi', '', ''), dugme('baska', 'Ev', ''), dugme('kapandi', '', 'Gül Büfe'), dugme('kaldir', '', ''), dugme('sokak', '', ''), dugme(null, '', '')]).toEqual([ONCE, ONCE, ONCE, 'Gönder', 'Gönder', 'Gönder', 'Önce sokağın adını yaz', 'Gönder']);
  });
  it('and thanks with what has become of the notes, once something has', () => {
    expect(tesekkur({ gelen: 170, duzelen: 45 })).toBe('Teşekkürler! Şimdiye kadar 170 not geldi, 45’i düzeldi.');
    // Nothing yet, or a server that does not say.
    expect(tesekkur({ gelen: 170, duzelen: 0 })).toBe('Teşekkürler! Notun bize ulaştı.');
    expect(tesekkur({ gelen: 0, duzelen: 0 }, 'Sokağın adı bize ulaştı.')).toBe('Teşekkürler! Sokağın adı bize ulaştı.');
  });
  it('numbers with their Turkish endings', () => {
    expect([1, 2, 3, 6, 9, 10, 20, 45, 60, 80, 90, 100, 170, 1000, 1206].map(ek)).toEqual(['1’i', '2’si', '3’ü', '6’sı', '9’u', '10’u', '20’si', '45’i', '60’ı', '80’i', '90’ı', '100’ü', '170’i', '1.000’i', '1.206’sı']);
  });
});
