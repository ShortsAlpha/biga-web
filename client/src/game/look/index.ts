import { part } from '../../yukle';
import { COLOURS, COLOUR_NAMES, PARTS, PRESETS, WORK, counts, countOf, decode, encode, fromOld, paletteOf, tidy, type FieldName, type Look, type PartName } from '@shared/look';

/** What the panel for making a character shows. Nothing in here draws; bodies and clothes come with the first look that needs them. */
export { fromOld, isLook, randomLook, type Look } from '@shared/look';

/** `renk`: a dot of that colour instead of a small picture. */
export interface Option { v: number; ad: string; renk?: string }
export interface Field { key: string; ad: string; options: Option[]; /** Several at once; none has it so far. */ many?: boolean; /** Seen better this way than the rest of its tab. */ kare?: Kare }
/** Which part of the body a picture shows. */
export type Kare = 'tam' | 'bas' | 'ust' | 'alt' | 'ayak' | 'arka' | 'yan';
export interface Tab { id: 'beden' | 'yuz' | 'sac' | 'ust' | 'alt' | 'ayakkabi' | 'aksesuar'; ad: string; kare: Kare; fields: Field[] }

const field = (key: FieldName, ad: string, kare?: Kare): Field => {
  const p = paletteOf(key);
  return { key, ad, ...(kare ? { kare } : {}), options: Array.from({ length: countOf(key) }, (_, v) => (p ? { v, ad: COLOUR_NAMES[p][v]!, renk: COLOURS[p][v]! } : { v, ad: PARTS[key as PartName][v]! })) };
};
export const TABS: Tab[] = [
  { id: 'beden', ad: 'Beden', kare: 'tam', fields: [field('figur', 'Figür'), field('beden', 'Yapı'), field('boy', 'Boy'), field('ten', 'Ten')] },
  { id: 'yuz', ad: 'Yüz', kare: 'bas', fields: [field('yuz', 'Yüz tipi'), field('sakal', 'Sakal, bıyık')] },
  { id: 'sac', ad: 'Saç', kare: 'bas', fields: [field('sac', 'Saç', 'yan'), field('sacRenk', 'Saç rengi')] },
  { id: 'ust', ad: 'Üst', kare: 'ust', fields: [field('ust', 'Üst'), field('ustRenk', 'Renk')] },
  { id: 'alt', ad: 'Alt', kare: 'alt', fields: [field('alt', 'Alt'), field('altRenk', 'Renk')] },
  { id: 'ayakkabi', ad: 'Ayakkabı', kare: 'ayak', fields: [field('ayakkabi', 'Ayakkabı'), field('ayakkabiRenk', 'Renk')] },
  {
    id: 'aksesuar', ad: 'Aksesuar', kare: 'ust', fields: [
      field('sapka', 'Şapka', 'bas'), field('sapkaRenk', 'Şapka, örtü rengi', 'bas'), field('gozluk', 'Gözlük', 'bas'), field('boyun', 'Boyun'), field('boyunRenk', 'Boyun rengi'),
      field('sirt', 'Çanta', 'arka'), field('sirtRenk', 'Çanta rengi', 'arka'), field('onluk', 'Önlük'), field('onlukRenk', 'Önlük rengi'), field('taki', 'Takı'),
    ],
  },
];

const NOBODY = fromOld(false, '#2f6fb5');
const open = (look: Look) => decode(look) ?? decode(NOBODY)!;
/** What is chosen. */
export const read = (look: Look, key: string): number[] => [open(look)[key as FieldName] ?? 0];
/** The look with another choice; what no longer goes with it gives way. */
export const write = (look: Look, key: string, v: number): Look => encode(tidy({ ...open(look), [key]: Math.max(0, Math.min(countOf(key as FieldName) - 1, v)) }));
/** False for a field that changes nothing at the moment, such as the colour of a hat nobody wears. */
export const shown = (look: Look, key: string): boolean => counts(key as FieldName, open(look));

export const READY: { ad: string; tarif: string; look: Look }[] = PRESETS.map((p) => ({ ...p, look: encode(p.look) }));
/** Work clothes over the body, face and hair one has. */
export const JOBS: { ad: string; giy: (look: Look) => Look }[] = WORK.map((w) => ({ ad: w.ad, giy: (look) => encode(tidy({ ...open(look), ...w.giyim })) }));

export interface LookPreview {
  /** Shows a look from now on; `kare` moves the camera. */
  show(look: Look, kare?: Kare): void;
  /** Turns the figure; left alone it turns slowly by itself. */
  turn(radians: number): void;
  /** A small picture without background, as a blob address; one after the other, and only once for the same request. */
  picture(look: Look, kare: Kare, width: number, height: number): Promise<string>;
  /** Pictures that were asked for and not yet taken are no longer wanted; their promises fail. */
  forget(): void;
  dispose(): void;
}
/** Draws on a canvas of its own; the drawing part is loaded with the first call. */
export function createLookPreview(canvas: HTMLCanvasElement): LookPreview {
  let real: LookPreview | null = null;
  let gone = false;
  let last: [Look, Kare | undefined] | null = null;
  let turned = 0;
  const ready = part(() => import('./preview')).then((m) => {
    if (gone) return null;
    real = m.preview(canvas);
    if (last) real.show(...last);
    if (turned) real.turn(turned);
    return real;
  });
  ready.catch((e: unknown) => console.error('Önizleme açılamadı', e));
  return {
    show(look, kare) {
      last = [look, kare ?? last?.[1]];
      real?.show(look, kare);
    },
    turn(radians) {
      if (real) real.turn(radians);
      else turned += radians;
    },
    async picture(look, kare, width, height) {
      const r = await ready;
      if (!r || gone) throw new Error('Önizleme kapandı');
      return r.picture(look, kare, width, height);
    },
    forget: () => real?.forget(),
    dispose() {
      gone = true;
      real?.dispose();
    },
  };
}
