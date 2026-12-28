/* Personnage 3D : chargement des modèles (.fbx du dossier Documents, .vrm ou image personnelle) et affichage */
import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '../vendor/three-vrm.module.min.js';
import { animeMaterial, outlineOf, textureLoader, tint, shared } from './anime.js';
import { unpack, encode, decode } from './pack.js';
import { makeIdle } from './idle.js';
import { makeStage } from './stage.js';
import { buildHero } from './heros.js';

/* les personnages importés par le joueur restent sur l'appareil (trop lourds pour la sauvegarde) */
const openStore = (base, name) => {
  const db = new Promise((ok, ko) => { const r = indexedDB.open(base, 1); r.onupgradeneeded = () => r.result.createObjectStore(name); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  db.catch(() => {});
  return async (mode, fn) => { const s = (await db).transaction(name, mode).objectStore(name); return new Promise((ok, ko) => { const r = fn(s); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); }); };
};
const tx = openStore('quest-life-models', 'vrm'), local = openStore('quest-life-cache', 'packs');
/* fichiers préparés : sur le PC dans son dossier ; sur le téléphone, ceux du PC, sinon une copie sur l'appareil (300 Mo au plus) */
const files = window.api?.readyGet ? window.api : null, bytesOf = b => b && (b instanceof ArrayBuffer ? new Uint8Array(b) : b);
const cache = {
  async get(id) {
    const b = files && bytesOf(await files.readyGet(id).catch(() => null)); if (b?.byteLength) return b;
    return files?.readyPut ? null : bytesOf(await local('readonly', s => s.get(id)).catch(() => null));
  },
  async put(id, bytes) {
    try {
      if (files?.readyPut) return await files.readyPut(id, bytes);
      if ((await navigator.storage?.estimate?.())?.usage > 300e6) await local('readwrite', s => s.clear());
      await local('readwrite', s => s.put(bytes, id));
    } catch (e) { console.warn('copie locale impossible', e); }
  }
};

const el = document.createElement('div'); el.className = 'viewer';
const HEIGHT = 1.7, FOV = 28;
let renderer, scene, camera, clock, fbx = null, fbxSrc = null, idle = null, vrm = null, stage = null, current = null, pending = null;
let tall = 1, yaw = 0, spin = 0, drag = null, zoom = 0, zoomTo = 0, last = 0;

function init() {
  if (renderer) return true;
  try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' }); } catch { return false; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 50); clock = new THREE.Clock();
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-1, 2, 2);   // seulement pour les .vrm importés
  scene.add(key, new THREE.AmbientLight(0xbfd0ff, 0.9));
  el.appendChild(renderer.domElement);
  el.addEventListener('pointerdown', e => { drag = e.clientX; spin = 0; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', e => { if (drag !== null) { spin = (e.clientX - drag) * 0.01; yaw += spin; drag = e.clientX; } });
  for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { drag = null; });
  el.addEventListener('wheel', e => { e.preventDefault(); zoomTo = THREE.MathUtils.clamp(zoomTo - e.deltaY * 0.0012, 0, 1); }, { passive: false });
  el.addEventListener('dblclick', () => { yaw = 0; spin = 0; zoomTo = zoomTo > 0.5 ? 0 : 0.85; });
  window.addEventListener('pointermove', e => {                                       // il suit la souris du regard
    if (e.pointerType === 'touch' || !el.isConnected) return;
    const b = el.getBoundingClientRect(); idle?.look((e.clientX - b.left - b.width / 2) / innerWidth * 1.8, (e.clientY - b.top - b.height * 0.25) / innerHeight * 1.4);
  });
  document.addEventListener('pointerleave', () => idle?.look(0, 0));
  renderer.setAnimationLoop(frame);
  return true;
}
function aimCamera(w, h) {
  const k = zoom * zoom * (3 - 2 * zoom), y = THREE.MathUtils.lerp(0.875, HEIGHT * tall * 0.905, k), seen = THREE.MathUtils.lerp(1.94, 0.46, k);
  camera.aspect = w / h;
  const dist = seen / 2 / Math.tan(FOV * Math.PI / 360) * Math.max(1, 0.62 / camera.aspect);
  camera.position.set(0, y + 0.06 * (1 - k), dist); camera.lookAt(0, y, 0); camera.updateProjectionMatrix();
  shared.uPx.value = 2 * Math.tan(FOV * Math.PI / 360) / h;
}
function draw(t, w, h) {
  aimCamera(w, h);
  stage?.userData.tick(t); shared.uTime.value = t;
  if (fbx) {
    fbx.rotation.y = yaw + 0.02;
    const head = idle.run(t); shared.uHeadF.value.copy(head.f); shared.uHeadR.value.copy(head.r);
  }
  renderer.render(scene, camera);
}
function frame(now) {
  const h = el.clientHeight, w = el.clientWidth;
  if (document.hidden || !(vrm || fbx) || !el.isConnected || !w || !h) return;
  if (now - last < (h > 480 ? 15 : 31)) return;                                       // 60 images/s en grand, 30 en petit (batterie)
  last = now;
  const size = renderer.getSize(new THREE.Vector2()); if (size.x !== w || size.y !== h) renderer.setSize(w, h, false);
  const dt = clock.getDelta(), t = clock.elapsedTime;
  zoom += (zoomTo - zoom) * Math.min(1, dt * 7);
  if (drag === null) { yaw += spin; spin *= 0.92; }
  if (vrm) {
    vrm.scene.rotation.y = yaw + vrm.userData.face;
    const chest = vrm.humanoid.getNormalizedBoneNode('chest'); if (chest) chest.rotation.x = Math.sin(t * 1.6) * 0.02;
    vrm.expressionManager?.setValue('blink', t % 4.5 < 0.13 ? 1 : 0); vrm.update(dt);
  }
  draw(t, w, h);
}

const pic = document.createElement('img'); pic.className = 'pic'; pic.alt = ''; pic.draggable = false;
function hidePic() { if (pic.src) URL.revokeObjectURL(pic.src); pic.removeAttribute('src'); pic.remove(); }
function showPic(blob, look) {
  if (renderer) unload(); hidePic(); pic.src = URL.createObjectURL(blob);
  pic.classList.toggle('photo', !!look.photo); pic.style.height = (look.size || 1) * 96 + '%'; pic.style.filter = look.rank > 1 ? `drop-shadow(0 0 ${4 + look.rank * 4}px ${look.color})` : '';
  el.appendChild(pic); el.classList.add('ready');
}
function setStage(look) { if (stage) { scene.remove(stage); stage.userData.dispose(); stage = null; } if (look) { stage = makeStage(look); scene.add(stage); } }
function disposeAll(root) {
  root.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); o.skeleton?.dispose(); for (const m of [].concat(o.material)) { for (const u of Object.values(m.uniforms || {})) if (u.value?.isTexture) u.value.dispose(); m.map?.dispose(); m.dispose(); } });
}
/* les derniers personnages vus restent en mémoire : y revenir est immédiat */
const recent = new Map(), KEEP = window.api?.openFolder ? 4 : 2;
const forget = () => { for (const r of recent.values()) disposeAll(r.group); recent.clear(); };
function unload() {
  fbxSrc = null; idle = null; setStage(null);
  if (fbx) { scene.remove(fbx); fbx = null; }
  if (vrm) { scene.remove(vrm.scene); VRMUtils.deepDispose(vrm.scene); vrm = null; }
  renderer.clear();
}

/* ---------- .vrm ---------- */
async function parseVrm(buffer) {
  const loader = new GLTFLoader(); loader.register(p => new VRMLoaderPlugin(p));
  const gltf = await loader.parseAsync(buffer, '');
  if (!gltf.userData.vrm) throw new Error('Ce fichier n\'est pas un personnage VRM');
  return gltf.userData.vrm;
}
function placeVrm(model, look) {
  unload(); vrm = model; scene.add(vrm.scene);
  const old = vrm.meta?.metaVersion === '0', sign = old ? -1 : 1, bone = n => vrm.humanoid.getNormalizedBoneNode(n);
  vrm.userData = { face: old ? Math.PI : 0 };
  if (bone('leftUpperArm')) bone('leftUpperArm').rotation.z = -1.25 * sign;
  if (bone('rightUpperArm')) bone('rightUpperArm').rotation.z = 1.25 * sign;
  vrm.update(0); yaw = 0;
  const box = new THREE.Box3().setFromObject(vrm.scene), k = HEIGHT / (box.max.y - box.min.y || 1);
  vrm.scene.scale.multiplyScalar(k); vrm.scene.position.y = -box.min.y * k;
  vrm.scene.traverse(o => { for (const m of [].concat(o.material || [])) {
    const c = /_HAIR/.test(m.name) ? look?.hair : /EyeIris/.test(m.name) ? look?.eyes : /_SKIN/.test(m.name) ? look?.skin : null;
    if (c) { m.color?.set(c); m.shadeColorFactor?.set(c).multiplyScalar(0.7); }
  } });
}

/* ---------- .fbx ---------- */
const meshesOf = root => { const l = []; root.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
const hidden = () => new THREE.MeshBasicMaterial({ visible: false });

/* personnage prêt à afficher : gardé sur l'appareil, sinon préparé en arrière-plan */
const VERSION = 1, waiting = new Map(), workers = {};
function work(who, message, useless) {
  const job = (workers[who]?.last || Promise.resolve()).then(() => useless?.() ? Promise.reject(new Error('tenue changée')) : new Promise((ok, ko) => {
    const w = workers[who].worker ||= new Worker(new URL('./pack.js', import.meta.url), { type: 'module' });
    w.onmessage = e => e.data.error ? ko(new Error(e.data.error)) : ok(e.data.pack || e.data.blob);
    w.onerror = e => { w.terminate(); workers[who].worker = null; ko(new Error(e.message || 'préparation impossible')); };
    w.postMessage(message, [message.bytes || message.image]);
  }));
  (workers[who] ||= {}).last = job.catch(() => {}); return job;
}
const packId = (source, look) => JSON.stringify([VERSION, source.stamp, source.name, look.pick, look.hide, look.drop]);
let wantedPack = null;                                    // la dernière tenue demandée passe avant les autres
function getPack(source, look, who = 'main') {
  const wish = { pick: look.pick, hide: look.hide, drop: look.drop };
  if (!source.stamp) return source.model().then(bytes => work(who, { bytes, look: wish }));
  const id = packId(source, look), skip = () => who === 'main' && wantedPack !== id;
  if (who === 'main') wantedPack = id;
  if (!waiting.has(id)) waiting.set(id, (async () => {
    const old = await cache.get(id); if (old) return decode(old);
    if (skip()) throw new Error('tenue changée');
    const pack = await work(who, { bytes: await source.model(), look: wish }, skip);
    cache.put(id, encode(pack)); return pack;
  })().finally(() => waiting.delete(id)));
  return waiting.get(id);
}
/* prépare les autres tenues pendant que le joueur fait autre chose (une seule fois par fichier) */
async function warm(looks) {
  for (const look of looks) {
    if (!look.model) continue;
    try {
      const source = await localSource(look.model); if (!source) continue;
      if (!await cache.get(packId(source, look))) disposeAll(await buildFbx(source, look, 'warm'));                    // prépare aussi les images réduites
    } catch (e) { console.warn('préparation', look.model, e); }
  }
  await quiet; await workers.warm?.last; workers.warm?.worker?.terminate(); delete workers.warm;
}
/* copies réduites des grandes images, faites une à une en arrière-plan */
let quiet = Promise.resolve();
function imageStore(source) {
  if (!source.stamp) return null;
  const key = id => JSON.stringify([source.stamp, source.name, id]);
  return {
    get: async id => { const b = await cache.get(key(id)); return b && new Blob([b]); },
    keep(id, image, srgb) { quiet = quiet.then(async () => { const b = await work('warm', { image, srgb }); if (b) await cache.put(key(id), new Uint8Array(await b.arrayBuffer())); }).catch(e => console.warn('copie réduite', e)); }
  };
}
async function buildFbx(source, look = {}, who = 'main') {
  const names = source.names, load = textureLoader(source, imageStore(source)), made = {}, obj = unpack(await getPack(source, look, who));
  await Promise.all(meshesOf(obj).map(async o => {
    const { mats: list, multi } = o.userData, used = new Set(o.geometry.groups.map(g => g.materialIndex));
    const mats = await Promise.all(list.map((m, i) => {
      if (!used.has(i)) return hidden();
      const wanted = look.swap && /body/i.test(m.name) && !/eye/i.test(o.name) ? { ...m, name: look.swap } : m;
      return made[m.name + o.name] ||= animeMaterial(wanted, o.name, names, load, source).then(x => x || new THREE.MeshLambertMaterial({ color: 0x8a90a0, side: THREE.DoubleSide }));
    }));
    o.material = multi ? mats : mats[0];
    const lines = mats.map(m => m.isShaderMaterial && m.userData.part !== 3 ? outlineOf(m) : hidden());
    if (!lines.some(m => m.isShaderMaterial)) return;
    const line = o.clone(false); line.name = o.name + ' trait'; line.material = multi ? lines : lines[0];
    line.morphTargetInfluences = o.morphTargetInfluences; o.parent.add(line);
  }));
  return obj;
}
function placeFbx(obj, look) {
  const group = new THREE.Group(); group.add(obj);
  const seen = new Set(), bone = re => { let f = null; obj.traverse(o => { if (!f && o.isBone && re.test(o.name)) f = o; }); return f?.getWorldPosition(new THREE.Vector3()); };
  if (look?.bind) for (const m of meshesOf(obj)) if (m.skeleton && !seen.has(m.skeleton)) { seen.add(m.skeleton); m.skeleton.pose(); }
  obj.updateMatrixWorld(true);
  const thighs = () => [bone(/^(Bip001_L_Thigh|L_leg|LeftUpLeg)$/), bone(/^(Bip001_R_Thigh|R_leg|RightUpLeg)$/)];
  let [l, r] = thighs();
  if (l && r) { const a = Math.atan2(l.z - r.z, l.x - r.x); if (Math.abs(a) > 0.02) { obj.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), a); obj.updateMatrixWorld(true); [l, r] = thighs(); } }   // toujours de face
  const box = new THREE.Box3(); for (const m of meshesOf(obj)) if (!/ trait$/.test(m.name)) box.expandByObject(m, true);
  const k = HEIGHT * (obj.userData.size || 1) / (box.max.y - box.min.y || 1), c = l && r ? l.clone().add(r).multiplyScalar(0.5) : box.getCenter(new THREE.Vector3());
  obj.scale.multiplyScalar(k); obj.position.sub(c).multiplyScalar(k); obj.position.y += (c.y - box.min.y) * k;
  return { group, tall: obj.userData.size, idle: makeIdle(obj, { arms: look?.arms, ...obj.userData }) };
}

/* origine des fichiers : dossier Documents (ou PC via le téléphone), ou dossier importé */
async function localSource(name) {
  const api = window.api || window.phoneModels, m = await api?.localModel?.(name, true);          // liste des fichiers seulement
  if (!m) return null;
  const blob = async n => { const b = await api.localFile(name, n); return b && new Blob([b]); };
  return { name, stamp: m.stamp, names: m.files.filter(n => !/\.json$/i.test(n)), model: async () => { const b = (await api.localModel(name)).model; return b instanceof ArrayBuffer ? b : b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }, file: blob,
    json: async n => { try { return m.files.includes(n) ? JSON.parse(await (await blob(n)).text()) : null; } catch { return null; } } };
}
const folderSource = d => ({ name: 'perso', stamp: [d.fbx.size, d.fbx.lastModified, ...Object.values(d.textures).map(f => f.size)].join('-'), names: Object.keys(d.textures), model: () => d.fbx.arrayBuffer(), file: async n => d.textures[n], json: async () => null });

/* ---------- image du joueur : le fond uni devient transparent, les bords vides sont coupés ---------- */
async function cutOut(file) {
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('cette image est illisible'); }), k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const canvas = (cw, ch) => { const c = document.createElement('canvas'); c.width = cw; c.height = ch; return [c, c.getContext('2d', { willReadFrequently: true })]; };
  const [c, g] = canvas(w, h); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, w, h); bmp.close();
  const img = g.getImageData(0, 0, w, h), d = img.data, edge = [];
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) edge.push(y * w, y * w + w - 1);
  // couleurs du bord : une seule (fond uni) ou deux (faux damier transparent)
  const clear = edge.filter(i => d[i * 4 + 3] < 20).length, tones = new Map();
  for (const i of edge) { const id = (d[i * 4] >> 4) << 8 | (d[i * 4 + 1] >> 4) << 4 | d[i * 4 + 2] >> 4, t = tones.get(id) || [0, 0, 0, 0]; t[0]++; for (let j = 0; j < 3; j++) t[j + 1] += d[i * 4 + j]; tones.set(id, t); }
  const grounds = [...tones.values()].filter(t => t[0] > edge.length * 0.15).map(t => [t[1] / t[0], t[2] / t[0], t[3] / t[0]]);
  const far = i => { let m = 255; for (const b of grounds) m = Math.min(m, Math.max(Math.abs(d[i * 4] - b[0]), Math.abs(d[i * 4 + 1] - b[1]), Math.abs(d[i * 4 + 2] - b[2]))); return m; };
  if (clear < edge.length * 0.1 && grounds.length && edge.filter(i => far(i) <= 36).length > edge.length * 0.6) {
    const gone = new Uint8Array(w * h), stack = []; let n = 0;
    const visit = i => { if (!gone[i] && far(i) <= 36) { gone[i] = 1; n++; stack.push(i); } };
    edge.forEach(visit);
    while (stack.length) { const i = stack.pop(), x = i % w; if (x) visit(i - 1); if (x < w - 1) visit(i + 1); if (i >= w) visit(i - w); if (i < w * (h - 1)) visit(i + w); }
    if (n < w * h * 0.93) for (let i = 0; i < w * h; i++) {                              // presque tout parti : on garde l'image telle quelle
      if (gone[i]) { d[i * 4 + 3] = 0; continue; }
      const x = i % w; if (!(x && gone[i - 1] || x < w - 1 && gone[i + 1] || gone[i - w] || gone[i + w])) continue;
      const a = Math.min(1, far(i) / 200), b = grounds.reduce((p, q) => (Math.abs(q[0] - d[i * 4]) < Math.abs(p[0] - d[i * 4]) ? q : p));   // contour adouci, sans liseré de la couleur du fond
      for (let j = 0; j < 3; j++) d[i * 4 + j] = (d[i * 4 + j] - b[j] * (1 - a)) / a;
      d[i * 4 + 3] = a * 255;
    }
    g.putImageData(img, 0, 0);
  }
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] > 24) { const x = i % w, y = (i - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) throw new Error('image vide');
  const W = x1 - x0 + 1, H = y1 - y0 + 1, [out, o] = canvas(W, H); o.drawImage(c, -x0, -y0);
  const photo = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].every(([x, y]) => d[(y * w + x) * 4 + 3] > 200);                  // décor gardé : bords adoucis
  // le visage, pour la liste des tenues : en haut, au milieu de ce qui dépasse
  let sum = 0, mid = 0; for (let y = y0; y < y0 + H * 0.14; y++) for (let x = x0; x <= x1; x++) { const a = d[(y * w + x) * 4 + 3]; sum += a; mid += a * (x - x0); }
  const side = Math.min(W, H, Math.max(H * 0.27, W * 0.42)), sx = Math.max(0, Math.min(W - side, (sum ? mid / sum : W / 2) - side / 2)), [f, p] = canvas(160, 160);
  p.imageSmoothingQuality = 'high'; p.drawImage(out, sx, 0, side, side, 0, 0, 160, 160);
  return { blob: await new Promise((ok, ko) => out.toBlob(b => (b ? ok(b) : ko(new Error('image illisible'))), 'image/webp', 0.92)), face: f.toDataURL('image/webp', 0.85), photo };
}
/* fiche de chaque personnage du joueur : { name, face, image } */
const cleanName = n => { const t = String(n || '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim(); return /^(images?|img|photo|t[ée]l[ée]chargement|download|capture|screenshot|sans titre|unnamed)\b|\d{5}|^\S{25,}$/i.test(t) ? '' : t.slice(0, 24); };
const card = slot => 'fiche:' + slot;
async function note(slot, change) { const old = await tx('readonly', s => s.get(card(slot))); await tx('readwrite', s => s.put({ ...old, ...change }, card(slot))); }
async function own() {
  const out = {};
  for (const k of await tx('readonly', s => s.getAllKeys())) if (String(k).startsWith('fiche:')) out[k.slice(6)] = await tx('readonly', s => s.get(k));
  return out;
}

async function importFolder(slot, files) {
  const model = files.find(f => /\.fbx$/i.test(f.name));
  if (!model) throw new Error('Aucun fichier .fbx dans ce dossier');
  if (!init()) throw new Error('La 3D n\'est pas disponible sur cet appareil');
  const data = { fbx: model, textures: Object.fromEntries(files.filter(f => /\.(png|jpe?g|webp)$/i.test(f.name)).map(f => [f.name, f])) };
  disposeAll(await buildFbx(folderSource(data)));                                      // vérifié avant d'être enregistré
  await tx('readwrite', s => s.put(data, slot)); await note(slot, { name: cleanName(model.webkitRelativePath?.split('/')[0] || model.name), face: '', image: false, photo: false }); reset();
}
async function importFile(slot, file) {
  let data = file, face = '', photo = false;
  const image = file.type.startsWith('image/');
  if (image) ({ blob: data, face, photo } = await cutOut(file));
  else { if (!init()) throw new Error('La 3D n\'est pas disponible sur cet appareil'); data = await file.arrayBuffer(); VRMUtils.deepDispose((await parseVrm(data.slice(0))).scene); }
  await tx('readwrite', s => s.put(data, slot)); await note(slot, { name: cleanName(file.name), face, image, photo }); reset();
}
async function remove(slot) { await tx('readwrite', s => s.delete(slot)); await tx('readwrite', s => s.delete(card(slot))); reset(); }
const has = async slot => (await tx('readonly', s => s.getKey(slot))) !== undefined;

/* affiche la tenue demandée ; renvoie false s'il n'y a rien à montrer */
let turn = 0;
const reset = () => { turn++; if (renderer) unload(); forget(); current = pending = null; };
function show(look) {
  const key = JSON.stringify(look);
  if (current !== key || !pending) {
    const mine = ++turn, old = () => mine !== turn;
    current = key; el.classList.add('loading');
    pending = load(look, old).then(ok => { if (!old()) { if (ok) { last = 0; frame(performance.now()); } el.classList.remove('loading'); if (!ok) current = null; } return ok; });   // la première image est dessinée avant d'enlever « Chargement » ; un échec pourra être retenté
  }
  return pending;
}
function put(src, r) {
  recent.delete(src); recent.set(src, r); fbx = r.group; tall = r.tall || 1; idle = r.idle; fbxSrc = src; scene.add(fbx); yaw = 0; spin = 0;
  for (const [k, x] of recent) { if (recent.size <= KEEP) break; recent.delete(k); disposeAll(x.group); }
}
/* look : { model | slot, pick, hide, drop, swap, bind, arms, rank, color, shadow, hair, eyes, skin } */
async function load(look, old) {
  if (!look.model && !look.heros && look.slot === undefined) { if (renderer) unload(); hidePic(); el.classList.remove('ready'); return false; }
  const finish = () => {
    if (renderer && (fbx || vrm)) {
      shared.uRim.value.set(look.color || '#8fc4ff').lerp(new THREE.Color(0xffffff), 0.45); shared.uShade.value = look.shadow ? 0.82 : 0;
      setStage(look); if (fbx) tint(fbx, look);
    }
    el.classList.add('ready'); return true;
  };
  try {
    const src = JSON.stringify([look.heros, look.model, look.slot, look.pick, look.hide, look.drop, look.swap]);
    if (fbx && fbxSrc === src) return finish();                                         // déjà à l'écran : seules les couleurs changent
    const known = recent.get(src);
    if (known && renderer) { unload(); hidePic(); put(src, known); return finish(); }
    const data = look.model || look.heros ? null : await tx('readonly', s => s.get(look.slot));
    if (old()) return false;
    if (data instanceof Blob) { showPic(data, look); return finish(); }
    const source = look.model ? await localSource(look.model) : data?.fbx ? folderSource(data) : null;
    if (old()) return false;
    if (!source && !data && !look.heros || !init()) { if (renderer) unload(); hidePic(); el.classList.remove('ready'); return false; }
    if (source || look.heros) {
      const obj = look.heros ? await buildHero(look) : await buildFbx(source, look);
      if (old()) { disposeAll(obj); return false; }
      const made = placeFbx(obj, look); unload(); hidePic();
      await renderer.compileAsync(made.group, camera, scene).catch(() => {});
      if (old()) { disposeAll(made.group); return false; }
      put(src, made);
    } else {
      const model = await parseVrm(data.slice(0)); tall = 1;
      if (old()) { VRMUtils.deepDispose(model.scene); return false; }
      hidePic(); placeVrm(model, look);
    }
    return finish();
  } catch (e) { if (old()) return false; console.error(e); if (!old()) el.classList.remove('ready'); return false; }
}

/* petite photo du visage pour la liste des tenues */
function portrait(size = 160) {
  if (!renderer || !(fbx || vrm)) return null;
  const s = renderer.getSize(new THREE.Vector2()), z = zoom, y = yaw; zoom = 0.62; yaw = -0.25;
  renderer.setSize(size, size, false); draw(clock.elapsedTime, size, size);
  const c = document.createElement('canvas'); c.width = c.height = size; c.getContext('2d').drawImage(renderer.domElement, 0, 0, size, size);
  zoom = z; yaw = y; renderer.setSize(s.x, s.y, false); if (s.x && s.y) draw(clock.elapsedTime, s.x, s.y);
  return c.toDataURL('image/webp', 0.85);
}

window.Viewer = { el, show, warm, importFile, importFolder, remove, has, own, note, portrait, cheer: () => (idle ? idle.cheer() : pic.animate?.([{ transform: 'none' }, { transform: 'translateY(-5%)' }, { transform: 'none' }], { duration: 450, easing: 'ease-out' })), view: (y, z) => { yaw = y; spin = 0; zoom = zoomTo = z; } };
