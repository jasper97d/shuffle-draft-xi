// Levert strategie iets op? node tools/strategies.mjs <strategie> [seizoenen]
import { db } from '../tests/db.mjs';
import { newGame } from '../js/core/game.js';
import { aiRound, pick, nextRound, squadOf, owners, setOf } from '../js/core/draft.js';
import { mayPick } from '../js/core/squad.js';
import { scoreCandidates } from '../js/core/ai.js';
import { bestLineup, rateXI, toXI } from '../js/core/lineup.js';
import { startLeague, playRound, table } from '../js/core/league.js';
const which = process.argv[2], N = +process.argv[3] || 60, top = (o, f) => o.reduce((a, b) => (f(b) > f(a) ? b : a));
const H = {
  willekeurig: o => o[0], rating: o => top(o, p => p.ovr),
  plan: (o, sq, r) => { const c = scoreCandidates({ squad: sq, options: o, persona: 'realist', prefer: '4-3-3', round: r }); return top(c, x => x.score).p; },
  spitsen: o => top(o, p => p.ovr + (p.pos[0] === 'ST' ? 30 : 0)),
}[which];
let t = 0, pos = 0, q = 0;
for (let s = 1; s <= N; s++) {
  const st = newGame(db, { seed: s * 13, difficulty: process.argv[4] || 'normaal' });
  while (st.phase === 'draft') { const sq = squadOf(st, db, 0), own = owners(st); pick(st, db, 0, H(st.sets[setOf(st, 0)].filter(i => !own.has(i)).map(db.get).filter(p => mayPick(sq, p)), sq, st.round).id); aiRound(st, db); nextRound(st); }
  const b = bestLineup(squadOf(st, db, 0)); q += rateXI(toXI(b.players, b.formation)).overall; st.lineups[0] = { formation: b.formation, players: b.players.map(p => p.id) };
  startLeague(st, db); while (!st.done) playRound(st, db); const i = table(st).findIndex(r => r.m === 0); t += i === 0; pos += i + 1;
}
console.log(which.padEnd(12), process.argv[4] || 'normaal', 'elftal', (q / N).toFixed(1), 'gem. plek', (pos / N).toFixed(2), 'titel', (t / N * 100).toFixed(0) + '%');
