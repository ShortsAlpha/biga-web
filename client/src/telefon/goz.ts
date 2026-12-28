import { TEL } from './butce';

const RAD = Math.PI / 180;
/** Dik tutulan ekranda yatay görüş en az bu kadar olsun; dikey görüş de bundan fazla açılmaz, kenarlar uzar. */
const YATAY = 46, EN_COK = 78;
/** Oyunun dikey görüş açısı geniş ekran içindir; dik tutulan telefonda aynı açı dürbün gibi durur. */
export function genislet(fov: number, oran: number): number {
  if (oran >= 1) return fov;
  const dikey = (2 * Math.atan(Math.tan((YATAY / 2) * RAD) / oran)) / RAD;
  // Hızlanınca açılan pay yarıya iner, toplam gözü yormasın.
  return Math.max(fov, Math.min(EN_COK, dikey) + Math.max(0, fov - 60) * 0.5);
}
export const goz = (fov: number, oran: number): number => (TEL.on ? genislet(fov, oran) : fov);
