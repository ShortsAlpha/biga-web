import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmdirSync, statSync, writeFileSync } from 'node:fs';
import type { WorldData } from '@shared/world';
import { pack, unpack } from '../client/src/world/pack';
import { Border, heart, playArea } from '../client/src/game/border';
import { buildLines, type Line, type Lines } from '../client/src/game/lines';
import { flatten, unfold } from '../client/src/game/prepared';
import { buildTraffic, newPlan, trafficFor, type Loop } from '../client/src/game/traffic';

/** HARITA=<file>: another state of the map, for instance the one before (git show HEAD:client/public/world/world.json). */
export const MAP = process.env.HARITA ?? 'client/public/world/world.json';
const CACHE = 'node_modules/.cache/biga';
export const real = existsSync(MAP);
const json = real ? readFileSync(MAP, 'utf8') : '';
export const town = (real ? JSON.parse(json) : null) as WorldData;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The traffic of the real town as the build lays it out. It takes a minute, so it is kept until the code or the map changes. */
export async function laidOut(): Promise<{ loops: Loop[]; lines: Lines }> {
  const code = ['traffic', 'timetable', 'signals', 'lines', 'specs', 'friend', 'math', 'quarter', 'border'].map((n) => readFileSync(`client/src/game/${n}.ts`, 'utf8')).join() + readFileSync('client/src/world/kavsak.ts', 'utf8');
  const file = `${CACHE}/trafik-${createHash('md5').update(json).update(code).digest('hex')}.bin`;
  const lock = `${file}.kilit`;
  mkdirSync(CACHE, { recursive: true });
  // Test files run beside each other: one works, the others wait.
  for (;;) {
    if (existsSync(file)) break;
    try {
      mkdirSync(lock);
    } catch {
      if (Date.now() - statSync(lock, { throwIfNoEntry: false })?.mtimeMs! > 600_000) rmdirSync(lock);
      await sleep(500);
      continue;
    }
    try {
      const border = new Border(playArea(town));
      const allowed = (x: number, z: number) => border.contains(x, z, 3);
      const plan = newPlan(town);
      const lines = buildLines(town, allowed, [], plan);
      const loops = await buildTraffic(town, trafficFor(town), heart(town), allowed, () => undefined, plan);
      writeFileSync(`${file}.yeni`, pack({ loops: loops.map(flatten), own: lines.loops.map(flatten), lines: lines.lines }));
      renameSync(`${file}.yeni`, file);
    } finally {
      rmdirSync(lock);
    }
  }
  const b = readFileSync(file);
  const f = unpack<{ loops: Parameters<typeof unfold>[0][]; own: Parameters<typeof unfold>[0][]; lines: Line[] }>(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
  return { loops: f.loops.map(unfold), lines: { loops: f.own.map(unfold), lines: f.lines } };
}
