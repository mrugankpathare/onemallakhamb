// Unit tests for judging.js (pure rules).  Run from tests/:  npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as J from '../judging.js';

const C1 = J.REQUIRED.comp1, C2 = J.REQUIRED.comp2;
const cnt = (a, b, c) => ({ a, b, c });

test('difficulty: every row of the fill-in table', () => {
    [[4, 6, 1, 380, 320], [4, 5, 2, 380, 340], [3, 7, 1, 380, 320], [3, 6, 2, 380, 380], [3, 5, 3, 380, 380], [3, 5, 2, 360, 340], [9, 0, 0, 80, 20]]
        .forEach(([a, b, c, one, two]) => {
            assert.equal(J.difficulty(cnt(a, b, c), C1).points, one, `${a}/${b}/${c} comp 1`);
            assert.equal(J.difficulty(cnt(a, b, c), C2).points, two, `${a}/${b}/${c} comp 2`);
        });
});
test('difficulty never passes 3.80 and lower elements never fill higher places', () => {
    for (let a = 0; a < 12; a++) for (let b = 0; b < 12; b++) for (let c = 0; c < 12; c++) assert.ok(J.difficulty(cnt(a, b, c), C1).points <= 380);
    assert.equal(J.difficulty(cnt(0, 20, 0), C1).points, 320); // Bs fill A places, never the C place
});
test('fill order is reported: C into B, B into A, C into A', () => {
    const r = J.difficulty(cnt(3, 5, 3), C1);
    assert.deepEqual([r.from.b.c, r.from.a.b, r.from.a.c, r.spare.c], [1, 0, 1, 0]);
});
test('each checklist totals 1.60, ids are unique, Mount B first and Dismount C second last', () => {
    const ids = Object.values(J.COMBINATION).flat().map(i => i.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const c of 'PHR') {
        const l = J.COMBINATION[c];
        assert.equal(J.combination(c, l.map(i => i.id)), 160);
        assert.equal(l[0].label, 'Mount B'); assert.equal(l.at(-2).label, 'Dismount C');
    }
});
test('execution snaps to 0.05 inside 0 to 4.40', () => {
    assert.deepEqual([J.snapExecution(302), J.snapExecution(303), J.snapExecution(999), J.snapExecution(-5), J.snapExecution(NaN)], [300, 305, 440, 0, 0]);
});
test('a full mark is 10.00', () => {
    const m = J.buildMark({ counts: cnt(4, 6, 1), ticks: J.COMBINATION.P.map(i => i.id), execution: 440, originality: true }, C1, 'P');
    assert.equal(m.total, 1000);
});

test('calculation table', () => {
    const rows = [
        [[830, 750, 790, 830, 840], 8.10, 20, false, 820],
        [[940, 890, 910, 900, 950], 9.05, 35, true, 922.5],
        [[840, 830, 810, 820, 690], 8.15, 25, true, 827.5],
        [[840, 800, 820, 750], 8.10, 30, true, 825],
        [[840, 800, 820], 8.20, null, false, null],
    ];
    rows.forEach(([m, score, gap, over, base]) => {
        const f = J.finalScore(m);
        assert.deepEqual([f.score, f.gap, f.over, f.base], [score, gap, over, base], String(m));
    });
});
test('tolerance: every boundary, and 8.995 belongs to the lower row', () => {
    [[1000, 10], [900, 10], [899.5, 20], [899, 20], [800, 20], [799.5, 30], [700, 30], [699.5, 40], [600, 40], [599.5, 50], [500, 50], [499.5, 100], [0, 100]]
        .forEach(([avg, lim]) => assert.equal(J.toleranceLimit(avg), lim, String(avg)));
    for (const [avg, lim] of [[900, 10], [800, 20], [700, 30], [600, 40], [500, 50], [400, 100]]) {
        assert.equal(J.panelResult([avg + lim, avg, avg, avg, avg]).over, false, `${avg}: equal to the limit is fine`);
        assert.equal(J.panelResult([avg + lim + 1, avg, avg, avg, avg]).over, true, `${avg}: above the limit`);
    }
});
test('deductions, floor at 0 and time rule', () => {
    assert.deepEqual([90, 92, 93, 96, 0].map(J.timeDeduction), [0, 0, 10, 20, 0]);
    assert.equal(J.finalScore([840, 830, 810, 820, 690], 93, 5).score, 8.0);
    assert.equal(J.finalScore([10, 10, 10, 10, 10], 200).score, 0);
});
test('equal scores are separated by the Base Score, less the same deductions', () => {
    const x = J.finalScore([830, 750, 790, 830, 840], 93), y = J.finalScore([800, 750, 790, 830, 840], 93);
    assert.equal(x.score, y.score); assert.ok(x.tieBreak > y.tieBreak);
    assert.equal(x.tieBreak, 8.1);
});
test('seat mapping: J1 is stored as superior, J2 to J5 as the four execution judges, and reads back', () => {
    const s = J.toSiteScore([830, 750, 790, 830, 840], 92, 10);
    assert.deepEqual(s.jScores, [7.5, 7.9, 8.3, 8.4, 8.3]); assert.equal(s.superior, 8.3);
    assert.deepEqual([s.averageScore, s.deductions, s.timeDeduction, s.baseScore], [8, 0.1, 0, 8.1]);
    for (const m of [[830, 750, 790, 830, 840], [840, 800, 820, 750], [840, 800, 820]]) assert.deepEqual(J.seatMarks(J.toSiteScore(m, 80)), m);
    assert.equal(J.toleranceOf({ averageScore: 8 }), null);
});

// ---- Flags ----
const seats = { J1: 'u1', J2: 'u2', J3: 'u3', J4: 'u4', J5: 'u5' };
const all = J.COMBINATION.P.map(i => i.id);
const mk = (over = {}) => J.buildMark({ counts: cnt(4, 6, 1), ticks: all, execution: 300, originality: false, ...over }, C1, 'P');
const panel = (...o) => Object.fromEntries(o.map((x, i) => [`u${i + 1}`, mk(x)]));
const types = (f) => f.map(x => x.type);

test('identical marks raise no flags; a panel still waiting raises none', () => {
    assert.deepEqual(J.computeFlags(seats, panel({}, {}, {}, {}, {})), []);
    assert.deepEqual(J.computeFlags(seats, panel({}, {}, {})), []);
});
test('equal points with different counts are flagged from the raw counts', () => {
    const m = panel({}, { counts: cnt(3, 7, 1) }, {}, {}, {});
    assert.equal(m.u1.total, m.u2.total);
    const f = J.computeFlags(seats, m);
    assert.deepEqual(types(f), ['counts']); assert.equal(f[0].level, 'quiet');
    assert.equal(J.computeFlags(seats, panel({}, { counts: cnt(4, 8, 1) }, {}, {}, {}))[0].level, 'strong');
});
test('equal combination points with different ticks are flagged and named', () => {
    const m = panel({}, {}, {}, { ticks: all.filter(i => i !== 'p_vertical') }, { ticks: all.filter(i => !['p_full', 'p_elements'].includes(i)) });
    assert.equal(m.u4.combination, m.u5.combination);
    const f = J.computeFlags(seats, m).find(x => x.type === 'combination');
    assert.match(f.text, /Vertical hold/); assert.match(f.text, /Full pole used/); assert.match(f.text, /16\+ elements/);
});
test('6.90 against 8.40, 8.30, 8.10, 8.20 is far below the panel, and only that judge', () => {
    const m = Object.fromEntries([840, 830, 810, 820, 690].map((t, i) => [`u${i + 1}`, { ...mk(), total: t }]));
    const f = J.computeFlags(seats, m);
    assert.deepEqual(f.filter(x => x.type === 'far').map(x => [x.judgeUid, x.title]), [['u5', 'J5 is far below the panel']]);
    assert.ok(types(f).includes('tolerance'));
});
test('changes are flagged, the newest approved one counts, and the original flags stay', () => {
    const m = panel({}, {}, { counts: cnt(4, 5, 1) }, {}, {});
    const ch = [{ id: 'x', judgeUid: 'u3', kind: 'request', status: 'approved', at: 1, decidedAt: 2, old: m.u3, mark: mk(), reason: 'Missed a B' }];
    assert.equal(J.effectiveMark({ ...m.u3, judgeUid: 'u3' }, ch).counts.b, 6);
    assert.deepEqual(types(J.computeFlags(seats, m, ch)), ['counts', 'changed']);
    const own = [{ id: 'y', judgeUid: 'u1', kind: 'superior', status: 'approved', afterSeen: true, old: m.u1, mark: mk({ execution: 200 }), reason: '' }];
    assert.match(J.computeFlags(seats, m, own).at(-1).text, /after seeing/);
});

// ---- Merge ----
test('merge keeps a score another panel confirmed while this device was saving', () => {
    const a = (id, scores, name = 'N') => ({ id, name, scores: { comp1: scores } });
    const base = [a(1, {}), a(2, {}), a(3, {})];
    const server = [a(1, { P: 9 }), a(2, {}), a(3, {}), a('new', {})];
    const local = [a(1, {}, 'Fixed'), a(2, { P: 8 }), a('mine', {})];
    const out = J.mergeAthletes(base, local, server);
    assert.deepEqual(out.map(x => x.id), [1, 2, 'new', 'mine']);
    assert.equal(out[0].scores.comp1.P, 9); assert.equal(out[0].name, 'Fixed'); assert.equal(out[1].scores.comp1.P, 8);
});

// ---- Public and private halves ----
test('the public half has no judge marks, and joining puts them back', () => {
    const s = { ...J.toSiteScore([900, 800, 820, 780, 810], 96, 10), timestamp: 5 }, list = [{ id: 1, scores: { comp1: { P: s, R: 8.5 } } }];
    const { athletes, marks } = J.splitMarks(list), pub = athletes[0].scores.comp1.P;
    assert.deepEqual(Object.keys(pub).sort(), ['averageScore', 'baseScore', 'deductions', 'panelSize', 'tieBreakerScore', 'time', 'timeDeduction', 'timestamp']); assert.equal(pub.averageScore, 7.75); assert.equal(athletes[0].scores.comp1.R, 8.5);
    assert.deepEqual(list[0].scores.comp1.P, s, 'the original is untouched');
    assert.equal(J.sameMarks(marks['1|comp1|P'], J.splitMarks(list).marks['1|comp1|P']), true);
    assert.deepEqual(J.seatMarks(J.joinMarks(JSON.parse(JSON.stringify(athletes)), marks)[0].scores.comp1.P), [900, 800, 820, 780, 810]);
    pub.averageScore = 9; assert.equal(J.joinMarks(athletes, marks)[0].scores.comp1.P.jScores, undefined, 'marks of an earlier score are not shown');
    assert.deepEqual(J.splitMarks(athletes).marks, {}, 'a score whose marks are not loaded never overwrites them');
});
test('Best Player finals need 1 A, 6 B and 2 C, like Comp 2 and Comp 3', () => {
    assert.deepEqual(J.requiredFor('comp2'), { a: 1, b: 6, c: 2 }); assert.deepEqual(J.requiredFor('comp3'), { a: 1, b: 6, c: 2 }); assert.deepEqual(J.requiredFor('comp1'), { a: 4, b: 6, c: 1 });
});

// ---- Panels ----
test('replacing a judge keeps everyone who has already marked', () => {
    const now = { ...seats, J3: 'new' };
    assert.deepEqual(J.replaceSeats(seats, [], now), now);
    assert.deepEqual(J.replaceSeats(seats, ['u1', 'u2'], now), now);
    assert.equal(J.replaceSeats(seats, ['u3'], now), null);
    assert.equal(J.replaceSeats(seats, [], seats), null);
    const four = { J1: 'u1', J2: 'u2', J3: 'u3', J4: 'u4' };
    assert.deepEqual(J.replaceSeats(seats, ['u1', 'u2', 'u3', 'u4'], four), four);
    assert.equal(J.replaceSeats(seats, ['u1', 'u2', 'u3', 'u4', 'u5'], four), null);
    assert.deepEqual(J.replaceSeats(seats, ['u5'], four), { J1: 'u1', J2: 'u2', J3: 'u3', J4: 'u5' });
});
test('a declared copy is recognised, a real second score is not', () => {
    const s = { ...J.toSiteScore([800, 800, 800, 800, 800], 80), timestamp: 5 };
    assert.equal(J.isCopiedScore({ scores: { comp1: { P: s }, comp2: { P: { ...s } } } }, 'comp2', 'P'), true);
    assert.equal(J.isCopiedScore({ scores: { comp1: { P: s }, comp2: { P: { ...s, timestamp: 6 } } } }, 'comp2', 'P'), false);
});

// ---------- Old Code of Points (School Games) ----------
const O = J.rulesOf('old');
test('old code: 3.40 + 1.60 + 5.00, no originality, no list for hanging', () => {
    assert.deepEqual([O.MAX.difficulty, O.MAX.combination, O.MAX.execution, O.MAX.originality], [340, 160, 500, 0]);
    assert.deepEqual(Object.keys(O.COMBINATION), ['P', 'R']);
    assert.deepEqual([O.COMBINATION.P.length, O.COMBINATION.R.length], [9, 8]);
    for (const app of ['P', 'R']) {
        const ticks = O.COMBINATION[app].map(i => i.id);
        assert.equal(J.combination(app, ticks, 'old'), 160);
        assert.deepEqual(O.COMBINATION[app].map(i => i.no), ticks.map((_, n) => n + 1));
        for (const stage of ['comp1', 'comp2', 'comp3']) {
            const required = J.requiredFor(stage, 'old');
            assert.ok(J.requiredIsFull(required, 'old')); assert.ok(!J.requiredIsFull(required));
            const m = J.buildMark({ counts: required, ticks, execution: 500, originality: true }, required, app, 'old');
            assert.deepEqual([m.difficulty, m.total, m.originality], [340, 1000, false]);
        }
    }
});
test('old code: ids are its own, and a missing code is the new one', () => {
    const ids = [J.COMBINATION, O.COMBINATION].flatMap(c => Object.values(c).flat()).map(i => i.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(J.itemLabel('op_press'), 'Press element');
    assert.equal(J.combination('P', ['op_press']), 0); assert.equal(J.combination('P', ['p_vertical'], 'old'), 0);
    assert.deepEqual([J.snapExecution(999, 'old'), J.snapExecution(999)], [500, 440]);
    assert.deepEqual(J.requiredFor('comp1', undefined), J.REQUIRED.comp1);
});
