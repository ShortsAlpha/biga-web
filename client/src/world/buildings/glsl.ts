// MeshStandardMaterial / MeshLambertMaterial içine eklenen parçalar.
export const VERT_HEAD = /* glsl */ `
attribute vec4 aColor; attribute vec4 aData; attribute vec4 aFac;
varying vec4 bCol; flat varying vec3 bDat; varying float bAo; flat varying vec4 bFac; varying vec2 bUv; varying vec3 bPos; varying vec3 bNor;
#ifdef FAR
uniform sampler2D uNearMask; attribute vec2 aCell;
#endif
`;
export const VERT_BODY = /* glsl */ `
bCol = aColor; bDat = aData.xyz; bAo = aData.w / 255.0; bFac = aFac; bUv = uv; bPos = (modelMatrix * vec4(position, 1.0)).xyz; bNor = normal;
`;
/** Yakın sürümü çizilen hücrelerin uzak binaları tepe noktasında yok edilir. */
export const VERT_FAR = /* glsl */ `
#ifdef FAR
if (texelFetch(uNearMask, ivec2(aCell + 0.5), 0).r > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 0.0);
#endif
`;
export const FRAG_HEAD = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uTex; uniform sampler2DArray uRel; uniform sampler2D uSdf; uniform float uNight; uniform float uDusk; uniform float uLitFrac; uniform float uClock; uniform vec3 uSky; uniform vec3 uHorizon; uniform sampler2D uLamp; uniform vec4 uLampBox; uniform vec3 uLampColor;
#ifdef HAS_PBR
uniform vec4 uPbrMap[SURFACES]; // x, z iki aday katman (-1 yok), y bizim karonun boyu (m), w: bit 0/1 aday tekrar kırılabilir, 4 ve üstü ikinci adayın payı x16
#endif
varying vec4 bCol; flat varying vec3 bDat; varying float bAo; flat varying vec4 bFac; varying vec2 bUv; varying vec3 bPos; varying vec3 bNor;
vec3 toLin(vec3 c) { return pow(c, vec3(2.2)); }
float cellHash(ivec2 c, int seed) {
  uint h = uint(c.x) * 374761393u + uint(c.y) * 668265263u + uint(seed) * 1274126177u;
  h = (h ^ (h >> 13)) * 1274126177u; h = h ^ (h >> 16);
  return float(h & 0xffffu) / 65536.0;
}
float vnoise(vec2 p) { ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(cellHash(i, 7), cellHash(i + ivec2(1, 0), 7), f.x), mix(cellHash(i + ivec2(0, 1), 7), cellHash(i + ivec2(1, 1), 7), f.x), f.y); }
vec3 lampCol(float h) { return mix(vec3(1.0, 0.62, 0.28), vec3(0.95, 0.92, 0.82), smoothstep(0.35, 0.95, h)) * (0.35 + 0.95 * fract(h * 7.3)); }
float seg7(vec2 p, int n) { // yedi parçalı rakam, p 0..1
  int m[10] = int[10](63, 6, 91, 79, 102, 109, 125, 7, 127, 111); int b = m[clamp(n, 0, 9)]; float t = 0.15, r = 0.0, h = step(0.16, p.x) * step(p.x, 0.84);
  if ((b & 1) != 0) r = max(r, h * step(1.0 - t, p.y)); if ((b & 8) != 0) r = max(r, h * step(p.y, t)); if ((b & 64) != 0) r = max(r, h * step(abs(p.y - 0.5), t * 0.5));
  float up = step(0.55, p.y) * step(p.y, 0.95), dn = step(0.05, p.y) * step(p.y, 0.45), ri = step(1.0 - t * 1.6, p.x), le = step(p.x, t * 1.6);
  if ((b & 2) != 0) r = max(r, up * ri); if ((b & 4) != 0) r = max(r, dn * ri); if ((b & 16) != 0) r = max(r, dn * le); if ((b & 32) != 0) r = max(r, up * le);
  return r * step(0.0, p.x) * step(p.x, 1.0);
}
float gGlass; float gRough; vec3 gEmis; vec3 gNw;
vec4 sub4(vec2 q, float v, float layer, vec2 dx, vec2 dy) {
  vec2 o = vec2(mod(v, 2.0), floor(v * 0.5)); q = clamp(q, 0.012, 0.988);
  return textureGrad(uTex, vec3((o + q) * 0.5, layer), dx * 0.5, dy * 0.5);
}
vec2 subRel(vec2 q, float v, float layer, vec2 dx, vec2 dy) {
  vec2 o = vec2(mod(v, 2.0), floor(v * 0.5)); q = clamp(q, 0.012, 0.988);
  return textureGrad(uRel, vec3((o + q) * 0.5, layer), dx * 0.5, dy * 0.5).rg * 2.0 - 1.0;
}
/** Teğet uzayı eğimini (sağ, yukarı) dünya normaline çevirir; uv türevinden teğet kurar. */
vec3 bend(vec3 N, vec2 s) {
  vec3 a = dFdx(bPos), b = dFdy(bPos); vec2 u = dFdx(bUv), v = dFdy(bUv); vec3 bp = cross(b, N), ap = cross(N, a);
  vec3 T = bp * u.x + ap * v.x, B = bp * u.y + ap * v.y; float m = max(dot(T, T), dot(B, B)); if (m < 1e-20) return N;
  float k = inversesqrt(m); return normalize(N * sqrt(max(0.05, 1.0 - dot(s, s))) + (T * s.x + B * s.y) * k);
}
#ifdef HAS_PBR
/** pbrAt ile pbrFree tek gövdede: her biri ayrı çağrılınca gölgelendirici iki kat uzun derlenir. */
Pbr wallTap(int l, vec2 p, vec2 dx, vec2 dy, bool fre) {
  float k = 1.0 / PBR_M[l], f = 0.0; vec2 uv = p * k, oa = vec2(0.0), ob = vec2(0.0);
  if (fre) { float v = (pbrNoise(uv * 0.83 + float(l) * 7.7) * 0.7 + pbrNoise(uv * 2.1) * 0.3) * 8.0, i = floor(v); f = v - i; oa = fract(sin(vec2(3.0, 7.0) * (i + 1.0)) * 43.7); ob = fract(sin(vec2(3.0, 7.0) * (i + 2.0)) * 43.7); }
  Pbr a = pbrTap(l, uv + oa, dx * k, dy * k); if (f < 0.25) return a;
  Pbr b = pbrTap(l, uv + ob, dx * k, dy * k); return pbrLerp(a, b, smoothstep(0.3, 0.95, f + 0.25 * (b.h - a.h) * step(0.3, f) * (1.0 - f) * 2.0));
}
#endif
/** Tekrarlı yüzey: renk (ortalaması 1), kabartma eğimi, pürüzlülük, örtülme. */
void surf(float layer, vec2 uvt, vec2 dx, vec2 dy, out vec3 c, out float gloss, out vec2 rel, out float ao) {
  vec2 q = abs(bNor.y) > 0.5 ? bPos.xz : vec2(bPos.x + bPos.z, bPos.y * 0.8); float n = vnoise(q * 0.22) * 0.6 + vnoise(q * 0.9) * 0.4; ao = 1.0;
  int li = int(layer + 0.5);
#ifdef HAS_PBR
  vec4 mp = uPbrMap[li];
  if (mp.x >= 0.0) {
    float fl = mod(mp.w, 4.0); bool alt = fract(dot(bCol.rgb, vec3(91.7, 53.3, 27.1))) < floor(mp.w / 4.0) / 16.0; int l = int((alt ? mp.z : mp.x) + 0.5); bool fre = mod(floor(fl / (alt ? 2.0 : 1.0)), 2.0) > 0.5;
    vec2 p = vec2(uvt.x, 1.0 - uvt.y) * mp.y, px = vec2(dx.x, -dx.y) * mp.y, py = vec2(dy.x, -dy.y) * mp.y; if (fre) p += bCol.rg * 37.0; // komşu binalar aynı yerden başlamasın
#if !defined(FAR) && !defined(PBR_LITE)
    if (li == PLASTER_OLD_LAYER && vnoise(q * 0.42 + bCol.rg * 50.0) + 0.05 * vnoise(q * 9.0) > 0.7) l = int(mp.z + 0.5); // sıva yer yer dökülür, bütün cephe değil; kenarı keskindir
#endif
    Pbr s = wallTap(l, p, px, py, fre);
    pbrMacro(s, q, li == PLASTER_LAYER ? 0.3 : 0.7);
    c = s.color / PBR_AVG[l]; gloss = clamp(1.0 - s.rough, 0.0, 1.0); rel = s.n.xy; ao = mix(1.0, s.ao, 0.85); return;
  }
#endif
  vec4 t = textureGrad(uTex, vec3(uvt, layer), dx, dy); c = t.rgb * 1.22 * mix(1.0, 0.8 + 0.4 * n, step(0.5, layer)); gloss = t.a; rel = textureGrad(uRel, vec3(uvt, layer), dx, dy).rg * 2.0 - 1.0;
}
`;
/** map_fragment yerine geçer; diffuseColor, gGlass, gRough, gEmis, gNw üretir. */
export const FRAG_MAP = /* glsl */ `
{
  float layer = floor(bDat.x + 0.5); int mode = int(bDat.y + 0.5); float variant = floor(bDat.z + 0.5);
  vec3 tint = toLin(bCol.rgb); vec2 uvt = vec2(bUv.x, 1.0 - bUv.y); vec3 N = normalize(bNor); gNw = N;
  vec2 dx = dFdx(uvt), dy = dFdy(uvt);
  vec4 t = vec4(1.0); vec3 col = tint; float glass = 0.0; float gloss = 0.0; vec3 emis = vec3(0.0); float ao = 1.0; vec2 rel = vec2(0.0);
  float litOn = bCol.a > 0.0 ? smoothstep(-0.02, 0.02, uLitFrac * (mode == 1 ? 1.0 : 2.0) - bCol.a) : 0.0;
  if (mode == 3) litOn = bCol.a > 0.0 ? step(bCol.a, 0.02 + 0.9 * uDusk) : 0.0;                      // ışıklı tabela
  if (mode == 4) litOn = bCol.a > 0.0 && uClock > 390.0 && uClock < 1170.0 + 270.0 * bCol.a ? 1.0 : 0.0; // dükkân 06.30'da açılır, 19.30 ile 23.30 arasında kapanır
#ifdef TEXT
  if (mode == 7) { // leke, yama, akıntı
    vec2 q = variant < 0.5 && layer == DECAL2_LAYER ? vec2(fract(uvt.x), uvt.y) : uvt; t = sub4(q, variant, layer, dx, dy); diffuseColor.a = t.a * bCol.a; if (diffuseColor.a < 0.01) discard; col = tint * t.rgb;
  } else {
    float sd = texture2D(uSdf, bUv).r; float w = max(fwidth(sd) * 0.8, 0.012); float a = smoothstep(0.5 - w, 0.5 + w, sd);
    if (a < 0.02) discard;
    diffuseColor.a = a; emis = tint * (bCol.a > 0.0 ? 1.35 : 0.0); mode = -1; // harf de tabelayla yanar
  }
#else
  vec3 V = normalize(cameraPosition - bPos); vec3 Th = normalize(vec3(N.z, 0.0, -N.x) + vec3(1e-5, 0.0, 0.0)); // duvarda sağ yön
  vec3 c = vec3(1.0); float gl = 0.0;
  #ifndef CUT
  // Duvar malzemesi iki kipte de tek çağrıyla okunur; mode 2'de uv göz birimindedir, malzeme metreyle ölçülür
  vec2 wm = vec2(dot(bPos, Th), -bPos.y) / LAYER_M[int(layer + 0.5) < SURFACES ? int(layer + 0.5) : 0], wx = dFdx(wm), wy = dFdy(wm);
  if (mode == 0) { wm = uvt; wx = dx; wy = dy; } if (mode == 0 || mode == 2) surf(layer, wm, wx, wy, c, gl, rel, ao);
  #endif
  if (mode == 0) {
  #ifdef CUT
    t = texture(uTex, vec3(uvt, layer)); col = tint * t.rgb; diffuseColor.a = t.a;
  #else
    gloss = gl; col = tint * c;
    if (layer == CURTAIN_LAYER) { glass = gloss; float ch = cellHash(ivec2(floor(bUv * vec2(2.0, 1.0))), int(variant)); emis = lampCol(fract(ch * 53.0)) * c * 0.8 * step(0.9, gloss) * 1.5 * step(ch, uLitFrac * 0.7); }
  #endif
  } else if (mode == 1) {
    t = sub4(uvt, variant, layer, dx, dy);
  #ifdef CUT
    col = tint * t.rgb; diffuseColor.a = t.a;
  #else
    glass = step(0.6, t.a); gloss = t.a; rel = subRel(uvt, variant, layer, dx, dy) * (1.0 - glass);
    if (glass > 0.5 && layer >= WIN_FIRST && layer <= WIN_LAST) { // perde camın 7 cm gerisinde: bakışla kayar, doğrama üstüne gölge düşürür
      vec2 m = 1.0 / max(vec2(length(dFdx(bPos)) + length(dFdy(bPos))) / max(abs(dx) + abs(dy), vec2(1e-5)), vec2(0.4)); // 1/m
      vec2 par = vec2(-dot(V, Th), V.y) / max(dot(V, N), 0.25) * 0.075 * m; vec4 b = sub4(uvt + par, variant, layer, dx, dy); t.rgb = b.a > 0.6 ? b.rgb : b.rgb * 0.28; t.rgb *= 0.8;
    }
    col = tint * t.rgb; emis = t.rgb * lampCol(fract(bCol.a * 37.0)) * 1.25 * glass * litOn;
  #endif
  #ifndef CUT
  } else if (mode == 2) {
    vec2 q = bUv; ivec2 cell = ivec2(floor(q)); vec2 f = fract(q);
    float hw = bFac.x * 0.5, sill = bFac.y, head = bFac.z, style = floor(bFac.w * 255.0 + 0.5);
    vec2 fw = max(fwidth(q), vec2(1e-4)); vec2 lo = vec2(0.5 - hw, sill), hi = vec2(0.5 + hw, head);
    vec2 e = smoothstep(lo - fw, lo + fw, f) * (1.0 - smoothstep(hi - fw, hi + fw, f));
    float in_ = e.x * e.y; float cover = (hw * 2.0) * (head - sill); in_ = mix(in_, cover, clamp(max(fw.x, fw.y) * 1.6 - 0.35, 0.0, 1.0));
    float h = cellHash(cell, int(variant)); vec2 sz = hi - lo; vec2 wq = (f - lo) / sz; wq.y = 1.0 - wq.y;
    vec4 win = sub4(wq, floor(h * 3.999), style, dx / sz, dy / sz);
    float band = 1.0 - 0.13 * (1.0 - smoothstep(0.02, 0.05, f.y)); float under = 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.1, abs(f.y - sill + 0.05))) * step(abs(f.x - 0.5), hw + 0.03) * step(f.y, sill); // denizlik gölgesi
    col = mix(tint * c * band * under, win.rgb * 0.82, in_); glass = in_ * step(0.6, win.a); gloss = mix(gl, 1.0, glass); rel *= 1.0 - in_; ao = mix(ao, 1.0, in_);
    float h2 = cellHash(cell + ivec2(17, 5), int(variant));
    emis = win.rgb * lampCol(fract(floor(h2 * 255.0 + 0.5) / 255.0 * 37.0)) * glass * step(h2, uLitFrac);
  } else if (mode == 3) {
    col = tint; gloss = 0.35; emis = tint * 0.6 * litOn; if (variant > 0.5) { glass = 0.55; gloss = 0.9; }
  } else if (mode == 4) {
  #ifdef FAR
    col = vec3(0.09, 0.1, 0.11); glass = 1.0; gloss = 1.0; emis = vec3(0.4, 0.35, 0.28) * litOn; // uzakta oda çizilmez
  #else
    // Vitrin: bakış ışını odanın duvar, zemin ve tavanıyla kesiştirilir; ön plan camın 0,9 m gerisindeki düzlemdedir
    vec2 W = max(bFac.zw * 255.0 * 0.05, vec2(0.3)); float D = 4.2; vec2 p = clamp(bUv, 0.0, 1.0) * W; vec3 d = vec3(-dot(V, Th), -V.y, max(dot(V, N), 0.06)); vec3 inv = 1.0 / (abs(d) + 1e-4);
    float th = min(D * inv.z, min((d.x > 0.0 ? W.x - p.x : p.x) * inv.x, (d.y > 0.0 ? W.y - p.y : p.y) * inv.y)); vec3 hp = vec3(p, 0.0) + d * th; float z = clamp(hp.z / D, 0.0, 1.0);
    float rep = max(1.0, floor(W.x / 3.4 + 0.5)), mir = mod(variant, 2.0), shf = mod(floor(variant / 8.0), 8.0) / 8.0, tone = floor(variant / 64.0);
    vec2 q = vec2(fract(clamp(hp.x / W.x, 0.002, 0.998) * rep), clamp(hp.y / W.y, 0.0, 1.0)); if (z > 0.995) q.x = fract(q.x + shf); if (mir > 0.5) q.x = 1.0 - q.x;
    float fz = (1.0 - 1.0 / (1.0 + 0.543 * z)) / 0.352; vec2 im = mix(vec2(q.x, 1.0 - q.y), vec2(mix(0.1758, 0.8242, q.x), mix(0.7031, 0.1855, q.y)), fz); vec2 gx = dx * vec2(rep, 1.0) * (1.0 + 0.5 * z), gy = dy * vec2(rep, 1.0) * (1.0 + 0.5 * z);
    if (z < 0.995 && hp.y > 0.01 && hp.y < W.y - 0.01) im = vec2(mix(0.1758, 0.8242, fract(z * 1.25 + shf)), mix(0.7031, 0.1855, q.y)); // yan duvarlarda da raf sürer
    vec3 b = textureGrad(uTex, vec3(clamp(im, 0.004, 0.996), layer), gx, gy).rgb; vec2 hf = (p + d.xy * 0.9 * inv.z) / W; float dim = mix(0.74, 0.46, z), glow = mix(0.95, 0.72, z);
    if (hf.x > 0.0 && hf.x < 1.0 && hf.y > 0.0 && hf.y < 1.0) { vec2 qf = vec2(fract(hf.x * rep), 1.0 - hf.y); if (mir > 0.5) qf.x = 1.0 - qf.x; vec4 fg = textureGrad(uTex, vec3(clamp(qf, 0.004, 0.996), layer + ROOMS), gx, gy); float sa = textureGrad(uTex, vec3(clamp(qf + vec2(0.03, -0.02), 0.004, 0.996), layer + ROOMS), gx * 4.0, gy * 4.0).a; b *= 1.0 - 0.45 * sa; b = mix(b, fg.rgb, smoothstep(0.35, 0.65, fg.a)); dim = mix(dim, 0.66, fg.a); glow = mix(glow, 1.0, fg.a); }
    b *= tone < 0.5 ? vec3(1.0) : tone < 1.5 ? vec3(1.08, 0.98, 0.84) : tone < 2.5 ? vec3(0.9, 0.98, 1.08) : vec3(0.82);
    vec2 fr = bFac.xy, fw = max(fwidth(uvt), vec2(1e-4)); vec2 e = fr.x + fr.y > 0.0 ? smoothstep(fr - fw, fr + fw, uvt) * smoothstep(fr - fw, fr + fw, 1.0 - uvt) : vec2(1.0); float in_ = e.x * e.y;
    col = mix(tint, b * dim, in_); glass = in_; gloss = max(0.3, in_); emis = b * (0.25 + 0.75 * b) * vec3(1.0, 0.88, 0.7) * 0.66 * glow * in_ * litOn;
  #endif
  #ifndef FAR
  } else if (mode == 6) {
    int mins = int(mod(uClock, 1440.0)); int hh = mins / 60, mm = mins - hh * 60; vec2 q = vec2(bUv.x * 4.6, bUv.y); float r = 0.0;
    if (q.x < 1.0) r = seg7(vec2(q.x / 0.86, q.y), hh / 10); else if (q.x < 2.0) r = seg7(vec2((q.x - 1.0) / 0.86, q.y), hh - (hh / 10) * 10); else if (q.x < 2.6) r = step(abs(q.x - 2.24), 0.09) * (step(abs(q.y - 0.3), 0.07) + step(abs(q.y - 0.7), 0.07)); else if (q.x < 3.6) r = seg7(vec2((q.x - 2.6) / 0.86, q.y), mm / 10); else r = seg7(vec2((q.x - 3.6) / 0.86, q.y), mm - (mm / 10) * 10);
    col = mix(vec3(0.012), tint, r); emis = tint * r * 1.6; gloss = 0.4;
  #endif
  #endif
  } else {
    vec2 q = vec2(fract(uvt.x), uvt.y); t = sub4(q, variant, layer, dx, dy); col = tint * t.rgb; diffuseColor.a = t.a; gloss = 0.2;
  }
  #ifdef CUT
  { float mip = log2(max(length(dx), length(dy)) * 256.0 + 1.0); if (layer == NET_LAYER && mip > 1.6) diffuseColor.a = step(fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), t.a * 1.15); else diffuseColor.a *= 1.0 + max(mip - 1.0, 0.0) * 0.35; } // uzaktaki file taneli, yarı saydam
  #endif
  if (dot(rel, rel) > 1e-5) gNw = bend(N, rel);
  gEmis = vec3(0.0);
  #ifndef CUT
  if (glass > 0.0) {
    vec3 G = normalize(N + 0.018 * vec3(vnoise(bPos.zy * 0.9) - 0.5, vnoise(bPos.xy * 0.8) - 0.5, vnoise(bPos.xy * 0.9 + 5.0) - 0.5)); vec3 R = reflect(-V, G); // cam hafif dalgalı
    float fres = (mode == 4 ? 0.055 : 0.1) + 0.72 * pow(1.0 - max(dot(V, G), 0.0), 4.5);
    if (layer == CURTAIN_LAYER) fres = 0.62 + 0.34 * fres;
    float az = atan(R.x, R.z) * 7.0; float sk = 0.13 + 0.05 * sin(az * 1.3) + 0.03 * sin(az * 4.1); // karşı sıranın silueti
    vec3 sky = mix(uHorizon, uSky, smoothstep(0.0, 0.6, R.y)); sky = mix(sky, uHorizon * 1.15, 0.5 * smoothstep(0.5, 0.75, vnoise(R.xz / max(R.y + 0.25, 0.1) * 1.6))); vec3 opp = uHorizon * vec3(0.4, 0.36, 0.31);
    vec3 env = mix(opp, sky, smoothstep(sk - 0.03, sk + 0.03, R.y));
  #ifdef HAS_VIEW_REFLECTION
    vec3 real = viewReflection(R, layer == CURTAIN_LAYER ? 0.05 : 0.02); if (real.r + real.g + real.b > 0.0) env = real; // kameranın çevresindeki gerçek sokak (render/)
  #endif
    if (layer == CURTAIN_LAYER) env *= mix(vec3(0.22), tint * 1.05, 0.85);
    col *= 1.0 - glass * fres; gEmis = env * fres * glass;
  }
  #endif
#endif
#ifdef TEXT
  gEmis = vec3(0.0);
#endif
  col *= mix(0.42, 1.0, bAo) * ao;
  diffuseColor.rgb = col; gGlass = glass; gRough = mix(mix(0.95, 0.28, gloss), 0.9, glass); gEmis += emis * (mode == 3 || mode == 4 || mode < 0 ? uDusk : uNight);
  if (mode == 6) gEmis += emis * 0.5;
  if (uNight > 0.0) gEmis += col * uLampColor * texture2D(uLamp, (bPos.xz - uLampBox.xy) * uLampBox.zw).r * uNight * (abs(bNor.y) > 0.5 ? 0.08 : 0.28); // sokak lambası
}
`;
export const FRAG_NORMAL = /* glsl */ `
normal = normalize((viewMatrix * vec4(gNw, 0.0)).xyz);
#ifdef DOUBLE_SIDED
normal *= faceDirection;
#endif
`;
