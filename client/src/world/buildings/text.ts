// SDF yazı: harf başına bir dörtgen; atlas font/sdf.png (tools/bake-font.mjs üretir).
import font from './font/sdf.json';
import type { Frame, Geo } from './geo';
import type { RGB } from './rng';

type Glyph = number[];
interface FontDef { name: string; cap: number; g: Record<string, Glyph> }
const F = font as unknown as { w: number; h: number; em: number; fonts: FontDef[] };
export const FONT = { kalin: 0, dar: 1, duz: 2, serif: 3, elyazi: 4 } as const;
export type FontId = (typeof FONT)[keyof typeof FONT];

export function upperTr(s: string): string { return s.toLocaleUpperCase('tr-TR'); }
const adv = (f: FontDef, ch: string) => (f.g[ch] ?? f.g['-']!)[0]!;
/** Em cinsinden genişlik. */
export function measure(s: string, id: FontId, track = 0): number {
  const f = F.fonts[id]!; let w = 0; for (const ch of s) w += adv(f, ch) + track; return Math.max(0, w - track);
}
export interface TextStyle { font: FontId; col: RGB; lit?: number; track?: number }

/** Yazıyı (u merkez, y taban) `cap` büyük harf boyuna göre basar; `maxW` aşılırsa yatay daraltır, sonra küçültür. Kullanılan genişliği döndürür. */
export function putText(g: Geo, fr: Frame, s: string, uc: number, y: number, cap: number, maxW: number, d: number, st: TextStyle, align: 'c' | 'l' = 'c'): number {
  const f = F.fonts[st.font]!, track = st.track ?? 0;
  let em = cap / f.cap, sx = 1, w = measure(s, st.font, track) * em;
  if (w > maxW) { sx = Math.max(0.74, maxW / w); w *= sx; if (w > maxW) { const k = maxW / w; em *= k; y += (cap * (1 - k)) / 2; w = maxW; } }
  let u = align === 'c' ? uc - w / 2 : uc;
  const surf = { layer: 'WHITE' as const, col: st.col, lit: st.lit ?? 0 };
  for (const ch of s) {
    const q = f.g[ch] ?? f.g['-']!;
    if (q.length > 1) {
      const [, X, Y, W, H, ox, oy] = q as [number, number, number, number, number, number, number];
      const u0 = u + ox * em * sx, u1 = u0 + (W / F.em) * em * sx, y1 = y + oy * em, y0 = y1 - (H / F.em) * em;
      g.quad(fr.p(u0, y0, d), fr.p(u1, y0, d), fr.p(u1, y1, d), fr.p(u0, y1, d), surf, [X / F.w, (Y + H) / F.h, (X + W) / F.w, (Y + H) / F.h, (X + W) / F.w, Y / F.h, X / F.w, Y / F.h]);
    }
    u += (q[0]! + track) * em * sx;
  }
  return w;
}
export function hasGlyphs(s: string): boolean { const f = F.fonts[0]!; for (const ch of s) if (!f.g[ch]) return false; return true; }
