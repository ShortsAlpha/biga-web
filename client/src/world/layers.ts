/** What a ground triangle is made of; the ground shader switches on it. */
export const L = { terrain: 0, asphalt: 1, paving: 2, sidewalk: 3, kerb: 4, parking: 5, dirt: 6, stone: 7, paint: 8, path: 9, square: 10, grass: 11, concrete: 12, gutter: 13, rubber: 14, shoulder: 15, apron: 16, meydan: 17 } as const;
/** `lay` = layer, two values per layer (sidewalk: 1/32 m from kerb and from the far edge; terrain: 0, urban), çarşı flag. `run` = metres along the street. */
export interface MeshData { pos: Float32Array; nrm: Int8Array; lay: Uint8Array; run: Float32Array; idx: Uint32Array }
