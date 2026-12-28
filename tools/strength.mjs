// Telt kwaliteit genoeg? node tools/strength.mjs [drafts] [niveau]
// Per verschil in elftalsterkte: winst/gelijk/verlies van de betere ploeg, gesimuleerd en volgens predict().
import { db } from '../tests/db.mjs';
import { draftAll, HUMAN } from '../tests/helpers.mjs';
import { squadOf } from '../js/core/draft.js';
import { bestLineup } from '../js/core/lineup.js';
import { team, predict } from '../js/core/analysis.js';
import { simulateMatch } from '../js/core/sim.js';
import { makeRng } from '../js/core/rng.js';
const N = +process.argv[2] || 15, B = [];
for (let s = 1; s <= N; s++) {
  const st = draftAll(s * 31, HUMAN.beste, { difficulty: process.argv[3] || 'makkelijk' }), rng = makeRng({ rng: s });
  const T = st.managers.map((m, i) => { const sq = squadOf(st, db, i), b = bestLineup(sq, m.prefer); return { ...team(b.players, b.formation), bench: sq.filter(p => !b.players.includes(p)) }; });
  for (const X of T) for (const Y of T) {
    const d = X.q.overall - Y.q.overall; if (d <= 0) continue;
    const x = (B[Math.min(4, Math.floor(d))] ??= { n: 0, r: [0, 0, 0], p: [0, 0, 0], thick: 0, goals: 0 }), p = predict(X, Y);
    for (let k = 0; k < 20; k++) { const { g } = simulateMatch(X, Y, rng); x.n++; x.r[g[0] > g[1] ? 0 : g[0] === g[1] ? 1 : 2]++; x.thick += g[1] - g[0] >= 3; x.goals += g[0] + g[1]; p.forEach((v, i) => { x.p[i] += v; }); }
  }
}
const pct = (a, n) => a.map(v => Math.round(v / n * 100)).join('/');
B.forEach((x, d) => console.log(`${d} tot ${d === 4 ? 'meer' : d + 1} punten beter: simulatie ${pct(x.r, x.n)}, voorspeld ${pct(x.p, x.n)}, verlies met 3+ ${(x.thick / x.n * 100).toFixed(1)}%, goals ${(x.goals / x.n).toFixed(2)} (${x.n} duels)`));
