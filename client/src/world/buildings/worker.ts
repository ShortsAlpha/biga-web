// Bina ağı ve doku üretimi ana iş parçacığının dışında yapılır.
import { Builder, type BuilderInit, type Kati } from './builder';
import type { WorldData } from '@shared/world';
import { take } from '../../yukle';
import { buffersOf, newOut, splitFaces, type RawGeo } from './geo';
import { CELL, keyOf, open, read } from './hazir';
import { LAYER_COUNT, SURFACE_COUNT } from './layers';
import { paintLayer, reliefLayer } from './textures';

export type Req =
  | ({ t: 'init'; thin?: boolean } & BuilderInit)
  | { t: 'hazir'; file: string; world: string; /** Telefon: yüzler baktığı yöne göre öbeklenir. */ thin?: boolean }
  | { t: 'tex'; size: number; from: number; step: number }
  | { t: 'far'; id: number; list: number[] }
  | { t: 'cell'; id: number; list: number[]; lod: number };
export type Res =
  | { t: 'tex'; i: number; data: Uint8Array; relief: Uint8Array | null }
  | { t: 'ready'; colliders: Kati[]; walls: Int16Array | null }
  | { t: 'yok' } // hazır dosya kullanılamıyor
  | { t: 'geo'; id: number; solid: RawGeo; cut: RawGeo | null; text: RawGeo | null };

const post = (m: Res, tr: Transferable[]) => (self as unknown as { postMessage(m: Res, t: Transferable[]): void }).postMessage(m, tr);
let b: Builder | null = null;
/** Hazırlığı dosyadan okur; ana iş parçacığını ve zemini beklemez. */
async function prepared(file: string, world: string): Promise<Builder | null> {
  try {
    const [bin, json] = await Promise.all([take(file).then(async (r) => (r.ok && r.body && !/html/.test(r.headers.get('content-type') ?? '') ? read(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : null)), take(world).then((r) => r.text())]);
    if (!bin || bin.key !== keyOf(json)) return null; const data = JSON.parse(json) as WorldData, ready = open(bin, data); if (ready.prep.length !== data.buildings.length) return null;
    return new Builder({ buildings: data.buildings, places: data.places, roads: [], areas: [], ground: new Float32Array(0), hm: ready.hm, photos: {}, cell: CELL }, ready);
  } catch (e) { console.warn('Hazır bina dosyası okunamadı, tarayıcıda hesaplanıyor', e); return null; }
}
self.onmessage = (ev: MessageEvent<Req>) => {
  const m = ev.data; if ((m.t === 'hazir' || m.t === 'init') && m.thin) splitFaces(true);
  if (m.t === 'tex') { for (let i = m.from; i < LAYER_COUNT; i += m.step) { const d = paintLayer(i, m.size), n = i < SURFACE_COUNT ? reliefLayer(i, m.size, d) : null; post({ t: 'tex', i, data: d, relief: n }, n ? [d.buffer, n.buffer] : [d.buffer]); } return; }
  if (m.t === 'hazir') { void prepared(m.file, m.world).then((q) => { b = q; post(q ? { t: 'ready', colliders: q.colliders(), walls: q.walls } : { t: 'yok' }, []); }); return; }
  if (m.t === 'init') { b = new Builder(m); post({ t: 'ready', colliders: b.colliders(), walls: null }, []); return; }
  if (!b) return;
  const o = newOut(), far = m.t === 'far', rows = far ? b.far(o, m.list) : b.near(o, m.list, m.lod);
  const solid = o.solid.raw(), cut = !far && o.cut.ni ? o.cut.raw() : null, text = !far && o.text.ni ? o.text.raw() : null; solid.rows = new Float32Array(rows);
  post({ t: 'geo', id: m.id, solid, cut, text }, [solid, cut, text].flatMap((g) => (g ? buffersOf(g) : [])));
};
