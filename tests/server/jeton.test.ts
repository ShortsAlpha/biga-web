import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Durum } from '@shared/yonetim';
import { PORT, Server, sleep } from './harness';

/**
 * The owner's way in, all of it in the real runtime and with the settings of wrangler.jsonc: the worker fetches the keys itself, with
 * its own options, and reads a signed token. Only the address of Clerk leads to a server of this test, and the page seems to be
 * open to the world, because some of the code does something else at home.
 */
const HOST = 'ornek-kedi-12.clerk.accounts.dev';
const SITE = 'https://biga.example.com';
const key = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwks = JSON.stringify({ keys: [{ ...(await crypto.subtle.exportKey('jwk', key.publicKey)), kid: 'ins_1', use: 'sig', alg: 'RS256' }] });
/** Leads elsewhere at first; there the keys would be right. */
let moved = true;
const asked: string[] = [];
const clerk = createServer((q, r) => {
  asked.push(q.url!);
  if (moved && q.url !== '/baska') r.writeHead(302, { Location: '/baska' }).end();
  else r.writeHead(200, { 'Content-Type': 'application/json' }).end(jwks);
});
const dir = mkdtempSync(join(tmpdir(), 'biga-jeton-'));
const server = new Server(`CLERK_PUBLISHABLE_KEY='pk_test_${btoa(`${HOST}$`)}'\nADMIN_EMAILS='sahibi@ornek.com'\n`, '', { 'admin.html': 'sayfa', 'index.html': 'oyun' });
beforeAll(async () => {
  await new Promise<void>((done) => clerk.listen(0, '127.0.0.1', done));
  const there = `http://127.0.0.1:${(clerk.address() as AddressInfo).port}`;
  writeFileSync(join(dir, 'giris.ts'), `
import app from ${JSON.stringify(resolve('worker/index.ts').replaceAll('\\', '/'))};
export * from ${JSON.stringify(resolve('worker/index.ts').replaceAll('\\', '/'))};
const real = globalThis.fetch;
// The same call with the same options, only to another address.
globalThis.fetch = ((url: string, init?: RequestInit) => real(String(url).replace('https://${HOST}', '${there}'), init)) as typeof fetch;
export default { fetch(req: Request, env: never, ctx: never) {
  const u = new URL(req.url);
  return (app as any).fetch(new Request('${SITE}' + u.pathname + u.search, req), env, ctx);
} };
`);
  const settings = readFileSync('wrangler.jsonc', 'utf8');
  expect(settings).toContain('"main": "worker/index.ts"');
  writeFileSync(join(dir, 'wrangler.jsonc'), settings.replace('"main": "worker/index.ts"', '"main": "giris.ts"').replace('"$schema": "node_modules/wrangler/config-schema.json",', ''));
  process.env.WORKER_DIR = dir;
  await server.start();
});
afterAll(async () => {
  await server.dispose();
  clerk.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
});

const b64 = (x: string | ArrayBuffer) => Buffer.from(x as string).toString('base64url');
/** As a development instance of Clerk signs a session: its own claims of version 2, and the two that the owner has added. */
async function token(more: object = {}): Promise<string> {
  const s = Math.floor(Date.now() / 1000);
  const text = [{ alg: 'RS256', cat: 'cl_x', kid: 'ins_1', oiat: s, typ: 'JWT' }, { azp: SITE, email: 'sahibi@ornek.com', email_verified: true, exp: s + 60, fva: [0, -1], iat: s, iss: `https://${HOST}`, jti: 'x', nbf: s - 10, sid: 'sess_1', sts: 'active', sub: 'user_1', v: 2, ...more }].map((x) => b64(JSON.stringify(x))).join('.');
  return `${text}.${b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key.privateKey, new TextEncoder().encode(text)))}`;
}
const ask = async (t: string) => {
  const r = await fetch(`http://127.0.0.1:${PORT}/api/admin/durum?gun=1`, { headers: { Authorization: `Bearer ${t}` } });
  return { status: r.status, text: await r.text() };
};

it('the keys come from Clerk’s own address or not at all', async () => {
  expect((await ask(await token())).status).toBe(401);
  // Asked, and the redirect was not followed.
  expect(asked).toEqual(['/.well-known/jwks.json']);
  moved = false;
  // While it has no key the worker asks again after five seconds.
  await sleep(5500);
  expect(await ask(await token())).toMatchObject({ status: 200 });
  expect(asked).toHaveLength(2);
});

it('the owner sees his data, everybody else nothing, and he is told about them', async () => {
  // The documentation calls `email_verified` a boolean; a word is not one.
  for (const more of [{ email: 'baskasi@ornek.com', sid: 'sess_2' }, { email_verified: 'true', sid: 'sess_3' }]) expect(await ask(await token(more))).toEqual({ status: 403, text: '' });
  const d = JSON.parse((await ask(await token())).text) as Durum;
  expect(d.denemeler.map((a) => a.e).sort()).toEqual(['baskasi@ornek.com', 'sahibi@ornek.com']);
  expect(d).toMatchObject({ cevrim: [], notlar: { engelli: 0 } });
  expect(server.log).not.toMatch(/baskasi@|alınamadı.*alınamadı/s);
});

it('the numbers of the start screen go through the cache of the data centre', async () => {
  for (let i = 0; i < 2; i++) {
    const r = await fetch(`http://127.0.0.1:${PORT}/api/sayi`);
    expect([r.status, r.headers.get('Cache-Control')]).toEqual([200, 'public, max-age=60']);
    expect(await r.json()).toHaveProperty('toplam');
  }
});
