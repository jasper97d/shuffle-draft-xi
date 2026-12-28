import { esc, card } from './parts.js';
import { DIFFICULTY } from '../core/ai.js';
import { TIMERS } from '../core/game.js';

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
      <fieldset class="era"><legend>Spelers</legend><div class="seg"><label><input type="radio" name="era" id="e-nu" value="nu" checked><span>Van nu<small>seizoen 2025/26</small></span></label><label><input type="radio" name="era" id="e-eredivisie" value="eredivisie"><span>Eredivisie<small>alle 18 clubs</small></span></label><label><input type="radio" name="era" id="e-altijd" value="altijd"><span>All time<small>legendes</small></span></label></div></fieldset>
      <fieldset><legend>Niveau van de rivalen</legend><div class="seg">${Object.entries(DIFFICULTY).map(([k, d]) => `<label><input type="radio" name="diff" id="d-${k}" value="${k}" ${k === 'normaal' ? 'checked' : ''}><span>${d.name}</span></label>`).join('')}</div></fieldset>
      <fieldset><legend>Competitie</legend><div class="seg"><label><input type="radio" name="legs" id="l-1" value="1" checked><span>7 duels</span></label><label><input type="radio" name="legs" id="l-2" value="2"><span>14, uit en thuis</span></label></div></fieldset>
      <fieldset><legend>Bedenktijd per keuze</legend><div class="seg">${TIMERS.map(t => `<label><input type="radio" name="timer" id="t-${t}" value="${t}" ${t === 60 ? 'checked' : ''}><span>${t ? t + ' sec' : 'Geen'}</span></label>`).join('')}</div></fieldset>
      <fieldset><legend>Blessures en schorsingen</legend><div class="seg"><label><input type="radio" name="inj" id="i-aan" value="1" checked><span>Aan</span></label><label><input type="radio" name="inj" id="i-uit" value="0"><span>Uit</span></label></div></fieldset>
      <button class="btn ${saved ? 'ghost' : 'big'}" id="go">Start een nieuwe draft</button>
      <button type="button" class="link" id="loadcode" data-act="loadcode">Spelcode laden</button>
    </form></section>
    <section class="fan" aria-hidden="true">${fan.map((p, i) => card(p, { disabled: true, style: `--i:${i - 2}` })).join('')}</section>
    <p class="source">Van nu: ${dbs.nu.list.length} spelers uit ${new Set(dbs.nu.list.map(p => p.league)).size} competities, profielen uit transfermarkt-datasets (CC0), stand zomer 2026, ratings uit een eigen model. Eredivisie: ${dbs.eredivisie.list.length} spelers van de 18 clubs, zelfde bron en ratings. All time: ${dbs.altijd.list.length} legendes, met de hand gekozen en beoordeeld. Over die cijfers mag je het oneens zijn.</p>
  </main>`;
}
