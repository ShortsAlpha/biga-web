/**
 * node client/src/render/shots.mjs <folder> [--plain] [--quality=orta] [--time] [--eval=js] [view ...]
 * Takes its place in the browser queue (docs/istekler/OKU.md), opens one server and one browser, closes both.
 */
import { spawnSync } from 'node:child_process';
import { createReadStream, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { browser, sleep } from './tarayici.mjs';

export const VIEWS = JSON.parse(readFileSync(new URL('./views.json', import.meta.url), 'utf8'));
const args = process.argv.slice(2), opt = (k) => { const a = args.find((q) => q === `--${k}` || q.startsWith(`--${k}=`)); return a ? (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true) : null; };
const [dir = 'shots', ...want] = args.filter((a) => !a.startsWith('--')); mkdirSync(dir, { recursive: true });
// --yer=name,x,z,yaw in degrees,0,hour;...: places that are in no list
for (const q of String(opt('yer') ?? '').split(';').filter(Boolean)) { const [n, ...at] = q.split(','); VIEWS[n] = { at: at.map(Number) }; want.push(n); }
const out = join(dir, '.sayfa'), root = process.cwd();
if (!opt('nobuild')) { const r = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--config', 'client/src/render/vite.config.ts', '--logLevel', 'error'], { stdio: 'inherit', env: { ...process.env, OUT: resolve(out) } }); if (r.status) process.exit(1); console.log('kuruldu', new Date().toTimeString().slice(0, 8)); }
const TYPE = { html: 'text/html', js: 'text/javascript', json: 'application/json', css: 'text/css', wasm: 'application/wasm', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' };
/** Same port every time and tags on the files, so that the kept profile has most of it in its cache already. */
const server = createServer((q, r) => {
  const f = decodeURIComponent(new URL(q.url, 'http://x').pathname).slice(1);
  for (const d of [resolve(out), join(root, 'client/public')]) {
    const st = statSync(join(d, f), { throwIfNoEntry: false }); if (!st?.isFile()) continue;
    const etag = `"${st.size}-${Math.round(st.mtimeMs)}"`, head = { etag, 'cache-control': 'no-cache', 'content-type': TYPE[f.split('.').pop()] ?? 'application/octet-stream' };
    if (q.headers['if-none-match'] === etag) return void r.writeHead(304, head).end();
    r.writeHead(200, head); return void createReadStream(join(d, f)).pipe(r);
  }
  r.writeHead(404).end();
});
const port = Number(opt('port') ?? 5466); await new Promise((r) => server.listen(port, '127.0.0.1', r));
let b;
const close = async () => { await Promise.race([b?.close(), sleep(5000)]); server.close(); };
try {
  b = await browser({ width: 1920, height: 1080, profile: opt('soguk') ? null : resolve(dir, '../profil') }); // waits for its place in the queue itself
  const t0 = Date.now(); setTimeout(async () => { console.error('süre doldu'); await close(); process.exit(1); }, 165_000);
  console.log('tarayıcı', new Date().toTimeString().slice(0, 8)); const game = !!opt('game'); if (game) console.log('oyunun kendisi');
  const p = await b.page(game ? `http://127.0.0.1:${port}/index.html?solo=1&nolock=1&olcum=1&kalite=${opt('quality') ?? 'yuksek'}` : `http://127.0.0.1:${port}/src/render/demo.html?quality=${opt('quality') ?? 'yuksek'}${opt('plain') ? '&plain=1' : ''}${opt('pairs') ? '&pairs=1' : ''}`);
  for (let i = 0; !(await p.run(game ? '!!window.__biga?.ready' : '!!window.__v').catch(() => false)); i++) { if (i > 155) throw new Error('açılmadı: ' + (await p.run('document.title')) + p.errors.join('\n').slice(0, 2500)); if (i % 10 === 9) console.log(Math.round((Date.now() - t0) / 1000), await p.run(`document.title + ' ' + (document.querySelector('#ui')?.innerText ?? '').match(/%\\s?\\d+|\\d+\\s?%/)?.[0] + ' ' + (() => { const r = performance.getEntriesByType('resource'), l = r.at(-1); return r.length + ' dosya, son ' + l?.name.split('/').pop() + ' ' + Math.round((l?.responseEnd ?? 0) / 1000) + ' sn'; })()`).catch((e) => e.message.slice(0, 80)), p.errors.join(' ').slice(0, 900)); await sleep(1000); } console.log('açıldı', Date.now() - t0, 'ms');
  let told = 0; const tell = () => { const e = [...new Set(p.errors)].filter((x) => !/GPU stall/.test(x)); for (; told < Math.min(e.length, 8); told++) console.log('KONSOL', e[told].slice(0, 1800)); };
  tell(); if (opt('view')) await p.run(game ? `__goruntu.setQuality('${opt('view')}')` : `__v.world.setQuality('${opt('view')}'); __v.view.setQuality('${opt('view')}')`); if (opt('eval')) console.log('eval', JSON.stringify(await p.run(opt('eval'))));
  if (game) { // through the entry form, as a player does it
    await p.until(`document.querySelector('.gate .go')`, 20_000);
    await p.run(`(() => { const e = document.querySelector('input[name=ad]'); if (!e) return; /* it knows us already */ e.value = 'Deneme'; e.dispatchEvent(new Event('input', { bubbles: true })); })()`); await sleep(400); // the form takes the name in a moment later
    await p.run(`document.querySelector('.gate .go').click()`); await p.until(`!document.querySelector('.gate .go')`, 20_000); // or it would be the entry screen that is measured
    await sleep(2500);
  }
  // --sur=<x,z,saat;...>: into a car that stands at a kerb in the çarşı, set down on each street in turn, off, picture at speed
  if (opt('sur')) {
    await p.run('__biga.setHour(14); __biga.teleport(57, -12)'); await sleep(2500);
    const car = await p.run(`(() => { const s = __biga.state(), c = s.fleet.filter((v) => !/otobus|traktor|motor|moto/.test(v.kind)).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0]; if (!c) return null; __biga.teleport(c.x - Math.cos(c.yaw) * 1.7, c.z + Math.sin(c.yaw) * 1.7, c.yaw); return c; })()`);
    await sleep(900); await p.press('KeyF', 120); await sleep(1500); console.log('araç', JSON.stringify(car), await p.run('__biga.state().kind'));
    for (const [k, at] of String(opt('sur')).split(';').entries()) {
      const [x, z, h] = at.split(',').map(Number); await p.run(`__biga.setHour(${h}); __biga.teleport(${x}, ${z})`); await sleep(1500); await p.press('KeyR', 120); await sleep(3500);
      await p.shot(join(dir, `sur${k}-dur.png`)); await p.down('KeyW'); let v = 0; for (let i = 0; i < 40 && v < 13; i++) { await sleep(100); v = await p.run('__biga.state().speed'); }
      await p.shot(join(dir, `sur${k}.png`)); console.log('sürüş', k, JSON.stringify(await p.run('(() => { const s = __biga.state(); return { v: s.speed, arac: s.kind, cadde: s.street, fps: __biga.stats().fps, olcek: __biga.stats().scale }; })()'))); await p.up('KeyW'); await p.press('Space', 1200); await sleep(300); tell();
    }
  }
  // --trafik=<saat,saat>: a car of the traffic with its headlights on, from the kerb in front of it
  if (opt('trafik')) for (const h of String(opt('trafik')).split(',').map(Number)) {
    await p.run(`__biga.setHour(${h}); __biga.teleport(100, 62)`); await sleep(3500);
    const seen = await p.run(`(async () => { for (let i = 0; i < 80; i++) { const a = __biga.state(), t0 = performance.now(); await new Promise((r) => setTimeout(r, 250)); const b = __biga.state(), dt = (performance.now() - t0) / 1000;
      const c = b.traffic.map((q) => { const o = a.traffic.find((w) => w.id === q.id); return o && { x: q.x, z: q.z, vx: (q.x - o.x) / dt, vz: (q.z - o.z) / dt, d: Math.hypot(q.x - b.x, q.z - b.z) }; }).filter((q) => q && Math.hypot(q.vx, q.vz) > 2 && q.d < 90).sort((q, w) => q.d - w.d)[0];
      if (!c) continue; const v = Math.hypot(c.vx, c.vz), fx = c.vx / v, fz = c.vz / v, px = c.x + fx * (v * 1.1 + 17) - fz * 6.5, pz = c.z + fz * (v * 1.1 + 17) + fx * 6.5, tx = c.x + fx * (v * 1.1 + 4), tz = c.z + fz * (v * 1.1 + 4); __biga.teleport(px, pz, Math.atan2(-(tx - px), -(tz - pz))); return { v, d: c.d }; } return null; })()`);
    for (let i = 0; i < 5; i++) { await sleep(i ? 60 : 350); await p.shot(join(dir, `trafik-${h}-${i}.png`)); } console.log('trafik', h, JSON.stringify(seen));
  }
  if (game) for (const name of want[0] === '-' ? [] : want.length ? want : Object.keys(VIEWS)) {
    const [x, z, yaw, , h] = VIEWS[name].at; await p.run(`__biga.setHour(${h}); __biga.teleport(${x}, ${z}, ${(yaw * Math.PI) / 180})`); await sleep(5000);
    await p.run('__goruntu.timer.on=true; __goruntu.timer.clear()'); await sleep(2500); console.log(name, JSON.stringify(await p.run('({ ...__biga.stats(), kisi: __biga.kisi?.(), gpu: __goruntu.timer.report() })'))); await p.run('__goruntu.timer.on=false');
    await p.shot(join(dir, `oyun-${opt('quality') ?? 'yuksek'}-${name}.png`)); tell();
  } else for (const name of want.length ? want : Object.keys(VIEWS)) {
    const v = VIEWS[name]; if (opt('devam') && statSync(join(dir, `${name}.png`), { throwIfNoEntry: false })) continue; // --devam: only what is still missing
    if (v.run) await p.run(v.run); await p.run(`__v.look(${v.at.join(',')})`); await sleep(400); await p.until('__v.calm > 25', 25_000).catch(() => console.log('durulmadı', name));
    if (opt('time')) { await p.run('__v.timer.on=true'); await sleep(300); await p.run('__v.clear()'); await sleep(1200); console.log(name, JSON.stringify(await p.run('__v.stats()'))); await p.run('__v.timer.on=false'); }
    if (opt('bench')) console.log(name, JSON.stringify(await p.run('__v.bench()')));
    if (opt('pairs')) { await p.run('__v.view.tune.old=true'); await sleep(250); await p.shot(join(dir, `${name}-once.png`)); await p.run('__v.view.tune.old=false'); await sleep(900); }
    if (opt('ao')) for (const [k, n] of [[1, 'ao'], [3, 'ham'], [4, 'isilti'], [5, 'goz']]) { await p.run(`__v.view.tune.show=${k}`); await sleep(200); await p.shot(join(dir, `${name}-${n}.png`)); }
    if (opt('ao')) { await p.run('__v.view.tune.show=0'); await sleep(200); }
    if (!opt('noshot')) await p.shot(join(dir, `${name}.png`)); tell();
  }
  if (game) console.log('geç kalan programlar', JSON.stringify(await p.run('__biga.stats().late')), 'gösterge', JSON.stringify(await p.run('__biga.stats().took')));
  tell(); console.log('sürdü', Date.now() - t0);
} catch (e) { console.error(e); } finally { await close(); }
process.exit(0);
