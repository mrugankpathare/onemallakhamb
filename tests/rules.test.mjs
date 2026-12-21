// Firestore rules tests. Run from tests/:  npm run test:rules
// (starts the Firestore emulator, runs this file, stops the emulator)
import { test, before, after, beforeEach } from 'node:test';
import fs from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection } from 'firebase/firestore';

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
