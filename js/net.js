/* Liaison entre les appareils, sans compte, commune au PC et au téléphone.
   Les messages passent par plusieurs relais publics Nostr, dans le format prévu pour les données d'applications (NIP-78).
   Si un relais tombe, les autres suffisent. Tout est chiffré avec le code : un relais ne voit ni nom, ni mission, ni progression. */
(root => {
'use strict';
const RELAYS = ['wss://nos.lol', 'wss://relay.primal.net', 'wss://relay.nostr.net', 'wss://relay.snort.social', 'wss://offchain.pub'];   // à recopier dans connect-src (index.html)
const KIND = 30078, DAY = 86400, HOUR = 36e5, C = globalThis.crypto, enc = new TextEncoder();
const random = n => C.getRandomValues(new Uint8Array(n)), hex = a => Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
const newId = () => hex(random(4));

/* ---------- codes à recopier ---------- */
const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', NAMES = { course: 'COURSE', partie: 'PARTIE' };
const newCode = () => Array.from(random(16), b => ABC[b & 31]).join('');
const showCode = (type, c) => [NAMES[type], ...c.match(/.{4}/g)].join('-');
function readCode(type, text) {
  let t = String(text || '').toUpperCase();
  t = /(COURSE|PARTIE)([- ]?[0-9A-Z]{4}){4}(?![0-9A-Z])/.exec(t)?.[0] || t.trim();        // retrouvé même au milieu d'un message
  const kind = /^(COURSE|PARTIE)/.exec(t)?.[1];
  if (kind && kind !== NAMES[type]) throw new Error(type === 'course' ? 'C’est le code d’une partie. Ici, il faut le code de la course.' : 'C’est le code de la course. Ici, il faut le code de ta partie.');
  t = t.slice(kind ? 6 : 0).replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (t.length !== 16 || [...t].some(c => !ABC.includes(c))) throw new Error('Ce code n’est pas bon : il a 16 lettres et chiffres');
  return t;
}

/* ---------- signature demandée par les relais : Schnorr sur secp256k1 (BIP-340) ---------- */
const P = 2n ** 256n - 2n ** 32n - 977n, N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const G = [0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n, 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n];
const mod = (a, m = P) => { const r = a % m; return r < 0n ? r + m : r; };
const big = b => BigInt('0x' + hex(b)), bytes = n => Uint8Array.from(n.toString(16).padStart(64, '0').match(/../g), h => parseInt(h, 16));
function inverse(a) { let [x, y, u, v] = [mod(a), P, 1n, 0n]; while (x > 1n) { const q = y / x; [x, y, u, v] = [y - q * x, x, v - q * u, u]; } return mod(u); }
/* k × G : doubler et ajouter, en coordonnées jacobiennes */
function times(k) {
  let X = 0n, Y = 1n, Z = 0n;
  for (const bit of k.toString(2)) {
    if (Z) { const a = mod(X * X), b = mod(Y * Y), c = mod(b * b), d = mod(2n * ((X + b) ** 2n - a - c)), e = 3n * a, x = mod(e * e - 2n * d); [X, Y, Z] = [x, mod(e * (d - x) - 8n * c), mod(2n * Y * Z)]; }
    if (bit === '0') continue;
    if (!Z) { [X, Y, Z] = [G[0], G[1], 1n]; continue; }
    const zz = mod(Z * Z), h = mod(G[0] * zz - X), hh = mod(h * h), j = mod(h * hh), r = mod(G[1] * zz * Z - Y), v = mod(X * hh), x = mod(r * r - j - 2n * v);
    [X, Y, Z] = [x, mod(r * (v - x) - Y * j), mod(Z * h)];
  }
  const z = inverse(Z), zz = mod(z * z); return [mod(X * zz), mod(Y * zz * z)];
}
const join = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { out.set(x, i); i += x.length; } return out; };
const sha = async b => new Uint8Array(await C.subtle.digest('SHA-256', b));
const tagged = async (tag, ...a) => { const t = await sha(enc.encode(tag)); return sha(join(t, t, ...a)); };
const identity = secret => { const [x, y] = times(secret); return { d: y & 1n ? N - secret : secret, x: bytes(x), pub: hex(bytes(x)) }; };
async function schnorr({ d, x }, msg, aux = random(32)) {
  const mask = await tagged('BIP0340/aux', aux), k0 = mod(big(await tagged('BIP0340/nonce', bytes(d).map((b, i) => b ^ mask[i]), x, msg)), N);
  const [rx, ry] = times(k0), k = ry & 1n ? N - k0 : k0, e = mod(big(await tagged('BIP0340/challenge', bytes(rx), x, msg)), N);
  return hex(join(bytes(rx), bytes(mod(k + e * d, N))));
}
async function sign(who, ev) {
  const id = await sha(enc.encode(JSON.stringify([0, who.pub, ev.created_at, ev.kind, ev.tags, ev.content])));
  return { id: hex(id), pubkey: who.pub, ...ev, sig: await schnorr(who, id) };
}

/* ---------- chiffrement : le code donne l'adresse sur les relais et la clé ---------- */
async function secrets(type, code) {
  const base = await C.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
  const k = new Uint8Array(await C.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('quest-life-' + type), iterations: 200000 }, base, 512));
  return { ...identity(big(k.subarray(0, 32)) % (N - 1n) + 1n), key: await C.subtle.importKey('raw', k.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']) };
}
const b64 = a => { let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); };
const unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
async function pipe(data, stream, max = Infinity) {
  const r = new Blob([data]).stream().pipeThrough(stream).getReader(), parts = []; let size = 0;
  for (let x; !(x = await r.read()).done;) { size += x.value.length; if (size > max) { r.cancel().catch(() => {}); throw new Error('Trop gros'); } parts.push(x.value); }
  return join(...parts);
}
/* note : ce qui ne doit pas pouvoir être modifié en route (appareil et date) */
async function seal(key, value, note) {
  const text = JSON.stringify(value), iv = random(12), body = await pipe(enc.encode(text), new CompressionStream('deflate-raw'));
  return b64(join(iv, new Uint8Array(await C.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(note) }, key, body))));
}
async function unseal(key, text, note) {
  const b = unb64(text), body = new Uint8Array(await C.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: enc.encode(note) }, key, b.subarray(12)));
  return JSON.parse(new TextDecoder().decode(await pipe(body, new DecompressionStream('deflate-raw'), 8e6)));
}

/* ---------- connexion aux relais ---------- */
function createPool({ urls = RELAYS, Socket = globalThis.WebSocket } = {}) {
  const relays = urls.map(url => ({ url, ws: null, open: false, tries: 0, timer: null, heard: 0, done: new Set(), acked: new Set(), auths: new Set(), challenge: '' }));
  const subs = new Map(), outbox = new Map(), waits = new Map(); let on = false, beat = null;

  const say = (r, m) => { try { r.ws.send(JSON.stringify(m)); } catch { /* fermé entre-temps : la reconnexion renverra */ } };
  const ask = (r, s) => { r.done.delete(s.id); say(r, ['REQ', s.id, s.filter]); };
  const check = s => { for (const f of [...s?.waiting || []]) f(); };
  const give = (r, ev) => { if (r.open && !r.acked.has(ev.id)) say(r, ['EVENT', ev]); };
  function connect(r) {
    clearTimeout(r.timer); if (!on || r.ws) return;
    let ws; try { ws = new Socket(r.url); } catch { return lost(r); }
    r.ws = ws; const slow = setTimeout(() => { if (r.ws === ws && !r.open) lost(r); }, 10000);
    ws.onopen = () => {
      clearTimeout(slow); if (r.ws !== ws) return ws.close();
      r.open = true; r.tries = 0; r.heard = Date.now();
      for (const s of subs.values()) ask(r, s); for (const ev of outbox.values()) give(r, ev);
    };
    ws.onmessage = e => { if (r.ws !== ws) return; r.heard = Date.now(); let m; try { m = JSON.parse(e.data); } catch { return; } hear(r, m); };
    ws.onclose = ws.onerror = () => { clearTimeout(slow); if (r.ws === ws) lost(r); };
  }
  function lost(r, now) {
    const ws = r.ws; r.ws = null; r.open = false; r.done.clear(); r.challenge = ''; try { ws?.close(); } catch { /* déjà fermé */ }
    for (const s of subs.values()) check(s);
    clearTimeout(r.timer); if (on) r.timer = setTimeout(() => connect(r), now ? 0 : [1000, 3000, 8000, 20000, 60000][Math.min(4, r.tries++)]);
  }
  function hear(r, [type, id, a, b]) {
    const s = subs.get(id);
    if (type === 'EVENT') s?.onEvent(a);
    else if (type === 'EOSE') { r.done.add(id); check(s); }
    else if (type === 'CLOSED') { if (s && !/^auth-required/.test(a)) r.done.add(id); check(s); }
    else if (type === 'AUTH') { r.challenge = id; for (const x of subs.values()) login(r, x.who); }
    else if (type === 'OK') {
      if (r.auths.delete(id)) { if (a) { for (const x of subs.values()) ask(r, x); for (const ev of outbox.values()) give(r, ev); } return; }
      const ok = a || /^(duplicate|replaced)/.test(b); if (ok) r.acked.add(id);
      if (ok || !/^auth-required/.test(b)) waits.get(id)?.(ok, r, b);
    }
  }
  /* certains relais ne montrent ces données qu'à leur auteur (NIP-42) */
  async function login(r, who) {
    const challenge = r.challenge, ev = await sign(who, { created_at: Math.floor(Date.now() / 1000), kind: 22242, tags: [['relay', r.url], ['challenge', challenge]], content: '' });
    if (r.open && r.challenge === challenge) { r.auths.add(ev.id); say(r, ['AUTH', ev]); }
  }
  function start() {
    if (on) return; on = true; relays.forEach(connect);
    beat = setInterval(() => { for (const r of relays) if (r.open) Date.now() - r.heard > 130000 ? lost(r, true) : say(r, ['REQ', 'vie', { ids: ['0'.repeat(64)] }]); }, 60000);   // une connexion morte ne prévient pas toujours
    beat.unref?.();
  }
  function stop() { on = false; clearInterval(beat); for (const r of relays) { lost(r); clearTimeout(r.timer); r.tries = 0; } outbox.clear(); }

  return {
    relays, connected: () => relays.filter(r => r.open).length,
    sub(who, filter, onEvent) {
      const s = { id: 'q' + newId(), who, filter, onEvent, waiting: new Set() }; subs.set(s.id, s); start();
      for (const r of relays) if (r.open) { ask(r, s); if (r.challenge) login(r, who); }
      return { id: s.id, close() { subs.delete(s.id); check(s); for (const r of relays) if (r.open) say(r, ['CLOSE', s.id]); if (!subs.size) stop(); } };
    },
    /* relit tout ce qui est gardé ; vrai dès qu'un relais a répondu (les autres ont encore un court instant) */
    refresh(id, ms = 7000) {
      const s = subs.get(id); if (!s) return Promise.resolve(false);
      return new Promise(res => {
        let grace = null; const end = ok => { clearTimeout(limit); clearTimeout(grace); s.waiting.delete(look); res(ok); }, limit = setTimeout(() => end(false), ms);
        const look = () => {
          if (!subs.has(id)) return end(false);
          const n = relays.filter(r => r.done.has(id)).length;
          if (n === relays.length) end(true); else if (n && !grace) grace = setTimeout(() => end(true), 1200);
        };
        s.waiting.add(look);
        for (const r of relays) if (r.open) ask(r, s); else if (!r.ws) { r.tries = 0; connect(r); }
      });
    },
    /* envoie à tous les relais ; réussi dès que l'un d'eux confirme. Les autres le recevront à leur prochaine connexion */
    send(slot, ev, ms = 9000) {
      outbox.set(slot, ev);
      return new Promise(res => {
        const no = new Set(), end = (ok, why = '') => { clearTimeout(limit); waits.delete(ev.id); res({ ok, why }); }, limit = setTimeout(() => end(false), ms);
        waits.set(ev.id, (ok, r, why) => { if (ok) return end(true); no.add(r); if (relays.every(x => no.has(x) || (!x.open && x.tries > 1))) end(false, why); });
        for (const r of relays) give(r, ev);
      });
    },
    /* retour sur l'application : le téléphone a pu couper les connexions sans prévenir */
    wake() { if (on) for (const r of relays) if (r.open ? Date.now() - r.heard > 25000 : !r.ws) { r.tries = 0; lost(r, true); } }
  };
}
let shared = null; const pool = () => shared ||= createPool();

/* Un canal = un code. Chaque appareil y garde une seule case, toujours remplacée par sa dernière version. */
async function channel(net, type, code, slot, onValue) {
  const who = await secrets(type, code), newest = new Map(); let queue = Promise.resolve(), alive = true;
  const take = async ev => {
    const d = ev?.tags?.find?.(t => t[0] === 'd')?.[1], at = ev?.created_at;
    if (!alive || ev.pubkey !== who.pub || !/^[a-z0-9]{1,20}$/.test(d) || !(at > (newest.get(d) || 0))) return;
    let v; try { v = await unseal(who.key, ev.content, `${d}|${at}`); } catch { return; }                   // abîmé, ou pas écrit par nous
    if (alive) { newest.set(d, at); if (d !== slot) await onValue(d, v); }
  };
  const sub = net.sub(who, { kinds: [KIND], authors: [who.pub] }, ev => { queue = queue.then(() => take(ev)).catch(e => console.error(e)); });
  return {
    async refresh() { const ok = await net.refresh(sub.id); await queue; return ok; },
    async publish(value) {
      const at = Math.max(Math.floor(Date.now() / 1000), (newest.get(slot) || 0) + 1); newest.set(slot, at);
      const content = await seal(who.key, value, `${slot}|${at}`);
      return net.send(who.pub + slot, await sign(who, { created_at: at, kind: KIND, tags: [['d', slot], ['expiration', String(at + 400 * DAY)]], content }));
    },
    kept: () => newest.has(slot),                                                       // mon dernier envoi est-il encore gardé ?
    close() { alive = false; sub.close(); }
  };
}

/* ---------- la course de bateaux ---------- */
const GOAL = 50, MAX = 12;
const int = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v)) || 0));
/* un bateau reçu d'ailleurs n'est jamais pris tel quel */
function boat(b) {
  if (!b || typeof b.id !== 'string' || !/^[a-f0-9]{8}-[a-z0-9]{1,14}$/.test(b.id) || !(b.at > 0) || b.at > Date.now() + 24 * HOUR) return null;
  if (b.gone) return { id: b.id, at: int(b.at, 9e15), gone: true };
  return { id: b.id, at: int(b.at, 9e15), name: String(b.name || 'Héros').replace(/\s+/g, ' ').slice(0, 14), level: Math.max(1, int(b.level, 999)), xp: int(b.xp, 1e9), streak: int(b.streak, 9999),
    isles: int(b.isles, 9), won: int(b.won, 9e15), pic: typeof b.pic === 'string' && /^[a-z0-9-]{1,30}$/.test(b.pic) ? b.pic : '' };
}
const progressOf = b => JSON.stringify(b.gone ? [b.id] : [b.id, b.name, b.level, b.xp, b.isles, b.won, b.pic]);      // la série dépend du jour : elle ne compte pas comme une nouvelle

/* players() : les parties de cet appareil qui acceptent d'être montrées · read/write : où garder l'état de la course */
function createRace({ read, write, players, net = pool() }) {
  let st = {}; try { st = JSON.parse(read()) || {}; } catch { /* pas encore de course */ }
  st = { me: st.me || st.pc || newId(), code: st.code || '', boats: st.boats || {}, mine: st.mine || [], sent: st.sent || '', sentAt: st.sentAt || 0 };
  let ch = null, opening = null, soon = null, timer = null, ids = {};
  const persist = () => write(JSON.stringify(st));

  /* mes bateaux, relus dans les parties. Le numéro du bateau est gardé dans la partie : le même sur mon PC et mon téléphone */
  function local() {
    const seen = new Set(); ids = {};
    for (const p of players()) {
      let id = /^[a-f0-9]{8}$/.test(p.boat) ? p.boat + '-b' : `${st.me}-${p.id}`; if (seen.has(id)) id = `${st.me}-${p.id}`;
      const b = boat({ ...p, id, at: Date.now() }), old = st.boats[id]; if (!b) continue;
      ids[p.id] = id; seen.add(id); st.boats[id] = old && progressOf(old) === progressOf(b) ? { ...b, at: old.at } : b;
    }
    for (const id of st.mine) if (!seen.has(id) && st.boats[id] && !st.boats[id].gone) st.boats[id] = { id, at: Date.now(), gone: true };
    st.mine = [...new Set([...st.mine, ...seen])].filter(id => st.boats[id] && !(st.boats[id].gone && Date.now() - st.boats[id].at > 60 * 24 * HOUR));
    return st.mine.map(id => progressOf(st.boats[id])).join();
  }
  function merge(list) {
    let n = 0;
    for (const raw of Array.isArray(list) ? list.slice(0, 40) : []) {
      const b = boat(raw); if (!b || st.mine.includes(b.id)) continue;
      const old = st.boats[b.id]; if (old ? b.at > old.at : Object.keys(st.boats).length < 40) { st.boats[b.id] = b; n++; }
    }
    return n;
  }
  async function publish() {
    const c = ch, now = local(); if (!c || !net.connected() || (now === st.sent && Date.now() - st.sentAt < 20 * HOUR)) return;
    const r = await c.publish({ boats: st.mine.map(id => st.boats[id]) });
    if (c === ch && r.ok) { st.sent = now; st.sentAt = Date.now(); persist(); }
  }
  const open = () => opening ||= (async () => {
    const code = st.code, c = await channel(net, 'course', code, st.me, (_, v) => { if (merge(v?.boats)) persist(); });
    if (st.code !== code) return c.close();
    ch = c; await c.refresh(); if (c === ch) await publish();
  })();
  function use(code) { ch?.close(); ch = null; opening = null; clearInterval(timer); st = { ...st, code, boats: {}, mine: [], sent: '', sentAt: 0 }; local(); persist(); }
  function start() { if (!st.code) return Promise.resolve(); clearInterval(timer); timer = setInterval(() => publish().catch(() => {}), 60000); timer.unref?.(); return open(); }

  const race = {
    start,
    /* une partie vient d'être enregistrée */
    touch() { if (st.code && !soon) soon = setTimeout(() => { soon = null; publish().catch(() => {}); }, 2500); },
    flush: () => publish(),
    async sync() { if (!st.code) return; await start(); await ch?.refresh(); await publish(); },
    view(me, owner) {
      local(); const mine = ids[me];
      const boats = Object.values(st.boats).filter(b => !b.gone).map(b => ({ ...b, me: b.id === mine, here: st.mine.includes(b.id), streak: Date.now() - b.at < 48 * HOUR || st.mine.includes(b.id) ? b.streak : 0 }));
      return { goal: GOAL, on: !!st.code, code: owner && st.code ? showCode('course', st.code) : '', status: st.code && !net.connected() ? 'Pas d’Internet : dernières positions connues' : '', boats: boats.sort((a, b) => b.level - a.level || b.xp - a.xp).slice(0, MAX) };
    },
    async create() { if (!st.code) { use(newCode()); await start(); } },
    async join(text) { const code = readCode('course', text); if (code === st.code) return; if (st.code) await race.leave(); use(code); await start(); },
    async leave() {
      if (!st.code) return; const c = ch; local();
      if (c && net.connected()) await c.publish({ boats: st.mine.map(id => ({ id, at: Date.now(), gone: true })) });          // hors ligne : le bateau restera affiché chez les autres
      use('');
    }
  };
  return race;
}

const api = { RELAYS, newId, newCode, showCode, readCode, createPool, pool, channel, createRace, test: { identity, schnorr, sign, secrets, seal, unseal, boat, bytes } };
if (typeof module === 'object') module.exports = api; else root.Net = api;
})(globalThis);
