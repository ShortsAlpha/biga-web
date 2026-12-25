// Kaynak setleri data/cache/tex/<id>/ altına indirir (yalnız görseller): node indir.mjs [res=1k] ph:<id> acg:<id> ...
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../data/cache/tex/', import.meta.url)), H = { headers: { 'user-agent': 'texture-fetch/1.0' } };
const bytes = async (u) => { for (let i = 0; ; i++) { try { const r = await fetch(u, H); if (!r.ok) throw new Error(`${r.status} ${u}`); return Buffer.from(await r.arrayBuffer()); } catch (e) { if (i > 3) throw e; await new Promise((d) => setTimeout(d, 1500 * (i + 1))); } } };
const PH = { color: ['Diffuse', 'jpg'], normal: ['nor_gl', 'jpg'], rough: ['Rough', 'jpg'], ao: ['AO', 'jpg'], height: ['Displacement', 'png'] };
const ACG = { color: 'Color', normal: 'NormalGL', rough: 'Roughness', ao: 'AmbientOcclusion', height: 'Displacement' };
export async function fetchSet(id, res = '1k') {
  const [kind, n] = id.split(':'), dir = root + n + '/';
  if (existsSync(dir + 'tamam')) return dir;
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  if (kind === 'ph') {
    const f = JSON.parse((await bytes(`https://api.polyhaven.com/files/${n}`)).toString());
    for (const [k, [m, ext]] of Object.entries(PH)) { const e = (f[m] ?? f[m.toLowerCase()])?.[res]; const g = e?.[ext] ?? e?.jpg ?? e?.png; if (g) writeFileSync(`${dir}${k}.${g.url.split('.').pop()}`, await bytes(g.url)); }
  } else {
    writeFileSync(dir + 'a.zip', await bytes(`https://ambientcg.com/get?file=${n}_${res.toUpperCase()}-JPG.zip`));
    execFileSync('unzip', ['-j', '-o', '-q', 'a.zip', '*.jpg'], { cwd: resolve(dir) }); rmSync(dir + 'a.zip');
    for (const [k, m] of Object.entries(ACG)) { const g = readdirSync(dir).find((x) => x.endsWith(`_${m}.jpg`)); if (g) renameSync(dir + g, `${dir}${k}.jpg`); }
    for (const x of readdirSync(dir)) if (/_/.test(x)) rmSync(dir + x);
  }
  writeFileSync(dir + 'tamam', ''); return dir;
}
if (process.argv[1]?.endsWith('indir.mjs')) {
  const q = process.argv.slice(2), work = async () => { for (let id; (id = q.shift()); ) try { await fetchSet(id); console.log(id, readdirSync(root + id.split(':')[1]).join(' ')); } catch (e) { console.log('HATA', id, e.message); } };
  await Promise.all(Array.from({ length: 6 }, work));
}
