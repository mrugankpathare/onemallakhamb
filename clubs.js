// clubs.js — a club is a page run by its coaches, not a login of its own.
//   users/{club_NAME}: { role: 'team', name, headEmail, headCoachName, coachEmails[], athletes[], … }
// Its athletes' dates of birth and its join requests are private: see club-roster.js.
// Clubs made before this are a login's own profile, users/{uid}: that login is the head coach until it hands over.
import { doc, getDoc, getDocs, setDoc, deleteDoc, arrayUnion, collection, query, where, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import * as Ids from "./player-ids.js";
import * as Roster from "./club-roster.js";
import { esc, clubOf } from "./hub.js";
import { clubCaps, personName, tidyUser, userFrom } from "./names.js";

const details = new Map();                        // club → its private roster and join requests
let ctx = null, shown = [];                       // IDs on screen, for the copy buttons
let watching = '', stops = [], found = {}, waiting = Promise.resolve(), picked = '';
const users = () => collection(ctx.db, `/artifacts/${ctx.appId}/public/data/users`);
const myEmail = () => (ctx.getUser()?.email || '').toLowerCase();
const low = (s) => String(s || '').toLowerCase();
const toast = (m, k = 'ok') => window.omToast?.(m, k);
const failed = (e, what) => { console.error(what, e); return e.code === 'permission-denied' ? 'You no longer have access to do this. Reload the page.' : 'Not saved. Check your connection and try again.'; };

export function initClubs(c) {
    ctx = c;
    Roster.initRoster(c);
    try { picked = localStorage.getItem('om-club') || ''; } catch (e) { }
    Ids.bindCopy(() => shown, toast);
}

// ---------- Which clubs this person runs ----------
/** Follow the clubs of the signed-in coach. Safe to call often: it restarts only for another person or role. */
export function watch() {
    const role = ctx.getProfile()?.role, me = myEmail(), key = me && ['team', 'coach'].includes(role) ? `${me}|${role}` : '';
    if (key === watching) return waiting;
    stops.forEach(f => f()); stops = []; found = {}; asking = ''; watching = key; details.forEach(d => d.stop()); details.clear();
    if (!key) return (waiting = Promise.resolve());
    const wheres = { head: where('headEmail', '==', me), coach: where('coachEmails', 'array-contains', me), email: where('email', '==', me) };
    let settled = false;
    waiting = Promise.all(Object.entries(wheres).map(([k, w]) => new Promise(done => {
        stops.push(onSnapshot(query(users(), where('role', '==', 'team'), w), snap => {
            if (watching !== key) return;
            found[k] = snap.docs.map(d => userFrom(d));
            follow(); done(); if (settled) ctx.onChange();
        }, e => { console.error('Clubs', k, e); found[k] = found[k] || []; done(); toast('Your clubs did not load fully. Check your connection and reload the page.', 'error'); }));
    }))).then(() => Promise.all([...details.values()].map(d => d.ready))).then(() => { settled = true; if (watching === key) ctx.onChange(); });
    return waiting;
}
// The private half of each club this person runs.
function follow() {
    const clubs = new Map(Object.values(found).flat().filter(c => runs(c) && joined(c)).map(c => [c.uid, c]));
    // Somebody who became head coach, or no longer is, starts again: only the head coach sees who asks.
    details.forEach((d, uid) => { if (!clubs.has(uid) || d.head !== isHead(clubs.get(uid))) { d.stop(); details.delete(uid); } });
    clubs.forEach((c, uid) => {
        if (details.has(uid)) return;
        const off = {}, first = {}, d = { people: {}, asks: [], coachAsks: [], stop: () => Object.values(off).forEach(f => f()) };
        details.set(uid, d);
        const seen = (part, value) => { d[part] = value; first[part]?.(); if (details.get(uid) === d) later(); };
        // A club created a moment ago may not have reached the database yet: try again before giving up.
        const listen = (part, ref, read, tries = 4) => {
            off[part] = onSnapshot(ref, s => seen(part, read(s)), e => {
                if (details.get(uid) !== d) return;
                if (tries) return void setTimeout(() => { if (details.get(uid) === d) listen(part, ref, read, tries - 1); }, 700);
                console.error('Club details', part, e); seen(part, d[part]);
                toast('Dates of birth and requests did not load. Reload the page.', 'error');
            });
        };
        const head = isHead(c), parts = ['people', 'asks', ...(head ? ['coachAsks'] : [])];
        d.head = head;
        d.ready = Promise.all(parts.map(part => new Promise(r => { first[part] = r; })));
        listen('people', Roster.privateRef(uid), s => s.data()?.people || {});
        listen('asks', Roster.requestsOf(uid), s => tidyUser({ pendingRequests: s.docs.map(x => ({ ...x.data(), id: x.id })) }).pendingRequests);
        if (head) listen('coachAsks', Roster.coachAsksOf(uid), s => tidyUser({ coachRequests: s.docs.map(x => ({ ...x.data(), id: x.id })) }).coachRequests);
        if (Roster.isOld(c)) Roster.movePrivate(uid).catch(e => console.warn('Club not moved yet', uid, e.code || e.message));
    });
}
let soon = 0;
function later() { clearTimeout(soon); const key = watching; soon = setTimeout(() => { if (key && watching === key) ctx.onChange(); }, 60); } // the two halves of one change arrive together
/** The club with its whole roster and the players asking to join. */
function whole(c) {
    const d = details.get(c.uid) || { people: {}, asks: [], coachAsks: [] };
    const other = (list, more) => [...list, ...(more || []).filter(r => !list.some(a => low(a.email) === low(r.email)))]; // older clubs keep both kinds of request in the club itself
    const full = { ...c, uid: c.uid, roster: Roster.join(c, d.people), pendingRequests: other(d.asks, c.pendingRequests), coachRequests: other(d.coachAsks, c.coachRequests) };
    if (c.typedName) Object.defineProperty(full, 'typedName', { value: c.typedName, enumerable: false });
    return full;
}
/** Resolves once this person's clubs are known. */
export const ready = () => watch();

export const headEmail = (c) => low(c.headEmail) || (/@placeholder\.com$/.test(c.email || '') ? '' : low(c.email));
export const isHead = (c) => !!c && headEmail(c) === myEmail();
const runs = (c) => headEmail(c) === myEmail() || (c.coachEmails || []).includes(myEmail());
// Any head coach can put any email on their list, so the person says yes before the club is theirs too.
// Otherwise their athletes could end up in a stranger's club.
const joined = (c) => isHead(c) || (ctx.getProfile()?.acceptedClubs || []).includes(c.uid);
const invites = () => [...new Map(Object.values(found).flat().filter(c => runs(c) && !joined(c)).map(c => [c.uid, c])).values()];
async function acceptClub(uid) {
    const p = ctx.getProfile();
    await setDoc(doc(users(), ctx.getUser().uid), { acceptedClubs: arrayUnion(uid) }, { merge: true });
    if (p) p.acceptedClubs = [...new Set([...(p.acceptedClubs || []), uid])];
}

/** Every club this person may manage, by name. */
export function all() {
    const p = ctx?.getProfile(), u = ctx?.getUser();
    if (!u || !['team', 'coach'].includes(p?.role)) return [];
    const list = new Map();
    if (p.role === 'team' && p.name) {
        const own = p.uid === u.uid ? p : Object.defineProperty(p, 'uid', { value: u.uid, enumerable: false, configurable: true });
        if (!own.headEmail) own.email = u.email; // the login itself is the head coach until it hands over
        if (runs(own)) list.set(u.uid, own);
    }
    const own = list.get(u.uid);
    // An older copy with the same name as the login's own club is the same club.
    Object.values(found).flat().forEach(c => { if (c.uid !== u.uid && runs(c) && joined(c) && (c.headEmail || c.name !== own?.name)) list.set(c.uid, c); });
    return [...list.values()].map(whole).sort((a, b) => a.name.localeCompare(b.name));
}
/** The club being worked on, or null. */
export function current() { const list = all(); return list.find(c => c.uid === picked) || list[0] || null; }
export function pick(uid) { picked = uid; try { localStorage.setItem('om-club', uid); } catch (e) { } }

// ---------- Changing a club ----------
export const samePerson = (a, b) => (a.pid && b.pid ? a.pid === b.pid : low(a.name) === low(b.name) && (a.dob || '') === (b.dob || ''));
/** Every change starts from the newest copy; `edit(club)` returns the fields to save (club-roster.js). */
export const change = Roster.change;

const clubId = (name) => `club_${name.replace(/['/&]/g, '-')}`;
/** A new club with this person as head coach. A club of that name can't be created twice: its id is its name. */
export async function create(rawName, roster = []) {
    const name = clubCaps(rawName), p = ctx.getProfile() || {}, uid = clubId(name);
    await setDoc(doc(users(), uid), {
        role: 'team', name, headEmail: myEmail(), headCoachName: p.role === 'team' ? p.headCoachName || '' : p.name || '', coachEmails: [], coachRequests: [], athletes: [],
        country: p.country || 'India', state: p.state || '', district: p.district || '', createdBy: ctx.getUser().uid, createdAt: serverTimestamp(), confirmed: false
    });
    if (roster.length) await change(uid, () => ({ roster }));
    await tellAdmin(`New club: ${name}${p.district || p.state ? ` (${place(p)})` : ''}. Open Teams and confirm it if ${p.name || 'this person'} really runs this club.`).catch(e => console.warn('Admin not told', e.code));
    pick(uid);
    return uid;
}

/** A message for the site administrator. A person can have five unread ones. False when all five are taken. */
export async function tellAdmin(message) {
    const u = ctx.getUser(), name = ctx.getProfile()?.name || '';
    for (let n = 1; n <= 5; n++) {
        try {
            await setDoc(doc(ctx.db, `/artifacts/${ctx.appId}/public/data/admin_inbox`, `${u.uid}_${n}`), { userId: u.uid, userName: String(name).slice(0, 300), userEmail: u.email, message: String(message).slice(0, 2000), createdAt: serverTimestamp() });
            return true;
        } catch (e) { if (e.code !== 'permission-denied') throw e; }
    }
    return false;
}

const squash = (s) => low(clubOf(clubCaps(s))).replace(/[^\p{L}\p{N}]/gu, '');
function typos(a, b) { // edit distance, given up above 2
    if (Math.abs(a.length - b.length) > 2) return 3;
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) row = row.reduce((next, up, j) => [...next, j ? Math.min(up + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) : i], []);
    return row[b.length];
}
/** Clubs with this name, and clubs with a name so close that it may be the same one. */
export function alike(name, clubs) {
    const n = squash(name), near = (c) => { const o = squash(c.name); return o.length > 3 && n.length > 3 && (o.includes(n) || n.includes(o) || (Math.min(o.length, n.length) > 6 && typos(o, n) <= 2)); };
    const same = clubs.filter(c => squash(c.name) === n);
    return { same, near: clubs.filter(c => !same.includes(c) && near(c)).slice(0, 5) };
}

// ---------- Screens ----------
/** For a player who has signed up already: they send their ID, the coach types it. */
export const addByIdHtml = () => `<form class="om-panel club-find" id="club-player" data-club-player><label for="club-player-id">Player already has an account?</label>
    <div class="club-find__row"><input id="club-player-id" class="om-input" placeholder="OM-XX-XXX-0000000000" autocomplete="off" spellcheck="false" required><button class="om-btn om-btn--primary">Add player</button></div>
    <p class="om-fine">Type the player ID they send you. They join your roster with their account linked.</p><p class="om-claim__msg" role="status"></p></form>`;
/** Puts a signed-up player on the roster under their own ID, and answers their request if they sent one. */
export async function addPlayer(club, rawId, email = '') {
    const d = await Ids.linkToClub(rawId, club);
    await Ids.joinClubId(club.roster || [], d, club.uid);
    await change(club.uid, c => ({ roster: Ids.withPlayer(c.roster, d, email), pendingRequests: c.pendingRequests.filter(r => !r.pid || r.pid !== d.pid) }), true);
    return d;
}
const place = (c) => [c.district, c.state].filter(Boolean).join(', ');
export function switcherHtml(id) {
    const list = all(), cur = current();
    return list.length < 2 ? '' : `<div class="club-switch"><label class="om-label" for="${id}">Club</label><select id="${id}" class="om-input" data-club-switch>${list.map(c => `<option value="${esc(c.uid)}" ${c.uid === cur.uid ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>`;
}

const setupForm = (value = '') => `<form class="club-find" data-club-find><label for="club-name">Club name</label>
    <div class="club-find__row"><input id="club-name" class="om-input" maxlength="100" autocomplete="off" value="${esc(value)}" required><button class="om-btn om-btn--primary">Continue</button></div></form>
    <div data-club-found aria-live="polite">${askingHtml()}</div>`;

/** Clubs that put this person on their list of coaches, until they answer. */
const invitesHtml = () => { const list = invites(); return !list.length ? '' : `<section class="om-panel om-panel--accent" id="club-invites"><header class="om-panel__head"><h4>Clubs that added you as a coach</h4><span class="om-count">${list.length}</span></header>
    <p class="om-panel__sub">Join only a club you know. Its other coaches see the athletes you add.</p>
    <ul class="om-list">${list.map(c => `<li class="om-list__row"><div><strong>${esc(c.name)}</strong><span class="om-meta">${esc([place(c), headEmail(c) && `Head coach ${headEmail(c)}`].filter(Boolean).join(' · '))}</span></div>
        <div class="om-actions"><button type="button" class="om-btn om-btn--primary om-btn--sm" data-club-invite="join" data-uid="${esc(c.uid)}">Join</button><button type="button" class="om-btn om-btn--ghost om-btn--sm" data-club-invite="no" data-uid="${esc(c.uid)}">Decline</button></div></li>`).join('')}</ul></section>`; };

/** For a coach without a club. */
export function noClubHtml() {
    const team = ctx.getProfile()?.role === 'coach' ? ctx.getProfile().team : '';
    return `${invitesHtml()}<section class="om-panel om-panel--accent" id="club-setup"><header class="om-panel__head"><h4>Set up your club</h4></header>
        <p class="om-panel__sub">Type the club's name. If it is already here, you can ask to join it. If not, you create it and become its head coach.</p>${setupForm(['No-Team-Selected', 'Other'].includes(team) ? '' : team || '')}</section>
        <p class="om-fine">Has another coach already set up the club? They can also add you with this email: <strong class="club-email">${esc(myEmail())}</strong></p>`;
}

export const headerHtml = (c) => `<header class="club-head"><div><h4>${esc(c.name)}</h4><p class="om-panel__sub">${esc([place(c), isHead(c) ? 'You are the head coach' : 'You are a coach'].filter(Boolean).join(' · '))}</p></div>${switcherHtml('club-switch')}</header>${c.confirmed === false ? '<p class="club-note" id="club-waiting">The site administrator has not confirmed this club yet. You can already add athletes and send entries. Players can ask to join, and you can approve past results, once it is confirmed.</p>' : ''}${invitesHtml()}`;

/** Who can open the club, its address, and another club. */
export function accessHtml(c) {
    const head = isHead(c), asks = head ? c.coachRequests || [] : [], row = (who, tag, actions = '') => `<li class="om-list__row club-coach"><div><strong class="club-email">${esc(who)}</strong><span class="om-meta">${tag}</span></div>${actions ? `<div class="om-actions">${actions}</div>` : ''}</li>`;
    const act = (what, email, label, kind = 'ghost') => `<button type="button" class="om-btn om-btn--${kind} om-btn--sm" data-club-do="${what}" data-email="${esc(email)}">${label}</button>`;
    return `${asks.length ? `<section class="om-panel om-panel--accent" id="club-asks"><header class="om-panel__head"><h4>Coaches asking to join</h4><span class="om-count">${asks.length}</span></header>
        <p class="om-panel__sub">Let in only people you know. They will see every athlete's date of birth.</p>
        <ul class="om-list">${asks.map(r => row(r.email, esc(personName(r.name)), act('accept', r.email, 'Let in', 'primary') + act('decline', r.email, 'Decline'))).join('')}</ul></section>` : ''}
    <section class="om-panel" id="club-coaches"><header class="om-panel__head"><h4>Who runs this club</h4></header>
        <p class="om-panel__sub">Everyone here can see the athletes, their dates of birth and player IDs, change the roster, approve players and send entries. Only the head coach changes this list.</p>
        <ul class="om-list">${row(headEmail(c) || 'Nobody yet', `Head coach${head ? ' (you)' : c.headCoachName ? ` · ${esc(c.headCoachName)}` : ''}`)}
        ${(c.coachEmails || []).map(e => row(e, `Coach${e === myEmail() ? ' (you)' : ''}`, head ? act('head', e, 'Make head coach') + act('remove', e, 'Remove') : e === myEmail() ? act('leave', e, 'Leave club') : '')).join('')}</ul>
        ${head ? `<form class="club-find" data-club-add><label for="club-coach-email">Add a coach</label><div class="club-find__row"><input type="email" id="club-coach-email" class="om-input" placeholder="coach@example.com" autocomplete="off" required><button class="om-btn om-btn--primary">Add coach</button></div></form><p class="om-fine">Use the email they sign in with. They choose Coach when they sign up.</p>` : ''}
        <p class="om-claim__msg" role="status"></p></section>
    ${c.uid.startsWith('club_') ? `<details class="om-panel" id="club-details"><summary>Club address</summary><form class="club-address" data-club-address>
        <label>Address<textarea id="club-address" class="om-input" rows="2" maxlength="300">${esc(c.address || '')}</textarea></label><label>Pin code<input id="club-pin" class="om-input" inputmode="numeric" maxlength="10" value="${esc(c.pinCode || '')}"></label>
        <button class="om-btn om-btn--ghost">Save address</button></form><p class="om-claim__msg" role="status"></p></details>` : ''}
    <details class="om-panel" id="club-another"><summary>Set up or join another club</summary>${setupForm()}</details>`;
}

/** Fill the ID column, creating any ID that is missing. */
export async function fillIds(root, clubUid, roster) {
    const cells = () => root.querySelectorAll('[data-pid-row]');
    try {
        const ids = await Ids.syncIds(clubUid);
        if (current()?.uid !== clubUid) return; // another club was opened meanwhile
        shown = ids;
        cells().forEach(td => {
            const p = roster[Number(td.dataset.pidRow)];
            const known = p && (shown.some(d => d.pid === p.pid) ? p : { ...p, pid: shown.find(d => d.name === personName(p.name) && d.dob === p.dob)?.pid });
            if (p) td.innerHTML = Ids.idCell(known, shown);
            if (shown.find(d => d.pid === known?.pid)?.claimedBy) td.closest('tr').querySelector('[data-unsynced]')?.remove();
        });
    } catch (e) {
        console.error('Player IDs', e);
        cells().forEach(td => { td.textContent = 'IDs did not load. Reload the page.'; });
    }
}

// ---------- Actions ----------
async function findClub(form) {
    const out = form.parentElement.querySelector('[data-club-found]'), name = clubCaps(form.querySelector('input').value), say = (t) => { out.innerHTML = `<p class="club-note">${t}</p>`; };
    if (squash(name).length < 3) return say('Type the full name of the club.');
    asking = '';
    say('Looking for the club…');
    let clubs;
    try { clubs = (await getDocs(query(users(), where('role', '==', 'team')))).docs.map(d => userFrom(d)).filter(c => c.name); }
    catch (e) { console.error('Find club', e); return say('The clubs did not load. Check your connection and try again.'); }
    const { same, near } = alike(name, clubs), mine = new Set(all().map(c => c.uid));
    // Everyone sees only their own request, so ask for each club on the list.
    const asked = new Set((await Promise.all([...same, ...near].map(async c => [c.uid, (await getDoc(doc(Roster.coachAsksOf(c.uid), ctx.getUser().uid)).catch(() => null))?.exists()]))).filter(([, yes]) => yes).map(([id]) => id));
    const row = (c) => `<li class="om-list__row"><div><strong>${esc(c.name)}</strong><span class="om-meta">${esc([place(c), headEmail(c) ? c.headCoachName && `Head coach ${c.headCoachName}` : 'No head coach yet'].filter(Boolean).join(' · '))}</span></div>
        <div class="om-actions">${mine.has(c.uid) ? '<span class="om-meta">You already run this club</span>' : asked.has(c.uid) || (c.coachRequests || []).some(r => low(r.email) === myEmail()) ? '<span class="om-meta">You asked to join. The head coach has to say yes.</span>' : `<button type="button" class="om-btn om-btn--primary om-btn--sm" data-club-ask="${esc(c.uid)}">Ask to join</button>`}</div></li>`;
    out.innerHTML = (same.length ? `<p class="club-note">This club is already here.</p><ul class="om-list">${same.map(row).join('')}</ul>` : '')
        + (!same.length && near.length ? `<p class="club-note">Is it one of these?</p><ul class="om-list">${near.map(row).join('')}</ul>` : '')
        + (same.length ? '' : `<p class="club-note">${near.length ? 'If not, create' : 'This club is not here yet. Create'} <strong>${esc(name)}</strong> and you become its head coach. Check the spelling: results are matched by this name.</p><button type="button" class="om-btn om-btn--${near.length ? 'ghost' : 'primary'}" data-club-create="${esc(name)}">Create this club</button>`);
}

let asking = ''; // the answer to the last request, kept while the page redraws
const askingHtml = () => (asking ? `<p class="club-note" role="status">${esc(asking)}</p>` : '');
async function askToJoin(uid) {
    const name = ctx.getProfile()?.name || '', u = ctx.getUser();
    const snap = await getDoc(doc(users(), uid));
    if (!snap.exists()) throw new Error('This club no longer exists.');
    const club = userFrom(snap);
    await setDoc(doc(Roster.coachAsksOf(uid), u.uid), { name: String(name).slice(0, 120), email: myEmail(), at: Date.now() });
    await acceptClub(uid); // asking is saying yes: once let in, the club is theirs
    // Nobody can say yes in a club without a head coach, so the admin is told.
    if (!headEmail(club) && !await tellAdmin(`Asks to run ${club.name}, which has no head coach.`)) return 'You asked to join. The site administrator still has five unread messages from you, so this one was not sent. Try again later.';
    return headEmail(club) ? 'You asked to join. The head coach has to say yes.' : 'This club has no head coach yet, so your request went to the site administrator.';
}

const answered = (c, e) => ({ coachRequests: c.coachRequests.filter(r => low(r.email) !== e) }); // the ones older clubs keep
const ACTIONS = {
    accept: { edit: (c, e) => ({ ...answered(c, e), coachEmails: [...new Set([...c.coachEmails, e])] }), done: (e) => `${e} can now run the club.` },
    decline: { edit: (c, e) => answered(c, e), done: () => 'Request declined.' },
    remove: { sure: (e, c) => `Remove ${e}? They will no longer see ${c.name}.`, edit: (c, e) => ({ coachEmails: c.coachEmails.filter(x => x !== e) }), done: (e) => `${e} removed.` },
    leave: { sure: (e, c) => `Leave ${c.name}? To come back, the head coach has to add you again.`, edit: (c, e) => ({ coachEmails: c.coachEmails.filter(x => x !== e) }), done: () => 'You left the club.' },
    head: { sure: (e, c) => `Make ${e} the head coach of ${c.name}? You stay on as a coach, and only they can change who has access.`, edit: (c, e) => ({ headEmail: e, headCoachName: '', coachEmails: [...new Set([...c.coachEmails.filter(x => x !== e), myEmail()])] }), done: (e) => `${e} is now the head coach.` }
};

document.addEventListener('submit', async (e) => {
    const form = e.target;
    if (form.matches('[data-club-find]')) { e.preventDefault(); findClub(form); return; }
    if (!form.matches('[data-club-add], [data-club-address], [data-club-player]')) return;
    e.preventDefault();
    const club = current(), btn = form.querySelector('button'), msg = form.querySelector('.om-claim__msg') || form.parentElement.querySelector('.om-claim__msg'), v = (id) => form.querySelector(id).value.trim();
    if (!club) return;
    btn.disabled = true; msg.textContent = '';
    if (form.matches('[data-club-player]')) {
        try {
            const d = await addPlayer(club, v('#club-player-id'));
            const box = document.getElementById('club-player-id'); if (box) box.value = '';
            toast(`${d.name} is on your roster.`);
        } catch (err) { console.warn('Add by ID', err); (document.querySelector('#club-player .om-claim__msg') || msg).textContent = err.code ? failed(err, 'Add by ID') : err.message; }
        finally { btn.disabled = false; }
        return;
    }
    try {
        if (form.matches('[data-club-add]')) {
            const email = low(v('#club-coach-email'));
            if (email === headEmail(club) || (club.coachEmails || []).includes(email)) { msg.textContent = 'They already run this club.'; return; }
            if ((club.coachEmails || []).length >= 30) { msg.textContent = 'A club can have 30 coaches. Remove one first.'; return; }
            await change(club.uid, c => ACTIONS.accept.edit(c, email));
            for (const r of (club.coachRequests || []).filter(r => r.id && low(r.email) === email)) await deleteDoc(doc(Roster.coachAsksOf(club.uid), r.id));
            const box = document.getElementById('club-coach-email'); if (box) box.value = '';
            toast('Coach added.');
        } else { await change(club.uid, () => ({ address: v('#club-address'), pinCode: v('#club-pin') })); toast('Address saved.'); }
    } catch (err) { msg.textContent = failed(err, 'Club'); } finally { btn.disabled = false; }
});
document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-club-do], [data-club-ask], [data-club-create], [data-club-invite]');
    if (!b) return;
    const club = current(), { clubDo, clubAsk, clubCreate, clubInvite, uid, email } = b.dataset, a = ACTIONS[clubDo];
    if (a && (!club || (a.sure && !confirm(a.sure(email, club))))) return;
    b.disabled = true;
    try {
        if (a) {
            if (clubDo === 'head') await acceptClub(club.uid); // stays on as a coach
            await change(club.uid, c => a.edit(c, email));
            for (const r of (club.coachRequests || []).filter(r => r.id && ['accept', 'decline'].includes(clubDo) && low(r.email) === email)) await deleteDoc(doc(Roster.coachAsksOf(club.uid), r.id));
            toast(a.done(email));
        }
        else if (clubInvite) {
            ctx.onSwitch(); // clears the page first: what is typed after the club opens must stay
            if (clubInvite === 'join') { await acceptClub(uid); pick(uid); follow(); await Promise.all([...details.values()].map(d => d.ready)); toast('You joined the club.'); }
            else { await change(uid, c => ({ coachEmails: c.coachEmails.filter(x => low(x) !== myEmail()) })); toast('Declined.'); }
            ctx.onChange();
        }
        else if (clubAsk) {
            asking = await askToJoin(clubAsk);
            const box = b.isConnected ? b.closest('[data-club-found]') : document.querySelector('[data-club-found]'); // saving the profile may have redrawn the page
            if (box) box.innerHTML = askingHtml();
        }
        else { await create(clubCreate); toast(`${clubCreate} is ready. Add your athletes next.`); }
    } catch (err) {
        b.disabled = false;
        toast(clubCreate && err.code === 'permission-denied' ? 'Somebody has just created this club. Press Continue again to ask to join it.' : failed(err, 'Club'), 'error');
    }
});
document.addEventListener('change', (e) => {
    if (!e.target.matches('[data-club-switch]')) return;
    pick(e.target.value); ctx.onSwitch();
});
