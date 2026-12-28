/**
 * Ziyaretçilerin yazdığı notlar ve sokak adları için söz süzgeci: küfür ve ağır hakaret geçmez, harf oyunları da (rakam, nokta,
 * uzatma, i yerine ı) geçmez. Masum adlara ve yerlere dokunmaz. Liste yalnız sunucuda durur, sayfayla birlikte kimseye gitmez.
 */

/** Ş is s and ı is i, for comparing. */
const flat = (s: string) => s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss');
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '6': 'g', '7': 't', '8': 'b', '9': 'g', '@': 'a', $: 's', '€': 'e', '!': 'i', '|': 'i', '£': 'l' };
const leet = (s: string) => s.replace(/[0-9@$€!|£]/g, (c) => LEET[c] ?? c);

/** Letters may be stretched; a doubled letter in the list has to be there at least twice. */
const stretched = (word: string) => word.replace(/([a-z])\1/g, '$1{2,}').replace(/([a-z])(?!\{|\+)/g, '$1+');
const list = (text: string) => text.trim().split(/\s+/);
const any = (text: string) => list(text).map(stretched).join('|');

/** Nobody has these inside an innocent word. */
const ANYWHERE = new RegExp(any(`
  orospu orosbu oruspu orospi yarrak yarrag dalyarak dalyarag amcik amcig pezevenk pezeven kaltak kahpe surtuk yavsak serefsiz haysiyetsiz
  gerizekali gerzek dangalak embesil hassiktir hasiktir siktirgit sikerim sikeyim sikecem sikicem sikerler amkoy aminakoy aminako gotveren gotlek fahise
  tecavuz pedofil hitler nigger nigga motherfuck fuck bitch pussy whore penis vajina porno zenci kerhane
`), '');
/** The beginning of a word. */
const START = new RegExp(`^(?:${any(`
  siktir sikey sikem siken siker siktim siktin siktig sikik sikim sikis sikici sikil gavat gavur ibne orospu tasak tassak dassak picler piclik pickurusu sicti sicar sicay
  salak aptal ahmak boktan boklu osuruk kasar kevase sapik
`)})`, '');
/** A whole word. */
const WHOLE = new RegExp(`^(?:${any(`
  sik siki sikti sike sikio skik skm skim sktr sktir skrm skerim siktr sg got gotu gotum gotun gotos yarak yarag yarram yrrk yarrk yrk am ami amini amk amq amkk aq amck amcuk
  oc pic pici picin orsp orspu orosp bok ibne ibneler nonos godos pezo pzvnk kahpelik anani ananin ananiz avradini bacini sex seks sexy seksi anal porn cunt dick cock slut shit dildo
  nazi pkk deas feto isid
`)})$`, '');

/** Real words and names that only look like one, as they are written: with ı, ş, ü. */
const FINE = new RegExp(`^(?:${list(`
  şık şıkça şıklık şıkır.* sık sıkı sıkıca sıkıcı sıkıntı.* sıkışık.* sıkıldı.* sıkma.* sıktı sıkım gavurdağ.* gavurdag.* kaşar.* öç
  şikayet.* şikâyet.* şike şikago.* sikke.* sikinti.* sikisik.* sikildi.*
`).join('|')})$`, 'u');

/** `raw` as it was typed. In a sentence only single letters and pairs are put together, because two innocent words side by side easily make a bad one. */
export function rude(raw: string, sentence = false): boolean {
  const typed = raw.normalize('NFC').toLocaleLowerCase('tr').replace(/\u0307/g, '');
  const words = typed.split(/[^\p{L}\p{N}@$€!|£]+/u).filter(Boolean);
  const bad = (w: string, joined = false) => {
    // As it stands, with digits for letters, and without the digits around it. A number alone is a number.
    for (const form of new Set([w, leet(w), w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''), leet(w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''))])) {
      if (!/\p{L}/u.test(w) || !form || FINE.test(form)) continue;
      const f = flat(form);
      if (joined ? WHOLE.test(f) || ANYWHERE.exec(f)?.[0].length === f.length || START.exec(f)?.[0].length === f.length : ANYWHERE.test(f) || START.test(f) || WHOLE.test(f)) return true;
    }
    return false;
  };
  if (words.some((w) => bad(w))) return true;
  // "A m ı n a": only "amina" with a dotless letter; the name Amina is a real one.
  if (/(^|[^\p{L}])am+ı+n+[aı]+(?!\p{L})/u.test(typed)) return true;
  // Her surname may be Koç or Koyuncu; what comes after the curse is another word.
  if (/(^|[^a-z])am+i+n+a+[^a-z]*k+o+(i|y+(i|a|d|e|u+m))/.test(leet(flat(typed)))) return true;
  // Pulled apart: s.i.k, or ospu. The pieces have to fill the whole word, so that "Diyar Akın" and "Habib Nebi" stay who they are.
  for (let i = 0; i < words.length; i++) {
    let all = words[i]!;
    if (sentence && [...all].length > 2) continue;
    for (let j = i + 1; j < Math.min(words.length, i + 12); j++) {
      if (sentence && [...words[j]!].length > 2) break;
      all += words[j]!;
      // Two letters are initials.
      if ([...all].length > 2 && bad(all, true)) return true;
    }
  }
  return false;
}
