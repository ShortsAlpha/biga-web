// Yapı kimliği → elle model. Kimliğe bağlı kuralların tek toplandığı yer; bulunmazsa camiler parametrik çizilir.
import { camii, LANDMARKS, type Ctx } from './landmarks';
import { LANDMARKS2 } from './landmarks2';
import { MEYDAN } from './meydan';
import { DOGANKENT } from './dogankent';
import { EVLER } from './evler';
import { CARSI } from './carsi';
import { VILLALAR } from './villalar';
import { KIBRIS } from './kibris';
import { STADYUM } from './stadyum';
import type { Prep } from './prep';

export function landmarkFor(P: Prep): ((c: Ctx) => void) | null {
  return KIBRIS[P.b.id] ?? CARSI[P.b.id] ?? VILLALAR[P.b.id] ?? STADYUM[P.b.id] ?? LANDMARKS[P.b.id] ?? LANDMARKS2[P.b.id] ?? MEYDAN[P.b.id] ?? DOGANKENT[P.b.id] ?? EVLER[P.b.id] ?? (P.b.kind === 'mosque' ? camii : null);
}
