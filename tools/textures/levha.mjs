// Üretilen setlerin 2x2 yan yana görüntüsü (dikiş ve tekrar denetimi): node levha.mjs <çıktı.jpg> <ad> ...
import sharp from 'sharp'; import { fileURLToPath } from 'node:url';
const [out, ...ids] = process.argv.slice(2), S = 380, C = 4, L = [], dir = fileURLToPath(new URL('../../client/public/tex/pbr/512/', import.meta.url));
for (const [i, id] of ids.entries()) {
  const left = (i % C) * (S + 4), top = Math.floor(i / C) * (S + 22), t = await sharp(`${dir}${id}-c.webp`).resize(S / 2, S / 2).toBuffer();
  for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) L.push({ input: t, left: left + x * S / 2, top: top + y * S / 2 });
  L.push({ input: Buffer.from(`<svg width="${S}" height="20"><text x="3" y="14" font-size="13" font-family="Arial" fill="#fff">${id}</text></svg>`), left, top: top + S + 1 });
}
await sharp({ create: { width: C * (S + 4), height: Math.ceil(ids.length / C) * (S + 22), channels: 3, background: '#111' } }).composite(L).jpeg({ quality: 86 }).toFile(out);
