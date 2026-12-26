// judge-stats.js — judge statistics as pure functions (no Firebase, no page code).
// A "routine" is one athlete on one apparatus with every mark in:
//   { compId, compName, date, stage, app, category, gender, agegroup, athleteId, name, club, district, state,
//     size, seats:{J1:uid}, names, clubs, off, timeAt, marks:{uid:mark + at}, changes:[…] }
// Original marks are used throughout. Marks are in hundredths. Positive gaps are more generous.
import { panelResult, computeFlags, SEATS, CLASSES, rulesOf, itemLabel } from './judging.js';

export const MIN = 5, MIN_LONG = 10;   // below this many marks a figure shows "Not enough marks"
export const REVIEW_GAP = 30;          // 0.30 away from the judge's own usual gap needs a review
const MEDALS = 3, CONTENDERS = 6;

const mean = (l) => l.length ? l.reduce((s, x) => s + x, 0) / l.length : null;
const med = (l) => { const s = [...l].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
const sd = (l) => { const m = mean(l); return l.length > 1 ? Math.sqrt(l.reduce((s, x) => s + (x - m) ** 2, 0) / l.length) : null; };
const group = (l, f) => { const m = new Map(); l.forEach(x => { const k = f(x); m.has(k) ? m.get(k).push(x) : m.set(k, [x]); }); return m; };
const norm = (s) => String(s || '').trim().toLowerCase();

/** One entry per judge per routine, compared with the OTHER judges on that athlete only. */
export function entriesOf(routines) {
    return routines.flatMap(r => {
        const seats = SEATS(r.size), all = seats.map(s => r.marks[r.seats[s]]), res = panelResult(all.map(m => m.total));
        return seats.map((seat, i) => {
            const m = all[i], others = all.filter((_, n) => n !== i), gap = (f) => f(m) - mean(others.map(f));
            return {
                r, seat, uid: r.seats[seat], name: r.names?.[seat] || seat, club: r.clubs?.[seat] || '', was: r.clubsThen?.[seat] || '', m, others, res,
                gap: gap(x => x.total), d: gap(x => x.difficulty), c: gap(x => x.combination), e: gap(x => x.execution),
                high: res.dropped[1] === i, low: res.dropped[0] === i, canDrop: res.dropped.length > 0 && !(r.size === 5 && i === 0)
            };
        });
    });
}

/** The Average with one judge left out. With 5 judges the remaining execution judges are averaged. */
export function averageWithout(r, uid) {
    const seats = SEATS(r.size), t = (s) => r.marks[r.seats[s]].total, i = seats.findIndex(s => r.seats[s] === uid);
    if (i < 0 || (r.size === 5 && i === 0)) return panelResult(seats.map(t)).average;
    return mean(seats.filter((s, n) => n !== i && !(r.size === 5 && n === 0)).map(t));
}

// Comp 1 and 2 rank on the all-round total; Comp 3 and regular categories rank per apparatus.
const rankKey = (r) => [r.compId, r.category, r.stage, r.stage === 'comp3' ? r.app : ''].join('|');
function ranking(routines, without) {
    const by = group(routines, r => r.athleteId);
    return [...by.values()].map(l => ({ id: l[0].athleteId, r: l[0], total: Math.round(l.reduce((s, r) => s + Math.max(0, (without ? averageWithout(r, without) : panelResult(SEATS(r.size).map(x => r.marks[r.seats[x]].total)).average) - (r.off || 0)), 0) * 10) }))
        .sort((a, b) => b.total - a.total || String(a.id).localeCompare(String(b.id)));
}
const places = (list) => { let rank = 0; return list.map((x, i) => { if (!i || x.total < list[i - 1].total) rank = i + 1; return { ...x, rank }; }); };
/** Finals places in Comp 1: the best `n`, at most two from one team. */
const finalists = (list, n) => { const out = new Set(), team = {}; for (const x of list) { if (out.size >= n) break; const t = x.r.team || x.r.club; if ((team[t] || 0) < 2) { out.add(x.id); team[t] = (team[t] || 0) + 1; } } return out; };

/** Athletes who would gain or lose a medal or a finals place without this judge. */
export function changedResults(routines, uid) {
    const out = [];
    group(routines, rankKey).forEach(l => {
        if (!l.some(r => SEATS(r.size).some(s => r.seats[s] === uid))) return;
        const a = places(ranking(l)), b = places(ranking(l, uid)), rb = new Map(b.map(x => [x.id, x.rank])), n = l[0].stage === 'comp1' ? l[0].finals || 0 : 0;
        const fa = finalists(a, n), fb = finalists(b, n);
        a.forEach(x => { const medal = (x.rank <= MEDALS) !== (rb.get(x.id) <= MEDALS), final = fa.has(x.id) !== fb.has(x.id); if (medal || final) out.push({ r: x.r, text: `Place ${x.rank} → ${rb.get(x.id)}${medal ? ', medal' : ''}${final ? ', finals place' : ''}` }); });
    });
    return out;
}
function contenders(routines) {
    const out = new Set();
    group(routines, rankKey).forEach((l, k) => places(ranking(l)).filter(x => x.rank <= CONTENDERS).forEach(x => out.add(`${k}|${x.id}`)));
    return (e) => out.has(`${rankKey(e.r)}|${e.r.athleteId}`);
}

const session = (e) => `${e.r.compId}|${new Date(e.m.at || 0).toDateString()}`;
const inOrder = (l) => [...l].sort((a, b) => (a.m.at || 0) - (b.m.at || 0));
const abc = (m) => CLASSES.map(k => m.counts[k]);
/** Most common value among the other judges; null when none is more common than the rest. */
const majority = (l) => { const n = new Map(); l.forEach(v => n.set(v, (n.get(v) || 0) + 1)); const s = [...n].sort((a, b) => b[1] - a[1]); return s.length > 1 && s[0][1] === s[1][1] ? null : s[0][0]; };
function boxes(e) {
    return rulesOf(e.r.code).COMBINATION[e.r.app].map(i => { const yes = e.others.filter(o => o.ticks.includes(i.id)).length, no = e.others.length - yes; return yes === no ? null : { id: i.id, same: e.m.ticks.includes(i.id) === yes > no }; }).filter(Boolean);
}
const rowsOf = (l, f = (e) => e.gap) => l.map(e => ({ r: e.r, v: f(e) }));

/**
 * Every plain figure for one judge's entries. Each: { id, group, label, kind, value, n, min, rows, watch }
 * kind: gap | size | share | secs | num | text.  watch: how far from all judges starts "needs a review".
 */
export function figures(l, routines, isContender) {
    const F = [], add = (grp, id, label, kind, value, n, rows, o = {}) => F.push({ group: grp, id, label, kind, value: value ?? null, n, min: o.min || MIN, watch: o.watch ?? null, rows: rows || [], plain: !!o.plain, note: o.note || '' });
    const uid = l[0]?.uid, share = (x) => l.length ? x.length / l.length : null, abs = (k) => mean(l.map(e => Math.abs(e[k])));
    // The club in the judge's details, or the one they had when they judged: changing it later hides nothing.
    const own = l.filter(e => [e.club, e.was].some(c => c && norm(c) !== 'no club' && norm(c) === norm(e.r.club))), away = l.filter(e => !own.includes(e));
    const top = l.filter(isContender), rest = l.filter(e => !isContender(e));
    add('Fairness', 'usual', 'Usual gap from the panel', 'gap', mean(l.map(e => e.gap)), l.length, rowsOf(l), { watch: 20 });
    add('Fairness', 'own', 'Gap for their own club', 'gap', mean(own.map(e => e.gap)), own.length, rowsOf(own), { plain: true });
    add('Fairness', 'away', 'Gap for other clubs', 'gap', mean(away.map(e => e.gap)), away.length, rowsOf(away), { plain: true });
    add('Fairness', 'top', 'Gap for medal contenders', 'gap', mean(top.map(e => e.gap)), top.length, rowsOf(top), { min: MIN_LONG, watch: 20 });
    add('Fairness', 'rest', 'Gap for everyone else', 'gap', mean(rest.map(e => e.gap)), rest.length, rowsOf(rest), { min: MIN_LONG, watch: 20 });
    const ch = changedResults(routines, uid);
    add('Fairness', 'results', 'Results that would change without this judge', 'num', ch.length, l.length, ch, { watch: 2 });

    [['gap', 'Average gap, total'], ['d', 'Average gap, difficulty'], ['c', 'Average gap, combination'], ['e', 'Average gap, execution']].forEach(([k, t]) => add('Accuracy', `abs_${k}`, t, 'size', abs(k), l.length, rowsOf(l, e => e[k]), { watch: 15 }));
    let same = 0, pairs = 0; const odd = [];
    group(l, e => `${rankKey(e.r)}|${e.r.app}`).forEach(g => { for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) { const a = g[i].m.total - g[j].m.total, b = mean(g[i].others.map(o => o.total)) - mean(g[j].others.map(o => o.total)); if (!a || !b) continue; pairs++; if (a * b > 0) same++; else odd.push({ r: g[i].r, text: `Placed the other way round with ${g[j].r.name}` }); } });
    add('Accuracy', 'order', 'Same athlete order as the panel', 'share', pairs ? same / pairs : null, l.length, odd, { min: MIN_LONG, watch: .1 });
    const can = l.filter(e => e.canDrop), low = can.filter(e => e.low), high = can.filter(e => e.high);
    add('Accuracy', 'low', 'Mark dropped as the lowest', 'share', can.length ? low.length / can.length : null, can.length, rowsOf(low), { watch: .15 });
    add('Accuracy', 'high', 'Mark dropped as the highest', 'share', can.length ? high.length / can.length : null, can.length, rowsOf(high), { watch: .15 });
    const exact = (e) => CLASSES.every((k, i) => { const m = majority(e.others.map(o => o.counts[k])); return m === null || m === abc(e.m)[i]; }), missed = l.filter(e => !exact(e));
    add('Accuracy', 'counts', 'Exact A/B/C count match', 'share', share(l.filter(exact)), l.length, missed.map(e => ({ r: e.r, text: `Counted ${abc(e.m).join('/')}, others ${e.others.map(o => abc(o).join('/')).join(', ')}` })), { watch: .15 });
    CLASSES.forEach(k => { const f = (e) => 100 * (e.m.counts[k] - mean(e.others.map(o => o.counts[k]))); add('Accuracy', `more_${k}`, `${k.toUpperCase()} elements counted, more or fewer`, 'gap', mean(l.map(f)), l.length, rowsOf(l, f), { watch: 50 }); });
    const bx = l.flatMap(e => boxes(e).map(b => ({ ...b, r: e.r }))), miss = bx.filter(b => !b.same);
    add('Accuracy', 'boxes', 'Combination boxes that match', 'share', bx.length ? 1 - miss.length / bx.length : null, l.length, miss.map(b => ({ r: b.r, text: itemLabel(b.id) })), { watch: .05 });
    const worst = [...group(miss, b => b.id)].sort((a, b) => b[1].length - a[1].length)[0];
    add('Accuracy', 'worst', 'Most often disagrees on', 'text', worst ? itemLabel(worst[0]) : 'Nothing', l.length, worst ? worst[1].map(b => ({ r: b.r, text: itemLabel(b.id) })) : []);
    const may = l.filter(e => rulesOf(e.r.code).MAX.originality), orig = may.filter(e => e.m.originality); // the Old Code has no originality
    add('Accuracy', 'orig', 'Originality given', 'share', may.length ? orig.length / may.length : null, may.length, rowsOf(orig), { watch: .2 });
    add('Accuracy', 'orig_o', 'Originality given by the others', 'share', mean(may.map(e => e.others.filter(o => o.originality).length / e.others.length)), may.length, [], { plain: true });
    const sup = l.filter(e => e.seat === 'J1' && e.r.size > 3), out = sup.filter(e => e.res.over);
    if (sup.length) ['above', 'below'].forEach((w, n) => { const x = out.filter(e => (e.m.total > e.res.average) === !n); add('Accuracy', `tol_${w}`, `As Superior: outside the limit, ${w}`, 'share', x.length / sup.length, sup.length, rowsOf(x, e => e.m.total - e.res.average), { watch: .15 }); });

    add('Consistency', 'swing', 'Usual swing in the gap', 'size', sd(l.map(e => e.gap)), l.length, rowsOf(l), { watch: 10 });
    const drift = [...group(l, session).values()].map(inOrder).filter(g => g.length >= 6).map(g => { const n = Math.floor(g.length / 3); return { first: g.slice(0, n), last: g.slice(-n) }; });
    add('Consistency', 'drift', 'First third against last third', 'gap', drift.length ? mean(drift.map(x => mean(x.last.map(e => e.gap)) - mean(x.first.map(e => e.gap)))) : null, drift.length ? l.length : 0, drift.flatMap(x => rowsOf(x.last)), { min: MIN_LONG, watch: 15 });
    const tot = l.map(e => e.m.total);
    add('Consistency', 'range', 'Range of marks used', 'text', l.length ? `${(Math.min(...tot) / 100).toFixed(2)} to ${(Math.max(...tot) / 100).toFixed(2)}` : null, l.length, rowsOf(l, e => e.m.total));
    let twice = 0, steps = 0; const again = [];
    group(l, session).forEach(g => inOrder(g).forEach((e, i, a) => { if (!i) return; steps++; if (e.m.total === a[i - 1].m.total) { twice++; again.push({ r: e.r, text: `${(e.m.total / 100).toFixed(2)}, same as ${a[i - 1].r.name}` }); } }));
    add('Consistency', 'twice', 'Same total given twice in a row', 'share', steps ? twice / steps : null, l.length, again, { watch: .15 });

    const timed = l.filter(e => e.r.timeAt && e.m.at), secs = (e) => Math.max(0, (e.m.at - e.r.timeAt) / 1000);
    add('Conduct', 'speed', 'Usual time to submit (rule: 20 s)', 'secs', med(timed.map(secs)), timed.length, timed.map(e => ({ r: e.r, text: `${Math.round(secs(e))} s` })), { watch: 15 });
    const mine = l.flatMap(e => (e.r.changes || []).filter(c => c.judgeUid === uid).map(c => ({ ...c, r: e.r, by: c.mark.total - c.old.total }))), asks = mine.filter(c => c.kind === 'request');
    const txt = (c) => ({ r: c.r, text: `${(c.old.total / 100).toFixed(2)} → ${(c.mark.total / 100).toFixed(2)}, ${c.kind === 'superior' ? (c.afterSeen ? 'own change after seeing the marks' : 'own change before seeing the marks') : c.status}` });
    add('Conduct', 'asked', 'Changes asked for', 'num', asks.length, l.length, asks.map(txt), { watch: 3 });
    ['approved', 'rejected'].forEach(s => { const x = asks.filter(c => c.status === s); add('Conduct', s, `Changes ${s}`, 'num', x.length, l.length, x.map(txt)); });
    add('Conduct', 'size', 'Average size of a change', 'size', mean(mine.map(c => Math.abs(c.by))), mine.length ? l.length : 0, mine.map(txt), { watch: 20 });
    if (l.some(e => e.seat === 'J1')) { const x = mine.filter(c => c.kind === 'superior' && c.afterSeen); add('Conduct', 'after', 'As Superior: own changes after seeing the marks', 'num', x.length, l.length, x.map(txt), { watch: 2 }); }
    const flags = l.flatMap(e => flagsOf(e.r).filter(f => f.judgeUid === uid).map(f => ({ ...f, r: e.r })));
    [['far', 'Far-from-panel flags', 2], ['tolerance', 'Outside-tolerance flags', 3], ['changed', 'Mark-changed flags', 3]].forEach(([t, label, w]) => { const x = flags.filter(f => f.type === t); add('Conduct', `flag_${t}`, label, 'num', x.length, l.length, x.map(f => ({ r: f.r, text: f.text })), { watch: w }); });
    [['counts', 'Panels where element counts differed'], ['combination', 'Panels where combination differed']].forEach(([t, label]) => { const x = l.filter(e => flagsOf(e.r).some(f => f.type === t)); add('Conduct', `flag_${t}`, label, 'num', x.length, l.length, x.map(e => ({ r: e.r, text: flagsOf(e.r).find(f => f.type === t).text })), { plain: true }); });
    return F;
}
const flagCache = new WeakMap();
const flagsOf = (r) => { if (!flagCache.has(r)) flagCache.set(r, computeFlags(r.seats, r.marks, r.changes || [], r.names)); return flagCache.get(r); };

/** Gap for one group against the same judge's usual gap for everyone else: strict overall is not the same as strict with one club. */
export function gapsBy(l, keyOf) {
    return [...group(l.filter(e => keyOf(e)), keyOf)].map(([key, g]) => {
        const rest = l.filter(e => keyOf(e) !== key), own = mean(g.map(e => e.gap)), diff = rest.length ? own - mean(rest.map(e => e.gap)) : null;
        return { key, n: g.length, gap: own, diff, enough: g.length >= MIN && rest.length > 0, review: g.length >= MIN && diff !== null && Math.abs(diff) > REVIEW_GAP, rows: rowsOf(g) };
    }).sort((a, b) => b.n - a.n || String(a.key).localeCompare(String(b.key)));
}
export const GROUPS = [['club', 'By club', e => e.r.club], ['athlete', 'By athlete', e => e.r.name], ['place', 'By district or state', e => e.r.district || e.r.state], ['gender', 'By gender', e => e.r.gender], ['age', 'By age group', e => e.r.agegroup], ['app', 'By apparatus', e => ({ P: 'Pole', R: 'Rope', H: 'Hanging' }[e.r.app])]];

/** Which clubs a judge's approved changes helped or hurt, in total points. */
export const changesByClub = (l) => [...group(l.flatMap(e => (e.r.changes || []).filter(c => c.judgeUid === e.uid && c.status === 'approved').map(c => ({ club: e.r.club || 'No club', by: c.mark.total - c.old.total, r: e.r }))), x => x.club)].map(([key, g]) => ({ key, n: g.length, sum: g.reduce((s, x) => s + x.by, 0), rows: g.map(x => ({ r: x.r, v: x.by })) }));
export const trend = (l) => [...group(l, e => e.r.compId)].map(([, g]) => ({ name: g[0].r.compName, date: g[0].r.date, n: g.length, gap: mean(g.map(e => e.gap)), rows: rowsOf(g) })).sort((a, b) => String(a.date).localeCompare(String(b.date)));

/** Judges who often share a panel: how closely their totals match. */
export function pairs(routines) {
    const m = new Map();
    routines.forEach(r => { const s = SEATS(r.size); s.forEach((x, i) => s.slice(i + 1).forEach(y => { const [a, b] = [x, y].sort((p, q) => r.seats[p].localeCompare(r.seats[q])), k = `${r.seats[a]}|${r.seats[b]}`; if (!m.has(k)) m.set(k, { a: r.names?.[a] || a, b: r.names?.[b] || b, rows: [] }); m.get(k).rows.push({ r, v: Math.abs(r.marks[r.seats[a]].total - r.marks[r.seats[b]].total) }); })); });
    const list = [...m.values()].map(p => ({ ...p, n: p.rows.length, apart: mean(p.rows.map(x => x.v)) })).filter(p => p.n >= MIN), all = mean(list.map(p => p.apart));
    return { all, list: list.map(p => ({ ...p, review: list.length > 2 && p.n >= MIN_LONG && p.apart < all / 2 })).sort((a, b) => a.apart - b.apart) };
}

/** Everything for the list and the judge page: { judges: [{ uid, name, n, entries, figures }], all: { id: average } } */
export function report(routines) {
    const isContender = contenders(routines);
    const judges = [...group(entriesOf(routines), e => e.uid)].map(([uid, l]) => ({ uid, name: l.at(-1).name, club: l.at(-1).club, n: l.length, entries: l, figures: figures(l, routines, isContender) }));
    const all = {};
    judges.flatMap(j => j.figures).forEach(f => { if (typeof f.value === 'number' && f.n >= f.min) (all[f.id] ||= []).push(f.value); });
    Object.keys(all).forEach(k => { all[k] = { value: mean(all[k]), judges: all[k].length }; });
    judges.forEach(j => j.figures.forEach(f => { f.enough = f.n >= f.min; f.review = f.enough && !f.plain && f.watch !== null && typeof f.value === 'number' && all[f.id]?.judges > 1 && Math.abs(f.value - all[f.id].value) > f.watch; }));
    return { judges: judges.sort((a, b) => a.name.localeCompare(b.name)), all };
}

export const DEFINITIONS = [
    ['Gap from the panel', "This judge's mark less the average of the other judges on the same athlete. Minus is stricter, plus is more generous. The judge's own mark is never part of the comparison."],
    ['Gap by club, athlete, district', "How this judge marks that group, less how the same judge marks everyone else. A judge who is strict with everybody shows no gap here."],
    ['Medal contenders', 'Athletes who finish in the top 6 of their category.'],
    ['Results that would change', 'The ranking is worked out again without this judge. Counts athletes who would gain or lose a medal, or a finals place in Comp 1 (at most two per team). With 5 judges the remaining execution judges are averaged. The Superior is not in that average, so for a Superior of 5 this stays 0.'],
    ['Same athlete order', 'Out of every two athletes in a category, how often this judge put them in the same order as the other judges. Equal marks are left out.'],
    ['Mark dropped', 'How often this mark was the highest or lowest and so was left out of the average. Only panels where it can happen: J2 to J5 of five judges, and everyone on a panel of four.'],
    ['Exact count match', "The judge's A, B and C counts are the same as the most common count among the others."],
    ['Usual swing', 'How much the gap goes up and down from athlete to athlete. A small swing means steady marking, strict or generous.'],
    ['First third against last third', 'The change in the gap from the start to the end of a day. It can show tiredness.'],
    ['Usual time to submit', "From the moment the scorer first saves the time to the mark arriving, middle value. The rulebook allows 20 seconds."],
    ['Needs a review', 'A figure that is well away from the other judges, or a group more than 0.30 from the same judge\'s usual gap. It is a reason to look, not proof of anything.'],
    ['Not enough marks', `Fewer than ${MIN} marks. Medal contenders, athlete order and first against last third need ${MIN_LONG}.`],
    ['What is counted', 'First marks only, on athletes where every judge has submitted. Changes are counted separately. Scores copied by "Declare" and scores entered by hand are left out.']
];
