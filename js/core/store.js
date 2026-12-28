// Opslag: automatisch in deze browser, plus een code waarmee je op een ander apparaat verder kunt.
import { validate } from './game.js';
// `db` mag ook een functie zijn die bij een spelstand de juiste spelersvijver geeft.
const check = (st, db) => validate(st, typeof db === 'function' ? db(st) : db);
const KEY = 'shuffle-draft-xi:save';
export const save = st => { try { localStorage.setItem(KEY, JSON.stringify(st)); return true; } catch { return false; } };
export const clear = () => { try { localStorage.removeItem(KEY); } catch { /* geen opslag */ } };
export function load(db) {
  let raw = null; try { raw = localStorage.getItem(KEY); } catch { /* geen opslag */ }
  if (!raw) return { state: null };
  try { return { state: check(JSON.parse(raw), db) }; } catch (e) { return { state: null, error: e.message }; }
}
// Namen en instellingen van de vorige keer, los van het spel zelf.
const PREFS = 'shuffle-draft-xi:prefs';
export const savePrefs = o => { try { localStorage.setItem(PREFS, JSON.stringify(o)); } catch { /* geen opslag */ } };
export const loadPrefs = () => { try { const o = JSON.parse(localStorage.getItem(PREFS)); return o && typeof o === 'object' ? o : null; } catch { return null; } };
const pipe = (bytes, T) => new Response(new Blob([bytes]).stream().pipeThrough(T)).arrayBuffer();
export async function toCode(st) {
  const b = new Uint8Array(await pipe(JSON.stringify(st), new CompressionStream('deflate-raw')));
  let s = ''; for (const x of b) s += String.fromCharCode(x); return 'SDXI1.' + btoa(s);
}
export async function fromCode(code, db) {
  if (!code.trim().startsWith('SDXI1.')) throw new Error('Dit is geen Shuffle Draft-code.');
  let st;
  try { const b = Uint8Array.from(atob(code.trim().slice(6)), c => c.charCodeAt(0)); st = JSON.parse(new TextDecoder().decode(await pipe(b, new DecompressionStream('deflate-raw')))); }
  catch { throw new Error('De code is onvolledig of beschadigd.'); }
  return check(st, db);
}
