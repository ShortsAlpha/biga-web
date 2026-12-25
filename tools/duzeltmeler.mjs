// Oyunda "Binayı düzelt" ile yazılanları açık olan sunucudan alır, docs/duzeltmeler.json dosyasına yazar.
//   node tools/duzeltmeler.mjs                      (http://127.0.0.1:5291)
//   node tools/duzeltmeler.mjs http://127.0.0.1:8795
// Davet anahtarını ROOM_CODE ortam değişkeninden ya da .dev.vars dosyasından okur, hiçbir yere yazmaz. Node 22.18 ya da yenisi.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { exportFixes } from '../shared/fixes.ts';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const stop = (text) => { console.error(text); process.exit(1); };
const from = process.argv[2] ?? 'http://127.0.0.1:5291';
const key = process.env.ROOM_CODE ?? (fs.existsSync(path.join(root, '.dev.vars')) ? read('.dev.vars').match(/^ROOM_CODE\s*=\s*(?:"([^"]*)"|'([^']*)'|(.*))$/m)?.slice(1).find((v) => v !== undefined)?.trim() : undefined);
if (!key) stop('Davet anahtarı yok: .dev.vars ya da ROOM_CODE gerekli.');
const v = Number(read('shared/protocol.ts').match(/PROTOCOL = (\d+)/)[1]);

const list = await new Promise((done) => {
  const ws = new WebSocket(`${from.replace(/^http/, 'ws').replace(/\/$/, '')}/api/ws`);
  const timer = setTimeout(() => stop('Sunucu cevap vermedi.'), 15_000);
  // Like a player who only looks in; the room says hello and goodbye to him.
  ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v, key, name: 'Düzeltme listesi', color: '#6d7783', woman: false, sid: randomUUID(), b: 'dev' }));
  ws.onerror = () => stop(`Sunucuya bağlanılamadı: ${from}`);
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t === 'err') stop(m.code === 'surum' ? 'Sunucu başka bir sürümde.' : `Sunucu kapıda durdurdu: ${m.code}`);
    if (m.t === 'welcome' && !m.friend) stop('Sunucu bu anahtarı tanımıyor.');
    if (m.t === 'welcome') ws.send(JSON.stringify({ t: 'fixes' }));
    if (m.t !== 'fixes') return;
    clearTimeout(timer);
    ws.onerror = null;
    ws.close(1000);
    done(m.list);
  };
});
const file = path.join(root, 'docs/duzeltmeler.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify(exportFixes(list, Date.now()), null, 2) + '\n');
console.log(`${list.length} düzeltme: docs/duzeltmeler.json`);
