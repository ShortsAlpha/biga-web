// İşyerleri: Overture + OSM; ad temizliği, tür, marka, adresle konum düzeltme, yineleme birleştirme.
import { kaldirilan } from '../lib/kaldirilan.mjs';
import { toX, toZ, r1, inBox, inPlay, BOUNDS, Grid, bbox, segDist, zoneAt } from '../lib/geo.mjs';
import { cleanName, fold, learn, brandOf, isBank, parseAddr, streetKey, lev } from '../lib/text.mjs';

// Tür: önce ad, sonra Overture sınıfı. Sıra önemlidir.
const BY_NAME = [
  ['eczane', /eczane/], ['banka', /\bbank(asi)?\b|bankasi/], ['pazar', /balik pazari|kapali pazar/],
  ['bufe', /ekmek arasi/], ['kuyumcu', /kuyumcu|\baltin$|altinbas|atasay|\bgumus|diamond|pirlanta/], ['optik', /\boptik\b/], ['petshop', /pet ?shop|akvaryum|\bpigas\b/], ['veteriner', /veteriner/],
  ['cicekci', /cicek(ci|ev|$| ev| duk)/], ['kuafor', /kuafor|berber|\bsac\b|hair|barber|\bsalon (onur|istanbul)/], ['guzellik', /guzellik|beauty|estetik|kozmetik|parfum|masaj|\bspa\b|zayiflama|tattoo|nail/],
  ['cigkofte', /cig ?kofte/], ['doner', /doner|kebap|kebab|durum|tantuni|iskender/], ['kokorec', /kokorec|midye/], ['kofte', /kofte|izgara|mangal|kasapoglu/], ['pide', /pide|lahmacun/], ['pizza', /pizza/], ['burger', /burger/],
  ['balikci', /balik/], ['firin', /firin|ekmek|simit|borek|\bpisi\b|yufka/], ['pastane', /pasta(ne|\b)|baklava|dondurma|tatli|helva|sekerleme|lokum|waffle|koza/], ['kuruyemis', /kuruyemis/],
  ['kasap', /kasap|\bet\b(?! lokanta)|et market|sarkuteri|sut urun/], ['manav', /manav|sebze|meyve/], ['cayevi', /cay (evi|ocagi|bahce)|caybahce|kiraathane|lokal|kahvehane/],
  ['kafe', /cafe|kafe|coffee|kahve|caffe|vitamin/], ['lokanta', /lokanta|restoran|restaurant|corba|yemek|sofra|meyhane|\byeri$/], ['bufe', /bufe|tost|fast ?food|ekmek arasi|tekel/], ['bar', /\bbar\b|\bpub\b/],
  ['telefon', /iletisim|\bgsm\b|telekom|cep telefon|apple teknik/], ['gelinlik', /gelin|haute couture|modaevi|moda evi/], ['ayakkabi', /ayakkabi|kundura/], ['cocuk', /\bkids\b|bebe|cocuk giyim|oyuncak|baby shop/],
  ['tuhafiye', /tuhafiye|ceyiz|manifatura/], ['perde', /perde|\btul\b/], ['hali', /\bhali\b|merinos/], ['giyim', /giyim|butik|konfeksiyon|moda\b|esarp|tekstil|outlet|jean/], ['zuccaciye', /zuccaciye|hediyelik|bijuteri|aksesuar|canta/],
  ['mobilya', /mobilya|furniture|yatak|dekorasyon|\bhome\b/], ['beyazesya', /beyaz esya|bobinaj|elektrikli ev|kombi|soba/], ['bilgisayar', /bilgisayar|bilisim|teknoloji|laptop/], ['elektronik', /elektronik|guvenlik/], ['elektrik', /elektrik|enerji|solar/],
  ['kirtasiye', /kirtasiye|kitap|kitabevi/], ['foto', /\bfoto/], ['matbaa', /matbaa|reklam|copy|ofset|tabela/], ['muzik', /muzik|dvd/], ['kargo', /kargo/], ['oto', /\boto\b|otomotiv|lastik|motor|rent a|kiralama|akaryakit/],
  ['tarim', /tarim|yem\b|gubre|ziraat|zirai|tohum/], ['hirdavat', /hirdavat|tesisat|ferforje|boya|yapi market|cilingir|anahtar|branda|ambalaj/], ['av', /\bav\b|avcilik|kamp/],
  ['emlak', /emlak|gayrimenkul|arsa ofisi|realty/], ['sigorta', /sigorta/], ['turizm', /turizm|tur\b|travel|umre|seyahat/], ['market', /market|gida|bakkal|supermarket|shop$/], ['terzi', /terzi|kuru temizleme|sistem elbise/],
  ['spor', /fitness|spor salonu|pilates|\bgym\b/], ['internetkafe', /internet|playstation|pestasyon|oyun/], ['isitme', /isitme/], ['otel', /otel|hotel|pansiyon/], ['ganyan', /ganyan|iddaa/], ['yapi', /insaat|yapi\b|muhendislik/]];
const BY_TAX = { bakery: 'firin', bagel_shop: 'firin', restaurant: 'lokanta', turkish_restaurant: 'lokanta', diner: 'lokanta', steakhouse: 'lokanta', soup_restaurant: 'lokanta', comfort_food_restaurant: 'lokanta', buffet_restaurant: 'bufe', fast_food_restaurant: 'bufe', sandwich_shop: 'bufe', breakfast_and_brunch_restaurant: 'kafe', doner_kebab_restaurant: 'doner', pizza_restaurant: 'pizza', burger_restaurant: 'burger',
  cafe: 'kafe', cafeteria: 'kafe', coffee_shop: 'kafe', tea_room: 'cayevi', smoothie_juice_bar: 'kafe', ice_cream_shop: 'pastane', dessert_shop: 'pastane', candy_store: 'pastane', delicatessen: 'kasap', butcher_shop: 'kasap', produce_store: 'manav', fish_and_chips_restaurant: 'balikci', seafood_restaurant: 'balikci',
  grocery_store: 'market', convenience_store: 'market', supermarket: 'market', liquor_store: 'bufe', tobacco_shop: 'bufe', food_and_beverage_store: 'market', specialty_foods_store: 'kuruyemis', pharmacy: 'eczane', bank: 'banka', bank_or_credit_union: 'banka', credit_union: 'banka',
  clothing_store: 'giyim', womens_clothing_store: 'giyim', mens_clothing_store: 'giyim', childrens_clothing_store: 'cocuk', lingerie_store: 'giyim', fashion_boutique: 'giyim', fashion_and_apparel_store: 'giyim', fashion_accessories_store: 'zuccaciye', shoe_store: 'ayakkabi', jewelry_store: 'kuyumcu', eyewear_store: 'optik', bridal_shop: 'gelinlik', fabric_store: 'tuhafiye', sewing_and_alterations: 'terzi',
  mobile_phone_store: 'telefon', telecommunications_company: 'telefon', electronics_store: 'elektronik', appliance_store: 'beyazesya', appliance_repair_service: 'beyazesya', furniture_store: 'mobilya', mattress_store: 'mobilya', home_goods_store: 'zuccaciye', linen_store: 'perde', carpet_store: 'hali', hardware_store: 'hirdavat', home_improvement_store: 'hirdavat', building_supply_store: 'hirdavat', key_and_locksmith: 'hirdavat',
  bookstore: 'kirtasiye', comic_books_store: 'kirtasiye', educational_supply_store: 'kirtasiye', toy_store: 'cocuk', souvenir_store: 'zuccaciye', flowers_and_gifts_store: 'cicekci', beauty_supply_store: 'guzellik', beauty_salon: 'guzellik', spa: 'guzellik', nail_salon: 'guzellik', hair_salon: 'kuafor', barber: 'kuafor', tattoo_and_piercing: 'guzellik',
  camera_and_photography_store: 'foto', event_photography_service: 'foto', printing_service: 'matbaa', advertising_agency: 'matbaa', pet_store: 'petshop', veterinarian: 'veteriner', real_estate_agent: 'emlak', real_estate_service: 'emlak', insurance_agency: 'sigorta', travel_service: 'turizm', tour_operator: 'turizm', sporting_goods_store: 'av', outdoor_store: 'av', hunting_and_fishing_store: 'av', bike_store: 'oto',
  auto_parts_store: 'oto', tire_dealer_and_repair: 'oto', auto_detailing: 'oto', automotive_repair: 'oto', automotive_service: 'oto', auto_dealer: 'oto', motorcycle_dealer: 'oto', car_rental_service: 'oto', gas_station: 'akaryakit', dry_cleaning: 'terzi', shipping_center: 'kargo', post_office: 'kargo', gym: 'spor', fitness_studio: 'spor', arcade: 'internetkafe', betting_center: 'ganyan', bar: 'bar', pub: 'bar', beer_garden: 'bar',
  hotel: 'otel', lodging: 'otel', department_store: 'magaza', shopping_mall: 'magaza', shopping: 'magaza', outlet_store: 'magaza', second_hand_store: 'magaza', agricultural_service: 'tarim', agricultural_cooperative: 'tarim', health_food_store: 'market', music_and_dvd_store: 'muzik', arts_crafts_and_hobby_store: 'tuhafiye', building_or_construction_service: 'yapi', it_service_and_computer_repair: 'bilgisayar', information_technology_company: 'bilgisayar', packing_supply_store: 'hirdavat', solar_installation: 'elektrik', electrician: 'elektrik', newspaper_and_magazines_store: 'bufe' };

const NOT = /\batm\b|\bcami(i|si|sii)?\b|cami serifi|\bpark(i)?$|\bparki\b|meydani|okulu|ilkokul|ortaokul|lisesi|anaokul|ogretim kursu|dershane|kolej|universite|\bmyo\b|mahalle|\bkoyu\b|\bkoy\b|\bmevki|caddesi$|sokagi$|\bcd$|\bsok$|\bsk$|\byolu$|apartman|\bapt?\b|sitesi$|konutlari|villalari|evleri$|konagi|muze|kultur (evi|merkezi)|hastane(si)?$|saglik (merkez|ocagi)|sagligi merkez|\btsm\b|mudurlu|baskanlig|ilce teskilat|partisi|dernegi|kulubu|sendika|temsilcilig|oda(si|lar)\b|kooperatif|birligi|vakfi|\badvak\b|ulku ocak|kaymakam(lig|lik)|belediyesi|hukumet|adliye|muftulug|jandarma|\bus komutan|komutanlig|emniyet|karakol|itfaiye|yurdu|pansiyonu$|ogretmen ?evi|huzur evi|stad|halisaha|hali saha|duragi|otogar|terminal|garaji|otopark|avukat|hukuk|\bav\. |smmm|musavir|muhasebe|diyetisyen|psikolog|psiko|terapi|fizyo|\bdr\b|\bdt\b|dis hekimi|poliklini|klini(k|gi)|rezonans|osgb|yemek salonu acil|mimarlik|harita|denetim|cekici|kurtar|vinc|hafriyat|\bmezb|fabrika|sanayi|yikama fab|hali yikama|koltuk yikama|cati tamir|izolasyon|temizlik|organizasyon|dugun|ajans|gazete|\btv\b|radyo|\bfm\b|carsisi?$|is merkezi|is hani|ticaret merkezi|\bbtm\b|pazar yeri$|kapali pazar|festival|piknik|kamp|gol(u)?$|tepesi$|nehir|\bcayi$|dere kenar|mesire|termal|kaplica|muhtarl|telefon kulube|kopru ustu|barlar sok|kafeler sok|ciftlig|yarisi|dizayn studio|kutuphane|nakliy|servisi$|fotografci .*biga$/;
const DROP_TAX = new Set('atm park public_plaza muslim_place_of_worship historic_site high_school elementary_school preschool middle_school school college_university private_school education government_office community_and_government courthouse political_party_office political_organization social_or_community_service non_governmental_association civic_organization hospital doctors_office dental_clinic psychology psychotherapy physical_therapy nutrition_service attorney_or_law_firm accountant museum library military_site bus_station taxi_service parking campground rv_park soccer_field sport_league lake mountain canal hot_springs nature_reserve wildlife_sanctuary hiking_trail amusement_park architectural_designer interior_design engineering_service manufacturer contractor roofing towing_service emergency_roadside_service media_news_company media_agency medical_service_organization health_care surgery outpatient_care_facility naturopathic_medicine home_inspector home_cleaning carpet_cleaning wedding_planning party_and_event_planning publisher language_school tutoring_service educational_service medical_school professional_service corporate_or_business_office industrial_company retirement_home boat_service b2b_business_management_service community_center cultural_center auditorium arts_and_entertainment home_developer financial_service transportation_location travel_and_transportation music_venue dance_club town_hall farm personal_service storage_facility'.split(' '));

const BRAND_CAT = { Gratis: 'guzellik', 'Arçelik': 'beyazesya', Beko: 'beyazesya', Vestel: 'beyazesya', Bosch: 'beyazesya', Siemens: 'beyazesya', 'Altınbaş': 'kuyumcu', A101: 'market', 'BİM': 'market', 'ŞOK': 'market', Shell: 'akaryakit', Opet: 'akaryakit', BP: 'akaryakit', TP: 'akaryakit', 'Petrol Ofisi': 'akaryakit' };
export function categorize(name, tax, brand) {
  const f = fold(name);
  if (brand && isBank(brand)) return 'banka'; if (BRAND_CAT[brand]) return BRAND_CAT[brand];
  for (const [c, re] of BY_NAME) if (re.test(f)) return c;
  return BY_TAX[tax] || null;
}
const SUFFIX = /\b(biga|merkez|subesi|sube|magazasi|magaza|market|cafe|kafe|restaurant|restoran|salonu|erkek|cd|cad|ve|the|canakkale)\b/g;
export const keyOf = n => fold(n).replace(SUFFIX, '').replace(/\s+/g, '') || fold(n).replace(/\s+/g, '');

export function loadPlaces(raw, roads, over) {
  learn([...raw.ovP.map(f => f.properties.names?.primary || ''), ...[...raw.nodes.values()].map(n => n.t?.name || '').filter(Boolean)]);
  const stat = { ham: raw.ovP.length }, bump = k => { stat[k] = (stat[k] || 0) + 1; };
  const stack = new Map(); for (const f of raw.ovP) { const k = f.geometry.coordinates.map(v => v.toFixed(5)).join(); stack.set(k, (stack.get(k) || 0) + 1); }
  // konumu güvenilir adres noktaları: sokak -> [no, x, z]
  const addr = new Map(), all = [];
  for (const f of raw.ovP) {
    const [lon, lat] = f.geometry.coordinates, x = toX(lon), z = toZ(lat); if (!inBox(x, z, BOUNDS)) continue;
    const a = parseAddr(f.properties.addresses?.[0]?.freeform), piled = stack.get([lon, lat].map(v => v.toFixed(5)).join()) >= 4; if (a) a.key = over.streetAlias[a.key] || a.key;
    const e = { f, x, z, a, piled, raw: f.properties.names?.primary || '', conf: f.properties.confidence ?? .5, tax: f.properties.taxonomy?.primary }; all.push(e);
    if (a && !piled) { let q = addr.get(a.key); if (!q) addr.set(a.key, q = []); q.push([a.no, x, z]); }
  }
  const med = v => v.sort((a, b) => a - b)[v.length >> 1];
  const guess = a => { // aynı sokakta yakın kapı numaralarının ortancası
    if (!a || a.no == null) return null; const q = (addr.get(a.key) || []).filter(p => p[0] != null).map(p => [Math.abs(p[0] - a.no) + ((p[0] - a.no) % 2 ? 3 : 0), p[1], p[2]]).filter(p => p[0] <= 8).sort((m, n) => m[0] - n[0]).slice(0, 5);
    return q.length >= 2 ? [med(q.map(p => p[1])), med(q.map(p => p[2])), q.length] : null;
  };
  const list = [], marks = [];
  const add = (name, x, z, conf, tax, a, src) => {
    const brand = brandOf(name) , nm = brand && (isBank(brand) || /^(A101|BİM|ŞOK|Migros|CarrefourSA|Vodafone|Turkcell|Türk Telekom|PTT|Aras Kargo|Yurtiçi Kargo|Sendeo|LC Waikiki|DeFacto|Domino's|Komagene|Gratis)$/.test(brand)) ? brand : name;
    list.push({ name: nm, cat: categorize(nm, tax, brand), x, z, conf, brand, a, src, key: keyOf(nm) });
  };
  /** Elle çıkarılanlar (overrides.dropPlaces); `yerli`: yalnız yeri yazılı kurallar. */
  const dropped = (f, x, z, yerli) => over.dropPlaces.some(r => (r.ad ? Math.hypot(r.x - x, r.z - z) < r.r : !yerli) && new RegExp(r.ad ?? r).test(f));
  for (const e of all) {
    let { x, z, conf } = e; let rawName = e.raw; const f0 = fold(rawName); if (!f0) continue;
    // AllThePlaces kayıtlarında ad şube/mahalle adıdır, gerçek ad markadadır
    if (e.f.properties.sources?.some(s => s.dataset === 'AllThePlaces') && e.f.properties.brand?.names?.primary) rawName = e.f.properties.brand.names.primary;
    if (e.tax === 'bank_or_credit_union' && isBank(brandOf(rawName))) rawName = brandOf(rawName);
    if (over.renames[f0]) rawName = over.renames[f0]; const cikan = kaldirilan(over.kaldirilan, rawName, x, z) ?? kaldirilan(over.kaldirilan, e.raw, x, z); if (cikan) { rawName = cikan.yerine; bump('kaldirilan'); }
    const f = rawName === e.raw ? f0 : fold(rawName), brand = brandOf(rawName), name = cikan?.yerine || over.renames[f0] || cleanName(rawName), nf = fold(name);
    if (dropped(f0, x, z)) { bump('elle'); continue; }
    if (/\batm\b/.test(f) || e.tax === 'atm' || (brand && /sube/.test(f) && !isBank(brand))) { bump('atm'); continue; }
    if (nf.length < 3 || !/\p{L}/u.test(name)) { bump('adsiz'); continue; }
    if (NOT.test(f) || NOT.test(nf)) { bump('dukkan-degil'); continue; }
    const byName = BY_NAME.some(([, re]) => re.test(nf));
    if (!brand && DROP_TAX.has(e.tax) && !byName) { bump('dukkan-degil'); continue; }
    if (!brand && !byName && !BY_TAX[e.tax]) { bump('turu-belirsiz'); continue; }
    if (conf < .3) { bump('guven-dusuk'); continue; }
    const g = guess(e.a);
    if (e.piled) { if (!g) { bump('yeri-belirsiz'); continue; } x = g[0]; z = g[1]; conf *= .8; bump('adresle-tasindi'); }
    else if (g && g[2] >= 3 && Math.hypot(g[0] - x, g[1] - z) > 90) { x = g[0]; z = g[1]; conf *= .85; bump('adresle-tasindi'); }
    if (/\bkat\s*:?\s*[2-9]|[2-9]\s*\.?\s*kat\b/i.test(e.f.properties.addresses?.[0]?.freeform || '') || /^(emlak|sigorta|yapi|turizm)$/.test(categorize(name, e.tax, brand))) conf *= .6;
    add(name, x, z, conf, e.tax, e.a, 'ov');
  }
  // OSM işyerleri konumca daha güvenilir
  for (const n of raw.nodes.values()) {
    const t = n.t; if (!t || !inBox(n.x, n.z, BOUNDS) || !(t.shop || /^(pharmacy|restaurant|cafe|fast_food|bank|fuel)$/.test(t.amenity) || t.tourism === 'hotel')) continue;
    const nm = t.name || t.brand || (t.amenity === 'fuel' && t.operator && t.operator !== 'hasanaga' ? t.operator : ''); if (!nm) continue;
    const a = t['addr:street'] ? parseAddr(t['addr:street'] + ' ' + (t['addr:housenumber'] || '')) : null; add(cleanName(nm), n.x, n.z, 1.2, { pharmacy: 'pharmacy', hotel: 'hotel', fuel: 'gas_station', restaurant: 'restaurant', cafe: 'cafe' }[t.amenity || t.tourism] || 'supermarket', a, 'osm');
  }
  // her kaynak, taşındıktan sonraki yeriyle: OSM kayıtları ve adresle taşınanlar da çıkarma listelerine uyar
  for (let i = list.length - 1; i >= 0; i--) if (dropped(fold(list[i].name), list[i].x, list[i].z, list[i].src !== 'osm')) { list.splice(i, 1); bump('elle'); }
  for (const p of list) { const k = kaldirilan(over.kaldirilan, p.name, p.x, p.z); if (k) { p.name = k.yerine; p.key = keyOf(k.yerine); } }
  for (const o of over.addPlaces || []) list.push({ ...o, conf: 1.3, src: 'elle', key: keyOf(o.name) });
  { const n = list.length; for (let i = n - 1; i >= 0; i--) if (!inPlay(list[i].x, list[i].z)) { list.splice(i, 1); bump('oyun-disi'); } }
  // yinelenenleri birleştir (yazım farkı, büyük/küçük harf, OSM/Overture)
  list.sort((a, b) => b.conf - a.conf); const g = new Grid(60), out = [];
  for (const p of list) {
    let twin = null;
    for (const o of g.at(p.x, p.z, !p.brand && p.key.length > 6 ? 700 : 130)) {
      const d = Math.hypot(o.x - p.x, o.z - p.z); const same = o.key === p.key; if (!p.brand && same && p.key.length > 6 && d < 700) { twin = o; break; } if (d > 130) continue; const sh = Math.min(o.key.length, p.key.length);
      const near = sh >= 5 && (lev(o.key, p.key) <= Math.max(1, sh * .17) || (sh >= 6 && (o.key.startsWith(p.key) || p.key.startsWith(o.key))));
      if (p.brand && o.brand === p.brand ? d < (isBank(p.brand) ? 130 : 45) && (same || !(p.a?.no && o.a?.no && p.a.key !== o.a.key)) : (same && d < 130) || (near && d < 60 && (o.cat === p.cat || sh >= 8))) { twin = o; break; }
    }
    if (twin) { bump('yinelenen'); if (!twin.a && p.a) twin.a = p.a; twin.brand ||= p.brand; continue; }
    out.push(p); g.add([p.x, p.z, p.x, p.z], p);
  }
  stat.dukkan = out.length;
  return { places: out, stat, addr, all };
}

// Adsız sokaklara, üzerindeki işyeri adreslerinden ad çıkarır
export function inferNames(roads, addr, nameOf) {
  const g = new Grid(30), known = new Set(roads.filter(r => r.name).map(r => streetKey(r.name)));
  roads.forEach((r, i) => { if (/^(footway|steps|path|cycleway|track|trunk|trunk_link)$/.test(r.cls)) return; for (let k = 2; k < r.p.length; k += 2) g.add(bbox(r.p.slice(k - 2, k + 2), 2), [r, r.p.slice(k - 2, k + 2)]); });
  const votes = new Map();
  for (const [key, pts] of addr) for (const [, x, z] of pts) {
    let best = null; for (const [r, s] of g.at(x, z, 28)) { const d = segDist(x, z, ...s)[0]; if (d < 28 && (!best || d < best[0])) best = [d, r]; }
    if (best) { let v = votes.get(best[1]); if (!v) votes.set(best[1], v = { n: 0, m: new Map() }); v.n++; v.m.set(key, (v.m.get(key) || 0) + 1); }
  }
  const got = [];
  for (const [r, v] of votes) {
    if (r.name) continue; const [key, n] = [...v.m].sort((a, b) => b[1] - a[1])[0]; if (n < 3 || n / v.n < .5) continue; const nm = nameOf(key); if (!nm) continue;
    r.name = nm; got.push([r.id, nm, n, v.n]);
  }
  return { got, known };
}
