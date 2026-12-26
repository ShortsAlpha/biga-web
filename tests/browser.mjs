/**
 * Two real browsers play together: `npm run test:browser`. Builds the site into a temporary folder and serves it with the real
 * worker on a free port, so that nobody's edits get in the way.
 * `--real` takes the real town instead of the stand-in. Pictures land in tests/shots/.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { browser, sleep } from './cdp.mjs';

const real = process.argv.includes('--real');
const freePort = () => new Promise((done) => {
  const s = createServer().listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => done(port));
  });
});
const api = await freePort();
const dir = mkdtempSync(join(tmpdir(), 'biga-test-'));
writeFileSync(join(dir, 'env'), "ROOM_CODE='Işık-1'\n");
mkdirSync(join(dir, 'site'));
mkdirSync('tests/shots', { recursive: true });
const run = (args, env = {}) => spawn(process.execPath, args, { stdio: 'ignore', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', ...env } });
const kill = (c) => process.platform === 'win32' ? spawnSync('taskkill', ['/PID', String(c.pid), '/T', '/F'], { stdio: 'ignore' }) : c.kill('SIGKILL');
const wrangler = () => run(['node_modules/wrangler/bin/wrangler.js', 'dev', '--assets', join(dir, 'site'), '--port', String(api), '--inspector-port', '0', '--persist-to', join(dir, 'state'), '--env-file', join(dir, 'env')]);
const up = async (url, status) => {
  for (let i = 0; i < 480; i++, await sleep(250)) if ((await fetch(url).then((r) => r.status, () => 0)) === status) return;
  throw new Error(`${url} açılmadı`);
};

// A test that hangs must not keep the browser longer than its turn.
const limit = () => setTimeout(async () => {
  console.error('HATA  üç dakikayı aştı');
  await b?.close();
  kill(server);
  process.exit(1);
}, 170_000).unref();

let failed = 0;
const check = (name, ok, more = '') => {
  if (!ok) failed++;
  console.log(`${ok ? '  ok ' : 'HATA '} ${name}${more === '' ? '' : `  (${more})`}`);
};
const built = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--bypass-lock', '--outDir', join(dir, 'site')], { encoding: 'utf8' });
if (built.status) {
  console.error(built.stderr);
  process.exit(1);
}
let server = wrangler();
let b;
try {
  await up(`http://127.0.0.1:${api}/api/ws`, 426);
  b = await browser();
  limit();
  const address = `http://127.0.0.1:${api}/?nolock=1${real ? '&kalite=dusuk' : '&stub=1'}`;
  const opened = Date.now();
  // One friend, one guest.
  const [a, c] = await Promise.all([b.page(`${address}#davet=${encodeURIComponent('ışık-1')}`), b.page(address)]);
  await Promise.all([a, c].map((p) => p.until('window.__biga?.ready', 115_000)));
  if (!(await a.run('__fakeLock')) || !(await c.run('__fakeLock'))) throw new Error('Sahte fare kilidi yok; gerçek imleç kilitlenebilirdi');
  console.log('     iki sayfa hazır', Math.round((Date.now() - opened) / 1000), 'sn');
  // The key left the address bar at once, and stays in the browser.
  check('davet adreste kalmıyor', (await a.run('location.hash')) === '' && (await a.run(`localStorage.getItem('biga-davet')`)) === 'ışık-1');
  const fill = (p, name, color) => p.run(`(async () => {
    const i = document.querySelector('input[name=ad]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(name)}); i.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelectorAll('input[name=renk]')[${color}].click();
    await new Promise((r) => setTimeout(r, 60)); document.querySelector('.gate .go').click(); })()`);
  const state = (p) => p.run('__biga.state()');

  await a.shot('tests/shots/1-giris.png');
  await Promise.all([fill(a, 'Deniz', 0), fill(c, 'Gökçe', 1)]);
  await Promise.all([a, c].map((p) => p.until(`__biga.state().net === 'acik' && __biga.state().friends.length === 1`)));
  check('düzeltme yalnız arkadaşa açık', (await a.run(`document.querySelector('.top').textContent.includes('Binayı düzelt')`)) && !(await c.run(`document.querySelector('.top').textContent.includes('Binayı düzelt')`)));
  check('iki oyuncu birbirini görüyor', (await state(a)).friends[0].name === 'Gökçe' && (await state(c)).friends[0].name === 'Deniz');
  if (real) {
    const s = await state(a);
    console.log('     başlangıç', s.street || '-', Math.round(s.x), Math.round(s.z), s.fleet.map((v) => v.kind).join(' '));
  }
  // One clock for the room, and the chat says who turned it.
  await a.run('__biga.setHour(11)');
  await c.until(`document.querySelector('.chat')?.textContent.includes('Deniz saati 11:00 yaptı')`);
  await Promise.all([a, c].map((p) => p.until(`document.querySelector('.time')?.textContent.startsWith('11:0')`)));
  check('saat herkes için değişiyor', true);

  // Entering ends with a flight down into the street; before that nobody walks.
  await Promise.all([a, c].map((p) => p.until(`document.querySelector('.hud:not(.air)')`)));

  // On foot, seen from the other side.
  const s0 = await state(a);
  await c.run(`__biga.teleport(${s0.x + 3}, ${s0.z + 3}, ${s0.yaw})`);
  await a.down('KeyW');
  await sleep(1200);
  await a.shot('tests/shots/2-yuru.png');
  await a.up('KeyW');
  await sleep(500);
  const s1 = await state(a);
  let seen = (await state(c)).friends[0];
  // A busy computer draws few pictures a second; what stays wrong for seconds is wrong.
  for (let i = 0; i < 12 && Math.hypot(seen.x - s1.x, seen.z - s1.z) >= 0.1; i++) await sleep(300), (seen = (await state(c)).friends[0]);
  const walked = Math.hypot(s1.x - s0.x, s1.z - s0.z);
  check('yürüyor', walked > 1, `${walked.toFixed(1)} m`);
  check('yürüyüş karşıda aynı yerde bitiyor', Math.hypot(seen.x - s1.x, seen.z - s1.z) < 0.1);
  const gap = async () => {
    const [p, q] = [await a.run('__biga.state().traffic.filter(t => !t.lag)'), await c.run('__biga.state().traffic.filter(t => !t.lag)')];
    const same = p.filter((t) => q.some((u) => u.id === t.id));
    return { n: same.length, d: Math.max(0, ...same.map((t) => Math.hypot(t.x - q.find((u) => u.id === t.id).x, t.z - q.find((u) => u.id === t.id).z))) };
  };
  // Asked one after the other, so a few metres are only the time between the questions.
  let g = await gap();
  for (let i = 0; i < 8 && !(g.n > 0 && g.d < 6); i++) await sleep(350), (g = await gap());
  check('trafik iki ekranda aynı', g.n > 0 && g.d < 6, `${g.n} araç, en çok ${g.d.toFixed(1)} m`);

  // A car, a driver, a passenger. In the town the one in front of the shops: free on both sides.
  await sleep(2100);
  if (real) await a.run('__biga.teleport(-15, 60)'), await sleep(1500);
  const car = (await state(a)).fleet.filter((v) => (real ? v.kind === 'golf8' : v.kind !== 'traktor')).sort((x, y) => Math.hypot(x.x - s1.x, x.z - s1.z) - Math.hypot(y.x - s1.x, y.z - s1.z))[0];
  const beside = (side) => [car.x - Math.cos(car.yaw) * side, car.z + Math.sin(car.yaw) * side];
  await sleep(2100);
  await a.run(`__biga.teleport(${beside(real ? -1.7 : 1.5)})`);
  await c.run(`__biga.teleport(${beside(real ? 1.7 : -1.5)})`);
  await sleep(500);
  await a.press('KeyF');
  await a.until('__biga.state().vehicle');
  await c.press('KeyF');
  await c.until('__biga.state().vehicle');
  const [d, r] = [await state(a), await state(c)];
  check('bir sürücü, bir yolcu', d.vehicle === r.vehicle && d.seat === 0 && r.seat === 1, `${d.vehicle} ${d.kind}`);
  // Out of the row of parked cars onto the street.
  await a.press('KeyR');
  await sleep(500);
  await a.down('KeyW');
  await sleep(2600);
  await Promise.all([a.shot('tests/shots/3-surucu.png'), c.shot('tests/shots/4-yolcu.png')]);
  const moving = await state(a);
  await a.up('KeyW');
  await a.down('Space');
  await a.until('__biga.state().speed < 0.05', 8000);
  await a.up('Space');
  await sleep(400);
  let [d2, r2] = [await state(a), await state(c)];
  for (let i = 0; i < 12 && Math.hypot(d2.x - r2.x, d2.z - r2.z) >= 0.3; i++) await sleep(300), ([d2, r2] = [await state(a), await state(c)]);
  check('araba gidiyor', Math.hypot(d2.x - d.x, d2.z - d.z) > 5, `${Math.round(moving.speed * 3.6)} km/sa`);
  check('yolcu arabayla birlikte', Math.hypot(d2.x - r2.x, d2.z - r2.z) < 0.3, `${Math.hypot(d2.x - r2.x, d2.z - r2.z).toFixed(2)} m`);

  await a.press('KeyT');
  await a.until(`document.querySelector('.chat input')`);
  await a.type('Çarşıya gidiyoruz, bekle!');
  await a.press('Enter');
  await c.until(`document.querySelector('.chat')?.textContent.includes('Çarşıya gidiyoruz, bekle!')`);
  check('sohbet Türkçe harflerle geçiyor', true);

  // The server goes away and comes back.
  kill(server);
  await a.until(`__biga.state().net === 'koptu'`);
  await a.shot('tests/shots/5-koptu.png');
  server = wrangler();
  await up(`http://127.0.0.1:${api}/api/ws`, 426);
  await Promise.all([a, c].map((p) => p.until(`__biga.state().net === 'acik' && __biga.state().friends.length === 1`, 45_000)));
  await a.until(`__biga.state().friends[0].vehicle === '${d.vehicle}' || __biga.state().friends[0].seat >= 0`, 8000);
  const [d3, r3] = [await state(a), await state(c)];
  check('kopunca kendiliğinden dönüyor, herkes koltuğunda', d3.vehicle === d.vehicle && r3.vehicle === d.vehicle && d3.seat + r3.seat === 1, `koltuk ${d3.seat} ve ${r3.seat}`);

  await c.press('KeyF');
  await c.until('!__biga.state().vehicle');
  await a.until('__biga.state().friends[0].vehicle === null');
  const out = await state(c);
  check('inince arabanın yanında', Math.hypot(out.x - d2.x, out.z - d2.z) < 4);
  await sleep(400);
  await c.shot('tests/shots/6-indi.png');

  // Night, large map.
  await a.run('__biga.setHour(22)');
  await sleep(700);
  await a.shot('tests/shots/7-gece.png');
  await a.press('KeyM');
  await a.until(`document.querySelector('.sky') && document.querySelector('.over')?.style.opacity === '1'`);
  await sleep(400);
  await a.shot('tests/shots/8-harita.png');
  await a.press('KeyM');
  await a.until(`document.querySelector('.hud:not(.air)')`);
  check('haritadan sokağa dönüyor', true);
  await a.run('__biga.setHour(null)');

  // The driver leaves the town: slowed, told, and free to come back. The stand-in's bridge street leads out to the east.
  if (!real) {
    const driver = (await state(a)).seat === 0 ? a : c;
    if (driver === a) {
      await sleep(2200);
      await a.run('__biga.teleport(245, 2.5, -Math.PI / 2)');
      await sleep(300);
      await a.down('KeyW');
      let hardest = 0;
      let last = await state(a);
      let last_t = Date.now();
      let told = false;
      let shot = false;
      for (let i = 0; i < 60; i++) {
        await sleep(100);
        told ||= await a.run(`!!document.querySelector('.edge')`);
        const s = await state(a);
        const t = Date.now();
        // Both clocks jitter by some milliseconds; over a third of a second that no longer matters.
        if (i % 3 === 0) hardest = Math.max(hardest, (last.speed - s.speed) / ((t - last_t) / 1000));
        if (i % 3 !== 0) continue;
        if (told && i > 25 && !shot) (shot = true), await a.shot('tests/shots/9-sinir.png');
        (last = s), (last_t = t);
      }
      await a.up('KeyW');
      check('sınırda durduruluyor', last.border > -0.5 && last.border < 25 && told, `${last.border.toFixed(1)} m, en sert ${hardest.toFixed(1)} m/s²`);
      check('sınır duvar gibi değil', hardest < 14);
      await a.down('KeyS');
      // It may still be rolling towards the border: first it brakes, then it backs away from the nearest point it got to.
      let nearest = last.border;
      let back = 0;
      for (let i = 0; i < 40 && back <= 4; i++) await sleep(200), ({ border: back } = await state(a)), (nearest = Math.min(nearest, back)), (back -= nearest);
      await a.up('KeyS');
      check('sınırdan geri dönülebiliyor', back > 4, `${back.toFixed(1)} m`);
    }
  }
  const stats = await Promise.all([a, c].map((p) => p.run('__biga.stats()')));
  console.log('     ölçüm', JSON.stringify(stats));
  check('konsolda hata yok', !a.errors.concat(c.errors).some((e) => !/WebSocket|WebGL|GPU stall/.test(e)), a.errors.concat(c.errors).filter((e) => !/WebSocket|WebGL|GPU stall/.test(e))[0]?.slice(0, 400) ?? '');
} catch (e) {
  failed++;
  console.error('HATA ', e);
} finally {
  await b?.close();
  kill(server);
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  } catch {
    // Windows may still hold a file; it is only a temp folder.
  }
}
console.log(failed ? `${failed} hata` : 'Hepsi tamam');
process.exit(failed ? 1 : 0);
