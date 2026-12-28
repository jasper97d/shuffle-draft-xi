import { esc, card } from './parts.js';
import { DIFFICULTY } from '../core/ai.js';
import { TIMERS, DEFAULTS } from '../core/game.js';
import { isCup, cupRound } from '../core/league.js';
import { ERAS } from '../core/players.js';

const FLAG = '<svg viewBox="0 0 24 16" aria-hidden="true"><path fill="#fff" d="M0 0h24v16H0z"/><path fill="#ae1c28" d="M0 0h24v5.33H0z"/><path fill="#21468b" d="M0 10.67h24V16H0z"/></svg>';
const GLOBE = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="8" cy="8" r="7"/><path d="M1 8h14M8 1c-5 4.500-5 9.500 0 14M8 1c5 4.500 5 9.500 0 14"/></svg>';

const LEGS = [[0, 'Beker', 'knock-out'], [1, '7 duels', 'enkele ronde'], [2, '14 duels', 'uit en thuis']];
// De keuzes van de vorige keer; wat ontbreekt of niet meer bestaat, valt terug op de standaard.
export function choices(prefs) {
  const o = { ...DEFAULTS, ...prefs }, ok = { era: Object.hasOwn(ERAS, o.era), difficulty: Object.hasOwn(DIFFICULTY, o.difficulty), legs: LEGS.some(l => l[0] === o.legs), timer: TIMERS.includes(o.timer), injuries: typeof o.injuries === 'boolean', team: typeof o.team === 'string' && !!o.team.trim(), coach: typeof o.coach === 'string' && !!o.coach.trim() };
  return Object.fromEntries(Object.keys(DEFAULTS).map(k => [k, ok[k] ? o[k] : DEFAULTS[k]]));
}
// Wat er onder de uitklap gekozen is, ook leesbaar als die dicht zit.
export const advanced = o => [LEGS.find(l => l[0] === o.legs)[1], o.timer ? `${o.timer} seconden` : 'geen bedenktijd', o.injuries ? 'met blessures' : 'zonder blessures'].join(', ');

export function startView({ dbs, saved, savedError, fan, prefs }) {
  const o = choices(prefs), on = x => (x ? 'checked' : ''), over = saved?.phase === 'end';
  const where = saved && { draft: `ronde ${saved.round + 1} van ${saved.rounds}`, lineup: 'opstelling maken', league: saved.phase === 'league' && isCup(saved) ? (saved.done ? 'beker gespeeld' : cupRound(saved, saved.results.length)) : `speelronde ${Math.min(saved.results.length + 1, saved.fixtures.length)} van ${saved.fixtures.length}`, end: 'prijsuitreiking' }[saved.phase];
  return `<main class="start"><section class="intro">
    <h1>Shuffle Draft XI</h1>
    <p class="lead">Achttien sets van twintig spelers gaan de tafel rond. Je kiest er telkens één, en wie een ander al pakte ben je kwijt. Bouw een elftal dat klopt en win de competitie.</p>
    ${saved && !over ? `<button class="btn big" id="resume" data-act="resume">Verder met ${esc(saved.managers[0].team)}<small>${where}</small></button>` : ''}
    ${savedError ? `<p class="warn">${esc(savedError)}</p>` : ''}
    <form id="newgame" class="setup" autocomplete="off">
      <label>Teamnaam<input id="f-team" maxlength="22" value="${esc(o.team)}" required></label>
      <label>Jouw naam<input id="f-coach" maxlength="22" value="${esc(o.coach)}" required></label>
      <fieldset class="era"><legend>Spelers</legend>${[['Wereld', 'nu', 'altijd', GLOBE], ['Eredivisie', 'eredivisie', 'eretijd', FLAG]].map(([n, a, b, icon]) => `<div class="pool" role="group" aria-label="${n}"><span class="poolname">${icon}${n}</span><div class="seg">
        ${[[a, 'Van nu', '2026/2027'], [b, 'All-time', 'legendes op hun top']].map(([k, t, sub]) => `<label><input type="radio" name="era" id="e-${k}" value="${k}" ${on(k === o.era)} aria-label="${n}, ${t}"><span>${t}<small>${sub}</small></span></label>`).join('')}</div></div>`).join('')}</fieldset>
      <fieldset><legend>Niveau van de rivalen</legend><div class="seg">${Object.entries(DIFFICULTY).map(([k, d]) => `<label><input type="radio" name="diff" id="d-${k}" value="${k}" ${on(k === o.difficulty)}><span>${d.name}</span></label>`).join('')}</div></fieldset>
      <details class="adv"><summary>Geavanceerde opties<small id="advsum">${advanced(o)}</small></summary>
        <fieldset><legend>Competitie</legend><div class="seg">${LEGS.map(([v, t, sub]) => `<label><input type="radio" name="legs" id="l-${v}" value="${v}" ${on(v === o.legs)}><span>${t}<small>${sub}</small></span></label>`).join('')}</div></fieldset>
        <fieldset><legend>Bedenktijd per keuze</legend><div class="seg">${TIMERS.map(t => `<label><input type="radio" name="timer" id="t-${t}" value="${t}" ${on(t === o.timer)}><span>${t ? t + ' seconden' : 'Geen'}</span></label>`).join('')}</div></fieldset>
        <fieldset><legend>Blessures en schorsingen</legend><div class="seg"><label><input type="radio" name="inj" id="i-aan" value="1" ${on(o.injuries)}><span>Aan</span></label><label><input type="radio" name="inj" id="i-uit" value="0" ${on(!o.injuries)}><span>Uit</span></label></div></fieldset>
      </details>
      <button class="btn ${saved && !over ? 'ghost' : 'big'}" id="go">Start een nieuwe draft</button>
      ${over ? '<button type="button" class="link" id="resume" data-act="resume">Vorige prijsuitreiking bekijken</button>' : ''}
      <button type="button" class="link" id="loadcode" data-act="loadcode">Spelcode laden</button>
    </form></section>
    <section class="fan" aria-hidden="true">${fan.map((p, i) => card(p, { disabled: true, style: `--i:${i - 2}` })).join('')}</section>
    <p class="source">Wereld van nu: ${dbs.nu.list.length} spelers uit ${new Set(dbs.nu.list.map(p => p.league)).size} competities. Eredivisie van nu: ${dbs.eredivisie.list.length} spelers van de 18 clubs. Clubs volgens open-matchday en TopMarx (december 2026), ratings uit een eigen model op basis van transfermarkt-datasets (zomer 2026). All-time: ${dbs.altijd.list.length} wereldlegendes en ${dbs.eretijd.list.length} uit de Eredivisie, met de hand gekozen en beoordeeld. Over die cijfers mag je het oneens zijn.</p>
  </main>`;
}
