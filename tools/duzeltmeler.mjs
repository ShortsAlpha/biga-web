// Oyunda yazılanları açık olan sunucudan alır, docs/duzeltmeler.json dosyasına yazar: ziyaretçilerin "Burası böyle değil" notlarından
// kabul edilenler (sokak adları "roadNames" biçiminde) ve arkadaşların "Binayı düzelt" ile yazdıkları.
//   node tools/duzeltmeler.mjs                                    (http://127.0.0.1:5291)
//   node tools/duzeltmeler.mjs https://biga.magalar.com
//   node tools/duzeltmeler.mjs https://biga.magalar.com --hepsi   kabul edilmemişler de
//   node tools/duzeltmeler.mjs https://biga.magalar.com --bitti   yayından sonra: dosyada duran kabul edilmişleri "bitti" yapar
//   node tools/duzeltmeler.mjs https://biga.magalar.com --sokaklar yayından sonra: sokağı haritada artık yazdıkları adı taşıyan notları "bitti" yapar
//                                                                  (--kuru: yalnız gösterir)
//   --dosya=<yol>  docs/duzeltmeler.json yerine
// Anahtarları ortam değişkeninden ya da .dev.vars dosyasından okur, hiçbir yere yazmaz: notlar için ARAC_ANAHTARI, arkadaşların
// yazdıkları için davet anahtarı ROOM_CODE. Yalnız --bitti ve --sokaklar bir şey değiştirir. Node 22.18 ya da yenisi.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { LINE, asProtocol } from '../shared/davet.ts';
import { exportFixes, exportNotes, roadNames } from '../shared/fixes.ts';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const stop = (text) => { console.error(text); process.exit(1); };
const from = (process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'http://127.0.0.1:5291').replace(/\/$/, '');
const has = (flag) => process.argv.includes(flag);
const secret = (name) => process.env[name] ?? (fs.existsSync(path.join(root, '.dev.vars')) ? read('.dev.vars').match(new RegExp(`^${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|(.*))$`, 'm'))?.slice(1).find((v) => v !== undefined)?.trim() : undefined);
const file = process.argv.find((a) => a.startsWith('--dosya='))?.slice(8) || path.join(root, 'docs/duzeltmeler.json');

const toolKey = secret('ARAC_ANAHTARI');
if (!toolKey) stop('Notların anahtarı yok: .dev.vars ya da ARAC_ANAHTARI gerekli.');
const ask = async (body) => {
  const r = await fetch(`${from}/api/arac/notlar`, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${toolKey}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(20_000) }).catch(() => stop(`Sunucuya bağlanılamadı: ${from}`));
  if (!r.ok) stop(r.status === 403 ? 'Sunucu ARAC_ANAHTARI değerini tanımıyor.' : `Sunucu cevap vermedi (${r.status}).`);
  return r.json();
};

if (has('--bitti')) {
  if (!fs.existsSync(file)) stop(`${file} yok: önce listeyi çek, düzelt, yayınla.`);
  // Sonradan kabul edilenler o yayında yoktu; onlara dokunulmaz.
  const ids = JSON.parse(fs.readFileSync(file, 'utf8')).ziyaretciler.notlar.filter((n) => n.durum === 'kabul').map((n) => n.kimlik);
  console.log(`${(await ask({ ids, h: 'bitti' })).degisen} not "bitti" oldu.`);
  process.exit(0);
}

if (has('--sokaklar')) {
  const { answered } = await import('./lib/sokaknot.mjs');
  const { roads } = JSON.parse(read('client/public/world/world.json'));
  const done = answered((await ask()).notlar, roads);
  for (const n of done) console.log(`  ${n.y}: ${n.ad}`);
  console.log(`${has('--kuru') || !done.length ? done.length : (await ask({ ids: done.map((n) => n.id), h: 'bitti' })).degisen} sokak adı notu ${has('--kuru') ? 'cevaplanmış sayılırdı' : '"bitti" oldu'}.`);
  process.exit(0);
}

/** Arkadaşların yazdıkları, bir oyuncu gibi bağlanıp sorarak. */
const friends = (key) => new Promise((done) => {
  const v = Number(read('shared/protocol.ts').match(/PROTOCOL = (\d+)/)[1]);
  const ws = new WebSocket(`${from.replace(/^http/, 'ws')}/api/ws`, [LINE, asProtocol(key)]);
  const timer = setTimeout(() => stop('Sunucu cevap vermedi.'), 15_000);
  ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v, name: 'Düzeltme listesi', color: '#6d7783', woman: false, sid: randomUUID(), b: 'dev' }));
  ws.onerror = () => stop(`Sunucuya bağlanılamadı: ${from}`);
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t === 'err') stop(m.code === 'surum' ? 'Sunucu başka bir sürümde.' : m.code === 'davet' ? 'Sunucu davet anahtarını tanımıyor.' : `Sunucu kapıda durdurdu: ${m.code}`);
    if (m.t === 'welcome') ws.send(JSON.stringify({ t: 'fixes' }));
    if (m.t !== 'fixes') return;
    clearTimeout(timer);
    ws.onerror = null;
    ws.close(1000);
    done(m.list);
  };
});

const { notlar } = await ask();
const notes = has('--hepsi') ? notlar : notlar.filter((n) => n.h === 'kabul');
const code = secret('ROOM_CODE');
const list = code ? await friends(code) : [];
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify({ ...exportFixes(list, Date.now()), ziyaretciler: exportNotes(notes) }, null, 2) + '\n');
console.log(`${notes.length} ziyaretçi notu, ${list.length} arkadaş düzeltmesi: ${path.relative(root, file)}${code ? '' : ' (davet anahtarı yok, arkadaşların yazdıkları alınmadı)'}`);
const names = Object.entries(roadNames(notes));
if (names.length) {
  // Yalnız gösterir; dosyaya eklemek ve haritayı yeniden kurmak elle yapılır.
  const have = JSON.parse(read('tools/overrides.json')).roadNames ?? {};
  console.log('Kabul edilen sokak adları, tools/overrides.json içindeki "roadNames" için:');
  for (const [id, ad] of names) console.log(`    ${JSON.stringify(id)}: ${JSON.stringify(ad)},${id in have ? `   // zaten var: ${JSON.stringify(have[id])}` : ''}`);
}
const waits = notlar.filter((n) => n.k === 'kaldir' && n.h === 'yeni');
if (waits.length) console.log(`Bakılmamış kaldırma isteği: ${waits.map((n) => n.s || n.now?.name || n.b || 'adsız yer').join(', ')}`);
