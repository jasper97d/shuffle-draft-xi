// Sets-generator. Aan het begin liggen er evenveel vaste sets als er rondes zijn, elk met exact 20 spelers.
// Een set wordt nooit aangevuld: wie eruit gekozen is, blijft er grijs in staan. Elke manager ziet elke set precies een keer.
import { REQUIRED } from './squad.js';
import { LINE_OF } from './positions.js';

export const PACK_SIZE = 20;
// Per set minstens zoveel kandidaten per verplichte positie. Samen 19, plus 1 vrije plek.
const BASE = { GK: 2, RB: 2, LB: 2, CB: 3, 'CM/DM': 2, MID: 2, RW: 2, LW: 2, ST: 2 };
// Aantal per kwaliteitslaag: ster, sterk, degelijk, diepte. Niet elke set is even rijk.
const PLANS = [[3, 4, 8, 5], [2, 5, 8, 5], [2, 4, 9, 5], [1, 5, 8, 6], [1, 6, 8, 5], [2, 4, 8, 6]];

function draw(cands, chosen, rng) {
  let best = null, bestCost = Infinity;
  for (let i = 0; i < 14 && cands.length; i++) {
    const p = cands[rng.int(cands.length)];
    let cost = rng.next() * 1.5, league = 0;
    for (const q of chosen) {
      if (q.club === p.club) cost += 3;
      if (q.nat === p.nat) cost += 0.8;
      if (q.league === p.league) league++;
      if (Math.abs(q.age - p.age) < 2) cost += 0.12;
      if (q.pos[0] === p.pos[0]) cost += 0.4;
    }
    cost += league > 3 ? league : league * 0.3;
    if (cost < bestCost) { bestCost = cost; best = p; }
  }
  return best;
}

// Heeft een vijver te weinig spelers met een verplichte positie als hoofdpositie, dan houden we precies genoeg spelers apart die er ook
// echt spelen, uit posities met overschot. Zonder tekort (nu, all time) verandert er niets.
const keyOf = p => REQUIRED.find(r => r.accept.includes(p.pos[0]));
function reserveScarce(db, count, rng) {
  const main = r => db.list.filter(p => r.accept.includes(p.pos[0])).length, held = new Map();
  for (const r of REQUIRED) {
    const short = BASE[r.key] * count - main(r); if (short <= 0) continue;
    const roomy = p => main(keyOf(p)) - BASE[keyOf(p).key] * count > 8;
    const c = rng.shuffle(db.list.filter(p => !held.has(p.id) && !r.accept.includes(p.pos[0]) && p.pos.some(x => r.accept.includes(x)) && roomy(p)));
    if (c.length < short) throw new Error('Te weinig spelers voor ' + r.key);
    c.slice(0, short).forEach(p => held.set(p.id, r.key));
  }
  return held;
}

export function generateSets({ db, count, rng }) {
  const used = new Set(), held = reserveScarce(db, count, rng);
  // De vrije plek mag geen speler opmaken die latere sets nog nodig hebben voor een verplichte positie.
  const spare = left => { const ok = new Map(REQUIRED.map(r => [r.key, db.list.filter(p => !used.has(p.id) && !held.has(p.id) && r.accept.includes(p.pos[0])).length > BASE[r.key] * left])); return p => ok.get(keyOf(p).key); };
  const take = (tier, chosen, ok) => {
    for (const t of [tier, tier + 1, tier - 1, tier + 2, tier - 2, tier + 3, tier - 3]) {
      const c = (db.tiers[t] || []).filter(p => !used.has(p.id) && ok(p));
      if (c.length) { const p = draw(c, chosen, rng); used.add(p.id); return p; }
    }
    throw new Error('Database te klein voor zoveel sets');
  };
  const plans = []; while (plans.length < count) plans.push(...rng.shuffle(PLANS));
  return plans.slice(0, count).map((plan, at) => {
    const tiers = rng.shuffle(plan.flatMap((n, t) => Array(n).fill(t))), out = [];
    const kinds = REQUIRED.flatMap(r => Array(BASE[r.key]).fill(r));
    // Op hoofdpositie invullen, zodat elke positie echt vertegenwoordigd is; nevenposities zijn bonus.
    kinds.forEach((r, i) => out.push(take(tiers[i], out, p => (held.has(p.id) ? held.get(p.id) === r.key : r.accept.includes(p.pos[0])))));
    while (out.length < PACK_SIZE) { const free = spare(count - 1 - at); out.push(take(tiers[out.length], out, p => LINE_OF[p.pos[0]] !== 'GK' && !held.has(p.id) && free(p))); }
    return rng.shuffle(out).map(p => p.id);
  });
}

// Startplek van elke manager in de kring. Gelijk verdeeld, zodat iedereen even vaak vroeg of laat bij een set komt.
export const seats = (teams, count, rng) => rng.shuffle([...Array(teams).keys()].map(i => Math.floor((i * count) / teams)));
