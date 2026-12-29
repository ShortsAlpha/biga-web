import * as THREE from 'three';
import { TEL } from '../../../telefon/butce';
import { LAMP_GLSL, U } from '../../../world/shared';
import { cardOf, drawMarks, markAt } from './marks';
import type { SignAt } from './model';

/** Villages around Biga the buses go to. */
const VILLAGES = ['GÜMÜŞÇAY', 'KARABİGA', 'KOZÇEŞME', 'YENİCEKÖY', 'YENİÇİFTLİK', 'BALIKLIÇEŞME', 'SİNEKÇİ', 'BAKACAK', 'AKSAZ', 'ÖRTÜLÜCE', 'GÜVEMALAN', 'DEĞİRMENCİK'];
/** What people here write on the back of theirs. */
const SAYINGS = ['MAŞALLAH', 'Köyümün yolu, cennetin yolu', 'Acele giden ecele gider', 'Nazar etme ne olur', 'Hatalıysam ara: annemi', 'Rampaların ustası', 'Yavaş git, çay soğumaz', 'Biga’ya kadar herkes yolcu'];
const W = 2048;
const H = 2560;
const PLATES = 88;
/** Cards behind the windscreen of the town's minibuses; `line` of a vehicle picks one. */
export const LINES = [['TOKİ', 'HUZUREVİ', 'Gün Cad. · Köprübaşı'], ['HASTANE', 'ŞİRİNTEPE', 'Köprübaşı · Belediye'], ['YENİCEKÖY', 'ÇİÇEKLİDEDE', 'Belediye · Çan Cad.'], ['AĞAKÖY', 'BİGA', 'Köprübaşı']] as const;
const STICKERS = 6;
type Box = [number, number, number, number];

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h ^ (h >>> 13)) >>> 0;
};
/** Second colour of a vehicle: the stripe of the buses. White ones have none. */
const STRIPES = ['#1f5fae', '#1f5fae', '#2f86c9', '#f1f1ec', '#b52a2a', '#1f5fae', '#2f7d4a', '#f1f1ec'];
export const trimOf = (id: string) => STRIPES[hash(id) % STRIPES.length]!;
/** Which of the four variants a vehicle is, and how dirty 0..1. */
export const lookOf = (id: string): { variant: number; dirt: number } => ({ variant: (hash(id) >>> 5) % 4, dirt: ((hash(id) >>> 9) % 97) / 100 });
/** Two letters and two digits: a pattern no real plate has. */
function plate(i: number): string {
  const l = 'ABCDEFGHJKLMNPRSTUVYZ';
  return `17 ${l[(i * 7 + 1) % 21]}${l[(i * 11 + 6) % 21]} ${String(10 + ((i * 37) % 90))}`;
}

function plateOf(g: CanvasRenderingContext2D, text: string, x: number, y: number): void {
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#f2f4f4';
  g.fillRect(x, y, 256, 54);
  g.fillStyle = '#0b4da2';
  g.fillRect(x, y, 24, 54);
  g.fillStyle = '#fff';
  g.font = '700 14px Arial';
  g.fillText('TR', x + 12, y + 42);
  g.fillStyle = '#121314';
  g.font = '700 46px Arial, sans-serif';
  const k = Math.min(1, 214 / g.measureText(text).width);
  g.save();
  g.translate(x + 140, y + 30);
  g.scale(k, 1);
  g.fillText(text, 0, 0);
  g.restore();
  g.strokeStyle = '#1a1b1c';
  g.lineWidth = 2;
  g.strokeRect(x + 1, y + 1, 254, 52);
}

function draw(): HTMLCanvasElement {
  const work = drawing();
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}
/** Stops now and then, so that somebody who walks meanwhile does not notice. */
function* drawing(): Generator<void, HTMLCanvasElement> {
  const c = document.createElement('canvas');
  // On phones half as large; whoever draws goes on counting in full pixels.
  const k = TEL.atlas;
  c.width = W * k;
  c.height = H * k;
  const g = c.getContext('2d')!;
  g.scale(k, k);
  const fit = (text: string, x: number, y: number, w: number, font: (px: number) => string, px: number) => {
    g.font = font(px);
    const k = Math.min(1, w / g.measureText(text).width);
    g.save();
    g.translate(x, y);
    g.scale(k, 1);
    g.fillText(text, 0, 0);
    g.restore();
  };
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const sans = (px: number) => `700 ${px}px "Overpass Variable", "Arial Narrow", Arial, sans-serif`;
  for (const [i, v] of VILLAGES.entries()) {
    yield;
    const x = (i % 4) * 512;
    const y = Math.floor(i / 4) * 64;
    g.fillStyle = '#0a0705';
    g.fillRect(x, y, 512, 64);
    g.fillStyle = '#ffa01e';
    fit(`BİGA - ${v}`, x + 256, y + 36, 484, sans, 50);
    // Rows and columns of the lamps.
    g.fillStyle = 'rgba(8,5,3,0.62)';
    for (let k = 0; k < 512; k += 4) g.fillRect(x + k, y, 1, 64);
    for (let k = 0; k < 64; k += 4) g.fillRect(x, y + k, 512, 1);
  }
  for (const [i, t] of SAYINGS.entries()) {
    yield;
    const x = (i % 4) * 512 + 256;
    const y = 192 + Math.floor(i / 4) * 64 + 34;
    g.lineWidth = 7;
    g.strokeStyle = '#8c1616';
    g.fillStyle = '#ffffff';
    g.font = `italic 700 42px Georgia, serif`;
    const k = Math.min(1, 480 / g.measureText(t).width);
    g.save();
    g.translate(x, y);
    g.scale(k, 1);
    g.lineJoin = 'round';
    g.strokeText(t, 0, 0);
    g.fillText(t, 0, 0);
    g.restore();
  }
  yield;
  const y = 320;
  g.fillStyle = '#ffd21e';
  g.fillRect(0, y, 256, 64);
  g.fillStyle = '#111';
  fit('TAKSİ', 128, y + 36, 220, sans, 56);
  g.fillStyle = '#1d4f91';
  fit('BİGA KÖYLERİ', 512 + 256, y + 35, 480, sans, 46);
  g.fillStyle = '#f4f1e6';
  g.fillRect(1024, y, 256, 64);
  g.fillStyle = '#b01818';
  fit('ŞOFÖRLE KONUŞMAK', 1152, y + 20, 236, sans, 24);
  g.fillStyle = '#17181a';
  fit('SERBESTTİR', 1152, y + 46, 236, sans, 26);
  for (let i = 0; i < PLATES; i++) {
    if (i % 8 === 0) yield;
    plateOf(g, plate(i), (i % 8) * 256, 384 + Math.floor(i / 8) * 56);
  }
  yield* town(g, fit, sans);
  yield;
  drawMarks(g);
  yield;
  return c;
}
type Fit = (text: string, x: number, y: number, w: number, font: (px: number) => string, px: number) => void;
/** The lower half: what belongs to the town's minibuses, the flag, round stickers. */
function* town(g: CanvasRenderingContext2D, fit: Fit, sans: (px: number) => string): Generator<void, void> {
  const Y = 1024;
  g.fillStyle = '#ffffff';
  fit('BİGA BELEDİYESİ', 512, Y + 62, 980, sans, 112);
  fit('ÖZEL TOPLU TAŞIMA ARACI', 512, Y + 136, 900, sans, 52);
  // Star and crescent in the proportions of the flag law; the unit is the flag's height.
  const flag = (x: number, y: number, G: number, w: number) => {
    const disc = (cx: number, r: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(x + cx * G, y + G / 2, r * G, 0, Math.PI * 2);
      g.fill();
    };
    g.fillStyle = '#d00d20';
    g.fillRect(x, y, w, G);
    disc(0.5, 0.25, '#ffffff');
    disc(0.5625, 0.2, '#d00d20');
    g.fillStyle = '#ffffff';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = Math.PI + (i * Math.PI) / 5;
      const r = (i % 2 ? 0.125 * 0.382 : 0.125) * G;
      g.lineTo(x + 0.8208 * G + Math.cos(a) * r, y + G / 2 + Math.sin(a) * r);
    }
    g.fill();
  };
  yield;
  flag(1024, Y, 512, 768);
  yield;
  // Round emblem: a ring of writing around a knot of rings.
  const [ex, ey] = [1792 + 128, Y + 128];
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(ex, ey, 126, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = g.fillStyle = '#1b4797';
  g.lineWidth = 6;
  for (const r of [121, 78]) {
    g.beginPath();
    g.arc(ex, ey, r, 0, Math.PI * 2);
    g.stroke();
  }
  g.font = sans(29);
  const around = (text: string, from: number, to: number, flip: boolean) => [...text].forEach((ch, i, l) => {
    const a = from + ((to - from) * (i + 0.5)) / l.length;
    g.save();
    g.translate(ex + Math.cos(a) * 99, ey + Math.sin(a) * 99);
    g.rotate(a + (flip ? -Math.PI / 2 : Math.PI / 2));
    g.fillText(ch, 0, 2);
    g.restore();
  });
  around('BİGA BELEDİYESİ', -Math.PI * 1.12, Math.PI * 0.12, false);
  around('1870', Math.PI * 0.62, Math.PI * 0.38, true);
  g.lineWidth = 8;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.beginPath();
    g.arc(ex + Math.cos(a) * 38, ey + Math.sin(a) * 38, 19, 0, Math.PI * 2);
    g.stroke();
  }
  g.beginPath();
  g.arc(ex, ey, 17, 0, Math.PI * 2);
  g.fill();
  LINES.forEach(([a, b, via], i) => {
    const x = i * 256;
    const y = Y + 176;
    g.fillStyle = '#fbfaf3';
    g.fillRect(x, y, 256, 179);
    g.fillStyle = '#1b4797';
    g.fillRect(x + 5, y + 5, 246, 30);
    g.fillStyle = '#ffffff';
    fit('ŞEHİR İÇİ', x + 128, y + 22, 200, sans, 22);
    g.fillStyle = '#c4141c';
    fit(a, x + 128, y + 68, 236, sans, 52);
    fit(b, x + 128, y + 117, 236, sans, 46);
    g.fillStyle = '#1b2c55';
    fit(via, x + 128, y + 158, 236, sans, 23);
  });
  g.fillStyle = '#1d4a96';
  fit('ŞEHİR İÇİ', 256, Y + 385, 470, sans, 44);
  fit('MİNİBÜS KOOP.', 256, Y + 428, 470, sans, 44);
  // Prams and wheelchairs welcome: two blue discs.
  for (const k of [0, 1]) {
    const [cx, cy] = [512 + 64 + k * 128, Y + 360 + 64];
    g.fillStyle = '#1e8fcf';
    g.beginPath();
    g.arc(cx, cy, 60, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = g.strokeStyle = '#ffffff';
    g.lineWidth = 9;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(cx + (k ? -6 : 0), cy - 36, 9, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    if (k) {
      g.moveTo(cx - 6, cy - 22);
      g.lineTo(cx - 4, cy + 6);
      g.lineTo(cx + 18, cy + 6);
      g.lineTo(cx + 28, cy + 32);
      g.moveTo(cx + 14, cy + 22);
      g.arc(cx - 6, cy + 16, 23, 0.3, Math.PI * 1.45);
    } else {
      g.moveTo(cx, cy - 20);
      g.lineTo(cx, cy + 6);
      g.lineTo(cx - 14, cy + 38);
      g.moveTo(cx, cy + 6);
      g.lineTo(cx + 14, cy + 38);
      g.moveTo(cx - 20, cy);
      g.lineTo(cx, cy - 16);
      g.lineTo(cx + 20, cy);
    }
    g.stroke();
  }
  yield;
  // The shop's red oval.
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.ellipse(300, Y + 704 + 158, 297, 155, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#c4141f';
  g.beginPath();
  g.ellipse(300, Y + 704 + 158, 289, 148, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#ffffff';
  g.save();
  g.translate(300, Y + 704 + 166);
  g.transform(1, -0.05, -0.12, 1, 0, 0);
  g.lineWidth = 5;
  g.lineJoin = 'round';
  g.strokeStyle = '#ffffff';
  g.font = '900 128px "Trebuchet MS", "Overpass Variable", sans-serif';
  const wide = Math.min(1, 486 / g.measureText('ikikapılı').width);
  g.scale(wide, 1);
  g.strokeText('ikikapılı', 0, 0);
  g.fillText('ikikapılı', 0, 0);
  g.restore();
  // Stickers.
  const S = 168;
  const R = S / 2 - 3;
  for (let i = 0; i < STICKERS; i++) {
    yield;
    const [cx, cy] = [i * S + S / 2, Y + 500 + S / 2];
    const disc = (r: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
    };
    if (i === 0) for (const [q, c] of [[1, '#123c9c'], [0.7, '#f3f6f8'], [0.47, '#58b4e6'], [0.22, '#10141c']] as const) disc(R * q, c);
    else if (i === 1) {
      g.save();
      g.beginPath();
      g.arc(cx, cy, R, 0, Math.PI * 2);
      g.clip();
      flag(cx - S * 0.68, cy - S / 2, S, S * 1.5);
      g.restore();
    } else if (i === 2) {
      g.save();
      g.translate(cx, cy);
      g.rotate(Math.PI / 4);
      g.fillStyle = '#ffd21e';
      g.fillRect(-R * 0.7, -R * 0.7, R * 1.4, R * 1.4);
      g.restore();
      g.fillStyle = '#17181a';
      fit('ARABADA', cx, cy - 14, 92, sans, 30);
      fit('BEBEK VAR', cx, cy + 18, 118, sans, 30);
    } else if (i === 3) {
      disc(R, '#ffffff');
      disc(R * 0.93, '#1b6b3a');
      g.fillStyle = '#ffffff';
      fit('BİGA', cx, cy - 6, 120, sans, 58);
      fit('17', cx, cy + 40, 60, sans, 34);
    } else if (i === 4) {
      // A tulip.
      disc(R, '#f7f3e6');
      g.fillStyle = '#c8202c';
      g.beginPath();
      g.moveTo(cx, cy + 14);
      g.bezierCurveTo(cx - 44, cy + 10, cx - 34, cy - 34, cx - 26, cy - 54);
      g.lineTo(cx - 10, cy - 30);
      g.lineTo(cx, cy - 60);
      g.lineTo(cx + 10, cy - 30);
      g.lineTo(cx + 26, cy - 54);
      g.bezierCurveTo(cx + 34, cy - 34, cx + 44, cy + 10, cx, cy + 14);
      g.fill();
      g.strokeStyle = '#2f7d4a';
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(cx, cy + 14);
      g.lineTo(cx, cy + 62);
      g.moveTo(cx, cy + 56);
      g.quadraticCurveTo(cx - 30, cy + 44, cx - 30, cy + 12);
      g.stroke();
    } else {
      disc(R, '#17181a');
      g.fillStyle = '#ffd21e';
      fit('MAŞALLAH', cx, cy + 4, 136, sans, 44);
    }
  }
}
/** Place of a sign's text in the picture: left, bottom, width, height, 0..1. */
function boxOf(what: SignAt['what'], id: string, line?: number, text = ''): Box {
  const h = hash(id);
  const px = (x: number, y: number, w: number, hh: number): Box => [(x + 0.5) / W, 1 - (y + hh - 0.5) / H, (w - 1) / W, (hh - 1) / H];
  if (what === 'sefer') return px(...markAt(cardOf(h)));
  if (what === 'rozet' || what === 'yazi') return px(...markAt(text));
  if (what === 'hedef') return px((h % 4) * 512, Math.floor((h % 12) / 4) * 64, 512, 64);
  if (what === 'soz') return px((h % 4) * 512, 192 + (Math.floor(h / 8) % 2) * 64, 512, 64);
  if (what === 'taksi') return px(0, 320, 256, 64);
  if (what === 'koop') return px(512, 320, 512, 64);
  if (what === 'ucret') return px(1024, 320, 256, 64);
  const Y = 1024;
  if (what === 'belediye') return px(0, Y, 1024, 170);
  if (what === 'bayrak') return px(1024, Y, 768, 512);
  if (what === 'arma') return px(1792, Y, 256, 256);
  if (what === 'hat') return px((line ?? h % LINES.length) * 256, Y + 176, 256, 179);
  if (what === 'sehir') return px(0, Y + 362, 512, 88);
  if (what === 'engelli') return px(512, Y + 360, 256, 128);
  if (what === 'ikikapili') return px(0, Y + 704, 600, 316);
  if (what === 'cikartma') return px((h % STICKERS) * 168, Y + 500, 168, 168);
  const i = h % PLATES;
  return px((i % 8) * 256, 384 + Math.floor(i / 8) * 56, 256, 54);
}

let atlas: THREE.CanvasTexture | null = null;
/** Phones: the lettering, seconds of work there, waits for the first cars. */
let blank = TEL.on;
export async function letter(tick: () => Promise<void> | undefined): Promise<void> {
  if (!blank) return;
  const work = drawing();
  let step = work.next();
  for (; !step.done; step = work.next()) await tick();
  blank = false;
  if (!atlas) return;
  // Another size needs another place on the graphics card.
  atlas.dispose();
  atlas.image = step.value;
  for (const [text, i] of own) write((atlas.image as HTMLCanvasElement).getContext('2d')!, text, i);
  atlas.needsUpdate = true;
}
/** Plates with words of their own, written into free places of the picture when somebody needs them. */
const own = new Map<string, number>();
const OWN = 5;
const ownAt = (i: number): [number, number] => [640 + i * 264, 1024 + 712];
function write(g: CanvasRenderingContext2D, text: string, i: number): void {
  const [x, y] = ownAt(i);
  plateOf(g, text, x, y);
}
function ownBox(text: string): Box {
  let i = own.get(text);
  if (i === undefined) {
    own.set(text, (i = own.size % OWN));
    const map = picture();
    write((map.image as HTMLCanvasElement).getContext('2d')!, text, i);
    map.needsUpdate = true;
  }
  const [x, y] = ownAt(i);
  return [(x + 0.5) / W, 1 - (y + 53.5) / H, 255 / W, 53 / H];
}
/** One picture for the game's cars and the parked ones. */
function picture(): THREE.CanvasTexture {
  if (atlas) return atlas;
  const map = (atlas = new THREE.CanvasTexture(blank ? document.createElement('canvas') : draw()));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  // The web font arrives after the first picture.
  void document.fonts?.load('700 40px "Overpass Variable"').then((f) => {
    if (!f.length || blank) return;
    map.image = draw();
    for (const [text, i] of own) write((map.image as HTMLCanvasElement).getContext('2d')!, text, i);
    map.needsUpdate = true;
  }).catch(() => undefined);
  return map;
}

/** All writing on near vehicles in one draw call. */
export class Signs {
  readonly mesh: THREE.InstancedMesh;
  private readonly uv: THREE.InstancedBufferAttribute;
  private readonly glow: THREE.InstancedBufferAttribute;
  private n = 0;
  private readonly boxes = new Map<string, Box>();
  private readonly m = new THREE.Matrix4();
  private readonly e = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly s = new THREE.Vector3();
  constructor(private readonly max = 260) {
    const geo = new THREE.PlaneGeometry(1, 1);
    this.uv = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.glow = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    geo.setAttribute('aUv', this.uv);
    geo.setAttribute('aGlow', this.glow);
    const mat = new THREE.MeshStandardMaterial({ map: picture(), roughness: 0.55, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uNight: U.uNight, uLamp: U.uLamp, uLampBox: U.uLampBox, uLampColor: U.uLampColor });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aUv; attribute float aGlow; varying float vGlow; varying vec3 vWp;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=aUv.xy+uv*aUv.zw; vGlow=aGlow;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWp=(modelMatrix*instanceMatrix*vec4(transformed,1.0)).xyz;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying float vGlow; varying vec3 vWp;${LAMP_GLSL}`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb*(vGlow+lampLight(vWp,.9));');
    };
    mat.customProgramCacheKey = () => 'tabela1';
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.frustumCulled = this.mesh.matrixAutoUpdate = false;
    this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
  }
  /** `variant` leaves out what only other variants carry, `line` picks the card of a town minibus. */
  put(base: THREE.Matrix4, sign: SignAt, id: string, lights: number, variant = 0, line?: number, plate?: string): void {
    if (this.n >= this.max || (sign.only && !((sign.only >> variant) & 1))) return;
    const i = this.n++;
    const words = sign.what === 'plaka' ? plate ?? sign.text : undefined;
    const mark = sign.what === 'rozet' || sign.what === 'yazi';
    const key = words ? `=${words}` : mark ? `${sign.what}${sign.text}` : `${sign.what}${id}|${line ?? ''}`;
    let b = this.boxes.get(key);
    if (!b) this.boxes.set(key, (b = words ? ownBox(words) : boxOf(sign.what, id, line, sign.text)));
    this.m.makeRotationFromEuler(this.e.set(sign.rx ?? 0, sign.ry, 0)).setPosition(sign.x, sign.y, sign.z).scale(this.s.set(sign.w, sign.h, 1)).premultiply(base);
    this.mesh.setMatrixAt(i, this.m);
    this.uv.setXYZW(i, ...b);
    // Boards are always lit; plates by their small lamp.
    this.glow.setX(i, sign.what === 'hedef' ? 1.1 + lights * 1.6 : sign.what === 'taksi' ? 0.15 + lights * 1.6 : mark ? 0 : lights * 0.35);
  }
  flush(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n)
      for (const a of [this.mesh.instanceMatrix, this.uv, this.glow]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, this.n * a.itemSize);
        a.needsUpdate = true;
      }
    this.n = 0;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
