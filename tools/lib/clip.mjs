// polygon-clipping sarmalayıcısı; düz [x,z,...] halkalarla çalışır.
import pc from 'polygon-clipping';
import { area } from './geo.mjs';
const to = p => { const r = []; for (let i = 0; i < p.length; i += 2) r.push([p[i], p[i + 1]]); return [r]; };
const from = m => m.map(g => g.map(r => { const o = []; for (let i = 0; i < r.length - 1; i++) o.push(r[i][0], r[i][1]); return o; }));
export const areaOf = gs => gs.reduce((s, g) => s + g.reduce((a, r, i) => a + (i ? -1 : 1) * Math.abs(area(r)), 0), 0);
export const inter = (a, b) => { try { return from(pc.intersection(to(a), to(b))); } catch { return []; } };
export const minus = (a, ...bs) => { try { return from(pc.difference(to(a), ...bs.map(to))); } catch { return [[a]]; } };
export const interArea = (a, b) => areaOf(inter(a, b));
