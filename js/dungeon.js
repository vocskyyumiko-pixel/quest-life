'use strict';
/* =========================================================
   DONJON : étages, gardiens, énergie et ombres alliées
   Se charge après ui.js et s'enregistre tout seul.

   État sauvegardé : S.dungeon = { floor, hp, hits }
     floor  étage en cours (les ombres découlent des étages vaincus)
     hp     PV restants du gardien (null = intact)
     hits   dernières attaques { d: jour, c: énergie, f: étage, h: PV avant, g?, x? }
   L'énergie n'est jamais stockée : elle vient des missions cochées du jour.
   ========================================================= */
(() => {
  const PER_MISSION = 10, MAX_FROM_MISSIONS = 80, PERFECT_BONUS = 10;
  const ATTACKS = [{ cost: 10, mult: 1, name: 'ATTAQUE' }, { cost: 30, mult: 3.3, name: 'FRAPPE LOURDE' }];
  const SHADOW_PCT = [0.5, 1, 1.5, 2.5, 4];      // bonus de dégâts par rareté
  const SHADOW_CAP = 50;
  const KEEP_HITS = 200;

  /* ---------- état ---------- */
  function dg() {
    let d = S.dungeon;
    if (!d || typeof d !== 'object') d = S.dungeon = {};
    if (!Number.isInteger(d.floor) || d.floor < 1) d.floor = 1;
    if (!Array.isArray(d.hits)) d.hits = [];
    if (typeof d.hp !== 'number' || !(d.hp > 0)) d.hp = null;
    return d;
  }

  /* ---------- énergie ---------- */
  function earned() {
    const rec = S.days[today()];
    if (!rec) return 0;
    return Math.min(MAX_FROM_MISSIONS, Object.keys(rec.done).length * PER_MISSION) + (rec.perfect ? PERFECT_BONUS : 0);
  }
  const spent = () => dg().hits.reduce((a, h) => (h.d === today() ? a + h.c : a), 0);
  const energy = () => Math.max(0, earned() - spent());

  /* ---------- gardiens ---------- */
  const isMajor = f => f % 5 === 0;
  const maxBossHp = f => Math.round((60 + 30 * (f - 1) + 6 * (f - 1) * (f - 1)) * (isMajor(f) ? 1.8 : 1));
  const bossHp = () => { const d = dg(), m = maxBossHp(d.floor); return d.hp == null ? m : Math.min(d.hp, m); };
  const rewardOf = f => isMajor(f)
    ? { gold: Math.min(150, 30 + 4 * f), xp: Math.min(160, 30 + 6 * f) }
    : { gold: Math.min(60, 8 + 2 * f), xp: Math.min(80, 10 + 3 * f) };

  const GUARDS = [
    ['Grumeau des caves', 'blob'], ['Sentinelle de grès', 'golem'], ['Veuve des soupentes', 'spider'], ['Lanterne errante', 'spectre'],
    ['Aile-Rouille', 'bat'], ['Serpent des citernes', 'serpent'], ['Œil du puits', 'eye'], ['Souche affamée', 'treant'],
    ['Mange-poussière', 'blob'], ['Colosse de sel', 'golem'], ['Tisseuse de givre', 'spider'], ['Pleureur des brumes', 'spectre'],
    ['Chauve-braise', 'bat'], ['Lamproie d’encre', 'serpent'], ['Guetteur fêlé', 'eye'], ['Ronce marcheuse', 'treant']
  ];
  const LORDS = ['Le Portier sans Visage', 'La Reine des Cendres', 'Le Juge de Fer', 'L’Hydre du Silence', 'Le Roi des Heures Perdues', 'La Matriarche du Givre', 'Le Dévoreur d’Aurores', 'L’Architecte du Vide'];
  const HUES = ['#5fd68a', '#41a6f6', '#b48cf6', '#ffa24d', '#ff5d73', '#4dd8d0', '#d8c06a', '#e070c8'];
  const roman = n => { let out = ''; for (const [v, s] of [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { out += s; n -= v; } return out; };
  const cycled = (list, i) => ({ item: list[i % list.length], suffix: i >= list.length ? ' ' + roman(Math.floor(i / list.length) + 1) : '' });

  function boss(f) {
    if (isMajor(f)) {
      const i = f / 5 - 1, c = cycled(LORDS, i);
      return { name: c.item + c.suffix, shape: 'lord', color: HUES[(i + 4) % HUES.length], variant: i % 3, major: true };
    }
    const i = f - 1 - Math.floor(f / 5), c = cycled(GUARDS, i);
    return { name: c.item[0] + c.suffix, shape: c.item[1], color: HUES[i % HUES.length], major: false };
  }

  /* ---------- art (SVG d'origine, viewBox 120×120) ---------- */
  const eyes = (x1, x2, y, r = 4) => [x1, x2].map(x => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x}" cy="${y + 1}" r="${r / 2}" fill="#14081f"/>`).join('');
  const SHAPES = {
    blob: c => `<path d="M18 100C10 70 30 34 60 34s50 36 42 66q-10 8-21 0-10 9-21 0-11 9-21 0-11 8-21 0z" fill="${c}"/><ellipse cx="44" cy="52" rx="9" ry="5" fill="#fff" opacity=".3"/>${eyes(47, 73, 68, 6)}<path d="M48 84q12 9 24 0" stroke="#14081f" stroke-width="4" fill="none"/>`,
    golem: c => `<path d="M42 14h36l4 26H38z M30 42h60l-6 42H36z M8 44h18l4 44H10z M94 44h18l-2 44H90z M38 87h18v24H36z M64 87h18l2 24H64z" fill="${c}" stroke="#14081f" stroke-width="3" stroke-linejoin="round"/><path d="M60 46l-7 16 10 6-6 14" stroke="#14081f" stroke-width="3" fill="none"/>${eyes(51, 69, 28)}`,
    spider: c => `<path d="M42 62L18 42 8 66 M42 72L14 70 10 96 M48 80L28 92 26 112 M78 62l24-20 10 24 M78 72l28-2 4 26 M72 80l20 12 2 20" stroke="${c}" stroke-width="6" fill="none" stroke-linejoin="round" stroke-linecap="round"/><ellipse cx="60" cy="54" rx="24" ry="26" fill="${c}"/><circle cx="60" cy="82" r="17" fill="${c}" stroke="#14081f" stroke-width="3"/>${eyes(53, 67, 80)}${eyes(50, 70, 70, 2.5)}<path d="M54 96l3 9 3-8 3 8 3-9" fill="#fff"/>`,
    spectre: c => `<path d="M28 108V52a32 32 0 0 1 64 0v56l-11-10-10 12-11-11-11 11-10-12z" fill="${c}" opacity=".85"/><ellipse cx="48" cy="54" rx="7" ry="10" fill="#14081f"/><ellipse cx="72" cy="54" rx="7" ry="10" fill="#14081f"/><circle cx="48" cy="56" r="2.5" fill="#fff"/><circle cx="72" cy="56" r="2.5" fill="#fff"/><ellipse cx="60" cy="78" rx="7" ry="9" fill="#14081f"/>`,
    bat: c => `<path d="M46 56Q26 20 4 32q12 8 8 22 12-4 14 10 10-6 20 8z M74 56q20-36 42-24-12 8-8 22-12-4-14 10-10-6-20 8z" fill="${c}" opacity=".8"/><path d="M44 40l-4-22 16 14h8l16-14-4 22q10 12 6 30-6 22-22 22T38 70q-4-18 6-30z" fill="${c}" stroke="#14081f" stroke-width="3"/>${eyes(51, 69, 56, 5)}<path d="M50 74h20l-4 8-3-6h-6l-3 6z" fill="#fff"/>`,
    serpent: c => `<path d="M20 104q40 14 70-4t-4-28q-44-4-40-28 2-18 26-20" stroke="${c}" stroke-width="18" fill="none" stroke-linecap="round"/><path d="M20 104q40 14 70-4t-4-28q-44-4-40-28" stroke="#fff" stroke-width="3" fill="none" stroke-dasharray="2 10" opacity=".5"/><path d="M62 12q28-8 40 14l-14 4 10 10q-22 8-36-10z" fill="${c}" stroke="#14081f" stroke-width="3"/>${eyes(74, 88, 22, 3.5)}<path d="M99 33l12 4 6-4m-6 4l5 5" stroke="#ff5d73" stroke-width="2.5" fill="none"/>`,
    eye: c => `<path d="M60 8v18 M22 22l14 14 M98 22L84 36 M10 62h18 M110 62H92 M26 104l12-16 M94 104L82 88" stroke="${c}" stroke-width="6" stroke-linecap="round"/><circle cx="60" cy="62" r="36" fill="${c}"/><ellipse cx="60" cy="62" rx="27" ry="21" fill="#fff"/><circle cx="60" cy="62" r="14" fill="${c}"/><ellipse cx="60" cy="62" rx="4" ry="12" fill="#14081f"/>`,
    treant: c => `<path d="M42 112l6-22-4-34h32l-4 34 8 22-14-8-6 8-6-8z" fill="#6b4a32"/><path d="M46 66L20 58 10 38m12 20L6 62 M74 66l26-8 10-20m-12 20l16 4" stroke="#6b4a32" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M28 48q-14-22 12-26 4-20 24-12 24-8 26 14 24 6 6 26-18 10-34 2-20 10-34-4z" fill="${c}"/><path d="M48 68l10 4-9 4z M72 68l-10 4 9 4z" fill="#ffe27a"/><path d="M50 86l5-4 5 4 5-4 5 4" stroke="#14081f" stroke-width="3" fill="none"/>`,
    lord: (c, v) => {
      const crown = [
        '<path d="M42 30L26 2l26 16 8-16 8 16 26-16-16 28z" fill="#ffc845"/>',
        '<path d="M44 34Q14 32 16 4q10 18 34 18z M76 34q30-2 28-30-10 18-34 18z" fill="#e8e0d0"/>',
        '<ellipse cx="60" cy="14" rx="30" ry="8" fill="none" stroke="#ffc845" stroke-width="4"/><path d="M60 2v10 M36 6l6 9 M84 6l-6 9" stroke="#ffc845" stroke-width="3"/>'
      ][v];
      return `<path d="M34 46L4 114l26-10 6 12 24-14 24 14 6-12 26 10-30-68z" fill="${c}" opacity=".45"/><path d="M36 52h48l10 14-12 6-4 40H42l-4-40-12-6z" fill="#1c1430" stroke="${c}" stroke-width="3" stroke-linejoin="round"/><path d="M60 62l10 14-10 16-10-16z" fill="${c}"/><circle cx="60" cy="38" r="18" fill="#1c1430" stroke="${c}" stroke-width="3"/><path d="M46 35l12 4-11 3z M74 35l-12 4 11 3z" fill="${c}"/>${crown}<path d="M104 20v92" stroke="#c9d2ea" stroke-width="4"/><path d="M104 8l8 18h-16z" fill="${c}"/>`;
    }
  };
  const bossSvg = b => `<svg class="dg-art" viewBox="0 0 120 120" role="img" aria-label="${esc(b.name)}"><ellipse cx="60" cy="113" rx="40" ry="5" fill="#000" opacity=".45"/>${SHAPES[b.shape](b.color, b.variant)}</svg>`;

  /* ---------- ombres : une par étage vaincu, rareté fixe (pas de relance possible) ---------- */
  const SH_A = ['Vesk', 'Nhal', 'Orim', 'Sael', 'Kaz', 'Ilun', 'Morv', 'Teyr', 'Ysol', 'Dra', 'Fen', 'Ulk'];
  const SH_B = ['ombre', 'a', 'ith', 'or', 'une', 'ek', 'ys', 'and', 'iel', 'ak', 'en'];
  const SH_ROLE = ['Éclaireur', 'Lancier', 'Veilleuse', 'Briseur', 'Archère', 'Rôdeur', 'Gardienne'];
  function hash(n) {
    let h = 2166136261;
    for (const ch of `${S.created}|${n}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    h ^= h >>> 13; h = Math.imul(h, 1540483477);
    return (h ^ (h >>> 15)) >>> 0;
  }
  function shadow(f) {
    const roll = hash(f) % 100;
    const r = isMajor(f) ? (roll < 60 ? 2 : roll < 90 ? 3 : 4) : (roll < 70 ? 0 : roll < 95 ? 1 : 2);
    // 12 × 11 combinaisons sans doublon, puis un chiffre romain
    const a = SH_A[(f - 1) % SH_A.length], b = SH_B[(f - 1) % SH_B.length], turn = Math.floor((f - 1) / (SH_A.length * SH_B.length));
    const name = (b === 'ombre' ? a + 'ra' : a + b) + (turn ? ' ' + roman(turn + 1) : '');
    return { f, r, name, role: SH_ROLE[(f - 1) % SH_ROLE.length], pct: SHADOW_PCT[r] };
  }
  const shadows = () => Array.from({ length: dg().floor - 1 }, (_, i) => shadow(i + 1));
  const shadowPct = () => Math.min(SHADOW_CAP, shadows().reduce((a, s) => a + s.pct, 0));

  /* ---------- combat ---------- */
  const statSum = () => Object.keys(STATS).reduce((a, k) => a + statTotal(k), 0);
  const baseDamage = () => 20 + 4 * (S.level - 1) + 0.6 * statSum();
  const damageOf = atk => Math.round(baseDamage() * (1 + shadowPct() / 100) * atk.mult);

  function attack(i) {
    const atk = ATTACKS[i];
    if (!atk || energy() < atk.cost) return null;
    const d = dg(), f = d.floor, hp = bossHp(), dmg = damageOf(atk);
    const hit = { d: today(), c: atk.cost, f, h: hp };
    d.hits.push(hit);
    if (d.hits.length > KEEP_HITS) d.hits.splice(0, d.hits.length - KEEP_HITS);
    if (dmg < hp) { d.hp = hp - dmg; save(); return { dmg }; }
    const b = boss(f), rw = rewardOf(f);
    d.floor++; d.hp = null;
    const sh = shadow(f);
    hit.g = rw.gold; hit.x = rw.xp;
    S.gold += rw.gold; S.totals.goldEarned += rw.gold;
    logEv('challenge', `Donjon, étage ${f} : « ${b.name} » vaincu (+${rw.xp} XP, +${rw.gold} or). Ombre obtenue : ${sh.name}.`);
    gainXp(rw.xp);
    checkAchievements(); save();
    return { dmg, kill: { boss: b, floor: f, shadow: sh, gold: rw.gold, xp: rw.xp } };
  }

  /* Décocher une mission : les attaques du jour qui ne sont plus payées sont annulées,
     de la plus récente à la plus ancienne (récompenses d'étage comprises). */
  function reconcile() {
    const d = dg();
    let n = 0;
    while (spent() > earned()) {
      const h = d.hits[d.hits.length - 1];
      if (!h || h.d !== today()) break;
      d.hits.pop(); n++;
      d.floor = h.f; d.hp = h.h >= maxBossHp(h.f) ? null : h.h;
      if (h.g != null) {
        removeXp(h.x);
        S.gold = Math.max(0, S.gold - h.g); S.totals.goldEarned -= h.g;
        logEv('save', `Donjon : victoire de l'étage ${h.f} annulée (mission décochée).`);
      }
    }
    return n;
  }

  const baseToggle = toggleMission;
  toggleMission = function (id) {
    baseToggle(id);
    if (!S.dungeon) return;
    if (reconcile()) { toast('Donjon : les attaques de cette mission sont annulées', 'bad'); save(); }
  };

  /* ---------- interface ---------- */
  let flash = null;                                   // dégâts à afficher au prochain rendu

  function renderDonjon() {
    const d = dg(), f = d.floor, b = boss(f), max = maxBossHp(f), hp = bossHp(), en = energy(), rw = rewardOf(f);
    const list = shadows(), pct = shadowPct(), hit = flash; flash = null;
    const nextMajor = Math.ceil(f / 5) * 5;
    return `
    <div class="panel dg-fight ${b.major ? 'major' : ''}" style="--dg:${b.color}">
      <div class="ph"><h2>${icon('sword', 22)} DONJON · ÉTAGE ${f}</h2><span class="tag ${b.major ? 'dg-major' : ''}">${b.major ? 'BOSS MAJEUR' : `Boss majeur à l’étage ${nextMajor}`}</span></div>
      <div class="dg-arena ${hit ? 'hit' : ''}">${bossSvg(b)}${hit ? `<b class="dg-dmg">−${hit}</b>` : ''}</div>
      <h3 class="dg-name">${esc(b.name)}</h3>
      ${bar(hp, max, 'hp', `PV ${hp}/${max}`)}
      <p class="dim dg-center">Victoire : +${rw.xp} XP · +${rw.gold} or · une ombre</p>
    </div>
    <div class="panel">
      <div class="ph"><h2>${icon('flame', 22)} ÉNERGIE DU JOUR</h2><span class="tag ${en ? 'good' : ''}">${en} disponible</span></div>
      ${bar(en, Math.max(earned(), 1), 'xp', `${en}/${earned()}`)}
      <div class="btns dg-actions">${ATTACKS.map((a, i) => `<button class="btn" data-act="dgAttack" data-i="${i}" ${en >= a.cost ? '' : 'disabled'}>${a.name} · ${damageOf(a)} dégâts <small>(${a.cost} énergie)</small></button>`).join('')}</div>
      <p class="dim">Chaque mission du jour validée donne ${PER_MISSION} énergie (max ${MAX_FROM_MISSIONS}), une journée parfaite ${PERFECT_BONUS} de plus. L’énergie non utilisée disparaît à minuit.</p>
      ${en < ATTACKS[0].cost ? '<div class="btns"><button class="btn ghost" data-act="tab" data-id="quetes">VOIR MES MISSIONS</button></div>' : ''}
      <p class="dim">Puissance : niveau ${S.level} · ${statSum()} points d’attributs · ombres +${+pct.toFixed(1)} %</p>
    </div>
    <div class="panel">
      <div class="ph"><h2>${icon('star', 22)} MES OMBRES</h2><span class="tag">${list.length} · +${+pct.toFixed(1)} % (max ${SHADOW_CAP} %)</span></div>
      ${list.length ? `<div class="dg-shadows">${list.slice().sort((a, z) => z.r - a.r || z.f - a.f).map(s => `<div class="dg-shadow" style="--q:${RARITY[s.r].c}">
        <svg viewBox="0 0 40 40" aria-hidden="true"><path d="M7 38V20C7 9 13 4 20 4s13 5 13 16v18l-5-4-4 4-4-4-4 4-4-4z"/><circle cx="15" cy="18" r="2.5"/><circle cx="25" cy="18" r="2.5"/></svg>
        <b>${esc(s.name)}</b><small>${s.role} · étage ${s.f}</small><em>${RARITY[s.r].n} · +${s.pct} %</em></div>`).join('')}</div>`
      : '<p class="dim">Vaincs un gardien pour recruter ta première ombre.</p>'}
    </div>`;
  }

  const at = TABS.findIndex(t => t[0] === 'chasseur');
  TABS.splice(at < 0 ? TABS.length : at + 1, 0, ['donjon', 'Donjon', 'sword']);
  RENDERERS.donjon = renderDonjon;
  ACT.dgAttack = data => {
    const res = attack(+data.i);
    if (!res) { Sfx.err(); return; }
    flash = res.dmg;
    const k = res.kill;
    if (!k) { Sfx.crit(); return; }
    Sfx.perfect();
    showModal(`<h1 class="glow">ÉTAGE ${k.floor} CONQUIS</h1><p><b>${esc(k.boss.name)}</b> est vaincu.</p>
      <p>+${k.xp} XP · <span class="gold-t">+${k.gold} or</span></p>
      <p>Nouvelle ombre : <b style="color:${RARITY[k.shadow.r].c}">${esc(k.shadow.name)}</b> (${RARITY[k.shadow.r].n}, +${k.shadow.pct} % de dégâts)</p>
      <button class="btn" data-act="closeModal">CONTINUER</button>`);
  };
})();
