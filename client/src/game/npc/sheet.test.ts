import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import type * as THREE from 'three';
import { it } from 'vitest';
import { random } from '../math';
import { figure } from '../models/body/figure';
import { buildMeshes, PART, type Body, type NpcMesh } from './body';
import { Furniture, type Piece } from './furniture';
import { dressed, man, oldMan, woman } from './looks';
import { CLIPS, type Clip } from './poses';

/** Sheets of poses and clothes drawn without a browser: SAYFA=<folder> npx vitest run client/src/game/npc/sheet.test.ts */
const out = process.env.SAYFA;
const [W, H] = [1500, 1000];
const rgb = (c: number) => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
class Sheet {
  px = new Uint8Array(W * H * 3).fill(205);
  z = new Float32Array(W * H).fill(1e9);
  tri(p: number[][], c: number[]) {
    const [a, b, d] = p as [number[], number[], number[]];
    const n = [(b[1]! - a[1]!) * (d[2]! - a[2]!) - (b[2]! - a[2]!) * (d[1]! - a[1]!), (b[2]! - a[2]!) * (d[0]! - a[0]!) - (b[0]! - a[0]!) * (d[2]! - a[2]!), (b[0]! - a[0]!) * (d[1]! - a[1]!) - (b[1]! - a[1]!) * (d[0]! - a[0]!)];
    const l = Math.hypot(...n);
    if (l < 1e-9) return;
    const sh = 0.5 + 0.5 * Math.abs((n[0]! * 0.45 - n[1]! * 0.75 - n[2]! * 0.5) / l);
    const area = (b[0]! - a[0]!) * (d[1]! - a[1]!) - (b[1]! - a[1]!) * (d[0]! - a[0]!);
    if (Math.abs(area) < 1e-6) return;
    for (let y = Math.max(0, Math.floor(Math.min(a[1]!, b[1]!, d[1]!))); y <= Math.min(H - 1, Math.max(a[1]!, b[1]!, d[1]!)); y++)
      for (let x = Math.max(0, Math.floor(Math.min(a[0]!, b[0]!, d[0]!))); x <= Math.min(W - 1, Math.max(a[0]!, b[0]!, d[0]!)); x++) {
        const u = ((b[0]! - x) * (d[1]! - y) - (b[1]! - y) * (d[0]! - x)) / area;
        const v = ((d[0]! - x) * (a[1]! - y) - (d[1]! - y) * (a[0]! - x)) / area;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const z = u * a[2]! + v * b[2]! + (1 - u - v) * d[2]!;
        const i = y * W + x;
        if (z >= this.z[i]!) continue;
        this.z[i] = z;
        for (let k = 0; k < 3; k++) this.px[i * 3 + k] = Math.min(255, c[k]! * sh * 255);
      }
  }
  view(p: number[], x: number, y: number, s: number, turn: number): number[] {
    const [c, q] = [Math.cos(turn), Math.sin(turn)];
    const [px, pz] = [p[0]! * c + p[2]! * q, -p[0]! * q + p[2]! * c];
    return [x - px * s, y - (p[1]! + pz * 0.22) * s, pz * s + p[1]! * -0.22 * s];
  }
  person(m: NpcMesh, tex: THREE.DataTexture, b: Body, clip: Clip, t: number, x: number, y: number, s: number, turn: number) {
    const g = m.mesh.geometry;
    const [P, S, B] = ['position', 'aSlot', 'aBone'].map((k) => g.getAttribute(k)!) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];
    const d = tex.image.data as Float32Array;
    const w = tex.image.width as number;
    const row = CLIPS[clip].start + (Math.floor(t * CLIPS[clip].n) % CLIPS[clip].n);
    const col = [b.skin, b.top, b.bottom, 0, b.hair, 0x201510, b.extra].map(rgb);
    col[3] = col[2]!.map((v) => v * 0.5);
    for (let i = 0; i < P.count; i += 3) {
      const st = S.getY(i);
      const part = S.getZ(i);
      if ((st >= 0 && st !== b.style) || (part && !((b.mask >> (part - 1)) & 1))) continue;
      const slot = S.getX(i);
      const q = [0, 1, 2].map((k) => {
        const v = [P.getX(i + k), P.getY(i + k), P.getZ(i + k)];
        const r = [0, 0, 0];
        for (const [bone, weight] of [[B.getX(i + k), 1 - B.getZ(i + k)], [B.getY(i + k), B.getZ(i + k)]] as const) for (let a = 0; a < 3; a++) { const o = (row * w + bone * 3 + a) * 4; r[a]! += weight * (d[o]! * v[0]! + d[o + 1]! * v[1]! + d[o + 2]! * v[2]! + d[o + 3]!); }
        return this.view([r[0]! * b.h * b.w, r[1]! * b.h, r[2]! * b.h * b.w], x, y, s, turn);
      });
      this.tri(q, slot > 6 ? rgb(S.getW(i)) : col[slot]!);
    }
  }
  /** A head from any side: turned by `turn`, looked at from `up` radians above. */
  head(corners: { n: number; at: (i: number) => number[]; colour: (i: number) => number[] | null }, x: number, y: number, s: number, turn: number, up: number) {
    const [c, q, cu, su] = [Math.cos(turn), Math.sin(turn), Math.cos(up), Math.sin(up)];
    for (let i = 0; i < corners.n; i += 3) {
      const col = corners.colour(i);
      if (!col) continue;
      const t = [0, 1, 2].map((k) => {
        const p = corners.at(i + k);
        const [px, py, pz] = [p[0]! * c + p[2]! * q, p[1]! - 1.65, -p[0]! * q + p[2]! * c];
        return [x - px * s, y - (py * cu - pz * su) * s];
      });
      if (t.every((p) => p[1]! > y - 0.2 * s && p[1]! < y + 0.17 * s)) this.tri(t.map((p, k) => { const o = corners.at(i + k); const [py, pz] = [o[1]! - 1.65, -o[0]! * q + o[2]! * c]; return [p[0]!, p[1]!, (pz * cu - py * su) * s]; }), col);
    }
  }
  save(name: string) {
    const raw = Buffer.alloc((W * 3 + 1) * H);
    for (let y = 0; y < H; y++) Buffer.from(this.px.buffer, y * W * 3, W * 3).copy(raw, y * (W * 3 + 1) + 1);
    const chunk = (t: string, b: Buffer) => { const o = Buffer.alloc(b.length + 12); o.writeUInt32BE(b.length, 0); o.write(t, 4, 'latin1'); b.copy(o, 8); o.writeUInt32BE(crc32(o.subarray(4, 8 + b.length)), 8 + b.length); return o; };
    const h = Buffer.alloc(13); h.writeUInt32BE(W, 0); h.writeUInt32BE(H, 4); h.set([8, 2, 0, 0, 0], 8);
    writeFileSync(`${out}/${name}.png`, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
  }
}

it.runIf(out)('poz ve kıyafet sayfaları', () => {
  const m = buildMeshes();
  const r = random(5);
  const wear: Partial<Record<Clip, [() => { body: Body }, number]>> = { supur: [() => man(r), PART.supurge], cay: [() => dressed('usta', r), PART.bardak], tepsi: [() => dressed('garson', r), PART.tepsi], tepsiYuru: [() => dressed('garson', r), PART.tepsi], hizmet: [() => dressed('manav', r), 0], otCay: [() => oldMan(r), PART.bardak], otBaston: [() => oldMan(r), PART.baston], otGazete: [() => oldMan(r), PART.gazete], otTavla: [() => oldMan(r), 0], otOkey: [() => oldMan(r), 0], boya: [() => oldMan(r), 0], kollar: [() => dressed('kasap', r), 0], bel: [() => dressed('berber', r), 0] };
  const poses = new Sheet();
  (Object.keys(CLIPS) as Clip[]).filter((c) => c !== 'dur').forEach((c, i) => {
    const [make, part] = wear[c] ?? [() => man(r), 0];
    const b = make().body;
    b.mask |= part;
    poses.person(m.men, m.bones, b, c, c === 'cay' ? 0.38 : c === 'otCay' ? 0.42 : 0.2, 110 + (i % 7) * 212, 310 + Math.floor(i / 7) * 325, 150, 0.6);
  });
  poses.save('pozlar');
  const people = new Sheet();
  const cast = [...Array.from({ length: 7 }, () => oldMan(r)), dressed('doktor', r), ...Array.from({ length: 3 }, () => woman(r)), ...Array.from({ length: 3 }, () => woman(r, true)), dressed('kadinasci', r), dressed('usta', r), dressed('kasap', r), dressed('berber', r), dressed('garson', r), dressed('manav', r), dressed('takim', r)];
  cast.forEach((s, i) => {
    if (i % 5 === 3) s.body.mask |= PART.posetR | PART.cuval;
    const [x, y] = [110 + (i % 7) * 212, 310 + Math.floor(i / 7) * 325];
    people.person(i > 6 && i < 11 ? (s.kadin ? m.women : m.men) : m.mid, m.bones, s.body, 'dur', 0.3, x - 45, y, 150, -0.3);
    people.person(m.low, m.bones, s.body, 'dur', 0.3, x + 50, y, 150, -0.3);
  });
  people.save('kisiler');
  // Scarf, woollen hat and straw hat: near, middle and far.
  const winter = new Sheet();
  [PART.atki, PART.bere, PART.bere | PART.atki, PART.hasir, PART.hasir | PART.atki].forEach((mask, i) => {
    const s = i % 2 ? man(r) : oldMan(r);
    s.body.mask = mask;
    s.body.extra = 0x8c2f2f;
    s.body.style = 0;
    [[m.men, -0.3], [m.men, 2.6], [m.mid, -0.3], [m.low, -0.3]].forEach(([mesh, turn], k) => winter.person(mesh as typeof m.mid, m.bones, s.body, 'dur', 0.3, 80 + i * 290 + (k % 2) * 130, 430 + Math.floor(k / 2) * 480, 235, turn as number));
  });
  winter.save('sapkalar');
  const VIEWS = [[0, 0.1], [1.57, 0.1], [3.14, 0.35], [0.5, 1.35]] as const;
  // Heads of the townspeople: everything that belongs to a head, near, middle and far.
  const heads = new Sheet();
  const kinds: [NpcMesh, number, number, string][] = [[m.men, 0, PART.biyik, 'biyik'], [m.men, 0, PART.sakal, 'ak'], [m.men, 3, PART.biyik, 'kasket'], [m.women, 1, 0, 'uzun'], [m.women, 2, 0, 'ortu'], [m.mid, 0, PART.biyik, 'orta'], [m.low, 0, 0, 'uzak']];
  kinds.forEach(([mesh, style, mask], k) => {
    const g = mesh.mesh.geometry;
    const [P, S] = [g.getAttribute('position')!, g.getAttribute('aSlot')!];
    const cols = ['#caa08a', '#50627a', '#333333', '#222222', '#3d291b', '#17100d', '#50627a'].map((c) => rgb(parseInt(c.slice(1), 16)));
    VIEWS.forEach(([turn, up], v) => heads.head({ n: P.count, at: (i) => [P.getX(i), P.getY(i), P.getZ(i)], colour: (i) => { const [st, part, slot] = [S.getY(i), S.getZ(i), S.getX(i)]; return (st >= 0 && st !== style) || (part && !((mask >> (part - 1)) & 1)) ? null : slot > 6 ? rgb(S.getW(i)) : cols[slot]!; } }, 110 + k * 212, 140 + v * 245, 620, turn, up));
  });
  heads.save('baslar');
  // Heads of players and walkers: every cut at the finest level and at the one of the crowd.
  for (const level of [2, 1, 0] as const) {
    const sheet = new Sheet();
    ([[0, 0], [0, 1], [0, 2], [0, 3], [1, 0], [1, 1], [1, 2], [2, 0], [3, 0]] as const).forEach(([style, cut], k) => {
      const c = figure(level, { fem: style === 1 || style === 2 ? 1 : 0, fat: 0, cut: 0.3 }, { style, wear: [1, 1, cut] });
      const cols: Record<number, number[]> = { 0: rgb(0xcaa08a), 1: rgb(0x50627a), 4: rgb(style === 2 ? 0x8a4f58 : style === 3 ? 0x5a4f3f : 0x3d291b), 5: rgb(0x17100d), 8: rgb(0xf1ede6) };
      VIEWS.forEach(([turn, up], v) => sheet.head({ n: c.slot.length, at: (i) => c.pos.slice(i * 3, i * 3 + 3), colour: (i) => cols[c.slot[i]!] ?? null }, 85 + k * 166, 140 + v * 245, 480, turn, up));
    });
    sheet.save(`saclar-${level}`);
  }
  const f = new Furniture(4);
  const things = new Sheet();
  const g = f.mesh.geometry;
  (Object.keys(f.triangles) as Piece[]).forEach((k, i) => {
    const range = f.mesh.getGeometryRangeAt((f as unknown as { ids: Record<string, number> }).ids[k]!)!;
    const [x, y] = [170 + (i % 4) * 370, 330 + Math.floor(i / 4) * 310];
    for (let v = range.vertexStart; v < range.vertexStart + range.vertexCount; v += 3) things.tri([0, 1, 2].map((q) => things.view([g.getAttribute('position').getX(v + q), g.getAttribute('position').getY(v + q), g.getAttribute('position').getZ(v + q)], x, y, 118, 0.5)), [0, 1, 2].map((q) => g.getAttribute('color').getComponent(v, q) ** 0.4545));
  });
  things.save('esyalar');
}, 120_000);
