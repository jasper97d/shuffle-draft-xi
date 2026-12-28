// Assistent en media. Alles hier is afgeleid uit hetzelfde model als de wedstrijden; geen advies zonder doorrekening.
import { FORMATIONS, canPlay } from './positions.js';
import { rateXI, toXI, bestFor, flankDuels, flankBonus } from './lineup.js';
import { squadOf } from './draft.js';
import { fielded, odds, isCup } from './league.js';
import { makeRng } from './rng.js';

const LN = { att: 'aanval', mid: 'middenveld', def: 'verdediging', gk: 'keeper' }, KEYS = Object.keys(LN);
const nl = (x, d = 1) => x.toFixed(d).replace('.', ',');
const short = n => { const w = n.split(' '); return w.length < 2 || /^(Junior|Júnior|Jr\.?|Filho|Neto)$/.test(w.at(-1)) ? n : w.slice(1).join(' '); };
const list = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' en ' + a.at(-1));
export const team = (players, formation) => { const xi = toXI(players, formation); return { players, formation, xi, q: rateXI(xi) }; };

// Kansen op winst, gelijk en verlies zonder te loten: verwachte goals per ploeg, daarna Poisson.
export function predict(A, B) {
  const lam = (x, y) => {
    const p = Math.max(0.25, Math.min(0.75, 0.5 + (x.q.mid - y.q.mid) * 0.05)), edge = x.q.att - y.q.def + flankBonus(x.xi, y.xi);
    return Math.min(5, 1.25 * Math.pow(p / 0.5, 0.6) * Math.exp(edge * 0.12 + (x.q.overall - y.q.overall) * 0.075 - (y.q.gk - 84 - y.players[0].shift) * 0.06));
  };
  const pois = l => { const o = [Math.exp(-l)]; for (let k = 1; k < 10; k++) o.push(o[k - 1] * l / k); return o; };
  const a = pois(lam(A, B)), b = pois(lam(B, A)), r = [0, 0, 0];
  a.forEach((x, i) => b.forEach((y, j) => { r[i > j ? 0 : i === j ? 1 : 2] += x * y; }));
  const t = r[0] + r[1] + r[2]; return r.map(x => x / t);
}
const points = (me, rivals) => rivals.reduce((s, o) => { const [w, d] = predict(me, o); return s + 3 * w + d; }, 0) / rivals.length;

// Advies bij de huidige elf. In de competitie telt alleen de eerstvolgende tegenstander.
export function assistant(st, db) {
  const L = st.lineups[0], ids = L.players;
  if (ids.includes(null)) return null;
  const next = st.phase === 'league' && !st.done ? st.fixtures[st.results.length].find(g => g.includes(0)) : null;
  const all = st.managers.map((mg, m) => (m ? { ...team(...(f => [f.players, f.formation])(fielded(st, db, m))), mg, m } : null)).slice(1);
  const rivals = next ? all.filter(r => next.includes(r.m)) : all;
  const now = ids.map(id => db.get(id)), me = team(now, L.formation), slots = FORMATIONS[L.formation], base = points(me, rivals);
  const squad = squadOf(st, db, 0), bench = squad.filter(p => !ids.includes(p.id)), fitBench = bench.filter(p => !st.out[p.id]);

  // 1. Alle mogelijke ingrepen doorrekenen.
  const opts = [], add = (players, formation, o) => { const t = team(players, formation); opts.push({ ...o, t, players: players.map(p => p.id), formation, gain: points(t, rivals) - base }); };
  now.forEach((p, i) => {
    fitBench.forEach(b => { if (canPlay(b, slots[i].pos)) add(now.with(i, b), L.formation, { kind: 'in', who: [b, p], pos: slots[i].pos }); });
    now.forEach((q, j) => { if (j > i && slots[i].pos !== slots[j].pos && canPlay(p, slots[j].pos) && canPlay(q, slots[i].pos)) add(now.with(i, q).with(j, p), L.formation, { kind: 'swap', who: [p, q], pos: slots[i].pos, pos2: slots[j].pos }); });
  });
  for (const f of Object.keys(FORMATIONS)) if (f !== L.formation) { const b = bestFor(squad.filter(p => !st.out[p.id]), f, { repl: 0 }); if (!b.players.includes(null)) add(b.players, f, { kind: 'form', who: [] }); }
  opts.sort((a, b) => b.gain - a.gain);
  const scale = Math.min(1, base);   // een zwak team wint weinig punten; meet winst dan naar verhouding
  const tips = [], used = new Set();
  for (const o of opts) {
    if (tips.length === 2) break;
    if (o.gain < (o.kind === 'form' ? 0.06 : 0.025) * scale) continue;
    if (o.who.some(p => used.has(p.id)) || (o.kind === 'form' && tips.some(t => t.kind === 'form'))) continue;
    o.who.forEach(p => used.add(p.id)); tips.push({ kind: o.kind, players: o.players, formation: o.formation, gain: o.gain, text: tipText(o, me, rivals, next) });
  }

  // 2. Wat valt op, vergeleken met de andere zeven.
  const notes = [], ranks = Object.fromEntries(KEYS.map(k => [k, 1 + all.filter(r => r.q[k] > me.q[k]).length]));
  const avg = k => all.reduce((s, r) => s + r.q[k], 0) / all.length, diff = KEYS.map(k => ({ k, d: me.q[k] - avg(k) })).sort((a, b) => b.d - a.d), hi = diff[0], lo = diff.at(-1);
  if (next) {
    const o = rivals[0], c = KEYS.map(k => ({ k, d: me.q[k] - o.q[k] })).sort((a, b) => b.d - a.d);
    notes.push(`Tegen ${o.mg.team} ${c[0].d > 0.5 ? `hebben we het voordeel bij ${art(c[0].k)} (${nl(me.q[c[0].k])} tegen ${nl(o.q[c[0].k])})` : 'zijn we op geen enkele linie duidelijk beter'}${c[3].d < -0.5 ? `. Oppassen bij ${art(c[3].k)}: daar zijn zij sterker (${nl(o.q[c[3].k])} tegen ${nl(me.q[c[3].k])}).` : '. Zij steken nergens echt boven ons uit.'}`);
  } else {
    if (hi.d > 0.5) notes.push(`Onze kracht is ${art(hi.k)}: nummer ${ranks[hi.k]} van de acht, ${nl(hi.d)} punt boven het gemiddelde van de rest.`);
    notes.push(lo.d < -0.7 ? `Kwetsbaar is ${art(lo.k)}: nummer ${ranks[lo.k]} van de acht, ${nl(-lo.d)} punt onder het gemiddelde van de rest.` : 'Een echte zwakke linie zie ik niet. Overal doen we minstens ongeveer mee met de rest.');
  }
  // 3. Flanken: hun buitenspeler tegen onze back.
  const threats = [['L', 'linksbuiten', 'rechter'], ['R', 'rechtsbuiten', 'linker']].map(([s, wing, ours]) => {
    const d = rivals.map(r => ({ r, f: flankDuels(r.xi, me.xi).find(x => x.side === s) })).filter(x => x.f).map(x => ({ ...x, d: x.f.att.r - x.f.def.r })).sort((a, b) => b.d - a.d);
    return { wing, ours, back: d[0]?.f.def, over: d.filter(x => x.d >= 2), worst: d[0] };
  }).filter(t => t.over.length).sort((a, b) => b.over.length - a.over.length || b.worst.d - a.worst.d)[0];
  if (threats && (next || threats.over.length >= 3)) {
    const w = threats.worst, who = `${w.f.att.p.name} (${Math.round(w.f.att.r)})`;
    notes.push(next ? `Let op onze ${threats.ours}kant: ${who} is daar beter dan ${short(threats.back.p.name)} (${Math.round(threats.back.r)}).`
      : `Over onze ${threats.ours}kant wordt het lastig: ${threats.over.length} van de 7 tegenstanders hebben daar een betere aanvaller dan ${short(threats.back.p.name)} (${Math.round(threats.back.r)}). De gevaarlijkste is ${who} van ${w.r.mg.team}.`);
  } else notes.push(next ? 'Op de flanken kunnen onze backs hun buitenspelers aan.' : 'Onze backs kunnen de meeste buitenspelers van de andere teams aan.');
  // 4. Bank.
  const bare = [...new Set(slots.map(s => s.pos))].filter(pos => !fitBench.some(b => canPlay(b, pos)));
  if (bare.length) notes.push(`De bank is niet compleet: voor ${list(bare)} hebben we geen vervanger. Valt daar iemand uit, dan moeten we schuiven.`);

  const place = 1 + all.filter(r => points(r, [me, ...all.filter(x => x !== r)]) > points(me, all)).length;
  const [w, d, l] = next ? (o => (next[0] === 0 ? o : [...o].reverse()))(odds(st, db, ...next)) : [];
  const head = tips.length ? (tips[0].gain > 0.12 * scale ? 'Hier laten we echt iets liggen.' : 'Bijna goed, ik zou nog iets kleins veranderen.') : 'Staat goed zo, ik zou niets veranderen.';
  const sum = next ? `Ik reken op ${w}% kans op winst, ${d}% op ${isCup(st) ? 'strafschoppen' : 'gelijk'} en ${l}% op verlies.` : place === 1 ? 'Op papier zijn we de sterkste van de acht.' : `Op papier zijn we nummer ${place} van de acht.`;
  return { head, sum, notes, tips, ranks };
}
const art = k => ({ att: 'de aanval', mid: 'het middenveld', def: 'de verdediging', gk: 'de keeper' }[k]);
function tipText(o, me, rivals, next) {
  const d = KEYS.map(k => ({ k, d: o.t.q[k] - me.q[k] })).sort((a, b) => b.d - a.d)[0];
  const load = t => rivals.reduce((s, r) => s + flankBonus(r.xi, t.xi), 0) / rivals.length, push = t => rivals.reduce((s, r) => s + flankBonus(t.xi, r.xi), 0) / rivals.length;
  const def = load(me) - load(o.t), att = push(o.t) - push(me), them = next ? rivals[0].mg.team : 'de tegenstanders';
  const wing = s => { const a = rivals.map(r => flankDuels(r.xi, me.xi).find(x => x.side === s)?.att.r).filter(Boolean); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; };
  let why;
  if (def > Math.max(att, d.d * 0.6, 0.02)) { const l = wing('L'), r = wing('R'); why = o.kind === 'swap' && Math.abs(l - r) > 0.5 ? `${them} ${next ? 'is' : 'zijn'} ${l > r ? 'linksvoor' : 'rechtsvoor'} sterker (gemiddeld ${nl(Math.max(l, r))} tegen ${nl(Math.min(l, r))} aan de andere kant), dus daar wil ik onze beste back` : `zo staan we steviger tegen de buitenspelers van ${them}`; }
  else if (att > Math.max(d.d * 0.6, 0.02)) why = `zo krijgen onze buitenspelers een gunstiger duel met de backs van ${them}`;
  else why = `${art(d.k)} wordt er ${nl(Math.max(0.1, d.d))} punt sterker van`;
  const act = o.kind === 'in' ? `Zet ${o.who[0].name} op ${o.pos} in plaats van ${o.who[1].name}` : o.kind === 'swap' ? `Wissel ${o.who[0].name} (${o.pos}) en ${o.who[1].name} (${o.pos2}) van plek` : `Ga over op ${o.formation}`;
  return `${act}: ${why}.`;
}

// Voorspellingen van vier verzonnen media, elk met een eigen kijk. Vastgelegd bij de start, zodat je ze later kunt afrekenen.
export function mediaForecast(st, db) {
  const T = st.managers.map((mg, m) => { const f = fielded(st, db, m); return { ...team(f.players, f.formation), m, name: mg.team, bench: f.bench, squad: squadOf(st, db, m) }; });
  const rng = makeRng({ rng: T.reduce((s, t) => (s * 31 + t.players[10].id) | 0, 7) }), N = 3000;
  const cup = isCup(st), semi = T.map(() => 0), W = cup && T.map(a => T.map(b => { const [w, d] = predict(a, b); return w + d / 2; }));
  const P = st.fixtures.flat().map(([h, a]) => [h, a, predict(T[h], T[a])]), title = T.map(() => 0), pts = T.map(() => 0), mine = T.map(() => 0);
  // Beker: speel het schema uit. Hier is pts het gemiddelde aantal gewonnen rondes.
  if (cup) for (let i = 0; i < N; i++) {
    let left = st.fixtures[0].flat();
    while (left.length > 1) { const w = []; for (let k = 0; k < left.length; k += 2) w.push(rng.next() < W[left[k]][left[k + 1]] ? left[k] : left[k + 1]); left = w; left.forEach(m => { pts[m] += 1 / N; }); if (left.length === 4) left.forEach(m => { semi[m]++; }); }
    title[left[0]]++;
  } else for (let i = 0; i < N; i++) {
    const s = T.map(() => rng.next() * 0.5);
    for (const [h, a, [w, d]] of P) { const x = rng.next(); if (x < w) s[h] += 3; else if (x < w + d) { s[h]++; s[a]++; } else s[a] += 3; }
    s.forEach((x, m) => { pts[m] += Math.floor(x) / N; }); title[s.indexOf(Math.max(...s))]++; mine[s.filter(x => x > s[0]).length]++;
  }
  const stars = t => [...t.xi].sort((a, b) => b.p.ovr - a.p.ovr).slice(0, 3), minLine = t => KEYS.map(k => ({ k, v: t.q[k] })).sort((a, b) => a.v - b.v)[0];
  const depth = t => [...t.bench].filter(p => p.pos[0] !== 'GK').sort((a, b) => b.ovr - a.ovr).slice(0, 5).reduce((s, p) => s + p.ovr / 5, 0);
  const make = (name, kind, score, whyTop, whyMe) => {
    const o = [...T].sort((a, b) => score(b) - score(a)), at = o.findIndex(t => t.m === 0), me = o[at];
    return { name, kind, rank: o.map(t => t.m), text: at === 0 ? whyMe(me, 1, o) : `${whyTop(o[0])} ${whyMe(me, at + 1, o)}` };
  };
  // Smalste reeks plekken waar minstens 8 van de 10 seizoenen in vallen.
  let lo = 0, hi = T.length - 1;
  for (let a = 0; a < T.length; a++) for (let b = a; b < T.length; b++) if (b - a < hi - lo && mine.slice(a, b + 1).reduce((x, y) => x + y, 0) >= N * 0.8) { lo = a; hi = b; }
  const range = `In 8 van de 10 seizoenen eindigt ${T[0].name} ergens tussen plek ${lo + 1} en ${hi + 1}.`;
  const pc = m => Math.round(title[m] / N * 100), sl = t => list(stars(t).map(x => `${short(x.p.name)} (${x.p.ovr})`));
  const semis = `De halve finale haalt ${T[0].name} in ${Math.round(semi[0] / N * 100)}% van de gevallen.`;
  return [
    cup ? make('Doelcijfers', 'datasite', t => title[t.m] + pts[t.m] * 0.01, t => `Wij speelden deze loting 3.000 keer uit en ${t.name} pakt het vaakst de beker: ${pc(t.m)}%.`,
      (t, n) => (n === 1 ? `Wij speelden deze loting 3.000 keer uit en ${t.name} pakt het vaakst de beker: ${pc(0)}%. ${semis}` : `${t.name} wint hem in ${pc(0)}% van de gevallen. ${semis}`))
    : make('Doelcijfers', 'datasite', t => pts[t.m] + title[t.m] / N * 0.01, t => `In onze 3.000 doorgerekende seizoenen wordt ${t.name} het vaakst kampioen: ${pc(t.m)}%.`,
      (t, n) => (n === 1 ? `Wij rekenden 3.000 seizoenen door en ${t.name} komt het vaakst bovenaan: ${pc(0)}%, met gemiddeld ${nl(pts[0])} punten. ${range}` : `${t.name} haalt gemiddeld ${nl(pts[0])} punten en pakt in ${pc(0)}% van de gevallen de titel. ${range}`)),
    make('Studio Zijlijn', 'praatprogramma', t => stars(t).reduce((s, x) => s + x.p.ovr, 0) + t.q.overall / 100, t => `Winnaars heb je nodig, geen spreadsheets. ${t.name} heeft ze: ${sl(t)}.`,
      (t, n) => (n === 1 ? `Wie ${sl(t)} kan opstellen, moet gewoon ${cup ? 'de beker pakken' : 'kampioen worden'}. Alles minder dan ${cup ? 'de beker' : 'de titel'} is voor ${t.name} een mislukking.` : n <= 3 ? `${t.name} kan met ${sl(t)} zeker meedoen.` : `Bij ${t.name} zijn ${sl(t)} de grote namen. Dat is aan deze tafel niet genoeg voor ${cup ? 'de beker' : 'de titel'}.`)),
    make('De Middenstip', 'tactisch weekblad', t => minLine(t).v + t.q.fit * 0.02 + t.q.balance * 0.01, t => `Een ploeg is zo goed als haar minste linie, en ${t.name} heeft de hoogste ondergrens.`,
      (t, n) => { const x = minLine(t); return `${n === 1 ? `Geen ploeg heeft zo weinig zwakke plekken als ${t.name}.` : ''} ${n > 1 ? `Bij ${t.name} is` : 'Zelfs'} ${art(x.k)} ${n > 1 ? 'de laagste linie, op' : 'komt als laagste linie nog op'} ${nl(x.v)}. De ${t.formation} ${t.q.fit >= 95 ? 'past de spelers goed' : `wringt nog wat: niet iedereen speelt op zijn beste plek`}.`.trim(); }),
    make('Radio Tribune', 'supportersradio', t => depth(t) + t.q.overall * 0.3, t => `${cup ? 'Een beker' : 'Een seizoen'} win je met zijn achttienen. ${t.name} heeft de sterkste combinatie van basis en bank.`,
      (t, n) => { const b = [...t.bench].filter(p => p.pos[0] !== 'GK').sort((a, c) => c.ovr - a.ovr)[0], rk = 1 + T.filter(x => depth(x) > depth(t)).length; return `${n === 1 ? (cup ? 'Een beker' : 'Een seizoen') + ' win je met zijn achttienen, dus wij gaan voor ' + t.name + '.' : ''} De bank van ${t.name} is nummer ${rk} van de acht${b ? `, met ${b.name} (${b.ovr}) als eerste invaller` : ''}.${rk >= 6 && st.settings.injuries !== false ? ' Met blessures wordt het snel dun.' : ''}`.trim(); }),
  ];
}
