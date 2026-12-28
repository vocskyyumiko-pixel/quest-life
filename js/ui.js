'use strict';
/* =========================================================
   INTERFACE
   ========================================================= */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const UI = { tab: 'quetes', cal: dayKey().slice(0, 7), calSel: null, edit: null, setup: null, lastDay: dayKey(), skill: 0, chQuery: '', chStat: '' };
const TABS = [
  ['quetes', 'Quêtes', 'scroll'], ['chasseur', 'Chasseur', 'sword'], ['defis', 'Défis', 'flame'], ['calendrier', 'Calendrier', 'clock'], ['stats', 'Stats', 'sword'], 
  ['progression', 'Progression', 'star'], ['succes', 'Succès', 'trophy'], ['boutique', 'Boutique', 'coin'], ['historique', 'Journal', 'book'], ['missions', 'Missions', 'check'], ['reglages', 'Options', 'shield']
];
const bar = (v, max, cls, label) => `<div class="bar ${cls}"><div class="fill" style="width:${Math.max(0, Math.min(100, v / max * 100))}%"></div><span>${label}</span></div>`;
const stars = d => '★'.repeat(d) + '☆'.repeat(3 - d);

/* ---------- toasts / modales / texte flottant ---------- */
function toast(text, cls = '') {
  const e = document.createElement('div'); e.className = 'toast ' + cls; e.textContent = text;
  $('#toasts').appendChild(e); setTimeout(() => e.remove(), 3800);
}
function floatText(text, color) {
  const e = document.createElement('div'); e.className = 'floater'; e.textContent = text; e.style.color = color || '#ffcd75';
  e.style.left = (38 + Math.random() * 24) + '%'; $('#floaters').appendChild(e); setTimeout(() => e.remove(), 1500);
}
const modalQueue = []; let modalOpen = false;
function showModal(html, lock) { modalQueue.push({ html, lock }); if (!modalOpen) nextModal(); }
function nextModal() {
  const m = modalQueue.shift();
  if (!m) { modalOpen = false; $('#modal').classList.remove('show'); return; }
  modalOpen = true; $('#mbox').innerHTML = m.html; $('#modal').classList.add('show');
  if (m.after) m.after();
}
function closeModal() { modalOpen = false; nextModal(); }

function processEvents() {
  if (Events.some(e => ['gain', 'perfect', 'challenge', 'level'].includes(e.k))) window.Viewer?.cheer();
  while (Events.length) {
    const e = Events.shift();
    if (e.k === 'gain') { floatText(`+${e.xp} XP${e.crit ? ' CRIT!' : ''}`, e.crit ? '#ff6b6b' : '#ffcd75'); setTimeout(() => floatText(`+${e.gold} or`, '#ffd23f'), 220); e.crit ? Sfx.crit() : Sfx.done(); if (e.crit) toast('COUP CRITIQUE ! XP doublée', 'gold'); }
    else if (e.k === 'saveError') toast('ÉCHEC de la sauvegarde : exporte ta progression (Options)', 'bad');
    else if (e.k === 'undo') Sfx.undo();
    else if (e.k === 'click') Sfx.click();
    else if (e.k === 'buy') Sfx.buy();
    else if (e.k === 'perfect') { Sfx.perfect(); toast(`Journée parfaite ! Coffre : +${e.gold} or`, 'gold'); }
    else if (e.k === 'ach') { Sfx.ach(); toast(`Succès : ${e.a.name}`, 'ach'); }
    else if (e.k === 'challenge') { Sfx.perfect(); toast(`Défi réussi ! +${e.xp} XP +${e.gold} or`, 'gold'); }
    else if (e.k === 'level') {
      Sfx.level();
      showModal(`<div class="m-icon">${icon('trophy', 64)}</div><h1 class="glow">NIVEAU ${e.to}</h1>
        <p>Nouveau titre : <b>${titleOf(e.to)}</b> · Rang : <b>${TIERS[tierOf(e.to)].name}</b></p>
        ${e.skills.map(s => `<div class="m-skill">${icon(s.icon, 32)}<div><b>Compétence débloquée : ${esc(s.name)}</b><br>${esc(s.desc)}</div></div>`).join('')}
        <p class="dim">PV restaurés au maximum</p><button class="btn" data-act="closeModal">CONTINUER</button>`);
    }
    else if (e.k === 'ko') {
      Sfx.ko();
      showModal(`<div class="m-icon">${icon('heart', 64)}</div><h1 class="red">K.O. !</h1>
        <p>Tes PV sont tombés à zéro après des journées manquées.</p>
        <p>${e.lost ? 'Tu perds <b>1 niveau</b>' : 'Tu te relèves, au niveau 1'} et récupères la moitié de tes PV.</p>
        <button class="btn red" data-act="closeModal">JE ME RELÈVE</button>`);
    }
  }
}

/* ---------- barre d'onglets / HUD ---------- */
function renderTabs() {
  $('#tabs').innerHTML = TABS.map(([id, n, ic]) => `<button class="tab ${UI.tab === id ? 'on' : ''}" data-act="tab" data-id="${id}">${icon(ic, 18)}<span>${n}</span></button>`).join('');
}
function renderScene() {
  $('#scene').innerHTML = sceneSVG(sceneOf(S.level)) + '<div class="stage"></div>';
  $('#scene-label').textContent = `${SCENES[sceneOf(S.level)].name} · ${TIERS[tierOf(S.level)].name}`;
  mountHero($('#scene .stage'));
}
/* place le personnage (3D, sinon silhouette) dans un emplacement de l'écran */
function mountHero(box) {
  if (!box) return;
  const look = skinLook();
  box.innerHTML = '';
  if (!window.Viewer) return;
  box.appendChild(Viewer.el);
  Viewer.show(look || {})
    .then(ok => { if (!ok && !box.querySelector('.no-model')) box.insertAdjacentHTML('beforeend', '<p class="no-model">Aucun personnage.<br>Place ton modèle dans Documents\\QuestLife\\modeles.</p>'); });
}
function renderHud() {
  const need = xpToNext(S.level), L = S.level;
  document.body.dataset.accent = S.settings.accent;
  $('#hud').innerHTML = `
    <div class="panel hud-main">
      <div class="who"><div class="lvl-badge"><small>NIV.</small>${L}</div><div><div class="name">${esc(S.player.name)}</div><div class="dim">${esc(S.player.title || titleOf(L))}</div></div>
        <div class="chip streak" title="Série de journées validées">${icon('flame', 20)} <b>${liveStreak()}</b></div></div>
      ${bar(S.hp, maxHp(), 'hp', `PV ${S.hp}/${maxHp()}`)}
      ${bar(S.xp, need, 'xp', `XP ${S.xp}/${need}`)}
      <div class="row2"><div class="chip gold">${icon('coin', 18)} <b>${S.gold}</b></div>
        <div class="chip" title="Bonus d'XP actuel">${icon('sun', 18)} <b>+${Math.round((xpMult() - 1) * 100)}%</b> XP</div>
        ${S.freezes ? `<div class="chip" title="Gels de série">${icon('shield', 18)} <b>${S.freezes}</b></div>` : ''}
        <div class="chip saved">${lastSaved ? '✓ Sauvegardé ' + pad(lastSaved.getHours()) + ':' + pad(lastSaved.getMinutes()) : 'Non sauvegardé'}</div></div>
    </div>
    <div class="panel hud-stats">${Object.entries(STATS).map(([k, v]) => `
      <div class="mini-stat">${icon(v.icon, 20)}<span class="sn">${v.n}</span><span class="sv" style="color:${v.c}">${statLevel(statTotal(k))}</span></div>`).join('')}</div>`;
}

/* ---------- onglet QUÊTES ---------- */
function renderQuetes() {
  const rec = todayRec(), st = dayStats(rec), thr = S.settings.dayThreshold;
  const ok = st.n > 0 && st.pct >= thr, wk = weekStart(today()), w = curWeek();
  const live = weekRate(wk), need = weekNeed();
  const missions = S.missions.filter(m => rec.due.includes(m.id));
  return `
  <div class="panel day-panel ${ok ? 'ok' : ''}">
    <div class="ph"><h2>${icon('sun', 22)} AUJOURD'HUI · ${fmtDate(today())}</h2>
      <span class="tag ${ok ? 'good' : ''}">${st.n ? (ok ? 'JOURNÉE VALIDÉE' : `Objectif : ${thr} %`) : 'JOUR DE REPOS'}</span></div>
    ${st.n ? `<div class="bar day"><div class="fill ${st.pct === 100 ? 'perfect' : ok ? 'ok' : ''}" style="width:${st.pct}%"></div><i class="mark" style="left:${thr}%"></i><span>${st.d}/${st.n} missions · ${st.pct} %</span></div>` : '<p class="dim">Aucune mission prévue aujourd\'hui.</p>'}
  </div>
  <div class="missions">${missions.map(m => {
    const d = rec.done[m.id];
    return `<div class="mission ${d ? 'done' : ''}" data-act="toggle" data-id="${esc(m.id)}">
      <div class="m-ic">${icon(m.icon, 36)}</div>
      <div class="m-tx"><b>${esc(missionText(m))}</b><small style="color:${STATS[m.stat].c}">+1 ${STATS[m.stat].n}${d && d.crit ? ' · COUP CRITIQUE' : ''}</small></div>
      <div class="m-rw"><span>+${d ? d.xp : missionXp(m)} XP</span><span class="g">+${d ? d.gold : missionGold(m)} or</span></div>
      <div class="chk">${d ? icon('check', 24) : ''}</div></div>`;
  }).join('') || '<div class="panel dim">Aucune mission aujourd\'hui. Ajoute-en dans l\'onglet Missions.</div>'}</div>
  <div class="panel week-panel">
    <div class="ph"><h2>${icon('flame', 22)} DÉFIS DE LA SEMAINE</h2><button class="btn sm ghost" data-act="tab" data-id="defis">CHOISIR MOI-MÊME</button></div>
    ${renderWeekly(w)}
    <div class="unlock-line"><span>Pour débloquer les défis de la semaine prochaine : <b>${need} %</b> des missions validées cette semaine</span>
      ${bar(live, 100, live >= need ? 'ok' : 'warn', `Cette semaine : ${live} %`)}</div>
  </div>`;
}
function renderWeekly(w) {
  const picks = w.picks.map((p, i) => `<div class="pick ${p.done ? 'done' : ''}">${icon(p.done ? 'check' : STATS[p.stat].icon, 26)}
    <div class="pt"><b>${esc(p.text)}</b><small>${STATS[p.stat].n} · ${CH_LABEL[p.d]}${p.done ? ` · +${p.reward.xp} XP` : ''}</small>${p.n > 1 ? bar(p.progress, p.n, 'xp', `${p.progress}/${p.n}`) : ''}</div>
    ${p.done ? '' : `<button class="btn sm" data-act="chPlus" data-i="${i}">${p.n > 1 ? '+1' : 'RÉUSSI'}</button>${p.progress ? `<button class="btn sm ghost" data-act="chMinus" data-i="${i}">−1</button>` : ''}<button class="btn sm ghost" data-act="chRemove" data-i="${i}" title="Retirer">✕</button>`}</div>`).join('');
  if (w.status === 'locked') return picks + `<div class="locked">${icon('lock', 44)}<div><b>Tirage verrouillé</b><p>La semaine dernière : ${w.lockedRate} % (il fallait ${w.need} %). Tiens ton seuil cette semaine.</p></div></div>`;
  const free = w.picks.length < S.settings.perWeek;
  const draw = w.choices.filter(id => !w.picks.some(p => p.id === id)).map(getChallenge).filter(Boolean);
  return picks + (free ? `<p class="dim">Tirage au sort : accepte encore ${S.settings.perWeek - w.picks.length} défi(s)${w.welcome ? ' (bienvenue !)' : ''}.</p>
    <div class="choices">${draw.map(c => { const r = CH_REWARD[c.d]; return `<div class="choice"><div class="cs" style="color:${STATS[c.stat].c}">${icon(STATS[c.stat].icon, 20)} ${STATS[c.stat].n}</div>
      <b>${esc(c.text)}</b><div class="diff">${stars(c.d)}${c.n > 1 ? ` · ${c.n} fois` : ''}</div><div class="rw">+${r.xp} XP · +${r.gold} or</div><button class="btn sm" data-act="chChoose" data-id="${c.id}">ACCEPTER</button></div>`; }).join('')}</div>
    <button class="btn ghost sm" data-act="chReroll" ${w.rerolls > 0 ? '' : 'disabled'}>Relancer le tirage (${w.rerolls})</button>` : '');
}

/* ---------- onglet DÉFIS : bibliothèque et programmation ---------- */
function challengeRows() {
  const q = UI.chQuery.toLowerCase(), planned = S.planned[nextWeekKey()] || [], now = curWeek().picks;
  return allChallenges().filter(c => (!UI.chStat || c.stat === UI.chStat) && c.text.toLowerCase().includes(q)).map(c => `
    <div class="line">${icon(STATS[c.stat].icon, 22)}<span>${esc(c.text)}<br><small>${CH_LABEL[c.d]}${c.n > 1 ? ` · ${c.n} fois` : ''}${typeof c.id === 'string' ? ' · à toi' : ''}</small></span>
      <button class="btn sm ${now.some(p => p.id === c.id) ? '' : 'ghost'}" data-act="chNow" data-id="${c.id}" ${canAddNow() ? '' : 'disabled'}>${now.some(p => p.id === c.id) ? '✓ ' : ''}CETTE SEM.</button>
      <button class="btn sm ${planned.includes(c.id) ? '' : 'ghost'}" data-act="chNext" data-id="${c.id}">${planned.includes(c.id) ? '✓ ' : ''}PROCHAINE</button>
      ${typeof c.id === 'string' ? `<button class="btn sm red" data-act="chDel" data-id="${c.id}">✕</button>` : ''}</div>`).join('') || '<p class="dim">Aucun défi trouvé.</p>';
}
function renderDefis() {
  const planned = (S.planned[nextWeekKey()] || []).map(getChallenge).filter(Boolean);
  return `<div class="panel"><h2>${icon('clock', 22)} PROGRAMMÉ POUR LA SEMAINE PROCHAINE (${planned.length})</h2>
    ${planned.map(c => `<div class="line">${icon(STATS[c.stat].icon, 20)}<span>${esc(c.text)}</span><button class="btn sm ghost" data-act="chNext" data-id="${c.id}">RETIRER</button></div>`).join('') || '<p class="dim">Rien de programmé : utilise le bouton « Prochaine » ci-dessous.</p>'}
    ${S.settings.manualFree ? '' : '<p class="dim">Ils s\'activeront si tu atteins le seuil cette semaine, sinon ils sont reportés.</p>'}</div>
  <div class="panel form"><h2>${icon('star', 22)} CRÉER MON DÉFI</h2><input id="nc-text" type="text" maxlength="90" placeholder="Ex : Courir avec mon frère">
    <div class="frow"><label>Attribut<select id="nc-stat">${Object.entries(STATS).map(([k, v]) => `<option value="${k}">${v.n}</option>`).join('')}</select></label>
      <label>Difficulté<select id="nc-d">${[1, 2, 3].map(d => `<option value="${d}">${CH_LABEL[d]}</option>`).join('')}</select></label>
      <label>Nombre de fois<input id="nc-n" type="number" min="1" max="30" value="1"></label></div>
    <div class="btns"><button class="btn" data-act="chCreate">AJOUTER À LA BIBLIOTHÈQUE</button></div></div>
  <div class="panel"><h2>${icon('scroll', 22)} BIBLIOTHÈQUE (${allChallenges().length})</h2>
    <div class="frow"><input id="ch-q" type="text" placeholder="Rechercher…" value="${esc(UI.chQuery)}"><select id="ch-stat"><option value="">Tous les attributs</option>${Object.entries(STATS).map(([k, v]) => `<option value="${k}" ${UI.chStat === k ? 'selected' : ''}>${v.n}</option>`).join('')}</select></div>
    <div class="log" id="ch-list">${challengeRows()}</div></div>`;
}

/* ---------- onglet CALENDRIER ---------- */
function dayInfo(k) {
  const rec = S.days[k];
  if (k > today()) return { cls: 'future' };
  if (!rec) return { cls: 'none' };
  const st = dayStats(rec); if (!st.n) return { cls: 'rest', rec };
  const pct = rec.closed ? rec.pct : st.pct;
  const cls = pct === 100 ? 'perfect' : pct >= S.settings.dayThreshold ? 'good' : pct >= 50 ? 'mid' : pct > 0 ? 'low' : 'zero';
  return { cls, pct, rec };
}
function renderCalendrier() {
  const [y, m] = UI.cal.split('-').map(Number), first = new Date(y, m - 1, 1), nd = new Date(y, m, 0).getDate();
  const off = (first.getDay() + 6) % 7, rows = Math.ceil((off + nd) / 7);
  let html = `<div class="panel"><div class="ph"><button class="btn sm" data-act="calPrev">◀</button><h2>${MONTHS[m - 1].toUpperCase()} ${y}</h2><button class="btn sm" data-act="calNext">▶</button></div>
    <div class="cal"><div class="ch">${WDAYS.map(d => `<b>${d}</b>`).join('')}<b class="wk">Sem.</b></div>`;
  for (let r = 0; r < rows; r++) {
    const mon = addDays(`${y}-${pad(m)}-01`, r * 7 - off); html += '<div class="cr">';
    for (let i = 0; i < 7; i++) {
      const k = addDays(mon, i), inMonth = k.slice(0, 7) === UI.cal, di = dayInfo(k);
      html += `<div class="cd ${di.cls} ${inMonth ? '' : 'out'} ${k === today() ? 'today' : ''} ${UI.calSel === k ? 'sel' : ''}" data-act="calSel" data-k="${k}">
        <i>${parseKey(k).getDate()}</i>${di.pct != null ? `<em>${di.pct}%</em>` : ''}${di.cls === 'perfect' ? `<s>${icon('star', 14)}</s>` : ''}${di.rec && di.rec.saved ? `<s>${icon('shield', 14)}</s>` : ''}</div>`;
    }
    const wk = S.weeks[mon], rate = wk && wk.rate != null ? wk.rate : (mon === weekStart(today()) ? weekRate(mon) : null);
    const wi = !wk ? null : wk.status === 'locked' ? 'lock' : wk.picks.length && wk.picks.every(p => p.done) ? 'trophy' : 'flame';
    html += `<div class="cd wkc ${rate != null && rate >= weekNeed() ? 'good' : ''}">${rate != null ? `<em>${rate}%</em>` : '<em>—</em>'}${wi ? icon(wi, 14) : ''}</div></div>`;
  }
  html += `</div><div class="legend"><span class="cd perfect">100 %</span><span class="cd good">≥ ${S.settings.dayThreshold} %</span><span class="cd mid">≥ 50 %</span><span class="cd low">&lt; 50 %</span><span class="cd zero">0 %</span><span class="cd rest">repos</span></div></div>`;
  if (UI.calSel) html += renderDayDetail(UI.calSel);
  return html;
}
function renderDayDetail(k) {
  const rec = S.days[k];
  if (!rec) return `<div class="panel"><h2>${fmtDate(k)}</h2><p class="dim">Aucune donnée pour ce jour.</p></div>`;
  const st = dayStats(rec);
  return `<div class="panel"><div class="ph"><h2>${fmtDate(k)}</h2><span class="tag">${st.pct != null ? st.pct + ' %' : 'repos'}</span></div>
    ${rec.due.map(id => { const m = S.missions.find(x => x.id === id), d = rec.done[id];
      return `<div class="line">${icon(d ? 'check' : 'lock', 20)}<span class="${d ? '' : 'dim'}">${m ? esc(missionText(m)) : esc(id)}</span><span class="g">${d ? `+${d.xp} XP · +${d.gold} or${d.crit ? ' (crit)' : ''}` : 'non fait'}</span></div>`; }).join('') || '<p class="dim">Jour de repos.</p>'}
    <div class="sum">XP gagnée : <b>${rec.xp || 0}</b> · Or : <b>${rec.gold || 0}</b>${rec.bonus ? ` · Coffre : <b>+${rec.bonus.gold}</b>` : ''}${rec.hpLost ? ` · PV perdus : <b class="red">−${rec.hpLost}</b>` : ''}${rec.saved ? ` · Série sauvée (${rec.saved})` : ''}${rec.absent ? ' · absent' : ''}</div></div>`;
}

/* ---------- onglet STATS ---------- */
function renderStats() {
  const T = S.totals;
  return `<div class="grid2"><div class="panel"><h2>${icon('sword', 22)} ATTRIBUTS</h2><canvas id="radar" width="300" height="270"></canvas></div>
    <div class="panel"><h2>NIVEAUX D'ATTRIBUTS</h2>${Object.entries(STATS).map(([k, v]) => {
      const pts = statTotal(k), L = statLevel(pts), nextAt = 2 * L * L;
      return `<div class="stat-line">${icon(v.icon, 28)}<div class="sl"><div><b style="color:${v.c}">${v.n}</b> · niv. ${L} · ${statTitle(k, pts)}</div>
        ${bar(pts - 2 * (L - 1) * (L - 1), nextAt - 2 * (L - 1) * (L - 1), 'st', `${pts} pts`)}</div></div>`; }).join('')}
    <p class="dim">Chaque mission réussie = +1 point. Un défi hebdo = +3 points.</p></div></div>
  <div class="panel"><h2>30 DERNIERS JOURS</h2><canvas id="bars" width="760" height="150"></canvas></div>
  <div class="tiles">${[['Missions', T.missions, 'check'], ['Jours parfaits', T.perfect, 'star'], ['Record de série', S.best, 'flame'], ['Défis réussis', T.challenges, 'scroll'],
    ['Semaines validées', T.goodWeeks, 'trophy'], ['Coups critiques', T.crits, 'sword'], ['Or gagné', T.goldEarned, 'coin'], ['K.O.', T.ko, 'heart']]
    .map(([n, v, ic]) => `<div class="panel tile">${icon(ic, 28)}<b>${v}</b><span>${n}</span></div>`).join('')}</div>`;
}
function drawRadar() {
  const cv = $('#radar'); if (!cv) return; const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height);
  const keys = Object.keys(STATS), cx = 150, cy = 138, R = 95, lv = keys.map(k => statLevel(statTotal(k))), mx = Math.max(6, Math.max(...lv) + 1);
  const pt = (i, f) => { const a = -Math.PI / 2 + i * 2 * Math.PI / keys.length; return [cx + Math.cos(a) * R * f, cy + Math.sin(a) * R * f]; };
  c.lineWidth = 2; c.strokeStyle = '#3a3f6b';
  for (let r = 1; r <= 4; r++) { c.beginPath(); keys.forEach((_, i) => { const [x, y] = pt(i, r / 4); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath(); c.stroke(); }
  keys.forEach((_, i) => { const [x, y] = pt(i, 1); c.beginPath(); c.moveTo(cx, cy); c.lineTo(x, y); c.stroke(); });
  c.beginPath(); keys.forEach((k, i) => { const [x, y] = pt(i, lv[i] / mx); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath();
  c.fillStyle = 'rgba(255,205,117,.35)'; c.fill(); c.strokeStyle = '#ffcd75'; c.lineWidth = 3; c.stroke();
  c.font = '13px Bahnschrift, sans-serif'; c.textAlign = 'center';
  keys.forEach((k, i) => { const [x, y] = pt(i, 1.2); c.fillStyle = STATS[k].c; c.fillText(STATS[k].n, x, y + 3); const [px, py] = pt(i, lv[i] / mx); c.fillStyle = '#fff'; c.fillRect(px - 3, py - 3, 6, 6); });
}
function drawBars() {
  const cv = $('#bars'); if (!cv) return; const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height);
  const data = lastDays(30), W = 22, gap = 3, H = 110, base = 125;
  const col = p => p == null ? '#2d3160' : p === 100 ? '#ffd23f' : p >= S.settings.dayThreshold ? '#5fd68a' : p >= 50 ? '#f4a340' : '#e0524f';
  data.forEach((d, i) => { const h = d.pct == null ? 3 : Math.max(3, d.pct / 100 * H); c.fillStyle = col(d.pct); c.fillRect(i * (W + gap) + 4, base - h, W, h);
    if (i % 5 === 0) { c.fillStyle = '#94a3d0'; c.font = '11px Bahnschrift, sans-serif'; c.fillText(d.k.slice(8) + '/' + d.k.slice(5, 7), i * (W + gap) + 2, 145); } });
  const ty = base - S.settings.dayThreshold / 100 * H; c.strokeStyle = '#fff'; c.setLineDash([6, 5]); c.lineWidth = 2; c.beginPath(); c.moveTo(0, ty); c.lineTo(cv.width, ty); c.stroke(); c.setLineDash([]);
}

/* ---------- onglet CHASSEUR : passifs, personnage, stats, tenues ---------- */
function effectText(s) {
  const f = rankFactor(s), v = k => Math.round(s[k] * f), out = [];
  if (s.xpPct) out.push(`+${v('xpPct')} % d'XP`); if (s.goldPct) out.push(`+${v('goldPct')} % d'or`);
  if (s.crit) out.push(`+${v('crit')} % de coup critique`); if (s.regen) out.push(`+${v('regen')} PV par jour validé`);
  if (s.dmgReduce) out.push(`−${v('dmgReduce')} % de dégâts`); if (s.reroll) out.push(`+${v('reroll')} relance(s)`);
  if (s.weekRelief) out.push(`seuil hebdo −${v('weekRelief')} points`);
  if (s.combo) out.push(`journée parfaite : +${Math.round(s.combo.xp * f)} XP, +${Math.round(s.combo.gold * f)} or`);
  if (s.shield) out.push('sauve ta série 1 fois par semaine');
  return out.join(' · ');
}
function renderChasseur() {
  const sel = SKILLS[UI.skill] || SKILLS[0], open = sel.lvl <= S.level, r = skillRank(sel), sp = skillPoints(), st = statPoints();
  const side = UI.side || 'skill', can = open && upgradable(sel) && r < MAX_RANK && sp > 0;
  const detail = side === 'look' ? lookPanel() : side === 'stats'
    ? `<h3>Statistiques</h3><p class="dim">Points à placer : <b class="gold-t">${st}</b></p>${Object.entries(STATS).map(([k, v]) => `<div class="line">${icon(v.icon, 22)}<span>${v.n}<br><small>${ALLOC_EFFECTS[k]}</small></span><b class="sval" style="color:${v.c}">${statTotal(k)}</b><button class="btn sm" data-act="addStat" data-k="${k}" ${st > 0 ? '' : 'disabled'}>+</button></div>`).join('')}
       <p class="dim">PV max ${maxHp()} · XP +${Math.round((xpMult() - 1) * 100)} % · Or +${Math.round((goldMult() - 1) * 100)} %</p>`
    : `<div class="sk-head"><span class="sk-ic">${icon(sel.icon, 34)}</span><div><b class="gold-t">Nv ${open ? r : 0}/${upgradable(sel) ? MAX_RANK : 1}</b><h3>${esc(sel.name)}</h3></div></div>
       <p><span class="tag ${open ? 'good' : ''}">${open ? 'Débloqué' : 'Niveau ' + sel.lvl + ' requis'}</span></p><p>${esc(effectText(sel))}</p>`;
  return `<div class="hx">
    <header class="hx-top"><button class="h-back" data-act="tab" data-id="quetes">‹</button><b>${esc(S.player.name)}</b>
      <span class="chip">${TIERS[tierOf(S.level)].name}</span><span class="chip">Niveau <b>${S.level}</b></span><span class="chip">${icon('coin', 16)} <b>${S.gold}</b></span></header>
    <aside class="hx-left"><h4>Passifs <small>· ${sp} point(s)</small></h4>
      <div class="nodes">${SKILLS.map((s, i) => `<button class="node ${s.lvl <= S.level ? 'on' : 'off'} ${UI.skill === i ? 'sel' : ''}" data-act="skillSel" data-i="${i}" title="${esc(s.name)}">
        <span>${icon(s.lvl <= S.level ? s.icon : 'lock', 30)}</span><small>${s.lvl <= S.level ? 'Nv ' + skillRank(s) : 'Niv. ' + s.lvl}</small></button>`).join('')}</div>
      ${skinsPanel()}</aside>
    <div class="hx-center">${skinTitle()}<div class="stage" id="showcase"></div>
      <div class="stage-btns">${heroButtons()}</div></div>
    <aside class="hx-right"><h4>${side === 'look' ? 'Personnalisation' : side === 'stats' ? 'Détails du chasseur' : 'Détails du passif'}</h4><div class="hx-detail">${detail}</div>
      <div class="h-tabs">${[['skill', 'Passif'], ['stats', 'Stats'], ['look', 'Apparence']].map(([k, n]) => `<button class="${side === k ? 'sel' : ''}" data-act="side" data-k="${k}">${n}</button>`).join('')}</div>
      ${side === 'skill' ? `<button class="btn gold" data-act="upgrade" ${can ? '' : 'disabled'}>${!upgradable(sel) || r >= MAX_RANK ? 'Au maximum' : 'Améliorer'}</button>` : ''}</aside>
  </div>`;
}

/* un héros du jeu peut être remplacé par une image ou un modèle du joueur : il garde son niveau, son prix et son bonus */
function heroButtons() {
  const s = currentSkin(), mine = s?.mine || s?.slot === 0;
  return `<button class="btn ghost" data-act="vrmImport">${s?.mine ? 'Changer l’image' : slotOf(s) ? 'Remplacer par mon image' : 'Mon image'}</button><button class="btn ghost" data-act="fbxImport">Modèle 3D (dossier)</button>${mine ? '<button class="btn ghost" data-act="vrmRemove">Retirer</button>' : ''}`;
}
const LOOK_CHOICES = {
  hair: ['Cheveux', ['#2a2c3a', '#6b3f23', '#d9b25a', '#e8e8f2', '#c0392b', '#3f6fe0', '#8b5cf6']],
  eyes: ['Yeux', ['#4a78d0', '#7a4a28', '#3a9a5c', '#8a8f99', '#8b5cf6', '#e0b030', '#d8334a']],
  skin: ['Peau', ['#ffffff', '#f3d9c4', '#d9ab86', '#b0805c', '#805638']]
};
const lookPanel = () => {
  const s = currentSkin(), mine = S.looks?.[s?.hero] || {};
  const name = s?.mine || s?.slot === 0 ? `<label class="f">Son nom<input type="text" data-set="heroName" maxlength="24" value="${esc(s.name)}"></label>` : `<h3>${esc(s?.name || 'Apparence')}</h3>`;
  if (s?.image) return `${name}<p class="dim">Cette image reste sur cet appareil. « Retirer » remet le personnage d’avant.</p>`;
  return `${name}${Object.entries(LOOK_CHOICES).map(([k, [n, list]]) => `<p>${n}</p><div class="swatches">
  <button class="sw none ${mine[k] ? '' : 'sel'}" data-act="look" data-k="${k}" data-v="" title="D’origine">×</button>
  ${list.map(c => `<button class="sw ${mine[k] === c ? 'sel' : ''}" style="background:${c}" data-act="look" data-k="${k}" data-v="${c}"></button>`).join('')}</div>`).join('')}
  <p class="dim">Ces couleurs sont propres à chaque personnage. × remet la couleur d’origine.</p>`;
};

/* ---------- onglet PROGRESSION : tout ce qui est à débloquer, visible à l'avance ---------- */
const CLASSES = { force: 'Guerrier', endurance: 'Éclaireur', foi: 'Gardien', discipline: 'Assassin', savoir: 'Mage' };
const bestStat = () => Object.keys(STATS).reduce((a, k) => (statTotal(k) > statTotal(a) ? k : a));
function renderProgression() {
  const row = (lvl, txt, extra = '') => `<div class="line ${lvl <= S.level ? '' : 'locked'}">${icon(lvl <= S.level ? 'check' : 'lock', 18)}<span><b>Niv. ${lvl}</b> · ${txt}</span>${extra}</div>`;
  const panel = (title, html) => `<div class="panel"><h2>${title}</h2>${html}</div>`;
  return panel('TON PROFIL', `<p>Titre : <b class="gold-t">${titleOf(S.level)}</b> · Classe : <b class="gold-t">${CLASSES[bestStat()]}</b> (ta meilleure stat : ${STATS[bestStat()].n}) · ${TIERS[tierOf(S.level)].name}</p>`)
    + panel('RANGS ET TITRES', TIERS.map(t => row(t.lvl, t.name)).join('') + '<h4>Titres</h4>' + TITLES.map(([l, n]) => row(l, n)).join(''))
    + panel('CLASSES', Object.entries(CLASSES).map(([k, n]) => `<div class="line">${icon(STATS[k].icon, 20)}<span><b>${n}</b><br><small>${STATS[k].n} en tête · ${ALLOC_EFFECTS[k]} · actuellement ${statTotal(k)}</small></span></div>`).join(''))
    + panel('PASSIFS', SKILLS.map(s => row(s.lvl, `${esc(s.name)}<br><small>${esc(s.desc)}</small>`)).join(''))
    + panel('AURAS', SHOP.filter(i => i.type === 'aura').map(a => row(a.lvl, `${esc(a.name)}<br><small>${a.price} or</small>`, `<span class="sw" style="background:${a.color}"></span>`)).join(''));
}

/* ---------- onglet SUCCÈS ---------- */
function renderSucces() {
  const n = Object.keys(S.achievements).length;
  return `<div class="panel"><div class="ph"><h2>${icon('trophy', 22)} SUCCÈS</h2><span class="tag good">${n}/${ACHIEVEMENTS.length}</span></div>${bar(n, ACHIEVEMENTS.length, 'xp', `${n} débloqués`)}</div>
  <div class="achs">${ACHIEVEMENTS.map(a => { const d = S.achievements[a.id]; return `<div class="panel ach ${d ? 'on' : 'off'}">${icon(d ? a.icon : 'lock', 36)}<div><b>${esc(a.name)}</b><p>${esc(a.desc)}</p><small>${d ? 'Obtenu le ' + fmtDate(d) : '+25 or'}</small></div></div>`; }).join('')}</div>`;
}

/* ---------- onglet BOUTIQUE ---------- */
function renderBoutique() {
  const groups = [['aura', 'AURAS'], ['item', 'OBJETS']];
  return `<div class="panel"><h2>${icon('coin', 22)} BOUTIQUE · <span class="gold-t">${S.gold} or</span></h2><p class="dim">Les missions, défis et journées parfaites rapportent de l'or. Les auras colorent le halo autour de ton personnage.</p></div>
  ${groups.map(([t, label]) => `<div class="panel"><h2>${label}</h2><div class="shop">${SHOP.filter(i => i.type === t).map(it => {
    const own = S.inventory.owned.includes(it.id), eq = S.inventory.equipped[it.type] === it.id;
    const prev = it.color ? `<span class="sw" style="background:${it.color}"></span>` : icon(it.id === 'potion' ? 'potion' : 'shield', 28);
    return `<div class="item ${own ? 'own' : ''}">${prev}<b>${esc(it.name)}</b>${own && !it.repeat
      ? `<button class="btn sm ${eq ? '' : 'ghost'}" data-act="equip" data-id="${it.id}">${eq ? 'ÉQUIPÉ' : 'ÉQUIPER'}</button>`
      : `<button class="btn sm ${S.gold >= it.price ? '' : 'dis'}" data-act="buy" data-id="${it.id}">${icon('coin', 14)} ${it.price}</button>`}${!own && it.lvl > S.level ? `<small class="dim">Niveau ${it.lvl} requis</small>` : ''}</div>`; }).join('')}</div></div>`).join('')}`;
}

/* ---------- onglet HISTORIQUE ---------- */
function renderHistorique() {
  const weeks = Object.keys(S.weeks).sort().reverse().slice(0, 12);
  const ic = { level: 'trophy', perfect: 'star', ko: 'heart', week: 'scroll', challenge: 'trophy', ach: 'star', shop: 'coin', save: 'shield' };
  return `<div class="panel"><h2>${icon('scroll', 22)} SEMAINES</h2><table class="tbl"><tr><th>Semaine</th><th>Missions</th><th>Défis réussis</th></tr>
    ${weeks.map(wk => { const w = S.weeks[wk], r = w.rate != null ? w.rate : (wk === weekStart(today()) ? weekRate(wk) : null);
      return `<tr><td>${fmtDate(wk)}</td><td class="${r != null && r >= weekNeed() ? 'g' : ''}">${r != null ? r + ' %' : '—'}</td><td>${w.picks.filter(p => p.done).length}/${w.picks.length}${w.status === 'locked' ? ' · verrouillé' : ''}</td></tr>`; }).join('')}</table></div>
  <div class="panel"><h2>${icon('book', 22)} JOURNAL D'AVENTURE</h2><div class="log">${S.log.slice(0, 120).map(e =>
    `<div class="line">${icon(ic[e.type] || 'check', 20)}<span>${esc(e.text)}</span><small>${fmtDate(e.d)}</small></div>`).join('') || '<p class="dim">Rien pour l\'instant. Valide ta première mission !</p>'}</div></div>`;
}

/* ---------- onglet MISSIONS (éditeur) ---------- */
function renderMissions() {
  const e = UI.edit;
  const list = `<div class="panel"><div class="ph"><h2>${icon('check', 22)} MES MISSIONS QUOTIDIENNES</h2><button class="btn sm" data-act="mNew">+ NOUVELLE</button></div>
    ${S.missions.map(m => `<div class="line mrow">${icon(m.icon, 28)}<span><b>${esc(missionText(m))}</b><br><small class="dim">${STATS[m.stat].n} · ${m.xp} XP de base · ${m.days && m.days.length ? m.days.map(d => WDAYS[d]).join(' ') : 'tous les jours'}${m.base != null && m.base !== '' ? ' · difficulté croissante' : ''}</small></span>
      <button class="btn sm ghost" data-act="mEdit" data-id="${esc(m.id)}">ÉDITER</button><button class="btn sm red" data-act="mDel" data-id="${esc(m.id)}">✕</button></div>`).join('')}</div>`;
  if (!e) return list;
  const num = v => (v === undefined || v === null ? '' : v);
  return list + `<div class="panel form"><h2>${e.isNew ? 'NOUVELLE MISSION' : 'MODIFIER LA MISSION'}</h2>
    <label>Nom <small>(utilise {n} pour une valeur qui augmente avec le niveau)</small><input id="f-name" type="text" maxlength="60" value="${esc(e.name)}"></label>
    <label>Icône</label><div class="icons">${ICON_NAMES.map(n => `<button class="ib ${e.icon === n ? 'sel' : ''}" data-act="mIcon" data-n="${n}">${icon(n, 28)}</button>`).join('')}</div>
    <div class="frow"><label>Attribut<select id="f-stat">${Object.entries(STATS).map(([k, v]) => `<option value="${k}" ${e.stat === k ? 'selected' : ''}>${v.n}</option>`).join('')}</select></label>
      <label>XP de base<input id="f-xp" type="number" min="5" max="100" value="${e.xp}"></label></div>
    <label>Jours actifs <small>(aucun coché = tous les jours)</small></label><div class="days">${WDAYS.map((d, i) => `<label class="dchk"><input type="checkbox" data-day="${i}" ${e.days && e.days.includes(i) ? 'checked' : ''}> ${d}</label>`).join('')}</div>
    <label>Difficulté croissante <small>(optionnel : valeur de départ, +pas tous les X niveaux, maximum)</small></label>
    <div class="frow"><input id="f-base" type="number" step="0.5" placeholder="départ" value="${num(e.base)}"><input id="f-step" type="number" step="0.5" placeholder="+pas" value="${num(e.step)}"><input id="f-every" type="number" min="1" placeholder="tous les X niv." value="${num(e.every)}"><input id="f-max" type="number" step="0.5" placeholder="max" value="${num(e.max)}"></div>
    <div class="btns"><button class="btn" data-act="mSave">ENREGISTRER</button><button class="btn ghost" data-act="mCancel">ANNULER</button></div></div>`;
}

/* ---------- mes appareils ---------- */
const linkForm = id => `<div class="btns"><input id="${id}" type="text" maxlength="120" placeholder="PARTIE-XXXX-XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="btn" data-act="linkJoin" data-box="${id}">REPRENDRE</button></div>`;
function renderCompte() {
  if (!Cloud.able) return '';
  const head = `<div class="panel form"><h2>${icon('star', 22)} MES APPAREILS <small>· PC et téléphone</small></h2>`;
  if (!Cloud.linked()) return head + `<p>Joue la même partie sur ton PC et ton téléphone, même quand l'autre est éteint.</p>
    <div class="btns"><button class="btn gold" data-act="linkCreate">CRÉER MON CODE</button></div><p>Ou reprends ici la partie d'un autre appareil :</p>${linkForm('link-code')}
    <p class="dim">Ta partie est gardée chiffrée sur des relais publics (Nostr). Sans ton code, personne ne peut la lire.</p></div>`;
  const code = Cloud.code(), link = SITE && `${SITE}#partie=${code}`;
  return head + `<p><b>${esc(Cloud.status())}</b> <span class="dim">· ${Cloud.others() ? `${Cloud.others()} autre(s) appareil(s) relié(s)` : 'aucun autre appareil relié pour l’instant'}</span></p>
    <details><summary>Relier un autre appareil</summary>${link ? `<div class="phone-link"><div>${qrSVG(link)}</div><p>Scanne ce code avec ton téléphone, ou recopie le code ci-dessous dans « J'ai déjà une partie ».</p></div>` : '<p>Sur l’autre appareil, choisis « J’ai déjà une partie » et écris ce code :</p>'}
      <div class="race-code">${esc(code)}</div><div class="btns"><button class="btn" data-act="linkCopy">COPIER</button></div><p class="dim">Ce code ouvre ta partie : garde-le pour toi. Pour tes frères, utilise le code de l'onglet Course.</p></details>
    <div class="btns"><button class="btn" data-act="syncNow">SYNCHRONISER</button><button class="btn ghost" data-act="linkLeave">DÉLIER CET APPAREIL</button></div></div>`;
}

/* ---------- onglet RÉGLAGES ---------- */
function renderReglages() {
  // avec la version en ligne, le téléphone n'a plus besoin du PC : ce lien passe avant celui du Wi-Fi
  return (SITE ? renderCompte() + reminderPanel() + phonePanel() : phonePanel() + reminderPanel() + renderCompte()) + `<div class="panel"><h2>${icon('shield', 22)} RÈGLES DU JEU</h2>
    <label class="set">Une journée est <b>validée</b> si au moins <input type="number" data-set="dayThreshold" min="10" max="100" step="5" value="${S.settings.dayThreshold}"> % des missions sont faites</label>
    <label class="set">Le défi de la semaine suivante se <b>débloque</b> si <input type="number" data-set="weekThreshold" min="10" max="100" step="5" value="${S.settings.weekThreshold}"> % des missions de la semaine sont faites</label>
    <label class="set"><input type="checkbox" data-set="sound" ${S.settings.sound ? 'checked' : ''}> Effets sonores</label>
    <label class="set">Défis proposés par le tirage chaque semaine : <input type="number" data-set="perWeek" min="1" max="7" value="${S.settings.perWeek}"></label>
    <label class="set"><input type="checkbox" data-set="manualFree" ${S.settings.manualFree ? 'checked' : ''}> Mes défis choisis à la main ne sont jamais verrouillés</label>
    <label class="set"><input type="checkbox" data-set="penalties" ${S.settings.penalties ? 'checked' : ''}> Perdre des PV quand je rate un jour</label>
    <p class="dim">Les missions se remettent à zéro chaque jour à minuit.</p></div>
  <div class="panel form"><h2>${icon('sword', 22)} PERSONNALISATION</h2>
    <label>Mon titre <small>(vide = titre selon le niveau)</small><input type="text" data-set="title" maxlength="24" value="${esc(S.player.title || '')}"></label>
    <label>Couleur de l'interface<select data-set="accent">${['azur', 'violet', 'or', 'emeraude', 'cramoisi'].map(a => `<option ${S.settings.accent === a ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
    <div class="btns"><button class="btn" data-act="editHero">CHANGER MON NOM</button></div></div>
  <div class="panel"><h2>${icon('scroll', 22)} SAUVEGARDE</h2><p class="dim">Ta progression est enregistrée automatiquement${window.api ? ' dans Documents\\QuestLife (avec une copie de secours par jour)' : ' dans ce navigateur'}.</p>
    <div class="btns"><button class="btn" data-act="export">EXPORTER</button><button class="btn" data-act="import">IMPORTER</button>${window.api?.openFolder ? '<button class="btn ghost" data-act="openFolder">OUVRIR LE DOSSIER</button>' : ''}</div></div>
  <div class="panel"><h2>${icon('heart', 22)} ZONE DANGER</h2><button class="btn red" data-act="reset">TOUT RÉINITIALISER</button></div>`;
}

/* ---------- rendu global ---------- */
const creditsPanel = () => `<div class="panel"><h2>CRÉDITS</h2><p>Usage personnel, non commercial.</p>
  <p>Ilan et Karo : héros originaux du jeu, sur des corps d'exemple VRoid Studio (pixiv), licence CC0.</p>
  <p>three.js et @pixiv/three-vrm (licence MIT).</p></div>`;
const RENDERERS = { quetes: renderQuetes, defis: renderDefis, calendrier: renderCalendrier, stats: renderStats, chasseur: renderChasseur, succes: renderSucces, boutique: renderBoutique, historique: renderHistorique, missions: renderMissions, progression: renderProgression, reglages: () => renderReglages() + creditsPanel() };
function renderAll() {
  if (!S) return;
  document.body.dataset.tab = UI.tab;
  renderTabs(); renderHud();
  if (UI.tab !== 'chasseur') renderScene();
  const r = $('#right'), sc = r.scrollTop;
  r.innerHTML = RENDERERS[UI.tab]();
  r.scrollTop = sc;
  if (UI.tab === 'chasseur') mountHero($('#showcase'));
  if (UI.tab === 'stats') { drawRadar(); drawBars(); }
  processEvents();
}

/* ---------- création / édition du personnage ---------- */
function openHeroEditor(first) {
  showModal(`<h1 class="glow">${first ? 'ÉVEIL DU CHASSEUR' : 'TON NOM'}</h1>
    <label class="f">Nom<input id="hero-name" type="text" maxlength="14" value="${esc(first && S.player.name === 'Héros' ? '' : S.player.name)}" placeholder="Ton nom de chasseur"></label>
    <button class="btn" data-act="heroOk" data-first="${first ? 1 : 0}">${first ? 'COMMENCER' : 'ENREGISTRER'}</button>${first && Cloud.able && !Cloud.linked() ? '<button class="btn ghost" data-act="haveAccount">J\'AI DÉJÀ UNE PARTIE</button>' : ''}`);
}

/* ---------- actions ---------- */
async function bringIn(importer) {
  const slot = slotOf(currentSkin()), find = () => MODELS.find(m => (slot ? m.key === slot : m.slot === 0));
  try {
    toast('Chargement du personnage…'); await importer(slot); await loadSkins();
    const s = find(); UI.side = 'look';
    if (ownsSkin(s)) { S.skin = s.id; UI.skinPreview = null; save(); } else UI.skinPreview = s.id;
    renderAll(); toast(ownsSkin(s) ? 'Personnage prêt !' : `Personnage prêt : à débloquer au niveau ${s.lvl}`, 'gold');
    if (!s.face && await Viewer.show(skinLook())) { await Viewer.note(slot, { face: Viewer.portrait() }); await loadSkins(); renderAll(); }      // modèle 3D : sa photo pour la liste
  } catch (e) { console.error(e); toast('Import impossible : ' + e.message, 'bad'); }
}
const copyText = (t, ok) => navigator.clipboard.writeText(t).then(() => toast(ok, 'gold'), () => toast('Copie impossible : recopie-le à la main', 'bad'));
/* actions qui passent par Internet : une seule à la fois ; fn renvoie false si le joueur a renoncé */
function linkCall(fn, ok) {
  if (UI.linking) return 'norender';
  UI.linking = true; toast('Connexion…');
  Promise.resolve().then(fn).then(r => { if (r !== false) { Sfx.done(); toast(ok, 'gold'); } }, e => { toast(e.message, 'bad'); Sfx.err(); })
    .finally(() => { UI.linking = false; document.activeElement?.blur(); renderAll(); });
  return 'norender';
}
const chId = v => (v.startsWith('u') ? v : +v);
const ACT = {
  skillSel(d) { UI.skill = +d.i; Sfx.click(); },
  upgrade() { upgradeSkill(SKILLS[UI.skill].name) ? Sfx.level() : Sfx.err(); },
  addStat(d) { addStat(d.k); Sfx.click(); },
  ...skinActions,
  vrmImport() {
    const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/png,image/jpeg,image/webp,image/avif,.vrm';
    f.onchange = () => { if (f.files.length) bringIn(slot => Viewer.importFile(slot, f.files[0])); };
    f.click(); return 'norender';
  },
  fbxImport() {
    const f = document.createElement('input'); f.type = 'file'; f.webkitdirectory = true;
    f.onchange = () => { if (f.files.length) bringIn(slot => Viewer.importFolder(slot, [...f.files])); };
    f.click(); return 'norender';
  },
  vrmRemove() { const slot = slotOf(currentSkin()); if (confirm('Retirer ton personnage importé ?')) Viewer.remove(slot).then(loadSkins).then(renderAll); return 'norender'; },
  side(d) { UI.side = d.k; },
  look(d) { const h = currentSkin()?.hero; if (!h) return; S.looks = { ...S.looks, [h]: { ...S.looks?.[h], [d.k]: d.v } }; save(); Sfx.click(); },
  haveAccount() {
    closeModal();
    showModal(`<h1 class="glow">REPRENDRE MA PARTIE</h1><p>Sur l'autre appareil : Options, « Mes appareils », puis recopie le code.</p>${linkForm('link-first')}
      <div class="btns"><button class="btn ghost" data-act="importFirst">AVEC UN FICHIER</button><button class="btn ghost" data-act="backFirst">RETOUR</button></div>`);
    return 'norender';
  },
  backFirst() { closeModal(); if (!S.setup) openHeroEditor(true); return 'norender'; },
  importFirst() {
    Storage.importData().then(t => { if (!t) return; importJSON(t); S.setup = true; save(); closeModal(); toast('Partie reprise !', 'gold'); renderAll(); }).catch(() => { toast('Fichier invalide', 'bad'); Sfx.err(); });
    return 'norender';
  },
  linkCreate: () => linkCall(() => Cloud.create(), 'Code créé ! Relie maintenant ton autre appareil.'),
  linkJoin(d) {
    const text = $('#' + d.box).value, first = !S.setup;
    return linkCall(async () => { if (!await Cloud.join(text)) return false; if (first) closeModal(); }, 'Partie reprise ! Tes deux appareils sont reliés.');
  },
  linkCopy() { copyText(Cloud.code(), 'Code copié'); return 'norender'; },
  linkLeave() { if (!confirm('Délier cet appareil ? Ta partie reste ici, mais elle ne suivra plus celle de tes autres appareils.')) return 'norender'; Cloud.leave(); toast('Appareil délié'); },
  syncNow: () => linkCall(async () => { Cloud.touch(); await Cloud.sync(true); if (Cloud.status() !== 'À jour') throw new Error(Cloud.status()); }, 'Synchronisé'),
  closeModal, tab(d) { UI.skinPreview = null; UI.tab = d.id; Sfx.click(); },
  toggle(d) {
    const m = S.missions.find(x => x.id === d.id);
    if (todayRec().done[d.id] && !confirm(`Annuler « ${missionText(m)} » ? Tu perdras l'XP et l'or gagnés.`)) return 'norender';
    toggleMission(d.id);
  },
  chChoose(d) { addChallengeNow(chId(d.id)); Sfx.click(); },
  chReroll() { rerollChallenges() ? Sfx.click() : Sfx.err(); },
  chPlus(d) { progressChallenge(+d.i, 1); }, chMinus(d) { progressChallenge(+d.i, -1); },
  chRemove(d) { if (confirm('Retirer ce défi de ta semaine ?')) removePick(+d.i); },
  chNow(d) { const err = addChallengeNow(chId(d.id)); toast(err || 'Ajouté à cette semaine', err ? 'bad' : 'gold'); },
  chNext(d) { const err = togglePlanned(chId(d.id)); if (err) toast(err, 'bad'); else Sfx.click(); },
  chDel(d) { if (confirm('Supprimer ce défi de ta bibliothèque ?')) deleteCustomChallenge(d.id); },
  chCreate() {
    const text = $('#nc-text').value.trim(); if (!text) { toast('Écris ton défi', 'bad'); return 'norender'; }
    saveCustomChallenge({ id: 'u' + Date.now(), text, stat: $('#nc-stat').value, d: +$('#nc-d').value, n: Math.max(1, Math.min(30, +$('#nc-n').value || 1)) });
    toast('Défi ajouté à ta bibliothèque', 'gold');
  },
  calPrev() { const [y, m] = UI.cal.split('-').map(Number); UI.cal = dayKey(new Date(y, m - 2, 1)).slice(0, 7); },
  calNext() { const [y, m] = UI.cal.split('-').map(Number); UI.cal = dayKey(new Date(y, m, 1)).slice(0, 7); },
  calSel(d) { UI.calSel = d.k; Sfx.click(); },
  buy(d) { const err = buy(d.id); if (err) { toast(err, 'bad'); Sfx.err(); } },
  equip(d) { equip(d.id); Sfx.click(); },
  mNew() { UI.edit = { isNew: true, id: 'c' + Date.now(), name: '', icon: 'star', stat: 'discipline', xp: 20, days: [] }; },
  mEdit(d) { UI.edit = Object.assign({ isNew: false }, clone(S.missions.find(m => m.id === d.id))); },
  mCancel() { UI.edit = null; },
  mIcon(d) { UI.edit.icon = d.n; document.querySelectorAll('.ib').forEach(b => b.classList.toggle('sel', b.dataset.n === d.n)); return 'norender'; },
  mDel(d) { const m = S.missions.find(x => x.id === d.id); if (m && confirm(`Supprimer la mission « ${missionText(m)} » ?`)) { deleteMission(d.id); UI.edit = null; } },
  mSave() {
    const name = $('#f-name').value.trim(); if (!name) { toast('Donne un nom à ta mission', 'bad'); return 'norender'; }
    const g = id => $(id).value.trim(), n = id => g(id) === '' ? null : +g(id);
    const m = { id: UI.edit.id, icon: UI.edit.icon, name, stat: $('#f-stat').value, xp: Math.max(5, Math.min(100, +$('#f-xp').value || 20)),
      days: [...document.querySelectorAll('[data-day]')].filter(c => c.checked).map(c => +c.dataset.day) };
    if (n('#f-base') !== null && n('#f-step') !== null) { m.base = n('#f-base'); m.step = n('#f-step'); m.every = Math.max(1, n('#f-every') || 5); if (n('#f-max') !== null) m.max = n('#f-max'); }
    saveMission(m); UI.edit = null; toast('Mission enregistrée'); Sfx.done();
  },
  async export() { const r = await Storage.exportData(exportJSON()); if (r) toast('Sauvegarde exportée'); },
  async import() {
    try { const t = await Storage.importData(); if (!t) return; if (!confirm('Importer cette sauvegarde ? Ta progression actuelle sera remplacée.')) return; importJSON(t); save(); Sfx.setOn(S.settings.sound); toast('Sauvegarde importée !'); renderAll(); }
    catch (e) { toast('Fichier invalide', 'bad'); Sfx.err(); }
  },
  openFolder() { window.api.openFolder(); },
  reset() { if (confirm('Tout réinitialiser ? Niveau, stats, historique : tout sera perdu sur cet appareil.') && confirm('Vraiment sûr ? Pense à exporter avant.')) { Cloud.leave(); resetAll(); UI.tab = 'quetes'; openHeroEditor(true); } },
  editHero() { openHeroEditor(false); },
  heroOk(d) {
    const nm = $('#hero-name').value.trim() || 'Héros';
    S.player.name = nm; S.setup = true; save(); closeModal(); Sfx.done();
    if (d.first === '1') { UI.tab = 'missions'; toast(`Bienvenue, ${nm} ! Choisis d'abord tes missions.`, 'gold'); }
  }
};
document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-act]'); if (!el || !ACT[el.dataset.act]) return;
  if (el.disabled) return;
  const r = ACT[el.dataset.act](el.dataset);
  if (r !== 'norender') renderAll();
});
document.addEventListener('change', ev => {
  if (ev.target.id === 'ch-stat') { UI.chStat = ev.target.value; $('#ch-list').innerHTML = challengeRows(); return; }
  const el = ev.target.closest('[data-set]'); if (!el) return;
  const k = el.dataset.set;
  if (k === 'heroName') { const s = currentSkin(); Viewer.note(slotOf(s), { name: el.value.trim() || s.name }).then(loadSkins).then(renderAll); return; }
  if (k === 'title') S.player.title = el.value.trim();
  else if (k === 'accent') S.settings.accent = el.value;
  else if (k === 'phoneHour') { if (/^\d\d:\d\d$/.test(el.value)) { S.settings.phoneHour = el.value; save(); renderAll(); } return; }
  else if (el.type === 'checkbox') { S.settings[k] = el.checked; if (k === 'sound') Sfx.setOn(el.checked); }
  else { const v = Math.max(+el.min, Math.min(+el.max, Math.round(+el.value) || +el.min)); S.settings[k] = v; el.value = v; }
  save(); renderHud();
});
document.addEventListener('input', ev => { if (ev.target.id === 'ch-q') { UI.chQuery = ev.target.value; $('#ch-list').innerHTML = challengeRows(); } });

/* retour sur l'application : on récupère ce qui a été fait sur l'autre appareil */
document.addEventListener('visibilitychange', () => { if (!S) return; if (document.hidden) Cloud.flush(); else { tickClock(); Cloud.sync(true); } });
window.addEventListener('online', () => Cloud.sync(true));

/* l'autre appareil (téléphone ou PC) a enregistré : on reprend sa version */
async function reloadSave() {
  const raw = await Storage.load(); if (!raw) return;
  const before = S; S = migrate(JSON.parse(raw)); Sfx.setOn(S.settings.sound); rollover();
  // le téléphone ouvert par le Wi-Fi a joué sur cette partie : à transmettre aussi à mes appareils reliés
  const was = before?.days[today()]?.done || {}, now = todayRec().done;
  for (const id of new Set([...Object.keys(was), ...Object.keys(now)])) if (!was[id] !== !now[id]) Cloud.noteMission(today(), id, !!now[id]);
  Cloud.touch();
  if (!document.activeElement?.matches('input, select') && !UI.edit) renderAll();
}
/* adresse à ouvrir sur le téléphone, affichée dans les options du PC */
let PHONE = null;
function phonePanel() {
  if (!PHONE) return '';
  const url = PHONE.urls[0];
  return `<div class="panel form"><h2>${icon('star', 22)} SUR MON TÉLÉPHONE <small>· sans rien installer</small></h2>
    ${PHONE.error ? `<p>Accès indisponible : ${esc(PHONE.error)}</p>` : !url ? '<p>Aucun réseau détecté.</p>' : `<div class="phone-link"><div>${qrSVG(url)}</div><ol>
      <li>Laisse le jeu ouvert sur le PC, téléphone sur le même Wi-Fi.</li><li>Scanne ce code avec l'appareil photo.</li><li>« Ajouter à l'écran d'accueil » pour le retrouver comme une application.</li></ol></div>
      <p>Tout ce que tu coches sur l'un apparaît sur l'autre en quelques secondes.</p>
      <details><summary>Écrire l'adresse à la main</summary>${PHONE.urls.map(a => `<p style="user-select:all;word-break:break-all"><b>${esc(a)}</b></p>`).join('')}</details>`}
    <p class="dim">Ne partage pas ce code : il ouvre ta partie. Pour la famille, utilise l'onglet Famille.</p></div>`;
}
/* rappel par l'agenda du téléphone : marche même PC éteint, sans application ni compte en plus */
function reminderPanel() {
  const h = S.settings.phoneHour || '17:30', [a, b] = h.split(':').map(Number), d = new Date(), stamp = m => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), a, b + m); return `${x.getFullYear()}${pad(x.getMonth() + 1)}${pad(x.getDate())}T${pad(x.getHours())}${pad(x.getMinutes())}00`; };
  const at = stamp(0), to = stamp(10);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone, text = 'Quest Life : ta quête du jour';
  const google = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(text)}&details=${encodeURIComponent('Coche tes missions avant minuit.')}&dates=${at}/${to}&ctz=${encodeURIComponent(zone)}&recur=${encodeURIComponent('RRULE:FREQ=DAILY')}`;
  // agenda du téléphone : fichier préparé par le PC, ou par demi-heure dans la version en ligne
  const half = Math.round((a * 60 + b) / 30) * 30 % 1440, hh = pad(Math.floor(half / 60)), mm = pad(half % 60);
  const ics = window.api ? !window.api.openFolder && `api/rappel.ics?h=${encodeURIComponent(h)}` : window.raceApi && `rappel/${hh}${mm}.ics`;
  return `<div class="panel form"><h2>${icon('clock', 22)} RAPPEL SUR LE TÉLÉPHONE</h2>
    <p>Ton téléphone te prévient chaque jour à l'heure choisie, même si le PC est éteint.</p>
    <label class="set">Heure du rappel <input type="time" data-set="phoneHour" value="${esc(h)}"></label>
    <div class="btns"><a class="btn" href="${esc(google)}" target="_blank" rel="noopener">AVEC GOOGLE AGENDA</a>${ics ? `<a class="btn ghost" href="${ics}">AVEC L'AGENDA DU TÉLÉPHONE${window.api ? '' : ` · ${hh}:${mm}`}</a>` : ''}</div>
    <p class="dim">Appuie une seule fois, puis enregistre l'événement avec une notification « à l'heure de l'événement ». Pour changer l'heure plus tard, supprime d'abord l'ancien rappel dans l'agenda.</p></div>`;
}

/* ---------- démarrage ---------- */
function tickClock() {
  const n = new Date(), mid = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n;
  const h = Math.floor(mid / 36e5), m = Math.floor(mid % 36e5 / 6e4), s = Math.floor(mid % 6e4 / 1e3);
  $('#clock').innerHTML = `${pad(n.getHours())}:${pad(n.getMinutes())}<small>reset dans ${pad(h)}:${pad(m)}:${pad(s)}</small>`;
  if (dayKey() !== UI.lastDay) { UI.lastDay = dayKey(); newDay(); }
}
/* minuit, ou retour après plusieurs jours : d'abord ce que l'autre appareil a fait, ensuite le bilan */
async function newDay() {
  await Cloud.sync(true); rollover(); UI.cal = UI.lastDay.slice(0, 7);
  toast('Nouveau jour ! Les missions sont remises à zéro.', 'gold'); if (!document.activeElement?.matches('input, select') && !UI.edit) renderAll();
}
async function boot() {
  PHONE = await window.api?.phoneInfo?.() || null;
  await loadSkins();                                   // la liste d'abord : le bon modèle est chargé une seule fois
  try { const raw = await Storage.load(); S = raw ? migrate(JSON.parse(raw)) : freshState(); }
  catch (e) { console.error(e); showModal(`<h1 class="red">SAUVEGARDE ILLISIBLE</h1><p>Rien n'a été effacé. Ferme le jeu et regarde dans Documents\\QuestLife\\backups.</p>`); return; }
  Sfx.setOn(S.settings.sound);
  if (Cloud.linked() && navigator.onLine !== false) { renderAll(); await Promise.race([Cloud.sync(true), new Promise(r => setTimeout(r, 4000))]); }       // récupérer d'abord, pénalités ensuite ; sans Internet, on n'attend pas
  rollover();
  if (!S.setup) openHeroEditor(true);
  setInterval(() => Cloud.sync(), 60000);
  window.api?.onExternal?.(reloadSave);
  startFamily(); startCourse();
  renderAll(); tickClock();
  setInterval(tickClock, 1000);
  if (window.api?.openFolder) setTimeout(() => window.Viewer?.warm(MODELS.filter(s => s.model).sort((a, b) => ownsSkin(b) - ownsSkin(a)).map(s => ({ model: s.model, ...s.view }))), 4000);   // sur PC : tenues préparées d'avance
}
window.addEventListener('DOMContentLoaded', boot);
