// Firestore rules tests for player IDs, coaches and moved dates of birth.  npm run test:rules
import { test, before, after, beforeEach } from 'node:test';
import fs from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { deleteField, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, query, where, serverTimestamp } from 'firebase/firestore';

const RULES = fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const ADMIN = RULES.match(/request\.auth\.token\.email == '([^']+)'/)[1];
const BASE = 'artifacts/mallakkhamb/public/data', ID = 'OM-MA-PUN-ABC234', P = `${BASE}/player_ids`;
let env;
const as = (who) => (who === 'guest' ? env.unauthenticatedContext() : env.authenticatedContext(who, { email: who === 'admin' ? ADMIN : `${who}@example.com`, email_verified: true })).firestore();
const idDoc = (o = {}) => ({ pid: `p_${o.createdBy || 'club'}_ABCDEFGHJKLMNPQR`, name: 'Rohan Patil', first: 'rohan', last: 'patil', dob: '2013-05-04', gender: 'Boys', team: 'SAMARTH', clubUid: 'club', sharedName: false, claimedBy: null, claimedAt: null, createdBy: 'club', createdAt: serverTimestamp(), ...o });
const player = (o = {}) => ({ role: 'player', fname: 'Rohan', fathername: 'Suresh', lname: 'Patil', name: 'Rohan Suresh Patil', dob: '2013-05-04', ...o });
const claim = (who, id = ID, o = {}) => updateDoc(doc(as(who), P, id), { claimedBy: who, claimedAt: serverTimestamp(), ...o });

before(async () => { env = await initializeTestEnvironment({ projectId: 'demo-mallakkhamb', firestore: { rules: RULES, host: '127.0.0.1', port: Number((process.env.FIRESTORE_EMULATOR_HOST || ':8080').split(':').pop()) } }); });
after(() => env?.cleanup());
beforeEach(async () => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (c) => {
        const db = c.firestore(), u = (id, d) => setDoc(doc(db, `${BASE}/users`, id), d);
        await u('club', { role: 'team', name: 'SAMARTH', coachEmails: ['coach@example.com'], roster: [{ name: 'Rohan Patil', dob: '2013-05-04' }] });
        await u('rival', { role: 'team', name: 'SHIVAJI', roster: [] });
        await u('coach', { role: 'coach', name: 'C' }); await u('nosy', { role: 'coach', name: 'N' });
        await u('rohan', player()); await u('twin', player()); await u('wrongdob', player({ dob: '2013-05-05' })); await u('wrongname', player({ fname: 'Rahul' }));
        await setDoc(doc(db, P, ID), idDoc());
        await setDoc(doc(db, `${BASE}/competitions/c1`), { name: 'Cup', ownerId: 'owner', allAthletes: [], competitionSettings: { registrationConfig: { enabled: true } } });
    });
});

test('club, its coach and the admin create IDs; nobody else can', async () => {
    for (const [i, w] of ['club', 'coach', 'admin'].entries()) await assertSucceeds(setDoc(doc(as(w), P, `OM-MA-PUN-NEW22${i + 2}`), idDoc({ createdBy: w })));
    for (const w of ['rival', 'nosy', 'rohan', 'guest']) await assertFails(setDoc(doc(as(w), P, 'OM-MA-PUN-NEW229'), idDoc({ createdBy: w })));
});
test("an ID carries its maker's own mark and names their own club", async () => {
    const make = (o, w = 'coach') => setDoc(doc(as(w), P, 'OM-MA-PUN-NEW229'), idDoc({ createdBy: w, ...o }));
    for (const o of [{ pid: 'p_club_ABCDEFGHJKLMNPQR' }, { pid: 'p_rohan_ABCDEFGHJKLMNPQR' }, { pid: 'p_ABCDEFGHJKLMNP' }, { team: 'SHIVAJI' }]) await assertFails(make(o));
    await assertSucceeds(make({})); await assertFails(updateDoc(doc(as('coach'), P, 'OM-MA-PUN-NEW229'), { team: 'SHIVAJI' }));
});
test('a coach leaves a competition out of the club statistics; the list has a limit', async () => {
    await assertSucceeds(updateDoc(club('coach'), { hiddenComps: ['c1'] })); await assertFails(updateDoc(club('nosy'), { hiddenComps: ['c1'] })); await assertFails(updateDoc(club('coach'), { hiddenComps: Array(201).fill('c') })); await assertFails(updateDoc(club('coach'), { hiddenComps: 'c1' }));
});
test('a new club gets players\' details and decides results only after the admin confirms it', async () => {
    const id = 'club_NEW CLUB', at = (w) => club(w, id), ask = { name: 'Rohan Patil', dob: '2013-05-04', gender: 'Boys', email: 'rohan@example.com', requestedAt: 1 }, join = () => setDoc(doc(as('rohan'), `${BASE}/users/${id}/requests/rohan`), ask);
    await assertFails(setDoc(at('nosy'), newClub('nosy', 'NEW CLUB', { confirmed: true }))); { const { confirmed, ...rest } = newClub('nosy', 'NEW CLUB'); await assertFails(setDoc(at('nosy'), rest)); }
    await assertSucceeds(setDoc(at('nosy'), newClub('nosy', 'NEW CLUB'))); await assertFails(updateDoc(at('nosy'), { confirmed: true })); await assertFails(updateDoc(at('nosy'), { confirmed: deleteField() }));
    await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), `${BASE}/link_requests/n`), { requesterUid: 'rohan', teamKey: 'new club', status: 'pending' }));
    const decide = () => updateDoc(doc(as('nosy'), `${BASE}/link_requests/n`), { status: 'approved', decidedBy: 'nosy@example.com', decidedAt: serverTimestamp(), clubUid: id });
    await assertFails(join()); await assertFails(decide()); await assertSucceeds(updateDoc(at('admin'), { confirmed: true })); await assertSucceeds(join()); await assertSucceeds(decide());
});
test('an older club that takes another name has to be confirmed again', async () => {
    await assertFails(updateDoc(club('club'), { name: 'SHIVAJI' })); await assertFails(updateDoc(club('club'), { confirmed: false })); await assertSucceeds(updateDoc(club('club'), { name: 'Samarth' }));
    await assertSucceeds(updateDoc(club('club'), { name: 'OTHER', confirmed: false })); await assertFails(updateDoc(club('club'), { confirmed: true }));
});
test('an ID must be well formed and start unclaimed', async () => {
    await assertFails(setDoc(doc(as('club'), P, 'hello'), idDoc()));
    await assertFails(setDoc(doc(as('club'), P, 'OM-MA-PUN-NEW229'), idDoc({ claimedBy: 'rohan' })));
    await assertFails(setDoc(doc(as('club'), P, 'OM-MA-PUN-NEW229'), idDoc({ dob: '' })));
    await assertFails(setDoc(doc(as('club'), P, 'OM-MA-PUN-NEW229'), idDoc({ extra: 1 })));
});
test('only the club, its coach and the admin can look an ID up', async () => {
    for (const w of ['club', 'coach', 'admin']) await assertSucceeds(getDoc(doc(as(w), P, ID)));
    for (const w of ['rival', 'nosy', 'rohan', 'guest']) { await assertFails(getDoc(doc(as(w), P, ID))); await assertFails(getDocs(collection(as(w), P))); }
    for (const w of ['club', 'coach']) await assertSucceeds(getDocs(query(collection(as(w), P), where('clubUid', '==', 'club'))));
    await assertFails(getDocs(query(collection(as('nosy'), P), where('clubUid', '==', 'club'))));
});
test('a player with the same name and date of birth claims it once', async () => {
    await assertSucceeds(claim('rohan')); await assertSucceeds(getDoc(doc(as('rohan'), P, ID)));
    await assertSucceeds(getDocs(query(collection(as('rohan'), P), where('claimedBy', '==', 'rohan'))));
    await assertFails(claim('twin')); await assertFails(getDoc(doc(as('twin'), P, ID)));
});
test('a wrong name, wrong date of birth, no profile or unknown ID is refused', async () => {
    for (const w of ['wrongdob', 'wrongname', 'stranger', 'guest', 'rival']) await assertFails(claim(w));
    await assertFails(claim('rohan', 'OM-MA-PUN-ZZZZZZ'));
});
test('a claim changes nothing else and cannot be made for someone else', async () => {
    await assertFails(claim('rohan', ID, { name: 'X Y' })); await assertFails(claim('rohan', ID, { claimedBy: 'twin' })); await assertFails(claim('rohan', ID, { claimedAt: null }));
});
test('the club corrects an unclaimed ID, but cannot change, free or delete a claimed one', async () => {
    const ref = doc(as('club'), P, ID);
    await assertSucceeds(updateDoc(ref, { name: 'Rohan Patel', last: 'patel' })); await assertSucceeds(updateDoc(ref, { name: 'Rohan Patil', last: 'patil' }));
    await assertFails(updateDoc(ref, { pid: 'p_ZZZZZZZZZZZZZZ' })); await assertFails(updateDoc(ref, { claimedBy: 'rohan' })); await assertFails(updateDoc(doc(as('rival'), P, ID), { name: 'X Y' }));
    await claim('rohan');
    await assertFails(updateDoc(ref, { name: 'X Y' })); await assertFails(updateDoc(ref, { claimedBy: null })); await assertSucceeds(updateDoc(ref, { sharedName: true })); await assertFails(deleteDoc(ref));
});
const club = (w, id = 'club') => doc(as(w), `${BASE}/users`, id), REG = `${BASE}/registrations`;
const newClub = (who, name, o = {}) => ({ role: 'team', name, headEmail: `${who}@example.com`, headCoachName: 'X', coachEmails: [], coachRequests: [], athletes: [], state: 'Maharashtra', district: 'Pune', country: 'India', createdBy: who, createdAt: serverTimestamp(), confirmed: false, ...o });
const ask = (who, o = {}) => ({ name: 'N', email: `${who}@example.com`, at: 1, ...o });
test('every coach adds, corrects and removes athletes; an outsider cannot', async () => {
    const two = [{ k: 'a', name: 'Rohan Patil' }, { k: 'b', name: 'Om Rao' }];
    await assertFails(updateDoc(club('nosy'), { athletes: two })); await assertSucceeds(updateDoc(club('coach'), { athletes: two })); await assertSucceeds(updateDoc(club('coach'), { athletes: two.slice(1)}));
    await assertSucceeds(updateDoc(club('club'), { athletes: [] })); await assertFails(updateDoc(club('coach'), { athletes: 'x' }));
});
test('only the head coach decides who has access', async () => {
    for (const w of ['coach', 'nosy']) for (const d of [{ coachEmails: ['coach@example.com', 'nosy@example.com'] }, { headEmail: `${w}@example.com` }, { name: 'X' }, { coachRequests: [] }]) await assertFails(updateDoc(club(w), d));
    await assertSucceeds(updateDoc(club('club'), { coachEmails: [] })); await assertFails(updateDoc(club('coach'), { athletes: [] })); await assertFails(getDoc(doc(as('coach'), P, ID)));
});
test('a coach can leave, and take nobody else along', async () => {
    await updateDoc(club('club'), { coachEmails: ['coach@example.com', 'nosy@example.com'] });
    await assertFails(updateDoc(club('coach'), { coachEmails: [] })); await assertFails(updateDoc(club('coach'), { coachEmails: ['coach@example.com'] })); await assertSucceeds(updateDoc(club('coach'), { coachEmails: ['nosy@example.com'] }));
});
test('the head coach hands over to a coach of the club; the old login then follows the same rules', async () => {
    await assertFails(updateDoc(club('club'), { headEmail: 'nosy@example.com' }));
    await assertSucceeds(updateDoc(club('club'), { headEmail: 'coach@example.com', coachEmails: ['club@example.com'] }));
    await assertFails(updateDoc(club('club'), { headEmail: 'club@example.com' })); await assertFails(updateDoc(club('club'), { headEmail: '' })); await assertFails(updateDoc(club('club'), { role: 'player' })); await assertFails(updateDoc(club('club'), { coachEmails: [] , athletes: [] }));
    await assertSucceeds(updateDoc(club('club'), { athletes: [] })); await assertSucceeds(updateDoc(club('coach'), { coachEmails: [] }));
    await assertFails(updateDoc(club('club'), { athletes: [{ name: 'A B' }] })); await assertFails(getDoc(doc(as('club'), P, ID))); await assertSucceeds(getDoc(doc(as('coach'), P, ID)));
});
test('a coach creates a club once, only as its own head coach', async () => {
    const at = (w, n) => club(w, `club_${n.replace(/['/&]/g, '-')}`);
    await assertSucceeds(setDoc(at('nosy', "ST. JOHN'S A/B & CO"), newClub('nosy', "ST. JOHN'S A/B & CO"))); await assertSucceeds(setDoc(at('nosy', 'NEW CLUB'), newClub('nosy', 'NEW CLUB')));
    await assertFails(setDoc(at('coach', 'NEW CLUB'), newClub('coach', 'NEW CLUB'))); await assertFails(setDoc(at('nosy', 'NEW CLUB'), newClub('nosy', 'NEW CLUB')));
    await assertFails(setDoc(club('coach', 'club_OTHER'), newClub('coach', 'NEW CLUB')));
    for (const o of [{ headEmail: 'nosy@example.com' }, { email: 'nosy@example.com' }, { role: 'district_admin' }, { createdBy: 'nosy' }, { coachEmails: ['nosy@example.com'] }]) await assertFails(setDoc(at('coach', 'CLUB TWO'), newClub('coach', 'CLUB TWO', o)));
    await assertFails(setDoc(at('guest', 'CLUB TWO'), newClub('guest', 'CLUB TWO'))); await assertFails(updateDoc(at('nosy', 'NEW CLUB'), { name: 'SAMARTH' })); await assertFails(deleteDoc(at('nosy', 'NEW CLUB')));
    await assertSucceeds(setDoc(doc(as('nosy'), P, 'OM-MA-PUN-NEW229'), idDoc({ createdBy: 'nosy', team: 'NEW CLUB', clubUid: 'club_NEW CLUB' }))); await assertFails(setDoc(doc(as('coach'), P, 'OM-MA-PUN-NEW228'), idDoc({ createdBy: 'coach', clubUid: 'club_NEW CLUB' })));
});
test('a coach asks to join in their own name; only the head coach lets them in', async () => {
    const at = (w, id = w) => doc(as(w), `${BASE}/users/club/coach_requests/${id}`);
    await assertFails(setDoc(at('nosy'), ask('rival'))); await assertFails(setDoc(at('nosy', 'rival'), ask('nosy'))); await assertFails(setDoc(at('nosy'), ask('nosy', { role: 'x' }))); await assertFails(updateDoc(club('nosy'), { coachRequests: [ask('nosy')] }));
    await assertSucceeds(setDoc(at('nosy'), ask('nosy'))); await assertSucceeds(setDoc(at('rival'), ask('rival'))); await assertSucceeds(getDoc(at('nosy')));
    for (const w of ['coach', 'rival', 'rohan', 'guest']) { await assertFails(getDoc(at(w, 'nosy'))); await assertFails(getDocs(collection(as(w), `${BASE}/users/club/coach_requests`))); } // only the head coach
    await assertSucceeds(getDocs(collection(as('club'), `${BASE}/users/club/coach_requests`))); await assertFails(deleteDoc(at('coach', 'nosy'))); await assertSucceeds(deleteDoc(at('club', 'nosy')));
    await assertFails(updateDoc(club('coach'), { coachRequests: [], coachEmails: ['coach@example.com', 'nosy@example.com'] }));
    await assertSucceeds(updateDoc(club('club'), { coachRequests: [], coachEmails: ['coach@example.com', 'nosy@example.com'] })); await assertSucceeds(updateDoc(club('nosy'), { athletes: [] }));
});
test('the admin names a new head coach', async () => {
    await assertSucceeds(updateDoc(club('admin'), { headEmail: 'nosy@example.com' })); await assertSucceeds(updateDoc(club('nosy'), { coachEmails: [] })); await assertFails(updateDoc(club('club'), { coachEmails: ['club@example.com'] }));
});
test('the club lists its coaches find it by', async () => {
    const U = (w) => collection(as(w), `${BASE}/users`), team = where('role', '==', 'team');
    await assertSucceeds(getDocs(query(U('coach'), team, where('coachEmails', 'array-contains', 'coach@example.com')))); for (const f of ['headEmail', 'email']) await assertSucceeds(getDocs(query(U('coach'), team, where(f, '==', 'coach@example.com'))));
});
test("the club's coaches see each other's entries, and nobody enters for a club they don't run", async () => {
    const reg = (w, o = {}) => setDoc(doc(as(w), REG, `r-${w}`), { competitionId: 'c1', clubName: 'SAMARTH', athletes: [{ name: 'A B' }], submittedBy: w, submittedAt: serverTimestamp(), clubUid: 'club', ...o });
    await assertSucceeds(reg('coach')); await assertFails(reg('coach', { clubName: 'SHIVAJI' })); await assertSucceeds(reg('club', { clubName: 'Samarth' })); await assertFails(reg('nosy')); const list = (w) => getDocs(query(collection(as(w), REG), where('competitionId', '==', 'c1'), where('clubUid', '==', 'club')));
    for (const w of ['club', 'coach']) await assertSucceeds(list(w)); for (const w of ['nosy', 'rival']) await assertFails(list(w)); await assertSucceeds(getDocs(query(collection(as('owner'), REG), where('competitionId', '==', 'c1'))));
});
test('a coach decides a result request for their own club only', async () => {
    await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), `${BASE}/link_requests/q`), { requesterUid: 'rohan', teamKey: 'samarth b', status: 'pending' }));
    const say = (w, clubUid) => updateDoc(doc(as(w), `${BASE}/link_requests/q`), { status: 'approved', decidedBy: `${w}@example.com`, decidedAt: serverTimestamp(), ...(clubUid && { clubUid }) });
    await assertFails(say('nosy', 'club')); await assertFails(say('rival', 'rival')); await assertFails(say('coach')); await assertSucceeds(say('coach', 'club')); await assertFails(say('club')); // decided once
});
test('moved dates of birth are for the organiser and the admin only', async () => {
    const d = (w) => doc(as(w), `${BASE}/competitions/c1/private/dobs`);
    await assertSucceeds(setDoc(d('admin'), { dobs: { 1: '2013-01-01' }, emails: { 1: 'x@example.com' } })); await assertSucceeds(getDoc(d('owner')));
    for (const w of ['guest', 'nosy', 'club']) { await assertFails(getDoc(d(w))); await assertFails(setDoc(d(w), { dobs: {} })); }
});

// ---------- A player's own ID, made at sign-up ----------
const OWN = 'OM-MA-PUN-OWN2345678', SHORT = 'OM-MA-PUN-OWN234';
const own = (o = {}) => idDoc({ pid: 'p_rohan_ABCDEFGHJKLMNPQR', name: 'Rohan Suresh Patil', team: '', clubUid: '', askedClub: '', claimedBy: 'rohan', claimedAt: serverTimestamp(), createdBy: 'rohan', ...o });
const makeOwn = async (o) => { await updateDoc(doc(as('rohan'), `${BASE}/users/rohan`), { omId: OWN }); return setDoc(doc(as('rohan'), P, OWN), own(o)); };
const link = (w, clubUid, o = {}) => updateDoc(doc(as(w), P, OWN), { clubUid, team: clubUid === 'rival' ? 'SHIVAJI' : 'SAMARTH', askedClub: '', ...o });
test('a player gets one ID of their own, which says only what their profile says', async () => {
    await assertFails(setDoc(doc(as('rohan'), P, OWN), own())); // not the ID on their profile
    for (const o of [{ dob: '2010-01-01' }, { last: 'rao' }, { clubUid: 'club' }, { team: 'SAMARTH' }, { claimedBy: 'twin' }, { pastTeams: ['SAMARTH'] }]) await assertFails(makeOwn(o));
    await assertSucceeds(makeOwn()); await assertFails(setDoc(doc(as('rohan'), P, 'OM-MA-PUN-OWN235'), own())); await assertFails(setDoc(doc(as('nosy'), P, 'OM-MA-PUN-OWN236'), own({ claimedBy: 'nosy', createdBy: 'nosy' })));
    for (const w of ['club', 'nosy', 'twin', 'guest']) await assertFails(getDoc(doc(as(w), P, OWN)));
});
test('a coach links a player by typing the ID, only to a club they run', async () => {
    await makeOwn(); await assertFails(link('nosy', 'club')); await assertFails(link('twin', 'club')); await assertFails(link('coach', 'club', { name: 'X Y' })); await assertFails(link('coach', 'club', { claimedBy: 'twin' })); await assertFails(link('coach', 'club', { pastTeams: ['X'] })); await assertFails(link('coach', 'club', { team: 'SHIVAJI' }));
    await assertSucceeds(link('coach', 'club')); await assertSucceeds(getDoc(doc(as('coach'), P, OWN))); await assertFails(link('rival', 'rival'));
    await assertFails(updateDoc(doc(as('coach'), P, ID), { clubUid: 'rival' })); await assertFails(updateDoc(doc(as('rival'), P, ID), { clubUid: 'rival', team: 'SHIVAJI', askedClub: '' }));
});
test('a short ID can be guessed, so typing it links nobody who has not asked for the club', async () => {
    await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), P, SHORT), own())); const to = () => updateDoc(doc(as('coach'), P, SHORT), { clubUid: 'club', team: 'SAMARTH', askedClub: '' });
    await assertFails(to()); await assertSucceeds(updateDoc(doc(as('rohan'), P, SHORT), { askedClub: 'club' })); await assertSucceeds(to());
});
test('the club a player asks for may see the ID, and a player who asks can change clubs', async () => {
    const ask = (w, c) => updateDoc(doc(as(w), P, OWN), { askedClub: c }), list = (w, c) => getDocs(query(collection(as(w), P), where('askedClub', '==', c)));
    await makeOwn(); await assertFails(ask('twin', 'club')); await assertFails(ask('coach', 'club')); await assertSucceeds(ask('rohan', 'club')); await assertSucceeds(list('coach', 'club')); await assertFails(list('nosy', 'club'));
    await assertSucceeds(link('coach', 'club', { team: 'SAMARTH' })); await assertSucceeds(ask('rohan', 'rival'));
    await assertFails(link('rival', 'rival')); await assertSucceeds(link('rival', 'rival', { pastTeams: ['SAMARTH'] })); await assertFails(getDoc(doc(as('coach'), P, OWN)));
    await assertFails(updateDoc(doc(as('rohan'), P, OWN), { askedClub: '', name: 'Other Name' })); await assertFails(updateDoc(doc(as('rohan'), P, OWN), { askedClub: '', clubUid: '' }));
});
test('an ID the club made earlier joins the same account only through the linked ID of the same person', async () => {
    const join = (w, o = {}) => updateDoc(doc(as(w), P, ID), { claimedBy: 'rohan', claimedAt: serverTimestamp(), via: OWN, ...o });
    await makeOwn(); await assertFails(join('coach')); await link('coach', 'club'); await assertFails(join('nosy')); await assertFails(join('coach', { claimedBy: 'twin' })); await assertFails(join('coach', { via: 'OM-MA-PUN-NONE22' }));
    await env.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), P, ID), { dob: '2012-01-01' })); await assertFails(join('coach')); await env.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), P, ID), { dob: '2013-05-04' }));
    await assertSucceeds(join('coach')); await assertSucceeds(getDocs(query(collection(as('rohan'), P), where('claimedBy', '==', 'rohan')))); await assertSucceeds(updateDoc(doc(as('club'), P, ID), { sharedName: true }));
});
test('a player corrects their own ID with their profile until a club has it', async () => {
    const fix = { dob: '2013-05-06', askedClub: '' }, ref = () => doc(as('rohan'), P, OWN);
    await makeOwn(); await assertFails(updateDoc(ref(), fix)); await updateDoc(doc(as('rohan'), `${BASE}/users/rohan`), { dob: '2013-05-06' }); await assertSucceeds(updateDoc(ref(), fix));
    await link('coach', 'club'); await updateDoc(doc(as('rohan'), `${BASE}/users/rohan`), { dob: '2013-05-07' }); await assertFails(updateDoc(ref(), { ...fix, dob: '2013-05-07' }));
});

// ---------- Private dates of birth ----------
const sub = (w, rest, id = 'club') => doc(as(w), `${BASE}/users/${id}/${rest}`), people = { people: { a: { dob: '2013-05-04', email: 'rohan@example.com' } } };
test("athletes' dates of birth are for the club's coaches and the admin", async () => {
    await assertSucceeds(setDoc(sub('coach', 'private/roster'), people)); await assertSucceeds(setDoc(sub('club', 'members/rohan@example.com'), { k: 'a' }));
    for (const w of ['coach', 'club', 'admin']) await assertSucceeds(getDoc(sub(w, 'private/roster')));
    for (const w of ['rohan', 'nosy', 'rival', 'owner', 'guest']) { await assertFails(getDoc(sub(w, 'private/roster'))); await assertFails(setDoc(sub(w, 'private/roster'), people)); await assertFails(getDocs(collection(as(w), `${BASE}/users/club/members`))); }
    await assertSucceeds(getDoc(sub('rohan', 'members/rohan@example.com'))); await assertSucceeds(getDoc(sub('nosy', 'members/nosy@example.com')));
    for (const w of ['nosy', 'rival', 'guest']) await assertFails(getDoc(sub(w, 'members/rohan@example.com')));
    await assertFails(setDoc(sub('nosy', 'members/nosy@example.com'), { k: 'a' })); await assertFails(setDoc(sub('coach', 'members/x@example.com'), { k: 'a', dob: '2013-05-04' })); await assertFails(setDoc(sub('coach', 'private/roster'), { ...people, more: 1 }));
    await updateDoc(club('club'), { coachEmails: [] }); await assertFails(getDoc(sub('coach', 'private/roster')));
});
test('the old lists can only be taken out of a club, never put back', async () => {
    for (const w of ['club', 'coach']) for (const d of [{ roster: [{ name: 'A B', dob: '2013-01-01' }] }, { roster: [] }, { pendingRequests: [] }]) await assertFails(updateDoc(club(w), d));
    await assertFails(updateDoc(club('nosy'), { roster: deleteField() })); await assertSucceeds(updateDoc(club('coach'), { athletes: [{ k: 'a', name: 'Rohan Patil' }], roster: deleteField() }));
    await assertFails(updateDoc(club('club'), { roster: [] })); await assertFails(updateDoc(club('nosy'), { pendingRequests: [{ name: 'N' }] }));
});
test('a request to join is seen by that player, the coaches and the admin', async () => {
    const ask = { name: 'Rohan Patil', dob: '2013-05-04', gender: 'Boys', email: 'rohan@example.com', requestedAt: 1 }, mine = (w, e) => getDocs(query(collection(as(w), `${BASE}/users/club/requests`), where('email', '==', e)));
    await assertFails(setDoc(sub('nosy', 'requests/rohan'), ask)); await assertFails(setDoc(sub('nosy', 'requests/nosy'), ask)); await assertFails(setDoc(sub('rohan', 'requests/other'), ask)); await assertFails(setDoc(sub('rohan', 'requests/rohan'), { ...ask, role: 'x' }));
    await assertSucceeds(setDoc(sub('rohan', 'requests/rohan'), ask)); await assertSucceeds(mine('rohan', 'rohan@example.com')); await assertFails(mine('nosy', 'rohan@example.com'));
    for (const w of ['coach', 'admin']) await assertSucceeds(getDocs(collection(as(w), `${BASE}/users/club/requests`))); for (const w of ['nosy', 'rival', 'owner', 'guest']) { await assertFails(getDoc(sub(w, 'requests/rohan'))); await assertFails(deleteDoc(sub(w, 'requests/rohan'))); }
    await assertSucceeds(deleteDoc(sub('rohan', 'requests/rohan'))); await assertSucceeds(setDoc(sub('coach', 'requests/old_1'), ask)); await assertFails(setDoc(sub('coach', 'requests/made-up'), ask)); await assertSucceeds(deleteDoc(sub('coach', 'requests/old_1')));
});
test('a request to link a result carries no date of birth', async () => {
    const put = (id, o) => setDoc(doc(as('rohan'), `${BASE}/link_requests`, id), { compId: 'c1', compName: 'Cup', athleteId: 1, athleteName: 'Rohan', team: 'T', teamKey: 't', agegroup: 'U-14', requesterUid: 'rohan', requesterName: 'R', requesterTeam: 'T', status: 'pending', createdAt: serverTimestamp(), ...o });
    await assertFails(put('a', { requesterDob: '2013-05-04' })); await assertFails(put('c', { requesterEmail: 'x' })); await assertFails(put('d', { status: 'approved' })); await assertSucceeds(put('b', {}));
});
