import * as THREE from 'three';
import { createWorld, type Quality } from './index';

/** Free-fly inspection page: world.html?x=&z=&y=&yaw=&pitch=&hour=&quality=. y is the height over the ground (default 1.7), angles in degrees. */
const q = new URLSearchParams(location.search), num = (k: string, d: number) => (q.has(k) && Number.isFinite(+q.get(k)!) ? +q.get(k)! : d), quality = (q.get('quality') ?? 'yuksek') as Quality;
const info = document.getElementById('info')!, renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(num('fov', 65), 1, 0.15, 9000); camera.rotation.order = 'YXZ';
let hour = num('hour', 14), fps = 0, frames = 0, since = performance.now(), last = since, stats = { calls: 0, triangles: 0 }, over = num('y', 1.7), worst = 0;
let resized: (() => void) | null = null;
const size = () => { renderer.setSize(innerWidth, innerHeight); resized?.(); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }; addEventListener('resize', size); size();
// Post-processing as in the game; ?view=0 draws without it
interface View { render(dt: number, s: { hour: number; night: number }): void; setSize(w: number, h: number, dpr: number): void }
const foundView = import.meta.glob<{ createView(o: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; quality: Quality }): View }>('../render/index.ts')['../render/index.ts'];
let view: View | null = null; if (foundView && q.get('view') !== '0') try { view = (await foundView()).createView({ renderer, scene, camera, quality }); view.setSize(innerWidth, innerHeight, renderer.getPixelRatio()); } catch (e) { console.error('Görüntü modülü yüklenemedi', e); }
resized = () => view?.setSize(innerWidth, innerHeight, renderer.getPixelRatio());
const steps: [number, number][] = [], t0 = performance.now(), long: number[] = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) long.push(Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] }); } catch { /* not supported */ }
const world = await createWorld({ scene, renderer, quality, onProgress: (p) => { steps.push([+p.toFixed(2), Math.round(performance.now() - t0)]); info.textContent = `Biga yükleniyor… %${Math.round(p * 100)}`; } }), load = Math.round(performance.now() - t0);
const place = (x: number, z: number, yaw?: number) => { camera.position.set(x, world.groundAt(x, z, q.has('under') ? -99 : undefined) + over, z); if (yaw !== undefined) camera.rotation.y = yaw; };
const sp = world.data.spawns[0]; place(num('x', sp?.x ?? 0), num('z', sp?.z ?? 0), q.has('yaw') ? (num('yaw', 0) * Math.PI) / 180 : (sp?.yaw ?? 0)); camera.rotation.x = (num('pitch', 0) * Math.PI) / 180;

const keys = new Set<string>(); addEventListener('keydown', (e) => keys.add(e.code)); addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
// Automated runs never take the pointer: ?nolock=1, and any browser that says it is driven by a script
if (!q.has('nolock') && !navigator.webdriver) renderer.domElement.addEventListener('click', () => void renderer.domElement.requestPointerLock()); addEventListener('mousemove', (e) => { if (!document.pointerLockElement) return; camera.rotation.y -= e.movementX * 0.0022; camera.rotation.x = Math.max(-1.55, Math.min(1.55, camera.rotation.x - e.movementY * 0.0022)); });
let ready = false, calm = 0;
const hook = { get ready() { return ready; }, world, scene, camera, renderer, load, long, steps, state: () => ({ x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw: camera.rotation.y, hour, street: world.roadNameAt(camera.position.x, camera.position.z) }), teleport(x: number, z: number, yaw?: number) { place(x, z, yaw); ready = false; calm = 0; }, look(y: number, pitch: number) { over = y; place(camera.position.x, camera.position.z); camera.rotation.x = pitch; }, setHour(h: number) { hour = h; }, stats: () => ({ fps, ...stats, worst: Math.round(worst) }) };
(window as unknown as { __biga: typeof hook }).__biga = hook;
renderer.info.autoReset = false;
renderer.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); worst = Math.max(worst * 0.995, now - last); last = now; frames++; if (now - since > 1000) { fps = Math.round((frames * 1000) / (now - since)); frames = 0; since = now; info.textContent = `${fps} kare/sn · ${stats.calls} çizim · ${(stats.triangles / 1e6).toFixed(2)} M üçgen · ${world.roadNameAt(camera.position.x, camera.position.z) ?? ''} · x ${camera.position.x.toFixed(0)} z ${camera.position.z.toFixed(0)} · WASD, E/Q, Shift, fare`; }
  const v = (keys.has('ShiftLeft') ? 60 : 9) * dt, f = Number(keys.has('KeyW')) - Number(keys.has('KeyS')), r = Number(keys.has('KeyD')) - Number(keys.has('KeyA')), up = Number(keys.has('KeyE')) - Number(keys.has('KeyQ')); if (f || r) { camera.translateZ(-f * v); camera.translateX(r * v); } camera.position.y += up * v; if (keys.has('BracketRight')) hour += dt; if (keys.has('BracketLeft')) hour -= dt;
  world.update(dt, camera, hour); renderer.info.reset(); if (view) view.render(dt, { hour, night: world.night() }); else renderer.render(scene, camera); stats = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
  calm = world.settled() ? calm + 1 : 0; if (calm > 20) ready = true;
});
