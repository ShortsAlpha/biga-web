import { board, onWall } from './front';
import * as F from './furniture';
import { mat, type Kit } from './kit';
import { sideOf } from './solids';
import type { Room, Seat } from './types';

/**
 * The shops one can walk into. New ones: add the building to open.ts and a record here.
 * Sources: the street in August 2024 (docs/gezi-notlari.md, last section) and a photo of the spice shop from inside.
 */
const HALF = Math.PI / 2;
const chairs = (id: string, x: number, z: number, d: number, h: number, which: string): Omit<Seat, 'room'>[] => ([['bati', -d, 0, -HALF, [-0.05, -0.5]], ['dogu', d, 0, HALF, [0.42, -0.25]], ['kuzey', 0, -d, Math.PI, [0.5, -0.05]], ['guney', 0, d, 0, [0.5, 0.05]]] as const).filter((q) => which.includes(q[0][0]!)).map(([n, dx, dz, yaw, o]) => ({ id: `${id}-${n}`, x: x + dx, z: z + dz, yaw, kind: 'sandalye', out: [x + dx + o[0], z + dz + o[1]], table: [x, h, z] }));

const KAHVE_BAR = [2.42, 2.98, 3.54];
const kahveFront = sideOf([-30.1, 51, -30.1, 55.9, -22.8, 55.7, -22.4, 51.8, -25.1, 50.8], 2, 1);
const kahve: Room = {
  id: 'kahve', name: 'İkikapılı Kahve', building: 'w1323975194',
  p: [-27.6, 51.03, -27.6, 55.71, -22.91, 55.58, -22.53, 51.87, -25.1, 50.93],
  ceil: 3.25, camera: 2.95,
  floors: [
    { p: [-25.2, 50.6, -25.2, 55.95, -22.7, 55.95, -22.2, 51.6, -25.1, 50.6], mat: 'mozaik', color: '#b9a27e', flat: [[-25.2, 51], [-25.2, 55.6], [-22.8, 54.2]] },
    { p: [-27.7, 50.8, -27.7, 55.95, -25.2, 55.95, -25.2, 50.6], mat: 'ahsap', color: '#8a5a36', flat: [[-27.6, 51.1], [-27.6, 55.6]] },
  ],
  fronts: [{
    edge: 2, head: 2.35, frame: '#6a4026', post: 0.06,
    bays: [{ kind: 'ayak', s0: 0, s1: 0.1 }, { kind: 'cam', s0: 0.1, s1: 1, sill: 0.75 }, { kind: 'kapi', s0: 1, s1: 2, leaves: [{ at: 's0', deg: 86, w: 0.44 }, { at: 's1', deg: 86, w: 0.44 }] }, { kind: 'cam', s0: 2, s1: 3.82, sill: 1 }, { kind: 'ayak', s0: 3.82, s1: 3.92 }],
    outside(k, f) {
      const len = f.len, D = F.DARK; k.buf = k.far; k.box(len / 2, 2.48, 0.03, len, 0.24, 0.06, D, 'k'); board(k, 'tabelaKahve', 0.02, len - 0.02, 2.66, 3.4, 0.14, 0.14, D, 0.5); k.box(len / 2, 3.5, 0.08, len, 0.09, 0.2, D, 'k');
      // Dark awning, half rolled in, with the red mark on its edge
      const a = mat('kumas', '#26231f', 0.9), y = 2.62, o = 0.75; k.quad([0.05, y - 0.26, o], [len - 0.05, y - 0.26, o], [len - 0.05, y, 0.06], [0.05, y, 0.06], a); k.quad([len - 0.05, y - 0.27, o], [0.05, y - 0.27, o], [0.05, y - 0.01, 0.06], [len - 0.05, y - 0.01, 0.06], a); k.quad([0.05, y - 0.44, o], [len - 0.05, y - 0.44, o], [len - 0.05, y - 0.26, o], [0.05, y - 0.26, o], a); k.quad([len - 0.05, y - 0.44, o - 0.005], [0.05, y - 0.44, o - 0.005], [0.05, y - 0.26, o - 0.005], [len - 0.05, y - 0.26, o - 0.005], a); k.sign('oval', len / 2, y - 0.31, o + 0.012, 0.42, 0.26, '#ffffff', 0.4, 0.3);
      board(k, 'duvarKahve', 0.06, len - 0.06, 3.86, 9.15, 0.05, 0.05, D);
      k.sign('alGotur', 0.55, 1.62, -0.045, 0.72, 0.24, '#ffffff', 0.5, 0.2);
      // Bar and stools on the pavement, blackboards
      k.buf = k.out; k.box(2.92, 1.0, 0.16, 1.86, 0.045, 0.32, F.WOOD); for (const u of [2.1, 2.92, 3.74]) { k.rod([u, 0.72, 0.01], [u, 0.98, 0.27], 0.016, 5, D); } for (const u of KAHVE_BAR) k.at(u, -0.2, 0.6, 0.3, () => F.stool(k)); for (const u of [2.7, 3.25]) k.at(u, 1.023, 0.17, u * 3, () => F.cup(k));
      k.at(0.5, 0, 0.03, 0, () => k.sign('kara', 0, 0.36, 0.02, 0.56, 0.62)); k.at(0.42, -0.2, 0.62, 0.35, () => { for (const q of [1, -1]) { const h = 0.95, w = 0.27, c = Math.cos(0.2), v = Math.sin(0.2) * h * q, p = (u: number, b: number): [number, number, number] => [u * q, b * h * c, v * (1 - b) + 0.004 * q]; k.pic('ayakli', p(-w, 0), p(w, 0), p(w, 1), p(-w, 1)); } });
    },
  }],
  extra(k) { // the picture goes round the corner, above the low cake shop
    const s = sideOf(k.shell.building.p, 3, 1), [x, z] = s.at(0, 0), [nx, nz] = s.at(0, 1); k.buf = k.far; k.at(x, k.shell.y, z, Math.atan2(nx - x, nz - z), () => board(k, 'duvarKahve', 0.06, s.len - 0.06, 4.1, 9.15, 0.05, 0.05, F.DARK, 0, [0, 0.72]), true); k.buf = k.solid;
  },
  lamps: [{ x: -26.45, z: 54.5, y: 1.98, k: 1.25 }, { x: -26.5, z: 52.2, y: 1.98, k: 1.25 }, { x: -24.6, z: 53.1, y: 2.05, k: 0.95 }, { x: -23.5, z: 53.1, y: 2.05, k: 0.95 }, { x: -24.3, z: 54.8, y: 2.15, k: 0.9 }],
  light: { color: '#ffc27c', k: 0.62, night: 0.22 }, open: [7, 24], wall: { color: '#e6d3ad', low: { h: 1.05, color: '#6a4026' } }, ceiling: 'ahsap',
  seats: [
    ...chairs('kahve-1', -26.45, 54.5, 0.6, 0.74, 'bdkg'), ...chairs('kahve-2', -26.5, 52.2, 0.6, 0.74, 'bdkg'), ...chairs('kahve-3', -24.55, 55.2, 0.5, 0.74, 'bd'),
    ...KAHVE_BAR.map((u, i): Omit<Seat, 'room'> => { const [x, z] = kahveFront.at(u, 0.6), [a, b] = kahveFront.at(u, 1.15), [t, v] = kahveFront.at(u, 0.2); return { id: `kahve-bar-${i + 1}`, x, z, yaw: Math.atan2(-(t - x), -(v - z)), kind: 'tabure', out: [a, b], table: [t, 1.02, v] }; }),
  ],
  furnish(k) {
    const ceil = k.shell.ceil - k.shell.near(-24, 54), red = mat('kumas', '#7a2420', 0.85), back = k.shell.ceil - k.shell.near(-26.4, 53.4);
    // Step to the raised part
    k.at(-25.2, 0, 53.3, HALF, () => { const h = k.shell.near(-25.3, 53.3) - k.shell.near(-25.1, 53.3); k.quad([-2.4, 0, 0], [2.4, 0, 0], [2.4, h, 0], [-2.4, h, 0], mat('ahsap', '#6a4026', 0.5)); k.box(0, h - 0.012, 0.012, 4.8, 0.03, 0.035, F.BRASS, 'k'); });
    // Counter with the sand stove, grinders and cups
    k.at(-24, 0, 52.98, 0, () => {
      k.box(0, 0.5, 0, 2.1, 1.0, 0.46, mat('ahsap', '#7a4a28', 0.5), 'bt'); for (let x = -0.95; x < 1; x += 0.19) k.box(x, 0.5, 0.236, 0.012, 0.92, 0.012, F.DARK, 'kbt'); k.box(0, 1.02, 0.01, 2.16, 0.045, 0.54, F.DARK); k.box(0, 0.06, 0.24, 2.1, 0.12, 0.02, F.DARK, 'kb'); k.block(0, 0, 2.1, 0.5, 0, 1.04, true);
      k.at(-0.62, 1.043, 0, 0, () => F.sandStove(k)); k.at(0.86, 1.043, -0.06, 0.2, () => F.grinder(k, mat('duz', '#1f1d1c', 0.3))); k.at(0.62, 1.043, -0.06, -0.1, () => F.grinder(k, mat('duz', '#8f1f1a', 0.3)));
      k.at(0.1, 1.043, 0.02, 0, () => { k.box(0, 0.11, 0, 0.42, 0.02, 0.26, F.PALE); k.box(0, 0.01, 0, 0.42, 0.02, 0.26, F.PALE); for (let i = 0; i < 12; i++) k.one(0.05, () => k.box(-0.16 + (i % 6) * 0.064, 0.035 + (i > 5 ? 0.1 : 0), i % 2 ? 0.05 : -0.05, 0.045, 0.028, 0.045, mat('duz', ['#4a2213', '#2b120a', '#d9b98a'][i % 3]!, 0.5))); k.buf = k.clear; k.box(0, 0.11, 0, 0.44, 0.22, 0.28, F.GLASS, 'b'); k.buf = k.solid; });
      for (let i = 0; i < 5; i++) k.at(0.36 + (i % 2) * 0.09, 1.043 + Math.floor(i / 2) * 0.0, 0.12 - Math.floor(i / 2) * 0.11, i * 1.3, () => F.cup(k, i < 2));
    });
    // Back wall: cupboard, jars of beans, cups, the menu
    onWall(k, 3, (len) => {
      k.box(0.1, 0.44, 0.17, len - 0.5, 0.88, 0.34, mat('ahsap', '#6a4026', 0.5), 'k'); k.box(0.1, 0.9, 0.18, len - 0.46, 0.04, 0.38, F.DARK, 'k'); k.block(0.1, 0.17, len - 0.5, 0.34, 0, 0.9, true);
      k.at(0.1, 0, 0, 0, () => F.shelves(k, 2.1, 0.22, [1.3, 1.62, 1.94, 2.24], F.WOOD, null, (r, x) => { const y = [1.3, 1.62, 1.94, 2.24][r]!; if (r === 0) k.at(x + 0.08, y, 0.11, 0, () => F.jar(k, 0.07, 0.24, mat('tane', k.pick(['#3a1f12', '#5a3018', '#2a140b', '#7a4a26']), 0.9), `cekirdek${Math.floor(k.r(0, 6))}`)); else if (r === 1) k.at(x + 0.07, y, 0.11, k.r(-1, 1), () => F.cup(k, false)); else k.at(x + 0.08, y, 0.11, k.r(0.2, 0.6), () => F.cezve(k, k.r(0.9, 1.3))); return r === 0 ? 0.17 : 0.155; }));
      F.frame(k, 'menu', 1.15, 0.7, 2.78, 0.1);
    });
    k.at(-23.2, 0, 55.18, Math.PI + 0.25, () => F.roaster(k)); // red drum in the window
    k.at(-25.02, 0, 51.35, 0.6, () => { F.sack(k, 0.2, 0.42, '#3a1f12'); });
    // Tables
    for (const [x, z, d] of [[-26.45, 54.5, 0.6], [-26.5, 52.2, 0.6], [-24.55, 55.2, 0.5]] as const) {
      k.at(x, 0, z, 0, () => { F.table(k, d > 0.55 ? 0.34 : 0.27); }); k.shell.add([[-1, -1], [-1, 1], [1, 1], [1, -1]].flatMap(([a, b]) => [x + a! * 0.22, z + b! * 0.22]), 0.74);
      for (const s of kahve.seats) if (s.table?.[0] === x && s.table[2] === z) k.at(s.x, 0, s.z, s.yaw + Math.PI, () => F.chair(k, F.WOOD, red));
    }
    k.at(-26.62, 0.74, 52.1, 0.4, () => F.cup(k)); k.at(-26.38, 0.74, 52.36, 2, () => F.cup(k)); k.at(-24.62, 0.74, 55.14, 1, () => F.cup(k));
    for (const [x, z] of [[-26.45, 54.6], [-26.5, 52.2]] as const) k.at(x + 0.02, 0.74, z - 0.06, 0.2, () => k.one(0.1, () => { k.lathe(0, 0, 0, [[0.035, 0], [0.04, 0.05], [0.03, 0.07]], 10, F.CHINA); k.lathe(0, 0, 0, [[0.034, 0.055], [0, 0.06]], 8, mat('duz', '#f7f4ec', 0.8)); }));
    // Walls
    onWall(k, 0, () => { F.frame(k, 'foto-salon', 0.42, 0.56, 1.72, -1.1, 0.012); F.frame(k, 'resim1', 0.42, 0.5, 1.75, -0.42); F.frame(k, 'resim0', 0.36, 0.44, 1.66, 0.25, -0.02); F.frame(k, 'resim2', 0.42, 0.5, 1.75, 1.0); F.frame(k, 'resim3', 0.36, 0.44, 1.7, 1.72); });
    onWall(k, 1, () => { F.frame(k, 'tahta1', 0.52, 0.66, 1.85, 0.15); F.frame(k, 'tahta2', 0.52, 0.66, 1.85, -0.5); F.frame(k, 'resim2', 0.4, 0.48, 1.7, 1.55); });
    onWall(k, 4, () => { k.at(0, 0, 0, 0, () => k.sign('saat', 0, 2.05, 0.03, 0.36, 0.36)); F.frame(k, 'resim1', 0.4, 0.48, 1.55, 0.75, 0.015); k.at(-0.7, 0, 0, 0, () => F.shelves(k, 0.8, 0.18, [1.45, 1.75], F.WOOD, null, (r, x) => { k.at(x + 0.04, r ? 1.75 : 1.45, 0.09, 0, () => k.one(0.1, () => { const h = k.r(0.16, 0.22); k.box(0, h / 2, 0, k.r(0.025, 0.04), h, 0.13, mat('duz', k.pick(['#7a2420', '#2f4a3a', '#c9b48a', '#31415c', '#5a3a22']), 0.7), 'b'); })); return 0.045; })); });
    for (const x of [-26.9, -25.6, -24.4, -23.3]) k.at(x, x < -25.2 ? back - 0.09 : ceil - 0.09, 53.3, 0, () => k.box(0, 0, 0, 0.12, 0.18, 4.6, F.DARK, 't'));
    for (const l of kahve.lamps) k.at(l.x, 0, l.z, 0, () => F.pendant(k, k.shell.ceil - k.shell.near(l.x, l.z), l.y - 0.02));
  },
};

const GOODS = ['#e9d9b0', '#d9c9a0', '#f1ece0', '#c9a86a', '#e8b0b8', '#a8c4d8', '#b8860b', '#8a5a2c'], LIQUID = ['#3f9a46', '#e07aa4', '#7a4a9a', '#e8c02a', '#2f86b8', '#e8772a', '#f1efe6'], PEPPER = ['#a01a14', '#d99a12', '#7a1f35', '#6e7d50', '#8b4a22', '#e3cf9a', '#2c2a28', '#5a6b32'];
/** Shelf goods of the spice shop: cartons, bottles, jars and packets in turn, close together. */
const crowd = (k: Kit, ys: readonly number[], d: number, bright: boolean) => { let kind = 0, left = 0, cell = 0, c = '#fff'; return (r: number, x: number, room: number): number => {
  if (left-- <= 0) { kind = k.rnd(); left = Math.floor(k.r(2, 7)); cell = Math.floor(k.r(0, 40)); c = k.pick(LIQUID); } const y = ys[r]!, z = d * 0.62;
  if (kind < (bright ? 0.62 : 0.34)) { const w = k.r(0.055, 0.075), h = Math.min(room, k.r(0.1, 0.2)), stack = h * 2 < room ? 2 : 1; k.at(x + w / 2, y, z, 0, () => k.one(0.08, () => { for (let i = 0; i < stack; i++) k.pack(`kutu${cell}`, 0, h * (i + 0.5), k.r(-0.01, 0.01), w - 0.004, h - 0.004, 0.09, '#d8d4c8'); })); return w; }
  if (kind < 0.78) { const w = k.r(0.05, 0.075); k.at(x + w / 2, y, z, 0, () => F.bottle(k, c, w * 0.46, Math.min(room, k.r(0.17, 0.25)))); return w; }
  if (kind < 0.86) { k.at(x + 0.055, y, z, 0, () => F.jar(k, 0.05, Math.min(room, 0.17), mat('tane', k.pick(PEPPER), 0.9), undefined, F.WHITE)); return 0.112; }
  const w = 0.09, H = Math.min(room, 0.15); k.at(x + w / 2, y, z, k.r(-0.12, 0.12), () => k.one(0.08, () => { for (let i = 0; i < 2; i++) k.pic(`paket${cell % 36}`, [-w / 2, 0, 0.05 - i * 0.05], [w / 2, 0, 0.05 - i * 0.05], [w / 2, H, 0.02 - i * 0.05], [-w / 2, H, 0.02 - i * 0.05], '#ffffff', 0.3); })); return w + 0.004;
}; };

const baharat: Room = {
  id: 'baharat', name: 'İkikapılı Baharat', building: 'w1323975168',
  p: [-29.68, 59.38, -24.985, 59.38, -23.97, 56.21, -29.68, 56.02],
  ceil: 3.25, camera: 2.02,
  floors: [{ p: [-30, 59.7, -24.8, 59.7, -23.6, 55.8, -30, 55.8], mat: 'fayans', color: '#d3cbbb', ramp: [[-24.45, 58.3], [-29.8, 58.3]] }],
  fronts: [
    {
      edge: 1, head: 2.3, frame: '#ffffff', post: 0.06,
      bays: [{ kind: 'ayak', s0: 0, s1: 0.1 }, { kind: 'cam', s0: 0.1, s1: 0.75, sill: 0.1 }, { kind: 'kapi', s0: 0.75, s1: 1.75, leaves: [{ at: 's0', deg: 72, w: 0.86 }] }, { kind: 'ayak', s0: 1.75, s1: 1.97 }, { kind: 'cam', s0: 1.97, s1: 3.47, sill: 0.35 }, { kind: 'ayak', s0: 3.47, s1: 3.57 }],
      outside(k, f) {
        const len = f.len; k.buf = k.far; board(k, 'tabelaBaharat', 0.02, len - 0.02, 2.56, 3.3, 0.16, 0.16, F.WHITE, 0.6); k.box(len / 2, 3.42, 0.05, len, 0.12, 0.1, F.WHITE, 'k'); k.sign('dikBaharat', 1.86, 1.32, 0.012, 0.19, 1.45); board(k, 'duvarBaharat', 0.05, len - 0.05, 3.82, 6.4, 0.05, 0.05, F.WHITE);
        k.buf = k.out; // clay jugs, water bottles and baskets on a metal rack; cartons; boards for rolling dough; a sack
        k.at(0.4, -0.12, 0.05, 0, () => { F.shelves(k, 0.62, 0.3, [0.35, 0.75, 1.15, 1.6], F.STEEL, null, (r, x) => { const y = [0.35, 0.75, 1.15][r] ?? 1.6; k.at(x + 0.08, y, 0.15, 0, () => { if (r === 1) F.bottle(k, '#8fc0d8', 0.05, 0.3); else if (r === 0) k.lathe(0, 0, 0, [[0.05, 0], [0.085, 0.1], [0.08, 0.17], [0.03, 0.24], [0.045, 0.29]], 10, mat('duz', '#b0603a', 0.9)); else basket(k, 0.085, 0.13); }); return 0.18; }); k.shell.add(rect(k, 0, 0.17, 0.62, 0.32), 1.6); });
        for (const [u, d, y, a] of [[0.35, 0.55, 0, 0.1], [0.42, 0.53, 0.27, -0.12], [2.35, 0.3, 0, 0.15], [2.4, 0.3, 0.27, -0.1], [2.85, 0.26, 0, 0]] as const) k.at(u, y - 0.12, d, a, () => crate(k, 0.4, 0.27, 0.3)); k.shell.add(rect(k, 2.6, 0.26, 1, 0.42), 0.5);
        for (let i = 0; i < 3; i++) k.at(3.12 + i * 0.05, -0.12, 0.12 + i * 0.06, 0, () => { const p = (t: number, z: number): [number, number, number] => [Math.cos(t) * 0.24, 0.24 + Math.sin(t) * 0.24, z + 0.05 - Math.sin(t) * 0.05]; for (let j = 0; j < 18; j++) { const a = (j / 18) * 6.283, b = ((j + 1) / 18) * 6.283; k.quad([0, 0.24, 0.05], p(a, 0), p(b, 0), [0, 0.24, 0.05], F.PALE); k.quad(p(a, -0.02), p(b, -0.02), p(b, 0), p(a, 0), F.PALE); } });
        k.at(3.3, -0.12, 0.45, 0, () => F.sack(k, 0.17, 0.36, '#e3cf9a'));
        for (let i = 0; i < 9; i++) k.at(2.1 + i * 0.16, 2.2, 0.06 + (i % 2) * 0.05, 0, () => { if (i % 3 === 0) for (let j = 0; j < 7; j++) k.rod([j * 0.012, 0, 0], [j * 0.016, -0.5, 0], 0.003, 3, F.STEEL); else if (i % 3 === 1) k.box(0, -0.18, 0, 0.09, 0.26, 0.03, mat('duz', k.pick(LIQUID), 0.4)); else F.crossed(k, 'calisupurge', 0.12, 0.34, 2); });
        k.at(1.25, 2.26, 0.1, 0, () => { k.sign('hasir', -0.24, -0.1, 0.03, 0.4, 0.22, '#ffffff', 0.9); k.box(0.24, -0.09, 0.02, 0.42, 0.2, 0.03, mat('kumas', '#a3342a', 0.9)); });
      },
    },
    {
      edge: 3, head: 2.3, frame: '#ffffff', post: 0.06,
      bays: [{ kind: 'ayak', s0: 0, s1: 0.1 }, { kind: 'cam', s0: 0.1, s1: 1.85, sill: 0.4 }, { kind: 'kapi', s0: 1.85, s1: 2.95, leaves: [{ at: 's1', deg: 88, w: 0.96 }] }, { kind: 'cam', s0: 2.95, s1: 3.5, sill: 0.1 }, { kind: 'ayak', s0: 3.5, s1: 3.6 }],
      outside(k, f) {
        const len = f.len; k.buf = k.far; board(k, 'tabelaAktar', 0.02, len - 0.02, 2.56, 3.3, 0.16, 0.16, F.WHITE, 0.6); k.box(len / 2, 3.42, 0.05, len, 0.12, 0.1, F.WHITE, 'k'); board(k, 'duvarBaharat', 0.05, len - 0.05, 3.7, 6.2, 0.05, 0.05, F.WHITE); k.box(2.9, 4.05, 0.2, 0.84, 0.58, 0.3, mat('duz', '#dedcd4', 0.6), 'k'); // faded picture and an air conditioner
        k.buf = k.out; k.at(0.95, -0.02, 0.36, 0, () => { k.box(0, 0.62, 0, 1.55, 0.04, 0.5, F.PALE); k.box(0, 0.32, 0.25, 1.57, 0.62, 0.012, mat('kumas', '#2f62a8', 0.9), 'k'); for (const e of [-1, 1]) k.box(e * 0.785, 0.32, 0, 0.012, 0.62, 0.5, mat('kumas', '#2f62a8', 0.9)); k.shell.add(rect(k, 0, 0, 1.55, 0.52), 0.85); for (let i = 0; i < 8; i++) k.at(-0.65 + (i % 4) * 0.43, 0.64, i < 4 ? -0.12 : 0.12, 0, () => { k.box(0, 0.05, 0, 0.34, 0.1, 0.2, mat('tane', k.pick(PEPPER), 0.9), 'b'); k.box(0, 0.115, 0, 0.36, 0.02, 0.22, mat('duz', '#e8eef0', 0.15)); }); });
        for (let i = 0; i < 5; i++) k.at(3.02 + i * 0.11, 0, 0.16 + (i % 2) * 0.05, 0, () => { k.rod([0, 0.42, 0.03], [0.02, 1.5, -0.1], 0.012, 5, F.PALE); k.at(0, 0.44, 0.03, 0, () => F.crossed(k, 'calisupurge', 0.24, 0.46, 2)); }); k.shell.add(rect(k, 3.25, 0.16, 0.6, 0.3), 1.2);
        for (let i = 0; i < 5; i++) k.at(0.3 + i * 0.34, 2.24, 0.14, 0, () => { if (i % 2) { k.rod([0, 0, 0], [0, -0.2, 0], 0.003, 3, F.WHITE); k.lathe(0, -0.5, 0, [[0.09, 0], [0.1, 0.03], [0.1, 0.22], [0.035, 0.28], [0.035, 0.31], [0, 0.31]], 10, mat('duz', i === 1 ? '#2f86b8' : '#e8e6de', 0.35)); } else F.pot(k, 0.15, F.PALE, 0.12); });
        for (const [u, y, a] of [[0.35, 0, 0.1], [0.75, 0, -0.1], [0.4, 0.27, 0.2]] as const) k.at(u, y - 0.02, 0.86, a, () => crate(k, 0.36, 0.27, 0.28)); k.shell.add(rect(k, 0.55, 0.86, 0.8, 0.3), 0.5); k.at(3.35, 0, 0.55, 0, () => k.lathe(0, 0, 0, [[0.17, 0], [0.13, 0.24], [0.14, 0.26], [0, 0.26]], 12, mat('duz', '#c8202b', 0.4))); k.at(1.45, 0.64, 0.4, 0, () => basket(k, 0.12, 0.14));
      },
    },
  ],
  lamps: [{ x: -25.7, z: 57.95, y: 3.02, k: 1.9, tube: 1.2 }, { x: -27.2, z: 57.95, y: 3.02, k: 1.9, tube: 1.2 }, { x: -28.7, z: 57.95, y: 3.02, k: 1.9, tube: 1.2 }],
  light: { color: '#f3f8ff', k: 0.6, night: 0.14 }, open: [7.5, 22.5], wall: { color: '#e4e2dc' }, ceiling: '#e6e4de',
  seats: [],
  furnish(k) {
    const ceil = k.shell.ceil, H = ceil - k.shell.near(-27, 58);
    // Counter side: shelves to the ceiling, the lettered band, old certificates and one that is not quite one
    onWall(k, 2, () => {
      const ys = [0.95, 1.2, 1.45, 1.7, 1.95, 2.2, 2.42]; k.at(0.2, 0, 0, 0, () => { F.shelves(k, 5, 0.22, ys, F.WHITE, mat('duz', '#e4e3de', 0.6), crowd(k, ys, 0.22, true)); }); k.sign('bant', 0, 2.56, 0.23, 4.5, 0.24, '#ffffff', 0.5, 0.05); k.box(0, 2.56, 0.21, 4.6, 0.26, 0.03, F.WHITE, 'kf');
      for (let i = 0; i < 9; i++) { const x = -2.05 + i * 0.5; if (i === 4) F.frame(k, 'foto-uyku', 0.5, 0.42, 2.93, x, 0.01); else F.frame(k, `belge${i % 8}`, 0.36, i % 2 ? 0.44 : 0.3, 2.93, x + (i > 4 ? 0.06 : -0.06), k.r(-0.03, 0.03)); }
    });
    // Wooden till with the old scale, then the long counter behind wire baskets
    k.at(-27.05, 0, 57.06, 0, () => { k.box(0, 0.46, 0, 3.4, 0.92, 0.42, F.PALE, 'bt'); k.box(0, 0.935, 0, 3.42, 0.03, 0.46, F.PALE); k.block(0, 0, 3.4, 0.42, 0, 0.95); k.box(1.43, 0.47, 0.35, 0.56, 0.95, 0.34, F.PALE, 'bk'); k.block(1.43, 0.35, 0.56, 0.34, 0, 0.95); k.shell.add(rect(k, 0, 0.15, 3.42, 0.72), 0.95);
      k.at(1.43, 0.95, 0.28, 0, () => F.scale(k)); k.at(1.25, 0.95, -0.02, 0, () => k.at(-0.1, 0.17, 0, 0.12, () => { k.box(0, 0, -0.03, 0.03, 0.34, 0.02, F.DARK); F.frame(k, 'foto-portre', 0.27, 0.36, 0.06, 0, 0); }));
      for (let i = 0; i < 9; i++) k.at(0.8 - i * 0.28, 0.95, k.r(-0.08, 0.02), k.r(-0.15, 0.15), () => k.one(0.15, () => { if (i % 3 === 0) for (let j = 0; j < 3; j++) k.pack(`kutu${(i * 7 + 8) % 40}`, 0, 0.045 + j * 0.088, 0, 0.24, 0.086, 0.18, '#d8342c'); else if (i % 3 === 1) { k.blob(0, 0.09, 0, 0.12, 0.1, 0.11, 9, mat('tane', k.pick(GOODS), 0.9)); k.buf = k.clear; k.blob(0, 0.1, 0, 0.14, 0.13, 0.13, 10, mat('naylon', '#eef2f4', 0.2)); k.buf = k.solid; } else for (let j = 0; j < 5; j++) k.pic(`paket${(i * 5 + j) % 36}`, [-0.12 + j * 0.03, 0, 0.09 - j * 0.03], [0 + j * 0.03, 0, 0.09 - j * 0.03], [j * 0.03, 0.15, 0.05 - j * 0.03], [-0.12 + j * 0.03, 0.15, 0.05 - j * 0.03], '#ffffff', 0.3); }));
      k.at(-0.28, 0, 0.375, 0, () => { for (const [y, z] of [[0.24, 0.03], [0.51, 0], [0.78, -0.03]] as const) k.at(0, y, z, 0, () => F.wireTier(k, 2.84, 0.3, 0.13, 0.92)); for (let i = 0; i < 6; i++) k.at(-1.25 + i * 0.5, 0, 0.2, 0, () => k.pic(`fiyat${i * 2}`, [-0.075, 0.66, 0.012], [0.075, 0.66, 0.012], [0.075, 0.755, 0], [-0.075, 0.755, 0], '#ffffff', 0.7)); for (let x = -1.4; x < 1.35; x += 0.135) k.at(x, 0, 0.27 + k.r(-0.02, 0.03), k.r(-0.4, 0.4), () => F.jug(k, k.pick(LIQUID), k.r(0.24, 0.32), `etiket${Math.floor(k.r(0, 8))}`)); });
    });
    // Opposite wall: shelves and a glazed cabinet from floor to ceiling
    onWall(k, 0, () => k.at(0.34, 0, 0, 0, () => { const ys = [0.12, 0.42, 0.72, 1.02, 1.3, 1.58, 1.86, 2.14, 2.42]; F.shelves(k, 3.72, 0.31, ys, mat('duz', '#c2a077', 0.55), mat('duz', '#8f7350', 0.8), crowd(k, ys, 0.31, false)); k.shell.add(rect(k, 0, 0.155, 3.74, 0.32), 2.5, true); k.buf = k.clear; for (const x of [-1.6, -1.12]) k.box(x, 1.3, 0.325, 0.46, 2.2, 0.008, F.GLASS); k.buf = k.solid; for (const x of [-1.84, -1.36, -0.88]) k.box(x, 1.3, 0.325, 0.03, 2.24, 0.03, F.WHITE); for (let i = 0; i < 14; i++) k.at(-1.75 + i * 0.27, 2.45, 0.16, k.r(-0.3, 0.3), () => k.one(0.15, () => { if (i % 3) { const h = k.r(0.2, 0.32); k.box(0, h / 2, 0, 0.24, h, 0.24, mat('duz', '#a8814f', 0.9), 'b'); } else k.blob(0, 0.13, 0, 0.13, 0.14, 0.12, 9, mat('kumas', k.pick(GOODS), 0.9)); })); }));
    // Open sacks by both doors
    for (const [x, z, c, i] of [[-24.45, 56.62, '#a01a14', 0], [-24.95, 56.6, '#d99a12', 1], [-24.72, 57.12, '#7a1f35', 6], [-29.38, 56.35, '#e6dca0', 11], [-29.36, 56.85, '#6e7d50', 2], [-29.34, 57.32, '#8b4a22', 7]] as const) k.at(x, 0, z, x > -26 ? 0.9 : -0.9, () => F.sack(k, 0.21, 0.46, c, `fiyat${i}`));
    // The crowd below the ceiling
    const drops = (z: number) => (z > 57.5 && z < 58.95 ? 2.1 : 1.8);
    for (let i = 0; i < 16; i++) for (const z of [56.75, 57.22, 57.72, 58.18, 58.6, 58.98]) {
      const x = -24.95 - i * 0.295 - (i % 2) * 0.05 + k.r(-0.07, 0.07), zz = z + k.r(-0.09, 0.09), room = H - drops(zz), q = k.rnd(); if (Math.abs(zz - 57.95) < 0.17 || (z < 57 && i % 2) || (z === 56.75 && i > 12)) continue;
      k.at(x, ceil - k.shell.near(x, zz) - 0.01, zz, k.r(0, 6.28), () => {
        if (q < 0.46) { const r = k.r(0.14, 0.22); F.hangBag(k, Math.max(r * 1.5, room - r * 1.05 - k.r(0, 0.3)), r, k.pick(GOODS)); } else if (q < 0.56) k.at(0, 0, 0, 0, () => F.handles(k, Math.min(0.95, room - 0.05), 8, 0)); else if (q < 0.7) F.hangers(k, k.pick(['#2f7ad8', '#e0408a', '#3fae4a', '#8a3ab0', '#f4f4f0']), 11, room - 0.32); else if (q < 0.84) F.crossed(k, `ot${Math.floor(k.r(0, 3))}`, 0.34, Math.min(0.62, room), 3); else if (q < 0.91) F.crossed(k, k.rnd() < 0.6 ? 'biber' : 'patlican', 0.24, Math.min(0.85, room), 3); else F.pot(k, k.r(0.14, 0.2), k.pick([F.STEEL, F.PALE, F.STEEL]), Math.max(0.1, room - 0.45));
      });
    }
    for (const l of baharat.lamps) k.at(l.x, l.y + 0.12, l.z, 0, () => F.tubeLamp(k, l.tube!));
  },
};
function rect(k: Kit, x: number, z: number, sx: number, sz: number): number[] { return [[-1, -1], [-1, 1], [1, 1], [1, -1]].flatMap(([a, b]) => { const w = k.world(x + (a! * sx) / 2, 0, z + (b! * sz) / 2); return [w[0], w[2]]; }); }
function crate(k: Kit, w: number, h: number, d: number): void { const m = mat('duz', '#a37a4a', 0.9); k.box(0, h / 2, 0, w, h, d, m, 'bf'); k.sign('koli', 0, h / 2, d / 2, w, h, '#ffffff', 0.9); }
function basket(k: Kit, r: number, h: number): void { k.lathe(0, 0, 0, [[r * 0.75, 0], [r, h], [r * 1.05, h + 0.012], [r * 0.93, h], [r * 0.7, 0.02], [0, 0.02]], 12, mat('duz', '#c79a5a', 0.95)); }
export const ROOMS: readonly Room[] = [kahve, baharat];
