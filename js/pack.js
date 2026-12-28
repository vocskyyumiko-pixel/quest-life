/* Préparation d'un personnage : le .fbx est lu en arrière-plan (sans figer le jeu), nettoyé,
   puis gardé « prêt à afficher » sur l'appareil pour que les fois suivantes soient presque immédiates.
   Ce fichier sert à la fois de tâche de fond (prepare) et de lecteur (unpack). */
import * as THREE from '../vendor/three.module.js';
import { FBXLoader } from '../vendor/FBXLoader.js';
import { optimise, isHidden } from './anime.js';

const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const meshesOf = root => { const l = []; root.traverse(o => { if (o.isMesh) l.push(o); }); return l; };

/* un fichier peut contenir plusieurs personnages, ou plusieurs fois le même : on n'en garde qu'un */
function isolate(obj, pick) {
  const groups = [...new Set(meshesOf(obj).filter(m => /body/i.test(m.name)).map(m => m.parent))].filter(g => g !== obj);
  if (groups.length < 2 && !pick) return;
  const chosen = (pick && groups.find(g => new RegExp(pick, 'i').test(g.name))) || groups.find(g => !/cine|dialog/i.test(g.name)) || groups[0];
  if (!chosen) return;
  const names = new Set();
  for (const m of meshesOf(obj)) {
    let p = m; while (p && p !== chosen) p = p.parent;
    if (!p || names.has(m.name)) m.removeFromParent(); else names.add(m.name);               // un même groupe contient parfois deux fois chaque pièce
  }
}
function prepare(bytes, look) {
  const manager = new THREE.LoadingManager(); manager.setURLModifier(() => BLANK);            // les images sont chargées à part
  const warn = console.warn; let obj;
  try { console.warn = () => {}; obj = new FBXLoader(manager).parse(bytes, ''); } finally { console.warn = warn; }   // avertissements sans intérêt
  isolate(obj, look.pick);
  const drop = look.drop && new RegExp(look.drop, 'i'), hide = look.hide && new RegExp(look.hide, 'i');
  // versions simplifiées superposées au modèle détaillé, armes posées par terre
  for (const o of meshesOf(obj)) if (/lod[1-9]|lowmesh/i.test(o.name) || /^weapon\d*$/i.test(o.name) || drop?.test(o.name)) o.removeFromParent();
  const meshes = meshesOf(obj);
  if (!meshes.length) throw new Error('Aucun personnage dans ce fichier');
  return pack(obj, hide);
}
/* personnage déjà en mémoire → données prêtes à garder */
export function pack(obj, hide) {
  const meshes = meshesOf(obj);
  // on ne garde que les pièces affichées et les os qui les animent
  const keep = new Set([obj]), up = o => { for (; o && !keep.has(o); o = o.parent) keep.add(o); };
  for (const m of meshes) { up(m); m.skeleton?.bones.forEach(up); }
  const nodes = [], at = new Map(), skeletons = [];
  obj.traverse(o => { if (keep.has(o)) { at.set(o, nodes.length); nodes.push(o); } });
  const attr = a => ({ array: a.array, size: a.itemSize, norm: a.normalized });
  const list = nodes.map((o, i) => {
    const n = { name: o.name, bone: !!o.isBone, parent: i ? at.get(o.parent) ?? 0 : -1, p: o.position.toArray(), q: o.quaternion.toArray(), s: o.scale.toArray() };
    if (!o.isMesh) return n;
    const mats = [].concat(o.material), morphs = Object.entries(o.morphTargetDictionary || {}), find = re => morphs.find(([k]) => re.test(k))?.[1];
    const wanted = [find(/(^|_)Blink(_\d|$)/i), find(/(^|_)Smile01(_\d|$)/i) ?? find(/(^|_)Smile(_\d|$)/i)], used = wanted.filter(v => v !== undefined);
    const g = optimise(o.geometry, k => !isHidden(mats[k].name) && !hide?.test(mats[k].name), used);
    n.mesh = {
      mats: mats.map(m => ({ name: m.name, normalMap: m.normalMap && { name: m.normalMap.name } })), multi: Array.isArray(o.material),
      attrs: Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, attr(a)])), index: g.index.array, groups: g.groups.map(x => [x.start, x.count, x.materialIndex]),
      morphs: (g.morphAttributes.position || []).map(attr), relative: g.morphTargetsRelative, blink: wanted[0] === undefined ? -1 : 0, smile: wanted[1] === undefined ? -1 : used.length - 1
    };
    if (o.skeleton) {
      n.mesh.bind = o.bindMatrix.toArray(); n.mesh.skin = skeletons.length;
      skeletons.push({ bones: o.skeleton.bones.map(b => at.get(b) ?? 0), inverses: new Float32Array(o.skeleton.boneInverses.flatMap(m => m.toArray())) });
    }
    return n;
  });
  return { nodes: list, skeletons };
}
/* tampons transmis sans copie */
function buffers(pack) {
  const s = new Set(pack.skeletons.map(k => k.inverses.buffer));
  for (const { mesh } of pack.nodes) if (mesh) { s.add(mesh.index.buffer); for (const a of [...Object.values(mesh.attrs), ...mesh.morphs]) s.add(a.array.buffer); }
  return [...s];
}

/* un seul bloc d'octets : en-tête JSON puis tableaux alignés, relus sans copie */
export function encode(value) {
  const parts = []; let at = 0;
  const head = new TextEncoder().encode(JSON.stringify(value, (k, v) => {
    if (!ArrayBuffer.isView(v)) return v;
    parts.push([at, v]); const r = { $t: v.constructor.name, o: at, n: v.length }; at += Math.ceil(v.byteLength / 8) * 8; return r;
  }));
  const start = Math.ceil((4 + head.length) / 8) * 8, out = new Uint8Array(start + at);
  new DataView(out.buffer).setUint32(0, head.length, true); out.set(head, 4);
  for (const [o, v] of parts) out.set(new Uint8Array(v.buffer, v.byteOffset, v.byteLength), start + o);
  return out;
}
const ARRAYS = { Float32Array, Uint32Array, Uint16Array, Uint8Array, Int32Array, Int16Array, Int8Array, Float64Array };
export function decode(bytes) {
  let b = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes; if (b.byteOffset % 8) b = b.slice();
  const n = new DataView(b.buffer, b.byteOffset, 4).getUint32(0, true), start = b.byteOffset + Math.ceil((4 + n) / 8) * 8;
  return JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n)), (k, v) => v?.$t ? new ARRAYS[v.$t](b.buffer, start + v.o, v.n) : v);
}

/* reconstruit le personnage ; les matériaux sont posés ensuite par viewer.js */
export function unpack(pack) {
  const attr = a => new THREE.BufferAttribute(a.array, a.size, a.norm), nodes = [], blink = [], smile = [];
  for (const n of pack.nodes) {
    let o;
    if (n.mesh) {
      const m = n.mesh, g = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(m.attrs)) g.setAttribute(k, attr(a));
      g.setIndex(new THREE.BufferAttribute(m.index, 1)); m.groups.forEach(x => g.addGroup(...x));
      if (m.morphs.length) { g.morphAttributes.position = m.morphs.map(attr); g.morphTargetsRelative = m.relative; }
      const blank = new THREE.MeshBasicMaterial({ visible: false });
      o = m.bind ? new THREE.SkinnedMesh(g, blank) : new THREE.Mesh(g, blank);
      o.morphTargetInfluences = m.morphs.length ? m.morphs.map(() => 0) : undefined; o.morphTargetDictionary = undefined; o.frustumCulled = false;
      o.userData = { mats: m.mats, multi: m.multi };
      if (m.blink >= 0) blink.push([o, m.blink]); if (m.smile >= 0) smile.push([o, m.smile]);
    } else o = n.bone ? new THREE.Bone() : new THREE.Group();
    o.name = n.name; o.position.fromArray(n.p); o.quaternion.fromArray(n.q); o.scale.fromArray(n.s);
    nodes.push(o); if (n.parent >= 0) nodes[n.parent].add(o);
  }
  pack.nodes.forEach((n, i) => {
    if (!n.mesh?.bind) return;
    const k = pack.skeletons[n.mesh.skin], inv = k.bones.map((_, j) => new THREE.Matrix4().fromArray(k.inverses, j * 16));
    nodes[i].bind(new THREE.Skeleton(k.bones.map(b => nodes[b]), inv), new THREE.Matrix4().fromArray(n.mesh.bind));
  });
  nodes[0].userData = { blink, smile };
  return nodes[0];
}

/* copie réduite d'une image ; impossible si elle a de la transparence (ses couleurs seraient perdues) */
async function shrink(img, srgb) {
  const c = new OffscreenCanvas(img.width, img.height), g = c.getContext('2d', { willReadFrequently: true });
  g.translate(0, img.height); g.scale(1, -1); g.drawImage(img, 0, 0); img.close();
  const d = g.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return null;
  return c.convertToBlob(srgb ? { type: 'image/webp', quality: 0.95 } : { type: 'image/png' });
}

/* ---------- tâche de fond ---------- */
if (typeof window === 'undefined') {
  self.window = { innerWidth: 1, innerHeight: 1 };                                             // le lecteur .fbx s'attend à une page
  self.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }) };
  self.onmessage = async e => {
    if (e.data.image) { try { self.postMessage({ blob: await shrink(e.data.image, e.data.srgb) }); } catch (err) { self.postMessage({ error: String(err) }); } return; }
    try { const pack = prepare(e.data.bytes, e.data.look); self.postMessage({ pack }, buffers(pack)); }
    catch (err) { self.postMessage({ error: err.message || String(err) }); }
  };
}
