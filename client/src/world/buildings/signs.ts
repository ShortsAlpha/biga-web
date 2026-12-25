// Tabela kimliği: tür ve marka → renk, yazı tipi, vitrin dokusu, tente. Logo görseli yok; bilinen zincirlerde yalnız renk.
import type { Place } from '@shared/world';
import { brandColours, brandOf, dealer, type Brand } from './brands';
import type { LayerName } from './layers';
import { hex, type Rng, type RGB, strHash } from './rng';
import { FONT, upperTr, type FontId } from './text';

export type Goods = 'kasa' | 'kova' | 'ayakkabi' | 'masa' | 'aski' | 'cuval';
export interface SignSpec {
  text: string; sub?: string;
  bg: RGB; fg: RGB; fg2?: RGB; accent?: RGB;
  font: FontId;
  style: 'panel' | 'letters' | 'light';  // boydan pano | duvara tek tek harf | ışıklı kutu
  brand?: Brand; // zincir: tabelayı brands.ts çizer
  inside: LayerName; posters?: boolean; // posters: camda indirim yazısı olabilir
  awning?: RGB; stripes?: boolean;
  frame: RGB;
  blade: 'eczane' | 'yazi' | null;
  pier: boolean;      // kapı yanındaki dar sütunda düşey ad
  goods?: Goods;      // kaldırıma dizilen mal
}
type Pal = [bg: string, fg: string, accent?: string];
interface Cat { inside: LayerName; pal: Pal[]; fonts: FontId[]; sub?: string[]; aw?: string[]; upper?: number; blade?: number }
const { kalin, dar, duz, serif, elyazi } = FONT;

const FOOD: Pal[] = [['#c8141c', '#ffffff', '#ffd21f'], ['#ffcc00', '#b3121a'], ['#7a1a14', '#ffe08a'], ['#1c1a19', '#ffb71b'], ['#e4572e', '#ffffff'], ['#f6efe0', '#a3211a']];
const CLOTH: Pal[] = [['#161616', '#ffffff'], ['#ffffff', '#1a1a1a'], ['#f2ece4', '#5a3d2e'], ['#2b2f3a', '#e9d8b4'], ['#8a1538', '#ffffff'], ['#d9c7b0', '#33261e'], ['#0f3d3e', '#f1e7d0']];
const SHOP: Pal[] = [['#1456a0', '#ffffff'], ['#ffffff', '#c4161c'], ['#c4161c', '#ffffff'], ['#f7d21e', '#1a1a1a'], ['#0e7a4b', '#ffffff'], ['#ffffff', '#17407a'], ['#f28c1e', '#ffffff'], ['#24272b', '#f4f4f4']];
const CATS: Record<string, Cat> = {
  eczane: { inside: 'S_PHARM', pal: [['#ffffff', '#d4111b'], ['#d4111b', '#ffffff'], ['#f4f6f5', '#0c7f4c']], fonts: [duz, kalin] },
  banka: { inside: 'S_OFFICE', pal: [['#17407a', '#ffffff']], fonts: [kalin] },
  kuyumcu: { inside: 'S_JEWEL', pal: [['#1a1512', '#e9c35a'], ['#5a0f1d', '#f0cf73'], ['#0f2340', '#e9c35a'], ['#efe6d2', '#7a5512']], fonts: [serif, serif, kalin], sub: ['KUYUMCULUK', 'ALTIN - GÜMÜŞ', 'SARRAFİYE'], blade: 0.4 },
  optik: { inside: 'S_PHONE', pal: [['#ffffff', '#1456a0'], ['#0c2f57', '#ffffff'], ['#1a1a1a', '#ffffff']], fonts: [kalin, duz], sub: ['OPTİK'] },
  kofte: { inside: 'S_FOOD', pal: [['#ffcc00', '#111111', '#b3121a'], ...FOOD], fonts: [kalin, dar, duz], sub: ['KÖFTE - PİYAZ', 'IZGARA ÇEŞİTLERİ'], aw: ['#b3121a', '#8a3b12'], blade: 0.4 },
  doner: { inside: 'S_FOOD', pal: FOOD, fonts: [kalin, dar], sub: ['DÖNER - DÜRÜM', 'ET & TAVUK DÖNER'], aw: ['#b3121a'], blade: 0.5 },
  cigkofte: { inside: 'S_FOOD', pal: [['#b3121a', '#ffffff'], ['#2f6b2f', '#ffffff']], fonts: [kalin, elyazi], sub: ['ÇİĞ KÖFTE'], blade: 0.4 },
  kokorec: { inside: 'S_FOOD', pal: FOOD, fonts: [kalin, dar], sub: ['KOKOREÇ - MİDYE'] },
  pide: { inside: 'S_FOOD', pal: FOOD, fonts: [kalin, elyazi, dar], sub: ['PİDE - LAHMACUN'], aw: ['#8a1a14'] },
  pizza: { inside: 'S_FOOD', pal: FOOD, fonts: [kalin, elyazi] },
  burger: { inside: 'S_FOOD', pal: FOOD, fonts: [kalin] },
  balikci: { inside: 'S_FOOD', pal: [['#0d4f8b', '#ffffff'], ['#0b6e8f', '#ffffff', '#ffd21f']], fonts: [kalin, dar], sub: ['TAZE BALIK'], aw: ['#0d4f8b'] },
  lokanta: { inside: 'S_FOOD', pal: FOOD, fonts: [serif, kalin, elyazi], sub: ['EV YEMEKLERİ', 'LOKANTA', 'SULU YEMEK - IZGARA'], aw: ['#7a1a14', '#5b3a21'], blade: 0.3 },
  bufe: { inside: 'S_MARKET', pal: FOOD, fonts: [kalin, dar], sub: ['TOST - AYRAN', 'BÜFE'], aw: ['#c8141c'] },
  firin: { inside: 'S_FOOD', pal: [['#6b3b17', '#ffe2a8'], ['#f3e3c3', '#6b3b17'], ['#c97a1d', '#ffffff']], fonts: [serif, elyazi, kalin], sub: ['EKMEK FIRINI', 'SİMİT - BÖREK'], aw: ['#6b3b17'] },
  pastane: { inside: 'S_FOOD', pal: [['#f8eee4', '#8a1f4b'], ['#5b1f3a', '#ffe7ef'], ['#3b2418', '#f3cf8f']], fonts: [elyazi, serif], sub: ['PASTA - BAKLAVA', 'TATLI & DONDURMA'], aw: ['#8a1f4b', '#6b3b17'] },
  kuruyemis: { inside: 'S_MARKET', pal: [['#8a4b12', '#ffe9b0'], ['#2f6b2f', '#ffffff'], ['#ffcc00', '#5a2a08']], fonts: [kalin, elyazi], sub: ['KURUYEMİŞ - LOKUM'], aw: ['#8a4b12'] },
  kasap: { inside: 'S_FOOD', pal: [['#b3121a', '#ffffff'], ['#ffffff', '#b3121a'], ['#7c0f16', '#ffffff']], fonts: [kalin, duz], sub: ['KASAP', 'ET & ŞARKÜTERİ'], aw: ['#b3121a'] },
  manav: { inside: 'S_MARKET', pal: [['#2f7d32', '#ffffff'], ['#7cb342', '#ffffff']], fonts: [kalin], sub: ['SEBZE - MEYVE'], aw: ['#2f7d32'] },
  cayevi: { inside: 'S_CAFE', pal: [['#5b3a21', '#fff1d6'], ['#f3ead8', '#5b3a21'], ['#0e5a3c', '#ffffff']], fonts: [serif, duz], sub: ['ÇAY OCAĞI', 'KIRAATHANE'], aw: ['#5b3a21', '#0e5a3c'] },
  kafe: { inside: 'S_CAFE', pal: [['#201a17', '#f1e2c8'], ['#3f2a1d', '#ffffff'], ['#e9dfcf', '#3a271b'], ['#23423a', '#f3e9d2']], fonts: [elyazi, kalin, serif], sub: ['CAFE', 'KAHVE & TATLI'], aw: ['#2b2320', '#4a2d1c', '#23423a'], upper: 0.5, blade: 0.4 },
  bar: { inside: 'S_CAFE', pal: [['#141414', '#ffb71b'], ['#1c1030', '#ffffff']], fonts: [kalin, elyazi] },
  telefon: { inside: 'S_PHONE', pal: [['#1456a0', '#ffffff', '#ffcc00'], ['#ffffff', '#1456a0'], ['#ef7d00', '#ffffff'], ['#1d1d1f', '#ffffff']], fonts: [kalin, duz], sub: ['CEP TELEFONU - AKSESUAR', 'İLETİŞİM'], blade: 0.4 },
  gelinlik: { inside: 'S_CLOTHES', pal: [['#f8f1ea', '#a37a45'], ['#2b1b22', '#f0d9c0']], fonts: [elyazi, serif], sub: ['GELİNLİK - ABİYE'] },
  ayakkabi: { inside: 'S_GENERIC', pal: [...CLOTH, ['#c4161c', '#ffffff']], fonts: [kalin, duz], sub: ['AYAKKABI', 'AYAKKABI & ÇANTA'], aw: ['#7a1a14', '#17407a'] },
  cocuk: { inside: 'S_CLOTHES', pal: [['#2aa3d9', '#ffffff'], ['#f06ba8', '#ffffff'], ['#ffd21f', '#d4111b']], fonts: [kalin, elyazi], sub: ['BEBE & ÇOCUK'] },
  giyim: { inside: 'S_CLOTHES', pal: CLOTH, fonts: [kalin, serif, dar, duz], sub: ['GİYİM', 'BAY - BAYAN GİYİM'], blade: 0.25 },
  tuhafiye: { inside: 'S_GENERIC', pal: SHOP, fonts: [duz, kalin], sub: ['TUHAFİYE - ÇEYİZ'], aw: ['#17407a', '#7a1a14'] },
  perde: { inside: 'S_CLOTHES', pal: [['#4b2142', '#ffffff'], ['#f2ece4', '#6a2c50']], fonts: [serif, kalin], sub: ['PERDE - TÜL'] },
  hali: { inside: 'S_CLOTHES', pal: [['#7a1a14', '#ffe08a'], ['#ffffff', '#7a1a14']], fonts: [serif, kalin], sub: ['HALI'] },
  zuccaciye: { inside: 'S_GENERIC', pal: SHOP, fonts: [kalin, elyazi], sub: ['ZÜCCACİYE', 'HEDİYELİK EŞYA'] },
  mobilya: { inside: 'S_OFFICE', pal: [['#2b2f3a', '#ffffff'], ['#ffffff', '#1a1a1a'], ['#7a5a35', '#ffffff']], fonts: [kalin, dar], sub: ['MOBİLYA'] },
  beyazesya: { inside: 'S_PHONE', pal: [['#c4161c', '#ffffff'], ['#17407a', '#ffffff']], fonts: [kalin], sub: ['BEYAZ EŞYA'] },
  bilgisayar: { inside: 'S_PHONE', pal: [['#0c4a7a', '#ffffff'], ['#1d1d1f', '#4fc3f7']], fonts: [kalin, dar], sub: ['BİLGİSAYAR'] },
  elektronik: { inside: 'S_PHONE', pal: SHOP, fonts: [kalin, dar], sub: ['ELEKTRONİK'] },
  elektrik: { inside: 'S_HARD', pal: SHOP, fonts: [kalin, duz], sub: ['ELEKTRİK MALZEMELERİ'] },
  kirtasiye: { inside: 'S_GENERIC', pal: [['#1456a0', '#ffd21f'], ['#ffd21f', '#17407a'], ['#c4161c', '#ffffff']], fonts: [kalin, duz], sub: ['KIRTASİYE - KİTAP'] },
  foto: { inside: 'S_PHONE', pal: [['#1a1a1a', '#ffd21f'], ['#ffcc00', '#b3121a']], fonts: [kalin], sub: ['FOTOĞRAF STÜDYOSU'] },
  matbaa: { inside: 'S_OFFICE', pal: SHOP, fonts: [kalin, dar], sub: ['MATBAA - REKLAM'] },
  oto: { inside: 'S_HARD', pal: SHOP, fonts: [dar, kalin], sub: ['OTO YEDEK PARÇA', 'OTO SERVİS'] },
  akaryakit: { inside: 'S_MARKET', pal: SHOP, fonts: [kalin] },
  tarim: { inside: 'S_HARD', pal: [['#2f7d32', '#ffffff'], ['#ffffff', '#2f7d32']], fonts: [kalin, duz], sub: ['TARIM - YEM - TOHUM'] },
  hirdavat: { inside: 'S_HARD', pal: SHOP, fonts: [kalin, duz, dar], sub: ['HIRDAVAT - BOYA', 'NALBURİYE'], aw: ['#17407a'] },
  av: { inside: 'S_HARD', pal: [['#33401f', '#ffd21f']], fonts: [dar], sub: ['AV MALZEMELERİ'] },
  emlak: { inside: 'S_OFFICE', pal: [['#c4161c', '#ffffff'], ['#17407a', '#ffffff'], ['#ffd21f', '#17407a']], fonts: [kalin, dar], sub: ['EMLAK - GAYRİMENKUL'] },
  sigorta: { inside: 'S_OFFICE', pal: [['#17407a', '#ffffff'], ['#ffffff', '#17407a']], fonts: [kalin, duz], sub: ['SİGORTA ACENTELİĞİ'] },
  turizm: { inside: 'S_OFFICE', pal: [['#0b6e8f', '#ffffff'], ['#ef7d00', '#ffffff']], fonts: [kalin], sub: ['TURİZM - SEYAHAT'] },
  market: { inside: 'S_MARKET', pal: [['#c4161c', '#ffffff'], ['#0e7a4b', '#ffffff'], ['#1456a0', '#ffffff'], ['#ffd21f', '#c4161c']], fonts: [kalin, dar], sub: ['MARKET', 'GIDA PAZARI'], aw: ['#c4161c', '#0e7a4b'] },
  terzi: { inside: 'S_CLOTHES', pal: SHOP, fonts: [duz, serif], sub: ['TERZİ', 'KURU TEMİZLEME'] },
  kuafor: { inside: 'S_BARBER', pal: [['#1a1a1a', '#ffffff'], ['#ffffff', '#1a1a1a'], ['#7a2026', '#ffffff'], ['#24324a', '#ffffff']], fonts: [kalin, elyazi, serif], sub: ['ERKEK KUAFÖRÜ', 'KUAFÖR SALONU'], blade: 0.35 },
  guzellik: { inside: 'S_BARBER', pal: [['#f3d9e0', '#8a1f4b'], ['#3a2030', '#f3d9e0'], ['#ffffff', '#b0407a']], fonts: [elyazi, serif], sub: ['GÜZELLİK SALONU'] },
  cicekci: { inside: 'S_GENERIC', pal: [['#2f7d32', '#ffffff'], ['#f7e9ef', '#a02860']], fonts: [elyazi], sub: ['ÇİÇEKÇİ'], aw: ['#2f7d32'] },
  petshop: { inside: 'S_GENERIC', pal: SHOP, fonts: [kalin], sub: ['PET SHOP'] },
  veteriner: { inside: 'S_PHARM', pal: [['#ffffff', '#1456a0']], fonts: [kalin], sub: ['VETERİNER KLİNİĞİ'] },
  spor: { inside: 'S_OFFICE', pal: [['#1a1a1a', '#ffd21f']], fonts: [dar], sub: ['SPOR SALONU'] },
  internetkafe: { inside: 'S_PHONE', pal: [['#1c1030', '#6cf0c2']], fonts: [dar], sub: ['INTERNET CAFE'] },
  isitme: { inside: 'S_PHARM', pal: [['#ffffff', '#1456a0']], fonts: [kalin], sub: ['İŞİTME CİHAZLARI'] },
  otel: { inside: 'S_OFFICE', pal: [['#1f2a44', '#e9c35a'], ['#ffffff', '#7a1a14']], fonts: [serif, kalin], sub: ['OTEL'], blade: 1 },
  ganyan: { inside: 'S_OFFICE', pal: [['#0e7a4b', '#ffd21f']], fonts: [kalin] },
  yapi: { inside: 'S_OFFICE', pal: SHOP, fonts: [dar, kalin], sub: ['İNŞAAT - MİMARLIK'] },
  kargo: { inside: 'S_OFFICE', pal: SHOP, fonts: [kalin], sub: ['KARGO'] },
  muzik: { inside: 'S_GENERIC', pal: CLOTH, fonts: [kalin] },
  magaza: { inside: 'S_GENERIC', pal: SHOP, fonts: [kalin, dar] },
  pazar: { inside: 'S_MARKET', pal: SHOP, fonts: [kalin] },
};
const GOODS: Record<string, [Goods, number]> = { manav: ['kasa', 1], market: ['kasa', 0.45], hirdavat: ['kova', 0.75], ayakkabi: ['ayakkabi', 0.8], kafe: ['masa', 0.6], cayevi: ['masa', 0.8], lokanta: ['masa', 0.4], firin: ['masa', 0.25], giyim: ['aski', 0.35], tuhafiye: ['aski', 0.5], cocuk: ['aski', 0.4], kuruyemis: ['cuval', 0.8], tarim: ['cuval', 0.7], zuccaciye: ['kova', 0.5], cicekci: ['kasa', 0.9], perde: ['aski', 0.2] };

/** Zincirler: ad kalıbı → zemin, yazı, vurgu. */
const BRANDS: [RegExp, Pal, FontId?][] = [
  [/ziraat bank/, ['#ffffff', '#d4111b', '#d4111b']], [/halkbank/, ['#0072bc', '#ffffff']], [/vak[ıi]f ?bank/, ['#fdb913', '#1a1a1a']], [/vak[ıi]f kat/, ['#5a3a86', '#ffffff']], [/i[şs] ?bank/, ['#1b3f94', '#ffffff']],
  [/garanti/, ['#ffffff', '#0a7a55', '#1464a5']], [/akbank/, ['#dc0005', '#ffffff']], [/yap[ıi] kredi/, ['#004990', '#ffffff']], [/deniz ?bank/, ['#0099d8', '#ffffff']], [/qnb|finansbank/, ['#870052', '#ffffff']], [/\bteb\b/, ['#00915a', '#ffffff']], [/\bing\b/, ['#ff6200', '#ffffff']], [/kuveyt/, ['#00694b', '#e6c26a']], [/albaraka/, ['#e2001a', '#ffffff']], [/t[üu]rkiye finans/, ['#0097a9', '#ffffff']], [/[şs]ekerbank/, ['#009640', '#ffffff']], [/\bptt\b/, ['#ffd400', '#0b3b8c']],
  [/\bbi̇?m\b/, ['#e2001a', '#ffffff'], kalin], [/a ?101/, ['#00b1c9', '#ffffff', '#e2001a']], [/^[şs]ok\b/, ['#ffd400', '#e2001a']], [/migros/, ['#ff7a00', '#ffffff']], [/carrefour/, ['#0e5aa7', '#ffffff', '#e2001a']], [/tar[ıi]m kredi/, ['#0b7a3b', '#ffffff']],
  [/turkcell/, ['#ffc900', '#0b3b7a']], [/vodafone/, ['#e60000', '#ffffff']], [/t[üu]rk telekom/, ['#00a0df', '#ffffff', '#0b2f6b']], [/teknosa/, ['#f47b20', '#ffffff']], [/ar[çc]elik/, ['#d4111b', '#ffffff']], [/\bbeko\b/, ['#0b3f73', '#ffffff']], [/vestel/, ['#e2001a', '#ffffff']], [/bosch/, ['#ffffff', '#d50f25']], [/siemens/, ['#ffffff', '#009999']], [/regal|profilo/, ['#d4111b', '#ffffff']],
  [/lc wa[iı]k[iı]k[iı]/, ['#0a5cab', '#ffffff']], [/defacto/, ['#111111', '#ffffff']], [/koton/, ['#ffffff', '#111111']], [/\bflo\b/, ['#ff6a13', '#ffffff']], [/colin/, ['#111111', '#ffffff']], [/mavi\b/, ['#ffffff', '#0a3a7a']], [/penti/, ['#111111', '#ffffff']], [/deichmann/, ['#00825a', '#ffffff']], [/gratis/, ['#6b1f7c', '#ffffff']], [/watsons/, ['#00a19a', '#ffffff']], [/english home/, ['#1f3a5f', '#ffffff'], serif], [/madame coco/, ['#ffffff', '#1a1a1a'], serif],
  [/burger king/, ['#f5ebdc', '#d62300']], [/domino/, ['#0b648f', '#ffffff', '#e31837']], [/popeyes/, ['#ff7d00', '#ffffff']], [/starbucks/, ['#00704a', '#ffffff']], [/komagene/, ['#d4111b', '#ffffff']], [/bay d[öo]ner/, ['#c8141c', '#ffffff']], [/simit saray/, ['#7a1a14', '#ffd77a'], serif], [/d ?& ?r\b/, ['#e4002b', '#ffffff']],
  [/aras kargo/, ['#0b4ea2', '#ffffff', '#ffd400']], [/yurti[çc]i kargo/, ['#00549f', '#ffffff', '#ff7a00']], [/mng kargo|dhl/, ['#ffcc00', '#d4111b']], [/s[üu]rat kargo/, ['#0b3b8c', '#ffffff']], [/sendeo/, ['#e4007c', '#ffffff']],
  [/petrol ofisi/, ['#d4111b', '#ffffff']], [/opet/, ['#0055a5', '#ffffff']], [/shell/, ['#ffd500', '#dd1d21']], [/\bbp\b/, ['#009a3d', '#ffe600']], [/bellona/, ['#d4111b', '#ffffff']], [/istikbal/, ['#1b3f94', '#ffffff']], [/do[ğg]ta[şs]/, ['#1a1a1a', '#ffffff']], [/i[̇]?ddaa|nesine/, ['#0e7a4b', '#ffd21f']],
];
const lumOf = (h: string) => { const c = hex(h); return c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; };
const lower = (s: string) => s.toLocaleLowerCase('tr-TR');

/** Vitrinin ardındaki oda: önce addan (veride türü yanlış olabilir), sonra türden. Çekiliş kullanmaz; kapı sırası bozulmaz. */
const BY_NAME: [RegExp, LayerName][] = [
  [/k[ıi]raathane|kahvehane|çay (evi|oca|bah)|çayevi/, 'S_TEA'], [/bobinaj|akü|lastik|kaporta|ekspertiz|rot balans|oto (cam|servis|tamir|elektrik|yıkama)/, 'S_WORK'], [/zabıta|noter|\bptt\b|kurs|dernek|parti|muhtar|sendika|büro/, 'S_OFFICE'],
  [/çanta|kundura|deri\b/, 'S_SHOES'], [/bal[ıi]k/, 'S_FISH'], [/baklava|börek|unlu mam|simit|dondurma|pasta/, 'S_BAKERY'], [/baharat|kuruyemi|aktar/, 'S_MARKET'], [/playstation|oyun merkezi/, 'S_OFFICE'], [/arçelik|vestel|beko|bosch|profilo|siemens|regal|altus/, 'S_APPL'], [/perde|halı|tekstil|çeyiz/, 'S_FABRIC'], [/turkcell|vodafone|telekom|iletişim/, 'S_PHONE'],
];
const BY_CAT: Record<string, readonly LayerName[]> = {
  eczane: ['S_PHARM'], banka: ['S_OFFICE'], kuyumcu: ['S_JEWEL'], optik: ['S_OPTIC'], kofte: ['S_FOOD', 'S_FOOD2'], doner: ['S_FOOD2'], cigkofte: ['S_FOOD'], kokorec: ['S_FOOD2', 'S_FOOD'], pide: ['S_FOOD', 'S_FOOD2'], pizza: ['S_FOOD'], burger: ['S_FOOD'], balikci: ['S_FISH'], lokanta: ['S_FOOD2', 'S_FOOD'], bufe: ['S_MARKET'],
  firin: ['S_BAKERY'], pastane: ['S_BAKERY'], kuruyemis: ['S_MARKET'], aktar: ['S_MARKET'], kasap: ['S_MEAT'], manav: ['S_GREENS'], pazar: ['S_GREENS'], cayevi: ['S_TEA'], kafe: ['S_CAFE', 'S_CAFE2'], bar: ['S_CAFE'], telefon: ['S_PHONE'], gelinlik: ['S_CLOTHES2'], ayakkabi: ['S_SHOES'], cocuk: ['S_CLOTHES2'], giyim: ['S_CLOTHES', 'S_CLOTHES2'], tuhafiye: ['S_FABRIC'], perde: ['S_FABRIC'], hali: ['S_FABRIC'], zuccaciye: ['S_GENERIC'],
  mobilya: ['S_FURN'], beyazesya: ['S_APPL'], bilgisayar: ['S_PHONE'], elektronik: ['S_APPL', 'S_PHONE'], elektrik: ['S_HARD'], kirtasiye: ['S_BOOKS'], foto: ['S_OFFICE'], matbaa: ['S_OFFICE'], oto: ['S_HARD', 'S_WORK'], akaryakit: ['S_MARKET2'], tarim: ['S_HARD'], hirdavat: ['S_HARD'], av: ['S_HARD'], emlak: ['S_ESTATE'], sigorta: ['S_OFFICE'], turizm: ['S_ESTATE', 'S_OFFICE'], market: ['S_MARKET', 'S_MARKET2'], terzi: ['S_CLOTHES'],
  kuafor: ['S_BARBER'], guzellik: ['S_BARBER'], cicekci: ['S_FLOWER'], petshop: ['S_GENERIC'], veteriner: ['S_PHARM'], spor: ['S_OFFICE'], internetkafe: ['S_OFFICE'], isitme: ['S_OFFICE'], otel: ['S_OFFICE'], ganyan: ['S_TEA'], yapi: ['S_OFFICE'], kargo: ['S_OFFICE'], ofis: ['S_OFFICE'], muzik: ['S_BOOKS'], magaza: ['S_GENERIC'], diger: ['S_GENERIC'],
};
const SALE = new Set(['giyim', 'cocuk', 'ayakkabi', 'gelinlik', 'mobilya', 'beyazesya', 'elektronik', 'perde', 'hali', 'zuccaciye', 'tuhafiye', 'telefon', 'optik', 'magaza']);
export function roomOf(p: { name: string; cat: string }): LayerName {
  const low = lower(p.name), n = BY_NAME.find(([re]) => re.test(low)); if (n) return n[1]; const list = BY_CAT[p.cat] ?? BY_CAT.magaza!; return list[strHash(p.name) % list.length]!;
}
export function catOf(p: Place): Cat { return CATS[p.cat] ?? CATS.magaza!; }
export type PlaceX = Place & { sign?: { bg?: string; fg?: string } };
export function signFor(p: PlaceX, r: Rng): SignSpec {
  const cat = catOf(p), low = lower(p.name), brand = brandOf(low, p.brand && p.cat !== 'cayevi' ? lower(p.brand) : '');
  const br = BRANDS.find(([re]) => re.test(low) || (p.brand !== undefined && re.test(lower(p.brand)))) ?? (brand ? ([brand.re, [...brand.v[0]!]] as [RegExp, Pal]) : undefined);
  const pal = br ? br[1] : r.pick(cat.pal);
  const font = br ? (br[2] ?? (r.chance(0.5) ? kalin : kalin)) : r.pick(cat.fonts);
  let text = p.name.trim();
  if (font !== elyazi && !(br && /^[A-ZÇĞİÖŞÜ][a-z]/.test(text) && r.chance(0.35)) && r.next() < (cat.upper ?? 0.88)) text = upperTr(text);
  if (p.cat === 'eczane' && !/eczane/i.test(low)) text += font === elyazi ? ' Eczanesi' : ' ECZANESİ';
  // Alt satır yalnız adda geçmeyen türü yazar; telefon gibi uydurma bilgi konmaz
  let sub: string | undefined;
  if (!br && cat.sub && r.chance(0.62)) { const s = r.pick(cat.sub), key = lower(s).split(/[ -]/)[0]!; if (!low.includes(key.slice(0, 5)) && !BY_NAME.some(([re]) => re.test(low))) sub = s; } // adı başka iş söylüyorsa türün alt yazısı çelişir
  const style = br ? 'light' : r.next() < 0.34 ? 'panel' : r.next() < 0.3 ? 'light' : 'letters';
  const aw = cat.aw === undefined && !br && r.chance(0.22) ? r.pick<RGB>([[52, 98, 62], [112, 72, 48], [222, 208, 176], [150, 34, 32]]) : cat.aw && r.chance(br ? 0 : 0.62) ? hex(r.pick(cat.aw)) : undefined;
  const gd = GOODS[p.cat], own = !!p.sign?.bg;
  if (p.cat === 'eczane') { // kabartma kırmızı ECZANE, altında küçük siyah ad
    return { text: 'ECZANE', sub: upperTr(/eczane/i.test(low) ? p.name : p.name + ' Eczanesi'), bg: [250, 250, 250], fg: [212, 17, 27], fg2: [24, 24, 26], font: r.pick([kalin, duz]), style: 'letters', inside: 'S_PHARM', frame: r.pick<RGB>([[228, 230, 230], [60, 62, 66]]), blade: 'eczane', pier: false };
  }
  const spec: SignSpec = {
    pier: r.chance(br ? 0.25 : 0.55), goods: gd && r.chance(gd[1]) ? gd[0] : undefined,
    text, sub, posters: SALE.has(p.cat), bg: hex(p.sign?.bg ?? pal[0]), fg: hex(p.sign?.fg ?? (own ? (lumOf(p.sign!.bg!) > 140 ? '#1a1a1a' : '#ffffff') : pal[1])), accent: pal[2] && !own ? hex(pal[2]) : undefined, font, style, inside: roomOf(p),
    awning: aw, stripes: aw ? r.chance(0.4) : undefined,
    frame: r.pick<RGB>([[52, 55, 58], [228, 230, 230], [148, 150, 150], [96, 62, 38], [30, 30, 32]]),
    blade: r.next() < (cat.blade ?? 0.18) ? 'yazi' : null,
  };
  if (brand) { const [bg, fg] = brandColours(brand, p.sign?.bg); Object.assign(spec, { brand, bg, fg, sub: dealer(brand, p.name), accent: undefined, awning: undefined, pier: false, style: 'light', font: brand.font ?? kalin, blade: spec.blade ?? (brand.badge && p.cat !== 'market' ? 'yazi' : null) }); }
  return spec;
}
