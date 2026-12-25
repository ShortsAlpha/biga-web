import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { FixDraft } from '@shared/protocol';
import { Client, Server, sleep } from './harness';

/** What players write down about the town ("Binayı düzelt") under the real worker. */
const server = new Server();
beforeAll(() => server.start());
afterAll(() => server.dispose());
const all: Client[] = [];
const join = async (name: string) => {
  const c = new Client(name);
  all.push(c);
  return c.join();
};
afterEach(async () => {
  await Promise.all(all.splice(0).map((c) => c.close()));
  await sleep(50);
});

describe('notes about the town', () => {
  const note = (id: string, extra: Partial<FixDraft> = {}): FixDraft => ({ id, b: 'w12', k: 'kat', at: [1, 2, 3], p: [0, 0, 0, 1, 0], e: 0, t: 0.5, v: '4', s: '', x: '', now: { f: 6, h: 18, kind: 'apt', look: '', wc: '#ffffff', roof: 'flat', rc: '#888888', name: '', signs: '' }, ...extra });

  it('keeps what is wrong in the town, for those inside only', async () => {
    const [a, b] = [await join('Ayşe'), await join('Can')];
    a.send({ t: 'fix', d: note('birincinot0') });
    a.send({ t: 'fix', d: note('birincinot1', { x: 'Üç katlı' }) });
    const seen = await b.wait('fix', (m) => m.f.id === 'birincinot1');
    expect(seen.f).toMatchObject({ n: 'Ayşe', b: 'w12', v: '4', x: 'Üç katlı', now: { f: 6 } });
    expect(Math.abs(seen.f.c - Date.now())).toBeLessThan(3000);
    await a.wait('fix', (m) => m.f.id === 'birincinot1');
    // Sent once more after a lost receipt: answered, not stored twice.
    a.send({ t: 'fix', d: note('birincinot1', { x: 'Başka' }) });
    expect((await a.wait('fix', (m) => m.f.id === 'birincinot1')).f.x).toBe('Üç katlı');
    b.send({ t: 'fixes' });
    const list = (await b.wait('fixes')).list.filter((f) => f.id === 'birincinot1');
    expect(list).toHaveLength(1);
    // A guest gets nothing, neither the list nor new notes, and cannot write or delete.
    const guest = await new Client('Misafir').connect(null);
    all.push(guest);
    await guest.wait('welcome');
    guest.send({ t: 'fixes' });
    guest.send({ t: 'fix', d: note('misafirnotu1') });
    guest.send({ t: 'fixdel', id: 'birincinot1' });
    a.send({ t: 'fix', d: note('ikincinot01') });
    await b.wait('fix', (m) => m.f.id === 'ikincinot01');
    await sleep(200);
    expect(guest.got.filter((m) => m.t.startsWith('fix'))).toEqual([]);
    b.send({ t: 'fixes' });
    const ids = (await b.wait('fixes')).list.map((f) => f.id);
    expect(ids).toContain('birincinot1');
    expect(ids).not.toContain('misafirnotu1');
    b.send({ t: 'fixdel', id: 'birincinot1' });
    expect((await a.wait('fixdel')).id).toBe('birincinot1');
    a.send({ t: 'fixes' });
    expect((await a.wait('fixes')).list.some((f) => f.id === 'birincinot1')).toBe(false);
  });

  it('does not take a flood of notes', async () => {
    const [a, b] = [await join('A'), await join('B')];
    for (let i = 0; i < 30; i++) a.send({ t: 'fix', d: note(`sel${String(i).padStart(6, '0')}`) });
    await sleep(600);
    expect(b.got.filter((m) => m.t === 'fix').length).toBeLessThanOrEqual(13);
    expect(a.closed).toBeNull();
  });

  it('remembers the notes after a restart', async () => {
    const a = await join('A');
    a.send({ t: 'fix', d: note('kalicinot01') });
    await a.wait('fix', (m) => m.f.id === 'kalicinot01');
    await a.close();
    await server.stop();
    await server.start();
    const b = await join('B');
    b.send({ t: 'fixes' });
    expect((await b.wait('fixes')).list.find((f) => f.id === 'kalicinot01')).toMatchObject({ n: 'A', v: '4' });
  }, 400_000);
});
