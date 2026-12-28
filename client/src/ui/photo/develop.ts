import { CREDITS, GREETING, SITE, sheet, type Format, type Line } from './formats';
import { PAPER, grade, type PhotoLook } from './looks';

const SIGN = '800 1px "Big Shoulders Variable", "Overpass Variable", sans-serif';
const TEXT = '600 1px "Overpass Variable", system-ui, sans-serif';
const sized = (font: string, px: number) => font.replace('1px', `${px}px`);
export const INK = '#4a3b28';

/** The typefaces have to be there before anything is written on a canvas; without them it is written in others. */
export const letters = (): Promise<unknown> =>
  Promise.race([Promise.all([document.fonts.load(sized(SIGN, 40), 'Biğış'), document.fonts.load(sized(TEXT, 30), 'Biğış')]).catch(() => null), new Promise((r) => setTimeout(r, 1500))]);

/** The address as a small road sign. `x` is its left edge. */
export function siteSign(g: CanvasRenderingContext2D, l: Line): void {
  g.font = sized(SIGN, l.size);
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  const [w, h] = [g.measureText(SITE).width + l.size * 0.9, l.size * 1.5];
  const line = Math.max(2, l.size * 0.07);
  g.fillStyle = '#0b4da2';
  g.beginPath();
  g.roundRect(l.x, l.y - h / 2, w, h, l.size * 0.3);
  g.fill();
  g.strokeStyle = '#fff';
  g.lineWidth = line;
  g.beginPath();
  g.roundRect(l.x + line * 1.6, l.y - h / 2 + line * 1.6, w - line * 3.2, h - line * 3.2, l.size * 0.22);
  g.stroke();
  g.fillStyle = '#fff';
  g.fillText(SITE, l.x + l.size * 0.45, l.y + l.size * 0.05);
}
export function credits(g: CanvasRenderingContext2D, l: Line, ink: string | null): void {
  g.save();
  g.font = sized(TEXT, l.size);
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  if (!ink) (g.shadowColor = 'rgba(0,0,0,0.85)'), (g.shadowBlur = l.size * 0.25), (g.shadowOffsetY = l.size * 0.05);
  g.fillStyle = ink ?? '#fff';
  g.fillText(CREDITS, l.x, l.y);
  g.restore();
}
export const toBlob = (c: HTMLCanvasElement): Promise<Blob> => new Promise((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error('Resim yazılamadı'))), 'image/jpeg', 0.92));

/** From the drawn town to the finished picture: colours, corners, paper, the address and the sources. `town` has the size of `sheet(...).town`. */
export async function develop(town: HTMLCanvasElement, f: Format, look: PhotoLook): Promise<Blob> {
  await letters();
  const s = sheet(f, look.paper);
  const t = s.town;
  const tg = town.getContext('2d')!;
  if (look.steps.length) {
    const px = tg.getImageData(0, 0, t.w, t.h);
    grade(px.data, look.steps);
    tg.putImageData(px, 0, 0);
  }
  const c = document.createElement('canvas');
  c.width = s.w;
  c.height = s.h;
  const g = c.getContext('2d')!;
  g.fillStyle = PAPER;
  g.fillRect(0, 0, s.w, s.h);
  g.drawImage(town, t.x, t.y);
  if (look.corners) {
    // The same gradient as `.pane i` in the style sheet.
    g.save();
    g.beginPath();
    g.rect(t.x, t.y, t.w, t.h);
    g.clip();
    g.translate(t.x + t.w / 2, t.y + t.h / 2);
    g.scale(t.w / 2, t.h / 2);
    const r = g.createRadialGradient(0, 0, 0, 0, 0, Math.SQRT2);
    r.addColorStop(0.5, 'rgba(20,12,4,0)');
    r.addColorStop(1, `rgba(20,12,4,${look.corners})`);
    g.fillStyle = r;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
  if (s.greeting) {
    g.font = sized(SIGN, s.greeting.size);
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = INK;
    g.fillText(GREETING, s.greeting.x, s.greeting.y);
  } else {
    const from = s.site.y - s.site.size * 2.2;
    const r = g.createLinearGradient(0, from, 0, s.h);
    r.addColorStop(0, 'rgba(8,14,22,0)');
    r.addColorStop(1, 'rgba(8,14,22,0.5)');
    g.fillStyle = r;
    g.fillRect(0, from, s.w, s.h - from);
  }
  siteSign(g, s.site);
  credits(g, s.credits, look.paper ? INK : null);
  const blob = await toBlob(c);
  // Safari keeps the memory of a canvas until it is made small.
  c.width = c.height = town.width = town.height = 1;
  return blob;
}
