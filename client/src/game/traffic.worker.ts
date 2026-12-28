import type { WorldData } from '@shared/world';
import { Border, heart, playArea } from './border';
import { buildLines } from './lines';
import { readTraffic } from './prepared';
import { buildTraffic, newPlan, trafficFor } from './traffic';

/** Lays out all loops away from the main thread, while the town itself is still being built there. */
export interface TrafficJob { /** The finished traffic (prepared.ts), to be unpacked here. */ file?: string; url?: string; data?: WorldData; /** Posts at the stops of the minibuses; asks for their lines, once the first answer is there. */ signs?: { x: number; z: number }[] }
let town: { data: WorldData; allowed: (x: number, z: number) => boolean } | null = null;

self.onmessage = async (e: MessageEvent<TrafficJob>) => {
  try {
    if (e.data.file) {
      const ready = await readTraffic(e.data.file);
      self.postMessage({ ready }, { transfer: ready ? [...new Set([...ready.loops, ...ready.lines.loops].flatMap((l) => [l.t.buffer, l.x.buffer, l.z.buffer, l.v.buffer]))] as ArrayBuffer[] : [] });
      return;
    }
    if (e.data.signs) {
      self.postMessage(buildLines(town!.data, town!.allowed, e.data.signs));
      return;
    }
    const data = e.data.data ?? ((await (await fetch(e.data.url!)).json()) as WorldData);
    const border = new Border(playArea(data));
    town = { data, allowed: (x, z) => border.contains(x, z, 3) };
    // The published game brings all of it along (prepared.ts). While developing there are fewer cars, which takes a quarter of the time;
    // they keep clear of the lines as those are without the posts at the stops, which are not known yet.
    const plan = newPlan(data);
    buildLines(data, town.allowed, [], plan);
    const loops = await buildTraffic(data, Math.min(60, trafficFor(data)), heart(data), town.allowed, () => undefined, plan);
    self.postMessage({ loops });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
