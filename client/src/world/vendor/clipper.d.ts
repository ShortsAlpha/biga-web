export interface IntPoint { X: number; Y: number }
export type Path = IntPoint[];
export type Paths = Path[];
interface Clipper { AddPaths(p: Paths, type: number, closed: boolean): boolean; Execute(op: number, out: Paths | PolyTree, subj: number, clip: number): boolean }
interface PolyNode { Contour(): Path; Childs(): PolyNode[]; IsHole(): boolean }
type PolyTree = PolyNode;
interface Offset { AddPaths(p: Paths, join: number, end: number): void; AddPath(p: Path, join: number, end: number): void; Execute(out: Paths, delta: number): void }
declare const ClipperLib: {
  Clipper: { new (init?: number): Clipper; Area(p: Path): number; CleanPolygons(p: Paths, d: number): Paths };
  ClipperOffset: new (miter?: number, arc?: number) => Offset;
  PolyTree: new () => PolyTree;
  ClipType: { ctIntersection: number; ctUnion: number; ctDifference: number };
  PolyType: { ptSubject: number; ptClip: number };
  PolyFillType: { pftEvenOdd: number; pftNonZero: number };
  JoinType: { jtRound: number; jtMiter: number; jtSquare: number };
  EndType: { etOpenRound: number; etOpenButt: number; etClosedPolygon: number };
};
export default ClipperLib;
