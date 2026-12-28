'use strict';
/* Version autonome (téléphone ou navigateur) : la partie est gardée dans l'appareil ;
   la course et mes autres appareils passent par Internet (net.js), sans PC allumé. */
const race = Net.createRace({
  read: () => localStorage.getItem('quest-life-race'), write: t => localStorage.setItem('quest-life-race', t),
  players: () => S?.setup && S.settings.shareFamily !== false ? [{ id: 'tel', ...myBoat() }] : []
});
const attempt = fn => async arg => { try { await fn(arg); return null; } catch (e) { return e.message; } };
window.raceApi = {
  course: async () => S ? race.view('tel', true) : null,
  courseCreate: attempt(() => race.create()), courseJoin: attempt(c => race.join(c)), courseLeave: attempt(() => race.leave()), courseSync: attempt(() => race.sync())
};
{ const save1 = save; save = function (...a) { const r = save1.apply(this, a); race.touch(); return r; }; }
document.addEventListener('visibilitychange', () => { if (!S) return; if (document.hidden) return race.flush(); Net.pool().wake(); race.sync().then(() => loadCourse()); });
window.addEventListener('online', () => { Net.pool().wake(); if (S) race.sync().then(() => loadCourse()); });

/* jeu ouvert deux fois (application installée et navigateur) : celui qu'on regarde repart de la dernière partie enregistrée */
let lastSave = null;
{ const { load, save: write } = Storage; Storage.load = async () => lastSave = await load(); Storage.save = async j => { lastSave = j; return write(j); }; }
const refreshIfOld = () => { if (S && !document.hidden && localStorage.getItem('quest-life-save') !== lastSave) location.reload(); };
document.addEventListener('visibilitychange', refreshIfOld); window.addEventListener('focus', refreshIfOld);

/* ---------- installation ---------- */
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let askInstall = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); askInstall = e; if (UI.tab === 'reglages' && S) renderAll(); });
window.addEventListener('appinstalled', () => { askInstall = null; toast('Quest Life est installé !', 'gold'); });
ACT.install = () => { askInstall?.prompt(); askInstall = null; return 'norender'; };
const howTo = () => apple ? 'Dans Safari : bouton Partager, puis « Sur l’écran d’accueil ».' : 'Menu du navigateur (⋮), puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».';
const installBox = () => askInstall ? '<div class="btns"><button class="btn gold" data-act="install">INSTALLER</button></div>' : `<p>${howTo()}</p>`;
{
  const options = RENDERERS.reglages;
  RENDERERS.reglages = () => (installed() ? '' : `<div class="panel"><h2>${icon('star', 22)} INSTALLER SUR MON TÉLÉPHONE</h2><p>Le jeu s'ouvre alors comme une application, même sans Internet.</p>${installBox()}</div>`) + options();
}

/* ---------- lien reçu : #course=… (un frère m'invite) ou #partie=… (ma partie, sur un autre de mes appareils) ---------- */
let invite = null;
function readInvite() {
  const m = /^#(course|partie)=([\w-]+)/.exec(location.hash); if (!m) return;
  history.replaceState(null, '', location.pathname);                             // le code ne reste pas dans la barre d'adresse
  try { invite = { type: m[1], code: Net.showCode(m[1], Net.readCode(m[1], m[2])) }; } catch { toast('Ce lien est incomplet : demande-le à nouveau', 'bad'); }
}
const raceField = `<div class="btns"><input id="race-first" type="text" maxlength="300" placeholder="COURSE-XXXX-XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="btn" data-act="raceFirst">REJOINDRE</button></div>`;
ACT.raceFirst = () => { const code = $('#race-first').value; closeModal(); return courseCall(window.raceApi.courseJoin(code), joined); };
ACT.copyInvite = () => { copyText(invite.code, 'Code copié'); return 'norender'; };
/* une partie existe déjà ici, ou vient de commencer : utiliser le lien */
function useInvite() {
  if (!invite) return false;
  const { type, code } = invite; invite = null;
  if (type === 'partie') {
    if (Cloud.code() === code) return false;
    ACT.haveAccount(); $('#link-first').value = code; if (!S.setup) ACT.linkJoin({ box: 'link-first' });
  } else if (RACE?.code !== code) {
    showModal(`<div class="m-icon">${icon('trophy', 56)}</div><h1 class="glow">INVITATION À LA COURSE</h1><p>Le premier au niveau ${GOAL} gagne.</p>${raceField}<button class="btn ghost" data-act="closeModal">PLUS TARD</button>`);
    $('#race-first').value = code;
  }
  return true;
}
/* premier lancement. Sur iPhone, l'application installée ne voit pas une partie commencée dans Safari : on installe d'abord */
{
  const editor = openHeroEditor;
  openHeroEditor = first => {
    if (!first || !apple || installed() || UI.inSafari) {
      editor(first);
      if (first && invite?.type === 'course') $('#mbox').insertAdjacentHTML('afterbegin', `<p>${icon('trophy', 20)} <b>Tu es invité à une course de bateaux !</b></p>`);
      return;
    }
    showModal(`<div class="m-icon">${icon('star', 56)}</div><h1 class="glow">INSTALLE D'ABORD LE JEU</h1><p>${howTo()}</p>${invite ? `<p>Copie aussi ton code, le jeu te le demandera :</p><div class="race-code">${esc(invite.code)}</div><div class="btns"><button class="btn gold" data-act="copyInvite">COPIER LE CODE</button></div>` : ''}
      <p>Ouvre ensuite Quest Life depuis ton écran d'accueil : ta partie y restera enregistrée.</p><button class="btn ghost" data-act="inSafari">JOUER ICI QUAND MÊME</button>`);
  };
  ACT.inSafari = () => { UI.inSafari = true; closeModal(); openHeroEditor(true); if (invite?.type === 'partie') useInvite(); return 'norender'; };
  const ok = ACT.heroOk;
  ACT.heroOk = d => {
    ok(d); if (d.first !== '1') return;
    if (invite?.type === 'course') { const code = invite.code; invite = null; courseCall(window.raceApi.courseJoin(code), joined); }
    else if (!RACE?.on) showModal(`<h1 class="glow">BIENVENUE</h1>${installed() ? '' : `<p><b>Installe le jeu</b> pour l'ouvrir comme une application, même sans Internet.</p>${installBox()}`}<p><b>Un frère t'a envoyé un code de course ?</b> Écris-le ici, ou plus tard dans l'onglet Course.</p>${raceField}<button class="btn" data-act="closeModal">CHOISIR MES MISSIONS</button>`);
  };
  const start = startCourse;
  startCourse = () => {
    start(); race.start().then(() => loadCourse());
    if (S.setup || (invite?.type === 'partie' && !(apple && !installed()))) loadCourse().then(useInvite);
  };
}
readInvite();
window.addEventListener('hashchange', () => { readInvite(); if (S?.setup) useInvite(); });

navigator.storage?.persist?.().catch(() => {});                                   // demande au téléphone de ne pas effacer la partie
navigator.serviceWorker?.register('sw.js').catch(e => console.warn('Mode hors ligne indisponible', e));
