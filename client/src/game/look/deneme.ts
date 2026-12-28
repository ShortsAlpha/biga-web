import { JOBS, READY, TABS, createLookPreview, randomLook, write, type Kare, type Look } from './index';
import * as THREE from 'three';
import { CrowdMesh } from '../crowdMesh';
import { random } from '../math';
import { randomLook as passerBy } from '../models/human';
import { PART, buildMeshes } from '../npc/body';
import { child, man, oldMan, pupil, student, woman, worker } from '../npc/looks';
import type { Clip } from '../npc/poses';
import { SHOW } from './sahne';

/** Sheets of looks for inspection: /src/game/look/deneme.html, then __look.sheet(...) from shots.mjs. */
const list = document.querySelector<HTMLDivElement>('#liste')!;
const p = createLookPreview(document.querySelector<HTMLCanvasElement>('#canli')!);
p.show(READY[0]!.look);
type Item = [name: string, look: Look];
const SETS: Record<string, () => Item[]> = {
  hazir: () => READY.map((r) => [`${r.ad}, ${r.tarif}`, r.look]),
  is: () => JOBS.map((j, i) => [j.ad, j.giy(READY[[4, 9, 6, 7, 0, 6, 9, 10][i]!]!.look)]),
  ortuler: () => [3, 8].flatMap((i): Item[] => [16, 9, 17].map((c) => [`${READY[i]!.ad} ${c}`, write(READY[i]!.look, 'sapkaRenk', c)])),
  rastgele: () => Array.from({ length: 24 }, (_, i) => [String(i), randomLook(random(i * 31 + 5))]),
};
/** Every choice of one field on a man or a woman. */
for (const t of TABS) for (const f of t.fields) for (const [g, base] of [['e', 0], ['k', 5]] as const) SETS[`${f.key}-${g}`] = () => f.options.map((o) => [o.ad, write(READY[base]!.look, f.key, o.v)]);
/** People drawn many at a time, with their own shaders: townspeople near, middle and far, then passers-by. */
async function people(what: string): Promise<void> {
  const canvas = document.createElement('canvas');
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(1320, 880, false);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xfff0dc, 3);
  sun.position.set(-2, 3, -4);
  scene.add(sun, new THREE.HemisphereLight(0xeaf2f6, 0x6f6458, 1.4));
  const camera = new THREE.PerspectiveCamera(20, 1.5, 0.1, 60);
  camera.position.set(0, 1.9, -11.5);
  camera.lookAt(0, 0.95, 0);
  const m = buildMeshes();
  const crowd = new CrowdMesh(8, true);
  const rnd = random(5);
  for (const [mesh, row] of [[m.women, 0], [m.mid, 1], [m.low, 2]] as const) {
    mesh.begin();
    for (let i = 0; i < 4; i++) {
      const s = i === 3 && row ? oldMan(rnd) : woman(rnd, i > 0);
      if (s.kadin) (s.body.style = i % 2 ? 4 : 2), (s.body.mask &= ~PART.gozluk);
      mesh.add((i - 1.5) * 0.5 + [0, -2.2, 2.2][row]!, 0, 0, 0.25, s.body, 'dur', 0.2, 0, 0);
    }
    mesh.end();
    scene.add(mesh.mesh);
  }
  if (what === 'sivil') {
    // Situations of the street, each near and as seen from some metres off.
    for (const q of [m.women, m.mid, m.low, m.men]) q.begin();
    SHOW(rnd, { child, man, oldMan, pupil, student, woman, worker }).forEach((s, i) => {
      const [x, z] = [((i % 9) - 4) * 0.66 * (i < 9 ? 1 : 1.12), i < 9 ? 0 : 2.4];
      (i < 9 ? (s.who.kadin ? m.women : m.men) : m.mid).add(-x, 0, z, s.yaw ?? 0.35, s.who.body, s.clip as Clip, s.at ?? 0.2, 0, 0);
    });
    for (const q of [m.women, m.mid, m.low, m.men]) q.end();
    scene.add(m.men.mesh);
    camera.position.set(0, 2.1, -9.5);
    camera.fov = 26;
    camera.updateProjectionMatrix();
    camera.lookAt(0, 1.0, 0.8);
  }
  crowd.begin();
  for (let i = 0, n = 0; n < (what === 'sivil' ? 0 : 6) && i < 900; i++) {
    const l = passerBy(random(i));
    if (l.style !== [2, 4, 0, 2, 1, 3][n]) continue;
    crowd.add((n++ - 2.5) * 0.72, 0, -3.4, 0.25, l, 'yuru', 0.1);
  }
  crowd.end();
  scene.add(crowd.mesh);
  if (what !== 'sivil') camera.position.y = 2.6;
  r.render(scene, camera);
  const f = document.createElement('figure');
  const img = new Image(1320, 880);
  img.src = canvas.toDataURL();
  await img.decode();
  f.append(img);
  list.style.gridTemplateColumns = '1320px';
  list.replaceChildren(f);
  r.dispose();
}
const hook = {
  sets: Object.keys(SETS),
  async sheet(set: string, kare: Kare, columns: number, width: number, height: number): Promise<number> {
    if (set === 'halk' || set === 'sivil') return people(set).then(() => 0);
    list.style.gridTemplateColumns = `repeat(${columns}, ${width}px)`;
    const made: HTMLElement[] = [];
    const t = performance.now();
    for (const [name, look] of SETS[set]!()) {
      const f = document.createElement('figure');
      const img = new Image(width, height);
      img.src = await p.picture(look, kare, width, height);
      await img.decode();
      const c = document.createElement('figcaption');
      c.textContent = name;
      f.append(img, c);
      made.push(f);
    }
    list.replaceChildren(...made);
    return (performance.now() - t) / made.length;
  },
  preview: p,
};
declare global { interface Window { __look: typeof hook } }
window.__look = hook;
