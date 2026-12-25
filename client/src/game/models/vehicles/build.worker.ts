import type * as THREE from 'three';
import type { CarKind } from '../../specs';
import { buildCar } from '../carbody';
import type { Arrays } from '../shell';
import type { Level } from './body';
import type { Parcel } from './model';

export interface Job { n: number; kind: CarKind; level: Level }
export interface Done { n: number; parcel: Parcel }

const arrays = (g: THREE.BufferGeometry): Arrays => ({
  ...(Object.fromEntries(['position', 'normal', 'aCol', 'aStuff', 'aMove'].map((k) => [k, g.getAttribute(k).array])) as unknown as Omit<Arrays, 'index'>),
  index: g.index!.array as Uint32Array,
});
addEventListener('message', (e: MessageEvent<Job>) => {
  const { n, kind, level } = e.data;
  const m = buildCar(kind, level);
  const parcel: Parcel = { body: arrays(m.body), glass: m.glass ? arrays(m.glass) : null, wheels: m.wheels, signs: m.signs };
  const buffers = [parcel.body, parcel.glass].flatMap((a) => (a ? Object.values(a).map((x: ArrayBufferView) => x.buffer) : []));
  (postMessage as (m: Done, t: Transferable[]) => void)({ n, parcel }, [...new Set(buffers)] as ArrayBuffer[]);
});
