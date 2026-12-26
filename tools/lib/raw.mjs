// Ham verinin okunması: OSM öğeleri ve Overture dosyaları (yalnız okunur).
import fs from 'node:fs'; import path from 'node:path';
import { toX, toZ, segHit } from './geo.mjs';
// Elle yol düzeltmeleri (overrides.roadEdit): düğüm ekler/taşır, yolun iki düğümü arasını değiştirir
export function editRoads(raw, ed) {
  if (!ed) return; for (const [id, [x, z]] of Object.entries(ed.nodes || {})) { const k = /^\d+$/.test(id) ? +id : id; raw.nodes.set(k, { ...(raw.nodes.get(k) || {}), x, z, fixed: true }); }
  for (const q of ed.add || []) { const w = raw.ways.find(w => 'w' + w.id === q.like); raw.ways.push({ ...w, id: q.id, tags: { ...w.tags, ...q.tags }, nodes: q.nodes.map(v => /^\d+$/.test(v) ? +v : v) }); }
  for (const q of ed.ways || []) { const w = raw.ways.find(w => 'w' + w.id === q.way); if (!w) throw new Error('roadEdit yolu yok: ' + q.way); const num = v => /^\d+$/.test(v) ? +v : v, i = q.from ? w.nodes.indexOf(num(q.from)) : 0, j = q.to ? w.nodes.indexOf(num(q.to)) : w.nodes.length - 1; if (i < 0 || j < 0) throw new Error('roadEdit düğümü yok: ' + q.way); w.nodes.splice(i, j - i + 1, ...q.nodes.map(num)); if (q.tags) w.tags = { ...w.tags, ...q.tags }; }
}
// Uzun "köprü"lerin yalnız altından yol geçen kısmı köprüdür, kalanı toprak dolgudur (D200 / D555 kavşağı)
export function shortBridges(raw, max = 300, pad = 13) {
  const P = i => { const n = raw.nodes.get(i); return n && [n.x, n.z]; }, car = /^(trunk|primary|secondary|tertiary|residential|unclassified|service)/, add = []; let nid = 0;
  for (const w of raw.ways) {
    const t = w.tags || {}; if (!t.bridge || t.bridge === 'no' || !car.test(t.highway || '')) continue; const ids = w.nodes.filter(P), S = [0]; for (let k = 1; k < ids.length; k++) { const a = P(ids[k - 1]), b = P(ids[k]); S.push(S[k - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); } const L = S.at(-1); if (L < max) continue;
    let lo = Infinity, hi = -Infinity; for (const o of raw.ways) { if (o === w || !car.test(o.tags?.highway || '') || o.tags.bridge) continue; const q = o.nodes.filter(P); for (let i = 1; i < q.length; i++) { const c = P(q[i - 1]), d = P(q[i]); for (let k = 1; k < ids.length; k++) { const h = segHit(...P(ids[k - 1]), ...P(ids[k]), ...c, ...d); if (h) { const s = S[k - 1] + (S[k] - S[k - 1]) * h[0]; if (s > 5 && s < L - 5) { lo = Math.min(lo, s); hi = Math.max(hi, s); } } } } }
    if (lo > hi) { delete t.bridge; continue; } const cutAt = s => { let k = 1; while (k < S.length - 1 && S[k] < s) k++; const a = P(ids[k - 1]), b = P(ids[k]), u = (s - S[k - 1]) / (S[k] - S[k - 1]), id = 'kb' + w.id + '_' + nid++; raw.nodes.set(id, { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, fixed: true }); return [k, id]; };
    const [k0, A] = cutAt(Math.max(1, lo - pad)), [k1, B] = cutAt(Math.min(L - 1, hi + pad)), plain = { ...t }; delete plain.bridge; delete plain.layer;
    add.push({ ...w, id: w.id * 10 + 1, tags: plain, nodes: [...ids.slice(0, k0), A] }, { ...w, id: w.id * 10 + 2, tags: plain, nodes: [B, ...ids.slice(k1)] }); w.nodes = [A, ...ids.slice(k0, k1), B];
  }
  raw.ways.push(...add); return add.length / 2;
}
export function readRaw(dir) {
  const els = JSON.parse(fs.readFileSync(path.join(dir, 'osm.json'), 'utf8')).elements;
  const nodes = new Map(), ways = [];
  for (const e of els) {
    if (e.type === 'node') nodes.set(e.id, { x: toX(e.lon), z: toZ(e.lat), t: e.tags });
    else if (e.type === 'way') ways.push(e);
  }
  const line = w => { const p = []; for (const i of w.nodes) { const n = nodes.get(i); if (n) p.push(n.x, n.z); } return p; };
  const ring = w => { const p = line(w); if (p.length > 6 && p[0] === p.at(-2) && p[1] === p.at(-1)) p.length -= 2; return p; };
  const geo = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).features;
  return { nodes, ways, line, ring, ovB: geo('ov_building.geojson'), ovP: geo('ov_place.geojson') };
}
