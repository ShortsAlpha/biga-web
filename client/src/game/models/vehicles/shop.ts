import type { CarKind } from '../../specs';
import { buildCar, type CarModel } from '../carbody';
import { geometryOf } from '../shell';
import type { Level } from './body';
import type { Done, Job } from './build.worker';

/** Models are built in a worker, one after the other, and shared by all who ask. */
const made = new Map<string, Promise<CarModel>>();
const waiting = new Map<number, (m: CarModel) => void>();
let worker: Worker | null = null;
let count = 0;

export function order(kind: CarKind, level: Level): Promise<CarModel> {
  const key = kind + level;
  let p = made.get(key);
  if (p) return p;
  p = new Promise((done) => {
    try {
      worker ??= open();
    } catch {
      done(buildCar(kind, level));
      return;
    }
    waiting.set(++count, done);
    worker.postMessage({ n: count, kind, level } satisfies Job);
    worker.addEventListener('error', () => done(buildCar(kind, level)), { once: true });
  });
  made.set(key, p);
  return p;
}
/** Puts a finished model on the shelf: the test page brings its own. */
export const stock = (kind: CarKind, level: Level, m: CarModel): void => void made.set(kind + level, Promise.resolve(m));
function open(): Worker {
  const w = new Worker(new URL('./build.worker.ts', import.meta.url), { type: 'module', name: 'arac' });
  w.onmessage = (e: MessageEvent<Done>) => {
    const { n, parcel } = e.data;
    waiting.get(n)?.({ body: geometryOf(parcel.body), glass: parcel.glass && geometryOf(parcel.glass), wheels: parcel.wheels, signs: parcel.signs });
    waiting.delete(n);
    // It has a copy of three and of every model in it: gone when there is nothing left to do.
    if (!waiting.size) w.terminate(), (worker = null);
  };
  return w;
}
