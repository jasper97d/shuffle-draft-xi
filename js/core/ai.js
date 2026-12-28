// Keuzelogica van de AI-managers. Elke kandidaat krijgt een score uit vijf onderdelen;
// de fase van de draft verschuift het accent en de persoonlijkheid kleurt de gewichten.
import { FORMATIONS, LINE_OF } from './positions.js';
import { missing, SQUAD_SIZE } from './squad.js';
import { bestFor } from './lineup.js';

export const PERSONAS = {
  kwaliteit: { name: 'De kwaliteitsjager', blurb: 'Pakt de hoogste rating, gaten vullen komt later wel.', quality: 1.9, gain: 0.55, need: 0.5, youth: 0, versatile: 0, stack: 0.3 },
  tacticus: { name: 'De tacticus', blurb: 'Heeft een vaste formatie in het hoofd en koopt per plek.', quality: 0.5, gain: 1.55, need: 1.5, youth: 0, versatile: 0.3, stack: 1.4, loyal: true },
  scout: { name: 'De talentenscout', blurb: 'Kiest jong en met groei, ook als dat vandaag punten kost.', quality: 0.9, gain: 0.8, need: 0.9, youth: 0.8, versatile: 0.2, stack: 0.8 },
  realist: { name: 'De realist', blurb: 'Bouwt linie voor linie, zonder uitschieters.', quality: 0.75, gain: 1.15, need: 1.6, youth: 0, versatile: 0.4, stack: 1.8 },
  opportunist: { name: 'De opportunist', blurb: 'Verzamelt spelers die overal uit de voeten kunnen.', quality: 0.9, gain: 0.9, need: 0.8, youth: 0.1, versatile: 1.9, stack: 0.7 },
};
export const DIFFICULTY = {
  makkelijk: { name: 'Makkelijk', noise: 5.5 },
  normaal: { name: 'Normaal', noise: 2.2 },
  moeilijk: { name: 'Moeilijk', noise: 0.5 },
};
const lerp = (a, b, t) => a + (b - a) * t;

export function scoreCandidates({ squad, options, persona, prefer, round, rounds = SQUAD_SIZE }) {
  const P = PERSONAS[persona], t = round / (rounds - 1);
  const forms = P.loyal ? [prefer] : Object.keys(FORMATIONS);
  const shift = options[0].shift, repl = lerp(76, 71, t) + shift;                        // vroeg reken je nog op betere spelers later
  const base = forms.map(f => bestFor(squad, f, { repl }).total);
  const need = missing(squad), left = rounds - squad.length, urgency = need.length / left;
  const keepers = squad.filter(p => p.pos[0] === 'GK').length;
  return options.map(p => {
    const gains = forms.map((f, i) => bestFor([...squad, p], f, { repl }).total - base[i]);
    const gain = Math.max(...gains) * 0.7 + gains.reduce((a, b) => a + b, 0) / gains.length * 0.3;
    const isNeed = missing([...squad, p]).length < need.length;
    const same = squad.filter(q => q.pos[0] === p.pos[0]).length;
    const line = squad.filter(q => LINE_OF[q.pos[0]] === LINE_OF[p.pos[0]]).length;
    let quality = p.ovr - 74 - shift;
    if (p.pos[0] === 'GK') quality *= keepers ? 0.15 : 0.7;
    let score = P.quality * lerp(1.15, 0.45, t) * quality
      + P.gain * lerp(0.6, 1.25, t) * gain
      + (isNeed ? P.need * lerp(0.5, 11, t * t) * (0.4 + urgency) : 0)
      + P.youth * (Math.max(0, p.pot - p.ovr) * 1.1 + Math.max(0, 25 - p.age) * 0.9)
      + P.versatile * (p.pos.length - 1) * 1.5
      - P.stack * lerp(0.4, 1.6, t) * (Math.max(0, same - 1) * 2 + Math.max(0, line - 5) * 1.5);
    if (p.pos[0] === 'GK' && keepers >= 2) score -= 60;
    return { p, score, gain, isNeed };
  });
}

export function choose({ squad, options, persona, prefer, round, rounds, difficulty, rng }) {
  const noise = DIFFICULTY[difficulty].noise;
  return scoreCandidates({ squad, options, persona, prefer, round, rounds })
    .map(c => ({ ...c, score: c.score + rng.gauss(noise) }))
    .reduce((a, b) => (b.score > a.score ? b : a)).p;
}
