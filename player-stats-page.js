// player-stats-page.js — "My performance" on a player's record. The numbers come from player-stats.js.
import * as S from "./player-stats.js";
import { esc, statusOf } from "./hub.js";

const STAGE = { comp1: '', comp2: ' · Comp 2', comp3: ' · Final' };
const n2 = (v) => (v === null || v === undefined ? '–' : Number(v).toFixed(2));
const signed = (v) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(2)}`;
const clock = (s) => (s === null ? '–' : `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`);
const nth = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
const day = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const pct = (v) => `${Math.round(v * 100)}%`;
const above = (v) => (Math.abs(v) < 0.005 ? 'Same as the average' : `${Math.abs(v).toFixed(2)} ${v > 0 ? 'above' : 'below'} average`);

let app = null; // chosen apparatus
let redraw = null;

const tile = (value, label, note = '') => `<div class="ps-tile"><span class="om-label">${label}</span><strong>${value}</strong>${note ? `<span class="om-meta">${note}</span>` : ''}</div>`;

/** Lowest to highest score in the category as a line, the average as a tick, the player as a dot. */
function rangeChart(list) {
    const lo = Math.floor(Math.min(...list.map(p => p.low))), hi = Math.min(10, Math.ceil(Math.max(...list.map(p => p.top)))) || 10;
    const at = (v) => `${(((v - lo) / Math.max(1, hi - lo)) * 100).toFixed(2)}%`;
    return `<ul class="ps-rows">${list.map(p => `<li>
        <div class="ps-row__head"><span><strong>${esc(p.comp)}</strong><span class="om-meta">${esc(day(p.date))} · ${esc(p.category)}${STAGE[p.stage]}</span></span>
            <span class="ps-row__place"><strong>${nth(p.rank)}</strong> of ${p.n}</span></div>
        <div class="ps-track" role="img" aria-label="${esc(`Your score ${n2(p.final)}. Average ${n2(p.avg)}. Lowest ${n2(p.low)}, highest ${n2(p.top)}.`)}">
            <i class="ps-track__range" style="left:${at(p.low)};right:calc(100% - ${at(p.top)})"></i><i class="ps-track__avg" style="left:${at(p.avg)}"></i><i class="ps-track__me" style="left:${at(p.final)}"></i></div>
        <div class="ps-row__foot"><span>You <strong>${n2(p.final)}</strong></span><span>Average <strong>${n2(p.avg)}</strong></span><span>Highest <strong>${n2(p.top)}</strong></span><span class="ps-diff">${above(p.diff)}</span></div>
    </li>`).join('')}</ul><div class="ps-axis" aria-hidden="true"><span>${lo}</span><span>${(lo + hi) / 2}</span><span>${hi} points</span></div>`;
}

function timeChart(list) {
    const max = Math.max(S.TIME_LIMIT + 15, ...list.map(p => p.time + 5)), w = (v) => `${((v / max) * 100).toFixed(2)}%`;
    return `<div class="ps-times"><i class="ps-limit" style="left:${w(S.TIME_LIMIT)}"><span>Limit 1:30</span></i><ul>${list.map(p => `<li>
        <span class="ps-time__label">${esc(p.comp)}</span>
        <span class="ps-bar"><i style="width:${w(p.time)}"></i></span>
        <span class="ps-time__value"><strong>${clock(p.time)}</strong>${p.lostTime ? ` · lost ${n2(p.lostTime)}` : ''}</span></li>`).join('')}</ul></div>`;
}

const table = (head, rows) => `<table class="om-table om-cards"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td data-label="${head[i]}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

function upcoming(competitions, profile) {
    const list = S.openTo(competitions, profile, statusOf);
    return `<section class="om-panel" id="ps-upcoming"><header class="om-panel__head"><h4>Competitions you can enter</h4></header>
        <p class="om-panel__sub">Matched to your age and gender. Your club or coach sends the entry.</p>
        ${list.length ? `<ul class="om-list">${list.slice(0, 10).map(({ comp, groups, entries }) => `<li class="om-list__row"><div><strong>${esc(comp.name)}</strong>
            <span class="om-meta">${esc([day(comp.startDate), comp.district, comp.state].filter(Boolean).join(' · '))}</span>
            <span class="om-meta">${groups.map(g => esc(`${g.label}${g.apps.length ? ` (${g.apps.join(', ')})` : ''}${g.sure ? '' : ' – ask the organiser about age'}`)).join('<br>')}</span></div>
            <div class="om-actions"><span class="om-tag ${entries ? 'om-tag--final' : ''}">${entries ? 'Entries open' : 'Entries not open here'}</span><button type="button" class="om-btn om-btn--ghost om-btn--sm" data-open-comp="${esc(comp.id)}">View</button></div></li>`).join('')}</ul>`
        : '<p class="om-panel__sub">Nothing for your age group is listed right now. New competitions appear here by themselves.</p>'}</section>`;
}

export function renderStatsHtml(record, competitions, profile) {
    const all = S.performances(record), codes = Object.keys(S.CODES).filter(c => all.some(p => p.code === c));
    if (!all.length) return upcoming(competitions, profile);
    if (!codes.includes(app)) app = codes[0];
    const list = all.filter(p => p.code === app), s = S.summary(list), last = list[0], timed = list.filter(p => p.time).slice(0, 8);
    const other = S.elsewhere(competitions, last), rest = other.filter(o => !o.own).slice(0, 8);
    const best = rest.length ? [...rest].sort((a, b) => a.place - b.place || b.n - a.n)[0] : null, worst = rest.length ? [...rest].sort((a, b) => b.place - a.place)[0] : null;
    const lost = s.lostTime + s.lostOther;
    return `<section class="om-panel ps" id="ps">
        <header class="om-panel__head"><h4>My performance</h4>${codes.length > 1 ? `<div class="ps-pick" role="group" aria-label="Apparatus">${codes.map(c => `<button type="button" class="om-btn om-btn--sm ${c === app ? 'om-btn--dark' : 'om-btn--ghost'}" aria-pressed="${c === app}" data-ps-app="${c}">${S.CODES[c]}</button>`).join('')}</div>` : `<span class="om-meta">${S.CODES[app]}</span>`}</header>
        <div class="ps-tiles">
            ${tile(s.diff === null ? '–' : signed(s.diff), 'Your gap', 'points from the average')}
            ${tile(s.beat === null ? '–' : pct(s.beat), 'Usually beat', 'of your category')}
            ${tile(nth(s.best.rank), 'Best place', `of ${s.best.n} · ${esc(s.best.comp)}`)}
            ${tile(clock(s.time), 'Usual set time', s.timed ? (s.over ? `over 1:30 in ${s.over} of ${s.timed}` : 'always inside 1:30') : 'no times recorded')}
        </div>

        <h5 class="ps-h">Your score in each competition</h5>
        <p class="om-panel__sub">Judges mark differently from one competition to the next, so look at how far you are from the average, not only at the points.</p>
        <div class="ps-key" aria-hidden="true"><span><i class="ps-k ps-k--me"></i>You</span><span><i class="ps-k ps-k--avg"></i>Average</span><span><i class="ps-k ps-k--range"></i>Lowest to highest</span></div>
        ${rangeChart(list.slice(0, 8))}

        ${rest.length ? `<h5 class="ps-h">What ${n2(last.final)} is worth elsewhere</h5>
        <p class="om-panel__sub">Your latest score, ${n2(last.final)} at ${esc(last.comp)}, came ${nth(last.rank)} of ${last.n}. In the same age group${rest.length > 1 && best.place !== worst.place ? ` it would have been ${nth(best.place)} at ${esc(best.comp)} but ${nth(worst.place)} at ${esc(worst.comp)}.` : ` it would have been ${nth(best.place)} of ${best.n} at ${esc(best.comp)}.`}</p>
        ${table(['Competition', 'Your place', 'Average', 'Third place', 'Winner'], rest.map(o => [`<strong>${esc(o.comp)}</strong><span class="om-meta">${esc(day(o.date))}</span>`, `<strong>${nth(o.place)}</strong> of ${o.n}`, n2(o.avg), n2(o.third), n2(o.top)]))}` : ''}

        ${timed.length ? `<h5 class="ps-h">Set time</h5>${timeChart(timed)}` : ''}
        ${lost > 0 ? `<p class="om-fine">You have lost <strong>${n2(lost)}</strong> points in ${list.length} ${list.length === 1 ? 'score' : 'scores'}: ${n2(s.lostTime)} for time and ${n2(s.lostOther)} for other penalties.</p>` : ''}
        <details class="ps-all"><summary>All my ${S.CODES[app].toLowerCase()} scores (${list.length})</summary>
        ${table(['Competition', 'Place', 'Final', 'Vs average', 'Main', 'Time', 'Lost'], list.map(p => [`<strong>${esc(p.comp)}</strong><span class="om-meta">${esc(day(p.date))} · ${esc(p.category)}${STAGE[p.stage]}</span>`, `${p.rank} of ${p.n}`, `<strong>${p.final.toFixed(3)}</strong>`, signed(p.diff), n2(p.main), clock(p.time), n2((p.lostTime || 0) + (p.lostOther || 0))]))}</details>
    </section>${upcoming(competitions, profile)}`;
}

export function bindStats(onChange) {
    redraw = onChange;
    document.addEventListener('click', (e) => {
        const b = e.target.closest('[data-ps-app]');
        if (!b) return;
        app = b.dataset.psApp; redraw?.();
        document.querySelector(`[data-ps-app="${app}"]`)?.focus();
    });
}
