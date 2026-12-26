// cleanup.js — admin tool: moves what older versions left in public competitions to where only
// the organiser, listed scorers (marks) and the admin can read it. Places and final scores never change.
// Club rosters and requests that still hold dates of birth where everyone signed in can read them move too.
// Player IDs work like a key, so they go from results that are linked in another way, and from link requests.
import { doc, getDoc, getDocs, collection, runTransaction, updateDoc, deleteField } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { splitMarks, joinMarks } from "./judging.js";
import { groupStandings, audit } from "./accounts.js";
import { esc } from "./hub.js";
import { isOld, movePrivate, whole } from "./club-roster.js";

let ctx = null;
export function initCleanup(c) { ctx = c; }
const compRef = (id) => doc(ctx.db, `/artifacts/${ctx.appId}/public/data/competitions`, id);
const priv = (id, name) => doc(ctx.db, `/artifacts/${ctx.appId}/public/data/competitions/${id}/private`, name);
const copy = (v) => JSON.parse(JSON.stringify(v ?? null));

const finals = (athletes) => JSON.stringify((athletes || []).map(a => [a.id, Object.entries(a.scores || {}).map(([st, c]) => [st, Object.entries(c || {}).map(([k, v]) => [k, v && typeof v === 'object' ? [v.averageScore ?? null, v.tieBreakerScore ?? null] : v])])]));
const places = (comp) => JSON.stringify(groupStandings(comp).map(g => [g.group, g.event, g.rows.map(r => [r.a.id, r.rank, r.score])]));

const mail = (e) => String(e || '').trim().toLowerCase();
/** What would change in one competition. Throws if any score, place or mark would not survive. */
export function planClean(comp, { marks = true, dobs = false, keys = false } = {}, had = {}, pids = {}, accounts = {}) {
    const before = comp.allAthletes || [];
    const split = marks ? splitMarks(copy(before)) : { athletes: copy(before), marks: {} };
    const found = Object.fromEntries(Object.entries(split.marks).filter(([, m]) => m.jScores?.length || m.superior !== null));
    const dates = {}, mails = {};
    if (dobs) split.athletes.forEach(a => { if (a.dob) dates[a.id] = a.dob; delete a.dob; });
    let nKeys = 0;
    if (keys) split.athletes.forEach(a => {
        const pid = a.pid || (a.omId && pids[a.omId]), owner = accounts[mail(a.email)];
        if (owner && !a.uid && !(a.rejectedUids || []).includes(owner)) a.uid = owner; // the email linked this result: from now on the account does
        // An ID that is all that links this result stays until the player has an account. An email never stays public.
        const gone = ['email', ...(a.uid || (a.omId && pid) ? ['omId', 'legacyOmId'] : [])].filter(k => a[k]);
        if (a.email && !a.uid) mails[a.id] = a.email;
        if (!gone.length) return;
        nKeys++;
        gone.forEach(k => delete a[k]);
        if (pid) a.pid = pid;
    });
    if (finals(before) !== finals(split.athletes) || places(comp) !== places({ ...comp, allAthletes: split.athletes })) throw new Error('A score or place would change');
    if (marks) {
        const back = JSON.stringify((joinMarks(copy(split.athletes), found)).map(a => Object.values(a.scores || {}).map(c => Object.values(c || {}).map(v => [v?.jScores?.length ? v.jScores : null, v?.superior ?? null]))));
        if (back !== JSON.stringify(before.map(a => Object.values(a.scores || {}).map(c => Object.values(c || {}).map(v => [v?.jScores?.length ? v.jScores : null, v?.superior ?? null]))))) throw new Error('A mark would be lost');
    }
    return { athletes: split.athletes, marks: { ...(had.marks || {}), ...found }, dobs: { ...(had.dobs || {}), ...dates }, emails: { ...(had.emails || {}), ...mails }, nMails: Object.keys(mails).length, nMarks: Object.keys(found).length, nDobs: before.filter(a => a.dob).length, nKeys };
}

let list = [], clubs = [], links = [], pids = {}, accounts = {};
const LINK_PRIVATE = ['requesterDob', 'requesterEmail', 'requesterOmId'];
const col = (name) => collection(ctx.db, `/artifacts/${ctx.appId}/public/data/${name}`);
const people = (c) => [...(c.roster || []), ...(c.pendingRequests || [])];
async function check() {
    const [users, asked, ids] = await Promise.all([getDocs(col('users')), getDocs(col('link_requests')), getDocs(col('player_ids'))]);
    pids = Object.fromEntries(ids.docs.map(d => [d.id, d.data().pid]).filter(([, p]) => p));
    // Two profiles with one email: link neither.
    accounts = {};
    users.docs.forEach(d => { const u = d.data(), k = mail(u.email); if (k && u.role === 'player' && !u.isPlaceholder) accounts[k] = k in accounts ? '' : d.id; });
    clubs = users.docs.map(d => ({ ...d.data(), uid: d.id })).filter(c => c.role === 'team' && isOld(c));
    links = asked.docs.filter(d => LINK_PRIVATE.some(k => k in d.data()));
    const snap = await getDocs(collection(ctx.db, `/artifacts/${ctx.appId}/public/data/competitions`));
    list = snap.docs.filter(d => d.id !== 'global_settings').map(d => {
        const comp = { ...d.data(), id: d.id };
        try { const p = planClean(comp, { marks: true, dobs: true, keys: true }, {}, pids, accounts); return { comp, nMarks: p.nMarks, nDobs: p.nDobs, nKeys: p.nKeys }; }
        catch (e) { return { comp, nMarks: 0, nDobs: 0, nKeys: 0, error: e.message }; }
    }).filter(x => x.nMarks || x.nDobs || x.nKeys || x.error);
}

function saveBackup() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ savedAt: new Date().toISOString(), competitions: list.map(x => ({ id: x.comp.id, name: x.comp.name, allAthletes: x.comp.allAthletes })), clubs: clubs.map(c => ({ id: c.uid, name: c.name, roster: c.roster || [], pendingRequests: c.pendingRequests || [] })), linkRequests: links.map(d => ({ id: d.id, ...Object.fromEntries(LINK_PRIVATE.map(k => [k, d.data()[k] ?? null])) })) }, null, 1)], { type: 'application/json' }));
    a.download = `onemallakhamb-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(a); a.click(); a.remove();
}

export async function cleanOne(id, what) {
    let n = null;
    await runTransaction(ctx.db, async (tx) => {
        const [c, s, d] = await Promise.all([tx.get(compRef(id)), tx.get(priv(id, 'scores')), tx.get(priv(id, 'dobs'))]);
        const p = planClean({ ...c.data(), id }, what, { marks: s.data()?.marks, dobs: d.data()?.dobs, emails: d.data()?.emails }, pids, accounts);
        n = { marks: what.marks ? p.nMarks : 0, dobs: what.dobs ? p.nDobs : 0, keys: what.keys ? p.nKeys : 0 };
        if (!n.marks && !n.dobs && !n.keys) return;
        tx.update(compRef(id), { allAthletes: p.athletes });
        if (n.marks) tx.set(priv(id, 'scores'), { marks: p.marks });
        if (n.dobs || p.nMails) tx.set(priv(id, 'dobs'), { dobs: p.dobs, emails: p.emails });
    });
    // Read back what the public now sees.
    const now = (await getDoc(compRef(id))).data(), left = planClean({ ...now, id }, { marks: true, dobs: true, keys: true }, {}, pids);
    if ((what.marks && left.nMarks) || (what.dobs && left.nDobs) || (what.keys && left.nKeys)) throw new Error('Some of it is still public');
    await audit('PRIVATE_DATA_MOVED', `${now.name || id}: ${n.marks} score(s) and ${n.dobs} date(s) of birth moved out of the public file, ${n.keys} player ID(s) or email(s) taken out`, { competitionId: id });
    return n;
}

/** Moves one older club's roster and requests, and checks that every athlete and date is still there. */
export async function cleanClub(club) {
    await movePrivate(club.uid);
    const now = (await getDoc(doc(col('users'), club.uid))).data(), [{ roster }] = await whole([{ ...now, uid: club.uid }]);
    const key = (p) => [String(p.dob || '').trim(), String(p.email || '').trim(), p.pid || ''].join('|'), sorted = (l) => JSON.stringify((l || []).map(key).sort());
    if (isOld(now) || (now.athletes || []).some(a => a.dob || a.email)) throw new Error('Some of it can still be read');
    if (sorted(roster) !== sorted(club.roster)) throw new Error('The club changed while it was moved. Compare it with the backup');
}

export async function openCleanup() {
    let box = document.getElementById('cleanup-dialog');
    if (!box) { box = document.createElement('dialog'); box.id = 'cleanup-dialog'; box.className = 'om-dialog'; box.setAttribute('aria-labelledby', 'cleanup-title'); document.body.append(box); }
    const draw = (html) => { box.innerHTML = `<h3 id="cleanup-title">Clean up old public data</h3>${html}<div class="om-actions"><button type="button" class="om-btn om-btn--ghost" data-clean="close">Close</button></div>`; };
    box.onclick = async (e) => {
        const act = e.target.closest('[data-clean]')?.dataset.clean;
        if (act === 'close') box.close();
        if (act !== 'run') return;
        const what = { marks: box.querySelector('#clean-marks').checked, dobs: box.querySelector('#clean-dobs').checked, keys: !!box.querySelector('#clean-keys')?.checked, clubs: !!box.querySelector('#clean-clubs')?.checked };
        if (!what.marks && !what.dobs && !what.keys && !what.clubs) return;
        saveBackup();
        const done = [];
        const refused = (err) => esc(err.code === 'permission-denied' ? 'The database refused it.' : err.message);
        if (what.clubs) {
            draw('<p role="status">Moving the clubs…</p>');
            let moved = 0;
            for (const c of clubs) {
                try { await cleanClub(c); moved++; }
                catch (err) { console.error('Clean-up', c.uid, err); done.push(`<li><strong>${esc(c.name || c.uid)}: not finished.</strong> ${refused(err)}</li>`); }
            }
            try { for (const d of links) await updateDoc(d.ref, Object.fromEntries(LINK_PRIVATE.filter(k => k in d.data()).map(k => [k, deleteField()]))); }
            catch (err) { console.error('Clean-up', err); done.push(`<li><strong>Requests to link a result: not finished.</strong> ${refused(err)}</li>`); }
            done.push(`<li>Clubs: ${moved} of ${clubs.length} moved.</li>`);
            await audit('PRIVATE_DATA_MOVED', `${moved} club roster(s) and ${links.length} link request(s) cleaned`);
        }
        for (const x of what.marks || what.dobs || what.keys ? list : []) {
            draw(`<p role="status">Moving ${esc(x.comp.name || x.comp.id)}…</p>`);
            try { const n = await cleanOne(x.comp.id, what); done.push(`<li>${esc(x.comp.name)}: done. ${n.marks} scores, ${n.dobs} dates of birth moved, ${n.keys} player IDs or emails taken out.</li>`); }
            catch (err) { console.error('Clean-up', x.comp.id, err); done.push(`<li><strong>${esc(x.comp.name)}: not changed.</strong> ${refused(err)}</li>`); }
        }
        draw(`<p role="status">Finished. A backup was saved to your downloads. It holds the marks${what.dobs || what.clubs ? ' and dates of birth' : ''}, so keep it private.</p><ul>${done.join('')}</ul>`);
    };
    draw('<p role="status">Checking competitions and clubs…</p>');
    box.showModal();
    try { await check(); } catch (e) { draw('<p>The data did not load. Check your connection and try again.</p>'); return; }
    if (!list.length && !clubs.length && !links.length) { draw('<p>Nothing to clean up. No competition or club has private details where others can read them.</p>'); return; }
    const n = clubs.flatMap(people).filter(p => p?.dob).length + links.filter(d => d.data().requesterDob).length;
    draw(`<p>Some older data still has private details where other people can read them. This moves them to a private place. Final scores and places stay exactly the same.</p>
        <ul>${clubs.length || links.length ? `<li><strong>Clubs</strong><br>${clubs.length} club${clubs.length === 1 ? '' : 's'}, ${n} dates of birth</li>` : ''}${list.map(x => `<li><strong>${esc(x.comp.name || x.comp.id)}</strong><br>${x.error ? `Can't be moved safely: ${esc(x.error)}` : `${x.nMarks} scores with judges' marks, ${x.nDobs} dates of birth, ${x.nKeys} player IDs or emails`}</li>`).join('')}</ul>
        <label><input type="checkbox" id="clean-marks" ${list.length ? 'checked' : 'disabled'}> Judges' marks in competitions</label><label><input type="checkbox" id="clean-dobs" ${list.length ? 'checked' : 'disabled'}> Dates of birth in competitions</label><label><input type="checkbox" id="clean-keys" ${list.length ? 'checked' : 'disabled'}> Player IDs and emails in competitions</label>
        ${clubs.length || links.length ? '<label><input type="checkbox" id="clean-clubs" checked> Dates of birth and emails in clubs</label>' : ''}
        <p class="om-fine">A backup file downloads first. Run this when nobody is scoring.</p><button type="button" class="om-btn om-btn--primary" data-clean="run">Move to private</button>`);
}
