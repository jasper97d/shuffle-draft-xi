// Opstellingen: beste elf zoeken en de kwaliteit van een elftal beoordelen.
import { FORMATIONS, ratingAt, canPlay } from './positions.js';

// Hongaarse methode, rijen <= kolommen, minimaliseert kosten.
function assign(cost) {
  const n = cost.length, m = cost[0].length, u = new Float64Array(n + 1), v = new Float64Array(m + 1), p = new Int32Array(m + 1), way = new Int32Array(m + 1);
  for (let i = 1; i <= n; i++) {
    p[0] = i; let j0 = 0; const minv = new Float64Array(m + 1).fill(Infinity), used = new Uint8Array(m + 1);
    do {
      used[j0] = 1; const i0 = p[j0]; let d = Infinity, j1 = 0;
      for (let j = 1; j <= m; j++) if (!used[j]) {
        const c = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (c < minv[j]) { minv[j] = c; way[j] = j0; }
        if (minv[j] < d) { d = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= m; j++) if (used[j]) { u[p[j]] += d; v[j] -= d; } else minv[j] -= d;
      j0 = j1;
    } while (p[j0]);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const res = Array(n).fill(-1);
  for (let j = 1; j <= m; j++) if (p[j]) res[p[j] - 1] = j - 1;
  return res;
}

// Beste verdeling van een (mogelijk onvolledige) selectie. Lege plekken tellen als `repl`.
export function bestFor(squad, formation, { repl = 70, emergency = false } = {}) {
  const slots = FORMATIONS[formation];
  const cost = slots.map(sl => [
    ...squad.map(p => (canPlay(p, sl.pos) ? -ratingAt(p, sl.pos) : emergency ? -ratingAt(p, sl.pos) * 0.5 : 1e4)),
    ...slots.map(() => -repl),
  ]);
  const a = assign(cost);
  let total = 0;
  const players = a.map((j, i) => { total += -cost[i][j]; return j < squad.length ? squad[j] : null; });
  return { formation, players, total };
}

// Hoeveel elke plek bijdraagt aan aanval / middenveld / verdediging.
const SHARE = { GK: [0, 0, 0], CB: [0, 0.05, 0.95], RB: [0.15, 0.15, 0.7], LB: [0.15, 0.15, 0.7], RWB: [0.27, 0.23, 0.5], LWB: [0.27, 0.23, 0.5], DM: [0.03, 0.6, 0.37], CM: [0.17, 0.7, 0.13], AM: [0.5, 0.47, 0.03], RW: [0.77, 0.2, 0.03], LW: [0.77, 0.2, 0.03], ST: [0.95, 0.05, 0] };
const NORM = [3.05, 2.95, 3.75], BODIES = [8, 9, 11];

// Lijnen, balans en totaal. `xi` = [{p, pos, r}]; r kan door vermoeidheid of invallen afwijken.
export function rateXI(xi) {
  const sum = [0, 0, 0], w = [0, 0, 0], low = [99, 99, 99]; let gk = 35, fit = 0;
  for (const { p, pos, r } of xi) {
    if (pos === 'GK') gk = r;
    fit += p.pos[0] === pos ? 1 : p.pos.includes(pos) ? 0.9 : canPlay(p, pos) ? 0.75 : 0.2;
    SHARE[pos].forEach((s, i) => { sum[i] += s * r; w[i] += s; if (s >= 0.45 && r < low[i]) low[i] = r; });
  }
  // Gemiddelde, met extra gewicht voor de zwakste schakel en voor de mankracht in de linie.
  const line = sum.map((x, i) => { const avg = w[i] ? x / w[i] : 40; return avg * 0.8 + Math.min(avg, low[i]) * 0.2 + BODIES[i] * Math.log(Math.max(0.3, w[i] / NORM[i])); });
  const spread = Math.max(...line, gk) - Math.min(...line, gk);
  const penalty = Math.max(0, spread - 5) * 0.22;     // topzware teams vallen uit elkaar
  const [att, mid, def] = line.map(x => x - penalty), g = gk - penalty * 0.5;
  return { att, mid, def, gk: g, balance: Math.max(0, Math.round(100 - Math.max(0, spread - 2) * 5)), fit: Math.round(fit / 11 * 100), overall: att * 0.34 + mid * 0.19 + def * 0.32 + g * 0.15 };
}
// Flankduels: jouw aanvaller aan een kant tegen hun back aan die kant (hun rechtsback staat tegenover jouw linksbuiten).
export function flankDuels(me, op) {
  const at = (xi, ...ps) => ps.map(pos => xi.find(x => x.pos === pos)).find(Boolean);
  return [['L', at(me, 'LW', 'LWB'), at(op, 'RB', 'RWB')], ['R', at(me, 'RW', 'RWB'), at(op, 'LB', 'LWB')]].filter(([, a, d]) => a && d).map(([side, att, def]) => ({ side, att, def }));
}
// Alleen een overwicht telt extra. Daardoor maakt het uit welke back je tegenover hun beste buitenspeler zet.
export const flankBonus = (me, op) => flankDuels(me, op).reduce((s, { att, def }) => s + Math.min(12, Math.max(0, att.r - def.r)) * 0.13, 0);
export const toXI = (players, formation) => players.map((p, i) => ({ p, pos: FORMATIONS[formation][i].pos, r: p ? ratingAt(p, FORMATIONS[formation][i].pos) : 0 })).filter(x => x.p);

// AI-opstelling: alle formaties proberen, met een lichte voorkeur voor de eigen speelwijze.
export function bestLineup(squad, prefer) {
  let best = null;
  for (const f of Object.keys(FORMATIONS)) {
    const b = bestFor(squad, f, { repl: 20, emergency: true });
    if (b.players.includes(null)) continue;
    const score = rateXI(toXI(b.players, f)).overall + (f === prefer ? 0.6 : 0);
    if (!best || score > best.score) best = { formation: f, players: b.players, score };
  }
  return best;
}

// Een vaste opstelling waarin afwezigen worden vervangen door de beste passende reserve.
export function patchLineup(players, formation, squad, isOut) {
  const out = [...players], slots = FORMATIONS[formation], swaps = [];
  out.forEach((p, i) => {
    if (p && !isOut(p)) return;
    const pos = slots[i].pos;
    const c = squad.filter(q => !isOut(q) && !out.includes(q)).sort((a, b) => ratingAt(b, pos) - ratingAt(a, pos))[0];
    swaps.push({ out: p, in: c, pos }); out[i] = c;
  });
  return { players: out, swaps };
}
