import * as THREE from 'three';
import { decode } from '@shared/look';
import { part } from '../yukle';
import { clamp, ease, random } from './math';
import { plain } from './look/plain';
import { strike, type PoseName } from './pozlar';
import { BOTTOM, FACE } from './models/body/paint';
import { seatPose, sip } from '../world/interiors/poses';
import type { Level } from './models/body/figure';
import { SIT_DROP, applyPose, buildPerson, mixPose, newPose, poseOf, randomLook, stride, type Look, type Move, type Pose } from './models/human';

/** A friend looks the same on every screen: the chosen colour is what he wears, the rest follows from the name. */
export function lookOf(name: string, color: string, woman = false): Look {
  let h = 7;
  for (const c of name) h = (Math.imul(h, 31) + c.codePointAt(0)!) >>> 0;
  const rnd = random(h);
  let look = randomLook(rnd);
  // Man or woman is what the player chose. A scarf, a cap or old age is for them to say, not for a hash.
  while (look.style !== (woman ? 1 : 0) || look.wear.face === FACE.yasli || look.wear.bottom === BOTTOM.etek) look = randomLook(rnd);
  return { ...look, top: color, size: 1, shape: { ...look.shape, fat: clamp(look.shape.fat, -0.3, 0.25) } };
}

/** A person with a name tag that walks, runs, jumps, stands and sits. */
export class Avatar {
  readonly group = new THREE.Group();
  private mesh: THREE.SkinnedMesh;
  private bones: THREE.Bone[];
  private free: () => void;
  /** The code asked for last; clothes that arrive after others were chosen are not put on. */
  private code = '';
  private gone = false;
  private readonly pose: Pose = newPose();
  private readonly want: Pose = newPose();
  private phase = 0;
  private time = Math.random() * 10;
  private fresh = true;
  readonly tag: THREE.Sprite;
  /** Steps since the last frame that touch the ground, for the sound. */
  stepped = false;
  move: Move = 'dur';
  /** For a picture or a greeting: held while standing, whoever walks lets go of it. */
  posing: PoseName | null = null;

  /** `lit` gets every material this person is drawn with before it is shown. */
  constructor(name: string, color: string, woman = false, look?: string, private readonly lit: (m: THREE.Material) => void = () => {}, level: Level = 2) {
    const known = decode(look);
    const p = buildPerson(known ? plain(known) : lookOf(name, color, woman), level);
    this.mesh = p.mesh;
    this.bones = p.bones;
    this.free = () => release(p.mesh);
    lit(p.mesh.material as THREE.Material);
    this.group.add(this.mesh);
    if (known) void this.dress(look!);
    this.tag = nameTag(name, color);
    this.tag.position.y = 2.05;
    this.group.add(this.tag);
  }

  /** Clothes, hair and face of a code. They are fetched when the first player needs them; until then he stands there as he is. */
  async dress(look: string): Promise<void> {
    if (this.gone || look === this.code) return;
    this.code = look;
    try {
      const { dress } = await part(() => import('./look/dress'));
      const d = await dress(look, this);
      if (!d) return;
      if (this.gone || this.code !== look) return d.dispose();
      this.lit(d.mesh.material as THREE.Material);
      d.mesh.visible = this.mesh.visible;
      d.mesh.castShadow = this.mesh.castShadow;
      d.mesh.position.copy(this.mesh.position);
      applyPose(d.bones, this.pose);
      this.group.remove(this.mesh);
      this.free();
      this.mesh = d.mesh;
      this.bones = d.bones;
      this.free = d.dispose;
      this.group.add(this.mesh);
    } catch (e) {
      // An update of the site may have taken the file away; he keeps what he has on.
      if (this.code === look) this.code = '';
      console.warn('Kıyafet yüklenemedi', e);
    }
  }

  update(dt: number, move: Move, speed: number, steer = 0): void {
    this.time += dt;
    this.move = move;
    const before = Math.floor(this.phase / Math.PI);
    this.phase += (speed / stride(speed)) * Math.PI * 2 * dt;
    this.stepped = (move === 'yuru' || move === 'kos') && Math.floor(this.phase / Math.PI) !== before;
    if (this.posing && move === 'dur') strike(this.want, this.posing, this.time);
    else poseOf(move, move === 'yuru' || move === 'kos' ? this.phase : this.time, this.want, steer, move === 'yuru' ? 0.62 + speed * 0.19 : move === 'kos' ? 0.55 + speed * 0.075 : 1);
    mixPose(this.pose, this.want, this.fresh ? 1 : ease(move === 'zipla' ? 16 : 13, dt));
    this.fresh = false;
    applyPose(this.bones, this.pose);
  }
  /** On a chair with the feet on the floor; `tall` is a bar stool. Now and then a sip of coffee. */
  chair(dt: number, tall: boolean): void {
    this.time += dt;
    this.move = 'otur';
    this.stepped = false;
    seatPose(this.want, this.time, sip(this.time), tall);
    mixPose(this.pose, this.want, this.fresh ? 1 : ease(9, dt));
    this.fresh = false;
    applyPose(this.bones, this.pose);
  }
  get material(): THREE.Material {
    return this.mesh.material as THREE.Material;
  }
  /** Sitting bodies hang from the seat instead of standing on the ground. */
  sit(on: boolean): void {
    const y = on ? -SIT_DROP : 0;
    if (this.mesh.position.y !== y) this.fresh = true;
    this.mesh.position.y = y;
    this.tag.position.y = on ? 1.35 : 2.05;
  }
  /** Tags keep a readable size: close ones real, far ones no smaller than a few pixels. */
  label(distance: number, show: boolean): void {
    this.tag.visible = show && distance < 260;
    if (!this.tag.visible) return;
    const s = clamp(distance * 0.042, 0.14, 9);
    const r = this.tag.userData.ratio as number;
    this.tag.scale.set(s * r, s, 1);
    this.tag.material.opacity = distance > 200 ? (260 - distance) / 60 : 1;
  }
  shadow(on: boolean): void {
    this.mesh.castShadow = on;
  }
  body(on: boolean): void {
    this.mesh.visible = on;
  }
  dispose(): void {
    this.gone = true;
    this.free();
    this.tag.material.map?.dispose();
    this.tag.material.dispose();
    this.group.removeFromParent();
  }
}

const release = (m: THREE.SkinnedMesh): void => {
  m.geometry.dispose();
  (m.material as THREE.Material).dispose();
  m.skeleton.dispose();
};

function nameTag(name: string, color: string): THREE.Sprite {
  const c = document.createElement('canvas');
  const font = '700 44px "Overpass Variable", sans-serif';
  let g = c.getContext('2d')!;
  g.font = font;
  const w = Math.ceil(g.measureText(name).width) + 64;
  c.width = w;
  c.height = 64;
  g = c.getContext('2d')!;
  g.font = font;
  g.fillStyle = 'rgba(12,18,26,0.62)';
  g.beginPath();
  g.roundRect(0, 0, w, 64, 14);
  g.fill();
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(12, 14, 12, 36, 4);
  g.fill();
  g.fillStyle = '#fff';
  g.textBaseline = 'middle';
  g.fillText(name, 38, 35);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: false, fog: false }));
  s.userData.ratio = w / 64;
  s.center.set(0.5, 0);
  s.renderOrder = 10;
  return s;
}
