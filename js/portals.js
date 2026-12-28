'use strict';
/* =========================================================
   PORTAILS : les grands objectifs de la vraie vie (rang E à S)
   S.portals = [{ id, name, rank, stat, deadline, steps: [{ id, text, done }], created, u, done, del }]
   done = null, ou la récompense reçue (le portail est alors dans l'historique).
   Un portail supprimé reste en petite trace { id, del, u } pour la synchro.
   À charger après ui.js.
   ========================================================= */
(() => {
  const RANKS = {                       // une journée normale ≈ 100 or
    E: { xp: 80,   gold: 40,   pts: 1,  c: '#9aa6bd', hint: 'quelques jours' },
    D: { xp: 150,  gold: 100,  pts: 2,  c: '#5fe0a0', hint: '1 à 2 semaines' },
    C: { xp: 300,  gold: 250,  pts: 3,  c: '#4db8ff', hint: 'environ 1 mois' },
    B: { xp: 550,  gold: 500,  pts: 5,  c: '#b06bff', hint: '2 à 3 mois' },
    A: { xp: 900,  gold: 900,  pts: 7,  c: '#ffa24d', hint: '6 mois' },
    S: { xp: 1400, gold: 1500, pts: 10, c: '#ff4f6d', hint: '1 an ou plus' }
  };
  const SUGGESTED = [
    { name: 'Courir 10 km sans m’arrêter', rank: 'C', stat: 'endurance', steps: ['Courir 3 km', 'Courir 5 km', 'Courir 7 km', 'Courir 10 km'] },
    { name: 'Tenir 3 mois de salle, 3 séances par semaine', rank: 'B', stat: 'force', steps: ['1er mois', '2e mois', '3e mois'] },
    { name: 'Mémoriser le juz’ ’Amma', rank: 'A', stat: 'foi', steps: ['De An-Nas à Ad-Duha', 'De Al-Layl à Al-Ghachiya', 'De Al-A’la à Al-Infitar', 'De At-Takwir à An-Naba'] },
    { name: 'Terminer une lecture complète du Coran', rank: 'B', stat: 'foi', steps: ['Juz’ 1 à 10', 'Juz’ 11 à 20', 'Juz’ 21 à 30'] },
    { name: 'Lire un livre en entier', rank: 'D', stat: 'savoir', steps: ['Choisir le livre', 'Arriver à la moitié', 'Le terminer', 'Noter 3 idées retenues'] },
    { name: 'Réussir ma session d’examens', rank: 'A', stat: 'savoir', steps: ['Lister les matières', 'Faire un planning de révision', 'Finir les fiches', 'S’entraîner sur d’anciens sujets', 'Passer les examens'] },
    { name: 'Ranger et trier toute ma chambre', rank: 'E', stat: 'discipline', steps: ['Bureau', 'Vêtements', 'Papiers', 'Donner ce qui ne sert plus'] },
    { name: 'Mettre en place mon organisation', rank: 'D', stat: 'discipline', steps: ['Choisir un agenda', 'Noter toutes mes échéances', 'Planifier 7 soirs de suite', 'Faire un bilan de la semaine'] }
  ];

  const newId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const rankOf = p => (Object.hasOwn(RANKS, p.rank) ? p.rank : 'E');
  const statOf = p => (Object.hasOwn(STATS, p.stat) ? p.stat : 'discipline');
  const isDate = k => /^\d{4}-\d{2}-\d{2}$/.test(k || '') && dayKey(parseKey(k)) === k;

  /* ---------- données ---------- */
  function clean(list) {
    return (Array.isArray(list) ? list : []).filter(p => p && typeof p.id === 'string').map(p => (p.del ? p : {
      ...p, name: String(p.name ?? ''), rank: rankOf(p), stat: statOf(p), deadline: isDate(p.deadline) ? p.deadline : '',
      steps: (Array.isArray(p.steps) ? p.steps : []).filter(s => s && typeof s.text === 'string'), done: p.done || null
    }));
  }
  const all = () => (Array.isArray(S.portals) ? S.portals : (S.portals = []));
  const active = () => all().filter(p => !p.del && !p.done);
  const cleared = () => all().filter(p => !p.del && p.done).sort((a, b) => b.done.t - a.done.t);
  const find = id => active().find(p => p.id === id);
  const reward = rank => ({
    xp: Math.round(RANKS[rank].xp * (1 + 0.05 * (S.level - 1)) * xpMult()),
    gold: Math.round(RANKS[rank].gold * goldMult()), pts: RANKS[rank].pts
  });
  function give(d) {
    S.gold += d.gold; S.totals.goldEarned += d.gold;
    S.stats[d.stat] = (S.stats[d.stat] || 0) + d.pts;
    gainXp(d.xp);
    checkAchievements();
  }
  const make = o => ({
    id: newId('p'), name: o.name, rank: o.rank, stat: o.stat, deadline: o.deadline || '',
    steps: o.steps.map(text => ({ id: newId('s'), text, done: false })), created: today(), u: Date.now(), done: null
  });

  /* ---------- synchro cloud ----------
     Quand deux appareils ont joué chacun de leur côté, cloud.js part de l'autre partie et ne rejoue que missions et défis.
     On enveloppe migrate() pour y ajouter aussi les portails de cet appareil. */
  let importing = false;
  const baseMigrate = migrate, baseImport = importJSON;
  migrate = raw => {
    const o = baseMigrate(raw);
    o.portals = clean(o.portals);
    if (!importing && S && Array.isArray(S.portals) && Cloud.merging()) mergeInto(o, clean(S.portals));
    return o;
  };
  importJSON = text => { importing = true; try { baseImport(text); } finally { importing = false; } };

  function mergeInto(o, mine) {
    const replay = [];
    for (const p of mine) {
      const i = o.portals.findIndex(x => x.id === p.id), q = o.portals[i];
      if (i < 0) { o.portals.push(p); if (p.done) replay.push(p.done); }
      else if (p.done && !q.done) { o.portals[i] = p; replay.push(p.done); }        // validé ici seulement
      else if (!q.done && (p.u || 0) > (q.u || 0)) o.portals[i] = p;
    }
    // après la fin de la fusion de cloud.js, pour créditer sur l'état définitif
    if (replay.length) queueMicrotask(() => { replay.forEach(give); save(); renderAll(); });
  }

  /* ---------- actions de jeu ---------- */
  function complete(p) {
    const d = { ...reward(rankOf(p)), stat: statOf(p), on: today(), t: Date.now() };
    p.done = d; p.u = d.t;
    logEv('portal', `Portail de rang ${rankOf(p)} franchi : « ${p.name} » (+${d.xp} XP, +${d.gold} or)`);
    give(d);
    save();
    Sfx.perfect(); toast(`Portail franchi ! +${d.xp} XP +${d.gold} or`, 'gold');
  }

  /* ---------- affichage ---------- */
  const longDate = k => (isDate(k) ? `${fmtDate(k)} ${k.slice(0, 4)}` : '');
  function deadlineTag(k) {
    if (!k) return '';
    const n = diffDays(today(), k);
    const txt = n < 0 ? `En retard de ${-n} j` : n === 0 ? 'Dernier jour' : `${n} j restants`;
    return `<span class="tag ${n < 0 ? 'pt-late' : n <= 3 ? 'pt-soon' : ''}" title="${longDate(k)}">${txt}</span>`;
  }
  const badge = rank => `<span class="pt-rank" style="--q:${RANKS[rank].c}">${rank}</span>`;

  function card(p) {
    const r = reward(rankOf(p)), n = p.steps.length, d = p.steps.filter(s => s.done).length, ready = d === n;
    return `<div class="panel pt-card" style="--q:${RANKS[rankOf(p)].c}">
      <div class="pt-head">${badge(rankOf(p))}<div class="pt-title"><b>${esc(p.name)}</b><small style="color:${STATS[statOf(p)].c}">+${r.pts} ${STATS[statOf(p)].n}</small></div>${deadlineTag(p.deadline)}</div>
      ${n ? `${bar(d, n, ready ? 'ok' : '', `${d}/${n} étapes`)}<div class="pt-steps">${p.steps.map(s => `<button class="pt-step ${s.done ? 'done' : ''}" data-act="ptStep" data-id="${esc(p.id)}" data-s="${esc(s.id)}" aria-pressed="${!!s.done}">
        <i>${s.done ? '✓' : ''}</i><span>${esc(s.text)}</span></button>`).join('')}</div>` : ''}
      <div class="pt-foot"><span class="pt-rw">+${r.xp} XP · <b>+${r.gold} or</b></span>
        <button class="btn sm ghost" data-act="ptEdit" data-id="${esc(p.id)}">ÉDITER</button>
        <button class="btn sm red" data-act="ptDel" data-id="${esc(p.id)}" title="Supprimer">✕</button>
        <button class="btn sm" data-act="ptDone" data-id="${esc(p.id)}" ${ready ? '' : 'disabled title="Coche d’abord toutes les étapes"'}>FRANCHIR</button></div></div>`;
  }

  function form() {
    const e = UI.ptDraft;
    return `<div class="panel form"><h2>${icon('star', 22)} ${e.id ? 'MODIFIER LE PORTAIL' : 'NOUVEAU PORTAIL'}</h2>
      <label>Objectif<input type="text" data-pt="name" maxlength="90" placeholder="Ex : Obtenir mon permis" value="${esc(e.name)}"></label>
      <div class="frow"><label>Rang<select data-pt="rank">${Object.entries(RANKS).map(([k, v]) => `<option value="${k}" ${e.rank === k ? 'selected' : ''}>${k} · ${v.hint} · ${v.gold} or</option>`).join('')}</select></label>
        <label>Attribut<select data-pt="stat">${Object.entries(STATS).map(([k, v]) => `<option value="${k}" ${e.stat === k ? 'selected' : ''}>${v.n}</option>`).join('')}</select></label>
        <label>Échéance <small>(optionnel)</small><input type="date" data-pt="deadline" value="${esc(e.deadline)}"></label></div>
      <label>Étapes <small>(optionnel, une par ligne)</small><textarea data-pt="steps" rows="5" maxlength="1500">${esc(e.steps)}</textarea></label>
      <div class="btns"><button class="btn" data-act="ptSave">ENREGISTRER</button><button class="btn ghost" data-act="ptCancel">ANNULER</button></div></div>`;
  }

  function render() {
    const list = active().sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'));
    const hist = cleared(), names = new Set([...list, ...hist].map(p => p.name));
    const ideas = SUGGESTED.map((s, i) => ({ s, i })).filter(x => !names.has(x.s.name));
    return `<div class="panel"><div class="ph"><h2>${icon('sun', 22)} PORTAILS OUVERTS (${list.length})</h2><button class="btn sm" data-act="ptNew">+ NOUVEAU</button></div>
        <p class="dim">Tes grands objectifs, à franchir une seule fois. Plus le rang est élevé, plus la récompense est grande.</p></div>
      ${UI.ptDraft ? form() : ''}
      ${list.length ? `<div class="pt-grid">${list.map(card).join('')}</div>` : '<div class="panel dim">Aucun portail ouvert. Crée le tien ou choisis une idée ci-dessous.</div>'}
      ${ideas.length ? `<div class="panel"><h2>${icon('scroll', 22)} PORTAILS PROPOSÉS</h2>${ideas.map(({ s, i }) => `<div class="line">${badge(s.rank)}<span>${esc(s.name)}<br><small>${STATS[s.stat].n} · ${s.steps.length} étapes</small></span>
        <button class="btn sm ghost" data-act="ptSuggest" data-i="${i}">AJOUTER</button></div>`).join('')}</div>` : ''}
      <div class="panel"><h2>${icon('trophy', 22)} PORTAILS FRANCHIS (${hist.length})</h2><div class="log">${hist.map(p => `<div class="line">${badge(rankOf(p))}<span>${esc(p.name)}<br><small>${longDate(p.done.on)}</small></span>
        <small>+${Number(p.done.xp) || 0} XP · +${Number(p.done.gold) || 0} or</small></div>`).join('') || '<p class="dim">Aucun pour l’instant.</p>'}</div></div>`;
  }

  /* ---------- enregistrement dans l'interface ---------- */
  const at = TABS.findIndex(t => t[0] === 'defis');
  TABS.splice(at < 0 ? TABS.length : at + 1, 0, ['portails', 'Portails', 'sun']);
  RENDERERS.portails = render;

  const showForm = () => {                      // le formulaire est en haut : on y amène le joueur
    renderAll();
    const el = $('#right [data-pt="name"]'); if (el) el.focus();
    return 'norender';
  };
  Object.assign(ACT, {
    ptNew() { UI.ptDraft = { id: null, name: '', rank: 'E', stat: 'discipline', deadline: '', steps: '' }; return showForm(); },
    ptEdit(d) {
      const p = find(d.id); if (!p) return;
      UI.ptDraft = { id: p.id, name: p.name, rank: rankOf(p), stat: statOf(p), deadline: p.deadline, steps: p.steps.map(s => s.text).join('\n') };
      return showForm();
    },
    ptCancel() { UI.ptDraft = null; },
    ptSave() {
      const e = UI.ptDraft; if (!e) return;
      const name = e.name.trim(); if (!name) { toast('Donne un nom à ton portail', 'bad'); return 'norender'; }
      const o = { name, rank: rankOf(e), stat: statOf(e), deadline: isDate(e.deadline) ? e.deadline : '', steps: e.steps.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 20) };
      if (!e.id) all().push(make(o));
      else {
        const p = find(e.id);
        if (!p) { toast('Ce portail n’est plus ouvert', 'bad'); UI.ptDraft = null; return; }
        const old = [...p.steps];               // les étapes dont le texte ne change pas restent cochées
        const steps = o.steps.map(text => { const i = old.findIndex(s => s.text === text); return i >= 0 ? old.splice(i, 1)[0] : { id: newId('s'), text, done: false }; });
        Object.assign(p, o, { steps, u: Date.now() });
      }
      UI.ptDraft = null; save(); Sfx.done(); toast('Portail enregistré');
    },
    ptSuggest(d) { const s = SUGGESTED[+d.i]; if (!s) return; all().push(make(s)); save(); Sfx.done(); toast('Portail ouvert', 'gold'); },
    ptStep(d) {
      const p = find(d.id), s = p && p.steps.find(x => x.id === d.s); if (!s) return;
      s.done = !s.done; p.u = Date.now(); save(); Sfx.click();
    },
    ptDel(d) {
      const p = find(d.id); if (!p || !confirm(`Supprimer le portail « ${p.name} » ?`)) return 'norender';
      S.portals[S.portals.indexOf(p)] = { id: p.id, del: true, u: Date.now() };
      if (UI.ptDraft?.id === p.id) UI.ptDraft = null;
      save();
    },
    ptDone(d) {
      const p = find(d.id); if (!p || p.steps.some(s => !s.done)) return 'norender';
      if (!confirm(`Tu as vraiment accompli « ${p.name} » ? C’est définitif.`)) return 'norender';
      if (UI.ptDraft?.id === p.id) UI.ptDraft = null;
      complete(p);
    }
  });

  /* le brouillon suit la saisie : un rafraîchissement (synchro, nouveau jour) ne l'efface pas */
  const keep = ev => { const k = ev.target.dataset?.pt; if (k && UI.ptDraft) UI.ptDraft[k] = ev.target.value; };
  document.addEventListener('input', keep);
  document.addEventListener('change', keep);
})();
