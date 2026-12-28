/** Looks in the running game: a player in one headless browser, his friends join over the real server from here. node client/src/game/look/oyun.mjs [dusuk|orta|yuksek] */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { browser, sleep } from '../../../../tests/cdp.mjs';

const quality = process.argv[2] ?? 'dusuk';
const out = 'client/src/game/look/ekran';
mkdirSync(out, { recursive: true });
const now = () => new Date().toTimeString().slice(0, 8);
const port = await new Promise((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });
const dir = mkdtempSync(join(tmpdir(), 'biga-npc-'));
writeFileSync(join(dir, 'env'), "ROOM_CODE='deneme'\n");
mkdirSync(join(dir, 'site'));
const kill = (c) => c && (process.platform === 'win32' ? spawnSync('taskkill', ['/PID', String(c.pid), '/T', '/F'], { stdio: 'ignore' }) : c.kill('SIGKILL'));
const orphan = () => spawnSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='chrome.exe' and ParentProcessId=${process.pid}" | ForEach-Object { taskkill /PID $_.ProcessId /T /F }`], { stdio: 'ignore' });

/** Codes of presets, from tests/look.test.ts and shared/look.ts; the last friend has a page from before looks existed. */
const FRIENDS = JSON.parse(process.env.GORUNUS ?? '[]');
/** Somebody without a browser: greets, stands where he is told and says what he is told to say. */
const PROTOCOL = Number(/PROTOCOL = (\d+)/.exec(readFileSync('shared/protocol.ts', 'utf8'))[1]);
const friend = (name, look, p) => new Promise((done, fail) => {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/api/ws`, ['biga', 'davet.deneme']);
  const say = (m) => ws.send(JSON.stringify(m));
  ws.onopen = () => say({ t: 'hello', v: PROTOCOL, name, color: '#c23b32', woman: false, sid: crypto.randomUUID(), b: 'dev', p, ...(look ? { look } : {}) });
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'err') fail(new Error(`${name} alınmadı: ${m.code}`)); if (m.t === 'welcome') (say({ t: 's', k: Date.now(), p, a: 0, v: [0, 0], tp: 1 }), done({ say, close: () => ws.close(1000), beat: setInterval(() => say({ t: 'ping', c: Date.now() }), 5000) })); };
});
let b;
let server;
let vite;
const web = process.env.DUZ ? await new Promise((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); }) : 0;
const close = async () => {
  await Promise.race([b?.close(), sleep(5000)]);
  orphan();
  kill(server);
  kill(vite);
  try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* a temp folder */ }
};
try {
  // The stand-in town needs no build: it comes from a web server of its own, with the room's server behind it.
  const built = process.env.DUZ ? { status: 0 } : spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--bypass-lock', '--outDir', join(dir, 'site')], { encoding: 'utf8' });
  if (built.status) throw new Error(built.stderr.slice(-1500));
  console.log('derlendi', now());
  server = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '--assets', join(dir, 'site'), '--port', String(port), '--inspector-port', '0', '--persist-to', join(dir, 'state'), '--env-file', join(dir, 'env')], { stdio: 'ignore', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } });
  for (let i = 0; i < 240 && (await fetch(`http://127.0.0.1:${port}/api/ws`).then((r) => r.status, () => 0)) !== 426; i++) await sleep(250);
  console.log('sunucu', await fetch(`http://127.0.0.1:${port}/api/ws`).then((r) => r.status, (x) => x.message), now());
  if (web) {
    vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'client/src/game/npc/vite.config.ts', '--bypass-lock'], { stdio: 'ignore', env: { ...process.env, WEB_PORT: String(web), API_PORT: String(port), CI: '1' } });
    for (let i = 0; i < 480 && !(await fetch(`http://127.0.0.1:${web}/`).then((r) => r.ok, () => false)); i++) await sleep(250);
    const seen = new Set();
    const warm = async (path) => {
      if (seen.has(path)) return;
      seen.add(path);
      const text = await fetch(`http://127.0.0.1:${web}${path}`).then((r) => r.text(), () => '');
      await Promise.all([...text.matchAll(/(?:from|import)\s*\(?\s*["'](\/[^"']+)["']/g)].map((m) => warm(m[1])));
    };
    await warm('/src/main.ts');
  }
  b = await browser({ width: 1024, height: 576 });
  setTimeout(async () => { console.error('süre doldu'); await close(); process.exit(1); }, 165_000);
  const p = await b.page(`http://127.0.0.1:${web || port}/?nolock=1&kalite=${quality}${process.env.DUZ ? '&stub=1' : ''}#davet=deneme`);
  console.log('sayfa', now());
  for (let i = 0; !(await p.run('!!window.__biga?.ready').catch(() => false)); i++) { if (i % 15 === 14) console.log(now(), (await p.run('document.body.innerText').catch(() => '-')).replace(/\s+/g, ' ').slice(0, 90), p.errors[0]?.slice(0, 200) ?? ''); await sleep(1000); }
  if (!(await p.run('__fakeLock'))) throw new Error('Sahte fare kilidi yok');
  console.log('oyun hazır', now());
  await p.run(`(async () => { const set = (n, v) => { const i = document.querySelector('input[name=' + n + ']'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); }; set('ad', 'Deneme'); await new Promise((r) => setTimeout(r, 80)); (document.querySelector('form button[type=submit]') ?? document.querySelector('form button')).click(); })()`);
  await p.until(`__biga.state().net === 'acik'`, 25_000).catch(async (e) => { throw new Error('giriş: ' + (await p.run('document.body.innerText + " | " + __biga.state().net')).replace(/\s+/g, ' ').slice(0, 300) + ' | sunucu ' + (await fetch(`http://127.0.0.1:${port}/api/ws`).then((r) => r.status, (x) => x.message)) + ' | ' + e.message.slice(0, 300)); });
  // Guests may set the hour only now and then: SAAT=21 for a run in the dark.
  await p.run(`__biga.setHour(${Number(process.env.SAAT ?? 15)})`);
  const me = await p.run('(() => { const s = __biga.state(); return [s.x, s.y ?? 0, s.z, s.yaw]; })()');
  const [x, , z, yaw] = me;
  const y = await p.run('__biga.state().y ?? 0');
  const ahead = (f, r) => [x - Math.sin(yaw) * f + Math.cos(yaw) * r, y, z - Math.cos(yaw) * f - Math.sin(yaw) * r, yaw + Math.PI + r * -0.12];
  await p.run('performance.setResourceTimingBufferSize(5000)');
  const crowd = [];
  for (let i = 0; i < FRIENDS.length; i++) crowd.push(await friend(FRIENDS[i][0], FRIENDS[i][1], ahead(3.4 + (i % 2) * 0.9, (i - (FRIENDS.length - 1) / 2) * 0.95)));
  await sleep(700);
  await p.shot(`${out}/oyun-${process.env.DUZ ? 'duz-' : ''}${quality}-1-gelirken.png`);
  const t = Date.now();
  await p.until("performance.getEntriesByType('resource').some((r) => /dress|sew/.test(r.name))", 20_000).catch(() => console.log('kıyafet dosyası istenmedi'));
  await sleep(Number(process.env.BEKLE ?? 9) * 1000);
  await p.shot(`${out}/oyun-${process.env.DUZ ? 'duz-' : ''}${quality}${process.env.SAAT ?? ''}-2-giyinik.png`);
  if (web) console.log('dikiş', await p.run(`import('/src/game/look/dress.ts').then(async (m) => { const out = []; for (const c of ${JSON.stringify(FRIENDS.map((f) => f[1]).filter(Boolean).slice(0, 2))}) { const t = performance.now(); const d = await Promise.race([m.dress(c), new Promise((r) => setTimeout(r, 25000))]); out.push(d ? Math.round(performance.now() - t) + ' ms' : 'gelmedi'); d?.dispose(); } return out.join(', '); })`).catch((x) => String(x).slice(0, 300)));
  console.log('parçalar', await p.run("performance.getEntriesByType('resource').filter((r) => /dress|sew|preview|cut/.test(r.name)).map((r) => r.name.split('/').pop() + ' ' + Math.round(r.encodedBodySize / 1024) + ' KB').join(', ')"), '|', Date.now() - t, 'ms');
  console.log('takılma', JSON.stringify(await p.run('__biga.hitches?.()')).slice(0, 400));
  console.log('ölçüm', JSON.stringify(await p.run('__biga.stats()')).slice(0, 260));
  // Somebody changes while playing.
  crowd[0]?.say({ t: 'look', x: FRIENDS[1][1] });
  await sleep(6000);
  await p.shot(`${out}/oyun-${process.env.DUZ ? 'duz-' : ''}${quality}${process.env.SAAT ?? ''}-3-degisti.png`);
  for (const f of crowd) clearInterval(f.beat), f.close();
  console.log('terzi', p.errors.filter((x) => /Kıyafet|Terzi/.test(x)).slice(0, 2).join(' | ').slice(0, 900) || 'uyarı yok', await p.run(`performance.getEntriesByName('terzi-sayfada').length ? '| sayfada dikildi' : '| işçide dikildi'`));
  const e = p.errors.filter((x) => !/GPU stall|WebSocket/.test(x));
  console.log(e.length ? 'KONSOL ' + e.slice(0, 3).join('\n').slice(0, 1200) : 'konsol temiz');
} catch (e) {
  console.error(String(e).slice(0, 1500));
} finally {
  await close();
}
process.exit(0);
