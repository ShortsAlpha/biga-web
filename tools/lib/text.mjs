// Türkçe ad temizliği, eşleştirme anahtarı ve adres ayrıştırma.
const lo = s => s.toLocaleLowerCase('tr'); export const up = s => s.toLocaleUpperCase('tr');
export const fold = s => lo(s.normalize('NFC').replace(/i̇/g, 'i').replace(/I/g, 'ı')).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/ı/g, 'i').replace(/ß/g, 'ss').replace(/&/g, ' ve ').replace(/['’`´]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export const cap = w => w ? up(w[0]) + lo(w.slice(1)) : w;

// Aksansız ya da bozuk yazılmış sık sözcüklerin doğrusu (anahtar: fold)
const WORDS = `Kuaför Kuaförü Çiçekçilik Çiçek Çiçekçi Çiçekevi Şadırvan Çeşme Şahin İletişim Güzellik Eczanesi Kuyumculuk Mimarlık Danışmanlığı Danışmanlık
Danışmanı Gayrimenkul İnşaat Yıkama Ayakkabı Züccaciye Ürünleri Börek Börekçisi Köfte Köfteci Köftecisi Çorba Çorbacı Çiğköfte Çiğköfteci Kokoreç Midye Döner
Dürüm Kebabı Kırtasiye İstiklal İstanbul İzmir İnci İnternet Salonu Salon Oğulları Kardeşler Büfe Üstün Üzüm Çarşı Çarşısı Şarküteri Kasabı Şekerleme Şekerci Lokantası
Tasarım Tanıtım Saç Türk Teknik İşitme Cihazları Satış Uygulama Merkezi Bakım Fırını Pastanesi Kuruyemiş Çanta Çeyiz Giyim İç Diş Güneş Ünal Uğur Kitabevi
Sarayı Halı Tuhafiye Konfeksiyon Eşarp Şal Hırdavat Tarım Ticaret Balıkçısı Balıkçılık Avcılık Bahçesi Gıda Mağazaları Mağazası Alışveriş Tesisat Meşhur Divan İskender
Özen Özgür Güven Yılmaz Bakkal Çay Ocağı Evi Çilingir Anahtarcı Gümüş Gümüşçülük Işık Beyaz Eşya Yapı Sıhhi Doğalgaz Klima Kombi Servisi Aydınlatma Elektrik Şubesi
Çerçeve Fotoğraf Fotoğrafçılık Stüdyosu Seyahat Turizm Sigorta Oto Lastik Döşeme Yatak Perde Tül Züccaciyesi Manavı Kırıntı Işıl Sarıyer Gürbüz Güney İda İpek Akyıl Küçük Büyük Kapılı
Dünyası Yufka Şen Şirin Kantin Kıraathanesi Lokmacısı Lokumcusu Hediyelik Yemek Yemekleri Bijuteri Modaevi İstikrar Köşem Tantuni Usta Başaran Şenol Uysal Yağmur Biga Birlik Bilişim Dekorasyon Karşıyaka Akgül Çelik Güler Demirtaş Özdamar Seyfi Güzellik Artı Bir Dondurması Dondurma İçecek Yiyecek Yer Yeri Baklava Baklavacı Baklavaları
Teknoloji Bilgisayar Balık Balıkçı Kardeş Akan Royan Yakamoz Kızartma Mantı Pide Pideci Lahmacun Kuru Temizleme Terzi Gelinlik Moda Butik Optik Otomotiv Yedek Parça İkinci El Şoförler Birleşik Nakliyat Seramik Ulusoy Kitap Çocuk Oyuncak Ev Tekstil Züccaciyecilik Kasap Et Atölyesi Kız Özel Öğrenci Yurdu Parkı İlçe Hükümet Konağı Öğretmen Yıl Ahşap Pazarı Eğitim Öğretim Koltuk Fabrikası Avcı Ağız Sağlığı Diş Yufkacı Köy Köyü Sanatkar Gelinlik Halıcı Çağrı Sigortası Lokanta`.split(/\s+/);
const DICT = new Map(WORDS.map(w => [fold(w), w]));
DICT.set('kuafor', 'Kuaför'); DICT.set('parion', 'Parion'); DICT.set('deichmann', 'Deichmann'); DICT.set('playstation', 'PlayStation'); DICT.set('defacto', 'DeFacto'); DICT.set('pharmacy', 'Eczanesi'); DICT.set('iletsim', 'İletişim'); DICT.set('sarkuteri', 'Şarküteri');
const ACR = new Set('BTM PTT TEB QNB HMD BP TP MRG KCR AVM KRN SMT CLK MY GSM PVC LC HYS CNC VIP XL NO9 A101 A&G 4M H&Y İŞKUR LPG DVD TV PC HD UK USA TK BBVA'.split(' '));
const SMALL = new Set(['ve', 'ile', 'de', 'da']);

// Aynı sözcüğün veri kümesindeki düzgün yazılışı (ör. "Yikama" yerine "Yıkama")
const LEARN = new Map();
export function learn(names) {
  const m = new Map();
  for (const n of names) for (const w of n.normalize('NFC').split(/[^\p{L}]+/u)) {
    if (w.length < 5 || w[0] !== up(w[0]) || w.slice(1) !== lo(w.slice(1))) continue;
    const k = fold(w); if (!m.has(k)) m.set(k, new Map()); const c = m.get(k); c.set(w, (c.get(w) || 0) + 1);
  }
  const marks = w => (w.match(/[çğıöşüÇĞİÖŞÜ]/g) || []).length;
  for (const [k, c] of m) { const [w, n] = [...c].sort((a, b) => b[1] - a[1] || marks(b[0]) - marks(a[0]))[0]; if (n >= 2 || c.size === 1) LEARN.set(k, [w, n, marks(w)]); }
}
const camel = w => /^(\p{Lu}\p{Ll}+){2,}$/u.test(w);

const vowels = /[aeıioöuüAEIİOÖUÜ]/;
function fromLearn(core) {
  const l = LEARN.get(fold(core)); if (!l || !/^\p{L}+$/u.test(core) || camel(core)) return;
  const plain = core[0] === up(core[0]) && core.slice(1) === lo(core.slice(1));
  if (!plain) return l[0];
  if (l[1] >= 2 && l[2] > (core.match(/[çğıöşüÇĞİÖŞÜ]/g) || []).length) return l[0];
}
function word(w, odd, first) {
  const m = w.match(/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u); const [, a, core, b] = m; if (!core) return w;
  const U = up(core);
  if (ACR.has(U) || ACR.has(core)) return a + (ACR.has(core) ? core : U) + b;
  const d = DICT.get(fold(core)) || fromLearn(core); if (d) return a + (!first && d === 'Ve' ? 've' : d) + b;
  if (!first && SMALL.has(lo(core))) return a + lo(core) + b;
  if (core.length <= 3 && core === U && !vowels.test(core)) return w; // kısaltma
  if (camel(core) && odd !== 'buyuk') return w;
  if (/^\d/.test(core)) return a + core + b;
  if (/['’]/.test(core)) { const [h, ...t] = core.split(/['’]/); return a + cap(h) + '\'' + (t.join('').length === 1 && h.length === 1 ? up(t.join('')) : h.length === 1 ? cap(t.join('')) : lo(t.join(''))) + b; }
  if (/[.\-]/.test(core) && core.length > 3) return a + core.split(/([.\-])/).map(x => /^[.\-]$/.test(x) ? x : x === 'com' || (x.length === 1 && x === lo(x)) ? x : cap(x)).join('') + b;
  const inner = core.slice(1);
  const messy = odd || core === lo(core) || (core.length > 3 && core === U) || /[a-zçğıöşü][A-ZÇĞİÖŞÜ]/u.test(core);
  if (messy && !(core.length <= 3 && core === U && odd !== 'karisik')) return a + cap(core) + b;
  return a + core[0] + inner + b;
}

export function cleanName(raw) {
  let s = raw.normalize('NFC').replace(/i̇/g, 'i').replace(/[\u200b-\u200f\u2060\ufeff]/g, '').replace(/[“”"²³]/g, '').replace(/\s+/g, ' ').trim();
  s = s.replace(/\s*\|.*$/, '').replace(/_/g, ' ').replace(/(\p{L}{3,})&(\p{L}{3,})/gu, '$1 & $2');
  s = s.replace(/\([^)]*\)?/g, ' ').replace(/(\+?9?0?\s?\(?[2-5]\d\d\)?[\s.]*\d{3}[\s.]*\d{2}[\s.]*\d{2}).*$/, '');
  s = s.replace(/\s+[-–—]\s+.*$/, m => s.length - m.length >= 4 ? '' : m).replace(/\s+\/\s+.*$/, '');
  s = s.replace(/\/\s*(çanakkale|biga).*$/iu, '').replace(/\s+/g, ' ').trim();
  s = s.replace(/^(T\.?C\.?|S\.?S\.?)\s+/u, '');
  s = s.replace(/[\s,]+(ltd\.?|şti\.?|san\.?|tic\.?|a\.ş\.?|limited|şirketi|sirketi|limitet)(?=[\s.,]|$).*$/iu, '');
  // sondaki yer adı ve şube ekleri tabelada yer almaz
  for (let i = 0; i < 3; i++) {
    const t = s.replace(/[\s,\-&]+(b[ıiİI]ga|çanakkale|türkiye|turkey|merkez|şubesi|şube|sube)\s*\d?\.?$/iu, '');
    if (t !== s && fold(t).length >= 3) s = t; else break;
  }
  const letters = s.replace(/[^\p{L}]/gu, '');
  const odd = /[a-zçğıöşü][A-ZÇĞİÖŞÜ]/u.test(s.replace(/\b(Mc|O')/g, '')) && s.split(' ').some(w => /[a-zçğıöşü][A-ZÇĞİÖŞÜ]/u.test(w) && !camel(w.replace(/[^\p{L}]/gu, ''))) ? 'karisik' : letters === up(letters) && letters.length > 4 ? 'buyuk' : '';
  s = s.split(' ').filter(Boolean).map((w, i) => word(w, odd, i === 0)).join(' ');
  if (s.length > 30) { // tabelaya sığmayan uzun adlar doğal yerden kesilir
    const c = s.split(/\s*[,&]\s*|\s+ve\s+/); let o = c[0]; if (o.length < 6) o = s; s = o;
    while (s.length > 30 && s.includes(' ')) s = s.slice(0, s.lastIndexOf(' '));
  }
  return s.replace(/[\s,.\-&/:;]+$/u, '').replace(/^[\s,.\-&/:;]+/u, '').trim();
}

const BR = [['Ziraat Bankası', /\bziraat bank/], ['İş Bankası', /\bis bankasi\b/], ['Yapı Kredi', /\byapi( ve)? kredi\b|\bykb\b/], ['Garanti BBVA', /\bgaranti (bankasi|bbva)\b|^garanti$/],
  ['VakıfBank', /\bvakif ?bank/], ['Akbank', /\bakbank\b/], ['Halkbank', /\bhalk ?bank(asi)?\b/], ['Kuveyt Türk', /\bkuveyt turk\b/], ['QNB', /\bqnb\b|\bfinansbank\b/], ['TEB', /^teb\b/],
  ['DenizBank', /\bdeniz ?bank\b/], ['Şekerbank', /\bseker ?bank\b/], ['ING', /^ing( bank)?$/], ['Albaraka', /\balbaraka\b/], ['Türkiye Finans', /\bturkiye finans\b/], ['Ziraat Katılım', /\bziraat katilim\b/],
  ['A101', /\ba ?101\b/], ['BİM', /^bim\b/], ['ŞOK', /^sok( market)?\b/], ['Migros', /\bmigros\b/], ['CarrefourSA', /\bcarrefour/], ['Tarım Kredi', /\btarim kredi\b/], ['File', /^file market/], ['Ekomini', /\bekomini\b/],
  ['Vodafone', /\bvodafone\b/], ['Turkcell', /\bturkcell\b/], ['Türk Telekom', /\bturk telekom\b/], ['PTT', /^ptt\b/], ['Aras Kargo', /\baras kargo\b/], ['Yurtiçi Kargo', /\byurtici kargo\b/], ['MNG Kargo', /\bmng kargo\b/], ['Sürat Kargo', /\bsurat kargo\b/], ['Sendeo', /\bsendeo\b/],
  ['Arçelik', /\barcelik\b/], ['Beko', /\bbeko\b/], ['Vestel', /\bvestel\b/], ['Bosch', /\bbosch\b/], ['Siemens', /\bsiemens\b/], ['Bellona', /\bbellona\b/], ['İstikbal', /\bistikbal\b/], ['Doğtaş', /\bdogtas\b/], ['Enza Home', /\benza home\b/], ['Mondi', /^mondi\b/], ['Yataş', /\byatas\b/],
  ['LC Waikiki', /\blc ?w/], ['DeFacto', /\bde ?facto\b/], ['Koton', /\bkoton\b/], ['FLO', /^flo\b/], ['Altınbaş', /\baltinbas\b/], ['Atasay', /\batasay\b/], ['Teknosa', /\bteknosa\b/], ['Tekzen', /\btekzen\b/], ['Gratis', /\bgratis\b/], ['Watsons', /\bwatsons\b/],
  ['Shell', /\bshell\b/], ['Opet', /\bopet\b/], ['BP', /^bp\b/], ['Petrol Ofisi', /\bpetrol ofisi\b/], ['TP', /^tp\b|\bturkiye petrolleri\b/], ['Total', /^total\b/], ['Aytemiz', /\baytemiz\b/],
  ['Domino\'s', /\bdominos\b/], ['Burger King', /\bburger king\b/], ['Kahve Dünyası', /\bkahve dunyasi\b/], ['Simit Sarayı', /^simit sarayi$/], ['Mado', /^mado\b/], ['Komagene', /\bkomagene\b/], ['Pakt Plus', /^pakt plus avm$/]];
const BANKA = new Set(BR.slice(0, 16).map(b => b[0]));
export function brandOf(name) { const f = fold(name); for (const [b, re] of BR) if (re.test(f)) return b; }
export const isBank = b => BANKA.has(b);

const KIND = '(?:caddesi|cadde|cad|cd|sokagi|sokak|sok|sk|bulvari|bulvar|blv)';
export function streetKey(name) {
  const f = fold(name).replace(/^(kaymakam|sehit|sht|profesor|prof|doktor|dr|x|no)\s+/g, '').replace(new RegExp(`\\s*\\b${KIND}\\b.*$`), '').replace(/\bbey\b/g, '');
  return f.replace(/\s+/g, '');
}
export function parseAddr(s) {
  if (!s) return null;
  for (const part of s.split(/,|\bKarşısı\b/)) {
    const f = fold(part).replace(/^.*\b(mahallesi|mahellesi|mah|mh)\s+/, '').replace(/cad\s*no/, 'cad no');
    const m = f.match(new RegExp(`^(.*?[a-z0-9].*?)\\s+${KIND}(?:\\s+(?:no|n0|nr)?\\s*(\\d+))?\\b`));
    if (m && m[1].length >= 2 && m[1].length < 40) return { key: streetKey(m[1]), no: m[2] ? +m[2] : null, label: part.replace(/^.*(mahallesi|mahellesi|mah\.?|mh\.?)\s*/iu, '').replace(/\s*(?<!\p{L})(cadde|cad|cd|soka|sok|sk).*$/iu, '').trim(), kind: / (caddesi|cadde|cad|cd)\b/.test(' ' + f) ? 'Caddesi' : 'Sokak' };
  }
  return null;
}
export function lev(a, b) { const d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[b.length]; }

export function streetName(labels) { // [ad, tür] adaylarından en sık olanı
  const c = new Map(); for (const [l, k] of labels) { if (!l) continue; const n = /^\d+\.?$/.test(l) ? parseInt(l) + '.' : l.split(/\s+/).map(w => /^\d/.test(w) ? w : cap(w)).join(' '); const q = n + ' ' + k; c.set(q, (c.get(q) || 0) + 1); }
  const marks = w => (w.match(/[çğıöşüÇĞİÖŞÜ]/g) || []).length; return [...c].sort((a, b) => b[1] - a[1] || marks(b[0]) - marks(a[0]))[0]?.[0];
}
