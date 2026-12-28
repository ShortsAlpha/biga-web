// Sahibinin isteğiyle oyundan çıkan işletmeler (tools/overrides.json "kaldirilan"). Dosya herkese açık olduğundan ad değil izi yazılır:
//   node tools/lib/kaldirilan.mjs "İşletme Adı"
// Haritada `r` metre içinde, sözcüklerinden ardışık bir bölümü bu izi veren her ad `yerine` yazılanla değişir; hangi kaynaktan gelirse gelsin geri dönmez.
import { createHash } from 'node:crypto'; import { fileURLToPath } from 'node:url'; import { fold } from './text.mjs';
const sade = s => fold(String(s)).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const izi = s => createHash('sha256').update('biga:' + sade(s)).digest('hex').slice(0, 20);
export function kaldirilan(liste, ad, x, z) {
  const near = (liste ?? []).filter(k => Math.hypot(k.x - x, k.z - z) <= k.r); if (!near.length) return null; const w = sade(ad).split(' ');
  for (let i = 0; i < w.length; i++) for (let j = i + 1; j <= Math.min(w.length, i + 5); j++) { const h = izi(w.slice(i, j).join(' ')), k = near.find(k => k.iz === h); if (k) return k; }
  return null;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(izi(process.argv[2] ?? ''));
