import assert from 'node:assert/strict';
import { db, rows, real } from './db.mjs';
import { newGame, validate } from '../js/core/game.js';
import { aiRound, pick, roundDone, nextRound, squadOf, owners, setOf } from '../js/core/draft.js';
import { mayPick, missing } from '../js/core/squad.js';
import { bestLineup, bestFor } from '../js/core/lineup.js';
import { startLeague, playRound, table, fixtures } from '../js/core/league.js';
import { seasonStats } from '../js/core/stats.js';
import { toCode, fromCode } from '../js/core/store.js';
import { makeRng } from '../js/core/rng.js';
import { weightedRating, POS_NAMES } from '../js/core/positions.js';

// Menselijke strategieen: willekeurig, kwaadwillig (nooit een keeper als het anders kan), hoogste rating.
export const HUMAN = {
  random: (o, r) => r.pick(o),
  geenKeeper: o => o.find(p => p.pos[0] !== 'GK' && p.pos[0] === 'ST') || o.find(p => p.pos[0] !== 'GK') || o[0],
  beste: o => o.reduce((a, b) => (b.ovr > a.ovr ? b : a)),
};
export function draftAll(seed, human, opts = {}) {
  const st = newGame(db, { seed, ...opts }), r = makeRng({ rng: seed * 31 }), start = JSON.stringify(st.sets);
  while (st.phase === 'draft') {
    const at = st.managers.map((_, m) => setOf(st, m)); assert.equal(new Set(at).size, at.length, 'twee managers in dezelfde set');
    const sq = squadOf(st, db, 0), own = owners(st), left = st.sets[at[0]].filter(id => !own.has(id)).map(db.get), o = left.filter(p => mayPick(sq, p));
    assert(left.length >= 13); assert(o.length > 0, 'mens zit klem');
    for (const t of missing(sq)) assert(left.some(p => t.accept.some(a => p.pos.includes(a))), 'geen kandidaat voor ' + t.key);
    pick(st, db, 0, human(o, r).id); aiRound(st, db); assert(roundDone(st)); nextRound(st);
  }
  assert.equal(JSON.stringify(st.sets), start, 'sets zijn veranderd');
  return st;
}
export const season = st => { const b = bestLineup(squadOf(st, db, 0)); st.lineups[0] = { formation: b.formation, players: b.players.map(p => p.id) }; startLeague(st, db); while (!st.done) playRound(st, db); return st; };

