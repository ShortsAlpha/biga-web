/** Shapes of the pictures and what is written on them. Only numbers: the same ones place the preview on the screen and the finished picture. */
export type FormatId = 'hikaye' | 'gonderi' | 'kare' | 'genis';
export interface Format { id: FormatId; name: string; ratio: string; w: number; h: number }
/** Sizes Instagram and the others show without shrinking them again. */
export const FORMATS: readonly Format[] = [
  { id: 'hikaye', name: 'Hikâye', ratio: '9:16', w: 1080, h: 1920 },
  { id: 'gonderi', name: 'Gönderi', ratio: '4:5', w: 1080, h: 1350 },
  { id: 'kare', name: 'Kare', ratio: '1:1', w: 1080, h: 1080 },
  { id: 'genis', name: 'Geniş', ratio: '16:9', w: 1920, h: 1080 },
];
export const formatOf = (id: FormatId): Format => FORMATS.find((f) => f.id === id)!;
/** What somebody most likely wants to share from this screen. */
export const firstFormat = (w: number, h: number): FormatId => (w < h ? 'hikaye' : 'genis');

export const SITE = 'biga.magalar.com';
/** Has to be readable on every picture that leaves the game, as it is in the game. */
export const CREDITS = '© OpenStreetMap katkıda bulunanlar, Overture Maps, Esri';
export const GREETING = 'Biga’dan selamlar';

export interface Box { x: number; y: number; w: number; h: number }
export interface Line { x: number; /** Middle of the line. */ y: number; size: number }
export interface Sheet { w: number; h: number; /** Where the town is; smaller than the sheet when there is paper around it. */ town: Box; site: Line; credits: Line; greeting: Line | null }
/** Everything on a picture, in its own pixels. `paper`: an old postcard with a border to write on. */
export function sheet(f: Pick<Format, 'w' | 'h'>, paper = false): Sheet {
  const unit = Math.min(f.w, f.h) / 1080;
  const px = (v: number) => Math.round(v * unit);
  if (paper) {
    const edge = px(48);
    const foot = px(218);
    return {
      w: f.w, h: f.h, town: { x: edge, y: edge, w: f.w - edge * 2, h: f.h - edge - foot },
      greeting: { x: edge, y: f.h - foot + px(52), size: px(72) }, site: { x: edge, y: f.h - px(98), size: px(34) }, credits: { x: edge, y: f.h - px(46), size: px(28) },
    };
  }
  // On older phones the answer field of a story lies over its lowest part.
  const foot = f.h / f.w > 1.6 ? px(118) : px(44);
  return { w: f.w, h: f.h, town: { x: 0, y: 0, w: f.w, h: f.h }, greeting: null, site: { x: px(44), y: f.h - foot - px(58), size: px(40) }, credits: { x: px(44), y: f.h - foot, size: px(28) } };
}
/** The largest place of the same shape in the middle of a box. */
export function fit(w: number, h: number, into: Box): Box & { scale: number } {
  const scale = Math.max(0, Math.min(into.w / w, into.h / h));
  return { x: into.x + (into.w - w * scale) / 2, y: into.y + (into.h - h * scale) / 2, w: w * scale, h: h * scale, scale };
}
/** How much larger than needed the town is drawn, so that its edges come out smooth: only where nothing else smooths them, and within what the graphics chip can do. */
export const sharper = (w: number, h: number, plain: boolean, most: number): number => Math.min(plain ? 1.5 : 1, most / Math.max(w, h));
