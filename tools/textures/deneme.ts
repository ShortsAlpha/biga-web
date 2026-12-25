// Malzeme deneme sayfası: her malzeme duvarda ve zeminde, güneşte. window.shot({...}) bir kare çizer.
import * as THREE from 'three';
import { loadPbr, PBR, pbrGlsl, pbrUniforms, type PbrSet } from '../../client/src/world/pbr';
const q = new URLSearchParams(location.search), W = innerWidth, H = innerHeight;
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c') as HTMLCanvasElement, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = false;
const names = q.get('n')?.split(',') ?? Object.keys(PBR), res = Number(q.get('res') ?? 1024) as 512 | 1024;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#a9bfd0');
const sun = new THREE.DirectionalLight('#fff1dc', 3.2), sky = new THREE.HemisphereLight('#bcd3ea', '#8a8071', 1.5); scene.add(sun, sky);
const w = window as unknown as Record<string, unknown>;
let long = 0; let last = performance.now(); const beat = () => { const t = performance.now(); long = Math.max(long, t - last); last = t; setTimeout(beat, 0); }; beat();
const t0 = performance.now(); let set: PbrSet;
const FREE = names.map((n) => (PBR[n]!.free ? 'true' : 'false'));
function mat(l: number, o: { free: boolean; tint?: string; dirt: number; wet: number; macro: number; wall: boolean; b?: number; plain?: boolean }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, pbrUniforms(set), { uTint: { value: new THREE.Color(o.tint ?? '#fff') } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;');
    const call = (k: number) => `${o.free && PBR[names[k]!]!.free ? 'pbrFree' : 'pbrAt'}(${k}, p, dx, dy)`;
    s.fragmentShader = `varying vec3 vW; uniform vec3 uTint; vec3 gN;\n${pbrGlsl(set.layer)}\n` + s.fragmentShader
      .replace('#include <map_fragment>', `vec2 p = ${o.wall ? 'vec2(vW.x, vW.y)' : 'vec2(vW.x, -vW.z)'}, dx = dFdx(p), dy = dFdy(p); Pbr s = ${call(l)};
        ${o.b != null ? `s = pbrMix(s, ${call(o.b)}, smoothstep(-1.0, 1.0, vW.x + (pbrNoise(p * 1.3) - 0.5) * 1.5));` : ''} ${o.tint ? `s.color = pbrTint(s, ${l}, uTint);` : ''}
        ${o.macro ? `pbrMacro(s, vW.xz + vW.y * 0.7, ${o.macro.toFixed(2)});` : ''} ${o.dirt ? `pbrWallDirt(s, p, vW.y, vW.y < 1.6 ? 1.6 - vW.y : -1.0, ${o.dirt.toFixed(2)});` : ''} ${o.wet ? `pbrWet(s, ${o.wet.toFixed(2)}, ${o.wall ? '0.0' : '1.0'});` : ''}
        diffuseColor.rgb = s.color;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = s.rough;').replace('#include <normal_fragment_maps>', 'normal = pbrView(s, normal, -vViewPosition, p, 1.0);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= s.ao; reflectedLight.directDiffuse *= mix(1.0, s.ao, 0.35); reflectedLight.indirectSpecular *= s.ao;');
  };
  m.customProgramCacheKey = () => JSON.stringify([l, o]); return m;
}
const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 14).translate(0, 7, 0)), floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2).translate(0, 0, 30)); scene.add(wall, floor);
const cam = new THREE.PerspectiveCamera(55, 1, 0.05, 300);
/** Hücreler: {n, wall, d (uzaklık), sun: 'yuksek'|'alcak', ...} ızgarada çizilir. */
w.shot = (cells0: Record<string, any>[], cols: number) => {
  const cells = (w.cells as Record<string, any>[] | null) ?? cells0; w.cells = null;
  const cw = Math.floor(W / cols), rows = Math.ceil(cells.length / cols), ch = Math.floor(H / rows); renderer.setScissorTest(true);
  document.querySelectorAll('b').forEach((e) => e.remove());
  cells.forEach((c, i) => {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch, l = set.layer[c.n]!, isWall = c.wall ?? true;
    const M = c.M ?? mat(l, { free: c.free ?? true, tint: c.tint, dirt: c.dirt ?? 0, wet: c.wet ?? 0, macro: c.macro ?? 0, wall: isWall, b: c.b ? set.layer[c.b] : undefined });
    wall.visible = isWall; floor.visible = !isWall; (isWall ? wall : floor).material = M;
    const d = c.d ?? 1.2; cam.aspect = cw / ch;
    if (isWall) { cam.position.set(d * 0.35, Math.min(1.6, 0.6 + d * 0.4), d); cam.lookAt(0, c.y ?? Math.min(1.4 + d * 0.12, 4), 0); sun.position.set(-3, 2.6, c.low ? 0.7 : 3); }
    else { cam.position.set(0, c.eye ?? 1.6, d + 2); cam.lookAt(0, 0, c.eye ? 2 : 2 - d * 0.2); sun.position.set(-4, c.low ? 0.9 : 5, 1.5); }
    if (c.grazing) { cam.position.set(-6, 1.6, 0.8); cam.lookAt(6, 2, 0); }
    cam.updateProjectionMatrix(); sun.intensity = c.low ? 2.6 : 3.2;
    renderer.setViewport(x, H - y - ch, cw, ch); renderer.setScissor(x, H - y - ch, cw, ch); renderer.render(scene, cam);
    const b = document.createElement('b'); b.textContent = c.t ?? `${c.n} ${d} m${c.low ? ' alçak güneş' : ''}`; b.style.cssText = `position:fixed;left:${x + 4}px;top:${y + 3}px;font:12px sans-serif;color:#fff;text-shadow:0 0 3px #000`; document.body.append(b); M.dispose();
  });
  return renderer.getContext().getError();
};
/** Oyunun şimdiye kadarki tuval dokusu, yan yana karşılaştırma için: { eski: ['zemin', no] | ['bina', 'PLASTER'] }. */
async function oldMat([kind, key]: [string, string | number], tint: string | undefined, wallK: boolean) {
  let d: Uint8Array, m: number, n: number;
  if (kind === 'zemin') { const T = await import('../../client/src/world/textures'); d = T.paintTile(key as number).color; m = T.TILE_M[key as number]!; n = T.TILE; }
  else { const T = await import('../../client/src/world/buildings/textures'), L = await import('../../client/src/world/buildings/layers'); d = T.paintLayer((L.LAYER as Record<string, number>)[key]!, 512); m = (L.SIZE as Record<string, number>)[key]!; n = 512; }
  const ch = d.length / n / n, o = new Uint8Array(n * n * 4).fill(255); for (let i = 0; i < n * n; i++) for (let k = 0; k < 3; k++) o[i * 4 + k] = d[i * ch + k]!;
  const t = new THREE.DataTexture(o, n, n); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 16; t.repeat.set(wallK ? 60 / m : 60 / m, wallK ? -14 / m : 60 / m); t.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map: t, color: tint ?? '#fff', roughness: 0.93 });
}
w.prep = async (cells: Record<string, any>[]) => { for (const c of cells) if (c.eski) c.M = await oldMat(c.eski, c.tint, c.wall ?? true); (w.cells as unknown) = cells; };
w.fps = (n: string, wallK: boolean) => { const M = mat(set.layer[n]!, { free: true, dirt: 1, wet: 0.3, macro: 1, wall: wallK }); wall.visible = wallK; floor.visible = !wallK; (wallK ? wall : floor).material = M; cam.aspect = W / H; cam.position.set(0, 1.6, 5); cam.lookAt(0, wallK ? 2 : 0, 0); cam.updateProjectionMatrix(); renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H); const gl = renderer.getContext(), px = new Uint8Array(4); renderer.render(scene, cam); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now(); for (let i = 0; i < 40; i++) { renderer.render(scene, cam); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return (performance.now() - t) / 40; };
long = 0; set = await loadPbr(names, { res, renderer }); w.first = Math.round(performance.now() - t0);
w.bir = () => ({ first: w.first, ms: Math.round(performance.now() - t0), long: Math.round(long) });
void set.ready.then(() => { w.done = { first: w.first, all: Math.round(performance.now() - t0), long: Math.round(long), mb: +(set.bytes / 1048576).toFixed(1), layers: names.length, free: FREE.length, gl: renderer.getContext().getError() }; });
