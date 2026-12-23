// Unit tests for judge-stats.js.  Run from tests/:  npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../judge-stats.js';

const m = (total, at = 0, o = {}) => ({ counts: { a: 4, b: 6, c: 1 }, ticks: [], execution: 0, originality: false, difficulty: 380, combination: 0, total, at, ...o });
const seats = { J1: 'a', J2: 'b', J3: 'c', J4: 'd', J5: 'e' };
const names = { J1: 'A', J2: 'B', J3: 'C', J4: 'D', J5: 'E' }, clubs = { J1: 'X', J2: 'Red', J3: '', J4: 'No club', J5: 'Y' };
const routine = (i, totals, o = {}) => ({ compId: 'c1', compName: 'Cup', date: '2026-12-30', stage: 'comp1', app: 'P', category: 'U-14 / Boys', gender: 'Boys', agegroup: 'U-14', athleteId: String(i), name: `Ath ${i}`, team: 'T' + i, club: i % 2 ? 'Red' : 'Blue', district: 'D', state: 'S', size: totals.length, seats: Object.fromEntries(Object.entries(seats).slice(0, totals.length)), names, clubs, off: 0, timeAt: 1000, finals: 0, marks: Object.fromEntries(totals.map((t, n) => [Object.values(seats)[n], m(t, 21000 + i * 1000)])), changes: [], ...o });
const fig = (r, uid, id) => S.report(r).judges.find(j => j.uid === uid).figures.find(f => f.id === id);

test("a judge is compared with the others only, leaving out their own mark", () => {
    const e = S.entriesOf([routine(1, [800, 800, 800, 800, 700])]);
    assert.equal(e.find(x => x.uid === 'e').gap, -100); assert.equal(e.find(x => x.uid === 'a').gap, 25);
});
test('strict with everyone shows no club gap; strict with one club does', () => {
    const even = Array.from({ length: 12 }, (_, i) => routine(i, [800, 800, 800, 800, 700]));
    const one = Array.from({ length: 12 }, (_, i) => routine(i, [800, 800, 800, 800, i % 2 ? 750 : 800]));
    const by = (r) => S.gapsBy(S.entriesOf(r).filter(e => e.uid === 'e'), e => e.r.club).find(g => g.key === 'Red');
    assert.equal(by(even).diff, 0); assert.equal(by(even).review, false);
    assert.equal(by(one).diff, -50); assert.equal(by(one).review, true);
});
test('below 5 marks: no figure and no highlight; contenders and order need 10', () => {
    const r = Array.from({ length: 4 }, (_, i) => routine(i, [800, 800, 800, 800, 300]));
    assert.equal(fig(r, 'e', 'usual').enough, false); assert.equal(fig(r, 'e', 'usual').review, false);
    const eight = Array.from({ length: 8 }, (_, i) => routine(i, [800 + i, 800 + i, 800 + i, 800 + i, 700 + i]));
    assert.equal(fig(eight, 'e', 'usual').enough, true); assert.equal(fig(eight, 'e', 'order').enough, false); assert.equal(fig(eight, 'e', 'top').enough, false);
});
test('own club is plain information, never highlighted', () => {
    const r = Array.from({ length: 12 }, (_, i) => routine(i, [800, i % 2 ? 950 : 800, 800, 800, 800]));
    const f = fig(r, 'b', 'own'); assert.equal(f.value, 150); assert.equal(f.review, false); assert.equal(f.n, 6);
});
test('without a judge: remaining execution judges are averaged, the Superior of 5 changes nothing', () => {
    const r = routine(1, [900, 700, 800, 810, 830]);
    assert.equal(S.averageWithout(r, 'b'), (800 + 810 + 830) / 3); assert.equal(S.averageWithout(r, 'a'), 805);
    assert.equal(S.averageWithout(routine(1, [900, 700, 800, 810]), 'a'), 770);
});
test('results that would change counts medals gained and lost', () => {
    const r = [900, 880, 860, 850].map((t, i) => routine(i, [t, t, t, t, t]));
    assert.equal(S.changedResults(r, 'e').length, 0);
    // The last judge lifts athlete 3 past athlete 2 for the third place.
    const t = [routine(0, [900, 900, 900, 900, 900]), routine(1, [880, 880, 880, 880, 880]), routine(2, [855, 855, 855, 855, 855]), routine(3, [850, 840, 850, 870, 870])];
    assert.deepEqual(S.changedResults(t, 'e').map(x => x.r.athleteId).sort(), ['2', '3']);
    assert.deepEqual(S.changedResults(t, 'b'), []);
});
test('dropped marks are counted only where they can be dropped', () => {
    const r = Array.from({ length: 6 }, (_, i) => routine(i, [100, 700, 800, 810, 830]));
    assert.equal(fig(r, 'a', 'low').n, 0); assert.equal(fig(r, 'b', 'low').value, 1); assert.equal(fig(r, 'e', 'high').value, 1);
    assert.equal(fig(Array.from({ length: 6 }, (_, i) => routine(i, [800, 810, 820])), 'a', 'low').n, 0);
});
test('time to submit, repeats, changes and pairs', () => {
    const ch = { id: 'x', judgeUid: 'e', kind: 'request', status: 'approved', old: m(700), mark: m(750), at: 1, decidedAt: 2 };
    const r = Array.from({ length: 12 }, (_, i) => routine(i, [800 + i, 800 + i, 700 + i * 9, 790 - i, 750], i ? {} : { changes: [ch] }));
    assert.equal(fig(r, 'e', 'twice').value, 1); assert.equal(fig(r, 'e', 'speed').value, 25.5);
    assert.equal(fig(r, 'e', 'asked').value, 1); assert.equal(fig(r, 'e', 'flag_changed').value, 1);
    assert.deepEqual(S.changesByClub(S.entriesOf(r).filter(e => e.uid === 'e')).map(x => [x.key, x.sum]), [['Blue', 50]]);
    const p = S.pairs(r); assert.equal(p.list[0].apart, 0); assert.equal(p.list[0].review, true);
});
test('wording stays neutral', () => { assert.doesNotMatch(JSON.stringify(S.DEFINITIONS), /bias|cheat/i); });
