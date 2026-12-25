// Deneme sayfasından görüntüler: nice -n 19 node tools/textures/deneme.mjs <iş dosyası.json>; iş: { n: [adlar], res, w, h, shots: { dosya: [hücreler, sütun] } }
import { spawnSync } from 'node:child_process'; import { readFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url'; import { createServer } from 'vite';
import { browser } from '../../tests/cdp.mjs';
const at = (p) => fileURLToPath(new URL(p, import.meta.url)), job = JSON.parse(readFileSync(process.argv[2])), out = process.argv[3] ?? '.';
const s = await createServer({ configFile: false, root: at('.'), publicDir: at('../../client/public'), cacheDir: at('../../data/cache/tex/_vite'), logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, fs: { allow: [at('../..')] } }, resolve: { dedupe: ['three'] }, optimizeDeps: { include: ['three'] } });
await s.listen(); const port = s.httpServer.address().port; let b;
try {
  for (let i = 0; !b; i++) try { b = await browser({ width: job.w ?? 1600, height: job.h ?? 1000 }); } catch (e) { // yoğun işlemcide 20 saniyede açılmayabilir: kendi açtığını kapat, yeniden dene
    spawnSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "ParentProcessId=${process.pid} and Name='chrome.exe'" | ForEach-Object { taskkill /PID $_.ProcessId /T /F }`], { stdio: 'ignore' });
    if (i > 5) throw e;
  }
  const p = await b.page(`http://127.0.0.1:${port}/deneme.html?res=${job.res ?? 1024}${job.n ? `&n=${job.n.join(',')}` : ''}`);
  try { await p.until('!!window.done', 100000); } catch (e) { console.log(String(e)); }
  console.log(JSON.stringify(await p.run('window.done ?? window.bir?.()')));
  for (const [f, [cells, cols]] of Object.entries(job.shots ?? {})) { if (cells.some((c) => c.eski)) await p.run(`window.prep(${JSON.stringify(cells)})`); console.log(f, 'gl', await p.run(`window.shot(${JSON.stringify(cells)}, ${cols})`)); await p.shot(`${out}/${f}.png`); }
  for (const [n, w] of job.fps ?? []) console.log('ms/kare', n, await p.run(`window.fps('${n}', ${w})`));
  if (p.errors.length) console.log(p.errors.slice(0, 5).join('\n').slice(0, 3000));
} finally { await b?.close(); await s.close(); }
process.exit(0);
