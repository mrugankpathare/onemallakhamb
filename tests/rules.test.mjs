// Firestore rules tests. Run from tests/:  npm run test:rules
// (starts the Firestore emulator, runs this file, stops the emulator)
import { test, before, after, beforeEach } from 'node:test';
import fs from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { deleteField, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where } from 'firebase/firestore';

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
    return env.authenticatedContext(uid, { email }).firestore();
};

before(async () => {
    env = await initializeTestEnvironment({
        projectId: 'demo-mallakkhamb',
        firestore: { rules: RULES, host: '127.0.0.1', port: 8080 },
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
    assertSucceeds(setDoc(doc(as('random'), `${BASE}/competitions/mine`), { name: 'Mine', ownerId: 'randomUid' })));
test('random user cannot create a competition owned by someone else', () =>
    assertFails(setDoc(doc(as('random'), `${BASE}/competitions/fake`), { name: 'Fake', ownerId: 'ownerUid' })));

// ---------- Club ----------
test('club can submit a registration', () =>
    assertSucceeds(addDoc(collection(as('club'), `${BASE}/registrations`), { competitionId: 'comp1', clubName: 'CLUB', athletes: [], submittedBy: 'clubUid' })));
test('club cannot write athletes into the competition doc', () => assertFails(updateDoc(doc(as('club'), COMP), athletesUpdate)));

// ---------- Scorer ----------
test('scorer can read the private config (email case ignored)', () => assertSucceeds(getDoc(doc(as('scorer'), CONFIG))));
test('scorer can save scores', () => assertSucceeds(updateDoc(doc(as('scorer'), COMP), athletesUpdate)));
test('scorer can update live / scoring state', () =>
    assertSucceeds(setDoc(doc(as('scorer'), COMP), { competitionState: { 'U-14 / Boys': { live: 0 } } }, { merge: true })));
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
    await assertSucceeds(setDoc(doc(db, `${BASE}/competitions/new1`), { name: 'New', ownerId: 'ownerUid' }));
    await assertSucceeds(setDoc(doc(db, `${BASE}/competitions/new1/private/config`), { passcode: '111111', scorers: {}, scorerEmails: [] }));
});
test('owner can delete their competition and its private config', async () => {
    await assertSucceeds(deleteDoc(doc(as('owner'), CONFIG)));
    await assertSucceeds(deleteDoc(doc(as('owner'), COMP)));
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
test('2.2 requester can update their own link request', async () => { await seedPhase2(); await assertSucceeds(updateDoc(doc(as('player'), `${BASE}/link_requests/req1`), { status: 'rejected' })); });
test('2.2 club decides a request for its B team', async () => { await seedPhase2(); await assertSucceeds(updateDoc(doc(as('club'), `${BASE}/link_requests/req1`), { status: 'approved', decidedBy: 'club@example.com' })); });
test('2.2 club cannot decide another club\'s request', async () => { await seedPhase2(); await assertFails(updateDoc(doc(as('club'), `${BASE}/link_requests/req2`), { status: 'approved' })); });
test('2.2 random user cannot decide a request', async () => { await seedPhase2(); await assertFails(updateDoc(doc(as('random'), `${BASE}/link_requests/req1`), { status: 'approved' })); });
test('2.2 requester cannot rewrite the claimed athlete', async () => { await seedPhase2(); await assertFails(updateDoc(doc(as('player'), `${BASE}/link_requests/req1`), { athleteId: 99 })); });
test('2.2 admin can update any request', async () => { await seedPhase2(); await assertSucceeds(updateDoc(doc(as('admin'), `${BASE}/link_requests/req2`), { status: 'approved' })); });

// 2.2 / 2.3 audit_logs
const entry = (uid) => ({ action: 'SCORE_SAVED', timestamp: Date.now(), userId: uid, details: '', competitionId: 'comp1' });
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
