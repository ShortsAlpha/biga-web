import * as THREE from 'three';
import { groundMaterial, noiseTexture, squareTexture } from '../ground';
import { SLOTS, type GroundSet } from '../materials';
import { propMaterial } from '../models';
import { U } from '../shared';
import { waterMaterial } from '../water';

/** Compiles the ground's shaders alone and reports the time of each: window.__derle. For checking changes to groundShader.ts without the whole town. */
const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setSize(320, 200); document.body.appendChild(renderer.domElement); renderer.shadowMap.enabled = true;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1.6, 0.1, 500); cam.position.set(0, 3, 6); cam.lookAt(0, 0, 0); scene.fog = new THREE.FogExp2(0xbbccdd, 0.0004);
const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.position.set(5, 9, 4); scene.add(sun, new THREE.HemisphereLight()); for (let i = 0; i < 6; i++) scene.add(new THREE.PointLight(0xffaa66, 1, 20));
const arr = (n: number, v: number[]) => { const t = new THREE.DataArrayTexture(new Uint8Array(Array.from({ length: 16 * n * 4 }, (_, i) => v[i % 4]!)), 4, 4, n); t.needsUpdate = true; return t; }, one = new THREE.DataTexture(new Uint8Array([120, 125, 90, 255]), 1, 1); one.needsUpdate = true;
const n = SLOTS.length, set: GroundSet = { color: arr(n, [130, 128, 120, 255]), normal: arr(n, [128, 128, 255, 255]), orh: arr(n, [240, 220, 128, 255]), index: SLOTS.map((_, i) => i), metres: SLOTS.map(() => 2), avg: SLOTS.map(() => new THREE.Vector3(0.22, 0.21, 0.19)), photo: true, dispose() {} };
U.uNoise.value = noiseTexture(); U.uLamp.value = one; const box = new THREE.Vector4(-100, -100, 1 / 200, 1 / 200), tex = { set, noise: U.uNoise.value, low: one, lowBox: box, high: one, highBox: box, square: squareTexture() };
const g = new THREE.PlaneGeometry(8, 8, 8, 8).rotateX(-Math.PI / 2), c = g.getAttribute('position').count; g.setAttribute('lay', new THREE.Uint8BufferAttribute(Array.from({ length: c * 4 }, (_, i) => (i % 4 === 0 ? 1 + (Math.floor(i / 36) % 16) : 100)), 4)); g.setAttribute('run', new THREE.Float32BufferAttribute(new Float32Array(c), 1)); g.setAttribute('tile', new THREE.Float32BufferAttribute(new Float32Array(c * 2).fill(-1), 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(c * 3).fill(0.5), 3)); g.setAttribute('mt', new THREE.Float32BufferAttribute(new Float32Array(c), 1)); g.setAttribute('flow', new THREE.Float32BufferAttribute(new Float32Array(c * 2), 2));
const errors: string[] = []; renderer.debug.onShaderError = (gl, p, _v, f) => errors.push(`${gl.getProgramInfoLog(p)} ${gl.getShaderInfoLog(f)}`);
const out: Record<string, number> = {}; for (const [name, m] of Object.entries({ zemin: groundMaterial(tex), uzak: groundMaterial(tex, { far: { mask: one, cols: 1, rows: 1 } }), su: waterMaterial(set), esya: propMaterial() })) { const q = new THREE.Mesh(g, m); q.receiveShadow = true; scene.add(q); const t = performance.now(); await renderer.compileAsync(scene, cam); renderer.render(scene, cam); renderer.getContext().finish(); out[name] = Math.round(performance.now() - t); scene.remove(q); }
(window as unknown as { __derle: unknown }).__derle = { ms: out, errors };
