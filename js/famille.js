'use strict';
/* Onglet Famille : la progression de chacun. Les parties sont gardées par le PC qui a créé les liens. */
let FAMILY = null;
async function loadFamily() {
  let next; try { next = await window.api.family(); } catch { return; }       // PC éteint : on garde le dernier état
  if (JSON.stringify(next) === JSON.stringify(FAMILY)) return;
  FAMILY = next;
  if (UI.tab === 'famille' && !document.activeElement?.matches('input, select') && !document.querySelector('.fam details[open]')) renderAll();
}
function startFamily() {
  if (!window.api?.family) return;                                             // copie autonome : pas de PC à interroger
  TABS.splice(TABS.findIndex(t => t[0] === 'reglages'), 0, ['famille', 'Famille', 'heart']);
  loadFamily(); setInterval(() => { if (UI.tab === 'famille' && !document.hidden) loadFamily(); }, 5000);
}
RENDERERS.famille = () => {
  const pc = !!window.api?.familyAdd, list = [...(FAMILY || [])].sort((a, b) => (b.level || 0) - (a.level || 0) || (b.streak || 0) - (a.streak || 0));
  const card = p => {
    const s = MODELS.find(m => m.id === p.skin), key = s?.key || (p.skin === 'perso' ? null : MODELS[0]?.key);
    const pic = p.started && !p.hidden && key ? `<img src="${p.me && s?.face || `img/tenues/${esc(key)}.webp`}" alt="">` : icon('shield', 40);
    const info = !p.started ? '<span class="dim">N’a pas encore commencé.</span>' : p.hidden ? '<span class="dim">Progression non partagée.</span>'
      : `${bar(p.done, p.total || 1, 'xp', p.total ? `Aujourd’hui : ${p.done}/${p.total}` : 'Repos aujourd’hui')}
        <div class="fam-week" title="7 derniers jours">${p.week.map(v => `<i><u class="${v >= 80 ? 'ok' : ''}" style="height:${v || 0}%"></u></i>`).join('')}</div>`;
    const stats = p.started && !p.hidden ? `<span>Niveau ${p.level} · ${esc(TIERS[tierOf(p.level)].name)}</span><span>Série : ${p.streak} jour(s)</span><span>Record : ${p.best}</span>` : '';
    return `<div class="panel fam-card ${p.me ? 'me' : ''}"><div class="fam-pic">${pic}</div>
      <div class="fam-info"><div class="fam-top"><b>${esc(p.name)}${p.me ? ' (toi)' : ''}</b>${stats}</div>${info}</div>
      ${p.link !== undefined && !p.me ? `<details><summary>Son lien</summary>${p.link ? `<div class="phone-link"><div>${qrSVG(p.link)}</div><p style="user-select:all;word-break:break-all">${esc(p.link)}</p></div><p class="dim">À ouvrir sur son téléphone ou son ordinateur, sur le même Wi-Fi, avec le jeu ouvert sur ce PC.</p>` : '<p>Aucun réseau détecté.</p>'}
        <button class="btn sm ghost" data-act="familyRemove" data-id="${esc(p.id)}" data-name="${esc(p.name)}">RETIRER</button></details>` : ''}</div>`;
  };
  return `<div class="fam">
    ${pc ? `<div class="panel form"><h2>${icon('heart', 22)} MA FAMILLE</h2><p>Chacun a sa partie et son lien, sans rien installer. Tout le monde voit le niveau, la série et l'avancement des autres, jamais le nom de leurs missions.</p>
      <div class="btns"><input id="fam-name" type="text" maxlength="14" placeholder="Prénom"><button class="btn gold" data-act="familyAdd">AJOUTER</button></div></div>` : ''}
    ${list.map(card).join('') || '<div class="panel"><p>Chargement…</p></div>'}
    <div class="panel form"><label class="set"><input type="checkbox" data-set="shareFamily" ${S.settings.shareFamily === false ? '' : 'checked'}> Montrer ma progression à ma famille</label></div></div>`;
};
ACT.familyAdd = () => {
  const name = $('#fam-name').value;
  window.api.familyAdd(name).then(err => { if (err) { Sfx.err(); return toast(err, 'bad'); } document.activeElement?.blur(); Sfx.done(); toast('Ajouté ! Ouvre « Son lien » pour le partager.', 'gold'); return loadFamily(); });
  return 'norender';
};
ACT.familyRemove = d => {
  if (confirm(`Retirer ${d.name} ? Son lien ne marchera plus. Sa partie reste enregistrée sur ce PC.`)) window.api.familyRemove(d.id).then(() => { document.querySelectorAll('.fam details[open]').forEach(e => { e.open = false; }); return loadFamily(); });
  return 'norender';
};
