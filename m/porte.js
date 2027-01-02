'use strict';
const $ = id => document.getElementById(id), KEYS = 'ql-cle', slot = () => new URL('cle', location.href.split(/[?#]/)[0]).href;
const show = (title, text, note = '', form = false) => { $('titre').textContent = title; $('texte').textContent = text; $('note').textContent = note; $('form').hidden = !form; $('copier').hidden = true; };
const keyIn = t => /[#&]cle=([\w-]{22})(?![\w-])/.exec(t)?.[1], restIn = t => /[#&]((?:course|partie)=[\w-]+|essai(?![\w-]))/.exec(t)?.[1];
async function works(key) {
  const b = await fetch('d/essai', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('reseau'); return r.arrayBuffer(); });
  try { const k = await crypto.subtle.importKey('raw', Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), 'AES-GCM', false, ['decrypt']); await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, k, b.slice(12)); return true; } catch { return false; }
}
const ask = note => show('JEU PRIVÉ', 'On entre ici seulement avec une invitation. Elle se copie dans le jeu sur PC : onglet Course, « Le lien du jeu ».', note, true);
/* certains réglages (cookies bloqués, boucliers de Brave) ferment la mémoire du site : le jeu ne peut pas s'y ranger */
const room = async () => { try { await (await caches.open('ql-test')).put(slot(), new Response('1')); await caches.delete('ql-test'); return ''; } catch (e) { return e.name || 'erreur'; } };
const blocked = why => /Quota/.test(why) ? ask('Il n’y a plus assez de place sur cet appareil. Libère de la place, puis réessaie.')
  : show('ACCÈS BLOQUÉ', navigator.brave ? 'Brave bloque la mémoire de ce site, et le jeu en a besoin. Clique sur le lion, à droite de l’adresse, et désactive les boucliers pour ce site. Puis recharge la page.' : 'Ton navigateur bloque la mémoire de ce site, et le jeu en a besoin. Clique sur l’icône à gauche de l’adresse, autorise les cookies pour ce site, puis recharge la page.', 'Si ça bloque encore, autorise les cookies dans les réglages du navigateur, ou ouvre le lien dans un autre navigateur.');
/* navigateur intégré à une application : il affiche la page, mais ne sait pas installer le jeu. On rend le lien complet pour l'ouvrir ailleurs. */
function elsewhere(key, rest) {
  show('OUVRE-LE AILLEURS', 'Ton lien est bon, mais ce navigateur ne sait pas installer le jeu. C’est souvent le cas des navigateurs cachés dans une application. Copie le lien, puis colle-le dans Chrome, Brave, Edge ou Safari.');
  $('copier').hidden = false; $('copier').onclick = () => { const t = new URL('e.html', location.href.split(/[?#]/)[0]).href + '#cle=' + key + (rest ? '&' + rest : ''); navigator.clipboard.writeText(t).then(() => { $('note').textContent = 'Lien copié.'; }, () => { $('lien').value = t; $('form').hidden = false; $('lien').select(); $('note').textContent = 'Copie le lien affiché ci-dessus.'; }); };
}
async function sure(f, n = 3) { for (;;) try { return await f(); } catch (e) { if (!--n) throw e; await new Promise(r => setTimeout(r, 1200)); } }
navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.part >= 0 && $('titre').textContent === 'OUVERTURE…') $('note').textContent = `Chargement : ${Math.round(e.data.part * 100)} %`; });
async function enter(key, rest) {
  show('OUVERTURE…', 'Le jeu se prépare. La première fois, cela peut prendre une minute.');
  const full = await room(); if (full) return blocked(full); let step = 'réseau';
  try {
    if (!await sure(() => works(key))) return ask('Cette invitation ne marche pas ou plus : demande un nouveau lien.');
    await (await caches.open(KEYS)).put(slot(), new Response(key));
    step = 'installation'; const reg = await sure(() => navigator.serviceWorker.register('sw.js')); await reg.update().catch(() => {}); navigator.serviceWorker.startMessages?.(); await Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => { step = 'réseau'; no(new Error('trop long')); }, 90000))]);
    if (!navigator.serviceWorker.controller) await new Promise(r => { navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }); setTimeout(r, 8000); });
    const sw = reg.installing || reg.waiting; if (sw) await new Promise(r => { sw.addEventListener('statechange', () => /activated|redundant/.test(sw.state) && r()); setTimeout(r, 60000); });
    (reg.active || navigator.serviceWorker.controller)?.postMessage('tout');
    if (sessionStorage.getItem('ql-essais') > 2) { sessionStorage.removeItem('ql-essais'); return ask('Le jeu ne s’ouvre pas dans ce navigateur. Essaie avec Chrome, Edge ou Safari.'); }
    sessionStorage.setItem('ql-essais', +(sessionStorage.getItem('ql-essais') || 0) + 1);
    const home = new URL('./', location.href).href; history.replaceState(null, '', home + (rest ? '#' + rest : '')); location.reload();
  } catch (e) {
    if (/Security|Quota/.test(e.name)) return blocked(e.name);
    if (step !== 'réseau') return elsewhere(key, rest);
    ask(e.message === 'trop long' ? 'Le chargement est trop long. Vérifie ton Internet, puis recharge la page : il reprend où il s’est arrêté.' : 'Le site ne répond pas : vérifie Internet, puis réessaie. Un bloqueur de publicité peut aussi l’empêcher.');
  }
}
$('form').addEventListener('submit', e => { e.preventDefault(); const t = $('lien').value.trim(), k = keyIn(t) || (/^[\w-]{22}$/.test(t) ? t : ''); if (k) enter(k, restIn(t)); else ask('Ce lien n’est pas complet : il manque la clé. Dans le jeu sur PC, onglet Course, appuie sur « Copier pour mes frères », puis colle ici le lien copié.'); });
(async () => {
  if (!navigator.serviceWorker || !window.caches || !crypto.subtle) return show('JEU PRIVÉ', 'Ouvre ce lien dans Chrome, Edge ou Safari, hors navigation privée. Ce navigateur ne peut pas lancer le jeu.');
  const full = await room(); if (full) return blocked(full);
  const key = keyIn(location.hash) || await caches.open(KEYS).then(c => c.match(slot())).then(r => r?.text()).catch(() => ''); if (key) enter(key, restIn(location.hash)); else { ask(''); navigator.serviceWorker.register('sw.js').catch(() => {}); }
})();
window.addEventListener('hashchange', () => { const k = keyIn(location.hash); if (k) enter(k, restIn(location.hash)); });
