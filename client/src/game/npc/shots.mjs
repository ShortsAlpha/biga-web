/** Pictures of the people at their places: node client/src/game/npc/shots.mjs [name ...]. Own web server and one headless browser, both closed at the end. */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { browser, sleep } from '../../../../tests/cdp.mjs';

const out = 'client/src/game/npc/ekran';
mkdirSync(out, { recursive: true });
const port = await new Promise((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'client/src/game/npc/vite.config.ts', '--bypass-lock'], { stdio: 'ignore', env: { ...process.env, WEB_PORT: String(port), CI: '1' } });
const kill = () => (process.platform === 'win32' ? spawnSync('taskkill', ['/PID', String(vite.pid), '/T', '/F'], { stdio: 'ignore' }) : vite.kill());
/** Someone of this kind, seen from `d` metres away; `many` prefers company, `crowd` a full street. */
const SHOTS = {
  'carsi-gun': { hour: 11, kind: 'esnaf', near: [-20, -60], d: 5, crowd: true },
  'carsi-kofte': { hour: 13, kind: 'esnaf', tur: 'lokanta', near: [0, 0], d: 3.6 },
  'carsi-eczane': { hour: 11, kind: 'esnaf', tur: 'eczane', near: [0, 0], d: 3.2 },
  'carsi-berber': { hour: 11, kind: 'esnaf', tur: 'berber', near: [0, 0], d: 3.2 },
  'carsi-aksam': { hour: 18.8, kind: 'esnaf', near: [-20, -60], d: 5, crowd: true, any: true },
  'carsi-gece': { hour: 2, kind: 'esnaf', near: [-20, -60], d: 5, crowd: true, any: true },
  'kahve-gun': { hour: 16, kind: 'cayevi', near: [-40, 100], d: 4.6, many: true },
  'kahve-aksam': { hour: 19.5, kind: 'cayevi', near: [-40, 100], d: 4.6, many: true },
  'kahve-gece': { hour: 22, kind: 'cayevi', near: [-40, 100], d: 4.6, many: true },
  'otobus-gun': { hour: 9, kind: 'muavin', near: [165, -190], d: 7 },
  'otobus-aksam': { hour: 18, kind: 'yolcu', near: [165, -190], d: 6 },
  'otobus-gece': { hour: 22, kind: 'yolcu', near: [165, -190], d: 6, any: true },
  'taksi-gun': { hour: 12, kind: 'taksici', near: [405, 73], d: 5 },
  'taksi-aksam': { hour: 20, kind: 'taksici', near: [405, 73], d: 5 },
  'taksi-gece': { hour: 23.4, kind: 'taksici', near: [405, 73], d: 5 },
  simit: { hour: 10, kind: 'simitci', near: [-174, -112], d: 4 },
  sergi: { hour: 10, kind: 'sergici', near: [-174, -112], d: 5 },
  boyaci: { hour: 11, kind: 'boyaci', near: [-174, -112], d: 3.6 },
  'bank-gun': { hour: 16, kind: 'bank', near: [330, 110], d: 3.4 },
  'bank-aksam': { hour: 20, kind: 'bank', near: [330, 110], d: 3.4 },
  'bank-gece': { hour: 1, kind: 'bank', near: [330, 110], d: 3.4, any: true },
  'balik-aksam': { hour: 20, kind: 'balikci', near: [47, 13], d: 5, turns: [0.75, -0.75, 0.3] },
  'balik-gun': { hour: 13, kind: 'balikci', near: [47, 13], d: 5, turns: [0.75, -0.75, 0.3] },
  durak: { hour: 17, kind: 'durak', near: [0, 0], d: 4.5 },
};
const want = process.argv.slice(2);
let b;
/** Ends a Chrome that is a child of this very process, also one that never answered. */
const orphan = () => spawnSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='chrome.exe' and ParentProcessId=${process.pid}" | ForEach-Object { taskkill /PID $_.ProcessId /T /F }`], { stdio: 'ignore' });
const close = async () => {
  await Promise.race([b?.close(), sleep(5000)]);
  orphan();
  kill();
};
try {
  for (let i = 0; i < 480 && !(await fetch(`http://127.0.0.1:${port}/`).then((r) => r.ok, () => false)); i++) await sleep(250);
  // Everything is translated before a browser place is taken.
  const seen = new Set();
  const warm = async (path) => {
    if (seen.has(path)) return;
    seen.add(path);
    const text = await fetch(`http://127.0.0.1:${port}${path}`).then((r) => r.text(), () => '');
    await Promise.all([...text.matchAll(/(?:from|import)\s*\(?\s*["'](\/[^"']+)["']/g)].map((m) => warm(m[1])));
  };
  await warm('/src/game/npc/demo.ts');
  for (const w of ['/src/world/world.worker.ts?worker_file&type=module', '/src/world/buildings/worker.ts?worker_file&type=module']) await warm(w);
  console.log(seen.size, 'dosya hazır', new Date().toTimeString().slice(0, 8));
  const open = () => browser({ width: 1120, height: 630 });
  // browser() waits for a place itself (docs/istekler/OKU.md) and gives up after 20 s, which a busy computer needs: then run this again.
  b = await open().catch((e) => { orphan(); throw e; });
  // Whatever hangs, browser and server are gone before the place runs out.
  setTimeout(async () => { console.error('süre doldu'); await close(); process.exit(1); }, 150_000);
  console.log('tarayıcı açık', new Date().toTimeString().slice(0, 8));
  const p = await b.page(`http://127.0.0.1:${port}/src/game/npc/demo.html?quality=${process.env.KALITE ?? 'dusuk'}&npc=yuksek${process.env.DUZ ? '&duz=1' : ''}`);
  console.log('sayfa', new Date().toTimeString().slice(0, 8));
  for (let i = 0; !(await p.run('!!window.__npc').catch(() => false)); i++) { if (i % 10 === 0) console.log(new Date().toTimeString().slice(0, 8), await p.run('document.title').catch(() => '-'), p.errors.slice(0, 2).join(' ').slice(0, 400)); await sleep(1000); }
  if (!(await p.run('__fakeLock'))) throw new Error('Sahte fare kilidi yok');
  for (const [name, s] of Object.entries(SHOTS)) {
    if (want.length && !want.includes(name)) continue;
    const r = await p.run(`(async () => {
      const n = __npc, s = ${JSON.stringify(s)};
      n.setHour(s.hour); n.setPlayers([]);
      while (!n.npcs.ready) await new Promise((r) => setTimeout(r, 50));
      const { share } = await import('/src/game/npc/hours.ts');
      const { whereAt } = await import('/src/game/npc/place.ts');
      const all = n.npcs.scene.people;
      const here = all.filter((q) => q.kind === s.kind && (!s.tur || q.tur === s.tur) && (s.any || share(q.curve, s.hour) > q.rank));
      const about = (q) => all.filter((o) => Math.hypot(o.x - q.x, o.z - q.z) < (s.crowd ? 14 : 3)).length;
      const worth = new Map(here.map((q) => [q, Math.hypot(q.x - s.near[0], q.z - s.near[1]) - (s.many || s.crowd ? about(q) * 14 : 0)]));
      here.sort((a, b) => worth.get(a) - worth.get(b));
      const q = here[0];
      if (!q) return 'kimse yok';
      let best = null;
      for (const turn of s.turns ?? [0.45, -0.45, 0.9, -0.9, 0, 1.4, -1.4, 2, -2, 3]) {
        const a = q.yaw + turn, x = q.x - Math.sin(a) * s.d, z = q.z - Math.cos(a) * s.d, y = n.world.groundAt(q.x, q.z);
        const from = { x, y: n.world.groundAt(x, z) + 1.7, z }, to = { x: q.x, y: y + 1.2, z: q.z };
        const c = n.world.collide(x, z, 0.4, y).hit ? 0 : n.world.clearance(to, from);
        if (!best || c > best.c + 0.05) best = { c, x, z };
      }
      n.look(best.x, best.z, q.x, q.z);
      let t = Date.UTC(2026, 5, 1, 8) / 1000;
      if (q.stops) for (let i = 0; i < 4000; i++, t++) { const w = whereAt(q, t, {}), v = whereAt(q, t + 15, {}); if (!w.away && !w.walk && !v.away && !v.walk && w.clip === q.clip) break; }
      n.setTime((t + 1) * 1000);
      return q.kind + ' ' + (q.tur ?? '') + ' ' + q.clip + ' ' + q.x.toFixed(1) + ' ' + q.z.toFixed(1);
    })()`);
    for (let i = 0; i < 70 && !(await p.run('__npc.ready')); i++) await sleep(100);
    await sleep(500);
    await p.shot(`${out}/${process.env.DUZ ? 'duz-' : ''}${name}.png`);
    console.log(name, '|', r, '|', JSON.stringify(await p.run('__npc.stats()')));
  }
  const bad = await p.run('__npc.shaders()');
  if (bad.length) console.log('GÖLGELENDİRİCİ', JSON.stringify(bad).slice(0, 1800));
  const e = p.errors.filter((x) => !/GPU stall/.test(x));
  if (e.length) console.log('KONSOL', e.slice(0, 4).join('\n').slice(0, 1500));
} catch (e) {
  console.error(e);
} finally {
  await close();
}
process.exit(0);
