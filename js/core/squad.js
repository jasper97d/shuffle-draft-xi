// Selectie-eisen. Wie deze 14 plekken vult, kan altijd een geldige 4-3-3 opstellen plus reservekeeper.
import { LINE_OF, LINES } from './positions.js';

export const SQUAD_SIZE = 18;
export const REQUIRED = [
  { key: 'GK', accept: ['GK'], n: 2 },
  { key: 'RB', accept: ['RB', 'RWB'], n: 1 },
  { key: 'LB', accept: ['LB', 'LWB'], n: 1 },
  { key: 'CB', accept: ['CB'], n: 3 },
  { key: 'CM/DM', accept: ['DM', 'CM'], n: 2 },
  { key: 'MID', accept: ['DM', 'CM', 'AM'], n: 2 },
  { key: 'RW', accept: ['RW'], n: 1 },
  { key: 'LW', accept: ['LW'], n: 1 },
  { key: 'ST', accept: ['ST'], n: 1 },
];
const SLOTS = REQUIRED.flatMap(r => Array(r.n).fill(r));
export const REQUIRED_TOTAL = SLOTS.length;

// Maximale koppeling tussen spelers en verplichte plekken: iedere speler vult er hoogstens een.
export function missing(squad) {
  const owner = Array(SLOTS.length).fill(-1);
  const ok = squad.map(p => SLOTS.map(sl => sl.accept.some(a => p.pos.includes(a))));
  const tryFit = (i, seen) => {
    for (let k = 0; k < SLOTS.length; k++) {
      if (!ok[i][k] || seen[k]) continue;
      seen[k] = true;
      if (owner[k] < 0 || tryFit(owner[k], seen)) { owner[k] = i; return true; }
    }
    return false;
  };
  squad.forEach((_, i) => tryFit(i, []));
  return SLOTS.filter((_, k) => owner[k] < 0);
}
export const fills = (squad, p, before = missing(squad).length) => missing([...squad, p]).length < before;

// Mag deze speler nog, gegeven het aantal resterende keuzes (deze meegeteld)?
export function mayPick(squad, p, size = SQUAD_SIZE) {
  const need = missing(squad).length;
  return need < size - squad.length || fills(squad, p, need);
}
export const freePicks = (squad, size = SQUAD_SIZE) => size - squad.length - missing(squad).length;
export function lineCounts(squad) {
  const c = Object.fromEntries(LINES.map(l => [l, 0]));
  squad.forEach(p => c[LINE_OF[p.pos[0]]]++);
  return c;
}
