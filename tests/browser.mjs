/**
 * Two friends play together in real browsers: `npm run test:browser`. With `--yabanci` somebody without the invitation goes through
 * the real town alone and tries everything there is. Builds the site into a temporary folder and serves it with the real
 * worker on a free port, so that nobody's edits get in the way.
 * With `--engel` somebody comes with an ad blocker and a browser full of other people's broken scripts.
 * `--real` takes the real town instead of the stand-in. Pictures land in tests/shots/.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { browser, sleep } from './cdp.mjs';

const alone = process.argv.includes('--yabanci');
const blocked = process.argv.includes('--engel');
const real = alone || process.argv.includes('--real');
const ARAC = 'yalniz-bu-deneme-icin-uzun-bir-anahtar';
const freePort = () => new Promise((done) => {
  const s = createServer().listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => done(port));
  });
});
const api = await freePort();
const dir = mkdtempSync(join(tmpdir(), 'biga-test-'));
writeFileSync(join(dir, 'env'), `ROOM_CODE='Işık-1'\nARAC_ANAHTARI='${ARAC}'\n`);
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
  console.error('HATA  süreyi aştı');
  await b?.close();
  kill(server);
  process.exit(1);
}, alone || blocked ? 280_000 : 170_000).unref();

let failed = 0;
const check = (name, ok, more = '') => {
  if (!ok) failed++;
  console.log(`${ok ? '  ok ' : 'HATA '} ${name}${more === '' ? '' : `  (${more})`}`);
};
/** Without the invitation: no line, nobody else, and everything works all the same. */
async function stranger(s) {
  await s.run(`(() => { const W = window.WebSocket; window.__hat = 0; window.WebSocket = class extends W { constructor(...x) { super(...x); window.__hat++; } }; })()`);
  await s.until('window.__biga?.ready', 150_000);
  const state = () => s.run('__biga.state()');
  const hint = () => s.run(`document.querySelector('.hint')?.textContent ?? ''`);
  await s.shot('tests/shots/y1-giris.png');
  check('ad sorulmuyor', !(await s.run(`!!document.querySelector('input[name=ad]')`)));
  await s.run(`document.querySelector('.gate .go').click()`);
  await s.until(`document.querySelector('.hud:not(.air)')`);
  await sleep(1500);
  const biga = await s.run(`new Date().toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' })`);
  check('saat Biga saati', (await s.run(`document.querySelector('.time').textContent`)).slice(0, 4) === biga.slice(0, 4), biga);
  const s0 = await state();
  await s.down('KeyW');
  await sleep(1200);
  await s.up('KeyW');
  const s1 = await state();
  check('yürüyor', Math.hypot(s1.x - s0.x, s1.z - s0.z) > 1);
  check('trafik akıyor', s1.counts.traffic > 0 && s1.traffic.length > 0, `${s1.counts.traffic} araç, yakında ${s1.traffic.length}`);

  // The white Golf with a plate that is not the real one.
  await s.run('__biga.teleport(-15, 60)');
  await sleep(1500);
  const golf = (await state()).fleet.find((v) => v.kind === 'golf8');
  await s.run(`__biga.teleport(${golf.x + Math.sin(golf.yaw) * 5}, ${golf.z + Math.cos(golf.yaw) * 5}, ${golf.yaw})`);
  await sleep(1500);
  await s.shot('tests/shots/y2-golf.png');
  // From the driver's side; on the other one stand the chairs of the coffee house.
  await s.run(`__biga.teleport(${golf.x - Math.cos(golf.yaw) * 1.5}, ${golf.z + Math.sin(golf.yaw) * 1.5})`);
  await sleep(800);
  console.log('     ipucu:', await hint());
  await s.press('KeyF');
  await s.until('__biga.state().vehicle', 5000);
  await s.press('KeyR');
  await sleep(500);
  await s.down('KeyW');
  await sleep(2500);
  await s.shot('tests/shots/y3-surucu.png');
  await s.up('KeyW');
  await s.down('Space');
  await s.until('__biga.state().speed < 0.05', 8000);
  await s.up('Space');
  const d = await state();
  check('araba sürüyor', d.kind === 'golf8' && d.seat === 0 && Math.hypot(d.x - golf.x, d.z - golf.z) > 5);
  await s.press('KeyF');
  await s.until('!__biga.state().vehicle', 5000);
  await sleep(3000);
  const left = (await state()).fleet.find((v) => v.id === d.vehicle);
  check('araba bıraktığı yerde duruyor', !!left && Math.hypot(left.x - d.x, left.z - d.z) < 0.5);
  // Other cars are parked here, too.
  await s.run(`__biga.teleport(${left.x - Math.cos(left.yaw) * 1.4}, ${left.z + Math.sin(left.yaw) * 1.4})`);
  await sleep(800);
  await s.press('KeyF');
  await s.until('__biga.state().vehicle', 5000);
  check('yeniden biniliyor', (await state()).vehicle === d.vehicle);
  await s.press('KeyF');
  await s.until('!__biga.state().vehicle', 5000);

  const chair = (await s.run('__biga.chairs(0, 100, 400)'))[0];
  await s.run(`__biga.teleport(${chair.x + 0.7}, ${chair.z + 0.7})`);
  await sleep(700);
  await s.press('KeyF');
  await sleep(500);
  check('oturuyor', (await hint()).includes('Kalk'), await hint());
  await s.press('KeyF');

  // Whichever cat or dog is about at this hour.
  const pet = await s.run(`(() => { const a = __biga.wild()?.seen().find((q) => ['kedi', 'kopek', 'esek'].includes(q.cins)); return a && { x: a.x, z: a.z }; })()`);
  if (pet) {
    await s.run(`__biga.teleport(${pet.x + 0.6}, ${pet.z + 0.6})`);
    for (let i = 0; i < 20 && !(await hint()).includes(' sev'); i++) await sleep(150);
    check('hayvan seviliyor', (await hint()).includes(' sev'), await hint());
    await s.press('KeyF');
  } else console.log('     yakında hayvan yok');

  await s.run('__biga.setHour(22)');
  await sleep(600);
  check('saati kendine değiştiriyor', (await s.run(`document.querySelector('.time').textContent`)).startsWith('22:0'));
  await s.run('__biga.setHour(13)');

  // Into the two shops; where the friends see photographs, there are drawn ones. The second one through its door, it is full of shelves.
  await s.run('__biga.teleport(-25.2, 54.9, 0.4)');
  await sleep(1500);
  await s.shot('tests/shots/y4-kahve.png');
  await sleep(700);
  await s.run('__biga.teleport(-23.2, 58.3, Math.PI / 2)');
  await sleep(1200);
  await s.down('KeyW');
  await s.until('__biga.state().x < -25.6', 6000).catch(() => {});
  await s.up('KeyW');
  await sleep(800);
  await s.shot('tests/shots/y5-baharat.png');
  const inside = await state();
  check('baharatçıya kapısından giriliyor', inside.x < -25.3 && inside.z > 56 && inside.z < 59.4, `${inside.x.toFixed(1)}, ${inside.z.toFixed(1)}`);
  await s.run('__biga.teleport(-15, 60)');
  await sleep(1500);

  // "Burası böyle değil": the key, a kind, send.
  await s.press('KeyB');
  await s.until(`document.querySelector('.wrong-here')`, 5000);
  await s.shot('tests/shots/y6-not.png');
  await s.size(390, 844);
  await sleep(500);
  // One question, the cursor in the field, and an honest button.
  const button = (t) => s.run(`[...document.querySelectorAll('.wrong-here .kinds button')].find((x) => x.textContent === '${t}').click()`);
  const go = () => s.run(`document.querySelector('.wrong-here .go').textContent`);
  await button('Burada başka yer var');
  await sleep(200);
  check('not paneli soruyor', (await s.run(`document.activeElement === document.querySelector('.wrong-here .words input') && document.querySelector('.wrong-here .words').textContent`)) === 'Ne olmalı?' && (await go()) === 'Yalnız yeri bildir');
  await s.type('Ahmet Bakkal');
  await sleep(100);
  check('yazınca Gönder', (await go()) === 'Gönder');
  await sleep(200);
  await s.shot('tests/shots/y7-not-telefon.png');
  await s.size(1280, 720);
  await sleep(300);
  await s.run(`[...document.querySelectorAll('.wrong-here .kinds button')].find((x) => x.textContent === 'Yol yanlış').click()`);
  await sleep(100);
  await s.run(`document.querySelector('.wrong-here .go').click()`);
  await s.until(`document.querySelector('.middle').textContent.includes('Teşekkürler')`, 8000);
  const { notlar } = await fetch(`http://127.0.0.1:${api}/api/arac/notlar`, { headers: { Authorization: `Bearer ${ARAC}` } }).then((r) => r.json());
  check('not listeye düştü', notlar.length === 1 && notlar[0].k === 'yol' && notlar[0].n === 1);
  // Where we are building at the moment the panel says so.
  const [work] = JSON.parse(readFileSync('shared/yapiliyor.json', 'utf8'));
  if (work) {
    await s.run(`__biga.teleport(${work.x}, ${work.z})`);
    await sleep(2500);
    await s.press('KeyB');
    await s.until(`document.querySelector('.in-work')`, 5000);
    await s.size(390, 844);
    await sleep(400);
    await s.shot('tests/shots/y8-yapiliyor.png');
    await s.size(1280, 720);
    check('yapılan yer söyleniyor', (await s.run(`document.querySelector('.in-work').textContent`)).startsWith(work.metin));
    await s.press('Escape');
    await sleep(300);
  }
  await s.press('KeyT');
  await sleep(300);
  check('sohbet yok', !(await s.run(`!!document.querySelector('.chat input')`)));

  // The server goes away: nobody notices.
  kill(server);
  await sleep(4000);
  const e0 = await state();
  await s.down('KeyW');
  await sleep(900);
  await s.up('KeyW');
  const e1 = await state();
  check('sunucu gidince fark edilmiyor', Math.hypot(e1.x - e0.x, e1.z - e0.z) > 0.5 && !(await s.run(`!!document.querySelector('.lost')`)));
  check('hiç bağlantı açılmadı', (await s.run('window.__hat')) === 0 && e1.net === 'kapali' && e1.friends.length === 0);
  const bad = s.errors.filter((e) => !/WebGL|GPU stall|Failed to load resource/.test(e));
  check('konsolda hata yok', !bad.length, bad[0]?.slice(0, 400) ?? '');
}
/** What Cloudflare writes into the page behind our back; the first is stopped by ad blockers, the second is not there. */
const ADDED = '<script defer src="/cdn-cgi/challenge-platform/scripts/jsd/main.js"></script><script type="module" src="https://static.cloudflareinsights.com/beacon.min.js/vdeneme" crossorigin="anonymous"></script>';
/** Browsers inside other apps and extensions run their own scripts in our page, and those have mistakes. Counts the loadings, too. */
const STRANGE = `sessionStorage.setItem('__yukleme', Number(sessionStorage.getItem('__yukleme') ?? 0) + 1);
  { const round = {}; round.round = round;
    const mess = () => { setTimeout(() => WebViewJavascriptBridge.callHandler('x')); Promise.reject(new TypeError('yabancı söz')); Promise.reject(round); console.error('yabancı', round); try { new Worker('/cdn-cgi/yok.js'); } catch {}
      const s = document.createElement('script'); s.type = 'module'; s.src = 'https://ads.example/x.js'; (document.head ?? document.documentElement)?.append(s); };
    setTimeout(mess); setInterval(mess, 700); }`;
const BLOCKER = ['*cloudflareinsights.com*', '*ads.example*'];
/** Neither a blocker nor other people's mistakes may stop the game; a missing part of its own still does, after one more try. */
async function besieged(address) {
  for (const [who, more] of [['bilgisayar', ''], ['telefon', '&telefon=1']]) {
    const s = await b.page(address + more, { block: BLOCKER, before: STRANGE });
    await s.until(`document.querySelector('#kapi, .fail') || window.__biga?.ready`, 115_000);
    check(`${who}: şehir açılıyor`, await s.run(`!!window.__biga?.ready && !document.querySelector('#kapi, .fail')`));
    await s.run(`document.querySelector('.gate .go').click()`);
    await s.until(`document.querySelector('.hud:not(.air)')`);
    // Longer than the page would wait before loading itself anew.
    await sleep(4000);
    const at = async () => { const { x, z } = await s.run('__biga.state()'); return [x, z]; };
    const [x, z] = await at();
    await s.down('KeyW');
    await sleep(900);
    await s.up('KeyW');
    const [u, w] = await at();
    check(`${who}: içeride yürünüyor`, Math.hypot(u - x, w - z) > 0.5, `${Math.hypot(u - x, w - z).toFixed(1)} m`);
    check(`${who}: sayfa hiç yenilenmedi`, (await s.run(`sessionStorage.getItem('__yukleme')`)) === '1' && (await s.run(`sessionStorage.getItem('biga-yeniden') ?? sessionStorage.getItem('biga-dosya')`)) === null);
    check(`${who}: yabancı hatalar gerçekten oldu`, s.errors.some((e) => /WebViewJavascriptBridge/.test(e)));
    await s.close();
  }
  const s = await b.page(address, { block: ['*/assets/index-*'], before: STRANGE });
  await s.until(`document.querySelector('#kapi')`, 30_000);
  check('kendi betiği gelmeyince bir kez yenilenip söylüyor', (await s.run(`sessionStorage.getItem('__yukleme')`)) === '2' && (await s.run(`document.querySelector('#kapi').textContent.includes('bir parçası inemedi')`)));
}
const built = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--bypass-lock', '--outDir', join(dir, 'site')], { encoding: 'utf8' });
if (built.status) {
  console.error(built.stderr);
  process.exit(1);
}
if (blocked) {
  const page = join(dir, 'site', 'index.html');
  writeFileSync(page, readFileSync(page, 'utf8').replace('</body>', () => `${ADDED}</body>`));
}
let server = wrangler();
let b;
try {
  await up(`http://127.0.0.1:${api}/api/ws`, 426);
  b = await browser();
  limit();
  const address = `http://127.0.0.1:${api}/?nolock=1${real ? '&kalite=dusuk' : '&stub=1'}`;
  const opened = Date.now();
  if (alone) await stranger(await b.page(address));
  else if (blocked) await besieged(address);
  else {
  const [a, c] = await Promise.all([1, 2].map(() => b.page(`${address}#davet=${encodeURIComponent('ışık-1')}`)));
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
  check('arkadaşlar binayı düzeltebiliyor', await a.run(`document.querySelector('.top').textContent.includes('Binayı düzelt')`));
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
  const by = real ? { x: -15, z: 60 } : { x: 135, z: 135 };
  await a.run(`__biga.teleport(${by.x}, ${by.z})`);
  await sleep(1500);
  const car = (await state(a)).fleet.filter((v) => (real ? v.kind === 'golf8' : v.kind !== 'traktor')).sort((x, y) => Math.hypot(x.x - by.x, x.z - by.z) - Math.hypot(y.x - by.x, y.z - by.z))[0];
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
  }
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
