// player-ids.js — one personal ID (OM-ID) per athlete. The site makes it; nobody types or chooses one.
//
//   player_ids/{OM-ID}: { pid, name, first, last, dob, gender, team, clubUid, sharedName, claimedBy, … }
//
// • The club, its named coaches and the admin create an ID for each athlete on the roster and can see it.
// • The OM-ID works like a key, so it is never written into a roster or a competition: both can be read
//   by others. They carry `pid` instead, a random mark that only links and can't be claimed.
// • A player claims an ID by typing it. The Firestore rules compare the first name, last name and date of
//   birth on the player's own profile with the ID. A wrong guess learns nothing, not even which part was wrong.
// • A player who signs up before their club added them gets an ID at once, in no club (clubUid ''). A coach types
//   it to put the player on the roster with their account linked.
import {
    doc, getDoc, getDocs, setDoc, updateDoc, collection, query, where, serverTimestamp, runTransaction, arrayUnion
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { personName, clubCaps } from "./names.js";
import * as Roster from "./club-roster.js";

let ctx = null; // { db, appId, getUser }
export function initPlayerIds(c) { ctx = c; }
const col = (name) => collection(ctx.db, `/artifacts/${ctx.appId}/public/data/${name}`);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I
const random = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => CHARS[b % CHARS.length]).join('');
const place = (s, n) => (String(s || '').toUpperCase().replace(/[^A-Z]/g, '') + 'XXX').slice(0, n);
export const newOmId = (state, district) => `OM-${place(state, 2)}-${place(district, 3)}-${random(10)}`; // long enough that nobody can guess one
// The maker's account is part of the mark (the rules check it), so nobody can copy the mark of another athlete's ID.
const newPid = () => `p_${ctx?.getUser()?.uid || 'x'}_${random(16)}`;

const words = (s) => personName(s).toLowerCase().split(' ').filter(Boolean);
const sorted = (s) => words(s).sort().join(' ');
/** First and last word of a name, as the rules compare them. Null when there is only one word. */
export function nameEnds(name) {
    const w = words(name);
    return w.length > 1 ? { first: w[0], last: w[w.length - 1] } : null;
}

/** The ID document for one roster athlete. */
export function idDoc(p, club, sharedName = false) {
    return { name: personName(p.name), ...nameEnds(p.name), dob: p.dob || '', gender: p.gender || '', team: clubCaps(club.name), clubUid: club.uid, sharedName };
}
const sameAs = (d, want) => Object.keys(want).every(k => d[k] === want[k]);

/**
 * What a club's IDs need so that every athlete on the roster has one.
 * An athlete taken off the roster and added again (same name and date of birth) gets the same ID back.
 * @returns {{ roster, rosterChanged, create: Array<{omId, data}>, update: Array<{omId, data}>, waiting: number }}
 */
export function planIds(roster, existing, club, makeId = () => newOmId(club.state, club.district), makePid = newPid) {
    const count = {}, byPid = new Map(existing.map(d => [d.pid, d])), used = new Set((roster || []).map(p => p.pid).filter(Boolean));
    (roster || []).forEach(p => { const k = sorted(p.name); count[k] = (count[k] || 0) + 1; });
    const create = [], update = [];
    let rosterChanged = false, waiting = 0;
    const next = (roster || []).map(p => {
        if (!nameEnds(p.name) || !p.dob) { waiting++; return p; }
        const want = idDoc(p, club, count[sorted(p.name)] > 1);
        let has = p.pid && byPid.get(p.pid);
        if (!has && p.pid) return p; // the player moved to another club and took the ID along
        if (!has) {
            has = existing.find(d => !used.has(d.pid) && sorted(d.name) === sorted(p.name) && d.dob === p.dob);
            const pid = has?.pid || makePid();
            used.add(pid); rosterChanged = true;
            if (!has) create.push({ omId: makeId(), data: { pid, ...want } });
            p = { ...p, pid };
        }
        // Once a player has claimed an ID, only the "two people share this name" mark still follows the roster.
        if (has) {
            if (!has.claimedBy && !sameAs(has, want)) update.push({ omId: has.omId, data: want });
            else if (has.claimedBy && has.sharedName !== want.sharedName) update.push({ omId: has.omId, data: { sharedName: want.sharedName } });
        }
        return p;
    });
    return { roster: next, rosterChanged, create, update, waiting };
}

/** Every ID of one club. */
export async function clubIds(clubUid) {
    const snap = await getDocs(query(col('player_ids'), where('clubUid', '==', clubUid)));
    return snap.docs.map(d => ({ ...d.data(), omId: d.id }));
}

const running = new Map();
/** Gives every roster athlete an ID and keeps names and dates in step. Safe to call again at any time. */
export function syncIds(clubUid) {
    const next = (running.get(clubUid) || Promise.resolve()).catch(() => { }).then(() => syncNow(clubUid));
    running.set(clubUid, next);
    return next;
}
async function syncNow(clubUid) {
    const checked = new Set();
    for (let round = 0; round < 10; round++) { // 150 athletes at a time
        const existing = await clubIds(clubUid);
        const more = await runTransaction(ctx.db, async (tx) => {
            const { stored, roster } = await Roster.read(tx, clubUid), club = { ...stored, uid: clubUid, roster };
            // Another coach's phone gave an athlete an ID since the list was read: read it again, or they get two.
            const unknown = (club.roster || []).map(p => p.pid).filter(pid => pid && !checked.has(pid) && !existing.some(d => d.pid === pid));
            if (unknown.length) { unknown.forEach(pid => checked.add(pid)); return true; }
            const plan = planIds(club.roster || [], existing, club);
            const create = plan.create.slice(0, 150), later = new Set(plan.create.slice(150).map(c => c.data.pid));
            create.forEach(c => tx.set(doc(col('player_ids'), c.omId), { ...c.data, claimedBy: null, claimedAt: null, createdBy: ctx.getUser().uid, createdAt: serverTimestamp() }));
            plan.update.slice(0, 150).forEach(u => tx.update(doc(col('player_ids'), u.omId), { ...u.data, updatedAt: serverTimestamp() }));
            if (plan.rosterChanged) Roster.write(tx, clubUid, stored, roster, plan.roster.map(p => { if (!later.has(p.pid)) return p; const { pid, ...rest } = p; return rest; }));
            return plan.create.length > 150 || plan.update.length > 150;
        });
        if (!more) return clubIds(clubUid);
    }
    return clubIds(clubUid);
}

/** Admin: an ID for an athlete typed into a scorebook, who belongs to no club account. */
export async function createLooseId({ name, dob, gender, team }) {
    const omId = newOmId(), pid = newPid();
    if (!nameEnds(name) || !dob) return { omId: null, pid }; // can't be claimed without both
    await setDoc(doc(col('player_ids'), omId), { pid, ...idDoc({ name, dob, gender }, { name: team, uid: '' }), claimedBy: null, claimedAt: null, createdBy: ctx.getUser().uid, createdAt: serverTimestamp() });
    return { omId, pid };
}

// ---------- A coach links a player's own ID ----------
const sameName = (a, b) => { const x = nameEnds(a), y = nameEnds(b); return !!x && !!y && x.first === y.first && x.last === y.last; };
export const NOT_LINKED = (club) => `This ID was not found, or the player is in another club. Check the ID. If the ID is a short one, or they are changing clubs, ask them to choose ${club} in their profile first.`;
/** The ID behind a player's request to join a club, or null (they have none, or signed up before IDs). */
export async function askedId(clubUid, pid) {
    if (!pid) return null;
    const snap = await getDocs(query(col('player_ids'), where('askedClub', '==', clubUid)));
    const d = snap.docs.find(x => x.data().pid === pid);
    return d ? { ...d.data(), omId: d.id } : null;
}
/** Links a signed-up player's ID to a club. Returns the ID's document. */
export async function linkToClub(rawId, club) {
    const omId = cleanId(rawId), ref = doc(col('player_ids'), omId || 'none'), team = clubCaps(club.name);
    if (!omId) throw new Error('Enter an ID like OM-MH-PUN-X7K9QP2ABC.');
    // Readable only when it is in this club already, or the player asked for this club.
    const seen = await getDoc(ref).then(s => (s.exists() ? s.data() : null)).catch(e => { if (e.code === 'permission-denied') return null; throw new Error('Not added. Check your connection and try again.'); });
    if (seen?.clubUid === club.uid) return { omId, ...seen };
    try {
        await updateDoc(ref, { clubUid: club.uid, team, askedClub: '', updatedAt: serverTimestamp(), ...(seen?.clubUid && { pastTeams: [...(seen.pastTeams || []), seen.team] }) });
    } catch (e) {
        throw new Error(['permission-denied', 'not-found'].includes(e.code) ? NOT_LINKED(club.name) : 'Not added. Check your connection and try again.');
    }
    return { omId, ...(await getDoc(ref)).data() };
}
/** The roster place of the person an ID belongs to, or -1. */
export const rosterPlace = (roster, d) => { const i = roster.findIndex(a => a.pid === d.pid && (a.dob === d.dob || sameName(a.name, d.name))); return i > -1 ? i : roster.findIndex(a => a.dob === d.dob && sameName(a.name, d.name)); };
/** The roster with this player on it once, under the ID on their account. */
export function withPlayer(roster, d, email = '') {
    const i = rosterPlace(roster, d), extra = email ? { email } : {};
    if (i < 0) return [...roster, { name: d.name, dob: d.dob, gender: d.gender || 'Boys', pid: d.pid, addedAt: Date.now(), ...extra }];
    return roster.map((a, n) => (n === i ? { ...a, pid: d.pid, ...(a.email ? {} : extra) } : a));
}
/** If the club had already given this athlete an ID, that one joins the player's account too, with its results. */
export async function joinClubId(roster, d, clubUid) {
    const old = roster[rosterPlace(roster, d)]?.pid;
    if (!old || old === d.pid) return;
    const had = (await clubIds(clubUid)).find(x => x.pid === old);
    if (!had || had.claimedBy === d.claimedBy) return;
    if (had.claimedBy) throw new Error(`${d.name} is already on your roster with another account. Nothing was changed.`);
    await updateDoc(doc(col('player_ids'), had.omId), { claimedBy: d.claimedBy, claimedAt: serverTimestamp(), via: d.omId });
}

// ---------- The player's side ----------
/** The ID shown to the player as theirs. */
const mainId = (profile) => claimedIds().find(d => d.omId === profile.omId) || claimedIds()[0] || null;
/** Gives a signed-up player their own ID if they have none, and keeps it in step with the profile. Returns it. */
export function ensureOwnId(profile) {
    const next = lastTurn.catch(() => { }).then(() => makeOwnId(profile)); // one at a time, or a player could end up with two
    lastTurn = next;
    return next;
}
let lastTurn = Promise.resolve();
async function makeOwnId(profile) {
    const user = ctx.getUser(), first = words(profile?.fname)[0], last = words(profile?.lname).pop();
    if (!user || profile?.role !== 'player' || !first || !last || !/^\d{4}-\d\d-\d\d$/.test(profile.dob || '')) return null;
    await loadMine(true);
    const says = { name: personName(profile.name), first, last, dob: profile.dob, gender: profile.gender || '' }, has = mainId(profile);
    if (has) {
        if (!has.clubUid && has.createdBy === user.uid && !sameAs(has, says)) { await updateDoc(doc(col('player_ids'), has.omId), { ...says, askedClub: has.askedClub || '', updatedAt: serverTimestamp() }); await loadMine(true); }
        return mainId(profile);
    }
    for (let tries = 0; tries < 2; tries++) {
        // IDs from before were shorter, so they could be guessed. The old one stays on the account.
        const fits = !tries && /^OM-[A-Z]{2}-[A-Z]{3}-[A-Z0-9]{10}$/.test(profile.omId || ''), omId = fits ? profile.omId : newOmId(profile.state, profile.district);
        if (!fits) {
            const linkedOmIds = [...new Set([...(profile.linkedOmIds || []), profile.omId].filter(Boolean))];
            await setDoc(doc(col('users'), user.uid), { omId, linkedOmIds }, { merge: true });
            Object.assign(profile, { omId, linkedOmIds });
        }
        try {
            await setDoc(doc(col('player_ids'), omId), { pid: newPid(), ...says, team: '', clubUid: '', askedClub: '', sharedName: false, claimedBy: user.uid, claimedAt: serverTimestamp(), createdBy: user.uid, createdAt: serverTimestamp() });
            break;
        } catch (e) { if (tries || e.code !== 'permission-denied') throw e; }
    }
    await loadMine(true);
    return mainId(profile);
}
/** Tells the club the player chose that it may look up their ID. '' withdraws it. */
export async function askClub(profile, clubUid) {
    const d = mainId(profile);
    if (!d || (d.askedClub || '') === clubUid || (clubUid && d.clubUid === clubUid)) return;
    await updateDoc(doc(col('player_ids'), d.omId), { askedClub: clubUid, updatedAt: serverTimestamp() });
    d.askedClub = clubUid;
}
let mine = { uid: null, list: [] }, asked = 0, answered = 0;
export const claimedIds = () => (mine.uid && mine.uid === ctx?.getUser()?.uid ? mine.list : []);
/** Loads the IDs this account has claimed. */
export async function loadMine(force = false) {
    const uid = ctx.getUser()?.uid;
    if (!uid) { mine = { uid: null, list: [] }; return []; }
    if (!force && mine.uid === uid) return mine.list;
    const turn = ++asked, snap = await getDocs(query(col('player_ids'), where('claimedBy', '==', uid)));
    if (turn < answered && mine.uid === uid) return mine.list; // a slower, older answer: keep the newer one
    answered = turn;
    mine = { uid, list: snap.docs.map(d => ({ ...d.data(), omId: d.id })) };
    return mine.list;
}

export const cleanId = (raw) => {
    const t = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const m = /^OM([A-Z]{2})([A-Z]{3})([A-Z0-9]{4,12})$/.exec(t);
    return m ? `OM-${m[1]}-${m[2]}-${m[3]}` : '';
};
export const NO_MATCH = "This ID doesn't match your profile, or it has already been used. Check the ID, and check that your first name, last name and date of birth are the same as your club wrote them.";

/** Claims an ID for the signed-in player. `profile` is the profile already saved. Returns the ID's document. */
export async function claim(rawId, profile) {
    const user = ctx.getUser();
    if (!user || !profile) throw new Error('Sign in and save your profile first.');
    const omId = cleanId(rawId);
    if (!omId) throw new Error('Enter an ID like OM-MH-PUN-X7K9QP2ABC.');
    if (claimedIds().some(d => d.omId === omId) || omId === profile.omId) throw new Error('This ID is already on your account.');
    try {
        await updateDoc(doc(col('player_ids'), omId), { claimedBy: user.uid, claimedAt: serverTimestamp() });
    } catch (e) {
        if (e.code === 'permission-denied' || e.code === 'not-found') throw new Error(NO_MATCH);
        throw new Error('The ID was not checked. Check your connection and try again.');
    }
    const got = (await loadMine(true)).find(d => d.omId === omId);
    await setDoc(doc(col('users'), user.uid), { linkedOmIds: arrayUnion(omId) }, { merge: true });
    profile.linkedOmIds = [...new Set([...(profile.linkedOmIds || []), omId])];
    return got;
}

// ---------- Screens ----------
export const inviteText = (d, url) => `Your OneMallakhamb player ID is ${d.omId}\n\n1. Open ${url} and sign in.\n2. Enter your name as ${d.name} and your date of birth.\n3. Type the player ID.\n\nYour past results will then show on your account. Keep this ID private.`;

/** The ID line in a club's roster. `ids` is null while they load. */
export function idCell(p, ids) {
    if (!ids) return '<span class="om-meta">Loading…</span>';
    const d = ids.find(x => x.pid === p.pid);
    if (!d && p.pid) return '<span class="om-meta">Now with another club</span>';
    if (d) return `<span class="om-pid"><span class="om-mono">${esc(d.omId)}</span><button type="button" class="om-link" data-copy-invite="${esc(d.omId)}">Copy for player</button></span>
        <span class="om-meta">${d.claimedBy ? '<em class="om-ok">● Linked to their account</em>' : '○ Not linked yet'}</span>`;
    return `<span class="om-meta">${!p.dob ? 'Add a date of birth to get an ID' : !nameEnds(p.name) ? 'Add a last name to get an ID' : 'No ID yet'}</span>`;
}

/** One delegated handler for the copy buttons. */
export function bindCopy(getIds, toast) {
    document.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-copy-invite]');
        if (!b) return;
        const d = (getIds() || []).find(x => x.omId === b.dataset.copyInvite);
        if (!d) return;
        const text = inviteText(d, `${location.origin}${location.pathname}`);
        try { await navigator.clipboard.writeText(text); toast(`Copied. Send it to ${d.name}.`, 'ok'); }
        catch (err) { window.prompt('Copy this and send it to the player:', text); }
    });
}
