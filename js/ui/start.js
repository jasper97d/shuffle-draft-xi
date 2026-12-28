import { esc, card } from './parts.js';
import { DIFFICULTY } from '../core/ai.js';
import { TIMERS } from '../core/game.js';

const FLAG = '<svg viewBox="0 0 24 16" aria-hidden="true"><path fill="#fff" d="M0 0h24v16H0z"/><path fill="#ae1c28" d="M0 0h24v5.33H0z"/><path fill="#21468b" d="M0 10.67h24V16H0z"/></svg>';
const GLOBE = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="8" cy="8" r="7"/><path d="M1 8h14M8 1c-5 4.500-5 9.500 0 14M8 1c5 4.500 5 9.500 0 14"/></svg>';

export function startView({ dbs, saved, savedError, fan }) {
  const where = saved && { draft: `ronde ${saved.round + 1} van ${saved.rounds}`, lineup: 'opstelling maken', league: `speelronde ${Math.min(saved.results.length + 1, saved.fixtures.length)} van ${saved.fixtures.length}`, end: 'prijsuitreiking' }[saved.phase];
  return `<main class="start"><section class="intro">
    <h1>Shuffle Draft XI</h1>
    <p class="lead">Achttien sets van twintig spelers gaan de tafel rond. Je kiest er telkens één, en wie een ander al pakte ben je kwijt. Bouw een elftal dat klopt en win de competitie.</p>
    ${saved ? `<button class="btn big" id="resume" data-act="resume">Verder met ${esc(saved.managers[0].team)}<small>${where}</small></button>` : ''}
    ${savedError ? `<p class="warn">${esc(savedError)}</p>` : ''}
    <form id="newgame" class="setup" autocomplete="off">
      <label>Teamnaam<input id="f-team" maxlength="22" value="Mijn XI" required></label>
      <label>Jouw naam<input id="f-coach" maxlength="22" value="Coach" required></label>
      <fieldset class="era"><legend>Spelers</legend>${[['Wereld', 'nu', 'altijd', GLOBE], ['Eredivisie', 'eredivisie', 'eretijd', FLAG]].map(([n, a, b, icon]) => `<div class="pool" role="group" aria-label="${n}"><span class="poolname">${icon}${n}</span><div class="seg">
        ${[[a, 'Van nu', '2026/2027'], [b, 'All-time', 'legendes op hun top']].map(([k, t, sub]) => `<label><input type="radio" name="era" id="e-${k}" value="${k}" ${k === 'nu' ? 'checked' : ''} aria-label="${n}, ${t}"><span>${t}<small>${sub}</small></span></label>`).join('')}</div></div>`).join('')}</fieldset>
      <fieldset><legend>Niveau van de rivalen</legend><div class="seg">${Object.entries(DIFFICULTY).map(([k, d]) => `<label><input type="radio" name="diff" id="d-${k}" value="${k}" ${k === 'normaal' ? 'checked' : ''}><span>${d.name}</span></label>`).join('')}</div></fieldset>
      <fieldset><legend>Competitie</legend><div class="seg"><label><input type="radio" name="legs" id="l-1" value="1" checked><span>7 duels</span></label><label><input type="radio" name="legs" id="l-2" value="2"><span>14, uit en thuis</span></label></div></fieldset>
      <fieldset><legend>Bedenktijd per keuze</legend><div class="seg">${TIMERS.map(t => `<label><input type="radio" name="timer" id="t-${t}" value="${t}" ${t === 60 ? 'checked' : ''}><span>${t ? t + ' sec' : 'Geen'}</span></label>`).join('')}</div></fieldset>
      <fieldset><legend>Blessures en schorsingen</legend><div class="seg"><label><input type="radio" name="inj" id="i-aan" value="1" checked><span>Aan</span></label><label><input type="radio" name="inj" id="i-uit" value="0"><span>Uit</span></label></div></fieldset>
      <button class="btn ${saved ? 'ghost' : 'big'}" id="go">Start een nieuwe draft</button>
      <button type="button" class="link" id="loadcode" data-act="loadcode">Spelcode laden</button>
    </form></section>
    <section class="fan" aria-hidden="true">${fan.map((p, i) => card(p, { disabled: true, style: `--i:${i - 2}` })).join('')}</section>
    <p class="source">Wereld van nu: ${dbs.nu.list.length} spelers uit ${new Set(dbs.nu.list.map(p => p.league)).size} competities. Eredivisie van nu: ${dbs.eredivisie.list.length} spelers van de 18 clubs. Clubs volgens open-matchday en TopMarx (december 2026), ratings uit een eigen model op basis van transfermarkt-datasets (zomer 2026). All-time: ${dbs.altijd.list.length} wereldlegendes en ${dbs.eretijd.list.length} uit de Eredivisie, met de hand gekozen en beoordeeld. Over die cijfers mag je het oneens zijn.</p>
  </main>`;
}
