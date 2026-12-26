// Unit tests: player IDs, player statistics and the clean-up of old public data.  npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// The modules import Firebase from a CDN; swap those imports for stubs so Node can load them.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'om-'));
fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
for (const f of ['accounts', 'names', 'player-ids', 'club-roster', 'player-stats', 'player-stats-page', 'cleanup', 'judging', 'hub', 'display', 'set-timer', 'results-pdf', 'team-stats', 'team-stats-page', 'clubs']) {
    const src = fs.readFileSync(new URL(`../${f}.js`, import.meta.url), 'utf8')
        .replace(/import \{([^}]*)\} from "https:\/\/[^"]+";/gs, (_, n) => `const ${n.split(',').map(x => x.trim()).filter(Boolean).map(x => `${x}=()=>{}`).join(',')};`);
    fs.writeFileSync(path.join(dir, `${f}.js`), src);
}
globalThis.window = globalThis; globalThis.addEventListener ??= () => { };
globalThis.document ??= { addEventListener() { }, getElementById: () => null, querySelector: () => null };
const load = (f) => import(path.join(dir, `${f}.js`));
const [A, Ids, S, Page, Clean, Roster] = await Promise.all(['accounts', 'player-ids', 'player-stats', 'player-stats-page', 'cleanup', 'club-roster'].map(load));

// ---------- IDs ----------
const club = { uid: 'c1', name: 'Samarth Vyayam Shala', state: 'Maharashtra', district: 'Pune' };
let n = 0;
const plan = (roster, have = []) => Ids.planIds(roster, have, club, () => `OM-MA-PUN-AAAA${++n + 10}`, () => `p_${++n}`);

test('every athlete with a full name and date of birth gets an ID', () => {
    const r = plan([{ name: 'Rohan Patil', dob: '2013-05-04' }, { name: 'Mina', dob: '2013-01-01' }, { name: 'Om Rao' }]);
    assert.equal(r.create.length, 1); assert.equal(r.waiting, 2);
    assert.equal(r.roster[0].pid, r.create[0].data.pid);
    assert.deepEqual([r.create[0].data.first, r.create[0].data.last], ['rohan', 'patil']);
    assert.equal(JSON.stringify(r.roster).includes('OM-'), false, 'the ID itself must not be in the roster');
});
test('running it again changes nothing, and a re-added athlete gets the same ID', () => {
    const r = plan([{ name: 'Rohan Patil', dob: '2013-05-04' }]);
    const have = r.create.map(c => ({ omId: c.omId, claimedBy: null, ...c.data }));
    const again = plan(r.roster, have);
    assert.deepEqual([again.create.length, again.update.length, again.rosterChanged], [0, 0, false]);
    const back = plan([{ name: 'Rohan Patil', dob: '2013-05-04' }], have);
    assert.equal(back.create.length, 0); assert.equal(back.roster[0].pid, r.roster[0].pid);
});
test('a corrected name updates an unclaimed ID but never a claimed one', () => {
    const r = plan([{ name: 'Rohan Patl', dob: '2013-05-04' }]), have = (claimedBy) => r.create.map(c => ({ omId: c.omId, claimedBy, ...c.data }));
    const fixed = [{ ...r.roster[0], name: 'Rohan Patil' }];
    assert.equal(plan(fixed, have(null)).update[0].data.last, 'patil');
    assert.equal(plan(fixed, have('u1')).update.length, 0);
});
test('two athletes with one name in a club are marked, so results are not matched by name', () => {
    const r = plan([{ name: 'Rohan Patil', dob: '2013-05-04' }, { name: 'Rohan Patil', dob: '2011-05-04' }]);
    assert.ok(r.create.every(c => c.data.sharedName)); assert.notEqual(r.roster[0].pid, r.roster[1].pid);
});
test("a player's own ID goes on the roster once, and a player who moved away gets no second ID", () => {
    const d = { pid: 'p_own', name: 'Rohan Suresh Patil', dob: '2013-05-04', gender: 'Boys' }, had = [{ name: 'Om Rao', dob: '2013-05-04', pid: 'p_1' }, { name: 'Rohan Patil', dob: '2013-05-04', pid: 'p_2' }];
    const r = Ids.withPlayer(had, d, 'r@example.com'); assert.equal(r.length, 2); assert.deepEqual([r[1].name, r[1].pid, r[1].email], ['Rohan Patil', 'p_own', 'r@example.com']); assert.equal(Ids.withPlayer(r, d).length, 2);
    assert.equal(Ids.withPlayer(had, { ...d, dob: '2012-05-04' }).length, 3);
    assert.equal(plan([{ name: 'Rohan Patil', dob: '2013-05-04', pid: 'p_gone' }]).create.length, 0);
});
test('typed IDs are read however they are written', () => {
    assert.equal(Ids.cleanId(' om mh pun x7k9qp '), 'OM-MH-PUN-X7K9QP'); assert.equal(Ids.cleanId('hello'), '');
});

// ---------- Linking ----------
const ath = (id, name, team, o = {}) => ({ id, name, team, gender: 'Boys', agegroup: 'U-14', apparatus: 'Pole', scores: { comp1: { P: { averageScore: o.s ?? 8, tieBreakerScore: 8, time: o.t ?? 80, timeDeduction: o.lt ?? 0, deductions: 0 } } }, ...o.x });
const comp = (id, list, date = '2026-04-26') => ({ id, name: `Cup ${id}`, published: true, startDate: date, endDate: date, allAthletes: list, competitionState: {}, competitionSettings: { type: 'invitational', groups: [] } });
let claimed = [];
A.initAccounts({ getClaimedIds: () => claimed, getUser: () => null, getProfile: () => null, getCompetitions: () => [] });
const linked = (comps) => A.playerRecord(comps, A.accountKeys({ uid: 'u1', email: 'x@example.com' }, { name: 'Rohan Suresh Patil', omId: 'OM-A' })).entries.map(e => `${e.comp.id}:${e.athlete.id}:${e.how}`);

test('a claimed ID links by its mark, and older results by name and the same club', () => {
    claimed = [{ pid: 'p_1', name: 'Rohan Patil', team: 'SAMARTH VYAYAM SHALA', gender: 'Boys', sharedName: false }];
    assert.deepEqual(linked([comp('a', [ath(1, 'R Patil', 'OTHER', { x: { pid: 'p_1' } })]), comp('b', [ath(2, 'Rohan Patil', 'SAMARTH VYAYAM SHALA - B')])]).sort(), ['a:1:player-id', 'b:2:club']);
});
test('another club, another person, someone else’s result and an unclear match are left alone', () => {
    const T = 'SAMARTH VYAYAM SHALA';
    assert.deepEqual(linked([comp('a', [ath(1, 'Rohan Patil', 'SHIVAJI AKHADA')])]), []);
    assert.deepEqual(linked([comp('a', [ath(1, 'Rohan Jadhav', T)])]), []);
    assert.deepEqual(linked([comp('a', [ath(1, 'Rohan Patil', T, { x: { uid: 'someone' } })])]), []);
    assert.deepEqual(linked([comp('a', [ath(1, 'Rohan Patil', T, { x: { pid: 'p_9' } })])]), []);
    assert.deepEqual(linked([comp('a', [ath(1, 'Rohan Patil', T), ath(2, 'Rohan Patil', T)])]), []);
    claimed = [{ ...claimed[0], sharedName: true }];
    assert.deepEqual(linked([comp('a', [ath(1, 'Rohan Patil', T)])]), []);
});

// ---------- Statistics ----------
const field = (scores, me, mine = {}) => scores.map((s, i) => ath(i + 1, `Kid ${i + 1}`, 'X', { s, ...(i === me ? mine : {}) }));
const easy = comp('easy', field([8, 7.5, 7, 6.5, 6], 0, { t: 95, lt: 0.2 })), hard = comp('hard', field([9, 8.9, 8.8, 8.7, 8], 4), '2026-05-01');
const rec = { entries: [{ comp: easy, athlete: easy.allAthletes[0] }, { comp: hard, athlete: hard.allAthletes[4] }] };

test('the same 8.00 is first in one competition and last in another', () => {
    const [h, e] = S.performances(rec);
    assert.deepEqual([e.rank, e.n, e.avg, e.beat], [1, 5, 7, 1]); assert.deepEqual([h.rank, h.n, h.beat], [5, 5, 0]);
    assert.ok(Math.abs(h.diff + 0.68) < 1e-9);
    const x = S.elsewhere([easy, hard], h);
    assert.equal(x.find(o => o.compId === 'easy').place, 1); assert.equal(x.find(o => o.compId === 'hard').place, 5);
});
test('summary: average time and sets over the limit; a player sees the time penalty, never the judges\' parts', () => {
    const s = S.summary(S.performances(rec));
    assert.deepEqual([s.comps, s.time, s.over, s.best.rank], [2, 87.5, 1, 1]);
    const html = Page.renderStatsHtml(rec, [easy, hard], {}); assert.match(html, /1:35/); assert.match(html, /penalty 0\.20/); assert.equal(/difficulty|combination|execution|originality|baseScore|Main/i.test(html + JSON.stringify(S.performances(rec))), false);
});
test('age classes and the categories a player can enter', () => {
    assert.equal(S.ageClass('OPEN Under 14'), 'U14'); assert.equal(S.ageClass('U-14'), 'U14'); assert.equal(S.ageClass('Above 18'), 'A18');
    const g = (prefix, limit, gender = 'Boys', custom = '') => ({ prefix, limit, gender, custom, p: true });
    assert.equal(S.fits(g('U', 14), '2013-05-04', 'Boys', 2026), 'yes'); assert.equal(S.fits(g('U', 12), '2013-05-04', 'Boys', 2026), 'no');
    assert.equal(S.fits(g('U', 14, 'Girls'), '2013-05-04', 'Boys', 2026), 'no'); assert.equal(S.fits(g('OPEN', '', 'Boys', 'Masters'), '1990-05-04', 'Men', 2026), 'ask');
    const next = { ...comp('n', []), competitionSettings: { type: 'federation', registrationConfig: { enabled: true }, groups: [g('U', 14), g('U', 18), g('U', 12)] } };
    const o = S.openTo([next, { ...next, id: 'd', isArchived: true }], { dob: '2013-05-04', gender: 'Boys' }, () => 'upcoming');
    assert.equal(o.length, 1); assert.equal(o[0].groups.length, 1); assert.match(o[0].groups[0].label, /14/);
});
test('names from the database cannot add HTML to the statistics', () => {
    const c = comp('z', field([8, 7, 6, 5], 0)); c.name = '<img src=x>';
    assert.equal(Page.renderStatsHtml({ entries: [{ comp: c, athlete: c.allAthletes[0] }] }, [c], {}).includes('<img'), false);
});

// ---------- Clean-up ----------
test('clean-up moves marks and dates, keeps every score and place, and never loses a mark', () => {
    const c = comp('m', field([8, 7.5, 7, 6.5], 0));
    c.allAthletes.forEach((a, i) => { a.dob = i < 2 ? '2013-01-01' : undefined; Object.assign(a.scores.comp1.P, { jScores: [8, 7, 8], superior: null, timestamp: 1 }); });
    const before = JSON.stringify(c), p = Clean.planClean(c, { marks: true, dobs: true });
    assert.equal(JSON.stringify(c), before, 'planning changes nothing');
    assert.deepEqual([p.nMarks, p.nDobs], [4, 2]);
    assert.equal(/jScores|superior|dob/.test(JSON.stringify(p.athletes)), false);
    assert.deepEqual(p.marks['1|comp1|P'].jScores, [8, 7, 8]); assert.equal(p.dobs[1], '2013-01-01');
    const again = Clean.planClean({ ...c, allAthletes: p.athletes }, { marks: true, dobs: true }, p);
    assert.deepEqual([again.nMarks, again.nDobs], [0, 0]); assert.equal(Object.keys(again.marks).length, 4);
});
test('a Superior mark without other marks is kept, and an empty list of marks is not a mark', () => {
    const c = comp('m', field([8, 7.5], 0)); Object.assign(c.allAthletes[0].scores.comp1.P, { jScores: [], superior: 7.9 }); Object.assign(c.allAthletes[1].scores.comp1.P, { jScores: [], superior: null });
    const p = Clean.planClean(c); assert.equal(p.nMarks, 1); assert.equal(p.marks['1|comp1|P'].superior, 7.9); assert.equal(JSON.stringify(p.athletes).includes('superior'), false);
});

// ---------- A club's roster in two parts ----------
test('the public part of a roster has no date of birth or email, and the two parts give the roster back', () => {
    const roster = [{ name: 'Rohan Patil', dob: '2013-05-04', gender: 'Boys', email: 'r@example.com', pid: 'p_1', addedAt: 1, note: 'left-handed' }, { name: 'Rohan Patil', dob: '2014-01-01', gender: 'Boys' }, { name: 'Om Rao', gender: 'Boys' }];
    const { athletes, people } = Roster.split(roster);
    assert.equal(/2013|2014|example|left-handed/.test(JSON.stringify(athletes)), false); assert.equal(new Set(athletes.map(a => a.k)).size, 3); assert.equal(athletes[0].mail, true);
    const back = Roster.join({ athletes }, people); assert.deepEqual(back.map(({ k, ...r }) => r), roster.map(r => ({ dob: '', email: '', ...r })));
    const again = Roster.split(back); assert.deepEqual(again.athletes, athletes); assert.deepEqual(again.people, people); // saving twice changes nothing
    assert.equal(Roster.join({ athletes })[0].dob, ''); assert.equal(Roster.join({ roster })[0].dob, '2013-05-04');
});

// ---------- Results PDF ----------
const Pdf = await load('results-pdf'), N = await load('names');
test('results PDF: every category, same places as the site, private details left out', () => {
    const r = (n, marks = [n, n, n, n, n]) => ({ averageScore: n, baseScore: 9.876, tieBreakerScore: n, jScores: marks.slice(1).concat(marks[0]), superior: marks[0], time: 88, timeDeduction: 0, deductions: 0 });
    const kid = (id, name, team, score, more = {}) => ({ id, name, team, agegroup: 'U-14', gender: 'Boys', dob: '2012-02-03', email: 'x@example.com', scores: { comp1: score ? { P: r(score) } : {} }, comp1_totalScore: score, ...more });
    const G = 'U-14 / Boys', comp = { id: 'x', name: 'Cup', competitionSettings: { type: 'federation', runComp2: true, runComp3: true, teamCount: 1, overallChampionship: true }, competitionState: { [G]: { phase: 'finals_scoring', qualifiers: { comp2_all_round: [1], comp3_pole: [1] } }, [`${G} (Comp 2)`]: { comp2_locked: true }, [`${G} (Comp 3)`]: {} },
        allAthletes: [kid(2, 'B', 'SHALA B', 8), kid(1, 'A', 'SHALA A', 8.5, { scores: { comp1: { P: r(8.5) }, comp2: { P: r(8.1) }, comp3: { P: r(8.2) } } }), kid(3, 'C', 'OTHER A', 8), kid(4, 'D', 'OTHER A', 0), { ...kid(5, 'E', 'OTHER A', 0), gender: 'Girls' }] };
    assert.deepEqual(Pdf.pdfCategories(comp).map(c => [c.key, c.scored]), [[G, true], ['U-14 / Girls', false]]);
    const t = Pdf.categoryTables(comp, G), by = (n) => t.find(x => x.title.startsWith(n));
    assert.deepEqual(by('Competition 1').rows.map(x => [x[0], x[1], x.at(-1)]), [[1, 'A', '8.500'], [2, 'B', '8.000'], [2, 'C', '8.000'], ['–', 'D', '–']]);
    assert.deepEqual(by('Team').rows, [[1, 'SHALA A', 1, '8.500'], [2, 'SHALA B', 1, '8.000'], [2, 'OTHER A', 1, '8.000']]);
    assert.equal(by('All-round').rows[0].at(-1), '8.100'); assert.equal(by('All-round').final, true); assert.equal(by('Pole').rows[0].at(-1), '8.200'); assert.equal(by('Pole').final, false);
    assert.deepEqual(Pdf.championshipTables(comp)[0].rows, [[1, 'SHALA', 1, '8.500'], [2, 'OTHER', 1, '8.000']]);
    assert.equal(/J1|Superior|marks/i.test(JSON.stringify(t)), false);
    const full = Pdf.categoryTables(comp, G, true); assert.ok(full.some(x => x.marks && x.head.includes('J5')));
    assert.equal(/2012|example|9\.876|base|toler/i.test(JSON.stringify(full)), false); // dates of birth, emails, Base Score, tolerance
    assert.equal(Pdf.plain('Om – 1'), true); assert.equal(Pdf.plain('श्री'), false);
});

test('invitational with Comp 3: the final decides the places, Comp 1 only qualifies', () => {
    const G = 'U-14 / Boys / Pole', a = (id, c1, c3) => ({ id, name: id, team: id, agegroup: 'U-14', gender: 'Boys', apparatus: 'Pole', scores: { comp1: { P: { averageScore: c1 } }, comp3: c3 ? { P: { averageScore: c3 } } : {} } });
    const comp = (state, over) => ({ id: 'i', competitionSettings: { type: 'invitational', runComp3: true, groups: [], ...over }, competitionState: state, allAthletes: [a('x', 9, 7), a('y', 8, 8), a('z', 7)] });
    const got = (c) => A.groupStandings(c).map(b => [b.event, b.final, b.rows.map(r => r.a.id).join('')]);
    assert.deepEqual(got(comp({ [G]: { phase: 'comp1_scoring' } })), [['Pole', false, 'xyz']]);
    const q = { phase: 'finals_scoring', qualifiers: { comp3_pole: ['x', 'y'] } };
    assert.deepEqual(got(comp({ [G]: q, [`${G} (Comp 3)`]: { comp3_locked: true } })), [['Pole Final', true, 'yx']]);
    assert.deepEqual(got(comp({ [G]: q }, { runComp3: false })), [['Pole', true, 'xyz']]);
});

// ---------- Team statistics ----------
const T = await load('team-stats');
test('team statistics: squads count as one club, linked athletes are one person, drafts are left out', () => {
    const e = (id, name, team, score, o = {}) => ({ id, name, team, agegroup: 'U-14', gender: 'Boys', ...o, scores: { comp1: { P: { averageScore: score, time: o.t || 80, timeDeduction: o.t > 90 ? .1 : 0 } } } });
    const comp = (id, startDate, list, over = {}) => ({ id, name: id, startDate, published: true, allAthletes: list, competitionSettings: { mode: 'scorebook', teamChampionship: false, groups: [{ prefix: 'U', limit: 14, gender: 'Boys', p: true }] }, competitionState: { 'U-14 / Boys': { locked: true } }, ...over });
    const club = { uid: 'c', name: 'Samarth', roster: [{ name: 'Om Rao', pid: 'p1' }] };
    const comps = [comp('one', '2026-01-01', [e(1, 'Om Rao', 'SAMARTH A', 7), e(2, 'Yash Kale', 'SAMARTH B', 9), e(3, 'X Y', 'OTHER', 8)]),
        comp('two', '2026-03-01', [e(1, 'Rao Om', 'PUNE DISTRICT', 9, { pid: 'p1', t: 95 }), e(2, 'Z Z', 'OTHER', 7)]), comp('draft', '2026-04-01', [e(1, 'Om Rao', 'SAMARTH', 9)], { published: false })];
    const r = T.teamRecord(comps, club), t = T.teamSummary(r);
    assert.deepEqual(r.people.map(p => [p.id, p.list.length]), [['p1', 2], ['n:kale yash', 1]]);
    assert.deepEqual([t.athletes, t.comps, t.late, t.timed, t.medals], [2, 2, 1, 3, { gold: 2, silver: 0, bronze: 1 }]);
    assert.equal(t.lost.toFixed(2), '0.10'); assert.equal(t.people.find(p => p.id === 'p1').change, 2);
    assert.deepEqual(t.byComp.map(c => c.id), ['two', 'one']); assert.equal(T.teamSummary(r, 'R').athletes, 0);
    assert.equal(T.teamRecord(comps, { name: '' }).people.length, 0);
});
test('results PDF of a scorebook: same lists as its results page', () => {
    const e = (id, name, p, r) => ({ id, name, team: 'T', agegroup: 'U-9 Mini', gender: 'Girls', scores: { comp1: { ...(p && { P: { averageScore: p } }), ...(r && { R: { averageScore: r } }) } } });
    const make = (rankBy) => ({ id: 's', name: 'Book', competitionSettings: { mode: 'scorebook', type: 'scorebook', rankBy, teamSize: 1, groups: [{ prefix: 'U', limit: 9, custom: 'Mini', gender: 'Girls', p: true, r: true }] }, competitionState: { 'U-9 Mini / Girls': { locked: true } }, allAthletes: [e(1, 'A', 8, 7), e(2, 'B', 7, 9), e(3, 'C')] });
    assert.deepEqual(Pdf.pdfCategories(make('overall')).map(c => [c.key, c.scored]), [['U-9 Mini / Girls', true]]);
    const t = Pdf.categoryTables(make('both'), 'U-9 Mini / Girls', true);
    assert.deepEqual(t.map(x => [x.title, x.final, x.rows.map(r => r[1]).join('')]), [['Individual results', true, 'BAC'], ['Pole', true, 'AB'], ['Rope', true, 'BA'], ['Team championship (best 1)', true, 'T']]);
    assert.deepEqual(t[0].rows[0], [1, 'B', 'T', '7.000', '9.000', '16.000']);
    assert.equal(Pdf.categoryTables(make('apparatus'), 'U-9 Mini / Girls').some(x => x.title === 'Individual results'), false);
});
test('scorebook: team championship counts the best N of a team, the overall championship adds each club\'s best team', () => {
    let n = 0; const e = (team, p, gender = 'Boys') => ({ id: ++n, name: `N${n}`, team, agegroup: 'U-14', gender, scores: { comp1: { P: { averageScore: p } } } }), g = (gender) => ({ prefix: 'U', limit: 14, gender, p: true });
    const book = (s, locked = true) => ({ id: 'b', name: 'B', competitionSettings: { mode: 'scorebook', type: 'scorebook', groups: [g('Boys'), g('Girls')], ...s }, competitionState: { 'U-14 / Boys': { locked: true }, 'U-14 / Girls': { locked } },
        allAthletes: [e('SHIVNERI', 9), e('SHIVNERI', 8), e('SHIVNERI', 7), e('SHIVNERI', 2), e('SHIVNERI B', 9), e('SAMARTH', 8.5), e('SAMARTH', 8), e('SAMARTH', 7.5), e('SAMARTH', 7), e('SAMARTH', 5, 'Girls'), e('SHIVNERI', 4, 'Girls')] });
    const teams = (c) => A.scorebookStandings(c)[0].teams.map(r => [r.rank, r.a.team, r.a.counted, r.score]);
    assert.deepEqual(teams(book({ teamSize: 4, teamCount: 3 })), [[1, 'SHIVNERI', 3, 24], [1, 'SAMARTH', 3, 24], [3, 'SHIVNERI B', 1, 9]]);
    assert.deepEqual(teams(book({ teamSize: 4 })).slice(0, 1), [[1, 'SAMARTH', 4, 31]]); // older scorebooks: teamSize was the number that counts
    assert.deepEqual([A.teamLimitOf({ teamSize: 4 }), A.teamLimitOf({ teamSize: 4, teamCount: 3 }), A.teamCountOf({ mode: 'federation', teamSize: 6 })], [0, 4, 5]);
    const o = A.championshipStandings(book({ teamSize: 4, teamCount: 3, championships: [{ name: 'All', all: true }], teamChampionship: false }, false))[0];
    assert.deepEqual([o.final, o.rows.map(r => [r.rank, r.a.club, r.a.groups, r.score])], [false, [[1, 'SAMARTH', 2, 29], [2, 'SHIVNERI', 2, 28]]]);
    assert.deepEqual(A.championshipStandings(book({})), []);
    assert.deepEqual(Pdf.championshipTables(book({ teamCount: 3, championships: [{ name: 'All', all: true }] }))[0].rows[0], [1, 'SAMARTH', 2, '29.000']);
});
test('custom championships: the organiser chooses which age groups count', () => {
    let n = 0; const e = (team, p, gender, agegroup = 'U-14') => ({ id: ++n, name: `N${n}`, team, agegroup, gender, apparatus: 'pole', scores: { comp1: { P: { averageScore: p } } } }), g = (gender, limit) => ({ prefix: 'U', limit, gender, custom: '', p: true });
    const B14 = 'U-14 / Boys', G14 = 'U-14 / Girls', B18 = 'U-18 / Boys', done = { phase: 'finals_scoring' }, on = { phase: 'comp1_scoring' };
    const comp = (s, more = {}) => ({ id: 'c', name: 'C', competitionSettings: { type: 'federation', teamCount: 2, groups: [g('Boys', 14), g('Girls', 14), g('Boys', 18)], ...s }, competitionState: { [B14]: done, [G14]: done, [B18]: on },
        allAthletes: [e('PUNE', 9, 'Boys'), e('PUNE', 8, 'Boys'), e('PUNE', 7, 'Boys'), e('PUNE B', 8.8, 'Boys'), e('NASHIK', 6, 'Boys'), e('NASHIK', 9, 'Girls'), e('NASHIK', 9, 'Girls'), e('PUNE', 4, 'Girls'), e('NASHIK', 5, 'Boys', 'U-18')], ...more });
    const rows = (c) => A.championshipStandings(c).map(x => [x.name, x.final, x.rows.map(r => `${r.rank} ${r.a.club} ${r.score}`).join(', ')]);
    const championships = [{ name: 'Boys', groups: [B14, B18] }, { name: 'U-14, boys and girls', groups: [B14, G14] }, { name: 'Everything', all: true }, { name: 'Gone', groups: ['U-99 / Boys'] }];
    assert.deepEqual(rows(comp({ championships })), [['Boys', false, '1 PUNE 17, 2 NASHIK 11'], ['U-14, boys and girls', true, '1 NASHIK 24, 2 PUNE 21'], ['Everything', false, '1 NASHIK 29, 2 PUNE 21'], ['Gone', false, '']]);
    // The old tick box: the best two of an age group, boys and girls together. It stays as it was until the organiser changes it.
    assert.deepEqual(rows(comp({ overallChampionship: true })), [['Overall championship', false, '1 NASHIK 23, 2 PUNE 17']]); assert.deepEqual(rows(comp({ overallChampionship: true, championships: [] })), []);
    // An invitational: a group is final when all its apparatus are.
    const inv = comp({ type: 'invitational', championships: championships.slice(1, 2) }, { competitionState: { [`${B14} / Pole`]: done, [`${B14} / Rope`]: on, [`${G14} / Pole`]: done } }); assert.deepEqual(rows(inv), [['U-14, boys and girls', false, '1 NASHIK 24, 2 PUNE 21']]);
    // The PDF prints the championships of the categories that are printed.
    assert.deepEqual(Pdf.championshipTables(comp({ championships }), [G14, 'x']).map(t => t.title), ['U-14, boys and girls', 'Everything']); assert.equal(Pdf.championshipTables(inv, [`${B14} / Pole`])[0].note, 'U-14 Boys, U-14 Girls');
});
test('stored championships are tidied', () => {
    const c = N.tidyComp({ competitionSettings: { championships: [{ name: '<b>x', groups: 'U-14' }, 'text', { all: 'yes', groups: ['U-14 / Boys', 5] }] } }).competitionSettings.championships;
    assert.equal(c.length, 2); assert.equal(/</.test(c[0].name), false); assert.deepEqual(c[1], { name: 'Championship', all: false, groups: ['U-14 / Boys'] });
});
test('team statistics leave out a competition the club does not count', () => {
    const c = { id: 'x', name: 'x', startDate: '2026-01-01', published: true, competitionSettings: { mode: 'scorebook', groups: [] }, allAthletes: [{ id: 1, name: 'Om Rao', team: 'SAMARTH', agegroup: 'U-14', gender: 'Boys', scores: { comp1: { P: { averageScore: 7 } } } }] };
    assert.equal(T.teamRecord([c], { name: 'Samarth' }).people.length, 1); assert.equal(T.teamRecord([c], { name: 'Samarth', hiddenComps: ['x'] }).people.length, 0);
});

// ---------- What strangers can write ----------
test('made-up text and values are made harmless', () => {
    const c = N.cleanDeep({ team: 'constructor', name: '__proto__', createdAt: { toMillis: 1, seconds: 2 }, ok: 'Pune' });
    assert.deepEqual(c, { team: '', name: '', createdAt: { seconds: 2 }, ok: 'Pune' });
    const img = (u) => N.tidyComp({ id: 'a', imageUrl: u }).imageUrl;
    assert.equal(img('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
    ['https://example.com/a.png', 'data:image/svg+xml;base64,AAAA', 'data:image/png;base64,AA"onerror="x'].forEach(u => assert.equal(img(u), ''));
});
test('a club speaks for its own name and squads, not for a club whose name is its own less a letter', () => {
    assert.equal(A.teamOfClub('Shivaji Akhada - B', 'SHIVAJI AKHADA'), true); assert.equal(A.teamOfClub('SHIVAJI AKHADA', 'Shivaji Akhada'), true);
    assert.equal(A.teamOfClub('SHIVAJI AKHADA', 'SHIVAJI AKHADA B'), false); assert.equal(A.teamOfClub('SHIVAJI AKHADA B', 'SHIVAJI AKHADA B'), true); assert.equal(A.teamOfClub('', ''), false);
});
test('a copied mark on an ID does not take over another athlete', () => {
    const roster = [{ name: 'Om Rao', dob: '2013-01-01', pid: 'p1' }, { name: 'Dev Joshi', dob: '2012-01-01' }];
    assert.equal(Ids.rosterPlace(roster, { pid: 'p1', name: 'Somebody Else', dob: '2010-01-01' }), -1);
    assert.equal(Ids.rosterPlace(roster, { pid: 'p1', name: 'Om Rao', dob: '2013-01-01' }), 0); assert.equal(Ids.rosterPlace(roster, { pid: 'p9', name: 'Dev Joshi', dob: '2012-01-01' }), 1);
});
test('clean-up takes emails out of the public file, and links the result where one account has that email', () => {
    const c = comp('m', field([8, 7.5, 7], 0)); c.allAthletes[0].email = 'A@example.com'; c.allAthletes[1].email = 'b@example.com'; Object.assign(c.allAthletes[2], { email: 'c@example.com', rejectedUids: ['uc'] });
    const p = Clean.planClean(c, { marks: false, keys: true }, {}, {}, { 'a@example.com': 'ua', 'c@example.com': 'uc' });
    assert.equal(JSON.stringify(p.athletes).includes('example.com'), false); assert.deepEqual(p.athletes.map(a => a.uid || ''), ['ua', '', '']);
    assert.deepEqual(Object.values(p.emails), ['b@example.com', 'c@example.com']); assert.equal(p.nKeys, 3);
});
