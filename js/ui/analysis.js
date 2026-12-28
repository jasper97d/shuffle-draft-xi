import { esc, bar, fmt } from './parts.js';
import { assistant } from '../core/analysis.js';
import { isCup, reached } from '../core/league.js';

export function assistantHtml(st, db, q, ui) {
  const a = assistant(st, db); ui.tips = a?.tips || [];
  const n = st.lineups[0].players.filter(Boolean).length;
  if (!a) return `<h2>Je assistent</h2><p>Nog ${11 - n} ${n === 10 ? 'plek' : 'plekken'} te vullen. Zodra er elf staan, vergelijk ik ons met de andere zeven teams.</p>`;
  const row = (label, k) => `<div class="rk">${bar(label, q[k])}<small>${a.ranks[k]}e van 8</small></div>`;
  return `<h2>Je assistent</h2><p class="say">${a.head} <span>${esc(a.sum)}</span></p>
    ${a.tips.map((t, i) => `<div class="tip"><p>${esc(t.text)}</p><button class="btn ghost" id="tip${i}" data-act="tip" data-i="${i}">Doe dit</button></div>`).join('')}
    <ul class="notes">${a.notes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <h3>Sterkte ${fmt(q.overall)}</h3>${row('Aanval', 'att')}${row('Middenveld', 'mid')}${row('Verdediging', 'def')}${row('Keeper', 'gk')}`;
}
export function mediaHtml(st, end = false) {
  if (!st.media) return '';
  const nm = m => esc(st.managers[m].team);
  const real = end || null;
  return `<section class="media"><h2>${end ? 'Hadden de media gelijk?' : 'Voorspelling van de media'}</h2>${end ? '' : '<p class="hint">Meningen vooraf, geen invloed op het veld. Elke wedstrijd wordt los gespeeld.</p>'}<div class="press">${st.media.map(x => {
    const mine = x.rank.indexOf(0) + 1, champ = real?.[0], my = real && real.indexOf(0) + 1;
    return `<article><h3>${esc(x.name)}<small>${esc(x.kind)}</small></h3>${end
      ? isCup(st) ? `<p><b>${x.rank[0] === champ ? 'Bekerwinnaar goed voorspeld.' : `Tipte ${nm(x.rank[0])}, maar die ${reached(st, x.rank[0])}.`}</b> Jou zetten ze op plek ${mine}, en je ${reached(st, 0)}.</p>` : `<p><b>${x.rank[0] === champ ? 'Kampioen goed voorspeld.' : `Tipte ${nm(x.rank[0])}, dat werd ${real.indexOf(x.rank[0]) + 1}e.`}</b> Jou zetten ze op plek ${mine}, je werd ${my}e.</p>`
      : `<p class="call"><b>${mine}e</b> voor ${nm(0)}</p><p>${esc(x.text)}</p><ol>${x.rank.slice(0, 3).map(m => `<li class="${m ? '' : 'me'}">${nm(m)}</li>`).join('')}</ol>`}</article>`; }).join('')}</div></section>`;
}
