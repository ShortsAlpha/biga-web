/**
 * node client/src/world/interiors/deneme/shots.mjs <folder> [--nobuild] [--quality=orta] [--tam | --sade] [step ...]   (steps: steps.mjs)
 * Builds the page, serves it with a small stand-in for the town (mini.ts; --tam: the real one, cut down to 170 m; --sade: houses as plain boxes, opens fastest), runs the steps in one hidden browser and closes everything.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { browser, sleep } from '../../../render/tarayici.mjs';
import { STEPS } from './steps.mjs';

const args = process.argv.slice(2), opt = (k) => { const a = args.find((q) => q === `--${k}` || q.startsWith(`--${k}=`)); return a ? (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true) : null; }, [dir, ...want] = args.filter((a) => !a.startsWith('--')); mkdirSync(dir, { recursive: true });
const out = resolve(dir, '.sayfa'), pub = 'client/public', X = -25, Z = 56, R = 170;
if (!opt('nobuild')) { const r = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--config', 'client/src/world/interiors/deneme/vite.config.ts', '--logLevel', 'error'], { stdio: 'inherit', env: { ...process.env, OUT: out } }); if (r.status) process.exit(1); }
const near = (p, r = R) => { for (let i = 0; i + 1 < p.length; i += 2) if (Math.abs(p[i] - X) < r && Math.abs(p[i + 1] - Z) < r) return true; return false; };
const world = JSON.parse(readFileSync(join(pub, 'world/world.json'), 'utf8')); world.buildings = world.buildings.filter((b) => near(b.p)); world.areas = world.areas.filter((a) => near(a.p, 400)); const t = []; for (let i = 0; i < world.trees.length; i += 2) if (near([world.trees[i], world.trees[i + 1]])) t.push(world.trees[i], world.trees[i + 1]); world.trees = t; world.roads = world.roads.filter((q) => near(q.p, 260)); world.graph = { nodes: [], edges: [] }; world.water = []; world.meta.bounds = { minX: X - 200, maxX: X + 200, minZ: Z - 200, maxZ: Z + 200 }; world.spawns = [{ x: -20.5, z: 57, yaw: 1.5, label: 'İkikapılı' }];
const small = { 'world/world.json': JSON.stringify(world), 'world/yards.json': null };
const TYPE = { html: 'text/html', js: 'text/javascript', json: 'application/json', css: 'text/css', wasm: 'application/wasm', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' };
const server = createServer((q, r) => { const f = decodeURIComponent(new URL(q.url, 'http://x').pathname).slice(1); if (f in small) return small[f] ? r.writeHead(200, { 'content-type': 'application/json' }).end(small[f]) : r.writeHead(404).end(); for (const d of [out, pub]) try { const data = readFileSync(join(d, f)); r.writeHead(200, { 'content-type': TYPE[f.split('.').pop()] ?? 'application/octet-stream' }); return r.end(data); } catch { /* next */ } r.writeHead(404).end(); });
await new Promise((r) => server.listen(0, '127.0.0.1', r)); let b, code = 0;
try {
  b = await browser({ width: 1280, height: 720 }); const t0 = Date.now(), limit = setTimeout(() => { console.error('süre doldu'); tell(); void b.close().then(() => process.exit(1)); }, 150_000); const p = await b.page(`http://127.0.0.1:${server.address().port}/src/world/interiors/deneme/demo.html?quality=${opt('quality') ?? 'orta'}${opt('tam') ? '&tam=1' : ''}${opt('sade') ? '&sade=1' : ''}`);
  let told = 0; const tell = () => { const e = [...new Set(p.errors)].filter((x) => !/GPU stall|yards|Bahçe/.test(x)); for (; told < Math.min(e.length, 12); told++) console.log('KONSOL', e[told].slice(0, 1500)); };
  await p.until('!!window.__i', 90_000).catch(async (e) => { console.log(await p.run('document.title')); throw e; }); await p.run('__i.look(-19,1.7,56,-24,1.6,56)'); await p.until('__i.calm > 12', 40_000).catch(() => console.log('durulmadı')); console.log('açıldı', Date.now() - t0, 'ms'); tell();
  for (const [name, s] of Object.entries(STEPS)) { if (want.length ? !want.includes(name) : s.extra) continue; try { const v = await p.run(`(async()=>{${s.run}})()`); if (v !== undefined && v !== null) console.log(name, JSON.stringify(v)); if (s.shot !== false) { await p.until(`__i.calm > ${s.calm ?? 14}`, 12_000).catch(() => console.log('durulmadı', name)); await sleep(s.wait ?? 150); await p.shot(join(dir, `${name}.png`)); } } catch (e) { console.log(name, 'HATA', String(e).slice(0, 600)); code = 1; } tell(); }
  tell(); console.log('sürdü', Date.now() - t0); clearTimeout(limit);
} catch (e) { console.error(e); code = 1; } finally { await Promise.race([b?.close(), sleep(6000)]); server.close(); }
process.exit(code);
