// Malzeme setlerini üretir: nice -n 19 node tools/textures/yap.mjs [ad ...] (boş: hepsi). Çıktı client/public/tex/pbr/{1024,512}, tablo client/src/world/pbr.ts içindeki PBR.
// <ad>-c.webp renk; <ad>-n.webp gri, yan yana [nx | ny]; <ad>-o.webp gri, yan yana [AO | pürüzlülük | yükseklik]. (WebP renk kanallarını yarı çözünürlükte tutar, normal bozulmasın diye gri.)
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { N, aoOf, blur, heal, hex, mean, noise, norm01, normalOf, plane, readColor, readGrey, readNormal, rng, seam, toSrgb } from './goruntu.mjs';
import { fetchSet } from './indir.mjs';
import { SETS } from './setler.mjs';
import { YAP } from './yapisal.mjs';

sharp.concurrency(2);
const at = (p) => fileURLToPath(new URL(p, import.meta.url)), OUT = at('../../client/public/tex/pbr/'), TAB = at('tablo.json'), PX = N * N;
const table = existsSync(TAB) ? JSON.parse(readFileSync(TAB)) : {};
const lum = (c) => { const o = plane(); for (let i = 0; i < PX; i++) o[i] = 0.2126 * c[0][i] + 0.7152 * c[1][i] + 0.0722 * c[2][i]; return o; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Derzle ayrılmış blokların parlaklığını birbirine yaklaştırır; göze batan (tekrarı ele veren) blok kalmaz. */
function evenBlocks(c, h, spread, seed) {
  const b = blur(h, 40), d = norm01(h.map((v, i) => v - b[i])), id = new Int32Array(PX), L = lum(c), r = rng(seed), gain = plane(), w = plane(), avg = mean(L); let n = 0;
  for (let s = 0; s < PX; s++) {
    if (id[s] || d[s] < 0.5) continue;
    const q = [s]; id[s] = ++n; let t = 0;
    for (let k = 0; k < q.length; k++) { const p = q[k], x = p % N, y = (p - x) / N; t += L[p]; for (const e of [y * N + ((x + 1) & 1023), y * N + ((x + 1023) & 1023), ((y + 1) & 1023) * N + x, ((y + 1023) & 1023) * N + x]) if (!id[e] && d[e] >= 0.5) { id[e] = n; q.push(e); } }
    if (q.length < 300 || q.length > PX / 20) { continue; }
    const g = (avg / (t / q.length)) * (1 + (r() * 2 - 1) * spread); for (const p of q) { gain[p] = g; w[p] = 1; }
  }
  const g2 = blur(gain, 3), w2 = blur(w, 3);
  for (let i = 0; i < PX; i++) { const g = w[i] ? gain[i] : w2[i] > 0.02 ? g2[i] / w2[i] : 1; for (const p of c) p[i] *= g; }
  return n;
}
/** Düzgün ızgaradaki her plakanın ortalama rengini eşitler, küçük bir fark bırakır. */
function evenGrid(c, [nx, ny, spread, ox, oy], seed) {
  const r = rng(seed), t = c.map(mean), cell = (i, j) => (Math.floor(((((j - oy) % N) + N) % N) * ny / N) * nx) + Math.floor(((((i - ox) % N) + N) % N) * nx / N);
  const s = c.map(() => new Float64Array(nx * ny)), n = new Float64Array(nx * ny);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = cell(i, j); n[k]++; for (let q = 0; q < 3; q++) s[q][k] += c[q][j * N + i]; }
  const f = Float32Array.from({ length: nx * ny }, () => 1 + (r() * 2 - 1) * spread);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = cell(i, j); for (let q = 0; q < 3; q++) c[q][j * N + i] *= (t[q] / (s[q][k] / n[k])) * f[k]; }
}
function grade(c, s) {
  const target = hex(s.renk);
  if (s.duz) { const a = c.map(mean); c = c.map((p, k) => { const b = blur(p, 90); return p.map((v, i) => v * (1 - s.duz + s.duz * a[k] / Math.max(b[i], 1e-4))); }); }
  const L = lum(c), m = mean(L), doy = s.doy ?? 1, kon = s.kon ?? 1, a = c.map(mean);
  // Karşıtlık parlaklıkta üs olarak, doygunluk ortalama renge göre sapmada.
  c = c.map((p, k) => p.map((v, i) => { const l = L[i] / m, e = kon === 1 ? l : l ** kon; return target[k] * Math.max(0, e * (1 + (v / a[k] / Math.max(l, 1e-4) - 1) * doy)); }));
  return c.map((p, k) => { let o = p; for (let q = 0; q < 3; q++) { const g = target[k] / mean(o); o = o.map((v) => Math.min(1, v * g)); } return o; });
}
async function build(name) {
  const s = SETS[name], d = await fetchSet(s.src), seed = s.tohum ?? [...name].reduce((a, x) => a * 31 + x.charCodeAt(0), 7);
  let c = await readColor(d), [nx, ny] = await readNormal(d), ro = (await readGrey(d, 'rough')) ?? plane(0.8), h = (await readGrey(d, 'height')) ?? plane(0.5), ao = await readGrey(d, 'ao');
  if (seed === 9) { c = c.map((p) => p.slice().reverse()); nx = nx.map((v) => -v).reverse(); ny = ny.map((v) => -v).reverse(); ro.reverse(); h.reverse(); ao?.reverse(); }
  ao ??= aoOf(h.map((v) => v * 0.004), s.m);
  let blocks = 0;
  if (s.bloklar) blocks = evenBlocks(c, h, s.bloklar, seed);
  if (s.tavan) { // göze batan açık ve koyu parçaları törpüle: yerel parlaklık ortalamanın [alt, üst] katını aşmaz
    const L = lum(c), a = mean(L), [r, lo, hi] = s.tavan, b = blur(L, r); for (let i = 0; i < PX; i++) { const v = b[i] / a, g = clamp(v, lo, hi) / v; if (g !== 1) for (const p of c) p[i] *= g; }
  }
  if (s.izgara) evenGrid(c, s.izgara, seed);
  if (s.nk) { nx = nx.map((v) => v * s.nk); ny = ny.map((v) => v * s.nk); }
  c = grade(c, s);
  if (s.tane) { const a = noise(seed + 1, 200), b = noise(seed + 2, 80); for (let i = 0; i < PX; i++) { const g = Math.max(0.5, 1 + s.tane * (a[i] * 0.6 + b[i])); for (const p of c) p[i] *= g; ro[i] = clamp(ro[i] + 0.12 + a[i] * 0.03, 0, 1); } const [ax, ay] = normalOf(a.map((v, i) => v * 0.0002 + b[i] * 0.0002), s.m); for (let i = 0; i < PX; i++) { nx[i] += ax[i]; ny[i] += ay[i]; } } // fazla pürüzsüz fotoğrafa taş tanesi
  if (s.derz) { // plaka derzi: kaynakta silik, 4 mm koyu ve alçak çizgi
    const [gx, gy, , ox, oy] = s.izgara, hz = plane();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const f = (v, o, n) => { const t = (((v - o) * n / N) % 1 + 1) % 1; return Math.min(t, 1 - t) * s.m / n; }; hz[j * N + i] = Math.min(f(i, ox, gx), f(j, oy, gy)); }
    const rel = hz.map((e) => 0.004 * clamp((e - 0.001) / 0.005, 0, 1)), [ax, ay] = normalOf(rel, s.m);
    for (let i = 0; i < PX; i++) { const k = clamp((hz[i] - 0.0015) / 0.003, 0, 1); for (const p of c) p[i] *= 0.42 + 0.58 * k; nx[i] += ax[i]; ny[i] += ay[i]; ao[i] *= 0.55 + 0.45 * k; h[i] = h[i] * 0.3 + rel[i] * 170; }
  }
  if (s.yap) ({ c, nx, ny, ro, h, ao } = YAP[s.yap]({ c, nx, ny, ro, h, ao, s, seed }));
  if (s.aoc) c = c.map((p) => p.map((v, i) => v * (1 - s.aoc + s.aoc * ao[i])));
  h = norm01(h);
  for (let i = 0; i < PX; i++) { const l = Math.hypot(nx[i], ny[i]); if (l > 0.95) { nx[i] *= 0.95 / l; ny[i] *= 0.95 / l; } }
  let L = lum(c), sm = seam(L), sh = seam(h), healed = '';
  if (s.serbest && Math.max(...sm) > 1.8) { const f = (a) => heal(a); c = c.map(f); nx = f(nx); ny = f(ny); ro = f(ro); h = f(h); ao = f(ao); healed = ` onarıldı ${sm.map((v) => v.toFixed(1))}`; sm = seam(lum(c)); }
  const avg = c.map((p) => +mean(p).toFixed(4)), bytes = {};
  for (const size of [N, 512]) {
    const dir = `${OUT}${size}/`; mkdirSync(dir, { recursive: true }); const k = N / size, P = size * size, q = size === N ? 0 : 4;
    const down = (a) => { if (k === 1) return a; const o = new Float32Array(P); for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const p = j * 2 * N + i * 2; o[j * size + i] = (a[p] + a[p + 1] + a[p + N] + a[p + N + 1]) / 4; } return o; };
    const rgb = Buffer.alloc(P * 3), cs = c.map(down); for (let i = 0; i < P; i++) for (let j = 0; j < 3; j++) rgb[i * 3 + j] = Math.round(clamp(toSrgb(cs[j][i]), 0, 1) * 255);
    const pack = (list) => { const w = list.length, o = Buffer.alloc(P * w); list.forEach((a, n) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) o[(y * w + n) * size + x] = Math.round(clamp(a[y * size + x], 0, 1) * 255); }); return sharp(o, { raw: { width: size * w, height: size, channels: 1 } }); };
    let cut = 0; const files = () => ({ c: sharp(rgb, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: (s.q ?? 74) + q - cut, smartSubsample: true, effort: 4 }), n: pack([nx, ny].map((a) => down(a).map((v) => v * 0.5 + 0.5))).webp({ quality: (s.qn ?? 68) + q - cut, effort: 4 }), o: pack([ao, ro, h].map(down)).webp({ quality: 55 + q - cut, effort: 4 }) });
    for (; ; cut += 14) { bytes[size] = 0; for (const [x, f] of Object.entries(files())) { await f.toFile(`${dir}${name}-${x}.webp`); bytes[size] += statSync(`${dir}${name}-${x}.webp`).size; } if (bytes[size] < 850 * size || cut > 40) break; } // ince taneli setler çok yer tutar, kalite iner
  }
  table[name] = { m: s.m, avg, rough: +mean(ro).toFixed(3), ...(s.tint ? { tint: true } : {}), ...(s.serbest ? { free: true } : {}), src: s.src, bytes, seam: [...sm, ...sh].map((v) => +v.toFixed(2)) };
  console.log(name.padEnd(14), `${(bytes[N] / 1024).toFixed(0)}+${(bytes[512] / 1024).toFixed(0)} KB`, 'dikiş', table[name].seam.join(' '), blocks ? `blok ${blocks}` : '', healed);
}
const want = process.argv.slice(2), names = want.length ? want : Object.keys(SETS), ts = at('../../client/src/world/pbr.ts');
let order = [];
/** Tablo her setten sonra yazılır; yan yana çalışan üretimler birbirinin satırını korur. */
function save(n) {
  const t = existsSync(TAB) ? JSON.parse(readFileSync(TAB)) : {}; if (n) t[n] = table[n]; Object.assign(table, t); order = Object.keys(SETS).filter((k) => table[k]);
  writeFileSync(TAB, JSON.stringify(Object.fromEntries(order.map((k) => [k, table[k]])), null, 1));
  if (!existsSync(ts)) return;
  const rows = order.map((k) => { const r = table[k]; return `  ${k}: { m: ${r.m}, avg: [${r.avg.join(', ')}], rough: ${r.rough}${r.tint ? ', tint: true' : ''}${r.free ? ', free: true' : ''} },`; }).join('\n');
  const old = readFileSync(ts, 'utf8'), txt = old.replace(/(\/\/ <tablo>[^\n]*\n)[\s\S]*?(\n *\/\/ <\/tablo>)/, (_, a, b) => a + rows + b); if (txt !== old) writeFileSync(ts, txt);
}
for (const n of names) { await build(n); save(n); }
save();
const NAMES = { ph: ['Poly Haven', 'https://polyhaven.com/a/'], acg: ['ambientCG', 'https://ambientcg.com/a/'] };
const md = at('../../client/public/tex/KAYNAK.md'), body = `| Malzeme | Kaynak | Set |\n|---|---|---|\n${order.map((n) => { const [k, i] = table[n].src.split(':'); return `| \`${n}\`${SETS[n].yap ? ' (biçimi `tools/textures/yapisal.mjs` üretir, yüzeyi fotoğraf)' : ''} | ${NAMES[k][0]} | [${i}](${NAMES[k][1]}${i}) |`; }).join('\n')}`;
const old = existsSync(md) ? readFileSync(md, 'utf8') : '# Doku kaynakları\n\nHepsi CC0.\n', block = `<!-- pbr -->\n## Malzemeler (\`tex/pbr/\`)\n\n${body}\n<!-- /pbr -->`;
writeFileSync(md, /<!-- pbr -->/.test(old) ? old.replace(/<!-- pbr -->[\s\S]*?<!-- \/pbr -->/, () => block) : `${old.trimEnd()}\n\n${block}\n`);
const sum = (k) => (order.reduce((a, n) => a + table[n].bytes[k], 0) / 1048576).toFixed(1); console.log(`${order.length} set, 1024: ${sum(1024)} MB, 512: ${sum(512)} MB`);
