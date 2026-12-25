/**
 * Measures the sound of the game in one invisible, muted browser.
 *   node client/src/game/audio/check/olc.mjs engines doppler load places single talk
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
  b = await browser();
  const page = await b.page(`http://127.0.0.1:${port}/src/game/audio/check/index.html`);
  await page.until('window.hazir', 40_000);
  for (const name of process.argv.slice(2)) {
    const t = Date.now();
    const r = await page.run(`olc(${JSON.stringify(name)})`);
    console.log(`## ${name} (${((Date.now() - t) / 1000).toFixed(0)} sn)`);
    for (const [k, v] of Object.entries(r)) console.log(' ', k, JSON.stringify(v));
  }
  if (page.errors.length) console.log('HATA', page.errors.slice(0, 5));
} finally {
  await b?.close();
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(vite.pid), '/T', '/F'], { stdio: 'ignore' });
  else vite.kill();
}
