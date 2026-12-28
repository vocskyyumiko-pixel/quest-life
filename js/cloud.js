'use strict';
/* =========================================================
   MES APPAREILS : la même partie sur le PC et le téléphone, sans compte
   Un code secret relie les appareils. Chacun garde sa copie complète et joue même sans Internet ;
   les changements passent chiffrés par net.js, tout de suite ou à la prochaine connexion.
   ========================================================= */
const Cloud = (() => {
  const KEY = 'quest-life-cloud', able = !window.api || !!window.api.openFolder;   // le téléphone ouvert par le Wi-Fi du PC joue déjà sur la partie du PC
  /* vv : pour chaque appareil, le numéro de son dernier envoi contenu dans ma partie
     ops : missions cochées récemment, avec l'appareil (d) et le numéro d'envoi (n) ; sert à ne rien perdre quand deux appareils ont joué chacun de leur côté */
  const blank = () => ({ code: '', me: '', vv: {}, at: 0, dirty: false, ops: [] });
  let C = blank(), ch = null, opening = null, sending = null, timer = null, read = false, joining = false, merging = false, seq = 0;
  const heads = new Map();
  try { const o = JSON.parse(localStorage.getItem(KEY)); if (o?.code && o.me) C = { ...C, ...o }; } catch { /* pas encore relié */ }
  const persist = () => localStorage.setItem(KEY, JSON.stringify(C));
  const linked = () => able && !!C.code;

  /* a contient-il b ? */
  function compare(a, b) {
    let more = false, less = false;
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = a[k] || 0, y = b[k] || 0; if (x > y) more = true; if (x < y) less = true; }
    return more ? less ? 'both' : 'more' : less ? 'less' : 'same';
  }
  const union = (a, b) => { const o = { ...a }; for (const [k, n] of Object.entries(b)) o[k] = Math.max(o[k] || 0, n); return o; };
  // ne pas effacer un formulaire en cours de saisie ; la course suit tout de suite la partie reçue (course.js)
  const redraw = () => { if (!document.activeElement?.matches('input, select') && !UI.edit) renderAll(); followCourse(); };
  const followCourse = () => globalThis.loadCourse?.();

  /* ---------- actions du joueur ---------- */
  function touch() {
    if (!linked()) return;
    C.dirty = true; seq++; persist(); clearTimeout(timer); timer = setTimeout(push, 1000);
  }
  function noteMission(k, id, done) {
    if (!linked()) return;
    C.ops = C.ops.filter(p => p.k !== k || p.id !== id).slice(-200);
    if (done) C.ops.push({ k, id });
    persist();
  }

  /* ---------- reprendre l'autre partie ---------- */
  function adopt(data) { S = migrate(data); Sfx.setOn(S.settings.sound); rollover(); }
  /* les deux appareils ont joué chacun de leur côté : on part de l'autre partie et on rejoue ce qui a été fait ici */
  function merge(data, todo) {
    const mine = S, shown = Events.length;
    merging = true; try { S = migrate(data); } finally { merging = false; }           // portals.js ajoute les portails de cet appareil
    for (const { k, id } of todo) {
      const d = mine.days[k]?.done[id]; if (!d) continue;
      const rec = ensureDay(k); if (rec.done[id]) continue;
      rec.done[id] = d; if (!rec.due.includes(id)) rec.due.push(id);
      rec.xp += d.xp; rec.gold += d.gold; S.gold += d.gold; S.totals.goldEarned += d.gold;
      S.totals.missions++; if (d.crit) S.totals.crits++;
      S.stats[d.stat] = (S.stats[d.stat] || 0) + 1;
      const b = mine.days[k].bonus, st = dayStats(rec);
      if (b && !rec.bonus && st.n && st.d === st.n) { rec.bonus = b; rec.perfect = true; S.gold += b.gold; S.totals.goldEarned += b.gold; S.totals.perfect++; gainXp(b.xp); }
      if (rec.closed) reopen(k, rec);
      gainXp(d.xp);
    }
    for (const [wk, w] of Object.entries(mine.weeks)) {
      for (const p of w.picks || []) {
        const r = S.weeks[wk]; if (!p.done || !r) continue;
        const i = r.picks.findIndex(x => x.id === p.id); if (i >= 0 && r.picks[i].done) continue;
        i >= 0 ? r.picks[i] = p : r.picks.push(p);
        S.gold += p.reward.gold; S.totals.goldEarned += p.reward.gold; S.totals.challenges++; S.stats[p.stat] += 3; gainXp(p.reward.xp);
      }
    }
    for (const list of ['missions', 'customCh']) for (const x of mine[list]) if (!S[list].some(y => y.id === x.id)) S[list].push(x);
    for (const [wk, ids] of Object.entries(mine.planned)) if (wk > today()) S.planned[wk] = [...new Set([...(S.planned[wk] || []), ...ids])].slice(0, MAX_PICKS);
    // achats faits ici : gardés tant qu'il y a assez d'or
    const pay = price => S.gold >= price && (S.gold -= price, true);
    for (const id of mine.skins || []) { const s = MODELS.find(x => x.id === id); if (s && !(S.skins ||= []).includes(id) && pay(s.price)) S.skins.push(id); }
    for (const id of mine.inventory.owned) { const it = SHOP.find(x => x.id === id); if (it && !S.inventory.owned.includes(id) && pay(it.price)) S.inventory.owned.push(id); }
    if (mine.course?.won && S.course && S.level >= GOAL) S.course.won = Math.min(mine.course.won, S.course.won || Infinity);        // l'heure d'arrivée de la course compte
    checkAchievements(); Events.length = shown;                                        // déjà fêté sur le moment
    Sfx.setOn(S.settings.sound); rollover();
  }
  /* l'autre appareil avait fermé ce jour sans connaître mes missions : on annule la pénalité et on recompte la série */
  function reopen(k, rec) {
    rec.pct = dayStats(rec).pct;
    if (rec.valid || rec.pct < S.settings.dayThreshold) return;
    rec.valid = true; rec.absent = false; S.hp = Math.min(maxHp(), Math.max(0, S.hp) + (rec.hpLost || 0)); rec.hpLost = 0;
    if (rec.ko) { S.level++; S.xp += rec.ko.xp; S.totals.ko--; delete rec.ko; }
    let n = 0;
    for (let d = S.lastClosed; S.days[d]?.closed; d = addDays(d, -1)) { const r = S.days[d]; if (!r.due.length) continue; if (r.valid) n++; else if (!r.saved) break; }
    S.streak = Math.max(S.streak, n); S.best = Math.max(S.best, S.streak);
  }

  const good = E => E?.v === 1 && E.vv && typeof E.vv === 'object' && Array.isArray(E.save?.missions) && typeof E.save.level === 'number';
  function receive(slot, E) {
    if (E?.left) heads.delete(slot);                                                   // appareil délié
    if (!good(E)) return;
    heads.set(slot, E); if (S && !joining) settle(slot);
  }
  function settle(slot, late) {
    const E = heads.get(slot), how = compare(E.vv, C.vv);
    if (how === 'less' || how === 'same') return;                                      // déjà dans ma partie
    // envois croisés : un seul des deux appareils fait la fusion ; l'autre attend, puis la fait si personne ne l'a faite
    if (how === 'both' && !late && (C.at > E.at || (C.at === E.at && C.me > slot))) { const mine = C; setTimeout(() => { if (C === mine) settle(slot, true); }, 15000); return; }
    const theirs = Array.isArray(E.ops) ? E.ops : [];
    if (how === 'more' && !C.dirty) { adopt(E.save); C.ops = theirs; }
    else {
      const todo = C.ops.filter(p => !(p.n <= (E.vv[p.d] || 0)));                      // ce que l'autre n'avait pas encore
      merge(E.save, todo); C.ops = [...theirs.filter(p => !todo.some(x => x.k === p.k && x.id === p.id)), ...todo];
      C.dirty = true; seq++; clearTimeout(timer); timer = setTimeout(push, 300);
    }
    C.vv = union(C.vv, E.vv); persist(); redraw();
  }

  /* ---------- connexion ---------- */
  const open = () => opening ||= (async () => {
    const mine = C, c = await Net.channel(Net.pool(), 'partie', C.code, C.me, (slot, E) => { if (C === mine) receive(slot, E); });
    if (C !== mine) { c.close(); return false; }
    ch = c; read = await c.refresh();
    if (C === mine && read && C.vv[C.me] && !c.kept()) { C.dirty = true; seq++; }      // les relais ont oublié ma partie : on la renvoie
    return read;
  })();
  function close() { clearTimeout(timer); ch?.close(); ch = null; opening = null; read = false; heads.clear(); }
  /* envoie ma partie ; jamais avant d'avoir lu celle des autres appareils */
  async function send() {
    while (linked() && ch && read && C.dirty && Net.pool().connected()) {
      const mine = C, n = seq, at = Date.now(), next = C.vv[C.me] = (C.vv[C.me] || 0) + 1;       // un numéro ne sert qu'une fois, même si l'envoi échoue
      for (const p of C.ops) if (!p.n) { p.d = C.me; p.n = next; }
      persist();
      const r = await ch.publish({ v: 1, vv: { ...C.vv }, at, ops: C.ops, save: S });
      if (C !== mine || !r.ok) return false;
      C.at = at; if (seq === n) C.dirty = false; persist();
    }
    return linked() && !C.dirty;
  }
  function push() {
    if (!sending) { const p = send().catch(e => { console.error(e); return false; }); sending = p; p.then(() => { if (sending === p) sending = null; }); }
    return sending;
  }
  /* fond : relire ce que les relais gardent (ouverture, réveil du téléphone, nouveau jour) */
  async function sync(deep) {
    if (!linked() || !S) return;
    try {
      if (!ch) await open();
      else if (deep || !read) { Net.pool().wake(); if (await ch.refresh()) read = true; }
      await push();
    } catch (e) { console.error(e); }
  }

  async function create() {
    if (C.code) return;
    if (!S.setup) throw new Error('Commence d’abord ta partie');
    C = { ...blank(), code: Net.newCode(), me: Net.newId(), dirty: true }; persist();
    await open(); if (!await push()) throw new Error('Code créé, mais ta partie n’est pas encore envoyée : vérifie Internet');
  }
  /* reprend sur cet appareil la partie d'un autre ; rien ne change tant qu'elle n'est pas trouvée et acceptée */
  async function join(text) {
    const code = Net.readCode('partie', text), old = C; if (code === C.code) return true;
    close(); C = { ...blank(), code, me: Net.newId() }; joining = true;
    try {
      if (!await open()) throw new Error('Pas d’Internet : réessaie plus tard');
      const all = [...heads.values()], E = all.filter(x => !all.some(y => compare(y.vv, x.vv) === 'more')).sort((a, b) => b.at - a.at)[0];
      if (!E) throw new Error('Aucune partie trouvée avec ce code. Vérifie-le, et ouvre le jeu une fois sur l’autre appareil.');
      if (S.setup) {
        if (!confirm(`Reprendre ici la partie de ${E.save.player?.name || 'Héros'}, niveau ${E.save.level} ?\n\nElle remplace la partie de cet appareil : ${S.player.name}, niveau ${S.level}.`)) { close(); C = old; if (C.code) open(); return false; }
        try { localStorage.setItem('quest-life-avant', JSON.stringify(S)); } catch { /* plus de place : la partie reste aussi sur le PC */ }
      }
      adopt(E.save); C.vv = { ...E.vv }; C.ops = E.ops || []; C.dirty = true; persist(); timer = setTimeout(push, 300); followCourse(); return true;       // l'envoi montre aux autres que cet appareil est relié
    } catch (e) { close(); C = old; if (C.code) open(); throw e; } finally { joining = false; }
  }
  function leave() {
    const old = ch; ch = null; old?.publish({ left: true }).finally(() => old.close());
    close(); C = blank(); localStorage.removeItem(KEY);
  }

  return {
    able, linked, touch, noteMission, sync, create, join, leave, merging: () => merging,
    flush() { clearTimeout(timer); return push(); },
    code: () => linked() ? Net.showCode('partie', C.code) : '',
    others: () => heads.size,
    status: () => !linked() ? '' : !Net.pool().connected() ? 'Pas d’Internet : l’envoi se fera au retour' : C.dirty ? 'Envoi en cours…' : 'À jour'
  };
})();
