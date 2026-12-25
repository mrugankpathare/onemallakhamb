// club-roster.js — a club's athletes, in two parts.
//
//   users/{club}                 athletes: [{ k, name, gender, pid, mail, … }]  any signed-in person can read this
//   users/{club}/private/roster  people: { [k]: { dob, email, … } }             the club's coaches and the admin
//   users/{club}/members/{email} { k }                                      the same people, and the owner of that email
//   users/{club}/requests/{uid}  a player asking to join                        the same people, and that player
//   users/{club}/coach_requests/{uid}  a coach asking to join                   the head coach and the admin, and that coach
//
// `members` lets a player find their own line without anyone else seeing the email. `mail` only says there is one.
// The rest of the site works with one `roster` and one `pendingRequests` list, put together here.
// Older clubs still hold both lists, dates of birth included, in their own document until movePrivate() has run.
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, query, where, runTransaction, deleteField } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { tidyUser } from "./names.js";

let ctx = null;
export function initRoster(c) { ctx = c; }
const base = () => `/artifacts/${ctx.appId}/public/data/users`;
const clubRef = (uid) => doc(ctx.db, base(), uid);
export const privateRef = (uid) => doc(ctx.db, `${base()}/${uid}/private`, 'roster');
const memberRef = (uid, email) => doc(ctx.db, `${base()}/${uid}/members`, email);
export const requestsOf = (uid) => collection(ctx.db, `${base()}/${uid}/requests`);
/** Coaches asking to join: one request each, seen by that coach, the head coach and the admin. */
export const coachAsksOf = (uid) => collection(ctx.db, `${base()}/${uid}/coach_requests`);
const low = (s) => String(s || '').trim().toLowerCase();

const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(36).padStart(2, '0')).join('');

const OPEN = ['k', 'name', 'fname', 'lname', 'gender', 'district', 'pid', 'addedAt', 'isPlaceholder']; // everything else is private
/** One roster as the two parts that are stored. */
export function split(roster) {
    const people = {}, used = new Set();
    const athletes = (roster || []).map(p => {
        const k = p.k && !used.has(p.k) ? p.k : newKey(), open = { k }, mine = {};
        used.add(k);
        Object.entries(p).forEach(([f, v]) => { if (f === 'k' || f === 'mail' || v === undefined || v === '') return; (OPEN.includes(f) ? open : mine)[f] = v; });
        if (p.email) open.mail = true;
        if (Object.keys(mine).length) people[k] = mine;
        return open;
    });
    return { athletes, people };
}
/** The two parts as one roster. Without `people` the dates of birth and emails are empty. */
export function join(club, people) {
    if (!club?.athletes) return club?.roster || [];
    const roster = club.athletes.map(({ mail, ...a }) => ({ dob: '', email: '', ...a, ...(people?.[a.k] || {}) }));
    return tidyUser({ roster }).roster;
}
/** The part of a club's roster that everyone signed in can see. */
export const openRoster = (club) => club?.athletes || club?.roster || [];
export const isOld = (club) => !!club && ('roster' in club || 'pendingRequests' in club);
/** A player's own line in a club's roster: by player ID, then by email, then by name where the club gave no email. */
export async function myLine(uid, club, { email, name, pids = [], anyName = false }) {
    const rows = openRoster(club), same = (a, b) => !!b && low(a).replace(/\s+/g, ' ') === low(b).replace(/\s+/g, ' ');
    const k = club?.athletes && validEmail(email) ? (await getDoc(memberRef(uid, low(email)))).data()?.k : null;
    return rows.find(r => r.pid && pids.includes(r.pid)) || rows.find(r => (k && r.k === k) || (r.email && low(r.email) === low(email)))
        || rows.find(r => (anyName || (!r.mail && !r.email)) && same(r.name, name)) || null;
}

const validEmail = (e) => /^[^/\s]+@[^/\s]+$/.test(low(e));
const byEmail = (roster) => roster.reduce((m, r) => (validEmail(r.email) && !m.has(low(r.email)) ? m.set(low(r.email), r.k) : m), new Map());
/** Saves a roster inside a transaction. `club` and `before` are the stored document and roster as just read. */
export function write(tx, uid, club, before, roster, extra = {}) {
    const { athletes, people } = split(roster);
    const had = byEmail(club.athletes ? before : []), now = byEmail(athletes.map(a => ({ k: a.k, email: people[a.k]?.email })));
    now.forEach((k, email) => { if (had.get(email) !== k) tx.set(memberRef(uid, email), { k }); });
    had.forEach((k, email) => { if (!now.has(email)) tx.delete(memberRef(uid, email)); });
    tx.set(privateRef(uid), { people });
    tx.update(clubRef(uid), { ...extra, athletes, ...('roster' in club && { roster: deleteField() }) });
}
/** Reads a club inside a transaction: the stored document, and the whole roster. */
export async function read(tx, uid) {
    const [snap, priv] = [await tx.get(clubRef(uid)), await tx.get(privateRef(uid))];
    if (!snap.exists()) throw new Error('This club no longer exists.');
    return { stored: snap.data(), roster: join(snap.data(), priv.data()?.people) };
}
/**
 * Two people can work at once, so every change starts from the newest copy. `edit(club)` returns the
 * fields to save, or null. The join requests are read only when `withRequests` is set.
 */
export async function change(uid, edit, withRequests = false) {
    const refs = withRequests ? (await getDocs(requestsOf(uid))).docs.map(d => d.ref) : [];
    return runTransaction(ctx.db, async (tx) => {
        const { stored, roster } = await read(tx, uid), asks = [];
        for (const r of refs) { const s = await tx.get(r); if (s.exists()) asks.push({ ...s.data(), id: s.id }); }
        const older = (stored.pendingRequests || []).filter(r => !asks.some(a => low(a.email) === low(r.email)));
        const club = tidyUser({ ...stored, uid, old: isOld(stored), roster, pendingRequests: [...asks, ...older.map(r => ({ ...r }))], coachEmails: stored.coachEmails || [], coachRequests: stored.coachRequests || [] });
        const fields = edit(club);
        if (!fields) return fields;
        const { roster: nextRoster, pendingRequests: left, ...extra } = fields;
        if (left) {
            asks.filter(a => !left.some(r => r.id === a.id)).forEach(a => tx.delete(doc(requestsOf(uid), a.id)));
            if ('pendingRequests' in stored) {
                left.filter(r => !r.id).forEach(r => tx.set(doc(requestsOf(uid), `old_${newKey()}`), request(r)));
                extra.pendingRequests = deleteField();
            }
        }
        if (nextRoster) write(tx, uid, stored, roster, nextRoster, extra);
        else if (Object.keys(extra).length) tx.update(clubRef(uid), extra);
        return fields;
    });
}
/** The same for someone who doesn't run the club: `edit` sees only what everyone signed in can read. */
export const changeOpen = (uid, edit) => runTransaction(ctx.db, async (tx) => {
    const snap = await tx.get(clubRef(uid));
    if (!snap.exists()) throw new Error('This club no longer exists.');
    const fields = edit(tidyUser({ ...snap.data(), uid, coachEmails: snap.data().coachEmails || [], coachRequests: snap.data().coachRequests || [] }));
    if (fields) tx.update(clubRef(uid), fields);
    return fields;
});
/** Moves an older club's dates of birth, emails and requests to the private place. */
export const movePrivate = (uid) => change(uid, c => (c.old ? { roster: c.roster, pendingRequests: c.pendingRequests } : null), true);

/** Clubs with their whole roster, for the admin. */
export async function whole(clubs) {
    return Promise.all(clubs.map(async c => ({ ...c, roster: join(c, c.athletes ? (await getDoc(privateRef(c.uid))).data()?.people : null) })));
}
/** Admin: what belongs to a club goes with it. */
export async function removeClub(uid) {
    const at = (name) => collection(ctx.db, base().replace(/users$/, name));
    // A club's address is its name, so somebody can create it again later. Nothing of the old club may open for them:
    // IDs nobody claimed go, claimed ones and sent entries no longer name the club.
    for (const d of (await getDocs(query(at('player_ids'), where('clubUid', '==', uid)))).docs) {
        const was = d.data();
        if (!was.claimedBy) await deleteDoc(d.ref);
        else await updateDoc(d.ref, { clubUid: '', team: '', pastTeams: [...(was.pastTeams || []), was.team].filter(Boolean) });
    }
    for (const d of (await getDocs(query(at('player_ids'), where('askedClub', '==', uid)))).docs) await updateDoc(d.ref, { askedClub: '' });
    for (const d of (await getDocs(query(at('registrations'), where('clubUid', '==', uid)))).docs) await updateDoc(d.ref, { clubUid: deleteField() });
    for (const part of ['requests', 'members', 'coach_requests']) for (const d of (await getDocs(collection(ctx.db, `${base()}/${uid}/${part}`))).docs) await deleteDoc(d.ref);
    await deleteDoc(privateRef(uid));
    await deleteDoc(clubRef(uid));
}

// ---------- A player's own request ----------
const request = (r) => ({ name: r.name || '', dob: r.dob || '', gender: r.gender || '', email: low(r.email), ...(r.pid && { pid: r.pid }), requestedAt: r.requestedAt || Date.now() });
const mine = async (uid, email) => (await getDocs(query(requestsOf(uid), where('email', '==', low(email))))).docs;
/** This player's request to a club, or null. `club` is the club's document: older clubs keep requests there. */
export async function myRequest(uid, club, email) { return (await mine(uid, email))[0]?.data() || (club.pendingRequests || []).find(r => low(r.email) === low(email)) || null; }
export const ask = (uid, me, r) => setDoc(doc(requestsOf(uid), me), request(r));
/** Takes this player's requests back. */
export async function withdraw(uid, email) { for (const d of await mine(uid, email)) await deleteDoc(d.ref); }
