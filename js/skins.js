/* Tenues = les héros originaux du jeu (heros.js), et les personnages 3D du joueur, posés dans Documents\QuestLife\modeles.
   Un même fichier peut contenir plusieurs tenues : [clé, fichier, nom, personnage, rareté, réglages d'affichage]
   pick : personnage à garder dans le fichier · hide : matières cachées · swap : autre texture de vêtement · dernier champ : fichier qui donne son identifiant à la tenue · bind : pose d'origine du squelette */
const CATALOG = [
  ['ilan-1', null, 'Ilan, l’orphelin', 'ilan', 0, { heros: 'ilan-1' }],
  ['karo-1', null, 'Karo, le vagabond', 'karo', 0, { heros: 'karo-1' }],
  0,
  0,
  0,
  0,
  ['ilan-2', null, 'Ilan, l’apprenti', 'ilan', 1, { heros: 'ilan-2' }],
  ['karo-2', null, 'Karo du désert', 'karo', 1, { heros: 'karo-2' }],
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  ['ilan-3', null, 'Ilan, le combattant', 'ilan', 2, { heros: 'ilan-3' }],
  ['karo-3', null, 'Karo des forêts', 'karo', 2, { heros: 'karo-3' }],
  0,
  0,
  0,
  0,
  0,
  0,
  ['ilan-4', null, 'Ilan, le capitaine', 'ilan', 3, { heros: 'ilan-4' }],
  ['karo-4', null, 'Karo, gardien ancien', 'karo', 3, { heros: 'karo-4' }],
  0,
  0,
  0,
  0,
  0,
  ['ilan-5', null, 'Ilan, chef du village', 'ilan', 4, { heros: 'ilan-5' }],
  ['karo-5', null, 'Double d’ombre', 'karo', 4, { heros: 'karo-5', shadow: true }],
  0,
];
/* petit bonus tant que la tenue est portée */
const SKIN_BONUS = [null, { key: 'goldPct', v: 3, text: '+3 % d’or' }, { key: 'xpPct', v: 3, text: '+3 % d’XP' }, { key: 'xpPct', v: 6, text: '+6 % d’XP' }, { key: 'xpPct', v: 10, text: '+10 % d’XP' }];
let MODELS = [];
async function loadSkins() {
  const custom = await window.Viewer?.own().catch(() => null) || {};                                         // héros remplacés par une image ou un modèle du joueur, sur cet appareil
  let list = await (window.api || window.phoneModels)?.modelList?.() || [];
  const base = list.find(p => false), used = new Set();
  MODELS = CATALOG.flatMap((line, pos) => {
    if (!line) return [];                                                                                    // tenue absente de la version en ligne
    const [key, re, name, hero, r, view, own] = line;
    if (!re) {                                                                                               // héros original, fourni avec le jeu
      const n = +key.slice(-1), my = custom[key], s = { id: 'heros:' + key, key, name, hero, r, view, pos };
      return [my ? { ...s, name: my.name || `Mon héros ${n}`, hero: key, view: { slot: key, size: [0.8, 0.9][n - 1] || 1, photo: my.photo }, face: my.face, image: my.image, mine: true } : s];
    }
    const model = list.find(p => re.test(p)), file = own ? list.find(p => own.test(p)) : model; if (!model || !file) return [];
    // la première tenue d'un fichier garde le nom du fichier : les achats déjà faits restent valables
    const id = key === 'ombre' ? (base || model) + '#ombre' : used.has(file) ? `${file}#${key}` : file; used.add(file);
    return [{ id, key, model, name, hero, r, view, pos }];
  });
  const known = MODELS.length;
  for (const model of list) if (!used.has(model) && !MODELS.some(s => s.model === model)) MODELS.splice(known ? -1 : MODELS.length, 0, { id: model, model, name: model.split('/').pop().replace(/\.fbx$/i, ''), hero: model, r: 1 });   // modèle ajouté par le joueur
  // niveau et prix selon la place dans le catalogue : les mêmes sur tous les appareils, la dernière tenue vers le niveau 47
  const step = 23 / (CATALOG.length - 1); let k = 0;
  MODELS.forEach((s, i) => { k = s.pos === undefined ? k : s.pos * step; const free = !i || s.key === 'ilan-1'; s.lvl = free ? 1 : 1 + Math.round(k * 2); s.price = free ? 0 : Math.max(50, Math.round(120 * k ** 1.45 / 50) * 50); });
  if (await window.Viewer?.has(0).catch(() => false)) MODELS.splice(1, 0, { id: 'perso', slot: 0, name: custom[0]?.name || 'Mon personnage', face: custom[0]?.face, image: custom[0]?.image, view: { photo: custom[0]?.photo }, hero: 'perso', r: 0, lvl: 1, price: 0 });
}
/* case où ranger l'image du joueur : à la place du héros affiché, sinon à part (0) */
const slotOf = s => (s?.mine ? s.key : s?.view?.heros || 0);
const faceOf = s => s.face || (s.key ? `img/tenues/${s.key}.webp` : '');
const ownsSkin = s => !s.price || (S.skins || []).includes(s.id);
const wornSkin = () => MODELS.find(s => s.id === S?.skin && ownsSkin(s)) || MODELS[0];
const currentSkin = () => (UI.tab === 'chasseur' && MODELS.find(s => s.id === UI.skinPreview)) || wornSkin();
const skinBonus = key => { const b = SKIN_BONUS[wornSkin()?.r || 0]; return b?.key === key ? b.v : 0; };
/* tout ce que l'afficheur 3D doit savoir sur la tenue à l'écran */
function skinLook() {
  const s = currentSkin(); if (!s) return null;
  const aura = SHOP.find(i => i.id === S.inventory.equipped.aura)?.color, mine = S.looks?.[s.hero] || {};
  return { model: s.model, slot: s.slot, ...s.view, rank: s.r, color: aura || (s.view?.shadow ? '#8a3dff' : RARITY[s.r].c), hair: mine.hair || '', eyes: mine.eyes || '', skin: mine.skin || '' };
}
const skinTitle = () => {
  const s = currentSkin(); if (!s) return '';
  const b = SKIN_BONUS[s.r];
  return `<div class="skin-title" style="--q:${RARITY[s.r].c}"><small>${RARITY[s.r].n}${ownsSkin(s) ? '' : ' · aperçu'}</small><b>${esc(s.name)}</b>${b ? `<em>${b.text}</em>` : ''}</div>`;
};
function skinsPanel() {
  const cur = currentSkin(), worn = wornSkin();
  if (!cur) return '';
  return `<h4>Tenues <small>· ${MODELS.filter(ownsSkin).length}/${MODELS.length}</small></h4>
    <div class="skins">${MODELS.map((s, i) => `<button class="skin ${s === cur ? 'sel' : ''} ${ownsSkin(s) ? '' : 'off'}" style="--q:${RARITY[s.r].c}" data-act="skin" data-i="${i}" title="${esc(s.name)} · ${RARITY[s.r].n}">
      <span class="face">${faceOf(s) ? `<img src="${faceOf(s)}" alt="" loading="lazy">` : icon('shield', 26)}</span><b>${esc(s.name)}</b>
      <small>${s === worn ? 'Portée' : ownsSkin(s) ? 'Possédée' : S.level < s.lvl ? `Niveau ${s.lvl}` : `${s.price} or`}</small></button>`).join('')}</div>${skinBuyButton()}`;
}
function skinBuyButton() {
  const s = currentSkin(); if (!s || ownsSkin(s)) return '';
  const why = S.level < s.lvl ? `Niveau ${s.lvl} requis · ${s.price} or` : S.gold < s.price ? `Il manque ${s.price - S.gold} or` : `Acheter · ${s.price} or`;
  return `<button class="btn gold" data-act="buySkin" ${S.level >= s.lvl && S.gold >= s.price ? '' : 'disabled'}>${why}</button>`;
}
const skinActions = {
  skin(d) { const s = MODELS[+d.i]; if (!s) return; if (ownsSkin(s)) { S.skin = s.id; UI.skinPreview = null; save(); } else UI.skinPreview = s.id; Sfx.click(); },
  buySkin() {
    const s = currentSkin();
    if (!s || ownsSkin(s) || S.level < s.lvl || S.gold < s.price) return;
    S.gold -= s.price; (S.skins ||= []).push(s.id); S.skin = s.id; UI.skinPreview = null;
    logEv('shop', `Tenue : ${s.name} (−${s.price} or)`); save(); Sfx.done(); toast('Tenue achetée !', 'gold'); window.Viewer?.cheer();
  }
};
