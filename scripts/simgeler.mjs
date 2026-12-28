// Ana ekran simgelerini ve bağlantı önizlemesini üretir: client/public/simge-*.png, onizleme.jpg.
//   node scripts/simgeler.mjs [oyundan bir ekran görüntüsü]      resim verilmezse giriş ekranındaki sokak kullanılır (geçici)
// Önizlemenin son resmi hazır olunca (1200x630 ya da daha büyük, 1,9:1) yolu ver; tabela üstüne kendisi gelir. "--duz" tabelasız bırakır.
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const at = (p) => fileURLToPath(new URL(`../client/${p}`, import.meta.url));
const plain = process.argv.includes('--duz');
const from = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? at('src/ui/resim/gunduz.webp');

// The B of the browser tab, on the enamel of a road sign.
const B = 'M10 7h7.5a4.6 4.6 0 0 1 2.6 8.4A5 5 0 0 1 18 25h-8zm4 3.6v3.6h2.6a1.8 1.8 0 0 0 0-3.6zm0 7v3.8h3.2a1.9 1.9 0 0 0 0-3.8z';
const icon = (px) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 32 32"><rect width="32" height="32" fill="#0b4da2"/><path d="${B}" fill="#fff"/></svg>`)).png({ compressionLevel: 9 });
for (const px of [180, 192, 512]) await icon(px).toFile(at(`public/simge-${px}.png`));

// Letters come from the system here; the picture for good is taken in the game, where the right ones are.
const sign = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#061022" stop-opacity=".55"/><stop offset=".7" stop-color="#061022" stop-opacity="0"/></linearGradient></defs>
  <rect width="1200" height="630" fill="url(#g)"/>
  <rect x="64" y="150" width="560" height="330" rx="30" fill="#0b4da2"/><rect x="73" y="159" width="542" height="312" rx="22" fill="none" stroke="#fff" stroke-width="5"/>
  <g font-family="Bahnschrift, 'Arial Narrow', Arial, sans-serif" fill="#fff"><text x="108" y="306" font-size="138" font-weight="700">BİGA</text><text x="110" y="366" font-size="42" font-weight="600">Oyuna çevirdik.</text><text x="110" y="424" font-size="42" font-weight="600" fill="#ffc845">Kendi sokağını bul.</text></g>
  <text x="1184" y="616" text-anchor="end" font-family="Arial, sans-serif" font-size="17" fill="#fff" stroke="#000" stroke-opacity=".45" stroke-width="3" paint-order="stroke">© OpenStreetMap katkıda bulunanlar, Overture Maps, Esri</text>
</svg>`;
const p = sharp(from).resize(1200, 630, { fit: 'cover', position: 'attention' });
await (plain ? p : p.composite([{ input: Buffer.from(sign) }])).jpeg({ quality: 84, mozjpeg: true }).toFile(at('public/onizleme.jpg'));
console.log('simge-180/192/512.png ve onizleme.jpg yazıldı');
