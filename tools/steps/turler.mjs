// Dükkân türünü ada göre düzeltir (tools/turler.json). Yerleştirmeden sonra çalışır; yalnız cat değişir.
import { fold } from '../lib/text.mjs';
export function retype(places, conf) {
  const ad = new Map(Object.entries(conf.adlar).map(([n, c]) => [fold(n), c])), haric = new Set(conf.haric.map(fold)), K = conf.kurallar.map(([c, r]) => [c, new RegExp(r)]), out = [], seen = new Set();
  for (const p of places) { const f = fold(p.name); if (haric.has(f)) continue; let c = ad.get(f); if (c) seen.add(f); c ||= K.find(([, r]) => r.test(f))?.[0]; if (c && c !== p.cat) { out.push([p.name, p.cat || 'diger', c]); p.cat = c; } }
  return { degisen: out, bulunamayan: [...ad.keys()].filter(k => !seen.has(k)) };
}
