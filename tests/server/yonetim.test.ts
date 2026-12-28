import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Geldi, Gitti } from '@shared/olcum';
import { PORT, Server, sleep } from './harness';

/** The owner's page and the counting of visits under the real worker. Who gets in is tested with made-up keys in tests/admin.test.ts. */
const HOST = 'ornek-kedi-12.clerk.accounts.dev';
const PAGE = '<!doctype html><title>Giriş</title>';
const server = new Server(`CLERK_PUBLISHABLE_KEY='pk_test_${btoa(`${HOST}$`)}'\nADMIN_EMAILS='sahibi@ornek.com'\n`, '', { 'admin.html': PAGE, 'index.html': 'oyun' });
beforeAll(() => server.start());
afterAll(() => server.dispose());
const at = `http://127.0.0.1:${PORT}`;

describe('/admin', () => {
  it('is served with its rules, whatever Clerk adds to the address', async () => {
    for (const path of ['/admin', '/admin/', '/admin.html', '/admin?__clerk_db_jwt=x']) {
      const r = await fetch(at + path, { redirect: 'manual' });
      expect([path, r.status, await r.text()]).toEqual([path, 200, PAGE]);
      expect(r.headers.get('Content-Security-Policy')).toContain(`script-src 'self' https://${HOST} `);
      expect(r.headers.get('X-Robots-Tag')).toContain('noindex');
      expect(r.headers.get('Cache-Control')).toBe('no-store');
    }
    expect((await fetch(`${at}/`)).headers.get('Content-Security-Policy')).toBeNull();
  });
  it('has no data without a token', async () => {
    for (const path of ['durum', 'notlar', 'gordum']) {
      const r = await fetch(`${at}/api/admin/${path}`, { headers: { Authorization: 'Bearer a.b.c' } });
      expect([r.status, await r.text(), r.headers.get('Cache-Control')]).toEqual([401, '', 'no-store']);
    }
    expect(server.log).not.toMatch(/ornek\.com/);
  });
});

describe('a visit', () => {
  const send = (m: unknown, headers: Record<string, string> = { Origin: at }) => fetch(`${at}/api/ziyaret`, { method: 'POST', headers, body: JSON.stringify(m) }).then(async (r) => (await r.text(), r.status));
  const geldi: Geldi = { t: 'geldi', v: 'dev', c: 'telefon', b: 'instagram', y: 1, k: 'telefon-2' };
  const gitti: Gitti = { t: 'gitti', v: 'dev', c: 'telefon', b: 'instagram', h: true, s: 1, f: 2, ara: [], yok: ['gül sokak'], yer: [], arac: ['taksi'], foto: 1, esek: false, hata: [] };
  const total = async () => ((await (await fetch(`${at}/api/sayi`)).json()) as { toplam: number }).toplam;
  it('is counted when the town was reached, once, also after the server slept', async () => {
    const before = await total();
    expect(await send(geldi)).toBe(200);
    expect(await send(gitti)).toBe(200);
    expect(await total()).toBe(before + 1);
    await sleep(4500);
    await server.stop();
    await server.start();
    expect(await total()).toBe(before + 1);
  });
  it('is refused as nonsense, from another site, or from nowhere', async () => {
    const before = await total();
    for (const m of [{}, null, { ...geldi, b: 'x' }, { ...gitti, hata: ['x'.repeat(20_000)] }]) expect(await send(m)).toBe(400);
    expect(await send(geldi, { Origin: 'https://evil.example' })).toBe(403);
    expect(await send(geldi, {})).toBe(400);
    expect(await total()).toBe(before);
  });
});
