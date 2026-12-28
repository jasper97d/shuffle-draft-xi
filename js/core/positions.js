// Posities, eigenschappen, formaties en de geschiktheid van een speler voor een plek.
export const ATTRS = ['pac', 'sho', 'pas', 'dri', 'def', 'phy', 'tec', 'ins', 'fin', 'gk'];
export const ATTR_NAMES = { pac: 'Snelheid', sho: 'Schieten', pas: 'Passen', dri: 'Dribbelen', def: 'Verdedigen', phy: 'Fysiek', tec: 'Techniek', ins: 'Inzicht', fin: 'Afwerken', gk: 'Keepen' };
export const ATTR_SHORT = { pac: 'SNE', sho: 'SCH', pas: 'PAS', dri: 'DRI', def: 'VER', phy: 'FYS', tec: 'TEC', ins: 'INZ', fin: 'AFW', gk: 'KEE' };

// Gewicht van elke eigenschap in de algemene rating, per positie (som = 100).
// Strikte JSON tussen de markeringen: tools/build_players.py leest dezelfde tabel.
export const WEIGHTS = /*WEIGHTS*/{
  "GK":  {"gk":76,"ins":10,"phy":8,"pas":4,"tec":2},
  "CB":  {"def":44,"phy":22,"ins":14,"pas":8,"pac":8,"tec":4},
  "RB":  {"def":28,"pac":20,"pas":13,"phy":12,"dri":10,"tec":9,"ins":8},
  "LB":  {"def":28,"pac":20,"pas":13,"phy":12,"dri":10,"tec":9,"ins":8},
  "RWB": {"def":20,"pac":22,"pas":15,"dri":14,"phy":11,"tec":11,"ins":7},
  "LWB": {"def":20,"pac":22,"pas":15,"dri":14,"phy":11,"tec":11,"ins":7},
  "DM":  {"def":29,"ins":19,"pas":18,"phy":18,"tec":11,"dri":5},
  "CM":  {"pas":25,"ins":21,"tec":18,"dri":12,"def":12,"phy":7,"sho":5},
  "AM":  {"pas":20,"tec":21,"ins":17,"dri":19,"sho":10,"fin":8,"pac":5},
  "RW":  {"dri":24,"pac":22,"tec":17,"pas":11,"fin":11,"sho":10,"ins":5},
  "LW":  {"dri":24,"pac":22,"tec":17,"pas":11,"fin":11,"sho":10,"ins":5},
  "ST":  {"fin":33,"sho":19,"phy":13,"pac":12,"ins":9,"tec":8,"dri":6}
}/*END*/;

export const POS_NAMES = { GK: 'Keeper', RB: 'Rechtsback', LB: 'Linksback', CB: 'Centrale verdediger', RWB: 'Rechter wingback', LWB: 'Linker wingback', DM: 'Verdedigende middenvelder', CM: 'Centrale middenvelder', AM: 'Aanvallende middenvelder', RW: 'Rechtsbuiten', LW: 'Linksbuiten', ST: 'Spits' };
export const LINES = ['GK', 'DEF', 'MID', 'ATT'];
export const LINE_NAMES = { GK: 'Keepers', DEF: 'Verdediging', MID: 'Middenveld', ATT: 'Aanval' };
export const LINE_OF = { GK: 'GK', RB: 'DEF', LB: 'DEF', CB: 'DEF', RWB: 'DEF', LWB: 'DEF', DM: 'MID', CM: 'MID', AM: 'MID', RW: 'ATT', LW: 'ATT', ST: 'ATT' };

// Welke spelersposities een plek accepteert.
export const ACCEPT = { GK: ['GK'], RB: ['RB', 'RWB'], LB: ['LB', 'LWB'], CB: ['CB'], RWB: ['RWB', 'RB'], LWB: ['LWB', 'LB'], DM: ['DM', 'CM'], CM: ['CM', 'DM', 'AM'], AM: ['AM', 'CM'], RW: ['RW'], LW: ['LW'], ST: ['ST'] };

const s = (pos, x, y) => ({ pos, x, y });
const gk = s('GK', 50, 91), four = [s('LB', 13, 70), s('CB', 37, 75), s('CB', 63, 75), s('RB', 87, 70)], three = [s('CB', 24, 74), s('CB', 50, 77), s('CB', 76, 74)];
export const FORMATIONS = {
  '4-3-3': [gk, ...four, s('CM', 26, 47), s('DM', 50, 55), s('CM', 74, 47), s('LW', 16, 22), s('ST', 50, 13), s('RW', 84, 22)],
  '4-2-3-1': [gk, ...four, s('DM', 35, 54), s('DM', 65, 54), s('LW', 15, 30), s('AM', 50, 33), s('RW', 85, 30), s('ST', 50, 12)],
  '4-4-2': [gk, ...four, s('LW', 13, 42), s('CM', 37, 49), s('CM', 63, 49), s('RW', 87, 42), s('ST', 35, 15), s('ST', 65, 15)],
  '4-3-1-2': [gk, ...four, s('CM', 24, 48), s('DM', 50, 56), s('CM', 76, 48), s('AM', 50, 33), s('ST', 33, 14), s('ST', 67, 14)],
  '3-5-2': [gk, ...three, s('LWB', 11, 47), s('CM', 32, 42), s('DM', 50, 56), s('CM', 68, 42), s('RWB', 89, 47), s('ST', 35, 15), s('ST', 65, 15)],
  '3-4-3': [gk, ...three, s('LWB', 11, 48), s('CM', 37, 50), s('CM', 63, 50), s('RWB', 89, 48), s('LW', 18, 21), s('ST', 50, 13), s('RW', 82, 21)],
};

export const canPlay = (p, pos) => ACCEPT[pos].some(x => p.pos.includes(x));
export const weightedRating = (p, pos) => Object.entries(WEIGHTS[pos]).reduce((t, [k, w]) => t + p.at[k] * w, 0) / 100;

// Effectieve kwaliteit op een plek: eigen positie telt vol, nevenposities iets minder,
// een aanverwante plek nog iets minder, en buiten positie kost het fors.
export function ratingAt(p, pos) {
  const c = (p._r ??= {});
  if (c[pos] !== undefined) return c[pos];
  let r;
  if (p.pos[0] === pos) r = p.ovr;
  else {
    const base = Math.min(p.ovr, 0.6 * p.ovr + 0.4 * weightedRating(p, pos));
    const fit = p.pos.includes(pos) ? 0.985 : canPlay(p, pos) ? 0.96 : (pos === 'GK' || p.pos[0] === 'GK') ? 0.4 : 0.8;
    r = base * fit;
  }
  return (c[pos] = r);
}
