// =====================================================================
// OneMallakhamb — Admin Scorebook
// ---------------------------------------------------------------------
// A competition the admin runs alone: no judge panels. The admin
//   • creates the competition, its age groups, and its championships,
//   • adds teams — registered clubs, or any club / district / state team by name,
//   • adds players — from the registered players list, or new players
//     (who get a placeholder profile + OM-ID they can claim later),
//   • types ONE final score per apparatus.
// Rankings, championships and medals come from Accounts.scorebookStandings(),
// the same function the medal tally uses, so profiles always agree with results.
//
// Stored in the normal competitions collection with
//   competitionSettings.mode = 'scorebook'
// and athlete scores in the usual shape scores.comp1.{P,R,H}.averageScore,
// so lobby cards, history and player records keep working.
// =====================================================================

import { createLooseId } from "./player-ids.js";
import {
    doc, addDoc, setDoc, collection, query, where, getDocs, serverTimestamp, runTransaction
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import * as Accounts from "./accounts.js";
import { championshipEditor, choice, groupName, rowId } from "./championships.js";
import { clubCaps, personName, userFrom } from "./names.js";
import { editOf } from "./judging.js";

const { APPS, ageLabel, groupKeyOf, nameKey, norm } = Accounts;

let ctx = null; // { db, appId, getUser, isAdmin, close, switchPage }
export function initScorebook(c) { ctx = c; }

const path = (n) => `/artifacts/${ctx.appId}/public/data/${n}`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = (p) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export const isScorebook = (comp) => comp?.competitionSettings?.mode === 'scorebook';

// ---------------------------------------------------------------------
// Rules & helpers
// ---------------------------------------------------------------------
/** Federation apparatus: boys U-12/U-14 pole+rope, boys U-18/A-18 all three, girls pole+rope. */
export function apparatusRule(prefix, limit, gender) {
    const boys = (gender || '').toLowerCase().startsWith('b');
    const age = parseInt(limit, 10) || 0;
    return { p: true, r: true, h: boys && (prefix === 'A' || prefix === 'OPEN' || age >= 18) };
}

const PRESETS = {
    boys: [['U', 12], ['U', 14], ['U', 18], ['A', 18]].map(([prefix, limit]) => ({ prefix, limit, gender: 'Boys', custom: '', ...apparatusRule(prefix, limit, 'Boys') })),
    girls: [['U', 12], ['U', 14], ['U', 16], ['A', 16]].map(([prefix, limit]) => ({ prefix, limit, gender: 'Girls', custom: '', ...apparatusRule(prefix, limit, 'Girls') })),
};

const ageOn = (dob, ref) => {
    const b = new Date(dob), r = ref ? new Date(ref) : new Date();
    if (isNaN(b)) return null;
    let a = r.getFullYear() - b.getFullYear();
    if (r.getMonth() < b.getMonth() || (r.getMonth() === b.getMonth() && r.getDate() < b.getDate())) a--;
    return a;
};

const genderOf = (g) => /^[gf]/i.test(g || '') ? 'Girls' : 'Boys';

/** Best age group for a player: youngest "Under" group they fit, else an "Above" group, else OPEN. */
function suggestGroup(groups, dob, gender, refDate) {
    const gs = groups.filter(g => g.gender === genderOf(gender));
    const age = dob ? ageOn(dob, refDate) : null;
    if (age === null) return gs[0] || null;
    const under = gs.filter(g => g.prefix === 'U' && age < Number(g.limit)).sort((a, b) => a.limit - b.limit)[0];
    if (under) return under;
    const above = gs.filter(g => g.prefix === 'A' && age >= Number(g.limit)).sort((a, b) => b.limit - a.limit)[0];
    return above || gs.find(g => g.prefix === 'OPEN') || gs[0] || null;
}

const groupLabel = (g) => `${Accounts.groupTitle(ageLabel(g))} ${g.gender}`;
const fmtDate = (s) => { const d = new Date(s); return s && !isNaN(d) ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; };
const scoreOf = (a, code) => {
    const v = a?.scores?.comp1?.[code];
    const n = Number(v?.averageScore ?? v);
    return v === undefined || v === null || v === '' || isNaN(n) ? null : n;
};
const fx = (n) => (n === null || n === undefined) ? '–' : Number(n).toFixed(3);

/** One custom age group, with the same choices as a regular competition. */
const groupFields = () => `
    <div class="om-field"><label class="om-label">Type<select name="prefix" class="om-input"><option value="U">Under (U)</option><option value="A">Above (A)</option><option value="OPEN">Open</option></select></label></div>
    <div class="om-field"><label class="om-label">Age<input name="limit" type="number" min="1" max="99" class="om-input" value="14"></label></div>
    <div class="om-field"><label class="om-label">Gender<select name="gender" class="om-input"><option>Boys</option><option>Girls</option></select></label></div>
    <div class="om-field"><label class="om-label">Label (optional)<input name="custom" class="om-input" maxlength="40" placeholder="e.g. Para"></label></div>`;
const groupApps = () => `<div class="om-appchecks" role="group" aria-label="Apparatus">${APPS.map(([c, t]) => `<label><input type="checkbox" name="app-${c}" ${c === 'H' ? '' : 'checked'}> ${t}</label>`).join('')}</div>`;
/** Reads those fields. Throws a plain message when something is missing. */
function readGroup(box, whole = true) {
    const v = (n) => box.querySelector(`[name="${n}"]`).value.trim(), prefix = v('prefix'), limit = prefix === 'OPEN' ? '' : Number(v('limit'));
    if (prefix !== 'OPEN' && !(Number.isInteger(limit) && limit >= 1 && limit <= 99)) throw new Error('Enter an age from 1 to 99, or choose Open.');
    const on = Object.fromEntries(APPS.map(([c]) => [c.toLowerCase(), box.querySelector(`[name="app-${c}"]`).checked]));
    if (whole && !Object.values(on).some(Boolean)) throw new Error('Tick at least one apparatus for each age group.');
    // The group's name is also its key ("U-14 Para / Boys"), so a slash or a dot in the label would break it.
    return { prefix, limit, gender: v('gender'), custom: v('custom').replace(/[\/.~*[\]`]+/g, ' ').replace(/\s+/g, ' ').trim(), ...on };
}

/** Team championship and the organiser's own championships: the same fields when creating a scorebook and in its settings. */
const champFields = (s) => `
    <fieldset class="sb-champ om-span4">
        <legend class="om-label">Championships</legend>
        <label class="om-check"><input type="checkbox" name="teamChampionship" value="1" ${s.teamChampionship !== false ? 'checked' : ''}> <span><strong>Team championship</strong><span class="om-meta">Ranks the teams in each age group by their best scores.</span></span></label>
        <div class="sb-champ__nums">
            <label class="om-label">Players in a team<input name="teamSize" type="number" min="1" max="30" class="om-input" value="${Accounts.teamLimitOf(s) || ''}" placeholder="No limit"></label>
            <label class="om-label">Scores that count<input name="teamCount" type="number" min="1" max="30" class="om-input" value="${Accounts.teamCountOf(s)}"></label>
            <p class="om-meta" data-sb-champ-note aria-live="polite"></p>
        </div>
        <p class="champ-title">Custom team championships</p>
        <div data-sb-champs></div>
    </fieldset>`;
const bestOf = (count, size) => (size ? `best ${count} of ${size}` : `best ${count}`);
const champEditors = new WeakMap(); // form → its championship editor
function paintChamp(form) {
    const on = form.elements.teamChampionship.checked || champEditors.get(form)?.count > 0, n = (k) => Number(form.elements[k].value) || 0, size = n('teamSize'), count = n('teamCount');
    form.querySelector('.sb-champ__nums').hidden = !on;
    form.querySelector('[data-sb-champ-note]').textContent = !count ? 'Enter how many scores count.' : size && count > size ? 'More scores count than there are players in a team.' : `The ${bestOf(count, size)} scores of a team are added up, in each age group.`;
}
/** Reads those fields. Throws a plain message when the numbers don't fit. */
function readChamp(form) {
    const teamChampionship = form.elements.teamChampionship.checked, championships = champEditors.get(form).read(), on = teamChampionship || championships.length > 0;
    const whole = (k, name) => { const v = form.elements[k].value.trim(), n = Number(v); if (v && !(Number.isInteger(n) && n >= 1 && n <= 30)) throw new Error(`${name}: enter a number from 1 to 30.`); return n; };
    const teamSize = whole('teamSize', 'Players in a team'), teamCount = whole('teamCount', 'Scores that count');
    if (on && !teamCount) throw new Error('Enter how many scores of a team count.');
    if (on && teamSize && teamCount > teamSize) throw new Error(`Only ${teamSize} players are in a team, so ${teamCount} scores can't count.`);
    return { teamChampionship, championships, teamSize, teamCount: teamCount || 5 };
}

// ---------------------------------------------------------------------
// Data writes (all transactional against the live competition doc)
// ---------------------------------------------------------------------
async function mutateComp(compId, fn) {
    const ref = doc(ctx.db, path('competitions'), compId);
    return runTransaction(ctx.db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('Competition not found');
        const data = snap.data();
        const update = fn(data);
        if (update) tx.update(ref, update);
        return update;
    });
}

export async function createScorebook({ name, startDate, endDate, level, state, district, groups: wanted = [], rankBy, champ }) {
    const user = ctx.getUser();
    const groups = [];
    wanted.forEach(g => { if (!groups.some(x => groupKeyOf(x) === groupKeyOf(g))) groups.push(g); });
    if (!groups.length) throw new Error('Add at least one age group.');
    const competitionState = {};
    groups.forEach(g => (competitionState[groupKeyOf(g)] = { phase: 'comp1_scoring', locked: false }));
    const ref = await addDoc(collection(ctx.db, path('competitions')), {
        name, startDate, endDate: endDate || startDate, level: level || '', state: state || '', district: district || '',
        organizerName: 'OneMallakhamb', ownerId: user.uid, createdAt: serverTimestamp(),
        allAthletes: [], imageUrl: null, published: false, isArchived: false, isFeatured: false,
        competitionSettings: { mode: 'scorebook', type: 'scorebook', rankBy: rankBy || 'overall', ...champ, groups, teams: [] },
        competitionState
    });
    // Private from the start, so scorers can be added later (see Manage scorers).
    await setDoc(doc(ctx.db, path('competitions'), ref.id, 'private', 'config'), { passcode: '', scorers: {}, scorerEmails: [] });
    await Accounts.audit('COMPETITION_CREATED', `Scorebook "${name}" created`, { competitionId: ref.id });
    return ref.id;
}

const settingsOf = (d) => {
    const s = d.competitionSettings || {}, list = (l) => (Array.isArray(l) ? l.filter(x => x && typeof x === 'object') : []);
    return { ...s, teams: list(s.teams), groups: list(s.groups) };
};

async function addTeam(compId, { name, kind, teamUid }) {
    name = clubCaps(name);
    if (!name) throw new Error('Team name is required.');
    await mutateComp(compId, d => {
        const s = settingsOf(d);
        if (s.teams.some(t => norm(t.name) === norm(name))) return null;
        s.teams = [...s.teams, { id: uid('team'), name, kind: kind || 'club', uid: teamUid || null }];
        return { competitionSettings: s };
    });
}

async function removeTeam(compId, teamId) {
    await mutateComp(compId, d => {
        const s = settingsOf(d);
        const t = s.teams.find(x => x.id === teamId);
        if (!t) return null;
        if ((d.allAthletes || []).some(a => norm(a.team) === norm(t.name))) throw new Error('Remove this team’s players first.');
        s.teams = s.teams.filter(x => x.id !== teamId);
        return { competitionSettings: s };
    });
}

async function addGroups(compId, groups) {
    await mutateComp(compId, d => {
        const s = settingsOf(d);
        const st = { ...(d.competitionState || {}) };
        let added = 0;
        groups.forEach(g => {
            const key = groupKeyOf(g);
            if (s.groups.some(x => groupKeyOf(x) === key)) return;
            s.groups = [...s.groups, g];
            st[key] = st[key] || { phase: 'comp1_scoring', locked: false };
            added++;
        });
        return added ? { competitionSettings: s, competitionState: st } : null;
    });
}

async function updateGroup(compId, key, patch) {
    await mutateComp(compId, d => {
        const s = settingsOf(d);
        s.groups = s.groups.map(g => groupKeyOf(g) === key ? { ...g, ...patch } : g);
        const now = s.groups.find(g => groupKeyOf(g) === key);
        if (now && !APPS.some(([c]) => now[c.toLowerCase()])) throw new Error('A group needs at least one apparatus.');
        return { competitionSettings: s };
    });
}

async function removeGroup(compId, key) {
    await mutateComp(compId, d => {
        if ((d.allAthletes || []).some(a => `${a.agegroup} / ${a.gender}` === key)) throw new Error('Move or remove the players in this group first.');
        const s = settingsOf(d);
        s.groups = s.groups.filter(g => groupKeyOf(g) !== key);
        if (s.championships) s.championships = s.championships.map(c => (c.groups ? { ...c, groups: c.groups.filter(k => k !== key) } : c)).filter(c => c.all || c.groups.length);
        const st = { ...(d.competitionState || {}) }; delete st[key];
        return { competitionSettings: s, competitionState: st };
    });
}

async function setGroupLock(compId, key, locked) {
    await mutateComp(compId, d => {
        const st = { ...(d.competitionState || {}) };
        st[key] = { ...(st[key] || {}), locked, phase: locked ? 'finals_scoring' : 'comp1_scoring' };
        return { competitionState: st };
    });
    await Accounts.audit(locked ? 'RESULTS_LOCKED' : 'RESULTS_UNLOCKED', `${key}`, { competitionId: compId });
}

async function saveSettings(compId, patch, topLevel = {}) {
    await mutateComp(compId, d => ({ competitionSettings: { ...settingsOf(d), ...patch }, ...topLevel }));
}

/** Create a placeholder profile so a not-yet-registered player still has an OM-ID. */
async function createPlaceholderPlayer({ fname, lname, gender, dob, team }) {
    const name = `${fname} ${lname}`.replace(/\s+/g, ' ').trim();
    const { omId, pid } = await createLooseId({ name, dob, gender, team });
    const ref = await addDoc(collection(ctx.db, path('users')), {
        isPlaceholder: true, role: 'player', name, fname, lname, gender, dob: dob || '', team: team || '',
        omId, pid, createdBy: ctx.getUser()?.email || '', createdAt: serverTimestamp()
    });
    return { uid: ref.id, name, omId, pid, gender, dob: dob || '', email: '', placeholder: true };
}

async function addAthlete(compId, { person, team, groupKey }) {
    const [ag, gender] = groupKey.split(' / ');
    let added = null;
    await mutateComp(compId, d => {
        const list = [...(d.allAthletes || [])];
        const dupe = list.find(a => `${a.agegroup} / ${a.gender}` === groupKey &&
            ((person.uid && a.uid === person.uid) || (!person.uid && nameKey(a.name) === nameKey(person.name) && norm(a.team) === norm(team))));
        if (dupe) throw new Error(`${person.name} is already in ${groupKey}.`);
        const cs = settingsOf(d), max = cs.teamChampionship !== false || cs.championships?.length ? Accounts.teamLimitOf(cs) : 0;
        if (max && list.filter(a => `${a.agegroup} / ${a.gender}` === groupKey && norm(a.team) === norm(team)).length >= max) throw new Error(`${team} already has ${max} player${max === 1 ? '' : 's'} in ${groupKey.replace(' / ', ' ')}. Enter ${person.name} in a second team, such as "${team} B", or change the team size under Teams & groups.`);
        added = {
            id: uid('ath'), name: person.name, team, agegroup: ag, gender,
            // Public data: the account id is enough to link the result, so no date of birth or email here.
            // An OM-ID works like a key, so it stays out too; `pid` links the result once it is claimed.
            uid: person.uid || null, omId: null, ...(person.pid ? { pid: person.pid } : {}), hasAccount: !!person.email,
            scores: {}, addedBy: ctx.getUser()?.uid || '', addedAt: Date.now(),
            ...(person.uid ? { linkedAt: Date.now() } : {})
        };
        list.push(added);
        // Make sure the team exists in the competition's team list.
        const s = settingsOf(d);
        if (!s.teams.some(t => norm(t.name) === norm(team))) s.teams = [...s.teams, { id: uid('team'), name: team, kind: 'club', uid: null }];
        return { allAthletes: list, competitionSettings: s };
    });
    return added;
}

async function removeAthlete(compId, athId) {
    await mutateComp(compId, d => ({ allAthletes: (d.allAthletes || []).filter(a => a.id !== athId) }));
    await Accounts.audit('ATHLETE_REMOVED', `Removed ${athId}`, { competitionId: compId });
}

async function saveScore(compId, athId, code, value) {
    let prev = null, name = '';
    const by = ctx.getUser()?.uid || '';
    await mutateComp(compId, d => {
        const list = [...(d.allAthletes || [])], i = list.findIndex(a => a.id === athId);
        if (i < 0) throw new Error('This athlete is no longer in the competition.');
        const a = { ...list[i] }, key = `${a.agegroup} / ${a.gender}`;
        // Checked again on the stored copy: the group may have been locked while this score was typed.
        if (d.competitionState?.[key]?.locked) throw new Error('This group is locked. The admin has to unlock it first.');
        a.scores = { ...(a.scores || {}), comp1: { ...(a.scores?.comp1 || {}) } };
        prev = scoreOf(a, code); name = a.name;
        if (value === null) delete a.scores.comp1[code];
        else a.scores.comp1[code] = { averageScore: value, finalScore: value, entry: 'direct', at: Date.now(), by };
        list[i] = a;
        return { allAthletes: list, lastEdit: editOf(by, serverTimestamp(), i, a, key, 'comp1', code) };
    });
    if (prev !== value) {
        Accounts.audit('SCORE_MODIFIED', `${name} · ${code}: ${fx(prev)} → ${fx(value)}`, { competitionId: compId, previousData: { [code]: prev }, newData: { [code]: value } });
    }
}

// ---------------------------------------------------------------------
// Registries (registered + placeholder players, registered teams)
// ---------------------------------------------------------------------
let players = null, teamsReg = null;
async function loadRegistries(force = false) {
    if (players && teamsReg && !force) return;
    const users = collection(ctx.db, path('users'));
    const [p, t] = await Promise.all([
        getDocs(query(users, where('role', '==', 'player'))),
        getDocs(query(users, where('role', '==', 'team')))
    ]);
    players = p.docs.map(d => userFrom(d)).filter(x => !x.mergedInto)
        .map(x => ({ uid: x.uid, name: x.name || `${x.fname || ''} ${x.lname || ''}`.trim(), omId: x.omId || '', pid: x.pid || '', dob: x.dob || '', gender: x.gender || '', team: x.team || '', email: (x.email || '').toLowerCase(), placeholder: !!x.isPlaceholder, district: x.district || '', state: x.state || '' }));
    teamsReg = t.docs.map(d => userFrom(d)).filter(x => !x.mergedInto && x.name)
        .map(x => ({ uid: x.uid, name: x.name, district: x.district || '', state: x.state || '', placeholder: !!x.isPlaceholder }));
}

// ---------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------
let comp = null;
let mounted = '';
let tab = 'sheet';
let publicView = false;
let picked = null; // registered player chosen in the add form

const root = () => document.getElementById('scorebook-page');
const isEditor = () => ctx.isAdmin() && !publicView;
// A scorer sees the score sheet for their own groups and nothing else: ["U-14 / Boys", "U-14 / Girls - Pole"].
const scorerGroups = () => (ctx.isAdmin() ? null : ctx.scorerGroups?.() || null);
const mayScore = (key, title) => { const l = scorerGroups(); return !l || l.includes(key) || l.includes(`${key} - ${title}`); };

/** Draws the open scorebook again, when the list of scorers has arrived or changed. */
export function refresh() { if (comp && root()?.classList.contains('active')) render(comp); }

export function render(data) {
    comp = data;
    const scoring = !isEditor() && !!scorerGroups();
    if (scoring && tab === 'setup') tab = 'sheet';
    const sig = `${comp.id}|${isEditor()}|${scoring}|${tab}`;
    if (mounted !== sig) {
        mounted = sig;
        root().innerHTML = shell();
        if (isEditor()) loadRegistries().then(() => { if (comp) render(comp); }).catch(e => console.warn('registries', e.message));
    }
    paintHead();
    if (scoring) return tab === 'sheet' ? paintSheet() : paintResults();
    if (!isEditor()) return paintResults();
    if (tab === 'sheet') { paintTeamOptions(); paintGroupOptions(); paintSheet(); }
    else if (tab === 'results') paintResults();
    else paintSetup();
}

export function reset() { mounted = ''; picked = null; publicView = false; tab = 'sheet'; }

function shell() {
    const editor = isEditor();
    const scoring = !editor && !!scorerGroups();
    const tabs = editor || scoring ? `
        <nav class="om-tabs" role="tablist">
            ${[['sheet', 'Score sheet'], ['results', 'Results'], ...(editor ? [['setup', 'Teams & groups']] : [])].map(([k, l]) =>
                `<button role="tab" class="om-tabs__tab ${tab === k ? 'is-active' : ''}" data-sb-tab="${k}">${l}</button>`).join('')}
        </nav>` : '';
    let body = '<div id="sb-results"></div>';
    if (editor && tab === 'sheet') body = `${addPlayerForm()}<div id="sb-sheet"></div>`;
    if (scoring && tab === 'sheet') body = '<div id="sb-sheet"></div>';
    if (editor && tab === 'setup') body = '<div id="sb-setup"></div>';
    return `<div class="om-sb"><header id="sb-head" class="om-sb__head"></header>${tabs}${body}</div>`;
}

function paintHead() {
    const s = settingsOf(comp);
    const athletes = comp.allAthletes || [];
    const scored = athletes.filter(a => APPS.some(([c]) => scoreOf(a, c) !== null)).length;
    const st = comp.competitionState || {};
    const lockedCount = s.groups.filter(g => st[groupKeyOf(g)]?.locked).length;
    const tool = (act, label, more = '') => `<button class="om-btn om-btn--ghost om-btn--sm${more}" data-comp-act="${act}">${label}</button>`;
    const editorBar = ctx.isAdmin() ? `
        <div class="om-sb__tools">
            ${!publicView ? `<button class="om-btn om-btn--sm ${comp.published ? 'om-btn--ghost' : 'om-btn--primary'}" data-sb-act="publish">${comp.published ? 'Unpublish' : 'Publish'}</button>
            ${tool('edit', 'Edit details')}${tool('scorers', 'Manage scorers')}${tool('pdf', 'Results PDF')}` : ''}
            <button class="om-btn om-btn--ghost om-btn--sm" data-sb-act="public">${publicView ? '← Back to editing' : 'Public view'}</button>
            ${!publicView ? tool('archive', 'Archive', ' om-btn--danger') : ''}
        </div>` : '';
    document.getElementById('sb-head').innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
            <button class="om-link" data-sb-act="back">← All competitions</button>
            <div class="flex gap-2"><button class="om-btn om-btn--dark om-btn--sm om-presenter" data-om-display title="Full-screen live scoreboard for a projector or TV">▶ Big screen</button><button class="om-btn om-btn--ghost om-btn--sm" data-om-share>Share link</button></div>
        </div>
        <div class="om-sb__title">
            <div>
                <p class="om-label">${esc([s.mode === 'scorebook' ? 'Scorebook' : '', comp.level, comp.state].filter(Boolean).join(' · '))}</p>
                <h2>${esc(comp.name)}</h2>
                <p class="om-meta">${fmtDate(comp.startDate)}${comp.endDate && comp.endDate !== comp.startDate ? ' – ' + fmtDate(comp.endDate) : ''}</p>
            </div>
            ${editorBar}
        </div>
        <div class="om-sb__stats">
            <div><span class="om-num">${athletes.length}</span><span class="om-label">Athletes</span></div>
            <div><span class="om-num">${new Set([...s.teams.map(t => t.name ?? t), ...athletes.map(a => a.team)].filter(Boolean).map(t => t.trim().toUpperCase())).size}</span><span class="om-label">Teams</span></div>
            <div><span class="om-num">${scored}</span><span class="om-label">Scored</span></div>
            <div><span class="om-num">${lockedCount}/${s.groups.length}</span><span class="om-label">Groups final</span></div>
        </div>`;
}

// ---------- Add player ----------
function addPlayerForm() {
    return `
    <section class="om-panel om-panel--accent" id="sb-add">
        <header class="om-panel__head"><h4>Add a player</h4></header>
        <p class="om-panel__sub">Search the registered players. If they aren't there, fill in the details and they're created with an OM-ID they can claim when they sign up.</p>
        <div class="om-field om-search">
            <label class="om-label" for="sb-q">Find registered player</label>
            <input id="sb-q" class="om-input" placeholder="Name, OM-ID or team…" autocomplete="off">
            <ul id="sb-q-results" class="om-search__results" hidden></ul>
        </div>
        <div id="sb-picked" hidden></div>
        <div id="sb-new" class="om-grid4">
            <div class="om-field"><label class="om-label">First name</label><input id="sb-fname" class="om-input"></div>
            <div class="om-field"><label class="om-label">Last name</label><input id="sb-lname" class="om-input"></div>
            <div class="om-field"><label class="om-label">Gender</label><select id="sb-gender" class="om-input"><option>Boys</option><option>Girls</option></select></div>
            <div class="om-field"><label class="om-label">Date of birth</label><input id="sb-dob" type="date" class="om-input"></div>
        </div>
        <div class="om-grid4">
            <div class="om-field om-span2"><label class="om-label">Team</label><input id="sb-team" class="om-input" list="sb-teams-dl" placeholder="Club, district or state team"><datalist id="sb-teams-dl"></datalist></div>
            <div class="om-field"><label class="om-label">Age group</label><select id="sb-group" class="om-input"></select></div>
            <div class="om-field om-field--end"><button id="sb-add-btn" class="om-btn om-btn--primary om-btn--block">Add to sheet</button></div>
        </div>
        <p id="sb-add-msg" class="om-claim__msg" role="status"></p>
    </section>`;
}

function paintTeamOptions() {
    const dl = document.getElementById('sb-teams-dl');
    if (!dl) return;
    const names = new Map();
    settingsOf(comp).teams.forEach(t => names.set(norm(t.name), t.name));
    (teamsReg || []).forEach(t => { if (!names.has(norm(t.name))) names.set(norm(t.name), t.name); });
    dl.innerHTML = [...names.values()].sort().map(n => `<option value="${esc(n)}">`).join('');
}

function paintGroupOptions() {
    const sel = document.getElementById('sb-group');
    if (!sel) return;
    const keep = sel.value;
    const groups = settingsOf(comp).groups;
    sel.innerHTML = groups.length ? groups.map(g => `<option value="${esc(groupKeyOf(g))}">${esc(groupLabel(g))}</option>`).join('') : '<option value="">Add a group first</option>';
    if (keep && groups.some(g => groupKeyOf(g) === keep)) sel.value = keep;
}

function autoGroup() {
    const sel = document.getElementById('sb-group');
    const dob = picked ? picked.dob : document.getElementById('sb-dob').value;
    const gender = picked ? picked.gender : document.getElementById('sb-gender').value;
    const g = suggestGroup(settingsOf(comp).groups, dob, gender, comp.startDate);
    if (g && sel) sel.value = groupKeyOf(g);
}

function searchPlayers(q) {
    const list = document.getElementById('sb-q-results');
    q = norm(q);
    if (!q || !players) { list.hidden = true; return; }
    const hits = players.filter(p => norm(p.name).includes(q) || norm(p.omId).includes(q) || norm(p.team).includes(q) || nameKey(p.name) === nameKey(q)).slice(0, 8);
    list.hidden = false;
    list.innerHTML = hits.length ? hits.map(p => `
        <li><button type="button" data-sb-pick="${esc(p.uid)}">
            <strong>${esc(p.name)}</strong>
            <span class="om-meta">${esc(p.omId || 'No OM-ID')} · ${esc(p.team || 'No team')} · ${esc(p.gender || '')}${p.dob ? ' · ' + esc(p.dob) : ''} ${p.placeholder ? '· <em>not signed up yet</em>' : '· <em class="om-ok">registered</em>'}</span>
        </button></li>`).join('')
        : `<li class="om-search__empty">No registered player matches. Fill in the details below to create them.</li>`;
}

function setPicked(p) {
    picked = p;
    const box = document.getElementById('sb-picked');
    const newBox = document.getElementById('sb-new');
    document.getElementById('sb-q-results').hidden = true;
    if (p) {
        box.hidden = false; newBox.hidden = true;
        box.innerHTML = `<div class="om-chip"><span><strong>${esc(p.name)}</strong> <span class="om-meta" style="display:inline">${esc(p.omId)} · ${esc(p.gender)}${p.dob ? ' · ' + esc(p.dob) : ''}</span></span><button type="button" class="om-link" data-sb-act="unpick">Change</button></div>`;
        const teamIn = document.getElementById('sb-team');
        if (!teamIn.value && p.team && p.team !== 'No-Team-Selected') teamIn.value = p.team;
        document.getElementById('sb-q').value = '';
    } else {
        box.hidden = true; newBox.hidden = false; box.innerHTML = '';
    }
    autoGroup();
}

async function submitAdd(btn) {
    const msg = document.getElementById('sb-add-msg');
    const team = clubCaps(document.getElementById('sb-team').value);
    const groupKey = document.getElementById('sb-group').value;
    msg.textContent = '';
    try {
        if (!groupKey) throw new Error('Create an age group first (Teams & groups tab).');
        if (!team) throw new Error('Enter a team.');
        let person = picked;
        const g = settingsOf(comp).groups.find(x => groupKeyOf(x) === groupKey);
        if (!person) {
            const fname = personName(document.getElementById('sb-fname').value);
            const lname = personName(document.getElementById('sb-lname').value);
            const gender = document.getElementById('sb-gender').value;
            const dob = document.getElementById('sb-dob').value;
            if (!fname) throw new Error('Enter the player’s first name, or pick a registered player.');
            if (g && genderOf(gender) !== g.gender) throw new Error(`${groupLabel(g)} is a ${g.gender.toLowerCase()} group.`);
            // Don't create a duplicate placeholder if this exact person already exists.
            const existing = (players || []).find(p => nameKey(p.name) === nameKey(`${fname} ${lname}`) && dob && p.dob === dob);
            // Somebody with an account wrote that name and date themselves, so the admin decides if it is the same person.
            if (existing && (existing.placeholder || window.confirm(`${existing.name}, born ${existing.dob}, already has an account${existing.email ? ` (${existing.email})` : ''}${existing.team ? `, team ${existing.team}` : ''}. Is this the same person? OK links the result to that account. Cancel makes a new profile.`))) person = existing;
            else {
                btn.disabled = true; btn.textContent = 'Creating…';
                person = await createPlaceholderPlayer({ fname, lname, gender, dob, team });
                players?.push({ ...person, team, placeholder: true });
            }
        } else if (g && genderOf(person.gender) !== g.gender && person.gender) {
            throw new Error(`${person.name} is registered as ${person.gender}; ${groupLabel(g)} is a ${g.gender.toLowerCase()} group.`);
        }
        btn.disabled = true; btn.textContent = 'Adding…';
        await addAthlete(comp.id, { person, team, groupKey });
        msg.textContent = `Added ${person.name} to ${groupKey.replace(' / ', ' ')}${person.omId ? ` (${person.omId})` : ''}.`;
        ['sb-fname', 'sb-lname', 'sb-dob', 'sb-q'].forEach(id => (document.getElementById(id).value = ''));
        setPicked(null);
        document.getElementById('sb-q').focus();
    } catch (e) { msg.textContent = e.message; }
    btn.disabled = false; btn.textContent = 'Add to sheet';
}

// ---------- Score sheet ----------
function paintSheet() {
    const host = document.getElementById('sb-sheet');
    if (!host) return;
    // Preserve the field the admin is typing in across live re-renders.
    const f = document.activeElement;
    const focus = f?.dataset?.sbScore ? { ath: f.dataset.ath, app: f.dataset.app, value: f.value, start: f.selectionStart, dirty: f.dataset.dirty === '1' } : null;

    const editor = isEditor();
    const standings = Accounts.scorebookStandings(comp).filter(sg => editor || sg.apps.some(([, t]) => mayScore(sg.key, t)));
    if (!standings.length && !editor) { host.innerHTML = '<div class="om-empty"><h4>No groups to score</h4><p>The admin has not given you a group in this competition.</p></div>'; return; }
    if (!standings.length) {
        host.innerHTML = `<div class="om-empty"><h4>No age groups yet</h4><p>Add groups in <button class="om-link" data-sb-tab="setup">Teams &amp; groups</button>. Federation presets are one click.</p></div>`;
        return;
    }
    host.innerHTML = standings.map(sg => {
        const rankOf = new Map(sg.overall.map(r => [r.a.id, r.rank]));
        const locked = sg.final;
        return `
        <section class="om-sheet ${locked ? 'is-locked' : ''}">
            <header class="om-sheet__head">
                <div><h3>${esc(groupLabel(sg.group))}</h3><span class="om-meta">${sg.apps.map(a => a[1]).join(' · ') || 'No apparatus'} · ${sg.members.length} athlete${sg.members.length === 1 ? '' : 's'}</span></div>
                <div class="om-actions">
                    ${locked ? '<span class="om-tag om-tag--final">Final</span>' : '<span class="om-tag om-tag--live"><span class="om-live-dot"></span>Live</span>'}
                    ${editor ? `<button class="om-btn om-btn--ghost om-btn--sm" data-sb-lock="${esc(sg.key)}" data-locked="${locked ? 1 : 0}">${locked ? 'Unlock' : 'Lock results'}</button>` : ''}
                </div>
            </header>
            ${sg.members.length ? `
            <div class="om-scroll"><table class="om-sheet__table">
                <thead><tr><th class="w-rank">#</th><th>Athlete</th><th class="w-team">Team</th>${sg.apps.map(a => `<th class="w-score">${a[1]}</th>`).join('')}<th class="w-score">Total</th><th class="w-x"></th></tr></thead>
                <tbody>${sg.members.map(a => {
                    const r = rankOf.get(a.id);
                    const t = sg.total(a);
                    return `<tr>
                        <td class="w-rank">${r ? (r <= 3 ? `<span class="om-medal om-medal--${['gold', 'silver', 'bronze'][r - 1]}">${r}</span>` : `<span class="om-rank">${r}</span>`) : ''}</td>
                        <td><strong>${esc(a.name)}</strong><span class="om-meta w-team-in">${esc(a.team)}</span><span class="om-meta">${esc(a.omId || players?.find(p => p.uid === a.uid)?.omId || '')} ${a.uid ? (a.email || a.hasAccount ? '<em class="om-ok">● account</em>' : '<em>○ not signed up</em>') : '<em>○ unlinked</em>'}</span></td>
                        <td class="w-team">${esc(a.team)}</td>
                        ${sg.apps.map(([c, title]) => `<td class="w-score"><input class="om-score" data-sb-score="1" data-ath="${esc(a.id)}" data-app="${c}" inputmode="decimal" autocomplete="off" value="${scoreOf(a, c) === null ? '' : scoreOf(a, c).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}" ${locked || !mayScore(sg.key, title) ? 'disabled' : ''} aria-label="${esc(a.name)} ${c}"></td>`).join('')}
                        <td class="w-score om-total">${t ? t.toFixed(3) : '–'}</td>
                        <td class="w-x">${locked || !editor ? '' : `<button class="om-x" data-sb-remove="${esc(a.id)}" title="Remove ${esc(a.name)}">×</button>`}</td>
                    </tr>`;
                }).join('')}</tbody>
            </table></div>` : '<p class="om-panel__sub" style="padding:1rem 1.1rem">No players in this group yet.</p>'}
        </section>`;
    }).join('') + `<p class="om-note">Scores are 0 to 10 with up to 3 decimals. Press <b>Enter</b> to save and move down the column, or <b>Tab</b> to move across. Every change is recorded in the audit log.</p>`;

    if (focus) {
        const el = host.querySelector(`input[data-ath="${CSS.escape(focus.ath)}"][data-app="${focus.app}"]`);
        if (el) { if (focus.dirty) { el.value = focus.value; el.dataset.dirty = '1'; } el.focus(); try { el.setSelectionRange(focus.start, focus.start); } catch { } }
    }
}

async function commitScore(input) {
    const raw = input.value.trim().replace(',', '.');
    let v = null;
    if (raw !== '') {
        v = Number(raw);
        if (isNaN(v) || v < 0 || v > 10) { input.classList.add('is-error'); input.title = 'Score must be between 0 and 10'; return false; }
        v = Math.round(v * 1000) / 1000;
    }
    const a = (comp.allAthletes || []).find(x => x.id === input.dataset.ath);
    if (a && scoreOf(a, input.dataset.app) === v) { input.dataset.dirty = '0'; input.classList.remove('is-error'); return true; }
    input.dataset.dirty = '0';
    input.classList.remove('is-error'); input.classList.add('is-saving');
    try {
        await saveScore(comp.id, input.dataset.ath, input.dataset.app, v);
        input.dataset.dirty = '0';
        input.classList.replace('is-saving', 'is-saved');
        setTimeout(() => input.classList.remove('is-saved'), 900);
        return true;
    } catch (e) {
        input.classList.replace('is-saving', 'is-error');
        input.title = e.code === 'permission-denied' ? 'You are not a scorer of this group, or the group is locked.' : e.message;
        ctx.notify?.(`Not saved: ${input.title}`, 'error');
        return false;
    }
}

// ---------- Results (public + admin) ----------
function paintResults() {
    const host = document.getElementById('sb-results');
    if (!host) return;
    const standings = Accounts.scorebookStandings(comp).filter(sg => sg.members.length);
    if (!standings.length) { host.innerHTML = '<div class="om-empty"><h4>No results yet</h4><p>Scores appear here live as they are entered.</p></div>'; return; }
    const medal = (r) => r <= 3 ? `<span class="om-medal om-medal--${['gold', 'silver', 'bronze'][r - 1]}">${r}</span>` : `<span class="om-rank">${r}</span>`;
    const s = settingsOf(comp), best = bestOf(Accounts.teamCountOf(s), Accounts.teamLimitOf(s)), champs = Accounts.championshipStandings(comp);
    const tag = (final) => (final ? '<span class="om-tag om-tag--final">Final result</span>' : '<span class="om-tag om-tag--live"><span class="om-live-dot"></span>Live</span>');
    const champHtml = champs.map(champ => `<section class="om-result sb-overall">
        <header class="om-result__head"><h3>${esc(champ.name)}</h3>${tag(champ.final)}</header>
        <p class="om-panel__sub">${esc(champ.all ? 'All age groups' : champ.groups.map(groupName).join(', '))}. Each club's best team in each age group is added up. The ${best} scores of a team count.</p>
        <table class="om-table om-table--results"><thead><tr><th class="om-table__rank">Rank</th><th>Club</th><th>Groups</th><th class="om-table__score">Total</th></tr></thead>
            <tbody>${champ.rows.map(r => `<tr><td class="om-table__rank">${medal(r.rank)}</td><td><strong>${esc(r.a.club)}</strong></td><td>${r.a.groups}</td><td class="om-table__score">${r.score.toFixed(3)}</td></tr>`).join('') || '<tr><td colspan="4" class="om-dim">Waiting for scores…</td></tr>'}</tbody></table>
    </section>`).join('');
    host.innerHTML = champHtml + standings.map(sg => {
        const showOverall = sg.rankBy !== 'apparatus' || sg.apps.length === 1;
        const showApps = sg.rankBy !== 'overall' && !(sg.apps.length === 1 && showOverall);
        const overall = showOverall ? `
            <table class="om-table om-table--results">
                <thead><tr><th class="om-table__rank">Rank</th><th>Athlete</th><th>Team</th>${sg.apps.map(a => `<th class="om-table__score">${a[1]}</th>`).join('')}${sg.apps.length > 1 ? '<th class="om-table__score">Total</th>' : ''}</tr></thead>
                <tbody>${sg.overall.map(r => `<tr>
                    <td class="om-table__rank">${medal(r.rank)}</td><td><strong>${esc(r.a.name)}</strong></td><td>${esc(r.a.team)}</td>
                    ${sg.apps.map(([c]) => `<td class="om-table__score om-dim">${fx(scoreOf(r.a, c))}</td>`).join('')}
                    ${sg.apps.length > 1 ? `<td class="om-table__score">${r.score.toFixed(3)}</td>` : ''}
                </tr>`).join('') || `<tr><td colspan="9" class="om-dim">Waiting for scores…</td></tr>`}</tbody>
            </table>` : '';
        const apps = showApps ? `<div class="om-appgrid">${sg.byApp.map(b => `
            <div class="om-card"><header class="om-card__head"><h5>${b.title}</h5></header>
            <table class="om-table"><tbody>${b.rows.map(r => `<tr><td class="om-table__rank">${medal(r.rank)}</td><td>${esc(r.a.name)}<span class="om-meta">${esc(r.a.team)}</span></td><td class="om-table__score">${r.score.toFixed(3)}</td></tr>`).join('') || '<tr><td class="om-dim">No scores yet</td></tr>'}</tbody></table></div>`).join('')}</div>` : '';
        const teams = sg.teams.length ? `
            <div class="om-card om-card--team"><header class="om-card__head"><h5>Team championship</h5><span class="om-meta">${best[0].toUpperCase() + best.slice(1)} scores per team</span></header>
            <table class="om-table"><tbody>${sg.teams.map(r => `<tr><td class="om-table__rank">${medal(r.rank)}</td><td><strong>${esc(r.a.team)}</strong><span class="om-meta">${r.a.counted} counted</span></td><td class="om-table__score">${r.score.toFixed(3)}</td></tr>`).join('')}</tbody></table></div>` : '';
        return `<section class="om-result">
            <header class="om-result__head"><h3>${esc(groupLabel(sg.group))}</h3>${tag(sg.final)}</header>
            ${overall}${apps}${teams}
        </section>`;
    }).join('');
}

// ---------- Setup: teams, groups, ranking ----------
function paintSetup() {
    const host = document.getElementById('sb-setup');
    if (!host) return;
    // Keep whatever the admin is typing in the setup forms across live re-renders.
    const keep = {};
    host.querySelectorAll('form[data-sb-form]').forEach(f => { keep[f.dataset.sbForm] = Object.fromEntries(new FormData(f)); });
    const old = host.querySelector('form[data-sb-form="settings"]'), typing = old?.dataset.dirty === '1' && old.dataset.comp === comp.id, draft = typing ? champEditors.get(old).draft() : null;
    const active = host.contains(document.activeElement) ? document.activeElement : null, caret = active?.type === 'text' ? active.selectionStart : null;
    const focusName = active ? [active.closest('form')?.dataset.sbForm, active.name] : null;
    const s = settingsOf(comp);
    const inUse = (name) => (comp.allAthletes || []).filter(a => norm(a.team) === norm(name)).length;
    const kinds = { club: 'Club', district: 'District', state: 'State' };
    host.innerHTML = `
    <div class="om-setup">
        <section class="om-panel">
            <header class="om-panel__head"><h4>Teams</h4><span class="om-count">${s.teams.length}</span></header>
            <p class="om-panel__sub">Pick a registered club, or type any club, district or state team. It doesn't need an account.</p>
            <form class="om-grid4" data-sb-form="team">
                <div class="om-field om-span2"><label class="om-label">Team name</label><input name="name" class="om-input" list="sb-teamreg-dl" required placeholder="e.g. Shivneri Club, Pune District, Maharashtra"><datalist id="sb-teamreg-dl">${(teamsReg || []).map(t => `<option value="${esc(t.name)}">${esc([t.district, t.state].filter(Boolean).join(', '))}</option>`).join('')}</datalist></div>
                <div class="om-field"><label class="om-label">Type</label><select name="kind" class="om-input"><option value="club">Club</option><option value="district">District team</option><option value="state">State team</option></select></div>
                <div class="om-field om-field--end"><button class="om-btn om-btn--primary om-btn--block">Add team</button></div>
            </form>
            <ul class="om-list">${s.teams.map(t => `<li class="om-list__row">
                <div><strong>${esc(t.name)}</strong> <span class="om-tag">${kinds[t.kind] || 'Club'}</span> ${t.uid ? '<span class="om-tag om-tag--final">Registered</span>' : ''}<span class="om-meta">${inUse(t.name)} player(s)</span></div>
                <button class="om-x" data-sb-rmteam="${esc(t.id)}" title="Remove team">×</button>
            </li>`).join('') || '<li class="om-list__row om-dim">No teams yet. Teams are also created automatically when you add a player.</li>'}</ul>
        </section>

        <section class="om-panel">
            <header class="om-panel__head"><h4>Age groups &amp; apparatus</h4><span class="om-count">${s.groups.length}</span></header>
            <p class="om-panel__sub">Add the federation groups, or make your own: any age, label and apparatus. You can change a group's apparatus at any time.</p>
            <div class="om-actions" style="margin-bottom:.75rem">
                <button class="om-btn om-btn--ghost om-btn--sm" data-sb-preset="boys">+ Federation boys (U-12, U-14, U-18, A-18)</button>
                <button class="om-btn om-btn--ghost om-btn--sm" data-sb-preset="girls">+ Federation girls (U-12, U-14, U-16, A-16)</button>
            </div>
            <form class="om-grid4" data-sb-form="group">
                ${groupFields()}
                <div class="om-span4">${groupApps()}</div>
                <div class="om-field om-field--end om-span4"><button class="om-btn om-btn--primary">Add group</button></div>
            </form>
            <table class="om-table om-table--setup"><tbody>${s.groups.map(g => {
                const key = groupKeyOf(g);
                const n = (comp.allAthletes || []).filter(a => `${a.agegroup} / ${a.gender}` === key).length;
                return `<tr>
                    <td><strong>${esc(groupLabel(g))}</strong><span class="om-meta">${n} player(s)</span></td>
                    <td class="om-appchecks">${APPS.map(([c, t]) => `<label><input type="checkbox" data-sb-app="${c.toLowerCase()}" data-key="${esc(key)}" ${g[c.toLowerCase()] ? 'checked' : ''}> ${t}</label>`).join('')}</td>
                    <td class="w-x"><button class="om-x" data-sb-rmgroup="${esc(key)}" title="Remove group">×</button></td>
                </tr>`;
            }).join('') || '<tr><td class="om-dim">No groups yet.</td></tr>'}</tbody></table>
        </section>

        <section class="om-panel">
            <header class="om-panel__head"><h4>Championships, ranking &amp; details</h4></header>
            <form class="om-grid4" data-sb-form="settings" data-comp="${esc(comp.id)}">
                ${champFields(s)}
                <div class="om-field om-span2"><label class="om-label">Medals awarded for</label>
                    <select name="rankBy" class="om-input">
                        <option value="overall" ${s.rankBy === 'overall' ? 'selected' : ''}>Overall total (all apparatus added)</option>
                        <option value="apparatus" ${s.rankBy === 'apparatus' ? 'selected' : ''}>Each apparatus separately</option>
                        <option value="both" ${s.rankBy === 'both' ? 'selected' : ''}>Both: overall + each apparatus</option>
                    </select></div>
                <div class="om-field om-span2"><label class="om-label">Competition name</label><input name="name" class="om-input" value="${esc(comp.name)}" required></div>
                <div class="om-field"><label class="om-label">Start</label><input name="startDate" type="date" class="om-input" value="${esc(comp.startDate || '')}"></div>
                <div class="om-field"><label class="om-label">End</label><input name="endDate" type="date" class="om-input" value="${esc(comp.endDate || '')}"></div>
                <div class="om-field om-field--end om-span4"><button class="om-btn om-btn--primary">Save</button> <span class="om-claim__msg" data-sb-msg></span></div>
            </form>
        </section>
    </div>`;
    const set = host.querySelector('form[data-sb-form="settings"]');
    champEditors.set(set, championshipEditor(set.querySelector('[data-sb-champs]'), { groups: () => settingsOf(comp).groups.map(g => choice(g)), list: draft || s.championships || [], draft: !!draft, onChange: () => { set.dataset.dirty = '1'; paintChamp(set); } }));
    if (typing) { // another person's score arrived while this form was being changed
        set.dataset.dirty = '1'; set.elements.teamChampionship.checked = !!keep.settings.teamChampionship;
        ['teamSize', 'teamCount', 'rankBy', 'name', 'startDate', 'endDate'].forEach(k => { set.elements[k].value = keep.settings[k]; });
    }
    paintChamp(set);
    Object.entries(keep).forEach(([form, vals]) => {
        if (form === 'settings') return;
        const f = host.querySelector(`form[data-sb-form="${form}"]`);
        if (form === 'group') APPS.forEach(([c]) => { f.elements[`app-${c}`].checked = !!vals[`app-${c}`]; });
        Object.entries(vals).forEach(([k, v]) => { if (f?.elements[k] && f.elements[k].type !== 'checkbox') f.elements[k].value = v; });
    });
    if (focusName?.[0] && focusName[1]) {
        const el = host.querySelector(`form[data-sb-form="${focusName[0]}"] [name="${focusName[1]}"]`);
        el?.focus(); if (caret !== null && el?.type === 'text') el.setSelectionRange(caret, caret);
    }
}

// ---------------------------------------------------------------------
// Events (delegated once)
// ---------------------------------------------------------------------
const guard = async (btn, fn) => {
    const label = btn?.textContent;
    if (btn) { btn.disabled = true; }
    try { await fn(); } catch (e) { alert(e.message); }
    if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = label; }
};

function bind() {
    const page = document.getElementById('scorebook-page');
    if (!page || page.dataset.bound) return;
    page.dataset.bound = '1';

    page.addEventListener('click', (e) => {
        const t = e.target.closest('button, [data-sb-tab]');
        if (!t) return;
        if (t.dataset.sbTab) { tab = t.dataset.sbTab; render(comp); return; }
        if (t.dataset.sbPick) { setPicked(players.find(p => p.uid === t.dataset.sbPick)); return; }
        if (t.id === 'sb-add-btn') { submitAdd(t); return; }
        if (t.dataset.sbLock) {
            const locking = t.dataset.locked !== '1';
            if (locking && !window.confirm(`Lock ${t.dataset.sbLock}? Medals become final on players' profiles.`)) return;
            return guard(t, () => setGroupLock(comp.id, t.dataset.sbLock, locking));
        }
        if (t.dataset.sbRemove) {
            const a = comp.allAthletes.find(x => x.id === t.dataset.sbRemove);
            if (!window.confirm(`Remove ${a?.name || 'this athlete'} and their scores from this competition?`)) return;
            return guard(t, () => removeAthlete(comp.id, t.dataset.sbRemove));
        }
        if (t.dataset.sbRmteam) return guard(t, () => removeTeam(comp.id, t.dataset.sbRmteam));
        if (t.dataset.sbRmgroup) return guard(t, () => removeGroup(comp.id, t.dataset.sbRmgroup));
        if (t.dataset.sbPreset) return guard(t, () => addGroups(comp.id, PRESETS[t.dataset.sbPreset].map(g => ({ ...g }))));
        switch (t.dataset.sbAct) {
            case 'back': reset(); ctx.close(); break;
            case 'public': publicView = !publicView; render(comp); break;
            case 'unpick': setPicked(null); break;
            case 'publish': guard(t, () => setDoc(doc(ctx.db, path('competitions'), comp.id), { published: !comp.published }, { merge: true })); break;
        }
    });

    page.addEventListener('input', (e) => {
        if (e.target.id === 'sb-q') searchPlayers(e.target.value);
        if (e.target.closest('.sb-champ')) paintChamp(e.target.form);
        if (e.target.form?.dataset.sbForm === 'settings') e.target.form.dataset.dirty = '1';
        if (e.target.dataset.sbScore) { e.target.dataset.dirty = '1'; e.target.classList.remove('is-error'); }
    });

    page.addEventListener('change', (e) => {
        const t = e.target;
        if (t.dataset.sbScore && t.dataset.dirty === '1') commitScore(t);
        if (['sb-dob', 'sb-gender'].includes(t.id)) autoGroup();
        if (t.dataset.sbApp) guard(null, () => updateGroup(comp.id, t.dataset.key, { [t.dataset.sbApp]: t.checked })).then(() => render(comp));
    });

    page.addEventListener('keydown', (e) => {
        const t = e.target;
        if (t.dataset.sbScore && e.key === 'Enter') {
            e.preventDefault();
            const col = [...page.querySelectorAll(`input[data-sb-score][data-app="${t.dataset.app}"]:not([disabled])`)];
            const next = col[col.indexOf(t) + 1];
            if (t.dataset.dirty === '1') commitScore(t);
            (next || t).focus(); next?.select();
        }
        if (t.dataset.sbScore && e.key === 'Escape') {
            const a = comp.allAthletes.find(x => x.id === t.dataset.ath);
            const v = scoreOf(a, t.dataset.app);
            t.value = v === null ? '' : String(v); t.dataset.dirty = '0';
        }
        if (t.id === 'sb-q' && e.key === 'Enter') { e.preventDefault(); page.querySelector('[data-sb-pick]')?.click(); }
    });

    page.addEventListener('submit', async (e) => {
        const f = e.target.closest('form[data-sb-form]');
        if (!f) return;
        e.preventDefault();
        const btn = f.querySelector('button');
        const v = Object.fromEntries(new FormData(f));
        if (f.dataset.sbForm === 'team') {
            const reg = (teamsReg || []).find(t => norm(t.name) === norm(v.name));
            await guard(btn, () => addTeam(comp.id, { name: v.name, kind: v.kind, teamUid: reg?.uid }));
            // The form may have been re-rendered by the live update; clear whichever copy is on screen.
            f.reset(); document.querySelector('#sb-setup form[data-sb-form="team"]')?.reset();
        } else if (f.dataset.sbForm === 'group') {
            let g;
            try { g = readGroup(f); } catch (err) { alert(err.message); return; }
            if (settingsOf(comp).groups.some(x => groupKeyOf(x) === groupKeyOf(g))) { alert(`${groupLabel(g)} is already in this competition.`); return; }
            await guard(btn, () => addGroups(comp.id, [g]));
        } else if (f.dataset.sbForm === 'settings') {
            const msg = f.querySelector('[data-sb-msg]');
            let champ;
            try { champ = readChamp(f); } catch (err) { msg.textContent = err.message; return; }
            delete f.dataset.dirty; // from here the form shows what is saved
            await guard(btn, () => saveSettings(comp.id,
                { rankBy: v.rankBy, ...champ },
                { name: v.name.trim() || comp.name, startDate: v.startDate || comp.startDate, endDate: v.endDate || v.startDate || comp.endDate }));
            if (msg) msg.textContent = 'Saved.';
        }
    });
}

// ---------------------------------------------------------------------
// "New scorebook" modal (lobby, admin only)
// ---------------------------------------------------------------------
function addRow(m) {
    const row = document.createElement('div'); row.className = 'sb-row';
    row.innerHTML = `<div class="om-grid4">${groupFields()}</div><div class="sb-row__end">${groupApps()}<button type="button" class="om-link" data-sb-delrow>Remove</button></div>`;
    m.querySelector('#sb-custom-rows').append(row);
    return row;
}
export function openCreateModal() {
    let m = document.getElementById('sb-create-modal');
    if (!m) {
        m = document.createElement('div');
        m.id = 'sb-create-modal';
        m.className = 'modal-overlay';
        m.innerHTML = `
        <div class="om-modal" role="dialog" aria-labelledby="sb-create-title">
            <header class="om-modal__head"><div><p class="om-label">Admin</p><h3 id="sb-create-title">New scorebook competition</h3></div><button class="om-x" data-close>×</button></header>
            <p class="om-panel__sub">For competitions you score yourself: one final score per apparatus, no judge panels. You can add teams and players on the next screen.</p>
            <form id="sb-create-form" class="om-grid4">
                <div class="om-field om-span4"><label class="om-label">Competition name</label><input name="name" class="om-input" required placeholder="e.g. Pune District Mallakhamb Championship 2026"></div>
                <div class="om-field"><label class="om-label">Start date</label><input name="startDate" type="date" class="om-input" required></div>
                <div class="om-field"><label class="om-label">End date</label><input name="endDate" type="date" class="om-input"></div>
                <div class="om-field"><label class="om-label">Level</label><select name="level" class="om-input"><option>District</option><option>Zonal</option><option>State</option><option>National</option><option>International</option></select></div>
                <div class="om-field"><label class="om-label">State</label><input name="state" class="om-input" placeholder="Maharashtra" list="om-state-list"></div>
                <div class="om-field om-span2"><label class="om-label">District</label><input name="district" class="om-input" placeholder="Pune"></div>
                <div class="om-span4 sb-custom"><p class="om-label">Age groups</p><div id="sb-custom-rows"></div><button type="button" class="om-btn om-btn--ghost om-btn--sm" data-sb-addrow>+ Add another age group</button></div>
                ${champFields({ teamChampionship: true, teamSize: 6, teamCount: 5 })}
                <div class="om-field om-span2"><label class="om-label">Medals awarded for</label><select name="rankBy" class="om-input"><option value="overall">Overall total</option><option value="apparatus">Each apparatus separately</option><option value="both">Both</option></select></div>
                <div class="om-field om-span4 om-field--end"><button type="submit" class="om-btn om-btn--primary">Create &amp; open scorebook</button><span class="om-claim__msg" id="sb-create-msg"></span></div>
            </form>
        </div>`;
        document.body.appendChild(m);
        m.addEventListener('click', (e) => {
            if (e.target === m || e.target.closest('[data-close]')) m.classList.remove('active');
            if (e.target.closest('[data-sb-addrow]')) addRow(m).querySelector('select').focus();
            if (e.target.closest('[data-sb-delrow]')) { e.target.closest('.sb-row').remove(); m.querySelector('[data-sb-addrow]').focus(); }
        });
        m.addEventListener('input', (e) => { if (e.target.closest('.sb-champ')) paintChamp(e.target.form); });
        const form = m.querySelector('form'), rows = m.querySelector('#sb-custom-rows');
        // An age group that isn't finished yet is no choice.
        const typed = () => [...rows.children].flatMap(r => { try { return [choice(readGroup(r, false), rowId(r))]; } catch { return []; } });
        champEditors.set(form, championshipEditor(m.querySelector('[data-sb-champs]'), { groups: typed, watch: rows, onChange: () => paintChamp(form) }));
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const f = e.target, v = Object.fromEntries(new FormData(f));
            const btn = f.querySelector('button[type=submit]'); const msg = document.getElementById('sb-create-msg');
            btn.disabled = true; msg.textContent = 'Creating…';
            try {
                if (v.endDate && v.endDate < v.startDate) throw new Error('The end date is before the start date.');
                const groups = [...f.querySelectorAll('.sb-row')].map(r => readGroup(r)), champ = readChamp(f);
                const id = await createScorebook({
                    name: v.name.trim(), startDate: v.startDate, endDate: v.endDate, level: v.level, state: v.state.trim(), district: v.district.trim(), groups, champ, rankBy: v.rankBy
                });
                m.classList.remove('active'); f.reset(); m.querySelector('#sb-custom-rows').innerHTML = ''; champEditors.get(f).reset(); msg.textContent = '';
                reset(); ctx.open(id);
            } catch (err) { msg.textContent = err.message; }
            btn.disabled = false;
        });
    }
    if (!m.querySelector('.sb-row')) addRow(m); // one age group is always there to fill in
    paintChamp(m.querySelector('form'));
    m.classList.add('active');
    m.querySelector('input[name="name"]').focus();
}

export function mount() { bind(); }
