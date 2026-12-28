/** Works out the bodies of the animals: node tools/hayvan/bake.mjs [--bak]. Writes client/src/game/hayvan/govde.bin; `--bak` only says whether it is up to date. */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';

const at = (p) => fileURLToPath(new URL(`../../client/src/game/hayvan/${p}`, import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'biga-hayvan-'));
try {
  const b = await rolldown({ input: at('govde.ts'), logLevel: 'silent' });
  await b.write({ file: join(dir, 'govde.mjs') });
  const { bakeBodies, openBodies } = await import(pathToFileURL(join(dir, 'govde.mjs')).href);
  const made = Buffer.from(bakeBodies());
  const file = at('govde.bin');
  const same = existsSync(file) && readFileSync(file).equals(made);
  if (process.argv.includes('--bak')) process.exitCode = same ? 0 : 1;
  else if (!same) writeFileSync(file, made);
  console.log(same ? 'gövdeler güncel' : `govde.bin ${(made.length / 1024).toFixed(0)} KB`);
  for (const [k, v] of Object.entries(openBodies(made.buffer.slice(made.byteOffset, made.byteOffset + made.byteLength)))) console.log(k.padEnd(9), v.map((q) => `${q.x.length / 3} üçgen`).join(', '));
} finally {
  rmSync(dir, { recursive: true, force: true });
}
