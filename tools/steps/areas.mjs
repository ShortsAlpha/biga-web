// Alanlar, su ve ağaçlar.
import { CONFIG, toZ, tidy, ccw, clipPoly, clipLine, area, simple, BOUNDS, inBox, r1, bbox } from '../lib/geo.mjs';
import { cleanName } from '../lib/text.mjs';
const K = t => t.leisure === 'pitch' ? 'pitch' : t.leisure === 'stadium' ? 'grass' : /^(park|garden|playground)$/.test(t.leisure) ? 'park' : t.amenity === 'parking' && !t.building ? 'parking'
  : t.landuse === 'grass' ? 'grass' : t.landuse === 'cemetery' ? 'cemetery' : t.landuse === 'industrial' ? 'industrial' : t.natural === 'wood' || t.landuse === 'forest' ? 'forest'
  : t.landuse === 'farmland' ? 'farmland' : t.place === 'square' || (/^(pedestrian|footway)$/.test(t.highway) && t.area === 'yes') ? 'plaza' : null;
export function areas(raw, extra) {
  const out = [], drop = new Set(extra.filter(e => e.drop).map(e => e.drop));
  for (const w of raw.ways) {
    const t = w.tags || {}, kind = K(t); if (!kind || drop.has('w' + w.id) || w.nodes[0] !== w.nodes.at(-1)) continue;
    const p = tidy(clipPoly(raw.ring(w), BOUNDS)); if (p.length < 6 || !simple(p) || Math.abs(area(p)) < 15) continue;
    const a = { kind, p: ccw(p) }; if (t.name) a.name = t.name; out.push(a);
  }
  for (const e of extra) if (!e.drop) out.push({ kind: e.kind, p: ccw(e.p.map(r1)), ...(e.name ? { name: e.name } : {}) });
  for (const a of out) a.bb = bbox(a.p);
  return out.sort((a, b) => Math.abs(area(b.p)) - Math.abs(area(a.p))); // büyükler altta çizilsin
}
// Çayı config.river bölümlerine keser (sınır enlemlerinde)
function sections(p, name) {
  const S = CONFIG.river.sections, of = z => S.findIndex(s => z < toZ(s.toLat)), out = []; let cur = null;
  for (let i = 2; i < p.length; i += 2) {
    const ax = p[i - 2], az = p[i - 1], bx = p[i], bz = p[i + 1], ts = [0, ...S.map(s => (toZ(s.toLat) - az) / (bz - az)).filter(t => t > 1e-6 && t < 1 - 1e-6), 1].sort((a, b) => a - b);
    for (let k = 1; k < ts.length; k++) { const m = az + (bz - az) * (ts[k] + ts[k - 1]) / 2, s = of(m), e = [ax + (bx - ax) * ts[k], az + (bz - az) * ts[k]]; if (!cur || cur.s !== s) out.push(cur = { s, p: [ax + (bx - ax) * ts[k - 1], az + (bz - az) * ts[k - 1]] }); cur.p.push(...e); }
  }
  return out.map(o => ({ p: o.p.map(r1), w: S[o.s].w, name, profile: S[o.s].profile }));
}
export function water(raw) {
  const out = [];
  for (const w of raw.ways) {
    const t = w.tags || {}; if (!/^(river|stream)$/.test(t.waterway) || t.tunnel) continue;
    for (const p of clipLine(raw.line(w), BOUNDS)) if (t.waterway === 'river' && CONFIG.river && t.name === CONFIG.river.name) out.push(...sections(p, t.name)); else out.push({ p: p.map(r1), w: +t.genislik || (t.waterway === 'river' ? 15 : 4), ...(t.name ? { name: t.name } : {}) });
  }
  return out;
}
