'use strict';
/* =========================================================
   COURSE DE BATEAUX : premier au niveau 50, une île à défi tous les 5 niveaux
   ========================================================= */
const GOAL = 50;
const daysOk = from => Object.entries(S.days).filter(([k, r]) => k >= from && r.due?.length && (r.closed ? r.pct : dayStats(r).pct) >= S.settings.dayThreshold).length;
const COUNTS = { missions: () => S.totals.missions, perfect: () => S.totals.perfect, challenges: () => S.totals.challenges, days: b => daysOk(b.from) };
const ISLES = [
  [5, 'Île aux Palmiers', 'missions', 8, 'Termine 8 missions'],
  [10, 'Phare blanc', 'days', 3, 'Valide 3 journées'],
  [15, 'Récif de corail', 'perfect', 2, 'Fais 2 journées parfaites'],
  [20, 'Île du Volcan', 'challenges', 2, 'Réussis 2 défis de la semaine'],
  [25, 'Baie des Brumes', 'missions', 25, 'Termine 25 missions'],
  [30, 'Île aux Géants', 'perfect', 4, 'Fais 4 journées parfaites'],
  [35, 'Archipel de glace', 'days', 7, 'Valide 7 journées'],
  [40, 'Fort des Vents', 'challenges', 3, 'Réussis 3 défis de la semaine'],
  [45, 'Dernière escale', 'perfect', 5, 'Fais 5 journées parfaites']
].map(([lvl, name, kind, n, text]) => ({ lvl, name, kind, n, text }));
const nextIsle = () => ISLES[S.course?.stars?.length || 0];
const isleCount = (i, b = S.course.base) => b ? Math.max(0, Math.min(i.n, COUNTS[i.kind](b) - (b.at || 0))) : 0;

/* appelé avant chaque enregistrement : île atteinte, défi réussi, arrivée */
function courseTick() {
  if (!S?.setup) return;
  const c = S.course ||= { stars: [], base: null };
  c.pic = wornSkin()?.key || ''; c.boat ||= Net.newId();                                              // un numéro par partie : le même bateau sur tous mes appareils
  for (let i; (i = nextIsle()) && S.level >= i.lvl;) {
    if (!c.base) { c.base = { from: today(), at: i.kind === 'days' ? 0 : COUNTS[i.kind]() }; emit('isle', { i }); }
    if (isleCount(i) < i.n) break;
    c.stars.push(today()); c.base = null;
    const xp = Math.round(xpToNext(S.level) * 0.25), gold = 40 + i.lvl * 4;                       // un vent favorable : un quart de niveau
    S.gold += gold; S.totals.goldEarned += gold; logEv('challenge', `${i.name} : défi réussi (+${xp} XP, +${gold} or)`); emit('isleDone', { i, xp, gold }); gainXp(xp);
  }
  if (S.level >= GOAL && !c.won) { c.won = Date.now(); logEv('level', 'Arrivée : niveau 50 atteint !'); }
}
{
  const save0 = save; save = function (...a) { courseTick(); return save0.apply(this, a); };
  const process0 = processEvents;
  processEvents = function (...a) {
    const mine = Events.filter(e => e.k === 'isle' || e.k === 'isleDone'); process0.apply(this, a);
    for (const { k, i, xp, gold } of mine) {
      if (k === 'isle') toast(`${i.name} ! Défi : ${i.text.toLowerCase()}`, 'gold');
      else { Sfx.perfect(); window.Viewer?.cheer(); toast(`${i.name} réussie, vent favorable ! +${xp} XP +${gold} or`, 'gold'); }
    }
  };
}

/* ---------- le parcours ---------- */
const SEA = [['#ff5d5d', '#ffd9c9'], ['#4db8ff', '#e2f4ff'], ['#ffc531', '#fff3cc'], ['#4fdc8b', '#ddffe9'], ['#b583ff', '#f0e4ff'], ['#ff8a3d', '#ffe6d2'], ['#ff7ab6', '#ffe3f0'], ['#2ed3c6', '#d8fffb'], ['#c9d6ff', '#ffffff'], ['#a9c23f', '#f4ffd0'], ['#8c9bff', '#e6e9ff'], ['#e0a878', '#fff0e2']];
const f1 = v => v.toFixed(1);
/* chemin en lacets : 3 lignes sur grand écran, 6 sur téléphone */
function track(small) {
  const W = small ? 420 : 1000, rows = small ? 5 : 3, H = small ? 900 : 640, mx = small ? 74 : 110, top = small ? 110 : 125, gap = (H - top - (small ? 80 : 95)) / (rows - 1), R = gap / 2, run = W - 2 * mx - 2 * R * 0.6, pts = [];
  for (let r = 0; r < rows; r++) {
    const y = top + r * gap, flip = r % 2, a = mx + R * 0.6, b = a + run;
    for (let k = 0; k <= 40; k++) { const t = k / 40; pts.push([flip ? b - run * t : a + run * t, y + Math.sin(t * Math.PI * (small ? 2 : 3)) * (small ? 9 : 16)]); }
    if (r < rows - 1) for (let k = 1; k < 20; k++) { const t = k / 20 * Math.PI; pts.push([(flip ? a : b) + (flip ? -1 : 1) * Math.sin(t) * R * 0.95, y + R - Math.cos(t) * R]); }
  }
  const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const at = p => { const d = Math.max(0, Math.min(1, p)) * len.at(-1); let i = 1; while (i < len.length - 1 && len[i] < d) i++; const t = (d - len[i - 1]) / (len[i] - len[i - 1] || 1), A = pts[i - 1], B = pts[i]; return { x: A[0] + (B[0] - A[0]) * t, y: A[1] + (B[1] - A[1]) * t, dir: B[0] >= A[0] ? 1 : -1 }; };
  return { W, H, at, d: 'M' + pts.map(p => p.map(f1).join(' ')).join('L') };
}
const along = l => (l - 1) / (GOAL - 1);
const progress = b => Math.min(1, along(Math.min(GOAL, b.level + Math.min(0.99, b.xp / xpToNext(b.level)))));
const ISLE_ART = {
  palm: '<path d="M4-4C2-16 5-24 9-30" stroke="#8a5a33" stroke-width="4" fill="none"/><path d="M9-30c-12-7-18-1-20 5 8-3 13-3 20-5zm0 0c-4-11-13-11-18-7 8 0 12 3 18 7zm0 0c4-11 13-9 17-4-8-1-11 0-17 4zm0 0c12-3 16 4 17 10-6-6-10-7-17-10z" fill="#3fbf6b"/>',
  phare: '<path d="M-7-4l3-32h8l3 32z" fill="#f4f6ff"/><path d="M-6-14h12l1 7H-7zM-5-27H5l1 6H-6z" fill="#ff5d5d"/><path d="M-6-36h12v-7H-6z" fill="#ffe27a"/><path d="M-8-43L0-51l8 8z" fill="#ff5d5d"/>',
  corail: '<path d="M-12-3v-14m0 6l-7-7m7 2l6-8M8-3v-20m0 9l8-7m-8 0l-7-7M-2-3v-9" stroke="#ff7a8a" stroke-width="5" stroke-linecap="round" fill="none"/>',
  volcan: '<path d="M-24-3L-7-34H8L25-3z" fill="#6b4a4f"/><path d="M-7-34l4 9 3-5 4 8 4-12z" fill="#ff8a3d"/><circle cx="-1" cy="-43" r="7" fill="#ffffff55"/><circle cx="7" cy="-51" r="5" fill="#ffffff40"/>',
  brume: '<path d="M-20-3l9-24 8 11 7-18 14 31z" fill="#7d8fb5"/><path d="M-30-12h34M-14-20h42M-24-5h50" stroke="#ffffff90" stroke-width="5" stroke-linecap="round"/>',
  geant: '<path d="M-13-3v-22c0-14 22-14 22 0v22z" fill="#93a0b8"/><path d="M-8-22h5m5 0h5M-2-20v8h-3m-3 5h10" stroke="#46526e" stroke-width="2.600" fill="none"/><path d="M14-3v-13c0-7 11-7 11 0v13z" fill="#7f8ca6"/>',
  glace: '<path d="M-24-3l9-22 7 9 8-24 10 20 6-7 8 24z" fill="#d8f5ff"/><path d="M0-40l10 20-6 17zM-15-25l7 9-2 13z" fill="#9fdcf5"/>',
  fort: '<path d="M-20-3v-25h7v5h7v-5h12v5h7v-5h7v25z" fill="#a89a86"/><path d="M-5-3v-9c0-6 10-6 10 0v9z" fill="#4b4038"/><path d="M0-28v-22l15 6-15 6" fill="#4db8ff" stroke="#e8ecff" stroke-width="2"/>',
  port: '<path d="M-20-3v-15l10-9 10 9v15z" fill="#e8d0a8"/><path d="M-23-17l13-12 13 12z" fill="#c4513f"/><path d="M5-3v-11l8-8 8 8v11z" fill="#d9b98a"/><path d="M2-13l11-10 11 10z" fill="#a8432f"/>',
  tresor: '<path d="M-22-4v-17h44v17z" fill="#9a5b2c"/><path d="M-22-21c0-17 44-17 44 0z" fill="#b8733a"/><path d="M-22-21h44v5h-44zM-4-24h8v11h-8z" fill="#ffd23f"/><path d="M-14-34l-4-9m18 5v-11m14 11l5-9" stroke="#ffe99a" stroke-width="3" stroke-linecap="round"/>'
};
const ART = ['palm', 'phare', 'corail', 'volcan', 'brume', 'geant', 'glace', 'fort', 'port'];
const picOk = b => b.pic && (!window.raceApi || /^(ilan|karo)-\d$/.test(b.pic));      // la version téléphone n'a que les héros du jeu
const boatPic = b => (b.me && wornSkin()?.face) || `img/tenues/${esc(b.pic)}.webp`;                   // mon image ne quitte pas mon appareil : les autres voient le héros du jeu
function boatSvg(b, i, col, p) {
  const [main, light] = SEA[col], id = 'bt' + i;
  return `<g class="boat ${b.me ? 'me' : ''}" data-boat="${esc(b.id)}" style="transform:translate(${f1(p.x)}px,${f1(p.y)}px)"><g class="bob" style="animation-delay:-${i * 0.7}s">
    <ellipse cx="0" cy="13" rx="32" ry="6" fill="#04204555"/>
    <g transform="scale(${p.dir} 1)"><path d="M-34 12c-6 2-12 1-17-2m14 7c-5 2-9 2-13 1" stroke="#ffffff90" stroke-width="2.500" fill="none" stroke-linecap="round"/>
      <path d="M-2-2V-52" stroke="#6b4327" stroke-width="3.500"/><path d="M1-51C24-44 27-20 22-7L1-6z" fill="${main}" stroke="#0b1733" stroke-width="1.800"/><path d="M1-37c12 3 20 6 24 9M1-22c10 2 18 3 24 5" stroke="#0b173330" stroke-width="2" fill="none"/>
      <path d="M-5-46c-14 11-19 25-19 38l19 2z" fill="${light}" stroke="#0b1733" stroke-width="1.800"/><path d="M-2-52l-13-5 13-5z" fill="${main}"/>
      <path d="M-29-3H31C29 8 22 15 13 15h-28C-24 15-28 7-29-3z" fill="#8a5430" stroke="#0b1733" stroke-width="1.800"/><path d="M-29-3H31l-1.500 5h-58z" fill="${main}"/></g>
    <g transform="translate(0 -72)"><clipPath id="${id}"><circle r="15"/></clipPath><circle r="17.500" fill="${main}"/><circle r="15" fill="#16355c"/>${picOk(b) ? `<image href="${boatPic(b)}" x="-23" y="-17" width="46" height="46" clip-path="url(#${id})"/>` : `<text y="6" text-anchor="middle" font-size="17" font-weight="700" fill="#fff">${esc([...b.name][0] || '?')}</text>`}</g>
    <text class="tag" y="31" text-anchor="middle">${esc(b.name)}</text></g></g>`;
}
let RACE = null, raceSeen = {}, raceTimer = null;
const myBoat = () => ({ name: S.player.name, level: S.level, xp: S.xp, streak: liveStreak(), isles: S.course?.stars?.length || 0, won: S.course?.won || 0, pic: wornSkin()?.key || '', boat: S.course?.boat || '', at: Date.now() });
/* mon bateau suit ma partie tout de suite, sans attendre l'enregistrement */
const raceView = () => { const R = RACE || { goal: GOAL, on: false, boats: [], status: '' }; return { ...R, boats: R.boats.some(b => b.me) ? R.boats.map(b => b.me ? { ...b, ...myBoat() } : b) : [{ id: 'moi', me: true, here: true, ...myBoat() }, ...R.boats] }; };
const colours = boats => Object.fromEntries([...boats].map(b => b.id).sort().map((id, i) => [id, i % SEA.length]));
/* bateaux au même endroit : décalés pour rester tous visibles */
function places(boats, T) {
  const out = [];
  for (const b of [...boats].sort((x, y) => progress(x) - progress(y))) {
    const p = T.at(progress(b)); let k = 0;
    while (out.some(o => Math.abs(o.x - p.x) < 58 && Math.abs(o.y - p.y) < 40) && k++ < 8) { p.x += (T.W > 500 ? 60 : 56) * (k % 4 ? 1 : -3); if (k % 4 === 0) p.y += 42; }
    out.push({ ...p, id: b.id, x: Math.max(36, Math.min(T.W - 36, p.x)) });
  }
  return Object.fromEntries(out.map(o => [o.id, o]));
}
function seaMap(boats) {
  const small = innerWidth < 760, T = track(small), pos = places(boats, T), col = colours(boats), mine = S.course?.stars?.length || 0, s = small ? 0.78 : 1;
  const wave = (x, y, i) => `<path class="wv" style="animation-delay:-${i % 5}s" d="M${x} ${y}q9-7 18 0t18 0" />`;
  const waves = Array.from({ length: small ? 26 : 44 }, (_, i) => wave((i * 137.5) % (T.W - 40), 40 + (i * 89.3) % (T.H - 60), i)).join('');
  const isle = (i, k) => {
    const p = T.at(along(i.lvl)), up = p.y - (small ? 44 : 50), state = k < mine ? 'done' : k === mine && S.level >= i.lvl ? 'now' : '';
    return `<g class="isle ${state}" transform="translate(${f1(p.x)} ${f1(up)}) scale(${s})"><title>${esc(i.name)} · niveau ${i.lvl} · ${esc(i.text)}</title><ellipse cy="2" rx="38" ry="11" fill="#bff3ff40"/><ellipse rx="31" ry="8" fill="#f1d99b"/><ellipse cy="-2" rx="25" ry="5.500" fill="#7cc66b"/>${ISLE_ART[ART[k]]}
      <circle r="4.500" cy="${f1((p.y - up) / s)}" class="dot"/><g transform="translate(30 -20)"><circle r="12" class="lv"/><text y="4.500" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">${k < mine ? '★' : i.lvl}</text></g></g>`;
  };
  const a = T.at(0), z = T.at(1);
  return `<svg class="sea" viewBox="0 0 ${T.W} ${T.H}" role="img" aria-label="Carte de la course">
    <defs><linearGradient id="sea-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f9fd8"/><stop offset=".55" stop-color="#1c6fb8"/><stop offset="1" stop-color="#124a8c"/></linearGradient></defs>
    <rect width="${T.W}" height="${T.H}" fill="url(#sea-g)"/><g class="waves">${waves}</g>
    <path d="${T.d}" fill="none" stroke="#ffffff1c" stroke-width="${small ? 26 : 34}" stroke-linecap="round" stroke-linejoin="round"/><path d="${T.d}" class="route"/>
    <g transform="translate(${f1(a.x)} ${f1(a.y)})"><circle r="6" fill="#fff"/><text class="mark" x="${small ? -38 : -44}" y="5" text-anchor="end">DÉPART</text></g>
    ${ISLES.map(isle).join('')}
    <g transform="translate(${f1(z.x)} ${f1(z.y - (small ? 40 : 48))}) scale(${s * 1.25})"><ellipse rx="40" ry="11" fill="#f1d99b"/><ellipse cy="-2" rx="32" ry="7" fill="#7cc66b"/>${ISLE_ART.tresor}</g><text class="mark gold" x="${f1(z.x)}" y="${f1(z.y - (small ? 100 : 122))}" text-anchor="middle">ARRIVÉE · 50</text>
    ${[...boats].sort((x, y) => pos[x.id].y - pos[y.id].y).map((b, i) => boatSvg(b, i, col[b.id], pos[b.id])).join('')}</svg>`;
}
/* les bateaux partent de l'endroit où on les avait vus la dernière fois */
function sail(boats) {
  const T = track(innerWidth < 760), old = raceSeen, now = {};
  document.querySelectorAll('.boat').forEach(g => {
    const b = boats.find(x => x.id === g.dataset.boat), p = progress(b), from = old[b.id]; now[b.id] = p;
    if (!(p - from > 0.002)) return;
    const a = T.at(from), end = g.style.transform, mid = T.at((from + p) / 2);
    g.animate([{ transform: `translate(${a.x}px,${a.y}px)` }, { transform: `translate(${mid.x}px,${mid.y}px)` }, { transform: end }], { duration: 2600, easing: 'ease-in-out' });
  });
  raceSeen = now; localStorage.setItem('quest-life-course', JSON.stringify(now));
}

/* PC : par l'application ; téléphone sans PC : directement (web.js) */
const raceLink = () => window.raceApi || window.api;

/* ---------- onglet ---------- */
const ago = t => { const m = Math.max(0, Math.round((Date.now() - t) / 6e4)); return m < 3 ? 'à l’instant' : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : `il y a ${Math.round(m / 1440)} j`; };
const winnerOf = boats => boats.filter(b => b.won).sort((a, b) => a.won - b.won)[0];
const ranked = boats => [...boats].sort((a, b) => (a.won || Infinity) - (b.won || Infinity) || progress(b) - progress(a) || a.name.localeCompare(b.name));
function islePanel() {
  const i = nextIsle();
  if (!i) return `<div class="panel"><h2>${icon('star', 22)} TOUTES LES ÎLES SONT RÉUSSIES</h2><p>Plus que la dernière ligne droite jusqu'au niveau ${GOAL}.</p></div>`;
  const here = S.level >= i.lvl && S.course?.base, n = here ? isleCount(i) : 0;
  return `<div class="panel"><h2>${icon('flame', 22)} ${esc(i.name.toUpperCase())} <small>· niveau ${i.lvl}</small></h2>
    <p>${here ? 'Ton bateau a atteint cette île. ' : `Encore ${i.lvl - S.level} niveau(x) avant cette île. Son défi : `}<b>${esc(i.text)}</b>.</p>${here ? bar(n, i.n, 'xp', `${n} / ${i.n}`) : ''}
    <p class="dim">Récompense : un vent favorable, un quart de niveau et ${40 + i.lvl * 4} or.</p></div>`;
}
function racePanel(R) {
  if (!raceLink()?.courseCreate) return '';
  if (!R.on) return `<div class="panel form"><h2>${icon('heart', 22)} COURSE AVEC MES FRÈRES</h2><p>Chacun joue sur son appareil, avec son propre Wi-Fi et ses propres missions. Une seule personne crée la course, puis envoie le code aux autres.</p>
    <div class="btns"><button class="btn gold" data-act="courseCreate">CRÉER LA COURSE</button></div>
    <div class="btns"><input id="race-code" type="text" maxlength="300" placeholder="COURSE-XXXX-XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="btn" data-act="courseJoin" data-box="race-code">REJOINDRE</button></div>
    <p class="dim">Les positions passent chiffrées par des relais publics (Nostr) : seuls ceux qui ont le code peuvent les lire. Tes missions ne sont jamais envoyées aux autres.</p></div>`;
  return `<div class="panel form"><h2>${icon('heart', 22)} INVITER UN FRÈRE</h2><p>${SITE ? 'Envoie-lui l\'invitation : il ouvre le lien, choisit son nom et ses missions, et son bateau apparaît ici.' : 'Envoie-lui le jeu et ce code. Il ouvre l\'onglet Course, écrit le code, puis appuie sur REJOINDRE.'}</p>
    <div class="race-code">${esc(R.code)}</div><div class="btns"><button class="btn gold" data-act="courseShare">${SITE ? 'ENVOYER L\'INVITATION' : 'COPIER LE CODE'}</button><button class="btn ghost" data-act="courseLeave">QUITTER LA COURSE</button></div></div>`;
}
RENDERERS.course = () => {
  const R = raceView(), boats = R.boats;
  const list = ranked(boats), col = colours(boats), win = winnerOf(boats);
  requestAnimationFrame(() => sail(boats));
  return `<div class="race">${win ? `<div class="panel race-win">${icon('trophy', 40)}<div><b>${esc(win.name)} a gagné la course !</b><span class="dim">Premier au niveau ${GOAL}, le ${new Date(win.won).toLocaleDateString('fr-FR')}</span></div></div>` : ''}
    ${seaMap(boats)}${R.status ? `<p class="dim">${esc(R.status)}</p>` : ''}
    <div class="panel"><h2>${icon('trophy', 22)} CLASSEMENT <small>· premier au niveau ${GOAL}</small></h2><ol class="race-list">${list.map((b, i) => `<li class="${b.me ? 'me' : ''}" style="--b:${SEA[col[b.id]][0]}"><i>${i + 1}</i><span class="race-pic">${picOk(b) ? `<img src="${boatPic(b)}" alt="">` : icon('shield', 24)}</span>
      <div><b>${esc(b.name)}${b.me ? ' (toi)' : ''}</b><small>Niveau ${b.level} · ${b.isles} île(s) · série ${b.streak} j${b.here ? '' : ` · vu ${ago(b.at)}`}</small>${bar(progress(b) * 100, 100, 'xp', `${Math.floor(progress(b) * 100)} % du trajet`)}</div></li>`).join('')}</ol></div>
    ${islePanel()}${racePanel(R)}</div>`;
};
/* créer, rejoindre ou quitter : la partie retient la course, pour que mes autres appareils la suivent */
const courseCall = (p, ok) => {
  if (UI.raceBusy) return 'norender'; UI.raceBusy = true; toast('Connexion…');
  p.then(async err => {
    if (err) { Sfx.err(); toast(err, 'bad'); return; }
    const R = await raceLink().course(); S.course.race = R.on ? R.code : ''; save();
    document.activeElement?.blur(); Sfx.done(); toast(typeof ok === 'function' ? ok(R) : ok, 'gold'); RACE = null;
  }).catch(e => console.error(e)).finally(async () => { UI.raceBusy = false; await loadCourse(); renderAll(); });
  return 'norender';
};
const joined = R => R.boats.length > 1 ? 'Tu es dans la course !' : 'Tu es dans la course, mais personne d’autre n’y est encore. Vérifie le code.';
ACT.courseCreate = () => courseCall(raceLink().courseCreate(), 'Course créée ! Envoie le code à tes frères.');
ACT.courseJoin = d => courseCall(raceLink().courseJoin($('#' + d.box).value), joined);
ACT.courseLeave = () => confirm('Quitter la course ? Ton bateau disparaît chez les autres. Tes niveaux et ta partie ne changent pas.') ? courseCall(raceLink().courseLeave(), 'Tu as quitté la course') : 'norender';
ACT.courseShare = () => {
  const code = raceView().code, text = SITE ? `Rejoins ma course sur Quest Life ! Le premier au niveau ${GOAL} gagne : ${SITE}#course=${code}` : code, copy = () => copyText(text, SITE ? 'Invitation copiée : colle-la dans un message' : 'Code copié');
  if (SITE && navigator.share && matchMedia('(pointer: coarse)').matches) navigator.share({ text }).catch(e => { if (e.name !== 'AbortError') copy(); }); else copy();
  return 'norender';
};
/* un autre de mes appareils a rejoint ou quitté une course : celui-ci fait pareil */
async function followRace(R) {
  const link = raceLink(), here = R.on ? R.code : ''; if (!S?.course || UI.raceBusy || !link.courseJoin) return false;
  if (S.course.race === undefined && here) { S.course.race = here; save(); }
  const want = S.course.race; if (want === undefined || want === here) return false;
  UI.raceBusy = true; const err = await (want ? link.courseJoin(want) : link.courseLeave()).catch(e => e.message); UI.raceBusy = false;
  if (err) { S.course.race = here; save(); }
  return !err;
}

async function loadCourse(again) {
  let next; try { next = await raceLink().course(); } catch { return; }          // PC éteint : on garde la dernière carte
  if (!next) return;
  if (!again && await followRace(next)) return loadCourse(true);
  if (JSON.stringify(next) === JSON.stringify(RACE)) return;
  const old = RACE; RACE = next;
  if (old) news(old.boats, next.boats);
  const win = winnerOf(next.boats), key = win && win.id + win.won;
  if (win && next.boats.length > 1 && localStorage.getItem('quest-life-arrivee') !== key) {
    localStorage.setItem('quest-life-arrivee', key); Sfx.level();
    showModal(`<div class="m-icon">${icon('trophy', 64)}</div><h1 class="glow">${win.me ? 'TU AS GAGNÉ !' : esc(win.name) + ' A GAGNÉ !'}</h1><p>Premier bateau arrivé au niveau ${GOAL}.</p><button class="btn" data-act="closeModal">CONTINUER</button>`);
  }
  if (UI.tab === 'course' && !document.activeElement?.matches('input, select')) renderAll();
}
/* un frère me dépasse, ou atteint une île */
function news(before, after) {
  const me = after.find(b => b.me), me0 = before.find(b => b.me); if (!me || !me0) return;
  for (const b of after) {
    const o = before.find(x => x.id === b.id); if (b.me) continue;
    if (!o) { toast(`${b.name} rejoint la course !`, 'gold'); continue; }
    if (progress(o) <= progress(me0) && progress(b) > progress(me)) toast(`${b.name} vient de te dépasser !`, 'bad');
    else if (b.isles > o.isles) toast(`${b.name} a réussi le défi d’une île !`);
  }
}
function startCourse() {
  if (!raceLink()?.course) return;                                                // copie autonome : pas de PC à interroger
  try { raceSeen = JSON.parse(localStorage.getItem('quest-life-course')) || {}; } catch { /* première fois */ }
  TABS.splice(TABS.findIndex(t => t[0] === 'famille'), 0, ['course', 'Course', 'trophy']);
  loadCourse(); let n = 0;
  raceTimer = setInterval(() => { if (!document.hidden && (UI.tab === 'course' || ++n % 6 === 0)) loadCourse(); }, 5000);
}
