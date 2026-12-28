// Draftmechanisme. `state.picks` is de enige bron van waarheid over wie waar speelt;
// selecties en blokkades worden eruit afgeleid, dus dubbele toewijzing kan niet ontstaan.
// Binnen een ronde heeft iedere manager een andere set voor zich. Niemand kan dus kapen terwijl jij nadenkt.
import { makeRng } from './rng.js';
import { mayPick, missing, SQUAD_SIZE } from './squad.js';
import { choose, scoreCandidates } from './ai.js';

export const owners = st => new Map(st.picks.map(k => [k.p, k.m]));
export const squadOf = (st, db, m) => st.picks.filter(k => k.m === m).map(k => db.get(k.p));
export const setOf = (st, m, round = st.round) => (round + st.seat[m]) % st.sets.length;
export const roundOf = (st, m, set) => (set - st.seat[m] + st.sets.length) % st.sets.length;   // wanneer m deze set krijgt
export const pickOf = (st, m, round = st.round) => st.picks.find(k => k.r === round && k.m === m);
export const roundDone = st => st.picks.filter(k => k.r === st.round).length >= st.managers.length;

export function pick(st, db, m, pid) {
  if (st.phase !== 'draft') throw new Error('De draft is klaar');
  if (pickOf(st, m)) throw new Error('Deze manager heeft al gekozen in deze ronde');
  const s = setOf(st, m), sq = squadOf(st, db, m);
  if (!st.sets[s].includes(pid)) throw new Error('Speler zit niet in deze set');
  if (st.picks.some(k => k.p === pid)) throw new Error('Speler is al gekozen');
  if (st.managers[m].human && !mayPick(sq, db.get(pid), st.rounds)) throw new Error('Eerst een verplichte positie vullen');
  st.picks.push({ r: st.round, m, p: pid, s });
}
const available = (st, db, m) => { const own = owners(st); return st.sets[setOf(st, m)].filter(id => !own.has(id)).map(db.get); };
const accepts = (type, p) => type.accept.some(a => p.pos.includes(a));

// GARANTIE voor de menselijke speler: een AI pakt nooit de laatste kandidaat voor een gat dat jij nog hebt
// uit een set die jij nog moet krijgen. Elke set begint met minstens twee kandidaten per positie.
export function reserved(st, db, m, avail) {
  const out = new Set(), s = setOf(st, m);
  st.managers.forEach((mg, h) => {
    if (h === m || roundOf(st, h, s) <= st.round) return;
    const need = [...new Set(missing(squadOf(st, db, h)))], tight = st.rounds - squadOf(st, db, h).length - need.length <= 3;
    if (!mg.human && !tight) return;                        // onderling houden AI's pas rekening met elkaar als het knelt
    need.forEach(t => { const c = avail.filter(p => accepts(t, p)); if (c.length === 1) out.add(mg.human ? c[0].id : -c[0].id); });
  });
  return out;
}
// Kan deze manager zijn gaten nog kwijt in de sets die hij nog krijgt? Per gat is een andere set nodig,
// en een set telt alleen mee als er na de bezoekers voor hem naar verwachting nog een kandidaat is.
export function canFinish(st, db, m, squad) {
  const gaps = missing(squad); if (!gaps.length) return true;
  const own = owners(st), sets = [];
  for (let r = st.round + 1; r < st.rounds; r++) {
    const s = setOf(st, m, r), left = st.sets[s].filter(id => !own.has(id)).map(db.get);
    const before = st.managers.filter((_, q) => q !== m && roundOf(st, q, s) >= st.round && roundOf(st, q, s) < r).length;
    sets.push(gaps.map(g => left.filter(p => accepts(g, p)).length > Math.min(2, Math.ceil(before / 2))));
  }
  const owner = Array(sets.length).fill(-1);
  const fit = (g, seen) => sets.some((ok, i) => { if (!ok[g] || seen[i]) return false; seen[i] = true; if (owner[i] < 0 || fit(owner[i], seen)) { owner[i] = g; return true; } return false; });
  return gaps.every((_, g) => fit(g, []));
}
export function aiPick(st, db, m) {
  const mg = st.managers[m], squad = squadOf(st, db, m), all = available(st, db, m), res = reserved(st, db, m, all);
  const forHuman = all.filter(p => !res.has(p.id)), polite = forHuman.filter(p => !res.has(-p.id));
  const gaps = missing(squad).length, slack = st.rounds - squad.length - gaps;
  // Ruim op tijd gaten vullen: de AI weet niet wat er nog in latere sets over is.
  const before = missing(squad).length, tight = slack <= 1 || gaps > 0 && st.round > 5;
  const strict = list => { let l = list.filter(p => mayPick(squad, p, st.rounds)); if (!tight || !gaps) return l;
    // Kleine vijver, weinig reserve: bewaar de laatste vrije keuzes en vul een gat zodra het kan.
    if (db.small && slack <= 2) { const f = l.filter(p => missing([...squad, p]).length < before); if (f.length) l = f; }
    const safe = l.filter(p => canFinish(st, db, m, [...squad, p])); if (safe.length) return safe;
    return l.filter(p => missing([...squad, p]).length < before); };
  const loose = list => list.filter(p => mayPick(squad, p, st.rounds));
  const options = [strict(polite), strict(forHuman), loose(polite), loose(forHuman), forHuman, all].find(l => l.length);
  const p = choose({ squad, options, persona: mg.persona, prefer: mg.prefer, round: st.round, rounds: st.rounds, difficulty: st.settings.difficulty, rng: makeRng(st) });
  pick(st, db, m, p.id);
  return p;
}
export const aiRound = (st, db) => st.managers.forEach((mg, m) => { if (!mg.human && !pickOf(st, m)) aiPick(st, db, m); });

// Voorstel voor als de tijd om is.
export function suggest(st, db, m) {
  const squad = squadOf(st, db, m), options = available(st, db, m).filter(p => mayPick(squad, p, st.rounds));
  return scoreCandidates({ squad, options, persona: 'realist', prefer: '4-3-3', round: st.round, rounds: st.rounds }).reduce((a, b) => (b.score > a.score ? b : a)).p;
}
export function nextRound(st) {
  if (!roundDone(st)) throw new Error('Ronde loopt nog');
  if (st.round + 1 >= st.rounds) st.phase = 'lineup'; else { st.round++; st.left = st.settings.timer || 0; }
}
export { SQUAD_SIZE };
