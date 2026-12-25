// Dükkânın yerleşim planı: kapı, göz sayısı, öndeki masalar. Cephe üreteci ve kişiler (game/npc) aynı işlevi çağırır;
// süsleme ayrı tohumla çizildiği için görünüş değişse de kapı yerinden oynamaz.
import type { Place } from '@shared/world';
import { Rng, strHash } from './rng';
import { signFor, type SignSpec } from './signs';

export interface ShopSlot { edge: number; t0: number; t1: number; place: number }
export interface ShopPlan {
  u0: number; u1: number;          // kenar boyunca, m
  spec: SignSpec | null;           // null = boş dükkân
  n: number; pw: number;           // vitrin gözü sayısı ve genişliği
  doorAt: number; door: [number, number]; doorRight: boolean;
  goods: boolean; tables: number[]; // öndeki masaların sol kenarı (masa 0,6 m; bina yüzünden 0,45-1,05 m dışarıda)
  seed: number;                    // süsleme tohumu
}
export const DOOR_W = 0.98, SHOP_MARGIN = 0.09;

/** clear: karşı binaya uzaklık; room: taşıt yoluna kadar kalan yer (`roadGap.ts` → `edgeRoom`). */
export function planShop(buildingId: string, s: ShopSlot, length: number, place: Place | undefined, clear: number, room = 9): ShopPlan {
  const u0 = Math.max(0, s.t0) * length + SHOP_MARGIN, u1 = Math.min(1, s.t1) * length - SHOP_MARGIN, w = u1 - u0;
  const seed = strHash(buildingId) + s.edge * 131 + Math.round(s.t0 * 997) + 1, r = new Rng(seed), spec = place ? signFor(place, r) : null;
  r.next(); r.next(); r.next();
  const n = Math.max(1, Math.round(w / 2.1)), pw = w / n, doorAt = n === 1 ? 0 : r.int(n), doorRight = r.chance(0.5), left = u0 + doorAt * pw, a = doorRight ? left + pw - DOOR_W : left, goods = !!spec?.goods && clear > 4.5 && room > 1.55, // mal ve masa 1,5 m taşar, yola girmez
     tables: number[] = [];
  if (goods && spec?.goods === 'masa') for (let u = u0 + 0.5; u < u1 - 1.3; u += 1.7) if (u + 0.6 < u1 - 0.3 && (u + 1.05 < a || u - 0.5 > a + DOOR_W)) tables.push(u); // sandalyeler de kapıya taşmaz
  return { u0, u1, spec, n, pw, doorAt, door: [a, a + DOOR_W], doorRight, goods, tables, seed: (seed ^ 0x3c6ef372) >>> 0 };
}
