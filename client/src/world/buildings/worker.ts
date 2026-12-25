// Bina ağı ve doku üretimi ana iş parçacığının dışında yapılır.
import { Builder, type BuilderInit } from './builder';
import { buffersOf, newOut, type RawGeo } from './geo';
import { LAYER_COUNT, SURFACE_COUNT } from './layers';
import { paintLayer, reliefLayer } from './textures';

export type Req =
  | ({ t: 'init' } & BuilderInit)
  | { t: 'tex'; size: number; from: number; step: number }
  | { t: 'far'; id: number; list: number[] }
  | { t: 'cell'; id: number; list: number[]; lod: number };
export type Res =
  | { t: 'tex'; i: number; data: Uint8Array; relief: Uint8Array | null }
  | { t: 'ready'; colliders: number[][] }
  | { t: 'geo'; id: number; solid: RawGeo; cut: RawGeo | null; text: RawGeo | null };

const post = (m: Res, tr: Transferable[]) => (self as unknown as { postMessage(m: Res, t: Transferable[]): void }).postMessage(m, tr);
let b: Builder | null = null;
self.onmessage = (ev: MessageEvent<Req>) => {
  const m = ev.data;
  if (m.t === 'tex') { for (let i = m.from; i < LAYER_COUNT; i += m.step) { const d = paintLayer(i, m.size), n = i < SURFACE_COUNT ? reliefLayer(i, m.size, d) : null; post({ t: 'tex', i, data: d, relief: n }, n ? [d.buffer, n.buffer] : [d.buffer]); } return; }
  if (m.t === 'init') { b = new Builder(m); post({ t: 'ready', colliders: b.colliders() }, []); return; }
  if (!b) return;
  const o = newOut(), far = m.t === 'far', cells = far ? b.far(o, m.list) : undefined; if (!far) b.near(o, m.list, m.lod);
  const solid = o.solid.raw(), cut = !far && o.cut.ni ? o.cut.raw() : null, text = !far && o.text.ni ? o.text.raw() : null; if (cells) solid.aCell = cells;
  post({ t: 'geo', id: m.id, solid, cut, text }, [solid, cut, text].flatMap((g) => (g ? buffersOf(g) : [])));
};
