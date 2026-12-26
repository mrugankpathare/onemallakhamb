// Firestore rules tests. Run from tests/:  npm run test:rules
// (starts the Firestore emulator, runs this file, stops the emulator)
import { test, before, after, beforeEach } from 'node:test';
import fs from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { deleteField, serverTimestamp, writeBatch, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where } from 'firebase/firestore';

const RULES = fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const ADMIN = RULES.match(/request\.auth\.token\.email == '([^']+)'/)[1]; // single source: the rules file
const BASE = 'artifacts/mallakkhamb/public/data';
const COMP = `${BASE}/competitions/comp1`;
const OTHER = `${BASE}/competitions/comp2`;
const CONFIG = `${COMP}/private/config`;

let env;
const as = (who) => {
    if (who === 'guest') return env.unauthenticatedContext().firestore();
    const users = {
        admin: ['adminUid', ADMIN],
        owner: ['ownerUid', 'owner@example.com'],
        scorer: ['scorerUid', 'Scorer@Example.com'], // mixed case on purpose: rules lower-case it
        club: ['clubUid', 'club@example.com'],
        random: ['randomUid', 'random@example.com'],
        official: ['officialUid', 'Official@Example.com'],
        player: ['playerUid', 'player@example.com'],
    };
    const [uid, email] = users[who];
    return env.authenticatedContext(uid, { email, email_verified: true }).firestore();
};

before(async () => {
    env = await initializeTestEnvironment({
        projectId: 'demo-mallakkhamb',
        firestore: { rules: RULES, host: '127.0.0.1', port: Number((process.env.FIRESTORE_EMULATOR_HOST || ':8080').split(':').pop()) },
    });
});
after(async () => { await env?.cleanup(); });

beforeEach(async () => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        const comp = {
            name: 'Test Cup', ownerId: 'ownerUid', published: true, isArchived: false,
            allAthletes: [{ id: 0, name: 'A', team: 'CLUB', agegroup: 'U-14', gender: 'Boys', scores: { comp1: {} } }],
            competitionState: { 'U-14 / Boys': { phase: 'comp1_scoring' } },
            competitionSettings: { type: 'federation', groups: [] },
        };
        await setDoc(doc(db, COMP), comp);
        await setDoc(doc(db, OTHER), { ...comp, name: 'Other Cup' });
        await setDoc(doc(db, CONFIG), { passcode: '123456', scorers: { 'scorer@example.com': ['U-14 / Boys'] }, scorerEmails: ['scorer@example.com'] });
    });
});

// What the site writes beside one score, so the rules can check that nothing else changed.
const edit = (uid, more = {}) => ({ by: uid, at: serverTimestamp(), i: 0, key: '0|comp1|P', group: 'U-14 / Boys', stage: 'comp1', app: 'P', ...more });
const newComp = (more = {}) => ({ name: 'Mine', organizerName: 'Club', startDate: '2026-01-01', endDate: '2026-01-02', ownerId: 'randomUid', allAthletes: [], competitionState: {}, competitionSettings: { type: 'invitational', groups: [] },
    published: true, isArchived: false, isFeatured: false, official: false, organizerRole: 'coach', level: 'District', state: 'Maharashtra', district: 'Pune', imageUrl: null, ...more });
const removeComp = (db, id, uid) => { const b = writeBatch(db); b.set(doc(db, `${BASE}/deleted_competitions/${id}`), { by: uid, at: serverTimestamp() }); b.delete(doc(db, `${BASE}/competitions/${id}`)); return b.commit(); };
const athletesUpdate = { allAthletes: [{ id: 0, name: 'A', team: 'CLUB', agegroup: 'U-14', gender: 'Boys', scores: { comp1: { P: { averageScore: 8 } } } }] };

// ---------- Guest ----------
test('guest can read a competition (results, registration link)', () => assertSucceeds(getDoc(doc(as('guest'), COMP))));
test('guest cannot read the passcode / scorer list', () => assertFails(getDoc(doc(as('guest'), CONFIG))));
test('guest cannot update a competition', () => assertFails(updateDoc(doc(as('guest'), COMP), athletesUpdate)));

// ---------- Random signed-in user ----------
test('random user cannot change scores', () => assertFails(updateDoc(doc(as('random'), COMP), athletesUpdate)));
test('random user cannot take ownerId', () => assertFails(updateDoc(doc(as('random'), COMP), { ownerId: 'randomUid' })));
test('random user cannot lock / change state', () => assertFails(updateDoc(doc(as('random'), COMP), { competitionState: {} })));
test('random user cannot read the private config', () => assertFails(getDoc(doc(as('random'), CONFIG))));
test('random user cannot add themselves as scorer', () =>
    assertFails(setDoc(doc(as('random'), CONFIG), { passcode: '1', scorers: {}, scorerEmails: ['random@example.com'] })));
test('random user cannot delete a competition', () => assertFails(deleteDoc(doc(as('random'), COMP))));
test('random user can create their own competition', () =>
    assertSucceeds(setDoc(doc(as('random'), `${BASE}/competitions/mine`), newComp())));
test('random user cannot create a competition owned by someone else', () =>
    assertFails(setDoc(doc(as('random'), `${BASE}/competitions/fake`), newComp({ ownerId: 'ownerUid' }))));

// ---------- Club ----------
test('club can submit a registration', async () => {
    const reg = (more) => ({ competitionId: 'comp1', clubName: 'CLUB', athletes: [{ name: 'A' }], submittedBy: 'clubUid', submittedAt: serverTimestamp(), ...more });
    await assertFails(addDoc(collection(as('club'), `${BASE}/registrations`), reg())); // entries are not open yet
    await seed(db => setDoc(doc(db, COMP), { competitionSettings: { registrationConfig: { enabled: true } } }, { merge: true }));
    await assertSucceeds(addDoc(collection(as('club'), `${BASE}/registrations`), reg()));
    await assertFails(addDoc(collection(as('club'), `${BASE}/registrations`), reg({ athletes: [] })));
    await assertFails(addDoc(collection(as('club'), `${BASE}/registrations`), reg({ clubUid: 'someoneElse' })));
    await assertFails(addDoc(collection(as('club'), `${BASE}/registrations`), reg({ competitionId: 'nowhere' })));
});
test('club cannot write athletes into the competition doc', () => assertFails(updateDoc(doc(as('club'), COMP), athletesUpdate)));

// ---------- Invitations ----------
test('the organiser invites a club, its coaches answer, and nobody else sees it', async () => {
    await seedPhase2(); const INV = `${BASE}/invitations`, id = 'comp1_clubUid', ref = (who, i = id) => doc(as(who), `${INV}/${i}`);
    const inv = (o = {}) => ({ competitionId: 'comp1', clubUid: 'clubUid', sentBy: 'ownerUid', sentAt: serverTimestamp(), status: 'sent', ...o });
    await assertFails(setDoc(ref('owner'), inv())); // entries are not open yet
    await seed(db => setDoc(doc(db, COMP), { competitionSettings: { registrationConfig: { enabled: true } } }, { merge: true }));
    for (const o of [{ sentBy: 'randomUid' }, { status: 'entered' }, { message: 'Buy this' }, { clubUid: 'playerUid' }, { competitionId: 'comp2' }]) await assertFails(setDoc(ref('owner'), inv(o)));
    await assertFails(setDoc(ref('owner', 'comp1_playerUid'), inv({ clubUid: 'playerUid' }))); // a player is not a club
    await assertFails(setDoc(ref('random'), inv({ sentBy: 'randomUid' }))); await assertFails(setDoc(ref('club'), inv({ sentBy: 'clubUid' })));
    await assertSucceeds(setDoc(ref('owner'), inv()));
    const mine = (who, field, v) => getDocs(query(collection(as(who), INV), where(field, '==', v)));
    await assertSucceeds(mine('club', 'clubUid', 'clubUid')); await assertSucceeds(mine('owner', 'competitionId', 'comp1'));
    await assertFails(mine('random', 'clubUid', 'clubUid')); await assertFails(mine('random', 'competitionId', 'comp1')); await assertFails(getDocs(collection(as('club'), INV)));
    await assertFails(updateDoc(ref('random'), { status: 'declined' })); await assertFails(updateDoc(ref('club'), { status: 'sent' })); await assertFails(updateDoc(ref('club'), { competitionId: 'comp2' })); await assertFails(deleteDoc(ref('club')));
    await assertSucceeds(updateDoc(ref('club'), { status: 'declined' })); await assertSucceeds(setDoc(ref('owner'), inv())); await assertSucceeds(updateDoc(ref('club'), { status: 'entered' }));
    await assertFails(deleteDoc(ref('random'))); await assertSucceeds(deleteDoc(ref('owner')));
    await assertSucceeds(setDoc(ref('admin'), inv({ sentBy: 'adminUid' })));
});

// ---------- Scorer ----------
test('scorer can read the private config (email case ignored)', () => assertSucceeds(getDoc(doc(as('scorer'), CONFIG))));
test('scorer saves one score of their own category, and nothing beside it', async () => {
    const a = (o = {}) => ({ ...athletesUpdate.allAthletes[0], ...o }), put = (list, e = {}, who = 'scorer') => updateDoc(doc(as(who), COMP), { allAthletes: list, lastEdit: edit('scorerUid', e) });
    await assertFails(updateDoc(doc(as('scorer'), COMP), athletesUpdate)); // without saying which score it is
    for (const o of [{ name: 'X' }, { uid: 'scorerUid' }, { comp1_totalScore: 99 }, { scores: { comp1: { P: { averageScore: 11 } } } }, { scores: { comp1: { P: { averageScore: 8 }, R: { averageScore: 8 } } } }, { scores: { comp1: { P: { averageScore: 8, jScores: [8] } } } }, { scores: { comp1: {}, comp2: { P: { averageScore: 8 } } } }]) await assertFails(put([a(o)]));
    await assertFails(put([])); await assertFails(put([a(), a({ id: 1 })])); await assertFails(put([a()], { i: 1 })); await assertFails(put([a()], { key: '5|comp1|P' })); await assertFails(put([a()], { by: 'ownerUid' })); await assertFails(put([a()], { group: 'U-18 / Boys' }));
    await assertFails(put([a()], {}, 'random'));
    await assertSucceeds(put([a()]));
    // the last athlete of many, and one in the middle
    const many = Array.from({ length: 300 }, (_, i) => a({ id: i, name: `A${i}`, scores: { comp1: { P: { averageScore: 5 }, R: { averageScore: 5 } }, comp2: {}, comp3: {} } })); await seed(db => updateDoc(doc(db, COMP), { allAthletes: many }));
    for (const i of [0, 150, 299]) { const l = structuredClone(many); l[i].scores.comp1.P = { averageScore: 7 }; await assertSucceeds(put(l, { i, key: `${i}|comp1|P` })); many[i] = l[i]; }
    const two = structuredClone(many); two[3].scores.comp1.P = { averageScore: 9 }; two[4].scores.comp1.P = { averageScore: 9 }; await assertFails(put(two, { i: 3, key: '3|comp1|P' })); await assertFails(put(two, { i: 4, key: '4|comp1|P' }));
});
test('scorer of one apparatus, or of a locked category, is held to it', async () => {
    const one = { ...athletesUpdate.allAthletes[0] }, put = (app, stage = 'comp1') => updateDoc(doc(as('scorer'), COMP), { allAthletes: [{ ...one, scores: { comp1: {}, [stage]: { [app]: { averageScore: 8 } } } }], lastEdit: edit('scorerUid', { app, stage, key: `0|${stage}|${app}` }) });
    await seed(db => setDoc(doc(db, CONFIG), { passcode: '', scorers: { 'scorer@example.com': ['U-14 / Boys - Rope'] }, scorerEmails: ['scorer@example.com'] }));
    await assertFails(put('P')); await assertSucceeds(put('R'));
    await seed(db => updateDoc(doc(db, COMP), { allAthletes: [{ ...one, scores: { comp1: {} } }], competitionState: { 'U-14 / Boys': { phase: 'finals_scoring' }, 'U-14 / Boys (Comp 2)': { comp2_locked: false } } }));
    await assertFails(put('R')); await assertSucceeds(put('R', 'comp2'));
    await seed(db => updateDoc(doc(db, COMP), { allAthletes: [{ ...one, scores: { comp1: {} } }], competitionState: { 'U-14 / Boys': { phase: 'finals_scoring' }, 'U-14 / Boys (Comp 2)': { comp2_locked: true } } })); await assertFails(put('R', 'comp2'));
    await seed(db => updateDoc(doc(db, COMP), { competitionSettings: { type: 'invitational' } })); await assertFails(put('R', 'comp3'));
});
test("a scorer's private marks belong to the score saved in the same step", async () => {
    const both = (key) => { const db = as('scorer'), b = writeBatch(db); b.update(doc(db, COMP), { ...athletesUpdate, lastEdit: edit('scorerUid') }); b.set(doc(db, `${COMP}/private/scores`), { marks: { [key]: { jScores: [8] } } }, { merge: true }); return b.commit(); };
    await assertFails(both('9|comp1|P')); await assertSucceeds(both('0|comp1|P')); await assertFails(setDoc(doc(as('scorer'), `${COMP}/private/scores`), { marks: { '0|comp1|P': { jScores: [9] } } }, { merge: true }));
});
test('scorer runs the order and the screen of their category only', async () => {
    const st = (key, v, e = {}) => updateDoc(doc(as('scorer'), COMP), { competitionState: { 'U-14 / Boys': { phase: 'comp1_scoring' }, 'U-18 / Boys': { phase: 'comp1_scoring' }, 'U-14 / Boys (Comp 2)': {}, [key]: v }, lastEdit: { by: 'scorerUid', at: serverTimestamp(), group: key, ...e } });
    await seed(db => updateDoc(doc(db, COMP), { competitionState: { 'U-14 / Boys': { phase: 'comp1_scoring' }, 'U-18 / Boys': { phase: 'comp1_scoring' }, 'U-14 / Boys (Comp 2)': {} } }));
    await assertFails(st('U-14 / Boys', { phase: 'finals_scoring' })); await assertFails(st('U-18 / Boys', { phase: 'comp1_scoring', live: { team: 'T' } })); await assertFails(st('NEW', { live: null })); await assertFails(st('U-14 / Boys', { phase: 'comp1_scoring', live: 'x' }));
    await assertSucceeds(st('U-14 / Boys', { phase: 'comp1_scoring', live: { team: 'T', code: 'P' }, teamOrder: ['T'] })); await assertSucceeds(updateDoc(doc(as('scorer'), COMP), { 'competitionState': { 'U-14 / Boys': { phase: 'comp1_scoring', live: { team: 'T', code: 'P' }, teamOrder: ['T'] }, 'U-18 / Boys': { phase: 'comp1_scoring' }, 'U-14 / Boys (Comp 2)': { live: { team: 'Z' } } }, lastEdit: { by: 'scorerUid', at: serverTimestamp(), group: 'U-14 / Boys (Comp 2)' } }));
});
test('scorer cannot change settings', () => assertFails(updateDoc(doc(as('scorer'), COMP), { competitionSettings: { type: 'invitational' } })));
test('scorer cannot publish', () => assertFails(updateDoc(doc(as('scorer'), COMP), { published: false })));
test('scorer cannot take ownerId', () => assertFails(updateDoc(doc(as('scorer'), COMP), { ownerId: 'scorerUid' })));
test('scorer cannot change the scorer list', () =>
    assertFails(setDoc(doc(as('scorer'), CONFIG), { passcode: '1', scorers: {}, scorerEmails: ['scorer@example.com', 'x@example.com'] })));
test('scorer of comp1 cannot score comp2', () => assertFails(updateDoc(doc(as('scorer'), OTHER), athletesUpdate)));
test('scorer cannot delete', () => assertFails(deleteDoc(doc(as('scorer'), COMP))));

// ---------- Owner ----------
test('owner can save scores and settings', () =>
    assertSucceeds(updateDoc(doc(as('owner'), COMP), { ...athletesUpdate, competitionSettings: { type: 'federation', groups: [] }, published: false })));
test('owner can import entries (allAthletes + importedRegistrations)', () =>
    assertSucceeds(updateDoc(doc(as('owner'), COMP), { ...athletesUpdate, importedRegistrations: ['r1'] })));
test('owner cannot hand ownerId to someone else', () => assertFails(updateDoc(doc(as('owner'), COMP), { ownerId: 'randomUid' })));
test('owner can read and change the private config', async () => {
    await assertSucceeds(getDoc(doc(as('owner'), CONFIG)));
    await assertSucceeds(setDoc(doc(as('owner'), CONFIG), { passcode: '654321', scorers: {}, scorerEmails: [] }));
});
test('owner cannot put other fields in the private config', () =>
    assertFails(setDoc(doc(as('owner'), CONFIG), { passcode: '1', scorers: {}, scorerEmails: [], ownerId: 'x' })));
test('owner can create the private config right after creating a competition', async () => {
    const db = as('owner');
    await assertSucceeds(setDoc(doc(db, `${BASE}/competitions/new1`), newComp({ ownerId: 'ownerUid' })));
    await assertSucceeds(setDoc(doc(db, `${BASE}/competitions/new1/private/config`), { passcode: '111111', scorers: {}, scorerEmails: [] }));
});
test('owner can delete their competition and its private config', async () => {
    await assertSucceeds(deleteDoc(doc(as('owner'), CONFIG)));
    await assertFails(deleteDoc(doc(as('owner'), COMP))); // the id has to go on the list of used ids
    await assertSucceeds(removeComp(as('owner'), 'comp1', 'ownerUid'));
});

// ---------- Admin ----------
test('admin can update anything, including ownerId', () =>
    assertSucceeds(updateDoc(doc(as('admin'), COMP), { ownerId: 'someoneElse', published: false })));
test('admin can read and write the private config', async () => {
    await assertSucceeds(getDoc(doc(as('admin'), CONFIG)));
    await assertSucceeds(setDoc(doc(as('admin'), CONFIG), { passcode: '1', scorers: {}, scorerEmails: [] }));
});
test('admin can edit global_settings (banner)', () =>
    assertSucceeds(setDoc(doc(as('admin'), `${BASE}/competitions/global_settings`), { bannerTexts: ['x'] }, { merge: true })));
test('random user cannot edit global_settings', () =>
    assertFails(setDoc(doc(as('random'), `${BASE}/competitions/global_settings`), { bannerTexts: ['x'] }, { merge: true })));


// ======================= Phase 2 =======================
const USERS = `${BASE}/users`;
const REGS = `${BASE}/registrations`;
const seed = (fn) => env.withSecurityRulesDisabled(async (ctx) => fn(ctx.firestore()));
const seedPhase2 = () => seed(async (db) => {
    await setDoc(doc(db, `${USERS}/clubUid`), { role: 'team', name: 'VIDYAMANDIR DAHISAR', email: 'club@example.com', roster: [], pendingRequests: [] });
    await setDoc(doc(db, `${USERS}/playerUid`), { role: 'player', name: 'Asha Patil', email: 'player@example.com', team: 'VIDYAMANDIR DAHISAR', teamStatus: 'pending' });
    await setDoc(doc(db, `${USERS}/randomUid`), { role: 'player', name: 'R', email: 'random@example.com' });
    await setDoc(doc(db, `${USERS}/officialUid`), { role: 'player', name: 'O', email: 'official@example.com' });
    await setDoc(doc(db, `${BASE}/admin_roles/official@example.com`), { email: 'official@example.com', role: 'national_admin', state: '', district: '' });
    await setDoc(doc(db, `${REGS}/reg1`), { competitionId: 'comp1', clubName: 'VIDYAMANDIR DAHISAR', submittedBy: 'clubUid', athletes: [{ name: 'A', dob: '2014-01-01' }] });
    await setDoc(doc(db, `${REGS}/orphan`), { competitionId: 'gone', clubName: 'VIDYAMANDIR DAHISAR', submittedBy: 'clubUid', athletes: [] });
    await setDoc(doc(db, `${BASE}/pre_registered_teams/club@example.com`), { teamName: 'X', roster: [] });
    await setDoc(doc(db, `${BASE}/link_requests/req1`), { requesterUid: 'playerUid', team: 'VIDYAMANDIR DAHISAR B', teamKey: 'vidyamandir dahisar b', status: 'pending', compId: 'comp1' });
    await setDoc(doc(db, `${BASE}/link_requests/req2`), { requesterUid: 'playerUid', team: 'OTHER CLUB', teamKey: 'other club', status: 'pending', compId: 'comp1' });
});

// 2.1 roles
test('2.1 user cannot make themselves national_admin', async () => { await seedPhase2(); await assertFails(setDoc(doc(as('random'), `${USERS}/randomUid`), { role: 'national_admin' }, { merge: true })); });
test('2.1 new user cannot create a profile as state_admin', () => assertFails(setDoc(doc(as('random'), `${USERS}/randomUid`), { role: 'state_admin', name: 'R' })));
test('2.1 new user can create a profile as player or coach, never as a club', async () => {
    await assertSucceeds(setDoc(doc(as('random'), `${USERS}/randomUid`), { role: 'coach', name: 'R' }));
    await assertFails(setDoc(doc(as('random'), `${USERS}/randomUid`), { role: 'team', name: 'VIDYAMANDIR DAHISAR' }, { merge: true })); await assertFails(setDoc(doc(as('player'), `${USERS}/playerUid`), { role: 'team', name: 'X' }));
    await seedPhase2(); await assertSucceeds(setDoc(doc(as('club'), `${USERS}/clubUid`), { role: 'team', address: 'Road 1' }, { merge: true })); // an older club login saves its profile
});
test('2.1 user can edit other profile fields without touching role', async () => { await seedPhase2(); await assertSucceeds(setDoc(doc(as('official'), `${USERS}/officialUid`), { mobile: '1' }, { merge: true })); });
test('2.1 legacy self-set official role may stay while other fields change', async () => {
    await seed(db => setDoc(doc(db, `${USERS}/randomUid`), { role: 'national_admin', name: 'R' }));
    await assertSucceeds(setDoc(doc(as('random'), `${USERS}/randomUid`), { name: 'R2' }, { merge: true }));
});
test('2.1 admin can set any role', async () => { await seedPhase2(); await assertSucceeds(setDoc(doc(as('admin'), `${USERS}/randomUid`), { role: 'district_admin' }, { merge: true })); });
test('2.1 user cannot assign themselves in admin_roles', () => assertFails(setDoc(doc(as('random'), `${BASE}/admin_roles/random@example.com`), { email: 'random@example.com', role: 'national_admin' })));
test('2.1 official can read their own admin_roles doc (mixed-case login email)', async () => { await seedPhase2(); await assertSucceeds(getDoc(doc(as('official'), `${BASE}/admin_roles/official@example.com`))); });
test('2.1 assigned national official can read a player profile', async () => { await seedPhase2(); await assertSucceeds(getDoc(doc(as('official'), `${USERS}/playerUid`))); });
test('2.1 unassigned user cannot read a player profile', async () => { await seedPhase2(); await assertFails(getDoc(doc(as('random'), `${USERS}/playerUid`))); });

// 2.2 registrations
test('2.2 club reads its own registration', async () => { await seedPhase2(); await assertSucceeds(getDoc(doc(as('club'), `${REGS}/reg1`))); });
test('2.2 club queries its own registrations for a competition', async () => {
    await seedPhase2();
    await assertSucceeds(getDocs(query(collection(as('club'), REGS), where('competitionId', '==', 'comp1'), where('submittedBy', '==', 'clubUid'))));
});
test('2.2 random user cannot read a registration', async () => { await seedPhase2(); await assertFails(getDoc(doc(as('random'), `${REGS}/reg1`))); });
test('2.2 guest cannot read a registration', async () => { await seedPhase2(); await assertFails(getDoc(doc(as('guest'), `${REGS}/reg1`))); });
test('2.2 scorer cannot read a registration', async () => { await seedPhase2(); await assertFails(getDoc(doc(as('scorer'), `${REGS}/reg1`))); });
test('2.2 owner reads registrations for their competition (import query)', async () => {
    await seedPhase2();
    await assertSucceeds(getDocs(query(collection(as('owner'), REGS), where('competitionId', '==', 'comp1'))));
});
test('2.2 owner cannot list another competition\'s registrations', async () => {
    await seedPhase2();
    await assertFails(getDocs(query(collection(as('owner'), REGS), where('competitionId', '==', 'gone'))));
});
test('2.2 nobody can list all registrations except admin', async () => {
    await seedPhase2();
    await assertFails(getDocs(collection(as('club'), REGS)));
    await assertSucceeds(getDocs(collection(as('admin'), REGS)));
});
test('2.2 registration must be submitted as yourself', () =>
    assertFails(addDoc(collection(as('random'), REGS), { competitionId: 'comp1', clubName: 'X', athletes: [], submittedBy: 'clubUid' })));
test('2.2 club cannot change a registration after sending', async () => { await seedPhase2(); await assertFails(updateDoc(doc(as('club'), `${REGS}/reg1`), { clubName: 'Y' })); });

// 2.2 pre_registered_teams
test('2.2 random user cannot read or write pre-registered teams', async () => {
    await seedPhase2();
    await assertFails(getDoc(doc(as('random'), `${BASE}/pre_registered_teams/club@example.com`)));
    await assertFails(setDoc(doc(as('owner'), `${BASE}/pre_registered_teams/x@example.com`), { teamName: 'X', roster: [] }));
});
test('2.2 club reads and clears its own pre-registration', async () => {
    await seedPhase2();
    await assertSucceeds(getDoc(doc(as('club'), `${BASE}/pre_registered_teams/club@example.com`)));
    await assertSucceeds(deleteDoc(doc(as('club'), `${BASE}/pre_registered_teams/club@example.com`)));
});
test('2.2 club cannot rewrite its own pre-registration', async () => { await seedPhase2(); await assertFails(setDoc(doc(as('club'), `${BASE}/pre_registered_teams/club@example.com`), { teamName: 'Y' })); });
test('2.2 admin writes pre-registered teams', () => assertSucceeds(setDoc(doc(as('admin'), `${BASE}/pre_registered_teams/x@example.com`), { teamName: 'X', roster: [] })));

// 2.2 link_requests
test('2.2 requester can update their own link request', async () => { await seedPhase2(); await assertSucceeds(updateDoc(doc(as('player'), `${BASE}/link_requests/req1`), { status: 'rejected', decidedBy: 'player@example.com', decidedAt: serverTimestamp() })); });
test('2.2 club decides a request for its B team', async () => { await seedPhase2(); await assertSucceeds(updateDoc(doc(as('club'), `${BASE}/link_requests/req1`), { status: 'approved', decidedBy: 'club@example.com', decidedAt: serverTimestamp() })); });
test('2.2 a decision carries the name and time of who made it', async () => { await seedPhase2(); const put = (o) => updateDoc(doc(as('club'), `${BASE}/link_requests/req1`), { status: 'approved', decidedBy: 'club@example.com', decidedAt: serverTimestamp(), ...o }); await assertFails(put({ decidedBy: 'admin@example.com' })); await assertFails(put({ decidedAt: 1 })); await assertSucceeds(put({})); });
test('2.2 club cannot decide another club\'s request', async () => { await seedPhase2(); await assertFails(updateDoc(doc(as('club'), `${BASE}/link_requests/req2`), { status: 'approved' })); });
test('2.2 random user cannot decide a request', async () => { await seedPhase2(); await assertFails(updateDoc(doc(as('random'), `${BASE}/link_requests/req1`), { status: 'approved' })); });
test('2.2 requester cannot rewrite the claimed athlete', async () => { await seedPhase2(); await assertFails(updateDoc(doc(as('player'), `${BASE}/link_requests/req1`), { athleteId: 99 })); });
test('2.2 admin can update any request', async () => { await seedPhase2(); await assertSucceeds(updateDoc(doc(as('admin'), `${BASE}/link_requests/req2`), { status: 'approved' })); });

// 2.2 / 2.3 audit_logs
const entry = (uid) => ({ action: 'SCORE_SAVED', timestamp: Date.now(), userId: uid, performedBy: uid === 'scorerUid' ? 'Scorer@Example.com' : 'owner@example.com', details: '', competitionId: 'comp1' });
test('2.3 audit entry must carry your own uid', async () => {
    await assertSucceeds(addDoc(collection(as('scorer'), `${BASE}/audit_logs`), entry('scorerUid')));
    await assertFails(addDoc(collection(as('scorer'), `${BASE}/audit_logs`), entry('ownerUid')));
    await assertFails(addDoc(collection(as('guest'), `${BASE}/audit_logs`), entry('x')));
});
test('2.3 audit entry needs an action and a numeric time', async () => {
    await assertFails(addDoc(collection(as('owner'), `${BASE}/audit_logs`), { userId: 'ownerUid', timestamp: Date.now() }));
    await assertFails(addDoc(collection(as('owner'), `${BASE}/audit_logs`), { userId: 'ownerUid', action: 'X', timestamp: 'now' }));
});
test('2.3 audit log is append-only and admin-read', async () => {
    await seed(db => setDoc(doc(db, `${BASE}/audit_logs/l1`), entry('ownerUid')));
    await assertFails(updateDoc(doc(as('owner'), `${BASE}/audit_logs/l1`), { action: 'Y' }));
    await assertFails(deleteDoc(doc(as('admin'), `${BASE}/audit_logs/l1`)));
    await assertFails(getDoc(doc(as('owner'), `${BASE}/audit_logs/l1`)));
    await assertSucceeds(getDoc(doc(as('admin'), `${BASE}/audit_logs/l1`)));
});

// 2.4 delete with registrations
test('2.4 owner can delete their competition\'s registrations', async () => { await seedPhase2(); await assertSucceeds(deleteDoc(doc(as('owner'), `${REGS}/reg1`))); });
test('2.4 club cannot delete registrations', async () => { await seedPhase2(); await assertFails(deleteDoc(doc(as('club'), `${REGS}/reg1`))); });
test('2.4 admin can delete orphaned registrations', async () => { await seedPhase2(); await assertSucceeds(deleteDoc(doc(as('admin'), `${REGS}/orphan`))); });

// 2.6 cross-account profile writes
test('2.6 organiser cannot create a placeholder profile', () =>
    assertFails(addDoc(collection(as('owner'), USERS), { isPlaceholder: true, name: 'P', role: 'player' })));
test('2.6 admin can create a placeholder profile', () =>
    assertSucceeds(addDoc(collection(as('admin'), USERS), { isPlaceholder: true, name: 'P', role: 'player' })));
test('2.6 club cannot write a player profile', async () => { await seedPhase2(); await assertFails(setDoc(doc(as('club'), `${USERS}/playerUid`), { teamStatus: 'removed' }, { merge: true })); });
test('2.6 club cannot look players up by email', async () => {
    await seedPhase2();
    await assertFails(getDocs(query(collection(as('club'), USERS), where('email', '==', 'player@example.com'))));
});
test('2.6 a join request no longer goes in the club document, which everyone can read', async () => {
    await seedPhase2();
    await assertFails(setDoc(doc(as('player'), `${USERS}/clubUid`), { pendingRequests: [{ name: 'Asha Patil', email: 'player@example.com' }] }, { merge: true }));
});
test('2.6 player cannot touch a club roster or add two requests', async () => {
    await seedPhase2();
    await assertFails(setDoc(doc(as('player'), `${USERS}/clubUid`), { roster: [{ name: 'Me' }] }, { merge: true }));
    await assertFails(setDoc(doc(as('player'), `${USERS}/clubUid`), { pendingRequests: [{ email: 'a' }, { email: 'b' }] }, { merge: true }));
});
test('2.6 join-request allowance does not apply to player profiles', async () => {
    await seedPhase2();
    await assertFails(setDoc(doc(as('random'), `${USERS}/playerUid`), { pendingRequests: [{ email: 'a' }] }, { merge: true }));
});
test('2.6 club manages its own athletes', async () => {
    await seedPhase2();
    await assertSucceeds(setDoc(doc(as('club'), `${USERS}/clubUid`), { athletes: [{ k: 'a', name: 'Asha Patil' }], roster: deleteField(), pendingRequests: deleteField() }, { merge: true }));
});

// ---------- After the security audit ----------
test('an email counts only when the provider has checked it', async () => {
    const un = (uid, email) => env.authenticatedContext(uid, { email, email_verified: false }).firestore();
    await seedPhase2();
    await assertFails(updateDoc(doc(un('x', ADMIN), COMP), { name: 'Hacked' })); await assertFails(getDoc(doc(un('x', 'scorer@example.com'), CONFIG)));
    await assertFails(getDoc(doc(un('x', 'player@example.com'), `${USERS}/playerUid`))); await assertFails(getDoc(doc(un('x', 'club@example.com'), `${BASE}/pre_registered_teams/club@example.com`)));
});
test('who may create what: clubs invitationals, associations official events in their own place', async () => {
    await seedPhase2(); let n = 0; const make = (who, uid, more) => setDoc(doc(as(who), `${BASE}/competitions/made${n++}`), newComp({ ownerId: uid, ...more }));
    for (const o of [{ official: true }, { isFeatured: true }, { competitionSettings: { type: 'federation' } }, { competitionSettings: { type: 'invitational', mode: 'scorebook' } }, { organizerRole: 'admin' }, { name: 'x'.repeat(201) }, { name: 5 }, { allAthletes: {} }, { published: 'yes' }]) await assertFails(make('random', 'randomUid', o));
    await assertSucceeds(make('random', 'randomUid', {})); await assertSucceeds(make('official', 'officialUid', { official: true, organizerRole: 'national_admin', competitionSettings: { type: 'federation' } }));
    await seed(db => setDoc(doc(db, `${BASE}/admin_roles/official@example.com`), { email: 'official@example.com', role: 'district_admin', state: 'Maharashtra', district: 'Pune' }));
    const dist = { official: true, organizerRole: 'district_admin', competitionSettings: { type: 'federation' } };
    await assertSucceeds(make('official', 'officialUid', dist)); for (const o of [{ district: 'Nashik' }, { level: 'National' }, { organizerRole: 'national_admin' }]) await assertFails(make('official', 'officialUid', { ...dist, ...o }));
});
test('an owner cannot make their event official, featured or of another kind', async () => {
    for (const o of [{ official: true }, { isFeatured: true }, { organizerRole: 'admin' }, { competitionSettings: { type: 'scorebook' } }, { competitionSettings: { type: 'federation', mode: 'scorebook' } }, { allAthletes: 'x' }, { name: 7 }]) await assertFails(updateDoc(doc(as('owner'), COMP), o));
    await assertSucceeds(updateDoc(doc(as('owner'), COMP), { name: 'New name', level: 'State' }));
});
test("a deleted competition's id cannot be used again", async () => {
    await seed(db => setDoc(doc(db, `${COMP}/private/dobs`), { dobs: { 0: '2014-01-01' } }));
    await assertFails(setDoc(doc(as('random'), `${BASE}/deleted_competitions/comp1`), { by: 'randomUid', at: serverTimestamp() })); await assertFails(setDoc(doc(as('owner'), `${BASE}/deleted_competitions/comp1`), { by: 'ownerUid', at: serverTimestamp() }));
    await assertSucceeds(removeComp(as('owner'), 'comp1', 'ownerUid')); await assertFails(setDoc(doc(as('random'), COMP), newComp()));
    await seed(async db => { await deleteDoc(doc(db, OTHER)); await setDoc(doc(db, `${OTHER}/private/scores`), { marks: {} }); }); await assertFails(setDoc(doc(as('random'), OTHER), newComp())); // deleted before the list existed
});
test("nobody writes another person's email, or the admin's marks, on their own profile", async () => {
    const mine = (o) => setDoc(doc(as('random'), `${USERS}/randomUid`), { role: 'player', name: 'R', ...o });
    for (const o of [{ email: 'player@example.com' }, { isPlaceholder: true }, { mergedInto: 'playerUid' }, { name: 'x'.repeat(400) }]) await assertFails(mine(o));
    await assertSucceeds(mine({ email: 'random@example.com', isPlaceholder: false })); await assertFails(updateDoc(doc(as('random'), `${USERS}/randomUid`), { email: 'player@example.com' })); await assertFails(updateDoc(doc(as('random'), `${USERS}/randomUid`), { mergedInto: 'x' }));
});
test('inbox, audit log and link requests take only their own fields, under your own name', async () => {
    const inbox = (o, id = 'randomUid_1') => setDoc(doc(as('random'), `${BASE}/admin_inbox/${id}`), { userId: 'randomUid', userName: 'R', userEmail: 'random@example.com', message: 'Hi', createdAt: serverTimestamp(), ...o });
    for (const o of [{ userEmail: 'player@example.com' }, { userId: 'x' }, { message: 'x'.repeat(2001) }, { html: 'x' }]) await assertFails(inbox(o));
    await assertSucceeds(inbox()); await assertFails(inbox()); for (const id of ['randomUid_6', 'playerUid_1', 'free']) await assertFails(inbox({}, id));
    await assertFails(addDoc(collection(as('guest'), `${BASE}/admin_inbox`), { message: 'x' }));
    const log = (o) => addDoc(collection(as('scorer'), `${BASE}/audit_logs`), { ...entry('scorerUid'), ...o });
    for (const o of [{ performedBy: 'owner@example.com' }, { details: 'x'.repeat(4001) }, { more: 1 }, { timestamp: Date.now() + 1e10 }, { timestamp: 1 }]) await assertFails(log(o));
    await seedPhase2(); await assertFails(updateDoc(doc(as('player'), `${BASE}/link_requests/req1`), { status: 'approved' }));
});
test('an older club cannot be deleted by its login once somebody else is head coach', async () => {
    await seedPhase2(); await seed(db => updateDoc(doc(db, `${USERS}/clubUid`), { headEmail: 'owner@example.com' })); await assertFails(deleteDoc(doc(as('club'), `${USERS}/clubUid`))); await assertSucceeds(deleteDoc(doc(as('player'), `${USERS}/playerUid`)));
});
