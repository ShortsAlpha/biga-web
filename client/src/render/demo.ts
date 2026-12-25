import * as THREE from 'three';
import type { Quality } from '../world/types';
import views from './views.json';

/** World with createView, for pictures and timings: demo.html?quality=&plain=1 (plain: as it looks without this folder). */
const q = new URLSearchParams(location.search), plain = q.has('plain'), quality = (q.get('quality') ?? 'yuksek') as Quality;
const renderer = new THREE.WebGLRenderer({ antialias: plain || q.has('pairs'), powerPreference: 'high-performance' }); renderer.info.autoReset = false; document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.15, 9000); camera.rotation.order = 'YXZ'; renderer.setSize(innerWidth, innerHeight, false);
const { createView } = plain ? { createView: null } : await import('./index'), { GpuTimer } = await import('./timer');
const view = createView?.({ renderer, scene, camera, quality }), timer = view?.timer ?? new GpuTimer(renderer.getContext() as WebGL2RenderingContext);
// Only the houses near the places in views.json: this page is for light and picture, and has to open quickly on a busy computer (?hepsi=1: all)
if (!q.has('hepsi')) { const parse = JSON.parse; JSON.parse = (t: string, r) => { const v = parse(t, r); if (Array.isArray(v?.buildings)) v.buildings = v.buildings.filter((b: { p: number[] }) => Object.values(views).some(({ at }) => Math.hypot(b.p[0]! - at[0]!, b.p[1]! - at[1]!) < 330)); return v; }; }
const { createWorld } = await import('../world/index'), world = await createWorld({ scene, renderer, quality, onProgress: (p) => { document.title = `%${Math.round(p * 100)}`; } });
const { smooth } = await import('../world/geo'), { sunAt } = await import('../world/sky');
let hour = 14, calm = 0, last = performance.now(), n = 0; const times: number[] = [];
const extra: ((dt: number, t: number) => void)[] = [];
/** Trial of the two-map sun without touching sky.ts: __v.twoSuns(true). */
let old: THREE.DirectionalLight | null = null, fresh: import('./sun').Sun | null = null;
const twoSuns = async (on: boolean) => {
  if (!fresh) { fresh = (await import('./sun')).createSun(); scene.traverse((o) => { if ((o as THREE.DirectionalLight).isDirectionalLight && !old) old = o as THREE.DirectionalLight; }); scene.add(fresh.light); const d = new THREE.Vector3(); extra.push(() => { d.copy(old!.position).sub(old!.target.position).normalize(); fresh!.aim(d); fresh!.light.color.copy(old!.color); fresh!.light.intensity = old!.intensity; }); }
  fresh.light.visible = on; old!.visible = !on;
};
renderer.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); times.push(now - last); if (times.length > 300) times.shift(); last = now; n++;
  for (const f of extra) f(dt, now / 1000);
  world.update(dt, camera, hour); renderer.info.reset();
  if (view) view.render(dt, { hour, night: smooth(0.06, -0.1, sunAt(hour).y) }); else { timer.collect(); timer.time('sahne', () => renderer.render(scene, camera)); }
  calm = world.settled() ? calm + 1 : 0;
});
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const take = async () => { times.length = 0; timer.clear(); await pause(1100); const s = [...times].sort((a, b) => a - b), r = timer.report() as Record<string, { dusuk: number; orta: number }>; return { kare: +(s[s.length >> 1] ?? 0).toFixed(1), ekrankarti: +Object.values(r).reduce((a, q) => a + q.orta, 0).toFixed(2), sahne: r.sahne?.orta }; };
/** What single parts cost at the present place: the whole picture, without drawing shadows anew, with two suns, without the street probe. */
const bench = async () => {
  timer.on = true; const o: Record<string, unknown> = {}; o.hepsi = await take();
  renderer.shadowMap.autoUpdate = false; o.golgeYenilenmeden = await take(); renderer.shadowMap.autoUpdate = true;
  await twoSuns(true); await pause(2500); o.ikiGunes = await take(); renderer.shadowMap.autoUpdate = false; o.ikiGunesYenilenmeden = await take(); renderer.shadowMap.autoUpdate = true; timer.on = false; return o;
};
(window as unknown as Record<string, unknown>).__v = {
  bench,
  twoSuns, THREE, world, scene, camera, renderer, view, timer, extra, get calm() { return calm; }, get frames() { return n; },
  look(x: number, z: number, yaw: number, pitch: number, h: number, y = 1.7) { hour = h; camera.position.set(x, world.groundAt(x, z) + y, z); camera.rotation.set((pitch * Math.PI) / 180, (yaw * Math.PI) / 180, 0); calm = 0; },
  stats() { const s = [...times].sort((a, b) => a - b); return { ms: +(s[s.length >> 1] ?? 0).toFixed(2), calls: renderer.info.render.calls, tri: +(renderer.info.render.triangles / 1e6).toFixed(2), gpu: timer.report() }; }, clear() { times.length = 0; timer.clear(); },
};
