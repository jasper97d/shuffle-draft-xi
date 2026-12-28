// Regie: koppelt de spelstatus aan de schermen en slaat na elke stap op.
import { buildDb, eraOf, ERAS } from './core/players.js';
import { newGame, validate } from './core/game.js';
import { aiRound, pick, pickOf, roundDone, nextRound, suggest } from './core/draft.js';
import { startLeague, playRound, playUntil } from './core/league.js';
import { mediaForecast } from './core/analysis.js';
import * as store from './core/store.js';
import { esc, dialog, closeDialog } from './ui/parts.js';
import { startView, advanced } from './ui/start.js';
import { draftView, compareDialog, rivalDialog, tickClock } from './ui/draft.js';
import { lineupView, slotDialog, whereDialog, place, autoFill, setFormation, dragging, ghostHtml } from './ui/lineup.js';
import { leagueView, matchDialog, teamDialog, previewDialog } from './ui/league.js';
import { endView } from './ui/end.js';

const root = document.getElementById('app'), calm = matchMedia('(prefers-reduced-motion: reduce)');
let dbs, db, st = null, saved = null, savedError = null, timer = 0, fan = [];
const dbFor = s => dbs[eraOf(s)];
// Rondeoverzicht overslaan geldt tot je dit tabblad sluit.
const recapOff = v => { try { if (v === undefined) return sessionStorage.getItem('sdxi:norecap') === '1'; if (v) sessionStorage.setItem('sdxi:norecap', '1'); else sessionStorage.removeItem('sdxi:norecap'); } catch { /* geen opslag */ } return !!v; };
let skipRecap = recapOff();
const fresh = () => ({ skipRecap, filter: 'all', sort: 'ovr', hideTaken: false, selected: null, compare: [], formation: '4-3-3', fresh: null, auto: false, scout: false, deal: true, held: null, tab: null, live: null, editing: false });
let ui = fresh();

function render() {
  const focus = document.activeElement?.id, scr = [...root.querySelectorAll('.order,.scroll')].map(e => e.scrollLeft), key = root.dataset.view;
  const view = !st ? 'start' : st.phase === 'draft' ? 'draft' : st.phase === 'lineup' || ui.editing ? 'lineup' : st.phase;
  root.innerHTML = { start: () => startView({ dbs, saved, savedError, fan, prefs: store.loadPrefs() || (saved && { team: saved.managers[0].team, coach: saved.managers[0].name }) }), draft: () => draftView(st, db, ui), lineup: () => lineupView(st, db, ui), league: () => leagueView(st, db, ui), end: () => endView(st, db) }[view]();
  root.dataset.view = view;
  if (key !== view) scrollTo(0, 0); else root.querySelectorAll('.order,.scroll').forEach((e, i) => { e.scrollLeft = scr[i] || 0; });
  if (focus && key === view) document.getElementById(focus)?.focus({ preventScroll: true });
  ui.deal = false; ui.fresh = null;
}
let warned = false;
function commit() { if (st && !store.save(st) && !warned) { warned = true; toast('Automatisch opslaan lukt niet in deze browser. Bewaar je spel met de spelcode.'); } render(); }
function toast(t) { const e = document.getElementById('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(e.t); e.t = setTimeout(() => e.classList.remove('on'), 3600); }

// Bedenktijd. Staat stil als het tabblad niet zichtbaar is of als je uitleg of je spelcode bekijkt.
setInterval(() => {
  if (!st || st.phase !== 'draft' || !st.settings.timer || pickOf(st, 0) || document.hidden) return;
  const d = document.getElementById('dlg'); if (d.open && d.classList.contains('pause')) return;
  if (--st.left > 0) { tickClock(st); return; }
  st.left = 0; const c = ui.selected && !st.picks.some(k => k.p === ui.selected) ? ui.selected : suggest(st, db, 0).id;
  ui.auto = true; closeDialog(); choose(c);
}, 1000);
addEventListener('pagehide', () => { if (st) store.save(st); });
document.addEventListener('visibilitychange', () => { if (document.hidden && st) store.save(st); });
function choose(id) {
  try { pick(st, db, 0, id); } catch (e) { toast(e.message); return; }
  aiRound(st, db); ui.fresh = id; ui.selected = null; ui.compare = []; ui.deal = true;
  if (ui.skipRecap) { toast(`${ui.auto ? 'Je tijd was om. ' : ''}${db.get(id).name} zit in je selectie.`); act.next(); return; }
  commit(); scrollTo(0, 0);
  document.getElementById('next')?.focus({ preventScroll: true });
}
function live() {
  clearTimeout(timer); if (!ui.live) return;
  timer = setTimeout(() => { ui.live.min += 2; if (ui.live.min > 92) ui.live = null; render(); live(); }, 75);
}
function open(state) { st = state; db = dbFor(st); if (st.phase === 'league' && !st.media && !st.results.length) st.media = mediaForecast(st, db); ui = fresh(); closeDialog(); try { sessionStorage.setItem('sdxi:open', '1'); } catch { /* geen opslag */ } commit(); }
function home() { clearTimeout(timer); if (st) store.save(st); st = null; ui = fresh(); try { sessionStorage.removeItem('sdxi:open'); } catch { /* geen opslag */ } ({ state: saved = null, error: savedError = null } = store.load(dbFor)); render(); }
const start = o => { store.savePrefs(o); open(newGame(dbs[o.era] || dbs.nu, o)); };
const formGame = () => { const v = id => document.getElementById(id).value.trim(); return { team: v('f-team') || 'Mijn XI', coach: v('f-coach') || 'Coach', era: document.querySelector('[name=era]:checked').value, difficulty: document.querySelector('[name=diff]:checked').value, legs: +document.querySelector('[name=legs]:checked').value, timer: +document.querySelector('[name=timer]:checked').value, injuries: document.querySelector('[name=inj]:checked').value === '1' }; };
let pending = null;

const act = {
  resume: () => open(saved),
  home, close: closeDialog,
  overwrite: () => start(pending),
  loadcode: () => dialog('<h2>Spelcode laden</h2><p>Plak de code die je eerder hebt gekopieerd. Een spel dat nu in deze browser staat, wordt vervangen.</p><textarea id="codein" rows="5" aria-label="Spelcode"></textarea><p class="warn" id="codeerr" hidden></p><button class="btn" data-act="docode">Laad dit spel</button>'),
  docode: async () => { try { open(await store.fromCode(document.getElementById('codein').value, dbFor)); } catch (e) { const x = document.getElementById('codeerr'); x.hidden = false; x.textContent = e.message; } },
  code: async () => { const c = await store.toCode(st); dialog('<h2>Spelcode</h2><p>Je spel wordt vanzelf in deze browser bewaard. Met deze code ga je verder op een ander apparaat.</p><textarea id="codeout" rows="5" readonly aria-label="Spelcode"></textarea><button class="btn" data-act="copy">Kopieer de code</button>', 'pause'); document.getElementById('codeout').value = c; },
  copy: async () => { const t = document.getElementById('codeout'); try { await navigator.clipboard.writeText(t.value); toast('Code gekopieerd.'); } catch { t.select(); toast('Kopiëren mag hier niet. De code is geselecteerd, kopieer hem zelf.'); } },
  help: () => dialog(`<h2>Zo werkt het</h2><ul class="help"><li><b>Sets.</b> Er zijn 18 vaste sets van 20 spelers die de tafel rondgaan. In elke ronde heeft iedere manager een andere set voor zich, dus niemand kaapt iets terwijl jij nadenkt. Een set wordt nooit aangevuld: wie eerder is gekozen, blijft er grijs in staan.</li><li><b>Eén kans.</b> Je ziet elke set precies één keer. Laat je iemand liggen, dan is hij voor de managers na jou.</li><li><b>Bedenktijd.</b> Is de tijd om, dan wordt je aangeklikte speler gekozen, of anders het beste voorstel.</li><li><b>Verplichte posities.</b> Van de 18 plekken zijn er 14 verplicht, waaronder twee keepers. In elke set die je nog krijgt, blijft voor al je gaten minstens één kandidaat over. Zijn je 4 vrije keuzes op, dan moet je gaten vullen.</li><li><b>Spelers.</b> Je kiest wereld of Eredivisie, en van nu of all-time. Bij all-time heeft elke speler de club en de kwaliteit van zijn topjaar; in de Eredivisie is dat zijn beste jaar bij een Eredivisieclub. De Eredivisie van nu gebruikt dezelfde ratings als de wereld van nu, dus daar zie je lagere cijfers. Bijna iedereen doet mee: topspelers en goede backs zijn schaars.</li><li><b>Sterkte.</b> Alleen ratings stapelen is niet genoeg: een zwakke linie of een speler buiten zijn eigen positie kost sterkte. Is een elftal 2 à 3 punten sterker, dan wint het ongeveer 8 van de 10 duels. Bij minder dan 1 punt verschil kan het alle kanten op.</li><li><b>Beker.</b> Kies je bij de geavanceerde opties voor de beker, dan loot je een kwartfinale en is het knock-out. Gelijk na 90 minuten betekent strafschoppen. De finale is op neutraal terrein.</li><li><b>Winterstop.</b> In de competitie speel je ronde voor ronde, of simuleer je in één keer tot de winterstop of het einde. De wedstrijden zijn dan precies dezelfde. Valt er iemand uit, dan neemt je beste reserve het over.</li><li><b>Bank.</b> Reserves vallen in, en vervangen geblesseerden en geschorsten. Blessures en schorsingen staan standaard uit; je zet ze aan bij de geavanceerde opties. Zonder blessures zijn er nog wel kaarten, maar die kosten geen volgende wedstrijd.</li></ul>`, 'pause'),
  filter: b => { ui.filter = b.dataset.k; render(); },
  select: b => { ui.selected = ui.selected === +b.dataset.id ? null : +b.dataset.id; render(); },
  compare: b => { const id = +b.dataset.id; if (ui.compare.includes(id)) ui.compare = ui.compare.filter(x => x !== id); else { if (ui.compare.length === 3) { toast('Je kunt drie spelers tegelijk vergelijken.'); return; } ui.compare.push(id); } render(); },
  showcompare: () => compareDialog(ui.compare, st, db, ui),
  clearcompare: () => { ui.compare = []; closeDialog(); render(); },
  rival: b => rivalDialog(+b.dataset.m, st, db, ui),
  pick: () => { if (ui.selected) choose(ui.selected); },
  recapon: () => { skipRecap = ui.skipRecap = recapOff(false); render(); toast('Je ziet het overzicht weer na elke ronde.'); },
  next: () => {
    nextRound(st); ui.deal = true; ui.auto = false; ui.filter = 'all'; ui.selected = null; ui.compare = [];
    if (st.phase === 'lineup') st.lineups[0] = { formation: ui.formation, players: Array(11).fill(null) };
    commit(); scrollTo(0, 0);
  },
  formation: b => { setFormation(st, db, b.dataset.f); ui.held = null; commit(); },
  slot: b => slotDialog(st, db, +b.dataset.slot),
  where: b => whereDialog(st, db, +b.dataset.id),
  put: b => { const e = place(st, db, +b.dataset.id, +b.dataset.slot); if (e) toast(e); closeDialog(); commit(); },
  unput: b => { st.lineups[0].players[+b.dataset.slot] = null; closeDialog(); commit(); },
  tip: b => { const t = ui.tips[+b.dataset.i]; if (!t) return; st.lineups[0] = { formation: t.formation, players: [...t.players] }; toast('Aangepast.'); commit(); },
  scout: () => { ui.scout = !ui.scout; render(); },
  preview: b => previewDialog(st, db, +b.dataset.h, +b.dataset.a),
  auto: () => { const e = autoFill(st, db); if (e) toast(e); ui.held = null; commit(); },
  clearxi: () => { st.lineups[0].players = Array(11).fill(null); ui.held = null; commit(); },
  confirm: () => { if (st.lineups[0].players.includes(null)) return; ui.held = null; if (st.phase === 'lineup') { startLeague(st, db); st.media = mediaForecast(st, db); } ui.editing = false; ui.tab = null; commit(); scrollTo(0, 0); },
  edit: () => { ui.editing = true; render(); },
  tab: b => { ui.tab = +b.dataset.r; render(); },
  play: () => { if (st.lineups[0].players.includes(null)) { ui.editing = true; toast('Vul eerst je opstelling aan.'); render(); return; } playRound(st, db); ui.tab = st.results.length - 1; ui.live = { min: 0 }; ui.scout = false; commit(); live(); },
  sim: b => { if (st.lineups[0].players.includes(null)) { act.play(); return; } playUntil(st, db, +b.dataset.to); ui.tab = st.results.length - 1; ui.live = null; ui.scout = false; commit(); scrollTo(0, 0); },
  skip: () => { clearTimeout(timer); ui.live = null; render(); },
  match: b => matchDialog(st.results[+b.dataset.r][+b.dataset.i], st, db),
  team: b => teamDialog(+b.dataset.m, st, db),
  finish: () => { st.phase = 'end'; commit(); scrollTo(0, 0); },
  again: () => { const m = st.managers[0]; store.savePrefs({ team: m.team, coach: m.name, ...st.settings, era: eraOf(st), injuries: st.settings.injuries !== false }); home(); scrollTo(0, 0); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) act[b.dataset.act]?.(b); if (e.target.id === 'dlg') closeDialog(); });
document.addEventListener('submit', e => { e.preventDefault(); pending = formGame(); if (saved && saved.phase !== 'end') dialog(`<h2>Nieuwe draft starten?</h2><p>Je lopende spel met ${esc(saved.managers[0].team)} wordt dan vervangen.</p><button class="btn" data-act="overwrite">Vervang en start</button>`); else act.overwrite(); });
document.addEventListener('change', e => {
  const t = e.target;
  if (t.closest('.adv')) { document.getElementById('advsum').textContent = advanced(formGame()); return; }
  if (t.id === 'skiprecap') { skipRecap = ui.skipRecap = t.checked; recapOff(t.checked); return; }
  if (t.id === 'sort') ui.sort = t.value; else if (t.id === 'posfilter') ui.filter = t.value; else if (t.id === 'hidetaken') ui.hideTaken = t.checked; else if (t.id === 'planform') ui.formation = t.value; else return;
  render();
});
dragging(root, {
  getState: () => st, onStart: id => { ui.held = id; render(); return ghostHtml(db.get(id), st.managers[0].kit); },
  onDrop: (id, slot, bench) => { if (slot !== undefined) { const e = place(st, db, id, +slot); if (e) toast(e); } else if (bench) { const i = st.lineups[0].players.indexOf(id); if (i >= 0) st.lineups[0].players[i] = null; } ui.held = null; commit(); },
});

async function boot(hot) {
  try {
    const get = async f => { const r = await fetch(`data/${f}.json`); if (!r.ok) throw new Error('status ' + r.status); return r.json(); };
    dbs = Object.fromEntries(await Promise.all(Object.entries(ERAS).map(async ([k, e]) => [k, buildDb(await get(e.file), undefined, k)]))); db = dbs.nu;
  } catch (e) { root.innerHTML = `<main class="start"><h1>Shuffle Draft XI</h1><p class="warn">De spelersdatabase kon niet worden geladen (${esc(e.message)}). Open het spel via een webserver en herlaad de pagina.</p></main>`; return; }
  fan = [0, 1, 2, 3, 4].map(i => dbs[['altijd', 'eredivisie', 'eretijd', 'nu', 'altijd'][i]].list[(Math.random() * 10 | 0) + i * 10]);
  ({ state: saved = null, error: savedError = null } = store.load(dbFor));
  let reopen = false; try { reopen = sessionStorage.getItem('sdxi:open') === '1'; } catch { /* geen opslag */ }
  if (hot?.st) { try { saved = validate(hot.st, dbFor(hot.st)); reopen = true; } catch { /* oude stand past niet */ } }
  if (reopen && saved) open(saved); else render();
}
const H = window.claude?.hot; H?.snapshot?.(() => (st ? { st } : {}));
if (H?.ready) H.ready(boot); else boot(H?.data ?? {});
