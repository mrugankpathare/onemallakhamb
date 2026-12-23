// cleanup.js — admin tool: moves what older versions left in public competitions to where only
// the organiser, listed scorers (marks) and the admin can read it. Places and final scores never change.
import { doc, getDoc, getDocs, collection, runTransaction } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { splitMarks, joinMarks } from "./judging.js";
import { groupStandings, audit } from "./accounts.js";
import { esc } from "./hub.js";

let ctx = null;
export function initCleanup(c) { ctx = c; }
const compRef = (id) => doc(ctx.db, `/artifacts/${ctx.appId}/public/data/competitions`, id);
const priv = (id, name) => doc(ctx.db, `/artifacts/${ctx.appId}/public/data/competitions/${id}/private`, name);
const copy = (v) => JSON.parse(JSON.stringify(v ?? null));

const finals = (athletes) => JSON.stringify((athletes || []).map(a => [a.id, Object.entries(a.scores || {}).map(([st, c]) => [st, Object.entries(c || {}).map(([k, v]) => [k, v && typeof v === 'object' ? [v.averageScore ?? null, v.tieBreakerScore ?? null] : v])])]));
const places = (comp) => JSON.stringify(groupStandings(comp).map(g => [g.group, g.event, g.rows.map(r => [r.a.id, r.rank, r.score])]));

/** What would change in one competition. Throws if any score, place or mark would not survive. */
export function planClean(comp, { marks = true, dobs = false } = {}, had = {}) {
    const before = comp.allAthletes || [];
    const split = marks ? splitMarks(copy(before)) : { athletes: copy(before), marks: {} };
    const found = Object.fromEntries(Object.entries(split.marks).filter(([, m]) => m.jScores?.length || m.superior !== null));
    const dates = {};
    if (dobs) split.athletes.forEach(a => { if (a.dob) dates[a.id] = a.dob; delete a.dob; });
    if (finals(before) !== finals(split.athletes) || places(comp) !== places({ ...comp, allAthletes: split.athletes })) throw new Error('A score or place would change');
    if (marks) {
        const back = JSON.stringify((joinMarks(copy(split.athletes), found)).map(a => Object.values(a.scores || {}).map(c => Object.values(c || {}).map(v => [v?.jScores?.length ? v.jScores : null, v?.superior ?? null]))));
        if (back !== JSON.stringify(before.map(a => Object.values(a.scores || {}).map(c => Object.values(c || {}).map(v => [v?.jScores?.length ? v.jScores : null, v?.superior ?? null]))))) throw new Error('A mark would be lost');
    }
    return { athletes: split.athletes, marks: { ...(had.marks || {}), ...found }, dobs: { ...(had.dobs || {}), ...dates }, nMarks: Object.keys(found).length, nDobs: before.filter(a => a.dob).length };
}

let list = [];
async function check() {
    const snap = await getDocs(collection(ctx.db, `/artifacts/${ctx.appId}/public/data/competitions`));
    list = snap.docs.filter(d => d.id !== 'global_settings').map(d => {
        const comp = { id: d.id, ...d.data() };
        try { const p = planClean(comp, { marks: true, dobs: true }); return { comp, nMarks: p.nMarks, nDobs: p.nDobs }; }
        catch (e) { return { comp, nMarks: 0, nDobs: 0, error: e.message }; }
    }).filter(x => x.nMarks || x.nDobs || x.error);
}

function saveBackup() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ savedAt: new Date().toISOString(), competitions: list.map(x => ({ id: x.comp.id, name: x.comp.name, allAthletes: x.comp.allAthletes })) }, null, 1)], { type: 'application/json' }));
    a.download = `onemallakhamb-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(a); a.click(); a.remove();
}

export async function cleanOne(id, what) {
    let n = null;
    await runTransaction(ctx.db, async (tx) => {
        const [c, s, d] = await Promise.all([tx.get(compRef(id)), tx.get(priv(id, 'scores')), tx.get(priv(id, 'dobs'))]);
        const p = planClean({ id, ...c.data() }, what, { marks: s.data()?.marks, dobs: d.data()?.dobs });
        n = { marks: what.marks ? p.nMarks : 0, dobs: what.dobs ? p.nDobs : 0 };
        if (!n.marks && !n.dobs) return;
        tx.update(compRef(id), { allAthletes: p.athletes });
        if (n.marks) tx.set(priv(id, 'scores'), { marks: p.marks });
        if (n.dobs) tx.set(priv(id, 'dobs'), { dobs: p.dobs });
    });
    // Read back what the public now sees.
    const now = (await getDoc(compRef(id))).data(), left = planClean({ id, ...now }, { marks: true, dobs: true });
    if ((what.marks && left.nMarks) || (what.dobs && left.nDobs)) throw new Error('Some of it is still public');
    await audit('PRIVATE_DATA_MOVED', `${now.name || id}: ${n.marks} score(s) and ${n.dobs} date(s) of birth moved out of the public file`, { competitionId: id });
    return n;
}

export async function openCleanup() {
    let box = document.getElementById('cleanup-dialog');
    if (!box) { box = document.createElement('dialog'); box.id = 'cleanup-dialog'; box.className = 'om-dialog'; box.setAttribute('aria-labelledby', 'cleanup-title'); document.body.append(box); }
    const draw = (html) => { box.innerHTML = `<h3 id="cleanup-title">Clean up old public data</h3>${html}<div class="om-actions"><button type="button" class="om-btn om-btn--ghost" data-clean="close">Close</button></div>`; };
    box.onclick = async (e) => {
        const act = e.target.closest('[data-clean]')?.dataset.clean;
        if (act === 'close') box.close();
        if (act !== 'run') return;
        const what = { marks: box.querySelector('#clean-marks').checked, dobs: box.querySelector('#clean-dobs').checked };
        if (!what.marks && !what.dobs) return;
        saveBackup();
        const done = [];
        for (const x of list) {
            draw(`<p role="status">Moving ${esc(x.comp.name || x.comp.id)}…</p>`);
            try { const n = await cleanOne(x.comp.id, what); done.push(`<li>${esc(x.comp.name)}: done. ${n.marks} scores, ${n.dobs} dates of birth moved.</li>`); }
            catch (err) { console.error('Clean-up', x.comp.id, err); done.push(`<li><strong>${esc(x.comp.name)}: not changed.</strong> ${esc(err.code === 'permission-denied' ? 'The database refused it.' : err.message)}</li>`); }
        }
        draw(`<p role="status">Finished. A backup was saved to your downloads. It holds the marks${what.dobs ? ' and dates of birth' : ''}, so keep it private.</p><ul>${done.join('')}</ul>`);
    };
    draw('<p role="status">Checking your competitions…</p>');
    box.showModal();
    try { await check(); } catch (e) { draw('<p>The competitions did not load. Check your connection and try again.</p>'); return; }
    if (!list.length) { draw('<p>Nothing to clean up. No competition has judges\' marks or dates of birth in its public data.</p>'); return; }
    draw(`<p>These competitions still have private details in data that anyone can read. This moves them to a private place. Final scores and places stay exactly the same.</p>
        <ul>${list.map(x => `<li><strong>${esc(x.comp.name || x.comp.id)}</strong><br>${x.error ? `Can't be moved safely: ${esc(x.error)}` : `${x.nMarks} scores with judges' marks, ${x.nDobs} dates of birth`}</li>`).join('')}</ul>
        <label><input type="checkbox" id="clean-marks" checked> Judges' marks</label><label><input type="checkbox" id="clean-dobs" checked> Dates of birth</label>
        <p class="om-fine">A backup file downloads first. Run this when nobody is scoring.</p><button type="button" class="om-btn om-btn--primary" data-clean="run">Move to private</button>`);
}
