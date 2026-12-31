import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Approach, type Threat } from '../client/src/game/approach';
import { stand, strideOf, type Is } from '../client/src/game/hayvan/durus';
import { createAnimals, type Animals, type Cry } from '../client/src/game/hayvan';
import { B, BONES, LEG, S, STANCE } from '../client/src/game/hayvan/kemik';
import { FLIGHT, newFly, onFeet, turnOf } from '../client/src/game/hayvan/suru';
import { turOf } from '../client/src/game/hayvan/turler';
import { at, nowhere } from '../client/src/game/hayvan/zaman';
import { inside, yawOf } from '../client/src/game/math';
import { real, town, zooOf } from './hayvan-sehir';

describe('duruş', () => {
  const o = new Float32Array(STANCE);
  const out = new Float32Array(BONES * 12);
  it('her işte bütün kemikler sonlu, ayaklar yere basar, gövde yere gömülmez', () => {
    for (const k of ['kedi', 'kopek'] as const) for (const is of ['dur', 'yuru', 'tiris', 'otur', 'yala', 'yat', 'uyu', 'yan', 'gerin', 'sev', 'kokla', 'havla', 'top'] as Is[]) {
      const { bones, high } = turOf(k);
      for (let t = 0; t < 8; t += 0.07) {
        const v = is === 'yuru' ? 0.7 : is === 'tiris' ? 1.8 : 0;
        stand(k, is, { t, clock: t + 5, way: t * v, v, seed: 0.3 }, o);
        bones.solve(o, out);
        expect(out.every(Number.isFinite), `${k} ${is}`).toBe(true);
        for (let l = 0; l < 4; l++) {
          const p = bones.joint(B.legs + l * 4 + 3);
          const want = [0, 1, 2].map((i) => o[S.legs + l * LEG + i]!);
          expect(Math.hypot(p[0] - want[0]!, p[1] - want[1]!, p[2] - want[2]!), `${k} ${is} ayak ${l} t=${t.toFixed(2)}`).toBeLessThan(high * 0.2);
          expect(p[1], `${k} ${is} ayak yerin altında`).toBeGreaterThan(-0.005);
        }
      }
    }
  });
  it('yürürken basan ayak kaymaz', () => {
    for (const k of ['kedi', 'kopek'] as const) {
      const v = 0.8;
      const stride = strideOf(k, v);
      const { bones } = turOf(k);
      let worst = 0;
      const was: (number | null)[] = [null, null, null, null];
      for (let t = 0; t < (3 * stride) / v; t += 1 / 60) {
        stand(k, 'yuru', { t, clock: t, way: v * t, v, seed: 0.3 }, o);
        for (let l = 0; l < 4; l++) {
          const [y, z] = [o[S.legs + l * LEG + 1]!, o[S.legs + l * LEG + 2]! - v * t];
          const down = y < bones.toe(l)[1] + 0.001;
          if (down && was[l] !== null) worst = Math.max(worst, Math.abs(z - was[l]!));
          was[l] = down ? z : null;
        }
      }
      expect(worst, k).toBeLessThan(0.002);
    }
  });
});

describe('gövdeler', () => {
  it('govde.bin kaynaklarla aynı', () => {
    expect(spawnSync(process.execPath, ['tools/hayvan/bake.mjs', '--bak']).status, 'node tools/hayvan/bake.mjs çalıştır').toBe(0);
  });
});

describe('sesler', () => {
  const list = JSON.parse(readFileSync('client/public/ses/liste.json', 'utf8')) as Record<string, { g: string; konu?: string; tur?: string }>;
  const code = ['client/src/game/hayvan/index.ts', 'client/src/game/audio/ambience.ts'].map((f) => readFileSync(f, 'utf8')).join('\n');
  const named = [...new Set([...code.matchAll(/'((?:kedi|kopek|guvercin|kanat|marti|serce|karga|tavuk|horoz|esek|carsi)(?:-[a-z]+)?)'/g)].map((m) => m[1]!))].filter((n) => !['kedi1', 'kopek1'].includes(n));
  it('adı geçen her sesin dosyası var', () => {
    const kinds = new Set(['kedi', 'kopek', 'guvercin', 'marti', 'serce', 'karga', 'tavuk', 'horoz', 'esek']);
    for (const n of named) {
      const files = Object.keys(list).filter((k) => k === n || new RegExp(`^${n}-\\d+$`).test(k));
      if (!files.length && kinds.has(n)) continue; // the name of the animal, not of a sound
      expect(files.length, n).toBeGreaterThan(0);
      for (const f of files) expect(existsSync(`client/public/ses/${f}.mp3`) && statSync(`client/public/ses/${f}.mp3`).size > 800, f).toBe(true);
    }
  });
  it('sivillerin bütün sözleri kayıtlı', () => {
    const lines = (JSON.parse(readFileSync('tools/audio/replikler.json', 'utf8')) as { id: string; tur?: string }[]).filter((l) => l.id.startsWith('sivil-'));
    expect(lines.length).toBeGreaterThan(30);
    for (const l of lines) expect(list[l.id]?.g, l.id).toBe('replik');
    for (const l of lines) expect(existsSync(`client/public/ses/${l.id}.mp3`), l.id).toBe(true);
  });
  it('defter bu işin tavanının altında', () => {
    const book = JSON.parse(readFileSync('tools/audio/defter.json', 'utf8')) as { toplam: number; cagrilar: { kredi: number }[] };
    expect(book.cagrilar.reduce((a, c) => a + c.kredi, 0)).toBeLessThanOrEqual(11_413 + 8_000);
  });
});

describe.runIf(real)('Biga', { timeout: 900_000 }, () => {
  const T = town();
  const { around: a, data } = T;
  const first = zooOf(a);
  const { zoo } = first;
  const flat = (x: number, z: number) => a.groundAt(x, z);
  console.info(`hayvanlar: ${zoo.walkers.length} dört ayaklı, ${zoo.flocks.reduce((n, f) => n + f.n, 0)} kuş ${zoo.flocks.length} sürüde, ${zoo.gliders.length} martı; ${Math.round(first.ms)} ms, en uzun dilim ${first.longest.toFixed(0)} ms`);

  it('her türden var, merkezde sayıları makul', () => {
    const near = (q: { x: number; z: number }) => Math.hypot(q.x - a.center.x, q.z - a.center.z) < 420;
    const count = (f: (w: (typeof zoo.walkers)[number]) => boolean) => zoo.walkers.filter(f).length;
    expect(count((w) => w.cins === 'kedi' && near(w.spots[0]!))).toBeGreaterThan(30);
    expect(count((w) => w.cins === 'kedi' && near(w.spots[0]!))).toBeLessThan(80);
    expect(count((w) => w.cins === 'kopek' && near(w.spots[0]!))).toBeGreaterThan(10);
    expect(count((w) => w.cins === 'kopek' && near(w.spots[0]!))).toBeLessThan(40);
    for (const w of ['yer', 'duvar', 'kaput', 'alt', 'bank'] as const) expect(count((q) => q.where === w), w).toBeGreaterThan(0);
    for (const k of ['guvercin', 'serce', 'karga', 'tavuk', 'horoz'] as const) expect(zoo.flocks.some((f) => f.cins === k), k).toBe(true);
    expect(count((w) => w.cins === 'esek')).toBe(1);
    expect(zoo.gliders.length).toBeGreaterThan(5);
    const fish = data.places.filter((p) => p.cat === 'balikci' && near(p));
    expect(fish.some((p) => zoo.walkers.some((w) => w.cins === 'kedi' && Math.hypot(w.spots[0]!.x - p.x, w.spots[0]!.z - p.z) < 14))).toBe(true);
  });
  it('aynı şehir, aynı hayvanlar; aynı an, aynı yer', () => {
    expect(JSON.stringify(zooOf(a).zoo)).toBe(JSON.stringify(zoo));
    const t = 1_798_300_000;
    for (const w of zoo.walkers) expect(at(w, t, nowhere(), true)).toEqual(at(w, t, nowhere(), true));
    for (const f of zoo.flocks) expect(onFeet(f, f.sites[0]!, 0, t, false, newFly())).toEqual(onFeet(f, f.sites[0]!, 0, t, false, newFly()));
  });
  it('kimse yolda, duvarda, eşyada ya da oyun alanının dışında değil; yürürken de', () => {
    const bad: string[] = [];
    const now = nowhere();
    const check = (what: string, x: number, z: number, r: number) => {
      const y = flat(x, z);
      if (a.kerb(x, z, y) < 0.15) bad.push(`${what} yolda ${x.toFixed(1)} ${z.toFixed(1)}`);
      else if (a.collide(x, z, r, y).hit) bad.push(`${what} bir şeyin içinde ${x.toFixed(1)} ${z.toFixed(1)}`);
      else if (data.meta.play?.length && !inside(data.meta.play, x, z)) bad.push(`${what} dışarıda ${x.toFixed(1)} ${z.toFixed(1)}`);
    };
    for (const w of zoo.walkers) {
      if (w.where !== 'yer') continue;
      for (let t = 0; t < w.total; t += 0.5) { at(w, t, now); if (t === 0 || now.v > 0) check(w.cins, now.x, now.z, w.cins === 'kedi' ? 0.12 : 0.28); if (bad.length > 20) break; }
    }
    const fly = newFly();
    for (const f of zoo.flocks) for (const s of f.sites) if (s.kind === 'yer') for (let i = 0; i < f.n; i++) for (let t = 0; t < 60; t += 3) { onFeet(f, s, i, t, false, fly); check(f.cins, fly.x, fly.z, 0.05); }
    expect(bad).toEqual([]);
  });
  it('kimse bir insanın, masanın ya da başkasının aracının yerinde durmaz', () => {
    const others = Array.from({ length: 400 }, (_, i) => { const w = zoo.walkers[(i * 13) % zoo.walkers.length]!; return { x: w.spots[0]!.x + ((i % 5) - 2) * 0.3, z: w.spots[0]!.z + ((i % 3) - 1) * 0.3, r: 0.5 }; });
    const again = zooOf({ ...a, taken: others }).zoo;
    for (const w of again.walkers) if (w.where === 'yer') for (const s of w.spots) for (const q of others) expect(Math.hypot(s.x - q.x, s.z - q.z)).toBeGreaterThan(q.r);
  });
  it('üstünde durdukları: kaput ve bank yüksekte, duvar yerden yukarıda', () => {
    for (const w of zoo.walkers) for (const s of w.spots) {
      const up = s.y - flat(s.x, s.z);
      if (w.where === 'kaput') expect(up).toBeGreaterThan(0.75);
      if (w.where === 'duvar') { expect(up).toBeGreaterThan(0.45); expect(up).toBeLessThan(2.6); }
      if (w.where === 'bank') expect(up).toBeGreaterThan(0.35);
    }
  });

  // ---------------------------------------------------------------- what happens on the screen
  const cries: Cry[] = [];
  const zooOnScreen = async (): Promise<Animals> => {
    const animals = createAnimals({ ...a, quality: 'yuksek', unseen: true, taken: () => [], cry: (c) => cries.push(c) });
    const cam = new THREE.PerspectiveCamera(60, 1.6, 0.1, 500);
    for (let i = 0; i < 4000; i++) {
      animals.update(0.016, 1e12, 13, cam, [], [], []);
      if (animals.stats().placed) return animals;
      await new Promise((r) => setTimeout(r, 5));
    }
    throw new Error('yerleşmedi');
  };
  const cam = (x: number, z: number) => { const c = new THREE.PerspectiveCamera(60, 1.6, 0.1, 500); c.position.set(x, flat(x, z) + 2, z); c.lookAt(x, flat(x, z), z - 10); c.updateMatrixWorld(); return c; };
  const L = 4.45, W = 1.76;
  /** Is a place under a car? */
  const under = (c: { x: number; z: number; yaw: number }, x: number, z: number) => { const [dx, dz] = [x - c.x, z - c.z]; const f = -Math.sin(c.yaw) * dx - Math.cos(c.yaw) * dz; const s = Math.cos(c.yaw) * dx - Math.sin(c.yaw) * dz; return Math.abs(f) < L / 2 && Math.abs(s) < W / 2; };

  it('trafik yolda kaldığı sürece kimse yola çıkmaz ve kimse ezilmez', async () => {
    const zooNow = await zooOnScreen();
    const roads = data.roads.filter((r) => r.car && !r.bridge && r.p.length >= 4 && /primary|secondary|tertiary|residential|unclassified/.test(r.cls) && zoo.walkers.some((w) => w.where === 'yer' && Math.hypot(w.spots[0]!.x - r.p[0]!, w.spots[0]!.z - r.p[1]!) < 45)).slice(0, 14);
    let [seen, hit, road] = [0, 0, 0];
    let time = 1.7983e12;
    for (const r of roads) {
      const ap = new Approach();
      const id = {};
      const pts: [number, number][] = [];
      for (let i = 0; i + 3 < r.p.length; i += 2) { const l = Math.hypot(r.p[i + 2]! - r.p[i]!, r.p[i + 3]! - r.p[i + 1]!); for (let s = 0; s < l; s += 0.25) { const [ux, uz] = [(r.p[i + 2]! - r.p[i]!) / l, (r.p[i + 3]! - r.p[i + 1]!) / l]; const off = r.oneway ? 0 : r.w / 4; pts.push([r.p[i]! + ux * s - uz * off, r.p[i + 1]! + uz * s + ux * off]); } }
      const v = 11;
      for (let s = 0; s < Math.min(pts.length - 8, 520); s += (v / 60) * 4) {
        const [p, q] = [pts[Math.floor(s)]!, pts[Math.floor(s) + 6]!];
        const yaw = yawOf(q[0] - p[0], q[1] - p[1]);
        const c = { x: p[0], z: p[1], yaw };
        const t: Threat = ap.of(id, c.x, c.z, yaw, -Math.sin(yaw) * v, -Math.cos(yaw) * v, W, L, 1 / 60);
        time += 1000 / 60;
        zooNow.update(1 / 60, time, 13, cam(c.x + 6, c.z + 6), [t], [], []);
        const edge = Math.max(...[-1, 1].flatMap((f) => [-1, 1].map((g) => a.kerb(c.x - Math.sin(yaw) * f * L / 2 + Math.cos(yaw) * g * W / 2, c.z - Math.cos(yaw) * f * L / 2 - Math.sin(yaw) * g * W / 2))));
        for (const n of zooNow.seen()) {
          if (n.is === 'ucuyor' || n.y - flat(n.x, n.z) > 0.4) continue;
          seen++;
          if (under(c, n.x, n.z)) hit++;
          if (edge < 0 && a.kerb(n.x, n.z, n.y) < 0) road++;
        }
      }
    }
    console.info(`yoldaki araba: ${roads.length} sokak, ${seen} bakış, ezilen ${hit}, yola çıkan ${road}`);
    expect(seen).toBeGreaterThan(2000);
    expect(hit).toBe(0);
    expect(road).toBe(0);
    zooNow.dispose();
  });
  it('kaldırıma ya da meydana dalan araba kimseyi ezmez', async () => {
    const zooNow = await zooOnScreen();
    let [tried, hit] = [0, 0];
    /** Asleep on something solid that no car drives over: a step, the rim of a bed. */
    const raised = new Set<number>();
    const worst: string[] = [];
    const targets = [...zoo.walkers.filter((w, i) => w.where === 'yer' && i % 14 === 0).map((w) => ({ ...w.spots[0]!, k: w.cins as string })), ...zoo.flocks.filter((f, i) => f.sites[0]!.kind === 'yer' && f.cins !== 'tavuk' && f.cins !== 'horoz' && i % 7 === 0).map((f) => ({ ...f.sites[0]!, k: f.cins as string }))];
    let time = 1.7984e12;
    for (const w of targets) for (const v of [6, 14, 22]) {
      const go = (v * 13 + w.x) % 6.28;
      const ap = new Approach();
      const id = {};
      tried++;
      // First a look at what is there, so that nobody only appears.
      const eye = cam(w.x + 5, w.z + 5);
      for (let i = 0; i < 3; i++) zooNow.update(1 / 60, (time += 1000 / 60), 13, eye, [], [], []);
      // The car comes out of nothing, 2,2 seconds away; whoever sleeps in that very place had no chance to hear it.
      const under0 = new Set<number>(); let first = true;
      for (let s = -v * 2.2; s < v * 0.8; s += v / 60) {
        const c = { x: w.x - Math.sin(go) * s, z: w.z - Math.cos(go) * s, yaw: go };
        const t = ap.of(id, c.x, c.z, go, -Math.sin(go) * v, -Math.cos(go) * v, W, L, 1 / 60);
        zooNow.update(1 / 60, (time += 1000 / 60), 13, eye, [t], [], []);
        for (const n of zooNow.seen()) if (n.is !== 'ucuyor' && n.y - flat(n.x, n.z) < 0.4 && under(c, n.x, n.z)) { if (zoo.walkers.some((q) => q.id === n.id && q.where !== 'yer')) { raised.add(n.id); continue; } if (first) under0.add(n.id); if (under0.has(n.id)) continue; hit++; if (worst.length < 12) worst.push(`${n.cins} ${n.is} ${v} m/s ${n.x.toFixed(1)} ${n.z.toFixed(1)}`); }
        first = false;
      }
      time += 60_000;
    }
    console.info(`dalan araba: ${tried} deneme, altında kalınan kare ${hit}`, worst.join(' | '));
    expect(hit).toBe(0);
    expect(raised.size).toBeLessThan(4);
    zooNow.dispose();
  });
  it('sürü birlikte kalkar, döner ve saatin söylediği yere iner', async () => {
    const zooNow = await zooOnScreen();
    const f = zoo.flocks.find((q) => q.cins === 'guvercin' && q.n > 15 && q.sites[0]!.kind === 'yer')!;
    const s = f.sites[0]!;
    // A moment at which the flock has just settled there.
    let sec = 1.7985e9;
    while (!(turnOf(f, sec).site === 0 && turnOf(f, sec).t < -FLIGHT.guvercin - 20)) sec += 5;
    const eye = cam(s.x + 9, s.z + 9);
    const mine = () => zooNow.seen().filter((n) => Math.floor(n.id / 100) === f.id && n.cins === 'guvercin');
    const step = (p: { x: number; z: number; v: number }[]) => zooNow.update(1 / 60, (sec += 1 / 60) * 1000, 13, eye, [], [], p.map((q) => ({ ...q, y: flat(q.x, q.z) })));
    for (let i = 0; i < 10; i++) step([]);
    expect(mine().length).toBe(f.n);
    expect(mine().every((n) => n.is === 'yerde')).toBe(true);
    // Somebody far off changes nothing.
    for (let i = 0; i < 60; i++) step([{ x: s.x + s.r + 6, z: s.z, v: 1.4 }]);
    expect(mine().every((n) => n.is === 'yerde')).toBe(true);
    for (let i = 0; i < 90; i++) step([{ x: s.x, z: s.z, v: 1.4 }]);
    expect(mine().filter((n) => n.is === 'ucuyor').length).toBeGreaterThan(f.n * 0.9);
    let last = new Map(mine().map((n) => [n.id, n]));
    let [fast, high] = [0, 0];
    for (let i = 0; i < 60 * 25; i++) {
      step([]);
      for (const n of mine()) { const o = last.get(n.id); if (o) fast = Math.max(fast, Math.hypot(n.x - o.x, n.y - o.y, n.z - o.z) * 60); high = Math.max(high, n.y - flat(s.x, s.z)); }
      last = new Map(mine().map((n) => [n.id, n]));
    }
    expect(fast).toBeLessThan(26);
    expect(high).toBeGreaterThan(8);
    expect(mine().every((n) => n.is === 'yerde')).toBe(true);
    const o = newFly();
    for (const n of mine()) { onFeet(f, s, n.id % 100, sec, false, o); expect(Math.hypot(o.x - n.x, o.z - n.z)).toBeLessThan(0.02); }
    zooNow.dispose();
  });
  it('bir kare ucuz, şehrin öbür ucuna gidince de', async () => {
    const zooNow = await zooOnScreen();
    const usual: number[] = [], first: number[] = [];
    let time = 1.7987e12;
    for (let k = 0; k < 60; k++) {
      const w = zoo.walkers[(k * 37) % zoo.walkers.length]!.spots[0]!;
      const eye = cam(w.x + 4, w.z + 4);
      const me = { x: w.x + 3, z: w.z, y: flat(w.x + 3, w.z), v: 1.4 };
      for (let i = 0; i < 20; i++) { const t = performance.now(); zooNow.update(1 / 60, (time += 1000 / 60), 13, eye, [], [], [me]); (i ? usual : first).push(performance.now() - t); }
    }
    const at = (l: number[], q: number) => l.sort((x, y) => x - y)[Math.floor(l.length * q)]!.toFixed(2);
    console.info(`süre: olağan ${at(usual, 0.5)} ms (yüzde 99: ${at(usual, 0.99)}), varışta ${at(first, 0.5)} ms (en uzun ${at(first, 0.999)})`);
    expect(Number(at(usual, 0.5))).toBeLessThan(4);
    zooNow.dispose();
  });
  it('durana gelir, koşandan kaçar, sevilir', async () => {
    const zooNow = await zooOnScreen();
    let came = 0, ran = 0, tried = 0;
    let time = 1.7986e12;
    for (const w of zoo.walkers.filter((q) => q.cins === 'kedi' && q.where === 'yer').slice(0, 24)) {
      const now = nowhere();
      let t = time / 1000;
      while (!(at(w, t, now).is === 'otur' && now.t < 1)) t += 0.5;
      time = t * 1000;
      const p0 = { x: now.x, z: now.z };
      const eye = cam(p0.x + 4, p0.z + 4);
      const me = { x: p0.x + 2.6, z: p0.z, y: flat(p0.x + 2.6, p0.z), v: 0 };
      if (a.collide(me.x, me.z, 0.3, me.y).hit) continue;
      tried++;
      let near = 9;
      for (let i = 0; i < 60 * 14; i++) { zooNow.update(1 / 60, (time += 1000 / 60), 13, eye, [], [], [me]); const n = zooNow.seen().find((q) => q.id === w.id); if (n) near = Math.min(near, Math.hypot(n.x - me.x, n.z - me.z)); }
      if (near < 1.2) { came++; const r = zooNow.reach(me.x, me.z, me.y); expect(r).not.toBeNull(); const c = cries.length; zooNow.pet(r!.id); expect(cries.slice(c).some((q) => q.sound === 'kedi-mir' || r!.cins !== 'kedi')).toBe(true); }
      const n0 = zooNow.seen().find((q) => q.id === w.id);
      if (!n0) continue;
      for (let i = 0; i < 60 * 6; i++) { zooNow.update(1 / 60, (time += 1000 / 60), 13, eye, [], [], [{ ...me, x: n0.x + Math.max(0.2, 5 - i / 12), z: n0.z, v: 5 }]); }
      const n1 = zooNow.seen().find((q) => q.id === w.id);
      if (n1 && Math.hypot(n1.x - n0.x, n1.z - n0.z) > 1.2) ran++;
      if (n1) expect(a.collide(n1.x, n1.z, 0.05, n1.y).hit, `${w.id} duvarda`).toBe(false);
      time += 90_000;
    }
    console.info(`kediler: ${tried} deneme, ${came} geldi, ${ran} kaçtı`);
    expect(came).toBeGreaterThan(tried * 0.3);
    expect(ran).toBeGreaterThan(tried * 0.45);
    zooNow.dispose();
  });
});
