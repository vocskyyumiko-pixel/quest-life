/* Pose et vie du personnage : appui sur une jambe, bras relâchés, doigts pliés, respiration,
   clignement des yeux, regard qui suit la souris, cheveux et manteau qui bougent.
   Fonctionne avec les trois squelettes utilisés : les os sont retrouvés par leur rôle. */
import * as THREE from '../vendor/three.module.js';
import { shared } from './anime.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), QI = () => new THREE.Quaternion();
const side = (l, r) => ({ L: l, R: r });
const ROLES = {
  hips: /^(Bip001_Pelvis|COG|Hips)$/, spine: /^(Bip001_Spine1|spine|Spine1)$/, chest: /^(Bip001_Spine2|chest|Spine2)$/, neck: /^(Bip001_Neck|neck|Neck)$/, head: /^(Bip001_Head|head|Head)$/,
  collar: side(/^(Bip001_L_Clavicle|L_collar|LeftShoulder)$/, /^(Bip001_R_Clavicle|R_collar|RightShoulder)$/),
  arm: side(/^(Bip001_L_UpperArm|L_arm|LeftArm)$/, /^(Bip001_R_UpperArm|R_arm|RightArm)$/),
  fore: side(/^(Bip001_L_Forearm|L_elbow|LeftForeArm)$/, /^(Bip001_R_Forearm|R_elbow|RightForeArm)$/),
  hand: side(/^(Bip001_L_Hand|L_hand|LeftHand)$/, /^(Bip001_R_Hand|R_hand|RightHand)$/),
  thigh: side(/^(Bip001_L_Thigh|L_leg|LeftUpLeg)$/, /^(Bip001_R_Thigh|R_leg|RightUpLeg)$/),
  calf: side(/^(Bip001_L_Calf|L_knee|LeftLeg)$/, /^(Bip001_R_Calf|R_knee|RightLeg)$/),
  foot: side(/^(Bip001_L_Foot|L_ankle|LeftFoot)$/, /^(Bip001_R_Foot|R_ankle|RightFoot)$/)
};
const FINGERS = side(/^(Bip001_L_Finger[1-4]\d?|L_(index|middle|ring|little)finger_[ABC]|LeftHand(Index|Middle|Ring|Pinky)[123])$/, /^(Bip001_R_Finger[1-4]\d?|R_(index|middle|ring|little)finger_[ABC]|RightHand(Index|Middle|Ring|Pinky)[123])$/);
const fingerRow = n => /Finger1|index/i.test(n) ? 0 : /Finger2|middle/i.test(n) ? 1 : /Finger3|ring/i.test(n) ? 2 : 3;
const fingerJoint = n => { const m = n.match(/Finger\d(\d?)$/); return m ? +(m[1] || 0) : /(_A|1)$/.test(n) ? 0 : /(_B|2)$/.test(n) ? 1 : 2; };
/* pied à plat du squelette Bip001 : certaines scènes le livrent en pleine action */
const FLAT = side([0.453, -0.453, -0.543, 0.543], [0.543, -0.543, -0.453, 0.453]);
/* [os, amplitude, vitesse] */
const SWAY = [[/hair/i, 0.022, 2.1], [/coat|skirt|cape|mantle/i, 0.010, 1.25], [/hood|topsHem|cloth|scarf|chain|belt|ribbon/i, 0.012, 1.6]];

/* modèles sans squelette : quelques os et des poids calculés sur la forme, pour baisser les bras et respirer */
function rig(root) {
  const meshes = []; root.traverse(o => { if (o.isMesh) meshes.push(o); });
  if (!meshes.length || meshes.some(m => m.isSkinnedMesh)) return null;
  const ease = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, p = V();
  const each = (m, fn) => { const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i++) fn(p.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld), i); };
  const solid = meshes.filter(m => !/ trait$/.test(m.name)), tip = { L: V(), R: V() };
  for (const m of solid) each(m, v => { if (v.y > 0.6 && v.y < 1) { if (v.x > tip.L.x) tip.L.copy(v); if (v.x < tip.R.x) tip.R.copy(v); } });
  if (tip.L.x < 0.3 || tip.R.x > -0.3) return null;                             // bras introuvables : on ne touche à rien
  const holder = new THREE.Group(); holder.matrixAutoUpdate = false; holder.matrix.copy(root.matrixWorld).invert(); root.add(holder);
  const bones = [], bone = (up, x, y, z) => { const b = new THREE.Bone(); up.add(b); b.position.set(x, y, z); if (up.isBone) b.position.sub(up.userData.at); b.userData.at = V(x, y, z); b.name = 'rig' + bones.length; bones.push(b); return b; };
  const base = bone(holder, 0, 0, 0), spine = bone(base, 0, 0.98, 0), head = bone(spine, 0, 1.47, 0), arm = {}, fore = {}, axis = {};
  for (const s of ['L', 'R']) {
    const k = s === 'L' ? 1 : -1, a = V(k * 0.165, 1.37, -0.02), d = tip[s].clone().sub(a), n = d.clone().normalize(), e = a.clone().addScaledVector(n, d.length() * 0.47);
    arm[s] = bone(spine, a.x, a.y, a.z); fore[s] = bone(arm[s], e.x, e.y, e.z); axis[s] = { a, n, l: d.length() };
  }
  const id = b => bones.indexOf(b), done = new Set();
  for (const m of meshes) {
    const g = m.geometry; if (done.has(g)) continue; done.add(g);
    const n = g.attributes.position.count, I = new Uint16Array(n * 4), W = new Float32Array(n * 4), part = /face|hair|eye/i.test(m.name);
    each(m, (v, i) => {
      const s = v.x > 0 ? 'L' : 'R', { a, n: dir, l } = axis[s], x = Math.abs(v.x), t = p.clone().sub(a).dot(dir) / l;
      const neck = part || x < 0.13 ? ease(1.47, 1.53, v.y) : 0;
      // limite entre le bras et le manteau : une droite de l'aisselle vers le bas
      const wall = 0.150 + Math.max(0, 1.24 - v.y) * 0.34, out = part ? 0 : ease(wall - 0.030, wall + 0.030, x) * ease(-0.16, 0.10, t);
      const elbow = ease(0.38, 0.56, t), back = ease(0, 1.0, (v.y - 0.80) / 0.35), rest = (1 - out) * (1 - neck);
      const w = [[id(spine), rest * back], [id(base), rest * (1 - back)], [id(head), (1 - out) * neck], [id(arm[s]), out * (1 - elbow)], [id(fore[s]), out * elbow]].sort((q, r) => r[1] - q[1]).slice(0, 4);
      const sum = w.reduce((q, r) => q + r[1], 0); w.forEach(([b, k], j) => { I[i * 4 + j] = b; W[i * 4 + j] = k / sum; });
    });
    g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
  }
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  for (const m of meshes) {
    const n = new THREE.SkinnedMesh(m.geometry, m.material); n.name = m.name; n.position.copy(m.position); n.quaternion.copy(m.quaternion); n.scale.copy(m.scale); n.frustumCulled = false;
    m.parent.add(n); m.removeFromParent(); n.updateMatrixWorld(true); n.bind(skeleton, n.matrixWorld);
  }
  return { spine, head, arm, fore };
}

export function makeIdle(root, { arms = 0.17, blink = [], smile = [] } = {}) {
  root.updateMatrixWorld(true);
  const outer = re => { let f = null; root.traverse(o => { if (!f && o.isBone && re.test(o.name)) f = o; }); return f; };
  const B = {}; for (const [k, v] of Object.entries(ROLES)) B[k] = v instanceof RegExp ? outer(v) : { L: outer(v.L), R: outer(v.R) };
  const pos = b => b.getWorldPosition(V()), wq = b => b.getWorldQuaternion(QI());
  /* applique une rotation exprimée dans le monde */
  const spin = (b, q) => { const p = wq(b.parent); b.quaternion.premultiply(p.clone().invert().multiply(q).multiply(p)); b.updateMatrixWorld(true); };
  const aim = (b, child, dir) => spin(b, QI().setFromUnitVectors(pos(child).sub(pos(b)).normalize(), dir.clone().normalize()));
  const about = (x, y, z) => QI().setFromEuler(new THREE.Euler(x, y, z));

  const full = B.hips && B.chest && ['arm', 'fore', 'hand'].every(k => B[k].L && B[k].R);
  const legs = full && ['thigh', 'calf', 'foot'].every(k => B[k].L && B[k].R);
  const feet = {}, puppet = B.hips ? null : rig(root); let lift = 0;

  if (full) {
    if (/^Bip001/.test(B.head?.name)) { spin(B.head, QI().set(0.5, 0.5, 0.5, 0.5).multiply(wq(B.head).invert())); }   // tête droite, même dans une scène d'action
    for (const s of ['L', 'R']) {
      const k = s === 'L' ? 1 : -1;
      // sens de la paume, relevé avant de baisser le bras
      const fingers = []; B.hand[s].traverse(o => { if (o.isBone && FINGERS[s].test(o.name) && o.parent.name !== o.name) fingers.push(o); });
      const first = r => fingers.find(f => fingerRow(f.name) === r && fingerJoint(f.name) === 0), index = first(0), little = first(3), middle = first(1);
      const palm = () => pos(middle).sub(pos(B.hand[s])).cross(pos(index).sub(pos(little))).normalize();
      const sign = index && little && middle ? (palm().y < 0 ? 1 : -1) : 0;
      if (B.collar[s]) spin(B.collar[s], about(0, 0, -k * 0.05));
      const front = s === 'L' ? 0.02 : -0.03;                                   // les deux bras ne sont pas symétriques
      aim(B.arm[s], B.fore[s], V(k * arms, -1, front - 0.03));
      aim(B.fore[s], B.hand[s], V(k * arms * 0.45, -1, 0.20 + front));
      if (/^[LR]_hand$/.test(B.hand[s].name)) B.hand[s].scale.multiplyScalar(0.9);   // mains, trop grandes
      if (sign) {
        aim(B.hand[s], middle, V(k * 0.02, -1, 0.12));
        for (const f of fingers.sort((a, b) => fingerJoint(a.name) - fingerJoint(b.name))) {
          const j = fingerJoint(f.name); let next = null; f.traverse(c => { if (!next && c.isBone && c.name !== f.name && FINGERS[s].test(c.name)) next = c; });
          const dir = next ? pos(next).sub(pos(f)) : pos(f).sub(pos(f.parent)); if (dir.lengthSq() < 1e-10) continue;
          const axis = dir.normalize().cross(palm().multiplyScalar(sign)).normalize();
          spin(f, QI().setFromAxisAngle(axis, [0.22, 0.42, 0.28][j] * (/^[LR]_/.test(f.name) ? 1.3 : 1) * (0.75 + 0.2 * fingerRow(f.name))));
        }
      }
    }
    if (legs) {                                                                 // position voulue des chevilles
      const length = s => pos(B.thigh[s]).distanceTo(pos(B.calf[s])) + pos(B.calf[s]).distanceTo(pos(B.foot[s])), up = [];
      for (const s of ['L', 'R']) {
        const f = B.foot[s], p = pos(f), k = s === 'L' ? 1 : -1, free = s === 'L'; let q = wq(f);
        const flat = /^Bip001/.test(f.name) && QI().fromArray(FLAT[s]).normalize();
        if (flat && q.angleTo(flat) > 0.15) { q = flat; p.y = length(s) * 0.129; p.z = -0.063; f.traverse(o => { if (/Toe0$/.test(o.name) && o.parent.name !== o.name) o.quaternion.set(0, 0, Math.SQRT1_2, Math.SQRT1_2); }); }
        feet[s] = { p: V(k * (free ? 0.120 : 0.085), p.y, p.z + (free ? 0.050 : -0.010)), turn: about(0, k * (free ? 0.16 : 0.05), 0).multiply(q) };
        // hauteur du bassin pour une jambe d'appui presque tendue
        const h = pos(B.thigh[s]).add(V(-0.022, 0, 0)), r = length(s) * (free ? 0.996 : 0.997), dx = h.x - feet[s].p.x, dz = h.z - feet[s].p.z;
        up.push(feet[s].p.y + Math.sqrt(Math.max(0, r * r - dx * dx - dz * dz)) - h.y);
      }
      lift = THREE.MathUtils.clamp(Math.min(...up), -0.06, 0.15);
      root.parent?.scale.setScalar(1.7 / (1.7 + lift));                         // même taille à l'écran, jambes tendues ou non
    }
  }

  // souvenir de la pose : chaque image repart de là
  const saved = []; const keep = b => { if (b && !saved.some(x => x.b === b)) saved.push({ b, q: b.quaternion.clone(), p: b.position.clone() }); };
  if (full) { [B.hips, B.spine, B.chest, B.neck, B.head].forEach(keep); for (const s of ['L', 'R']) [B.collar[s], B.arm[s], B.fore[s], B.thigh[s], B.calf[s], B.foot[s]].forEach(keep); }
  const sway = [];
  root.traverse(o => {
    if (!o.isBone || o.parent?.name === o.name || /_end$|InCoat|Opp/i.test(o.name)) return;
    const kind = SWAY.find(([re]) => re.test(o.name)); if (!kind) return;
    let depth = 0; for (let p = o.parent; p?.isBone; p = p.parent) if (kind[0].test(p.name) && p.name !== p.parent?.name) depth++;
    const inv = wq(o.parent).invert();
    sway.push({ o, base: o.quaternion.clone(), x: V(1, 0, 0).applyQuaternion(inv), z: V(0, 0, 1).applyQuaternion(inv), a: kind[1] * (0.6 + depth * 0.35), f: kind[2], d: depth * 0.7 });
  });

  /* jambe : place la cheville, genou vers l'avant (turn : orientation du personnage) */
  function leg(s, turn) {
    const T = feet[s].p.clone().applyMatrix4(root.parent.matrixWorld), a = pos(B.thigh[s]), b = pos(B.calf[s]), c = pos(B.foot[s]);
    const l1 = a.distanceTo(b), l2 = b.distanceTo(c), d = Math.min(a.distanceTo(T), (l1 + l2) * 0.9995), dir = T.clone().sub(a).normalize();
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const pole = V(s === 'L' ? 0.16 : -0.10, 0, 1).applyQuaternion(turn); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    aim(B.thigh[s], B.calf[s], dir.clone().multiplyScalar(x).addScaledVector(pole, h));
    aim(B.calf[s], B.foot[s], T.sub(pos(B.calf[s])));
    const f = B.foot[s]; f.quaternion.copy(wq(f.parent).invert().multiply(turn.clone().multiply(feet[s].turn))); f.updateMatrixWorld(true);
  }

  const look = { x: 0, y: 0, tx: 0, ty: 0 }, headF = V(), headR = V(), q = QI(), q2 = QI();
  const headRest = B.head ? wq(root.parent).invert().multiply(wq(B.head)).invert() : null;
  // centre des yeux dans le repère de la tête
  const eyes = []; if (B.head) root.traverse(o => { if (o.isSkinnedMesh && /eye[01]$/i.test(o.name)) { const c = V(), v = V(), n = o.geometry.attributes.position.count; for (let i = 0; i < n; i++) c.add(o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld)); eyes.push(B.head.worldToLocal(c.divideScalar(n))); } });
  let nextBlink = 2, joy = 0, before = 0;
  const setMorph = (list, v) => { for (const [m, i] of list) m.morphTargetInfluences[i] = v; };

  return {
    look(x, y) { look.tx = THREE.MathUtils.clamp(x, -1, 1); look.ty = THREE.MathUtils.clamp(y, -1, 1); },
    cheer() { joy = 1; },
    /* avance l'animation ; renvoie l'orientation de la tête pour l'ombre du visage */
    run(t) {
      const dt = Math.min(0.1, Math.max(0, t - before)); before = t; joy = Math.max(0, joy - dt * 0.4);
      const ease = 1 - Math.exp(-dt * 4); look.x += (look.tx - look.x) * ease; look.y += (look.ty - look.y) * ease;
      for (const { b, q: r, p } of saved) { b.quaternion.copy(r); b.position.copy(p); }
      const breath = Math.sin(t * 1.55), slow = Math.sin(t * 0.42), happy = Math.sin(Math.min(1, joy * 1.6) * Math.PI / 2);
      for (const w of sway) {
        const k = Math.sin(t * w.f - w.d) + 0.4 * Math.sin(t * w.f * 0.43 + w.d * 2);
        w.o.quaternion.copy(w.base).premultiply(q.setFromAxisAngle(w.x, w.a * k)).premultiply(q2.setFromAxisAngle(w.z, w.a * 0.6 * Math.sin(t * w.f * 0.7 + w.d)));
      }
      root.parent.updateMatrixWorld(true);
      if (full) {
        const turn = wq(root.parent), back = turn.clone().invert(), W = (x, y, z) => turn.clone().multiply(about(x, y, z)).multiply(back);   // axes du personnage
        if (legs) {
          const target = pos(B.hips).add(V(-0.022 - slow * 0.008, lift - 0.003 + breath * 0.0012, 0).applyQuaternion(turn));
          B.hips.position.copy(B.hips.parent.worldToLocal(target)); B.hips.updateMatrixWorld(true);
          spin(B.hips, W(0, -0.05 + slow * 0.012, -0.030 - slow * 0.008));
          if (B.spine) spin(B.spine, W(0.012, 0.015, 0.024 + slow * 0.006));
        }
        spin(B.chest, W(-0.012 - breath * 0.012, 0.02, 0.014));
        for (const s of ['L', 'R']) {
          const k = s === 'L' ? 1 : -1;
          if (B.collar[s]) spin(B.collar[s], W(0, 0, k * breath * 0.010));
          spin(B.arm[s], W(breath * 0.006 - 0.004 * slow, 0, k * (0.004 + breath * 0.004)));
          spin(B.fore[s], W(-0.02 * Math.sin(t * 0.8 + k), 0, 0));
        }
        if (B.neck) spin(B.neck, W(0.02 + look.y * 0.10 + happy * 0.03, look.x * 0.20, 0));
        if (B.head) spin(B.head, W(-0.03 + look.y * 0.12 - breath * 0.006 + happy * 0.05 * Math.sin(t * 7), 0.10 + slow * 0.05 + look.x * 0.28, 0.022));
        if (legs) { leg('L', turn); leg('R', turn); }
      }
      if (puppet) {                                                             // modèle sans squelette d'origine
        const { spine, head, arm, fore } = puppet;
        spine.rotation.set(-0.006 - breath * 0.006, slow * 0.012, slow * 0.005); head.rotation.set(-0.02 + look.y * 0.10 + breath * 0.004 + happy * 0.05 * Math.sin(t * 7), 0.04 + slow * 0.04 + look.x * 0.22, 0.015);
        for (const s of ['L', 'R']) { const k = s === 'L' ? 1 : -1; arm[s].rotation.set(breath * 0.006, 0, -k * (0.15 - breath * 0.005)); fore[s].rotation.set(-0.14 - 0.015 * Math.sin(t * 0.8 + k), 0, -k * 0.03); }
        root.updateMatrixWorld(true);
      }
      ['uEyeL', 'uEyeR'].forEach((n, i) => { const v = shared[n].value; if (eyes[i]) B.head.localToWorld(v.copy(eyes[i])); else v.set(0, -9, 0); });
      if (blink.length) {                                                       // un clignement toutes les 2 à 6 secondes, parfois double
        if (t > nextBlink + 0.16) nextBlink = t + (Math.random() < 0.18 ? 0.12 : 2 + Math.random() * 4);
        const k = (t - nextBlink) / 0.16; setMorph(blink, k > 0 && k < 1 ? Math.sin(k * Math.PI) : 0);
      }
      if (smile.length) setMorph(smile, Math.max(0.06, happy * 0.9));
      const o = puppet ? wq(puppet.head) : wq(headRest ? B.head : root.parent); if (headRest) o.multiply(headRest);
      return { f: headF.set(0, 0, 1).applyQuaternion(o), r: headR.set(1, 0, 0).applyQuaternion(o) };
    }
  };
}
