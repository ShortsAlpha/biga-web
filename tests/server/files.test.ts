import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { PORT, Server } from './harness';

/** Published files with the game's own rules for how long a browser keeps them. */
const server = new Server('', '1', {
  'index.html': '<title>Biga</title>',
  'h/abc/world/world.json': '{}',
  'assets/index-1.js': '1',
  _headers: readFileSync('client/public/_headers', 'utf8'),
});
beforeAll(() => server.start());
afterAll(() => server.dispose());

const ask = async (path: string) => {
  const r = await fetch(`http://127.0.0.1:${PORT}${path}`);
  return { status: r.status, keep: r.headers.get('cache-control') ?? '', text: await r.text() };
};

it('files whose address changes with their contents are kept for good', async () => {
  for (const path of ['/h/abc/world/world.json', '/assets/index-1.js']) {
    const { status, keep } = await ask(path);
    expect([path, status]).toEqual([path, 200]);
    expect(keep).toMatch(/immutable/);
    expect(keep).toMatch(/max-age=31536000/);
  }
});

it('the page and the name of the build are asked for again every time', async () => {
  for (const path of ['/', '/surum.json']) expect((await ask(path)).keep).toMatch(/max-age=0/);
});

it('a missing file is missing, and nobody keeps that answer', async () => {
  for (const path of ['/h/old/world/world.json', '/assets/index-0.js', '/yok.png']) {
    const { status, keep, text } = await ask(path);
    expect([path, status, keep]).toEqual([path, 404, 'no-store']);
    expect(text).not.toMatch(/Biga/);
  }
});

it('any other address opens the game', async () => {
  const { status, keep, text } = await ask('/carsi');
  expect([status, text]).toEqual([200, '<title>Biga</title>']);
  expect(keep).toMatch(/max-age=0/);
});
