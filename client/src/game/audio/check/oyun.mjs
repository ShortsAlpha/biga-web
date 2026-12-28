/**
 * Plays the real game for half a minute in an invisible, muted browser and watches its sound from inside.
 *   node client/src/game/audio/check/oyun.mjs
 */
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { browser, sleep } from '../../../../../tests/cdp.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../..');
const port = await new Promise((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port: p } = s.address(); s.close(() => done(p)); }); });
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--bypass-lock'], { cwd: root, stdio: 'ignore', env: { ...process.env, WEB_PORT: String(port) } });
let b;
try {
  for (let i = 0; i < 80 && !(await fetch(`http://127.0.0.1:${port}/`).catch(() => null)); i++) await sleep(250);
  b = await browser({ width: 640, height: 360 });
  const p = await b.page(`http://127.0.0.1:${port}/?solo=1&stub=1`);
  await p.until('window.__biga?.ready', 60_000);
  if (!(await p.run('window.__fakeLock === true'))) throw new Error('Sahte fare kilidi yok');
  await p.run(`import('/src/game/audio.ts').then((m) => { const u = m.Sound.prototype.update; m.Sound.prototype.update = function (...a) { window.__ses = this; window.__kare = (window.__kare ?? 0) + 1; return u.apply(this, a); }; const y = m.Sound.prototype.say; window.__soz = []; m.Sound.prototype.say = function (...a) { const r = y.apply(this, a); const e = this.stage?.desk.ear; window.__soz.push([a[0], r?.text ?? null, Math.round(performance.now() / 100) / 10, e ? Math.round(Math.hypot(a[1].x - e.x, a[1].z - e.z)) : -1]); return r; }; })`);
  await sleep(500);
  const st = () => p.run('(() => { const s = window.__ses?.stats?.(); return s && { state: s.state, vehicles: s.vehicles, beds: s.beds, shots: s.shots, rpm: +s.rpm.toFixed(2), gear: s.gear, MB: s.unpackedMB }; })()');
  console.log('tıklamadan önce', JSON.stringify(await st()));
  await p.run(`(async () => { const i = document.querySelector('input[name=ad]'); if (i) { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, 'Ses'); i.dispatchEvent(new Event('input', { bubbles: true })); } await new Promise((r) => setTimeout(r, 80)); document.querySelector('.gate .go').click(); })()`);
  await sleep(4000);
  console.log('girince', JSON.stringify(await st()));
  const car = await p.run(`(() => { const v = __biga.state().fleet?.[0] ?? null; return v; })()`);
  if (car) {
    await p.run(`__biga.teleport(${car.x + 2}, ${car.z}, 0)`);
    await sleep(500);
  }
  await p.press('KeyF');
  await sleep(1500);
  console.log('araçta', JSON.stringify(await st()));
  await p.down('KeyW');
  for (let i = 0; i < 4; i++) { await sleep(1000); console.log('gaz', JSON.stringify(await st())); }
  await p.down('KeyH');
  await sleep(400);
  await p.up('KeyH');
  await p.up('KeyW');
  // The street may have spoken a moment ago; within ten seconds it must be this one's turn.
  const talk = await p.run(`(async () => { for (let i = 0; i < 20; i++) { const s = __biga.state(); const l = window.__ses.say('kacis', { x: s.x + 2, y: 0, z: s.z }, { kadin: false }, 5); if (l) { await new Promise((r) => setTimeout(r, 300)); return { deneme: i, ...l, calan: window.__ses.stats().shots }; } await new Promise((r) => setTimeout(r, 500)); } return 'HATA: hiç konuşulmadı'; })()`);
  console.log('say', JSON.stringify(talk));
  console.log('oyunun çağrıları', JSON.stringify(await p.run(`(() => { const n = {}; for (const [k, t] of __soz) { n[k] ??= [0, 0]; n[k][0]++; if (t) n[k][1]++; } return { konu_cagri_soz: n, soylenen: __soz.filter((x) => x[1]).slice(0, 12), uzaklik: __soz.slice(-3) }; })()`)));
  const hide = (on) => p.run(`Object.defineProperty(document, 'hidden', { configurable: true, get: () => ${on} }); document.dispatchEvent(new Event('visibilitychange'))`);
  await hide(true);
  await sleep(400);
  console.log('sekme gizli', JSON.stringify(await st()));
  await hide(false);
  await p.until(`window.__ses.stats().state === 'running'`, 10_000);
  console.log('geri gelince', JSON.stringify(await st()));
  await p.run('__biga.setHour(23)');
  await sleep(1000);
  console.log('son', JSON.stringify(await st()), 'hatalar', JSON.stringify(p.errors.slice(0, 4)));
} finally {
  await b?.close();
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(vite.pid), '/T', '/F'], { stdio: 'ignore' });
  else vite.kill();
}
