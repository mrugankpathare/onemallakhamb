// team-stats-page.js — "Team statistics" on a coach's club page. The numbers come from team-stats.js.
// Only what the public can see is used: final scores, places, times and time penalties, never the judges' marks.
import * as T from "./team-stats.js";
import { CODES } from "./player-stats.js";
import { rangeChart, timeChart, rangeKey, table, tile, signed, clock, nth, day } from "./player-stats-page.js";
import { esc } from "./hub.js";
import * as Clubs from "./clubs.js";

let app = '', who = '', last = null, all = false; // chosen apparatus ('' is all of them) and athlete
const s = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const medalsOf = (m) => ['gold', 'silver', 'bronze'].filter(c => m[c]).map(c => `${m[c]} ${c}`).join(', ');

/** One bar for each row, right of the middle line when above the average and left of it when below. */
function gapBars(rows, note) {
    const most = Math.max(0.25, ...rows.map(r => Math.abs(r.gap ?? 0)));
    return `<ul class="ts-gaps">${rows.map(r => `<li><span class="ts-gap__name"><strong>${esc(r.label)}</strong><span class="om-meta">${esc(note(r))}</span></span>
        <span class="ts-gap__bar" aria-hidden="true">${r.gap === null ? '' : `<i style="${r.gap < 0 ? 'right' : 'left'}:50%;width:${(Math.abs(r.gap) / most * 50).toFixed(1)}%" class="${r.gap < 0 ? 'is-below' : ''}"></i>`}</span>
        <span class="ts-gap__value">${r.gap === null ? '–' : signed(r.gap)}</span></li>`).join('')}</ul>`;
}

function insights(t, whole) {
    const out = [], apps = whole.byApp.filter(a => a.gap !== null);
    if (apps.length > 1) out.push(`Strongest apparatus: <strong>${CODES[apps[0].code]}</strong> (${signed(apps[0].gap)}). Most to gain: <strong>${CODES[apps.at(-1).code]}</strong> (${signed(apps.at(-1).gap)}).`);
    if (t.late) out.push(`${s(t.late, 'set')} of ${t.timed} went over 1:30${t.lost ? `, which cost ${t.lost.toFixed(2)} points in time penalties` : ''}.`);
    const up = t.people.filter(p => p.change > 0.005).sort((x, y) => y.change - x.change)[0];
    if (up) out.push(`Biggest step up since the competition before: <strong>${esc(up.name)}</strong> (${signed(up.change)}).`);
    return out.length ? `<ul class="ts-notes">${out.map(x => `<li>${x}</li>`).join('')}</ul>` : '';
}

export function teamStatsHtml(competitions, club) {
    if (last?.club.uid !== club.uid) { app = ''; who = ''; all = false; }
    last = { club, record: T.teamRecord(competitions, club), competitions };
    return `<section class="om-panel ps" id="team-stats">${inner()}</section>`;
}

/** Any organiser can type a club's name into a competition, so the club decides which ones count. */
function countedHtml(record) {
    const gone = last.club.hiddenComps || [], here = [...new Map(record.people.flatMap(p => p.list.map(x => [x.compId, x.comp])))];
    const name = (id) => last.competitions.find(c => c.id === id)?.name;
    const row = (id, label, out) => `<li class="om-list__row"><span>${esc(label)}</span><button type="button" class="om-btn om-btn--ghost om-btn--sm" data-ts-comp="${esc(id)}">${out ? 'Count again' : 'Leave out'}</button></li>`;
    const outs = gone.filter(name);
    return here.length || outs.length ? `<details class="om-panel" id="ts-comps"><summary>Competitions that count${outs.length ? ` (${outs.length} left out)` : ''}</summary><p class="om-fine">Is one of these not your club's? Leave it out of these statistics. Nothing changes in the competition itself.</p>
        <ul class="om-list">${here.map(([id, n]) => row(id, n, false)).join('')}${outs.map(id => row(id, name(id), true)).join('')}</ul></details>` : '';
}

function inner() {
    const { record } = last, whole = T.teamSummary(record), codes = Object.keys(CODES).filter(c => whole.byApp.some(a => a.code === c));
    if (!record.people.length) return `<header class="om-panel__head"><h4>Team statistics</h4></header><p class="om-panel__sub">Once your athletes have scores in a published competition, their results are compared here.</p>${countedHtml(record)}`;
    if (app && !codes.includes(app)) app = '';
    const t = app ? T.teamSummary(record, app) : whole, one = record.people.find(p => p.id === who), list = one ? one.list.filter(p => !app || p.code === app) : [];
    const pick = [['', 'All'], ...codes.map(c => [c, CODES[c]])], label = (p) => (app || codes.length < 2 ? p : { ...p, comp: `${p.comp} (${CODES[p.code]})` });
    const people = all ? t.people : t.people.slice(0, 12);
    return `<header class="om-panel__head"><h4>Team statistics</h4>${codes.length > 1 ? `<div class="ps-pick" role="group" aria-label="Apparatus">${pick.map(([c, n]) => `<button type="button" class="om-btn om-btn--sm ${c === app ? 'om-btn--dark' : 'om-btn--ghost'}" aria-pressed="${c === app}" data-ts-app="${c}">${n}</button>`).join('')}</div>` : `<span class="om-meta">${CODES[codes[0]]}</span>`}</header>
        <p class="om-panel__sub">From published results under your club's name, and results linked to athletes on your roster. A gap is how far a final score was from the average of its category, so competitions with stricter or kinder judging can be compared.</p>
        <div class="ps-tiles">
            ${tile(t.gap === null ? '–' : signed(t.gap), 'Usual gap', 'points from the average')}
            ${tile(Object.values(whole.medals).reduce((x, y) => x + y, 0), 'Medals', medalsOf(whole.medals) || 'none in final results yet')}
            ${tile(t.athletes, 'Athletes', `in ${s(t.comps, 'competition')}`)}
            ${tile(clock(t.time), 'Usual set time', t.timed ? (t.late ? `over 1:30 in ${t.late} of ${t.timed}` : 'always inside 1:30') : 'no times recorded')}
        </div>
        ${insights(t, whole)}

        <h5 class="ps-h">Each competition</h5>
        <p class="om-panel__sub">The team's average gap. The middle line is the average of the category.</p>
        ${gapBars(t.byComp.slice(0, 8).map(c => ({ ...c, label: c.name })), c => [day(c.date), s(c.athletes, 'athlete'), medalsOf(c.medals)].filter(Boolean).join(' · '))}

        ${t.byAge.length > 1 ? `<h5 class="ps-h">Age groups</h5>${gapBars(t.byAge.map(a => ({ ...a, label: a.name })), a => s(a.athletes, 'athlete'))}` : ''}

        <h5 class="ps-h">Athletes</h5>
        <div class="ts-people">${table(['Athlete', 'Events', 'Best place', 'Usual gap', 'Latest change', 'Set time', 'Over 1:30'], people.map(p => [
            `<button type="button" class="om-link" data-ts-who="${esc(p.id)}" aria-expanded="${p.id === who}">${esc(p.name)}</button>${medalsOf(p.medals) ? `<span class="om-meta">${medalsOf(p.medals)}</span>` : ''}`,
            p.comps, `${nth(p.best.rank)} of ${p.best.n}`, p.gap === null ? '–' : signed(p.gap), p.change === null ? '–' : signed(p.change), clock(p.time), p.timed ? `${p.late} of ${p.timed}` : '–']))}</div>
        ${t.people.length > people.length ? `<button type="button" class="om-btn om-btn--ghost om-btn--sm ts-more" data-ts-all>Show all ${t.people.length} athletes</button>` : ''}
        <p class="om-fine">Press a name to see that athlete's scores. "Latest change" compares the last competition with the one before.</p>
        ${one && list.length ? `<div class="ts-one" id="ts-one" tabindex="-1"><h5 class="ps-h">${esc(one.name)}</h5>${rangeKey('Athlete')}${rangeChart(list.slice(0, 8).map(label), 'Athlete')}
            ${list.some(p => p.time) ? `<h5 class="ps-h">Set time</h5>${timeChart(list.filter(p => p.time).slice(0, 8).map(label))}` : ''}</div>` : ''}${countedHtml(record)}`;
}

export function bindTeamStats() {
    document.addEventListener('click', async (e) => {
        const pick = last && e.target.closest('#team-stats [data-ts-comp]');
        if (pick) {
            const id = pick.dataset.tsComp, { club, competitions } = last;
            pick.disabled = true;
            try {
                await Clubs.change(club.uid, c => ({ hiddenComps: (c.hiddenComps || []).includes(id) ? c.hiddenComps.filter(x => x !== id) : [...(c.hiddenComps || []), id].slice(-200) }));
                const now = Clubs.all().find(c => c.uid === club.uid) || club, open = document.getElementById('team-stats');
                last = { club: now, competitions, record: T.teamRecord(competitions, now) };
                if (open) { open.innerHTML = inner(); const d = document.getElementById('ts-comps'); if (d) d.open = true; }
            } catch (err) { console.error(err); pick.disabled = false; window.omToast?.('Not saved. Check your connection and try again.', 'error'); }
            return;
        }
        const box = document.getElementById('team-stats'), b = box && last && e.target.closest('[data-ts-app], [data-ts-who], [data-ts-all]');
        if (!b) return;
        const again = b.dataset.tsApp !== undefined ? `[data-ts-app="${b.dataset.tsApp}"]` : '';
        if (again) app = b.dataset.tsApp; else if (b.dataset.tsWho) who = who === b.dataset.tsWho ? '' : b.dataset.tsWho; else all = true;
        const back = who; box.innerHTML = inner();
        if (again) box.querySelector(again)?.focus();
        else if (b.dataset.tsWho && who) { const d = document.getElementById('ts-one'); d?.focus({ preventScroll: true }); d?.scrollIntoView({ block: 'nearest' }); }
        else [...box.querySelectorAll('[data-ts-who]')].find(x => x.dataset.tsWho === (b.dataset.tsWho || back))?.focus();
    });
}
