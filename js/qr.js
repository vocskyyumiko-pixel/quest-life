/* Petit générateur de QR code (octets, correction L, versions 1 à 6) : pour ouvrir le jeu sur le téléphone sans recopier l'adresse */
const qrSVG = (() => {
  const DATA = [0, 19, 34, 55, 80, 108, 136], ECC = [0, 7, 10, 15, 20, 26, 18], BLOCKS = [0, 1, 1, 1, 1, 1, 2];
  const EXP = [], LOG = []; for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x > 255) x ^= 0x11d; }
  const mul = (a, b) => a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0;
  function correction(data, n) {
    let gen = [1]; for (let i = 0; i < n; i++) { const g = [...gen, 0]; gen.forEach((c, k) => { g[k + 1] ^= mul(c, EXP[i]); }); gen = g; }
    const rem = [...data, ...Array(n).fill(0)];
    for (let i = 0; i < data.length; i++) { const f = rem[i]; if (f) gen.forEach((c, k) => { rem[i + k] ^= mul(c, f); }); }
    return rem.slice(data.length);
  }
  function matrix(text) {
    const bytes = [...new TextEncoder().encode(text)], v = DATA.findIndex((c, i) => i && bytes.length + 2 <= c); if (v < 1) return null;
    const bits = []; const put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push(x >> i & 1); };
    put(4, 4); put(bytes.length, 8); bytes.forEach(b => put(b, 8)); put(0, Math.min(4, DATA[v] * 8 - bits.length)); while (bits.length % 8) bits.push(0);
    const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let p = 0; data.length < DATA[v]; p++) data.push(p % 2 ? 17 : 236);
    const len = DATA[v] / BLOCKS[v], parts = Array.from({ length: BLOCKS[v] }, (_, i) => data.slice(i * len, (i + 1) * len)), ecc = parts.map(p => correction(p, ECC[v]));
    const all = []; for (let i = 0; i < len; i++) parts.forEach(p => all.push(p[i])); for (let i = 0; i < ECC[v]; i++) ecc.forEach(p => all.push(p[i]));
    const n = 17 + 4 * v, m = Array.from({ length: n }, () => Array(n).fill(null)), set = (r, c, x) => { if (r >= 0 && c >= 0 && r < n && c < n) m[r][c] = x; };
    const finder = (r, c) => { for (let i = -1; i < 8; i++) for (let j = -1; j < 8; j++) { const d = Math.max(Math.abs(i - 3), Math.abs(j - 3)); set(r + i, c + j, d < 2 || d === 3 ? 1 : 0); } };
    finder(0, 0); finder(0, n - 7); finder(n - 7, 0);
    if (v > 1) for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) set(n - 7 + i, n - 7 + j, Math.max(Math.abs(i), Math.abs(j)) === 1 ? 0 : 1);
    for (let i = 8; i < n - 8; i++) m[6][i] = m[i][6] = i % 2 ? 0 : 1;
    // format : correction L, masque 0
    let f = 0b01000, rem = f << 10; for (let i = 14; i >= 10; i--) if (rem >> i & 1) rem ^= 0x537 << i - 10; f = (f << 10 | rem) ^ 0x5412;
    for (let i = 0; i < 15; i++) {
      const b = f >> i & 1;
      m[i < 6 ? i : i < 8 ? i + 1 : n - 15 + i][8] = b;
      m[8][i < 8 ? n - 1 - i : i === 8 ? 7 : 14 - i] = b;
    }
    m[n - 8][8] = 1;
    const stream = all.flatMap(b => [7, 6, 5, 4, 3, 2, 1, 0].map(i => b >> i & 1)); let k = 0, up = true;
    for (let c = n - 1; c > 0; c -= 2) { if (c === 6) c--; for (let i = 0; i < n; i++) { const r = up ? n - 1 - i : i; for (const x of [c, c - 1]) if (m[r][x] === null) m[r][x] = (stream[k++] || 0) ^ ((r + x) % 2 ? 0 : 1); } up = !up; }
    return m;
  }
  return text => {
    const m = matrix(text); if (!m) return '';
    const n = m.length + 8, d = m.flatMap((row, r) => row.map((x, c) => x ? `M${c + 4} ${r + 4}h1v1h-1z` : '')).join('');
    return `<svg class="qr" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR code"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path d="${d}"/></svg>`;
  };
})();
