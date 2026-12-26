// Doku dizisinin katmanları ve köşe verisindeki çizim kipleri. Sıra: yüzeyler, dükkân odaları (S_), odaların ön planı (F_).
const surfaces = [
  'WHITE', 'PLASTER', 'PLASTER_OLD', 'BRICK', 'ASHLAR', 'RUBBLE', 'WOOD', 'TILE', 'METAL', 'FLAT', 'LEAD', 'PANEL', 'MARBLE',
  'CURTAIN', 'WIN_PVC', 'WIN_PVC2', 'WIN_BROWN', 'WIN_ANTH', 'WIN_TALL', 'WIN_ARCH', 'DOOR',
  'SHUTTER', 'AWNING', 'PROPS', 'RAIL', 'GRILLE', 'PAPER', 'MEMBRANE', 'SIDING', 'KILIM', 'MOSAIC', 'PERF', 'FOLD', 'BLOCK', 'RAW', 'NEWS', 'NET', 'DECAL', 'DECAL2',
] as const;
const rooms = [
  'S_CLOTHES', 'S_CLOTHES2', 'S_SHOES', 'S_MARKET', 'S_MARKET2', 'S_JEWEL', 'S_PHARM', 'S_PHONE', 'S_APPL', 'S_FURN', 'S_CAFE', 'S_CAFE2',
  'S_FOOD', 'S_FOOD2', 'S_BARBER', 'S_OFFICE', 'S_ESTATE', 'S_HARD', 'S_GENERIC', 'S_EMPTY', 'S_WORK',
  'S_TEA', 'S_MEAT', 'S_FISH', 'S_GREENS', 'S_FABRIC', 'S_BOOKS', 'S_FLOWER', 'S_OPTIC', 'S_BAKERY',
] as const;
export type RoomName = (typeof rooms)[number];
export type LayerName = (typeof surfaces)[number] | RoomName;
export const ROOM_NAMES: readonly RoomName[] = rooms;
export const LAYER_NAMES: readonly LayerName[] = [...surfaces, ...rooms];
/** Kabartma dizisi yalnız yüzeyler için; F_ katmanı = S_ katmanı + ROOM_COUNT. */
export const SURFACE_COUNT = surfaces.length, ROOM_COUNT = rooms.length, LAYER_COUNT = SURFACE_COUNT + ROOM_COUNT * 2;
export const LAYER = Object.fromEntries(LAYER_NAMES.map((n, i) => [n, i])) as Record<LayerName, number>;

export const MODE = {
  TILE: 0,    // tekrarlı doku
  SUB: 1,     // 2x2 alt karelerden biri, tekrarsız
  FACADE: 2,  // tek dörtgende bütün pencereler
  SIGN: 3,    // düz renk, gece ışıklı (variant 1 = cam)
  SHOP: 4,    // camın ardında ışın izlenen oda
  SUBREP: 5,  // alt kare, u yönünde tekrarlı (korkuluk)
  CLOCK: 6,   // yedi parçalı dijital saat, oyun saatini gösterir
  DECAL: 7,   // saydam leke/yama; yalnız text ağına yazılır, lit = örtücülük
} as const;

/** Tekrarlı katmanların gerçek boyu (m). */
export const SIZE: Partial<Record<LayerName, number>> = {
  WHITE: 1, PLASTER: 3.2, PLASTER_OLD: 4.2, BRICK: 1.6, ASHLAR: 3, RUBBLE: 2.6, WOOD: 1.8, TILE: 2.2, METAL: 2, FLAT: 5, LEAD: 2.4,
  PANEL: 2.4, MARBLE: 2, CURTAIN: 4, SHUTTER: 2, AWNING: 1.6, MEMBRANE: 6, SIDING: 1, KILIM: 1.1, MOSAIC: 0.8, PERF: 1.6, BLOCK: 1.6, RAW: 2.6, NEWS: 1.6,
};
/** Kabartma gücü: açıklık farkından üretilen yükseklik ne kadar derin. */
export const RELIEF: Partial<Record<LayerName, number>> = {
  PLASTER: 1.6, PLASTER_OLD: 2.2, BRICK: 3, ASHLAR: 3, RUBBLE: 3.2, WOOD: 2.4, TILE: 3.4, METAL: 2.4, FLAT: 1.2, LEAD: 2, PANEL: 1.8, MARBLE: 0.5, CURTAIN: 0.6, SHUTTER: 2.6, SIDING: 2.6, KILIM: 0.8, MOSAIC: 2, PERF: 2.2,
  WIN_PVC: 1.6, WIN_PVC2: 1.6, WIN_BROWN: 1.6, WIN_ANTH: 1.6, WIN_TALL: 1.6, WIN_ARCH: 1.6, DOOR: 2, PROPS: 1.6, FOLD: 2, BLOCK: 3, RAW: 1.6, NEWS: 0.8, AWNING: 0.5, MEMBRANE: 0.6,
};
