/** Copy of tests/cdp.mjs with a quicker start and more patience on a busy computer. */
/** A few lines of Chrome DevTools Protocol: enough to open pages, press keys, run code and take pictures. Needs only an installed Chrome or Edge. */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, rmdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const FOUND = [
  process.env.BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
].find((p) => p && existsSync(p));
/**
 * Runs in every page before its own code. Even a headless Chrome on Windows confines the real mouse pointer when a page locks
 * it, so tests never do: the page sees a lock, the system does not. Turn the camera with synthetic `mousemove` events.
 */
const FAKE_LOCK = `(() => {
  let held = null;
  const tell = () => document.dispatchEvent(new Event('pointerlockchange'));
  Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => held });
  Element.prototype.requestPointerLock = function () { held = this; queueMicrotask(tell); return Promise.resolve(); };
  Document.prototype.exitPointerLock = () => { if (held) { held = null; queueMicrotask(tell); } };
  window.__fakeLock = true;
})()`;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** At most two test browsers at a time on this computer, each for at most three minutes (docs/istekler/OKU.md). */
async function turn() {
  const dir = join(tmpdir(), 'biga-tarayici');
  mkdirSync(dir, { recursive: true });
  for (;; await sleep(2000)) {
    for (const n of ['1', '2']) {
      const place = join(dir, n);
      try {
        if (Date.now() - statSync(place).mtimeMs > 180_000) rmdirSync(place);
      } catch {
        // Free.
      }
      try {
        mkdirSync(place);
        const leave = () => {
          try {
            rmdirSync(place);
          } catch {
            // Taken over after three minutes.
          }
        };
        process.once('exit', leave);
        return () => (process.off('exit', leave), leave());
      } catch {
        // Taken.
      }
    }
  }
}

export async function browser({ width = 1280, height = 720, profile = null } = {}) {
  if (!FOUND) throw new Error('Chrome ya da Edge bulunamadı (BROWSER=/yol ile ver)');
  const done = process.env.SIRADA ? () => {} : await turn();
  const dir = profile ?? mkdtempSync(join(tmpdir(), 'biga-')); // a kept profile starts faster and remembers compiled shaders
  if (process.env.ANLAT) console.log('açılıyor', new Date().toTimeString().slice(0, 8));
  const child = spawn(FOUND, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, `--window-size=${width},${height}`, '--no-first-run', '--mute-audio', '--disable-extensions', '--disable-component-update', '--disable-background-networking', '--disable-sync', '--no-default-browser-check', '--disable-default-apps', '--disable-field-trial-config', '--disable-breakpad', '--disable-features=Translate,OptimizationHints,MediaRouter',
    '--enable-gpu', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--autoplay-policy=no-user-gesture-required', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  if (process.env.ANLAT) console.log('açıldı', child.pid, new Date().toTimeString().slice(0, 8));
  const url = await new Promise((done, fail) => {
    let text = '';
    const t0 = Date.now(); let n = 0;
    child.stderr.on('data', (d) => {
      if (process.env.ANLAT && n++ < 12) console.log(Date.now() - t0, String(d).trim().slice(0, 220));
      text += d;
      const m = /DevTools listening on (ws:\S+)/.exec(text);
      if (m) done(m[1]);
    });
    child.once('exit', () => fail(new Error(`Tarayıcı açılmadı:\n${text}`)));
    setTimeout(() => fail(new Error('Tarayıcı zamanında açılmadı')), 90_000).unref();
  });
  const ws = new WebSocket(url);
  if (process.env.ANLAT) { console.log('adres geldi'); ws.onerror = (e) => console.log('ws hata', e.message); }
  await new Promise((r) => (ws.onopen = r)); if (process.env.ANLAT) console.log('bağlandı');
  let id = 0;
  const open = new Map();
  const listeners = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) {
      const p = open.get(m.id);
      open.delete(m.id);
      m.error ? p.fail(new Error(m.error.message)) : p.done(m.result);
    } else for (const l of listeners) l(m);
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((done, fail) => {
      open.set(++id, { done, fail });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });

  return {
    /** A page in its own context: separate storage, like another computer. */
    async page(address) {
      const { browserContextId } = profile ? {} : await send('Target.createBrowserContext');
      const { targetId } = await send('Target.createTarget', { url: 'about:blank', ...(browserContextId ? { browserContextId } : {}), width, height, newWindow: true });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const s = (m, p) => send(m, p, sessionId);
      const errors = [];
      listeners.push((m) => {
        if (m.sessionId !== sessionId) return;
        if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
        if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning')) errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
      });
      await Promise.all([s('Runtime.enable'), s('Page.enable')]);
      await s('Emulation.setFocusEmulationEnabled', { enabled: true });
      await s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await s('Page.addScriptToEvaluateOnNewDocument', { source: FAKE_LOCK });
      await s('Page.navigate', { url: address });
      const run = async (expression) => {
        const r = await s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
        return r.result.value;
      };
      const CODES = { Space: [' ', 32], Enter: ['Enter', 13], Escape: ['Escape', 27], ShiftLeft: ['Shift', 16], Tab: ['Tab', 9] };
      const key = (type, code) => {
        const [k, n] = CODES[code] ?? [code.replace(/^Key|^Digit/, '').toLowerCase(), code.at(-1).charCodeAt(0)];
        return s('Input.dispatchKeyEvent', { type, code, key: k, windowsVirtualKeyCode: n, ...(type === 'keyDown' && k.length === 1 ? { text: k } : type === 'keyDown' && code === 'Enter' ? { text: '\r' } : {}) });
      };
      return {
        errors, run,
        async until(expression, ms = 30_000) {
          for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (await run(expression).catch(() => false)) return;
          throw new Error(`Olmadı: ${expression}\n${errors.join('\n')}`);
        },
        down: (code) => key('keyDown', code),
        up: (code) => key('keyUp', code),
        async press(code, ms = 60) {
          await key('keyDown', code);
          await sleep(ms);
          await key('keyUp', code);
        },
        type: (text) => s('Input.insertText', { text }),
        mouse: (type, x, y, extra = {}) => s('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...extra }),
        async shot(file) {
          const { data } = await s('Page.captureScreenshot', { format: 'png' });
          writeFileSync(file, Buffer.from(data, 'base64'));
        },
        offline: (on) => s('Network.enable').then(() => s('Network.emulateNetworkConditions', { offline: on, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })),
        size: (w, h) => s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }),
        close: () => send('Target.closeTarget', { targetId }),
      };
    },
    async close() {
      const gone = new Promise((r) => child.once('exit', r));
      await send('Browser.close').catch(() => {});
      await Promise.race([gone, sleep(4000)]);
      if (child.exitCode === null && process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F']);
      else if (child.exitCode === null) child.kill('SIGKILL');
      done();
      if (!profile) try {
        rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      } catch {
        // Windows may still hold a file of the profile.
      }
    },
  };
}
