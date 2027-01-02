// Biga dünya dosyaları: ham veri -> client/public/world. Çalıştırma: node tools/build.mjs
// Sınır, oyun alanı ve bölgeler config.json'da, elle düzeltmeler overrides.json'dadır.
import { cutRoads, nameRoads } from './steps/sokaklar.mjs'; import { kaldirilan } from './lib/kaldirilan.mjs';
import fs from 'node:fs'; import { spawnSync } from 'node:child_process'; import path from 'node:path'; import zlib from 'node:zlib';
import { ROOT, CONFIG, BOUNDS, PLAY, inPlay, setDensity, setStreets, bbox, inPoly, polyDist, toLat, r1, zoneAt, segDist, centroid, inBox } from './lib/geo.mjs';
import { interArea } from './lib/clip.mjs'; import { readRaw, editRoads, shortBridges } from './lib/raw.mjs'; import { streetName, streetKey } from './lib/text.mjs';
import { mosaic } from './steps/sat.mjs'; import { loadOsm, loadMl, carve, closeGaps } from './steps/buildings.mjs'; import { geriAl } from './steps/geri.mjs'; import { areas as mkAreas, water as mkWater } from './steps/areas.mjs';
import { buildRoads, buildGraph, corridors } from './steps/roads.mjs'; import { luminance, shifts, roof } from './steps/roofs.mjs'; import { loadPlaces, inferNames } from './steps/places.mjs';
import { retype } from './steps/turler.mjs'; import { evler, hamYerler } from './steps/evler.mjs'; import { assign, style, surfaces } from './steps/mahalle.mjs'; import { kinds, fronts, floors, shops } from './steps/attrs.mjs'; import { terrain } from './steps/terrain.mjs'; import { blockers, trees, spawns, satOut } from './steps/extra.mjs';

const RAW = path.join(ROOT, CONFIG.raw), CACHE = process.env.BIGA_CACHE ?? path.join(ROOT, 'data/cache'), OUT = path.join(ROOT, 'client/public/world');
const t0 = performance.now(), log = (m, o) => console.log(`[${((performance.now() - t0) / 1000).toFixed(1).padStart(5)} sn] ${m}`, o ?? '');
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(CACHE, { recursive: true });
const over = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/overrides.json'), 'utf8')), rep = {}, med = a => a.sort((x, y) => x - y)[a.length >> 1];

// sokak gezisi notlarından üretilen duraklar (tools/notlar.mjs) elle yazılanlara eklenir
const GZ = path.join(ROOT, 'tools/gozlem.json'); if (fs.existsSync(GZ)) for (const e of JSON.parse(fs.readFileSync(GZ, 'utf8'))) { const S = over.observed.streets, h = S.find(s => s.street === e.street && s.side === e.side); if (!h) { S.push({ ...e, kismi: true }); continue; } const d = h.stops.length > 1 && h.stops.at(-1).at < h.stops[0].at ? -1 : 1; h.stops.push(...e.stops); h.stops.sort((a, b) => (a.at - b.at) * d); }
// cephe kayıtları (tools/cepheler/derle.mjs): kat sayısı, yükseklik ve soldan sağa dükkânlar haritaya geçer
const KY = path.join(ROOT, 'client/src/world/cepheler.json'); if (fs.existsSync(KY)) for (const [id, K] of Object.entries(JSON.parse(fs.readFileSync(KY, 'utf8')))) {
  const o = over.addBuildings.find(b => b.id === id) ?? (over.buildings[id] ??= {}), hx = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''), ADSIZ = new Set(['apartman', 'pasaj', 'bos', 'duvar']), H = k => (k.zh ?? K[0].zh ?? 3.6) + (k.asma ? 2.2 : 0) + ((k.kat ?? K[0].kat ?? o.f ?? 2) - 1) * (k.kh ?? K[0].kh ?? 2.95);
  const kat = Math.max(...K.map(k => k.kat ?? 0)); if (kat) { o.f = kat; o.h = +Math.max(...K.map(H)).toFixed(1); } o.dukkan = {}; o.pay = {};
  for (const k of K) { const D = k.dukkan ?? []; if (!D.length) continue; const y = `n${k.n.join('_')}`, P = k.parca ?? [0, 1], T = D.reduce((s, d) => s + d.pay, 0); (o.dukkan[y] ??= []).push(...D.map(d => d.ad && !ADSIZ.has(d.tur) ? { name: d.ad, cat: d.tur, ...(d.tabela?.[0]?.zemin ? { sign: { bg: hx(d.tabela[0].zemin), fg: hx(d.tabela[0].harf) } } : {}) } : { empty: true })); (o.pay[y] ??= []).push(...D.map(d => (d.pay / T) * (P[1] - P[0]))); }
  Object.assign(o.dukkan, o.yanYuz); // kaydı olmayan yüzler elle: {"kenar": [dükkânlar]}
}
const satP = mosaic(CACHE); satP.catch(() => {}); const raw = readRaw(RAW); editRoads(raw, over.roadEdit); const kb = shortBridges(raw); if (kb) log('dolguya çevrilen uzun köprü ' + kb); log('ham veri okundu');
setStreets(raw.ways.filter(w => w.tags?.highway).map(w => [(n => Array.isArray(n) ? n[0].name : n?.name || n)(over.roadNames?.['w' + w.id]) || w.tags.name, raw.line(w)])); const osm = loadOsm(raw, over); geriAl(osm.list, log); setDensity(osm.list.map(b => centroid(b.p))); rep.osm = osm.list.length; log(`OSM bina ${osm.list.length}, üst üste binen ${osm.dup}`);
// yolIzi: kaldırıma yanaştırılan binanın eski izi; yol genişliği ona göre kalır, sokak bölünmeleri (ve onlara bağlı bütün rastgele yerleşim) değişmez
const { roads, nodesOf, pos, turn } = buildRoads(raw, osm.list.map(b => over.buildings[b.id]?.yolIzi ? { ...b, p: over.buildings[b.id].yolIzi } : b), over.obstacles); const order = cutRoads(roads, nodesOf, log), g = buildGraph(roads, nodesOf, pos, order); rep.graph = g.st; log(`yol ${roads.length}, sınır dönüşü ${turn}, graf`, g.st);
const water = mkWater(raw), areas = mkAreas(raw, over.areas), terP = terrain(RAW, water, roads); terP.catch(() => {});
const sat = await satP, L = luminance(sat); log('uydu hazır'); const satOutP = satOut(sat, path.join(CACHE, 'sat-yeni')); satOutP.catch(() => {});
const sf = path.join(CACHE, 'kayma.json'); const { shiftAt, field } = shifts(osm.list, sat, L, sf), F = [...field.values()].filter(f => f[2] > 20); rep.kayma = [med(F.map(f => f[0])) * .456, med(F.map(f => f[1])) * .456]; log(`çatı-iz kayması (ortanca) doğu ${rep.kayma[0].toFixed(1)} m, güney ${rep.kayma[1].toFixed(1)} m`);

// yalnız makine öğrenmesiyle bulunan izler: sahada, meydanda, parkta, suda ya da yolda olan atılır; kalanı uyduda aranır
const cor = corridors(roads), WHY = { pitch: 'saha', plaza: 'meydan', park: 'park', parking: 'otopark', cemetery: 'mezarlik' };
const crosses = (p, l, i) => { for (let s = 0; s <= 8; s++) if (inPoly(l[i - 2] + (l[i] - l[i - 2]) * s / 8, l[i - 1] + (l[i + 1] - l[i - 1]) * s / 8, p)) return true; return false; };
const ban = (p, A, c) => {
  const bb = bbox(p); for (const a of areas) { if (!WHY[a.kind] || a.bb[0] > bb[2] || a.bb[2] < bb[0] || a.bb[1] > bb[3] || a.bb[3] < bb[1]) continue; if (inPoly(...c, a.p) || interArea(p, a.p) > .3 * A) return WHY[a.kind]; }
  for (const w of water) for (let i = 2; i < w.p.length; i += 2) if (segDist(...c, w.p[i - 2], w.p[i - 1], w.p[i], w.p[i + 1])[0] < w.w / 2 + 3 || crosses(p, w.p, i)) return 'su';
  let s = 0; for (const q of cor(bb)) s += interArea(p, q); return s > .25 * A ? 'yol' : null;
};
ban.ids = new Set(Object.entries(over.buildings).filter(([, o]) => o.drop).map(([id]) => id)); const mf = path.join(CACHE, 'ml-kanit.json'), memo = fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf, 'utf8')) : {}; const ml = loadMl(raw, osm, sat, ban, shiftAt, memo); fs.writeFileSync(mf, JSON.stringify(memo)); rep.ml = { toplam: ml.total, alinan: ml.list.length, ...ml.drop }; log('ML izleri', rep.ml);
fs.writeFileSync(path.join(CACHE, 'ml-atilan.json'), JSON.stringify(ml.dropped.map(d => ({ why: d.why, p: d.p.map(r1) }))));
for (const b of ml.list) { b.sh = [b.e.u, b.e.v]; b.lean = 0; b.conf = 0; }
const all = [...osm.list, ...ml.list], shut = closeGaps(all, b => zoneAt(...centroid(b.p)) !== 'dis'); const { list: B, st } = carve(all, cor); rep.kirpma = st; log(`bitişik nizam için ${shut} bina genişletildi; yol kırpması`, st);
const RF = path.join(CACHE, 'cati.json'), rm = fs.existsSync(RF) ? JSON.parse(fs.readFileSync(RF, 'utf8')) : {}, rk = {}; for (const b of B) { const k = b.id + '|' + b.p.join() + '|' + b.sh, c = rm[k]; if (c) [b.rc, b.cls] = c; else roof(b, sat, L); rk[k] = [b.rc, b.cls]; } fs.writeFileSync(RF, JSON.stringify(rk)); kinds(B, areas, raw); for (const b of B) if (b.t.ekle) Object.assign(b, { o: b.t.ekle, kind: b.t.ekle.kind, roof: b.t.ekle.roof, name: b.t.ekle.name, rc: b.t.ekle.rc, fObs: b.t.ekle.f }); for (const b of B) if (!b.rc) b.rc = /house|apt/.test(b.kind) ? '#b06a4c' : '#b8b6ae';
// park içindeki yapılar alçaktır (büfe, kulübe, sahne)
const parks = areas.filter(a => a.kind === 'park'); for (const b of B) if (!/^(mosque|school)$/.test(b.kind) && !b.t.ekle && parks.some(a => inPoly(...b.c, a.p))) { b.kind = b.A < 25 ? 'shed' : 'public'; b.fObs = 1; delete b.name; }
for (const [id, o] of Object.entries(over.buildings)) { if (o.drop) continue; const b = B.find(b => b.id === id); if (!b) { log('UYARI elle düzeltme binası yok: ' + id); continue; } b.o = o; for (const k of ['kind', 'name', 'roof', 'open']) if (o[k]) b[k] = o[k]; if (o.name === '') delete b.name; if (o.f) b.fObs = o.f; }

// işyerleri ve sokak adları
const P = loadPlaces(raw, roads, over), labels = new Map(); for (const e of P.all) if (e.a) { let q = labels.get(e.a.key); if (!q) labels.set(e.a.key, q = []); q.push([e.a.label, e.a.kind]); }
for (const r of roads) { let n = over.roadNames?.[r.id] ?? over.roadNames?.[r.id.match(/^w\d+/)?.[0]]; if (n && typeof n === 'object') { const la = [toLat(r.p[1]), toLat(r.p.at(-1))], hit = [].concat(n).find(q => Math.max(...la) <= (q.maxLat ?? 90) && Math.min(...la) >= (q.minLat ?? 0)); n = hit ? hit.name : null; } if (n) r.name = n; else if (n === '') delete r.name; }
for (const s of over.streetNameAt) { let best = null; for (const r of roads) if (r.car || r.cls === 'pedestrian') for (let k = 2; k < r.p.length; k += 2) { const d = segDist(s.x, s.z, r.p[k - 2], r.p[k - 1], r.p[k], r.p[k + 1])[0] + (r.name && r.name !== s.name ? 8 : 0); if (d < 18 && (!best || d < best[0])) best = [d, r]; } if (best) { const id = best[1].id.match(/^w\d+/)?.[0]; for (const r of roads) if (r === best[1] || (!r.name && id && r.id.match(/^w\d+/)?.[0] === id)) r.name = s.name; } else log('UYARI sokak bulunamadı: ' + s.name); }
const inf = inferNames(roads, P.addr, k => streetName(labels.get(k) || [])); rep.isimler = P.stat; log('işyerleri', P.stat); log('adresten çıkan sokak adları: ' + [...new Set(inf.got.map(x => x[1]))].join(', '));
for (const q of over.roadProps || []) for (const r of roads) if ((q.way ? r.id === q.way || (!q.tam && r.id.startsWith(q.way + '.')) : r.name === q.name) && (!q.maxX || Math.min(r.p[0], r.p.at(-2)) < q.maxX)) { if (q.surface && r.surface !== 'dirt') r.surface = q.surface; if (q.lanes) r.lanes = q.lanes; if (q.kaldirim != null) r.sidewalk = q.kaldirim; if (q.yan) r.side = q.yan; if (q.w && !r.bridge && (!q.box || (r.p[0] > q.box[0] && r.p[0] < q.box[2] && r.p[1] > q.box[1] && r.p[1] < q.box[3]))) { r.w = q.w; if (q.median) r.median = q.median; } }
const MH = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/mahalleler.json'), 'utf8')); assign(B, MH); log('mahalle oranıyla kilit taş olan yol', surfaces(roads, MH, over.roadProps));
fronts(B, roads, areas.filter(a => a.kind === 'plaza')); const HAM = hamYerler(P.places), S = shops(B, P.places, over.observed); log('dükkân bölmeleri', S); { const R = retype(P.places, JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/turler.json'), 'utf8'))); fs.writeFileSync(path.join(CACHE, 'turler.log'), R.degisen.map(q => `${q[1]} -> ${q[2]}: ${q[0]}`).sort().join('\n') + '\n'); log(`ada göre türü düzelen dükkân ${R.degisen.length}, listede olup bulunamayan ad:`, R.bulunamayan.join(', ') || '-'); }
floors(B, () => log('mahalle oranları', style(B, MH))); for (const b of B) if (b.o) for (const k of ['f', 'h', 'rc', 'wc', 'look']) if (b.o[k]) b[k] = b.o[k];

// çıktıdaki yerler: işyerleri + haritada görünecek simge yerler
const places = [], ix = new Map(); P.places.forEach((p, i) => { if (p.closed) return; ix.set(i, places.length); places.push({ name: p.name, cat: p.cat || 'diger', x: r1(p.sx ?? p.x), z: r1(p.sz ?? p.z), ...(p.brand ? { brand: p.brand } : {}), ...(p.sign ? { sign: p.sign } : {}), conf: Math.round(Math.min(1, p.conf) * 100) / 100 }); });
const LM = t => t.building === 'mosque' || t.amenity === 'place_of_worship' ? 'cami' : t.leisure === 'park' ? 'park' : t.leisure === 'stadium' ? 'stadyum' : /^(school|kindergarten|college)$/.test(t.amenity) ? 'okul' : /^(hospital|clinic)$/.test(t.amenity) ? 'hastane' : t.amenity === 'bus_station' ? 'otogar' : t.amenity === 'community_centre' ? 'kultur' : t.historic ? 'anit' : t.office === 'government' || /^(police|marketplace)$/.test(t.amenity) || t.building === 'fire_station' ? 'resmi' : null;
const seen = new Set(), lm = (t0, x, z) => { const t = over.landmarkNames?.[t0.name] ? { ...t0, name: over.landmarkNames[t0.name] } : t0, c = LM(t); if (!c || !t.name || !inPlay(x, z) || seen.has(t.name) || kaldirilan(over.kaldirilan, t.name, x, z)) return; seen.add(t.name); places.push({ name: t.name.replace(/^Biga Belediyesi\s+/, '').replace(/Merkezİ$/, 'Merkezi'), cat: c, x: r1(x), z: r1(z), conf: 1 }); };
for (const w of raw.ways) if (w.tags?.name && w.nodes[0] === w.nodes.at(-1)) lm(w.tags, ...centroid(raw.ring(w))); for (const n of raw.nodes.values()) if (n.t?.name) lm(n.t, n.x, n.z);
for (const y of over.yerAdlari ?? []) places.push({ ...y, conf: 1 });
for (const b of B) if (b.o?.name && !places.some(p => p.name === b.name)) places.push({ name: b.name, cat: b.kind === 'public' ? 'resmi' : b.kind === 'school' ? 'okul' : 'magaza', x: r1(b.c[0]), z: r1(b.c[1]), conf: 1 });

const bl = blockers(B, roads, water, areas), T = trees(raw, bl, sat, L); log(`ağaç: OSM ${T.osm}, uydu ${T.add} (aday ${T.aday})`);
const cen = id => B.find(b => b.id === id)?.c ?? centroid(raw.ring(raw.ways.find(w => 'w' + w.id === id)));
const sp = spawns(bl, over.spawns.map(s => { const [x, z] = s.at ? cen(s.at) : [s.x, s.z]; return { label: s.label, x, z, lx: s.lookX ?? x + (s.lookDx || 0), lz: s.lookZ ?? z + (s.lookDz || 0) }; }));
const ter = await terP; log('arazi', ter.st); const satList = await satOutP;

// tools/bina.mjs için: her binanın değerlerinin nereden geldiği
fs.writeFileSync(path.join(CACHE, 'bina-bilgi.json'), JSON.stringify(Object.fromEntries(B.filter(b => !b.out).map(b => [b.id, { kat: b.kaynakKat, duvar: b.o?.wc || b.t.ekle ? 'elle' : b.wcObs ? 'gezi notu' : b.wcD ? 'mahalle payı' : 'rastgele', cati: b.cls, mah: b.mah?.name, notu: b.mah?.kaynak, A: Math.round(b.A), src: b.src, yol: Object.fromEntries(Object.entries(b.edges || {}).map(([i, e]) => [i, e.road.name || e.road.id || ''])) }]))));
const r3 = v => Math.round(v * 1000) / 1000;
nameRoads(roads, log);
log('kanıtı olmayan adsız dükkânlar eve döndü', evler(B, HAM, new Set(fs.existsSync(KY) ? Object.keys(JSON.parse(fs.readFileSync(KY, 'utf8'))) : [])));
const world = {
  meta: { bounds: Object.fromEntries(Object.entries(BOUNDS).map(([k, v]) => [k, +v.toFixed(2)])), play: PLAY, generated: new Date().toISOString(), attribution: ['© OpenStreetMap katkıda bulunanlar', 'Overture Maps', 'Esri'] },
  terrain: ter.info, sat: satList,
  buildings: B.map(b => ({ id: b.id, p: b.p.map(r1), f: b.f, h: b.h, kind: b.kind, roof: b.roof, rc: b.rc, wc: b.wc, zone: b.zone, ...(b.name ? { name: b.name } : {}), front: b.front, ...(b.shops?.length ? { shops: b.shops.map(s => ({ edge: s.edge, t0: r3(s.t0), t1: r3(s.t1), place: s.ev ? -2 : s.place < 0 ? -1 : ix.get(s.place) })) } : {}), ...(b.homes ? { homes: b.homes } : {}), ...(b.upper ? { upper: b.upper.map(u => ({ ...u, t0: r3(u.t0), t1: r3(u.t1) })) } : {}), ...(b.open ? { open: true } : {}), ...(b.look ? { look: b.look } : {}) })),
  roads, areas: areas.map(({ kind, p, name }) => ({ kind, p, ...(name ? { name } : {}) })), water, trees: T.list, places, graph: g.graph, spawns: sp };
// yayın en sonda ve bir arada: yarım kalan üretim eski dosyaları bozmaz
const json = JSON.stringify(world), SD = path.join(OUT, 'sat'); fs.mkdirSync(SD, { recursive: true }); const wait = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
// Windows'ta dosya o an okunuyorsa ad değiştirme reddedilir: 20 sn dene, olmazsa üstüne kopyala
const put = (f, d) => { fs.writeFileSync(f + '.tmp', d); for (let i = 0; ; i++) try { fs.renameSync(f + '.tmp', f); return; } catch (e) { if (i > 80) { fs.copyFileSync(f + '.tmp', f); fs.unlinkSync(f + '.tmp'); return; } wait(250); } };
for (const s of satList) { const d = fs.readFileSync(path.join(CACHE, 'sat-yeni', path.basename(s.file))), f = path.join(OUT, s.file); if (!fs.existsSync(f) || !fs.readFileSync(f).equals(d)) put(f, d); } put(path.join(OUT, 'terrain.bin'), ter.buf); put(path.join(OUT, 'world.json'), json); for (const f of fs.readdirSync(SD)) if (!f.startsWith('telefon-') /* tools/telefon.mjs yazar */ && !satList.some(s => s.file === 'sat/' + f)) fs.unlinkSync(path.join(SD, f)); const gz = zlib.gzipSync(json, { level: 9 }).length;
const cnt = (a, k) => a.reduce((m, o) => (m[o[k]] = (m[o[k]] || 0) + 1, m), {}), near = P.places.filter(p => p.bid), C = B.filter(b => b.zone === 'carsi');
log(`world.json ${(json.length / 1e6).toFixed(2)} MB, gzip ${(gz / 1e6).toFixed(2)} MB; bina ${B.length} (oyun dışı ${B.filter(b => b.out).length})`, { tur: cnt(B, 'kind'), cati: cnt(B, 'roof'), bolge: cnt(B, 'zone') });
const mv = near.map(p => p.moved).sort((a, b) => a - b), named = new Set(roads.filter(r => r.name).map(r => streetKey(r.name))), adr = near.filter(p => p.a && named.has(p.a.key));
rep.dukkan = { atanan: near.length, atanmayan: P.places.filter(p => !p.closed && !p.bid && !p.up).length, carsiBolme: C.reduce((s, b) => s + (b.shops?.length || 0), 0), carsiGercek: C.reduce((s, b) => s + (b.shops?.filter(q => q.place >= 0).length || 0), 0), kaymaOrtanca: +mv[mv.length >> 1].toFixed(1), kaymaP90: +mv[Math.floor(mv.length * .9)].toFixed(1), adresSokagi: `${adr.filter(p => p.street && streetKey(p.street) === p.a.key).length}/${adr.length}` };
rep.katlar = { carsi: cnt(C, 'f'), merkez: cnt(B.filter(b => b.zone === 'merkez'), 'f'), dis: cnt(B.filter(b => b.zone === 'dis'), 'f') }; log('dükkân', rep.dukkan); log('kat', rep.katlar);
fs.writeFileSync(path.join(CACHE, 'rapor.json'), JSON.stringify({ ...rep, atanmayan: P.places.filter(p => !p.bid && zoneAt(p.x, p.z) === 'carsi').map(p => p.name), ornek: near.filter(p => zoneAt(p.x, p.z) === 'carsi').map(p => [p.name, p.street, p.a?.label, +p.moved.toFixed(1), p.bid]) }, null, 1));
// bahçe, duvar ve direkler binalara göre üretilir (mahalle); --yalniz ile atlanır
const YB = path.join(ROOT, 'tools/yards/build.mjs'); if (fs.existsSync(YB) && !process.argv.includes('--yalniz')) { log('tools/yards/build.mjs çalışıyor'); const r = spawnSync(process.execPath, [YB], { cwd: ROOT, stdio: 'inherit' }); log('yards çıkış kodu ' + r.status); }
// zemin dosyası veriden pişirilir; eski kalırsa tarayıcı yavaş yoldan kurar
{ const r = spawnSync(process.execPath, ['telefon.mjs', 'uydu'], { cwd: path.join(ROOT, 'tools'), stdio: 'inherit' }); if (r.status !== 0) throw new Error('telefonun uydu resimleri çıkmadı (tools/telefon.mjs)'); } // bunlar git'te yok; eksik kalırsa telefonda zemin bulanık olur
const BK = path.join(ROOT, 'client/src/world/tools/bake.mjs'); if (fs.existsSync(BK) && !process.argv.includes('--pisirme-yok')) { const r = spawnSync(process.execPath, [BK], { cwd: ROOT, stdio: 'inherit' }); log('zemin bake çıkış kodu ' + r.status); }
