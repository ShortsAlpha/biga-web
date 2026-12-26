/**
 * How a player looks, as a short code: '1' and one character (base 36) per entry of FIELDS. The browser draws it
 * (client/src/game/look/), the room only checks it and passes it on. Lists may grow at their end; order, fields and the meaning of
 * a number never change, so that saved codes stay valid. Anything else needs a new first character.
 */
export type Look = string;

/** Colours by use. A code holds the place in the list. */
export const COLOURS = {
  ten: ['#e4c5b3', '#d6ae99', '#caa08a', '#b98d78', '#a27a68', '#8a6353', '#6d4c3f', '#523931'],
  sac: ['#14110f', '#2b1c14', '#3d291b', '#5a3d26', '#7a5632', '#a37a47', '#c9a468', '#8c3f22', '#6f6b66', '#a9a49c', '#dedad2', '#7b3b52'],
  kumas: [
    '#f0eee8', '#c9c4b8', '#8a8f97', '#4b5563', '#23262b', '#b79f73', '#8a6f4d', '#5c3b2a', '#c23b32', '#7a2e2e', '#d9772e', '#e0b03c',
    '#5f7a5a', '#2f5d45', '#1f7a78', '#7fa9c9', '#2f6fb5', '#26365a', '#6a4a7d', '#c06a86',
  ],
} as const;
export type Palette = keyof typeof COLOURS;
/** For screen readers, in the same order. */
export const COLOUR_NAMES: Record<Palette, readonly string[]> = {
  ten: ['Çok açık', 'Açık', 'Buğday', 'Esmer açığı', 'Esmer', 'Koyu esmer', 'Koyu', 'Çok koyu'],
  sac: ['Siyah', 'Koyu kahve', 'Kahve', 'Kestane', 'Açık kahve', 'Kumral', 'Sarı', 'Kızıl', 'Kır', 'Gri', 'Beyaz', 'Bordo'],
  kumas: ['Beyaz', 'Taş', 'Gri', 'Füme', 'Siyah', 'Bej', 'Toprak', 'Kahverengi', 'Kırmızı', 'Bordo', 'Turuncu', 'Sarı', 'Adaçayı', 'Koyu yeşil', 'Petrol', 'Açık mavi', 'Mavi', 'Lacivert', 'Mor', 'Gül'],
};

export const PARTS = {
  figur: ['Erkek', 'Kadın'],
  beden: ['Zayıf', 'Orta', 'İri'],
  boy: ['Kısa', 'Orta', 'Uzun'],
  yuz: ['Yumuşak', 'Köşeli', 'İnce uzun', 'Yuvarlak', 'Kemerli burun', 'Genç', 'Yaşlı', 'Çilli'],
  sac: ['Kel', 'Sıfır', 'Kısa', 'Yana taralı', 'Kıvırcık', 'Dik', 'Seyrek', 'Uzun', 'Küt', 'Topuz', 'At kuyruğu', 'Örgü', 'Dalgalı', 'Başörtüsü', 'Yemeni'],
  sakal: ['Yok', 'Kirli', 'Bıyık', 'Pala bıyık', 'Keçi', 'Kısa sakal', 'Uzun sakal'],
  ust: ['Tişört', 'Gömlek', 'Kazak', 'Mont', 'Polo', 'Kareli gömlek', 'Çizgili', 'Kapüşonlu', 'Ceket', 'Yelek', 'Tulum', 'Forma', 'Çiçekli', 'Reflektörlü mont'],
  alt: ['Kot', 'Kumaş', 'Etek', 'Eşofman', 'Kargo', 'Şort', 'Şalvar'],
  ayakkabi: ['Klasik', 'Spor', 'Bot', 'Çizme', 'Terlik'],
  sapka: ['Yok', 'Kasket', 'Bere', 'Kep', 'Hasır şapka', 'Kask', 'Bone'],
  gozluk: ['Yok', 'Gözlük', 'Güneş gözlüğü'],
  boyun: ['Yok', 'Atkı', 'Poşu', 'Kravat'],
  sirt: ['Yok', 'Sırt çantası', 'Kurye kutusu', 'Omuz çantası'],
  onluk: ['Yok', 'Uzun önlük', 'Bel önlüğü'],
  taki: ['Yok', 'Küpe', 'Saat', 'Küpe ve saat'],
} as const;
export type PartName = keyof typeof PARTS;

/** Order of the characters in a code: a part with its choices, or a colour from a palette. */
export const FIELDS = [
  ['figur', 'parca'], ['beden', 'parca'], ['boy', 'parca'], ['ten', 'ten'], ['yuz', 'parca'], ['sac', 'parca'], ['sacRenk', 'sac'], ['sakal', 'parca'],
  ['ust', 'parca'], ['ustRenk', 'kumas'], ['alt', 'parca'], ['altRenk', 'kumas'], ['ayakkabi', 'parca'], ['ayakkabiRenk', 'kumas'],
  ['sapka', 'parca'], ['sapkaRenk', 'kumas'], ['gozluk', 'parca'], ['boyun', 'parca'], ['boyunRenk', 'kumas'], ['sirt', 'parca'], ['sirtRenk', 'kumas'],
  ['onluk', 'parca'], ['onlukRenk', 'kumas'], ['taki', 'parca'],
] as const;
export type FieldName = (typeof FIELDS)[number][0];
export type LookData = Record<FieldName, number>;
const KIND = Object.fromEntries(FIELDS) as Record<FieldName, 'parca' | Palette>;
export const paletteOf = (f: FieldName): Palette | null => (KIND[f] === 'parca' ? null : (KIND[f] as Palette));
/** How many choices a field has. */
export const countOf = (f: FieldName): number => {
  const p = paletteOf(f);
  return p ? COLOURS[p].length : PARTS[f as PartName].length;
};

const VERSION = '1';
export const CODE_LENGTH = FIELDS.length + 1;
const COUNTS = FIELDS.map(([f]) => countOf(f));

export const encode = (l: LookData): Look => VERSION + FIELDS.map(([f]) => l[f].toString(36)).join('');
/** Null for anything that is not a code with known choices. */
export function decode(code: unknown): LookData | null {
  if (typeof code !== 'string' || code.length !== CODE_LENGTH || code[0] !== VERSION) return null;
  const out = {} as LookData;
  for (let i = 0; i < FIELDS.length; i++) {
    const c = code.charCodeAt(i + 1);
    const n = c >= 48 && c <= 57 ? c - 48 : c >= 97 && c <= 122 ? c - 87 : -1;
    if (n < 0 || n >= COUNTS[i]!) return null;
    out[FIELDS[i]![0]] = n;
  }
  return out;
}
export const isLook = (code: unknown): code is Look => decode(code) !== null;

/** Choices that rules and drawing refer to by name. */
export const SAC = { kel: 0, sifir: 1, kisa: 2, yana: 3, kivircik: 4, dik: 5, seyrek: 6, uzun: 7, kut: 8, topuz: 9, at: 10, orgu: 11, dalgali: 12, ortu: 13, yemeni: 14 } as const;
/** Hair lies under a scarf. */
export const veiled = (l: { sac: number }): boolean => l.sac === SAC.ortu || l.sac === SAC.yemeni;
export const SAKAL = { yok: 0, kirli: 1, biyik: 2, pala: 3, keci: 4, kisa: 5, uzun: 6 } as const;
export const UST = { tisort: 0, gomlek: 1, kazak: 2, mont: 3, polo: 4, kareli: 5, cizgili: 6, kapusonlu: 7, ceket: 8, yelek: 9, tulum: 10, forma: 11, cicekli: 12, reflektor: 13 } as const;
export const ALT = { kot: 0, kumas: 1, etek: 2, esofman: 3, kargo: 4, sort: 5, salvar: 6 } as const;
export const AYAK = { klasik: 0, spor: 1, bot: 2, cizme: 3, terlik: 4 } as const;
export const SAPKA = { yok: 0, kasket: 1, bere: 2, kep: 3, hasir: 4, kask: 5, bone: 6 } as const;
export const BOYUN = { yok: 0, atki: 1, posu: 2, kravat: 3 } as const;
export const SIRT = { yok: 0, canta: 1, kurye: 2, omuz: 3 } as const;
const COLLARED: readonly number[] = [UST.gomlek, UST.kareli, UST.ceket, UST.yelek];

/** What cannot be worn together gives way: no hat over a headscarf, no tie without a collar, overalls are one piece. */
export function tidy(l: LookData): LookData {
  const o = { ...l };
  if (veiled(o)) o.sapka = SAPKA.yok;
  if (o.boyun === BOYUN.kravat && !COLLARED.includes(o.ust)) o.boyun = BOYUN.yok;
  if (o.ust === UST.tulum) (o.alt = ALT.kumas), (o.altRenk = o.ustRenk);
  return o;
}
/** Whether a choice changes anything with the rest as it is, for the colour of something that is not worn. The headscarf takes the colour of the hat. */
export function counts(f: FieldName, l: LookData): boolean {
  switch (f) {
    case 'sacRenk': return (l.sac !== SAC.kel && l.sac !== SAC.ortu) || l.sakal > 0;
    case 'sapka': return !veiled(l);
    case 'sapkaRenk': return l.sapka > 0 || veiled(l);
    case 'alt': case 'altRenk': return l.ust !== UST.tulum;
    case 'boyunRenk': return l.boyun > 0;
    case 'sirtRenk': return l.sirt > 0;
    case 'onlukRenk': return l.onluk > 0;
    default: return true;
  }
}

const BASE: LookData = {
  figur: 0, beden: 1, boy: 1, ten: 1, yuz: 0, sac: SAC.kisa, sacRenk: 1, sakal: 0, ust: UST.tisort, ustRenk: 16, alt: ALT.kot, altRenk: 17, ayakkabi: AYAK.spor, ayakkabiRenk: 0,
  sapka: 0, sapkaRenk: 4, gozluk: 0, boyun: 0, boyunRenk: 9, sirt: 0, sirtRenk: 4, onluk: 0, onlukRenk: 0, taki: 0,
};
const made = (p: Partial<LookData>): LookData => tidy({ ...BASE, ...p });

/** Types one meets in Biga, with made-up names. Nobody real. */
export const PRESETS: { ad: string; tarif: string; look: LookData }[] = [
  { ad: 'Selim', tarif: 'Öğrenci', look: made({ yuz: 5, sac: SAC.dik, ust: UST.kapusonlu, ustRenk: 14, sirt: SIRT.canta, sirtRenk: 4, altRenk: 3 }) },
  { ad: 'Melis', tarif: 'Üniversiteli', look: made({ figur: 1, ten: 0, yuz: 7, sac: SAC.dalgali, sacRenk: 7, ust: UST.cizgili, ustRenk: 17, altRenk: 15, sirt: SIRT.omuz, sirtRenk: 6, taki: 1 }) },
  { ad: 'Nurettin', tarif: 'Kahvenin demirbaşı', look: made({ beden: 2, ten: 2, yuz: 6, sacRenk: 9, sakal: SAKAL.biyik, ust: UST.yelek, ustRenk: 7, alt: ALT.kumas, altRenk: 3, ayakkabi: 0, ayakkabiRenk: 7, sapka: SAPKA.kasket, sapkaRenk: 3, taki: 2 }) },
  { ad: 'Hacer', tarif: 'Pazarcı teyze', look: made({ figur: 1, beden: 2, boy: 0, ten: 3, yuz: 6, sac: SAC.yemeni, sacRenk: 8, sapkaRenk: 11, ust: UST.cicekli, ustRenk: 18, alt: ALT.salvar, altRenk: 9, ayakkabi: AYAK.terlik, ayakkabiRenk: 7, onluk: 2, onlukRenk: 5 }) },
  { ad: 'Kadir', tarif: 'Balıkçı', look: made({ beden: 2, ten: 4, yuz: 1, sacRenk: 8, sakal: SAKAL.kisa, ust: UST.kazak, ustRenk: 17, alt: ALT.kumas, altRenk: 4, ayakkabi: AYAK.cizme, ayakkabiRenk: 13, sapka: SAPKA.bere, sapkaRenk: 9, onluk: 1, onlukRenk: 16 }) },
  { ad: 'Zehra', tarif: 'Öğretmen', look: made({ figur: 1, yuz: 2, sac: SAC.topuz, sacRenk: 2, ust: UST.ceket, ustRenk: 13, alt: ALT.etek, altRenk: 4, ayakkabi: 0, ayakkabiRenk: 4, gozluk: 1, taki: 3 }) },
  { ad: 'Halit', tarif: 'Çiftçi', look: made({ ten: 5, yuz: 4, sac: SAC.seyrek, sacRenk: 8, sakal: SAKAL.pala, ust: UST.kareli, ustRenk: 8, alt: ALT.salvar, altRenk: 6, ayakkabi: AYAK.cizme, ayakkabiRenk: 4, sapka: SAPKA.hasir, sapkaRenk: 5 }) },
  { ad: 'Tolga', tarif: 'Kurye', look: made({ boy: 2, ten: 3, yuz: 0, sac: SAC.sifir, sakal: SAKAL.kirli, ust: UST.mont, ustRenk: 10, alt: ALT.kargo, altRenk: 4, ayakkabi: AYAK.bot, ayakkabiRenk: 4, sapka: SAPKA.kask, sapkaRenk: 10, sirt: SIRT.kurye, sirtRenk: 10 }) },
  { ad: 'Ayşenur', tarif: 'Eczacı', look: made({ figur: 1, beden: 0, ten: 1, yuz: 3, sac: SAC.ortu, sapkaRenk: 14, ust: UST.gomlek, ustRenk: 0, alt: ALT.kumas, altRenk: 17, ayakkabi: 0, ayakkabiRenk: 1, taki: 2 }) },
  { ad: 'İsmet', tarif: 'Sanayiden usta', look: made({ ten: 4, yuz: 3, sac: SAC.kivircik, sacRenk: 0, sakal: SAKAL.biyik, ust: UST.tulum, ustRenk: 16, ayakkabi: AYAK.bot, ayakkabiRenk: 7, sapka: SAPKA.kep, sapkaRenk: 4 }) },
  { ad: 'Barbaros', tarif: 'Müzisyen', look: made({ boy: 2, beden: 0, ten: 2, yuz: 2, sac: SAC.uzun, sacRenk: 0, sakal: SAKAL.uzun, ust: UST.mont, ustRenk: 4, altRenk: 4, ayakkabi: AYAK.bot, ayakkabiRenk: 4, gozluk: 2, taki: 1 }) },
  { ad: 'Pelin', tarif: 'Koşucu', look: made({ figur: 1, ten: 3, yuz: 5, sac: SAC.at, ust: UST.forma, ustRenk: 8, alt: ALT.sort, altRenk: 4, ayakkabiRenk: 11, taki: 2 }) },
];
const PLAIN: Partial<LookData> = { sapka: 0, boyun: 0, sirt: 0, onluk: 0 };
/** Work clothes: put over body, face and hair of whoever wears them. */
export const WORK: { ad: string; giyim: Partial<LookData> }[] = [
  { ad: 'Balıkçı', giyim: { ...PLAIN, ust: UST.kazak, ustRenk: 17, alt: ALT.kumas, altRenk: 4, ayakkabi: AYAK.cizme, ayakkabiRenk: 13, sapka: SAPKA.bere, sapkaRenk: 17, onluk: 1, onlukRenk: 16 } },
  { ad: 'Simitçi', giyim: { ...PLAIN, ust: UST.gomlek, ustRenk: 0, alt: ALT.kumas, altRenk: 4, ayakkabi: 0, ayakkabiRenk: 4, sapka: SAPKA.bone, sapkaRenk: 0, onluk: 1, onlukRenk: 0 } },
  { ad: 'Esnaf', giyim: { ...PLAIN, ust: UST.kareli, ustRenk: 16, alt: ALT.kumas, altRenk: 7, ayakkabi: 0, ayakkabiRenk: 7, onluk: 1, onlukRenk: 13 } },
  { ad: 'Belediye', giyim: { ...PLAIN, ust: UST.reflektor, ustRenk: 10, alt: ALT.kargo, altRenk: 17, ayakkabi: AYAK.bot, ayakkabiRenk: 4, sapka: SAPKA.kep, sapkaRenk: 17 } },
  { ad: 'Kurye', giyim: { ...PLAIN, ust: UST.mont, ustRenk: 8, alt: ALT.kargo, altRenk: 4, ayakkabi: AYAK.spor, ayakkabiRenk: 4, sapka: SAPKA.kask, sapkaRenk: 8, sirt: SIRT.kurye, sirtRenk: 8 } },
  { ad: 'Çiftçi', giyim: { ...PLAIN, ust: UST.kareli, ustRenk: 12, alt: ALT.salvar, altRenk: 6, ayakkabi: AYAK.cizme, ayakkabiRenk: 4, sapka: SAPKA.hasir, sapkaRenk: 5, boyun: BOYUN.posu, boyunRenk: 8 } },
  { ad: 'Usta', giyim: { ...PLAIN, ust: UST.tulum, ustRenk: 16, ayakkabi: AYAK.bot, ayakkabiRenk: 7, sapka: SAPKA.kep, sapkaRenk: 16 } },
  { ad: 'Garson', giyim: { ...PLAIN, ust: UST.yelek, ustRenk: 4, alt: ALT.kumas, altRenk: 4, ayakkabi: 0, ayakkabiRenk: 4, onluk: 2, onlukRenk: 4, boyun: BOYUN.kravat, boyunRenk: 9 } },
];

/** Somebody at random; `rnd` gives numbers from 0 to 1. */
export function randomLook(rnd: () => number = Math.random): Look {
  const n = (k: number) => Math.min(k - 1, Math.floor(rnd() * k));
  const one = (...list: number[]) => list[n(list.length)]!;
  const woman = rnd() < 0.5;
  const old = rnd() < 0.2;
  const l: LookData = {
    figur: woman ? 1 : 0, beden: one(0, 1, 1, 2), boy: n(3), ten: one(0, 1, 1, 2, 2, 3, 3, 4, 5, 6, 7), yuz: old ? 6 : one(0, 1, 2, 3, 4, 5, 7),
    sac: woman ? one(SAC.uzun, SAC.uzun, SAC.kut, SAC.topuz, SAC.at, SAC.orgu, SAC.dalgali, SAC.kivircik, SAC.ortu, old ? SAC.yemeni : SAC.ortu) : one(SAC.kel, SAC.sifir, SAC.kisa, SAC.kisa, SAC.yana, SAC.yana, SAC.kivircik, SAC.dik, SAC.seyrek, SAC.uzun),
    sacRenk: old ? one(8, 9, 10) : one(0, 0, 1, 1, 2, 3, 4, 5, 7), sakal: woman || rnd() < 0.4 ? 0 : 1 + n(6), ust: n(countOf('ust')), ustRenk: n(20),
    alt: woman ? one(0, 0, 1, 2, 2, 3, 6) : one(0, 0, 1, 1, 3, 4, 5, 6), altRenk: one(1, 2, 3, 3, 4, 4, 5, 6, 7, 17, 17), ayakkabi: n(5), ayakkabiRenk: one(0, 0, 1, 3, 4, 4, 7, 7, 8),
    sapka: rnd() < 0.68 ? 0 : 1 + n(4), sapkaRenk: n(20), gozluk: rnd() < 0.72 ? 0 : 1 + n(2), boyun: rnd() < 0.78 ? 0 : 1 + n(3), boyunRenk: n(20), sirt: rnd() < 0.75 ? 0 : one(1, 3), sirtRenk: n(20),
    onluk: rnd() < 0.92 ? 0 : 1 + n(2), onlukRenk: n(20), taki: rnd() < 0.6 ? 0 : 1 + n(3),
  };
  return encode(tidy(l));
}

const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number];
/** The colour of a palette closest to a free one. */
export function nearest(p: Palette, colour: string): number {
  const [r, g, b] = rgb(colour);
  let best = 0;
  let least = Infinity;
  COLOURS[p].forEach((c, i) => {
    const [x, y, z] = rgb(c);
    const d = (x - r) ** 2 * 0.3 + (y - g) ** 2 * 0.59 + (z - b) ** 2 * 0.25;
    if (d < least) (least = d), (best = i);
  });
  return best;
}
/** The first look for somebody who has only ever chosen man or woman and a colour: that colour is what he wears. */
export function fromOld(woman: boolean, colour: string): Look {
  const cloth = /^#[0-9a-f]{6}$/.test(colour) ? nearest('kumas', colour) : 16;
  return encode(made(woman ? { figur: 1, sac: SAC.uzun, sacRenk: 2, ust: UST.gomlek, ustRenk: cloth } : { sac: SAC.yana, ust: UST.gomlek, ustRenk: cloth }));
}
