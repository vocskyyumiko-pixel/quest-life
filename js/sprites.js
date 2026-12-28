'use strict';
/* =========================================================
   VISUELS vectoriels : icônes, chasseur, compagnons, décor
   ========================================================= */
const ICON_PATHS = {
  dumbbell: ['#ff6b6b', 'M4 9v6M7 6v12M17 6v12M20 9v6M7 12h10'],
  shoe:     ['#4db8ff', 'M3 17V9l5 2 4-1 3 4 6 2v2H3z'],
  book:     ['#5fe0a0', 'M12 6c-2-2-5-2-9-1v13c4-1 7-1 9 1 2-2 5-2 9-1V5c-4-1-7-1-9 1zm0 0v13'],
  clock:    ['#b79bff', 'M12 3a9 9 0 100 18 9 9 0 000-18zm0 4v5l4 2'],
  moon:     ['#ffd27a', 'M19 15A8 8 0 019 5a8 8 0 1010 10z'],
  flame:    ['#ff9a4d', 'M12 3c1 4 6 6 6 11a6 6 0 01-12 0c0-2 1-4 3-5 0 2 1 3 2 3 1-3-1-5 1-9z'],
  shield:   ['#7fb6ff', 'M12 3l8 3v6c0 5-3 8-8 9-5-1-8-4-8-9V6z'],
  heart:    ['#ff6b81', 'M12 20S4 15 4 9a4 4 0 018-1 4 4 0 018 1c0 6-8 11-8 11z'],
  coin:     ['#ffd23f', 'M12 3a9 9 0 100 18 9 9 0 000-18zm0 4l3 5-3 5-3-5z'],
  star:     ['#ffd27a', 'M12 3l2.7 5.8 6.3.7-4.700 4.3 1.3 6.200L12 17l-5.600 3 1.3-6.200L3 9.500l6.300-.7z'],
  trophy:   ['#ffd27a', 'M8 4h8v5a4 4 0 01-8 0zM8 6H4c0 3 2 4 4 4m8-4h4c0 3-2 4-4 4m-4 3v4m-4 3h8'],
  scroll:   ['#c9d6ff', 'M7 4h11v13a3 3 0 01-3 3H7a3 3 0 01-3-3v-1h11M9 8h6M9 12h6M7 4v12'],
  potion:   ['#ff7ab6', 'M10 3h4m-3 0v6l-5 8a3 3 0 002.500 4h7a3 3 0 002.500-4l-5-8V3M8 15h8'],
  sword:    ['#d7e3ff', 'M20 4l-1 4-9 9-3-3 9-9zM5 13l6 6M7 17l-3 3'],
  lock:     ['#7884a8', 'M6 11h12v9H6zM9 11V8a3 3 0 016 0v3'],
  check:    ['#5fe0a0', 'M4 12l5 5L20 6'],
  water:    ['#4db8ff', 'M12 3s7 7 7 12a7 7 0 01-14 0c0-5 7-12 7-12z'],
  sun:      ['#ffd27a', 'M12 8a4 4 0 100 8 4 4 0 000-8zm0-6v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10l2 2M5 19l2-2M17 7l2-2'],
  leaf:     ['#5fe0a0', 'M5 19C5 9 12 4 20 4c0 10-5 15-13 15zm0 0l8-8']
};
const icon = (name, size = 32) => {
  const [color, d] = ICON_PATHS[name] || ICON_PATHS.star;
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
};

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, v + amt)).toString(16).padStart(2, '0')).join('');
}
const RANK_COLORS = ['#8fa3bf', '#5fe0a0', '#4db8ff', '#a97bff', '#ffb648', '#ff4d6d'];

/* Décor : ciel selon l'heure, portail et horizon selon le palier */
function sceneSVG(idx) {
  const h = new Date().getHours();
  const sky = h < 6 || h >= 21 ? ['#050816', '#141b3d'] : h < 9 ? ['#27306b', '#e8956a'] : h < 17 ? ['#1d5fa8', '#8fcdf5'] : ['#2b2568', '#e2708a'];
  const horizon = [
    'M0 220h30v-30h24v30h20v-44h30v44h120v-36h26v36h22v-52h34v52h14v-24h20v24h20V300H0z',
    'M0 230l24-60 18 46 22-78 24 80 20-40 20 52h90l26-70 20 50 22-84 28 90 26-42 20 42V300H0z',
    'M0 240l70-130 50 90 50-120 60 110 40-60 90 110V300H0z',
    'M0 240h70v-80h16v20h14v-60l16-24 16 24v60h90v-90l16-30 16 30v90h14v-20h16v80h76V300H0z',
    'M0 250q40-30 80 0 30-40 70-6 40-44 90-4 40-30 80 0 20-16 40-6V300H0z'
  ][idx];
  let stars = '';
  for (let i = 0; i < 30; i++) stars += `<circle class="spark" style="animation-delay:${(i % 9) * 0.3}s" cx="${(i * 97) % 360}" cy="${(i * 41) % 130}" r="${i % 4 ? 0.8 : 1.4}" fill="#fff"/>`;
  const col = ['#4db8ff', '#5fe0a0', '#9fdcff', '#a97bff', '#ffd27a'][idx];
  return `<svg class="bg" viewBox="0 0 360 300" preserveAspectRatio="xMidYMax slice">
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs>
    <rect width="360" height="300" fill="url(#sky)"/>${stars}
    <g class="gate" fill="none" stroke="${col}"><ellipse cx="180" cy="150" rx="86" ry="118" stroke-width="3" opacity=".75"/><ellipse cx="180" cy="150" rx="74" ry="104" stroke-width="1" stroke-dasharray="6 10" opacity=".8"/><ellipse cx="180" cy="150" rx="98" ry="132" stroke-width="1" opacity=".3"/></g>
    <path d="${horizon}" fill="#0a0f22" opacity=".82"/><path d="M0 278h360v22H0z" fill="#070a16"/><path d="M0 278h360" stroke="${col}" opacity=".6"/></svg>`;
}
