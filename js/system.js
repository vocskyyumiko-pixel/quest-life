/* Fenêtres « système » : quête du jour, changement de rang, statut du joueur */
(() => {
  const SEEN = 'quest-life-briefing';
  const RANKS = () => TIERS.map(t => t.name.replace('Rang ', ''));
  const open = html => showModal(`<div class="sys"><div class="sys-h">NOTIFICATION</div>${html}</div>`);

  function questInfo() {
    const rec = todayRec(), list = rec.due.map(id => S.missions.find(m => m.id === id)).filter(Boolean);
    if (!list.length) return;
    const left = Math.max(0, new Date().setHours(24, 0, 0, 0) - Date.now()), hm = `${Math.floor(left / 36e5)} h ${String(Math.floor(left / 6e4) % 60).padStart(2, '0')}`;
    showModal(`<div class="sys quest"><div class="q-title"><i>!</i> INFO QUÊTE</div>
      <p class="q-sub">QUÊTE QUOTIDIENNE<br>DEVIENS PLUS FORT CHAQUE JOUR</p><h3>OBJECTIFS</h3>
      <ul>${list.map(m => `<li class="${rec.done[m.id] ? 'ok' : ''}"><span>- ${esc(missionText(m))}</span><b>[${rec.done[m.id] ? 1 : 0}/1]</b></li>`).join('')}</ul>
      <p><em>ATTENTION !</em> Si la quête quotidienne n’est pas terminée, une pénalité sera appliquée.</p>
      <div class="q-clock">⏱ ${hm}</div><button class="btn" data-act="closeModal">ACCEPTER</button></div>`);
  }
  function briefing() {
    if (!S || !S.setup || localStorage.getItem(SEEN) === today()) return;
    localStorage.setItem(SEEN, today());
    const rec = todayRec(), todo = rec.due.filter(id => !rec.done[id]).length;
    if (!todo) return;
    questInfo();
  }
  function radar() {                                   // toile des statistiques
    const e = Object.entries(STATS), max = Math.max(10, ...e.map(([k]) => statTotal(k)));
    const pt = (i, r) => { const a = i / e.length * Math.PI * 2 - Math.PI / 2; return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`; };
    const ring = r => `<polygon points="${e.map((_, i) => pt(i, r)).join(' ')}" fill="none" stroke="#ffffff30"/>`;
    return `<svg width="260" height="200" viewBox="-130 -100 260 200">${ring(28)}${ring(52)}${ring(76)}
      <polygon points="${e.map(([k], i) => pt(i, 6 + 70 * statTotal(k) / max)).join(' ')}" fill="#7a3cff55" stroke="#b28cff" stroke-width="2"/>
      ${e.map(([, v], i) => `<text x="${pt(i, 90).split(',')[0]}" y="${pt(i, 90).split(',')[1]}" fill="#cfe0ff" font-size="10" text-anchor="middle">${v.n}</text>`).join('')}</svg>`;
  }
  function rankUp(from, to) {
    open(`<h2>CHANGEMENT DE RANG</h2><div class="sys-rank"><span>${RANKS()[from]}</span><i>➜</i><b>${RANKS()[to]}</b></div>
      <p>Tu es maintenant <b>${TIERS[to].name}</b>.</p><button class="btn" data-act="closeModal">CONTINUER</button>`);
  }
  function status() {
    open(`<h2>STATUT</h2><p class="sys-name">${esc(S.player.name)}</p><p>${titleOf(S.level)} · ${TIERS[tierOf(S.level)].name} · Niveau ${S.level}</p>
      ${radar()}<div class="sys-grid"><span>PV</span><b>${Math.round(S.hp)} / ${maxHp()}</b><span>XP</span><b>${S.xp} / ${xpToNext(S.level)}</b><span>Série</span><b>${liveStreak()} jour(s)</b><span>Or</span><b>${S.gold}</b>
      ${Object.entries(STATS).map(([k, v]) => `<span>${v.n}</span><b>${statTotal(k)}</b>`).join('')}<span>Points libres</span><b>${statPoints()}</b></div>
      <button class="btn" data-act="closeModal">FERMER</button>`);
  }

  // on observe les montées de niveau pour détecter un nouveau rang
  const process0 = processEvents;
  processEvents = function (...args) {
    const ups = Events.filter(e => e.k === 'level' && tierOf(e.to) > tierOf(e.from));
    process0.apply(this, args);
    for (const e of ups) rankUp(tierOf(e.from), tierOf(e.to));
  };
  const btn = document.createElement('button');
  btn.className = 'sys-btn'; btn.textContent = 'STATUT'; btn.addEventListener('click', () => S && status());
  document.body.appendChild(btn);
  const q = document.createElement('button');
  q.className = 'sys-btn second'; q.textContent = 'QUÊTE'; q.addEventListener('click', () => S && S.setup && questInfo());
  document.body.appendChild(q);
  // la quête s'ouvre quand le jeu est chargé et qu'aucune autre fenêtre n'occupe l'écran ; puis à chaque nouveau jour
  const check = () => { if (S && !modalOpen) briefing(); };
  setTimeout(check, 1500); setInterval(check, 60000);
})();
