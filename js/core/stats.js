// Seizoensstatistieken, volledig afgeleid uit de wedstrijdverslagen.
import { table, fielded } from './league.js';
import { rateXI, toXI } from './lineup.js';
import { owners } from './draft.js';
import { LINE_OF } from './positions.js';

export function playerStats(st) {
  const own = owners(st), S = new Map();
  for (const g of st.results.flat()) for (const [id, l] of Object.entries(g.pl)) {
    const p = +id, s = S.get(p) || { p, m: own.get(p), apps: 0, min: 0, g: 0, a: 0, sum: 0, cs: 0, ga: 0, sv: 0, pos: l.pos };
    s.apps++; s.min += l.min; s.g += l.g; s.a += l.a; s.sum += l.r * l.min;
    if (l.pos === 'GK') { s.ga += g.g[1 - l.s]; s.sv += g.st[l.s].saves; if (!g.g[1 - l.s] && l.min >= 60) s.cs++; }
    S.set(p, s);
  }
  return [...S.values()].map(s => ({ ...s, avg: s.sum / Math.max(1, s.min) }));
}

export function seasonStats(st, db) {
  const T = table(st), P = playerStats(st), games = st.results.flat(), rounds = st.results.length;
  const reg = P.filter(s => s.min >= rounds * 90 * 0.55);
  const top = (a, ...f) => [...a].sort((x, y) => { for (const k of f) { const d = k(y) - k(x); if (d) return d; } return 0; });
  const teamRating = T.map(r => { const f = fielded({ ...st, out: {} }, db, r.m); return { m: r.m, v: rateXI(toXI(f.players, f.formation)).overall }; }).sort((a, b) => b.v - a.v);
  const score = s => s.avg * 10 + s.g * 1.1 + s.a * 0.8 + (LINE_OF[s.pos] === 'GK' || LINE_OF[s.pos] === 'DEF' ? 1.5 : 0) - T.findIndex(r => r.m === s.m) * 0.35;
  return {
    table: T, scorers: top(P, s => s.g, s => s.a, s => -s.min), assists: top(P, s => s.a, s => s.g, s => -s.min),
    keepers: top(reg.filter(s => s.pos === 'GK'), s => s.avg, s => s.cs), best: top(reg, score),
    attack: top(T, r => r.gf)[0], defence: top(T, r => -r.ga)[0], wins: top(T, r => r.w)[0], teamRating: teamRating[0],
    biggest: top(games, g => Math.abs(g.g[0] - g.g[1]), g => g.g[0] + g.g[1])[0],
    goals: games.reduce((s, g) => s + g.g[0] + g.g[1], 0), games: games.length,
  };
}
