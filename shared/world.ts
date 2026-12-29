// Dünya dosyalarının tipleri. Bağlayıcı tanım: docs/sozlesme.md, "Dünya dosyaları".
// Birim metre; x doğu +, z güney +. Üreten: tools/build.mjs

export interface WorldData {
  meta: { bounds: { minX: number; maxX: number; minZ: number; maxZ: number }; play: number[]; generated: string; attribution: string[] }; // play: oynanabilir alan çokgeni x,z,...
  terrain: { file: string; cols: number; rows: number; cell: number; minX: number; minZ: number }; // Int16LE, santimetre, satırlar z artan
  sat: { file: string; minX: number; minZ: number; maxX: number; maxZ: number; res: 'low' | 'high' }[];
  buildings: Building[];
  roads: Road[];
  areas: Area[];
  water: { p: number[]; w: number; name?: string; profile?: 'natural' | 'earth' | 'canal' | 'walled' | 'reed' }[]; // çizgi, w = su genişliği; profile = kıyı kesiti
  trees: number[];           // x,z,x,z,...
  places: Place[];
  graph: { nodes: number[]; edges: Edge[] };   // yalnız araç yolu; nodes = x,z,...
  spawns: { x: number; z: number; yaw: number; label: string }[];
}
export type Zone = 'carsi' | 'merkez' | 'dis';
export interface Building {
  id: string;
  p: number[];               // dış halka x,z,...; 0,1 m; saat yönünün tersi (üstten bakışta); kapanış noktası yok
  holes?: number[][];
  f: number;                 // kat sayısı
  h: number;                 // saçak yüksekliği, m
  kind: 'apt' | 'house' | 'shop' | 'mosque' | 'school' | 'public' | 'industrial' | 'shed';
  roof: 'hip' | 'flat' | 'dome' | 'metal';
  rc: string; wc: string;    // çatı ve duvar rengi, #rrggbb; rc uydu görüntüsünden
  zone: Zone;
  name?: string;
  front: number[];           // sokağa bakan kenar indeksleri, en işlek önce
  shops?: { edge: number; t0: number; t1: number; place: number }[]; // t kenar boyunca 0..1; place = -1 adsız dükkân, -2 dükkân değil ev (zemin katı pencere ve kapı)
  homes?: number[];          // dükkân bölmesi olmayan ama zemininin ev olduğu bilinen kenarlar; cephe çizici oraya dükkân koymaz
  upper?: { edge: number; t0: number; t1: number; floor: number; name: string }[]; // üst kat tabelaları; floor 1 = zeminin üstü
  open?: boolean;            // altından geçilen sundurma (benzinlik); çarpışmaya girmez
  look?: string;             // duvar: plaster | siding | mosaic | kilim | panel | glass | stone | brick | timber
}
export interface Place { name: string; cat: string; x: number; z: number; brand?: string; conf: number; sign?: { bg: string; fg: string } }
export interface Road {
  id: string; p: number[]; w: number; cls: string; name?: string;
  oneway: 0 | 1 | -1; lanes: number; sidewalk: number;   // kaldırım genişliği, 0 = yok
  side?: 1 | -1;      // kaldırım yalnız bir yanda: 1 = p yönünde sağ
  surface: 'asphalt' | 'paving' | 'dirt'; bridge?: boolean; car: boolean;
  round?: boolean;           // göbekli kavşağın çevresinde dönen tek yönlü yol
  median?: number;           // ortadaki refüjün genişliği, m; w bunu içerir, şeritler refüjün iki yanındadır
}
export interface Edge { a: number; b: number; road: number; p: number[]; len: number; speed: number; oneway: 0 | 1 | -1 }
export interface Area { kind: 'park' | 'grass' | 'plaza' | 'parking' | 'pitch' | 'cemetery' | 'industrial' | 'forest' | 'farmland'; p: number[]; name?: string }
