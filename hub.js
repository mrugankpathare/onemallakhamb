// hub.js — the public "hub" layer of OneMallakhamb:
//   • role desks on the home page (player, club, district/state/national body, admin)
//   • latest podiums + season medal table built from live competition data
//   • jurisdiction view for official bodies (players, clubs, competitions, entries)
//   • big-screen live display for venues / projectors
// All numbers come from Accounts.groupStandings(), the same ranking engine as the
// results screens and player medal tallies, so every view agrees.
import { collection, query, where, getDocs } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import * as Accounts from "./accounts.js";
import { bindDisplay } from "./display.js";
import { tidyUser } from "./names.js";

let ctx = null;
export function initHub(c) { ctx = c; }

// ---------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------
export const OFFICIAL_ROLES = ['district_admin', 'state_admin', 'national_admin'];
export const ROLE_LABEL = {
    district_admin: 'District association',
    state_admin: 'State association',
    national_admin: 'National body',
    team: 'Club / Team',
    coach: 'Coach',
    player: 'Player',
    admin: 'Platform admin'
};

export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
/** Today as YYYY-MM-DD on the viewer's own clock (toISOString is UTC: still yesterday in India until 05:30). */
export const todayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const startOf = c => String(c.startDate || c.date || '').slice(0, 10);
export const endOf = c => String(c.endDate || c.startDate || c.date || '').slice(0, 10);
export function statusOf(c) {
    const t = todayStr(), s = startOf(c), e = endOf(c);
    if (s && t < s) return 'upcoming';
    if (s && t >= s && (!e || t <= e)) return 'live';
    return 'results';
}
const fmtDate = (c) => {
    const o = { day: 'numeric', month: 'short', year: 'numeric' };
    const s = startOf(c), e = endOf(c);
    if (!s) return '';
    const a = new Date(s).toLocaleDateString('en-IN', o);
    return e && e !== s ? `${new Date(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${new Date(e).toLocaleDateString('en-IN', o)}` : a;
};
const score3 = (n) => (Number(n) || 0).toFixed(3);
// Invitational categories already end with the apparatus ("U-14 / Boys / Pole"), so don't repeat it.
const eventLabel = (b) => (String(b.group).toLowerCase().endsWith(String(b.event).toLowerCase()) ? '' : b.event);
const openAttr = (id) => `data-open-comp="${esc(id)}"`;

/** "Bombay YMCA A" → "Bombay YMCA" (squad letters roll up to the club). */
export function clubOf(team) {
    let t = String(team || '').trim();
    for (let i = 0; i < 2; i++) t = t.replace(/\s*(?:[-–]\s*|\()?\b[A-Z]\)?$/, '').trim();
    return t || String(team || '').trim();
}

const role = () => {
    if (ctx.isAdmin()) return 'admin';
    return ctx.getProfile()?.role || (ctx.getUser() ? 'pending' : 'guest');
};
export const isOfficial = (r = role()) => OFFICIAL_ROLES.includes(r);

/** Human label for an official's territory. */
export function jurisdictionOf(profile, r = profile?.role) {
    if (r === 'district_admin') return { title: profile?.district || 'Your district', sub: profile?.state || '' };
    if (r === 'state_admin') return { title: profile?.state || 'Your state', sub: 'All districts' };
    if (r === 'national_admin') return { title: 'India', sub: 'All states' };
    return { title: 'All regions', sub: '' };
}

/** Does a competition fall inside this official's territory? */
export function inJurisdiction(comp, profile, r = profile?.role) {
    const n = (s) => String(s || '').trim().toLowerCase();
    if (r === 'district_admin') return n(comp.state) === n(profile?.state) && (n(comp.district) === n(profile?.district) || comp.level === 'Zonal');
    if (r === 'state_admin') return n(comp.state) === n(profile?.state);
    return true;
}

const visibleComps = () => (ctx.getCompetitions() || []).filter(c => !c.isArchived && c.id !== 'global_settings');
// Medals and podiums are public: they count the same published competitions for everyone, admin included.
const publicComps = () => visibleComps().filter(c => c.published);

// Standings are recomputed only when a competition snapshot object changes.
const standingsCache = new WeakMap();
export function standingsOf(comp) {
    if (!standingsCache.has(comp)) {
        let s = [];
        try { s = Accounts.groupStandings(comp).filter(b => b.rows.length); } catch (e) { console.error('standings', comp.id, e); }
        standingsCache.set(comp, s);
    }
    return standingsCache.get(comp);
}

// ---------------------------------------------------------------------
// Home page
// ---------------------------------------------------------------------
export function renderHub() {
    if (!ctx) return;
    renderDesk();
    renderPodiums();
    renderMedalTable();
    const how = document.getElementById('om-howto');
    if (how) how.classList.toggle('hidden', !!ctx.getUser());
}

function stat(n, label) {
    return `<div class="om-desk__stat"><span class="om-num">${n}</span><span class="om-label">${esc(label)}</span></div>`;
}
const btn = (action, label, kind = 'ghost', extra = '') =>
    `<button type="button" class="om-btn om-btn--${kind} om-btn--sm" data-hub-action="${action}" ${extra}>${label}</button>`;

/** Upcoming/live competitions taking entries right now. */
function openForEntries() {
    return visibleComps().filter(c => c.competitionSettings?.registrationConfig?.enabled && statusOf(c) !== 'results');
}

function renderDesk() {
    const el = document.getElementById('om-desk');
    if (!el) return;
    const user = ctx.getUser();
    const profile = ctx.getProfile();
    const r = role();
    if (!user || r === 'pending') { el.innerHTML = ''; el.classList.add('hidden'); return; }
    el.classList.remove('hidden');

    const comps = visibleComps();
    const mine = comps.filter(c => c.ownerId === user.uid);
    const entries = openForEntries();
    let head = '', stats = '', actions = '', extra = '';

    if (isOfficial(r)) {
        const j = jurisdictionOf(profile, r);
        const inside = comps.filter(c => inJurisdiction(c, profile, r));
        const higher = entries.filter(c => !inJurisdiction(c, profile, r) || c.ownerId !== user.uid);
        head = `<p class="om-label">${esc(ROLE_LABEL[r])}</p><h2 class="om-desk__title">${esc(j.title)}</h2><p class="om-desk__sub">${esc([j.sub, user.email].filter(Boolean).join(' · '))}</p>`;
        stats = stat(inside.filter(c => statusOf(c) === 'live').length, 'Live in territory')
            + stat(inside.filter(c => statusOf(c) === 'upcoming').length, 'Upcoming')
            + stat(mine.length, 'Organised by you')
            + stat(higher.length, 'Open for entries');
        const newLabel = r === 'district_admin' ? '+ District competition' : r === 'state_admin' ? '+ State competition' : '+ National competition';
        actions = btn('new-comp', newLabel, 'primary') + btn('jurisdiction', 'Players &amp; clubs') + btn('jurisdiction-comps', 'Competitions &amp; entries');
        if (higher.length) {
            extra = `<div class="om-desk__entries"><p class="om-label">Enter your ${r === 'district_admin' ? 'district' : 'state'} team</p>${higher.slice(0, 3).map(c => `
                <div class="om-desk__entry"><div><strong>${esc(c.name)}</strong><span>${esc([c.level, fmtDate(c)].filter(Boolean).join(' · '))}</span></div>
                ${btn('enter-team', 'Enter team →', 'dark', `data-id="${esc(c.id)}"`)}</div>`).join('')}</div>`;
        }
    } else if (r === 'admin') {
        head = `<p class="om-label">Platform admin</p><h2 class="om-desk__title">Control room</h2><p class="om-desk__sub">${esc(user.email)}</p>`;
        stats = stat(comps.filter(c => statusOf(c) === 'live').length, 'Live')
            + stat(comps.filter(c => statusOf(c) === 'upcoming').length, 'Upcoming')
            + stat(comps.filter(c => !c.published).length, 'Unpublished')
            + stat(comps.length, 'Total');
        actions = btn('new-comp', '+ New competition', 'primary') + btn('new-scorebook', '+ Scorebook', 'dark')
            + btn('admin:admin-roles-btn', 'Roles &amp; directory') + btn('jurisdiction', 'All players') + btn('admin:admin-inbox-btn', 'Inbox') + btn('admin:admin-audit-btn', 'Audit log');
    } else if ((r === 'team' || r === 'coach') && !ctx.getClub()) {
        head = `<p class="om-label">Coach</p><h2 class="om-desk__title">${esc(profile?.fname || 'Your club')}</h2><p class="om-desk__sub">Create your club, or ask to join one that is already here.</p>`;
        stats = stat(entries.length, 'Open for entries');
        actions = btn('record', 'Set up your club →', 'primary');
    } else if (r === 'team' || r === 'coach') {
        const club = ctx.getClub();
        const roster = club.roster || [];
        const pending = (club.pendingRequests || []).length + (club.headEmail === (user.email || '').toLowerCase() ? (club.coachRequests || []).length : 0);
        head = `<p class="om-label">Club / Team</p><h2 class="om-desk__title">${esc(club.name || 'Your club')}</h2><p class="om-desk__sub">${esc([club.district, club.state].filter(Boolean).join(', '))}</p>`;
        stats = stat(roster.length, 'Athletes on roster') + stat(pending, 'Join requests') + stat(mine.length, 'Your competitions') + stat(entries.length, 'Open for entries');
        actions = btn('new-comp', '+ Invitational competition', 'primary') + btn('lobby-dash:team-roster', 'Roster') + btn('lobby-dash:team-upcoming', 'Upcoming') + btn('lobby-dash:team-history', 'History');
        if (entries.length) {
            extra = `<div class="om-desk__entries"><p class="om-label">Taking entries</p>${entries.slice(0, 3).map(c => `
                <div class="om-desk__entry"><div><strong>${esc(c.name)}</strong><span>${esc([c.level, fmtDate(c)].filter(Boolean).join(' · '))}</span></div>
                ${btn('enter-team', 'Register →', 'dark', `data-id="${esc(c.id)}"`)}</div>`).join('')}</div>`;
        }
    } else {
        // player
        let tally = { gold: 0, silver: 0, bronze: 0 }, events = 0;
        try {
            const rec = Accounts.playerRecord(ctx.getCompetitions(), Accounts.accountKeys(user, profile));
            tally = rec.tally; events = new Set(rec.entries.map(e => e.comp.id)).size;
        } catch (e) { /* record is best-effort on the home page */ }
        head = `<p class="om-label">${esc(ROLE_LABEL[r] || 'Athlete')}${profile?.omId ? ` · <span class="om-desk__omid">${esc(profile.omId)}</span>` : ''}</p>
            <h2 class="om-desk__title">${esc(profile?.fname || profile?.name || 'Your record')}</h2>
            <p class="om-desk__sub">${esc([profile?.team && profile.team !== 'No-Team-Selected' ? profile.team : '', profile?.district].filter(Boolean).join(' · '))}</p>`;
        stats = `<div class="om-desk__stat om-desk__stat--gold"><span class="om-num">${tally.gold}</span><span class="om-label">Gold</span></div>
            <div class="om-desk__stat om-desk__stat--silver"><span class="om-num">${tally.silver}</span><span class="om-label">Silver</span></div>
            <div class="om-desk__stat om-desk__stat--bronze"><span class="om-num">${tally.bronze}</span><span class="om-label">Bronze</span></div>`
            + stat(events, 'Competitions');
        actions = btn('record', 'My record →', 'primary') + btn('lobby-dash:player-scores', 'Past scores');
    }

    el.innerHTML = `<div class="om-desk__main"><div class="om-desk__id">${head}</div><div class="om-desk__stats">${stats}</div></div>
        <div class="om-desk__foot"><div class="om-actions">${actions}</div>${extra}</div>`;
}

// --- Latest podiums -----------------------------------------------------
let podiumCompId = null;
function podiumCandidates() {
    const rank = { live: 0, results: 1, upcoming: 2 };
    return publicComps()
        .filter(c => standingsOf(c).length)
        .sort((a, b) => rank[statusOf(a)] - rank[statusOf(b)] || endOf(b).localeCompare(endOf(a)));
}

function podiumCard(comp, b) {
    const medals = ['gold', 'silver', 'bronze'];
    const top = b.rows.slice(0, 3);
    return `<article class="om-pod" ${openAttr(comp.id)}>
        <header class="om-pod__head">
            <div><span class="om-pod__group">${esc(Accounts.groupTitle(b.group))}</span>${eventLabel(b) ? `<span class="om-pod__event">${esc(eventLabel(b))}</span>` : ''}</div>
            <span class="om-tag ${b.final ? 'om-tag--final' : 'om-tag--live'}">${b.final ? 'Final' : 'Live'}</span>
        </header>
        <ol class="om-pod__list">${top.map(r => `
            <li class="om-pod__row"><span class="om-medal om-medal--${medals[r.rank - 1] || 'none'}">${r.rank}</span>
                <span class="om-pod__who"><strong>${esc(r.a.name)}</strong><em>${esc(r.a.team || '')}</em></span>
                <span class="om-pod__score">${score3(r.score)}</span></li>`).join('')}
        </ol></article>`;
}

function renderPodiums() {
    const sec = document.getElementById('om-podiums');
    if (!sec) return;
    const cands = podiumCandidates();
    if (!cands.length) { sec.classList.add('hidden'); return; }
    sec.classList.remove('hidden');
    if (!cands.find(c => c.id === podiumCompId)) podiumCompId = cands[0].id;
    const comp = cands.find(c => c.id === podiumCompId);
    const st = standingsOf(comp);
    const live = statusOf(comp) === 'live';

    sec.innerHTML = `
        <div class="om-hub-head">
            <h2 class="om-section-title" style="margin:0">${live ? 'Live standings' : 'Latest results'}</h2>
            <div class="om-hub-head__tools">
                <select id="om-podium-select" class="om-select" aria-label="Competition">
                    ${cands.slice(0, 20).map(c => `<option value="${esc(c.id)}" ${c.id === comp.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
                </select>
                <button class="om-btn om-btn--ghost om-btn--sm" ${openAttr(comp.id)}>Full results →</button>
            </div>
        </div>
        <p class="om-hub-sub">${esc([fmtDate(comp), comp.level, comp.state].filter(Boolean).join(' · '))} · ${st.length} categor${st.length === 1 ? 'y' : 'ies'}</p>
        <div class="om-pods">${st.slice(0, 9).map(b => podiumCard(comp, b)).join('')}</div>
        ${st.length > 9 ? `<button class="om-link mt-3" ${openAttr(comp.id)}>+ ${st.length - 9} more categories →</button>` : ''}`;
}

// --- Season medal table --------------------------------------------------
// A sports season runs September to August and is named like "2026-27".
const SEASON_START_MONTH = 9;
export function seasonOf(date) {
    const m = /^(\d{4})-(\d{2})/.exec(String(date || ''));
    if (!m) return '';
    const y = Number(m[1]) - (Number(m[2]) < SEASON_START_MONTH ? 1 : 0);
    return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
}
let medalYear = null;   // season label, or 'all'
let medalOpen = null, medalAll = false; // club whose medals are listed; whether every club shows
const MEDALS = ['gold', 'silver', 'bronze'];
export function medalTable(season) {
    const clubs = new Map();
    publicComps().filter(c => !season || seasonOf(startOf(c)) === season).forEach(comp => {
        standingsOf(comp).filter(b => b.final).forEach(b => b.rows.forEach(r => {
            if (r.rank > 3) return;
            const club = clubOf(r.a.team);
            if (!club) return;
            // Same club typed differently across events ("SAMTA KRIDA BHAVAN", "Samta Krida Bhavan,") counts once.
            const key = club.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
            if (!clubs.has(key)) clubs.set(key, { key, club, gold: 0, silver: 0, bronze: 0, comps: new Set(), won: [] });
            const row = clubs.get(key);
            if (row.club === row.club.toUpperCase() && club !== club.toUpperCase()) row.club = club; // prefer normal casing
            row[['gold', 'silver', 'bronze'][r.rank - 1]]++;
            row.comps.add(comp.id);
            row.won.push({ rank: r.rank, name: r.a.name, group: Accounts.groupTitle(b.group).replaceAll(' / ', ' '), event: eventLabel(b), comp: comp.name, start: startOf(comp) });
        }));
    });
    return [...clubs.values()].sort((a, b) => b.gold - a.gold || b.silver - a.silver || b.bronze - a.bronze || a.club.localeCompare(b.club));
}

function renderMedalTable() {
    const sec = document.getElementById('om-medals');
    if (!sec) return;
    const years = [...new Set(publicComps().map(c => seasonOf(startOf(c))).filter(Boolean))].sort().reverse();
    if (!years.length) { sec.classList.add('hidden'); return; }
    if (medalYear === null || (medalYear !== 'all' && !years.includes(medalYear))) medalYear = years[0];
    const rows = medalTable(medalYear === 'all' ? null : medalYear);
    if (!rows.length && medalYear !== 'all') { medalYear = 'all'; return renderMedalTable(); }
    if (!rows.length) { sec.classList.add('hidden'); return; }
    sec.classList.remove('hidden');
    let shown = 0;
    sec.innerHTML = `
        <div class="om-hub-head">
            <h2 class="om-section-title" style="margin:0">Club medal table</h2>
            <select id="om-medal-year" class="om-select" aria-label="Season">
                ${years.map(y => `<option value="${y}" ${y === medalYear ? 'selected' : ''}>Season ${y}</option>`).join('')}
                <option value="all" ${medalYear === 'all' ? 'selected' : ''}>All time</option>
            </select>
        </div>
        <p class="om-hub-sub">Medals won by each club's athletes. First, second and third place in a category earn gold, silver and bronze. Clubs are ranked by golds, then silvers, then bronzes. Only final results count, and a club's A and B teams count together. Tap a club to see who won.</p>
        <div class="om-card"><table class="om-table om-medtable">
            <thead><tr><th class="om-table__rank">Rank</th><th>Club</th>${MEDALS.map(m => `<th class="om-medtable__m"><span class="om-dot om-dot--${m}"></span><span class="om-medtable__w">${m[0].toUpperCase() + m.slice(1)}</span></th>`).join('')}<th class="om-medtable__m">Total</th></tr></thead>
            <tbody>${rows.slice(0, medalAll ? undefined : 10).map((r, i) => {
        const same = i > 0 && rows[i - 1].gold === r.gold && rows[i - 1].silver === r.silver && rows[i - 1].bronze === r.bronze;
        if (!same) shown = i + 1;
        const open = medalOpen === r.key;
        const won = [...r.won].sort((a, b) => a.rank - b.rank || b.start.localeCompare(a.start) || a.name.localeCompare(b.name));
        return `<tr class="${open ? 'is-open' : ''}"><td class="om-table__rank"><span class="om-rank">${shown}</span></td><td><button type="button" class="om-medtable__club" data-medal-club="${esc(r.key)}" aria-expanded="${open}"><strong>${esc(r.club)}</strong><span class="om-meta">${r.comps.size} competition${r.comps.size === 1 ? '' : 's'} · ${open ? 'Hide medals' : 'See medals'}</span></button></td>
                ${MEDALS.map(m => `<td class="om-medtable__m ${r[m] ? '' : 'is-zero'}">${r[m]}</td>`).join('')}<td class="om-medtable__m"><strong>${r.gold + r.silver + r.bronze}</strong></td></tr>
                ${open ? `<tr class="om-medtable__list"><td colspan="6"><ul>${won.map(w => `<li><span class="om-medal om-medal--${MEDALS[w.rank - 1]}">${w.rank}</span><span><strong>${esc(w.name)}</strong><span class="om-meta">${esc([w.group, w.event].filter(Boolean).join(' · '))}<br>${esc(w.comp)}</span></span></li>`).join('')}</ul></td></tr>` : ''}`;
    }).join('')}</tbody></table></div>
        ${rows.length > 10 ? `<button type="button" class="om-link mt-3" data-medal-all>${medalAll ? 'Show the top 10' : `Show all ${rows.length} clubs`}</button>` : ''}`;
}

// ---------------------------------------------------------------------
// Jurisdiction page (district / state / national bodies, and admin)
// ---------------------------------------------------------------------
let jur = { tab: 'players', search: '', users: null, error: null, loading: false };

export function openJurisdiction(tab = 'players') {
    jur.tab = tab;
    ctx.switchPage('jurisdiction');
    renderJurisdiction();
    if (!jur.users && !jur.loading) loadJurisdictionUsers();
}
export function resetJurisdiction() { jur = { tab: 'players', search: '', users: null, error: null, loading: false }; }

async function loadJurisdictionUsers() {
    const profile = ctx.getProfile();
    const r = role();
    jur.loading = true; jur.error = null; renderJurisdiction();
    try {
        const ref = collection(ctx.db, `/artifacts/${ctx.appId}/public/data/users`);
        let q = ref;
        if (r === 'district_admin') q = query(ref, where('state', '==', profile?.state || ''), where('district', '==', profile?.district || ''));
        else if (r === 'state_admin') q = query(ref, where('state', '==', profile?.state || ''));
        const snap = await getDocs(q);
        jur.users = snap.docs.map(d => tidyUser({ uid: d.id, ...d.data() }))
            .filter(u => !u.mergedInto && !OFFICIAL_ROLES.includes(u.role))
            .filter(u => r !== 'district_admin' || String(u.state || '').toLowerCase() === String(profile?.state || '').toLowerCase());
    } catch (e) {
        console.error('Jurisdiction load failed', e);
        jur.error = e.code === 'permission-denied'
            ? 'Your account cannot read the player registry yet. Ask the platform admin to allow association accounts to read users in their territory (Firestore rules).'
            : `Could not load the registry: ${e.message}`;
    } finally {
        jur.loading = false;
        renderJurisdiction();
    }
}

const ageOn = (dob) => {
    if (!dob) return '';
    const d = new Date(dob); if (isNaN(d)) return '';
    const now = new Date();
    let a = now.getFullYear() - d.getFullYear();
    if (now < new Date(now.getFullYear(), d.getMonth(), d.getDate())) a--;
    return a;
};

function jurPeople(kind) {
    const s = jur.search.trim().toLowerCase();
    return (jur.users || [])
        .filter(u => kind === 'teams' ? u.role === 'team' : (u.role === 'player' || u.role === 'coach'))
        .filter(u => !s || [u.name, u.omId, u.team, u.email, u.district].some(v => String(v || '').toLowerCase().includes(s)))
        .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
}

export function exportJurisdictionCsv() {
    const rows = jurPeople(jur.tab === 'teams' ? 'teams' : 'players');
    const cols = jur.tab === 'teams'
        ? [['Club', 'name'], ['Head coach', 'headCoachName'], ['District', 'district'], ['State', 'state'], ['Athletes', u => (u.athletes || u.roster || []).length], ['Email', 'email']]
        : [['Name', 'name'], ['OM-ID', 'omId'], ['Role', 'role'], ['Gender', 'gender'], ['DOB', 'dob'], ['Team', 'team'], ['District', 'district'], ['State', 'state'], ['Status', u => u.isPlaceholder ? 'Placeholder' : 'Registered']];
    const cell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [cols.map(c => cell(c[0])).join(','), ...rows.map(u => cols.map(([, k]) => cell(typeof k === 'function' ? k(u) : u[k])).join(','))].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `onemallakhamb-${jur.tab}-${todayStr()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function renderJurisdiction() {
    const page = document.getElementById('jurisdiction-page');
    if (!page) return;
    const profile = ctx.getProfile();
    const r = role();
    const j = jurisdictionOf(profile, r);
    const user = ctx.getUser();
    const comps = visibleComps().filter(c => inJurisdiction(c, profile, r));
    const entries = openForEntries();
    const players = jurPeople('players'), teams = jurPeople('teams');

    let body = '';
    if (jur.tab === 'competitions') {
        const row = (c, act) => `<tr><td><strong>${esc(c.name)}</strong><span class="om-meta">${esc([fmtDate(c), c.level, c.district || c.state].filter(Boolean).join(' · '))}</span></td>
            <td><span class="om-tag ${statusOf(c) === 'live' ? 'om-tag--live' : statusOf(c) === 'upcoming' ? 'om-tag--accent' : 'om-tag--final'}">${statusOf(c) === 'results' ? 'Results' : statusOf(c)}</span></td>
            <td style="text-align:right">${act}</td></tr>`;
        body = `
            ${entries.length ? `<div class="om-card mb-6"><div class="om-card__head"><h5>Open for entries</h5><span class="om-meta">Submit your ${r === 'district_admin' ? 'district' : r === 'state_admin' ? 'state' : ''} team</span></div>
                <table class="om-table">${entries.map(c => row(c, `<button class="om-btn om-btn--dark om-btn--sm" data-hub-action="enter-team" data-id="${esc(c.id)}">Enter team →</button>`)).join('')}</table></div>` : ''}
            <div class="om-card"><div class="om-card__head"><h5>Competitions in ${esc(j.title)}</h5><button class="om-btn om-btn--primary om-btn--sm" data-hub-action="new-comp">+ New competition</button></div>
                ${comps.length ? `<table class="om-table">${comps.sort((a, b) => startOf(b).localeCompare(startOf(a))).map(c => row(c, `${c.ownerId === user?.uid ? '<span class="om-meta" style="display:inline;margin-right:.5rem">Yours</span>' : ''}<button class="om-btn om-btn--ghost om-btn--sm" ${openAttr(c.id)}>Open →</button>`)).join('')}</table>`
                : '<p class="om-empty">No competitions in this territory yet.</p>'}</div>`;
    } else if (jur.loading) {
        body = '<p class="om-empty">Loading registry…</p>';
    } else if (jur.error) {
        body = `<div class="om-panel om-panel--accent"><p class="text-sm">${esc(jur.error)}</p></div>`;
    } else if (jur.tab === 'teams') {
        body = teams.length ? `<div class="om-card"><table class="om-table">
            <thead><tr><th>Club</th><th>Head coach</th><th>District</th><th style="text-align:right">Athletes</th></tr></thead>
            <tbody>${teams.map(u => `<tr><td><strong>${esc(u.name)}</strong>${u.isPlaceholder ? '<span class="om-meta">Not yet claimed</span>' : `<span class="om-meta">${esc(u.email || '')}</span>`}</td>
                <td>${esc(u.headCoachName || '—')}</td><td>${esc(u.district || '—')}</td><td style="text-align:right" class="om-table__score">${(u.athletes || u.roster || []).length}</td></tr>`).join('')}</tbody></table></div>`
            : '<p class="om-empty">No clubs found.</p>';
    } else {
        body = players.length ? `<div class="om-card" style="overflow-x:auto"><table class="om-table">
            <thead><tr><th>Athlete</th><th>OM-ID</th><th>Gender · Age</th><th>Team</th><th>District</th></tr></thead>
            <tbody>${players.map(u => `<tr><td><strong>${esc(u.name || '—')}</strong><span class="om-meta">${u.role === 'coach' ? 'Coach' : u.isPlaceholder ? 'Placeholder — not yet claimed' : 'Registered'}</span></td>
                <td class="om-mono">${esc(u.omId || '—')}</td><td>${esc([u.gender, ageOn(u.dob) !== '' ? `${ageOn(u.dob)} yrs` : ''].filter(Boolean).join(' · ') || '—')}</td>
                <td>${esc(u.team && u.team !== 'No-Team-Selected' ? u.team : '—')}</td><td>${esc(u.district || '—')}</td></tr>`).join('')}</tbody></table></div>`
            : '<p class="om-empty">No athletes found.</p>';
    }

    const tab = (id, label, n) => `<button class="om-tab ${jur.tab === id ? 'is-active' : ''}" data-jur-tab="${id}">${label}${n !== null ? ` <span>${n}</span>` : ''}</button>`;
    page.innerHTML = `<main class="max-w-6xl mx-auto">
        <button class="om-link mb-4" data-hub-action="home">← Home</button>
        <div class="om-jur-head">
            <div><p class="om-label">${esc(ROLE_LABEL[r] || '')}</p><h2 class="om-desk__title" style="color:var(--text)">${esc(j.title)}</h2><p class="om-hub-sub">${esc(j.sub)}</p></div>
            <div class="om-desk__stats om-desk__stats--light">${stat(jur.users ? players.length : '–', 'Athletes')}${stat(jur.users ? teams.length : '–', 'Clubs')}${stat(comps.length, 'Competitions')}</div>
        </div>
        <div class="om-ftabs">
            ${tab('players', 'Athletes', jur.users ? players.length : null)}${tab('teams', 'Clubs', jur.users ? teams.length : null)}${tab('competitions', 'Competitions &amp; entries', comps.length)}
            ${jur.tab !== 'competitions' ? `<div class="om-ftabs__tools"><input type="search" id="jur-search" class="om-input" placeholder="Search name, OM-ID, team…" value="${esc(jur.search)}">
                <button class="om-btn om-btn--ghost om-btn--sm" data-hub-action="jur-csv">Export CSV</button></div>` : ''}
        </div>
        ${body}
    </main>`;
}

// ---------------------------------------------------------------------
// Big-screen venue display lives in display.js; re-exported for app.js.
// ---------------------------------------------------------------------
export { openDisplay, closeDisplay, isDisplayOpen, updateDisplay } from "./display.js";

// ---------------------------------------------------------------------
// Event wiring (delegated, so re-renders never lose handlers)
// ---------------------------------------------------------------------
export function bindHub() {
    bindDisplay();
    document.addEventListener('click', (e) => {
        const mc = e.target.closest('[data-medal-club]');
        if (mc) { const k = mc.dataset.medalClub; medalOpen = medalOpen === k ? null : k; renderMedalTable(); document.querySelector(`[data-medal-club="${CSS.escape(k)}"]`)?.focus({ preventScroll: true }); return; }
        if (e.target.closest('[data-medal-all]')) { medalAll = !medalAll; renderMedalTable(); return; }
        const open = e.target.closest('[data-open-comp]');
        if (open && !e.target.closest('[data-hub-action]')) { ctx.openComp(open.dataset.openComp); return; }
        const t = e.target.closest('[data-jur-tab]');
        if (t) { jur.tab = t.dataset.jurTab; renderJurisdiction(); return; }
        const a = e.target.closest('[data-hub-action]');
        if (!a) return;
        const act = a.dataset.hubAction;
        if (act === 'home') ctx.goHome();
        else if (act === 'new-comp') ctx.actions.newComp();
        else if (act === 'new-scorebook') ctx.actions.newScorebook();
        else if (act === 'record') ctx.actions.openRecord();
        else if (act === 'jurisdiction') openJurisdiction('players');
        else if (act === 'jurisdiction-comps') openJurisdiction('competitions');
        else if (act === 'enter-team') ctx.actions.enterTeam(a.dataset.id);
        else if (act === 'jur-csv') exportJurisdictionCsv();
        else if (act.startsWith('admin:')) document.getElementById(act.slice(6))?.click();
        else if (act.startsWith('lobby-dash:')) ctx.actions.lobbyDash(act.slice(11));
    });
    document.addEventListener('change', (e) => {
        if (e.target.id === 'om-podium-select') { podiumCompId = e.target.value; renderPodiums(); }
        if (e.target.id === 'om-medal-year') { medalYear = e.target.value; renderMedalTable(); }
    });
    document.addEventListener('input', (e) => {
        if (e.target.id === 'jur-search') {
            jur.search = e.target.value;
            const pos = e.target.selectionStart;
            renderJurisdiction();
            const box = document.getElementById('jur-search');
            if (box) { box.focus(); box.setSelectionRange(pos, pos); }
        }
    });
}
