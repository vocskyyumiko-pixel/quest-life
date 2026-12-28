'use strict';
/* =========================================================
   MOTEUR DE JEU : état, XP, PV, jours, semaines, défis, boutique
   ========================================================= */

/* ---------- dates ---------- */
const pad = n => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return dayKey(d); };
const wdayOf = k => (parseKey(k).getDay() + 6) % 7;            // 0 = lundi
const weekStart = k => addDays(k, -wdayOf(k));
const diffDays = (a, b) => Math.round((parseKey(b) - parseKey(a)) / 864e5);
const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const WDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const fmtDate = k => { const d = parseKey(k); return `${WDAYS[wdayOf(k)]} ${d.getDate()} ${MONTHS[d.getMonth()].toLowerCase().slice(0, 4)}.`; };

/* ---------- stockage (Electron ou navigateur) ---------- */
const Storage = {
  async load() { return window.api ? window.api.load() : localStorage.getItem('quest-life-save'); },
  async save(j) { return window.api ? window.api.save(j) : localStorage.setItem('quest-life-save', j); },
  async exportData(j) {
    if (window.api?.exportData) return window.api.exportData(j);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([j], { type: 'application/json' }));
    a.download = `quest-life-${dayKey()}.json`; a.click(); return true;
  },
  async importData() {
    if (window.api?.importData) return window.api.importData();
    return new Promise(res => { const f = document.getElementById('fileimp'); f.onchange = () => { const r = new FileReader(); r.onload = () => res(r.result); f.files[0] ? r.readAsText(f.files[0]) : res(null); }; f.click(); });
  }
};

/* ---------- état ---------- */
let S = null;
const Events = [];                       // file d'événements pour l'UI (non sauvegardée)
const emit = (k, data = {}) => Events.push({ k, ...data });
const clone = o => JSON.parse(JSON.stringify(o));

function freshState(player) {
  const today = dayKey();
  return {
    v: 2, created: today, setup: !!player,
    player: player || { name: 'Héros', skin: SKINS[0], hair: HAIRS[0], outfit: OUTFITS[0] },
    level: 1, xp: 0, hp: 50, gold: 0,
    stats: { force: 0, endurance: 0, foi: 0, discipline: 0, savoir: 0 },
    missions: clone(DEFAULT_MISSIONS),
    days: {}, weeks: {}, lastClosed: addDays(today, -1),
    streak: 0, best: 0, shieldWeek: null, freezes: 0,
    inventory: { owned: [], equipped: {} },
    achievements: {}, log: [], recent: [],
    totals: { missions: 0, perfect: 0, challenges: 0, crits: 0, goldEarned: 0, ko: 0, goodWeeks: 0 },
    customCh: [], planned: {}, alloc: {}, ranks: {}, skins: [], looks: {},
    settings: { dayThreshold: 80, weekThreshold: 70, sound: true, perWeek: 3, penalties: true, manualFree: false, accent: 'azur' }
  };
}
function migrate(raw) {
  raw = Object.fromEntries(Object.entries(raw).filter(([, v]) => v != null));      // un champ vide ne doit pas effacer la valeur par défaut
  const base = freshState();
  const o = Object.assign(base, raw);
  o.totals = Object.assign(base.totals, raw.totals || {});
  o.settings = Object.assign(base.settings, raw.settings || {});
  o.inventory = Object.assign({ owned: [], equipped: {} }, raw.inventory || {});
  o.stats = Object.assign(base.stats, raw.stats || {});
  o.player = Object.assign(base.player, raw.player || {});
  // anciennes tenues supprimées : l'or dépensé est rendu (retrouvé dans le journal)
  if (raw.outfits?.length) o.gold += (raw.log || []).reduce((a, e) => a + +(/^Tenue achetée : .*\(−(\d+) or\)$/.exec(e.text)?.[1] || 0), 0);
  delete o.custom; delete o.wardrobe; delete o.outfits;
  for (const w of Object.values(o.weeks)) {            // ancien format : un seul défi par semaine
    if (w.picks) continue;
    w.picks = [];
    const c = w.chosen != null ? CHALLENGES[w.chosen] : null;
    if (c) w.picks.push({ id: w.chosen, text: c[0], stat: c[1], d: c[2], n: c[3], progress: w.progress || 0, done: w.status === 'done', reward: w.reward || null });
    if (w.status !== 'locked') w.status = 'open';
  }
  return o;
}

let lastSaved = null;
function save(byPlayer = true) {
  lastSaved = new Date();
  Promise.resolve(Storage.save(JSON.stringify(S))).catch(e => { console.error(e); lastSaved = null; emit('saveError'); });
  if (byPlayer) Cloud.touch();                        // à envoyer vers le cloud
}
const logEv = (type, text) => { S.log.unshift({ d: dayKey(), t: Date.now(), type, text }); if (S.log.length > 400) S.log.length = 400; };

/* ---------- valeurs calculées ---------- */
const alloc = k => S.alloc?.[k] || 0;
const maxHp = (L = S.level) => 50 + 5 * (L - 1) + 2 * alloc('force');
const unlockedSkills = () => SKILLS.filter(s => s.lvl <= S.level);
const skillRank = s => S.ranks?.[s.name] || 1;
const rankFactor = s => 1 + 0.5 * (skillRank(s) - 1);
const skillSum = key => skinBonus(key) + Math.round(unlockedSkills().reduce((a, s) => a + (s[key] || 0) * rankFactor(s), 0));
const upgradable = s => !s.shield;
const statTotal = k => (S.stats[k] || 0) + alloc(k);
const statPoints = () => Math.max(0, 3 * (S.level - 1) - Object.values(S.alloc).reduce((a, v) => a + v, 0));
const skillPoints = () => Math.max(0, S.level - 1 - Object.values(S.ranks).reduce((a, v) => a + v - 1, 0));
function addStat(k) { if (statPoints() <= 0) return; S.alloc[k] = alloc(k) + 1; if (k === 'force') S.hp += 2; save(); }
function upgradeSkill(name) {
  const s = SKILLS.find(x => x.name === name);
  if (!s || s.lvl > S.level || !upgradable(s) || skillRank(s) >= MAX_RANK || skillPoints() <= 0) return false;
  S.ranks[name] = skillRank(s) + 1; save(); return true;
}
const hasSkill = key => unlockedSkills().some(s => s[key]);

function ensureDay(k) {
  let rec = S.days[k];
  const due = S.missions.filter(m => !m.days || !m.days.length || m.days.includes(wdayOf(k))).map(m => m.id);
  if (!rec) rec = S.days[k] = { done: {}, due, closed: false, xp: 0, gold: 0 };
  else if (!rec.closed) rec.due = [...new Set([...due, ...Object.keys(rec.done)])];
  return rec;
}
function dayStats(rec) {
  const n = rec.due.length, d = rec.due.filter(id => rec.done[id]).length;
  return { n, d, pct: n ? Math.round(d / n * 100) : null };
}
const today = () => dayKey();
const todayRec = () => ensureDay(today());
function todayValid() { const { n, pct } = dayStats(todayRec()); return n > 0 && pct >= S.settings.dayThreshold; }
const liveStreak = () => S.streak + (todayValid() ? 1 : 0);
const xpMult = () => 1 + (skillSum('xpPct') + 0.5 * alloc('discipline') + Math.min(liveStreak(), 20)) / 100;
const goldMult = () => 1 + (skillSum('goldPct') + alloc('savoir')) / 100;

function missionText(m) {
  if (m.base == null || m.base === '') return m.name;
  const n = Math.min(m.max ?? Infinity, m.base + m.step * Math.floor((S.level - 1) / (m.every || 1)));
  return m.name.replace('{n}', String(+(+n).toFixed(1)).replace('.', ','));
}
const missionXp = m => Math.round(m.xp * (1 + 0.03 * (S.level - 1)) * xpMult());
const missionGold = m => Math.round((3 + m.xp / 8) * goldMult());

/* ---------- XP / niveaux ---------- */
function gainXp(n) {
  const from = S.level;
  S.xp += n;
  while (S.xp >= xpToNext(S.level)) { S.xp -= xpToNext(S.level); S.level++; }
  if (S.level > from) {
    S.hp = maxHp();
    const skills = SKILLS.filter(s => s.lvl > from && s.lvl <= S.level);
    logEv('level', `Niveau ${S.level} atteint !` + (skills.length ? ' Compétence : ' + skills.map(s => s.name).join(', ') : ''));
    emit('level', { from, to: S.level, skills });
  }
}
function removeXp(n) {
  S.xp -= n;
  while (S.xp < 0 && S.level > 1) { S.level--; S.xp += xpToNext(S.level); }
  if (S.xp < 0) S.xp = 0;
  S.hp = Math.min(S.hp, maxHp());
}

/* ---------- missions quotidiennes ---------- */
function toggleMission(id) {
  const rec = todayRec(), m = S.missions.find(x => x.id === id);
  if (!m || !rec.due.includes(id)) return;
  if (rec.done[id]) {                                      // annuler
    const d = rec.done[id];
    removeXp(d.xp); S.gold = Math.max(0, S.gold - d.gold); S.totals.goldEarned -= d.gold;
    S.stats[d.stat] = Math.max(0, S.stats[d.stat] - 1); S.totals.missions--; if (d.crit) S.totals.crits--;
    rec.xp -= d.xp; rec.gold -= d.gold; delete rec.done[id];
    if (rec.bonus) { removeXp(rec.bonus.xp); S.gold = Math.max(0, S.gold - rec.bonus.gold); S.totals.goldEarned -= rec.bonus.gold; S.totals.perfect--; rec.perfect = false; rec.bonus = null; }
    emit('undo');
  } else {
    const crit = Math.random() < 0.08 + skillSum('crit') / 100;
    const xp = missionXp(m) * (crit ? 2 : 1), gold = Math.round(missionGold(m) * (crit ? 1.5 : 1));
    rec.done[id] = { xp, gold, stat: m.stat, crit };
    rec.xp += xp; rec.gold += gold; S.gold += gold; S.totals.goldEarned += gold;
    S.stats[m.stat]++; S.totals.missions++; if (crit) S.totals.crits++;
    emit('gain', { xp, gold, stat: m.stat, crit });
    gainXp(xp);
    const { n, d } = dayStats(rec);
    if (n > 0 && d === n && !rec.bonus) {                  // journée parfaite
      const cs = unlockedSkills().find(s => s.combo), combo = cs ? { xp: Math.round(cs.combo.xp * rankFactor(cs)), gold: Math.round(cs.combo.gold * rankFactor(cs)) } : { xp: 0, gold: 0 };
      const chest = Math.round((15 + Math.random() * 30) * goldMult());
      rec.bonus = { xp: combo.xp, gold: chest + combo.gold }; rec.perfect = true;
      S.gold += rec.bonus.gold; S.totals.goldEarned += rec.bonus.gold; S.totals.perfect++;
      logEv('perfect', `Journée parfaite ! Coffre : +${rec.bonus.gold} or` + (combo.xp ? `, +${combo.xp} XP` : ''));
      emit('perfect', { gold: rec.bonus.gold, xp: combo.xp });
      if (combo.xp) gainXp(combo.xp);
    }
  }
  Cloud.noteMission(today(), id, !!rec.done[id]);
  checkAchievements(); save();
}

/* ---------- fermeture des jours / semaines ---------- */
function damage(loss, rec) {
  S.hp -= loss; rec.hpLost = loss;
  if (S.hp <= 0) {
    S.totals.ko++;
    const lost = S.level > 1;
    if (lost) { rec.ko = { xp: S.xp }; S.level--; S.xp = 0; }
    S.hp = Math.floor(maxHp() / 2);
    logEv('ko', 'KO ! ' + (lost ? `Tu perds un niveau (niveau ${S.level}).` : 'Tu te relèves.'));
    emit('ko', { lost });
  }
}
function closeDay(k, penalize) {
  const rec = ensureDay(k); rec.closed = true;
  const { n, d, pct } = dayStats(rec); rec.pct = pct;
  rec.valid = n === 0 || pct >= S.settings.dayThreshold;
  if (n > 0) {
    if (rec.valid) {
      S.streak++; S.best = Math.max(S.best, S.streak);
      S.hp = Math.min(maxHp(), S.hp + 3 + skillSum('regen') + Math.floor(alloc('foi') / 5));
    } else if (!penalize) { rec.absent = true; S.streak = 0; }
    else {
      if (S.freezes > 0) { S.freezes--; rec.saved = 'gel'; logEv('save', `Gel de série utilisé (${fmtDate(k)}).`); }
      else if (hasSkill('shield') && S.shieldWeek !== weekStart(k)) { S.shieldWeek = weekStart(k); rec.saved = 'bouclier'; logEv('save', `Bouclier de Série activé (${fmtDate(k)}).`); }
      else { S.streak = 0; }
      if (!rec.saved && S.level >= 3 && S.settings.penalties) damage(Math.max(1, Math.round((n - d) * 5 * (1 - skillSum('dmgReduce') / 100) * (1 - Math.min(40, alloc('endurance')) / 100))), rec);
    }
  }
  if (wdayOf(k) === 6) closeWeek(weekStart(k));
}
function weekRate(wk) {
  let due = 0, done = 0;
  for (let i = 0; i < 7; i++) { const r = S.days[addDays(wk, i)]; if (r) { due += r.due.length; done += r.due.filter(id => r.done[id]).length; } }
  return due ? Math.round(done / due * 100) : 100;
}
function weekNeed() { return S.settings.weekThreshold - skillSum('weekRelief'); }
/* ---------- défis : bibliothèque (intégrés + les tiens) ---------- */
const MAX_PICKS = 10;
function getChallenge(id) {
  if (typeof id === 'number') { const c = CHALLENGES[id]; return c && { id, text: c[0], stat: c[1], d: c[2], n: c[3] }; }
  return S.customCh.find(c => c.id === id);
}
const allChallenges = () => [...S.customCh, ...CHALLENGES.map((_, i) => getChallenge(i))];
const toPick = id => { const c = getChallenge(id); return c && { ...c, progress: 0, done: false, reward: null }; };
function newWeekRec(extra) { return Object.assign({ status: 'open', choices: pickChoices(), picks: [], rerolls: 1 + skillSum('reroll'), rate: null }, extra || {}); }
function applyPlanned(wk, w) {
  for (const id of S.planned[wk] || []) { const p = toPick(id); if (p && w.picks.length < MAX_PICKS && !w.picks.some(x => x.id === id)) w.picks.push(p); }
  delete S.planned[wk];
}
function ensureWeek(wk) {
  if (!S.weeks[wk]) { S.weeks[wk] = newWeekRec({ welcome: !Object.keys(S.weeks).length }); }
  const w = S.weeks[wk];
  if (S.planned[wk] && (w.status === 'open' || S.settings.manualFree)) applyPlanned(wk, w);
  return w;
}
function closeWeek(wk) {
  const w = ensureWeek(wk), rate = weekRate(wk), need = weekNeed();
  w.rate = rate; w.closed = true;
  const nk = addDays(wk, 7);
  if (rate >= need) {
    S.totals.goodWeeks++;
    const bonus = 20 + Math.round(rate / 5); S.gold += bonus; S.totals.goldEarned += bonus;
    logEv('week', `Semaine validée à ${rate} % (+${bonus} or). Tes défis t'attendent !`);
    if (!S.weeks[nk]) S.weeks[nk] = newWeekRec({ unlockedBy: rate });
  } else {
    logEv('week', `Semaine à ${rate} % (seuil ${need} %). Défis verrouillés la semaine suivante.`);
    if (!S.weeks[nk]) S.weeks[nk] = { status: 'locked', choices: [], picks: [], rate: null, lockedRate: rate, need };
    if (S.planned[nk] && !S.settings.manualFree) {      // ton programme est reporté d'une semaine
      const later = addDays(nk, 7); S.planned[later] = [...new Set([...(S.planned[later] || []), ...S.planned[nk]])]; delete S.planned[nk];
    }
  }
}
function rollover() {
  const t = today();
  let k = addDays(S.lastClosed, 1);
  while (k < t) { closeDay(k, diffDays(k, t) <= 7); k = addDays(k, 1); }
  if (S.lastClosed < addDays(t, -1)) S.lastClosed = addDays(t, -1);              // jamais en arrière : un jour n'est compté qu'une fois
  ensureWeek(weekStart(t)); ensureDay(t);
  checkAchievements(); save(false);
}

/* ---------- défis hebdomadaires ---------- */
function pickChoices() {
  const L = S.level, maxD = L < 5 ? 1 : L < 12 ? 2 : 3, minD = L < 12 ? 1 : 2, want = (S.settings.perWeek || 3) + 2;
  const all = allChallenges().filter(c => c.d <= maxD && c.d >= minD);
  let pool = all.filter(c => !S.recent.includes(c.id));
  if (pool.length < want) pool = all;
  pool = pool.sort(() => Math.random() - 0.5);
  const picks = [], used = new Set();
  for (const c of pool) if (picks.length < want && !used.has(c.stat)) { picks.push(c.id); used.add(c.stat); }
  for (const c of pool) if (picks.length < want && !picks.includes(c.id)) picks.push(c.id);
  return picks;
}
const curWeek = () => ensureWeek(weekStart(today()));
const nextWeekKey = () => addDays(weekStart(today()), 7);
const canAddNow = () => curWeek().status === 'open' || S.settings.manualFree;
function addChallengeNow(id) {
  const w = curWeek(), p = toPick(id);
  if (!canAddNow()) return 'Les défis de cette semaine sont verrouillés';
  if (!p || w.picks.some(x => x.id === id)) return 'Déjà dans ta semaine';
  if (w.picks.length >= MAX_PICKS) return `Maximum ${MAX_PICKS} défis par semaine`;
  w.picks.push(p); save(); return null;
}
function togglePlanned(id) {
  const wk = nextWeekKey(), list = S.planned[wk] || [];
  if (!list.includes(id) && list.length >= MAX_PICKS) return `Maximum ${MAX_PICKS} défis par semaine`;
  S.planned[wk] = list.includes(id) ? list.filter(x => x !== id) : [...list, id]; save(); return null;
}
function removePick(i) { const w = curWeek(); if (w.picks[i] && !w.picks[i].done) { w.picks.splice(i, 1); save(); } }
function saveCustomChallenge(c) { S.customCh.unshift(c); save(); }
function deleteCustomChallenge(id) {
  S.customCh = S.customCh.filter(c => c.id !== id);
  for (const k of Object.keys(S.planned)) S.planned[k] = S.planned[k].filter(x => x !== id);
  save();
}
function rerollChallenges() { const w = curWeek(); if (w.status !== 'open' || w.rerolls <= 0) return false; w.rerolls--; w.choices = pickChoices(); save(); return true; }
function progressChallenge(i, delta) {
  const p = curWeek().picks[i]; if (!p || p.done) return;
  if (delta < 0) { p.progress = Math.max(0, p.progress - 1); save(); return; }
  p.progress++;
  if (p.progress >= p.n) {
    const r = CH_REWARD[p.d], xp = Math.round(r.xp * (1 + 0.05 * (S.level - 1)) * xpMult()), gold = Math.round(r.gold * goldMult());
    p.done = true; p.doneOn = today(); p.reward = { xp, gold };
    S.gold += gold; S.totals.goldEarned += gold; S.totals.challenges++; S.stats[p.stat] += 3;
    S.recent.push(p.id); if (S.recent.length > 40) S.recent.shift();
    logEv('challenge', `Défi réussi : « ${p.text} » (+${xp} XP, +${gold} or)`);
    emit('challenge', { xp, gold });
    gainXp(xp);
    checkAchievements();
  } else emit('click');
  save();
}

/* ---------- boutique ---------- */
function buy(id) {
  const it = SHOP.find(i => i.id === id);
  if (!it) return 'Objet inconnu';
  if ((it.lvl || 1) > S.level) return `Disponible au niveau ${it.lvl}`;
  if (S.gold < it.price) return 'Pas assez d\'or';
  if (!it.repeat && S.inventory.owned.includes(id)) return 'Déjà possédé';
  if (id === 'potion') { if (S.hp >= maxHp()) return 'Tes PV sont déjà au maximum'; S.hp = Math.min(maxHp(), S.hp + 25); }
  else if (id === 'freeze') S.freezes++;
  else { S.inventory.owned.push(id); S.inventory.equipped[it.type] = id; }
  S.gold -= it.price; logEv('shop', `Achat : ${it.name} (−${it.price} or)`);
  emit('buy'); checkAchievements(); save(); return null;
}
function equip(id) {
  const it = SHOP.find(i => i.id === id); if (!it || !S.inventory.owned.includes(id)) return;
  S.inventory.equipped[it.type] = S.inventory.equipped[it.type] === id ? null : id; save();
}

/* ---------- succès ---------- */
function checkAchievements() {
  ACHIEVEMENTS.forEach(a => {
    if (!S.achievements[a.id] && a.ok(S)) {
      S.achievements[a.id] = today(); S.gold += 25; S.totals.goldEarned += 25;
      logEv('ach', `Succès débloqué : ${a.name} (+25 or)`); emit('ach', { a });
    }
  });
}

/* ---------- édition des missions ---------- */
function saveMission(m) {
  const i = S.missions.findIndex(x => x.id === m.id);
  if (i >= 0) S.missions[i] = m; else S.missions.push(m);
  ensureDay(today()); save();
}
function deleteMission(id) { S.missions = S.missions.filter(m => m.id !== id); const r = todayRec(); delete r.done[id]; r.due = r.due.filter(x => x !== id); save(); }

/* ---------- import / export / reset ---------- */
const exportJSON = () => JSON.stringify(S, null, 1);
function importJSON(text) {
  const o = JSON.parse(text);
  if (!o || typeof o.level !== 'number' || !Array.isArray(o.missions) || o.missions.some(m => !m?.id || !m.name || !STATS[m.stat])) throw new Error('Fichier invalide');
  const before = S;
  try { S = migrate(o); rollover(); } catch (e) { S = before; throw e; }
}
function resetAll() { S = freshState(); save(); }

/* ---------- données dérivées pour l'UI ---------- */
function statLevel(points) { return 1 + Math.floor(Math.sqrt(points / 2)); }
function statTitle(key, points) { const L = statLevel(points); return STATS[key].t[Math.min(4, Math.floor((L - 1) / 3))]; }
function lastDays(n) {
  const out = []; const t = today();
  for (let i = n - 1; i >= 0; i--) { const k = addDays(t, -i), r = S.days[k]; out.push({ k, pct: r ? (r.closed ? r.pct : dayStats(r).pct) : null }); }
  return out;
}
