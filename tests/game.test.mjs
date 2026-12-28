import { simulateMatch } from '../js/core/sim.js';
import test from 'node:test'; import assert from 'node:assert/strict';
import { db, rows, real } from './db.mjs';
import { newGame, validate } from '../js/core/game.js';
import { aiRound, pick, nextRound, owners, setOf, roundOf, suggest, squadOf } from '../js/core/draft.js';
import { table, fixtures, startLeague, playRound, playUntil, halfway, won, outIn } from '../js/core/league.js';
import { seasonStats } from '../js/core/stats.js';
import { toCode, fromCode } from '../js/core/store.js';
import { makeRng } from '../js/core/rng.js';
import { weightedRating, POS_NAMES, canPlay, FORMATIONS } from '../js/core/positions.js';
import { assistant, mediaForecast, team, predict } from '../js/core/analysis.js';
import { bestFor, bestLineup, flankBonus } from '../js/core/lineup.js';
import { draftAll, season, HUMAN } from './helpers.mjs';

test('regels: twee keer kiezen, buiten de set en al gekozen worden geweigerd', () => {
  const st = newGame(db, { seed: 5 }), set = st.sets[setOf(st, 0)];
  assert.throws(() => pick(st, db, 0, st.sets[setOf(st, 1)][0]), /niet in deze set/);
  pick(st, db, 0, set[0]); assert.throws(() => pick(st, db, 0, set[1]), /al gekozen in deze ronde/);
  assert.throws(() => nextRound(st), /loopt nog/);
  const bad = structuredClone(st); bad.picks.push({ r: 0, m: 3, p: set[0], s: 0 }); assert.throws(() => validate(bad, db), /twee teams/);
});
test('sets: vast, 18 x 20 unieke spelers, elke manager ziet elke set een keer, gekozen spelers blijven weg', () => {
  const st = newGame(db, { seed: 9 }); assert.equal(st.sets.length, 18); assert.equal(new Set(st.sets.flat()).size, 360);
  st.managers.forEach((_, m) => assert.equal(new Set(Array.from({ length: 18 }, (_, r) => setOf(st, m, r))).size, 18));
  let missed = 0;
  while (st.phase === 'draft') {
    const own = owners(st), gone = st.sets[setOf(st, 0)].filter(id => own.has(id)); missed += gone.length;
    if (gone.length) assert.throws(() => pick(st, db, 0, gone[0]), /al gekozen/);
    pick(st, db, 0, suggest(st, db, 0).id); aiRound(st, db); nextRound(st);
  }
  assert(missed > 40, 'er moet iets te missen zijn: ' + missed);
});
test('kring is eerlijk: iedereen komt ongeveer even vaak vroeg bij een set', () => {
  const st = newGame(db, { seed: 3 }), T = st.managers.map((_, m) => st.sets.reduce((n, _, s) => n + st.managers.filter((_, q) => roundOf(st, q, s) < roundOf(st, m, s)).length, 0));
  assert(Math.max(...T) - Math.min(...T) <= 6, T.join());
});
test('hervatten geeft exact hetzelfde vervolg, oude opslag wordt netjes behandeld', async () => {
  const a = newGame(db, { seed: 77 }), b = await fromCode(await toCode(a), db);
  for (const s of [a, b]) for (let i = 0; i < 3; i++) { pick(s, db, 0, suggest(s, db, 0).id); aiRound(s, db); nextRound(s); }
  assert.deepEqual(a, b); await assert.rejects(fromCode('SDXI1.xx', db));
  assert.throws(() => validate({ v: 1, phase: 'draft' }, db), /oude spelregels/);
  const old = season(draftAll(4, HUMAN.beste)); Object.assign(old, { v: 1, packs: [], seen: [], order: [], turn: 8 }); delete old.sets; delete old.seat; assert.equal(validate(old, db).v, 2);
});
test('programma wisselt thuis en uit af', () => {
  for (let s = 1; s < 30; s++) for (const legs of [1, 2]) {
    const f = fixtures(8, legs, makeRng({ rng: s }));
    for (let t = 0; t < 8; t++) {
      const v = f.map(g => { const x = g.filter(y => y.includes(t)); assert.equal(x.length, 1); return x[0][0] === t ? 'T' : 'U'; }).join(''), h = [...v].filter(x => x === 'T').length;
      assert(!/TTT|UUU/.test(v), v); assert(legs === 2 ? h === 7 : h === 3 || h === 4, v);
    }
  }
});
test('buitenspelers zijn geen wingback', () => { const p = db.list.find(q => q.pos.join() === 'RW,ST' || q.pos.join() === 'RW'); assert(!canPlay(p, 'RWB')); assert(canPlay(p, 'RW')); });
test('competitie: iedereen tegen iedereen, tabel en verslagen kloppen', () => {
  for (const legs of [1, 2]) {
    const st = season(draftAll(3, HUMAN.beste, { legs })), T = table(st);
    assert.equal(new Set(st.fixtures.flat().map(String)).size, 28 * legs); T.forEach(r => assert.equal(r.p, 7 * legs));
    assert.equal(T.reduce((s, r) => s + r.gf - r.ga, 0), 0);
    for (const g of st.results.flat()) {
      assert.equal(Object.values(g.pl).reduce((s, p) => s + p.g, 0), g.g[0] + g.g[1]);
      g.st.forEach((x, i) => assert(x.sot >= g.g[i] && x.shots >= x.sot)); assert.equal(g.st[0].poss + g.st[1].poss, 100);
      g.ev.forEach(e => assert(e.m >= 1 && e.m <= 90));
      for (const p of Object.values(g.pl)) assert(p.min >= 0 && p.min <= 90);
    }
    const s = seasonStats(st, db); assert(s.best.length && s.keepers.length && s.scorers[0].g > 0);
  }
  assert.equal(fixtures(7, 1, makeRng({ rng: 1 })).length, 7);
});
test('database: rating volgt uit eigenschappen', { skip: !real }, () => {
  for (const p of db.list) {
    assert(Math.abs(weightedRating(p, p.pos[0]) - p.ovr) < 1.01, `${p.name} ${p.ovr} ${weightedRating(p, p.pos[0])}`);
    assert(p.pos.every(x => POS_NAMES[x]) && p.name && p.club && p.nat && (p.peak || p.height === null ? p.height === null : p.height > 150) && p.age >= 15 && p.age < 47, JSON.stringify(p));
  }
  assert(db.list.filter(p => p.pos[0] === 'GK').length >= 40); assert.equal(new Set(rows.map(r => r.id)).size, rows.length);
});

test('assistent: adviezen zijn geldig en verbeteren de verwachting, media voorspellen alle acht teams', () => {
  let tips = 0;
  for (let s = 1; s <= 12; s++) {
    const st = draftAll(s, HUMAN.random); const P = bestFor(squadOf(st, db, 0), '4-3-3', { repl: 0 }).players, S = FORMATIONS['4-3-3'];
    S.forEach((x, i) => { const b = squadOf(st, db, 0).filter(p => !P.includes(p) && canPlay(p, x.pos)).sort((a, c) => a.ovr - c.ovr)[0]; if (b && i % 3 === s % 3) P[i] = b; });
    st.lineups[0] = { formation: '4-3-3', players: P.map(p => p.id) };
    for (let i = 0; i < 12; i++) {
      const a = assistant(st, db); assert(a.notes.length >= 2 && !/undefined|NaN|null/.test(JSON.stringify(a)), JSON.stringify(a));
      if (!a.tips.length) break; assert(i < 11, 'advies blijft rondzingen'); tips++;
      const t = a.tips[0]; assert(t.gain > 0 && new Set(t.players).size === 11); t.players.forEach((id, k) => assert(canPlay(db.get(id), FORMATIONS[t.formation][k].pos)));
      st.lineups[0] = { formation: t.formation, players: t.players };
    }
    startLeague(st, db); const before = st.rng, m = mediaForecast(st, db); assert.equal(st.rng, before);
    m.forEach(x => { assert.equal(new Set(x.rank).size, 8); assert(!/undefined|NaN|null/.test(x.text), x.text); });
    playRound(st, db); assistant(st, db);
  }
  assert(tips > 5);
});

test('flanken: de beste back hoort tegenover de sterkste vleugel, en dat scheelt in de uitslagen', () => {
  const st = draftAll(3, HUMAN.beste), T = [1, 2].map(m => { const b = bestFor(squadOf(st, db, m), '4-3-3', { repl: 0 }); return team(b.players, '4-3-3'); });
  const S = FORMATIONS['4-3-3'].map(s => s.pos), at = (t, pos, r) => ({ ...t, xi: t.xi.map(x => (x.pos === pos ? { ...x, r } : x)) });
  const foe = at(at(T[1], 'LW', 92), 'RW', 78), good = at(at(T[0], 'RB', 88), 'LB', 78), bad = at(at(T[0], 'RB', 78), 'LB', 88);
  assert(S.includes('RB')); assert(flankBonus(foe.xi, good.xi) < flankBonus(foe.xi, bad.xi)); assert(predict(good, foe)[0] > predict(bad, foe)[0]);
});

test('simuleren tot de winterstop geeft precies dezelfde wedstrijden als ronde voor ronde', () => {
  for (const legs of [1, 2]) {
    const st = draftAll(5, HUMAN.beste, { legs }), b = bestFor(squadOf(st, db, 0), '4-3-3', { repl: 0 });
    st.lineups[0] = { formation: '4-3-3', players: b.players.map(p => p.id) }; startLeague(st, db);
    const a = structuredClone(st), c = structuredClone(st), half = halfway(st); assert.equal(half, legs === 2 ? 7 : 4);
    for (let i = 0; i < half; i++) playRound(a, db);
    playUntil(c, db, half); assert.equal(JSON.stringify(a), JSON.stringify(c)); assert(!c.done);
    playUntil(c, db, 99); while (!a.done) playRound(a, db); assert.equal(JSON.stringify(a), JSON.stringify(c)); assert(c.done);
  }
});

test('een voorspelling verandert niets aan de wedstrijden, en een kapotte voorspelling wordt weggegooid', () => {
  const st = draftAll(6, HUMAN.beste), b = bestFor(squadOf(st, db, 0), '4-3-3', { repl: 0 });
  st.lineups[0] = { formation: '4-3-3', players: b.players.map(p => p.id) }; startLeague(st, db);
  const a = structuredClone(st), c = structuredClone(st); c.media = mediaForecast(c, db); c.media.forEach(m => m.rank.reverse());
  playUntil(a, db, 99); playUntil(c, db, 99); assert.equal(JSON.stringify(a.results), JSON.stringify(c.results));
  assert(validate(structuredClone(c), db).media); c.media[0].rank = [99]; assert.equal(validate(c, db).media, undefined);
});

test('blessures en schorsingen uit: niemand mist ooit een wedstrijd', () => {
  const run = injuries => { let out = 0, hurt = 0; for (let s = 1; s <= 4; s++) { const st = draftAll(s, HUMAN.beste, { legs: 2, injuries }), b = bestFor(squadOf(st, db, 0), '4-3-3', { repl: 0 }); st.lineups[0] = { formation: '4-3-3', players: b.players.map(p => p.id) }; startLeague(st, db); while (!st.done) { playRound(st, db); out += Object.keys(st.out).length; } hurt += st.results.flat().flatMap(g => g.ev).filter(e => e.t === 'i').length; } return [out, hurt]; };
  assert.deepEqual(run(false), [0, 0]); const [out, hurt] = run(true); assert(out > 0 && hurt > 0);
});

test('kwaliteit telt: een duidelijk beter elftal wint meestal, verliest zelden dik, en een verrassing blijft mogelijk', () => {
  const r = [0, 0, 0]; let thick = 0, n = 0;
  for (let s = 1; s <= 10; s++) {
    const st = draftAll(s, HUMAN.beste, { difficulty: 'makkelijk' }), T = st.managers.map((m, i) => { const sq = squadOf(st, db, i), b = bestLineup(sq, m.prefer); return { ...team(b.players, b.formation), bench: sq.filter(p => !b.players.includes(p)) }; }), rng = makeRng({ rng: s });
    for (const A of T) for (const B of T) { const d = A.q.overall - B.q.overall; if (d < 2 || d > 3) continue; for (let k = 0; k < 40; k++) { const { g } = simulateMatch(A, B, rng); r[g[0] > g[1] ? 0 : g[0] === g[1] ? 1 : 2]++; thick += g[1] - g[0] >= 3; n++; } }
  }
  assert(n > 500); const p = r.map(x => x / n); assert(p[0] > 0.7 && p[0] < 0.9, 'winst ' + p); assert(p[2] > 0.04 && p[2] < 0.16, 'verlies ' + p); assert(thick / n < 0.035, 'dik ' + thick / n);
});

test('beker: knock-out met 4, 2 en 1 duels, strafschoppen beslissen, winnaar bovenaan', () => {
  let pens = 0, seen = 0;
  for (let s = 1; s <= 5; s++) {
    const base = draftAll(s, HUMAN.beste, { legs: 0 }), b = bestFor(squadOf(base, db, 0), '4-3-3', { repl: 0 }); base.lineups[0] = { formation: '4-3-3', players: b.players.map(p => p.id) };
    for (let k = 0; k < 24; k++) {
      const st = structuredClone(base); st.rng = s * 1000 + k; startLeague(st, db); if (!k) { st.media = mediaForecast(st, db); assert.equal(st.media.length, 4); assert(validate(structuredClone(st), db).media); }
      const twin = structuredClone(st); assert.equal(new Set(st.fixtures[0].flat()).size, 8);
      while (!st.done) { const g = playRound(st, db); validate(structuredClone(st), db); g.forEach(x => { assert(won(x) >= 0); assert.equal(!!x.pens, x.g[0] === x.g[1]); if (x.pens) { pens++; assert(x.pens[0] !== x.pens[1]); } seen++; }); }
      playUntil(twin, db, 99); assert.equal(JSON.stringify(st), JSON.stringify(twin));
      assert.deepEqual(st.results.map(r => r.length), [4, 2, 1]);
      for (let r = 1; r < 3; r++) assert.deepEqual(st.fixtures[r].flat().sort(), st.results[r - 1].map(g => (won(g) ? g.a : g.h)).sort());
      const T = table(st), F = st.results[2][0]; assert.equal(T[0].m, won(F) ? F.a : F.h); assert.equal(T[1].m, won(F) ? F.h : F.a); assert.equal(outIn(st, T[0].m), -1); assert.deepEqual(T.map(r => r.w), [3, 2, 1, 1, 0, 0, 0, 0]);
      if (!k) assert(seasonStats(st, db).keepers.length);
    }
  }
  assert(pens / seen > 0.1 && pens / seen < 0.4, 'strafschoppen ' + pens / seen);
});
