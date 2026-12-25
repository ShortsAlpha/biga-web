import type { WorldData } from '@shared/world';
import { SPECS, type CarSpec } from '../../specs';
import { hoursAt } from '../ambience';
import { Places } from '../place';
import { Stage, type Own } from '../stage';
import type { Heard } from '../vehicle';

/** Renders scenes without a loudspeaker and reports numbers. Started by olc.mjs. */
const RATE = 48000;
const STEP = 1 / 40;
const db = (v: number) => Math.round(200 * Math.log10(Math.max(v, 1e-9))) / 10;
let world: WorldData;

interface Shown { rms: number; peak: number; mid: number; low: number; jump: number }
function look(b: AudioBuffer, from = 0, to = b.duration): Shown {
  const [l, r] = [b.getChannelData(0), b.getChannelData(1)];
  const [a, z] = [Math.floor(from * RATE), Math.min(b.length, Math.floor(to * RATE))];
  let [s, p, d] = [0, 0, 0];
  for (let i = a + 1; i < z; i++) {
    s += (l[i]! ** 2 + r[i]! ** 2) / 2;
    p = Math.max(p, Math.abs(l[i]!), Math.abs(r[i]!));
    d = Math.max(d, Math.abs(l[i]! - l[i - 1]!));
  }
  // Middle of the spectrum from a few long windows.
  const n = 4096;
  const cs = Float32Array.from({ length: n }, (_, i) => Math.cos((2 * Math.PI * i) / n));
  let [sum, at, low] = [0, 0, 0];
  for (let k = 0; k < 6; k++) {
    const o = Math.floor(a + ((z - a - n) * k) / 6);
    for (let f = 2; f < n / 2; f = Math.ceil(f * 1.03)) {
      let [re, im] = [0, 0];
      for (let i = 0; i < n; i += 1) {
        const x = l[o + i]! * (0.5 - 0.5 * cs[i]!);
        re += x * cs[(i * f) % n]!;
        im += x * cs[(i * f + n / 4) % n]!;
      }
      const e = (re * re + im * im) * Math.max(1, f * 0.03);
      const hz = (f * RATE) / n;
      sum += e;
      at += e * hz;
      if (hz < 250) low += e;
    }
  }
  return { rms: db(Math.sqrt(s / (z - a))), peak: Math.round(p * 1000) / 1000, mid: Math.round(at / sum), low: Math.round((low / sum) * 100) / 100, jump: Math.round(d * 1000) / 1000 };
}
async function scene(seconds: number, each: (t: number, s: Stage) => void, rate = RATE): Promise<{ b: AudioBuffer; s: Stage; load: number; js: number }> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate);
  const s = new Stage(ctx, '/ses/');
  await s.bank.load();
  await Promise.all(Object.keys(s.bank.list).map((n) => s.bank.need(n)));
  if (world) s.town(world);
  let js = 0;
  let calls = 0;
  for (let i = 0; i * STEP < seconds; i++) {
    void ctx.suspend(i * STEP).then(() => {
      const t = performance.now();
      each(i * STEP, s);
      js += performance.now() - t;
      calls++;
      void ctx.resume();
    });
  }
  const t = performance.now();
  const b = await ctx.startRendering();
  return { b, s, load: (performance.now() - t - js) / 1000 / seconds, js: js / calls };
}
const EAR = { x: 1e6, z: 1e6, yaw: 0 };
const drive = (spec: CarSpec, v: number, k: number, dt: number) => {
  const pull = k > 0 ? Math.min(spec.accel, spec.power / Math.max(2, v)) * k : 0;
  return Math.max(0, v + (pull - (k > 0 ? (spec.power / spec.top ** 3) * v * v : 2.2)) * dt);
};

const scenes = {
  /** What a second of sound costs, measured several ways in the same run, because other programs compete for the processor. */
  async cost() {
    const spot = world.spawns[0]!;
    const kinds = Object.values(SPECS);
    const run = async (cars: number, own: boolean) => {
      const r = await scene(8, (t, s) => s.update(STEP, own ? { spec: SPECS.sedan, speed: 14, throttle: 0.6, skid: 0, horn: false, inside: false } : null,
        Array.from({ length: cars }, (_, i) => ({ x: spot.x + Math.cos(i + t * 0.6) * (8 + i * 4), z: spot.z + Math.sin(i + t * 0.6) * (8 + i * 4), speed: 8, spec: kinds[i % kinds.length]!, horn: false, skid: false })), { x: spot.x, z: spot.z, yaw: 0 }, 11));
      return `%${(r.load * 100).toFixed(1)} + js ${(r.js * 40 / 10).toFixed(2)}%`;
    };
    const ctx = new OfflineAudioContext(2, RATE * 8, RATE);
    const t = performance.now();
    for (let i = 0; i < 20; i++) {
      const o = ctx.createOscillator();
      o.connect(ctx.destination);
      o.start();
    }
    await ctx.startRendering();
    return { 'yalnız 20 sinüs (karşılaştırma)': `%${((performance.now() - t) / 80).toFixed(1)}`, 'yaya, araçsız': await run(0, false), 'yaya, 20 araç': await run(20, false), 'sürücü, araçsız': await run(0, true), 'sürücü, 20 araç': await run(20, true) };
  },
  /** Idle 3 s, full pedal to 12 s, steady to 15 s, brake to a stop. */
  async engines() {
    const out: Record<string, unknown> = {};
    for (const [kind, spec] of Object.entries(SPECS)) {
      let v = 0;
      let keep = 0;
      let shifts = 0;
      let gear = 0;
      const rpm: number[] = [];
      const { b } = await scene(20, (t, s) => {
        const k = t < 3 ? 0 : t < 12 ? 1 : t < 15 ? 0.35 : -1;
        if (t < 12) v = t < 3 ? 0 : drive(spec, v, 1, STEP), keep = v;
        else v = t < 15 ? keep : Math.max(0, v - 9 * STEP);
        s.update(STEP, { spec, speed: v, throttle: k, skid: 0, horn: false, inside: false }, [], EAR, 13);
        const st = s.stats();
        if (st.gear !== gear) shifts++, (gear = st.gear);
        if (Math.round(t * 40) % 40 === 0) rpm.push(Math.round(st.rpm * 100));
      });
      out[kind] = { rolanti: look(b, 1.4, 3), hizlanma: look(b, 4, 12), sabit: look(b, 12.6, 15), vites: shifts, devir: rpm.join(' ') };
    }
    return out;
  },
  /** The same car horn coming and going at 20 m/s: the tone must fall. */
  async doppler() {
    const spec = SPECS.sedan;
    const { b } = await scene(6, (t, s) => s.update(STEP, null, [{ x: 1e6 + 6, z: 1e6 - 60 + 20 * t, speed: 20, spec, horn: true, skid: false }], EAR, 13));
    const tone = (from: number) => {
      const x = b.getChannelData(0).subarray(from * RATE, from * RATE + 24000);
      let best = [0, 0];
      for (let f = 1050; f < 1350; f += 1) {
        let [re, im] = [0, 0];
        for (let i = 0; i < x.length; i++) {
          const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / x.length);
          re += x[i]! * w * Math.cos((2 * Math.PI * f * i) / RATE);
          im += x[i]! * w * Math.sin((2 * Math.PI * f * i) / RATE);
        }
        if (re * re + im * im > best[1]!) best = [f, re * re + im * im];
      }
      return best[0];
    };
    const share = (from: number, to: number) => {
      let [l, r] = [0, 0];
      for (let i = from * RATE; i < to * RATE; i++) (l += b.getChannelData(0)[i]! ** 2), (r += b.getChannelData(1)[i]! ** 2);
      return Math.round((r / (l + r)) * 100) / 100;
    };
    return { yaklasirken: tone(1), uzaklasirken: tone(4.5), beklenen: Math.round(((343 + 19.7) / (343 - 19.7)) * 1000) / 1000, sagPay: share(2.6, 3.4), once: look(b, 0.5, 1.5).rms, yanda: look(b, 2.7, 3.3).rms };
  },
  /** Everything at once: twenty vehicles around, horns, crashes, talk, shouting. */
  async load() {
    const kinds = Object.values(SPECS);
    const cars = Array.from({ length: 20 }, (_, i) => ({ a: i * 0.9, r: 8 + i * 5, spec: kinds[i % kinds.length]!, w: (6 + (i % 5) * 2) / (8 + i * 5) }));
    let most = 0;
    let shots = 0;
    const own: Own = { spec: SPECS.otobus ?? SPECS.minibus, speed: 12, throttle: 1, skid: 0.8, horn: true, inside: false };
    const spot = world.spawns[0]!;
    const run = async (busy: boolean) => scene(12, (t, s) => {
      const heard: Heard[] = busy ? cars.map((c, i) => ({ x: spot.x + Math.cos(c.a + c.w * t) * c.r, z: spot.z + Math.sin(c.a + c.w * t) * c.r, speed: c.w * c.r, spec: c.spec, horn: i % 4 === 0 && t % 2 < 1, skid: i % 5 === 0 })) : [];
      s.update(STEP, busy ? own : null, heard, { x: spot.x, z: spot.z, yaw: t }, 11);
      if (busy && Math.round(t * 40) % 60 === 0) s.crash(4 + t), s.say('kaza', { x: spot.x + 3, z: spot.z }), s.step(true);
      const st = s.stats();
      most = Math.max(most, st.vehicles);
      shots = Math.max(shots, st.shots);
    });
    const full = await run(true);
    const l = look(full.b);
    const calm = await run(false);
    return { dolu: { ...l, islemci: `%${(full.load * 100).toFixed(1)}`, jsMs: +full.js.toFixed(3) }, sakin: { ...look(calm.b), islemci: `%${(calm.load * 100).toFixed(1)}`, jsMs: +calm.js.toFixed(3) }, arac: most, tekSefer: shots };
  },
  /** Places taken from the data, not from a map: the ones with the most of something. */
  async places() {
    const p = new Places(world);
    const t0 = performance.now();
    new Places(world);
    const ms = performance.now() - t0;
    const play = world.meta.play;
    const spots: { x: number; z: number }[] = [];
    const inPlay = (x: number, z: number) => {
      let odd = false;
      for (let i = 0, j = play.length - 2; i < play.length; j = i, i += 2) if (play[i + 1]! > z !== play[j + 1]! > z && x < ((play[j]! - play[i]!) * (z - play[i + 1]!)) / (play[j + 1]! - play[i + 1]!) + play[i]!) odd = !odd;
      return odd;
    };
    for (let x = world.meta.bounds.minX; x < world.meta.bounds.maxX; x += 60) for (let z = world.meta.bounds.minZ; z < world.meta.bounds.maxZ; z += 60) if (inPlay(x, z)) spots.push({ x, z });
    const all = spots.map((s) => ({ s, at: p.at(s.x, s.z) }));
    type At = (typeof all)[number]['at'];
    const top = (f: (a: At) => number) => all.reduce((a, b) => (f(b.at) > f(a.at) ? b : a)).s;
    const where: Record<string, [{ x: number; z: number }, number[]]> = {
      carsi: [top((a) => a.shops), [12, 20, 2]],
      cay: [top((a) => -a.water.d + a.green * 3), [12, 22]],
      park: [top((a) => a.green + a.trees), [7, 14, 23]],
      tarla: [top((a) => a.open * 2 - a.trees + Math.min(a.road.d, 900) / 900 + Math.min(a.water.d, 200) / 200), [7, 14]],
      cevreyolu: [top((a) => -a.road.d), [12, 3]],
      sanayi: [top((a) => a.works), [12, 22]],
      okul: [top((a) => -a.school.d), [10, 18]],
      kahve: [top((a) => -a.tea.d), [16]],
      otobus: [top((a) => -a.buses.d), [9]],
    };
    const out: Record<string, unknown> = { kurulumMs: Math.round(ms) };
    for (const [name, [s, hours]] of Object.entries(where))
      for (const h of hours) {
        const r = await scene(7, (_, st) => st.update(STEP, null, [], { ...s, yaw: 0 }, h), 48000);
        const v = look(r.b, 3, 7);
        out[`${name} ${h}:00`] = { rms: v.rms, peak: v.peak, mid: v.mid, katman: r.s.stats().beds.join(' '), zemin: p.ground(s.x, s.z) };
      }
    void hoursAt;
    return out;
  },
  /** Feet, doors, collisions, window, volume of a word against an engine. */
  async single() {
    const one = async (f: (s: Stage) => void, len = 1.6) => {
      const r = await scene(len, (t, s) => { if (t === 0.1 || Math.abs(t - 0.1) < 0.001) f(s); }, RATE);
      const l = look(r.b, 0.1, len);
      return { peak: l.peak, rms: l.rms, mid: l.mid };
    };
    const out: Record<string, unknown> = {};
    out['adım'] = await one((s) => s.step(false));
    out['koşu'] = await one((s) => s.step(true));
    out['iniş'] = await one((s) => s.land(3));
    for (const v of [2, 6, 14]) out[`çarpma ${v}`] = await one((s) => s.crash(v), 3);
    out['söz 3 m'] = await one((s) => void s.say('kaza', { x: 3, z: 0 }), 2.5);
    out['söz 20 m'] = await one((s) => void s.say('kaza', { x: 20, z: 0 }), 2.5);
    out['arayüz'] = await one((s) => s.ui('mesaj'));
    const window_ = async (inside: boolean | null) => look((await scene(4, (_, s) => s.update(STEP, inside === null ? null : { spec: SPECS.sedan, speed: 0, throttle: 0, skid: 0, horn: false, inside }, [{ x: 1e6 + 8, z: 1e6, speed: 8, spec: SPECS.traktor, horn: true, skid: false }], EAR, 13))).b, 2, 4);
    out['dışarı, yaya'] = await window_(null);
    out['dışarı, araç içi'] = await window_(true);
    return out;
  },
  /** Ten minutes of events, as the game sends them: who speaks how often. */
  async talk() {
    const ctx = new OfflineAudioContext(1, 128, RATE);
    const s = new Stage(ctx, '/ses/');
    await s.bank.load();
    const said: { t: number; konu: string; name: string; id: number; ses: string }[] = [];
    const wrong: string[] = [];
    const voices = { kadin: new Set(['bakkal', 'terzi', 'ogretmen', 'garson']) };
    for (let t = 0; t < 600; t += 0.25) {
      const id = Math.floor(Math.random() * 25);
      const konu = (['selam', 'selam', 'kacis', 'korna', 'kaza', 'esnaf', 'kahve'] as const)[Math.floor(Math.random() * 7)]!;
      const kim = { kadin: id % 2 === 0, yasli: id % 3 === 0, id, ...(konu === 'esnaf' ? { tur: 'kasap' } : {}) };
      s.speech.clock = () => t * 1000;
      const l = s.speech.pick(t, konu, { x: id * 9, z: 0 }, kim, undefined, 12);
      if (!l) continue;
      s.speech.done(t, konu, { x: id * 9, z: 0 }, kim, l.name);
      const ses = s.bank.list[l.name]!.ses!;
      if (konu !== 'esnaf' && konu !== 'kahve' && voices.kadin.has(ses) !== kim.kadin) wrong.push(l.name);
      said.push({ t, konu, name: l.name, id, ses });
    }
    const gaps = said.slice(1).map((x, i) => x.t - said[i]!.t);
    const same = said.flatMap((x, i) => said.slice(0, i).filter((y) => y.id === x.id && y.konu !== 'esnaf' && y.konu !== 'kahve' && x.konu !== 'esnaf' && x.konu !== 'kahve').map((y) => x.t - y.t));
    const count: Record<string, number> = {};
    for (const x of said) count[x.konu] = (count[x.konu] ?? 0) + 1;
    const pair = [1, 2].map(() => {
      s.speech.clock = () => 1_000_000;
      return s.speech.pick(9e5, 'esnaf', { x: 0, z: 0 }, { tur: 'lokanta' }, 7, 12)?.name;
    });
    const empty = (['selam', 'kacis', 'korna', 'kaza', 'drift', 'cay', 'surucu'] as const).flatMap((k) => [0, 1, 2, 3].filter((m) => !s.speech.pick(9e5, k, { x: 0, z: 0 }, { kadin: !!(m & 1), yasli: !!(m & 2) }, undefined, 12)).map((m) => `${k}:${m & 1 ? 'kadın' : 'erkek'}${m & 2 ? ' yaşlı' : ''}`));
    return { sozler: said.length, enKisaAra: Math.min(...gaps), ayniKisi: Math.min(...same, 1e9), yanlisSes: wrong.length, dagilim: count, ikiArkadas: pair, soyleyecekSozuYok: empty };
  },
};
Object.assign(window, {
  olc: async (name: keyof typeof scenes) => {
    world ??= (await (await fetch('/world/world.json')).json()) as WorldData;
    return scenes[name]();
  },
  hazir: true,
});
