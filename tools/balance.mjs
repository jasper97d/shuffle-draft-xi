// Balansmeting: node tools/balance.mjs [aantal seizoenen]
import { db, real } from '../tests/db.mjs';
import { newGame } from '../js/core/game.js';
import { aiPick, nextRound, squadOf } from '../js/core/draft.js';
import { bestLineup, rateXI, toXI } from '../js/core/lineup.js';
import { startLeague, playRound, table } from '../js/core/league.js';
const N = +process.argv[2] || 60, acc = {}, add = (k, v) => { (acc[k] ??= []).push(v); }, per = {}; let bestTitle = 0, worstTitle = 0, avgTitle = 0; const champ = [], goals = [];
const t0 = Date.now();
for (let s = 0; s < N; s++) {
  const st = newGame(db, { seed: s + 1 + (+process.argv[3] || 0) }); Object.assign(st.managers[0], { human: false, persona: 'realist', prefer: '4-3-3' });
  while (st.phase === 'draft') { st.managers.forEach((_, m) => aiPick(st, db, m)); nextRound(st); }
  const L = st.managers.map((mg, m) => { const sq = squadOf(st, db, m), b = bestLineup(sq, mg.prefer); return { q: rateXI(toXI(b.players, b.formation)), avg: sq.reduce((t, p) => t + p.ovr, 0) / 18, sq, b }; });
  st.lineups[0] = { formation: L[0].b.formation, players: L[0].b.players.map(p => p.id) };
  startLeague(st, db); while (!st.done) playRound(st, db);
  const T = table(st), o = [...L.keys()].sort((a, b) => L[b].q.overall - L[a].q.overall), av = [...L.keys()].sort((a, b) => L[b].avg - L[a].avg);
  bestTitle += T[0].m === o[0]; worstTitle += T[0].m === o[7]; avgTitle += T[0].m === av[0]; champ.push(T[0].pts);
  st.managers.forEach((mg, m) => { const x = (per[mg.persona] ??= { n: 0, q: 0, avg: 0, age: 0, vers: 0, pos: 0, titles: 0, f: {} }); x.n++; x.q += L[m].q.overall; x.avg += L[m].avg; x.age += L[m].sq.reduce((t, p) => t + p.age, 0) / 18; x.vers += L[m].sq.reduce((t, p) => t + p.pos.length, 0) / 18; x.pos += T.findIndex(r => r.m === m) + 1; x.titles += T[0].m === m; x.f[L[m].b.formation] = (x.f[L[m].b.formation] || 0) + 1; });
  for (const g of st.results.flat()) { goals.push(g.g[0] + g.g[1]); add('gelijk', g.g[0] === g.g[1]); add('schoten', (g.st[0].shots + g.st[1].shots) / 2); add('sot', (g.st[0].sot + g.st[1].sot) / 2); add('xg', g.st[0].xg + g.st[1].xg); add('uit', g.out.length); add('ruim5+', Math.abs(g.g[0] - g.g[1]) >= 5); const d = L[g.h].q.overall - L[g.a].q.overall; if (Math.abs(d) > 1) add('sterkste wint (>1)', d > 0 ? g.g[0] > g.g[1] : g.g[1] > g.g[0]); add('spreiding', Math.max(...L.map(x => x.q.overall)) - Math.min(...L.map(x => x.q.overall))); }
}
const mean = a => a.reduce((s, x) => s + +x, 0) / a.length;
console.log(real ? 'echte database' : 'TESTSET', N, 'seizoenen', ((Date.now() - t0) / N).toFixed(0) + 'ms/st', '| goals/duel', mean(goals).toFixed(2), '| titel sterkste elftal', (bestTitle / N).toFixed(2), 'zwakste', (worstTitle / N).toFixed(2), 'hoogste gem. rating', (avgTitle / N).toFixed(2), '| punten kampioen', mean(champ).toFixed(1));
for (const k in acc) console.log(k.padEnd(20), mean(acc[k]).toFixed(3));
for (const k in per) { const x = per[k]; console.log(k.padEnd(12), 'XI', (x.q / x.n).toFixed(1), 'gem', (x.avg / x.n).toFixed(1), 'leeftijd', (x.age / x.n).toFixed(1), 'posities', (x.vers / x.n).toFixed(2), 'plek', (x.pos / x.n).toFixed(2), 'titels', (x.titles / x.n).toFixed(2), JSON.stringify(x.f)); }
