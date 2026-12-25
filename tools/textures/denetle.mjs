// Üretilen dosyaların son denetimi: boy, ortalama renk tabloyla uyuşuyor mu, dikiş oranı. node denetle.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs'; import { fileURLToPath } from 'node:url'; import sharp from 'sharp';
import { SETS } from './setler.mjs'; import { toLin } from './goruntu.mjs';
const T = JSON.parse(readFileSync(new URL('tablo.json', import.meta.url))), dir = fileURLToPath(new URL('../../client/public/tex/pbr/', import.meta.url)); let bad = 0;
for (const n of Object.keys(SETS)) {
  if (!T[n]) { console.log('EKSİK', n); bad++; continue; }
  for (const s of [1024, 512]) {
    const { data: d, info } = await sharp(`${dir}${s}/${n}-c.webp`).raw().toBuffer({ resolveWithObject: true }), c = info.channels, a = [0, 0, 0];
    for (let i = 0; i < s * s; i++) for (let k = 0; k < 3; k++) a[k] += toLin(d[i * c + k] / 255);
    const e = Math.max(...a.map((v, k) => Math.abs(v / (s * s) / T[n].avg[k] - 1))), N = await sharp(`${dir}${s}/${n}-n.webp`).metadata(), O = await sharp(`${dir}${s}/${n}-o.webp`).metadata();
    if (e > 0.04 || info.width !== s || N.width !== s * 2 || O.width !== s * 3) { console.log('HATA', n, s, 'renk sapması', e.toFixed(3), info.width, N.width, O.width); bad++; }
  }
}
const size = (s) => readdirSync(dir + s).reduce((t, f) => t + statSync(`${dir}${s}/${f}`).size, 0) / 1048576;
console.log(bad ? `${bad} sorun` : 'tamam', Object.keys(SETS).length, 'set, 1024:', size(1024).toFixed(1), 'MB, 512:', size(512).toFixed(1), 'MB, dosya', readdirSync(dir + 1024).length);
