import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { connect, createServer, type AddressInfo, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { LINE, asProtocol } from '@shared/davet';
import { PROTOCOL, type ClientMsg, type Kind, type Pose, type ServerMsg } from '@shared/protocol';

export const PORT = await new Promise<number>((done, failed) => {
  const probe = createServer().once('error', failed).listen(0, '127.0.0.1', () => {
    const { port } = probe.address() as AddressInfo;
    probe.close(() => done(port));
  });
});
/** With Turkish letters on purpose. */
export const CODE = `Çınar-${crypto.randomUUID().slice(0, 6)}`;
export const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The real worker under `wrangler dev`, with its own code and storage. */
export class Server {
  readonly dir = mkdtempSync(join(tmpdir(), 'biga-'));
  private child: ChildProcess | null = null;
  log = '';
  /** `extra` are more settings; `build` pretends that the page was built under this name; `site`: published files. */
  constructor(extra = '', build = '', site: Record<string, string> = {}) {
    mkdirSync(join(this.dir, 'site'));
    if (build) writeFileSync(join(this.dir, 'site', 'surum.json'), JSON.stringify({ build }));
    for (const [name, text] of Object.entries(site)) {
      mkdirSync(dirname(join(this.dir, 'site', name)), { recursive: true });
      writeFileSync(join(this.dir, 'site', name), text);
    }
    writeFileSync(join(this.dir, 'env'), `ROOM_CODE='${CODE}'\n${extra}`);
  }
  async start(): Promise<void> {
    this.child = spawn(
      process.execPath,
      [resolve('node_modules/wrangler/bin/wrangler.js'), 'dev', '--assets', join(this.dir, 'site'), '--port', String(PORT), '--inspector-port', '0', '--persist-to', join(this.dir, 'state'), '--env-file', join(this.dir, 'env')],
      // Another worker folder, to see a test fail against an older state.
      { cwd: process.env.WORKER_DIR ?? '.', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, detached: process.platform !== 'win32' },
    );
    this.child.stdout!.on('data', (x) => (this.log += x));
    this.child.stderr!.on('data', (x) => (this.log += x));
    for (let i = 0; i < 600; i++) {
      if (this.child.exitCode !== null) break;
      if ((await fetch(`http://127.0.0.1:${PORT}/api/ws`).then((r) => r.status, () => 0)) === 426) return;
      await sleep(250);
    }
    throw new Error(`wrangler dev did not start:\n${this.log}`);
  }
  async stop(): Promise<void> {
    const pid = this.child?.pid;
    if (!pid) return;
    const closed = new Promise((done) => this.child!.once('close', done));
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(pid), '/T', '/F']);
    else process.kill(-pid, 'SIGKILL');
    await Promise.race([closed, sleep(5_000)]);
    this.child = null;
  }
  async dispose(): Promise<void> {
    await this.stop();
    try {
      rmSync(this.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    } catch {
      // Windows may still hold a file; it is only a temp folder.
    }
  }
}

type Of<T extends ServerMsg['t']> = Extract<ServerMsg, { t: T }>;
/** One player without a browser. */
export class Client {
  readonly got: ServerMsg[] = [];
  closed: number | null = null;
  private ws!: WebSocket;
  id = 0;
  constructor(readonly name: string, readonly sid: string = crypto.randomUUID()) {}

  /** With the invitation's key; null offers none, as pages from before did. `from` pretends an address of the outside world. */
  async connect(key: string | null = CODE, extra: Partial<Extract<ClientMsg, { t: 'hello' }>> = {}, from = ''): Promise<this> {
    this.got.length = 0;
    this.closed = null;
    // Node's own takes headers, the types follow the browser.
    this.ws = new WebSocket(`ws://127.0.0.1:${PORT}/api/ws`, { ...(key === null ? {} : { protocols: [LINE, asProtocol(key)] }), ...(from ? { headers: { 'CF-Connecting-IP': from } } : {}) } as unknown as string[]);
    this.ws.onmessage = (e) => this.got.push(JSON.parse(e.data as string) as ServerMsg);
    this.ws.onclose = (e) => (this.closed = e.code);
    await new Promise((done, fail) => ((this.ws.onopen = done), (this.ws.onerror = fail)));
    this.send({ t: 'hello', v: PROTOCOL, name: this.name, color: '#336699', woman: false, sid: this.sid, b: 'dev', p: [0, 0, 0, 0], ...extra });
    return this;
  }
  async join(p?: Pose): Promise<this> {
    await this.connect(CODE, p ? { p } : {});
    this.id = (await this.wait('welcome')).you;
    return this;
  }
  send(m: ClientMsg): void {
    this.raw(JSON.stringify(m));
  }
  raw(text: string): void {
    this.ws.send(text);
  }
  walk(x: number, z = 0, tp?: 1): void {
    this.send({ t: 's', k: Date.now(), p: [x, 0, z, 0], a: 1, v: [0, 0], ...(tp ? { tp } : {}) });
  }
  drive(x: number, z = 0, tp?: 1, speed = 5): void {
    this.send({ t: 'd', k: Date.now(), d: [x, 0, z, 0, 0, 0, speed, 0, 0], f: 0, ...(tp ? { tp } : {}) });
  }
  getIn(id: string, seat: 'surucu' | 'yolcu' = 'surucu', x = 2, kind: Kind = 'sedan'): void {
    this.send({ t: 'in', id, seat, kind, color: '#ffffff', p: [x, 0, 0, 0] });
  }
  /** The first message of a kind that fits, taken out of the list. */
  async wait<T extends ServerMsg['t']>(t: T, fits: (m: Of<T>) => boolean = () => true, ms = 4000): Promise<Of<T>> {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(10)) {
      const i = this.got.findIndex((m) => m.t === t && fits(m as Of<T>));
      if (i >= 0) return this.got.splice(i, 1)[0] as Of<T>;
    }
    throw new Error(`${this.name} waited for "${t}", has ${JSON.stringify(this.got.slice(-5))}, closed ${this.closed}`);
  }
  async none(t: ServerMsg['t'], ms = 250): Promise<void> {
    await sleep(ms);
    const m = this.got.find((x) => x.t === t);
    if (m) throw new Error(`${this.name} got ${JSON.stringify(m)}`);
  }
  async gone(ms = 4000): Promise<number> {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(10)) if (this.closed !== null) return this.closed;
    throw new Error(`${this.name} is still connected`);
  }
  /** 1000 is a goodbye, any other code looks like a broken line. */
  async close(broken = false): Promise<void> {
    if (this.closed !== null) return;
    this.ws.close(broken ? 3000 : 1000);
    await this.gone().catch(() => 0);
  }
}

/** A line that died without a goodbye: greets, then never answers again, not even a close frame. */
export async function deadLine(name: string, sid: string): Promise<{ socket: Socket; received: () => string }> {
  const socket = connect(PORT, '127.0.0.1');
  let text = '';
  socket.on('data', (d) => (text += d.toString('latin1')));
  socket.on('error', () => {});
  await new Promise((done) => socket.once('connect', done));
  socket.write(`GET /api/ws HTTP/1.1\r\nHost: 127.0.0.1:${PORT}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Protocol: ${LINE}, ${asProtocol(CODE)}\r\n\r\n`);
  while (!text.includes('\r\n\r\n')) await sleep(10);
  const body = Buffer.from(JSON.stringify({ t: 'hello', v: PROTOCOL, name, color: '#336699', sid, b: 'dev', p: [0, 0, 0, 0] }));
  const mask = randomBytes(4);
  const head = body.length < 126 ? Buffer.from([0x81, 0x80 | body.length]) : Buffer.from([0x81, 0xfe, body.length >> 8, body.length & 255]);
  socket.write(Buffer.concat([head, mask, Buffer.from(body.map((v, i) => v ^ mask[i & 3]!))]));
  await sleep(200);
  return { socket, received: () => text };
}
