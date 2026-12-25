// Aday dokuların küçük resimlerinden etiketli levha: node onizle.mjs <çıktı.jpg> ph:<id> acg:<id> ...
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
const [out, ...ids] = process.argv.slice(2), dir = '../../data/cache/tex/_meta/thumb/', S = 256;
mkdirSync(dir, { recursive: true });
const get = async (id) => {
  const f = dir + id.replace(':', '-') + '.img', n = id.split(':')[1];
  if (!existsSync(f)) {
    const url = id.startsWith('ph:') ? `https://cdn.polyhaven.com/asset_img/thumbs/${n}.png?width=256&height=256` : `https://acg-media.struffelproductions.com/file/ambientCG-Web/media/thumbnail/256-JPG-242424/${n}.jpg`;
    const r = await fetch(url, { headers: { 'user-agent': 'texture-fetch/1.0' } }); if (!r.ok) { console.log(id, r.status); return null; }
    writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  }
  return sharp(readFileSync(f)).resize(S, S).removeAlpha().png().toBuffer();
};
const im = await Promise.all(ids.map(get)), C = 7, R = Math.ceil(ids.length / C), layers = [];
for (const [i, b] of im.entries()) {
  const left = (i % C) * (S + 4), top = Math.floor(i / C) * (S + 26);
  if (b) layers.push({ input: b, left, top });
  layers.push({ input: Buffer.from(`<svg width="${S}" height="22"><text x="3" y="15" font-size="13" font-family="Arial" fill="#fff">${ids[i]}</text></svg>`), left, top: top + S + 1 });
}
await sharp({ create: { width: C * (S + 4), height: R * (S + 26), channels: 3, background: '#111' } }).composite(layers).jpeg({ quality: 82 }).toFile(out);
