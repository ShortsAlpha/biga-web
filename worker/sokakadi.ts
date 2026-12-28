import { STREET_MAX, cleanText } from '../shared/protocol';
import { rude } from './suzgec';

/** Turkish letters flattened, everything else but letters and digits gone. */
const fold = (s: string) => s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');
/** How people shorten what kind of street it is, and how the signs write it. */
const TYPES: [RegExp, string][] = [
  [/^(sk|sok|sokak|sokagi|sokag|sokaği)$/, 'Sokak'], [/^(cd|cad|cadde|caddesi)$/, 'Caddesi'], [/^(blv|bulv|bul|bulvar|bulvari)$/, 'Bulvarı'], [/^(cikmaz|cikmazi|cik)$/, 'Çıkmazı'],
];
const typeOf = (word: string) => TYPES.find(([r]) => r.test(fold(word)))?.[1];
const capital = (w: string) => w.replace(/\p{L}[\p{L}\p{M}]*/gu, (x) => x[0]!.toLocaleUpperCase('tr') + x.slice(1).toLocaleLowerCase('tr'));

/**
 * "gül sk." is "Gül Sokak", "451 sokak" is "451. Sokak": as the signs of the town write it. '' if it is no name for a street, or one
 * nobody should read. Names of offices are fine here, there may well be a Belediye Sokak.
 */
export function streetName(raw: string): string {
  const typed = cleanText(raw, STREET_MAX);
  if (rude(typed)) return '';
  const words = typed.replace(/[^\p{Script=Latin}\p{M}0-9 .-]/gu, '').replace(/\.(?=\p{L})/gu, '. ').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  if (rude(words.join(' ')) || words.join('').replace(/\D/g, '').length > 6) return '';
  const last = words.length > 1 ? typeOf(words.at(-1)!) : undefined;
  if (last) words.pop();
  if (!words.length || (words.length === 1 && typeOf(words[0]!))) return '';
  const own = words.map((w) => (/^\d+\.?$/.test(w) && words.length === 1 ? `${parseInt(w, 10)}.` : capital(w))).join(' ');
  return `${own} ${last ?? 'Sokak'}`;
}
/** The same for every way to write one name; the two kinds "Gül Sokak" and "Gül Caddesi" are two streets. */
export const streetKey = (name: string) => fold(name);
