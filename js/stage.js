/* Décor autour du personnage : ombre au sol, cercle lumineux, étincelles, fumée d'ombre */
import * as THREE from '../vendor/three.module.js';

const canvasTex = (n, draw) => { const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const radial = stops => canvasTex(128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); stops.forEach(([p, a]) => r.addColorStop(p, `rgba(255,255,255,${a})`)); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
const once = make => { let t; return () => t ||= make(); };
const SPARK = once(() => radial([[0, 1], [0.18, 0.9], [0.45, 0.25], [1, 0]]));
const SMOKE = once(() => radial([[0, 0.8], [0.45, 0.4], [1, 0]]));
const SOFT = once(() => radial([[0, 1], [0.35, 0.7], [0.7, 0.2], [1, 0]]));

/* cercle gravé : anneaux, graduations et étoile, plus riche avec la rareté */
const SIGIL = {};
const sigil = r => SIGIL[r] ||= canvasTex(1024, g => {
  g.translate(512, 512); g.strokeStyle = g.fillStyle = '#fff';
  const ring = (rad, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, rad, 0, 7); g.stroke(); };
  const star = (points, step, rad, w) => { g.lineWidth = w; g.beginPath(); for (let i = 0; i <= points; i++) { const a = i * step / points * Math.PI * 2 - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rad, Math.sin(a) * rad); } g.closePath(); g.stroke(); };
  ring(490, 7); if (r > 0) ring(462, 2);
  if (r > 0) for (let i = 0; i < 72; i++) { g.save(); g.rotate(i / 72 * Math.PI * 2); g.fillRect(-1.5, -458, 3, i % 6 ? 14 : 34); g.restore(); }
  if (r > 1) { ring(396, 4); star(6, 2, 396, 3); g.save(); g.rotate(Math.PI / 3); star(6, 2, 396, 3); g.restore(); }
  if (r > 2) { star(8, 3, 300, 2); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.beginPath(); g.arc(Math.sin(a) * 396, Math.cos(a) * 396, 15, 0, 7); g.fill(); } }
  if (r > 3) { ring(230, 6); star(12, 5, 460, 1.5); }
});
const flat = (map, size, color, opacity, add) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map, color, opacity, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; return m; };
const sprite = (map, color, opacity = 1, add = true) => new THREE.Sprite(new THREE.SpriteMaterial({ map, color, opacity, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));

function sparks(color, count) {
  const g = new THREE.Group(), list = Array.from({ length: count }, (_, i) => { const m = sprite(SPARK(), color); g.add(m); return { m, a: i * 2.4, r: 0.34 + (i % 7) * 0.05, h: (i * 0.37) % 1, v: 0.04 + (i % 4) * 0.018 }; });
  g.userData.tick = t => list.forEach((o, i) => { const h = (o.h + t * o.v) % 1, a = o.a + t * 0.35; o.m.position.set(Math.cos(a) * o.r, 0.03 + h * 1.7, Math.sin(a) * o.r); o.m.scale.setScalar((0.014 + (i % 3) * 0.010) * Math.sin(h * Math.PI) * (1 + 0.3 * Math.sin(t * 5 + i))); });
  return g;
}
function smoke() {
  const g = new THREE.Group(), list = Array.from({ length: 84 }, (_, i) => {
    const ember = i % 6 === 0, m = ember ? sprite(SPARK(), 0xa45cff) : sprite(SMOKE(), i % 3 ? 0x0a0518 : 0x3a1280, 0.5, false); g.add(m);
    return { m, ember, a: i * 2.4, r: 0.12 + (i % 9) * 0.05, h: (i * 0.618) % 1, v: 0.07 + (i % 5) * 0.018 };
  });
  g.userData.tick = t => list.forEach(o => {
    const h = (o.h + t * o.v) % 1, a = o.a + t * 0.2, fade = Math.sin(h * Math.PI);
    o.m.position.set(Math.cos(a + h * 2) * o.r * (1 + h * 0.6), h * (o.ember ? 1.8 : 1.35), -0.24 - Math.abs(Math.sin(a)) * 0.25);
    if (o.ember) o.m.scale.setScalar(0.035 * fade); else { o.m.scale.set(0.2 + h * 0.26, 0.28 + h * 0.4, 1); o.m.material.opacity = 0.62 * fade; o.m.material.rotation = a * 0.3; }
  });
  return g;
}

/* { rank: 0..4, color, shadow } */
export function makeStage({ rank = 0, color = '#4db8ff', shadow = false } = {}) {
  const g = new THREE.Group(), ground = flat(SOFT(), 1.25, 0x000008, 0.75, false), pool = flat(SOFT(), 2.4, color, 0.20, true), circle = flat(sigil(rank), 1.45, color, rank ? 0.75 : 0.35, true);
  pool.position.y = 0.002; circle.position.y = 0.004; ground.position.y = 0.006; g.add(pool, circle, ground);
  g.userData.tick = t => { circle.rotation.z = t * 0.12; circle.material.opacity = (rank ? 0.7 : 0.35) * (0.85 + 0.15 * Math.sin(t * 1.4)); g.children.forEach(c => c.userData.tick?.(t)); };
  if (rank > 1) g.add(sparks(color, 8 + rank * 8));
  if (shadow) g.add(smoke());
  g.userData.dispose = () => g.traverse(o => { if (o.isMesh) o.geometry.dispose(); o.material?.dispose(); });   // les textures sont partagées
  return g;
}
