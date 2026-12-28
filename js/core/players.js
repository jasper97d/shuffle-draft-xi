// Laadt de spelersdatabase (data/players.json) en maakt er een snelle index van.
import { ATTRS } from './positions.js';

export function ageOn(birth, now = new Date()) {
  const [y, m, d] = birth.split('-').map(Number);
  return now.getFullYear() - y - (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d) ? 1 : 0);
}
// Vier vijvers: de wereld en de Eredivisie, elk met de spelers van nu en met de groten van alle tijden op hun top. Het niveau verschilt; `shift` haalt dat
// verschil weg waar het spel een vaste maat gebruikt (keepers, reservepeil), zodat er in elke vijver evenveel gescoord wordt.
// cuts: grenzen van de kwaliteitslagen. In de Eredivisie doet bijna iedereen mee, dus daar volgen ze de verdeling over de sets.
const CUTS = [0.045, 0.17, 0.48];
export const ERAS = {
  nu: { name: 'Nu', file: 'players', shift: 0, cuts: CUTS },
  eredivisie: { name: 'Eredivisie', file: 'eredivisie', shift: -8, cuts: [0.09, 0.32, 0.72], elite: 0.09 },
  altijd: { name: 'All time', file: 'legends', shift: 5, cuts: CUTS, elite: 0.2, old: true },
  eretijd: { name: 'Eredivisie all time', file: 'legends_eredivisie', shift: 1, cuts: [0.08, 0.3, 0.7], elite: 0.13, old: true },
};
export const eraOf = st => (Object.hasOwn(ERAS, st?.settings?.era ?? '') ? st.settings.era : 'nu');

// Wie x heeft, is uit de vijver verdwenen: niet meer te trekken, wel te vinden voor een spel dat al liep.
export function buildDb(rows, now = new Date(), era = 'nu') {
  const { shift, cuts, elite } = ERAS[era];
  const make = r => (r.y ? {
    id: r.id, name: r.n, age: r.y - r.b, nat: r.nat, club: r.club, peak: r.y, league: `jaren ${Math.floor(r.y / 10) * 10}`, height: null, shift,
    pos: r.p, ovr: r.o, pot: r.o, at: Object.fromEntries(ATTRS.map((k, i) => [k, r.s[i]])),
  } : {
    id: r.id, name: r.n, age: ageOn(r.b, now), nat: r.nat, club: r.club, league: r.lg, height: r.h,
    pos: r.p, ovr: r.o, pot: r.pot, at: Object.fromEntries(ATTRS.map((k, i) => [k, r.s[i]])), season: r.f, shift,
  });
  const list = rows.filter(r => !r.x).map(make).sort((a, b) => b.ovr - a.ovr || a.id - b.id);
  const byId = new Map([...list, ...rows.filter(r => r.x).map(make)].map(p => [p.id, p]));
  if (byId.size !== rows.length) throw new Error('Dubbele speler-id in de database');
  list.forEach((p, i) => { p.elite = elite ? i < list.length * elite : p.ovr >= 86; });
  // Kwaliteitslagen voor de sets-generator, relatief zodat een nieuwe database vanzelf past.
  const cut = [0, ...cuts, 1].map(f => Math.round(f * list.length));
  const tiers = [0, 1, 2, 3].map(i => list.slice(cut[i], cut[i + 1]));
  tiers.forEach((t, i) => t.forEach(p => { p.tier = i; }));
  return { era, shift, small: list.length < 600, list, byId, tiers, get: id => byId.get(id) };
}
