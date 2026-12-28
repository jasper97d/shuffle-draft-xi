import { esc, shirt, badge, pitch, fmt, short, dialog } from './parts.js';
import { table, fielded, odds, halfway, isCup, cupRound, won, outIn } from '../core/league.js';
import { playerStats } from '../core/stats.js';
import { rateXI, toXI } from '../core/lineup.js';
import { ratingAt, FORMATIONS } from '../core/positions.js';
import { menu } from './draft.js';
import { mediaHtml } from './analysis.js';

export function tableHtml(st, upto, cls = '') {
  return `<div class="scroll"><table class="tbl ${cls}"><thead><tr><th>#</th><th class="l">Team</th><th title="Gespeeld">G</th><th title="Gewonnen">W</th><th title="Gelijk">GL</th><th title="Verloren">V</th><th title="Doelpunten voor">DV</th><th title="Doelpunten tegen">DT</th><th title="Doelsaldo">DS</th><th title="Punten">P</th><th class="fm">Vorm</th></tr></thead><tbody>${table(st, upto).map((r, i) => {
    const mg = st.managers[r.m], d = r.gf - r.ga;
    return `<tr class="${r.m === 0 ? 'me' : ''}"><td>${i + 1}</td><td class="l"><button class="link" data-act="team" data-m="${r.m}">${shirt(mg.kit)}${esc(mg.team)}</button></td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gf}</td><td>${r.ga}</td><td>${d > 0 ? '+' : ''}${d}</td><td><b>${r.pts}</b></td><td class="fm">${r.form.slice(-5).map(f => `<i class="${f}" title="${{ w: 'Winst', d: 'Gelijk', l: 'Verlies' }[f]}">${{ w: 'W', d: 'G', l: 'V' }[f]}</i>`).join('')}</td></tr>`; }).join('')}</tbody></table></div>`;
}
const cap = s => s[0].toUpperCase() + s.slice(1);
// Toernooischema: per ronde de duels, met de winnaar vet. Alleen rondes voor `upto` tonen een uitslag.
export function bracketHtml(st, upto = st.results.length) {
  const N = st.fixtures.length, row = (m, g, i) => `<button class="${m === 0 ? 'me' : ''} ${g ? (won(g) === i ? 'won' : 'lost') : ''}" data-act="team" data-m="${m}">${shirt(st.managers[m].kit)}<span>${esc(st.managers[m].team)}</span><b>${g ? g.g[i] + (g.pens ? `<small>(${g.pens[i]})</small>` : '') : ''}</b></button>`;
  return `<div class="bracket">${st.fixtures.map((f, r) => `<section><h3>${cap(cupRound(st, r))}</h3><div class="duels">${Array.from({ length: 2 ** (N - 1 - r) }, (_, k) => { const x = r <= upto && f[k], g = r < upto && st.results[r][k]; return x ? `<div>${row(x[0], g, 0)}${row(x[1], g, 1)}</div>` : '<div class="tbd">Nog niet bekend</div>'; }).join('')}</div></section>`).join('')}</div>`;
}
const scoreAt = (g, min) => g.ev.reduce((s, e) => { if (e.t === 'g' && e.m <= min) s[e.s]++; return s; }, [0, 0]);

function game(st, db, g, r, i, live) {
  const s = live === null ? g.g : scoreAt(g, live), T = [g.h, g.a].map(m => st.managers[m]), mine = g.h === 0 || g.a === 0;
  const goals = g.ev.filter(e => e.t === 'g' && (live === null || e.m <= live)), last = live !== null && goals.some(e => live - e.m < 4);
  return `<button class="game ${mine ? 'mine' : ''} ${last ? 'goal' : ''}" id="g${r}-${i}" data-act="match" data-r="${r}" data-i="${i}" ${live !== null ? 'disabled' : ''}><span class="side h"><b>${esc(T[0].team)}</b>${shirt(T[0].kit)}</span><span class="score">${s[0]}<i>:</i>${s[1]}</span><span class="side">${shirt(T[1].kit)}<b>${esc(T[1].team)}</b></span>
    ${live === null && g.pens ? `<span class="pens">Na strafschoppen ${g.pens[0]}:${g.pens[1]}</span>` : ''}<span class="goals"><span>${goals.filter(e => !e.s).map(e => `${esc(short(db.get(e.p).name))} ${e.m}'`).join(', ')}</span><span>${goals.filter(e => e.s).map(e => `${esc(short(db.get(e.p).name))} ${e.m}'`).join(', ')}</span></span></button>`;
}

// Voorbeschouwing: opstellingen, linies en winstkansen.
const cache = new Map();
export function previewHtml(st, db, h, a, first = h) {
  const side = m => { const f = fielded(st, db, m); return { ...f, m, mg: st.managers[m], q: rateXI(toXI(f.players, f.formation)) }; }, H = side(h), A = side(a);
  const key = [st.results.length, h, a, ...[H, A].map(x => x.formation + x.players.map(p => p.id))].join('|');
  if (!cache.has(key)) { if (cache.size > 40) cache.clear(); cache.set(key, odds(st, db, h, a)); }
  const o = cache.get(key), order = first === h ? [H, A] : [A, H], F = x => `<div><h3>${esc(x.mg.team)}, ${x.formation}</h3>${pitch(x.formation, x.players.map((p, i) => ({ p, r: Math.round(ratingAt(p, FORMATIONS[x.formation][i].pos)) })), x.mg.kit)}<p class="hint">Bank: ${x.bench.map(p => `${esc(short(p.name))} ${p.ovr}`).join(', ')}</p></div>`;
  return `<div class="odds"><div style="flex:${o[0] + 4}"><b>${o[0]}%</b>${esc(H.mg.team)} wint</div><div style="flex:${o[1] + 4}"><b>${o[1]}%</b>${isCup(st) ? 'strafschoppen' : 'gelijk'}</div><div style="flex:${o[2] + 4}"><b>${o[2]}%</b>${esc(A.mg.team)} wint</div></div>
    <div class="duel">${[['Totaal', 'overall'], ['Aanval', 'att'], ['Middenveld', 'mid'], ['Verdediging', 'def'], ['Keeper', 'gk']].map(([n, k]) => `<b class="${H.q[k] >= A.q[k] ? 'w' : ''}">${fmt(H.q[k])}</b><span>${n}</span><b class="${A.q[k] >= H.q[k] ? 'w' : ''}">${fmt(A.q[k])}</b>`).join('')}</div>
    <div class="two">${order.map(F).join('')}</div>`;
}
export const previewDialog = (st, db, h, a) => dialog(`<h2>${esc(st.managers[h].team)} tegen ${esc(st.managers[a].team)}</h2>${previewHtml(st, db, h, a)}`, 'wide');
function powerHtml(st, db) {
  const P = st.managers.map((mg, m) => { const f = fielded(st, db, m); return { m, mg, v: rateXI(toXI(f.players, f.formation)).overall }; }).sort((a, b) => b.v - a.v), lo = P.at(-1).v - 1, hi = P[0].v;
  return `<h2>Krachtsverhoudingen</h2><p class="hint">Sterkte van de elf die nu zouden spelen.</p><ol class="power">${P.map(x => `<li class="${x.m ? '' : 'me'}"><span>${esc(x.mg.team)}</span><div><i style="width:${(x.v - lo) / (hi - lo) * 100}%"></i></div><b>${fmt(x.v)}</b></li>`).join('')}</ol>`;
}

// Tussenstand bij de winterstop en aan het eind: jouw plek, de achterstand en al je uitslagen.
// Beker: hoe het afliep en je eigen weg door het toernooi.
function cupHtml(st) {
  const at = outIn(st, 0), nm = m => esc(st.managers[m].team), my = st.results.map((gs, r) => { const k = gs.findIndex(g => g.h * g.a === 0); return k < 0 ? null : { r, k, g: gs[k], home: gs[k].h === 0 }; }).filter(Boolean), last = my.at(-1), foe = last.home ? last.g.a : last.g.h;
  const text = at < 0 ? `Je wint de finale van ${nm(foe)}. De beker is van jou.` : at === st.fixtures.length - 1 ? `Je verliest de finale van ${nm(foe)}.` : `Je ligt eruit in de ${cupRound(st, at)}, tegen ${nm(foe)}.${st.done ? '' : ' Je kunt de rest van het toernooi nog wel volgen.'}`;
  return `<section class="pause"><h2>${at < 0 ? 'Bekerwinnaar' : 'Uitgeschakeld'}</h2><p>${text}</p><ol class="myres">${my.map(({ r, k, g, home }) => { const w = (won(g) === 0) === home; return `<li><button data-act="match" data-r="${r}" data-i="${k}" id="o${r}"><i class="${w ? 'w' : 'l'}">${w ? 'W' : 'V'}</i><span>${cap(cupRound(st, r))} tegen ${nm(home ? g.a : g.h)}</span><b>${g.g[0]}:${g.g[1]}${g.pens ? ' n.s.' : ''}</b></button></li>`; }).join('')}</ol></section>`;
}
function breakHtml(st, db, played) {
  if (isCup(st)) return cupHtml(st);
  const T = table(st), i = T.findIndex(r => r.m === 0), me = T[i], left = st.fixtures.length - played, nm = m => esc(st.managers[m].team);
  const xg = st.results.flat().filter(g => g.h * g.a === 0).reduce((s, g) => { const k = g.h === 0 ? 0 : 1; return [s[0] + g.st[k].xg, s[1] + g.st[1 - k].xg]; }, [0, 0]);
  const d = (me.gf - me.ga) - (xg[0] - xg[1]), luck = d > 2 ? 'Je hebt meer uit je kansen gehaald dan je mocht verwachten.' : d < -2 ? 'Op basis van de kansen had je er beter voor moeten staan.' : 'Dat past bij de kansen die je kreeg en weggaf.';
  const gap = i ? T[0].pts - me.pts : me.pts - T[1].pts, race = i ? (gap ? `${gap} ${gap === 1 ? 'punt' : 'punten'} achter ${nm(T[0].m)}` : `in punten gelijk met ${nm(T[0].m)}`) : gap ? `${gap} ${gap === 1 ? 'punt' : 'punten'} voor op ${nm(T[1].m)}` : `in punten gelijk met ${nm(T[1].m)}`;
  return `<section class="pause"><h2>${st.done ? 'Jouw seizoen' : 'Winterstop'}</h2><p>Je staat ${i + 1}e met ${me.pts} punten, ${race}.${st.done ? '' : ` Er zijn nog ${left * 3} punten te verdienen.`} Doelpunten ${me.gf} tegen ${me.ga}, verwacht ${fmt(xg[0])} tegen ${fmt(xg[1])}. ${luck}</p>
    <ol class="myres">${st.results.map((gs, r) => { const k = gs.findIndex(g => g.h * g.a === 0), g = gs[k], home = g.h === 0, f = Math.sign(home ? g.g[0] - g.g[1] : g.g[1] - g.g[0]), c = f > 0 ? 'w' : f < 0 ? 'l' : 'd'; return `<li><button data-act="match" data-r="${r}" data-i="${k}" id="o${r}"><i class="${c}">${{ w: 'W', d: 'G', l: 'V' }[c]}</i><span>${home ? 'thuis' : 'uit'} tegen ${nm(home ? g.a : g.h)}</span><b>${g.g[0]}:${g.g[1]}</b></button></li>`; }).join('')}</ol></section>`;
}

export function leagueView(st, db, ui) {
  const N = st.fixtures.length, played = st.results.length, live = ui.live, tab = ui.tab ?? Math.min(played, N - 1), res = st.results[tab], shown = live ? played - 1 : played, half = halfway(st);
  const mineF = !live && !st.done && fielded(st, db, 0), my = !live && !st.done && st.fixtures[played].find(g => g.includes(0));
  const P = shown ? playerStats({ ...st, results: st.results.slice(0, shown) }) : [], top = [...P].sort((a, b) => b.g - a.g || b.a - a.a || a.min - b.min).slice(0, 6).filter(s => s.g);
  const outs = Object.entries(st.out).filter(([id]) => st.picks.some(k => k.p === +id && k.m === 0));
  const cup = isCup(st), part = r => (cup ? cap(cupRound(st, r)) : `Speelronde ${r + 1}`), info = cup ? st.done || outIn(st, 0) >= 0 : played === half || st.done;
  const press = live ? '' : mediaHtml(st);
  return `<main class="league"><header class="bar1"><h1>${live ? `${part(played - 1)}, minuut ${Math.min(90, live.min)}` : st.done ? (cup ? 'De beker is gespeeld' : 'De competitie is gespeeld') : cup ? part(played) : `Speelronde ${played + 1} van ${N}`}</h1>${menu()}</header>
    <div class="cols"><section>${!live && info ? breakHtml(st, db, played) : ''}<div class="tabs" role="group" aria-label="Speelronde">${st.fixtures.map((_, r) => `<button data-act="tab" data-r="${r}" id="t${r}" aria-pressed="${r === tab}" class="${r < played ? 'pl' : ''}" ${live ? 'disabled' : ''}>${cup ? part(r) : r + 1}</button>`).join('')}</div>
      ${live ? `<div class="clock"><i style="width:${live.min / 90 * 100}%"></i></div>` : ''}
      <div class="games">${res ? res.map((g, i) => [g, i]).sort(([a], [b]) => (b.h * b.a === 0) - (a.h * a.a === 0)).map(([g, i]) => game(st, db, g, tab, i, live && tab === played - 1 ? live.min : null)).join('') : st.fixtures[tab].map(([h, a]) => [h, a]).sort((x, y) => (y[0] * y[1] === 0) - (x[0] * x[1] === 0)).map(([h, a]) => `<button class="game todo ${h * a === 0 ? 'mine' : ''}" data-act="preview" data-h="${h}" data-a="${a}" id="v${h}-${a}"><span class="side h"><b>${esc(st.managers[h].team)}</b>${shirt(st.managers[h].kit)}</span><span class="score">-</span><span class="side">${shirt(st.managers[a].kit)}<b>${esc(st.managers[a].team)}</b></span></button>`).join('') || '<p class="hint">De tegenstanders zijn pas bekend na de vorige ronde.</p>'}</div>
      ${my ? `<div class="scout"><button class="scoutbtn" id="scout" data-act="scout" aria-expanded="${!!ui.scout}"><span>${cup ? part(played) : `Ronde ${played + 1}`}: je speelt ${cup && played === N - 1 ? '' : my[0] === 0 ? 'thuis ' : 'uit '}tegen <b>${esc(st.managers[my[0] || my[1]].team)}</b></span><em>${ui.scout ? 'Verberg opstelling' : 'Bekijk hun opstelling'}</em></button>${ui.scout ? previewHtml(st, db, my[0], my[1], my[0] || my[1]) : ''}</div>` : ''}
      <div class="go">${live ? '<button class="btn ghost" id="skip" data-act="skip">Direct naar de uitslagen</button>' : st.done ? '<button class="btn big" id="finish" data-act="finish">Naar de prijsuitreiking</button>' : `<button class="btn big" id="play" data-act="play">Speel ${cup ? `de ${cupRound(st, played)}` : `ronde ${played + 1}`}</button>${my ? '<button class="btn ghost" id="edit" data-act="edit">Opstelling wijzigen</button>' : ''}<button class="btn ghost" id="sim" data-act="sim" data-to="${played < half ? half : N}">Simuleer tot ${played < half && !cup ? 'de winterstop' : 'het einde'}</button>`}</div>
      ${mineF && mineF.swaps.length ? `<p class="warn">${mineF.swaps.map(s => `${esc(s.out.name)} is er niet bij (${st.out[s.out.id].why}). ${esc(s.in.name)} neemt de plek als ${s.pos} over.`).join(' ')}</p>` : outs.length && !live ? `<p class="hint">Afwezig: ${outs.map(([id, o]) => `${esc(db.get(+id).name)} (${o.why}, nog ${o.n})`).join(', ')}.</p>` : ''}
      ${live ? '' : `<p class="hint">Klik op een wedstrijd voor ${res ? 'statistieken en beoordelingen' : 'beide opstellingen en de kansen'}.</p>`}</section>
      <aside>${cup ? `<h2>Schema</h2>${bracketHtml(st, shown)}` : `<h2>Ranglijst</h2>${tableHtml(st, shown)}`}${top.length ? `<h2>Topscorers</h2><ol class="rank">${top.map(s => `<li><span>${esc(db.get(s.p).name)}<small>${esc(st.managers[s.m].team)}</small></span><b>${s.g}</b></li>`).join('')}</ol>` : '<p class="hint">Na de eerste ronde zie je hier ook de topscorers.</p>'}${live ? '' : powerHtml(st, db)}</aside></div>${played ? press && `<details class="pressbox"><summary>Wat voorspelden de media?</summary>${press}</details>` : press}</main>`;
}

export function matchDialog(g, st, db) {
  const T = [g.h, g.a].map(m => st.managers[m]), S = g.st, rows = [['Balbezit', 'poss', '%'], ['Schoten', 'shots'], ['Schoten op doel', 'sot'], ['Verwachte doelpunten (xG)', 'xg'], ['Reddingen', 'saves'], ['Hoekschoppen', 'corners'], ['Overtredingen', 'fouls'], ['Gele kaarten', 'yel'], ['Rode kaarten', 'red']];
  const nm = id => esc(db.get(id).name), ico = { g: 'Goal', y: 'Geel', r: 'Rood', s: 'Wissel', i: 'Blessure' };
  dialog(`<div class="mhead"><span class="side h"><b>${esc(T[0].team)}</b>${shirt(T[0].kit)}</span><span class="score">${g.g[0]}<i>:</i>${g.g[1]}</span><span class="side">${shirt(T[1].kit)}<b>${esc(T[1].team)}</b></span></div>
    ${g.pens ? `<p class="pens">${esc(T[won(g)].team)} wint na strafschoppen, ${Math.max(...g.pens)}:${Math.min(...g.pens)}.</p>` : ''}
    <div class="vs">${rows.map(([n, k, u = '']) => { const [a, b] = [S[0][k], S[1][k]], t = a + b || 1, f = x => (k === 'xg' ? fmt(x, 2) : x) + u; return `<div><b>${f(a)}</b><span>${n}</span><b>${f(b)}</b><div class="split"><i style="width:${a + b ? a / t * 100 : 50}%;background:${T[0].kit[0]}"></i><i style="width:${a + b ? b / t * 100 : 50}%;background:${T[1].kit[0]}"></i></div></div>`; }).join('')}</div>
    <h3>Verloop</h3><ol class="events">${g.ev.map(e => `<li class="${e.t} ${e.s ? 'a' : 'h'}"><time>${e.m}'</time><span><em>${ico[e.t]}</em> ${nm(e.p)}${e.t === 'g' ? (e.pen ? ' (strafschop)' : e.a ? `, assist ${nm(e.a)}` : '') : e.t === 's' ? ` voor ${nm(e.o)}` : ''}</span></li>`).join('')}</ol>
    <h3>Beoordelingen</h3><div class="two">${[0, 1].map(s => `<div><p><b>${esc(T[s].team)}</b> ${g.f[s]}</p><ul class="bench">${Object.entries(g.pl).filter(([, l]) => l.s === s).sort((a, b) => a[1].on - b[1].on || Object.keys({ GK: 1, LB: 1, CB: 1, RB: 1, LWB: 1, RWB: 1, DM: 1, CM: 1, AM: 1, LW: 1, RW: 1, ST: 1 }).indexOf(a[1].pos) - Object.keys({ GK: 1, LB: 1, CB: 1, RB: 1, LWB: 1, RWB: 1, DM: 1, CM: 1, AM: 1, LW: 1, RW: 1, ST: 1 }).indexOf(b[1].pos)).map(([id, l]) => `<li>${badge(l.pos)}<span>${nm(+id)}</span><small>${l.on ? `in ${l.on}'` : ''}${l.g ? ` ${l.g} goal${l.g > 1 ? 's' : ''}` : ''}${l.a ? ` ${l.a} assist${l.a > 1 ? 's' : ''}` : ''}</small><b class="mk ${l.r >= 8 ? 'hi' : l.r < 6 ? 'lo' : ''}">${fmt(l.r)}</b></li>`).join('')}</ul></div>`).join('')}</div>`, 'wide');
}
export function teamDialog(m, st, db) {
  const f = fielded(st, db, m), q = rateXI(toXI(f.players, f.formation)), mg = st.managers[m];
  dialog(`<div class="rhead">${shirt(mg.kit)}<div><h2>${esc(mg.team)}</h2><p>${esc(mg.name)}, speelt ${f.formation}. Aanval ${Math.round(q.att)}, middenveld ${Math.round(q.mid)}, verdediging ${Math.round(q.def)}, keeper ${Math.round(q.gk)}, totaal ${fmt(q.overall)}.</p></div></div><div class="two">${pitch(f.formation, f.players.map((p, i) => ({ p, r: Math.round(ratingAt(p, FORMATIONS[f.formation][i].pos)) })), mg.kit)}<div><h3>Bank</h3><ul class="bench">${f.bench.map(p => `<li>${p.pos.map((x, i) => badge(x, i ? 'sec' : '')).join('')}<span>${esc(p.name)}</span><b>${p.ovr}</b></li>`).join('')}</ul></div></div>`, 'wide');
}
