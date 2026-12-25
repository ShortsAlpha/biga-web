// Esri World Imagery karoları: indirir (önbellekli), z18 mozaiği ham RGB olarak belleğe kurar.
import fs from 'node:fs'; import path from 'node:path'; import sharp from 'sharp';
import { CONFIG, BOUNDS, toLon, toLat, toX, toZ } from '../lib/geo.mjs';
const URL = (z, x, y) => CONFIG.sat.url.replace('{z}', z).replace('{y}', y).replace('{x}', x);
export const Z = CONFIG.sat.zoom, N = 256 * 2 ** Z;
export const mx = lon => (lon + 180) / 360 * N;
export const my = lat => { const s = Math.sin(lat * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * N; };

export async function mosaic(cache) {
  const x0 = Math.floor(mx(toLon(BOUNDS.minX)) / 256), x1 = Math.floor(mx(toLon(BOUNDS.maxX)) / 256);
  const y0 = Math.floor(my(toLat(BOUNDS.minZ)) / 256), y1 = Math.floor(my(toLat(BOUNDS.maxZ)) / 256);
  const w = (x1 - x0 + 1) * 256, h = (y1 - y0 + 1) * 256;
  const raw = path.join(cache, `mozaik-${Z}-${x0}-${y0}-${w}x${h}.rgb`);
  let data;
  if (fs.existsSync(raw)) data = fs.readFileSync(raw);
  else {
    const dir = path.join(cache, 'esri'); fs.mkdirSync(dir, { recursive: true });
    data = Buffer.alloc(w * h * 3);
    const jobs = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) jobs.push([x, y]);
    let done = 0; const total = jobs.length;
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let j; (j = jobs.pop());) {
        const [x, y] = j, f = path.join(dir, `${Z}_${x}_${y}.jpg`);
        if (!fs.existsSync(f)) {
          for (let k = 0; ; k++) {
            try {
              const r = await fetch(URL(Z, x, y), { headers: { 'User-Agent': 'osm-build-script/1.0' }, signal: AbortSignal.timeout(20000) });
              if (!r.ok) throw new Error('HTTP ' + r.status);
              fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); break;
            } catch (e) { if (k >= 5) throw new Error(`karo ${x},${y}: ${e.message}`); await new Promise(s => setTimeout(s, 500 * 2 ** k)); }
          }
        }
        const t = await sharp(f).removeAlpha().toColourspace('srgb').raw().toBuffer();
        if (t.length !== 256 * 256 * 3) throw new Error('beklenmeyen karo boyutu ' + f);
        const ox = (x - x0) * 256, oy = (y - y0) * 256;
        for (let r = 0; r < 256; r++) t.copy(data, ((oy + r) * w + ox) * 3, r * 768, r * 768 + 768);
        if (++done % 200 === 0) console.log(`  uydu ${done}/${total}`);
      }
    }));
    fs.writeFileSync(raw, data);
  }
  const X0 = x0 * 256, Y0 = y0 * 256;
  return { data, w, h, px: x => mx(toLon(x)) - X0, py: z => my(toLat(z)) - Y0,
    wx: px => toX((px + X0) / N * 360 - 180), wz: py => toZ(Math.atan(Math.sinh(Math.PI * (1 - 2 * (py + Y0) / N))) * 180 / Math.PI) };
}
