import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join as path } from 'node:path';
import type { Note, NoteDraft, NoteState } from '@shared/protocol';
import { exportNotes, roadNames } from '@shared/fixes';
import type { Gruplar } from '@shared/yonetim';
import { CODE, PORT, Server, sleep } from './harness';

/** What visitors send by plain HTTP under the real worker: "Burası böyle değil", names of streets, a visit. */
const KEY = `arac-${crypto.randomUUID()}`;
const server = new Server(`NOTLAR='40'\nARAC_ANAHTARI='${KEY}'\n`);
beforeAll(() => server.start());
afterAll(() => server.dispose());
let next = 0;
const id = () => `not${String(next++).padStart(9, '0')}`;
const note = (extra: Partial<NoteDraft> = {}): NoteDraft => ({ id: id(), b: 'w12', k: 'tabela', at: [1, 2, 3], p: [0, 0, 0, 1, 0], e: 0, t: 0.5, s: 'Şifa Eczanesi', x: '', now: { f: 6, h: 18, kind: 'apt', look: '', wc: '#ffffff', roof: 'flat', rc: '#888888', name: '', signs: 'Şifa Eczanesi' }, ...extra });
const street = (y: string, ad: string, s = '') => note({ b: '', k: 'sokak', e: -1, t: 0, s, now: null, y, ad });
const at = `http://127.0.0.1:${PORT}`;
let visitors = 0;
/** Another visitor from another address every time unless told otherwise. */
const post = (d: unknown, { sid = `ziyaretci-${visitors++}`, from = `203.0.113.${visitors % 250}`, b = '20261228120000', headers = {} as Record<string, string>, body = '' } = {}) =>
  fetch(`${at}/api/not`, { method: 'POST', headers: { 'CF-Connecting-IP': from, ...headers }, body: body || JSON.stringify({ d, sid, b }) }).then(async (r) => (await r.text(), r.status));
const door = (init: RequestInit = {}, key = KEY) => fetch(`${at}/api/arac/notlar`, { ...init, headers: { Authorization: `Bearer ${key}` } });
const list = async (): Promise<Note[]> => ((await (await door()).json()) as { notlar: Note[] }).notlar;
const mark = async (ids: string[], h: NoteState) => (await door({ method: 'POST', body: JSON.stringify({ ids, h }) })).json();

describe('a note of a visitor', () => {
  it('reaches the owner, without anything about the writer', async () => {
    const d = note({ x: 'Adı değişti, bana 0532 123 45 67 ya da ali@ornek.com yaz' });
    expect(await post(d, { sid: 'gizli-ziyaretci-77', from: '198.51.100.77' })).toBe(200);
    const [n] = await list();
    expect(n).toMatchObject({ id: d.id, b: 'w12', k: 'tabela', s: 'Şifa Eczanesi', n: 1, ver: '20261228120000', h: 'yeni', x: ['Adı değişti, bana [numara] ya da [e-posta] yaz'] });
    expect(JSON.stringify(n)).not.toMatch(/gizli-ziyaretci|198\.51|0532|ali@|kim/);
    // Nor in the storage of our objects. (The folder beside them belongs to wrangler's imitation of the rate limit.)
    await sleep(500);
    const files = readdirSync(server.dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && /sqlite/.test(f.name) && /[\\/]do[\\/]/.test(f.parentPath)).map((f) => readFileSync(path(f.parentPath, f.name)).toString('latin1'));
    expect(files.some((t) => t.includes(d.id))).toBe(true);
    for (const t of files) expect(t.includes('gizli-ziyaretci-77') || t.includes('198.51.100.77') || t.includes('0532 123')).toBe(false);
  });

  it('is counted together with others about the same thing, once per visitor', async () => {
    const about = { b: 'w50', k: 'kapandi', s: 'Fırın' } as const;
    const first = note({ ...about, x: 'Kapandı' });
    await post(first, { sid: 'ayni-kisi-1' });
    // The answer got lost and it was sent again; then the same visitor once more.
    await post(first, { sid: 'ayni-kisi-1' });
    await post(note({ ...about, x: 'Kapandı dedim' }), { sid: 'ayni-kisi-1' });
    await post(note({ ...about, s: 'FIRIN', x: 'Bir yıldır kapalı' }));
    await post(note({ ...about, s: 'Kasap' }));
    await post(note({ ...about, k: 'tabela' }));
    // Spots without a building: some steps apart is the same place.
    const spot = { b: '', k: 'yol', e: -1, s: '', now: null } as const;
    for (const p of [[100, 0, 100], [107, 0, 103], [140, 0, 100]] as [number, number, number][]) await post(note({ ...spot, at: p }));
    const l = (await list()).filter((n) => n.b === 'w50' || !n.b);
    expect(l.find((n) => n.id === first.id)).toMatchObject({ n: 2, x: ['Kapandı', 'Kapandı dedim', 'Bir yıldır kapalı'] });
    expect(l.filter((n) => n.b === 'w50')).toHaveLength(3);
    expect(l.filter((n) => !n.b).map((n) => n.n).sort()).toEqual([1, 2]);
  });

  it('is not taken broken, too long, rude, or from another site', async () => {
    const before = (await list()).length;
    for (const x of [{ k: 'kat' }, { b: '<b>' }, { at: [1e9, 0, 0] }, { id: '../x' }, { p: [1] }, { e: 'x' }, { x: 'amına koyim' }, { x: 'bu ne s.i.k bir yer' }]) expect([x, await post({ ...note(), ...x })]).toEqual([x, 400]);
    expect(await post(null)).toBe(400);
    expect(await post(note(), { sid: '' })).toBe(400);
    for (const body of ['{', '[]', 'null', JSON.stringify({ d: note(), sid: 'x'.repeat(20_000), b: 'dev' })]) expect(await post(null, { body })).toBe(400);
    expect(await post(note(), { headers: { Origin: 'https://evil.example' } })).toBe(403);
    expect(await list()).toHaveLength(before);
    // Unknown fields are left out.
    await post({ ...note({ b: 'w70' }), foto: 'data:image/png;base64,AAAA', ad: 'Biri' });
    expect(JSON.stringify((await list()).find((n) => n.b === 'w70'))).not.toMatch(/base64|Biri/);
  });

  it('is answered with how many have come and how many are done', async () => {
    const say = async (d: NoteDraft) => (await fetch(`${at}/api/not`, { method: 'POST', headers: { 'CF-Connecting-IP': '203.0.113.251' }, body: JSON.stringify({ d, sid: `sayan-${id()}`, b: '20261228120000' }) })).json() as Promise<{ gelen: number; duzelen: number }>;
    const d = note({ b: 'w71', k: 'diger', s: '' });
    const first = await say(d);
    await mark([d.id], 'bitti');
    expect(await say(note({ b: 'w72' }))).toEqual({ tamam: 1, gelen: first.gelen + 1, duzelen: first.duzelen + 1 });
  });

  it('comes by quarter and card if that is asked for', async () => {
    const g = (await (await fetch(`${at}/api/arac/notlar?grup=1&durum=yeni`, { headers: { Authorization: `Bearer ${KEY}` } })).json()) as Gruplar;
    const l = (await list()).filter((n) => n.h === 'yeni');
    expect(g.not).toBe(l.length);
    // Every quarter with all its cards.
    expect(g.gruplar.flatMap((q) => q.kartlar!.flatMap((k) => k.notlar.map((n) => n.id))).sort()).toEqual(l.map((n) => n.id).sort());
    expect(g.gruplar.every((q) => q.kartlar!.length === q.kart)).toBe(true);
    expect((await fetch(`${at}/api/arac/notlar?grup=1`)).status).toBe(403);
  });

  it('is for nobody else to read: neither without a key, nor with a wrong one, nor with the invitation of a friend', async () => {
    for (const init of [{}, { method: 'POST', body: JSON.stringify({ ids: [], h: 'bitti' }) }]) {
      for (const key of ['', 'x'.repeat(40), encodeURIComponent(CODE), encodeURIComponent(CODE).padEnd(40, 'x'), KEY.slice(0, -1), `${KEY}x`]) expect((await door(init, key)).status).toBe(403);
      expect((await fetch(`${at}/api/arac/notlar`, init)).status).toBe(403);
    }
    expect((await door({ method: 'POST', body: '{"ids":["../x"],"h":"bitti"}' })).status).toBe(400);
  });
});

describe('the name of a street', () => {
  it('is counted for every proposed name, however it is written, and only an accepted one is handed on', async () => {
    const gul = street('w777', 'Gül Sokak');
    await post(gul);
    for (const ad of ['gül sk.', 'GÜL SOK', 'Gül Sokağı', 'gül']) expect(await post(street('w777', ad))).toBe(200);
    await post(street('w777', 'Lale Sokak'));
    await post(street('w778.1', '451 sokak', 'Eski Sokak'));
    const l = (await list()).filter((n) => n.k === 'sokak');
    expect(l.map((n) => [n.y, n.ad, n.n, n.s])).toEqual([['w777', 'Gül Sokak', 5, ''], ['w778.1', '451. Sokak', 1, 'Eski Sokak'], ['w777', 'Lale Sokak', 1, '']]);
    expect(roadNames(l)).toEqual({});
    await mark([l[2]!.id], 'kabul');
    // On second thoughts: a street has one name.
    expect(await mark([gul.id, l[1]!.id], 'kabul')).toEqual({ degisen: 3 });
    const now = await list();
    expect(roadNames(now)).toEqual({ w777: 'Gül Sokak', 'w778.1': '451. Sokak' });
    expect(exportNotes(now)).toMatchObject({ roadNames: { w777: 'Gül Sokak' }, notlar: expect.arrayContaining([expect.objectContaining({ konu: 'sokak', yol: 'w778.1', ad: '451. Sokak', simdikiAd: 'Eski Sokak', durum: 'kabul' })]) });
  });

  it('is only a name', async () => {
    for (const ad of ['', '...', 'Sokak', 'Orospu Sokak', 's.i.k sokağı', 'Ara 0532 123 45 67']) expect([ad, await post(street('w779', ad))]).toEqual([ad, 400]);
    for (const y of ['', '../w1', 'p12', 'w1<b>']) expect(await post(street(y, 'Gül Sokak'))).toBe(400);
    await post({ ...street('w779', 'Uzun Sokak'), x: 'yanında bir cümle', b: 'w12' });
    expect((await list()).find((q) => q.y === 'w779')).toMatchObject({ b: '', x: [] });
  });
});

describe('limits', () => {
  it('ten an hour for one visitor, sixty for one address, also after the server was updated', async () => {
    const got: number[] = [];
    for (let i = 0; i < 12; i++) got.push(await post(note({ b: 'w80' }), { sid: 'hevesli-1', from: '198.51.100.1' }));
    expect(got).toEqual([...Array<number>(10).fill(200), 429, 429]);
    const before = await list();
    await server.stop();
    await server.start();
    expect(await list()).toEqual(before);
    expect(await post(note({ b: 'w80' }), { sid: 'hevesli-1', from: '198.51.100.2' })).toBe(429);
    const house: number[] = [];
    for (let i = 0; i < 64; i++) house.push(await post(note({ b: 'w81' }), { sid: `okul-sirasi-${i}`, from: '198.51.100.3' }));
    expect(house.filter((s) => s === 200)).toHaveLength(60);
    expect(await post(note({ b: 'w81' }), { from: '198.51.100.4' })).toBe(200);
    // One address is not sixty people.
    expect((await list()).find((n) => n.b === 'w81')!.n).toBeLessThanOrEqual(4);
  }, 400_000);

  it('an old page that still wants to count a donkey gets a quiet no', async () => {
    const r = await fetch(`${at}/api/esek`, { method: 'POST', headers: { 'CF-Connecting-IP': '198.51.100.50' } });
    expect(r.status).toBe(404);
    expect(await fetch(`${at}/api/sayi`).then((q) => q.json())).toEqual({ toplam: 0 });
  });
});

it('tools/duzeltmeler.mjs fetches what is accepted, and marks exactly that as done when told to', async () => {
  const file = path(server.dir, 'duzeltmeler.json');
  // Beside this process, not instead of it: lines to the server that nobody looks after would break meanwhile.
  const run = (args: string[] = [], key = KEY, code = CODE) => new Promise<{ stdout: string; stderr: string }>((done) => {
    const out = { stdout: '', stderr: '' };
    const child = spawn(process.execPath, ['tools/duzeltmeler.mjs', at, `--dosya=${file}`, ...args], { env: { ...process.env, ARAC_ANAHTARI: key, ROOM_CODE: code } });
    child.stdout.on('data', (x) => (out.stdout += x));
    child.stderr.on('data', (x) => (out.stderr += x));
    child.once('close', () => done(out));
  });
  expect((await run([], 'x'.repeat(40))).stderr).toContain('ARAC_ANAHTARI');
  const [yes, no] = [note({ b: 'w300', k: 'baska' }), note({ b: 'w301', k: 'kaldir', s: 'Terzi' })];
  await post(yes);
  await post(no);
  await mark([yes.id], 'kabul');
  const first = await run();
  expect(first.stderr).toBe('');
  expect(first.stdout).toContain('"w777": "Gül Sokak"');
  expect(first.stdout).toContain('Bakılmamış kaldırma isteği: Terzi');
  expect(`${first.stdout}${readFileSync(file, 'utf8')}`).not.toMatch(new RegExp(`${KEY}|${CODE}`));
  const ids = () => (JSON.parse(readFileSync(file, 'utf8')) as { ziyaretciler: { notlar: { kimlik: string }[] } }).ziyaretciler.notlar.map((n) => n.kimlik);
  expect(ids()).toContain(yes.id);
  expect(ids()).not.toContain(no.id);
  // Accepted after the list was fetched: not in that release.
  await mark([no.id], 'kabul');
  expect((await run(['--bitti'])).stdout).toContain('"bitti" oldu');
  const l = await list();
  expect([yes, no].map((d) => l.find((n) => n.id === d.id)!.h)).toEqual(['bitti', 'kabul']);
  await run(['--hepsi']);
  expect(ids().length).toBe(l.length);
});
