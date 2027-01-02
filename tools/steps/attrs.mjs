// Bina tür, kat, yükseklik, cephe (sokağa bakan kenar) ve dükkân bölmeleri.
import { fillAt, area, bbox, centroid, clamp, Grid, inPoly, inPlay, rnd, segDist, segHit, zoneAt, polyDist, r1, toX, toZ } from '../lib/geo.mjs';
import { RANK } from './roads.mjs'; import { categorize, keyOf } from './places.mjs';
import { fold, streetKey, brandOf, lev } from '../lib/text.mjs';

export function kinds(blds, areas, raw) {
  const ind = areas.filter(a => a.kind === 'industrial');
  const school = raw.ways.filter(w => /^(school|kindergarten|college|university)$/.test(w.tags?.amenity) && !w.tags.building).map(w => raw.ring(w));
  for (const b of blds) {
    const t = b.t, A = b.A = Math.abs(area(b.p)), c = b.c = centroid(b.p); b.zone = zoneAt(...c); b.out = !inPlay(...c);
    if (t.name) b.name = t.name.replace(/^Biga Belediyesi\s+/, '').replace(/Merkezİ$/, 'Merkezi');
    b.kind = t.building === 'mosque' || t.amenity === 'place_of_worship' ? 'mosque' : /^(school|kindergarten)$/.test(t.building) || /^(school|kindergarten)$/.test(t.amenity) || (A > 120 && school.some(p => inPoly(...c, p))) ? 'school'
      : /^(hospital|fire_station|dormitory|office)$/.test(t.building) || t.office === 'government' || /^(hospital|clinic|police|bus_station|community_centre|marketplace|parking)$/.test(t.amenity) || t.police || (t.leisure && t.leisure !== 'amusement_arcade') ? 'public'
      : /Terminal|Müdürlü|Poliklin/.test(b.name || '') && !t.shop ? 'public' : t.shop || t.building === 'commercial' ? 'shop' : t.building === 'apartments' ? 'apt'
      : (ind.some(a => inPoly(...c, a.p)) || t.building === 'industrial' || t.building === 'warehouse') && A > 45 ? 'industrial' : A < (b.zone === 'carsi' ? 12 : 30) || (b.src === 'ml' && A < 48 && b.cls !== 'red') ? 'shed'
      : A > (b.zone === 'dis' ? 480 : 900) && b.cls !== 'red' && b.zone !== 'carsi' ? 'industrial' : A < (b.zone === 'dis' ? 170 : b.zone === 'merkez' ? 105 : 60) ? 'house' : 'apt';
    b.roof = b.kind === 'mosque' ? 'dome' : b.cls === 'red' || b.cls === 'yeni' ? 'hip' : (b.kind === 'industrial' || b.kind === 'shed' || b.cls === 'blue' || (b.kind !== 'apt' && b.cls === 'white' && A > 350 && b.zone !== 'carsi')) ? 'metal' : 'flat';
    if (b.kind === 'mosque' && A < 45) { b.kind = 'shed'; b.roof = b.cls === 'red' ? 'hip' : 'metal'; }
  }
}

export function fronts(blds, roads, plazas) {
  const bg = new Grid(); for (const b of blds) bg.add(b.bb, b);
  const rg = new Grid(20); roads.forEach(r => { if (/^(trunk_link|track|path|cycleway)$/.test(r.cls) || r.bridge) return; for (let k = 2; k < r.p.length; k += 2) rg.add(bbox(r.p.slice(k - 2, k + 2)), [r, r.p[k - 2], r.p[k - 1], r.p[k], r.p[k + 1]]); });
  const blocked = (ax, az, bx, bz) => { for (const b of bg.near([Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)])) { const p = b.p; for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) if (segHit(ax, az, bx, bz, p[j], p[j + 1], p[i], p[i + 1])) return true; } return false; };
  for (const b of blds) {
    const p = b.p, n = p.length, max = { carsi: 11, merkez: 15, dis: 26 }[b.zone], L = []; let near = null; b.edges = {}; b.front = []; b.imp = 0; if (b.out) continue;
    for (let i = 0; i < n; i += 2) {
      const j = (i + 2) % n, dx = p[j] - p[i], dz = p[j + 1] - p[i + 1], l = Math.hypot(dx, dz); if (l < 1.8) continue;
      const nx = -dz / l, nz = dx / l, mx = (p[i] + p[j]) / 2 + nx * .25, mz = (p[i + 1] + p[j + 1]) / 2 + nz * .25; let best = null; // dış normal (-dz, dx)
      for (const [r, ax, az, bx, bz] of rg.at(mx, mz, max + 12)) {
        const [d, , qx, qz] = segDist(mx, mz, ax, az, bx, bz), gap = d - r.w / 2; if (!near || gap < near[0]) near = [gap, i / 2, r]; if (gap > (r.cls === 'primary' ? Math.max(max, 20) : max)) continue; // ana caddelerde kaldırım ve ön yol geniş
        const sl = Math.hypot(bx - ax, bz - az) || 1, par = Math.abs(((bx - ax) * dx + (bz - az) * dz) / sl / l), face = d < .5 ? 1 : ((qx - mx) * nx + (qz - mz) * nz) / d;
        if (face < .55 || (par < .55 && d > 6)) continue; const s = (RANK[r.cls] || 1) * 8 + (r.name ? 3 : 0) - gap * 1.4 + Math.min(l, 14) * .5 + par * 4; if (best && s <= best.s) continue;
        if (d > 1 && [-.3, 0, .3].filter(f => blocked(mx + dx * f, mz + dz * f, qx + dx * f * .7, qz + dz * f * .7)).length > 1) continue; best = { s, r, gap };
      }
      for (const a of plazas) { const d = Math.abs(polyDist(mx, mz, a.p)); if (d < 9 && inPoly(mx + nx * (d + 3), mz + nz * (d + 3), a.p)) { const s = 36 + Math.min(l, 14) * .5; if (!best || s > best.s) best = { s, r: { name: a.name, cls: 'plaza', w: 0 }, gap: d }; } }
      if (best) { L.push([best.s, i / 2]); b.edges[i / 2] = { len: l, road: best.r, a: [p[i], p[i + 1]], b: [p[j], p[j + 1]], n: [nx, nz], gap: best.gap }; }
    }
    L.sort((x, y) => y[0] - x[0]); b.front = L.map(e => e[1]); b.imp = L.length ? L[0][0] / 8 : 0;
    if (!b.front.length && near && near[0] < 60) b.front = [near[1]];
  }
}

export function floors(blds, style) {
  const g = new Grid(); for (const b of blds) g.add(b.bb, b);
  for (const b of blds) {
    const A = b.A, k = rnd(b.id + 'f') - .5; let f;
    if (b.zone === 'carsi') f = A < 30 ? 1.3 : A < 60 ? 2.3 : A < 110 ? 3 : A < 220 ? 3.7 : A < 500 ? 4.2 : 3.6; else if (b.zone === 'merkez') f = A < 60 ? 1.4 : A < 110 ? 2.3 : A < 220 ? 3.4 : A < 450 ? 4.1 : 4; else f = A < 70 ? 1.15 : A < 130 ? 1.8 : A < 220 ? 2.5 : A < 500 ? 3.4 : 3.6;
    if (b.zone !== 'dis' && b.imp > 5 && A > 45) f += .7; if (b.zone === 'dis' && b.imp > 5.5 && A > 130) f += .6;
    f += k * (b.zone === 'carsi' ? 1.6 : 1.3); if (b.cls !== 'red' && A > 110 && b.kind === 'apt') f += .4;
    if (b.zone !== 'dis' || A > 100) f += clamp((b.lean || 0) / 1.2, -1.6, 1.6) * .65 * Math.min(1, (b.conf || 0) * 1.5); b.ff = f;
  }
  for (let it = 0; it < 2; it++) { // bitişik komşular birbirine yaklaşır
    const nx = new Map();
    for (const b of blds) { let s = 0, w = 0; for (const o of g.near([b.bb[0] - 1, b.bb[1] - 1, b.bb[2] + 1, b.bb[3] + 1])) { if (o === b || o.bb[0] > b.bb[2] + 1 || o.bb[2] < b.bb[0] - 1 || o.bb[1] > b.bb[3] + 1 || o.bb[3] < b.bb[1] - 1 || o.kind === 'shed' || o.A < 30) continue; const q = Math.min(o.A, 200); s += o.ff * q; w += q; } nx.set(b, w && b.A > 30 ? b.ff * .62 + s / w * .38 : b.ff); }
    for (const [b, v] of nx) b.ff = v;
  }
  style?.(); // mahalle oranları: kat, renk, kaplama
  for (const b of blds) {
    const t = b.t, shop = b.shops?.length || b.kind === 'shop'; let f = Math.round(b.ff);
    f = b.kind === 'shed' ? 1 : b.kind === 'house' ? clamp(f, 1, 3) : b.kind === 'industrial' ? (b.A > 300 ? 1 : clamp(f, 1, 2)) : b.kind === 'mosque' ? 1 : b.kind === 'school' ? clamp(Math.round(2.6 + rnd(b.id) * 1.4), 2, 4) : b.kind === 'public' ? clamp(f, 2, 5) : clamp(b.fD || f, b.A < 40 || b.fD ? 1 : 2, b.A < 45 ? 3 : 7);
    if (b.kat) f = Math.max(f, Math.min(7, b.kat + 1)); if (+t['building:levels']) f = +t['building:levels']; if (b.fD) f = b.fD; if (b.fObs) f = b.fObs; if (b.upper) { b.upper = b.upper.filter(u => u.floor < f); if (!b.upper.length) delete b.upper; }
    b.f = f; b.h = b.kind === 'mosque' ? r1(clamp(5.5 + Math.sqrt(b.A) * .18, 6, 10)) : b.kind === 'industrial' ? r1(f === 1 ? 5.5 + rnd(b.id + 'h') * 2.5 : 7.5) : b.kind === 'shed' ? r1(2.4 + rnd(b.id + 'h') * .5) : r1((shop ? 3.7 : 3.1) + (f - 1) * 2.9 + (rnd(b.id + 'h') - .5) * .4);
    if (b.hD) b.h = b.hD; if (+t.height) b.h = +t.height;
    b.kaynakKat = b.o?.f || b.t.ekle?.f ? 'elle' : b.fObs ? 'gezi notu' : +t['building:levels'] ? 'OSM' : b.fD ? 'mahalle payı' : 'tahmin';
    const pal = b.kind === 'industrial' || b.kind === 'shed' ? ['#c9c7c0', '#b9bcbd', '#d6d1c4', '#aeb4b5', '#c4b8a4'] : b.kind === 'mosque' ? ['#e4ddcb', '#d9d0bb', '#e9e6dc'] : b.kind === 'school' || b.kind === 'public' ? ['#e6dcc2', '#dfe0da', '#e8cfa8', '#d8cbb8']
      : ['#ece5d6', '#e8dcc0', '#f0ead9', '#e9cfa9', '#e3d3b8', '#ead7c4', '#dfd9cd', '#e6c9a8', '#d9dcd6', '#f1e3c3', '#e0b99a', '#cfd8d3', '#ecd9b0', '#dcc7b4', '#e7e7e2', '#d7b594', '#c9d3da', '#e9d1cc'];
    b.wc = b.wcObs || b.wcD || pal[Math.floor(rnd(b.id + 'w') * pal.length)];
  }
}

const YON = { kuzey: [0, -1], guney: [0, 1], dogu: [1, 0], bati: [-1, 0], kuzeydogu: [.71, -.71], kuzeybati: [-.71, -.71], guneydogu: [.71, .71], guneybati: [-.71, .71] };
const OFFICE = /^(emlak|sigorta|yapi|turizm)$/, SIDE = { dogu: [1, 0], bati: [-1, 0], kuzey: [0, -1], guney: [0, 1] };
const RENK = { 'koyu yeşil': '#23513a', beyaz: '#f4f3ef', siyah: '#1b1b1d', gri: '#8b8d8f', 'koyu gri': '#3d4043', antrasit: '#2e3235', 'gümüş': '#c9ccd0', 'kırmızı': '#c8202b', 'koyu kırmızı': '#7d1420', bordo: '#6d1a28', turuncu: '#e9761b', 'sarı': '#f3c21b', hardal: '#c9982a', 'altın': '#c5a04a', krem: '#efe4c8', bej: '#dccdaa', kahverengi: '#4b2f20', 'yeşil': '#1f7a42', turkuaz: '#2ba7a8', mavi: '#1f62b8', 'açık mavi': '#8cc4e6', lacivert: '#17264f', mor: '#6a3593', pembe: '#e58db0', 'fuşya': '#d11a7a' };
const GENEL = {"kuyumcu": "KUYUMCU", "optik": "OPTİK", "kafe": "KAFE", "giyim": "GİYİM", "telefon": "İLETİŞİM", "perde": "PERDE", "cayevi": "KIRAATHANE", "magaza": "MAĞAZA", "eczane": "ECZANE", "hirdavat": "NALBUR", "elektrik": "ELEKTRİK", "zuccaciye": "ZÜCCACİYE", "pastane": "ŞEKERLEME", "firin": "FIRIN", "lokanta": "LOKANTA", "cigkofte": "ÇİĞ KÖFTE", "mobilya": "MOBİLYA", "pide": "PİDE SALONU", "yapi": "YAPI", "beyazesya": "BEYAZ EŞYA", "tarim": "TARIM MARKET", "ofis": "BÜRO", "oto": "OTO", "kuafor": "KUAFÖR", "bufe": "BÜFE", "market": "MARKET", "emlak": "EMLAK", "kasap": "KASAP", "manav": "MANAV", "hali": "HALI", "tuhafiye": "TUHAFİYE", "cicekci": "ÇİÇEKÇİ", "bar": "BAR", "ayakkabi": "AYAKKABI", "cocuk": "ÇOCUK GİYİM", "terzi": "TERZİ", "doner": "DÖNER", "isitme": "İŞİTME CİHAZLARI", "kokorec": "KOKOREÇ", "kofte": "KÖFTE", "guzellik": "GÜZELLİK SALONU", "elektronik": "ELEKTRONİK", "bilgisayar": "BİLGİSAYAR", "spor": "SPOR SALONU", "sigorta": "SİGORTA", "berber": "BERBER", "kuruyemis": "KURUYEMİŞ", "aktar": "AKTAR", "taksi": "TAKSİ", "otel": "OTEL", "kirtasiye": "KIRTASİYE", "foto": "FOTOĞRAF", "petshop": "PETSHOP", "akaryakit": "AKARYAKIT", "veteriner": "VETERİNER", "matbaa": "MATBAA", "turizm": "TURİZM", "kargo": "KARGO"};
export function parseShop(s) { // "Ad ~Verideki ad {tür} [zemin, yazı]"
  if (s && typeof s === 'object') return { ...s }; // cephe kaydından
  if (!s) return { empty: true }; const r = {}; s = s.replace(/\[([^\]]+)\]/, (_, c) => { const [b, f] = c.split(',').map(v => v.trim()); if (!RENK[b] || (f && !RENK[f])) throw new Error('bilinmeyen renk: ' + c); const L = parseInt(RENK[b].slice(1, 3), 16) * .3 + parseInt(RENK[b].slice(3, 5), 16) * .59 + parseInt(RENK[b].slice(5), 16) * .11; r.sign = { bg: RENK[b], fg: f ? RENK[f] : L > 150 ? '#1b1b1d' : '#f4f3ef' }; return ''; }).replace(/\{(\w+)\}/, (_, c) => { r.cat = c; return ''; });
  const [n, a] = s.split('~').map(v => v.trim()); if (n) r.name = n; if (a) r.alias = a; return r;
}
export function shops(blds, places, obs = {}) {
  const only = b => (b.o || b.t.ekle)?.only; // tek işletmenin bütün zemini (ör. banka)
  const eg = new Grid(20), key = r => r.name ? streetKey(r.name) : null, all = [];
  for (const b of blds) { if (b.out || b.open || b.kind === 'mosque' || (b.kind === 'school' && b.zone !== 'dis') || (b.kind === 'industrial' && b.zone === 'carsi' && fillAt(...b.c))) continue; for (const i of b.front) { const e = b.edges[i]; if (b.o?.bosKenar?.includes(i) || !e || e.len < (b.zone === 'carsi' ? 3 : 3.5)) continue; const o = { b, i, e, key: key(e.road), cap: Math.max(1, Math.floor(e.len / 3.42 + 1e-6)), narrow: e.len < 3.5, list: [] }; all.push(o); eg.add([Math.min(e.a[0], e.b[0]), Math.min(e.a[1], e.b[1]), Math.max(e.a[0], e.b[0]), Math.max(e.a[1], e.b[1])], o); } }
  // 1) sokakta görülenler (overrides.json observed) verinin önüne geçer
  const note = [], done = new Set(), sideOk = (o, sd) => !sd || -(o.e.n[0] * SIDE[sd][0] + o.e.n[1] * SIDE[sd][1]) > .45;
  const lockEdge = (b, key) => { // kenar: sıra numarası ya da yön (kuzey, dogu, guney, bati, kuzeydogu...); duvarın baktığı yön
    const n = b.p.length / 2, E = i => { const a = [b.p[i * 2], b.p[i * 2 + 1]], j = ((i + 1) % n) * 2, c = [b.p[j], b.p[j + 1]], dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz); return { len, a, b: c, n: [-dz / len, dx / len], road: b.edges[i]?.road || { cls: 'residential' }, gap: b.edges[i]?.gap ?? 5 }; };
    let i = /^\d+$/.test(key) ? +key : -1; if (i < 0) { const V = /^n-?[\d.]+_/.test(key) ? key.slice(1).split('_').map(Number) : YON[key]; if (!V) { note.push('bilinmeyen yön: ' + key); return null; } let best = -1; for (let k = 0; k < n; k++) { const e = E(k), s = (e.n[0] * V[0] + e.n[1] * V[1]) * 10 + Math.min(e.len, 20) * .5 + (b.front.includes(k) ? 3 : 0); if (e.n[0] * V[0] + e.n[1] * V[1] > .6 && s > best) { best = s; i = k; } } }
    if (i < 0 || i >= n) { note.push(`${b.id}: ${key} yönünde duvar yok`); return null; } if (!b.front.includes(i)) b.front.push(i); b.edges[i] ||= E(i); let o = all.find(o => o.b === b && o.i === i); if (!o) { const e = b.edges[i]; all.push(o = { b, i, e, key: key2(e.road), cap: Math.max(1, Math.floor(e.len / 3.42 + 1e-6)), list: [] }); } return o;
  };
  const key2 = r => r.name ? streetKey(r.name) : null;
  for (const [a, b] of Object.entries(obs.rename || {})) { const p = places.filter(p => p.name === a || fold(p.name) === fold(a)); if (!p.length) note.push('rename bulunamadı: ' + a); for (const q of p) { q.name = b; q.key = keyOf(b); } }
  for (const n of obs.closed || []) { const p = places.filter(p => fold(p.name) === fold(n)); if (!p.length) note.push('closed bulunamadı: ' + n); for (const q of p) q.closed = true; }
  const OBS = new Set((obs.streets || []).flatMap(S => S.stops.flatMap(q => q.binalar.flatMap(b => b.dukkan.map(parseShop).flatMap(i => [i.name, i.alias])))).filter(Boolean).map(keyOf));
  const find = (it, ok, dist) => { // verideki karşılığı: ad, sonra marka; belirtilmemişse aynı türden en yakın
    let best = null; const ks = [it.alias, it.name].filter(Boolean).map(keyOf), br = it.name && brandOf(it.name);
    places.forEach((p, j) => { if (done.has(j) || p.closed || p.icte || !ok(p, it)) return; let s = null; if (ks.length) { for (const k of ks) { if (p.key === k) s = 0; else if (k.length > 5 && p.key.length > 4 && (lev(p.key, k) <= Math.max(1, k.length * .17) || p.key.startsWith(k) || k.startsWith(p.key))) s = Math.min(s ?? 9, 15); } if (s == null && br && p.brand === br) s = 25; } else if (p.cat === it.cat && !OBS.has(p.key)) s = 0; if (s == null) return; const d = dist(p) + s; if (!best || d < best[0]) best = [d, j]; });
    return best ? best[1] : -1;
  };
  const fill = (it, x, z, st) => { // yer kaydını yazar, dizinini döndürür
    let i = it.pi ?? -1; if (i < 0) { const name = it.name || GENEL[it.cat] || 'DÜKKÂN'; places.push({ name, x, z, key: keyOf(name), a: st ? { key: st } : null }); i = places.length - 1; }
    const p = places[i], n = it.name; if (n) { p.name = n; p.brand = brandOf(n) || (brandOf(p.name) ?? undefined); p.cat = it.cat || categorize(n, null, p.brand) || p.cat || 'diger'; } else p.cat = it.cat; if (it.sign) p.sign = it.sign; Object.assign(p, { x, z, conf: 1, src: 'gozlem', key: keyOf(p.name), closed: false }); done.add(i); return i;
  };
  // bina kaydındaki dükkân sırası her şeyin önündedir: {"dogu": ["Ad [zemin, yazı]", null]} ; sıra sokaktan bakınca soldan sağa
  for (const b of blds) { const D = (b.o || b.t.ekle)?.dukkan; if (!D) continue; for (const [k, L] of Object.entries(Array.isArray(D) ? { [b.front[0] ?? 0]: D } : D)) { const o = lockEdge(b, k); if (!o) continue; o.obs = true; o.elle = true; if (L.length > Math.floor(o.e.len / 2.9)) note.push(`${b.id} ${k}: ${o.e.len.toFixed(1)} m duvara ${L.length} dükkân dar geliyor`); const pay = (b.o || b.t.ekle)?.pay?.[k], PT = pay?.reduce((s, v) => s + v, 0); if (pay && pay.length !== L.length) note.push(`${b.id} ${k}: pay sayısı dükkân sayısıyla aynı değil`); L.forEach((d, c) => { const t0 = pay ? pay.slice(0, c).reduce((s, v) => s + v, 0) / PT : 0, t1 = pay ? t0 + pay[c] / PT : 0, it = parseShop(d), t = pay ? (t0 + t1) / 2 : (c + .5) / L.length, x = o.e.a[0] + (o.e.b[0] - o.e.a[0]) * t, z = o.e.a[1] + (o.e.b[1] - o.e.a[1]) * t; if (!it.empty) { const i = find(it, p => Math.hypot(p.x - x, p.z - z) < 120, p => Math.hypot(p.x - x, p.z - z)); if (i >= 0) it.pi = i; } o.list.push({ k: it.empty ? -1 : fill(it, x, z, o.key), t, ...(pay ? { t0, t1 } : {}), g: { ust: [] } }); }); } }
  // cephe kaydında duran bir dükkân eski sokak notundan ikinci kez, yandaki binaya konmaz
  const KAYITTA = new Map(); for (const b of blds) for (const L of Object.values(b.o?.dukkan || {})) for (const r of [].concat(L)) { const d = typeof r === 'string' ? parseShop(r) : r; if (!d?.name || (!b.o.pay && typeof r !== 'string')) continue; const k = keyOf(d.name); KAYITTA.has(k) ? KAYITTA.get(k).push(b.c) : KAYITTA.set(k, [b.c]); }
  for (const P of obs.pins || []) {
    const it = parseShop(P.ad), c0 = P.lat != null ? [toX(P.lon), toZ(P.lat)] : P.x != null ? [P.x, P.z] : null; let o = P.building ? all.filter(o => o.b.id === P.building && (P.edge == null || o.i === P.edge)).sort((a, b) => a.b.front.indexOf(a.i) - b.b.front.indexOf(b.i))[0] : null;
    if (!o && c0) o = all.filter(q => (!P.street || q.key === streetKey(P.street)) && sideOk(q, P.side) && q.list.length < q.cap).map(q => [segDist(...c0, ...q.e.a, ...q.e.b)[0], q]).filter(q => q[0] < 40).sort((a, b) => a[0] - b[0])[0]?.[1];
    if (!o || o.list.length >= o.cap) { note.push('yer bulunamadı: ' + P.ad); continue; } const c = c0 || [(o.e.a[0] + o.e.b[0]) / 2, (o.e.a[1] + o.e.b[1]) / 2], i = find(it, p => Math.hypot(p.x - c[0], p.z - c[1]) < 80, p => Math.hypot(p.x - c[0], p.z - c[1])); if (i >= 0) it.pi = i; if (P.kat) o.b.fObs = P.kat; o.list.push({ k: fill(it, ...c, o.key), t: segDist(...c, ...o.e.a, ...o.e.b)[1] }); if (P.building) o.obs = true;
  }
  for (const S of obs.streets || []) {
    const k = streetKey(S.street), pos = S.axis === 'lon' ? (x => x) : ((x, z) => -z), at = v => S.axis === 'lon' ? toX(v) : -toZ(v), st = S.stops.map(q => ({ ...q, u: at(q.at) })), dir = st.at(-1).u >= st[0].u ? 1 : -1, U = (x, z) => pos(x, z) * dir;
    st.forEach(q => { q.u *= dir; }); const items = [];
    st.forEach((q, i) => { const lo = i ? (st[i - 1].u + q.u) / 2 : q.u - 14, hi = i < st.length - 1 ? (q.u + st[i + 1].u) / 2 : q.u + 14, n = q.binalar.reduce((s, b) => s + b.dukkan.length, 0); let c = 0; for (const b of q.binalar) for (const d of b.dukkan) { const it = parseShop(d), u = lo + (hi - lo) * (c++ + .5) / n; if (it.name && (KAYITTA.get(keyOf(it.name)) ?? []).some(q => Math.abs(U(...q) - u) < 160)) continue; items.push({ ...it, b, u, w: .5 }); } }); if (!items.length) continue;
    const forced = new Set(items.map(i => i.b.bina).filter(Boolean)), E = all.filter(o => (o.key === k || forced.has(o.b.id)) && o.b.kind !== 'public' && sideOk(o, S.side) && !o.obs && !o.seen).map(o => { const a = U(...o.e.a), b = U(...o.e.b); return { o, u: (a + b) / 2, h: Math.abs(a - b) / 2, rev: b < a }; }).filter(q => q.u > items[0].u - 25 && q.u < items.at(-1).u + 25 && q.h > .3 * q.o.e.len).sort((a, b) => a.u - b.u);
    if (!E.length) { note.push('kenar yok: ' + S.street + ' ' + S.side); continue; }
    const online = p => Math.min(...E.map(q => segDist(p.x, p.z, ...q.o.e.a, ...q.o.e.b)[0])); // caddeye uzaklık
    for (const pass of [1, 2]) for (const it of items) if (!it.empty && (pass === 1) === !!it.name) { const i = find(it, p => Math.abs(U(p.x, p.z) - it.u) < (it.name ? (it.alias ? 140 : 70) : 28) && online(p) < (it.name ? 45 : 14), p => Math.hypot(U(p.x, p.z) - it.u, online(p))); if (i >= 0) { it.pi = i; done.add(i); if (it.name && online(places[i]) < 22 && Math.abs(U(places[i].x, places[i].z) - it.u) < 45) { it.u = .7 * U(places[i].x, places[i].z) + .3 * it.u; it.w = 1; } } }
    // sıralı en iyi yerleşim: öğe i, kenar j, kenardaki dolu sayısı c
    const n = items.length, m = E.length; let F = new Map([['-1,0', [0, null]]]); const steps = [];
    for (let i = 0; i < n; i++) {
      const it = items[i], G = new Map(); const put = (key, c, prev, how) => { const q = G.get(key); if (!q || c < q[0]) G.set(key, [c, prev, how]); };
      for (const [key, [c0]] of F) { const [j0, c1] = key.split(',').map(Number); put(key, c0 + (it.empty ? 4 : 45), key, -1); // atla
        for (let j = Math.max(0, j0); j < m; j++) { const same = j === j0, used = same ? c1 : 0; if (used >= E[j].o.cap) continue; const q = E[j]; if (q.u - q.h > it.u + 45) break; if (it.b.bina && q.o.b.id !== it.b.bina) continue; let c = Math.max(0, Math.abs(q.u - it.u) - q.h) * it.w + (q.o.e.gap > 7 ? 4 : 0) + (q.o.b.kind === 'shed' ? 5 : 0); if (i && j0 >= 0) { const sg = items[i - 1].b === it.b, sb = E[j0].o.b === q.o.b; if (sg && !sb) c += 5; if (!sg && sb) c += 4; } put(j + ',' + (used + 1), c0 + c, key, j); } }
      steps.push(G); F = new Map([...G].map(([k, v]) => [k, [v[0]]]));
    }
    let key = [...F].sort((a, b) => a[1][0] - b[1][0])[0][0]; const where = new Array(n); for (let i = n - 1; i >= 0; i--) { const [, prev, how] = steps[i].get(key); where[i] = how; key = prev; }
    const lost = []; const per = new Map(); where.forEach((j, i) => { if (j < 0) { if (!items[i].empty) { lost.push(items[i].name || items[i].cat); if (items[i].pi != null) done.delete(items[i].pi); } return; } if (!per.has(j)) per.set(j, []); per.get(j).push(items[i]); });
    for (const [j, L] of per) { const q = E[j], o = q.o; if (!S.kismi) o.obs = true; o.seen = true; L.forEach((it, c) => { const u = (c + .5) / L.length, t = q.rev ? 1 - u : u, x = o.e.a[0] + (o.e.b[0] - o.e.a[0]) * t, z = o.e.a[1] + (o.e.b[1] - o.e.a[1]) * t; if (!it.empty || !S.kismi) o.list.push({ k: it.empty ? -1 : fill(it, x, z, k), t, g: it.b }); const g = it.b; if (!g.used) { g.used = true; if (g.kat) o.b.fObs = Math.max(o.b.fObs || 0, g.kat); if (g.duvar) o.b.wcObs ||= g.duvar; if (g.kaplama) o.b.look ||= g.kaplama; } }); }
    note.push(`${S.street} ${S.side}: ${n - lost.length}/${n} öğe, ${items.filter(i => i.pi != null).length} tanesi veriyle eşleşti` + (lost.length ? '; yerleşmeyen: ' + lost.join(', ') : ''));
  }
  // 2) kalan işyerleri: konum, adres sokağı ve sokağın önemine göre en uygun cephe
  const known = new Set(all.map(e => e.key).filter(Boolean)), big = blds.filter(b => b.A > 1100 && /^(shop|apt)$/.test(b.kind)), pairs = [];
  places.forEach((p, k) => {
    if (done.has(k) || p.closed || p.icte || (OBS.has(p.key) && !p.brand) || (p.src === 'elle' && /^(anit|okul|park|resmi)$/.test(p.cat))) return; /* elle konan anıt ve okul dükkân cephesine çekilmez */ const R = p.src === 'osm' ? 25 : 42, inside = big.find(b => polyDist(p.x, p.z, b.p) < 4), ak = p.a && known.has(p.a.key) ? p.a.key : null;
    for (const o of eg.at(p.x, p.z, R)) {
      if (o.obs || o.narrow || only(o.b) || (inside && o.b !== inside) || (o.b.kind === 'public' && p.cat !== 'pazar')) continue;
      const e = o.e, [d, t] = segDist(p.x, p.z, ...e.a, ...e.b); if (d > R) continue;
      const side = (p.x - e.a[0]) * e.n[0] + (p.z - e.a[1]) * e.n[1]; // artı: sokak tarafında
      let c = d + (side > 0 ? side * .25 : 0) + (e.gap > 6 ? 3 : 0) - (RANK[e.road.cls] || 3) * .8; if (ak) c += o.key === ak ? -4 : o.key ? 20 : 9;
      if (inPoly(p.x, p.z, o.b.p)) c -= 3; if (o.b.kind === 'shed') c += 12; if (o.b.kind === 'house' && o.b.zone !== 'carsi') c += 3;
      pairs.push([c - p.conf * 7 + (OFFICE.test(p.cat) ? 7 : 0) - (p.brand ? 4 : 0), k, o, t, c]);
    }
  });
  pairs.sort((a, b) => a[0] - b[0]);
  for (const [, k, o, t, c] of pairs) { if (done.has(k) || o.list.length >= o.cap || c > 38) continue; if (places[k].brand && o.list.some(q => q.k >= 0 && places[q.k].brand === places[k].brand)) continue; done.add(k); o.list.push({ k, t }); }
  // 3) cepheyi 3,5-7 m bölmelere ayır, işyerlerini sırayı bozmadan en yakın bölmeye koy
  let filled = 0;
  for (const o of all) {
    const L = o.e.len, n = o.list.length, fill = o.b.zone === 'carsi' && fillAt(...o.b.c) && (!/^(public|shed|house|school|industrial)$/.test(o.b.kind) || (n > 0 && o.b.kind === 'house')); if (!n && (!fill || o.narrow || only(o.b))) continue;
    const N = o.elle ? n : clamp(o.obs ? n : Math.max(n, Math.round(L / 5)), Math.max(1, Math.ceil(L / 7 - 1e-6)), o.cap);
    const w = Array.from({ length: N }, (_, i) => 1 + (rnd(o.b.id + o.i + '/' + i) - .5) * .3), S = w.reduce((a, b) => a + b, 0); let T = w.map(v => v / S * L); if (!o.elle && T.some(v => v < 3.55 || v > 6.95)) T = T.map(() => L / N);
    if (o.elle && (L / n > 7 || o.list.some(q => q.t1))) { // uzun duvarda az dükkân: 6 m'lik bölmeler eşit aralıkla
      o.b.shops ||= []; for (const q of [...o.list].sort((a, b) => a.t - b.t)) { if (q.k < 0) continue; const h = 3 / L, t0 = q.t0 ?? Math.max(0, q.t - h), t1 = q.t1 ?? Math.min(1, q.t + h), p = places[q.k], e = o.e; o.b.shops.push({ edge: o.i, t0, t1, place: q.k }); p.sx = e.a[0] + (e.b[0] - e.a[0]) * q.t; p.sz = e.a[1] + (e.b[1] - e.a[1]) * q.t; p.street = e.road.name; p.moved = 0; p.bid = o.b.id; filled++; } continue;
    }
    const cut = [0]; for (const v of T) cut.push(cut.at(-1) + v / L);
    const q = o.list.sort((a, b) => a.t - b.t), D = Array.from({ length: n + 1 }, () => new Array(N + 1).fill(Infinity)); for (let j = 0; j <= N; j++) D[0][j] = 0;
    for (let i = 1; i <= n; i++) for (let j = i; j <= N; j++) D[i][j] = Math.min(D[i][j - 1], D[i - 1][j - 1] + Math.abs(q[i - 1].t - (cut[j - 1] + cut[j]) / 2));
    const slot = new Array(N).fill(-1); for (let i = n, j = N; i > 0; j--) if (D[i][j] !== D[i][j - 1]) { slot[j - 1] = q[i - 1].k; if (q[i - 1].g) q[i - 1].g.at = { o, t0: cut[j - 1], t1: Math.min(1, cut[j]) }; i--; }
    o.b.shops ||= [];
    for (let j = 0; j < N; j++) { if (slot[j] < 0 && (!fill || only(o.b))) continue; o.b.shops.push({ edge: o.i, t0: cut[j], t1: Math.min(1, cut[j + 1]), place: slot[j] }); if (slot[j] >= 0) { const p = places[slot[j]], m = (cut[j] + cut[j + 1]) / 2, e = o.e; p.sx = e.a[0] + (e.b[0] - e.a[0]) * m; p.sz = e.a[1] + (e.b[1] - e.a[1]) * m; p.street = e.road.name; p.moved = Math.hypot(p.sx - p.x, p.sz - p.z); p.bid = o.b.id; filled++; if (p.kat) o.b.kat = Math.max(o.b.kat || 0, p.kat); } }
  }
  for (const b of blds) if (b.shops) { const real = b.shops.some(s => s.place >= 0); if ((b.kind === 'shed' && real) || (b.kind === 'house' && real && b.A < 60)) b.kind = 'shop'; else if (b.kind === 'house' && real) b.kind = 'apt'; }
  // üst kat tabelaları: gözlemdeki adlar, sonra zeminde yer bulamayan kuaför, güzellik, emlak, sigorta
  for (const b of blds) for (const u of (b.o || b.t.ekle)?.ust || []) { const [name, f] = u.split('@'), i = b.front[0]; if (i == null) continue; (b.upper ||= []).push({ edge: i, t0: .15, t1: .85, floor: +f || 1, name }); }
  let ust = 0; const addUp = (b, u) => { b.upper ||= []; if (b.upper.some(q => q.edge === u.edge && q.floor === u.floor && q.t0 < u.t1 && q.t1 > u.t0)) return false; b.upper.push(u); b.kat = Math.max(b.kat || 0, u.floor); ust++; return true; };
  for (const S of obs.streets || []) for (const q of S.stops) for (const g of q.binalar) for (const n of g.ust || []) { if (!g.at) continue; const [name, f] = n.split('@'); addUp(g.at.o.b, { edge: g.at.o.i, t0: g.at.t0, t1: g.at.t1, floor: +f || 1, name }); }
  places.forEach((p, k) => { if (done.has(k) || p.closed || p.icte || !/^(kuafor|guzellik|emlak|sigorta|turizm|foto|yapi)$/.test(p.cat) || zoneAt(p.x, p.z) !== 'carsi') return; let best = null; for (const o of eg.at(p.x, p.z, 25)) { if (o.b.A < 50 || /public|shed|house/.test(o.b.kind) || (o.b.fObs && o.b.fObs < 2)) continue; const [d, t] = segDist(p.x, p.z, ...o.e.a, ...o.e.b); if (d < 25 && (!best || d < best[0])) best = [d, o, t]; } if (!best) return; const [, o, t] = best, h = Math.min(.5, 2.5 / o.e.len), m = clamp(t, h, 1 - h); for (const floor of [1, 2]) if (!(o.b.fObs && floor >= o.b.fObs) && addUp(o.b, { edge: o.i, t0: m - h, t1: m + h, floor, name: p.name })) { p.up = true; break; } });
  return { atanan: filled, ustKat: ust, bolme: blds.reduce((s, b) => s + (b.shops?.length || 0), 0), uyari: note };
}
