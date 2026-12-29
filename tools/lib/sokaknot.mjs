// Hangi sokak adı notları cevaplandı: haritada o yol artık yazdıkları adı taşıyor. "Çömlekçi So Sokak" ve "Sakarya Mahalle Eski Çan Caddesi" de sayılır.
const fold = s => s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[^\p{L}\p{N} ]/gu, '').trim();
const own = s => fold(s).replace(/ (sokak|sokagi|caddesi|cadde|bulvari|yolu|cikmazi|cikmaz)$/, '');
export function answered(notes, roads) {
  const at = y => roads.filter(r => r.id === y || r.id.startsWith(y + '.') || (/^w\d+$/.test(y) && r.id.startsWith(y + 'b')));
  return notes.filter(n => n.k === 'sokak' && n.h !== 'bitti' && n.y && n.ad && at(n.y).some(r => { if (!r.name) return false; const a = own(r.name), b = own(n.ad); return a === b || (a.length > 3 && ` ${b} `.includes(` ${a} `)); }));
}
