import * as THREE from 'three';
import { isLook, type Look } from '@shared/look';
import { applyPose, newPose, poseOf } from '../models/human';
import { dress, type Dressed } from './dress';
import type { Kare, LookPreview } from './index';

/** Height looked at and height of the piece that is seen, in metres, for a figure of 1.76 m. */
const VIEW: Record<Kare, [at: number, tall: number]> = { tam: [0.9, 2.05], bas: [1.62, 0.44], ust: [1.28, 0.95], alt: [0.55, 1.15], ayak: [0.13, 0.42], arka: [1.2, 1.05], yan: [1.6, 0.52] };
/** How far the figure is turned in a picture. */
const TURN: Partial<Record<Kare, number>> = { arka: Math.PI - 0.5, yan: 1.05 };
const FOV = 24;

export function preview(canvas: HTMLCanvasElement): LookPreview {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const key = new THREE.DirectionalLight(0xfff0dc, 2.7);
  key.position.set(-1.6, 2.6, -3);
  const rim = new THREE.DirectionalLight(0xbfd8ff, 2.2);
  rim.position.set(2.4, 2.2, 2.6);
  scene.add(key, rim, new THREE.HemisphereLight(0xeaf2f6, 0x6f6458, 1.25));
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 30);
  const pose = newPose();
  let now: { look: Look; d: Dressed } | null = null;
  let want: Look | null = null;
  let kare: Kare = 'tam';
  const at = { y: VIEW.tam[0], tall: VIEW.tam[1] };
  let yaw = 0.35;
  let touched = performance.now();
  let gone = false;
  let last = performance.now();
  /** Pictures still to be taken. Building a person takes a moment, so it is done one after the other, and the live figure goes first. */
  const jobs: { id: string; run: () => Promise<void>; drop: (e: Error) => void }[] = [];
  let working = false;
  const pictures = new Map<string, Promise<string>>();
  const blobs: string[] = [];

  const aim = (y: number, tall: number, aspect: number) => {
    camera.aspect = aspect;
    const d = tall / 2 / Math.tan((FOV * Math.PI) / 360);
    camera.position.set(0, y + d * 0.06, -d);
    camera.lookAt(0, y, 0);
    camera.updateProjectionMatrix();
  };
  /** Only the last look asked for counts. */
  const load = async () => {
    const look = want;
    if (!look) return;
    try {
      const d = await dress(look);
      if (gone || want !== look) return d.dispose();
      if (now) scene.remove(now.d.mesh), now.d.dispose();
      now = { look, d };
      scene.add(d.mesh);
    } catch (e) {
      console.error('Karakter çizilemedi', e);
      if (want === look) want = null;
    }
  };
  const work = async () => {
    if (working) return;
    working = true;
    while (!gone) {
      if (want && now?.look !== want) {
        await load();
        continue;
      }
      const j = jobs.shift();
      if (!j) break;
      await j.run();
    }
    working = false;
  };
  const frame = () => {
    if (gone) return;
    requestAnimationFrame(frame);
    const t = performance.now();
    const dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!now || !w || !h) return;
    const size = renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h) renderer.setSize(w, h, false);
    // Whole it turns round and round; what one looks at closely only sways, so that it stays in view.
    if (t - touched > 4000) yaw += kare === 'tam' ? dt * 0.25 : ((TURN[kare] ?? 0.2) + 0.5 * Math.sin((t - touched - 4000) / 1900) - yaw) * (1 - Math.exp(-1.6 * dt));
    const k = 1 - Math.exp(-7 * dt);
    at.y += (VIEW[kare][0] - at.y) * k;
    at.tall += (VIEW[kare][1] - at.tall) * k;
    now.d.mesh.rotation.y = yaw;
    applyPose(now.d.bones, poseOf('dur', t / 1000, pose));
    aim(at.y, Math.max(at.tall, (at.tall * 0.55 * h) / w), w / h);
    renderer.render(scene, camera);
  };
  requestAnimationFrame(frame);

  return {
    show(look, k) {
      if (k && k !== kare) (yaw = TURN[k] ?? 0.35), (touched = performance.now());
      if (k) kare = k;
      if (!isLook(look)) return;
      want = look;
      void work();
    },
    turn(radians) {
      yaw += radians;
      touched = performance.now();
    },
    picture(look, k, width, height) {
      const id = `${look}|${k}|${width}x${height}`;
      let p = pictures.get(id);
      if (p) return p;
      p = new Promise<string>((done, fail) => {
        const run = async () => {
          if (gone || !isLook(look)) throw new Error('Önizleme kapandı');
          const d = await dress(look);
          if (gone) return d.dispose();
          // Drawn beside the live figure and copied away before the browser shows anything.
          const old = renderer.getSize(new THREE.Vector2());
          if (now) now.d.mesh.visible = false;
          scene.add(d.mesh);
          d.mesh.rotation.y = TURN[k] ?? 0.32;
          applyPose(d.bones, poseOf('dur', 0.4, pose));
          renderer.setSize(width, height, false);
          aim(VIEW[k][0], Math.max(VIEW[k][1], (VIEW[k][1] * 0.55 * height) / width), width / height);
          renderer.render(scene, camera);
          const c = document.createElement('canvas');
          c.width = canvas.width;
          c.height = canvas.height;
          c.getContext('2d')!.drawImage(canvas, 0, 0);
          scene.remove(d.mesh);
          d.dispose();
          if (now) now.d.mesh.visible = true;
          renderer.setSize(old.x, old.y, false);
          const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
          if (!blob) throw new Error('Resim yapılamadı');
          const url = URL.createObjectURL(blob);
          blobs.push(url);
          done(url);
        };
        jobs.push({ id, drop: fail, run: () => run().catch(fail) });
      });
      pictures.set(id, p);
      void work();
      return p;
    },
    forget() {
      for (const j of jobs.splice(0)) pictures.delete(j.id), j.drop(new Error('Resme gerek kalmadı'));
    },
    dispose() {
      gone = true;
      for (const j of jobs.splice(0)) j.drop(new Error('Önizleme kapandı'));
      if (now) now.d.dispose();
      for (const b of blobs) URL.revokeObjectURL(b);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
