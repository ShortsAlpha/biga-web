// Yapı kimliği → elle model. Kimliğe bağlı kuralların tek toplandığı yer; bulunmazsa camiler parametrik çizilir.
import { camii, LANDMARKS, type Ctx } from './landmarks';
import { LANDMARKS2 } from './landmarks2';
import { MEYDAN } from './meydan';
import { SITES } from './sites';
import type { Prep } from './prep';

export function landmarkFor(P: Prep): ((c: Ctx) => void) | null {
  return LANDMARKS[P.b.id] ?? LANDMARKS2[P.b.id] ?? MEYDAN[P.b.id] ?? SITES[P.b.id] ?? (P.b.kind === 'mosque' ? camii : null);
}
