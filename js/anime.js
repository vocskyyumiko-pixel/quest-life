/* Rendu « anime » : ombres peintes, reflets, lumière de contour et trait noir.
   Chaque jeu d'origine range ses informations différemment ; on lit ici ses propres textures :
   - RAMPE  : _CO couleur, _NM relief, _LT ombre du visage, Ramp_* dégradés d'ombre,
                                    _DT = R brillance, V ligne du dégradé, B creux, A métal
   - CLASH         : _C couleur, _N relief, _M = V ombre forcée, B plis éclairés ; réglages dans les .json
   - SHADOW            : Color1 au soleil, Color2 à l'ombre, ShadowCT creux, HighlightCT brillance
   - PLAIN                        : une seule texture de couleur */
import * as THREE from '../vendor/three.module.js';

const KIND = { PLAIN: 0, RAMPE: 1, CLASH: 2, SHADOW: 3 };
const PART = { BODY: 0, FACE: 1, HAIR: 2, EYE: 3 };

/* valeurs communes à tout le personnage, mises à jour une seule fois */
export const shared = {
  uLight: { value: new THREE.Vector3(-0.55, 0.62, 0.75).normalize() },
  uRim: { value: new THREE.Color('#8fc4ff') },
  uHeadF: { value: new THREE.Vector3(0, 0, 1) }, uHeadR: { value: new THREE.Vector3(1, 0, 0) },
  uShade: { value: 0 }, uTime: { value: 0 }, uPx: { value: 1 / 800 },
  uEyeL: { value: new THREE.Vector3(0, -9, 0) }, uEyeR: { value: new THREE.Vector3(0, -9, 0) }          // yeux : la frange s'éclaircit devant
};

const VERT = `
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
varying vec2 vUv; varying vec3 vN; varying vec3 vP;
#ifdef OUTLINE
attribute vec3 smoothN; uniform float uWidth, uPx;
#endif
void main() {
  vUv = uv;
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #ifdef OUTLINE
  objectNormal = smoothN;
  #endif
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  vN = normalize(mat3(modelMatrix) * objectNormal);
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  vec4 w = modelMatrix * vec4(transformed, 1.0);
  vP = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  #ifdef OUTLINE
  vec3 n = normalize(mat3(viewMatrix) * vN);
  // épaisseur constante à l'écran, sans grossir quand on s'approche du visage
  float width = min(uWidth * uPx * gl_Position.w, uWidth * 0.00125);
  vec4 v = viewMatrix * w; v.xyz += n * width; v.z -= width * 1.5;
  gl_Position = projectionMatrix * v;
  #endif
}`;

const FRAG = `
#ifndef FLESH
#define FLESH 0.0
#endif
#include <common>
uniform sampler2D map, tMask, tNormal, tRamp, tMatcap, tFace, tDark;
uniform vec3 uLight, uRim, uHeadF, uHeadR, uShadow, uHigh, uTint, uSkin, uEyeL, uEyeR;
uniform float uNormalY, uThreshold, uHighK, uTintRef, uHasTint, uShade, uTime, uLift, uGloss, uNight;
varying vec2 vUv; varying vec3 vN; varying vec3 vP;
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 bump(vec3 N) {                                  // relief sans tangentes : dérivées à l'écran
  vec3 m = texture2D(tNormal, vUv).xyz * 2.0 - 1.0; m.y *= uNormalY;
  vec3 q0 = dFdx(vP), q1 = dFdy(vP); vec2 s0 = dFdx(vUv), s1 = dFdy(vUv);
  vec3 a = cross(q1, N), b = cross(N, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
  float d = max(dot(T, T), dot(B, B)); float k = d == 0.0 ? 0.0 : inversesqrt(d);
  return normalize(T * (m.x * k) + B * (m.y * k) + N * m.z);
}
// 1 quand une mèche passe devant un œil, vu de face
float veil(vec3 eye, vec3 V) { vec3 d = vP - eye; float z = dot(d, V); d -= V * z; d.y *= 1.6; return z < 0.0 ? 0.0 : 1.0 - smoothstep(0.004, 0.028, length(d)); }
void main() {
  float alpha = 1.0;
  #ifdef VEIL
    vec3 E = normalize(cameraPosition - vP);
    float seen = max(veil(uEyeL, E), veil(uEyeR, E)) * smoothstep(0.35, 0.75, dot(uHeadF, E));
    alpha = 1.0 - 0.6 * seen;
    #ifdef OUTLINE
      if (seen > 0.15) discard;
    #endif
  #endif
  vec4 tex = texture2D(map, vUv);
  #ifdef CUT
    if (tex.a < 0.5) discard;
  #endif
  #ifdef LAYER
    alpha = tex.a; if (alpha < 0.02) discard;
  #endif
  vec3 base = tex.rgb;
  #ifdef OUTLINE
    if (uHasTint > 0.5) base = uTint * 0.7;
    vec3 ink = base * 0.16 + vec3(0.004, 0.004, 0.008);
    gl_FragColor = vec4(mix(ink, vec3(0.10, 0.02, 0.24), uShade), 1.0);
  #else
  vec3 V = normalize(cameraPosition - vP), N = normalize(vN);
  vec3 G = normalize(cross(dFdx(vP), dFdy(vP))); G *= sign(dot(G, V) + 1e-6);      // vraie face, tournée vers nous
  if (dot(N, G) < -0.05) N = -N;
  vec3 N0 = N;
  #ifdef USE_BUMP
    N = bump(N);
  #endif
  vec3 L = uLight, H = normalize(L + V);
  float h = dot(N, L) * 0.5 + 0.5, ndv = max(dot(N, V), 0.0), ndh = max(dot(N, H), 0.0), aa = 0.035;
  if (uHasTint > 0.5) base = uTint * clamp(lum(base) / uTintRef, 0.55, 1.5);
  vec3 col; float lit = 1.0, gloss = 0.0, slope = smoothstep(0.25, 0.6, 1.0 - dot(G, V));   // slope : face vraiment de biais

  #if PART == 3
    // yeux : pleine lumière, iris légèrement brillant
    col = base * 1.12;
  #else

  #if PART == 1
    // visage : l'ombre suit un dessin fixe, jamais le relief (sinon taches)
    vec2 lf = normalize(L.xz + 1e-5); float front = dot(lf, normalize(uHeadF.xz)), side = dot(lf, normalize(uHeadR.xz));
    float soft = dot(normalize(mix(N, uHeadF, 0.55)), L) * 0.5 + 0.5;
    #ifdef USE_FACEMAP
      vec4 fm = texture2D(tFace, vec2(side > 0.0 ? vUv.x : 1.0 - vUv.x, vUv.y));
      float angle = acos(clamp(front, -1.0, 1.0)) / PI;
      lit = mix(smoothstep(0.42, 0.50, soft), smoothstep(angle - 0.03, angle + 0.03, fm.r + 0.02), step(0.05, fm.g));
    #else
      lit = smoothstep(0.42, 0.49, soft);
    #endif
    col = base * mix(uShadow, vec3(1.08), lit) * uSkin;

  #elif KIND == 1 && PART == 0
    vec4 dt = texture2D(tMask, vUv);
    float u = clamp(h + (dt.b - 0.44) * 0.5, 0.02, 0.98);
    vec3 ramp = texture2D(tRamp, vec2(u, mix(0.16, 0.84, smoothstep(0.1, 0.9, dt.g)))).rgb;
    lit = smoothstep(0.5, 0.56, u);
    float skin = 1.0 - smoothstep(0.05, 0.2, dt.g);
    col = base * mix(vec3(1.0), ramp, 0.86) * mix(vec3(1.0), uSkin, skin);
    col += base * uLift * (1.0 - skin) * smoothstep(0.35, 0.95, h);
    gloss = dt.r * smoothstep(0.90 - 0.25 * dt.r, 0.95 - 0.2 * dt.r, ndh) * (1.0 - skin);
    #ifdef USE_MATCAP
      vec3 vn = normalize(mat3(viewMatrix) * N);
      vec3 mc = texture2D(tMatcap, vn.xy * 0.44 + 0.5).rgb;
      col = mix(col, base * 0.55 + mc * (base * 1.5 + 0.035), clamp(dt.a, 0.0, 1.0) * step(0.02, dt.r) * 0.75);
    #endif

  #elif KIND == 1 && PART == 2
    vec4 dt = texture2D(tMask, vUv);
    lit = smoothstep(0.46, 0.50, h + (dt.b - 0.5) * 0.35);
    col = base * mix(0.55, 1.0, lit);
    // mèches lumineuses dessinées dans le masque
    float ring = dt.r * smoothstep(0.35, 0.75, ndv) * (0.35 + 0.65 * lit);
    col += (base * 1.9 + uRim * 0.07) * ring;
    col += base * 0.7 * smoothstep(0.80, 0.84, ndh);

  #elif KIND == 2
    vec4 m = texture2D(tMask, vUv);
    float force = m.g;
    #if PART == 2
      lit = smoothstep(0.40, 0.44, h) * (1.0 - 0.55 * force);
      col = base * mix(uShadow * uShadow, vec3(1.06), lit);
      col += uHigh * m.r * 0.18 * lit;
    #else
      base = mix(base, lum(base) * vec3(0.86, 0.96, 1.34), uNight * (1.0 - smoothstep(0.02, 0.07, lum(base))));   // les noirs tirent vers le bleu nuit
      lit = smoothstep(uThreshold - aa, uThreshold + aa, h) * (1.0 - 0.7 * force);
      col = base * mix(uShadow, vec3(1.0), lit) * uSkin;
      // tissu noir : reflet coloré du vêtement et plis éclairés
      float folds = m.b * smoothstep(0.35, 0.6, h);
      col += uHigh * (folds * (0.05 + uHighK * 0.22) + uLift * smoothstep(0.58, 0.64, h) * (1.0 - force));
      gloss = uGloss * smoothstep(0.93, 0.955, ndh);
    #endif

  #elif KIND == 3
    float cut = texture2D(tMask, vUv).r;             // 1 : normal, 0,6 : vite à l'ombre
    lit = smoothstep(-aa, aa, h - mix(0.74, 0.5, smoothstep(0.55, 0.95, cut)));
    vec3 dark = texture2D(tDark, vUv).rgb; if (uHasTint > 0.5) dark = base * 0.55;
    col = mix(dark, base * 1.08, lit);
    #ifdef USE_GLOSS
      gloss = texture2D(tMatcap, vUv).r * smoothstep(0.62, 0.66, ndh) * 0.9;
    #endif

  #else
    // une seule texture : deux tons d'ombre teintés
    lit = smoothstep(0.47, 0.53, h);
    float deep = smoothstep(0.22, 0.28, h), bright = smoothstep(0.12, 0.5, lum(base));
    col = base * mix(mix(uShadow * 0.72, uShadow, deep), vec3(1.08), lit) * mix(vec3(1.0), uSkin, FLESH);
    gloss = uGloss * bright * smoothstep(0.90, 0.93, ndh);
  #endif

  col += gloss * (base * 1.6 + 0.10);
  // lumière de contour : fine, du côté opposé à la lumière principale et plus douce de l'autre
  float edge = 1.0 - max(dot(N0, V), 0.0), back = clamp(dot(N, normalize(vec3(0.85, 0.25, -0.55))) * 0.5 + 0.5, 0.0, 1.0);
  float rim = slope * smoothstep(0.62, 0.72, edge * (0.62 + 0.55 * back)) * (PART == 1 || KIND == 3 ? 0.35 : 1.0);
  col += uRim * rim * (0.035 + 0.42 * lum(base));                    // discrète sur les vêtements sombres
  col += uRim * slope * pow(edge, 3.0) * 0.022;
  #endif

  // forme d'ombre : corps presque noir, bords violets qui ondulent
  if (uShade > 0.0) {
    float e = 1.0 - ndv, wave = 0.5 + 0.5 * sin(vP.y * 26.0 - uTime * 2.6 + sin(vP.x * 21.0 + uTime) * 1.6);
    vec3 dk = col * vec3(0.20, 0.17, 0.32) + vec3(0.42, 0.13, 1.0) * (smoothstep(0.45, 0.95, e) * mix(0.35, 1.0, slope) * (0.55 + 0.45 * wave) + 0.012);
    #if PART == 3
      dk = vec3(0.72, 0.42, 1.0) * (0.8 + lum(base) * 2.0);
    #endif
    col = mix(col, dk, uShade);
  }
  gl_FragColor = vec4(col, alpha);
  #endif
  #include <colorspace_fragment>
}`;

/* ---------- textures ---------- */
const COLOR = /(_co|_c|color1)\.(png|jpe?g|webp)$/i;
const strip = n => n.replace(/\.\w+$/, '');
const norm = n => strip(n).toLowerCase().replace(/(_co|_c|color1)$/, '').replace(/^(mi|t)_/, '').replace(/_/g, '');
const prefix = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i; };
const PARTS = ['hair', 'face', 'eye', 'weapon', 'accessory', 'mask', 'body'];

/* la texture au nom exact du matériau ; sinon, dans la même partie du corps, le nom le plus proche */
function pickColor(names, mat, label, relief) {
  const want = norm(mat || ''), list = names.filter(n => COLOR.test(n));
  const exact = list.find(n => norm(n) === want) || list.find(n => norm(n) === want.replace(/body\d*$/, ''));
  if (exact) return exact;
  const twin = relief && list.find(n => norm(n) === norm(relief.replace(/_nm(\.\w+)$/i, '_CO$1')));      // même famille que le relief
  if (twin) return twin;
  const part = PARTS.find(p => want.includes(p)) || PARTS.find(p => label.includes(p)) || (/cloth|skin|pants|shoes|belt|metal|glass/.test(label) && 'body');
  return part && list.filter(n => n.toLowerCase().includes(part)).sort((a, b) => prefix(norm(b), want) - prefix(norm(a), want) || a.length - b.length)[0];
}
/* fichier frère : même nom, autre suffixe ; sinon le plus proche de la même partie du corps */
function sibling(names, from, suffix, strict) {
  const root = strip(from).replace(/(_CO|_C|_NM|_N|_?Color1)$/i, ''), re = new RegExp(`${suffix}\\.(png|jpe?g|webp)$`, 'i');
  const list = names.filter(n => re.test(n)), exact = list.find(n => strip(n).replace(new RegExp(suffix + '$', 'i'), '').toLowerCase() === root.toLowerCase());
  if (exact || strict) return exact;
  const part = PARTS.find(p => root.toLowerCase().includes(p));
  return part && list.filter(n => n.toLowerCase().includes(part) && prefix(n.toLowerCase(), root.toLowerCase()) >= 8).sort((a, b) => prefix(b.toLowerCase(), root.toLowerCase()) - prefix(a.toLowerCase(), root.toLowerCase()))[0];
}

/* largeur et hauteur d'un .png lues dans son en-tête : évite de le décoder deux fois */
async function pngSize(blob) {
  const v = new DataView(await blob.slice(0, 24).arrayBuffer());
  return v.byteLength === 24 && v.getUint32(0) === 0x89504e47 ? [v.getUint32(16), v.getUint32(20)] : null;
}
/* chargeur : décodage hors de l'interface, taille limitée, chaque image chargée une seule fois */
export function textureLoader(source, store, max = 2048) {
  const cache = {};
  return (name, { srgb = false, size = max, repeat = true } = {}) => name && (cache[name] ||= (async () => {
    const opts = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, id = `${name}|${size}`, ready = await store?.get(id);
    const blob = ready || await source.file(name); if (!blob) return null;
    const fit = (w, h) => { const k = size / Math.max(w, h); return k < 1 ? { ...opts, resizeWidth: Math.round(w * k), resizeHeight: Math.round(h * k), resizeQuality: 'high' } : null; };
    const dim = await pngSize(blob), small = dim && fit(...dim);
    let img = await createImageBitmap(blob, small || opts), reduced = !!small;
    if (!dim) { const again = fit(img.width, img.height); if (again) { img.close(); img = await createImageBitmap(blob, again); reduced = true; } }
    if (!ready && (reduced || blob.size > 1e6) && store) store.keep(id, await createImageBitmap(img), srgb);          // copie réduite pour la prochaine fois
    const t = new THREE.Texture(img); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = 4; t.needsUpdate = true;
    t.addEventListener('dispose', () => img.close());
    return t;
  })().catch(e => { console.warn('texture illisible', name, e); return null; }));
}
/* luminosité moyenne d'une texture (pour changer la couleur des cheveux en gardant les mèches) */
function meanLum(t) {
  const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(t.image, 0, 0, 16, 16); const d = g.getImageData(0, 0, 16, 16).data, lin = v => Math.pow(v / 255, 2.2);
  let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]);
  return Math.max(0.004, s / (d.length / 4));
}

const lin = hex => new THREE.Color('#' + hex);
const HIDDEN = /decal|decay|outline|toonline/i;                 // calques d'effets du jeu d'origine
export const isHidden = name => HIDDEN.test(name || '');

/* matériau anime à partir du matériau du fichier */
export async function animeMaterial(src, meshName, names, load, source) {
  const label = `${src.name} ${meshName}`.toLowerCase(), glass = /glass/i.test(src.name);
  const color = pickColor(names, src.name, label, src.normalMap?.name), map = await load(color, { srgb: true });
  if (!map) return null;
  const kind = /_co\.\w+$/i.test(color) && names.some(n => /_dt\.\w+$/i.test(n)) ? KIND.RAMPE : /color1\.\w+$/i.test(color) ? KIND.SHADOW : /^t_.*_c\.\w+$/i.test(color) ? KIND.CLASH : KIND.PLAIN;
  const part = /eye(?!lash|brow)/.test(label) ? PART.EYE : /face/.test(label) ? PART.FACE : /hair/.test(label) ? PART.HAIR : PART.BODY;
  const defines = { KIND: kind, PART: part }, uniforms = {
    ...shared, map: { value: map }, uShadow: { value: new THREE.Color(0.5, 0.46, 0.6) }, uHigh: { value: new THREE.Color(0, 0, 0) }, uNormalY: { value: 1 },
    uThreshold: { value: 0.5 }, uHighK: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uHasTint: { value: 0 }, uTintRef: { value: 1 }, uSkin: { value: new THREE.Color(1, 1, 1) },
    uLift: { value: 0 }, uGloss: { value: 0 }, uNight: { value: 0 }, uWidth: { value: part === PART.FACE ? 1.1 : part === PART.HAIR ? 1.5 : 1.7 }
  };
  const put = async (key, name, opts, define) => { const t = await load(name, opts); if (t) { uniforms[key] = { value: t }; if (define) defines[define] = 1; } return t; };
  const find = re => names.find(n => re.test(n));

  if (kind === KIND.RAMPE) {
    const relief = src.normalMap?.name || '', ref = names.includes(relief) ? relief : color;     // le relief indiqué par le modèle donne la bonne famille
    if (part === PART.BODY) {
      const dt = await put('tMask', sibling(names, ref, '_DT') || sibling(names, color, '_DT'), { size: 1024 });
      const ramp = await put('tRamp', find(/^Ramp_3line_(Polish|W)\./i) || find(/^Ramp_3line\./i), { srgb: true, repeat: false });
      await put('tNormal', names.includes(relief) ? relief : sibling(names, color, '_NM'), { size: 1024 }, 'USE_BUMP');
      await put('tMatcap', find(/^Metal0\d.*\.png$/i) || find(/Matcap/i), { srgb: true, repeat: false }, 'USE_MATCAP');
      if (!dt || !ramp) { defines.KIND = KIND.PLAIN; delete defines.USE_MATCAP; }
      uniforms.uLift.value = 0.55;
    } else if (part === PART.HAIR) { if (!await put('tMask', sibling(names, color, '_DT') || find(/Hair0_DT/i), { size: 1024 })) defines.KIND = KIND.PLAIN; }
    else if (part === PART.FACE) { await put('tFace', sibling(names, color, '_LT') || find(/Face0_LT\./i) || find(/Face0_LT\./i), { size: 512, repeat: false }, 'USE_FACEMAP'); uniforms.uShadow.value.set('#efd2c6'); }
  } else if (kind === KIND.CLASH) {
    const info = await source.json(src.name + '.json'), c = info?.Parameters?.Colors || {}, s = info?.Parameters?.Scalars || {};
    if (part !== PART.FACE && part !== PART.EYE && !await put('tMask', sibling(names, color, '_M'), { size: 1024 })) defines.KIND = KIND.PLAIN;
    if (part === PART.BODY) await put('tNormal', sibling(names, color, '_N', true), { size: 1024 }, 'USE_BUMP');
    uniforms.uNormalY.value = -1;                                // relief au format DirectX
    if (c.ShadowColor) uniforms.uShadow.value.copy(lin(c.ShadowColor.Hex)).multiply(lin(c.ShadowLambertColor?.Hex || 'E0E0E0')); else uniforms.uShadow.value.set('#a9a6b8');
    if (c.HighLightColor) uniforms.uHigh.value.copy(lin(c.HighLightColor.Hex));
    uniforms.uHighK.value = Math.min(1, s.HighLightStrength ?? 0);
    if (part === PART.BODY && !/skin/.test(label)) uniforms.uNight.value = 0.8;
    if (meanLum(map) < 0.12 && !/skin|face|hair|eye/.test(label)) {   // tissu noir : bleu nuit, plis lisibles
      uniforms.uLift.value = /shoe|belt/.test(label) ? 0.03 : 0.024; uniforms.uHighK.value *= 0.7; uniforms.uHigh.value.set('#7c86ac');
    }
    if (/shoe|metal|belt/.test(label)) uniforms.uGloss.value = 0.6;
    if (/skin|face/.test(label)) uniforms.uShadow.value.set('#ebccc0');
    if (/hair/.test(label)) uniforms.uShadow.value.set('#c4bfdc');
  } else if (kind === KIND.SHADOW) {
    await put('tDark', sibling(names, color, '_?Color2'), { srgb: true });
    if (!await put('tMask', sibling(names, color, '_?ShadowCT'), { size: 1024 })) defines.KIND = KIND.PLAIN;
    if (part === PART.BODY) await put('tMatcap', sibling(names, color, '_?HighlightCT'), { size: 1024 }, 'USE_GLOSS');
    if (part === PART.FACE) uniforms.uShadow.value.set('#d3b3a6');
  } else {
    uniforms.uGloss.value = part === PART.BODY ? 0.35 : 0;
    uniforms.uShadow.value.set(part === PART.FACE ? '#e4c4b6' : '#8f86ad');
  }
  if (glass) { uniforms.uTint.value.set('#0b0b12'); uniforms.uHasTint.value = 1; uniforms.uGloss.value = 1.5; }
  const m = new THREE.ShaderMaterial({ name: src.name, defines, uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
  if (part === PART.HAIR && kind === KIND.RAMPE) { defines.VEIL = 1; m.transparent = true; }   // frange légèrement transparente devant les yeux
  m.userData = { part, kind, glass, ref: part === PART.HAIR || part === PART.EYE ? meanLum(map) : 1, skin: part === PART.FACE || /skin/.test(label) || defines.KIND === KIND.RAMPE };
  return m;
}
const lum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/* matériau des héros originaux : une image, et des réglages choisis par nous.
   part : BODY, FACE, HAIR, EYE · base : couleur appliquée à une image grise · cut : bords découpés · layer : calque transparent (sourcils, cils) */
export function plainMaterial(map, { name = '', part = 'BODY', base = null, cut = false, layer = false, flesh = false, gloss = 0, shadow, width, fixed = false } = {}) {
  const P = PART[part], defines = { KIND: KIND.PLAIN, PART: P }; if (cut) defines.CUT = 1; if (layer) defines.LAYER = 1; if (flesh) defines.FLESH = '1.0';
  const uniforms = {
    ...shared, map: { value: map }, uShadow: { value: new THREE.Color(shadow || (P === PART.FACE || flesh ? '#e4bfb2' : '#8f86ad')) }, uHigh: { value: new THREE.Color(0, 0, 0) }, uNormalY: { value: 1 }, uThreshold: { value: 0.5 }, uHighK: { value: 0 },
    uTint: { value: new THREE.Color(base || '#ffffff') }, uHasTint: { value: base ? 1 : 0 }, uTintRef: { value: 1 }, uSkin: { value: new THREE.Color(1, 1, 1) }, uLift: { value: 0 }, uGloss: { value: gloss }, uNight: { value: 0 },
    uWidth: { value: width ?? (P === PART.FACE ? 1.1 : P === PART.HAIR ? 1.5 : 1.7) }
  };
  const m = new THREE.ShaderMaterial({ name, defines, uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, transparent: layer, depthWrite: !layer });
  if (layer) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; }
  m.userData = { part: fixed ? PART.BODY : P, kind: KIND.PLAIN, base, ref: base ? meanLum(map) : P === PART.EYE ? meanLum(map) : 1, skin: P === PART.FACE || flesh };
  return m;
}

/* trait de contour : le même personnage, un peu plus gros, vu de l'intérieur */
export function outlineOf(material) {
  const m = new THREE.ShaderMaterial({ name: material.name + ' trait', defines: { ...material.defines, OUTLINE: 1 }, uniforms: material.uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide });
  m.userData = { outline: true }; return m;
}

/* couleurs choisies par le joueur */
export function tint(root, look = {}) {
  root.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) {
    const u = m.uniforms, d = m.userData; if (!u?.uTint || d.outline || d.glass) continue;
    const c = (d.part === PART.HAIR ? look.hair : d.part === PART.EYE ? look.eyes : null) || d.base;
    u.uHasTint.value = c ? 1 : 0; u.uTintRef.value = d.ref * (d.part === PART.EYE ? 1.6 : 1);
    if (c) u.uTint.value.set(c);
    u.uSkin.value.set(d.skin && look.skin || d.flesh || '#ffffff');
  } });
}

/* ---------- géométrie : fusion des sommets, parties cachées retirées, normales lissées pour le trait ---------- */
export function optimise(geo, keepGroup, keepMorph = []) {
  const src = geo.index ? geo.toNonIndexed() : geo, n = src.attributes.position.count;
  if (!src.attributes.normal) src.computeVertexNormals();
  const groups = (src.groups.length ? src.groups : [{ start: 0, count: n, materialIndex: 0 }]).filter(g => keepGroup(g.materialIndex));
  const names = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].filter(k => src.attributes[k]);
  const pos = src.attributes.position.array, nor = src.attributes.normal.array, uv = src.attributes.uv?.array;
  const f = new Float32Array(1), u = new Uint32Array(f.buffer), bits = v => { f[0] = v + 0; return u[0]; };
  let cap = 1; while (cap < n * 2) cap <<= 1;
  const table = new Int32Array(cap).fill(-1), index = new Uint32Array(groups.reduce((a, g) => a + g.count, 0)), order = [];
  const q = v => Math.round(v * 400);
  let w = 0; const out = [];
  for (const g of groups) {
    const start = w;
    for (let i = g.start; i < Math.min(n, g.start + g.count); i++) {
      const p = i * 3, t = i * 2; let h = bits(pos[p]) * 73856093 ^ bits(pos[p + 1]) * 19349663 ^ bits(pos[p + 2]) * 83492791 ^ (uv ? bits(uv[t]) * 2654435761 ^ bits(uv[t + 1]) * 1597334677 : 0);
      h = (h ^ h >>> 15) & cap - 1;
      let found = -1;
      while (table[h] >= 0) {
        const j = order[table[h]], a = j * 3, b = j * 2;
        if (pos[a] === pos[p] && pos[a + 1] === pos[p + 1] && pos[a + 2] === pos[p + 2] && (!uv || uv[b] === uv[t] && uv[b + 1] === uv[t + 1])
          && q(nor[a]) === q(nor[p]) && q(nor[a + 1]) === q(nor[p + 1]) && q(nor[a + 2]) === q(nor[p + 2])) { found = table[h]; break; }
        h = h + 1 & cap - 1;
      }
      if (found < 0) { found = table[h] = order.length; order.push(i); }
      index[w++] = found;
    }
    out.push([start, w - start, g.materialIndex]);
  }
  const res = new THREE.BufferGeometry(), copy = a => {
    const s = a.itemSize, arr = new a.array.constructor(order.length * s);
    for (let i = 0; i < order.length; i++) for (let k = 0; k < s; k++) arr[i * s + k] = a.array[order[i] * s + k];
    return new THREE.BufferAttribute(arr, s, a.normalized);
  };
  for (const k of names) res.setAttribute(k, copy(src.attributes[k]));
  if (!uv) res.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(order.length * 2), 2));
  res.setIndex(new THREE.BufferAttribute(order.length > 65535 ? index : new Uint16Array(index), 1));
  out.forEach(g => res.addGroup(...g));
  if (keepMorph.length && src.morphAttributes.position) { res.morphAttributes.position = keepMorph.map(i => copy(src.morphAttributes.position[i])); res.morphTargetsRelative = src.morphTargetsRelative; }
  // normale moyenne des sommets placés au même endroit : le trait ne se déchire pas aux arêtes
  const P = res.attributes.position.array, N = res.attributes.normal.array, S = new Float32Array(N.length), at = new Map();
  for (let i = 0; i < order.length; i++) {
    const k = `${Math.round(P[i * 3] * 1e4)},${Math.round(P[i * 3 + 1] * 1e4)},${Math.round(P[i * 3 + 2] * 1e4)}`;
    let s = at.get(k); if (!s) at.set(k, s = [0, 0, 0, []]);
    s[0] += N[i * 3]; s[1] += N[i * 3 + 1]; s[2] += N[i * 3 + 2]; s[3].push(i);
  }
  for (const [x, y, z, list] of at.values()) { const l = Math.hypot(x, y, z); for (const i of list) l > 1e-3 ? S.set([x / l, y / l, z / l], i * 3) : S.set([N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], i * 3); }
  res.setAttribute('smoothN', new THREE.BufferAttribute(S, 3));
  return res;
}
