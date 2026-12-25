// judging.js — the judging rules as pure functions: no Firebase, no page code.
// Marks are whole numbers in hundredths (8.30 is 830), because 8.30 − 8.10 is slightly more
// than 0.20 in JavaScript and would warn on the rulebook's own example.
// Seats: J1 is always the Superior Judge.

// ---------------------------------------------------------------------
// Choices kept in one place
// ---------------------------------------------------------------------
/** The final score always comes from the Average. The Base Score only breaks ties, even over the limit. */
export const BASE_SCORE_USE = 'tie-break only';
/** A judge is "far from the panel" beyond this many times the tolerance limit. */
export const FAR_MULTIPLIER = 2;

export const VALUE = { a: 20, b: 40, c: 60 };
export const CLASSES = ['a', 'b', 'c'];
export const MAX = { difficulty: 380, combination: 160, execution: 440, originality: 20, total: 1000 };
export const MAX_COUNT = 60; // far above any real routine; stops a stuck finger
export const REQUIRED = { comp1: { a: 4, b: 6, c: 1 }, comp2: { a: 1, b: 6, c: 2 }, comp3: { a: 1, b: 6, c: 2 } };
/** Best Player finals of a regular competition are stage comp2, so they use the Comp 2 set. */
export const requiredFor = (stage, code) => { const r = rulesOf(code).REQUIRED; return { ...(r[stage] || r.comp1) }; };
export const requiredIsFull = (r, code) => CLASSES.every(k => Number.isInteger(r?.[k]) && r[k] >= 0) && CLASSES.reduce((s, k) => s + r[k] * VALUE[k], 0) === rulesOf(code).MAX.difficulty;

const item = (id, label, no, points, rule) => ({ id, label, no, points, rule });
/** Order and labels as the judges see them. The ids are saved with each mark: never change or reuse one. */
export const COMBINATION = {
    P: [
        item('p_mount_b', 'Mount B', 7, 10, 'At least B mount.'),
        item('p_full', 'Full pole used', 1, 10, 'All parts of the Pole should be properly utilized.'),
        item('p_both_sides', 'Both Side Bs', 2, 20, "One Acrobatic element of 'B' part should be executed from both sides."),
        item('p_combo_aab', 'Combination A-A-B', 3, 20, "Continuous 3 Acrobatic elements of which at least one should be 'B' part."),
        item('p_vertical', 'Vertical hold', 4, 20, 'At least one Vertical Hold part.'),
        item('p_horizontal', 'Horizontal hold', 5, 20, 'At least one Horizontal Hold part.'),
        item('p_backbend', 'Back-bend hold', 6, 10, 'One Hold part demonstrating flexibility of back bone.'),
        item('p_transitions', '2 hold-to-hold transitions', 9, 20, 'At least two transitions from one hold position to another Hold position.'),
        item('p_dismount_c', 'Dismount C', 8, 20, 'At least C dismounts.'),
        item('p_elements', '16+ elements', 10, 10, 'Minimum 16 elements in one Set.')
    ],
    H: [
        item('h_mount_b', 'Mount B', 7, 10, 'At least B mount.'),
        item('h_full', 'Full apparatus used', 1, 10, 'All parts of the Hanging Mallakhamb should be properly utilized.'),
        item('h_both_sides', 'Both Side As', 2, 20, "Acrobatic element of 'A' part from both sides."),
        item('h_combo_aab', 'Combination A-A-B', 3, 20, "Continuous 3 Acrobatic elements of which at least 1 should be 'B' part."),
        item('h_vertical', 'Vertical hold', 4, 20, 'At least one Vertical Hold part.'),
        item('h_horizontal', 'Horizontal hold', 5, 20, 'At least one Horizontal Hold part.'),
        item('h_backbend', 'Back flexibility', 6, 10, 'Back bone flexibility.'),
        item('h_transitions', '1 hold-to-hold transition', 9, 20, 'At least one transition from one hold position to another Hold position.'),
        item('h_dismount_c', 'Dismount C', 8, 20, 'At least C dismounts.'),
        item('h_elements', '14+ elements', 10, 10, 'Minimum 14 elements in one Set.')
    ],
    R: [
        item('r_mount_b', 'Mount B', 4, 20, 'At least B-Part mount.'),
        item('r_foot_4m', '4 meters Foot', 1, 20, 'At least once the rope should be held in legs at 4 meter height.'),
        item('r_flexibility', 'Forward + backward flexibility', 2, 30, 'At least 2 hold parts showing forward & backward flexibility (both elements should be performed).'),
        item('r_holds', 'Vertical + horizontal hold', 3, 30, 'At least one Vertical and one Horizontal Hold part.'),
        item('r_strength', 'Strength element', 6, 20, 'At least one Strength Part.'),
        item('r_dismount_c', 'Dismount C', 5, 20, 'At least C-Part Dismount.'),
        item('r_elements', '18+ elements', 7, 20, 'Minimum 18 elements in one Set.')
    ]
};

/**
 * The Old Code of Points (School Games): difficulty 3.40, combination 1.60, execution 5.00, no originality.
 * It has no combination list for Hanging Mallakhamb. The element counts add up to 3.40 and the organiser can change them.
 */
const OLD_CODE = {
    MAX: { difficulty: 340, combination: 160, execution: 500, originality: 0, total: 1000 },
    REQUIRED: { comp1: { a: 4, b: 5, c: 1 }, comp2: { a: 1, b: 5, c: 2 }, comp3: { a: 1, b: 5, c: 2 } },
    COMBINATION: {
        P: [
            item('op_full', 'Full pole used', 1, 10, 'All parts of the Pole should be properly utilized.'),
            item('op_both_sides', 'Both Side Bs', 2, 20, "One Acrobatic element of 'B' part should be executed from both sides."),
            item('op_combo_aab', 'Combination A-A-B', 3, 20, "Continuous 3 Acrobatic elements of which at least 1 should be 'B' part."),
            item('op_vertical', 'Vertical hold', 4, 20, 'At least one Vertical Hold part.'),
            item('op_horizontal', 'Horizontal hold', 5, 20, 'At least one Horizontal Hold part.'),
            item('op_backbend', 'Back-bend hold', 6, 20, 'One Hold position demonstrating flexibility of back bone.'),
            item('op_press', 'Press element', 7, 20, 'At least one Press Element.'),
            item('op_transitions', '2 hold-to-hold transitions', 8, 20, 'At least two transitions from one hold position to another Hold position.'),
            item('op_elements', '16+ elements', 9, 10, 'Minimum 16 elements in one Set.')
        ],
        R: [
            item('or_foot_4m', '4 meters Foot', 1, 20, 'At least once the Rope should be held in legs at 4 Meters height.'),
            item('or_flexibility', 'Forward + backward flexibility', 2, 20, 'At least 2 hold parts showing Forward and Backward flexibility.'),
            item('or_holds', 'Vertical + horizontal hold', 3, 20, 'One Vertical and one Horizontal Hold part.'),
            item('or_mount_b', 'Mount B', 4, 20, "At least 'B' part Mount."),
            item('or_dismount_c', 'Dismount C', 5, 20, "'C' part Dismount."),
            item('or_strength', 'Strength element', 6, 20, 'At least one Strength part.'),
            item('or_elements', '18+ elements', 7, 20, 'Minimum 18 elements in one Set.'),
            item('or_smooth', 'Smooth combination', 8, 20, 'Smooth and Homogeneous Combination.')
        ]
    }
};
/** The rules of one Code of Points. Anything but 'old' is the new one, so older panels and marks need no change. */
export const rulesOf = (code) => code === 'old' ? OLD_CODE : { MAX, REQUIRED, COMBINATION };

const ITEM = Object.fromEntries([COMBINATION, OLD_CODE.COMBINATION].flatMap(c => Object.values(c).flat()).map(i => [i.id, i]));
/** One combination requirement by its id. */
export const itemOf = (id) => ITEM[id];
export const itemLabel = (id) => ITEM[id]?.label || id;

export const toCents = (x) => Math.round(Number(x) * 100);
export const fmt = (cents, d = 2) => (cents / 100).toFixed(d);
const round3 = (x) => Math.round((Number(x) || 0) * 1000) / 1000;

// ---------------------------------------------------------------------
// One judge's mark
// ---------------------------------------------------------------------
/**
 * Difficulty. A higher element may fill a missing lower place (C→B, then B→A, then C→A) and
 * earns that place's value, so the part never passes its maximum (3.80, or 3.40 in the Old Code).
 * @returns {{points, need, spare, from}} from.b.c = how many Cs were used as a B.
 */
export function difficulty(counts, required) {
    const need = {}, spare = {}, from = { a: { b: 0, c: 0 }, b: { c: 0 } };
    CLASSES.forEach(k => { need[k] = Math.max(0, required[k] - counts[k]); spare[k] = Math.max(0, counts[k] - required[k]); });
    [['c', 'b'], ['b', 'a'], ['c', 'a']].forEach(([hi, lo]) => {
        const n = Math.min(spare[hi], need[lo]);
        spare[hi] -= n; need[lo] -= n; from[lo][hi] += n;
    });
    return { points: CLASSES.reduce((s, k) => s + (required[k] - need[k]) * VALUE[k], 0), need, spare, from };
}

export const combination = (app, ticks, code) => (rulesOf(code).COMBINATION[app] || []).reduce((s, i) => s + (ticks.includes(i.id) ? i.points : 0), 0);

/** A typed or dragged execution value, in range and on the nearest 0.05. */
export const snapExecution = (cents, code) => Math.min(rulesOf(code).MAX.execution, Math.max(0, Math.round((Number(cents) || 0) / 5) * 5));

/** The full mark saved for one judge. Raw counts are kept, never the filled-in ones. */
export function buildMark({ counts, ticks, execution, originality }, required, app, code) {
    const R = rulesOf(code), given = !!originality && R.MAX.originality > 0;
    const kept = R.COMBINATION[app].map(i => i.id).filter(id => ticks.includes(id));
    const d = difficulty(counts, required).points, c = combination(app, kept, code), o = given ? R.MAX.originality : 0;
    return {
        counts: { a: counts.a, b: counts.b, c: counts.c }, ticks: kept, execution, originality: given,
        difficulty: d, combination: c, total: d + c + execution + o
    };
}

// ---------------------------------------------------------------------
// The panel's score
// ---------------------------------------------------------------------
export const SEATS = (size) => Array.from({ length: size }, (_, i) => `J${i + 1}`);

/** Tolerance limit for an average given in half-hundredths, so 8.995 stays in the 8.00 row. */
const limitForHalves = (h) => h >= 1800 ? 10 : h >= 1600 ? 20 : h >= 1400 ? 30 : h >= 1200 ? 40 : h >= 1000 ? 50 : 100;
export const toleranceLimit = (averageCents) => limitForHalves(averageCents * 2);

/**
 * Average, tolerance and Base Score from marks in seat order (J1 first), in hundredths.
 * 5: middle two of J2–J5. 4: middle two of all four. 3: all three, no tolerance or Base Score.
 */
export function panelResult(marks) {
    const j1 = marks[0];
    if (marks.length === 3) return { size: 3, average: (marks[0] + marks[1] + marks[2]) / 3, gap: null, limit: null, over: false, base: null, dropped: [] };
    const pool = marks.map((v, i) => ({ v, i })).slice(marks.length === 5 ? 1 : 0).sort((x, y) => x.v - y.v || x.i - y.i);
    const halves = pool[1].v + pool[2].v;             // twice the average: always a whole number
    const gapHalves = Math.abs(halves - 2 * j1), limit = limitForHalves(halves);
    return {
        size: marks.length, average: halves / 2, gap: gapHalves / 2, limit, over: gapHalves > 2 * limit,
        base: (halves + 2 * j1) / 4, dropped: [pool[0].i, pool[3].i] // seat indexes: lowest, highest
    };
}

/** Existing time rule: 0.10 for every full 3 seconds past 90. In hundredths. */
export const timeDeduction = (seconds) => seconds > 90 ? Math.floor((seconds - 90) / 3) * 10 : 0;

/** Final score and tie-break in points (not hundredths), rounded once, at the end. */
export function finalScore(marks, seconds = 0, otherCents = 0) {
    const r = panelResult(marks), off = timeDeduction(seconds) + otherCents;
    const clamp = (c) => round3(Math.min(MAX.total, Math.max(0, c)) / 100);
    return { ...r, off, score: clamp(r.average - off), tieBreak: r.base === null ? round3(marks[0] / 100) : clamp(r.base - off) };
}

/**
 * The score object the rest of the site already reads (results, CSV, big screen, tie-breaks).
 * With 5 judges the site stores the four execution judges first and the Superior last, so the
 * new J2–J5 go to the site's J1–J4 and the new J1 to `superior`.
 * `baseScore` is the site's old name for the average before deductions, which the big screen
 * shows. It is NOT the rulebook's Base Score: that one is never saved, only worked out.
 */
export function toSiteScore(marks, seconds, otherCents = 0) {
    const f = finalScore(marks, seconds, otherCents), pts = marks.map(m => m / 100);
    return {
        jScores: marks.length === 5 ? [...pts.slice(1), pts[0]] : pts, superior: pts[0],
        time: seconds, deductions: otherCents / 100, timeDeduction: timeDeduction(seconds) / 100,
        averageScore: f.score, baseScore: round3(f.average / 100), tieBreakerScore: f.tieBreak, panelSize: marks.length
    };
}

/** Marks of any saved score in seat order (J1 the Superior), or null when there are none. */
export function seatMarks(score) {
    const j = (score?.jScores || []).map(Number);
    if (j.length < 3 || j.length > 5 || j.some(n => Number.isNaN(n))) return null;
    return (j.length === 5 ? [Number(score.superior ?? j[4]), ...j.slice(0, 4)] : j).map(toCents);
}

/** Tolerance and Base Score for any saved score, past competitions included. */
export function toleranceOf(score) {
    const m = seatMarks(score);
    return m && m.length > 3 ? panelResult(m) : null;
}

// ---------------------------------------------------------------------
// Changes and flags
// ---------------------------------------------------------------------
const when = (t) => Number(t?.toMillis?.() ?? t) || 0;
const settled = (c) => when(c.decidedAt) || when(c.at);
/** What a judge's mark is now: the original, or the newest approved change. */
export function effectiveMark(original, changes = []) {
    const ok = changes.filter(c => c.status === 'approved' && c.judgeUid === original.judgeUid)
        .sort((x, y) => settled(x) - settled(y) || when(x.at) - when(y.at));
    return ok.length ? { ...original, ...ok.at(-1).mark } : original;
}
/** Any saved mark with every part of the kind the pages expect. */
export const safeMark = (m) => {
    const n = (v) => Number(v) || 0;
    return { ...m, counts: Object.fromEntries(CLASSES.map(k => [k, n(m?.counts?.[k])])), ticks: (Array.isArray(m?.ticks) ? m.ticks : []).filter(t => typeof t === 'string'),
        execution: n(m?.execution), originality: m?.originality === true, difficulty: n(m?.difficulty), combination: n(m?.combination), total: n(m?.total) };
};
/**
 * The mark a change started from: the judge's first mark with the changes approved before this one. The
 * `old` stored in a change was written by the judge who asked, so it is used only when the first mark is not there.
 */
export function markBefore(original, changes, change) {
    if (!original) return safeMark(change.old);
    const at = when(change.at);
    return safeMark(effectiveMark({ ...original, judgeUid: change.judgeUid }, changes.filter(c => c !== change && c.id !== change.id && settled(c) <= at)));
}

export const median = (list) => {
    const s = [...list].sort((x, y) => x - y), n = s.length;
    return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0;
};

/** Flags from one full set of marks. panel: [{ seat, uid, name, mark }], J1 first. */
function flagsFrom(panel) {
    const out = [], who = (list) => list.map(p => p.seat).join(' and ');
    const parts = CLASSES.map(k => {
        const by = new Map();
        panel.forEach(p => { const v = p.mark.counts[k]; by.set(v, [...(by.get(v) || []), p]); });
        if (by.size < 2) return null;
        const vals = [...by.keys()].sort((x, y) => y - x);
        return { k, spread: vals[0] - vals.at(-1), text: `${k.toUpperCase()}: ${vals.map(v => `${who(by.get(v))} counted ${v}`).join(', ')}.` };
    }).filter(Boolean);
    if (parts.length) {
        const spread = Math.max(...parts.map(p => p.spread));
        out.push({ id: 'counts', type: 'counts', level: spread === 1 ? 'quiet' : 'strong', title: spread === 1 ? 'Element counts differ by one' : 'Element counts differ', text: parts.map(p => p.text).join(' ') });
    }
    const all = [...new Set(panel.flatMap(p => p.mark.ticks))];
    const uneven = all.filter(id => panel.some(p => !p.mark.ticks.includes(id)));
    if (uneven.length) {
        const same = new Set(panel.map(p => p.mark.combination)).size === 1;
        out.push({
            id: 'combination', type: 'combination', level: 'strong', items: uneven, title: same ? 'Same points, different boxes' : 'Combination differs',
            text: uneven.map(id => `${itemLabel(id)}: ticked by ${who(panel.filter(p => p.mark.ticks.includes(id)))}, not by ${who(panel.filter(p => !p.mark.ticks.includes(id)))}.`).join(' ')
        });
    }
    const totals = panel.map(p => p.mark.total), r = panelResult(totals), limit = toleranceLimit(r.average);
    panel.forEach((p, i) => {
        const mid = median(totals.filter((_, n) => n !== i)), gap = totals[i] - mid;
        if (Math.abs(gap) > FAR_MULTIPLIER * limit) out.push({
            id: `far_${p.uid}`, type: 'far', level: 'red', judgeUid: p.uid, title: `${p.seat} is far ${gap < 0 ? 'below' : 'above'} the panel`,
            text: `${fmt(totals[i])} against a panel middle of ${fmt(mid, Number.isInteger(mid) ? 2 : 3)}.`
        });
    });
    if (r.over) out.push({ id: 'tolerance', type: 'tolerance', level: 'strong', judgeUid: panel[0].uid, title: 'Outside the tolerance limit', text: `J1 ${fmt(totals[0])} and the average ${fmt(r.average, 3)} are ${fmt(r.gap, 3)} apart. The limit is ${fmt(r.limit)}.` });
    return out;
}

/**
 * Every flag for one athlete, worked out only from the permanent marks and changes, so a view can
 * always rebuild them. Original marks first; a flag only the changed marks raise is added too.
 * @param seats { J1: uid, … }  @param marks { uid: mark }  @param changes [{ id, judgeUid, kind, status, old, mark, reason, afterSeen }]
 */
export function computeFlags(seats, marks, changes = [], names = {}) {
    const order = SEATS(Object.keys(seats).length).map(s => ({ seat: s, uid: seats[s], name: names[s] || s }));
    const out = [];
    if (order.length >= 3 && order.every(p => marks[p.uid])) {
        out.push(...flagsFrom(order.map(p => ({ ...p, mark: marks[p.uid] }))));
        if (changes.some(c => c.status === 'approved')) {
            const have = new Set(out.map(f => f.id));
            flagsFrom(order.map(p => ({ ...p, mark: effectiveMark({ ...marks[p.uid], judgeUid: p.uid }, changes) })))
                .filter(f => !have.has(f.id)).forEach(f => out.push({ ...f, text: `After a change. ${f.text}` }));
        }
    }
    changes.filter(c => c.status !== 'pending').forEach(c => { // a request raises its flag once it is decided
        const seat = order.find(p => p.uid === c.judgeUid)?.seat || 'A replaced judge';
        const seen = c.kind === 'superior' ? ` Changed ${c.afterSeen ? 'after' : 'before'} seeing the other marks.` : ` Request ${c.status}.`;
        out.push({ id: `changed_${c.id}`, type: 'changed', level: 'strong', judgeUid: c.judgeUid, title: `Mark changed: ${seat}`, text: `${fmt(markBefore(marks[c.judgeUid], changes, c).total)} → ${fmt(safeMark(c.mark).total)}.${seen}${c.reason ? ` Reason: ${c.reason}` : ''}` });
    });
    return out;
}

// ---------------------------------------------------------------------
// Panels
// ---------------------------------------------------------------------
/**
 * New seats for a score that is not confirmed yet. Whoever has marked keeps a place (their own
 * seat where possible) and every other seat follows the category's new panel.
 * Returns null when nothing changes or the marked judges do not fit the new panel.
 */
export function replaceSeats(oldSeats, markedUids, panelSeats) {
    const size = Object.keys(panelSeats).length, out = {}, homeless = [];
    for (const s of SEATS(5)) {
        const uid = oldSeats[s];
        if (!uid || !markedUids.includes(uid)) continue;
        if (panelSeats[s]) out[s] = uid; else homeless.push(uid);
    }
    const spare = SEATS(size).filter(s => !out[s]);
    if (homeless.length > spare.filter(s => s !== 'J1').length) return null;
    homeless.forEach(uid => { const s = [...spare].reverse().find(x => x !== 'J1' && !out[x]); out[s] = uid; });
    SEATS(size).forEach(s => { if (!out[s]) out[s] = panelSeats[s]; });
    if (new Set(Object.values(out)).size !== size) return null;
    return SEATS(5).every(s => out[s] === oldSeats[s]) ? null : out;
}

/** "Declare" copies a Comp 1 score as it is, so a copy has the same marks and the same time stamp. */
export function isCopiedScore(athlete, stage, code) {
    const a = athlete?.scores?.comp1?.[code], b = athlete?.scores?.[stage]?.[code];
    return stage !== 'comp1' && !!a?.timestamp && !!b && a.timestamp === b.timestamp && a.averageScore === b.averageScore && same(a.jScores, b.jScores);
}

// ---------------------------------------------------------------------
// Public and private halves of a saved score
// ---------------------------------------------------------------------
// Anyone can read the competition document, so it holds what the big screen shows (main points, time,
// penalties, final score) and the tie-break value. The judges' marks go to competitions/{id}/private/scores.
const PRIVATE_FIELDS = ['jScores', 'superior'];
const eachScore = (athletes, fn) => (athletes || []).forEach(a => Object.entries(a.scores || {}).forEach(([st, codes]) => Object.entries(codes || {}).forEach(([code, s]) => {
    if (s && typeof s === 'object') fn(s, `${a.id}|${st}|${code}`);
})));

/** { athletes: a copy that is safe to publish, marks: { 'athlete|stage|apparatus': private half } } */
export function splitMarks(athletes) {
    const out = JSON.parse(JSON.stringify(athletes || [])), marks = {};
    eachScore(out, (s, key) => {
        // Some older scores hold a Superior mark and no others: that one is kept as well.
        if (s.jScores?.length || (s.superior ?? null) !== null) {
            marks[key] = { ...Object.fromEntries(PRIVATE_FIELDS.map(f => [f, s[f] ?? null])), final: s.averageScore ?? null, ts: s.timestamp ?? null };
            if (s.jScores?.length) s.panelSize = s.jScores.length;
            // The older site did not save the main points of a 3-judge score.
            if (typeof s.baseScore !== 'number' && s.jScores?.length === 3) s.baseScore = round3(s.jScores.reduce((t, v) => t + Number(v), 0) / 3);
        }
        PRIVATE_FIELDS.forEach(f => delete s[f]);
    });
    return { athletes: out, marks };
}

/** One new score on an athlete, with the rest of the entry as it is stored. Returns the entry to publish and the private half. */
export function withScore(athlete, stage, code, score) {
    const { athletes: [half], marks } = splitMarks([{ id: athlete.id, scores: { [stage]: { [code]: score } } }]);
    const next = { ...athlete };
    next.scores = { ...(next.scores || {}), [stage]: { ...(next.scores?.[stage] || {}) } };
    if (score === null) delete next.scores[stage][code]; else next.scores[stage][code] = half.scores[stage][code];
    return { athlete: next, marks };
}
/**
 * What a scorer or a Superior Judge writes beside one score, so the database can check that nothing else
 * changed: the athlete's place in the list, and which score. The organiser's own changes don't need it.
 */
export const editOf = (by, at, i, athlete, group, stage, app, more = {}) => ({ by, at, i, key: `${athlete.id}|${stage}|${app}`, group, stage, app, ...more });

/**
 * Runs a score's transaction again when the database refuses it. If another score was saved between the read
 * and the save, the rules compare with the new list and refuse, and the database's own client gives up on that.
 */
export async function retrying(run, tries = 5) {
    for (let n = 1; ; n++) {
        try { return await run(); } catch (e) {
            if (n >= tries || e?.code !== 'permission-denied') throw e;
            await new Promise(r => setTimeout(r, 100 * n + Math.random() * 200)); // not at the same moment as the other one again
        }
    }
}

/** Is this private half already stored as it is? */
export const sameMarks = (a, b) => !!b && [...PRIVATE_FIELDS, 'final', 'ts'].every(f => same(a[f], b[f]));

/** Puts the private halves back, in place. A half that belongs to an earlier version of the score is ignored. */
export function joinMarks(athletes, marks) {
    eachScore(athletes, (s, key) => {
        const m = marks?.[key];
        if (m && m.final === (s.averageScore ?? null) && m.ts === (s.timestamp ?? null)) PRIVATE_FIELDS.forEach(f => { if (m[f] !== null && m[f] !== undefined) s[f] = m[f]; });
    });
    return athletes;
}

// ---------------------------------------------------------------------
// Saving safely beside other scorers
// ---------------------------------------------------------------------
const same = (x, y) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);
/**
 * Three-way merge of the athlete list. `base` is what this device last received, `local` what it
 * wants to save and `server` what is stored now. Only what this device changed is applied, so a
 * score confirmed by another panel in between is kept.
 */
export function mergeAthletes(base, local, server) {
    const key = (a) => String(a.id), byId = (l) => new Map((l || []).map(a => [key(a), a]));
    const B = byId(base), L = byId(local), out = [];
    (server || []).forEach(s => {
        const l = L.get(key(s)), b = B.get(key(s));
        if (!l) { if (!b) out.push(s); return; }      // added elsewhere: keep. Deleted here: drop.
        const m = { ...s };
        Object.keys({ ...b, ...l }).forEach(k => { if (k !== 'scores' && !same(l[k], b?.[k])) { if (l[k] === undefined) delete m[k]; else m[k] = l[k]; } });
        const scores = { ...(s.scores || {}) };
        Object.keys({ ...b?.scores, ...l.scores }).forEach(st => {
            const ls = l.scores?.[st], bs = b?.scores?.[st];
            if (same(ls, bs)) return;
            const merged = { ...(scores[st] || {}) };
            Object.keys({ ...bs, ...ls }).forEach(c => { if (!same(ls?.[c], bs?.[c])) { if (ls?.[c] === undefined) delete merged[c]; else merged[c] = ls[c]; } });
            scores[st] = merged;
        });
        m.scores = scores;
        out.push(m);
    });
    const onServer = byId(server);
    (local || []).forEach(l => { if (!onServer.has(key(l)) && !B.has(key(l))) out.push(l); });
    return out;
}
