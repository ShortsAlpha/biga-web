import { COLOURS, SAC, SAPKA, UST, tidy, veiled, type LookData } from '@shared/look';
import { CUT, SLOT, figure, type Shape } from '../models/body/figure';
import type { Corners } from '../models/body/loft';
import { AREA, blend } from '../models/body/paint';
import type { Look as Plain } from '../models/human';
import { OWN_SHOE, OWN_TOP, own, ownLeg } from './cloth';
import { traitsOf } from './face';
import { TINT, Tailor, drop, redraw, within } from './parts';
import { plain } from './plain';

/** Hair the common body has by itself; the rest is grown in parts.ts. */
const COMMON_HAIR: Record<number, [style: number, cut: number]> = {
  [SAC.kisa]: [0, CUT.kisa], [SAC.yana]: [0, CUT.yana], [SAC.kivircik]: [0, CUT.kivircik], [SAC.seyrek]: [0, CUT.seyrek], [SAC.uzun]: [1, CUT.uzun], [SAC.topuz]: [1, CUT.topuz], [SAC.at]: [1, CUT.at], [SAC.ortu]: [2, 0], [SAC.yemeni]: [4, 0],
};
/** No cut of the common body, which leaves the head bare. */
const BARE = 7;

/** Everything a code says as one list of corners; drawn by nothing yet, so it can be tested without a page. */
export function cut(l: LookData): { corners: Corners; look: Plain; colours: Map<number, string> } {
  l = tidy(l);
  const base = plain(l);
  const woman = l.figur === 1;
  const [style, hair] = COMMON_HAIR[l.sac] ?? [l.sac === SAC.orgu ? 1 : 0, l.sac === SAC.orgu ? CUT.at : BARE];
  const shape: Shape = { ...base.shape, cut: l.ust === UST.tulum ? 0.75 : l.alt === 3 || l.alt === 4 ? 0.7 : 0.4, traits: traitsOf(l), hat: l.sapka > 0 };
  const cloth = (i: number) => COLOURS.kumas[i]!;
  const [skin, haired] = [COLOURS.ten[l.ten]!, COLOURS.sac[l.sacRenk]!];
  const look: Plain = {
    ...base, style: style as Plain['style'], shape, hair: veiled(l) ? cloth(l.sapkaRenk) : haired,
    // The skirt of the common body lies over trousers; legs() exchanges those for stockings.
    wear: { ...base.wear, cut: hair },
  };
  const c = figure(2, shape, { style, wear: [look.wear.top, look.wear.bottom, hair] });
  // The horse tail of the common body is no plait: only the combed back hair stays.
  if (l.sac === SAC.orgu) removeTail(c);
  // The headscarf lies close to the head: no ears under it.
  if (veiled(l)) drop(c, (t) => t.every((v) => c.slot[v] === SLOT.skin && Math.abs(c.pos[v * 3]!) > 0.0685 && c.pos[v * 3 + 1]! > 1.605 && c.pos[v * 3 + 1]! < 1.685 && c.pos[v * 3 + 2]! > -0.012 && c.pos[v * 3 + 2]! < 0.036));
  // Before anything moves to the own picture: he measures the body by where it is drawn.
  const t = new Tailor(c, l, shape);
  if (OWN_TOP.includes(l.ust)) {
    redraw(c, SLOT.top, AREA.top, own('top'));
    redraw(c, SLOT.top, AREA.sleeve, own('sleeve'));
    redraw(c, SLOT.top, AREA.collar, own('collar'));
    look.top = '#ffffff';
  }
  t.legs();
  if (ownLeg(l)) {
    redraw(c, SLOT.bottom, AREA.leg, own('leg'));
    redraw(c, SLOT.bottom, AREA.pelvis, own('pelvis'));
    look.bottom = '#ffffff';
  }
  if (OWN_SHOE.includes(l.ayakkabi)) {
    redraw(c, SLOT.shoe, AREA.shoe, own('shoe'));
    look.shoe = '#ffffff';
  }
  t.shoes();
  t.hair();
  t.beard();
  t.top();
  t.apron();
  t.neck();
  t.bag();
  if (l.sapka !== SAPKA.yok) t.hat();
  if (l.gozluk) t.glasses();
  if (l.taki) t.jewels();
  // His own face, eyes and the hair that shows in front of a scarf.
  for (let v = 0; v < c.slot.length; v++) {
    const s = c.slot[v]!;
    if ((s === SLOT.skin && within(c, v, AREA.face)) || s === SLOT.eye) c.slot[v] = TINT.own;
    else if (s === SLOT.dark && within(c, v, AREA.hair)) c.slot[v] = TINT.beard;
  }
  redraw(c, TINT.own, AREA.face, own('face'));
  redraw(c, TINT.own, AREA.eye, own('eye'));
  const colours = new Map<number, string>([
    [TINT.beard, haired], [TINT.buzz, blend(haired, skin, 0.22)], [TINT.hat, cloth(l.sapkaRenk)], [TINT.frame, l.gozluk === 2 ? '#1a1a1c' : '#2c2622'], [TINT.lens, '#0b0d10'],
    [TINT.gold, '#c9a24a'], [TINT.white, '#efede7'], [TINT.sole, '#3a332d'], [TINT.tights, blend(skin, '#1d191b', woman ? 0.72 : 0.5)], [TINT.black, '#1a1b1e'], [TINT.own, '#ffffff'],
  ]);
  return { corners: c, look, colours };
}
function removeTail(c: Corners): void {
  // Everything of the hair that stands clear of the skull at the back.
  for (let t = 0; t < c.slot.length; t += 3) {
    if (c.slot[t] !== SLOT.hair) continue;
    if ([0, 1, 2].every((k) => c.pos[(t + k) * 3 + 2]! > 0.104 || c.pos[(t + k) * 3 + 1]! < 1.55)) for (let k = 0; k < 3; k++) for (let i = 0; i < 3; i++) c.pos[(t + k) * 3 + i] = c.pos[t * 3 + i]!;
  }
}
