// Denetim görüntüsü: uydu üstüne yards.json. node tools/yards/overlay.mjs x z yarıçap dosya [ham]
import fs from 'node:fs'; import path from 'node:path'; import sharp from 'sharp';
import { ROOT, bbox } from '../lib/geo.mjs'; import { mosaic } from '../steps/sat.mjs'; import { shiftField } from './lib.mjs';
const [x, z, r, file, bare] = process.argv.slice(2), X = +x, Z = +z, R = +r, sat = await mosaic(path.join(ROOT, 'data/cache')), sh = shiftField()(X, Z);
const l = Math.round(sat.px(X - R) + sh[0]), t = Math.round(sat.py(Z - R) + sh[1]), n = Math.round(sat.px(X + R) - sat.px(X - R)), S = Math.max(1, Math.round(1100 / n)), k = n * S / (2 * R), P = p => { let s = ''; for (let i = 0; i < p.length; i += 2) s += ((p[i] - X + R) * k).toFixed(1) + ',' + ((p[i + 1] - Z + R) * k).toFixed(1) + ' '; return s; };
const W = JSON.parse(fs.readFileSync(path.join(ROOT, 'client/public/world/world.json'), 'utf8')), vis = p => { const b = bbox(p, 3); return b[0] < X + R && b[2] > X - R && b[1] < Z + R && b[3] > Z - R; }; let g = '';
if (!bare) {
  for (const b of W.buildings) if (vis(b.p)) g += `<polygon points="${P(b.p)}" fill="none" stroke="#ff0" stroke-width="1.2"/>`; for (const q of W.roads) if (vis(q.p)) g += `<polyline points="${P(q.p)}" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="${(q.w + 2 * q.sidewalk) * k}"/>`;
  for (let i = 0; i < W.trees.length; i += 2) if (Math.abs(W.trees[i] - X) < R && Math.abs(W.trees[i + 1] - Z) < R) g += `<circle cx="${(W.trees[i] - X + R) * k}" cy="${(W.trees[i + 1] - Z + R) * k}" r="4" fill="#0a0"/>`;
  const f = path.join(ROOT, 'client/public/world/yards.json'); if (fs.existsSync(f)) { const { draw } = await import('./draw.mjs'); g += draw(JSON.parse(fs.readFileSync(f, 'utf8')), P, k, vis); }
}
await sharp(sat.data, { raw: { width: sat.w, height: sat.h, channels: 3 }, limitInputPixels: false }).extract({ left: l, top: t, width: n, height: n }).resize({ width: n * S, kernel: 'lanczos3' }).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${n * S}" height="${n * S}">${g}</svg>`) }]).png().toFile(file); console.log(file, n * S, 'kayma', sh);
