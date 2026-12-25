// İndirilen setlerin düz renk ve yükseklik görüntüleri, etiketli levha: node duz.mjs <çıktı.jpg> <id> ...
import { readdirSync } from 'node:fs'; import sharp from 'sharp';
const [out, ...ids] = process.argv.slice(2), S = 330, C = 5, L = [], root = new URL('../../data/cache/tex/', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
for (const [i, id] of ids.entries()) {
  const d = root + id + '/', f = readdirSync(d).find((x) => x.startsWith('color')); if (!f) continue;
  const left = (i % C) * (S + 4), top = Math.floor(i / C) * (S + 24);
  L.push({ input: await sharp(d + f).resize(S, S, { fit: 'fill' }).toBuffer(), left, top }, { input: Buffer.from(`<svg width="${S}" height="22"><text x="3" y="15" font-size="14" font-family="Arial" fill="#fff">${id}</text></svg>`), left, top: top + S + 1 });
}
await sharp({ create: { width: C * (S + 4), height: Math.ceil(ids.length / C) * (S + 24), channels: 3, background: '#111' } }).composite(L).jpeg({ quality: 85 }).toFile(out);
