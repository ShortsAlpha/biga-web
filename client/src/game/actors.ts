import * as THREE from 'three';
import { makeFace } from '../world/interiors/face';
import { MORPHS } from '../world/interiors/head';
import { litInside } from '../world/interiors/light';
import { Avatar } from './avatar';
import { CrowdMesh } from './crowdMesh';
import { AnimalMesh, dot as speck } from './hayvan/cizim';
import { NpcMesh } from './npc/body';
import { TEL } from '../telefon/butce';

/**
 * One figure of every sort: player, passer-by, person with a place, animal, and a head as the two in the shop have it, which
 * comes from a worker after loading. `soft`: with the soft hair of the better qualities. Never seen. They let the shaders of all people be
 * translated while the town is loading, and keep those of the players, which would go with the last figure.
 */
export function actors(soft = true): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prova';
  group.visible = false;
  const dot = () => {
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * size), size));
    return g;
  };
  // Only the shader counts here; the full body takes a phone seconds.
  const player = new Avatar('Biga', '#1f6fd6', false, undefined, undefined, TEL.on ? 0 : 2);
  litInside(player.material);
  const bones = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType);
  for (const m of [new CrowdMesh(1, false, dot()).mesh, new NpcMesh(1, dot(), bones).mesh, new AnimalMesh('kedi', speck(), 1, bones).mesh]) {
    m.castShadow = true;
    m.visible = false;
    group.add(m);
  }
  group.add(player.group);
  const none = () => ({ pos: new Float32Array(9), nor: new Float32Array(9), uv: new Float32Array(6), idx: new Uint32Array([0, 1, 2]) });
  const head = () => ({ ...none(), morphs: MORPHS.map(() => ({ pos: new Float32Array(9), nor: new Float32Array(9) })), hair: none() });
  const face = makeFace({ near: head(), far: head(), sheet: new Uint8Array(4), size: 1, strands: new Uint8Array(512 * 512 * 4) }, 1);
  face.soft(soft);
  for (const m of [face.near, face.far]) {
    m.visible = false;
    m.userData.mayCast = true;
    m.children[0]!.userData.mayCast = true;
    group.add(m);
  }
  return group;
}
