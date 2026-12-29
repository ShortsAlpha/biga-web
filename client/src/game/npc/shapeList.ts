import type { BufferGeometry } from 'three';
import { wardrobe } from '../models/body/crowd';
import { NPC_SHAPES, type NpcShape } from './cloth';
import { PIECES, shapeOf, type Piece } from './furniture';

/** All bodies and tables of the town, in the order in which they are of use: what is far off is simple and comes first. */
export type ShapeName = 'crowdFar' | 'crowdNear' | NpcShape | Piece;
export const SHAPES: readonly (readonly [ShapeName, () => BufferGeometry])[] = [
  ['crowdFar', () => wardrobe(0)],
  ['far', NPC_SHAPES.far], ['low', NPC_SHAPES.low],
  ...PIECES.map((k) => [k, () => shapeOf(k)] as const),
  ['mid', NPC_SHAPES.mid],
  ['crowdNear', () => wardrobe(1)],
  ['men', NPC_SHAPES.men], ['women', NPC_SHAPES.women],
];
