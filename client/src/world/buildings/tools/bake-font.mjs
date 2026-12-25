// Tabela yazı tiplerini tek SDF atlasına pişirir: font/sdf.png + font/sdf.json
// Kullanım: node bake-font.mjs <playwright ve @fontsource kurulu node_modules yolu>
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const nm = process.argv[2]; const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(pathToFileURL(join(nm, 'x.js')))('playwright');
const FONTS = [['montserrat', 800], ['oswald', 600], ['arimo', 700], ['playfair-display', 700], ['lobster', 400]];
const CHARS = " ABCÇDEFGĞHIİJKLMNOÖPQRSŞTUÜVWXYZabcçdefgğhıijklmnoöpqrsştuüvwxyzÂâÎîÛûÉé0123456789&-.,'’/+:()!?%*°₺@\"_#";
const fonts = FONTS.map(([f, w]) => ({ f, w, src: ['latin', 'latin-ext'].map((s) => readFileSync(join(nm, `@fontsource/${f}/files/${f}-${s}-${w}-normal.woff2`)).toString('base64')) }));
const b = await chromium.launch({ channel: 'chrome' }); const page = await b.newPage();
const res = await page.evaluate(async ({ fonts, CHARS }) => {
  const EM = 52, PAD = 7, R = 7, SS = 4, W = 1024, H = 2048;
  const ranges = ['U+0000-00FF,U+0131,U+2019', 'U+0100-0130,U+0132-024F,U+20BA'];
  for (const f of fonts) for (let i = 0; i < 2; i++) { const ff = new FontFace(f.f, `url(data:font/woff2;base64,${f.src[i]})`, { unicodeRange: ranges[i] }); await ff.load(); document.fonts.add(ff); }
  const atlas = new Uint8ClampedArray(W * H * 4); const out = []; let X = 0, Y = 0, rowH = 0;
  for (const f of fonts) {
    const cv = document.createElement('canvas'), c = cv.getContext('2d', { willReadFrequently: true });
    const font = `${EM * SS}px "${f.f}"`; c.font = font; const g = {};
    const cap = c.measureText('H').actualBoundingBoxAscent / SS / EM;
    for (const ch of new Set(CHARS)) {
      c.font = font; const m = c.measureText(ch), l = Math.ceil(m.actualBoundingBoxLeft / SS), r = Math.ceil(m.actualBoundingBoxRight / SS), a = Math.ceil(m.actualBoundingBoxAscent / SS), d = Math.ceil(m.actualBoundingBoxDescent / SS);
      const w = Math.max(0, l + r), h = Math.max(0, a + d);
      if (w * h === 0) { g[ch] = [m.width / SS / EM]; continue; }
      const cw = w + 2 * PAD, chh = h + 2 * PAD;
      if (X + cw > W) { X = 0; Y += rowH; rowH = 0; }
      cv.width = cw * SS; cv.height = chh * SS; c.font = font; c.fillStyle = '#fff'; c.fillText(ch, (PAD + l) * SS, (PAD + a) * SS);
      const im = c.getImageData(0, 0, cv.width, cv.height).data, N = cv.width, M = cv.height, ins = new Uint8Array(N * M);
      for (let i = 0; i < N * M; i++) ins[i] = im[i * 4 + 3] > 127 ? 1 : 0;
      const RS = R * SS;
      for (let y = 0; y < chh; y++) for (let x = 0; x < cw; x++) {
        const px = Math.floor((x + 0.5) * SS), py = Math.floor((y + 0.5) * SS), me = ins[py * N + px]; let best = RS * RS;
        for (let q = Math.max(0, py - RS); q < Math.min(M, py + RS); q++) { const dy = (q - py) * (q - py); if (dy >= best) continue; for (let p = Math.max(0, px - RS); p < Math.min(N, px + RS); p++) if (ins[q * N + p] !== me) { const e = dy + (p - px) * (p - px); if (e < best) best = e; } }
        const v = 0.5 + ((me ? 1 : -1) * Math.sqrt(best)) / RS / 2, o = ((Y + y) * W + X + x) * 4; atlas[o] = atlas[o + 1] = atlas[o + 2] = Math.round(v * 255); atlas[o + 3] = 255;
      }
      g[ch] = [m.width / SS / EM, X, Y, cw, chh, -(l + PAD) / EM, (a + PAD) / EM].map((v) => Math.round(v * 1e4) / 1e4);
      X += cw; rowH = Math.max(rowH, chh);
    }
    out.push({ name: f.f, cap: Math.round(cap * 1e4) / 1e4, g });
  }
  const used = Y + rowH; if (used > H) throw new Error('atlas taştı ' + used);
  for (let i = 3; i < atlas.length; i += 4) atlas[i] = 255;
  const HH = Math.ceil(used / 4) * 4, cv = document.createElement('canvas'); cv.width = W; cv.height = HH; cv.getContext('2d').putImageData(new ImageData(atlas, W, H), 0, 0);
  return { png: cv.toDataURL('image/png').split(',')[1], json: { w: W, h: HH, em: EM, fonts: out } };
}, { fonts, CHARS });
await b.close();
writeFileSync(join(here, '../font/sdf.png'), Buffer.from(res.png, 'base64')); writeFileSync(join(here, '../font/sdf.json'), JSON.stringify(res.json));
console.log(res.json.w, res.json.h, res.png.length * 0.75 / 1024 | 0, 'KB');
