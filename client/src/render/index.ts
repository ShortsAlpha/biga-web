import { Kar, karMiktari } from './kar';
import * as THREE from 'three';
import { TEL } from '../telefon/butce';
import type { Quality } from '../world/types';
import { StreetLight } from './env';
import { ADAPT, AO, BLUR, DOWN, DOWN0, FINAL, LINEAR, QUAD, UP } from './glsl';
import { Air, Mood } from './mood';
import { adopt, lightOnRoad, VIEW } from './patch';
import { Probe } from './probe';
import { programsOf } from './programs';
import { GpuTimer } from './timer';

export { VIEW } from './patch';

/** What each level costs and shows. `dusuk` draws straight to the screen; look, haze and white balance are then part of the materials. */
const LEVEL = {
  dusuk: { post: false, samples: 0, ao: null, glow: 0, probe: false },
  orta: { post: true, samples: 4, ao: { slices: 1, steps: 5, radius: 1.6, reach: 56, far: 90 }, glow: 4, probe: false },
  yuksek: { post: true, samples: 4, ao: { slices: 3, steps: 6, radius: 2, reach: 110, far: 160 }, glow: 5, probe: true },
} as const;

export interface View {
  render(dt: number, s: { hour: number; night: number; speed?: number; /** Rushing up to the map or down from it, 0..1. */ flight?: number; /** Clock of the server, ms; for the snow. */ simdi?: number; /** The camera is under a roof. */ icerde?: boolean; /** Seen from the map, 0..1: soft edges. */ soft?: number }): void;
  setSize(w: number, h: number, dpr: number): void;
  setQuality(q: Quality): void;
  dispose(): void;
  /** Own car and own figure, so that they do not show up in the reflections around them. */
  skip(things: THREE.Object3D[]): void;
  /** The light streaks at speed (`yuksek`, `orta`); on unless the player switches them off. */
  motion(on: boolean): void;
  /** Links every program the scene needs, hidden things and shadows too, without stopping the page; kept when all are ready. */
  /** `only`: nothing but these. */
  warm(say?: (share: number) => void, only?: THREE.Object3D[]): Promise<void>;
  /** For measuring and for the test page. */
  timer: GpuTimer;
  tune: { ao: number; glow: number; show: number; env: boolean; probe: boolean; old: boolean; sky: number; hemi: number; mood: boolean; /** The photo mode is open: where nothing measures the picture (`dusuk`), dusk and night are exposed longer, as a camera would do. */ photo: boolean };
}

export function createView(o: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; quality: Quality }): View {
  const { renderer, scene, camera } = o, gl = renderer.getContext() as WebGL2RenderingContext;
  gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear');
  renderer.toneMapping = THREE.CustomToneMapping; // set first, so that a world compiled later already fits
  const timer = new GpuTimer(gl), street = new StreetLight(renderer), tune = { ao: 1, glow: 1, show: 0, env: true, probe: true, old: false, sky: 0.85, hemi: 0.5, mood: true, photo: false };
  const mood = new Mood(), air = new Air(), kar = new Kar(), light = new THREE.Color(), before = new THREE.Matrix4(), then = new THREE.Vector3(1e9, 0, 0), now = new THREE.Vector3(); let streaks = true, felt = true;
  let own: { map: THREE.Texture | null; k: number } = { map: null, k: 1 }, mine: THREE.Texture | null = null; // surroundings that the world set itself
  let quality = o.quality, W = 1, H = 1, frame = 0, settled = false, night = 0;

  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const quad = new THREE.Mesh(tri); quad.frustumCulled = false; const stage = new THREE.Scene(); stage.matrixWorldAutoUpdate = false; stage.add(quad);
  const mats: THREE.ShaderMaterial[] = [];
  const pass = (fragmentShader: string, uniforms: Record<string, unknown>, defines: Record<string, string | number> = {}) => {
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: QUAD, fragmentShader, defines, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])) });
    mats.push(m); return m;
  };
  const draw = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(stage, flat); };

  // --- targets
  const half = { depthBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const, soft = { ...half, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
  let main: THREE.WebGLRenderTarget | null = null, zed: THREE.WebGLRenderTarget | null = null, aoA: THREE.WebGLRenderTarget | null = null, aoB: THREE.WebGLRenderTarget | null = null, glow: THREE.WebGLRenderTarget[] = [];
  const eyes = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { ...half, format: THREE.RedFormat, type: THREE.FloatType }));
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;

  const mLinear = pass(LINEAR, { tDepth: null, uClip: new THREE.Vector2() });
  const mAoUniforms = { tZ: null, uRay: new THREE.Vector4(), uPix: new THREE.Vector2(), uAo: new THREE.Vector4() }, mAo = pass(AO, mAoUniforms, { SLICES: 2, STEPS: 4 });
  const mBlur = pass(BLUR, { tZ: null, tAo: null, uDir: new THREE.Vector2(1, 0) });
  const mDown0 = pass(DOWN0, { tMap: null, uHot: 0 }), mDown = pass(DOWN, { tMap: null }), mUp = pass(UP, { tMap: null, uMix: 0.5 });
  mUp.blending = THREE.CustomBlending; mUp.blendSrc = THREE.SrcAlphaFactor; mUp.blendDst = THREE.OneMinusSrcAlphaFactor; mUp.transparent = true;
  const mAdapt = pass(ADAPT, { tMap: null, tOld: null, uRate: 1 });
  const mFinal = pass(FINAL, { tMap: null, tAo: white, tGlow: null, tEye: null, tZ: null, tDepth: null, uClip: new THREE.Vector2(), uSet: new THREE.Vector4(), uWb: new THREE.Vector3(1, 1, 1), uEye: new THREE.Vector4(), uSeed: 0, uShow: 0, uMood: new THREE.Vector4(), uRay: new THREE.Vector4(), uMove: new THREE.Matrix4() });

  const drop = () => { main?.depthTexture?.dispose(); for (const t of [main, zed, aoA, aoB, ...glow]) t?.dispose(); main = zed = aoA = aoB = null; glow = []; };
  const build = () => {
    drop(); settled = false; const L = LEVEL[quality]; if (!L.post) return;
    main = new THREE.WebGLRenderTarget(W, H, { ...half, depthBuffer: true, samples: L.samples, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGB10_A2' as THREE.PixelFormatGPU, type: 'UNSIGNED_INT_2_10_10_10_REV' as unknown as THREE.TextureDataType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    // Tells three to use the same programs as for the screen: tone mapping piece and sRGB curve included
    (main as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
    main.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    const w = Math.ceil(W / 2), h = Math.ceil(H / 2);
    if (L.ao) {
      zed = new THREE.WebGLRenderTarget(w, h, { ...half, format: THREE.RedFormat, type: THREE.FloatType });
      [aoA, aoB] = [0, 1].map(() => new THREE.WebGLRenderTarget(w, h, { ...half, format: THREE.RedFormat, type: THREE.UnsignedByteType })) as [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
      mAo.defines.SLICES = L.ao.slices; mAo.defines.STEPS = L.ao.steps; mAo.needsUpdate = true; mFinal.defines.WITH_AO = 1;
    } else delete mFinal.defines.WITH_AO;
    mFinal.needsUpdate = true;
    for (let i = 0, a = W, b = H; i <= L.glow; i++) { const s = i ? 2 : 4; a = Math.max(2, Math.round(a / s)); b = Math.max(2, Math.round(b / s)); glow.push(new THREE.WebGLRenderTarget(a, b, { ...soft, format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type })); }
  };

  /** Headlights: a soft warm pool that grows with the dark. The strength is set only while a picture is drawn, like the rest of the mood. */
  const pools = new Set<THREE.MeshBasicMaterial>(), spots: THREE.SpotLight[] = [];
  const headlights = (n: number, k: number) => {
    for (const m of pools) m.opacity = 0.12 + 0.2 * n + 0.4 * k; for (const l of spots) mood.hold(l, 0.05 + 0.08 * n + 0.72 * k); // `n` lamps on, `k` dark sky: the picture is exposed for the dark, so the lamp may be brighter then
  };
  /** Now and then: hand-written materials get the shared values, and labels that skipped tone mapping join it (they would glow otherwise). */
  const scan = () => { spots.length = 0; scene.traverse((q) => { if ((q as THREE.SpotLight).isSpotLight) spots.push(q as THREE.SpotLight); const m = (q as THREE.Mesh).material; if (!m) return; for (const k of Array.isArray(m) ? m : [m]) { adopt(k); if (lightOnRoad(k)) pools.add(k as THREE.MeshBasicMaterial); if (!k.toneMapped && !(k as THREE.ShaderMaterial).isShaderMaterial) { k.toneMapped = true; k.needsUpdate = true; } } }); };

  let probe: Probe | null = null, skipped: THREE.Object3D[] = [], hemi: THREE.HemisphereLight | null = null; const eye = new THREE.Vector3();
  let sun: THREE.DirectionalLight | null = null; const dir = new THREE.Vector3(), tint = new THREE.Color(), haze = new THREE.Color(), fog = new THREE.Color();
  const lamps = () => {
    if (!sun?.parent) { sun = null; scene.traverse((q) => { if (((q as THREE.DirectionalLight).isDirectionalLight || q.type === 'SunLight') && !sun) sun = q as THREE.DirectionalLight; if ((q as THREE.HemisphereLight).isHemisphereLight) hemi = q as THREE.HemisphereLight; }); }
  };
  /** `n`: lamps on, 0..1; `k`: how dark the sky itself is. Lamps come on while the sky still gives light. */
  const surroundings = (hour: number, n: number, k: number) => {
    if (sun) dir.copy(sun.position).sub(sun.target?.position ?? eye.set(0, 0, 0)).normalize();
    if (!street.horizon(scene, haze, tint)) { haze.copy((scene.fog as THREE.FogExp2 | null)?.color ?? fog.setRGB(0.6, 0.68, 0.75)); tint.setRGB(0, 0, 0); }
    const grey = haze.r * 0.3 + haze.g * 0.59 + haze.b * 0.11; haze.lerp(fog.setRGB(grey, grey, grey), 0.22); tint.multiplyScalar(1 - k);
    VIEW.set([dir.x, dir.y, dir.z, 0.00026 * (1 - 0.35 * k), tint.r, tint.g, tint.b, 1 / 110]);
    const m = LEVEL[quality].post && tune.mood && !tune.old ? 1 - k : 0; VIEW.set([1 - 0.16 * k + 0.018 * m, 1, 1 + 0.32 * k - 0.04 * m, k, 1.25, 24, 0.3 + 0.5 * k + 0.14 * m, 0, haze.r, haze.g, haze.b, 0.14], 8);
    if (scene.environment !== mine) own = { map: scene.environment, k: scene.environmentIntensity };
    if (LEVEL[quality].post && tune.env && !tune.old) { let map = street.update(scene, hour, n, sun);
      if (LEVEL[quality].probe && tune.probe) { probe ??= new Probe(renderer); probe.skip = skipped; scene.environmentIntensity = tune.sky * (1 - 0.2 * k) * (1 + 0.35 * mood.dusk); map = probe.update(scene, eye.setFromMatrixPosition(camera.matrixWorld), hour, map) ?? map; }
      if (map) { scene.environment = mine = map; scene.environmentIntensity = tune.sky * (1 - 0.2 * k) * (1 + 0.35 * mood.dusk); } }
    else if (scene.environment !== own.map) { scene.environment = own.map; scene.environmentIntensity = own.k; }
  };

  /** Links the programs of the passes in the background as soon as the view exists, so that the first picture does not wait for them. */
  const warm = () => {
    if (!LEVEL[quality].post) return; const crowd = new THREE.Scene(), last = new THREE.Scene(), old = renderer.getRenderTarget(); probe ??= new Probe(renderer); // also for the other level with passes: the game may change to it while somebody drives
    const other = Object.values(LEVEL).flatMap((l) => (l.ao ? [pass(AO, mAoUniforms, { SLICES: l.ao.slices, STEPS: l.ao.steps })] : []));
    for (const m of [...other, mLinear, mAo, mBlur, mDown0, mDown, mUp, mAdapt]) crowd.add(new THREE.Mesh(tri, m)); last.add(new THREE.Mesh(tri, mFinal));
    const lit = new THREE.BufferGeometry().copy(tri); lit.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(9), 3)); for (const m of [street.material, probe.material]) crowd.add(new THREE.Mesh(lit, m)); // drawn on shapes with normals, and that is part of a program
    renderer.setRenderTarget(eyes[0]!); const a = renderer.compileAsync(crowd, flat); renderer.setRenderTarget(null); const b = renderer.compileAsync(last, flat); renderer.setRenderTarget(old); // the last pass goes to the screen, the others into targets: three builds these differently
    Promise.all([a, b]).catch((e: unknown) => console.warn('Görüntü programları önceden derlenemedi', e));
  };

  /** The town itself: what has no finished program yet is left out for now (see programs.ts). */
  const programs = programsOf(renderer), town = () => { programs.gate = true; try { renderer.render(scene, camera); } finally { programs.gate = false; } };

  const self: View = {
    timer, tune,
    warm(say, only) { scan(); return programs.warm(scene, camera, only ? ({ traverse: (f: (o: THREE.Object3D) => void) => only.forEach(f) } as unknown as THREE.Object3D) : scene, say, true); },
    render(dt, s) {
      timer.collect(); if (frame++ % 120 === 0) scan();
      night = s.night; const L = LEVEL[quality], exp = Math.abs(renderer.toneMappingExposure) || 1, auto = renderer.autoClear;
      renderer.toneMapping = THREE.CustomToneMapping;
      lamps(); const soul = L.post && tune.mood && !tune.old; if (soul !== felt) { felt = soul; street.renew(); probe?.renew(); }
      const sky = street.sky(scene), dark = sky ? mood.look((sky.sun!.value as THREE.Vector3).y) : night; mood.apply(sky, sun, hemi, soul, !tune.old); const yagan = karMiktari(s.simdi ?? Date.now()); if (yagan > 0) mood.kapali(sky, sun, hemi, yagan, dark); if (!tune.old) headlights(night, dark); const speed = s.speed ?? 0; if (probe) probe.stride = speed > 6 ? 32 : 9;
      air.points.visible = soul && night < 0.6 && camera.matrixWorld.elements[13]! < 130; /* not in the picture from high above */ if (air.points.visible) { const w = sun as THREE.DirectionalLight | null; light.setRGB(0.22, 0.22, 0.23); if (w) { fog.copy(w.color).multiplyScalar(w.intensity * 0.17); light.add(fog); } air.update(dt, H, light); }
      kar.points.visible = yagan > 0 && !s.icerde && camera.matrixWorld.elements[13]! < 160; if (kar.points.visible) { const g = 0.95 - 0.62 * night; light.setRGB(g, g * 1.02, g * 1.07); kar.update(dt, H, light, yagan); }
      const h = hemi as THREE.HemisphereLight | null, lit = h?.intensity ?? 0; if (h && L.post && mine && !tune.old) h.intensity = lit * tune.hemi; // the surroundings give most of the soft light now
      timer.time('ortam', () => surroundings(s.hour, night, dark)); if (yagan > 0) { VIEW[20] = yagan; VIEW[3]! *= 1 + 4 * yagan; for (let i = 0; i < 3; i++) { VIEW[4 + i]! *= 1 - 0.95 * yagan; VIEW[16 + i]! *= 1 - yagan * (0.46 - 0.05 * i); } VIEW[8]! *= 1 - 0.07 * yagan; VIEW[10]! *= 1 + 0.12 * yagan; } else VIEW[20] = 0; VIEW[21] = 0;
      if (tune.old) { VIEW[3] = 0; VIEW[12] = 0; VIEW[15] = 1; } if (!L.post || !main || tune.old) { renderer.setRenderTarget(null); renderer.toneMappingExposure = exp * (tune.old ? 1 : tune.photo ? (1 + 1.3 * dark) * (1 + 0.9 * mood.dusk) : TEL.on ? (1 + dark) * (1 + 0.75 * mood.dusk) /* a small screen, often outdoors, and nothing that adapts to the dark */ : (1 - 0.3 * dark) * (1 + 0.3 * mood.dusk)); timer.time('sahne', town); renderer.toneMappingExposure = exp; mood.restore(); return; }
      renderer.toneMappingExposure = -exp; renderer.setRenderTarget(main); timer.time('sahne', town); renderer.toneMappingExposure = exp; if (h) h.intensity = lit; mood.restore();

      renderer.autoClear = false; const n = camera.near, f = camera.far, ty = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom, F = mFinal.uniforms;
      if (L.ao && zed && aoA && aoB && tune.ao > 0) {
        const a = L.ao; mLinear.uniforms.tDepth!.value = main.depthTexture; (mLinear.uniforms.uClip!.value as THREE.Vector2).set(n, f); timer.time('derinlik', () => draw(mLinear, zed));
        const u = mAo.uniforms; u.tZ!.value = zed.texture; (u.uRay!.value as THREE.Vector4).set(ty * camera.aspect, ty, 1 / W, 1 / H); (u.uPix!.value as THREE.Vector2).set(zed.height / (2 * ty), (a.reach * zed.height) / 540); (u.uAo!.value as THREE.Vector4).set(a.radius, a.far, 0, 0); timer.time('ortulme', () => draw(mAo, aoA));
        timer.time('yumusatma', () => { const b = mBlur.uniforms, d = b.uDir!.value as THREE.Vector2; b.tZ!.value = zed!.texture; b.tAo!.value = aoA!.texture; d.set(1, 0); draw(mBlur, aoB); b.tAo!.value = aoB!.texture; d.set(0, 1); draw(mBlur, aoA); });
      }
      timer.time('isilti', () => {
        mDown0.uniforms.tMap!.value = main!.texture; mDown0.uniforms.uHot!.value = 0.6 + 2.6 * night; draw(mDown0, glow[0]!);
        for (let i = 1; i < glow.length; i++) { mDown.uniforms.tMap!.value = glow[i - 1]!.texture; draw(mDown, glow[i]!); }
        eyes.reverse(); mAdapt.uniforms.tMap!.value = glow[Math.min(3, glow.length - 1)]!.texture; mAdapt.uniforms.tOld!.value = eyes[1]!.texture; mAdapt.uniforms.uRate!.value = settled ? 1 - Math.exp(-Math.min(dt, 0.1) / 0.9) : 1; settled = true; draw(mAdapt, eyes[0]!);
        for (let i = glow.length - 1; i > 0; i--) { mUp.uniforms.tMap!.value = glow[i]!.texture; mUp.uniforms.uMix!.value = 0.62; draw(mUp, glow[i - 1]!); }
      });
      F.tMap!.value = main.texture; F.tDepth!.value = main.depthTexture; F.tZ!.value = zed?.texture ?? white; F.tAo!.value = aoA?.texture ?? white; F.tGlow!.value = glow[0]!.texture; F.tEye!.value = eyes[0]!.texture; (F.uClip!.value as THREE.Vector2).set(n, f);
      (F.uSet!.value as THREE.Vector4).set(tune.ao, (0.035 + 0.075 * night) * tune.glow, 0.28 - 0.16 * dark, dark); (F.uWb!.value as THREE.Vector3).set(VIEW[8]!, VIEW[9]!, VIEW[10]!);
      (F.uEye!.value as THREE.Vector4).set(-1.75 - 2.65 * dark, -0.4 - 0.95 * dark, 0.6 - 0.55 * dark + 0.25 * mood.dusk, 0.5 + 0.1 * dark); F.uSeed!.value = frame % 61; F.uShow!.value = tune.show; // key brightness, darkest and brightest correction in stops, share of the difference that is made up
      // How the picture has moved since the last one, scaled to a shutter of 1/280 s, whatever the frame rate; nothing after a jump
      now.setFromMatrixPosition(camera.matrixWorld); const move = F.uMove!.value as THREE.Matrix4, rush = streaks && soul && speed > 7 && now.distanceTo(then) < 4 ? Math.min(1, (speed - 7) / 9) * Math.min(1, 0.0036 / Math.max(dt, 0.001)) : 0;
      move.multiplyMatrices(before, camera.matrixWorld); before.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); then.copy(now);
      (F.uRay!.value as THREE.Vector4).set(ty * camera.aspect, ty, 0, 0); (F.uMood!.value as THREE.Vector4).set(mood.gold, mood.evening, soul ? 1 + mood.clear : 0, rush);
      timer.time('birlestirme', () => draw(mFinal, null));
      renderer.autoClear = auto;
    },
    setSize(w, h, dpr) {
      renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); const s = renderer.getDrawingBufferSize(new THREE.Vector2()), a = Math.max(2, s.x), b = Math.max(2, s.y);
      if (a === W && b === H && (main || !LEVEL[quality].post)) return; W = a; H = b; build();
    },
    setQuality(q) { if (q === quality && (main || !LEVEL[q].post)) return; quality = q; scene.environment = null; build(); warm(); },
    skip(things) { skipped = things; },
    motion(on) { streaks = on; },
    dispose() { drop(); air.dispose(); kar.dispose(); probe?.dispose(); for (const e of eyes) e.dispose(); for (const m of mats) m.dispose(); tri.dispose(); white.dispose(); street.dispose(); },
  };
  scene.add(air.points, kar.points); air.points.visible = false; // from the start, so that its program is linked with the town's
  const s = renderer.getDrawingBufferSize(new THREE.Vector2()); W = Math.max(2, s.x); H = Math.max(2, s.y); build(); warm();
  if (new URLSearchParams(location.search).has('olcum')) (window as unknown as { __goruntu: View }).__goruntu = self; // ?olcum=1: timings and parts of the picture from the console
  return self;
}
