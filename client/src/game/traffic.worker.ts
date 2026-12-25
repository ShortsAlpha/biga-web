import type { WorldData } from '@shared/world';
import { Border, heart, playArea } from './border';
import { buildLines } from './lines';
import { buildTraffic, trafficFor } from './traffic';

/** Lays out all loops away from the main thread, while the town itself is still being built there. */
export interface TrafficJob { url?: string; data?: WorldData; /** Posts at the stops of the minibuses; asks for their lines, once the first answer is there. */ signs?: { x: number; z: number }[] }
let town: { data: WorldData; allowed: (x: number, z: number) => boolean } | null = null;

self.onmessage = async (e: MessageEvent<TrafficJob>) => {
  try {
    if (e.data.signs) {
      self.postMessage(buildLines(town!.data, town!.allowed, e.data.signs));
      return;
    }
    const data = e.data.data ?? ((await (await fetch(e.data.url!)).json()) as WorldData);
    const border = new Border(playArea(data));
    town = { data, allowed: (x, z) => border.contains(x, z, 3) };
    const loops = await buildTraffic(data, trafficFor(data), heart(data), town.allowed, () => undefined);
    self.postMessage({ loops });
    // While the town is still loading: the ways from stop to stop, which is what takes long.
    buildLines(data, town.allowed);
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
