/* Atelier de couture : vêtements originaux taillés sur le corps du personnage (bras écartés),
   puis attachés à son squelette pour suivre tous ses mouvements.
   Repère : x vers sa gauche, y vers le haut, z vers l'avant, en mètres. */
import * as THREE from '../vendor/three.module.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
const ease = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
const rnd = seed => () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };

/* mesures du corps */
export function measure(obj, meshes) {
  obj.updateMatrixWorld(true);
  const bones = {}; obj.traverse(o => { if (o.isBone && !bones[o.name]) bones[o.name] = o; });
  const s = Math.sign(bones.LeftUpLeg.getWorldPosition(V()).x - bones.RightUpLeg.getWorldPosition(V()).x), at = n => { const p = bones[n].getWorldPosition(V()); p.x *= s; p.z *= s; return p; };
  const pts = [], v = V();
  for (const m of meshes) {
    const { position: P, skinIndex: I, skinWeight: W } = m.geometry.attributes, B = m.skeleton.bones;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld);
      const w = []; for (let k = 0; k < 4; k++) if (W.getComponent(i, k) > 0.02) w.push([B[I.getComponent(i, k)], W.getComponent(i, k)]);
      w.sort((a, b) => b[1] - a[1]); if (w.length) pts.push({ x: v.x * s, y: v.y, z: v.z * s, w, b: w[0][0].name });
    }
  }
  const zone = re => pts.filter(p => re.test(p.b));
  return { s, at, bones, pts, torso: zone(/^(Hips|Spine|Neck|(Left|Right)(UpLeg|Shoulder|Leg))/), trunk: zone(/^(Hips|Spine|Neck|(Left|Right)Shoulder)/), arm: { L: zone(/^Left(Arm|ForeArm|Shoulder)$/), R: zone(/^Right(Arm|ForeArm|Shoulder)$/) }, leg: { L: zone(/^Left(Leg|Foot|UpLeg)$/), R: zone(/^Right(Leg|Foot|UpLeg)$/) } };
}
/* contour d'une tranche : rayon dans chaque direction (enveloppe convexe) */
function slicer(points, axis, a, b, ca, cb) {
  const N = 48, memo = new Map();
  return t => {
    const key = Math.round(t * 200); if (memo.has(key)) return memo.get(key);
    const h = new Float32Array(N).fill(0.02); let half = 0.018, list = [];
    while (list.length < 14 && half < 0.2) { list = points.filter(p => Math.abs(p[axis] - key / 200) < half); half *= 1.5; }
    for (let i = 0; i < N; i++) { const c = Math.sin(i / N * TAU), d = Math.cos(i / N * TAU); for (const p of list) h[i] = Math.max(h[i], (p[a] - ca) * c + (p[b] - cb) * d); }
    const f = ang => { let r = 9; for (let i = 0; i < N; i++) { const c = Math.cos(ang - i / N * TAU); if (c > 0.25) r = Math.min(r, h[i] / c); } return r; };
    memo.set(key, f); return f;
  };
}

/* surface (u, v) → point ; u et v de 0 à 1, v = 0 en haut */
function surface(nu, nv, fn) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn(i / nu, j / nv); pos.push(p.x, p.y, p.z); uv.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
/* normales douces, même le long des coutures */
function smooth(g) {
  g.computeVertexNormals(); const P = g.attributes.position, N = g.attributes.normal, at = new Map(), S = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const k = `${Math.round(P.getX(i) * 5e3)},${Math.round(P.getY(i) * 5e3)},${Math.round(P.getZ(i) * 5e3)}`; const e = at.get(k) || at.set(k, [0, 0, 0, []]).get(k); e[0] += N.getX(i); e[1] += N.getY(i); e[2] += N.getZ(i); e[3].push(i); }
  for (const [x, y, z, l] of at.values()) { const d = Math.hypot(x, y, z) || 1; for (const i of l) S.set([x / d, y / d, z / d], i * 3); }
  g.setAttribute('normal', new THREE.BufferAttribute(S.slice(), 3)); g.setAttribute('smoothN', new THREE.BufferAttribute(S, 3)); return g;
}
/* réunit plusieurs volumes simples en une seule pièce */
export function merge(list) {
  const pos = [], uv = [], idx = []; let n = 0;
  for (const g of list) { pos.push(...g.attributes.position.array); uv.push(...g.attributes.uv.array); for (const i of g.index.array) idx.push(i + n); n += g.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}

export function tailor(obj, M) {
  const extra = [];                                                              // os ajoutés : pans de cape et d'écharpe
  const centre = M.at('Spine1'), cut = slicer(M.torso, 'y', 'x', 'z', 0, centre.z), cutTrunk = slicer(M.trunk, 'y', 'x', 'z', 0, centre.z);
  const y = { neck: M.at('Neck').y, shoulder: M.at('LeftArm').y, waist: mix(M.at('Hips').y, M.at('Spine2').y, 0.42), hip: M.at('LeftUpLeg').y, knee: M.at('LeftLeg').y, ankle: M.at('LeftFoot').y };
  const nearest = (p, pool) => {                                                 // poids repris des 4 points du corps les plus proches
    const best = []; for (const q of pool) { const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2; if (best.length < 4 || d < best[3][0]) { best.push([d, q]); best.sort((a, b) => a[0] - b[0]); if (best.length > 4) best.pop(); } }
    const w = new Map(); for (const [d, q] of best) for (const [b, k] of q.w) w.set(b, (w.get(b) || 0) + k / (d + 1e-4)); return w;
  };
  const blend = (a, b, t) => { const w = new Map(), sum = m => [...m.values()].reduce((x, z) => x + z, 0) || 1, sa = sum(a), sb = sum(b); for (const [k, v] of a) w.set(k, v / sa * (1 - t)); for (const [k, v] of b) w.set(k, (w.get(k) || 0) + v / sb * t); return w; };
  const only = (...l) => { const w = new Map(); for (let i = 0; i < l.length; i += 2) if (l[i + 1] > 0) w.set(M.bones[l[i]] || l[i], l[i + 1]); return w; };
  /* pan de tissu sous les hanches : suit surtout le bassin, un peu les cuisses */
  const skirt = (p, k = 0.5) => { const d = (1 - ease(y.knee, y.hip + 0.04, p.y)) * k, l = ease(-0.09, 0.09, p.x); return only('Hips', 1 - d, 'LeftUpLeg', d * l, 'RightUpLeg', d * (1 - l)); };

  function piece(name, geo, weigh) {
    smooth(geo); const P = geo.attributes.position, used = [], id = new Map(), I = new Uint16Array(P.count * 4), W = new Float32Array(P.count * 4), p = V();
    for (let i = 0; i < P.count; i++) {
      const w = [...weigh(p.fromBufferAttribute(P, i))].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = w.reduce((a, b) => a + b[1], 0) || 1;
      w.forEach(([b, k], j) => { if (!id.has(b)) { id.set(b, used.length); used.push(b); } I[i * 4 + j] = id.get(b); W[i * 4 + j] = k / sum; });
    }
    if (M.s < 0) for (const k of ['position', 'normal', 'smoothN']) { const a = geo.attributes[k].array; for (let i = 0; i < a.length; i += 3) { a[i] *= -1; a[i + 2] *= -1; } }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
    const m = new THREE.SkinnedMesh(geo, null); m.name = name; m.frustumCulled = false; obj.add(m); m.updateMatrixWorld(true); used.forEach(b => b.updateMatrixWorld(true));
    m.bind(new THREE.Skeleton(used), m.matrixWorld); return m;
  }
  const newBone = (parent, name, p) => { const b = new THREE.Bone(); b.name = name; parent.add(b); b.position.copy(parent.worldToLocal(V(p.x * M.s, p.y, p.z * M.s))); b.updateMatrixWorld(true); extra.push(b); return b; };

  return {
    y, M,
    /* vêtement autour du torse. top/hem : hauteurs ; gap : ouverture devant (0 à 1) ; ease0 : aisance ; flare : évasement ; pinch : serré à la taille ; folds : plis */
    body({ name = 'tunique', top = y.neck - 0.015, hem = y.hip - 0.12, gap = 0, loose = 0.012, flare = 0.10, pinch = 0.6, folds = 0.010, count = 9, inner = 0, dip = 0, tilt = 0, back = 0, nv = 44 } = {}) {
      const g = surface(72, nv, (u, v) => {
        const a = mix(gap * Math.PI, TAU - gap * Math.PI, u), front = Math.cos(a);
        const collar = Math.max(0, front) ** 6 * dip, drop = back * ease(0.2, -0.9, front), Y = mix(top - collar - inner * 0.9 + Math.max(0, -front) * 0.01, hem - drop + tilt * Math.sin(a), v);
        const low = y.hip - 0.03, body = Y > low ? cutTrunk(Y)(a) : cut(low)(a);
        let r = body + loose * (1 - pinch * Math.exp(-(((Y - y.waist) / 0.05) ** 2)));
        if (Y > y.shoulder - 0.07) { const lim = 0.165 - inner - 0.055 * ease(y.shoulder, y.neck, Y); r = Math.min(r, lim / Math.max(0.35, Math.abs(Math.sin(a)))); }   // passe sous la manche
        const d = Math.max(0, y.waist - 0.02 - Y);
        r += d * flare + ease(0.02, 0.30, d) * folds * (Math.sin(a * count + 0.6) + 0.5 * Math.sin(a * (count * 2 + 1) + 2));
        return V(Math.sin(a) * r, Y, centre.z + Math.cos(a) * r);
      });
      return piece(name, g, p => { const t = 1 - ease(y.hip - 0.02, y.hip + 0.06, p.y); return t >= 1 ? skirt(p) : t <= 0 ? nearest(p, M.trunk) : blend(nearest(p, M.trunk), skirt(p), t); });
    },
    /* manche, de l'épaule (0) au poignet (1) */
    sleeve(side, { name = 'manche', from = -0.07, to = 1, loose = 0.012, end = 0.012, folds = 0.004, lift = 0 } = {}) {
      const S = side === 'L' ? 'Left' : 'Right', a = M.at(S + 'Arm'), b = M.at(S + 'Hand'), k = Math.sign(a.x), len = Math.abs(b.x - a.x), c = slicer(M.arm[side], 'x', 'y', 'z', a.y, a.z);
      const g = surface(28, 22, (u, v) => {
        const t = mix(from, to, v), X = a.x + k * len * t, q = V().lerpVectors(a, b, t), th = u * TAU, r = Math.min(c(X)(th), 0.085) + mix(loose, end, ease(0, 1, v)) + folds * Math.sin(v * 26 + Math.sin(th * 2) * 1.5) * ease(0.1, 0.35, v) + lift * ease(0.25, 0, v);
        return V(X, a.y + Math.sin(th) * r + (q.y - a.y) * 0.3, a.z + Math.cos(th) * r + (q.z - a.z) * 0.3);
      });
      return piece(name, g, p => nearest(p, M.arm[side]));
    },
    /* botte ou jambière */
    boot(side, { name = 'botte', top = y.knee - 0.06, bottom = y.ankle - 0.035, loose = 0.008, cuff = 0.012 } = {}) {
      const S = side === 'L' ? 'Left' : 'Right', a = M.at(S + 'Leg'), b = M.at(S + 'Foot'), cx = V().lerpVectors(a, b, 0.5), c = slicer(M.leg[side].filter(p => p.z < b.z + 0.075), 'y', 'x', 'z', cx.x, cx.z);
      const g = surface(28, 18, (u, v) => { const Y = mix(top, bottom, v), th = u * TAU, r = Math.min(0.105, Math.max(...[-0.03, 0, 0.03].map(d => c(Math.max(Y + d, y.ankle + 0.01))(th)))) + loose + 0.010 * ease(0.6, 0.15, v) + cuff * ease(0.16, 0, v) + (v < 0.17 && v > 0.12 ? -0.002 : 0); return V(cx.x + Math.sin(th) * r, Y + (v === 0 ? 0.012 * Math.cos(th) : 0), cx.z + Math.cos(th) * r); });
      return piece(name, g, () => only(S + 'Leg', 1));
    },
    /* bande : ceinture droite, ou sangle en travers (slant) */
    band({ name = 'ceinture', at = y.waist, height = 0.045, loose = 0.022, slant = 0, twist = 0, thick = 0.006 } = {}) {
      const g = surface(72, 4, (u, v) => { const a = u * TAU, Y = at + slant * Math.sin(a + twist) + (0.5 - v) * height, f = Y < y.hip - 0.03 ? cut(y.hip - 0.03) : cutTrunk(Math.min(Y, y.shoulder - 0.005)); let r = f(a) + loose + thick * Math.sin(v * Math.PI); if (Y > y.shoulder - 0.06) r = Math.min(r, 0.16 / Math.max(0.35, Math.abs(Math.sin(a)))); return V(Math.sin(a) * r, Y, centre.z + Math.cos(a) * r); });
      return piece(name, g, p => nearest(p, M.trunk));
    },
    /* point à la surface du torse, pour poser une boucle, une sacoche, un insigne */
    spot: (a, Y, out = 0.02) => { const r = cutTrunk(Y)(a) + out; return V(Math.sin(a) * r, Y, centre.z + Math.cos(a) * r); },
    /* petit objet rigide attaché à un os */
    solid: (name, geos, bone) => piece(name, merge([].concat(geos)), () => only(bone, 1)),
    /* plastron */
    plate({ name = 'plastron', top = y.shoulder + 0.030, bottom = y.waist + 0.035, loose = 0.026, dip = 0.035, point = 0.05 } = {}) {
      const g = surface(64, 24, (u, v) => { const a = u * TAU, f = Math.cos(a), Y = mix(top - dip * Math.max(0, f) ** 4 - 0.03 * Math.abs(Math.sin(a)) ** 4 * 2, bottom - point * Math.max(0, f) ** 8, v); let r = cutTrunk(Y)(a) + loose + 0.010 * Math.max(0, f) * Math.sin(Math.min(1, v * 1.4) * Math.PI); if (Y > y.shoulder - 0.10) r = Math.min(r, (0.158 - 0.045 * ease(y.shoulder - 0.02, y.neck, Y)) / Math.max(0.35, Math.abs(Math.sin(a)))); return V(Math.sin(a) * r, Y, centre.z + Math.cos(a) * r); });
      return piece(name, g, p => nearest(p, M.trunk));
    },
    /* épaulière en lames superposées */
    pauldron(side, { name = 'epauliere', size = 0.088, plates = 3, out = 0.030 } = {}) {
      const S = side === 'L' ? 'Left' : 'Right', c = M.at(S + 'Arm'), k = Math.sign(c.x), list = [], up = V(k * 0.52, 0.85, 0).normalize(), f = V(0, 0, 1), sd = V().crossVectors(up, f);
      // calotte sur l'épaule, puis lames qui descendent sur le bras
      for (let i = 0; i < plates; i++) {
        const t0 = i ? 0.62 + (i - 1) * 0.30 : 0.02, t1 = 0.92 + i * 0.30, r = size * (1 + 0.03 * i);
        list.push(surface(28, 7, (u, v) => { const a = u * TAU, t = mix(t0, t1, v), q = r * (1 + 0.07 * v), d = Math.cos(a) * k; const keep = d < 0 ? 1 + d * 0.45 : 1;   // moins long vers le cou
          return V(c.x - k * 0.012, c.y - 0.012, c.z).addScaledVector(up, Math.cos(t * keep) * q).addScaledVector(sd, Math.sin(t * keep) * Math.cos(a) * q).addScaledVector(f, Math.sin(t * keep) * Math.sin(a) * q * 1.02); }));
      }
      void out; return piece(name, merge(list), () => only(S + 'Shoulder', 0.86, S + 'Arm', 0.14));
    },
    /* col montant */
    collar({ name = 'col', height = 0.06, open = 0.12, loose = 0.02, flare = 0.02, drop = 0.03 } = {}) {
      const c = M.at('Neck');
      const g = surface(40, 8, (u, v) => { const a = mix(open * Math.PI, TAU - open * Math.PI, u), f = Math.max(0, Math.cos(a)), r = 0.058 + loose + flare * (1 - v) + 0.026 * v; return V(Math.sin(a) * r * 1.1, c.y - 0.012 + height * (1 - v) * (1 - 0.35 * f) - drop * f * v - 0.012 * v, c.z + 0.004 + Math.cos(a) * r); });
      return piece(name, g, p => only('Neck', ease(0, height, p.y - c.y) * 0.4, 'Spine3', 1));
    },
    /* écharpe : anneau épais et pan qui flotte */
    scarf({ name = 'echarpe', thick = 0.030, tail = 0.42, side = 1, front = false } = {}) {
      const c = M.at('Neck'), list = [];
      for (const [dy, r, t] of [[-0.010, 0.082, thick], [0.024, 0.072, thick * 0.85]]) list.push(surface(40, 12, (u, v) => { const a = u * TAU, b = v * TAU, w = t * (1 + 0.16 * Math.sin(a * 3 + dy * 90)), R = r + Math.cos(b) * w; return V(Math.sin(a) * R * 1.12, c.y + dy + Math.sin(b) * w * 0.78 - 0.024 * Math.cos(a) + 0.006 * Math.sin(a * 2), c.z + 0.008 + Math.cos(a) * R); }));
      const ring = piece(name, merge(list), () => only('Spine3', 0.7, 'Neck', 0.3)); if (!tail) return [ring];
      const z = front ? 1 : -1, base = V(side * 0.055, c.y - 0.025, c.z + z * 0.090), n = 5, chain = []; let up = M.bones.Spine3;
      for (let i = 0; i < n; i++) chain.push(up = newBone(up, 'scarf_' + i, V(base.x, base.y - tail * i / n, base.z)));
      const g = surface(8, 22, (u, v) => { const Y = base.y - tail * v, near = cutTrunk(Math.max(Y, y.hip))(front ? 0.2 : Math.PI) + 0.028; return V(base.x + (u - 0.5) * (0.075 + 0.05 * v) + 0.02 * v * side, Y, centre.z + z * (Math.max(near, 0.09) + 0.010 * Math.sin(u * 7 + v * 5))); });
      return [ring, piece(name + ' pan', g, p => { const t = Math.max(0, (base.y - p.y) / tail * n), i = Math.min(n - 1, Math.floor(t)), f = Math.min(1, t - i); return only(chain[i], 1 - f * 0.999, chain[Math.min(n - 1, i + 1)], f * 0.999 + 0.001); })];
    },
    /* cape dans le dos ; shoulder : une seule épaule si différent de 0 */
    cape({ name = 'cape', length = 1.0, width = 0.27, flare = 0.16, folds = 0.016, count = 7, shoulder = 0 } = {}) {
      const top = y.shoulder + 0.060, C = 3, R = 4, chains = [];
      for (let c = 0; c < C; c++) { let up = M.bones.Spine3; const row = []; for (let r = 0; r < R; r++) row.push(up = newBone(up, `cape_${c}_${r}`, V((c - 1) * width * 0.8, top - 0.10 - r * length / R, centre.z - 0.14))); chains.push(row); }
      const g = surface(56, 40, (u, v) => {
        const k = u * 2 - 1, Y0 = top - Math.abs(k) ** 2.4 * 0.035, Y = Y0 - length * v + 0.03 * Math.abs(k) * v, w = mix(0.105, width, ease(0, 0.24, v)) + flare * v * 0.7;
        const x = k * w + shoulder * 0.03, wrap = Math.abs(k) ** 3 * mix(0.125, 0.10, v), away = cut(Math.max(Y, y.hip - 0.03))(Math.PI) + 0.030 + 0.05 * ease(0.05, 0.25, v) + 0.10 * v;
        return V(x, Y, centre.z - mix(0.070, away, ease(0, 0.16, v)) + wrap + folds * ease(0.05, 0.6, v) * Math.sin(u * count * TAU) * (0.6 + 0.4 * Math.sin(u * 11)));
      });
      return piece(name, g, p => {
        const v = Math.min(1, Math.max(0, (top - 0.10 - p.y) / length)) * R, i = Math.min(R - 1, Math.floor(v)), f = Math.min(1, v - i), c = Math.min(1.999, Math.max(0, p.x / (width * 0.8) + 1)), j = Math.floor(c), h = c - j, w = new Map(), hold = ease(top - 0.16, top - 0.05, p.y);
        const add = (b, q) => q > 0 && w.set(b, (w.get(b) || 0) + q); add(M.bones.Spine3, hold); for (const [jj, q] of [[j, 1 - h], [j + 1, h]]) { add(chains[jj][i], q * (1 - f) * (1 - hold)); add(chains[jj][Math.min(R - 1, i + 1)], q * f * (1 - hold)); } return w;
      });
    },
    /* capuche relevée */
    hood({ name = 'capuche', size = 1, open = 0.30 } = {}) {
      const h = M.at('Head'), n = M.at('Neck'), c = V(0, h.y + 0.100, h.z - 0.006), low = n.y - 0.035, H = 0.62;
      // haut : coque autour des cheveux ; bas : le tissu se resserre au cou puis s'étale sur les épaules
      const g = surface(48, 34, (u, v) => {
        const a = mix(open * Math.PI * (v < H ? 1 : mix(1, 0.45, ease(H, 0.95, v))), 0, 0), th = mix(a, TAU - a, u), f = Math.cos(th), sn = Math.sin(th), r = 0.150 * size;
        if (v < H) { const t = mix(0.02, 1.75, v / H), tip = Math.exp(-((t - 0.8) ** 2) * 3) * Math.max(0, -f) * 0.045; return V(sn * (r + tip) * Math.sin(t) * 0.97, c.y + Math.cos(t) * r * 1.10, c.z + f * (r + tip) * Math.sin(t) * 1.05); }
        const k = (v - H) / (1 - H), top = c.y + Math.cos(1.75) * r * 1.10, R = mix(r * 0.98, 0.098, ease(0, 0.62, k)) + 0.058 * ease(0.60, 1, k);
        return V(sn * R * mix(0.97, 1.12, k), mix(top, low, k) - 0.020 * Math.abs(sn) * ease(0.6, 1, k), mix(c.z, n.z - 0.004, k) + f * R * mix(1.05, 0.92, k) + 0.005 * Math.sin(th * 9) * Math.sin(k * Math.PI));
      });
      return piece(name, g, p => { const t = ease(n.y + 0.01, h.y + 0.04, p.y); return only('Head', t, 'Spine3', 1 - t); });
    }
  };
}

/* ---------- tissus peints ---------- */
const hex = c => new THREE.Color(c), css = (c, k = 1, a = 1) => { const x = hex(c).convertLinearToSRGB(); return `rgba(${[x.r, x.g, x.b].map(v => Math.round(Math.min(1, v * k) * 255)).join()},${a})`; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
/* base : couleur · folds : plis · trim : [[couleur, haut, épaisseur]] en hauteur · side : bordure des ouvertures · worn : usure 0 à 1 · torn : bas déchiré · patch : pièces cousues · plates : lames de métal · draw : dessin libre */
export function fabric({ w = 1024, h = 1024, base = '#777', folds = 0.5, count = 14, trim = [], side = null, worn = 0, torn = 0, patch = [], plates = 0, seed = 7, grain = 0.05, shade = null, draw = null } = {}) {
  const [c, g] = canvas(w, h), R = rnd(seed); g.fillStyle = css(base); g.fillRect(0, 0, w, h);
  if (shade) { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, css(shade, 1, 0)); l.addColorStop(1, css(shade, 1, 0.85)); g.fillStyle = l; g.fillRect(0, 0, w, h); }
  for (let i = 0; i < count * 2 && folds; i++) {                                 // plis peints : une ombre fine et un reflet à côté
    const x = R() * w, y0 = R() * h * 0.5, l = h * (0.25 + R() * 0.6), b = (R() - 0.5) * w * 0.05, t = w * (0.003 + R() * 0.007);
    for (const [k, dx, a] of [[0.62, 0, 0.30], [1.25, t * 1.6, 0.20]]) { g.beginPath(); g.moveTo(x + dx - t, y0); g.quadraticCurveTo(x + b + dx, y0 + l / 2, x + dx, y0 + l); g.quadraticCurveTo(x + b + dx + t * 2, y0 + l / 2, x + dx + t, y0); g.fillStyle = css(base, k, a * folds); g.fill(); }
  }
  for (let i = 0; i < plates; i++) { const yy = i / plates * h; g.fillStyle = css(base, 1.35, 0.9); g.fillRect(0, yy, w, h * 0.012); g.fillStyle = css(base, 0.45, 0.9); g.fillRect(0, yy + h / plates - h * 0.016, w, h * 0.016); }
  if (draw) draw(g, w, h);
  for (const [col, y0, t] of trim) { g.fillStyle = css(col); g.fillRect(0, y0 * h, w, t * h); g.fillStyle = css(col, 0.55, 0.8); g.fillRect(0, (y0 + t) * h, w, h * 0.004); g.fillRect(0, y0 * h - h * 0.004, w, h * 0.004); }
  if (side) { const t = side[1] * w; for (const x of [0, w - t]) { g.fillStyle = css(side[0]); g.fillRect(x, 0, t, h); g.fillStyle = css(side[0], 0.55, 0.8); g.fillRect(x ? x - w * 0.003 : t, 0, w * 0.003, h); } }
  for (const [px, py, s, col, rot = 0] of patch) {                               // pièce cousue, points visibles
    g.save(); g.translate(px * w, py * h); g.rotate(rot); g.fillStyle = css(col); g.fillRect(-s * w / 2, -s * h / 2, s * w, s * h); g.strokeStyle = css('#e9dcc0', 1, 0.9); g.lineWidth = w * 0.004; g.setLineDash([w * 0.012, w * 0.010]); g.strokeRect(-s * w * 0.42, -s * h * 0.42, s * w * 0.84, s * h * 0.84); g.restore();
  }
  for (let i = 0; i < worn * 60; i++) { const x = R() * w, yy = h * (1 - R() ** 1.6 * 0.9), r = w * (0.01 + R() * 0.05), l = g.createRadialGradient(x, yy, 0, x, yy, r); l.addColorStop(0, css('#3a2a1c', 1, 0.34 * worn)); l.addColorStop(1, css('#3a2a1c', 1, 0)); g.fillStyle = l; g.fillRect(x - r, yy - r, r * 2, r * 2); }
  for (let i = 0; i < worn * 26; i++) { g.strokeStyle = css('#2a1d14', 1, 0.55 * worn); g.lineWidth = w * 0.0025; const x = R() * w, yy = R() * h; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + (R() - 0.5) * w * 0.05, yy + R() * h * 0.05); g.stroke(); }
  if (torn) { g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.beginPath(); g.moveTo(0, h); const n = 34; for (let i = 0; i <= n; i++) g.lineTo(i / n * w, h * (1 - torn * (i % 2 ? 0.15 + 0.35 * R() : 0.45 + 0.55 * R()) * (i === 0 || i === n ? 0.6 : 1))); g.lineTo(w, h); g.fill(); g.globalCompositeOperation = 'source-over'; }
  if (grain) { const d = g.getImageData(0, 0, w, h), a = d.data; for (let i = 0; i < a.length; i += 4) { const k = 1 + (R() - 0.5) * grain; a[i] *= k; a[i + 1] *= k; a[i + 2] *= k; } g.putImageData(d, 0, 0); }
  return c;
}
/* change la couleur d'une image de la base en gardant ses plis ; cut : bas coupé (0 à 1), en dents irrégulières */
export function dye(img, { color, light = 1, contrast = 1, mid = 0.5, keepAlpha = true, cut = 0, worn = 0, trim = [], seed = 5 }) {
  const [c, g] = canvas(img.width, img.height), R = rnd(seed), w = c.width, h = c.height; g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, w, h), a = d.data, t = hex(color).convertLinearToSRGB();
  for (let i = 0; i < a.length; i += 4) { const l = Math.max(0, ((0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2]) / 255 - mid) * contrast + light); a[i] = Math.min(255, t.r * l * 255); a[i + 1] = Math.min(255, t.g * l * 255); a[i + 2] = Math.min(255, t.b * l * 255); if (!keepAlpha) a[i + 3] = 255; }
  g.putImageData(d, 0, 0);
  g.globalCompositeOperation = 'source-atop'; for (const [col, y0, k] of trim) { g.fillStyle = css(col); g.fillRect(0, y0 * h, w, k * h); }
  for (let i = 0; i < worn * 70; i++) { const x = R() * w, y = R() * h, r = w * (0.01 + R() * 0.05), l = g.createRadialGradient(x, y, 0, x, y, r); l.addColorStop(0, css('#33251a', 1, 0.4 * worn)); l.addColorStop(1, css('#33251a', 1, 0)); g.fillStyle = l; g.fillRect(x - r, y - r, r * 2, r * 2); }
  g.globalCompositeOperation = 'source-over';
  if (cut) { g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.beginPath(); g.moveTo(0, h); const n = 30; for (let i = 0; i <= n; i++) g.lineTo(i / n * w, h * (1 - cut + (i % 2 ? 0.05 : -0.01) * (0.5 + R()))); g.lineTo(w, h); g.fill(); g.globalCompositeOperation = 'source-over'; }
  return c;
}
/* volumes simples, placés et tournés */
export const shape = (g, p, rot = [0, 0, 0], s = [1, 1, 1]) => { g.applyMatrix4(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(...s))); return g; };
