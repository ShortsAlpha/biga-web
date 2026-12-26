import { ALT, COLOURS, SAC, SAPKA, UST, veiled, type LookData } from '@shared/look';
import { CUT } from '../models/body/figure';
import { BOTTOM, FACE, TOP } from '../models/body/paint';
import type { Look } from '../models/human';

/** Heights and builds of the choices. */
export const SIZE = { man: [0.955, 1, 1.045], woman: [0.9, 0.94, 0.985] } as const;
export const FAT = [-0.42, 0.02, 0.85] as const;
const LONG: readonly number[] = [SAC.uzun, SAC.kut, SAC.topuz, SAC.at, SAC.orgu, SAC.dalgali];

/** The nearest look the common body has by itself: shown until the rest is there, and the ground everything else is put on. */
export function plain(l: LookData): Look {
  const woman = l.figur === 1;
  const old = l.yuz === 6;
  const cloth = (i: number) => COLOURS.kumas[i]!;
  const top = ({ [UST.tisort]: TOP.tisort, [UST.polo]: TOP.tisort, [UST.forma]: TOP.tisort, [UST.cicekli]: TOP.tisort, [UST.kazak]: TOP.kazak, [UST.cizgili]: TOP.kazak, [UST.kapusonlu]: TOP.kazak, [UST.mont]: TOP.mont, [UST.reflektor]: TOP.mont } as Record<number, number>)[l.ust] ?? TOP.gomlek;
  const bottom = l.alt === ALT.etek ? BOTTOM.etek : l.alt === ALT.kot ? BOTTOM.kot : BOTTOM.kumas;
  const style = veiled(l) ? (l.sac === SAC.yemeni ? 4 : 2) : l.sapka === SAPKA.kasket && !LONG.includes(l.sac) ? 3 : LONG.includes(l.sac) ? 1 : 0;
  const cut = style === 1 ? (l.sac === SAC.topuz ? CUT.topuz : l.sac === SAC.at || l.sac === SAC.orgu ? CUT.at : CUT.uzun)
    : l.sac === SAC.yana || l.sac === SAC.dik ? CUT.yana : l.sac === SAC.kivircik ? CUT.kivircik : l.sac === SAC.seyrek || l.sac === SAC.kel ? CUT.seyrek : CUT.kisa;
  return {
    style, size: SIZE[woman ? 'woman' : 'man'][l.boy]!, top: cloth(l.ustRenk), bottom: cloth(l.altRenk), skin: COLOURS.ten[l.ten]!, shoe: cloth(l.ayakkabiRenk),
    hair: style > 1 ? cloth(l.sapkaRenk) : COLOURS.sac[l.sacRenk]!,
    wear: { top, bottom, cut, face: woman ? FACE.kadin : old ? FACE.yasli : l.yuz === 5 ? FACE.genc : FACE.erkek },
    shape: { fem: woman ? 1 : 0, fat: FAT[l.beden]!, cut: 0.4 },
  };
}
