// Echte database als die er is, anders een kunstmatige testset (alleen voor tests, nooit in het spel).
import fs from 'node:fs';
import { buildDb, ERAS } from '../js/core/players.js';
import { WEIGHTS, ATTRS } from '../js/core/positions.js';
// ERA=altijd, eredivisie of eretijd draait dezelfde tests op die vijver.
export const era = Object.hasOwn(ERAS, process.env.ERA ?? '') ? process.env.ERA : 'nu';
const f = new URL(`../data/${ERAS[era].file}.json`, import.meta.url);
export const real = fs.existsSync(f) && !process.env.FIXTURE;
function fake() {
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const P = Object.keys(WEIGHTS), mix = ['GK', 'GK', 'CB', 'CB', 'CB', 'RB', 'LB', 'DM', 'CM', 'CM', 'AM', 'RW', 'LW', 'ST', 'ST'];
  return Array.from({ length: 2400 }, (_, i) => {
    const p = mix[i % mix.length], o = Math.round(91 - 27 * Math.pow(i / 2400, 0.45)), second = r() < 0.4 && p !== 'GK' ? P[1 + Math.floor(r() * 11)] : null;
    return { id: i + 1, n: 'Test ' + i, b: `${1990 + Math.floor(r() * 18)}-03-01`, nat: 'Land ' + Math.floor(r() * 50), club: 'Club ' + Math.floor(r() * 150), lg: 'Comp ' + Math.floor(r() * 10), h: 180, p: second && second !== p ? [p, second] : [p], o, pot: o + 3, s: ATTRS.map(k => (k === 'gk' ? (p === 'GK' ? o : 10) : p === 'GK' && !WEIGHTS.GK[k] ? 30 : o)) };
  });
}
export const rows = real ? JSON.parse(fs.readFileSync(f)) : fake();
export const db = buildDb(rows, undefined, era);
