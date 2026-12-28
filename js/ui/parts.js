// Gedeelde bouwstenen: escapen, shirt, positie-kaartje, spelerskaart, veld, dialoog.
import { ATTR_SHORT, ATTR_NAMES, WEIGHTS, LINE_OF, FORMATIONS, POS_NAMES } from '../core/positions.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const short = n => { const w = String(n).split(' '); return w.length < 2 || /^(Junior|Jr\.?|Júnior|Filho|Neto)$/.test(w.at(-1)) ? n : w.slice(1).join(' '); };
export const fmt = (n, d = 1) => Number(n).toFixed(d).replace('.', ',');
export const badge = (pos, extra = '') => `<span class="pos ${LINE_OF[pos]} ${extra}" title="${esc(POS_NAMES[pos])}">${pos}</span>`;
export const shirt = (kit, label = '', cls = '') => `<svg class="shirt ${cls}" viewBox="0 0 48 44" aria-hidden="true"><path fill="${kit[0]}" stroke="#ffffff59" stroke-width="1" d="M16 3 4 9 1 20l8 3 2-4v23h26V19l2 4 8-3-3-11-12-6c-2 5-14 5-16 0z"/><path fill="#0003" d="M30 5v37h7V19l2 4 8-3-3-11-12-6z"/><path fill="none" stroke="${kit[1]}" stroke-width="2.2" d="M16 3c2 6 14 6 16 0"/><text x="24" y="31" text-anchor="middle" fill="${kit[1]}">${esc(label)}</text></svg>`;

const SPOT = { GK: [15, 38], RB: [26, 29], LB: [4, 29], CB: [15, 31], RWB: [26, 23], LWB: [4, 23], DM: [15, 25], CM: [15, 19], AM: [15, 13], RW: [25, 8], LW: [5, 8], ST: [15, 5] };
const miniPitch = pos => `<svg class="mini" viewBox="-1 -1 32 44" role="img" aria-label="Inzetbaar als ${pos.join(', ')}"><path d="M0 0h30v42H0zM0 21h30M9 0v5h12V0M9 42v-5h12v5" /><circle cx="15" cy="21" r="4"/>${pos.map((p, i) => `<circle class="dot ${LINE_OF[p]}" cx="${SPOT[p][0]}" cy="${SPOT[p][1]}" r="${i ? 2.4 : 3.6}"/>`).join('')}</svg>`;
export const mainStats = p => Object.entries(WEIGHTS[p.pos[0]]).sort((a, b) => b[1] - a[1]).slice(0, p.pos[0] === 'GK' ? 4 : 6).map(([k]) => k);
const lvl = v => (v >= 85 ? 'hi' : v >= 75 ? 'ok' : v >= 60 ? '' : 'lo');
export const statCell = (p, k) => `<span class="st ${lvl(p.at[k] - Math.min(0, p.shift))}" title="${ATTR_NAMES[k]}"><b>${p.at[k]}</b>${ATTR_SHORT[k]}</span>`;

export function card(p, o = {}) {
  const tier = p.elite ? 'elite' : '';
  return `<article class="card ${tier} ${o.cls || ''}" data-line="${LINE_OF[p.pos[0]]}" style="${o.style || ''}">
    <button class="face" id="c${p.id}" data-act="select" data-id="${p.id}" ${o.disabled ? 'disabled' : ''} aria-pressed="${!!o.selected}" aria-label="${esc(p.name)}, ${p.pos.join(' ')}, rating ${p.ovr}">
      <span class="top"><span class="ovr">${p.ovr}</span><span class="poss">${p.pos.map((x, i) => badge(x, i ? 'sec' : '')).join('')}</span>${miniPitch(p.pos)}</span>
      <span class="nm">${esc(p.name)}</span>
      <span class="club">${esc(p.club)}</span><span class="lg">${p.peak ? `topjaar ${p.peak}` : esc(p.league)}</span>
      <span class="meta">${p.peak ? 'toen ' : ''}${p.age} jaar${p.pot > p.ovr + 1 ? `<i></i><em title="Geschatte potentie">groei ${p.pot}</em>` : ''}<i></i>${esc(p.nat)}</span>
      <span class="stats">${mainStats(p).map(k => statCell(p, k)).join('')}</span>
    </button>${o.after || ''}</article>`;
}

// Veld met shirts. cells: [{p, note, cls}] in de volgorde van de formatie.
export function pitch(formation, cells, kit, { interactive = false } = {}) {
  return `<div class="pitch"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M3 3h94v94H3zM3 50h94M28 3v13h44V3M28 97V84h44v13M40 3v5h20V3M40 97v-5h20v5"/><ellipse cx="50" cy="50" rx="13" ry="9.5"/></svg>
  ${FORMATIONS[formation].map((s, i) => {
    const c = cells[i] || {}, p = c.p;
    return `<${interactive ? 'button' : 'div'} class="spot ${p ? 'full' : 'empty'} ${c.cls || ''}" ${interactive ? `id="slot${i}" data-act="slot" data-slot="${i}"` : ''} style="left:${s.x}%;top:${s.y}%">
      ${p ? `${shirt(kit, c.r ?? p.ovr)}<span class="who">${esc(short(p.name))}</span>` : `<span class="hole ${LINE_OF[s.pos]}">${s.pos}</span>`}${p && interactive ? `<span class="at">${s.pos}</span>` : ''}</${interactive ? 'button' : 'div'}>`;
  }).join('')}</div>`;
}
export const bar = (label, v, lo = 55, hi = 95) => `<div class="bar"><span>${label}</span><div><i style="width:${Math.max(3, Math.min(100, (v - lo) / (hi - lo) * 100))}%"></i></div><b>${Math.round(v)}</b></div>`;

export function dialog(html, cls = '') {
  const d = document.getElementById('dlg');
  d.className = cls; d.innerHTML = `<button class="x" data-act="close" aria-label="Sluiten">Sluiten</button>${html}`;
  if (!d.open) d.showModal();
  d.scrollTop = 0;
}
export const closeDialog = () => { const d = document.getElementById('dlg'); if (d.open) d.close(); };
