import test from 'node:test'; import assert from 'node:assert/strict';
import { db, rows, real } from './db.mjs';
import { newGame, validate } from '../js/core/game.js';
import { squadOf } from '../js/core/draft.js';
import { mayPick, missing } from '../js/core/squad.js';
import { bestLineup, bestFor } from '../js/core/lineup.js';
import { startLeague, playRound, table, fixtures } from '../js/core/league.js';
import { seasonStats } from '../js/core/stats.js';
import { toCode, fromCode } from '../js/core/store.js';
import { makeRng } from '../js/core/rng.js';
import { weightedRating, POS_NAMES } from '../js/core/positions.js';

import { draftAll, HUMAN } from './helpers.mjs';
export const run = k => test(k + ': 18 spelers, twee keepers, geen dubbelen, altijd een geldig elftal', () => {
  const h = HUMAN[k];
  for (let s = 1; s <= 60; s++) {
    const st = draftAll(s, h); validate(st, db);
    assert.equal(new Set(st.picks.map(x => x.p)).size, 144);
    st.managers.forEach((_, m) => {
      const sq = squadOf(st, db, m); assert.equal(sq.length, 18); assert.equal(missing(sq).length, 0, k);
      assert(sq.filter(p => p.pos[0] === 'GK').length >= 2);
      assert(!bestFor(sq, '4-3-3', { repl: 0 }).players.includes(null), '4-3-3 niet te vullen');
    });
  }
});
