// Telefonun küçük resimleri: uydu görüntüsü iki parça hâlinde (bütün şehir ve çarşı), yaprak ve eğim sayfaları yarı boyda.
// Uydu parçaları açıldığında 400 MB tutar, telefon bunu kaldırmaz. Harita ya da bitki resimleri değişince yeniden:
//   cd tools && node telefon.mjs
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const sharp = createRequire(join(process.cwd(), 'x.js'))('sharp');
const acik = fileURLToPath(new URL('../client/public/', import.meta.url)), dunya = join(acik, 'world');
const { sat } = JSON.parse(readFileSync(join(dunya, 'world.json'), 'utf8'));
const EN = 2048;
const bitti = (f) => console.log(`${f.slice(acik.length)} ${(statSync(f).size / 1024).toFixed(0)} KB`);

// `node telefon.mjs bitki`: yalnız yapraklar; `node telefon.mjs uydu`: yalnız uydu (build.mjs her üretimin sonunda bunu koşar).
for (const res of process.argv[2] === 'bitki' ? [] : ['low', 'high']) {
  const l = sat.filter((s) => s.res === res && existsSync(join(dunya, s.file)));
  if (!l.length) continue;
  const x0 = Math.min(...l.map((s) => s.minX)), z0 = Math.min(...l.map((s) => s.minZ)), x1 = Math.max(...l.map((s) => s.maxX)), z1 = Math.max(...l.map((s) => s.maxZ));
  const k = EN / Math.max(x1 - x0, z1 - z0), [w, h] = [Math.round((x1 - x0) * k), Math.round((z1 - z0) * k)];
  // Parçalar yarım piksel taşar ki aralarında çizgi kalmasın; resim olmayan yer saydam kalır, orada kaba görüntü durur.
  const parca = await Promise.all(l.map(async (s) => {
    const left = Math.max(0, Math.floor((s.minX - x0) * k)), top = Math.max(0, Math.floor((s.minZ - z0) * k));
    const width = Math.min(w - left, Math.ceil((s.maxX - s.minX) * k) + 1), height = Math.min(h - top, Math.ceil((s.maxZ - s.minZ) * k) + 1);
    return { input: await sharp(join(dunya, s.file)).resize(width, height, { fit: 'fill', kernel: 'lanczos3' }).png().toBuffer(), left, top };
  }));
  const f = join(dunya, `sat/telefon-${res}.webp`);
  await sharp({ create: { width: w, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(parca).webp({ quality: 74, alphaQuality: 90, effort: 5 }).toFile(f);
  bitti(f);
}
for (const n of process.argv[2] === 'uydu' ? [] : ['yaprak', 'egim']) {
  const f = join(acik, `tex/bitki/${n}-kucuk.webp`), from = join(acik, `tex/bitki/${n}.webp`);
  const GOZ = 5, YENI = 256, m = await sharp(from).metadata(), en = m.width / GOZ;
  // Bölme bölme küçültülür: komşu yaprak kenardan sızmaz. Renk ile saydamlık ayrı: saydam yerin altındaki yeşil kaybolursa yaprakların
  // çevresinde uzaktan siyah çizgi çıkar. WebP tam saydam pikselin rengini atar, bu yüzden en düşük değer 1'dir.
  const N = GOZ * YENI, k = m.hasAlpha ? 4 : 3, out = Buffer.alloc(N * N * k);
  for (let j = 0; j < GOZ; j++) for (let i = 0; i < GOZ; i++) {
    const goz = () => sharp(from).extract({ left: i * en, top: j * en, width: en, height: en }), kucult = (q) => q.resize(YENI, YENI, { kernel: 'lanczos3' }).raw().toBuffer();
    const ham = await goz().raw().toBuffer(), px = ham.length / k, renk = Buffer.alloc(px * 3), alfa = Buffer.alloc(px);
    for (let p = 0; p < px; p++) { ham.copy(renk, p * 3, p * k, p * k + 3); if (k === 4) alfa[p] = ham[p * 4 + 3]; }
    const r = await kucult(sharp(renk, { raw: { width: en, height: en, channels: 3 } })), a = k === 4 ? await sharp(alfa, { raw: { width: en, height: en, channels: 1 } }).resize(YENI, YENI, { kernel: 'lanczos3' }).extractChannel(0).raw().toBuffer() : null;
    for (let y = 0; y < YENI; y++) for (let x = 0; x < YENI; x++) { const p = y * YENI + x, o = ((j * YENI + y) * N + i * YENI + x) * k; r.copy(out, o, p * 3, p * 3 + 3); if (a) out[o + 3] = Math.max(1, a[p]); }
  }
  await sharp(out, { raw: { width: N, height: N, channels: k } }).webp({ quality: 82, alphaQuality: 100, effort: 5 }).toFile(f);
  bitti(f);
}
