// Nieuw spel aanmaken, spelstatus controleren en oude opslag omzetten.
import { makeRng } from './rng.js';
import { SQUAD_SIZE } from './squad.js';
import { generateSets, seats, PACK_SIZE } from './packs.js';
import { FORMATIONS } from './positions.js';

export const VERSION = 2;
export const TIMERS = [0, 30, 60];
// Zo staat het startscherm als er nog geen vorige keer is. legs: 0 beker, 1 enkele en 2 dubbele competitie.
export const DEFAULTS = { team: 'Mijn XI', coach: 'Coach', era: 'nu', difficulty: 'normaal', legs: 2, timer: 60, injuries: false };
export const KITS = [['#ff5d3a', '#fff4ea'], ['#2f7de1', '#ffffff'], ['#f3c53c', '#1d1d1b'], ['#e9ecef', '#c8102e'], ['#1f9e6b', '#ffffff'], ['#7fc4ea', '#16324f'], ['#8c1d3f', '#f2d9a0'], ['#f08bb4', '#22262b'], ['#f08a24', '#1b1b1b'], ['#5b4bb5', '#ffffff']];
const RIVALS = [
  ['Mirza Kolar', 'FC Lantaarn', 'kwaliteit', '4-3-3'], ['Edda Brandsma', 'Sporting Duinzicht', 'tacticus', '4-2-3-1'], ['Teo Valcárcel', 'Atlético Kade', 'scout', '4-3-3'],
  ['Ruud van Hest', 'VV Rechtdoor', 'realist', '4-4-2'], ['Nia Okoro', 'Racing Zuidpoort', 'opportunist', '3-4-3'], ['Luca Ferrante', 'Unione Ponte', 'tacticus', '3-5-2'],
  ['Saskia Wouda', 'Noordster 09', 'kwaliteit', '4-2-3-1'], ['Kwame Adjei', 'Havenstad United', 'scout', '4-2-3-1'], ['Ilse Moerman', 'SC Tegenwind', 'realist', '4-3-1-2'],
];

export function newGame(db, { team = 'Mijn XI', coach = 'Jij', difficulty = 'normaal', legs = 1, timer = 60, injuries = true, teams = 8, seed } = {}) {
  const st = { v: VERSION, rng: seed ?? (Math.random() * 2 ** 31) | 0, phase: 'draft', settings: { difficulty, legs, timer, injuries: injuries !== false, era: db.era }, rounds: SQUAD_SIZE, round: 0, left: timer, sets: [], seat: [], picks: [], lineups: {}, results: [], fixtures: [], out: {} };
  const rng = makeRng(st);
  // Eerst van elke persoonlijkheid een, daarna aanvullen: zo zijn alle vijf stijlen altijd aanwezig.
  const pool = rng.shuffle(RIVALS), first = pool.filter((r, i) => pool.findIndex(q => q[2] === r[2]) === i), rest = pool.filter(r => !first.includes(r));
  const rivals = [...first, ...rest].slice(0, teams - 1), kits = rng.shuffle(KITS.slice(1));
  st.managers = [{ name: coach, team, human: true, kit: KITS[0] }, ...rng.shuffle(rivals).map(([name, tm, persona, prefer], i) => ({ name, team: tm, persona, prefer, kit: kits[i] }))];
  st.sets = generateSets({ db, count: st.rounds, rng });
  st.seat = seats(teams, st.rounds, rng);
  return st;
}

// Weigert een beschadigde of onmogelijke stand in plaats van er stilletjes mee door te spelen.
export function validate(st, db) {
  const fail = m => { throw new Error(m); };
  if (st?.v === 1 && st.phase !== 'draft') { st.v = 2; st.sets = []; st.seat = []; delete st.packs; delete st.seen; delete st.order; delete st.turn; }
  if (st?.v === 1) fail('Je vorige draft liep nog met de oude spelregels en kan niet verder: de sets werken nu anders.');
  if (!st || st.v !== VERSION) fail('Dit opgeslagen spel hoort bij een andere versie.');
  if (!['draft', 'lineup', 'league', 'end'].includes(st.phase) || !Array.isArray(st.managers) || !Array.isArray(st.picks)) fail('Dit opgeslagen spel is beschadigd.');
  const ids = st.picks.map(k => k.p);
  if (new Set(ids).size !== ids.length) fail('Een speler staat bij twee teams.');
  if ([...ids, ...st.sets.flat()].some(id => !db.get(id))) fail('Dit spel gebruikt spelers die niet meer in de database staan.');
  st.managers.forEach((_, m) => { const n = st.picks.filter(k => k.m === m).length; if (n > st.rounds || (st.phase !== 'draft' && n !== st.rounds)) fail('Een selectie heeft de verkeerde grootte.'); });
  if (st.phase === 'draft' && (st.sets.length !== st.rounds || st.seat.length !== st.managers.length || st.sets.some(p => p.length !== PACK_SIZE) || new Set(st.sets.flat()).size !== st.rounds * PACK_SIZE || st.picks.some(k => !st.sets[k.s]?.includes(k.p)))) fail('De spelerssets zijn beschadigd.');
  for (const [m, L] of Object.entries(st.lineups)) if (!FORMATIONS[L.formation] || L.players.some(id => id && !st.picks.some(k => k.p === id && k.m === +m))) fail('Een opstelling klopt niet.');
  const n = st.managers.length;
  if (st.media && !(Array.isArray(st.media) && st.media.every(x => ['name', 'kind', 'text'].every(k => typeof x?.[k] === 'string') && Array.isArray(x.rank) && x.rank.length === n && st.managers.every((_, m) => x.rank.includes(m))))) delete st.media;
  return st;
}
