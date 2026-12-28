import * as THREE from 'three';
import type { Look } from '@shared/look';
import { personMesh, type OwnPaint } from '../models/human';
import { part } from '../../yukle';
import { Line } from './line';
import type { Sewn } from './sew';

/** Pixels of the picture, as SIZE in cloth.ts, which the page itself has no need of. */
const SIZE = 1024;

export interface Dressed { mesh: THREE.SkinnedMesh; bones: THREE.Bone[]; dispose(): void }

let worker: Worker | null | undefined;
let asked = 0;
const waiting = new Map<number, { code: Look; done: (s: Sewn | Promise<Sewn>) => void }>();
/** On the page, where a browser cannot do it aside. */
const here = async (code: Look): Promise<Sewn> => {
  performance.mark('terzi-sayfada');
  const { sew } = await part(() => import('./sew'));
  const { arrays, paint } = sew(code);
  return { arrays, colour: paint?.colour.canvas ?? null, normal: paint?.normal ?? null };
};
function tailor(): Worker | null {
  if (worker !== undefined) return worker;
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return (worker = null);
  worker = new Worker(new URL('./dress.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent<{ id: number; sewn?: Sewn; error?: string }>) => {
    const w = waiting.get(e.data.id);
    if (!w) return;
    waiting.delete(e.data.id);
    if (e.data.error) console.warn('Kıyafet dikilemedi', e.data.error);
    w.done(e.data.sewn ?? here(w.code));
  };
  // Without it the page does the work itself, a little less smoothly.
  worker.onerror = (e) => {
    console.warn('Terzi çalışmadı', e.message);
    worker = null;
    for (const w of waiting.values()) w.done(here(w.code));
    waiting.clear();
  };
  return worker;
}

function picture(s: Sewn): (OwnPaint & { dispose(): void }) | undefined {
  if (!s.colour || !s.normal) return undefined;
  const map = new THREE.Texture(s.colour);
  map.colorSpace = THREE.SRGBColorSpace;
  const normal = new THREE.DataTexture(s.normal as Uint8Array<ArrayBuffer>, SIZE, SIZE, THREE.RGBAFormat);
  for (const t of [map, normal]) {
    t.flipY = false;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 4;
    t.needsUpdate = true;
  }
  return {
    map, normal, size: SIZE,
    dispose() {
      map.dispose();
      normal.dispose();
      if ('close' in s.colour!) s.colour.close();
    },
  };
}

const line = new Line<Look, Sewn>(async (code) => {
  const w = tailor();
  return w ? new Promise<Sewn>((done) => { waiting.set(++asked, { code, done }); w.postMessage({ id: asked, code }); }) : here(code);
});

/** A player in everything his code says, drawn in one call. With an `owner`, null when he has asked for something newer before it was his turn. */
export async function dress(code: Look): Promise<Dressed>;
export async function dress(code: Look, owner: object): Promise<Dressed | null>;
export async function dress(code: Look, owner?: object): Promise<Dressed | null> {
  const sewn = await line.ask(code, owner);
  if (!sewn) return null;
  const own = picture(sewn);
  const p = personMesh(sewn.arrays, own);
  return {
    ...p,
    dispose() {
      p.mesh.geometry.dispose();
      (p.mesh.material as THREE.Material).dispose();
      p.mesh.skeleton.dispose();
      own?.dispose();
    },
  };
}
