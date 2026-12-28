import { esc, shirt, pitch, fmt } from './parts.js';
import { seasonStats } from '../core/stats.js';
import { fielded, isCup, reached } from '../core/league.js';
import { ratingAt, FORMATIONS } from '../core/positions.js';
import { tableHtml, bracketHtml } from './league.js';
import { menu } from './draft.js';
import { mediaHtml } from './analysis.js';

const cup = `<svg class="cup" viewBox="0 0 260 330" role="img" aria-label="Kampioensbeker"><defs><linearGradient id="au" x1="0" x2="1"><stop offset="0" stop-color="#b87a17"/><stop offset=".3" stop-color="#ffe08a"/><stop offset=".55" stop-color="#f0b02e"/><stop offset="1" stop-color="#94590c"/></linearGradient><linearGradient id="au2" x1="0" x2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset="1" stop-color="#d08d1c"/></linearGradient></defs>
<path d="M66 50C10 40 6 120 84 150M194 50c56-10 60 70-18 100" fill="none" stroke="url(#au)" stroke-width="15" stroke-linecap="round"/>
<path d="M58 28h144c4 86-18 142-58 158v34h-28v-34C76 170 54 114 58 28z" fill="url(#au)"/><path d="M76 40c0 62 12 104 34 126-34-24-44-74-44-126z" fill="#fff6d0" opacity=".75"/><ellipse cx="130" cy="28" rx="72" ry="13" fill="url(#au2)"/><ellipse cx="130" cy="29" rx="60" ry="8" fill="#7d4a0a"/>
<circle cx="130" cy="98" r="27" fill="#fff0b8"/><path d="m130 80 5.600 11.500 12.600 1.800-9.100 8.900 2.100 12.600-11.200-5.900-11.200 5.900 2.100-12.600-9.100-8.900 12.600-1.800z" fill="#c07f14"/>
<path d="M98 220h64l8 18H90z" fill="url(#au)"/><path d="M74 238h112v18H74z" fill="url(#au2)"/><path d="M62 256h136l8 58H54z" fill="#3a1d16"/><path d="M130 256h68l8 58h-76z" fill="#2a130e"/><path d="M92 270h76v28H92z" fill="url(#au)"/><text x="130" y="289" text-anchor="middle">SDXI</text></svg>`;

export function endView(st, db) {
  const s = seasonStats(st, db), W = s.table[0], w = st.managers[W.m], me = s.table.findIndex(r => r.m === 0), f = fielded({ ...st, out: {} }, db, W.m);
  const nm = x => (x ? esc(db.get(x.p).name) : 'Niemand'), tm = m => esc(st.managers[m].team), B = s.biggest, bh = B.g[0] >= B.g[1];
  const cp = isCup(st), F = cp && st.results.at(-1)[0], loser = cp && (F.h === W.m ? F.a : F.h), wi = cp && (F.h === W.m ? 0 : 1);
  const story = cp ? `${W.m === 0 ? 'Jouw selectie, jouw opstelling, jouw beker.' : `${esc(w.name)} pakt de beker. Jij ${reached(st, 0)}.`} De finale tegen ${tm(loser)} eindigde in ${F.g[wi]}-${F.g[1 - wi]}${F.pens ? `, en werd beslist met strafschoppen: ${F.pens[wi]}-${F.pens[1 - wi]}` : ''}.`
    : `${W.m === 0 ? 'Jouw selectie, jouw opstelling, jouw beker.' : `${esc(w.name)} pakt de beker. Jij werd ${me + 1}e met ${s.table[me].pts} punten.`} De kampioen haalde ${W.pts} punten, won ${W.w} keer en had een doelsaldo van ${W.gf - W.ga > 0 ? '+' : ''}${W.gf - W.ga}.`;
  const aw = [
    [`Beste speler van het ${cp ? 'toernooi' : 'seizoen'}`, nm(s.best[0]), s.best[0] && `${tm(s.best[0].m)}, gemiddeld een ${fmt(s.best[0].avg)}`, 1],
    ['Topscorer', nm(s.scorers[0]), `${s.scorers[0].g} doelpunten voor ${tm(s.scorers[0].m)}`],
    ['Meeste assists', nm(s.assists[0]), `${s.assists[0].a} assists voor ${tm(s.assists[0].m)}`],
    ['Beste keeper', nm(s.keepers[0]), s.keepers[0] && `${s.keepers[0].cs} keer de nul, ${s.keepers[0].sv} reddingen`],
    ['Beste aanval', tm(s.attack.m), `${s.attack.gf} doelpunten gemaakt`],
    ['Beste verdediging', tm(s.defence.m), `${s.defence.ga} doelpunten tegen`],
    cp ? ['Verliezend finalist', tm(loser), 'net niet'] : ['Meeste overwinningen', tm(s.wins.m), `${s.wins.w} keer gewonnen`],
    ['Hoogste teamrating', tm(s.teamRating.m), `elftalsterkte ${fmt(s.teamRating.v)}`],
    ['Grootste overwinning', `${tm(bh ? B.h : B.a)} ${Math.max(...B.g)}-${Math.min(...B.g)}`, `tegen ${tm(bh ? B.a : B.h)}`],
    ['Doelpunten per duel', fmt(s.goals / s.games, 2), `${s.goals} goals in ${s.games} wedstrijden`],
  ];
  return `<main class="end"><section class="party" style="--k:${w.kit[0]}"><div class="confetti" aria-hidden="true">${Array.from({ length: 46 }, (_, i) => `<i style="left:${(i * 37) % 100}%;--d:${(i * 0.37) % 5}s;--t:${4 + (i % 5)}s;background:${['#ffd45e', w.kit[0], w.kit[1], '#ff5d3a', '#f3f1e7'][i % 5]}"></i>`).join('')}</div>${menu()}
      <div class="stage">${cup}<div><p class="lead">${cp ? 'Bekerwinnaar' : 'Kampioen'}</p><h1>${esc(w.team)}</h1><p class="lead">${story}</p><button class="btn big" id="again" data-act="again">Nieuwe draft</button></div>${shirt(w.kit, '1', 'huge')}</div></section>
    <section class="after"><div>${cp ? `<h2>Schema</h2>${bracketHtml(st)}` : `<h2>Eindstand</h2>${tableHtml(st)}`}</div><div><h2>${cp ? 'Winnende elf' : 'Kampioenself'}, ${f.formation}</h2>${pitch(f.formation, f.players.map((p, i) => ({ p, r: Math.round(ratingAt(p, FORMATIONS[f.formation][i].pos)) })), w.kit)}</div></section>
    <section class="awards"><h2>Prijzen van het ${cp ? 'toernooi' : 'seizoen'}</h2><dl>${aw.map(([k, v, d, big]) => `<div class="${big ? 'big' : ''}"><dt>${k}</dt><dd><b>${v}</b><span>${d || ''}</span></dd></div>`).join('')}</dl></section>
    ${mediaHtml(st, s.table.map(r => r.m))}
    <section class="after"><div><h2>Topscorers</h2><ol class="rank">${s.scorers.slice(0, 8).filter(x => x.g).map(x => `<li><span>${nm(x)}<small>${tm(x.m)}</small></span><b>${x.g}</b></li>`).join('')}</ol></div><div><h2>Hoogste gemiddelde beoordeling</h2><ol class="rank">${s.best.slice().sort((a, b) => b.avg - a.avg).slice(0, 8).map(x => `<li><span>${nm(x)}<small>${tm(x.m)}</small></span><b>${fmt(x.avg, 2)}</b></li>`).join('')}</ol></div></section></main>`;
}
