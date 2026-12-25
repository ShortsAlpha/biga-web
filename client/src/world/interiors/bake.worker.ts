import { bake, type BakeInput } from './bake';
addEventListener('message', (e: MessageEvent<{ id: number; q: BakeInput }>) => { const out = bake(e.data.q); postMessage({ id: e.data.id, out }, { transfer: out.map((v) => v.buffer) }); });
