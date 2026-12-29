// Sokak adları: tools/sokaklar.json. Parça numaraları (w123.4) her üretimde kayabildiği için ad, yolun kendisiyle ve üstündeki bir noktayla tutulur.
import fs from 'node:fs'; import path from 'node:path'; import { ROOT, segDist } from '../lib/geo.mjs';
const base = id => id.match(/^w\d+/)?.[0] ?? id, LIST = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/sokaklar.json'), 'utf8'));
const far = (r, x, z) => { let d = Infinity; for (let i = 2; i < r.p.length; i += 2) d = Math.min(d, segDist(x, z, r.p[i - 2], r.p[i - 1], r.p[i], r.p[i + 1])[0]); return d; };
/**
 * İki adı olan yol, adın değiştiği kavşakta ikiye ayrılır; ağ kurulmadan önce. Kesilen parça listenin sonuna eklenir, ötekilerin sırası değişmez.
 * Dönen sırada ise yerinde, önünün hemen arkasındadır: ağ bu sırayla kurulunca trafik kesmeden öncekiyle aynı kalır.
 */
export function cutRoads(roads, nodesOf, log) {
  const order = [...roads];
  for (const [way, x, z] of LIST.bol) {
    let best = null; roads.forEach((r, i) => { if (base(r.id) === way) for (let k = 1; k < nodesOf[i].length - 1; k++) { const d = Math.hypot(r.p[k * 2] - x, r.p[k * 2 + 1] - z); if (d < 3 && (!best || d < best[0])) best = [d, i, k]; } });
    if (!best) { log(`UYARI bölünecek yol bulunamadı: ${way} (${x}, ${z})`); continue; }
    const [, i, k] = best, r = roads[i], n = nodesOf[i]; const id = q => `${r.id.replace(/\.\d+$/, '')}.${900 + q}`; let q = 1; while (roads.some(o => o.id === id(q))) q++;
    const cut = { ...r, id: id(q), p: r.p.slice(k * 2) }; roads.push(cut); order.splice(order.indexOf(r) + 1, 0, cut); nodesOf.push(n.slice(k)); r.p = r.p.slice(0, k * 2 + 2); nodesOf[i] = n.slice(0, k + 1);
  }
  return order;
}
/** En sonda: kaplama, dükkân adresleri ve mahalle oranları eski adlarla bulunmuş olur, onlar yerinden oynamaz. */
export function nameRoads(roads, log) {
  const by = new Map(); for (const r of roads) { const b = base(r.id); by.has(b) ? by.get(b).push(r) : by.set(b, [r]); } let n = 0;
  for (const [way, x, z, name] of LIST.ad) { const r = (by.get(way) ?? []).map(r => [far(r, x, z), r]).sort((a, b) => a[0] - b[0])[0]; if (!r || r[0] > 6) { log(`UYARI sokak bulunamadı: ${name} ${way} (${x}, ${z})`); continue; } r[1].name = name; n++; }
  log(`sokak adı: ${n} parça, ${new Set(LIST.ad.map(q => q[3])).size} ad`);
}
