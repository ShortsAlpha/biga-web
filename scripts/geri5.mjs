/**
 * The way back from release 6, prepared before anybody needs it. Release 6 brought the storage classes `Sayac` and `Defter`
 * (migration v2); since then Cloudflare refuses to roll back to an older version. What is left is a new deploy of release 5 that
 * keeps the new classes, so that notes and numbers are still there afterwards. This makes it, in data/geri5/ (not in the repository):
 *
 *   node scripts/geri5.mjs [folder with release 5's files that are not in git, default: this one]
 *   node scripts/geri5.mjs --siniflar     only the two classes once more, after worker/ or shared/ has changed; release 5 stays as built
 *
 * It changes nothing online. How to use it: docs/istekler/acik.md, "Sürüm 6: yayın sırası ve geri dönüş".
 *
 * Two things differ from release 5 as it was: whoever has no invitation plays alone, as the owner has decided (the page does not
 * even try, and GUESTS=0 shuts the door), and the two classes of release 6 come along whole, so that their alarms still delete what
 * has to go.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RELEASE_5 = '507f598';
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const again = process.argv.includes('--siniflar');
const from = resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? root);
const kit = join(root, 'data', 'geri5');
const old = join(kit, 'surum5');
const stop = (text) => { console.error(text); process.exit(1); };
const node = (args, cwd) => execFileSync(process.execPath, args, { cwd, stdio: 'inherit', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } });

function release5() {
  // The link first: removing the folder must never follow it.
  if (existsSync(join(old, 'node_modules'))) rmSync(join(old, 'node_modules'));
  rmSync(kit, { recursive: true, force: true });
  mkdirSync(old, { recursive: true });
  execFileSync('git', ['archive', '--format=tar', `--output=${join(kit, 'surum5.tar')}`, RELEASE_5], { cwd: root });
  execFileSync('tar', ['-xf', 'surum5.tar', '-C', 'surum5'], { cwd: kit });
  rmSync(join(kit, 'surum5.tar'));
  for (const f of ['client/public/world/sat', 'client/public/zemin', 'worker/ozel']) {
    if (!existsSync(join(from, f))) stop(`${from} içinde ${f} yok.`);
    cpSync(join(from, f), join(old, f), { recursive: true });
  }
  symlinkSync(join(root, 'node_modules'), join(old, 'node_modules'), 'junction');

  const main = join(old, 'client/src/main.ts');
  const text = readFileSync(main, 'utf8');
  const was = "ui.friend.value = ui.solo.value = query.has('solo');";
  if (text.split(was).length !== 2) stop('Sürüm 5 beklendiği gibi değil: main.ts');
  writeFileSync(main, `import { invitation } from './net/invite';\n${text.replace(was, "ui.friend.value = query.has('solo');\nui.solo.value = query.has('solo') || !invitation();")}`);

  node(['node_modules/vite/bin/vite.js', 'build', '--bypass-lock'], old);
  rmSync(join(old, 'node_modules'));
}
if (!again) release5();
else if (!existsSync(join(old, 'dist/client/surum.json'))) stop('Sürüm 5 daha derlenmemiş; önce --siniflar olmadan çalıştır.');

// The classes of release 6 as they are today, with what they need.
rmSync(join(kit, 'surum6'), { recursive: true, force: true });
for (const d of ['worker', 'shared']) cpSync(join(root, d), join(kit, 'surum6', d), { recursive: true, filter: (f) => !/[\\/](ozel([\\/]|$)|tsconfig\.json$)/.test(f) });
writeFileSync(join(kit, 'geri.ts'), `// Made by scripts/geri5.mjs: release 5, with the classes that release 6 has brought.
export { default, CityRoom } from './surum5/worker/index';
export { Defter } from './surum6/worker/defter';
export { Sayac } from './surum6/worker/sayac';
`);
writeFileSync(join(kit, 'wrangler.jsonc'), `${JSON.stringify({
  name: 'biga-web', main: 'geri.ts', compatibility_date: '2026-12-01',
  assets: { directory: 'surum5/dist/client', binding: 'ASSETS', not_found_handling: 'none', run_worker_first: ['/api/*'] },
  durable_objects: { bindings: [{ name: 'CITY', class_name: 'CityRoom' }, { name: 'SAYAC', class_name: 'Sayac' }, { name: 'DEFTER', class_name: 'Defter' }] },
  ratelimits: [{ name: 'LIMIT', namespace_id: '1870', simple: { limit: 120, period: 60 } }],
  vars: { GUESTS: '0' },
  workers_dev: false, preview_urls: false,
  // The same list as release 6: nothing is created, and above all nothing is deleted.
  migrations: [{ tag: 'v1', new_sqlite_classes: ['CityRoom'] }, { tag: 'v2', new_sqlite_classes: ['Sayac', 'Defter'] }],
  observability: { enabled: true, logs: { enabled: true, invocation_logs: false } },
}, null, 2)}\n`);
// Everything but the upload.
node([join(root, 'node_modules/wrangler/bin/wrangler.js'), 'deploy', '--dry-run', '--config', join(kit, 'wrangler.jsonc'), '--outdir', join(kit, 'deneme')], kit);
rmSync(join(kit, 'deneme'), { recursive: true, force: true });
console.log(`Hazır: ${kit}\nYayına almak için (yalnız gerekirse): npx wrangler deploy --config data/geri5/wrangler.jsonc`);
