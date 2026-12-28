import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { STORED } from '../client/src/ui/stored';

const root = fileURLToPath(new URL('../client', import.meta.url));
const code = [...readdirSync(join(root, 'src'), { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !/\.test\.ts$|demo|deneme|stored\.ts$/.test(f)).map((f) => join('src', f)), 'index.html'].map((f) => ({ f, text: readFileSync(join(root, f), 'utf8') }));

describe('what "Hakkında" says about the device is true', () => {
  const used = new Set(code.flatMap(({ text }) => [...text.matchAll(/['"](biga-[a-z-]+)['"]/g)].map((m) => m[1]!)));
  it('names everything that is stored', () => expect([...used].filter((k) => !(k in STORED))).toEqual([]));
  it('names nothing that is not', () => expect(Object.keys(STORED).filter((k) => !used.has(k))).toEqual([]));
  it('stores only under names that are easy to find', () => {
    // A key put together from pieces or without the prefix would slip through the list above.
    for (const { f, text } of code)
      for (const [, name] of text.matchAll(/(?:local|session)Storage\.setItem\(([^,]+),/g))
        // `key` in state.ts: whoever calls `save` writes the name there.
        expect(name!.startsWith("'biga-") || text.includes(`${name} = 'biga-`) || /state\.ts$/.test(f), `${f}: ${name}`).toBe(true);
  });
  it('sets no cookies and asks no other site', () => {
    for (const { f, text } of code) {
      expect(text, f).not.toMatch(/document\.cookie|indexedDB/);
      // The counting of visits is one file with one address; what it sends is in shared/olcum.ts.
      if (!/net[\\/]olcum\.ts$/.test(f)) expect(text, f).not.toMatch(/sendBeacon/);
      expect(text, f).not.toMatch(/fetch\(\s*[`'"]https?:/);
    }
  });
});
