import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Note } from '@shared/protocol';
import type { Durum, Kayit } from '@shared/yonetim';
import { Anahtarlar, Denemeler, clerkEvi, gosterilen, jetonOku, kurallar, sahibiMi, yonetim, type Ayar, type Kapilar } from '../worker/admin';
import { acilis, cephe, kabulEdilir, oyunda, sokaklar, surum, zaman } from '../client/src/admin/metin';

/** Nobody here exists: the addresses are invented, the keys are made for this run. */
const HOST = 'ornek-kedi-12.clerk.accounts.dev';
const PK = `pk_test_${btoa(`${HOST}$`)}`;
const SITE = 'https://biga.example.com';
const SAHIP = 'sahibi@ornek.com';
const NOW = Date.UTC(2026, 11, 28, 15);
const SEC = NOW / 1000;

const url64 = (b: ArrayBuffer | Uint8Array | string) => Buffer.from(b as Uint8Array).toString('base64url');
const make = () => crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
let own: CryptoKeyPair;
let other: CryptoKeyPair;
let jwks: object;
beforeAll(async () => {
  [own, other] = await Promise.all([make(), make()]);
  jwks = { keys: [{ ...(await crypto.subtle.exportKey('jwk', own.publicKey)), kid: 'ins_1', use: 'sig', alg: 'RS256' }] };
});
const claims = (more: object = {}) => ({ iss: `https://${HOST}`, azp: SITE, sub: 'user_1', sid: 'sess_1', iat: SEC - 10, nbf: SEC - 20, exp: SEC + 50, email: SAHIP, email_verified: true, ...more });
async function token(more: object = {}, { head = {}, key = own }: { head?: object; key?: CryptoKeyPair } = {}): Promise<string> {
  const text = `${url64(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'ins_1', ...head }))}.${url64(JSON.stringify(claims(more)))}`;
  return `${text}.${url64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key.privateKey, new TextEncoder().encode(text)))}`;
}
let asked: string[];
const ring = (answer: () => Response = () => Response.json(jwks)) => new Anahtarlar((u) => (asked.push(u), Promise.resolve(answer())));
const read = (t: string, now = NOW, keys = ring()) => jetonOku(t, HOST, SITE, keys, now);
beforeEach(() => void (asked = []));

describe('the token', () => {
  it('of our own Clerk for this page is read', async () => {
    expect(await read(await token())).toEqual({ email: SAHIP, dogru: true, sid: 'sess_1' });
    expect(asked).toEqual([`https://${HOST}/.well-known/jwks.json`]);
  });
  it.each([
    ['expired', { exp: SEC - 60 }], ['not valid yet', { nbf: SEC + 60 }], ['without an end', { exp: undefined }], ['with an end that is no number', { exp: '9999999999' }],
    ['of another issuer', { iss: 'https://baska-kedi-1.clerk.accounts.dev' }], ['of an issuer that only begins the same', { iss: `https://${HOST}.evil.example` }],
    ['for another origin', { azp: 'https://evil.example' }], ['for our address without encryption', { azp: 'http://biga.example.com' }], ['for no origin', { azp: undefined }],
    ['that is no session', { sid: undefined }], ['of an unfinished sign-in', { sts: 'pending' }], ['of somebody acting for the owner', { act: { sub: 'user_2' } }],
  ])('%s is refused', async (_, more) => expect(await read(await token(more))).toBeNull());

  it('is refused unsigned, with another algorithm, another key or changed contents', async () => {
    const good = await token();
    const [h, p, s] = good.split('.') as [string, string, string];
    const head = (x: object) => url64(JSON.stringify(x));
    const forged = url64(JSON.stringify(claims({ email: 'baskasi@ornek.com' })));
    const hs = async () => {
      // The public key used as if it were a shared secret.
      const k = await crypto.subtle.importKey('raw', await crypto.subtle.exportKey('spki', own.publicKey), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      const text = `${head({ alg: 'HS256', typ: 'JWT', kid: 'ins_1' })}.${p}`;
      return `${text}.${url64(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(text)))}`;
    };
    for (const t of [`${h}.${p}.`, `${head({ alg: 'none', kid: 'ins_1' })}.${p}.${s}`, `${head({ alg: 'none' })}.${p}.`, await hs(), `${h}.${forged}.${s}`, await token({}, { key: other }), await token({}, { head: { crit: ['x'] } }), await token({}, { head: { kid: 'baska' } }), '', 'a.b.c', `${good}.${s}`, 'x'.repeat(9000)])
      expect([t.slice(0, 30), await read(t)]).toEqual([t.slice(0, 30), null]);
  });

  it('keys are asked for once an hour, and invented key names do not become a flood of questions', async () => {
    const keys = ring();
    const t = await token();
    for (let i = 0; i < 5; i++) expect(await read(t, NOW + i, keys)).not.toBeNull();
    expect(asked).toHaveLength(1);
    for (let i = 0; i < 50; i++) await read(await token({}, { head: { kid: `uydurma-${i}` } }), NOW + 61_000 - 60_000 + i, keys);
    expect(asked).toHaveLength(1);
    expect(await read(await token({ exp: SEC + 9000 }), NOW + 3_700_000, keys)).not.toBeNull();
    expect(asked).toHaveLength(2);
  });
  it('stays valid while Clerk is out of reach for a while, but not without any key', async () => {
    let down = false;
    const keys = ring(() => (down ? new Response('', { status: 500 }) : Response.json(jwks)));
    const t = await token({ exp: SEC + 200_000 });
    expect(await read(t, NOW, keys)).not.toBeNull();
    down = true;
    expect(await read(t, NOW + 2 * 3_600_000, keys)).not.toBeNull();
    expect(await read(t, NOW + 25 * 3_600_000, keys)).toBeNull();
    expect(await read(t, NOW, ring(() => new Response('', { status: 500 })))).toBeNull();
  });
});

describe('who is the owner', () => {
  const is = (email: string | null, setting: string | undefined = SAHIP, dogru = true) => sahibiMi({ email, dogru, sid: 's' }, setting);
  it('one of the addresses in the setting, whatever the capitals and spaces', () => {
    for (const e of [SAHIP, 'Sahibi@Ornek.COM', ` ${SAHIP} `]) expect(is(e)).toBe(true);
    expect(is('iki@ornek.com', ` bir@ornek.com ,\n IKI@ornek.com `)).toBe(true);
  });
  it('nobody without the setting, without a verified address, or without an address', () => {
    for (const s of ['', ' ', ',', undefined]) expect(sahibiMi({ email: SAHIP, dogru: true, sid: 's' }, s)).toBe(false);
    expect(is(SAHIP, SAHIP, false)).toBe(false);
    expect(is(null)).toBe(false);
    expect(is('', ',')).toBe(false);
  });
  it('nobody whose address only looks like it', () => {
    // Dots, a plus, a longer end, Cyrillic and Turkish letters, wide letters, an invisible one, two at once.
    for (const e of ['s.ahibi@ornek.com', 'sahibi+x@ornek.com', 'sahibi+clerk_test@ornek.com', 'sahibi@ornek.com.tr', 'xsahibi@ornek.com', 'sаhibi@ornek.com', 'sahıbı@ornek.com', 'SAHİBİ@ornek.com', 'ｓahibi@ornek.com', 'sahibi\u200b@ornek.com', `${SAHIP},x@ornek.com`, `x@ornek.com ${SAHIP}`]) expect([e, is(e)]).toEqual([e, false]);
    // The Kelvin sign: its small form is an ordinary k.
    expect(is('\u212aedi@ornek.com', 'kedi@ornek.com')).toBe(false);
  });
  it('only a real true counts as verified', async () => {
    for (const v of ['true', 1, null, undefined, false]) expect((await read(await token({ email_verified: v })))?.dogru).toBe(false);
  });
});

it('the publishable key gives a host name or nothing', () => {
  expect(clerkEvi(PK)).toBe(HOST);
  expect(clerkEvi(` pk_live_${btoa('clerk.example.com$').replace(/=+$/, '')} `)).toBe('clerk.example.com');
  for (const k of [undefined, '', 'pk_test_', 'pk_test_!!', `sk_test_${btoa(`${HOST}$`)}`, `pk_test_${btoa(HOST)}`, `pk_test_${btoa("x.com; script-src *$")}`, `pk_test_${btoa('x.com/a$')}`, `pk_test_${btoa('localhost$')}`]) expect(clerkEvi(k)).toBe('');
});

/** Remembers what was asked of the stores. */
function doors() {
  const calls: [string, ...unknown[]][] = [];
  const list = new Denemeler();
  const say = (name: string, answer: unknown) => (...a: unknown[]) => (calls.push([name, ...a]), Promise.resolve(answer));
  const k = {
    defter: { liste: say('liste', { notlar: [], toplam: 0 }), gruplu: say('gruplu', { gruplar: [], sicak: [], kart: 0, not: 0 }), ozet: say('ozet', {}), isaretle: say('isaretle', []), sil: say('sil', { silinen: [], geri: 0 }), geriAl: say('geriAl', []), adlariKabulEt: say('adlar', []), engelle: say('engelle', true), engelleriKaldir: say('kaldir', undefined) },
    sayac: { olcum: say('olcum', {}), denemeler: () => Promise.resolve(list.yeni(NOW)), denendi: (e: string, sid: string) => (list.ekle(e, sid, NOW), Promise.resolve()), goruldu: (t: number) => (list.gordum(t, NOW), Promise.resolve()) },
    kimler: () => Promise.reject(new Error('yok')),
  } as unknown as Kapilar;
  return { k, calls, list };
}
const env = (more: Partial<Ayar> = {}): Ayar => ({ CLERK_PUBLISHABLE_KEY: PK, ADMIN_EMAILS: SAHIP, ASSETS: { fetch: () => Promise.resolve(new Response('<!doctype html><title>Giriş</title>')) }, ...more });
let house = 0;
/** Every question from another address, unless told otherwise. */
async function ask(path: string, { t, k = doors().k, e = env(), headers = {}, body, net = `ev-${house++}` }: { t?: string; k?: Kapilar; e?: Ayar; headers?: Record<string, string>; body?: unknown; net?: string } = {}) {
  const r = await yonetim(new Request(SITE + path, { method: body === undefined ? 'GET' : 'POST', headers: { ...(t ? { Authorization: `Bearer ${t}` } : {}), ...(body === undefined ? {} : { Origin: SITE }), ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), e, net, k, { keyring: ring(), now: NOW });
  return { status: r.status, text: await r.text(), headers: r.headers };
}

describe('the page', () => {
  it('says nothing, is found by nobody and may only talk to us and Clerk', async () => {
    const r = await ask('/admin?__clerk_db_jwt=x');
    expect(r.status).toBe(200);
    expect(r.headers.get('X-Robots-Tag')).toContain('noindex');
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    const csp = r.headers.get('Content-Security-Policy')!;
    expect(csp).toBe(kurallar(HOST));
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(/script-src ([^;]+)/.exec(csp)![1]).toBe(`'self' https://${HOST} https://challenges.cloudflare.com https://*.protect.clerk.com`);
    expect(csp).not.toMatch(/unsafe-eval|script-src[^;]*unsafe-inline|\shttps?:(\s|;|$)/);
    expect(kurallar('')).not.toMatch(/https?:/);
  });
  it('tells Clerk’s public key, nothing else, and nothing at all while it is not set', async () => {
    expect(JSON.parse((await ask('/api/admin/giris')).text)).toEqual({ anahtar: PK, ev: HOST });
    expect(await ask('/api/admin/giris', { e: env({ CLERK_PUBLISHABLE_KEY: '' }) })).toMatchObject({ status: 503, text: '' });
  });
});

describe('the data', () => {
  it('goes to the owner alone', async () => {
    const d = doors();
    const r = await ask('/api/admin/durum?gun=7', { t: await token(), k: d.k });
    expect(r.status).toBe(200);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    expect(JSON.parse(r.text) as Durum).toMatchObject({ gun: 7, cevrim: null, denemeler: [], an: NOW });
    expect(d.calls).toContainEqual(['olcum', 7]);
  });
  it('to nobody without a token, from another site, or while no owner is set', async () => {
    const d = doors();
    const t = await token();
    for (const [o, status] of [
      [{}, 401], [{ t: 'null' }, 401], [{ t: await token({ exp: SEC - 60 }) }, 401], [{ t, headers: { Origin: 'https://evil.example' } }, 403], [{ t, headers: { Origin: 'http://localhost' } }, 403], [{ t, headers: { 'Sec-Fetch-Site': 'cross-site' } }, 403],
      [{ t, e: env({ ADMIN_EMAILS: '' }) }, 403], [{ t, e: env({ CLERK_PUBLISHABLE_KEY: '' }) }, 401],
    ] as const) expect(await ask('/api/admin/durum', { ...o, k: d.k })).toMatchObject({ status, text: '' });
    expect(d.calls).toEqual([]);
  });
  it('to nobody else: no word, and his attempt is written down', async () => {
    const d = doors();
    const log = [vi.spyOn(console, 'warn'), vi.spyOn(console, 'error'), vi.spyOn(console, 'log')].map((s) => s.mockImplementation(() => {}));
    const him = { email: 'Baskasi@ornek.com', sid: 'sess_9' };
    for (const path of ['/api/admin/durum', '/api/admin/notlar', '/api/admin/yok']) expect(await ask(path, { t: await token(him), k: d.k })).toMatchObject({ status: 403, text: '' });
    await ask('/api/admin/notlar', { t: await token({ ...him, sid: 'sess_10' }), k: d.k, body: { is: 'sil', ids: ['abcdefgh1'] } });
    await ask('/api/admin/durum', { t: await token({ email: SAHIP, email_verified: false, sid: 'sess_11' }), k: d.k });
    await ask('/api/admin/durum', { t: await token({ email: undefined, sid: 'sess_12' }), k: d.k });
    expect(d.calls).toEqual([]);
    // Three questions of one visit are one attempt.
    expect(d.list.yeni(NOW).map((a) => [a.e, a.n])).toEqual(expect.arrayContaining([['Baskasi@ornek.com', 2], [SAHIP, 1], ['Adresi bilinmeyen hesap', 1]]));
    expect(JSON.stringify(log.map((s) => s.mock.calls))).not.toMatch(/@/);
    log.forEach((s) => s.mockRestore());

    const seen = JSON.parse((await ask('/api/admin/durum', { t: await token(), k: d.k })).text) as Durum;
    expect(seen.denemeler).toHaveLength(3);
    expect((await ask('/api/admin/gordum', { t: await token(), k: d.k, body: { en: seen.denemeler[0]!.son } })).status).toBe(200);
    expect((JSON.parse((await ask('/api/admin/durum', { t: await token(), k: d.k })).text) as Durum).denemeler).toEqual([]);
  });
  it('guessing from one address is stopped', async () => {
    const got: number[] = [];
    for (let i = 0; i < 25; i++) got.push((await ask('/api/admin/durum', { t: 'a.b.c', net: 'kapi-calan' })).status);
    expect(got.filter((s) => s === 401)).toHaveLength(20);
    expect(got.at(-1)).toBe(429);
    expect((await ask('/api/admin/durum', { t: await token() })).status).toBe(200);
  });
  it('is changed only by known orders with proper ids', async () => {
    const d = doors();
    const t = await token();
    const post = async (body: unknown) => (await ask('/api/admin/notlar', { t, k: d.k, body })).status;
    for (const b of [{}, { is: 'sil' }, { is: 'sil', ids: [] }, { is: 'sil', ids: ['../x'] }, { is: 'isaretle', ids: ['abcdefgh1'], h: 'x' }, { is: 'adlar', enAz: 0 }, { is: 'engelle', ids: ['abcdefgh1', 'abcdefgh2'] }, [], null]) expect(await post(b)).toBe(400);
    expect(d.calls).toEqual([]);
    for (const b of [{ is: 'isaretle', ids: ['abcdefgh1'], h: 'kabul' }, { is: 'sil', ids: ['abcdefgh1'] }, { is: 'geriAl', ids: ['abcdefgh1'] }, { is: 'adlar', enAz: 3 }, { is: 'engelle', ids: ['abcdefgh1'] }, { is: 'engelleriKaldir' }]) expect(await post(b)).toBe(200);
    expect(d.calls).toEqual([['isaretle', ['abcdefgh1'], 'kabul'], ['sil', ['abcdefgh1']], ['geriAl', ['abcdefgh1']], ['adlar', 3], ['engelle', 'abcdefgh1'], ['kaldir']]);
    // Without saying where it comes from nothing is changed.
    const r = await yonetim(new Request(`${SITE}/api/admin/gordum`, { method: 'POST', headers: { Authorization: `Bearer ${t}` }, body: '{"en":1}' }), env(), 'ev-x', d.k, { keyring: ring(), now: NOW });
    expect(r.status).toBe(403);
  });
});

describe('attempts', () => {
  const DAY = 86_400_000;
  it('are forgotten after 30 days, and there are never more than 200', () => {
    const d = new Denemeler();
    d.ekle('eski@ornek.com', 's', NOW);
    for (let i = 0; i < 300; i++) d.ekle(`k${i}@ornek.com`, 's', NOW + i + 1);
    expect(d.kayit.list).toHaveLength(200);
    expect(d.yeni(NOW + 1000)[0]!.e).toBe('k299@ornek.com');
    expect(d.eskit(NOW + 31 * DAY)).toBe(true);
    expect(d.kayit.list).toEqual([]);
  });
  it('come back when he tries again, and "Gördüm" neither moves back nor hides what it has not shown', () => {
    const d = new Denemeler();
    d.ekle('a@ornek.com', 's1', NOW);
    d.gordum(NOW, NOW + 5);
    expect(d.yeni(NOW + 5)).toEqual([]);
    d.gordum(NOW - DAY, NOW + 5);
    expect(d.yeni(NOW + 5)).toEqual([]);
    d.ekle('a@ornek.com', 's2', NOW + 10);
    d.gordum(NOW + 9 * DAY, NOW + 9);
    expect(d.yeni(NOW + 11)).toEqual([{ e: 'a@ornek.com', n: 2, ilk: NOW, son: NOW + 10 }]);
  });
  it('show an address on one line, without tricks', () => {
    expect(gosterilen('a@ornek.com\n\u202eFAKE')).toBe('a@ornek.com FAKE');
    expect(gosterilen('x'.repeat(500))).toHaveLength(120);
    expect(gosterilen(null)).toBe('Adresi bilinmeyen hesap');
  });
});

describe('what the owner reads', () => {
  const note = (more: Partial<Note> = {}): Kayit => ({ id: 'abcdefgh1', b: 'w1', k: 'tabela', at: [1, 0, 2], p: [10.04, 1, -20, 0, 0], e: 2, t: 0.5, s: 'Fırın', now: null, n: 1, c: NOW, u: NOW, x: [], ver: '20261228120000', h: 'yeni', ht: 0, engellenebilir: true, ...more });
  it('names the side of the building he stood in front of', () => {
    // Looking north one sees the south side; the yaw turns against the clock.
    expect(cephe(note())).toBe('Güney cephesi');
    expect(cephe(note({ p: [0, 0, 0, Math.PI / 2, 0] }))).toBe('Doğu cephesi');
    expect(cephe(note({ b: '', e: -1 }))).toBe('');
    expect(oyunda(note())).toBe('/#yer=10.0,-20.0,0.00');
  });
  it('counts the votes per spelling, and accepts only a clear winner', () => {
    const s = sokaklar([note({ k: 'sokak', y: 'w7', ad: 'Lale Sokak', n: 2, s: '' }), note({ k: 'sokak', y: 'w8', ad: 'Ak Sokak', n: 3 }), note({ k: 'sokak', y: 'w8', ad: 'Kara Sokak', n: 3 }), note({ k: 'sokak', y: 'w7', ad: 'Gül Sokak', n: 5, s: '' }), note()]);
    expect(s.map((x) => [x.y, x.oy, x.adlar.map((a) => a.ad)])).toEqual([['w7', 7, ['Gül Sokak', 'Lale Sokak']], ['w8', 6, ['Ak Sokak', 'Kara Sokak']]]);
    expect([kabulEdilir(s, 3), kabulEdilir(s, 6)]).toEqual([1, 0]);
  });
  describe('how phones come into the town', () => {
    const rows = (o: Record<string, number>) => Object.entries(o).map(([ad, n]) => ({ ad, n }));
    const n = {
      'adim-tabela': rows({ 0: 60 }), 'adim-veri': rows({ 0: 10, 1: 30, 2: 20 }), 'adim-evler': rows({ 2: 20, 3: 28, 4: 12 }), 'adim-sokak': rows({ 3: 20, 4: 40 }),
      kaldi: rows({ veri: 25, tabela: 10, hic: 3, evler: 2 }),
    };
    it('says at every step who is still there, who gave up waiting for it, and where most did', () => {
      const a = acilis(n)!;
      expect(a).toMatchObject({ telefon: 100, varan: 60, cikan: 40 });
      expect(a.adimlar.map((s) => [s.ad, s.gelen, s.cikan, s.en])).toEqual([['Tabela göründü', 97, 3, false], ['Harita ve zemin geldi', 87, 10, false], ['Evler kuruldu', 62, 25, true], ['Sokağa girilebiliyor', 60, 2, false]]);
    });
    it('tells the wait in words, the slow ones apart', () => {
      expect(acilis(n)!.adimlar.map((s) => s.bekleme)).toEqual(['Yarısı 5 saniye dolmadan gördü', 'Yarısı 10 saniye dolmadan gördü', 'Yarısı 40 saniye dolmadan gördü, 40 saniyeden uzun bekleyen %20', 'Yarıdan çoğu 40 saniyeden uzun bekledi']);
    });
    it('has nothing to say without numbers, and does not stumble over half of them', () => {
      expect([acilis({}), acilis({ kaldi: [], y: rows({ 1: 5 }) })]).toEqual([null, null]);
      expect(acilis({ kaldi: rows({ hic: 2 }) })).toMatchObject({ telefon: 2, varan: 0, adimlar: [{ gelen: 0, cikan: 2, bekleme: '', en: true }, { gelen: 0 }, {}, {}] });
      const all = acilis({ 'adim-tabela': rows({ 0: 4 }), 'adim-sokak': rows({ 1: 4 }) })!;
      expect([all.cikan, all.adimlar.map((s) => s.gelen), all.adimlar.some((s) => s.en)]).toEqual([0, [4, 4, 4, 4], false]);
      // Nobody is lost on the way, whatever the server has counted.
      const odd = acilis({ 'adim-sokak': rows({ 1: 4 }), kaldi: rows({ sokak: 1, evler: 1 }) })!;
      expect(odd.adimlar.at(-1)).toMatchObject({ gelen: odd.varan, cikan: 2 });
    });
  });
  it('tells times as they are in Biga', () => {
    expect(zaman(NOW, NOW)).toBe('bugün 18:00');
    expect(zaman(NOW - 20 * 3_600_000, NOW)).toBe('dün 22:00');
    expect(surum('20261228210500')).toBe('29 Aralık 00:05');
  });
  it('is never HTML: nothing in the page writes any', async () => {
    const { readFileSync, readdirSync } = await import('node:fs');
    for (const f of readdirSync('client/src/admin')) expect(readFileSync(`client/src/admin/${f}`, 'utf8'), f).not.toMatch(/innerHTML|outerHTML|insertAdjacent|dangerouslySet|document\.write|eval\(/);
  });
});
