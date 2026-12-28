/** Pictures of the people in the running game, as a player sees them: node client/src/game/npc/oyun.mjs [dusuk|orta|yuksek] [name ...]. Builds the site into a temporary folder; one headless browser. */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { browser, sleep } from '../../../../tests/cdp.mjs';

const quality = process.argv[2] ?? 'dusuk';
const out = 'client/src/game/npc/ekran';
mkdirSync(out, { recursive: true });
const now = () => new Date().toTimeString().slice(0, 8);
const port = await new Promise((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });
const dir = mkdtempSync(join(tmpdir(), 'biga-npc-'));
writeFileSync(join(dir, 'env'), "ROOM_CODE='deneme'\n");
mkdirSync(join(dir, 'site'));
const kill = (c) => c && (process.platform === 'win32' ? spawnSync('taskkill', ['/PID', String(c.pid), '/T', '/F'], { stdio: 'ignore' }) : c.kill('SIGKILL'));
const orphan = () => spawnSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='chrome.exe' and ParentProcessId=${process.pid}" | ForEach-Object { taskkill /PID $_.ProcessId /T /F }`], { stdio: 'ignore' });

/** The fish lane from the town's own data: `u` metres along the shops from the east, `d` out of them. */
const row = JSON.parse(readFileSync('client/public/world/world.json', 'utf8')).buildings.find((b) => b.id === 'e16').p;
const l = Math.hypot(row[2] - row[0], row[3] - row[1]);
const [tx, tz] = [(row[2] - row[0]) / l, (row[3] - row[1]) / l];
const lane = (u, d) => [row[0] + tx * u * l - tz * d, row[1] + tz * u * l + tx * d];
const view = ([x, z], [ax, az]) => [x, z, Math.atan2(x - ax, z - az)];
const SHOTS = [
  ['balik-gun-bati', 13, view(lane(0.3, 2), lane(0.62, 3.1))], ['balik-gun-dogu', 13, view(lane(0.78, 2), lane(0.4, 3.1))],
  ['balik-aksam-bati', 20, view(lane(0.3, 2), lane(0.62, 3.1))], ['balik-aksam-dogu', 20, view(lane(0.78, 2), lane(0.4, 3.1))],
  ['balikci-aksam', 19.6, view(lane(0.385, 2.1), lane(0.3038, 0.42))], ['oturan-aksam', 19.6, view(lane(0.42, 2.0), lane(0.474, 3.38))],
  ['istiklal-gece', 22, view([-20, 100], [-27, 102])], ['kahve-gece', 22, view([-21.5, 104], [-27.3, 102.5])], ['otobus-duragi-gece', 21.3, view([80, 52], [78, 46.6])],
].filter(([name]) => process.argv.length < 4 || process.argv.slice(3).some((w) => name.startsWith(w)));
let b;
let server;
const close = async () => {
  await Promise.race([b?.close(), sleep(5000)]);
  orphan();
  kill(server);
  try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* a temp folder */ }
};
try {
  const built = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--bypass-lock', '--outDir', join(dir, 'site')], { encoding: 'utf8' });
  if (built.status) throw new Error(built.stderr.slice(-1500));
  console.log('derlendi', now());
  server = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '--assets', join(dir, 'site'), '--port', String(port), '--inspector-port', '0', '--persist-to', join(dir, 'state'), '--env-file', join(dir, 'env')], { stdio: 'ignore', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } });
  for (let i = 0; i < 240 && (await fetch(`http://127.0.0.1:${port}/api/ws`).then((r) => r.status, () => 0)) !== 426; i++) await sleep(250);
  console.log('sunucu', await fetch(`http://127.0.0.1:${port}/api/ws`).then((r) => r.status, (x) => x.message), now());
  b = await browser({ width: 1024, height: 576 });
  setTimeout(async () => { console.error('süre doldu'); await close(); process.exit(1); }, 165_000);
  const p = await b.page(`http://127.0.0.1:${port}/?nolock=1&kalite=${quality}#davet=deneme`);
  console.log('sayfa', now());
  for (let i = 0; !(await p.run('!!window.__biga?.ready').catch(() => false)); i++) { if (i % 15 === 14) console.log(now(), (await p.run('document.body.innerText').catch(() => '-')).replace(/\s+/g, ' ').slice(0, 90), p.errors[0]?.slice(0, 200) ?? ''); await sleep(1000); }
  if (!(await p.run('__fakeLock'))) throw new Error('Sahte fare kilidi yok');
  console.log('oyun hazır', now());
  await p.run(`(async () => { const set = (n, v) => { const i = document.querySelector('input[name=' + n + ']'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); }; set('ad', 'Deneme'); await new Promise((r) => setTimeout(r, 80)); (document.querySelector('form button[type=submit]') ?? document.querySelector('form button')).click(); })()`);
  await p.until(`__biga.state().net === 'acik'`, 25_000).catch(async (e) => { throw new Error('giriş: ' + (await p.run('document.body.innerText + " | " + __biga.state().net')).replace(/\s+/g, ' ').slice(0, 300) + ' | sunucu ' + (await fetch(`http://127.0.0.1:${port}/api/ws`).then((r) => r.status, (x) => x.message)) + ' | ' + e.message.slice(0, 300)); });
  for (const [name, hour, at] of SHOTS) {
    await p.run(`__biga.setHour(${hour})`);
    await p.run(`__biga.teleport(${at.map((v) => v.toFixed(3)).join(', ')})`);
    await sleep(1800);
    await p.shot(`${out}/oyun-${quality}-${name}.png`);
    const s = await p.run('(() => { const s = __biga.state(); return [s.x, s.z, s.yaw].map((v) => +v.toFixed(1)).join(" ") + " " + (s.street || ""); })()');
    console.log(name, '|', s, '|', JSON.stringify(await p.run('__biga.stats()')).slice(0, 200));
  }
  const e = p.errors.filter((x) => !/GPU stall|WebSocket/.test(x));
  console.log(e.length ? 'KONSOL ' + e.slice(0, 3).join('\n').slice(0, 1200) : 'konsol temiz');
} catch (e) {
  console.error(String(e).slice(0, 1500));
} finally {
  await close();
}
process.exit(0);
