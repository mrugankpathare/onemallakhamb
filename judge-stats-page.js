// judge-stats-page.js — judge statistics screens for the admin and Judge Supervisors.
// The figures come from judge-stats.js. The rules refuse these queries to everyone else.
import { collectionGroup, getDocs } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import * as S from "./judge-stats.js";
import { esc, clubOf } from "./hub.js";
import { SEATS, markBefore, safeMark } from "./judging.js";
import { cleanDeep, csvCell, personName } from "./names.js";

let ctx, data = null, loading = false, error = '', f = {}, rep = null, repKey = '', shown = {};
export function initStats(c) { ctx = c; }
/** Another account signed in: nothing that was loaded for the last one stays. */
export function resetStats() { data = null; error = ''; f = {}; rep = null; repKey = ''; shown = {}; checked = new Set(); turn++; loading = false; }
let checked = new Set(), turn = 0;
const ms = (t) => t?.toMillis?.() ?? (typeof t === 'number' ? t : 0);
let skipped = { hand: 0, incomplete: 0, archived: 0, broken: 0 };
const pts = (v, d = 2) => (v / 100).toFixed(d), sign = (v) => { const t = pts(Math.abs(v)); return Number(t) === 0 ? '0.00' : `${v > 0 ? '+' : '−'}${t}`; };
const show = (k, v) => v === null || v === undefined ? '–' : k === 'gap' ? sign(v) : k === 'size' ? pts(v) : k === 'share' ? `${Math.round(v * 100)}%` : k === 'secs' ? `${Math.round(v)} s` : k === 'num' ? String(Math.round(v * 10) / 10) : String(v);

async function load() {
    const now = turn;
    loading = true; error = '';
    try {
        const [scores, marks, changes, judges] = await Promise.all([...['judging', 'marks', 'changes'].map(g => getDocs(collectionGroup(ctx.db, g))), getDocs(ctx.col('judges'))]);
        const at = (d) => `${d.competitionId}/${d.scoreId}`, M = new Map(), C = new Map(), add = (m, k) => m.get(k) || m.set(k, []).get(k);
        // A judge's name and club come from the judge's own details. The copy in a competition was written by its organiser.
        const who = new Map(judges.docs.map(d => { const j = cleanDeep(d.data()); return [d.id, { name: personName(j.name), club: String(j.club || '') }]; }));
        marks.docs.forEach(d => { const m = d.data(); add(M, at(m)).push({ ...safeMark(m), judgeUid: String(m.judgeUid), at: ms(m.at) }); });
        changes.docs.forEach(d => { const c = d.data(); add(C, at(c)).push({ ...c, id: d.id, at: ms(c.at), decidedAt: ms(c.decidedAt) }); });
        const comps = new Map((await Promise.all([...new Set(scores.docs.map(d => String(d.data().competitionId)))].map(id => ctx.comp(id).catch(() => null)))).filter(Boolean).map(c => [c.id, c]));
        if (now !== turn) return; // somebody else is signed in by now
        checked = new Set(judges.docs.filter(d => d.data().verified === true).map(d => d.id));
        skipped = { hand: 0, incomplete: 0, archived: 0, broken: 0 };
        const one = (d) => {
            const s = cleanDeep(d.data()), key = `${s.competitionId}/${d.id}`, comp = comps.get(s.competitionId), size = Number(s.size), seats = SEATS(size);
            const marked = Object.fromEntries((M.get(key) || []).map(m => [m.judgeUid, m]));
            if (![3, 4, 5].includes(size) || !seats.every(x => typeof s.seats?.[x] === 'string' && marked[s.seats[x]])) { if (Object.keys(marked).length) skipped.incomplete++; return null; }
            if (!comp || comp.isArchived) { skipped.archived++; return null; }
            const g = (Array.isArray(comp.competitionSettings?.groups) ? comp.competitionSettings.groups : []).find(x => `${x.prefix === 'OPEN' ? 'OPEN' : `${x.prefix}-${x.limit}`}${x.custom ? ` ${x.custom}` : ''} / ${x.gender}` === s.category);
            const a = (comp.allAthletes || []).find(x => String(x.id) === s.athleteId);
            if (a?.scores?.[s.stage]?.[s.apparatus]?.byHand) { skipped.hand++; return null; }
            const asked = C.get(key) || [], list = asked.map(c => ({ ...c, old: markBefore(marked[c.judgeUid], asked, c), mark: safeMark(c.mark) })), t = (v) => String(v ?? '');
            const from = (f) => Object.fromEntries(seats.map(x => [x, who.get(s.seats[x])?.[f] || (f === 'name' ? `Judge ${s.seats[x].slice(0, 6)}` : '')]));
            return { id: d.id, compId: s.competitionId, compName: t(comp.name || s.competitionName), date: t(s.competitionDate), stage: s.stage, app: s.apparatus, code: s.code, category: t(s.category), gender: t(s.gender), agegroup: t(s.agegroup), athleteId: t(s.athleteId), name: t(s.athleteName), team: t(s.team), club: clubOf(t(s.team)), district: t(s.district), state: t(s.state),
                published: comp.published === true, size, seats: s.seats, names: from('name'), clubs: from('club'), clubsThen: Object.fromEntries(seats.map(x => [x, clubOf(t(s.clubs?.[x]))])), off: (typeof s.time === 'number' && s.time > 90 ? Math.floor((s.time - 90) / 3) * 10 : 0) + (Number(s.otherDeduction) || 0), timeAt: ms(s.timeAt), finals: Number(g?.comp2_qualifiers) || 0, marks: marked, changes: list };
        };
        data = scores.docs.map(d => { try { return one(d); } catch (e) { console.warn('statistics', d.ref.path, e.message); skipped.broken++; return null; } }).filter(Boolean);
    } catch (e) { if (now !== turn) return; console.error(e); error = 'Statistics did not load. Only the admin and Judge Supervisors can open them.'; }
    loading = false; repKey = ''; render(shown.uid);
}

const uniq = (l) => [...new Set(l.filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
function filtered() {
    const key = JSON.stringify(f);
    if (key !== repKey) { repKey = key; rep = S.report(data.filter(r => (f.unpublished || r.published) && (!f.comps?.length || f.comps.includes(r.compId)) && (!f.app || r.app === f.app) && (!f.category || r.category === f.category) && (!f.club || r.club === f.club) && (!f.from || r.date >= f.from) && (!f.to || r.date <= f.to))); }
    return rep;
}
const head = (title, sub, back) => `<button class="jd-back" data-go="${back}">← ${back ? 'All judges' : 'Judging'}</button><div class="jd-who"><div><h1>${esc(title)}</h1><p>${sub}</p></div><span class="jd-seat">${ctx.isAdmin() ? 'Admin' : 'Supervisor'}</span></div>`;

export function render(uid) {
    shown.uid = uid;
    if (!ctx.supervisor()) return ctx.keep(`${head('Judge statistics', '', '')}<p class="jd-note">Only the admin and Judge Supervisors can open this page.</p>`);
    if (!location.hash.startsWith('#judge/stats')) return;
    if (!data) { if (!loading && !error) load(); return ctx.keep(`${head('Judge statistics', '', '')}<p class="jd-note">${error || 'Loading every mark…'}</p>`); }
    const R = filtered();
    if (uid) return judgePage(R, uid);
    const sel = (id, label, items) => `<label class="jd-field">${label}<select class="om-input" data-stat="${id}" data-f="s-${id}"><option value="">All</option>${items.map(([v, t]) => `<option value="${esc(v)}" ${f[id] === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
    const hiddenN = data.filter(r => !r.published).length, comps = [...new Map(data.filter(r => f.unpublished || r.published).map(r => [r.compId, r.compName]))], P = S.pairs(data.length ? [...new Set(R.judges.flatMap(j => j.entries.map(e => e.r)))] : []);
    const cell = (j, id) => { const x = j.figures.find(y => y.id === id); return `<td>${x.enough ? `<span class="${x.review ? 'jd-mk' : ''}">${show(x.kind, x.value)}</span>` : '<small>Not enough marks</small>'}</td>`; };
    const list = R.judges.filter(j => !f.judge || j.uid === f.judge);
    shown.pairs = P.list;
    // Left-out results are named here, so that nobody can hide a judge's marks by archiving or by typing over a score.
    const left = [[skipped.hand, 'entered by hand after the judges marked'], [skipped.incomplete, 'where a judge\'s mark is missing'], [skipped.archived, 'in archived or deleted competitions'], [f.unpublished ? 0 : hiddenN, 'in competitions that are not published'], [skipped.broken, 'that could not be read']].filter(x => x[0]).map(([n, t]) => `${n} ${t}`).join(', ');
    ctx.keep(`${head('Judge statistics', `${R.judges.length} judges · ${new Set(R.judges.flatMap(j => j.entries.map(e => e.r))).size} athletes marked`, '')}
        <details class="jd-card" ${f.open ? 'open' : ''}><summary data-filters>Filters</summary><div class="jd-filters">
            ${sel('judge', 'Judge', R.judges.map(j => [j.uid, j.name]))}${sel('category', 'Category', uniq(data.map(r => r.category)).map(x => [x, x]))}${sel('app', 'Apparatus', [['P', 'Pole'], ['R', 'Rope'], ['H', 'Hanging']])}${sel('club', "Athlete's club", uniq(data.map(r => r.club)).map(x => [x, x]))}
            <label class="jd-field">From<input class="om-input" type="date" data-stat="from" data-f="s-from" value="${esc(f.from || '')}"></label><label class="jd-field">To<input class="om-input" type="date" data-stat="to" data-f="s-to" value="${esc(f.to || '')}"></label></div>
            ${hiddenN ? `<label class="jd-check"><input type="checkbox" data-statall ${f.unpublished ? 'checked' : ''}> Count competitions that are not published (${hiddenN} athletes)</label>` : ''}<p class="jd-note">Competitions (none ticked means all)</p>${comps.map(([id, n]) => `<label class="jd-check"><input type="checkbox" data-statcomp="${esc(id)}" ${f.comps?.includes(id) ? 'checked' : ''}> ${esc(n)}</label>`).join('')}</details>
        ${left ? `<p class="jd-note">Not counted: ${left}.</p>` : ''}${list.length ? `<section class="jd-card"><div class="jd-scroll"><table class="jd-table jd-table--wide"><thead><tr><th>Judge</th><th>Marks</th><th>Usual gap</th><th>Swing</th><th>Same order</th><th>Results changed</th><th>Far flags</th></tr></thead><tbody>${list.map(j => `<tr><td><button class="om-link" data-go="stats/${esc(encodeURIComponent(j.uid))}">${esc(j.name)}</button><small>${esc(j.club)}${checked.has(j.uid) ? '' : ' · not verified'}</small></td><td>${j.n}</td>${['usual', 'swing', 'order', 'results', 'flag_far'].map(id => cell(j, id)).join('')}</tr>`).join('')}</tbody></table></div></section>` : '<p class="jd-note">No complete panels match. An athlete counts once every judge on the panel has submitted.</p>'}
        ${P.list.length ? `<section class="jd-card"><div class="jd-hd"><h2>Judge pairs</h2><span><i>All pairs: ${pts(P.all)} apart</i></span></div><table class="jd-table jd-figs"><tbody>${P.list.slice(0, 15).map((p, i) => `<tr><td><button data-pair="${i}">${esc(p.a)} and ${esc(p.b)}</button></td><td>${p.review ? `<span class="jd-mk">${pts(p.apart)}</span>` : pts(p.apart)}<small>${p.n} athletes</small></td></tr>`).join('')}</tbody></table><p class="jd-note">How far apart two judges' totals usually are. An unusually close pair needs a review. It can also mean two good judges.</p></section>` : ''}
        <div class="jd-two"><button class="om-btn om-btn--primary" data-statact="csv">Export CSV</button><button class="om-btn om-btn--ghost" data-statact="defs">What these mean</button></div><button class="om-link jd-gap" data-statact="reload">Load the newest marks</button>`);
    wide();
}
const wide = () => ctx.page().querySelector('.jd')?.classList.add('jd--wide');

function judgePage(R, uid) {
    const j = R.judges.find(x => x.uid === uid);
    if (!j) return ctx.keep(`${head('No marks', 'This judge has no marks in the current filter.', 'stats')}`);
    const by = S.GROUPS.map(([id, title, key]) => ({ id, title, list: S.gapsBy(j.entries, key) })), help = S.changesByClub(j.entries), tr = S.trend(j.entries);
    const then = uniq(j.entries.map(e => e.was)).filter(c => c.toLowerCase() !== clubOf(j.club).toLowerCase() && c.toLowerCase() !== 'no club');
    shown.lists = {}; shown.judge = j;
    const reg = (k, title, rows, kind = 'gap') => { shown.lists[k] = { title, rows, kind }; return k; };
    const bars = (g) => `<section class="jd-card"><div class="jd-hd"><h2>Gap from the panel, ${g.title.toLowerCase()}</h2></div>${g.list.slice(0, g.id === 'athlete' ? 12 : 20).map((x, i) => {
        const v = x.diff ?? x.gap, w = Math.min(50, Math.abs(v) / 2);
        return x.enough ? `<button class="jd-gapbar" data-rows="${reg(`${g.id}${i}`, `${g.title}: ${x.key}`, x.rows)}"><span>${esc(x.key)}<small>${x.n} marks</small></span><span class="jd-trk"><i class="${x.review ? 'is-rev' : ''}" style="${v < 0 ? 'right' : 'left'}:50%;width:${w}%"></i></span><span>${sign(v)}</span></button>` : `<div class="jd-gapbar"><span>${esc(x.key)}<small>${x.n} mark${x.n === 1 ? '' : 's'}</small></span><span><small>${x.n < S.MIN ? 'Not enough marks' : 'Nothing to compare with'}</small></span><span></span></div>`;
    }).join('')}${g.id === 'club' ? '<p class="jd-note">Each group against this judge\'s usual gap for everyone else. Left is stricter. Right is more generous.</p>' : ''}${g.list.filter(x => x.review).map(x => `<div class="jd-flag jd-flag--red"><b>${esc(x.key)} needs a review</b><p>${x.n} marks, on average ${pts(Math.abs(x.gap))} ${x.gap < 0 ? 'below' : 'above'} the panel. ${pts(Math.abs(x.diff))} away from this judge's usual gap for everyone else.</p></div>`).join('')}</section>`;
    const table = (g) => `<section class="jd-card"><table class="jd-table jd-figs"><thead><tr><th>${g}</th><th>This judge</th><th>All judges</th></tr></thead><tbody>${j.figures.filter(x => x.group === g).map(x => `<tr><td>${x.rows.length ? `<button data-rows="${reg(x.id, x.label, x.rows, x.kind)}">${x.label}</button>` : x.label}<small>${x.n} mark${x.n === 1 ? '' : 's'}</small></td><td>${x.enough ? `<b class="${x.review ? 'jd-mk' : ''}">${esc(show(x.kind, x.value))}</b>` : '<small>Not enough marks</small>'}</td><td>${x.kind === 'text' || !R.all[x.id] ? '' : show(x.kind, R.all[x.id].value)}</td></tr>`).join('')}</tbody></table></section>`;
    const small = (title, rows) => rows.length ? `<section class="jd-card"><div class="jd-hd"><h2>${title}</h2></div><table class="jd-table jd-figs"><tbody>${rows.join('')}</tbody></table></section>` : '';
    ctx.keep(`${head(j.name, `${esc(j.club)} · ${j.n} marks in this filter${checked.has(j.uid) ? '' : ' · not verified by the admin'}${then.length ? ` · judged earlier as ${esc(then.join(', '))}` : ''}`, 'stats')}${bars(by[0])}${table('Fairness')}${by.slice(1).filter(g => g.list.length > 1).map(bars).join('')}${table('Accuracy')}${table('Consistency')}
        ${small('From one competition to the next', tr.map((t, i) => `<tr><td><button data-rows="${reg(`t${i}`, t.name, t.rows)}">${esc(t.name)}</button><small>${esc(t.date)} · ${t.n} marks</small></td><td>${t.n >= S.MIN ? sign(t.gap) : '<small>Not enough marks</small>'}</td></tr>`))}
        ${table('Conduct')}${small('Approved changes, by club', help.map((h, i) => `<tr><td><button data-rows="${reg(`h${i}`, h.key, h.rows)}">${esc(h.key)}</button><small>${h.n} change${h.n === 1 ? '' : 's'}</small></td><td>${sign(h.sum)}</td></tr>`))}
        <p class="jd-note">A marked figure needs a review. It is a reason to look, not proof.</p><div class="jd-two"><button class="om-btn om-btn--primary" data-statact="csv1">Export CSV</button><button class="om-btn om-btn--ghost" data-statact="defs">What these mean</button></div>`);
}

function openRows({ title, rows, kind }) {
    const v = (x) => x.text ?? (kind === 'text' ? pts(x.v) : sign(x.v));
    ctx.sheet(title, rows.length ? `<table class="jd-table"><tbody>${rows.map(x => `<tr><td>${esc(x.r.name)}<small>${esc([x.r.club, x.r.category, { P: 'Pole', R: 'Rope', H: 'Hanging' }[x.r.app], x.r.compName].filter(Boolean).join(' · '))}</small></td><td>${esc(v(x))}</td></tr>`).join('')}</tbody></table>` : '<p>No athletes behind this figure.</p>');
}
const cell = (v) => { const s = String(v ?? '').replace(/−/g, '-'); return s && !Number.isNaN(Number(s)) ? `"${s}"` : csvCell(s); };
function csv(judges, R) {
    const lines = [['Judge', 'Club', 'Section', 'Figure', 'This judge', 'All judges', 'Marks', 'Note']];
    judges.forEach(j => {
        j.figures.forEach(x => lines.push([j.name, j.club, x.group, x.label, x.enough ? show(x.kind, x.value) : '', x.kind === 'text' ? '' : show(x.kind, R.all[x.id]?.value), x.n, !x.enough ? 'Not enough marks' : x.review ? 'Needs a review' : '']));
        S.GROUPS.forEach(([, t, key]) => S.gapsBy(j.entries, key).forEach(g => lines.push([j.name, j.club, `Gap ${t.toLowerCase()}`, g.key, g.enough ? sign(g.diff) : '', '', g.n, !g.enough ? 'Not enough marks' : g.review ? 'Needs a review' : ''])));
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.map(l => l.map(cell).join(',')).join('\n') + '\n'], { type: 'text/csv;charset=utf-8' }));
    a.download = `judge-statistics${judges.length === 1 ? `-${judges[0].name.replace(/\s+/g, '_')}` : ''}.csv`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Taps on this page. Returns true when handled. */
export function click(b) {
    const d = b.dataset;
    if (d.rows) { openRows(shown.lists[d.rows]); return true; }
    if (d.pair) { const p = shown.pairs[d.pair]; openRows({ title: `${p.a} and ${p.b}`, rows: p.rows.map(x => ({ r: x.r, text: `${pts(x.v)} apart` })) }); return true; }
    if (!d.statact) return false;
    if (d.statact === 'csv') csv(rep.judges.filter(j => !f.judge || j.uid === f.judge), rep);
    if (d.statact === 'csv1') csv([shown.judge], rep);
    if (d.statact === 'defs') ctx.sheet('What these figures mean', S.DEFINITIONS.map(([t, x]) => `<p><b>${esc(t)}</b><br>${esc(x)}</p>`).join(''));
    if (d.statact === 'reload') { data = null; error = ''; render(); }
    return true;
}
export function input(t) {
    const d = t.dataset;
    if (d.statall !== undefined) f = { ...f, unpublished: t.checked, open: true };
    else if (d.stat) f = { ...f, [d.stat]: t.value, open: true };
    else if (d.statcomp) f = { ...f, open: true, comps: t.checked ? [...(f.comps || []), d.statcomp] : (f.comps || []).filter(x => x !== d.statcomp) };
    else return;
    render();
}
