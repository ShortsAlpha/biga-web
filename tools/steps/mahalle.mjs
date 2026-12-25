// Mahalle oranları (tools/mahalleler.json): gezilen mahallede adı yazılmayan binalara notlardaki kat, renk ve kaplama karışımını verir.
import { inPoly, rnd, toX, toZ, Grid } from '../lib/geo.mjs';
const inside = (D, c) => D.poly ? inPoly(c[0], c[1], D.poly) : c[0] > D.box[0] && c[0] < D.box[2] && c[1] > D.box[1] && c[1] < D.box[3];
// Payları tam sayıya çevirip n uzunluğunda sıralı liste yapar
const quota = (o, n) => { const E = Object.entries(o), T = E.reduce((s, e) => s + e[1], 0), out = []; let acc = 0; for (const [k, v] of E) { acc += v; while (out.length < Math.round(acc / T * n)) out.push(k); } return out; };
export function assign(blds, conf) {
  for (const D of conf.mahalleler) D.poly = D.xz ? D.xz.flat() : D.polygon && D.polygon.flatMap(([lon, lat]) => [toX(lon), toZ(lat)]);
  for (const b of blds) { if (b.out || /^(mosque|school|public)$/.test(b.kind)) continue; const D = conf.mahalleler.find(D => inside(D, b.c)); if (!D) continue; b.mah = D; if (b.A < (D.min || 0) || (b.o && b.o.kind) || b.kind === 'shed') { b.mahSkip = true; continue; } if (D.sabitKind) b.kind = D.sabitKind; else if (b.kind === 'industrial' && b.A < 900 && D.kat && !D.kat['1'] ) b.kind = 'apt'; }
}
export function surfaces(roads, conf, props) { // ara sokak kaplaması; assign'dan sonra çağrılır
  const own = new Set((props || []).filter(q => q.surface).map(q => q.name || q.way)); let n = 0;
  for (const r of roads) { if (!r.car || r.bridge || r.surface !== 'asphalt' || own.has(r.name) || !/^(residential|unclassified|living_street)$/.test(r.cls)) continue; const k = Math.floor(r.p.length / 4) * 2, c = r.p.length === 4 ? [(r.p[0] + r.p[2]) / 2, (r.p[1] + r.p[3]) / 2] : [r.p[k], r.p[k + 1]], D = conf.mahalleler.find(D => D.yol && inside(D, c)); if (!D) continue; const T = Object.values(D.yol).reduce((s, v) => s + v, 0); let q = rnd((r.name || r.id.split('.')[0]) + 'yol') * T; for (const [s, v] of Object.entries(D.yol)) { q -= v; if (q <= 0) { if (s !== r.surface) { r.surface = s; n++; } break; } } }
  return n;
}
export function style(blds, conf) {
  const g = new Grid(30), st = {}; for (const b of blds) g.add([b.c[0], b.c[1], b.c[0], b.c[1]], b);
  for (const D of conf.mahalleler) {
    const L = blds.filter(b => b.mah === D && !b.mahSkip && !(b.kind === 'industrial' && !D.sabitKind)); if (!L.length) continue; const free = L.filter(b => !b.fObs && !+b.t['building:levels']);
    // kat: gözlenenleri paydan düş, kalan kotayı büyüklük sırasıyla dağıt
    const q = quota(D.kat, L.length).map(Number); for (const b of L) if (!free.includes(b)) { const f = b.fObs || +b.t['building:levels']; let k = 0; q.forEach((v, i) => { if (Math.abs(v - f) < Math.abs(q[k] - f)) k = i; }); q.splice(k, 1); }
    free.sort((a, b) => a.ff - b.ff).forEach((b, i) => { b.fD = q[i]; }); if (D.h) for (const b of L) b.hD = D.h[Math.floor(rnd(b.id + 'dh') * D.h.length)];
    if (D.catiGri) { const lum = b => parseInt(b.rc.slice(1, 3), 16) + parseInt(b.rc.slice(3, 5), 16) + parseInt(b.rc.slice(5, 7), 16), G = L.filter(b => b.cls === 'grey' && b.roof === 'flat' && !b.o?.roof && b.rc).sort((a, b) => lum(a) - lum(b)); G.slice(0, Math.round(G.length * D.catiGri / 100)).forEach(b => { b.roof = 'hip'; }); }
    // renk ve kaplama: kota, kararlı karıştırma, bitişik komşuyla aynı renk grubu olmasın
    const mix = (o, salt) => quota(o, L.length).map((v, i) => [rnd(D.name + salt + i), v]).sort((a, b) => a[0] - b[0]).map(e => e[1]), col = mix(D.duvar, 'r'), look = mix(D.kaplama, 'k');
    for (const b of [...L].sort((a, b) => rnd(a.id) - rnd(b.id))) {
      const near = new Set(); for (const o of g.at(b.c[0], b.c[1], 22)) if (o !== b && Math.hypot(o.c[0] - b.c[0], o.c[1] - b.c[1]) < 22 && o.colG) near.add(o.colG);
      let i = col.findIndex(c => !near.has(c)); if (i < 0) i = 0; b.colG = col.splice(i, 1)[0]; const P = conf.renkler[b.colG]; if (!b.wcObs) b.wcD = P[Math.floor(rnd(b.id + 'dw') * P.length)]; const l = look.pop(); b.look ||= l;
      if (!D.kind && !D.sabitKind && !b.shops?.length && /^(house|apt)$/.test(b.kind)) b.kind = (b.fObs || b.fD) <= 2 ? 'house' : 'apt'; else if (D.kind && /^(house|apt)$/.test(b.kind) && !b.shops?.length) b.kind = D.kind;
      if (b.cls === 'yeni' && D.catiYeni) { let r = rnd(b.id + 'dc') * Object.values(D.catiYeni).reduce((s, v) => s + v, 0); for (const [k, v] of Object.entries(D.catiYeni)) { r -= v; if (r <= 0) { b.roof = k; break; } } if (b.roof === 'flat') b.rc = '#b9b8b2'; else b.rc = rnd(b.id + 'dq') < .7 ? '#b4623f' : '#4b5058'; }
      if (D.rc) b.rc = D.rc[Math.floor(rnd(b.id + 'dr') * D.rc.length)];
    }
    st[D.name] = L.length;
  }
  return st;
}
