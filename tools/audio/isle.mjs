/**
 * Makes the game's files (client/public/ses/) of the raw recordings (data/ses-ham/) and measures every finished file.
 *
 *   node tools/audio/isle.mjs [--only a,b]
 *
 * `perde` of a line: spoken that much higher and a little faster, for children (there is no child among the voices).
 * secim.json: { "<id>": take }  which take is used; without an entry it is the newest one.
 *
 * Loops are cut out of the steadiest part and faded into themselves. An MP3 starts with a gap of a few milliseconds that not
 * every browser removes, so each loop is stored with PAD seconds of itself before and after: it may be entered anywhere and
 * still closes, wherever the decoder put its first sample.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { SOUNDS } from './liste.mjs';

const RATE = 44100;
const PAD = 0.1;
const SPEECH_LUFS = -18;
const PEAK_DB = -1.5;
const { values: opt } = parseArgs({ options: { only: { type: 'string' } } });
const here = dirname(fileURLToPath(import.meta.url));
const raw = resolve(here, '../../data/ses-ham');
const out = resolve(here, '../../client/public/ses');
const lines = JSON.parse(readFileSync(join(here, 'replikler.json'), 'utf8'));
const choice = existsSync(join(here, 'secim.json')) ? JSON.parse(readFileSync(join(here, 'secim.json'), 'utf8')) : {};
const olcumFile = join(here, 'olcum.json');
const olcum = existsSync(olcumFile) ? JSON.parse(readFileSync(olcumFile, 'utf8')) : {};
const only = opt.only?.split(',');
mkdirSync(out, { recursive: true });

function ffmpeg(args, input) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', '-y', ...args], { input, maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`ffmpeg: ${String(r.stderr).slice(-400)}`);
  return r;
}
function decode(file, ch, how = []) {
  const b = ffmpeg(['-i', file, ...how, '-f', 'f32le', '-ar', String(RATE), '-ac', String(ch), '-']).stdout;
  const x = new Float32Array(b.buffer, b.byteOffset, b.length >> 2);
  return Array.from({ length: ch }, (_, c) => Float32Array.from({ length: x.length / ch }, (_, i) => x[i * ch + c]));
}
function pack(chs) {
  const n = chs[0].length;
  const x = new Float32Array(n * chs.length);
  chs.forEach((d, c) => { for (let i = 0; i < n; i++) x[i * chs.length + c] = d[i]; });
  return Buffer.from(x.buffer);
}
/** Integrated loudness; short sounds are padded to a second so that there is a reading. */
function lufs(chs) {
  const r = ffmpeg(['-f', 'f32le', '-ar', String(RATE), '-ac', String(chs.length), '-i', '-', '-af', 'apad=whole_dur=1,ebur128', '-f', 'null', '-'], pack(chs));
  return Number(/Integrated loudness:\s+I:\s+(-?[\d.]+)/.exec(String(r.stderr))?.[1]);
}
const db = (v) => 20 * Math.log10(Math.max(v, 1e-9));
const rmsOf = (x, a = 0, b = x.length) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); };
const peakOf = (chs) => { let m = 0; for (const x of chs) for (const v of x) m = Math.max(m, Math.abs(v)); return m; };
const mono = (chs) => chs.length === 1 ? chs[0] : chs[0].map((v, i) => (v + chs[1][i]) / 2);
const envelope = (x, ms) => { const w = Math.round((RATE * ms) / 1000); return Array.from({ length: Math.floor(x.length / w) }, (_, i) => rmsOf(x, i * w, (i + 1) * w)); };

const turns = new Map();
function fft(re, im) {
  const n = re.length;
  if (!turns.has(n)) turns.set(n, [Float64Array.from({ length: n / 2 }, (_, k) => Math.cos((-2 * Math.PI * k) / n)), Float64Array.from({ length: n / 2 }, (_, k) => Math.sin((-2 * Math.PI * k) / n))]);
  const [cos, sin] = turns.get(n);
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const hop = n / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
      const c = cos[k * hop], s = sin[k * hop];
      const p = i + k, q = p + len / 2;
      const xr = re[q] * c - im[q] * s, xi = re[q] * s + im[q] * c;
      re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi;
    }
  }
}
/** Mean power spectrum; bins of RATE / n Hz. */
function spectrum(x, n = 4096, from = 0, to = x.length) {
  const p = new Float64Array(n / 2);
  let count = 0;
  for (let at = from; at + n <= to || !count; at += n / 2) {
    const re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[i] = (x[at + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
    fft(re, im);
    for (let i = 0; i < n / 2; i++) p[i] += re[i] ** 2 + im[i] ** 2;
    count++;
  }
  return p.map((v) => v / count);
}
const band = (p, lo, hi) => { const k = RATE / 2 / p.length; let s = 0; for (let i = Math.max(1, Math.ceil(lo / k)); i < Math.min(p.length, hi / k); i++) s += p[i]; return s; };
function shape(x) {
  const p = spectrum(x);
  const all = band(p, 20, 20000);
  let c = 0;
  for (let i = 1; i < p.length; i++) c += p[i] * i * (RATE / 2 / p.length);
  return { orta: Math.round(c / all), alt: +(band(p, 20, 250) / all).toFixed(2), ust: +(band(p, 4000, 20000) / all).toFixed(2) };
}
/** Steadiest stretch of `keep` seconds, faded into its own beginning. */
function loopOf(chs, keep) {
  const x = mono(chs);
  const n = x.length;
  const fade = Math.round(Math.min(0.5, keep * 0.15) * RATE);
  const slack = Math.round(0.03 * RATE);
  const L0 = Math.min(Math.round(keep * RATE), n - fade - slack - 1);
  const e = envelope(x, 50).map(db);
  const w = Math.floor((L0 + fade) / (RATE * 0.05));
  let start = 0, bestS = 1e9;
  for (let i = 0; i + w <= e.length && i * 0.05 * RATE + L0 + fade + slack < n; i++) {
    const s = e.slice(i, i + w);
    const m = s.reduce((a, b) => a + b, 0) / w;
    const v = Math.sqrt(s.reduce((a, b) => a + (b - m) ** 2, 0) / w) + Math.abs(s.slice(0, 8).reduce((a, b) => a + b, 0) - s.slice(-8).reduce((a, b) => a + b, 0)) / 16;
    if (v < bestS) (bestS = v), (start = Math.round(i * 0.05 * RATE));
  }
  // The length at which end and beginning agree best.
  let L = L0, r = -1;
  const corr = (len, hop) => { let ab = 0, aa = 0, bb = 0; for (let i = 0; i < fade; i += hop) { const a = x[start + i], b = x[start + len + i]; ab += a * b; aa += a * a; bb += b * b; } return ab / Math.sqrt(aa * bb || 1); };
  for (let len = L0 - slack; len <= L0 + slack; len += 2) { const c = corr(len, 7); if (c > r) (r = c), (L = len); }
  r = Math.max(0, corr(L, 1));
  const parts = chs.map((d) => {
    const y = d.slice(start, start + L);
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      const a = Math.sin((Math.PI / 2) * t), b = Math.cos((Math.PI / 2) * t);
      y[i] = (d[start + i] * a + d[start + L + i] * b) / Math.sqrt(1 + 2 * r * a * b);
    }
    return y;
  });
  return { parts, uyum: +r.toFixed(2) };
}
/** One low cut, 6 dB per octave: takes the boom out and leaves the middle, which is all that small speakers play. */
function cutLow(d, hz) {
  const k = 1 - Math.exp((-2 * Math.PI * hz) / RATE);
  let low = 0;
  return d.map((v) => v - (low += (v - low) * k));
}
/** Evens out slow changes of loudness in something that should be constant. */
function even(chs, amount = 0.85) {
  const x = mono(chs);
  const w = Math.round(0.12 * RATE);
  const e = envelope(x, 30).map((_, i) => { const m = Math.round((i + 0.5) * 0.03 * RATE); return rmsOf(x, Math.max(0, m - w), Math.min(x.length, m + w)); });
  const top = [...e].sort((a, b) => a - b)[e.length >> 1];
  const g = e.map((v) => Math.min(6, (top / Math.max(v, top * 0.05)) ** amount));
  return chs.map((d) => d.map((v, i) => { const p = Math.min(g.length - 1.001, Math.max(0, i / (0.03 * RATE) - 0.5)); const k = Math.floor(p); return v * (g[k] + (g[k + 1] - g[k]) * (p - k)); }));
}
/** Beginning and end where the sound rises out of its own floor. */
function trim(chs, below, longest) {
  const x = mono(chs);
  const e = envelope(x, 5);
  const top = Math.max(...e);
  const limit = top * 10 ** (-below / 20);
  let a = e.findIndex((v) => v > limit);
  let b = e.length - 1;
  while (b > a && e[b] < limit) b--;
  const s = Math.max(0, Math.round((a * 0.005 - 0.008) * RATE));
  const t = Math.min(x.length, Math.round((b * 0.005 + 0.05) * RATE), s + Math.round(longest * RATE));
  return chs.map((d) => fade(d.slice(s, t)));
}
function fade(d, tail = 0.03) {
  const a = Math.round(0.002 * RATE);
  const b = Math.min(Math.round(tail * RATE), d.length >> 1);
  for (let i = 0; i < a; i++) d[i] *= i / a;
  for (let i = 0; i < b; i++) d[d.length - 1 - i] *= i / b;
  return d;
}
/** Separate steps in one recording, cleanest first. */
function split(x, want, longest) {
  const e = envelope(x, 5);
  const top = [...e].sort((a, b) => b - a)[Math.floor(e.length * 0.01)];
  const hits = [];
  for (let i = 1; i < e.length; i++) {
    const before = Math.max(...e.slice(Math.max(0, i - 8), i), 1e-6);
    if (e[i] > top * 0.22 && e[i] > before * 1.8 && (!hits.length || i - hits.at(-1) > 50)) hits.push(i);
  }
  return hits.map((h, k) => {
    const s = Math.max(0, Math.round((h * 0.005 - 0.006) * RATE));
    const t = Math.min(x.length, s + Math.round(longest * RATE), hits[k + 1] ? Math.round((hits[k + 1] * 0.005 - 0.012) * RATE) : 1e9);
    return fade(x.slice(s, t), 0.06);
  }).filter((d) => d.length > 0.12 * RATE).slice(0, want);
}
/** Separate calls in one recording: what lies between two silences; the loudest ones, in their order. */
function calls(x, want, longest) {
  const e = envelope(x, 10);
  const top = [...e].sort((a, b) => b - a)[Math.floor(e.length * 0.02)];
  const found = [];
  e.forEach((v, i) => {
    if (v < top * 0.07) return;
    const last = found.at(-1);
    // Breath within a call is not its end.
    if (last && i - last[1] < 13) last[1] = i;
    else found.push([i, i]);
  });
  const loud = ([a, b]) => Math.max(...e.slice(a, b + 1));
  return found.filter((f) => f[1] - f[0] > 9 && loud(f) > top * 0.2).sort((a, b) => loud(b) - loud(a)).slice(0, want).sort((a, b) => a[0] - b[0]).map(([a, b]) => {
    const s = Math.max(0, Math.round((a * 0.01 - 0.02) * RATE));
    return fade(x.slice(s, Math.min(x.length, Math.round((b * 0.01 + 0.06) * RATE), s + Math.round(longest * RATE))), 0.08);
  });
}
/** Equal loudness, no peak above PEAK_DB, MP3. */
function save(id, chs, target, kbit, pad) {
  let g = 10 ** ((target - lufs(chs)) / 20);
  const ceiling = 10 ** (PEAK_DB / 20);
  const wild = db((peakOf(chs) * g) / ceiling);
  // A few rounded peaks are fine; more than 6 dB would be heard, so the sound stays quieter instead.
  if (wild > 6) g *= 10 ** (-(wild - 6) / 20);
  let y = chs.map((d) => d.map((v) => { const a = Math.abs(v * g), k = ceiling * 0.7; return Math.sign(v) * (a < k ? a : k + (ceiling - k) * Math.tanh((a - k) / (ceiling - k))); }));
  const len = y[0].length;
  if (pad) {
    const p = Math.round(PAD * RATE);
    y = y.map((d) => { const o = new Float32Array(len + 2 * p); for (let i = 0; i < o.length; i++) o[i] = d[(i - p + len * 4) % len]; return o; });
  }
  const file = join(out, `${id}.mp3`);
  ffmpeg(['-f', 'f32le', '-ar', String(RATE), '-ac', String(chs.length), '-i', '-', '-c:a', 'libmp3lame', '-b:a', `${kbit}k`, '-map_metadata', '-1', file], pack(y));
  return { file, len, wild };
}
function measure(id, chs, len, loop) {
  const d = decode(join(out, `${id}.mp3`), chs);
  const x = mono(d);
  const e = envelope(x, 5);
  const loud = Math.max(...e);
  const m = { lufs: lufs(d), tepe: +db(peakOf(d)).toFixed(1), ...shape(x) };
  if (!loop) {
    m.bas = e.findIndex((v) => v > loud * 0.02) * 5;
    m.son = (e.length - 1 - e.findLastIndex((v) => v > loud * 0.02)) * 5;
  } else {
    const p = Math.round(PAD * RATE);
    const l = x.slice(p, p + len);
    const s = envelope(l, 50).map(db);
    const mean = s.reduce((a, b) => a + b, 0) / s.length;
    m.oynama = +Math.sqrt(s.reduce((a, b) => a + (b - mean) ** 2, 0) / s.length).toFixed(1);
    // Largest step between neighbouring samples across the seam against the ordinary ones, and the spectrum on both sides of it.
    const wide = Float32Array.from({ length: 16384 }, (_, i) => l[(len - 8192 + i) % len]);
    let jump = 0, usual = [];
    for (let i = 1; i < wide.length; i++) { const q = Math.abs(wide[i] - wide[i - 1]); usual.push(q); if (Math.abs(i - 8192) < 3) jump = Math.max(jump, q); }
    usual.sort((a, b) => a - b);
    m.dikis = +(jump / usual[Math.floor(usual.length * 0.99)]).toFixed(2);
    const edges = [[20, 150], [150, 600], [600, 2400], [2400, 9000]];
    const side = (a) => { const q = spectrum(wide, 4096, a, a + 8192); return edges.map(([lo, hi]) => 10 * Math.log10(band(q, lo, hi) + 1e-12)); };
    const [u, v] = [side(0), side(8192)];
    m.dikisDb = +(edges.reduce((n, _, i) => n + Math.abs(u[i] - v[i]), 0) / 4).toFixed(1);
  }
  return m;
}
const takeOf = (id, ext, from = id) => {
  const ns = readdirSync(raw).map((f) => f.startsWith(`${from}.`) && f.endsWith(ext) ? Number(f.slice(from.length + 1, -ext.length)) : 0).filter((n) => n > 0);
  const n = choice[id] ?? Math.max(...ns);
  return ns.length ? { n, file: join(raw, `${from}.${n}${ext}`) } : null;
};

const listFile = join(out, 'liste.json');
const list = only && existsSync(listFile) ? JSON.parse(readFileSync(listFile, 'utf8')) : {};
const enter = (id, o) => { list[id] = { ...o, kb: Math.round(statSync(join(out, `${id}.mp3`)).size / 102.4) / 10 }; };
for (const s of SOUNDS) {
  if (only && !only.includes(s.id)) continue;
  const take = takeOf(s.id, '.mp3', s.from);
  if (!take) { console.log(`${s.id}: kayıt yok`); continue; }
  let chs = decode(take.file, s.st ? 2 : 1).map((d) => cutLow(cutLow(d, s.hp ?? (s.g === 'motor' || s.g === 'carpma' ? 28 : 45)), 25));
  if (s.even) chs = even(chs);
  const base = { g: s.g, ...(s.first ? { once: 1 } : {}) };
  if (s.loop) {
    const { parts, uyum } = loopOf(chs, s.keep);
    const { len } = save(s.id, parts, s.lufs, s.st ? 96 : 72, true);
    const m = { deneme: take.n, uyum, ...measure(s.id, chs.length, len, true) };
    olcum[s.id] = m;
    enter(s.id, { ...base, sure: +(len / RATE).toFixed(6), dongu: [PAD, +(PAD + len / RATE).toFixed(6)] });
  } else if (s.part) {
    const all = (s.g === 'hayvan' && !s.onset ? calls : split)(chs[0], s.part, s.cut);
    all.forEach((d, i) => {
      const id = `${s.id}-${i + 1}`;
      const { len } = save(id, [d], s.lufs, 64);
      olcum[id] = { deneme: take.n, ...measure(id, 1, len, false) };
      enter(id, { ...base, sure: +(len / RATE).toFixed(3) });
    });
    if (all.length < Math.min(4, s.part)) console.log(`${s.id}: yalnız ${all.length} parça`);
  } else {
    const cut = trim(chs, 38, s.cut);
    const { len, wild } = save(s.id, cut, s.lufs, 72);
    olcum[s.id] = { deneme: take.n, ...measure(s.id, 1, len, false), ...(wild > 3 ? { tirasli: +wild.toFixed(1) } : {}) };
    enter(s.id, { ...base, sure: +(len / RATE).toFixed(3) });
  }
}
for (const l of lines) {
  if (only && !only.includes(l.id)) continue;
  const take = takeOf(l.id, '.wav');
  if (!take) { console.log(`${l.id}: kayıt yok`); continue; }
  const cut = trim(decode(take.file, 1, l.perde ? ['-af', `asetrate=${Math.round(RATE * l.perde)},aresample=${RATE},atempo=${(1 / l.perde ** 0.6).toFixed(4)}`] : []).map((d) => cutLow(d, 60)), 34, 12);
  const { len } = save(l.id, cut, SPEECH_LUFS, 56);
  const sure = len / RATE;
  olcum[l.id] = { deneme: take.n, ...measure(l.id, 1, len, false), harfSn: +(l.metin.length / sure).toFixed(1) };
  const { id, ...rest } = l;
  delete rest.okunus;
  delete rest.perde;
  enter(id, { g: 'replik', ...rest, sure: +sure.toFixed(3) });
}
const names = new Set(Object.keys(list));
if (!only) for (const f of readdirSync(out)) if (f.endsWith('.mp3') && !names.has(f.slice(0, -4))) rmSync(join(out, f));
for (const k of Object.keys(olcum)) if (!names.has(k)) delete olcum[k];
writeFileSync(listFile, `{\n${Object.entries(list).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
writeFileSync(olcumFile, `{\n${Object.entries(olcum).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
// For the listening page, which is opened as a file: it may not read other files, so loops travel inside.
const inside = Object.fromEntries(Object.keys(list).filter((k) => list[k].dongu).map((k) => [k, readFileSync(join(out, `${k}.mp3`)).toString('base64')]));
writeFileSync(join(here, 'dinle-veri.js'), `window.LISTE=${JSON.stringify(list)};\nwindow.OLCUM=${JSON.stringify(olcum)};\nwindow.DONGU=${JSON.stringify(inside)};\n`);
const kb = Object.values(list).reduce((n, v) => n + v.kb, 0);
const first = Object.values(list).filter((v) => v.once).reduce((n, v) => n + v.kb, 0);
console.log(`${names.size} dosya, ${(kb / 1024).toFixed(2)} MB, önce inen ${(first / 1024).toFixed(2)} MB`);
