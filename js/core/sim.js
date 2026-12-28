// Wedstrijdsimulatie: liniekracht -> balbezit -> schoten -> xG per schot -> doelpunten.
import { rateXI, toXI, flankBonus } from './lineup.js';
import { ratingAt, canPlay, LINE_OF } from './positions.js';

const SHOOT = { GK: 0, CB: 0.45, RB: 0.5, LB: 0.5, RWB: 0.8, LWB: 0.8, DM: 0.7, CM: 1.4, AM: 2.8, RW: 3.3, LW: 3.3, ST: 5 };
const CREATE = { GK: 0.05, CB: 0.35, RB: 1.5, LB: 1.5, RWB: 2, LWB: 2, DM: 1.1, CM: 2.2, AM: 3.4, RW: 3, LW: 3, ST: 1.5 };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Hoe zwaar kwaliteit telt tegenover toeval. Afgesteld met tools/strength.mjs.
// form: dagvorm (spreiding in ratingpunten), poss/shots/xg/gk: effect per punt verschil, base: schoten per kwartier.
// klasse: het totale verschil in elftalsterkte; geeft de betere ploeg meer kansen en de mindere juist minder.
// grip: wie verder achterstaat dan de krachtsverhouding verklaart, zet aan; wie verder voorstaat, zakt in. margin: verwacht
// doelsaldo per punt verschil. Samen halen ze zowel vreemde nederlagen als monsterscores weg, zonder de uitslag vast te leggen.
export const SIM = { form: 0.4, poss: 0.05, shots: 0.108, xg: 0.04, gk: 0.065, base: 1.35, grip: 0.3, margin: 0.5, klasse: 0.12 };

// side: { players:[11], formation, bench:[...] }
export function simulateMatch(home, away, rng, { homeAdv = 0, injuries = true } = {}) {
  const ev = [], sides = [home, away].map((s, i) => ({
    xi: toXI(s.players, s.formation), bench: [...s.bench], form: rng.gauss(SIM.form) + (i ? 0 : homeAdv), subs: 0,
    log: new Map(), g: 0, shots: 0, sot: 0, xg: 0, poss: 0, yel: 0, red: 0, saves: 0, corners: 0, fouls: 0, inj: [], sus: [],
  }));
  const note = (s, x) => { if (!s.log.has(x.p.id)) s.log.set(x.p.id, { pos: x.pos, q: x.r, on: 0, off: 90, g: 0, a: 0, y: 0, d: 0 }); return s.log.get(x.p.id); };
  sides.forEach(s => s.xi.forEach(x => note(s, x)));
  const paper = sides.map(s => rateXI(s.xi).overall);

  const swap = (s, i, m, why) => {
    const x = s.xi[i];
    const c = s.bench.filter(p => (x.pos === 'GK') === (p.pos[0] === 'GK') && (why === 'inj' || canPlay(p, x.pos)))
      .sort((a, b) => ratingAt(b, x.pos) - ratingAt(a, x.pos))[0];
    if (!c || s.subs >= 5) return false;
    const nx = { p: c, pos: x.pos, r: ratingAt(c, x.pos) + 2.5, fresh: true };   // verse benen
    s.bench.splice(s.bench.indexOf(c), 1); s.subs++;
    note(s, x).off = m; s.xi[i] = nx; const l = note(s, nx); l.on = m; l.q = ratingAt(c, x.pos);
    ev.push({ m, t: 's', s: sides.indexOf(s), p: c.id, o: x.p.id });
    return true;
  };

  // Zes blokken van een kwartier; na een uur gaan de wissels en de vermoeidheid tellen.
  for (let b = 0; b < 6; b++) {
    const t0 = b * 15;
    sides.forEach((s, si) => {
      if (b >= 4) s.xi.forEach(x => { if (!x.fresh) x.r -= 0.7; });
      if (b === 4 || b === 5) {
        const opts = s.xi.map((x, i) => {
          const best = Math.max(0, ...s.bench.filter(p => canPlay(p, x.pos) && x.pos !== 'GK').map(p => ratingAt(p, x.pos) + 2.5));
          return { i, d: best - x.r };
        }).filter(o => o.d > -3.5).sort((a, c) => c.d - a.d).slice(0, b === 4 ? 2 : 1);
        opts.forEach(o => { if (s.subs < 3) swap(s, o.i, t0 + 1 + rng.int(9)); });
      }
      if (injuries && rng.next() < 0.05) {                               // blessure
        const c = s.xi.map((x, i) => ({ x, i })).filter(o => o.x.pos !== 'GK' || s.bench.some(p => p.pos[0] === 'GK'));
        const o = rng.weighted(c, k => (k.x.pos === 'GK' ? 0.3 : 1) * (0.6 + Math.max(0, k.x.p.age - 27) * 0.08));
        const m = Math.min(90, Math.max(t0 + 1 + rng.int(14), note(s, o.x).on + 1));
        s.inj.push({ p: o.x.p.id, n: 1 + rng.int(3) }); ev.push({ m, t: 'i', s: si, p: o.x.p.id });
        if (!swap(s, o.i, m, 'inj')) o.x.r *= 0.85;
      }
      if (rng.next() < 0.3) {                                // kaart
        const x = rng.weighted(s.xi, k => ({ GK: 0.1, DEF: 1.5, MID: 1.4, ATT: 0.7 })[LINE_OF[k.pos]]);
        const l = note(s, x), m = Math.min(90, Math.max(t0 + 1 + rng.int(14), l.on + 1)); s.yel++; l.y++;
        if (l.y === 2 || rng.next() < 0.02) {
          l.d = 1; l.off = m; s.red++; if (injuries) s.sus.push(x.p.id); ev.push({ m, t: 'r', s: si, p: x.p.id });
          s.xi.splice(s.xi.indexOf(x), 1);
        } else ev.push({ m, t: 'y', s: si, p: x.p.id });
      }
    });
    const q = sides.map(s => rateXI(s.xi));
    q.forEach((r, i) => { ['att', 'mid', 'def', 'overall'].forEach(k => { r[k] += sides[i].form - sides[i].red * 4; }); });
    const poss = clamp(0.5 + (q[0].mid - q[1].mid) * SIM.poss + rng.gauss(0.045), 0.25, 0.75);
    sides[0].poss += poss; sides[1].poss += 1 - poss;
    sides.forEach((s, i) => {
      const me = q[i], op = q[1 - i], opp = sides[1 - i], edge = me.att - op.def + flankBonus(s.xi, opp.xi), pp = i ? 1 - poss : poss;
      const calm = s.g - opp.g >= 3 ? 0.5 : 1;                // ruim voor: gas terug
      const due = clamp(paper[i] - paper[1 - i], -6, 6) * SIM.margin * (b + 0.5) / 6;      // de voorsprong die je nu zou verwachten
      const push = Math.exp(SIM.klasse * clamp(me.overall - op.overall, -8, 8) - SIM.grip * clamp(s.g - opp.g - due, -4, 4));
      const n = rng.poisson(SIM.base * calm * push * Math.pow(pp / 0.5, 0.6) * Math.exp(clamp(edge, -20, 20) * SIM.shots));
      s.corners += rng.poisson(0.8 * pp / 0.5); s.fouls += rng.poisson(1.9);
      for (let k = 0; k < n; k++) {
        const pen = rng.next() < 0.009;
        const by = pen ? s.xi.reduce((a, x) => (x.p.at.fin > a.p.at.fin ? x : a)) : rng.weighted(s.xi, x => SHOOT[x.pos] * Math.exp(((x.p.at.fin + x.p.at.sho) / 2 - 75) * 0.035) + 0.001);
        const xg = pen ? 0.78 : clamp((0.025 - Math.log(1 - rng.next()) * 0.082) * Math.exp(clamp(edge, -20, 20) * SIM.xg), 0.01, 0.82);
        const keeper = opp.xi.find(x => x.pos === 'GK');
        const p = clamp(xg * Math.exp((by.p.at.fin - 82 - by.p.shift) * 0.016 - (op.gk - 83 - (keeper?.p.shift || 0)) * SIM.gk), 0.004, 0.93);
        s.shots++; s.xg += xg;
        let m = t0 + 1 + rng.int(15);
        if (rng.next() < p) {
          s.g++; s.sot++; note(s, by).g++;
          const mates = s.xi.filter(x => x !== by);
          const as = !pen && rng.next() < 0.76 ? rng.weighted(mates, x => CREATE[x.pos] * Math.exp(((x.p.at.pas + x.p.at.ins) / 2 - 75) * 0.035)) : null;
          if (as) note(s, as).a++;
          m = Math.min(90, Math.max(m, note(s, by).on + 1, as ? note(s, as).on + 1 : 0));   // een invaller scoort pas na zijn wissel
          ev.push({ m, t: 'g', s: i, p: by.p.id, a: as?.p.id, pen: pen || undefined });
        } else if (rng.next() < 0.27) { s.sot++; if (keeper) opp.saves++; }
      }
    });
  }
  ev.sort((a, b) => a.m - b.m);
  const res = [sides[0].g, sides[1].g];
  const pl = {};
  sides.forEach((s, i) => {
    const opp = sides[1 - i], diff = Math.sign(res[i] - res[1 - i]);
    for (const [id, l] of s.log) {
      const min = l.off - l.on, line = LINE_OF[l.pos], part = min / 90;
      let r = 6.45 + (l.q - 78 - s.xi[0].p.shift) * 0.035 * part + diff * 0.35 * part + l.g * 0.95 + l.a * 0.6 - l.y * 0.2 - l.d * 1.3 + rng.gauss(0.32);
      if (line === 'GK') r += s.saves * 0.16 - res[1 - i] * 0.28 + (res[1 - i] === 0 ? 0.7 : 0);
      if (line === 'DEF') r += (res[1 - i] === 0 ? 0.65 : -0.2 * res[1 - i]) * part;
      if (line === 'MID') r += (s.poss / 6 - 0.5) * 2.5 * part;
      pl[id] = { s: i, pos: l.pos, on: l.on, min, g: l.g, a: l.a, r: Math.round(clamp(r, 3.5, 10) * 10) / 10 };
    }
  });
  return {
    g: res, ev, pl,
    st: sides.map(s => ({ poss: 0, shots: s.shots, sot: s.sot, xg: Math.round(s.xg * 100) / 100, saves: s.saves, corners: s.corners, fouls: s.fouls + s.yel, yel: s.yel, red: s.red })).map((x, i, a) => { const h = Math.round(sides[0].poss / 6 * 100); return { ...x, poss: i ? 100 - h : h }; }),
    out: sides.flatMap(s => [...s.inj.map(x => ({ ...x, why: 'blessure' })), ...s.sus.map(p => ({ p, n: 1, why: 'schorsing' }))]),
  };
}
