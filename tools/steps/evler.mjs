// Adsız dükkân mı, ev mi? Üretimin son adımı: kat, yükseklik, tür, bahçe ve adlı dükkânlar çoktan belli; burada yalnız adsız bölmelerin işareti değişir.
// attrs.mjs çarşı bölgesindeki boş cepheleri adsız dükkânla doldurur (place -1). Yan sokakların çoğunda orada ev var: işyeri kanıtı yoksa bölme eve döner (place -2),
// veride hiç bölmesi olmayan kenar da `homes`a yazılır (cephe çizicisi oraya kendiliğinden dükkân koymasın). Ölçüm: bilinen 936 cephede doğru oranı ara sokaklarda %34'ten %92'ye.
import fs from 'node:fs'; import path from 'node:path'; import { ROOT, segDist, toX, toZ } from '../lib/geo.mjs'; import { streetKey } from '../lib/text.mjs';
const YAKIN = [25, 2], GENIS = [50, 4]; // dükkân kalması için: 25 m içinde en az 2 ve 50 m içinde en az 4 bilinen işyeri
const ANA = new Set(['primary', 'secondary']); // caddelerde bilinmeyen cephe dükkân kalır
const KUTU = [-112, -126, 92, 345]; // çarşının içi ve ara sokakları: x0, z0, x1, z1
const DEGIL = new Set(['anit', 'okul', 'park', 'resmi', 'cami', 'otopark', 'saglik']); // işyeri sayılmaz
// Ziyaretçilerin "burada ev var" dediği yerler: x, z, yarıçap
const NOTLAR = [[-175, 191, 14], [-181, 192, 14], [-244, 353, 30], [-74, 623, 30], [769, -55, 30]];

/** Dükkânlar yerleştirilmeden önceki ham işyerleri: gezilerin yazdıkları karışmaz, yoksa kural kendini doğrular. */
export const hamYerler = (places) => places.filter((p) => !p.closed && !DEGIL.has(p.cat || '')).map((p) => [p.x, p.z]);

/** Sokak notlarında dükkânsız geçen cepheler. Not yalnız enlem ya da boylam verir; aynı yandaki en yakın cepheye düşer. */
function notEvleri(kenar, streets) {
  const YAN = { dogu: [1, 0], bati: [-1, 0], kuzey: [0, -1], guney: [0, 1] }, ev = new Set();
  for (const S of streets) {
    const lon = S.axis === 'lon', st = S.stops, u = st.map((q) => (lon ? toX(q.at) : -toZ(q.at))), U = (p) => (lon ? p[0] : -p[1]), ad = streetKey(S.street), yan = YAN[S.side], ileri = st.length < 2 || u[1] >= u[0] ? 1 : -1, son = st.length < 2 || u.at(-1) >= u[0] ? 1 : -1;
    const E = kenar.filter((k) => k.ad === ad && k.e.n[0] * yan[0] + k.e.n[1] * yan[1] < -0.45);
    st.forEach((q, i) => {
      const lo = i ? (u[i - 1] + u[i]) / 2 : u[i] - 14 * ileri, hi = i < st.length - 1 ? (u[i] + u[i + 1]) / 2 : u[i] + 14 * son, n = q.binalar.reduce((s, b) => s + Math.max(1, b.dukkan.length), 0); let c = 0;
      for (const b of q.binalar) {
        const m = Math.max(1, b.dukkan.length), v = lo + ((hi - lo) * (c + m / 2)) / n; c += m; if (b.dukkan.some(Boolean)) continue;
        let best = null; for (const k of E) { if (k.adli || ev.has(k)) continue; const [a, z] = [U(k.e.a), U(k.e.b)].sort((x, y) => x - y), d = Math.max(0, a - v, v - z); if (d < 9 && (!best || d < best[0])) best = [d, k]; }
        if (best) ev.add(best[1]);
      }
    });
  }
  return ev;
}

/** blds: bütün binalar; ham: hamYerler'in çıktısı; kayitli: cephesi kayıttan çizilen binalar (onlara dokunulmaz). */
export function evler(blds, ham, kayitli) {
  const kenar = [], oku = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', f), 'utf8'));
  for (const b of blds) for (const [i, e] of Object.entries(b.edges || {})) kenar.push({ b, i: +i, e, ad: e.road.name ? streetKey(e.road.name) : null, adli: !!b.shops?.some((s) => s.edge === +i && s.place >= 0) });
  const bilinen = notEvleri(kenar, [...oku('overrides.json').observed.streets, ...oku('gozlem.json')]), cephe = new Map(kenar.map((k) => [k.b.id + '/' + k.i, k])), say = (a, c, R) => { let n = 0; for (const [x, z] of ham) if (segDist(x, z, ...a, ...c)[0] < R) n++; return n; };
  const st = { bolme: 0, bina: new Set(), kendi: 0, bilinen: 0, kalan: 0 };
  const ev = (b, i) => {
    const n = b.p.length / 2, j = (i + 1) % n, a = [b.p[i * 2], b.p[i * 2 + 1]], c = [b.p[j * 2], b.p[j * 2 + 1]], x = (a[0] + c[0]) / 2, z = (a[1] + c[1]) / 2, k = cephe.get(b.id + '/' + i), yol = k ? [k.e.road] : Object.values(b.edges || {}).map((e) => e.road);
    if (x > KUTU[0] && x < KUTU[2] && z > KUTU[1] && z < KUTU[3]) return false;
    if (yol.some((r) => /^Sanayi /.test(r.name || ''))) return false;
    if ((k && bilinen.has(k)) || NOTLAR.some(([X, Z, R]) => Math.hypot(x - X, z - Z) < R)) { st.bilinen++; return true; }
    if (yol.some((r) => ANA.has(r.cls))) return false;
    return say(a, c, YAKIN[0]) < YAKIN[1] || say(a, c, GENIS[0]) < GENIS[1];
  };
  for (const b of blds) {
    if (b.zone !== 'carsi' || kayitli.has(b.id)) continue; const bos = new Set((b.shops || []).filter((s) => s.place < 0).map((s) => s.edge)), dolu = new Set((b.shops || []).map((s) => s.edge));
    for (const i of bos) { const h = ev(b, i); for (const s of b.shops) if (s.edge === i && s.place < 0) { if (h) { s.ev = true; st.bolme++; st.bina.add(b.id); } else st.kalan++; } }
    if (!/^(apt|shop)$/.test(b.kind) && !(b.kind === 'house' && b.shops?.length)) continue;
    const L = []; for (let i = 0, n = b.p.length / 2; i < n; i++) { const j = (i + 1) % n; if (dolu.has(i) || Math.hypot(b.p[j * 2] - b.p[i * 2], b.p[j * 2 + 1] - b.p[i * 2 + 1]) < 3.2) continue; if (ev(b, i)) L.push(i); } if (L.length) { b.homes = L; st.kendi++; }
  }
  return { ...st, bina: st.bina.size };
}
