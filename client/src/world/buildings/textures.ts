// Cephe, çatı ve vitrin dokuları. Fotoğraf yok; Biga fotoğraflarındaki sıva, taş, kiremit ve doğramalara bakılarak çizilir.
// RGB = renk (çoğu açık gri, köşe rengiyle çarpılır), A = cam/parlaklık maskesi ya da kesik katmanda saydamlık.
import { ROOMS } from './interiors';
import { LAYER_NAMES, RELIEF, ROOM_COUNT, SURFACE_COUNT, type LayerName, type RoomName } from './layers';
import { Rng } from './rng';

type Ctx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
interface P { c: Ctx; m: Ctx; r: Rng }

function makeCtx(s: number): Ctx {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(s, s).getContext('2d', { willReadFrequently: true })!;
  const e = document.createElement('canvas'); e.width = e.height = s;
  return e.getContext('2d', { willReadFrequently: true })!;
}

function noiseField(size: number, cells: number, r: Rng): Float32Array {
  const g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = r.next() * 2 - 1;
  const o = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const fy = (y / size) * cells, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), y1 = (y0 + 1) % cells;
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % cells;
      const a = g[y0 * cells + x0]!, b = g[y0 * cells + x1]!, c = g[y1 * cells + x0]!, d = g[y1 * cells + x1]!;
      o[y * size + x] = a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy;
    }
  }
  return o;
}
/** Tekrarlanabilir lekeler: [hücre, genlik] çiftleri. */
function grain(c: Ctx, r: Rng, oct: [number, number][], fine = 0.04): void {
  const s = c.canvas.width, img = c.getImageData(0, 0, s, s), d = img.data;
  const f = oct.map(([n, a]) => [noiseField(s, Math.min(n, s), r), a] as const);
  for (let i = 0, k = 0; i < d.length; i += 4, k++) {
    let v = 1 + (r.next() - 0.5) * 2 * fine;
    for (const [n, a] of f) v += n[k]! * a;
    d[i] = d[i]! * v; d[i + 1] = d[i + 1]! * v; d[i + 2] = d[i + 2]! * v;
  }
  c.putImageData(img, 0, 0);
}
const gray = (v: number) => `rgb(${v | 0},${v | 0},${v | 0})`;
const rgb = (r: number, g: number, b: number) => `rgb(${r | 0},${g | 0},${b | 0})`;
function fill(c: Ctx, col: string, x = 0, y = 0, w = 512, h = 512): void { c.fillStyle = col; c.fillRect(x, y, w, h); }
function lin(c: Ctx, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1); for (const [o, s] of stops) g.addColorStop(o, s); return g;
}

interface WinOpt { frame: string; dark: string; panes: number[]; curtain: number; transom?: number; ft: number; door?: boolean }
/** Doğrama + perde + cam. panes: kanat genişlik oranları. */
function windowAt(p: P, x: number, y: number, w: number, h: number, o: WinOpt): void {
  const { c, m, r } = p;
  fill(c, o.frame, x, y, w, h); fill(m, gray(40), x, y, w, h);
  const ft = o.ft, sum = o.panes.reduce((a, b) => a + b, 0);
  let px = x + ft * 0.4;
  for (const q of o.panes) {
    const pw = ((w - ft * 0.8) * q) / sum;
    const rows: [number, number][] = o.transom ? [[y + ft * 0.5, h * o.transom - ft * 0.4], [y + h * o.transom + ft * 0.3, h * (1 - o.transom) - ft * 0.8]] : [[y + ft * 0.5, h - ft]];
    for (const [ry, rh0] of rows) {
      const rh = o.door ? rh0 * 0.74 : rh0;
      const gx = px + ft * 0.62, gw = pw - ft * 1.24, gy = ry + ft * 0.5, gh = rh - ft;
      fill(c, o.dark, px + ft * 0.42, ry + ft * 0.3, pw - ft * 0.84, rh - ft * 0.6);
      c.fillStyle = lin(c, 0, gy, 0, gy + gh, [[0, '#2a3138'], [0.5, '#39424a'], [1, '#22282d']]); c.fillRect(gx, gy, gw, gh);
      fill(m, gray(255), gx, gy, gw, gh);
      if (o.curtain === 0) { // tül
        for (let i = 0; i < gw; i += 2) { const v = 172 + 30 * Math.sin(i * 0.33 + r.next()) + r.range(-10, 10); fill(c, `rgba(${v},${v},${v * 0.97},0.86)`, gx + i, gy, 2, gh); }
      } else if (o.curtain === 1) { // yana toplanmış perde
        const cw = gw * r.range(0.26, 0.5), col = r.pick([[190, 176, 150], [170, 120, 96], [206, 200, 188], [140, 148, 160]]);
        const left = px < x + w / 2;
        for (let i = 0; i < cw; i += 3) { const k = 0.82 + 0.18 * Math.sin(i * 0.6); fill(c, rgb(col[0]! * k, col[1]! * k, col[2]! * k), left ? gx + i : gx + gw - i - 3, gy, 3, gh); }
      } else if (o.curtain === 2) { // stor
        const sh = gh * r.range(0.35, 0.95); fill(c, '#d3cdbf', gx, gy, gw, sh); fill(c, '#aba594', gx, gy + sh - 3, gw, 3);
      } else { // karanlık oda, zayıf iç nesneler
        fill(c, 'rgba(120,108,92,0.35)', gx, gy + gh * 0.72, gw * 0.7, gh * 0.28);
      }
      c.fillStyle = lin(c, 0, gy, 0, gy + gh * 0.25, [[0, 'rgba(0,0,0,0.5)'], [1, 'rgba(0,0,0,0)']]); c.fillRect(gx, gy, gw, gh * 0.25);
      if (o.door) { fill(c, o.dark, px + ft * 0.5, ry + rh, pw - ft, rh0 - rh); fill(c, o.frame, px + ft * 1.1, ry + rh + ft * 0.7, pw - ft * 2.2, rh0 - rh - ft * 1.4); }
    }
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1.5; c.strokeRect(px + 1, y + ft * 0.4, pw - 2, h - ft * 0.8);
    fill(c, 'rgba(60,60,60,0.8)', px + pw - ft * 0.7, y + h * 0.52, 3, 16);
    px += pw;
  }
}
function winSheet(p: P, frame: string, dark: string, panes: number[][], extra: Partial<WinOpt> = {}): void {
  for (let i = 0; i < 4; i++) windowAt(p, (i % 2) * 256, (i >> 1) * 256, 256, 256, { frame, dark, panes: panes[i % panes.length]!, curtain: i, ft: 15, ...extra });
}

/** Alta doğru koyulaşan kir. */
function ramp256(c: Ctx, x: number, y: number, w: number, h: number): void { c.fillStyle = lin(c, 0, y, 0, y + h, [[0, 'rgba(50,42,34,0)'], [1, 'rgba(50,42,34,0.5)']]); c.fillRect(x, y, w, h); }
/** Kenarı girintili çıkıntılı leke (sıva yaması, dökülme). */
function blob(c: Ctx, r: Rng, x: number, y: number, a: number, b: number, col: string, rough = 0.28): void {
  const n = 40, k: number[] = []; let v = 0; for (let i = 0; i < n; i++) { v = v * 0.6 + (r.next() - 0.5) * rough; k.push(1 + v); }
  c.fillStyle = col; c.beginPath(); for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI * 2, q = k[i % n]!; c.lineTo(x + Math.cos(t) * a * q, y + Math.sin(t) * b * q); } c.fill();
}
const paint: Record<Exclude<LayerName, RoomName>, (p: P) => void> = {
  BLOCK: ({ c, m, r }) => { fill(c, gray(150)); fill(m, gray(0)); for (let y = 0; y < 8; y++) for (let x = -1; x < 7; x++) { const v = r.range(180, 240); fill(c, rgb(v, v * 0.95, v * 0.92), x * 85.3 + (y % 2) * 42 + 2.5, y * 64 + 3, 80, 57); for (let k = 0; k < 5; k++) fill(c, 'rgba(0,0,0,0.12)', x * 85.3 + (y % 2) * 42 + 4, y * 64 + 10 + k * 10, 76, 2); } grain(c, r, [[30, 0.07], [120, 0.07]], 0.05); },
  RAW: ({ c, m, r }) => { fill(c, gray(214)); fill(m, gray(0)); for (let i = 1; i < 5; i++) fill(c, 'rgba(0,0,0,0.18)', 0, i * 102, 512, 2); grain(c, r, [[4, 0.1], [14, 0.08], [60, 0.06]], 0.05); },
  NET: ({ c, m }) => { // 0 baklava tel örgü, 1 kale ağı, 2 halka jiletli tel, 3 sık file
    fill(c, '#ffffff'); fill(m, gray(0)); const at = (x: number, y: number, f: () => void) => { m.save(); m.translate(x, y); m.beginPath(); m.rect(0, 0, 256, 256); m.clip(); f(); m.restore(); }; m.strokeStyle = '#fff'; m.fillStyle = '#fff';
    const cross = (n: number, w: number) => { m.lineWidth = w; const s = 256 / n; for (let i = -n; i <= n * 2; i++) { m.beginPath(); m.moveTo(i * s, 0); m.lineTo(i * s + 256, 256); m.moveTo(i * s, 0); m.lineTo(i * s - 256, 256); m.stroke(); } };
    at(0, 0, () => cross(14, 2)); at(256, 0, () => { m.lineWidth = 2; for (let i = 0; i <= 16; i++) { m.beginPath(); m.moveTo(i * 16, 0); m.lineTo(i * 16, 256); m.moveTo(0, i * 16); m.lineTo(256, i * 16); m.stroke(); } });
    at(0, 256, () => { m.lineWidth = 3; for (let i = -1; i < 7; i++) { m.beginPath(); m.ellipse(i * 42.67 + 21, 128 + (i % 2) * 6, 40, 114, 0.12 * (i % 2 ? 1 : -1), 0, 7); m.stroke(); } }); at(256, 256, () => cross(22, 1.8));
  },
  NEWS: ({ c, m, r }) => { fill(c, gray(210)); fill(m, gray(20)); for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) { const v = r.range(196, 244), X = x * 128, Y = y * 171; fill(c, gray(v), X, Y, 126, 169); fill(c, 'rgba(0,0,0,0.1)', X + 126, Y, 2, 171); fill(c, 'rgba(0,0,0,0.12)', X, Y + 169, 128, 2);
      if (r.chance(0.6)) { fill(c, 'rgba(30,30,34,0.55)', X + 10, Y + 10, 70 + r.int(30), 8); for (let k = 0; k < 3; k++) for (let i = 0; i < 15; i++) fill(c, 'rgba(40,40,44,0.26)', X + 10 + k * 37, Y + 28 + i * 8, 28 + r.int(5), 3); fill(c, 'rgba(60,64,72,0.4)', X + 10 + r.int(3) * 37, Y + 34, 31, 34); } fill(c, 'rgba(0,0,0,0.05)', X + 62, Y, 2, 169); } grain(c, r, [[40, 0.06]], 0.03); },
  FOLD: ({ c, m, r }) => { // sanayi kapısı: dört kanatlı demir doğrama, üstü küçük kareli cam, altı sac pano (mavi, beyaz, gri, antrasit)
    const col = ['#3f6f9c', '#d9d8d0', '#8b9092', '#4a4f54'];
    for (let v = 0; v < 4; v++) { const ox = (v % 2) * 256, oy = (v >> 1) * 256; fill(c, col[v]!, ox, oy, 256, 256); fill(m, gray(50), ox, oy, 256, 256);
      for (let k = 0; k < 4; k++) { const x = ox + k * 64; fill(c, 'rgba(0,0,0,0.55)', x, oy, 2.5, 256); fill(c, 'rgba(255,255,255,0.22)', x + 2.5, oy, 1.5, 256);
        for (let q = 0; q < 4; q++) for (let w = 0; w < 2; w++) { const X = x + 8 + w * 25, Y = oy + 8 + q * 33; fill(c, 'rgba(0,0,0,0.45)', X - 1.5, Y - 1.5, 24, 31); const pane = r.next(); fill(c, pane < 0.1 ? '#8d8a80' : pane < 0.2 ? '#6f7f86' : rgb(34 + r.int(18), 42 + r.int(18), 48 + r.int(20)), X, Y, 21, 28); fill(m, gray(pane < 0.1 ? 30 : 235), X, Y, 21, 28); }
        c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 2; c.strokeRect(x + 8, oy + 146, 48, 100); c.beginPath(); c.moveTo(x + 8, oy + 146); c.lineTo(x + 56, oy + 246); c.moveTo(x + 56, oy + 146); c.lineTo(x + 8, oy + 246); c.stroke(); fill(c, 'rgba(255,255,255,0.12)', x + 8, oy + 146, 48, 2);
        for (let i = 0; i < 7; i++) fill(c, `rgba(96,52,24,${r.range(0.1, 0.45)})`, x + r.next() * 60, oy + 200 + r.next() * 40, 2 + r.int(6), 8 + r.int(22)); }
      ramp256(c, ox, oy + 170, 256, 86); fill(c, '#1d1d1e', ox + 122, oy + 128, 12, 7); }
    grain(c, r, [[12, 0.05], [80, 0.06]], 0.05);
  },
  DECAL: ({ c, m, r }) => { // 0 akıntı izi, 1 çimento yaması, 2 dökülmüş sıva (altı tuğla), 3 pas akıntısı
    fill(m, gray(0));
    const streak = (ox: number, oy: number, col: string, n: number) => { fill(c, col, ox, oy, 256, 256); m.save(); m.beginPath(); m.rect(ox, oy, 256, 256); m.clip(); for (let i = 0; i < n; i++) { const x = ox + 30 + r.next() * 196, w = r.range(4, 30), l = r.range(70, 236), a = r.range(0.1, 0.42), e = Math.sin(((x - ox) / 256) * Math.PI); m.fillStyle = lin(m, 0, oy, 0, oy + l, [[0, `rgba(255,255,255,${a * e})`], [0.35, `rgba(255,255,255,${a * e * 0.8})`], [1, 'rgba(255,255,255,0)']]); m.fillRect(x - w / 2, oy, w, l); } m.restore(); };
    streak(0, 0, '#2c2822', 46); streak(256, 256, '#7a3f1c', 34);
    fill(c, '#9a968c', 256, 0, 256, 256); blob(m, r, 384, 128, 104, 92, 'rgba(255,255,255,0.92)', 0.3); for (let i = 0; i < 240; i++) fill(c, `rgba(${r.chance(0.5) ? '255,255,255' : '40,38,34'},0.09)`, 256 + r.next() * 256, r.next() * 256, 20 + r.int(60), 2 + r.int(4));
    // dökülme: kenarı kırık, alta doğru sarkan düzensiz biçim; içte tuğla, kenarda ince kaba sıva
    fill(c, '#b9b1a2', 0, 256, 256, 256); c.save(); c.beginPath(); c.rect(0, 256, 256, 256); c.clip(); m.save(); m.beginPath(); m.rect(0, 256, 256, 256); m.clip();
    const parts: [number, number, number, number][] = [[118, 350, 74, 48], [150, 392, 58, 62], [92, 398, 50, 34], [176, 446, 26, 40], [70, 346, 34, 22]];
    for (const [x, y, w, h] of parts) blob(m, r, x, y, w, h, '#fff', 0.75);
    for (let y = 0; y < 14; y++) for (let x = -1; x < 8; x++) { const v = r.range(0.7, 1.08); fill(c, rgb(162 * v, 90 * v, 66 * v), x * 37 + (y % 2) * 18 + 1.5, 257 + y * 19, 34, 16); fill(c, 'rgba(0,0,0,0.25)', x * 37 + (y % 2) * 18 + 1.5, 271 + y * 19, 34, 2); }
    c.globalCompositeOperation = 'source-over'; c.strokeStyle = 'rgba(176,168,152,0.95)'; c.lineWidth = 7; for (const [x, y, w, h] of parts) { c.beginPath(); for (let i = 0; i <= 26; i++) { const t = (i / 26) * Math.PI * 2, q = 0.92 + (r.next() - 0.5) * 0.3; c.lineTo(x + Math.cos(t) * w * q, y + Math.sin(t) * h * q); } c.stroke(); }
    for (const [x, y, w, h] of parts) { c.fillStyle = 'rgba(162,92,68,0.55)'; c.beginPath(); c.ellipse(x, y, w * 0.72, h * 0.72, 0, 0, 7); c.fill(); } for (let i = 0; i < 160; i++) fill(c, `rgba(${r.chance(0.5) ? '205,196,180' : '50,34,26'},0.35)`, r.next() * 256, 256 + r.next() * 256, 2 + r.int(7), 2 + r.int(4)); m.restore(); c.restore();
  },
  DECAL2: ({ c, m, r }) => { // 0 dipteki nem (u yönünde tekrarlı), 1 is, 2 çatlak, 3 sökülmüş afiş
    fill(m, gray(0)); fill(c, '#3d382f', 0, 0, 256, 256);
    for (let x = 0; x < 256; x += 2) { const q = 0.5 + 0.5 * Math.sin((x / 256) * Math.PI * 4) * 0.4 + 0.25 * Math.sin((x / 256) * Math.PI * 14 + 1), h = 60 + q * 110; m.fillStyle = lin(m, 0, 256, 0, 256 - h, [[0, 'rgba(255,255,255,0.62)'], [0.45, 'rgba(255,255,255,0.34)'], [1, 'rgba(255,255,255,0)']]); m.fillRect(x, 256 - h, 2, h); }
    fill(c, '#1c1a18', 256, 0, 256, 256); for (let i = 0; i < 26; i++) { const g = m.createRadialGradient(384 + r.range(-50, 50), 120 + r.range(-60, 60), 0, 384, 128, 118); g.addColorStop(0, 'rgba(255,255,255,0.07)'); g.addColorStop(1, 'rgba(255,255,255,0)'); m.fillStyle = g; m.fillRect(256, 0, 256, 256); }
    fill(c, '#2a2723', 0, 256, 256, 256); m.save(); m.beginPath(); m.rect(0, 256, 256, 256); m.clip(); m.strokeStyle = 'rgba(255,255,255,0.8)'; for (let i = 0; i < 4; i++) { let x = 128 + r.range(-20, 20), y = 384; const dx = r.range(-9, 9), dy = i % 2 ? 9 : -9; m.lineWidth = 2.2; m.beginPath(); m.moveTo(x, y); for (let k = 0; k < 16; k++) { x += dx + r.range(-10, 10); y += dy + r.range(-5, 5); m.lineTo(x, y); } m.stroke(); } m.restore();
    fill(c, '#d9d3c3', 256, 256, 256, 256); for (let i = 0; i < 5; i++) { const x = 270 + r.int(150), y = 270 + r.int(120), w = 60 + r.int(50), h = 70 + r.int(60); fill(c, r.pick(['#e9e4d6', '#d6b23a', '#b7473c', '#5b86b0']), x, y, w, h); for (let k = 0; k < 5; k++) fill(c, 'rgba(0,0,0,0.4)', x + 8, y + 12 + k * 11, w * r.range(0.3, 0.8), 3); fill(m, 'rgba(255,255,255,0.95)', x, y, w, h); m.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 4; k++) blob(m, r, x + r.next() * w, y + r.next() * h, 16, 11, '#000', 0.5); m.globalCompositeOperation = 'source-over'; }
  },
  WHITE: ({ c, m }) => { fill(c, '#ffffff'); fill(m, gray(0)); },
  PLASTER: ({ c, m, r }) => { fill(c, gray(232)); fill(m, gray(0)); grain(c, r, [[4, 0.035], [12, 0.03], [48, 0.025], [160, 0.03]], 0.035); },
  PLASTER_OLD: ({ c, m, r }) => {
    fill(c, gray(226)); fill(m, gray(0));
    for (let i = 0; i < 46; i++) { const x = r.next() * 512, w = r.range(3, 22), l = r.range(70, 330), y = r.next() * 300; c.fillStyle = lin(c, 0, y, 0, y + l, [[0, 'rgba(70,62,52,0.0)'], [0.15, `rgba(70,62,52,${r.range(0.05, 0.16)})`], [1, 'rgba(70,62,52,0)']]); c.fillRect(x, y, w, l); }
    c.strokeStyle = 'rgba(60,54,46,0.28)'; c.lineWidth = 1;
    for (let i = 0; i < 7; i++) { let x = r.next() * 512, y = r.next() * 512; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 9; k++) { x += r.range(-14, 14); y += r.range(4, 22); c.lineTo(x, y); } c.stroke(); }
    grain(c, r, [[3, 0.06], [9, 0.06], [30, 0.04], [150, 0.04]], 0.04);
  },
  BRICK: ({ c, m, r }) => {
    fill(c, gray(168)); fill(m, gray(0));
    const h = 512 / 20, w = 512 / 7;
    for (let y = 0; y < 20; y++) for (let x = -1; x < 8; x++) { const v = r.range(188, 246); fill(c, rgb(v, v * r.range(0.93, 1), v * r.range(0.9, 0.98)), x * w + (y % 2) * w * 0.5 + 2, y * h + 2, w - 4, h - 4); }
    grain(c, r, [[40, 0.05], [140, 0.06]], 0.05);
  },
  ASHLAR: ({ c, m, r }) => { // kesme taş
    fill(c, gray(150)); fill(m, gray(0));
    const rows = 9, h = 512 / rows;
    for (let y = 0; y < rows; y++) {
      const off = r.range(0, 120); let x = -off; const first: number[] = [];
      const ws: number[] = []; let t = 0; while (t < 512) { const w = Math.min(r.range(64, 142), 512 - t); ws.push(w < 40 ? 512 - t : w); t += w; }
      for (let k = 0; k < 2; k++) ws.forEach((w, i) => { if (!k) first[i] = r.next(); const q = first[i]!, v = 208 + q * 34; c.fillStyle = rgb(v, v * (0.965 + q * 0.03), v * (0.91 + ((q * 7) % 1) * 0.09)); c.fillRect(x + 1.2, y * h + 1.2, w - 2.4, h - 2.4); fill(c, 'rgba(255,255,255,0.16)', x + 2, y * h + 1.2, w - 4, 2); fill(c, 'rgba(0,0,0,0.13)', x + 2, y * h + h - 4, w - 4, 2.6); x += w; });
    }
    grain(c, r, [[6, 0.07], [22, 0.06], [70, 0.06], [180, 0.05]], 0.05);
  },
  RUBBLE: ({ c, m, r }) => {
    fill(c, gray(128)); fill(m, gray(0));
    for (let i = 0; i < 420; i++) { const x = r.next() * 512, y = r.next() * 512, a = r.range(16, 42), b = r.range(10, 24), v = r.range(150, 235); c.fillStyle = rgb(v, v * 0.94, v * r.range(0.76, 0.9)); for (const ox of [0, -512, 512]) for (const oy of [0, -512, 512]) { if (x + ox < -50 || x + ox > 562 || y + oy < -50 || y + oy > 562) continue; c.beginPath(); c.ellipse(x + ox, y + oy, a, b, (i % 7) * 0.1 - 0.3, 0, 7); c.fill(); c.strokeStyle = 'rgba(70,60,48,0.55)'; c.lineWidth = 2; c.stroke(); } }
    grain(c, r, [[20, 0.08], [90, 0.08]], 0.07);
  },
  WOOD: ({ c, m, r }) => {
    fill(m, gray(0)); const n = 9, h = 512 / n;
    for (let y = 0; y < n; y++) { const v = r.range(170, 240); fill(c, rgb(v, v * 0.97, v * 0.94), 0, y * h, 512, h); for (let i = 0; i < 26; i++) fill(c, `rgba(40,28,18,${r.range(0.04, 0.2)})`, 0, y * h + r.next() * h, 512, r.range(0.6, 2)); fill(c, 'rgba(0,0,0,0.6)', 0, y * h + h - 4, 512, 4); fill(c, 'rgba(255,255,255,0.12)', 0, y * h, 512, 2); fill(c, 'rgba(0,0,0,0.4)', r.next() * 512, y * h, 2, h); }
    grain(c, r, [[30, 0.05], [120, 0.07]], 0.05);
  },
  TILE: ({ c, m, r }) => { // alaturka/Marsilya: 9 sütun, 6 sıra; aşağı = saçak
    fill(m, gray(18)); const cols = 9, rows = 6, w = 512 / cols, h = 512 / rows;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const v = r.range(0.8, 1.05), warm = r.range(-10, 10);
      for (let i = 0; i < w; i += 1) { const u = i / w, k = (0.5 + 0.5 * Math.sin(u * Math.PI * 2 - 0.6)) * 0.52 + 0.48, q = 236 * v * k; fill(c, rgb(q + warm, q, q - warm), x * w + i, y * h, 1.2, h); }
      c.fillStyle = lin(c, 0, y * h, 0, y * h + h, [[0, 'rgba(0,0,0,0.5)'], [0.16, 'rgba(0,0,0,0.12)'], [0.8, 'rgba(255,255,255,0.05)'], [0.95, 'rgba(255,255,255,0.18)'], [1, 'rgba(0,0,0,0.4)']]); c.fillRect(x * w, y * h, w, h);
    }
    grain(c, r, [[60, 0.05], [150, 0.05]], 0.05);
  },
  METAL: ({ c, m, r }) => { fill(m, gray(70)); const n = 10, w = 512 / n; for (let x = 0; x < 512; x++) { const u = (x % w) / w, v = 205 + 34 * Math.sin(u * Math.PI * 2) - (u > 0.9 ? 70 : 0); fill(c, gray(v), x, 0, 1, 512); } fill(c, 'rgba(0,0,0,0.25)', 0, 508, 512, 4); grain(c, r, [[4, 0.05], [16, 0.05]], 0.02); },
  FLAT: ({ c, m, r }) => { fill(c, gray(205)); fill(m, gray(0)); for (let i = 1; i < 5; i++) fill(c, 'rgba(0,0,0,0.13)', 0, i * 102, 512, 3); grain(c, r, [[26, 0.05], [130, 0.05]], 0.05); },
  LEAD: ({ c, m, r }) => { // kurşun levha: dikey ek yerleri
    fill(c, gray(196)); fill(m, gray(60));
    for (let x = 0; x < 4; x++) { const X = x * 128; fill(c, gray(r.range(176, 206)), X, 0, 128, 512); fill(c, 'rgba(255,255,255,0.4)', X, 0, 5, 512); fill(c, 'rgba(0,0,0,0.42)', X + 5, 0, 5, 512); const y = r.next() * 512; fill(c, 'rgba(0,0,0,0.26)', X, y, 128, 3); }
    grain(c, r, [[4, 0.07], [14, 0.08], [50, 0.05]], 0.03);
  },
  PANEL: ({ c, m, r }) => { fill(c, gray(226)); fill(m, gray(75)); for (let x = 0; x < 2; x++) for (let y = 0; y < 4; y++) fill(c, gray(r.range(216, 236)), x * 256 + 2, y * 128 + 2, 252, 124); c.fillStyle = 'rgba(0,0,0,0.5)'; for (const x of [0, 256]) c.fillRect(x, 0, 3, 512); for (const y of [0, 128, 256, 384]) c.fillRect(0, y, 512, 3); grain(c, r, [[5, 0.02]], 0.01); },
  MARBLE: ({ c, m, r }) => { fill(c, gray(226)); fill(m, gray(60)); c.strokeStyle = 'rgba(110,110,116,0.13)'; for (let i = 0; i < 26; i++) { c.lineWidth = r.range(0.6, 3); let x = r.next() * 512, y = 0; c.beginPath(); c.moveTo(x, y); while (y < 512) { x += r.range(-26, 34); y += r.range(16, 50); c.lineTo(x, y); } c.stroke(); } fill(c, 'rgba(80,80,80,0.4)', 0, 0, 512, 2); fill(c, 'rgba(80,80,80,0.4)', 0, 0, 2, 512); grain(c, r, [[4, 0.05], [18, 0.05]], 0.02); },
  CURTAIN: ({ c, m, r }) => { // aynalı giydirme cephe, 4 m: 4 düşey x 4 yatay göz
    fill(c, '#202426'); fill(m, gray(255));
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) { const k = r.range(0.8, 1.2); fill(c, rgb(92 * k, 100 * k, 104 * k), x * 128 + 3, y * 128 + 3, 122, 122); if (r.chance(0.3)) fill(c, 'rgba(170,190,185,0.3)', x * 128 + 3, y * 128 + 3, 122, r.range(30, 110)); }
    c.fillStyle = '#7d8386'; for (let i = 0; i < 4; i++) { c.fillRect(i * 128 - 2, 0, 5, 512); c.fillRect(0, i * 128 - 2, 512, 4); m.fillStyle = gray(60); m.fillRect(i * 128 - 2, 0, 5, 512); m.fillRect(0, i * 128 - 2, 512, 4); }
  },
  WIN_PVC: (p) => winSheet(p, '#eceeee', '#c3c8c9', [[1, 1], [1, 1.6]]),
  WIN_PVC2: (p) => winSheet(p, '#e8eaea', '#bfc5c6', [[0.8, 1.3, 0.8], [1, 1, 1]]),
  WIN_BROWN: (p) => winSheet(p, '#6e4224', '#4a2a15', [[1, 1]], { transom: 0.3 }),
  WIN_ANTH: (p) => winSheet(p, '#474c51', '#2c3034', [[1, 1.4], [1, 1]]),
  WIN_TALL: (p) => winSheet(p, '#e6e8e8', '#bcc2c3', [[1, 1], [1.4, 1]], { door: true }),
  WIN_ARCH: (p) => winSheet(p, '#5a3a26', '#3d2516', [[1, 1, 1]], { transom: 0.36, ft: 13 }),
  DOOR: ({ c, m, r }) => {
    const col = ['#5a3420', '#33383d', '#7d8488', '#4b3a2c'];
    for (let i = 0; i < 4; i++) { const x = (i % 2) * 256, y = (i >> 1) * 256; fill(c, col[i]!, x, y, 256, 256); fill(m, gray(40), x, y, 256, 256);
      for (const k of [0, 1]) { const X = x + 14 + k * 116; fill(c, 'rgba(0,0,0,0.35)', X, y + 12, 112, 240); fill(c, col[i]!, X + 4, y + 16, 104, 232); fill(c, '#2c353b', X + 18, y + 34, 76, 120); fill(m, gray(255), X + 18, y + 34, 76, 120);
        c.strokeStyle = i % 2 ? '#8d9296' : '#1e1c1a'; c.lineWidth = 3; for (let b = 1; b < 5; b++) { c.beginPath(); c.moveTo(X + 18 + b * 15, y + 34); c.lineTo(X + 18 + b * 15, y + 154); c.stroke(); } c.beginPath(); c.arc(X + 56, y + 94, 24, 0, 7); c.stroke();
        fill(c, 'rgba(0,0,0,0.25)', X + 18, y + 176, 76, 54); fill(c, 'rgba(255,255,255,0.08)', X + 21, y + 179, 70, 48); }
      fill(c, '#c9b27a', x + 122, y + 120, 5, 34); fill(c, '#c9b27a', x + 131, y + 120, 5, 34); }
    grain(c, r, [[60, 0.03]], 0.03);
  },
  SHUTTER: ({ c, m, r }) => { fill(m, gray(60)); const n = 16, h = 512 / n; for (let y = 0; y < n; y++) { c.fillStyle = lin(c, 0, y * h, 0, y * h + h, [[0, gray(120)], [0.2, gray(215)], [0.7, gray(195)], [1, gray(110)]]); c.fillRect(0, y * h, 512, h); } grain(c, r, [[4, 0.06], [20, 0.05]], 0.02); },
  AWNING: ({ c, m, r }) => { fill(m, gray(0)); for (let i = 0; i < 8; i++) fill(c, i % 2 ? gray(245) : gray(120), i * 64, 0, 64, 512); grain(c, r, [[8, 0.05]], 0.03); },
  PROPS: ({ c, m, r }) => {
    fill(c, '#e4e2da'); fill(m, gray(20)); // 0: klima dış ünitesi
    fill(c, 'rgba(0,0,0,0.25)', 0, 0, 256, 4); fill(c, 'rgba(0,0,0,0.25)', 0, 250, 256, 6); c.fillStyle = '#3c4044'; c.beginPath(); c.arc(98, 128, 88, 0, 7); c.fill(); c.strokeStyle = '#b9b9b2'; c.lineWidth = 4; for (let i = 1; i < 6; i++) { c.beginPath(); c.arc(98, 128, i * 16, 0, 7); c.stroke(); } for (let a = 0; a < 8; a++) { c.beginPath(); c.moveTo(98, 128); c.lineTo(98 + 88 * Math.cos(a * 0.785), 128 + 88 * Math.sin(a * 0.785)); c.stroke(); } fill(c, 'rgba(0,0,0,0.22)', 200, 10, 2, 236);
    c.fillStyle = '#16233f'; c.fillRect(256, 0, 256, 256); fill(m, gray(230), 256, 0, 256, 256); c.strokeStyle = '#2b4a7a'; c.lineWidth = 3; for (let i = 0; i <= 8; i++) { c.beginPath(); c.moveTo(256 + i * 32, 0); c.lineTo(256 + i * 32, 256); c.stroke(); } c.strokeStyle = '#c9ccd0'; c.lineWidth = 9; c.strokeRect(260, 4, 248, 248); // 1: güneş paneli
    fill(c, '#9aa0a0', 0, 256, 256, 256); for (let i = 0; i < 9; i++) fill(c, '#5a6062', 14, 270 + i * 27, 228, 12); // 2: menfez
    fill(c, '#c9c6bc', 256, 256, 256, 256); fill(c, '#8d8a80', 268, 268, 232, 232); fill(c, '#b5b2a6', 274, 274, 220, 220); fill(c, '#f2c515', 350, 330, 60, 60); fill(c, '#222', 374, 340, 10, 38); // 3: elektrik kutusu
    grain(c, r, [[30, 0.04]], 0.02);
  },
  RAIL: ({ c, m, r }) => { // korkuluklar: düz çubuk, ferforje, yatay, çarpraz
    fill(c, gray(235)); fill(m, gray(0)); m.fillStyle = gray(255); m.strokeStyle = gray(255);
    for (let i = 0; i < 4; i++) { const x = (i % 2) * 256, y = (i >> 1) * 256; m.fillRect(x, y + 4, 256, 16); m.fillRect(x, y + 232, 256, 12); }
    for (let k = 0; k < 8; k++) m.fillRect(k * 32 + 11, 8, 10, 232);
    for (let k = 0; k < 4; k++) { m.fillRect(256 + k * 64 + 2, 8, 9, 232); m.lineWidth = 8; const X = 256 + k * 64 + 38; m.beginPath(); m.arc(X, 74, 19, 0, 7); m.stroke(); m.beginPath(); m.arc(X, 176, 19, 0, 7); m.stroke(); m.beginPath(); m.moveTo(X, 94); m.lineTo(X, 156); m.stroke(); }
    for (let k = 0; k < 5; k++) m.fillRect(0, 256 + 40 + k * 38, 256, 10); m.fillRect(0, 256, 14, 244);
    m.save(); m.beginPath(); m.rect(256, 256, 256, 256); m.clip(); m.lineWidth = 9; for (let k = 0; k < 2; k++) { const X = 256 + k * 128; m.strokeRect(X + 5, 264, 118, 236); m.beginPath(); m.moveTo(X + 5, 264); m.lineTo(X + 123, 500); m.moveTo(X + 123, 264); m.lineTo(X + 5, 500); m.stroke(); } m.restore();
    grain(c, r, [[30, 0.05]], 0.03);
  },
  GRILLE: ({ c, m, r }) => { // 0 ahşap kafes, 1 kıvrımlı demir, 2 delikli taş şebeke, 3 düz pencere demiri
    fill(c, gray(230)); fill(m, gray(0)); m.strokeStyle = gray(255); m.fillStyle = gray(255);
    m.save(); m.beginPath(); m.rect(0, 0, 256, 256); m.clip(); m.lineWidth = 9; for (let k = -8; k < 16; k++) { m.beginPath(); m.moveTo(k * 32, 0); m.lineTo(k * 32 + 256, 256); m.moveTo(k * 32, 0); m.lineTo(k * 32 - 256, 256); m.stroke(); } m.restore();
    m.lineWidth = 7; for (let k = 0; k < 2; k++) { const X = 256 + k * 128; m.strokeRect(X + 4, 6, 120, 244); for (const [a, b, q] of [[38, 60, 25], [90, 60, 25], [38, 196, 25], [90, 196, 25], [64, 128, 32]] as const) { m.beginPath(); m.arc(X + a, b, q, 0, 7); m.stroke(); m.beginPath(); m.arc(X + a, b, q * 0.4, 0, 7); m.stroke(); } m.beginPath(); m.moveTo(X + 64, 6); m.lineTo(X + 64, 250); m.stroke(); }
    fill(m, gray(255), 0, 256, 256, 256); m.fillStyle = gray(0); for (let y = 0; y < 8; y++) for (let x = 0; x < 9; x++) { m.beginPath(); m.arc(x * 32 + (y % 2) * 16, 256 + y * 30 + 18, 11, 0, 7); m.fill(); }
    fill(m, gray(0), 256, 256, 256, 256); m.fillStyle = gray(255); for (let k = 0; k < 8; k++) m.fillRect(256 + k * 32 + 12, 256, 7, 256); for (const y of [262, 340, 420, 500]) m.fillRect(256, y, 256, 7);
    grain(c, r, [[24, 0.06]], 0.04);
  },
  PAPER: ({ c, m, r }) => { // 0 ilanlar, 1 eski Biga afişi, 2 Türk bayrağı, 3 menü
    fill(c, '#d8d4c8'); fill(m, gray(0));
    for (let i = 0; i < 9; i++) { const x = (i % 3) * 84 + 4, y = Math.floor(i / 3) * 84 + 4; fill(c, r.pick(['#fff', '#f3d14a', '#d13a30', '#3a72b8', '#f7f2e4']), x, y, 76, 78); fill(c, 'rgba(0,0,0,0.6)', x + 8, y + 10, 58, 8); for (let k = 0; k < 5; k++) fill(c, 'rgba(0,0,0,0.35)', x + 8, y + 28 + k * 9, r.range(30, 60), 3); }
    c.fillStyle = lin(c, 0, 0, 0, 256, [[0, '#b7a27c'], [0.45, '#8d7a58'], [1, '#4b4132']]); c.fillRect(256, 0, 256, 256);
    c.save(); c.beginPath(); c.rect(256, 0, 256, 256); c.clip(); for (let i = 0; i < 60; i++) { const x = 256 + r.next() * 256, y = 90 + r.next() * 110, w = r.range(12, 34); fill(c, r.pick(['#d9c9a2', '#6b5a3e', '#a08a63', '#54462f']), x, y, w, r.range(10, 26)); c.fillStyle = '#7b4a30'; c.beginPath(); c.moveTo(x - 3, y); c.lineTo(x + w / 2, y - 11); c.lineTo(x + w + 3, y); c.fill(); } fill(c, '#d9cfb2', 300, 40, 7, 74); fill(c, '#d9cfb2', 440, 56, 6, 64); c.restore();
    fill(c, '#e30a17', 0, 256, 256, 256); // bayrak, 1.5 oranında gerilerek kullanılır
    c.save(); c.translate(0, 256); c.scale(256 / 1.5, 256); c.fillStyle = '#fff'; c.beginPath(); c.arc(0.5, 0.5, 0.25, 0, 7); c.fill(); c.fillStyle = '#e30a17'; c.beginPath(); c.arc(0.5625, 0.5, 0.2, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = Math.PI + (i * Math.PI) / 5, q = i % 2 ? 0.0477 : 0.125; c.lineTo(0.8208 + q * Math.cos(a), 0.5 + q * Math.sin(a)); } c.fill(); c.restore();
    fill(c, '#23201e', 256, 256, 256, 256); for (let k = 0; k < 11; k++) { fill(c, '#e9dcb8', 276, 286 + k * 20, r.range(80, 130), 5); fill(c, '#e9dcb8', 460, 286 + k * 20, 26, 5); }
  },
  SIDING: ({ c, m, r }) => { // yatay oluklu kaplama: 8 bant
    fill(m, gray(40)); const n = 8, h = 512 / n; for (let y = 0; y < n; y++) { c.fillStyle = lin(c, 0, y * h, 0, y * h + h, [[0, gray(120)], [0.08, gray(236)], [0.55, gray(226)], [0.86, gray(196)], [0.95, gray(110)], [1, gray(90)]]); c.fillRect(0, y * h, 512, h); } fill(c, 'rgba(0,0,0,0.25)', 0, 0, 2, 512); grain(c, r, [[5, 0.04], [24, 0.03]], 0.015); },
  KILIM: ({ c, m, r }) => { // kilim ve çiçek motifli karo, 2x2 karo
    fill(c, '#e9dcc0'); fill(m, gray(70));
    for (const [ox, oy, k] of [[0, 0, 0], [256, 0, 1], [0, 256, 1], [256, 256, 0]] as const) {
      const A = k ? '#8c2f24' : '#2f4a78', B = k ? '#c98a2b' : '#a5382b', X = ox + 128, Y = oy + 128, dia = (q: number, col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(X, Y - q); c.lineTo(X + q, Y); c.lineTo(X, Y + q); c.lineTo(X - q, Y); c.fill(); };
      dia(124, A); dia(98, '#efe4cb'); dia(78, B); dia(50, '#efe4cb'); dia(30, A);
      c.fillStyle = B; for (const [a, b] of [[0, 0], [256, 0], [0, 256], [256, 256]] as const) { c.save(); c.beginPath(); c.rect(ox, oy, 256, 256); c.clip(); for (let i = 0; i < 6; i++) { c.beginPath(); c.ellipse(ox + a + Math.cos(i * 1.047) * 26, oy + b + Math.sin(i * 1.047) * 26, 22, 11, i * 1.047, 0, 7); c.fill(); } c.restore(); }
      c.strokeStyle = 'rgba(70,60,50,0.55)'; c.lineWidth = 3; c.strokeRect(ox, oy, 256, 256);
    }
    grain(c, r, [[20, 0.05]], 0.03); },
  MOSAIC: ({ c, m, r }) => { fill(c, gray(150)); fill(m, gray(70)); const n = 20, h = 512 / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) fill(c, gray(r.range(186, 246)), x * h + 1.5, y * h + 1.5, h - 3, h - 3); },
  PERF: ({ c, m, r }) => { fill(c, gray(224)); fill(m, gray(45)); c.fillStyle = gray(96); const n = 24, h = 512 / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { c.beginPath(); c.arc((x + (y % 2) * 0.5 + 0.25) * h, (y + 0.5) * h, h * 0.27, 0, 7); c.fill(); } fill(c, 'rgba(0,0,0,0.5)', 0, 0, 512, 4); grain(c, r, [[4, 0.08], [12, 0.06]], 0.03); },
  MEMBRANE: ({ c, m, r }) => { fill(c, gray(240)); fill(m, gray(40)); for (const x of [0, 256]) fill(c, 'rgba(0,0,0,0.12)', x, 0, 4, 512); grain(c, r, [[4, 0.03], [20, 0.02]], 0.01); },
};

/** Açıklıktan yükseklik, yükseklikten teğet uzayı normali (R, G) çıkarır; kenarlar tekrar eder. */
export function reliefLayer(i: number, size: number, rgba: Uint8Array): Uint8Array<ArrayBuffer> {
  const k = (RELIEF[LAYER_NAMES[i]!] ?? 0) * (size / 512), o = new Uint8Array(size * size * 2), h = new Float32Array(size * size);
  for (let q = 0; q < h.length; q++) h[q] = (rgba[q * 4]! * 0.3 + rgba[q * 4 + 1]! * 0.55 + rgba[q * 4 + 2]! * 0.15) / 255;
  const at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)]!;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * 2 + at(x + 1, y - 1) - at(x - 1, y - 1) + at(x + 1, y + 1) - at(x - 1, y + 1), dy = (at(x, y + 1) - at(x, y - 1)) * 2 + at(x - 1, y + 1) - at(x - 1, y - 1) + at(x + 1, y + 1) - at(x + 1, y - 1);
    const nx = -dx * k, ny = dy * k, l = 1 / Math.hypot(nx, ny, 1), q = (y * size + x) * 2; o[q] = 127.5 + nx * l * 127.5; o[q + 1] = 127.5 + ny * l * 127.5; // y yukarı
  }
  return o;
}
let front: { i: number; size: number; data: Uint8Array<ArrayBuffer> } | null = null; // oda çizilirken üretilen ön plan
export function paintLayer(i: number, size: number): Uint8Array<ArrayBuffer> {
  const room = i - SURFACE_COUNT, k = size / 512, o = new Uint8Array(size * size * 4);
  if (room >= ROOM_COUNT) { if (front?.i !== i || front.size !== size) paintLayer(i - ROOM_COUNT, size); const d = front!.data; front = null; return d; }
  const c = makeCtx(size), m = makeCtx(size); c.setTransform(k, 0, 0, k, 0, 0); m.setTransform(k, 0, 0, k, 0, 0); // çizimler 512 birimlik düzlemde
  const name = LAYER_NAMES[i]!, r = new Rng(i * 7919 + 13);
  if (room >= 0) {
    ROOMS[name as RoomName]({ c, f: m, r }); const a = c.getImageData(0, 0, size, size).data, f = m.getImageData(0, 0, size, size).data; o.set(a); front = { i: i + ROOM_COUNT, size, data: new Uint8Array(f) }; return o;
  }
  paint[name as Exclude<LayerName, RoomName>]({ c, m, r });
  const a = c.getImageData(0, 0, size, size).data, b = m.getImageData(0, 0, size, size).data, dec = name.startsWith('DECAL');
  for (let q = 0; q < o.length; q += 4) { o[q] = a[q]!; o[q + 1] = a[q + 1]!; o[q + 2] = a[q + 2]!; o[q + 3] = dec ? b[q]! * (b[q + 3]! / 255) : b[q]!; }
  return o;
}
