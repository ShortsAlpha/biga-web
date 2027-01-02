// Yapı kimliği → elle model. Kimliğe bağlı kuralların tek toplandığı yer; bulunmazsa camiler parametrik çizilir.
import { TOKI } from './toki';
import { camii, LANDMARKS, type Ctx } from './landmarks';
import { LANDMARKS2 } from './landmarks2';
import { MEYDAN } from './meydan';
import { DOGANKENT } from './dogankent';
import { EVLER } from './evler';
import { CARSI } from './carsi';
import { VILLALAR } from './villalar';
import { KIBRIS } from './kibris';
import { KOSDERE } from './kosdere';
import { kemerliGecit } from './gecit';
import { otogarPetrol, yaySundurma } from './petrol';
import { SEHITLIK } from './sehitlik';
import { AMFI_MODEL } from './amfi';
import { MERDIVEN } from './merdiven';
import { ISTEK } from './istek';
import { CAYBOYU } from './cayboyu';
import { GUNCAD } from './guncad';
import { OKUL } from './okul';
import { HALKA_MODEL } from './halka';
import { MEZARLIK_MODEL } from './mezarlik';
import { AVM } from './avm';
import { BAAL } from './baal';
import { KONAK } from './konak';
import { ORMAN } from './orman';
import { GEMI } from './gemi';
import { PARK100 } from './park100';
import { PARKLAR } from './parklar';
import { SEHITLIK_MAH } from './sehitlikmah';
import { STADYUM } from './stadyum';
import { ekli, ELLE_G } from './carsi-g';
import { kayitli } from './kayit';
import { btm } from './btm';
import { kahve } from './kahve';
import { ADAPARK } from './adapark';
import { TEKEL } from './tekel';
import type { Prep } from './prep';

/** `w1323974183`: yol kenarındaki ev, D555'in yaya köprüsünü de çizer; `e70` market, sundurmalar ve tabelalar. */
const YOL: Record<string, (c: Ctx) => void> = { w1323974183: kemerliGecit, e70: otogarPetrol, m7de3750355: yaySundurma };
export function landmarkFor(P: Prep): ((c: Ctx) => void) | null {
  if (P.b.id === 'w1323975862') return btm; if (P.b.id === 'e15') return kahve;
  return AVM[P.b.id] ?? ORMAN[P.b.id] ?? KONAK[P.b.id] ?? PARKLAR[P.b.id] ?? GEMI[P.b.id] ?? BAAL[P.b.id] ?? ISTEK[P.b.id] ?? CAYBOYU[P.b.id] ?? GUNCAD[P.b.id] ?? OKUL[P.b.id] ?? HALKA_MODEL[P.b.id] ?? MEZARLIK_MODEL[P.b.id] ?? PARK100[P.b.id] ?? AMFI_MODEL[P.b.id] ?? ADAPARK[P.b.id] ?? TEKEL[P.b.id] ?? ELLE_G[P.b.id] ?? KOSDERE[P.b.id] ?? YOL[P.b.id] ?? SEHITLIK[P.b.id] ?? SEHITLIK_MAH[P.b.id] ?? MERDIVEN[P.b.id] ?? KIBRIS[P.b.id] ?? CARSI[P.b.id] ?? VILLALAR[P.b.id] ?? STADYUM[P.b.id] ?? TOKI[P.b.id] ?? LANDMARKS[P.b.id] ?? LANDMARKS2[P.b.id] ?? MEYDAN[P.b.id] ?? DOGANKENT[P.b.id] ?? EVLER[P.b.id] ?? ekli(P.b.id, kayitli(P.b.id)) ?? (P.b.kind === 'mosque' ? camii : null);
}
