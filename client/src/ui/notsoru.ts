import { ek } from '@shared/gruplar';
import { FIX_TEXT_MAX, STREET_MAX, type NoteKind } from '@shared/protocol';

/** The one question that belongs to what is wrong. `odak`: the answer is what we need, so the cursor is already in the field. */
export interface Soru { sor: string; ornek: string; en: number; odak: boolean }
const SORULAR: Record<Exclude<NoteKind, 'sokak'>, Soru> = {
  baska: { sor: 'Ne olmalı?', ornek: 'Örneğin: Ahmet Bakkal', en: FIX_TEXT_MAX, odak: true },
  diger: { sor: 'Ne olmalı?', ornek: 'Örneğin: burada çeşme var', en: FIX_TEXT_MAX, odak: true },
  tabela: { sor: 'Tabelada ne yazmalı?', ornek: 'Örneğin: Ahmet Bakkal', en: FIX_TEXT_MAX, odak: true },
  gorunus: { sor: 'Nasıl olmalı?', ornek: 'Örneğin: 4 katlı, sarı', en: FIX_TEXT_MAX, odak: false },
  yol: { sor: 'Nasıl olmalı?', ornek: 'Örneğin: tek yön, aşağı doğru', en: FIX_TEXT_MAX, odak: false },
  kapandi: { sor: 'Yerine bir şey açıldı mı?', ornek: 'Bilmiyorsan boş bırak', en: FIX_TEXT_MAX, odak: false },
  kaldir: { sor: 'İşletmenin adı', ornek: 'Doğrusunu kaldıralım diye; şart değil', en: 60, odak: false },
};
export const soru = (kind: NoteKind, named: boolean): Soru =>
  kind === 'sokak' ? { sor: named ? 'Doğrusu ne?' : 'Bu sokağın adı', ornek: 'Örneğin: Gül Sokak', en: STREET_MAX, odak: true } : SORULAR[kind];
/**
 * Whether there is something to send. "Here is something wrong" alone has helped nobody: 151 such notes had to be thrown away. Two letters are enough ("Ev").
 * That a shop has closed is said by the shop's name, and whoever wants to be taken out of the game is never held up.
 */
export const eksik = (kind: NoteKind | null, text: string, shop: string): boolean =>
  !!kind && kind !== 'kaldir' && !(kind === 'kapandi' && shop) && (text.match(/[\p{L}\p{N}]/gu)?.length ?? 0) < 2;
export const dugme = (kind: NoteKind | null, text: string, shop: string): string => (eksik(kind, text, shop) ? (kind === 'sokak' ? 'Önce sokağın adını yaz' : 'Önce ne olması gerektiğini yaz') : 'Gönder');
/** Only once there is something to be proud of. */
export const tesekkur = ({ gelen, duzelen }: { gelen: number; duzelen: number }, own = 'Notun bize ulaştı.'): string =>
  duzelen > 0 && gelen >= duzelen ? `Teşekkürler! Şimdiye kadar ${gelen.toLocaleString('tr-TR')} not geldi, ${ek(duzelen)} düzeldi.` : `Teşekkürler! ${own}`;
