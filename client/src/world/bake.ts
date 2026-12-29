import type { WorldData } from '@shared/world';
import { buildLayout, type Layout } from './layout';
import { ChunkBuilder } from './chunk';
import { polyDist } from './geo';
import { dataKey, pack, squeeze, thaw } from './pack';
import { buildChannels, buildDeck, type Pier, type Structure, type Wall } from './structures';
import { CELL, CHUNK, Surface, type Deck } from './surface';

/** Everything about the ground that needs seconds to work out and is the same for every player: shape of the land, bridges, river, placement. */
export interface Baked { /** From the phones' file: `frame.parts` are names only (yer.ts). */ apart?: boolean; key: string; src: number; /** Mark in the names of the tile files that belong to this file. */ tiles?: string; /** How the heights are written: 2 = pack.ts `smoothOut`. */ form?: number; grid: { a: Int16Array; cols: number; rows: number; minX: number; minZ: number }; decks: Deck[]; flats: Float32Array; ramps: Float32Array; layout: Layout; frame: { parts: Structure[]; walls: Wall[]; piers: Pier[] } }

export function structures(s: Surface): Baked['frame'] { const c = buildChannels(s), d = s.decks.map((q) => buildDeck(s, q)); return { parts: [...c.parts, ...d.map((q) => q.part)], walls: [...c.walls, ...d.flatMap((q) => q.walls)], piers: d.flatMap((q) => q.piers) }; }

/** Corners of the tiles that are worth keeping ready: everything within 400 m of the play area. */
export function tileList(json: string, s: Surface): [number, number][] {
  const d = JSON.parse(json) as WorldData & { meta: { play?: number[] } }, g = s.grid, o: [number, number][] = [], play = d.meta.play; for (let z = g.minZ; z < g.minZ + (g.rows - 1) * CELL - 1; z += CHUNK) for (let x = g.minX; x < g.minX + (g.cols - 1) * CELL - 1; x += CHUNK) if (!play || polyDist(x + CHUNK / 2, z + CHUNK / 2, play) < 400) o.push([x, z]); return o;
}
export const surfaceOf = (json: string, b: { grid: Baked['grid']; decks: Deck[]; flats: Float32Array; ramps: Float32Array }) => new Surface(JSON.parse(json) as WorldData, thaw(b as Baked));
export const tileMaker = (s: Surface) => { const b = new ChunkBuilder(s); return (x: number, z: number) => { const m = b.build(x, z); return pack({ ground: squeeze(m.ground), paint: squeeze(m.paint) }); }; };
export { unpack } from './pack';
export const FORM = 2;
export const write = (b: Baked): Uint8Array => pack({ ...b, form: FORM }, new Map([[b.grid.a, b.grid.cols]]));

export function bake(json: string, raw: Int16Array, src: number, tiles: string): Uint8Array {
  const first = new Surface(JSON.parse(json) as WorldData, raw), grid = { ...first.grid, a: Int16Array.from(first.grid.a, (v) => Math.round(v * 100)) };
  const s = new Surface(JSON.parse(json) as WorldData, thaw({ grid, decks: first.decks, flats: first.flats, ramps: first.ramps } as Baked)); return write({ key: dataKey(json, raw.length), src, tiles, grid, decks: first.decks, flats: first.flats, ramps: first.ramps, layout: buildLayout(s), frame: structures(s) } satisfies Baked);
}
