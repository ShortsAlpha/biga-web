/**
 * node client/src/world/interiors/deneme/oyun.mjs <folder> [--nobuild] [--quality=orta]
 * The real game with the real town, alone (?solo=1): walks into both shops with the keyboard, sits down with F, and takes pictures.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { browser, sleep } from '../../../render/tarayici.mjs';

const args = process.argv.slice(2), dir = args.find((a) => !a.startsWith('--')), q = args.find((a) => a.startsWith('--quality='))?.slice(10) ?? 'orta'; mkdirSync(dir, { recursive: true }); const out = resolve(dir, '.oyun');
if (!args.includes('--nobuild')) { const r = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--bypass-lock', '--outDir', out, '--emptyOutDir', '--logLevel', 'error'], { stdio: 'inherit' }); if (r.status) process.exit(1); }
const TYPE = { html: 'text/html', js: 'text/javascript', json: 'application/json', css: 'text/css', wasm: 'application/wasm', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' };
const server = createServer((r, s) => { const f = decodeURIComponent(new URL(r.url, 'http://x').pathname).slice(1) || 'index.html'; try { const data = readFileSync(join(out, f)); s.writeHead(200, { 'content-type': TYPE[f.split('.').pop()] ?? 'application/octet-stream' }); s.end(data); } catch { s.writeHead(404).end(); } });
await new Promise((r) => server.listen(0, '127.0.0.1', r)); let b, code = 0;
try {
  b = await browser({ width: 1280, height: 720 }); const t0 = Date.now(), limit = setTimeout(() => { console.error('süre doldu'); void b.close().then(() => process.exit(1)); }, 172_000), say = (...v) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4), ...v);
  const p = await b.page(`http://127.0.0.1:${server.address().port}/?solo=1&nolock=1&kalite=${q}`); await p.until('window.__biga?.ready', 140_000).catch(async (e) => { console.log(await p.run('document.title'), p.errors.slice(-6).join('\n').slice(0, 1500)); throw e; }); say('açıldı');
  const st = () => p.run('(()=>{const s=__biga.state();return {x:+s.x.toFixed(2),y:+s.y.toFixed(2),z:+s.z.toFixed(2),cam:s.camera.map(v=>+v.toFixed(2))}})()'), hold = async (key, ms) => { await p.down(key); await sleep(ms); await p.up(key); await sleep(250); }, shot = async (n) => { await p.shot(join(dir, `${n}.png`)); say(n, JSON.stringify(await st())); };
  await p.run(`(async()=>{const i=document.querySelector('input[name=ad]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'Deneme');i.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(r=>setTimeout(r,80));document.querySelector('form button').click()})()`); await sleep(1500);
  await p.run('__biga.setHour(13)'); await p.run('__biga.teleport(-19.6,56.2,1.75)'); await sleep(9000); await shot('oyun-dis');
  await p.run('__biga.teleport(-20.9,54.2,1.571)'); await sleep(1500); await hold('KeyW', 2300); await shot('oyun-kahve'); await p.run('__biga.teleport(-25.55,52.3,1.571)'); await sleep(700); await p.press('KeyF'); await sleep(1500); await shot('oyun-otur'); await p.press('KeyF'); await sleep(500); await shot('oyun-kalk');
  await p.run('__biga.teleport(-23.2,58.4,1.571)'); await sleep(900); await hold('KeyW', 1700); await shot('oyun-baharat'); await hold('KeyW', 2600); await shot('oyun-kurtulus'); say('ölçü', JSON.stringify(await p.run('__biga.stats()')));
  for (const e of [...new Set(p.errors)].filter((x) => !/GPU stall|X3206|X3577/.test(x)).slice(0, 8)) console.log('KONSOL', e.slice(0, 400)); clearTimeout(limit);
} catch (e) { console.error(e); code = 1; } finally { await Promise.race([b?.close(), sleep(6000)]); server.close(); }
process.exit(code);
