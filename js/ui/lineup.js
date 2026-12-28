import { esc, badge, pitch, shirt, short, dialog } from './parts.js';
import { FORMATIONS, canPlay, ratingAt, LINE_OF, LINES, POS_NAMES } from '../core/positions.js';
import { squadOf } from '../core/draft.js';
import { rateXI, toXI, bestFor } from '../core/lineup.js';
import { menu } from './draft.js';
import { assistantHtml } from './analysis.js';

export function lineupView(st, db, ui) {
  const sq = squadOf(st, db, 0), L = st.lineups[0], slots = FORMATIONS[L.formation], players = L.players.map(id => id && db.get(id));
  const n = players.filter(Boolean).length, q = rateXI(toXI(players, L.formation)), held = ui.held && db.get(ui.held), league = st.phase === 'league';
  const cells = players.map((p, i) => ({ p, r: p && Math.round(ratingAt(p, slots[i].pos)), cls: `${held ? (canPlay(held, slots[i].pos) ? 'can' : 'cannot') : ''} ${p && ui.held === p.id ? 'held' : ''} ${p && st.out[p.id] ? 'out' : ''}` }));
  const bench = sq.filter(p => !L.players.includes(p.id)).sort((a, b) => LINES.indexOf(LINE_OF[a.pos[0]]) - LINES.indexOf(LINE_OF[b.pos[0]]) || b.ovr - a.ovr);
  const forms = Object.keys(FORMATIONS).map(f => { const b = bestFor(sq, f, { repl: 0 }); return { f, ok: !b.players.includes(null) }; });
  return `<main class="lineup"><header class="bar1"><h1>${league ? 'Opstelling wijzigen' : 'Kies je basiself'}</h1>${menu()}</header>
    <div class="forms" role="group" aria-label="Formatie">${forms.map(({ f, ok }) => `<button id="f${f}" data-act="formation" data-f="${f}" aria-pressed="${f === L.formation}" ${ok ? '' : 'class="part" title="Je selectie kan deze formatie niet volledig vullen"'}>${f}</button>`).join('')}</div>
    <div class="cols3"><section class="reserves"><h2>Reserves</h2><p class="hint">Tik op een plek op het veld en kies wie daar speelt. Tikken op een reserve of slepen kan ook.</p>
      <ul data-drop="bench">${bench.map(p => `<li><button class="res ${ui.held === p.id ? 'held' : ''}" id="p${p.id}" data-act="where" data-id="${p.id}">${p.pos.map((x, i) => badge(x, i ? 'sec' : '')).join('')}<span>${esc(p.name)}${st.out[p.id] ? `<small>${st.out[p.id].why}, nog ${st.out[p.id].n}</small>` : ''}</span><b>${p.ovr}</b></button></li>`).join('') || '<li>Iedereen staat op het veld.</li>'}</ul></section>
      <section class="field">${pitch(L.formation, cells, st.managers[0].kit, { interactive: true })}</section>
      <section class="quality">${assistantHtml(st, db, q, ui)}</section></div>
    <footer class="action"><p><b>${n}/11</b> opgesteld</p><button class="link" id="clear" data-act="clearxi">Leegmaken</button><button class="btn ghost" id="auto" data-act="auto">Vul aan</button><button class="btn" id="confirm" data-act="confirm" ${n === 11 ? '' : 'disabled'}>${league ? 'Opslaan' : 'Start de competitie'}</button></footer></main>`;
}

// Keuzevenster bij een plek: iedereen die daar kan spelen, met zijn rating op die plek.
export function slotDialog(st, db, slot) {
  const L = st.lineups[0], pos = FORMATIONS[L.formation][slot].pos, cur = L.players[slot];
  const opts = squadOf(st, db, 0).filter(p => canPlay(p, pos)).sort((a, b) => ratingAt(b, pos) - ratingAt(a, pos));
  const row = p => { const at = L.players.indexOf(p.id), away = st.out[p.id];
    return `<li><button class="res ${p.id === cur ? 'held' : ''}" data-act="put" data-id="${p.id}" data-slot="${slot}">${p.pos.map((x, i) => badge(x, i ? 'sec' : '')).join('')}<span>${esc(p.name)}<small>${away ? `${away.why}, nog ${away.n}` : p.id === cur ? 'staat hier nu' : at >= 0 ? `staat nu op ${FORMATIONS[L.formation][at].pos}` : 'reserve'}</small></span><b>${Math.round(ratingAt(p, pos))}</b></button></li>`; };
  dialog(`<h2>Wie speelt ${POS_NAMES[pos].toLowerCase()}?</h2><ul class="choose">${opts.map(row).join('') || '<li>Je hebt niemand die hier kan spelen. Kies een andere formatie.</li>'}</ul>${cur ? `<button class="link" data-act="unput" data-slot="${slot}">Maak deze plek leeg</button>` : ''}`, 'sheet');
}
// Keuzevenster bij een reserve: alle plekken waar deze speler terechtkan.
export function whereDialog(st, db, pid) {
  const L = st.lineups[0], p = db.get(pid), spots = FORMATIONS[L.formation].map((s, i) => ({ ...s, i })).filter(s => canPlay(p, s.pos));
  dialog(`<h2>Waar speelt ${esc(p.name)}?</h2><ul class="choose">${spots.map(s => { const c = L.players[s.i] && db.get(L.players[s.i]);
    return `<li><button class="res" data-act="put" data-id="${pid}" data-slot="${s.i}">${badge(s.pos)}<span>${POS_NAMES[s.pos]}<small>${c ? `in plaats van ${esc(c.name)} (${Math.round(ratingAt(c, s.pos))})` : 'plek is vrij'}</small></span><b>${Math.round(ratingAt(p, s.pos))}</b></button></li>`; }).join('') || `<li>In een ${L.formation} is er geen plek voor deze speler.</li>`}</ul>`, 'sheet');
}

// Zet een speler op een plek; wie er stond ruilt als dat kan, anders gaat hij naar de bank.
export function place(st, db, pid, slot) {
  const L = st.lineups[0], slots = FORMATIONS[L.formation], p = db.get(pid);
  if (!canPlay(p, slots[slot].pos)) return `${p.name} kan niet als ${slots[slot].pos} spelen.`;
  const from = L.players.indexOf(pid), other = L.players[slot];
  if (from === slot) return null;
  L.players[slot] = pid;
  if (from >= 0) L.players[from] = other && canPlay(db.get(other), slots[from].pos) ? other : null;
  return null;
}
export function autoFill(st, db) {
  const L = st.lineups[0], sq = squadOf(st, db, 0).filter(p => !st.out[p.id]), keep = L.players;
  const free = sq.filter(p => !keep.includes(p.id));
  // Vul alleen lege plekken; lukt dat niet volledig, dan de hele formatie opnieuw.
  const open = keep.map((x, i) => (x ? -1 : i)).filter(i => i >= 0), slots = FORMATIONS[L.formation];
  for (const i of open) { const c = free.filter(p => !L.players.includes(p.id) && canPlay(p, slots[i].pos)).sort((a, b) => ratingAt(b, slots[i].pos) - ratingAt(a, slots[i].pos))[0]; if (c) L.players[i] = c.id; }
  if (open.length === 11 || L.players.includes(null)) L.players = bestFor(sq, L.formation, { repl: 0 }).players.map(p => p && p.id);
  return L.players.includes(null) ? 'Je selectie kan deze formatie niet volledig vullen. Kies een andere.' : null;
}
export function setFormation(st, db, f) {
  const L = st.lineups[0], cur = L.players.filter(Boolean).map(id => db.get(id));
  L.players = bestFor(cur, f, { repl: 0 }).players.map(p => p && p.id); L.formation = f;
}
// Slepen met muis, pen of vinger.
export function dragging(root, { getState, onDrop, onStart }) {
  let d = null;
  root.addEventListener('pointerdown', e => {
    const b = e.target.closest('.res, .spot.full'); if (!b || !root.querySelector('.lineup') || e.button) return;
    d = { x: e.clientX, y: e.clientY, id: b.dataset.id ? +b.dataset.id : getState().lineups[0].players[+b.dataset.slot], ghost: null, touch: e.pointerType === 'touch', res: b.classList.contains('res') };
  });
  addEventListener('pointermove', e => {
    if (!d || !d.id) return;
    if (!d.ghost) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return;
      d.ghost = document.createElement('div'); d.ghost.className = 'dragged'; d.ghost.innerHTML = onStart(d.id); document.body.append(d.ghost);
    }
    d.ghost.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
    const o = document.elementFromPoint(e.clientX, e.clientY)?.closest('.spot');
    root.querySelectorAll('.spot.over').forEach(x => x !== o && x.classList.remove('over')); o?.classList.add('over');
  });
  const end = e => {
    if (!d) return; const x = d; d = null; if (!x.ghost) return; x.ghost.remove();
    const t = e.type === 'pointerup' ? document.elementFromPoint(e.clientX, e.clientY) : null;
    const eat = ev => { ev.stopPropagation(); ev.preventDefault(); };      // de klik die bij het loslaten hoort telt niet
    addEventListener('click', eat, true);
    setTimeout(() => { removeEventListener('click', eat, true); onDrop(x.id, t?.closest('.spot')?.dataset.slot, !!t?.closest('.reserves')); }, 0);
  };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
}
export const ghostHtml = (p, kit) => `${shirt(kit, p.ovr)}<span>${esc(short(p.name))}</span>`;
