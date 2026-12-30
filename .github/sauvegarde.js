/* Copie les messages chiffrés des courses, tels que les relais les gardent, dans sauvegardes/.
   La liste des courses est tenue par les jeux eux-mêmes (net.js, « registre ») : des adresses publiques, jamais un code.
   Ce qu'un relais a oublié lui est renvoyé. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const REGISTRE = '9d189773a98cf1630fa3d2c97343c131b256598d253c91b871eb69949b69bc84', DIR = process.env.DOSSIER || path.join(__dirname, '..', 'sauvegardes');
const RELAYS = process.env.RELAIS?.split(',') || ['wss://nos.lol', 'wss://relay.primal.net', 'wss://relay.nostr.net', 'wss://relay.snort.social', 'wss://offchain.pub'];
const HEX = /^[0-9a-f]{64}$/, KIND = 30078, slot = e => e.tags.find(t => t[0] === 'd')?.[1];

/* un relais ne doit pas pouvoir glisser un faux message : signature vérifiée (BIP-340) */
const P = 2n ** 256n - 2n ** 32n - 977n, N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const G = [0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n, 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n];
const mod = (a, m = P) => ((a % m) + m) % m, pow = (b, e) => { let r = 1n; for (b = mod(b); e; e >>= 1n) { if (e & 1n) r = r * b % P; b = b * b % P; } return r; }, inv = a => pow(a, P - 2n);
const add = (a, b) => { if (!a) return b; if (!b) return a; if (a[0] === b[0] && a[1] !== b[1]) return null; const l = a[0] === b[0] ? mod(3n * a[0] * a[0] * inv(2n * a[1])) : mod((b[1] - a[1]) * inv(b[0] - a[0])), x = mod(l * l - a[0] - b[0]); return [x, mod(l * (a[0] - x) - a[1])]; };
const times = (k, p) => { let r = null; for (; k; k >>= 1n) { if (k & 1n) r = add(r, p); p = add(p, p); } return r; };
const sha = (...b) => { const h = crypto.createHash('sha256'); b.forEach(x => h.update(x)); return h.digest(); };
function real(e) {
  try {
    if (!HEX.test(e.id) || !HEX.test(e.pubkey) || !/^[0-9a-f]{128}$/.test(e.sig)) return false;
    if (sha(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content])).toString('hex') !== e.id) return false;
    const x = BigInt('0x' + e.pubkey), r = BigInt('0x' + e.sig.slice(0, 64)), s = BigInt('0x' + e.sig.slice(64)), c = mod(x ** 3n + 7n); let y = pow(c, (P + 1n) / 4n);
    if (x >= P || r >= P || s >= N || y * y % P !== c) return false; if (y & 1n) y = P - y;
    const t = sha('BIP0340/challenge'), h = mod(BigInt('0x' + sha(t, t, Buffer.from(e.sig.slice(0, 64) + e.pubkey + e.id, 'hex')).toString('hex')), N), R = add(times(s, G), times(N - h, [x, y]));
    return !!R && !(R[1] & 1n) && R[0] === r;
  } catch { return false; }
}
const good = (e, pub) => e && e.pubkey === pub && e.kind === KIND && Array.isArray(e.tags) && /^[a-z0-9]{1,20}$/.test(slot(e) || '') && typeof e.content === 'string' && e.content.length < 200000 && e.created_at < Date.now() / 1000 + 86400;

function talk(url, first, done, ms = 25000) {
  return new Promise(res => {
    let ws; const end = ok => { clearTimeout(t); try { ws.close(); } catch { /* fermé */ } res(ok); }, t = setTimeout(() => end(false), ms);
    try { ws = new WebSocket(url); } catch { return end(false); }
    ws.onopen = () => first(m => ws.send(JSON.stringify(m)), end); ws.onerror = ws.onclose = () => end(false);
    ws.onmessage = m => { let x; try { x = JSON.parse(m.data); } catch { return; } done(x, end); };
  });
}
/* { url: Map(auteur+case → message) } pour chaque relais qui a répondu */
async function read(authors) {
  const all = {};
  await Promise.all(RELAYS.map(async url => { const got = []; if (await talk(url, say => say(['REQ', 'q', { kinds: [KIND], authors }]), ([type, , e], end) => { if (type === 'EVENT') got.push(e); if (type === 'EOSE') end(true); if (type === 'CLOSED') end(false); })) all[url] = got.filter(e => authors.includes(e?.pubkey) && good(e, e.pubkey)); }));
  return all;
}
(async () => {
  const lists = await read([REGISTRE]); if (!Object.keys(lists).length) throw new Error('aucun relais ne répond : rien n’est changé');
  fs.mkdirSync(DIR, { recursive: true }); const known = fs.readdirSync(DIR).filter(f => /^[0-9a-f]{64}\.json$/.test(f)).map(f => f.slice(0, -5));
  const pubs = [...new Set([...known, ...Object.values(lists).flat().filter(real).flatMap(e => e.tags.filter(t => t[0] === 'course' || t[0] === 'fiche').map(t => t[1])).filter(p => HEX.test(p))])].slice(0, 400);
  let kept = 0, sent = 0;
  for (let i = 0; i < pubs.length; i += 20) {
    const some = pubs.slice(i, i + 20), live = await read(some);
    for (const pub of some) {
      const file = path.join(DIR, pub + '.json'); let old = []; try { old = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* première fois */ }
      const best = new Map(old.map(e => [slot(e), e])), news = Object.values(live).flat().filter(e => e.pubkey === pub).sort((a, b) => b.created_at - a.created_at);
      for (const e of news) if (e.created_at > (best.get(slot(e))?.created_at || 0) && real(e)) best.set(slot(e), e);
      const list = [...best.values()].sort((a, b) => b.created_at - a.created_at).slice(0, 60).sort((a, b) => slot(a) < slot(b) ? -1 : 1); if (!list.length) continue;
      fs.writeFileSync(file, '[\n' + list.map(e => JSON.stringify(e)).join(',\n') + '\n]\n'); kept += list.length;
      for (const [url, got] of Object.entries(live)) { const miss = list.filter(e => !got.some(g => g.id === e.id)); if (!miss.length) continue; let left = miss.length; await talk(url, say => miss.forEach(e => say(['EVENT', e])), ([type, , ok], end) => { if (type === 'OK') { if (ok) sent++; if (!--left) end(true); } }, 10000); }
    }
  }
  console.log(`${pubs.length} adresse(s), ${kept} message(s) gardé(s), ${sent} renvoyé(s) à un relais`); process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
