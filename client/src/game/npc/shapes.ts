import * as THREE from 'three';
import { agBirak } from '../../telefon/bellek';
import { adim } from '../../telefon/kutu';
import { SHAPES, type ShapeName } from './shapeList';

/** Name, numbers and how many of them belong to a corner. */
export type Part = [name: string, array: Float32Array, size: number];
type Told = { name: ShapeName; parts: Part[]; error?: undefined } | { error: string };
export type Shapes = Record<ShapeName, THREE.BufferGeometry>;
/** Longest wait for the next one, ms: a worker that the browser has closed says nothing any more. */
const SILENCE = 25_000;

/**
 * Phones: the bodies of all people, made in a worker while somebody walks already; on the page they were a picture frozen for seconds.
 * The worker ends with the last one. What it did not bring the page makes itself, one at a time with a breath in between.
 */
export async function shapes(tick: () => Promise<void> | undefined): Promise<Shapes> {
  const made = await aside().catch((e: unknown) => (console.warn('Gövde işçisi çalışmadı', e), new Map<ShapeName, THREE.BufferGeometry>()));
  const left = SHAPES.filter(([name]) => !made.has(name));
  if (left.length) adim(`gövdeler sayfada: ${left.length}`);
  for (const [name, make] of left) {
    await new Promise((r) => setTimeout(r, 30));
    made.set(name, make());
    await tick();
  }
  // On the graphics card they are enough; the page keeps no copy.
  for (const g of made.values()) {
    agBirak(g);
    await tick();
  }
  return Object.fromEntries(made) as Shapes;
}

/** As many as the worker brings. */
function aside(): Promise<Map<ShapeName, THREE.BufferGeometry>> {
  return new Promise((done) => {
    const made = new Map<ShapeName, THREE.BufferGeometry>();
    let quiet = 0;
    const w = new Worker(new URL('./shapes.worker.ts', import.meta.url), { type: 'module', name: 'govde' });
    const end = () => {
      clearTimeout(quiet);
      w.terminate();
      done(made);
    };
    const wait = () => {
      clearTimeout(quiet);
      quiet = window.setTimeout(end, SILENCE);
    };
    w.onmessage = (e: MessageEvent<Told>) => {
      const m = e.data;
      if (m.error !== undefined) return console.warn('Gövdeler kurulamadı', m.error), end();
      const g = new THREE.BufferGeometry();
      for (const [name, array, size] of m.parts) g.setAttribute(name, new THREE.BufferAttribute(array, size));
      made.set(m.name, g);
      if (made.size === SHAPES.length) end();
      else wait();
    };
    w.onerror = end;
    wait();
    w.postMessage(0);
  });
}
