// Competitie en beker: programma, speelrondes, ranglijst, blessures en schorsingen.
import { makeRng } from './rng.js';
import { simulateMatch } from './sim.js';
import { bestLineup, patchLineup } from './lineup.js';
import { squadOf } from './draft.js';

// Bergertabel: ieder team wisselt thuis en uit zoveel mogelijk af (hooguit twee keer op rij hetzelfde).
export function fixtures(n, legs, rng) {
  const t = rng.shuffle([...Array(n).keys()]); if (n % 2) t.push(-1);
  const N = t.length, M = N - 1, rounds = [];
  for (let r = 0; r < M; r++) {
    const g = [r % 2 ? [M, r] : [r, M]];
    for (let k = 1; k < N / 2; k++) { const a = (r + k) % M, b = (r - k + M) % M; g.push(k % 2 ? [b, a] : [a, b]); }
    rounds.push(g.map(([a, b]) => [t[a], t[b]]).filter(([a, b]) => a >= 0 && b >= 0));
  }
  if (legs !== 2) return rounds;
  // Return: zelfde duels omgedraaid, met een verschoven begin zodat niemand drie keer op rij thuis of uit speelt.
  const back = rounds.map(g => g.map(([a, b]) => [b, a]));
  const runs = f => Math.max(...[...Array(n).keys()].map(m => { let best = 0, run = 0, last; f.forEach(g => { const x = g.find(y => y.includes(m)); if (!x) return; const h = x[0] === m; run = h === last ? run + 1 : 1; last = h; best = Math.max(best, run); }); return best; }));
  const all = back.map((_, k) => [...rounds, ...back.slice(k), ...back.slice(0, k)]);
  return all.reduce((a, b) => (runs(b) < runs(a) ? b : a));
}
export const HOME_ADV = 0.5;   // klein thuisvoordeel, in ratingpunten
// Oude spellen kennen de instelling niet; die houden blessures en schorsingen. Een bekerfinale is op neutraal terrein.
const rules = st => ({ homeAdv: isCup(st) && st.results.length === st.fixtures.length - 1 ? 0 : HOME_ADV, injuries: st.settings.injuries !== false });

// Beker (legs 0): kwartfinale, halve finale, finale. Latere rondes staan leeg in het programma tot de winnaars bekend zijn.
export const isCup = st => st.settings.legs === 0;
const CUP_NAMES = ['finale', 'halve finale', 'kwartfinale'];
export const cupRound = (st, r) => CUP_NAMES[st.fixtures.length - 1 - r];
// Winnaar van een duel: 0 thuis, 1 uit, -1 gelijk.
export const won = g => { const [a, b] = g.pens || g.g; return a > b ? 0 : b > a ? 1 : -1; };
// In welke ronde ligt een team eruit? -1 zolang het nog meedoet of de beker won.
export const outIn = (st, m) => st.results.findIndex(gs => gs.some(g => (g.h === m && won(g) === 1) || (g.a === m && won(g) === 0)));
export const reached = (st, m) => { const r = outIn(st, m); return r < 0 ? 'won de beker' : r === st.fixtures.length - 1 ? 'verloor de finale' : `strandde in de ${cupRound(st, r)}`; };

// Gelijk na 90 minuten: strafschoppen, vijf om en om en daarna tot er een verschil is. Wie de wedstrijd uitspeelde, mag schieten.
function shootout(db, g, rng) {
  const side = [0, 1].map(s => Object.entries(g.pl).filter(([, l]) => l.s === s && l.on + l.min >= 90).map(([id, l]) => ({ p: db.get(+id), pos: l.pos })));
  const kick = side.map(x => x.filter(y => y.pos !== 'GK').map(y => y.p).sort((a, b) => b.at.fin - a.at.fin)), keep = side.map(x => x.find(y => y.pos === 'GK')?.p);
  const n = [0, 0], shot = (s, k) => {
    const t = kick[s][k % kick[s].length], o = keep[1 - s];
    if (rng.next() < Math.max(0.55, Math.min(0.92, 0.76 + (t.at.fin - 82 - t.shift) * 0.004 - ((o ? o.at.gk : 60) - 83 - t.shift) * 0.004))) n[s]++;
  };
  for (let k = 0; k < 5; k++) for (const s of [0, 1]) { shot(s, k); const left = [4 - k, s ? 4 - k : 5 - k]; if (n[0] > n[1] + left[1] || n[1] > n[0] + left[0]) return n; }
  for (let k = 5; n[0] === n[1]; k++) { shot(0, k); shot(1, k); }
  return n;
}

export function startLeague(st, db) {
  const rng = makeRng(st);
  st.managers.forEach((mg, m) => { if (!mg.human) { const b = bestLineup(squadOf(st, db, m), mg.prefer); st.lineups[m] = { formation: b.formation, players: b.players.map(p => p.id) }; } });
  if (isCup(st)) {
    const t = rng.shuffle(st.managers.map((_, m) => m)); st.fixtures = Array.from({ length: Math.log2(t.length) }, () => []);
    for (let i = 0; i < t.length; i += 2) st.fixtures[0].push([t[i], t[i + 1]]);
  } else st.fixtures = fixtures(st.managers.length, st.settings.legs, rng);
  st.results = []; st.out = {}; st.phase = 'league';
}

// Wie staat er nu echt op het veld? AI zoekt opnieuw de beste elf, de mens houdt zijn keuze.
export function fielded(st, db, m) {
  const squad = squadOf(st, db, m), isOut = p => !!st.out[p.id], L = st.lineups[m], mg = st.managers[m];
  let players, formation, swaps = [];
  if (mg.human) { ({ players, swaps } = patchLineup(L.players.map(id => db.get(id)), L.formation, squad, isOut)); formation = L.formation; }
  else ({ players, formation } = bestLineup(squad.filter(p => !isOut(p)), mg.prefer));
  return { players, formation, swaps, bench: squad.filter(p => !players.includes(p) && !isOut(p)) };
}

export function playRound(st, db) {
  if (st.phase !== 'league' || st.results.length >= st.fixtures.length) throw new Error('Geen speelronde over');
  const rng = makeRng(st), games = st.fixtures[st.results.length].map(([h, a]) => {
    const H = fielded(st, db, h), A = fielded(st, db, a);
    const g = { h, a, f: [H.formation, A.formation], ...simulateMatch(H, A, rng, rules(st)) };
    if (isCup(st) && g.g[0] === g.g[1]) g.pens = shootout(db, g, rng);
    return g;
  });
  Object.keys(st.out).forEach(id => { if (--st.out[id].n <= 0) delete st.out[id]; });
  games.forEach(g => { g.out.forEach(o => { st.out[o.p] = { n: o.n, why: o.why }; }); });
  // Nooit beide keepers van een team tegelijk uit de roulatie.
  st.managers.forEach((_, m) => {
    const ks = squadOf(st, db, m).filter(p => p.pos[0] === 'GK');
    if (ks.every(p => st.out[p.id])) delete st.out[ks.sort((a, b) => b.ovr - a.ovr)[0].id];
  });
  // En altijd genoeg fitte spelers voor een elftal: wie het kortst weg is, komt dan eerder terug.
  st.managers.forEach((_, m) => {
    const away = squadOf(st, db, m).filter(p => st.out[p.id]).sort((a, b) => st.out[a.id].n - st.out[b.id].n);
    away.slice(0, Math.max(0, away.length - 6)).forEach(p => { delete st.out[p.id]; });
  });
  st.results.push(games);
  if (st.results.length === st.fixtures.length) st.done = true;
  else if (isCup(st)) {
    const w = games.map(g => (won(g) ? g.a : g.h));
    for (let i = 0; i < w.length; i += 2) st.fixtures[st.results.length].push(rng.next() < 0.5 ? [w[i], w[i + 1]] : [w[i + 1], w[i]]);
  }
  return games;
}

// Halverwege het programma: na 7 van de 14 rondes, of na 4 van de 7. De beker heeft geen winterstop.
export const halfway = st => (isCup(st) ? st.fixtures.length : Math.ceil(st.fixtures.length / 2));
// Speelt door tot en met de gevraagde ronde, met precies dezelfde wedstrijden als wanneer je ze een voor een speelt.
export function playUntil(st, db, round) { while (!st.done && st.results.length < round) playRound(st, db); }

// Winstkansen voor een duel, gemeten door het vaak te simuleren met een eigen toevalsbron (de spelstand verandert niet).
export function odds(st, db, h, a, n = 400) {
  const H = fielded(st, db, h), A = fielded(st, db, a), rng = makeRng({ rng: h * 97 + a * 13 + 1 }), c = [0, 0, 0];
  for (let i = 0; i < n; i++) { const { g } = simulateMatch(H, A, rng, rules(st)); c[g[0] > g[1] ? 0 : g[0] === g[1] ? 1 : 2]++; }
  return c.map(x => Math.round(x / n * 100));
}

// In de beker telt een gewonnen strafschoppenserie als winst. Wie verder komt, staat dus vanzelf hoger.
export function table(st, upto = st.results.length) {
  const T = st.managers.map((_, m) => ({ m, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] }));
  const games = st.results.slice(0, upto).flat();
  for (const q of games) [[q.h, 0], [q.a, 1]].forEach(([m, i]) => {
    const r = T[m], x = q.g[i], y = q.g[1 - i], v = won(q), k = v < 0 ? 'd' : v === i ? 'w' : 'l';
    r.p++; r[k]++; r.gf += x; r.ga += y; r.pts += { w: 3, d: 1, l: 0 }[k]; r.form.push(k);
  });
  const h2h = (x, y) => games.reduce((s, q) => (q.h === x.m && q.a === y.m ? s + q.g[0] - q.g[1] : q.h === y.m && q.a === x.m ? s + q.g[1] - q.g[0] : s), 0);
  return T.sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || h2h(y, x) || x.m - y.m);
}
