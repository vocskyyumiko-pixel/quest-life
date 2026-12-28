'use strict';
const $ = id => document.getElementById(id), KEYS = 'ql-cle', slot = () => new URL('cle', location.href.split(/[?#]/)[0]).href;
const show = (title, text, note = '', form = false) => { $('titre').textContent = title; $('texte').textContent = text; $('note').textContent = note; $('form').hidden = !form; };
const keyIn = t => /[#&]cle=([\w-]{22})(?![\w-])/.exec(t)?.[1], restIn = t => /[#&]((?:course|partie)=[\w-]+)/.exec(t)?.[1];
async function works(key) {
  const b = await fetch('d/essai', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('reseau'); return r.arrayBuffer(); });
  try { const k = await crypto.subtle.importKey('raw', Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), 'AES-GCM', false, ['decrypt']); await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, k, b.slice(12)); return true; } catch { return false; }
}
const ask = note => show('JEU PRIVÉ', 'On entre ici seulement avec une invitation. Elle se copie dans le jeu sur PC : onglet Course, « Le lien du jeu ».', note, true);
async function enter(key, rest) {
  show('OUVERTURE…', 'Le jeu se prépare. La première fois, cela peut prendre une minute.');
  try {
    if (!await works(key)) return ask('Cette invitation ne marche pas ou plus : demande un nouveau lien.');
    await (await caches.open(KEYS)).put(slot(), new Response(key));
    const reg = await navigator.serviceWorker.register('sw.js'); await reg.update().catch(() => {}); await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise(r => { navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }); setTimeout(r, 8000); });
    const sw = reg.installing || reg.waiting; if (sw) await new Promise(r => { sw.addEventListener('statechange', () => /activated|redundant/.test(sw.state) && r()); setTimeout(r, 60000); });
    (reg.active || navigator.serviceWorker.controller)?.postMessage('tout');
    if (sessionStorage.getItem('ql-essais') > 2) { sessionStorage.removeItem('ql-essais'); return ask('Le jeu ne s’ouvre pas dans ce navigateur. Essaie avec Chrome, Edge ou Safari.'); }
    sessionStorage.setItem('ql-essais', +(sessionStorage.getItem('ql-essais') || 0) + 1);
    const home = new URL('./', location.href).href; history.replaceState(null, '', home + (rest ? '#' + rest : '')); location.reload();
  } catch { ask('Pas de connexion : vérifie Internet, puis réessaie.'); }
}
$('form').addEventListener('submit', e => { e.preventDefault(); const t = $('lien').value.trim(), k = keyIn(t) || (/^[\w-]{22}$/.test(t) ? t : ''); if (k) enter(k, restIn(t)); else ask('Ce lien n’est pas complet : il manque la clé. Dans le jeu sur PC, onglet Course, appuie sur « Copier pour mes frères », puis colle ici le lien copié.'); });
(async () => {
  if (!navigator.serviceWorker || !window.caches || !crypto.subtle) return show('JEU PRIVÉ', 'Ouvre ce lien dans Chrome, Edge ou Safari, hors navigation privée. Ce navigateur ne peut pas lancer le jeu.');
  const key = keyIn(location.hash) || await caches.open(KEYS).then(c => c.match(slot())).then(r => r?.text()).catch(() => ''); if (key) enter(key, restIn(location.hash)); else { ask(''); navigator.serviceWorker.register('sw.js').catch(() => {}); }
})();
window.addEventListener('hashchange', () => { const k = keyIn(location.hash); if (k) enter(k, restIn(location.hash)); });
