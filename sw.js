/* Avec la clé de l'invitation, ce fichier déchiffre le jeu dans l'appareil et le garde pour jouer sans Internet. Sans elle, seule la porte s'affiche. */
const CACHE = 'quest-life-05978146e3eed6', DATA = 'ql-donnees', KEYS = 'ql-cle', LIST = '0597814692112c0290cd33a6', BASE = self.registration.scope;
const DOOR = ['./', 'e.html', 'porte.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'], url = p => new URL(p, BASE).href;
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', webp: 'image/webp', png: 'image/png', svg: 'image/svg+xml', woff2: 'font/woff2', mp3: 'audio/mpeg' };
let memo = null;
async function keyNow() {
  const r = await (await caches.open(KEYS)).match(url('cle')); if (!r) return null; const t = await r.text(); if (memo?.t === t) return memo;
  const raw = Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)); memo = { t, key: await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']), list: null }; return memo;
}
async function open(k, id, ms = 25000) {
  const c = await caches.open(DATA), at = url('d/' + id), old = await c.match(at); if (old) return old.arrayBuffer();
  const prendre = async cache => { const r = await fetch(at, { cache, signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error('fichier absent'); const b = await r.arrayBuffer(); return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, k.key, b.slice(12)); };
  const p = await prendre('default').catch(e => { if (/Timeout|TypeError/.test(e.name)) throw e; return prendre('reload'); }); await c.put(at, new Response(p)).catch(() => {}); return p;
}
const table = async k => k.list ||= JSON.parse(new TextDecoder().decode(await open(k, LIST)));
async function game(path) {
  const k = await keyNow(); if (!k) return null; const id = (await table(k))[path]; if (!id) return null;
  return new Response(await open(k, id, path.endsWith('.mp3') ? 240000 : 25000), { headers: { 'content-type': TYPES[path.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-store' } });
}
/* tout le jeu dans l'appareil, sauf les personnages, les objets 3D et les musiques, pris quand on les regarde ou les écoute */
async function keepAll() {
  const k = await keyNow(); if (!k) return; const all = Object.entries(await table(k)).filter(([n]) => !/^perso\/.*\.bin$|^garde\/.*\.glb$|\.mp3$/.test(n)).map(e => e[1]);
  await take(k, all);
}
/* un fichier qui ne vient pas n'arrête pas les autres : il sera repris quand le jeu en aura besoin */
async function take(k, ids, tell) {
  let i = 0, n = 0; await Promise.all(Array.from({ length: 10 }, async () => { while (i < ids.length) { await open(k, ids[i++]).catch(() => {}); tell?.(++n, ids.length); } }));
}
/* première ouverture : seulement ce qu'il faut pour afficher le jeu ; le reste arrive pendant qu'on joue */
async function keepFirst() {
  const k = await keyNow(); if (!k) return; const ids = Object.entries(await table(k)).filter(([n]) => /\.(html|js|css|json)$/.test(n)).map(e => e[1]), pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  await take(k, ids, (n, all) => { for (const c of pages) c.postMessage({ part: n / all }); });
}
async function keepNew() {
  const k = await keyNow(); if (!k) return; const ids = Object.entries(await table(k)).filter(([n]) => /\.(html|js|css|json)$/.test(n)).map(e => e[1]);
  let i = 0; await Promise.all(Array.from({ length: 10 }, async () => { while (i < ids.length) { const id = ids[i++]; await open(k, id).catch(() => open(k, id)); } }));
}
async function sweep() {
  const k = await keyNow(); if (!k) return; const good = new Set([LIST, ...Object.values(await table(k))].map(id => url('d/' + id))), c = await caches.open(DATA);
  for (const r of await c.keys()) if (!good.has(r.url)) await c.delete(r);
}
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => Promise.all(DOOR.map(async f => { const r = await fetch(f, { cache: 'reload' }); if (!r.ok) throw new Error('porte'); await c.put(url(f), new Response(await r.blob(), { headers: { 'content-type': r.headers.get('content-type') || '' } })); }))).then(() => self.registration.active ? keepNew() : keepFirst().catch(() => {})).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  const past = (await caches.keys()).filter(x => x.startsWith('quest-life-') && x !== CACHE); let open = false;
  for (const x of past) if (await (await caches.open(x)).match(url('js/skins.js'))) open = true;                // l'ancien jeu, d'avant le lien privé, est encore à l'écran
  await Promise.all(past.map(x => caches.delete(x))); await sweep().catch(() => {}); await self.clients.claim();
  if (open) for (const c of await self.clients.matchAll({ type: 'window' })) if (c.url.startsWith(BASE) && !c.url.startsWith(url('e.html'))) c.navigate(c.url).catch(() => {});   // recharge avec l'invitation
})()));
self.addEventListener('message', e => { if (e.data === 'tout') e.waitUntil(keepAll().catch(() => {})); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !u.href.startsWith(BASE)) return;           // les relais de la course passent directement
  const path = decodeURIComponent(u.pathname.slice(new URL(BASE).pathname.length)) || 'index.html'; if (/^(d\/|sw\.js|rappel\/)/.test(path)) return;
  e.respondWith((async () => {
    const r = await game(path).catch(() => null); if (r) return r;
    return await (await caches.open(CACHE)).match(path === 'index.html' ? url('./') : u.href, { ignoreSearch: true }) || fetch(e.request);
  })());
});
