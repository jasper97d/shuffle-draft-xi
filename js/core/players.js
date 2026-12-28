// Laadt de spelersdatabase (data/players.json) en maakt er een snelle index van.
import { ATTRS } from './positions.js';

export function ageOn(birth, now = new Date()) {
  const [y, m, d] = birth.split('-').map(Number);
  return now.getFullYear() - y - (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d) ? 1 : 0);
}
// Twee vijvers: de spelers van nu, en de groten van alle tijden op hun top. Legendes hebben hogere ratings; `shift` haalt dat
// verschil weg waar het spel een vaste maat gebruikt (keepers, reservepeil), zodat er in beide vijvers evenveel gescoord wordt.
export const ERAS = { nu: { name: 'Nu', shift: 0 }, altijd: { name: 'All time', shift: 5 } };
export const eraOf = st => (st?.settings?.era === 'altijd' ? 'altijd' : 'nu');

export function buildDb(rows, now = new Date(), era = 'nu') {
  const { shift } = ERAS[era];
  const list = rows.map(r => (r.y ? {
    id: r.id, name: r.n, age: r.y - r.b, nat: r.nat, club: r.club, peak: r.y, league: `jaren ${Math.floor(r.y / 10) * 10}`, height: null, shift,
    pos: r.p, ovr: r.o, pot: r.o, at: Object.fromEntries(ATTRS.map((k, i) => [k, r.s[i]])),
  } : {
    id: r.id, name: r.n, age: ageOn(r.b, now), nat: r.nat, club: r.club, league: r.lg, height: r.h,
    pos: r.p, ovr: r.o, pot: r.pot, at: Object.fromEntries(ATTRS.map((k, i) => [k, r.s[i]])), season: r.f, shift,
  })).sort((a, b) => b.ovr - a.ovr || a.id - b.id);
  const byId = new Map(list.map(p => [p.id, p]));
  if (byId.size !== list.length) throw new Error('Dubbele speler-id in de database');
  list.forEach((p, i) => { p.elite = era === 'nu' ? p.ovr >= 86 : i < list.length * 0.2; });
  // Kwaliteitslagen voor de sets-generator, relatief zodat een nieuwe database vanzelf past.
  const cut = [0, 0.045, 0.17, 0.48, 1].map(f => Math.round(f * list.length));
  const tiers = [0, 1, 2, 3].map(i => list.slice(cut[i], cut[i + 1]));
  tiers.forEach((t, i) => t.forEach(p => { p.tier = i; }));
  return { era, shift, list, byId, tiers, get: id => byId.get(id) };
}
