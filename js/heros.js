/* Héros originaux du jeu : une base libre (VRoid, CC0) habillée par des vêtements fabriqués ici. */
import * as THREE from '../vendor/three.module.js';
import { decode, unpack } from './pack.js';
import { plainMaterial, outlineOf } from './anime.js';
import { measure, tailor, fabric, dye, shape } from './couture.js';

const at = p => new URL('../heros/' + p, import.meta.url);
const packs = {}, meshesOf = r => { const l = []; r.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
const loadPack = b => packs[b] ||= fetch(at(b + '.pack')).then(r => r.arrayBuffer()).catch(e => { delete packs[b]; throw e; });
async function image(name) {
  const blob = await (await fetch(at(name + '.webp'))).blob();
  return createImageBitmap(blob, { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}
const texture = img => { const t = new THREE.Texture(img); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true; return t; };

/* pièces de la base : [motif du nom, image, réglages] */
const PARTS = [
  [/FaceBrow/, 'sourcils', { part: 'HAIR', layer: true, hair: true }], [/FaceMouth/, 'bouche', { part: 'FACE' }], [/EyeIris/, 'iris', { part: 'EYE', layer: true, eyes: true }],
  [/EyeHighlight/, 'reflet', { part: 'EYE', layer: true, fixed: true }], [/EyeWhite/, 'blanc', { part: 'EYE', fixed: true }], [/^Face_/, 'visage', { part: 'FACE' }],
  [/Eyelash/, 'cils', { part: 'EYE', layer: true, fixed: true, base: '#1a1216' }], [/Eyeline/, 'paupiere', { part: 'EYE', layer: true, fixed: true, base: '#1a1216' }], [/EyeExtra/, null],
  [/^Body_/, 'corps', { flesh: true, cut: true }], [/^Tops/, 'haut', { cut: true }], [/^AccessoryNeck/, 'cravate', {}], [/^Bottoms/, 'bas', { cut: true, gloss: 0.1 }], [/^Shoes/, 'chaussures', { gloss: 0.4 }],
  [/^HairBack/, 'nuque', { part: 'HAIR', cut: true, hair: true }], [/^Hair_/, 'cheveux', { part: 'HAIR', hair: true }]
];

/* ---------- garde-robe ----------
   base : coupe de cheveux et corps · size : taille · head : grosseur de la tête · hide : pièces de la base retirées
   dye : pièces de la base reteintes · wear(t, add) : vêtements fabriqués ; add(pièce, image, réglages) */
const METAL = { gloss: 0.45, shadow: '#7d86a8' };
const both = f => ['L', 'R'].forEach(f);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const bronze = '#b98a4a', box = (w, h, d, p, r) => shape(new THREE.BoxGeometry(w, h, d), p, r);
const buckle = (t, add, col, y = t.y.waist, out = 0.030, size = 1) => { const p = t.spot(0, y, out); add(t.solid('boucle', [box(0.050 * size, 0.040 * size, 0.010, p), box(0.026 * size, 0.018 * size, 0.016, p)], 'Spine1'), fabric({ w: 64, h: 64, base: col, folds: 0 }), { gloss: 1.2 }); };
const pouch = (t, add, col, a, y = t.y.waist - 0.045) => { const p = t.spot(a, y, 0.035); add(t.solid('sacoche', [box(0.070, 0.075, 0.036, p, [0, a, 0]), box(0.074, 0.032, 0.042, p.clone().add(V(0, 0.024, 0)), [0, a, 0])], 'Hips'), fabric({ w: 128, h: 128, base: col, folds: 0.3, worn: 0.3 }), { gloss: 0.2 }); };
/* emblème d'Ilan : un soleil levant derrière une montagne */
const sunrise = (g, x, y, r, col) => {
  g.save(); g.translate(x, y); g.strokeStyle = g.fillStyle = col; g.lineWidth = r * 0.09; g.lineCap = 'round';
  g.beginPath(); g.arc(0, 0, r * 0.42, Math.PI, 0); g.fill();
  for (let i = 1; i < 8; i++) { const a = Math.PI + i * Math.PI / 8; g.beginPath(); g.moveTo(Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56); g.lineTo(Math.cos(a) * r * (i % 2 ? 0.82 : 1), Math.sin(a) * r * (i % 2 ? 0.82 : 1)); g.stroke(); }
  g.beginPath(); g.moveTo(-r, r * 0.55); g.lineTo(-r * 0.35, r * 0.02); g.lineTo(-r * 0.05, r * 0.28); g.lineTo(r * 0.3, -r * 0.06); g.lineTo(r, r * 0.55); g.closePath(); g.fill(); g.restore();
};
/* frise brodée */
const frieze = (g, w, y, size, col, n = 26) => { g.strokeStyle = col; g.lineWidth = size * 0.13; for (let i = 0; i < n; i++) { const x = (i + 0.5) * w / n, k = w / n * 0.42; g.beginPath(); g.moveTo(x - k, y + size * 0.4); g.lineTo(x, y - size * 0.4); g.lineTo(x + k, y + size * 0.4); g.stroke(); g.beginPath(); g.arc(x, y + size * 0.28, size * 0.09, 0, 7); g.stroke(); } };

const ILAN = { base: 'fumi', hair: '#8f3d20', eyes: '#2f8a86', skin: '#f6dccb' }, KARO = { base: 'male', hair: '#4a3b5c', eyes: '#c08a2c', skin: '#e2bd9c' };
/* manteau à capuche : la version forêt et la version ombre ont la même coupe */
const forest = c => ({ ...KARO, hide: /^Tops/, dye: { bas: { color: c.pants, light: 0.95, contrast: 2.4, mid: 0.13, cut: 0.27 }, chaussures: { color: c.boots, light: 0.9, contrast: 2, mid: 0.13 } },
    wear(t, add) {
      const wool = o => fabric({ base: c.dye, shade: c.shade, folds: 0.9, seed: 71, ...o }), leather = o => fabric({ base: c.leather, folds: 0.4, worn: 0.3, ...o });
      add(t.body({ name: 'gilet', loose: 0.014, inner: 0.030, hem: t.y.hip - 0.10, flare: 0.07, dip: 0.03 }), leather({ draw(g, w, h) { g.strokeStyle = c.thread; g.lineWidth = 5; for (let i = 0; i < 9; i++) for (const x of [0, w]) { g.beginPath(); g.moveTo(x - 30, h * (0.08 + i * 0.06)); g.lineTo(x + 30, h * (0.11 + i * 0.06)); g.moveTo(x + 30, h * (0.08 + i * 0.06)); g.lineTo(x - 30, h * (0.11 + i * 0.06)); g.stroke(); } } }), { gloss: 0.3 });
      add(t.body({ name: 'manteau', loose: 0.030, hem: t.y.knee - 0.12, gap: 0.14, flare: 0.18, folds: 0.018, back: 0.05 }), wool({ h: 2048, side: [c.thread, 0.012], trim: [[c.thread, 0.965, 0.008]], draw(g, w, h) { g.strokeStyle = c.thread; g.lineWidth = 7; for (let i = 0; i < 12; i++) { const x = (i + 0.5) / 12 * w; g.beginPath(); g.moveTo(x, h * 0.95); g.bezierCurveTo(x - 40, h * 0.90, x + 40, h * 0.88, x, h * 0.82); g.moveTo(x, h * 0.90); g.lineTo(x + 26, h * 0.875); g.moveTo(x, h * 0.875); g.lineTo(x - 24, h * 0.855); g.stroke(); } } }));
      both(s => { add(t.sleeve(s, { loose: 0.022, end: 0.026 }), wool({ w: 512, h: 512, trim: [[c.thread, 0.93, 0.025]] })); add(t.boot(s, { cuff: 0.018 }), leather({ w: 512, h: 512, trim: [[c.thread, 0, 0.05]] }), { gloss: 0.3 }); });
      add(t.hood({ size: c.hood }), wool({ w: 512, h: 512, side: [c.thread, 0.03] }));
      add(t.band({ height: 0.045, loose: 0.024 }), leather({ w: 512, h: 64, base: c.boots, worn: 0 }), { gloss: 0.4 }); buckle(t, add, c.metal || bronze, t.y.waist, 0.034); pouch(t, add, c.leather, 0.95);
    } });
export const HEROS = {
  /* 1 · enfant pauvre : tunique d'adulte trop grande, corde en guise de ceinture, pantalon coupé */
  'ilan-1': { ...ILAN, size: 0.76, head: 1.22, legs: 0.84, arms: 0.90, hide: /^(Tops|AccessoryNeck)/, dye: { bas: { color: '#5d5140', light: 0.95, contrast: 2.2, mid: 0.13, cut: 0.40, worn: 1 }, chaussures: { color: '#6b5138', light: 0.8, contrast: 2, mid: 0.13, worn: 1 }, visage: null },
    wear(t, add) {
      const cloth = o => fabric({ base: '#a39474', folds: 0.9, worn: 1, seed: 11, ...o });
      add(t.body({ loose: 0.026, hem: t.y.hip - 0.15, flare: 0.14, pinch: 0.55, folds: 0.012, dip: 0.055, tilt: 0.012 }), cloth({ torn: 0.10, patch: [[0.12, 0.42, 0.075, '#7c4f3a', 0.12], [0.80, 0.70, 0.09, '#5f6b58', -0.2], [0.45, 0.55, 0.08, '#6d5a7a', 0.08]] }), { cut: true });
      both(s => add(t.sleeve(s, { to: 0.62, loose: 0.022, end: 0.036 }), cloth({ w: 512, h: 512, torn: 0.13, seed: s === 'L' ? 5 : 9, patch: s === 'L' ? [[0.4, 0.5, 0.2, '#7c4f3a', 0.2]] : [] }), { cut: true }));
      add(t.band({ height: 0.020, loose: 0.022, thick: 0.010, slant: 0.006 }), fabric({ w: 512, h: 64, base: '#c2a366', folds: 0, draw(g, w, h) { g.strokeStyle = '#7d6236'; g.lineWidth = 5; for (let x = -h; x < w; x += 16) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h * 0.6, 0); g.stroke(); } } }));
      const p = t.spot(0.35, t.y.waist, 0.034); add(t.solid('noeud', [box(0.026, 0.024, 0.02, p), box(0.009, 0.10, 0.009, p.clone().add(V(0.008, -0.055, 0)), [0, 0, 0.12]), box(0.009, 0.075, 0.009, p.clone().add(V(-0.010, -0.044, 0)), [0, 0, -0.16])], 'Hips'), fabric({ w: 64, h: 64, base: '#c2a366', folds: 0 }));
      add(t.scarf({ thick: 0.022, tail: 0.30, side: -1 }), fabric({ base: '#8a4a3c', folds: 0.8, worn: 0.8, torn: 0.06, seed: 3 }), { cut: true });
    } },
  /* 2 · apprenti : première vraie tenue, veste courte sarcelle et sacoche */
  'ilan-2': { ...ILAN, size: 0.86, head: 1.13, legs: 0.92, arms: 0.95, hide: /^(Tops|AccessoryNeck)/, dye: { bas: { color: '#6d5540', light: 0.95, contrast: 2.2, mid: 0.13, cut: 0.19 }, chaussures: { color: '#4d3524', light: 0.9, contrast: 2, mid: 0.13 } },
    wear(t, add) {
      add(t.body({ name: 'chemise', loose: 0.010, inner: 0.030, hem: t.y.hip - 0.06, flare: 0.05, dip: 0.05 }), fabric({ base: '#e8dcc2', folds: 0.7, seed: 4 }));
      const wool = o => fabric({ base: '#2f6f70', folds: 0.7, seed: 12, ...o });
      add(t.body({ name: 'veste', top: t.y.neck - 0.025, hem: t.y.hip - 0.02, gap: 0.10, loose: 0.026, flare: 0.10, pinch: 0.25, dip: 0.02 }), wool({ side: ['#d9a441', 0.022], trim: [['#d9a441', 0.93, 0.022]], draw: (g, w, h) => sunrise(g, w * 0.5, h * 0.30, w * 0.075, '#d9a441') }));
      both(s => { add(t.sleeve(s, { loose: 0.016, end: 0.016 }), wool({ w: 512, h: 512, trim: [['#d9a441', 0.90, 0.03]] })); add(t.boot(s, { top: t.y.knee - 0.14 }), fabric({ w: 512, h: 512, base: '#5a3d29', folds: 0.5, trim: [['#3b2718', 0, 0.12]] }), { gloss: 0.4 }); });
      add(t.collar({ height: 0.035, open: 0.16, loose: 0.024 }), wool({ w: 512, h: 128, side: ['#d9a441', 0.03] }));
      add(t.band({ height: 0.036, loose: 0.024 }), fabric({ w: 512, h: 64, base: '#4d3524', folds: 0 }), { gloss: 0.4 }); buckle(t, add, bronze, t.y.waist, 0.032, 0.85);
      add(t.band({ name: 'sangle', at: t.y.waist + 0.13, slant: 0.15, height: 0.026, loose: 0.034 }), fabric({ w: 512, h: 64, base: '#6b4a30', folds: 0 }), { gloss: 0.3 }); pouch(t, add, '#6b4a30', -1.35, t.y.hip + 0.015);
    } },
  /* 3 · combattant : veste renforcée, plastron de cuir, brassards */
  'ilan-3': { ...ILAN, size: 0.94, head: 1.05, hide: /^(Tops|AccessoryNeck)/, dye: { bas: { color: '#33383f', light: 0.95, contrast: 2.4, mid: 0.13, cut: 0.27 }, chaussures: { color: '#33241a', light: 0.9, contrast: 2, mid: 0.13 } },
    wear(t, add) {
      const cloth = o => fabric({ base: '#235257', folds: 0.8, seed: 21, ...o }), leather = o => fabric({ base: '#5b3a26', folds: 0.35, worn: 0.35, ...o });
      add(t.body({ name: 'veste', loose: 0.020, hem: t.y.knee + 0.10, gap: 0.07, flare: 0.17, folds: 0.014, dip: 0.03 }), cloth({ side: ['#c8913a', 0.014], trim: [['#c8913a', 0.955, 0.012]] }));
      add(t.plate({ name: 'cuir', loose: 0.030, bottom: t.y.waist + 0.03 }), leather({ draw(g, w, h) { g.strokeStyle = '#c8913a'; g.lineWidth = 7; g.strokeRect(-20, h * 0.05, w + 40, h * 0.90); for (const x of [0.2, 0.8]) for (let i = 0; i < 5; i++) { g.fillStyle = '#d6b071'; g.beginPath(); g.arc(w * x, h * (0.2 + i * 0.15), 9, 0, 7); g.fill(); } } }), { gloss: 0.5 });
      both(s => { add(t.sleeve(s, { loose: 0.018, end: 0.010 }), cloth({ w: 512, h: 512 })); add(t.sleeve(s, { name: 'brassard', from: 0.60, to: 0.95, loose: 0.020, end: 0.016, folds: 0 }), leather({ w: 512, h: 256, trim: [['#c8913a', 0.04, 0.05], ['#c8913a', 0.90, 0.05]], draw(g, w, h) { g.strokeStyle = '#2a1a10'; g.lineWidth = 9; for (const y of [0.32, 0.5, 0.68]) { g.beginPath(); g.moveTo(0, h * y); g.lineTo(w, h * y); g.stroke(); } } }), { gloss: 0.5 }); add(t.boot(s), leather({ w: 512, h: 512, base: '#3d2a1d', trim: [['#5b3a26', 0, 0.14], ['#c8913a', 0.14, 0.02]] }), { gloss: 0.5 }); });
      add(t.pauldron('L', { plates: 2, size: 0.080 }), leather({ w: 256, h: 256, trim: [['#c8913a', 0.90, 0.09]] }), { gloss: 0.6 });
      add(t.band({ height: 0.05, loose: 0.030 }), leather({ w: 512, h: 64, base: '#38241a', worn: 0 }), { gloss: 0.5 }); buckle(t, add, bronze, t.y.waist, 0.040); pouch(t, add, '#5b3a26', 1.2); pouch(t, add, '#5b3a26', -1.2);
      add(t.scarf({ thick: 0.028, tail: 0.46 }), fabric({ base: '#c8913a', folds: 0.9, seed: 8, trim: [['#7c4a1e', 0.93, 0.03]] }));
    } },
  /* 4 · capitaine : armure légère gravée, demi-cape */
  'ilan-4': { ...ILAN, size: 1, hide: /^(Tops|AccessoryNeck)/, dye: { bas: { color: '#2c313b', light: 0.95, contrast: 2.4, mid: 0.13, cut: 0.27 }, chaussures: { color: '#5b6673', light: 0.95, contrast: 2.4, mid: 0.13 } },
    wear(t, add) {
      const cloth = o => fabric({ base: '#1d4a55', folds: 0.8, seed: 31, ...o }), steel = o => fabric({ base: '#8f9fae', folds: 0, grain: 0.03, ...o }), G = '#d9a441';
      add(t.body({ loose: 0.018, hem: t.y.knee + 0.13, flare: 0.16, folds: 0.014 }), cloth({ trim: [[G, 0.95, 0.014]], draw: (g, w, h) => frieze(g, w, h * 0.905, h * 0.04, G) }));
      add(t.plate({ loose: 0.032 }), steel({ draw(g, w, h) { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, 'rgba(255,255,255,.35)'); l.addColorStop(0.5, 'rgba(255,255,255,0)'); l.addColorStop(1, 'rgba(20,30,50,.45)'); g.fillStyle = l; g.fillRect(0, 0, w, h); for (const x of [0, w]) sunrise(g, x, h * 0.36, w * 0.075, G); sunrise(g, w / 2, h * 0.40, w * 0.07, G); g.strokeStyle = G; g.lineWidth = 12; g.strokeRect(-30, h * 0.03, w + 60, h * 0.93); g.strokeStyle = 'rgba(30,40,60,.6)'; g.lineWidth = 6; for (const x of [0.13, 0.87]) { g.beginPath(); g.moveTo(w * x, h * 0.05); g.quadraticCurveTo(w * (x + (x < 0.5 ? 0.05 : -0.05)), h * 0.5, w * x, h * 0.95); g.stroke(); } } }), METAL);
      both(s => {
        add(t.pauldron(s, { plates: 3, size: 0.092 }), steel({ w: 256, h: 256, trim: [[G, 0.88, 0.10]] }), METAL); add(t.sleeve(s, { loose: 0.014, end: 0.008 }), cloth({ w: 512, h: 512 }));
        add(t.sleeve(s, { name: 'brassard', from: 0.56, to: 0.97, loose: 0.022, end: 0.018, folds: 0 }), steel({ w: 512, h: 256, plates: 4, trim: [[G, 0, 0.06], [G, 0.93, 0.07]] }), METAL);
        add(t.boot(s, { cuff: 0.016 }), steel({ w: 512, h: 512, plates: 5, trim: [[G, 0, 0.05]] }), METAL);
      });
      add(t.band({ height: 0.055, loose: 0.034 }), fabric({ w: 512, h: 64, base: '#38241a', folds: 0 }), { gloss: 0.5 }); buckle(t, add, G, t.y.waist, 0.046, 1.15);
      add(t.cape({ length: 0.80, width: 0.24, flare: 0.10 }), fabric({ base: '#a8432f', shade: '#6d2322', folds: 1, seed: 6, trim: [[G, 0.95, 0.012]] }));
      add(t.collar({ height: 0.036, open: 0, loose: 0.026, flare: 0.010 }), steel({ w: 256, h: 64, trim: [[G, 0, 0.18]] }), METAL);
    } },
  /* 5 · chef du village : long manteau de cérémonie bleu nuit, col haut, grande cape à l'emblème */
  'ilan-5': { ...ILAN, size: 1.04, hide: /^(Tops|AccessoryNeck)/, dye: { bas: { color: '#23262f', light: 0.95, contrast: 2.4, mid: 0.13, cut: 0.27 }, chaussures: { color: '#2b2226', light: 0.95, contrast: 2.2, mid: 0.13 } },
    wear(t, add) {
      const G = '#dfb052', night = o => fabric({ base: '#17374a', shade: '#0c1c33', folds: 0.8, seed: 41, ...o });
      add(t.body({ name: 'robe', loose: 0.014, inner: 0.030, hem: t.y.knee - 0.02, flare: 0.11, dip: 0.03 }), fabric({ base: '#efe4cd', folds: 0.8, seed: 14, trim: [[G, 0.95, 0.012]], draw: (g, w, h) => frieze(g, w, h * 0.91, h * 0.035, '#1f6f72', 30) }));
      add(t.body({ name: 'manteau', loose: 0.034, hem: t.y.ankle + 0.10, gap: 0.13, flare: 0.17, folds: 0.018, pinch: 0.45, back: 0.03 }), night({ h: 2048, side: [G, 0.018], trim: [[G, 0.965, 0.010]], draw(g, w, h) { frieze(g, w, h * 0.925, h * 0.034, G, 24); g.strokeStyle = G; g.lineWidth = 5; for (const x of [0.05, 0.95]) for (let i = 0; i < 16; i++) { g.beginPath(); g.arc(w * x, h * (0.04 + i * 0.055), w * 0.011, 0, 7); g.stroke(); } } }));
      both(s => { add(t.sleeve(s, { loose: 0.026, end: 0.050 }), night({ w: 512, h: 512, trim: [[G, 0.92, 0.03]], draw: (g, w, h) => frieze(g, w, h * 0.85, h * 0.07, G, 10) })); add(t.pauldron(s, { plates: 2, size: 0.098, out: 0.022 }), fabric({ w: 256, h: 256, base: '#c99a45', folds: 0, trim: [['#7c5a22', 0.86, 0.04], ['#f2d58b', 0.92, 0.08]] }), { gloss: 1.1, shadow: '#9a7a74' }); add(t.boot(s), fabric({ w: 512, h: 512, base: '#2b2226', folds: 0.4, trim: [[G, 0, 0.05]] }), { gloss: 0.6 }); });
      add(t.collar({ height: 0.088, open: 0.20, loose: 0.036, flare: 0.034 }), night({ w: 512, h: 128, side: [G, 0.03], trim: [[G, 0, 0.09]] }));
      add(t.band({ height: 0.085, loose: 0.022, pinch: 0 }), fabric({ w: 1024, h: 128, base: '#a8432f', folds: 0, trim: [[G, 0.02, 0.09], [G, 0.89, 0.09]] })); buckle(t, add, G, t.y.waist, 0.036, 1.3);
      add(t.cape({ length: 1.13, width: 0.29, flare: 0.20, folds: 0.020 }), fabric({ h: 2048, base: '#1b5a5e', shade: '#0b2438', folds: 1, seed: 16, side: [G, 0.014], trim: [[G, 0.968, 0.010]], draw(g, w, h) { sunrise(g, w / 2, h * 0.36, w * 0.20, G); frieze(g, w, h * 0.93, h * 0.030, G, 20); } }));
    } },
  /* ---------- Karo, le voyageur des ruines ---------- */
  /* 1 · vagabond : chemise de lin trop portée, ceinture d'étoffe, vieilles bottes */
  'karo-1': { ...KARO, hide: /^Tops/, dye: { bas: { color: '#54463a', light: 0.95, contrast: 2.2, mid: 0.13, cut: 0.19, worn: 0.8 }, chaussures: { color: '#4a3728', light: 0.85, contrast: 2, mid: 0.13, worn: 0.8 } },
    wear(t, add) {
      const linen = o => fabric({ base: '#cdbf9f', folds: 0.9, worn: 0.45, seed: 51, ...o });
      add(t.body({ loose: 0.020, hem: t.y.hip - 0.10, flare: 0.10, folds: 0.012, dip: 0.055 }), linen({ patch: [[0.85, 0.62, 0.07, '#8b7355', 0.1]], draw(g, w, h) { g.strokeStyle = '#7a6547'; g.lineWidth = 6; for (let i = 0; i < 4; i++) for (const x of [0, w]) { g.beginPath(); g.moveTo(x - 26, h * (0.05 + i * 0.045)); g.lineTo(x + 26, h * (0.075 + i * 0.045)); g.stroke(); } } }));
      both(s => { add(t.sleeve(s, { to: 0.80, loose: 0.020, end: 0.020 }), linen({ w: 512, h: 512, trim: [['#b5a582', 0.88, 0.12]] })); add(t.boot(s, { top: t.y.knee - 0.13, cuff: 0.018 }), fabric({ w: 512, h: 512, base: '#4a3728', folds: 0.6, worn: 0.8, trim: [['#6b513b', 0, 0.16]] }), { gloss: 0.2 }); });
      add(t.band({ height: 0.075, loose: 0.018, thick: 0.012 }), fabric({ w: 1024, h: 128, base: '#7b3f4a', folds: 0, draw(g, w, h) { g.strokeStyle = 'rgba(40,15,25,.5)'; g.lineWidth = 5; for (const y of [0.25, 0.5, 0.74]) { g.beginPath(); for (let x = 0; x <= w; x += 32) g.lineTo(x, h * y + Math.sin(x * 0.012 + y * 9) * 9); g.stroke(); } } }));
      add(t.band({ name: 'sangle', at: t.y.waist + 0.13, slant: -0.15, height: 0.028, loose: 0.030 }), fabric({ w: 512, h: 64, base: '#5a4130', folds: 0 }), { gloss: 0.2 }); pouch(t, add, '#5a4130', 1.35, t.y.hip + 0.015);
    } },
  /* 2 · désert : robe légère indigo, chèche safran, avant-bras bandés */
  'karo-2': { ...KARO, hide: /^Tops/, dye: { bas: { color: '#cbb592', light: 0.95, contrast: 1.8, mid: 0.13, cut: 0.19 }, chaussures: { color: '#7a5230', light: 0.95, contrast: 2, mid: 0.13 } },
    wear(t, add) {
      const indigo = o => fabric({ base: '#39417e', folds: 0.9, seed: 61, ...o }), wrap = fabric({ w: 256, h: 512, base: '#dccdae', folds: 0, draw(g, w, h) { g.strokeStyle = 'rgba(110,85,50,.6)'; g.lineWidth = 6; for (let y = -w; y < h; y += 38) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 40); g.stroke(); } } });
      add(t.body({ name: 'dessous', loose: 0.010, inner: 0.030, hem: t.y.hip - 0.05, flare: 0.05, dip: 0.03 }), fabric({ base: '#dccdae', folds: 0.7 }));
      add(t.body({ loose: 0.024, hem: t.y.knee + 0.02, gap: 0.09, flare: 0.13, folds: 0.016, tilt: 0.02 }), indigo({ side: ['#d9a13b', 0.016], trim: [['#d9a13b', 0.95, 0.012]], draw(g, w, h) { g.fillStyle = '#d9a13b'; for (let i = 0; i < 18; i++) { const x = (i + 0.5) / 18 * w; g.beginPath(); g.moveTo(x, h * 0.895); g.lineTo(x + 13, h * 0.915); g.lineTo(x, h * 0.935); g.lineTo(x - 13, h * 0.915); g.fill(); } } }));
      both(s => { add(t.sleeve(s, { to: 0.42, loose: 0.026, end: 0.036 }), indigo({ w: 512, h: 256, trim: [['#d9a13b', 0.86, 0.08]] })); add(t.sleeve(s, { name: 'bande', from: 0.52, to: 0.98, loose: 0.005, end: 0.005, folds: 0 }), wrap); add(t.boot(s, { top: t.y.knee - 0.13, cuff: 0.004 }), wrap); });
      add(t.band({ height: 0.070, loose: 0.026 }), fabric({ w: 1024, h: 128, base: '#d9a13b', folds: 0, trim: [['#8f5f1c', 0.03, 0.06], ['#8f5f1c', 0.91, 0.06]] })); pouch(t, add, '#7a5230', -1.1);
      add(t.scarf({ thick: 0.036, tail: 0.50, side: -1 }), fabric({ base: '#d9a13b', folds: 1, seed: 9, trim: [['#39417e', 0.90, 0.02], ['#39417e', 0.94, 0.02]] }));
    } },
  /* 3 · forêt : manteau roux à capuche, cuir sombre */
  'karo-3': forest({ dye: '#8a4526', shade: '#4d2318', leather: '#4a3424', thread: '#c79a5a', hood: 1.08, pants: '#3b362f', boots: '#38291e' }),
  /* 4 · gardien ancien : lames d'ivoire gravées, pierres violettes */
  'karo-4': { ...KARO, size: 1.02, hide: /^Tops/, dye: { bas: { color: '#322d42', light: 0.95, contrast: 2.4, mid: 0.13, cut: 0.27 }, chaussures: { color: '#a89c84', light: 0.95, contrast: 2.4, mid: 0.13 } },
    wear(t, add) {
      const P = '#9a6be8', G = '#a8874f', IV = { gloss: 0.28, shadow: '#a397ad' }, ivory = o => fabric({ base: '#c6b99d', folds: 0, grain: 0.05, ...o }), cloth = o => fabric({ base: '#40375c', shade: '#231d38', folds: 0.9, seed: 81, ...o });
      const rune = (g, x, y, r) => { g.save(); g.translate(x, y); g.strokeStyle = P; g.lineWidth = r * 0.13; g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.55, 0); g.lineTo(0, r); g.lineTo(-r * 0.55, 0); g.closePath(); g.stroke(); g.fillStyle = '#c9a8ff'; g.beginPath(); g.moveTo(0, -r * 0.45); g.lineTo(r * 0.25, 0); g.lineTo(0, r * 0.45); g.lineTo(-r * 0.25, 0); g.fill(); g.restore(); };
      add(t.body({ loose: 0.018, hem: t.y.knee + 0.02, gap: 0.05, flare: 0.16, folds: 0.016 }), cloth({ side: [G, 0.012], trim: [[G, 0.955, 0.012]] }));
      add(t.plate({ loose: 0.034, point: 0.07 }), ivory({ draw(g, w, h) { for (const x of [0, w]) rune(g, x, h * 0.36, w * 0.055); rune(g, w / 2, h * 0.40, w * 0.055); g.strokeStyle = G; g.lineWidth = 12; g.strokeRect(-30, h * 0.03, w + 60, h * 0.93); g.strokeStyle = 'rgba(90,70,60,.55)'; g.lineWidth = 6; for (const y of [0.62, 0.78]) for (const m of [0, w]) { g.beginPath(); g.moveTo(m - w * 0.22, h * (y - 0.08)); g.lineTo(m, h * y); g.lineTo(m + w * 0.22, h * (y - 0.08)); g.stroke(); } } }), IV);
      both(s => {
        add(t.pauldron(s, { plates: 4, size: 0.096 }), ivory({ w: 256, h: 256, trim: [[G, 0.88, 0.10]], draw: (g, w, h) => { g.fillStyle = P; for (let i = 0; i < 4; i++) g.fillRect(w * (i / 4 + 0.10), h * 0.60, w * 0.05, h * 0.16); } }), IV); add(t.sleeve(s, { loose: 0.014, end: 0.010 }), cloth({ w: 512, h: 512 }));
        add(t.sleeve(s, { name: 'brassard', from: 0.54, to: 0.97, loose: 0.024, end: 0.018, folds: 0 }), ivory({ w: 512, h: 256, trim: [[G, 0, 0.07], [G, 0.92, 0.08]], draw: (g, w, h) => { for (let i = 0; i < 4; i++) rune(g, w * (i + 0.5) / 4, h * 0.5, h * 0.24); } }), IV);
        add(t.boot(s, { cuff: 0.018 }), ivory({ w: 512, h: 512, plates: 5, trim: [[G, 0, 0.05]], draw: (g, w, h) => { rune(g, 0, h * 0.18, h * 0.08); rune(g, w, h * 0.18, h * 0.08); } }), IV);
      });
      add(t.band({ height: 0.060, loose: 0.034 }), fabric({ w: 512, h: 64, base: '#2c2533', folds: 0, trim: [[G, 0, 0.12], [G, 0.88, 0.12]] }), { gloss: 0.4 }); buckle(t, add, P, t.y.waist, 0.046, 1.1);
      add(t.cape({ length: 1.02, width: 0.26, flare: 0.14 }), fabric({ base: '#5b4a86', shade: '#241c3c', folds: 1, seed: 26, side: [G, 0.012], trim: [[G, 0.96, 0.012]], draw(g, w, h) { rune(g, w / 2, h * 0.36, w * 0.13); for (const x of [0.28, 0.72]) rune(g, w * x, h * 0.62, w * 0.06); } }));
    } }
};
/* 5 · le double d'ombre : même manteau, noir et violet ; la fumée est faite à l'affichage */
HEROS['karo-5'] = { ...forest({ dye: '#1c1730', shade: '#07060d', leather: '#141020', thread: '#8b4dff', hood: 1.08, pants: '#12101c', boots: '#0f0c18', metal: '#b58bff' }), size: 1.02, hair: '#2a1f45', eyes: '#c79bff', skin: '#6d6390' };


export async function buildHero(look) {
  const h = HEROS[look.heros], obj = unpack(decode(new Uint8Array(await loadPack(h.base))));
  for (const o of meshesOf(obj)) if (h.hide?.test(o.name)) o.removeFromParent();
  const M = measure(obj, meshesOf(obj).filter(o => /^(Body|Bottoms|Tops)/.test(o.name))), images = {};
  await Promise.all(meshesOf(obj).map(async o => {
    const [, img, opt] = PARTS.find(p => p[0].test(o.name)) || []; if (!img) { o.removeFromParent(); return; }
    const pic = await (images[img] ||= image(`${h.base}/${img}`)), colour = h.dye?.[img];
    o.material = plainMaterial(texture(colour ? dye(pic, colour) : pic), { ...opt, name: o.name, base: opt.hair ? h.hair : opt.eyes ? h.eyes : opt.base }); o.renderOrder = opt.layer ? (img === 'reflet' ? 3 : 2) : 0;
    if (h.skin) o.material.userData.flesh = h.skin;
  }));
  const t = tailor(obj, M);
  h.wear?.(t, (pieces, img, opt = {}) => { const map = texture(img); for (const p of [].concat(pieces)) p.material = plainMaterial(map, { ...opt, name: p.name }); });
  for (const S of ['Left', 'Right']) { if (h.legs) for (const b of ['Leg', 'Foot']) M.bones[S + b].position.multiplyScalar(h.legs); if (h.arms) for (const b of ['ForeArm', 'Hand']) M.bones[S + b].position.multiplyScalar(h.arms); }
  if (h.head) M.bones.Head.scale.setScalar(h.head);
  for (const o of meshesOf(obj)) {
    const m = o.material; if (m.userData.part === 3 || m.defines.LAYER || /Mouth|White|Eye/.test(o.name)) continue;
    const line = o.clone(false); line.name = o.name + ' trait'; line.material = outlineOf(m); line.morphTargetInfluences = o.morphTargetInfluences; o.parent.add(line);
  }
  obj.userData.size = h.size || 1; obj.userData.arms = h.gap || 0.24; return obj;                          // bras un peu écartés : les mains ne traversent pas les manteaux
}
