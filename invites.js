// invites.js — an organiser invites clubs to a competition, inside the website.
//   invitations/{competitionId}_{clubUid}: { competitionId, clubUid, sentBy, sentAt, status: 'sent' | 'entered' | 'declined' }
// The competition's name and dates are read from the competition itself, so an invitation never shows old details.
// The club answers with the normal entry form. The site sends no emails: coaches see invitations when they open it.
import { doc, getDocs, setDoc, updateDoc, deleteDoc, collection, query, where, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { esc, endOf, statusOf } from "./hub.js";
import { compFrom, safeId, userFrom } from "./names.js";
import * as Clubs from "./clubs.js";

let ctx = null; // { db, appId, getUser, onInvites, enterTeam }
export function initInvites(c) { ctx = c; }
const path = (n) => `/artifacts/${ctx.appId}/public/data/${n}`;
const invitations = () => collection(ctx.db, path('invitations'));
const idOf = (compId, clubUid) => `${compId}_${clubUid}`;
const low = (s) => String(s || '').toLowerCase();
const toast = (m, k = 'ok') => window.omToast?.(m, k);
const STATUS = ['sent', 'entered', 'declined'];
const read = (d) => ({ id: d.id, competitionId: safeId(d.data().competitionId), clubUid: safeId(d.data().clubUid), status: STATUS.includes(d.data().status) ? d.data().status : 'sent' });
const day = (s) => { const d = new Date(s); return s && !Number.isNaN(+d) ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; };

// ---------------------------------------------------------------------
// The coach's side: invitations to the clubs they run
// ---------------------------------------------------------------------
const following = new Map(); // club → { stop, list }
const comps = new Map();     // competition → { stop, data }, followed live: dates change, and entries open and close
let owner = '';

/** Follow the invitations of every club this person runs. Safe to call often. */
export function watchInvites() {
    const me = ctx.getUser()?.uid || '', clubs = new Map((me ? Clubs.all() : []).map(c => [c.uid, c]));
    if (me !== owner) { following.forEach(f => f.stop()); following.clear(); owner = me; }
    following.forEach((f, uid) => { if (!clubs.has(uid)) { f.stop(); following.delete(uid); } });
    watchComps();
    clubs.forEach((c, uid) => {
        if (following.has(uid)) return;
        const f = { stop: () => { }, list: [] };
        following.set(uid, f);
        const listen = (tries) => {
            f.stop = onSnapshot(query(invitations(), where('clubUid', '==', uid)), snap => {
                f.list = snap.docs.map(read).filter(i => i.competitionId);
                watchComps(); ctx.onInvites();
            }, e => {
                console.warn('Invitations', e.code);
                if (tries && following.get(uid) === f) setTimeout(() => { if (following.get(uid) === f) listen(tries - 1); }, 1500);
            });
        };
        listen(3);
    });
}

function watchComps() {
    const wanted = new Set([...following.values()].flatMap(f => f.list.map(i => i.competitionId)));
    comps.forEach((c, id) => { if (!wanted.has(id)) { c.stop(); comps.delete(id); } });
    wanted.forEach(id => {
        if (comps.has(id)) return;
        const c = { stop: () => { }, data: null };
        comps.set(id, c);
        const listen = (tries) => {
            c.stop = onSnapshot(doc(ctx.db, path('competitions'), id), s => { c.data = s.exists() ? compFrom(s) : null; ctx.onInvites(); }, e => {
                console.warn('Invited competition', e.code);
                if (tries && comps.get(id) === c) setTimeout(() => { if (comps.get(id) === c) listen(tries - 1); }, 1500);
            });
        };
        listen(3);
    });
}

/** Invitations that can still be answered: [{ comp, club, status }], the next competition first. */
export function openInvites() {
    const clubs = new Map(Clubs.all().map(c => [c.uid, c]));
    return [...following].flatMap(([uid, f]) => f.list.map(i => ({ comp: comps.get(i.competitionId)?.data, club: clubs.get(uid), status: i.status })))
        .filter(x => x.comp && x.club && x.status !== 'declined' && !x.comp.isArchived && x.comp.competitionSettings?.registrationConfig?.enabled && statusOf(x.comp) !== 'results')
        .sort((a, b) => endOf(a.comp).localeCompare(endOf(b.comp)));
}

export function invitesHtml() {
    const list = openInvites(), several = Clubs.all().length > 1;
    if (!list.length) return '';
    const row = ({ comp, club, status }) => {
        const start = day(comp.startDate || comp.date), end = day(comp.endDate), data = `data-comp="${esc(comp.id)}" data-uid="${esc(club.uid)}"`, last = day(comp.competitionSettings.registrationConfig.editCutoffDate);
        return `<li class="om-list__row"><div><strong>${esc(comp.name)}</strong>${status === 'entered' ? ' <span class="om-tag om-tag--final">Entry sent</span>' : ''}
            <span class="om-meta">${esc([several && `For ${club.name}`, start + (end && end !== start ? ` – ${end}` : ''), [comp.district, comp.state].filter(Boolean).join(', '), comp.level].filter(Boolean).join(' · '))}</span>
            <span class="om-meta">${esc([comp.organizerName && `From ${comp.organizerName}`, last && `Cutoff date ${last}`, comp.competitionSettings.registrationConfig.entryChanges === 'never' && "An entry can't be changed after it is sent"].filter(Boolean).join(' · '))}</span></div>
            <div class="om-actions">${status === 'entered' ? `<button type="button" class="om-btn om-btn--ghost om-btn--sm" data-invite="enter" ${data}>Open entry</button>`
                : `<button type="button" class="om-btn om-btn--primary om-btn--sm" data-invite="enter" ${data}>Enter team</button><button type="button" class="om-btn om-btn--ghost om-btn--sm" data-invite="no" ${data}>Not going</button>`}</div></li>`;
    };
    return `<section class="om-panel om-panel--accent invites" aria-label="Invitations"><header class="om-panel__head"><h4>Invitations</h4><span class="om-count">${list.filter(x => x.status === 'sent').length} new</span></header>
        <ul class="om-list">${list.map(row).join('')}</ul></section>`;
}

const answer = (compId, clubUid, status) => updateDoc(doc(ctx.db, path('invitations'), idOf(compId, clubUid)), { status });
/** The club's entry is in. The organiser sees it on the list; without an invitation nothing happens. */
export async function markEntered(compId, clubUid) {
    if (following.get(clubUid)?.list.some(i => i.competitionId === compId && i.status !== 'entered')) await answer(compId, clubUid, 'entered').catch(e => console.warn('Invitation not updated', e.code));
}

// ---------------------------------------------------------------------
// The organiser's side: under the registration link
// ---------------------------------------------------------------------
let panel = null; // { comp, clubs, sent: Map(clubUid → status), entered: Set, picked: Set, search, busy, error }
const box = () => document.getElementById('reg-invites');

export async function openInvitePanel(comp) {
    const p = panel = { comp, clubs: null, sent: new Map(), entered: new Set(), picked: new Set(), search: '', busy: false, error: '' };
    paintPanel();
    if (!comp.competitionSettings?.registrationConfig?.enabled) return;
    try {
        const here = where('competitionId', '==', comp.id);
        const [teams, sent, regs] = await Promise.all([
            getDocs(query(collection(ctx.db, path('users')), where('role', '==', 'team'))),
            getDocs(query(invitations(), here)),
            getDocs(query(collection(ctx.db, path('registrations')), here))
        ]);
        if (panel !== p) return;
        const near = (c) => (c.state === comp.state ? (c.district === comp.district ? 0 : 1) : 2);
        // A club nobody runs yet has no one to read an invitation.
        p.clubs = teams.docs.map(d => userFrom(d)).filter(c => c.name && !c.mergedInto && Clubs.headEmail(c)).sort((a, b) => near(a) - near(b) || a.name.localeCompare(b.name));
        sent.docs.map(read).forEach(i => p.sent.set(i.clubUid, i.status));
        regs.docs.forEach(d => { if (d.data().clubUid) p.entered.add(d.data().clubUid); });
    } catch (e) { console.error('Invite clubs', e); p.error = 'The clubs did not load. Close this window and try again.'; }
    if (panel === p) paintPanel();
}
export function closeInvitePanel() { panel = null; }

// "Entered" needs an entry that is there: the organiser may have deleted it.
const stateOf = (p, c) => { const s = p.sent.get(c.uid) || ''; return p.entered.has(c.uid) ? 'entered' : s === 'entered' ? 'sent' : s; };
const canInvite = (p, c) => !stateOf(p, c);
const shown = (p) => { const q = low(p.search).trim(); return p.clubs.filter(c => !q || low(`${c.name} ${c.district} ${c.state}`).includes(q)); };

function paintPanel() {
    const el = box(), p = panel;
    if (!el || !p) return;
    const wrap = (inner) => { el.innerHTML = `<h4 class="invite-title">Invite clubs on OneMallakhamb</h4>${inner}`; };
    if (!p.comp.competitionSettings?.registrationConfig?.enabled) return wrap('<p class="om-meta">Press Save Settings first. Then you can invite clubs here.</p>');
    if (p.error) return wrap(`<p class="om-meta" role="alert">${esc(p.error)}</p>`);
    if (!p.clubs) return wrap('<p class="om-meta">Loading clubs…</p>');
    wrap(`<p class="om-meta">Their coaches see the invitation on their home page and enter their team from there. The site doesn't send emails, so tell a club with no answer yourself.</p>
        <input type="search" id="invite-search" class="om-input" placeholder="Club, district or state" aria-label="Find a club" autocomplete="off" value="${esc(p.search)}">
        <div class="invite-bar"><label class="om-check"><input type="checkbox" id="invite-all"> Select all shown</label><span class="om-meta" id="invite-sum" aria-live="polite"></span></div>
        <ul class="om-list invite-list"></ul>
        <button type="button" class="om-btn om-btn--primary" id="invite-send"></button>`);
    paintList();
}
function paintList() {
    const el = box(), p = panel, list = shown(p), tag = { sent: '<span class="om-tag">Invited</span>', entered: '<span class="om-tag om-tag--final">Entered</span>', declined: '<span class="om-tag">Not going</span>' };
    el.querySelector('.invite-list').innerHTML = list.map(c => {
        const st = stateOf(p, c), more = st === 'sent' ? 'withdraw' : st === 'declined' ? 'again' : '';
        return `<li class="om-list__row"><label class="invite-club"><input type="checkbox" data-invite-club="${esc(c.uid)}" ${st ? 'disabled' : ''} ${p.picked.has(c.uid) ? 'checked' : ''}><span><strong>${esc(c.name)}</strong><span class="om-meta">${esc([c.district, c.state].filter(Boolean).join(', '))}</span></span></label>
            <div class="om-actions">${tag[st] || ''}${more ? `<button type="button" class="om-link" data-invite-${more}="${esc(c.uid)}" aria-label="${more === 'again' ? 'Invite' : 'Withdraw the invitation to'} ${esc(c.name)}${more === 'again' ? ' again' : ''}">${more === 'again' ? 'Invite again' : 'Withdraw'}</button>` : ''}</div></li>`;
    }).join('') || '<li class="om-list__row om-dim">No club matches.</li>';
    paintBar();
}
function paintBar() {
    const el = box(), p = panel, free = shown(p).filter(c => canInvite(p, c)), n = p.picked.size, all = el.querySelector('#invite-all'), send = el.querySelector('#invite-send');
    all.checked = free.length > 0 && free.every(c => p.picked.has(c.uid)); all.disabled = !free.length || p.busy;
    const count = (s) => p.clubs.filter(c => stateOf(p, c) === s).length;
    el.querySelector('#invite-sum').textContent = [`${count('sent')} invited`, `${count('entered')} entered`, `${count('declined')} not going`].join(' · ');
    send.disabled = !n || p.busy; send.textContent = p.busy ? 'Sending…' : n ? `Send ${n} invitation${n === 1 ? '' : 's'}` : 'Send invitations';
}

async function sendTo(p, uids) {
    p.busy = true; paintBar();
    let sent = 0, last = null;
    // One write per club: the rules look up each club, and a few at a time is quick enough.
    for (let i = 0; i < uids.length; i += 10) await Promise.all(uids.slice(i, i + 10).map(async uid => {
        try {
            await setDoc(doc(ctx.db, path('invitations'), idOf(p.comp.id, uid)), { competitionId: p.comp.id, clubUid: uid, sentBy: ctx.getUser().uid, sentAt: serverTimestamp(), status: 'sent' });
            p.sent.set(uid, 'sent'); p.picked.delete(uid); sent++;
        } catch (e) { console.error('Invitation', e); last = e; }
    }));
    p.busy = false;
    if (last) toast(`${sent ? `${sent} sent, ` : ''}${uids.length - sent} not sent. Check your connection and that registration is still open, then try again.`, 'error');
    else toast(sent === 1 ? 'Invitation sent.' : `${sent} invitations sent.`);
    if (panel === p && box()?.querySelector('.invite-list')) paintList();
}

document.addEventListener('input', (e) => {
    if (e.target.id !== 'invite-search' || !panel) return;
    panel.search = e.target.value; paintList();
});
document.addEventListener('change', (e) => {
    const p = panel, uid = e.target.dataset?.inviteClub;
    if (!p || !(uid || e.target.id === 'invite-all')) return;
    if (uid) { p.picked[e.target.checked ? 'add' : 'delete'](uid); paintBar(); return; }
    shown(p).filter(c => canInvite(p, c)).forEach(c => p.picked[e.target.checked ? 'add' : 'delete'](c.uid));
    paintList();
});
document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-invite], [data-invite-withdraw], [data-invite-again], #invite-send');
    if (!b) return;
    const { invite, comp, uid, inviteWithdraw, inviteAgain } = b.dataset, p = panel;
    if (invite === 'enter') { Clubs.pick(uid); ctx.enterTeam(comp); return; }
    if (invite === 'no') {
        if (!confirm(`Tell the organiser that your team is not going to ${comps.get(comp)?.data?.name || 'this competition'}? You can still enter with their link.`)) return;
        b.disabled = true;
        try { await answer(comp, uid, 'declined'); toast('The organiser can see that you are not going.'); }
        catch (err) { console.error('Invitation', err); b.disabled = false; toast('Not saved. Check your connection and try again.', 'error'); }
        return;
    }
    if (!p || p.busy) return;
    if (b.id === 'invite-send') return void sendTo(p, [...p.picked]);
    if (inviteAgain) return void sendTo(p, [inviteAgain]);
    b.disabled = true;
    try { await deleteDoc(doc(ctx.db, path('invitations'), idOf(p.comp.id, inviteWithdraw))); p.sent.delete(inviteWithdraw); if (panel === p) paintList(); }
    catch (err) { console.error('Withdraw', err); b.disabled = false; toast('Not withdrawn. Check your connection and try again.', 'error'); }
});

/** The organiser deleted a club's entry. With no other entry, its invitation is open again, so the club can send a new one. */
export async function entryDeleted(compId, clubUid) {
    if (!clubUid) return;
    try {
        const left = await getDocs(query(collection(ctx.db, path('registrations')), where('competitionId', '==', compId)));
        if (left.docs.some(d => d.data().clubUid === clubUid)) return;
        const mine = (await getDocs(query(invitations(), where('competitionId', '==', compId)))).docs.find(d => d.data().clubUid === clubUid);
        if (mine?.data().status === 'entered') await setDoc(mine.ref, { competitionId: compId, clubUid, sentBy: ctx.getUser().uid, sentAt: serverTimestamp(), status: 'sent' });
    } catch (e) { console.warn('Invitation not reopened', e.code); } // entries may be closed by now
}

/** Before a competition is deleted for good. */
export async function deleteInvites(compId) {
    const snap = await getDocs(query(invitations(), where('competitionId', '==', compId)));
    await Promise.all(snap.docs.map(d => deleteDoc(d.ref)));
}
