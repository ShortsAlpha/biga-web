import type { CarKind } from '../../specs';
import { buildCar, type CarModel } from '../carbody';
import { geometryOf } from '../shell';
import type { Level } from './body';
import type { Done, Job } from './build.worker';

/**
 * Models are built in a worker when somebody first needs them, one after the other, and shared by all who ask. What stands
 * closest goes first, simple before good, so that nothing nearby stays crude because of a model for further away.
 */
const made = new Map<string, Promise<CarModel>>();
interface Wish extends Job { done: (m: CarModel) => void; near: number; at: number }
const wishes = new Map<string, Wish>();
let busy: Wish | null = null;
let worker: Worker | null = null;
let idle = 0;
let count = 0;
/** An idle worker holds a copy of three and of every model in it. */
const IDLE_MS = 20_000;

/** `near`: metres to the vehicle that needs it. */
export function order(kind: CarKind, level: Level, near = 1000): Promise<CarModel> {
  const key = kind + level;
  let p = made.get(key);
  if (!p) {
    made.set(key, (p = new Promise((done) => wishes.set(key, { n: ++count, kind, level, done, near, at: performance.now() }))));
    next();
  }
  return p;
}
/** Told every frame while a model is missing: the closest one of the last moment counts. */
export function hurry(kind: CarKind, level: Level, near: number): void {
  const w = wishes.get(kind + level);
  if (!w) return;
  const now = performance.now();
  w.near = now - w.at < 40 ? Math.min(w.near, near) : near;
  w.at = now;
}
/** Metres that one level more is worth. */
const STEP_M = 8;
/** Puts a finished model on the shelf: the test page brings its own. */
export const stock = (kind: CarKind, level: Level, m: CarModel): void => void made.set(kind + level, Promise.resolve(m));

function next(): void {
  if (busy) return;
  if (!wishes.size) {
    idle = window.setTimeout(() => (worker?.terminate(), (worker = null)), IDLE_MS);
    return;
  }
  clearTimeout(idle);
  const rank = (w: Wish) => w.near + w.level * STEP_M;
  const w = (busy = [...wishes.values()].reduce((a, b) => (rank(b) < rank(a) ? b : a)));
  wishes.delete(w.kind + w.level);
  try {
    worker ??= open();
    worker.postMessage({ n: w.n, kind: w.kind, level: w.level } satisfies Job);
  } catch {
    here(w);
  }
}
/** Without a worker: on the spot. */
function here(w: Wish): void {
  busy = null;
  w.done(buildCar(w.kind, w.level));
  next();
}
function open(): Worker {
  const w = new Worker(new URL('./build.worker.ts', import.meta.url), { type: 'module', name: 'arac' });
  w.onmessage = (e: MessageEvent<Done>) => {
    const { n, parcel } = e.data;
    if (busy?.n !== n) return;
    busy.done({ body: geometryOf(parcel.body), glass: parcel.glass && geometryOf(parcel.glass), wheels: parcel.wheels, signs: parcel.signs });
    busy = null;
    next();
  };
  w.onerror = () => {
    w.terminate();
    worker = null;
    if (busy) here(busy);
  };
  return w;
}
