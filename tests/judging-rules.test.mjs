// Firestore rules for digital judging. Run from tests/:  npm run test:rules
import { test, before, after, beforeEach } from 'node:test';
import fs from 'node:fs';
import { initializeTestEnvironment, assertSucceeds as ok, assertFails as no } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, collectionGroup, query, where, writeBatch, serverTimestamp } from 'firebase/firestore';
import * as J from '../judging.js';

const RULES = fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const ADMIN = RULES.match(/request\.auth\.token\.email == '([^']+)'/)[1];
const BASE = 'artifacts/mallakkhamb/public/data', C = `${BASE}/competitions/c1`, SID = 'comp1_P_7', S = `${C}/judging/${SID}`, P = `${C}/panels/p1`;
const cat = 'U-14 / Boys', all = J.COMBINATION.P.map(i => i.id), now = serverTimestamp;
let env;
const EMAIL = { admin: ADMIN, owner: 'owner@example.com', scorer: 'scorer@example.com', sup: 'Super@Example.com' };
const as = (u) => u === 'guest' ? env.unauthenticatedContext().firestore() : env.authenticatedContext(u, { email: EMAIL[u] || `${u}@example.com`, email_verified: true }).firestore();
const D = (u, p) => doc(as(u), p);

const seats = { J1: 'j1', J2: 'j2', J3: 'j3', J4: 'j4', J5: 'j5' };
const seatInfo = (s) => ({ seats: s, names: {}, clubs: {}, judgeUids: Object.values(s), superiorUid: s.J1, size: Object.keys(s).length });
const panel = (over = {}) => ({ competitionId: 'c1', category: cat, stage: 'comp1', apparatus: 'ALL', ...seatInfo(seats), required: J.REQUIRED.comp1, marked: false, ...over });
const score = (over = {}) => ({ competitionId: 'c1', competitionName: 'Cup', competitionDate: '2026-12-30', panelId: 'p1', athleteId: '7', athleteName: 'A', team: 'T', district: '', state: '', gender: 'Boys', agegroup: 'U-14', category: cat, stage: 'comp1', apparatus: 'P', ...seatInfo(seats), required: J.REQUIRED.comp1, time: null, timeAt: null, status: 'open', openedAt: now(), openedBy: 'scorer', ...over });
const part = (over = {}) => J.buildMark({ counts: { a: 4, b: 6, c: 1 }, ticks: all, execution: 300, originality: false, ...over }, J.REQUIRED.comp1, 'P');
const mark = (uid, over = {}) => ({ ...part(), judgeUid: uid, competitionId: 'c1', scoreId: SID, at: now(), ...over });
const submit = (uid, over = {}) => { const db = as(uid), b = writeBatch(db); b.update(doc(db, P), { marked: true }); b.set(doc(db, `${S}/marks/${uid}`), mark(uid, over)); return b.commit(); };
const change = (uid, over = {}) => ({ judgeUid: uid, superiorUid: 'j1', kind: uid === 'j1' ? 'superior' : 'request', status: uid === 'j1' ? 'approved' : 'pending', old: part(), mark: part({ execution: 310 }), reason: 'Missed one', afterSeen: false, at: now(), competitionId: 'c1', scoreId: SID, ...over });
const root = (fn) => env.withSecurityRulesDisabled(c => fn(c.firestore()));
const allMarks = (list = Object.values(seats)) => root(async db => { for (const u of list) await setDoc(doc(db, `${S}/marks/${u}`), mark(u)); await updateDoc(doc(db, P), { marked: true }); });
const athletes = [7, 8].map((id, i) => ({ id, name: 'AB'[i], agegroup: 'U-14', gender: 'Boys' }));

before(async () => { env = await initializeTestEnvironment({ projectId: 'demo-judging', firestore: { rules: RULES, host: '127.0.0.1', port: Number((process.env.FIRESTORE_EMULATOR_HOST || ':8080').split(':').pop()) } }); });
after(() => env?.cleanup());
beforeEach(async () => {
    await env.clearFirestore();
    await root(async db => {
        await setDoc(doc(db, C), { name: 'Cup', ownerId: 'owner', published: true, allAthletes: athletes, competitionState: { [cat]: { phase: 'comp1_scoring' } }, competitionSettings: { judgingMode: 'judges' } });
        await setDoc(doc(db, `${C}/private/config`), { passcode: '1', scorers: { 'scorer@example.com': [cat] }, scorerEmails: ['scorer@example.com'] });
        await setDoc(doc(db, `${C}/private/judging`), { superiorUids: ['j1'] });
        await setDoc(doc(db, `${BASE}/judge_supervisors/super@example.com`), { email: 'super@example.com' });
        for (const u of ['j1', 'j2', 'j3', 'j4', 'j5', 'j6']) {
            await setDoc(doc(db, `${BASE}/judges/${u}`), { uid: u, name: `Judge ${u}`, state: 'S', district: 'D', club: 'C', verified: u === 'j2' });
            await setDoc(doc(db, `${BASE}/judges/${u}/private/contact`), { phone: '999', certificate: 'x', email: 'e' });
        }
        await setDoc(doc(db, P), panel());
        await setDoc(doc(db, S), score());
    });
});

// ---------- Registration and supervisors ----------
const reg = (uid, over = {}) => ({ uid, name: 'New Judge', state: 'S', district: 'D', club: 'No club', verified: false, registeredAt: now(), ...over });
test('anyone signed in registers as a judge for themselves only, never verified', async () => {
    await ok(setDoc(D('new', `${BASE}/judges/new`), reg('new')));
    await ok(setDoc(D('new', `${BASE}/judges/new/private/contact`), { phone: '98765', certificate: '', email: 'n@example.com' }));
    await no(setDoc(D('new', `${BASE}/judges/other`), reg('other')));
    await no(setDoc(D('new2', `${BASE}/judges/new2`), reg('new2', { verified: true })));
    await no(setDoc(D('new2', `${BASE}/judges/new2`), reg('new2', { phone: '1' })));
    await no(setDoc(D('guest', `${BASE}/judges/g`), reg('g')));
});
test('phone and certificate: that judge and the admin only', async () => {
    const p = `${BASE}/judges/j2/private/contact`;
    await ok(getDoc(D('j2', p))); await ok(getDoc(D('admin', p)));
    for (const u of ['owner', 'j1', 'scorer', 'sup', 'guest']) await no(getDoc(D(u, p)));
    await ok(getDoc(D('owner', `${BASE}/judges/j2`))); await no(getDoc(D('guest', `${BASE}/judges/j2`)));
});
test('only the admin verifies; a verified judge who changes name loses the badge', async () => {
    await no(updateDoc(D('j3', `${BASE}/judges/j3`), { verified: true }));
    await ok(updateDoc(D('admin', `${BASE}/judges/j3`), { verified: true }));
    for (const o of [{ club: 'NEW' }, { district: 'X' }, { state: 'X' }]) { await no(updateDoc(D('j2', `${BASE}/judges/j2`), o)); } await ok(updateDoc(D('j2', `${BASE}/judges/j2`), { club: 'NEW', verified: false })); await ok(updateDoc(D('admin', `${BASE}/judges/j2`), { verified: true }));
    await no(updateDoc(D('j2', `${BASE}/judges/j2`), { name: 'Someone Else' }));
    await ok(updateDoc(D('j2', `${BASE}/judges/j2`), { name: 'Someone Else', verified: false }));
});
test('supervisors are written by the admin and read only their own entry', async () => {
    await ok(setDoc(D('admin', `${BASE}/judge_supervisors/x@example.com`), { email: 'x@example.com' }));
    await no(setDoc(D('sup', `${BASE}/judge_supervisors/y@example.com`), {})); await no(setDoc(D('j1', `${BASE}/judge_supervisors/j1@example.com`), {}));
    await ok(getDoc(D('sup', `${BASE}/judge_supervisors/super@example.com`)));
    await no(getDoc(D('j1', `${BASE}/judge_supervisors/super@example.com`))); await no(getDocs(collection(as('sup'), `${BASE}/judge_supervisors`)));
});

// ---------- Panels ----------
test('organiser and admin set panels of 3, 4 or 5; others cannot', async () => {
    await ok(setDoc(D('owner', `${C}/panels/p2`), panel()));
    await ok(setDoc(D('admin', `${C}/panels/p3`), panel({ ...seatInfo({ J1: 'j1', J2: 'j2', J3: 'j3' }), stage: 'comp2', required: J.REQUIRED.comp2 })));
    await ok(setDoc(D('owner', `${C}/panels/p4`), panel(seatInfo({ J1: 'j1', J2: 'j2', J3: 'j3', J4: 'j4' }))));
    for (const u of ['scorer', 'j1', 'sup', 'guest', 'new']) await no(setDoc(D(u, `${C}/panels/p9`), panel()));
});
test('bad panels are refused: same judge twice, unregistered, wrong size, wrong Superior, counts not 3.80', async () => {
    const t = (o) => no(setDoc(D('owner', `${C}/panels/bad`), panel(o)));
    await t({ seats: { ...seats, J5: 'j4' }, judgeUids: ['j1', 'j2', 'j3', 'j4', 'j4'] });
    await t(seatInfo({ ...seats, J5: 'stranger' })); await t(seatInfo({ J1: 'j1', J2: 'j2' }));
    await t(seatInfo({ J1: 'j1', J2: 'j2', J5: 'j5' }));
    await t({ superiorUid: 'j2' }); await t({ required: { a: 1, b: 1, c: 1 } });
});
test('required counts are fixed after the first mark; seats still change', async () => {
    await ok(updateDoc(D('owner', P), { required: J.REQUIRED.comp2 })); await ok(updateDoc(D('owner', P), { required: J.REQUIRED.comp1 }));
    await submit('j2');
    await no(updateDoc(D('owner', P), { required: J.REQUIRED.comp2 })); await no(updateDoc(D('owner', P), { marked: false }));
    await ok(updateDoc(D('owner', P), seatInfo({ ...seats, J5: 'j6' })));
    await no(updateDoc(D('j2', P), { superiorUid: 'j2' }));
});
test('a judge finds their own panels across competitions; an outsider cannot', async () => {
    const q = (u, who) => getDocs(query(collectionGroup(as(u), 'panels'), where('judgeUids', 'array-contains', who)));
    await ok(q('j2', 'j2')); await no(q('new', 'j2')); await no(getDocs(collectionGroup(as('j2'), 'panels')));
});

// ---------- Opening a score, time ----------
test('scorer opens a score only with the panel exactly as assigned', async () => {
    const p = `${C}/judging/comp1_P_8`, s = (o) => score({ athleteId: '8', ...o });
    await no(setDoc(D('scorer', p), s(seatInfo({ ...seats, J2: 'j6' })))); await no(setDoc(D('scorer', p), s({ time: 80 })));
    await no(setDoc(D('scorer', p), s({ athleteId: '9' }))); await no(setDoc(D('j1', p), s({ openedBy: 'j1' })));
    await no(setDoc(D('scorer', p), s({ marks: [1] })));
    await ok(setDoc(D('scorer', p), s()));
});
test('scorer sets the time and nothing else; judges cannot', async () => {
    await ok(updateDoc(D('scorer', S), { time: 85, timeAt: now() }));
    await no(updateDoc(D('scorer', S), { time: 86, timeAt: now() })); await ok(updateDoc(D('scorer', S), { time: 86 }));
    await no(updateDoc(D('scorer', S), { time: -1 })); await no(updateDoc(D('scorer', S), { superiorUid: 'scorer' }));
    await no(updateDoc(D('scorer', S), { status: 'confirmed' })); await no(updateDoc(D('j2', S), { time: 80 }));
    await no(deleteDoc(D('admin', S)));
});

// ---------- Marks ----------
test('a seated judge creates only their own mark, once', async () => {
    await ok(submit('j2')); await no(submit('j2'));
    await no(setDoc(D('j3', `${S}/marks/j4`), mark('j4'))); await no(setDoc(D('j3', `${S}/marks/j4`), mark('j3')));
    for (const u of ['j6', 'scorer', 'owner', 'admin', 'sup']) await no(setDoc(D(u, `${S}/marks/${u}`), mark(u)));
});
test('the first mark must also fix the required counts', () => no(setDoc(D('j2', `${S}/marks/j2`), mark('j2'))));
test('marks out of range or not adding up are refused', async () => {
    const bad = [{ execution: 445 }, { execution: 301 }, { execution: -5 }, { originality: 0.1 }, { total: 1000 }, { difficulty: 370 }, { combination: 150 }, { ticks: [...all, 'p_full'] },
        { ticks: ['r_holds'] }, { counts: { a: -1, b: 6, c: 1 } }, { counts: { a: 4, b: 6.5, c: 1 } }, { counts: { a: 4, b: 5, c: 1 } }, { note: 'x' }, { at: new Date(0) }, { execution: '300' }];
    for (const b of bad) await no(submit('j2', b));
});
test('the rules and judging.js agree on difficulty and combination', async () => {
    const rows = [[4, 5, 2], [3, 7, 1], [3, 6, 2], [3, 5, 3], [3, 5, 2], [9, 0, 0], [0, 20, 0], [0, 0, 20]];
    for (const [i, [a, b, c]] of rows.entries()) {
        for (const [app, stage] of [['P', 'comp1'], ['R', 'comp2'], ['H', 'comp3']]) {
            const sid = `${stage}_${app}_x${i}`, req = J.REQUIRED[stage], ticks = J.COMBINATION[app].filter((_, n) => (n + i) % 3).map(t => t.id);
            await root(async db => { await setDoc(doc(db, `${C}/judging/${sid}`), score({ stage, apparatus: app, required: req })); await updateDoc(doc(db, P), { marked: true }); });
            const m = J.buildMark({ counts: { a, b, c }, ticks, execution: 5, originality: true }, req, app);
            await ok(setDoc(D('j2', `${C}/judging/${sid}/marks/j2`), mark('j2', { ...m, scoreId: sid })));
        }
    }
});
test('nobody edits or deletes an original mark, the admin included', async () => {
    await allMarks();
    for (const u of ['j2', 'j1', 'admin', 'owner', 'scorer', 'sup']) { await no(updateDoc(D(u, `${S}/marks/j2`), { execution: 0 })); await no(setDoc(D(u, `${S}/marks/j2`), mark('j2'))); await no(deleteDoc(D(u, `${S}/marks/j2`))); }
});
test('a judge reads only their own marks', async () => {
    await allMarks();
    await ok(getDoc(D('j2', `${S}/marks/j2`))); await no(getDoc(D('j2', `${S}/marks/j3`))); await no(getDocs(collection(as('j2'), `${S}/marks`)));
    await ok(getDocs(query(collectionGroup(as('j2'), 'marks'), where('judgeUid', '==', 'j2')))); await no(getDocs(query(collectionGroup(as('j2'), 'marks'), where('judgeUid', '==', 'j3'))));
    for (const u of ['guest', 'new', 'j6']) await no(getDoc(D(u, `${S}/marks/j2`)));
    for (const u of ['scorer', 'owner', 'admin', 'sup']) await ok(getDocs(collection(as(u), `${S}/marks`)));
});
test('the Superior reads the panel only after their own mark', async () => {
    await allMarks(['j2', 'j3', 'j4', 'j5']);
    await no(getDocs(collection(as('j1'), `${S}/marks`))); await no(getDoc(D('j1', `${S}/marks/j2`))); await no(getDocs(collection(as('j1'), `${S}/flags`)));
    await submit('j1');
    await no(getDocs(collection(as('j1'), `${S}/marks`))); // the panel is opened first, and that is recorded
    await ok(updateDoc(D('j1', S), { panelSeenAt: now() }));
    await ok(getDocs(collection(as('j1'), `${S}/marks`))); await ok(getDocs(collection(as('j1'), `${S}/flags`)));
});
test('an organiser or scorer seated on the panel also marks blind first', async () => {
    await root(async db => { await setDoc(doc(db, S), score(seatInfo({ ...seats, J2: 'owner', J3: 'scorer' }))); });
    await allMarks(['j1', 'j4']);
    for (const u of ['owner', 'scorer']) { await no(getDocs(collection(as(u), `${S}/marks`))); await no(getDocs(collection(as(u), `${S}/flags`))); }
});

// ---------- Confirm ----------
const conf = (u) => ({ status: 'confirmed', confirmedBy: u, confirmedAt: now(), otherDeduction: 0, deductionReason: '' });
test('only the Superior (or admin) confirms, and only with every mark and the time', async () => {
    await allMarks(['j1', 'j2', 'j3', 'j4']); await updateDoc(D('scorer', S), { time: 85, timeAt: now() });
    await no(updateDoc(D('j1', S), conf('j1')));
    await allMarks(['j5']); await root(db => updateDoc(doc(db, S), { time: null }));
    await no(updateDoc(D('j1', S), conf('j1')));
    await root(db => updateDoc(doc(db, S), { time: 85 }));
    for (const u of ['j2', 'scorer', 'owner', 'sup']) await no(updateDoc(D(u, S), conf(u)));
    await no(updateDoc(D('j1', S), { ...conf('j1'), otherDeduction: -10 }));
    await ok(updateDoc(D('j1', S), conf('j1')));
    await ok(updateDoc(D('scorer', S), { time: 95, status: 'recheck' })); // back to the Superior
});
test('no mark is added to a confirmed score', async () => {
    await root(db => updateDoc(doc(db, S), { status: 'confirmed' })); await no(submit('j2'));
});
const EDIT = (over = {}) => ({ by: 'j1', at: now(), i: 0, key: '7|comp1|P', group: cat, stage: 'comp1', app: 'P', scoreId: SID, ...over });
const scored = (o = {}) => [{ ...athletes[0], scores: { comp1: { P: { averageScore: 8, baseScore: 8.1, tieBreakerScore: 8, panelSize: 5, time: 80, timeDeduction: 0, deductions: 0, timestamp: 1, digital: true } } }, ...o }, athletes[1]];
/** Confirm: the judging record, the public score and the private marks in one step, as judges.js does. */
const confirmAll = (u, { list = scored(), e = {}, key = '7|comp1|P', judging = true } = {}) => {
    const db = as(u), b = writeBatch(db);
    if (judging) b.update(doc(db, S), { status: 'confirmed', confirmedAt: now(), confirmedBy: u, otherDeduction: 0, deductionReason: '' });
    b.update(doc(db, C), { allAthletes: list, lastEdit: EDIT({ by: u, ...e }) });
    b.set(doc(db, `${C}/private/scores`), { marks: { [key]: { jScores: [8] } } }, { merge: true });
    return b.commit();
};
test('the Superior publishes only the score they confirm in the same step', async () => {
    await allMarks(); await root(db => updateDoc(doc(db, S), { time: 80, timeAt: 1, panelSeenAt: 1 }));
    await no(updateDoc(D('j1', C), { allAthletes: scored() })); await no(confirmAll('j1', { judging: false })); await no(confirmAll('j2')); await no(confirmAll('j1', { list: scored({ name: 'X' }) })); await no(confirmAll('j1', { list: scored({ comp1_totalScore: 8 }) })); await no(confirmAll('j1', { list: [scored()[0]] }));
    await no(confirmAll('j1', { list: [athletes[0], { ...athletes[1], scores: { comp1: { P: { averageScore: 9 } } } }], e: { i: 1, key: '8|comp1|P' }, key: '8|comp1|P' })); await no(confirmAll('j1', { key: '8|comp1|P' }));
    await no(updateDoc(D('j1', C), { published: false })); await no(updateDoc(D('j1', C), { competitionSettings: {} }));
    await ok(confirmAll('j1')); await no(updateDoc(D('j1', C), { allAthletes: scored({ comp1_totalScore: 10 }), lastEdit: EDIT() }));
    await no(setDoc(D('j2', `${C}/private/judging`), { superiorUids: ['j2'] })); await ok(setDoc(D('owner', `${C}/private/judging`), { superiorUids: ['j1', 'j2'] }));
});
test('a Superior the organiser has replaced confirms and decides nothing more', async () => {
    await allMarks(); await root(async db => { await updateDoc(doc(db, S), { time: 80, timeAt: 1, panelSeenAt: 1 }); await setDoc(doc(db, `${C}/private/judging`), { superiorUids: ['j6'] }); await setDoc(doc(db, `${S}/changes/x`), { ...change('j2'), at: 1 }); });
    const decide = (u) => updateDoc(D(u, `${S}/changes/x`), { status: 'approved', decidedBy: u, decidedAt: now() });
    await no(confirmAll('j1')); await no(updateDoc(D('j1', S), { status: 'confirmed', confirmedAt: now(), confirmedBy: 'j1', otherDeduction: 0, deductionReason: '' })); await no(decide('j1'));
    await ok(setDoc(D('owner', `${C}/private/judging`), { superiorUids: ['j1'] })); await ok(decide('j1')); await ok(confirmAll('j1'));
});
test('a scorer opens and times only their own categories', async () => {
    await root(db => setDoc(doc(db, `${C}/private/config`), { passcode: '1', scorers: { 'scorer@example.com': ['U-18 / Boys'] }, scorerEmails: ['scorer@example.com'] }));
    await no(updateDoc(D('scorer', S), { time: 95, timeAt: now() })); await root(db => setDoc(doc(db, `${C}/private/config`), { passcode: '1', scorers: { 'scorer@example.com': [`${cat} - Pole`] }, scorerEmails: ['scorer@example.com'] })); await ok(updateDoc(D('scorer', S), { time: 95, timeAt: now() }));
});
test('an organiser who left the panel gets no seat back on that score', async () => {
    await root(async db => { await setDoc(doc(db, `${BASE}/judges/owner`), { uid: 'owner', name: 'Owner', state: 'S', district: 'D', club: 'C', verified: false }); await updateDoc(doc(db, P), seatInfo({ ...seats, J3: 'owner' })); });
    await no(updateDoc(D('owner', S), seatInfo({ ...seats, J3: 'owner' })));
});
test('a locked category takes no confirmed score', async () => {
    await allMarks(); await root(async db => { await updateDoc(doc(db, S), { time: 80, timeAt: 1, panelSeenAt: 1 }); await updateDoc(doc(db, C), { competitionState: { [cat]: { phase: 'finals_scoring' } } }); }); await no(confirmAll('j1'));
});
test("the judges' marks behind a public score: never public, written by whoever may write the score", async () => {
    const p = `${C}/private/scores`, m = { marks: { '7|comp1|P': { jScores: [8] } } };
    for (const u of ['guest', 'j1', 'j2', 'scorer', 'sup', 'new']) await no(setDoc(D(u, p), m));
    await ok(setDoc(D('owner', p), m, { merge: true })); await no(setDoc(D('owner', p), { ...m, x: 1 }));
    for (const u of ['owner', 'admin', 'scorer', 'sup']) await ok(getDoc(D(u, p)));
    for (const u of ['guest', 'j2', 'new']) await no(getDoc(D(u, p)));
});
test('replacing a judge: only seats without a mark, only unconfirmed scores, organiser or admin', async () => {
    await allMarks(['j2']);
    await root(db => updateDoc(doc(db, P), seatInfo({ ...seats, J3: 'j6' })));
    await no(updateDoc(D('scorer', S), seatInfo({ ...seats, J3: 'j6' }))); await no(updateDoc(D('owner', S), seatInfo({ ...seats, J2: 'j6' })));
    await no(updateDoc(D('owner', S), seatInfo({ ...seats, J3: 'outsider' })));
    await ok(updateDoc(D('owner', S), seatInfo({ ...seats, J3: 'j6' })));
    await ok(updateDoc(D('owner', S), seatInfo({ J1: 'j1', J2: 'j2', J3: 'j6', J4: 'j4' })));
    await root(db => updateDoc(doc(db, S), { status: 'confirmed' })); await no(updateDoc(D('owner', S), seatInfo({ J1: 'j1', J2: 'j2', J3: 'j6' })));
});

// ---------- Changes ----------
test('a judge requests a change with a reason, after the Superior has marked; only the Superior decides', async () => {
    const c = `${S}/changes/x`;
    await allMarks(['j1', 'j2', 'j3']); await no(setDoc(D('j2', c), change('j2')));
    await ok(updateDoc(D('j1', S), { panelSeenAt: now() }));
    await no(setDoc(D('j2', c), change('j2', { reason: '' }))); await no(setDoc(D('j2', c), change('j2', { status: 'approved' })));
    await no(setDoc(D('j2', c), change('j2', { mark: { ...part(), total: 1 } }))); await no(setDoc(D('j3', c), change('j2'))); await no(setDoc(D('j4', c), change('j4')));
    await ok(setDoc(D('j2', c), change('j2')));
    const dec = (u) => ({ status: 'approved', decidedBy: u, decidedAt: now() });
    for (const u of ['j2', 'j3', 'owner', 'scorer', 'sup']) await no(updateDoc(D(u, c), dec(u)));
    await no(updateDoc(D('j1', c), { ...dec('j1'), mark: part({ execution: 0 }) }));
    await ok(updateDoc(D('j1', c), dec('j1'))); await no(updateDoc(D('j1', c), { ...dec('j1'), status: 'rejected' })); await no(deleteDoc(D('admin', c)));
    await ok(getDoc(D('j2', c))); await no(getDoc(D('j3', c))); await no(getDocs(collection(as('scorer'), `${S}/changes`)));
    await ok(getDocs(query(collectionGroup(as('j1'), 'changes'), where('superiorUid', '==', 'j1'))));
});
test("the Superior's own change applies at once and must say if the panel was seen", async () => {
    await allMarks();
    await no(updateDoc(D('j2', S), { panelSeenAt: now() }));
    await ok(setDoc(D('j1', `${S}/changes/a`), change('j1', { reason: '' })));
    await ok(updateDoc(D('j1', S), { panelSeenAt: now() })); await no(updateDoc(D('j1', S), { panelSeenAt: now() }));
    await no(setDoc(D('j1', `${S}/changes/b`), change('j1'))); await ok(setDoc(D('j1', `${S}/changes/b`), change('j1', { afterSeen: true })));
});

// ---------- Flags and statistics ----------
test('judges and scorers are refused flags the same way whether or not any exist', async () => {
    await allMarks(); await ok(updateDoc(D('j1', S), { panelSeenAt: now() }));
    const f = `${S}/flags/counts`, flag = (u) => ({ type: 'counts', level: 'quiet', title: 't', text: 'x', competitionId: 'c1', scoreId: SID, by: u, at: now() });
    for (let round = 0; round < 2; round++) {
        for (const u of ['j2', 'scorer', 'guest', 'new']) { await no(getDoc(D(u, f))); await no(getDocs(collection(as(u), `${S}/flags`))); await no(getDocs(collectionGroup(as(u), 'flags'))); await no(getDocs(collection(as(u), `${S}/reviews`))); }
        if (!round) { await no(setDoc(D('j2', f), flag('j2'))); await no(setDoc(D('sup', f), flag('sup'))); await ok(setDoc(D('j1', f), flag('j1'))); }
    }
    for (const u of ['j1', 'owner', 'admin', 'sup']) await ok(getDoc(D(u, f)));
    for (const u of ['j1', 'owner', 'admin', 'sup']) { await no(deleteDoc(D(u, f))); await no(updateDoc(D(u, f), { title: '' })); }
});
test('whoever sees a flag can add a Reviewed note, and nobody removes it', async () => {
    await allMarks(); await ok(updateDoc(D('j1', S), { panelSeenAt: now() }));
    const r = (u) => ({ flagId: 'counts', note: 'Checked', by: u, byName: u, at: now(), competitionId: 'c1', scoreId: SID });
    for (const u of ['j1', 'owner', 'admin', 'sup']) { await ok(setDoc(D(u, `${S}/reviews/${u}`), r(u))); await no(deleteDoc(D(u, `${S}/reviews/${u}`))); }
    for (const u of ['j2', 'scorer']) await no(setDoc(D(u, `${S}/reviews/${u}`), r(u)));
});
test('statistics queries: admin and supervisors only', async () => {
    await allMarks();
    for (const g of ['judging', 'marks', 'changes', 'flags', 'reviews']) {
        for (const u of ['admin', 'sup']) await ok(getDocs(collectionGroup(as(u), g)));
        for (const u of ['owner', 'scorer', 'j1', 'j2', 'guest', 'new']) await no(getDocs(collectionGroup(as(u), g)));
    }
});
test('a supervisor changes nothing else', async () => {
    await no(updateDoc(D('sup', C), { published: false })); await no(updateDoc(D('sup', S), { time: 1 })); await no(updateDoc(D('sup', P), { size: 3 })); await no(updateDoc(D('sup', `${BASE}/judges/j1`), { verified: true }));
});
test('scorers: no score writes in a digital competition, as before in a manual one', async () => {
    const w = () => updateDoc(D('scorer', C), { allAthletes: scored(), lastEdit: EDIT({ by: 'scorer' }) });
    await no(w()); await ok(updateDoc(D('scorer', C), { competitionState: { [cat]: { phase: 'comp1_scoring', live: null } }, lastEdit: { by: 'scorer', at: now(), group: cat } }));
    await root(db => updateDoc(doc(db, C), { competitionSettings: {} })); await ok(w());
});
test('a panel nobody has marked with can be removed; a used one stays', async () => {
    await no(deleteDoc(D('scorer', P))); await submit('j2'); await no(deleteDoc(D('owner', P))); await no(deleteDoc(D('admin', P)));
    await root(db => setDoc(doc(db, `${C}/panels/p5`), panel())); await ok(deleteDoc(D('owner', `${C}/panels/p5`)));
});

// ---------- Old Code of Points (School Games) ----------
test('old code: panel, score and marks follow its own limits', async () => {
    const need = J.requiredFor('comp1', 'old'), O = J.rulesOf('old');
    await ok(setDoc(D('owner', `${C}/panels/old`), panel({ code: 'old', required: need })));
    await no(setDoc(D('owner', `${C}/panels/bad`), panel({ code: 'old' })));                             // 3.80
    await no(setDoc(D('owner', `${C}/panels/bad`), panel({ required: need })));                          // 3.40 without the code
    await no(setDoc(D('owner', `${C}/panels/bad`), panel({ code: 'old', required: need, apparatus: 'H' })));
    await no(setDoc(D('owner', `${C}/panels/bad`), panel({ code: 'x', required: need })));
    for (const app of ['P', 'R']) {
        const sid = `comp1_${app}_8`, open = score({ panelId: 'old', athleteId: '8', apparatus: app, required: need, openedBy: 'scorer', openedAt: now() });
        await no(setDoc(D('scorer', `${C}/judging/${sid}`), open));                                      // the code must be copied too
        await ok(setDoc(D('scorer', `${C}/judging/${sid}`), { ...open, code: 'old' }));
        await root(db => updateDoc(doc(db, `${C}/panels/old`), { marked: true }));
        const ticks = O.COMBINATION[app].map(i => i.id), full = J.buildMark({ counts: need, ticks, execution: 500 }, need, app, 'old');
        const put = (u, m) => setDoc(D(u, `${C}/judging/${sid}/marks/${u}`), { ...m, judgeUid: u, competitionId: 'c1', scoreId: sid, at: now() });
        await no(put('j2', { ...full, originality: true, total: full.total + 20 }));
        await no(put('j2', { ...full, execution: 505, total: full.total + 5 }));
        await no(put('j2', { ...full, combination: 150, total: full.total - 10 }));
        await no(put('j2', { ...full, ticks: [J.COMBINATION[app][0].id], combination: J.COMBINATION[app][0].points, total: 340 + 500 + J.COMBINATION[app][0].points }));
        await ok(put('j2', full));
        for (const id of ticks) { const m = J.buildMark({ counts: { a: 2, b: 3, c: 4 }, ticks: [id], execution: 305 }, need, app, 'old'); await root(db => deleteDoc(doc(db, `${C}/judging/${sid}/marks/j3`))); await ok(put('j3', m)); }
    }
    await no(setDoc(D('scorer', `${C}/judging/comp1_H_8`), score({ panelId: 'old', athleteId: '8', apparatus: 'H', required: need, code: 'old', openedBy: 'scorer', openedAt: now() })));
    await no(setDoc(D('scorer', `${C}/judging/comp1_P_9`), score({ athleteId: '9', code: 'old', openedBy: 'scorer', openedAt: now() }))); // new-code panel
});
