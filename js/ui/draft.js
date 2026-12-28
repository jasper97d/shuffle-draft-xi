import { esc, card, badge, shirt, pitch, fmt, short, dialog } from './parts.js';
import { LINES, LINE_OF, LINE_NAMES, FORMATIONS, ATTRS, ATTR_NAMES } from '../core/positions.js';
import { squadOf, owners, roundDone, setOf, roundOf } from '../core/draft.js';
import { missing, mayPick, fills, freePicks, lineCounts, REQUIRED } from '../core/squad.js';
import { bestFor } from '../core/lineup.js';
import { PERSONAS } from '../core/ai.js';
import { ERAS } from '../core/players.js';

const MIN = { GK: 2, DEF: 5, MID: 4, ATT: 3 };
const SORT = { ovr: ['Rating', (a, b) => b.ovr - a.ovr], gain: ['Winst voor mijn elf', null], pot: ['Potentie', (a, b) => b.pot - a.pot], age: ['Jongste eerst', (a, b) => a.age - b.age], vers: ['Meeste posities', (a, b) => b.pos.length - a.pos.length || b.ovr - a.ovr] };
const needText = l => { const c = {}; l.forEach(s => { c[s.key] = (c[s.key] || 0) + 1; }); return Object.entries(c); };
const NEED_LABEL = { 'CM/DM': 'CM of DM', MID: 'middenvelder' };

export function gainOf(squad, p, f) { const repl = 70 + Math.min(0, p.shift); return Math.max(0, bestFor([...squad, p], f, { repl }).total - bestFor(squad, f, { repl }).total) / 11; }

export function squadPanel(st, db, m, ui) {
  const sq = squadOf(st, db, m), f = m === 0 ? ui.formation : bestForm(sq, st.managers[m].prefer), b = bestFor(sq, f, { repl: 40 });
  const need = missing(sq), c = lineCounts(sq), bench = sq.filter(p => !b.players.includes(p)), kit = st.managers[m].kit;
  return `<div class="squad"><div class="squadhead"><h2>${m === 0 ? 'Jouw selectie' : 'Selectie'} <span>${sq.length}/${st.rounds}</span></h2>
    ${m === 0 ? `<select id="planform" aria-label="Formatie op het veld">${Object.keys(FORMATIONS).map(x => `<option ${x === f ? 'selected' : ''}>${x}</option>`).join('')}</select>` : `<span>${f}</span>`}</div>
    ${pitch(f, b.players.map(p => ({ p, cls: p && p.id === ui.fresh ? 'pop' : '' })), kit)}
    <div class="counts">${LINES.map(l => `<div class="${c[l] >= MIN[l] ? 'done' : ''}"><b>${c[l]}</b><span>${LINE_NAMES[l]}, min. ${MIN[l]}</span></div>`).join('')}</div>
    <div class="need">${need.length ? `<b>Nog verplicht</b> ${needText(need).map(([k, n]) => `<span class="chip">${n > 1 ? n + '× ' : ''}${NEED_LABEL[k] || k}</span>`).join('')}` : '<b>Alle verplichte posities zijn gevuld.</b>'}
      ${sq.length < st.rounds ? `<p>${freePicks(sq) > 0 ? `Van je resterende ${st.rounds - sq.length} keuzes zijn er ${freePicks(sq)} vrij.` : 'Geen vrije keuzes meer: elke keuze moet nu een gat vullen.'}</p>` : ''}</div>
    ${bench.length ? `<ul class="bench">${bench.map(p => `<li>${p.pos.map((x, i) => badge(x, i ? 'sec' : '')).join('')}<span>${esc(p.name)}</span><b>${p.ovr}</b></li>`).join('')}</ul>` : ''}</div>`;
}
const bestForm = (sq, pref) => pref || '4-3-3';

const clockText = n => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
export function tickClock(st) {
  const e = document.getElementById('clock'); if (!e) return;
  e.textContent = clockText(st.left); e.parentElement.classList.toggle('hurry', st.left <= 10);
}
const clockHtml = st => `<p class="clk ${st.left <= 10 ? 'hurry' : ''}" title="Is de tijd om, dan wordt je aangeklikte speler gekozen, of anders het beste voorstel">Nog <b id="clock">${clockText(st.left)}</b></p>`;
const header = (st, status, go) => `<header class="bar1"><div class="round"><b>Ronde ${st.round + 1}</b> van ${st.rounds}<div class="pips">${Array.from({ length: st.rounds }, (_, i) => `<i class="${i < st.round ? 'd' : i === st.round ? 'n' : ''}"></i>`).join('')}</div></div>
  <p class="status ${go ? 'go' : ''}" role="status">${status}</p>${menu()}</header>`;

export function draftView(st, db, ui) {
  if (roundDone(st)) return recapView(st, db, ui);
  const own = owners(st), when = new Map(st.picks.map(k => [k.p, k.r])), mine = squadOf(st, db, 0), set = setOf(st, 0), f = ui.filter;
  let list = st.sets[set].map(db.get);
  const gone = list.filter(p => own.has(p.id)).length, needNow = new Set(list.filter(p => fills(mine, p)).map(p => p.id));
  if (f === 'need') list = list.filter(p => needNow.has(p.id)); else if (f !== 'all') list = list.filter(p => p.pos.some(x => LINE_OF[x] === f || x === f));
  if (ui.hideTaken) list = list.filter(p => !own.has(p.id));
  if (ui.sort === 'gain') { const g = new Map(list.map(p => [p.id, gainOf(mine, p, ui.formation)])); list.sort((a, b) => g.get(b.id) - g.get(a.id) || b.ovr - a.ovr); } else list.sort(SORT[ui.sort][1]);
  const sel = ui.selected && !own.has(ui.selected) ? db.get(ui.selected) : null;
  return `<main class="draft">${header(st, `Set ${set + 1}`, true)}
    <p class="setinfo">${gone ? `${gone} van de 20 spelers ${gone > 1 ? 'zijn' : 'is'} al weg, gekozen door managers die deze set eerder hadden.` : 'Jij bent de eerste die deze set opent. Alle 20 spelers zijn er nog.'} Je ziet elke set maar één keer.${ui.skipRecap ? ' <button class="link" id="recapon" data-act="recapon">Toon weer wie wat koos</button>' : ''}</p>
    <ol class="order" aria-label="Managers">${st.managers.map((mg, m) => `<li class="${m === 0 ? 'now' : ''}"><button data-act="rival" data-m="${m}" id="r${m}">${shirt(mg.kit)}<span><b>${esc(mg.team)}</b><small>heeft set ${setOf(st, m) + 1}</small></span></button></li>`).join('')}</ol>
    <div class="cols"><section class="deck"><div class="tools">
        <div class="filters" role="group" aria-label="Filter op positie">${[['all', 'Alle'], ['need', 'Vult een gat'], ['GK', 'Keepers'], ['DEF', 'Verdediging'], ['MID', 'Middenveld'], ['ATT', 'Aanval']].map(([k, n]) => `<button id="flt-${k}" data-act="filter" data-k="${k}" aria-pressed="${f === k}">${n}</button>`).join('')}
        <select id="posfilter" aria-label="Precieze positie"><option value="all">Positie</option>${['RB', 'LB', 'CB', 'RWB', 'LWB', 'DM', 'CM', 'AM', 'RW', 'LW', 'ST'].map(x => `<option ${f === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
        <div class="right"><label class="sort">Sorteer <select id="sort">${Object.entries(SORT).filter(([k]) => k !== 'pot' || !ERAS[db.era].old).map(([k, [n]]) => `<option value="${k}" ${ui.sort === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="chk"><input type="checkbox" id="hidetaken" ${ui.hideTaken ? 'checked' : ''}> Verberg gekozen</label></div></div>
      <div class="cards ${ui.deal ? 'deal' : ''}">${list.map((p, i) => {
        const o = own.get(p.id), taken = o !== undefined, blocked = !taken && !mayPick(mine, p, st.rounds);
        const after = taken ? `<div class="stamp" style="--k:${st.managers[o].kit[0]}">Weg in ronde ${when.get(p.id) + 1}<b>${esc(st.managers[o].team)}</b></div>`
          : `<div class="foot">${blocked ? '<span>Vult geen gat</span>' : needNow.has(p.id) ? '<span class="fill">Vult gat</span>' : '<span></span>'}<button class="cmp" id="cmp${p.id}" data-act="compare" data-id="${p.id}" aria-pressed="${ui.compare.includes(p.id)}">Vergelijk</button></div>`;
        return card(p, { cls: `${taken ? 'taken' : ''} ${blocked ? 'blocked' : ''} ${ui.selected === p.id ? 'sel' : ''}`, selected: ui.selected === p.id, disabled: taken || blocked, after, style: `--n:${i}` });
      }).join('') || '<p class="none">Geen speler in deze set past bij dit filter. <button class="link" data-act="filter" data-k="all">Toon alle spelers</button></p>'}</div></section>
      <aside>${squadPanel(st, db, 0, ui)}</aside></div>
    <footer class="action">${st.settings.timer ? clockHtml(st) : ''}${sel ? pickBar(sel, mine, ui, needNow) : '<p>Klik op een kaart om een speler te bekijken.</p>'}
      ${ui.compare.length ? `<button class="btn ghost" id="docompare" data-act="showcompare">Vergelijk (${ui.compare.length})</button>` : ''}</footer></main>`;
}

// Overzicht na elke ronde: wie koos wie, en uit welke set.
function recapView(st, db, ui) {
  const rows = st.picks.filter(k => k.r === st.round).sort((a, b) => a.m - b.m), last = st.round + 1 === st.rounds;
  return `<main class="draft">${header(st, 'Zo koos iedereen', false)}
    <div class="cols"><section><ol class="recap ${ui.deal ? 'deal' : ''}">${rows.map((k, i) => {
      const p = db.get(k.p), mg = st.managers[k.m], seen = k.m !== 0 && roundOf(st, 0, k.s) < st.round;
      return `<li class="${k.m === 0 ? 'me' : ''}" style="--n:${i * 3}"><button class="tm" data-act="rival" data-m="${k.m}" id="r${k.m}">${shirt(mg.kit)}<b>${esc(mg.team)}</b></button>
        <div class="pk"><span class="ovr">${p.ovr}</span><div><b class="nm">${esc(p.name)}</b><span class="from">Set ${k.s + 1}${seen ? `, liet jij liggen in ronde ${roundOf(st, 0, k.s) + 1}` : ''}</span></div></div>
        <div class="inf">${p.pos.map((x, j) => badge(x, j ? 'sec' : '')).join('')}<small>${esc(p.club)}</small></div></li>`; }).join('')}</ol></section>
      <aside>${squadPanel(st, db, 0, ui)}</aside></div>
    <footer class="action">${last ? '' : `<label class="chk"><input type="checkbox" id="skiprecap" ${ui.skipRecap ? 'checked' : ''}> Laat dit overzicht deze sessie niet meer zien</label>`}<p>${ui.auto ? 'Je tijd was om, er is voor je gekozen.' : last ? 'De draft zit erop.' : `Hierna krijg je set ${setOf(st, 0, st.round + 1) + 1}.`}</p><button class="btn" id="next" data-act="next">${last ? 'Naar je opstelling' : `Open set ${setOf(st, 0, st.round + 1) + 1}`}</button></footer></main>`;
}
function pickBar(p, mine, ui, need) {
  const g = gainOf(mine, p, ui.formation);
  return `<p>${p.pos.map((x, i) => badge(x, i ? 'sec' : '')).join('')} <b>${esc(p.name)}</b> ${need.has(p.id) ? 'vult een verplicht gat' : 'komt bovenop je verplichte posities'}${g > 0.05 ? `, basiself +${fmt(g)}` : ', bank'}</p><button class="btn" id="pick" data-act="pick">Kies ${esc(short(p.name))}</button>`;
}
export const menu = () => `<nav class="menu"><button class="link" data-act="code" id="m-code">Spelcode</button><button class="link" data-act="help" id="m-help">Uitleg</button><button class="link" data-act="home" id="m-home">Menu</button></nav>`;

export function compareDialog(ids, st, db, ui) {
  const ps = ids.map(db.get), mine = squadOf(st, db, 0), rows = [['Rating', p => p.ovr], ['Potentie', p => p.pot], ['Leeftijd', p => p.age, -1], ['Lengte (cm)', p => p.height ?? 'onbekend'], ['Winst basiself', p => +gainOf(mine, p, ui.formation).toFixed(1)], ['Goals 26/27', p => p.season?.[1] ?? 'onbekend'], ['Assists 26/27', p => p.season?.[2] ?? 'onbekend'], ].filter(([, f]) => !ps[0].peak || ps.some(p => f(p) !== null && f(p) !== 'onbekend')).filter(([n]) => !ps[0].peak || n !== 'Potentie').map(r => (ps[0].peak && r[0] === 'Leeftijd' ? ['Leeftijd in topjaar', r[1], -1] : r)).concat(ps[0].peak ? [['Topjaar', p => p.peak, NaN]] : [], ATTRS.filter(k => k !== 'gk' || ps.some(p => p.pos[0] === 'GK')).map(k => [ATTR_NAMES[k], p => p.at[k]]));
  dialog(`<h2>Vergelijken</h2><div class="scroll"><table class="cmpt"><thead><tr><th></th>${ps.map(p => `<th>${esc(p.name)}<br>${p.pos.map((x, i) => badge(x, i ? 'sec' : '')).join('')}</th>`).join('')}</tr></thead><tbody>${rows.map(([n, f, d = 1]) => { const v = ps.map(f), best = d * Math.max(...v.filter(x => typeof x === 'number').map(x => d * x)); return `<tr><th>${n}</th>${v.map(x => `<td class="${ps.length > 1 && x === best ? 'best' : ''}">${String(x).replace('.', ',')}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div><button class="link" data-act="clearcompare">Vergelijking wissen</button>`);
}
export function rivalDialog(m, st, db, ui) {
  const mg = st.managers[m], P = mg.human ? null : PERSONAS[mg.persona], sq = squadOf(st, db, m), avg = sq.length ? sq.reduce((s, p) => s + p.ovr, 0) / sq.length : 0;
  const log = st.picks.filter(k => k.m === m).reverse();
  dialog(`<div class="rhead">${shirt(mg.kit)}<div><h2>${esc(mg.team)}</h2><p>${esc(mg.name)}${P ? `, ${P.name.toLowerCase()}. ${P.blurb}` : ''}${sq.length ? ` Gemiddelde rating ${fmt(avg)}.` : ''}</p></div></div>
    <div class="two">${squadPanel(st, db, m, ui)}${log.length ? `<div><h3>Keuzes tot nu toe</h3><ul class="bench">${log.map(k => { const p = db.get(k.p); return `<li>${badge(p.pos[0])}<span>${esc(p.name)}</span><small>ronde ${k.r + 1}, set ${k.s + 1}</small><b>${p.ovr}</b></li>`; }).join('')}</ul></div>` : ''}</div>`, 'wide');
}
