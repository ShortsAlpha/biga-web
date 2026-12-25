import * as THREE from 'three';
import { litInside } from '../world/interiors/light';
import { Avatar } from './avatar';
import { CrowdMesh } from './crowdMesh';
import { NpcMesh } from './npc/body';

/**
 * One figure of every sort: player, passer-by, person with a place. Never seen. They let the shaders of all people be
 * translated while the town is loading, and keep those of the players, which would go with the last figure.
 */
export function actors(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prova';
  group.visible = false;
  const dot = () => {
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * size), size));
    return g;
  };
  const player = new Avatar('Biga', '#1f6fd6');
  litInside(player.material);
  const bones = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType);
  for (const m of [new CrowdMesh(1, false, dot()).mesh, new NpcMesh(1, dot(), bones).mesh]) {
    m.castShadow = true;
    m.visible = false;
    group.add(m);
  }
  group.add(player.group);
  return group;
}
