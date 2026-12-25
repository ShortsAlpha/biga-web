import * as THREE from 'three';
import type { WorldData } from '@shared/world';
import { createBuildings } from '../../buildings/index';
import { Collision } from '../../collision';
import { Sky } from '../../sky';
import { Surface } from '../../surface';
import type { Quality } from '../../types';
import { createInteriors } from '..';

/** Small stand-in for createWorld around the shops: true ground, collision, sky and houses, nothing else. Joined to the interiors the way zemin.md asks for. */
export async function miniWorld(o: { scene: THREE.Scene; renderer: THREE.WebGLRenderer; quality: Quality; onProgress(p: number): void }) {
  const mark = (t: string) => console.warn(`süre ${t}: ${Math.round(performance.now())}`); const { scene, renderer, quality } = o, data = (await (await fetch('/world/world.json')).json()) as WorldData, raw = new Int16Array(await (await fetch('/world/terrain.bin')).arrayBuffer()); mark('veri');
  const surface = new Surface(data, raw), heightAt = (x: number, z: number) => surface.groundAt(x, z, surface.h(x, z) + 0.4), solid = new Collision(surface), sky = new Sky(scene, renderer); sky.setQuality(quality); scene.add(sky.group); renderer.shadowMap.enabled = true; mark('yüzey, gök');
  const rooms = await createInteriors({ data, renderer, quality, heightAt }); scene.add(rooms.group); for (const s of rooms.solids) if (s.walk) solid.poly(s.p, s.y0, s.y1); mark('dükkân');
  for (const b of data.buildings) { if (rooms.open.has(b.id)) continue; const y = heightAt(b.p[0]!, b.p[1]!); solid.poly(b.p, y - 4, y + b.h + 0.6); }
  const g = new THREE.PlaneGeometry(130, 130, 260, 260).rotateX(-Math.PI / 2).translate(-25, 0, 56), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i))); g.computeVertexNormals(); const c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d')!; q.fillStyle = '#8f8a80'; q.fillRect(0, 0, 64, 64); q.strokeStyle = '#6f6b63'; q.strokeRect(0, 0, 64, 32); q.strokeRect(-32, 32, 64, 32); const map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(430, 430); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.9 })); ground.receiveShadow = true; scene.add(ground); mark('zemin');
  if (new URLSearchParams(location.search).has('sade')) { // plain boxes: opens at once, for pictures from inside
    const m = new THREE.MeshStandardMaterial({ color: 0xb8a98e, roughness: 0.9 }); for (const b of data.buildings) { if (rooms.open.has(b.id) || Math.hypot(b.p[0]! + 25, b.p[1]! - 56) > 70) continue; const s = new THREE.Shape(); for (let i = 0; i < b.p.length; i += 2) s[i ? 'lineTo' : 'moveTo'](b.p[i]!, -b.p[i + 1]!); const g = new THREE.ExtrudeGeometry(s, { depth: b.h + 3, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, heightAt(b.p[0]!, b.p[1]!) - 3, 0), q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; scene.add(q); }
  }
  const houses = new URLSearchParams(location.search).has('sade') ? { group: new THREE.Group(), update() {} } : await createBuildings({ data, renderer, quality, heightAt, onProgress: (v) => o.onProgress(0.4 + v * 0.6) }); scene.add(houses.group); mark('binalar');
  return {
    rooms, seats: rooms.seats, indoors: (x: number, z: number) => rooms.inside(x, z) !== null, night: () => sky.night, settled: () => true, data,
    groundAt: (x: number, z: number, y?: number) => rooms.floorAt(x, z, y) ?? surface.groundAt(x, z, y), collide: (x: number, z: number, r: number, y: number) => solid.collide(x, z, r, y), clearance: (a: THREE.Vector3, b: THREE.Vector3) => Math.min(solid.clearance(a, b), rooms.clearance(a, b)),
    update(dt: number, camera: THREE.Camera, hour: number) { camera.updateMatrixWorld(); sky.update(camera, hour); houses.update(dt, camera, sky.night); rooms.update(dt, camera, sky.night, hour); },
  };
}
