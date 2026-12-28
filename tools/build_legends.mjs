// Bouwt data/legends.json en data/legends_eredivisie.json uit de gelijknamige tekstbestanden in tools. Feiten en ratings staan in het tekstbestand; de tien eigenschappen worden afgeleid
// uit positie en stijl, en zo bijgesteld dat ze samen precies de rating opleveren.   Gebruik: node tools/build_legends.mjs
import fs from 'node:fs';
import { WEIGHTS, ATTRS } from '../js/core/positions.js';
const SHAPE = {
  ST: [0, 1, -10, -2, -42, -1, -2, -1, 3], RW: [5, -4, -4, 4, -38, -14, 1, -4, -4], AM: [-3, -2, 1, 2, -30, -14, 3, 1, -5], CM: [-7, -6, 2, -1, -8, -5, 2, 2, -13],
  DM: [-9, -12, -1, -6, 2, 2, -2, 2, -21], RB: [4, -18, -2, -2, 0, -2, -3, -2, -25], RWB: [5, -14, 0, 1, -4, -3, -1, -3, -20], CB: [-9, -35, -9, -14, 3, 3, -10, 1, -40], GK: [-28, -65, -20, -45, -60, -5, -22, -2, -70],
};
SHAPE.LW = SHAPE.RW; SHAPE.LB = SHAPE.RB; SHAPE.LWB = SHAPE.RWB;
const LETTER = { P: 0, K: 1, V: 2, D: 3, T: 4, F: 5, E: 6, I: 7, Z: 8 };
for (const [file, first] of [['legends', 9000001], ['legends_eredivisie', 9100001]]) {
const rows = fs.readFileSync(new URL(`${file}.txt`, import.meta.url), 'utf8').split('\n').filter(l => l && l[0] !== '#').map((l, i) => {
  const [n, nat, b, club, y, ps, o, style] = l.split('|'), p = ps.split(','), W = WEIGHTS[p[0]], ovr = +o;
  let x = ATTRS.slice(0, 9).map((_, k) => ovr + SHAPE[p[0]][k] * (p[1] ? 0.75 : 1) + (p[1] ? p.slice(1).reduce((s, q) => s + SHAPE[q][k], 0) / (p.length - 1) * 0.25 : 0));
  for (const c of style) x[LETTER[c.toUpperCase()]] += c === c.toUpperCase() ? 5 : -7;
  x.push(p[0] === 'GK' ? ovr : 8);
  for (let t = 0; t < 40; t++) {
    x = x.map(v => Math.max(8, Math.min(99, v)));
    const gap = ovr - ATTRS.reduce((s, k, j) => s + (W[k] || 0) * x[j], 0) / 100;
    x = x.map((v, j) => (j === 9 && p[0] !== 'GK' ? v : v + gap * (j === 0 ? 0.4 : 1)));
  }
  return { id: first + i, n, b: +b, y: +y, nat, club, p, o: ovr, s: x.map(v => Math.round(Math.max(8, Math.min(99, v)))) };
});
if (new Set(rows.map(r => r.n)).size !== rows.length) throw new Error('Dubbele naam in ' + file);
fs.writeFileSync(new URL(`../data/${file}.json`, import.meta.url), '[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]\n');
console.log(file, rows.length);
}
