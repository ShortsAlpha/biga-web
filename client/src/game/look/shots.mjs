/** Sheets of looks: node client/src/game/look/shots.mjs [set:part:columns:width:height ...]. One headless browser and an own web server, both closed at the end. */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { browser, sleep } from '../../../../tests/cdp.mjs';

const out = 'client/src/game/look/ekran';
mkdirSync(out, { recursive: true });
const wanted = process.argv.slice(2);
const sheets = (wanted.length ? wanted : ['hazir:tam:6:200:300', 'hazir:bas:6:200:200', 'is:tam:4:220:330']).map((s) => s.split(':'));
const port = await new Promise((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'client/src/game/npc/vite.config.ts', '--bypass-lock'], { stdio: 'ignore', env: { ...process.env, WEB_PORT: String(port), CI: '1' } });
const orphan = () => spawnSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='chrome.exe' and ParentProcessId=${process.pid}" | ForEach-Object { taskkill /PID $_.ProcessId /T /F }`], { stdio: 'ignore' });
let b;
const close = async () => {
  await Promise.race([b?.close(), sleep(5000)]);
  orphan();
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(vite.pid), '/T', '/F'], { stdio: 'ignore' });
  else vite.kill();
};
try {
  const page = `http://127.0.0.1:${port}/src/game/look/deneme.html`;
  for (let i = 0; i < 480 && !(await fetch(page).then((r) => r.ok, () => false)); i++) await sleep(250);
  const seen = new Set();
  const warm = async (path) => {
    if (seen.has(path)) return;
    seen.add(path);
    const text = await fetch(`http://127.0.0.1:${port}${path}`).then((r) => r.text(), () => '');
    await Promise.all([...text.matchAll(/(?:from|import)\s*\(?\s*["'](\/[^"']+)["']/g)].map((m) => warm(m[1])));
  };
  await warm('/src/game/look/deneme.ts');
  b = await browser({ width: 1360, height: 900 });
  setTimeout(async () => { console.error('süre doldu'); await close(); process.exit(1); }, 150_000);
  const p = await b.page(page);
  await p.until('window.__look', 60_000);
  for (const [set, part, columns, w, h] of sheets) {
    const ms = await p.run(`__look.sheet(${JSON.stringify(set)}, ${JSON.stringify(part)}, ${columns}, ${w}, ${h})`);
    const height = await p.run(`document.querySelector('#liste').scrollHeight`);
    await p.size(Math.max(400, (Number(w) + 10) * Number(columns) + 10), Math.min(2400, height));
    await p.run(`document.querySelector('#canli').style.opacity = 0`);
    await sleep(150);
    await p.shot(`${out}/${set}-${part}.png`);
    console.log(set, part, `${Math.round(ms)} ms / resim`);
  }
  console.log('terzi', p.errors.filter((x) => /Kıyafet|Terzi/.test(x)).slice(0, 2).join(' | ').slice(0, 900) || 'uyarı yok', '|', await p.run(`performance.getEntriesByName('terzi-sayfada').length ? 'sayfada dikildi' : 'işçide dikildi'`));
  const e = p.errors.filter((x) => !/GPU stall/.test(x));
  if (e.length) console.log('KONSOL', e.slice(0, 4).join('\n').slice(0, 1800));
} catch (e) {
  console.error(String(e?.stack ?? e).slice(0, 1800));
} finally {
  await close();
}
process.exit(0);
