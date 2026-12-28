import { PART } from '../npc/body';
import type * as Looks from '../npc/looks';

type Rnd = () => number;
type Makers = Pick<typeof Looks, 'child' | 'man' | 'oldMan' | 'pupil' | 'student' | 'woman' | 'worker'>;
/** Situations of the street for the inspection page: nine near ones, nine as seen from further away. */
export function SHOW(r: Rnd, m: Makers): { who: Looks.Someone; clip: string; at?: number; yaw?: number }[] {
  const put = (who: Looks.Someone, mask: number, clip: string, yaw?: number) => ((who.body.mask |= mask), { who, clip, ...(yaw === undefined ? {} : { yaw }) });
  const plain = (who: Looks.Someone) => ((who.body.mask &= ~(PART.posetL | PART.posetR)), who);
  return [
    put(plain(m.woman(r)), 0, 'tutar'), put(m.child(r, 0.3), 0, 'elele'), put(m.woman(r), PART.puset, 'puset', 0.9), put(m.pupil(r, 0, false), 0, 'yuru', 2.6), put(m.man(r), PART.telefon, 'telefon'), put(m.woman(r, true), PART.posetR | PART.posetL, 'dur'), put(m.worker(r, 'belediye'), PART.supurge, 'supur'), put(m.worker(r, 'insaat'), 0, 'kollar'), put(m.man(r), 0, 'vitrin'),
    put(plain(m.man(r)), 0, 'tutarDur'), put(m.child(r, 0.7), 0, 'elDur'), put(m.man(r), PART.puset, 'pusetDur', 0.9), put(m.student(r), 0, 'yuru', 2.6), put(m.woman(r), PART.telefon, 'telYuru'), put(m.oldMan(r), 0, 'arka'), put(m.pupil(r, 1, true), 0, 'konus'), put(m.worker(r, 'insaat'), 0, 'yuru'), put(m.woman(r), 0, 'vitrin'),
  ];
}
