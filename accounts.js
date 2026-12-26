// =====================================================================
// OneMallakhamb — Accounts & Medals engine
// ---------------------------------------------------------------------
// Principles
//  1. One source of truth. Medals are never typed in or incremented.
//     They are DERIVED from competition results every time, using the
//     same ranking rules the official results board uses (including
//     admin "Edit Ranks" overrides). The `medals` field on a user doc is
//     only a cache for listings.
//  2. Hard links, never guesses. A competition entry belongs to an
//     account only through an exact key:
//        entry.uid === account uid
//        entry.omId ∈ account omId + linkedOmIds (merged placeholders)
//        entry.email === account email (and not claimed by someone else)
//     Name/team similarity only produces *suggestions* that the player
//     must confirm, and that a team or admin approves unless the
//     evidence is strong (same DOB + approved member of the same team).
//  3. Safe writes. Entries are patched inside a Firestore transaction
//     that re-reads the competition doc, so linking never overwrites
//     live scores with a stale copy.
// =====================================================================

import { change, whole, openRoster } from "./club-roster.js";
import {
    doc, getDoc, setDoc, addDoc, collection, query, where, limit, getDocs,
    serverTimestamp, runTransaction, arrayUnion
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import { clubCaps, compFrom, personName, safeText, userFrom } from "./names.js";

let ctx = null; // { db, appId, getUser, getProfile, getCompetitions, onChange }

export function initAccounts(context) { ctx = context; }

const path = (name) => `/artifacts/${ctx.appId}/public/data/${name}`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------------------------------------------------------------------
// Normalisation
// ---------------------------------------------------------------------
export const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

// "Patil Rohan" and "Rohan Patil" are the same person: compare sorted tokens.
export const nameKey = (s) => norm(s).replace(/[^a-z0-9 ]/g, '').split(' ').filter(Boolean).sort().join(' ');

// Team names in results can carry a squad letter ("SAMTA KRIDA BHAVAN - B"). "SHIVAJI" and "SHIVAJI AKHADA" are two clubs.
export const teamRelated = (a, b) => !!clubKey(a) && clubKey(a) === clubKey(b);

// ---------------------------------------------------------------------
// Identity
// ---------------------------------------------------------------------
export function accountKeys(user, profile) {
    const omIds = new Set();
    if (profile?.omId) omIds.add(profile.omId);
    (profile?.linkedOmIds || []).forEach(id => id && omIds.add(id));
    const claimed = ctx?.getClaimedIds?.() || [];
    return {
        // IDs the player claimed from a club: `pids` are exact, `vouched` is the club's word for name + club.
        pids: new Set(claimed.map(d => d.pid).filter(Boolean)),
        vouched: claimed.filter(d => d.team && !d.sharedName).flatMap(d => [d.team, ...(d.pastTeams || [])].map(t => ({ words: nameKey(d.name).split(' '), club: t, girl: girlish(d.gender) }))),
        uid: user?.uid || null,
        email: (user?.email || profile?.email || '').toLowerCase() || null,
        omIds,
        nameKey: nameKey(profile?.name || `${profile?.fname || ''} ${profile?.lname || ''}`),
        dob: profile?.dob || '',
        team: profile?.team || '',
        teamApproved: profile?.teamStatus === 'approved',
        dismissed: new Set(profile?.dismissedLinks || []),
    };
}

// "SAMTA KRIDA BHAVAN - B" and "Samta Krida Bhavan," are one club.
const clubKey = (team) => {
    let t = String(team || '').toUpperCase().trim();
    for (let i = 0; i < 2; i++) t = t.replace(/\s*(?:[-–]\s*|\()?\b[A-Z]\)?$/, '').trim() || t;
    return t.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
};
const plainTeam = (team) => String(team || '').toUpperCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Is this team in a result the club itself, or one of its squads? The club's own name keeps its last letter: "SHIVAJI B" has no say over "SHIVAJI". */
export const teamOfClub = (team, club) => !!plainTeam(club) && [plainTeam(team), clubKey(team)].includes(plainTeam(club));
const girlish = (g) => /^(g|f|w)/i.test(g || '');
// Same club, same gender, and one name contains the other ("Rohan Patil", "Rohan Suresh Patil").
const vouchedFor = (entry, keys) => {
    if (!keys.vouched?.length || entry.pid || entry.email) return false;
    const w = nameKey(entry.name).split(' ').filter(Boolean);
    return w.length > 1 && keys.vouched.some(v => teamOfClub(entry.team, v.club) && v.girl === girlish(entry.gender)
        && (w.every(x => v.words.includes(x)) || v.words.every(x => w.includes(x))));
};

// How (if at all) an entry belongs to this account.
export function linkReason(entry, keys) {
    if (!entry || !keys?.uid) return null;
    if (Array.isArray(entry.rejectedUids) && entry.rejectedUids.includes(keys.uid)) return null;
    if (entry.pid && keys.pids?.has(entry.pid)) return 'player-id';
    if (entry.uid) return entry.uid === keys.uid ? 'account' : null;
    if (entry.omId && keys.omIds.has(entry.omId)) return 'om-id';
    if (entry.email && keys.email && norm(entry.email) === keys.email) return 'email';
    if (vouchedFor(entry, keys)) return 'club';
    return null;
}

// ---------------------------------------------------------------------
// Results engine — mirrors displayFancyResults() in app.js
// ---------------------------------------------------------------------
const LONG = { P: 'Pole', R: 'Rope', H: 'Hanging' };

const appScore = (a, phase, code) => {
    const s = a?.scores?.[phase];
    if (!s) return 0;
    const l = LONG[code];
    const v = s[code]?.averageScore ?? s[code] ?? s[l]?.averageScore ?? s[l]
        ?? s[l.toLowerCase()]?.averageScore ?? s[l.toLowerCase()];
    return Number(v) || 0;
};

function hangingEligible(a, settings) {
    const groups = settings?.groups;
    if (groups && groups.length) {
        const ag = (a.agegroup || '').toLowerCase();
        const g = (a.gender || '').toLowerCase();
        const cfg = groups.find(x => {
            let key = x.prefix === 'OPEN' ? 'OPEN' : `${x.prefix}-${x.limit}`;
            if (x.custom) key += ` ${x.custom}`;
            const gg = (x.gender || '').toLowerCase();
            const gm = gg === g || (gg === 'boys' && /^[mb]/.test(g)) || (gg === 'girls' && /^[fg]/.test(g));
            return key.toLowerCase() === ag && gm;
        });
        if (cfg) return !!cfg.h;
    }
    const isMale = /^[mb]/.test((a.gender || '').toLowerCase());
    return isMale && ['A-18', 'U-18', 'U-17', 'U-19'].includes((a.agegroup || '').toUpperCase());
}

export const phaseTotal = (a, phase, settings) =>
    appScore(a, phase, 'P') + appScore(a, phase, 'R') + (hangingEligible(a, settings) ? appScore(a, phase, 'H') : 0);

// Tie-break rule = the tieBreakerScore saved with each score by calculateScores() in app.js:
// 3 judges = J1 (the Superior); 4 or 5 judges = the Base Score, (Superior + average) / 2, less penalties.
// 5-judge scores saved by versions before 20261226a keep the value they were saved with.
export const appTieBreak = (a, phase, code) => {
    const s = a?.scores?.[phase];
    if (!s) return 0;
    const l = LONG[code];
    return Number(s[code]?.tieBreakerScore ?? s[l]?.tieBreakerScore ?? s[l.toLowerCase()]?.tieBreakerScore) || 0;
};
// Summed over the same apparatus that count towards the total.
export const phaseTieBreak = (a, phase, settings) =>
    appTieBreak(a, phase, 'P') + appTieBreak(a, phase, 'R') + (hangingEligible(a, settings) ? appTieBreak(a, phase, 'H') : 0);

const milli = (x) => Math.round((Number(x) || 0) * 1000);

/**
 * THE ranking function. Every results view (results page, home podium,
 * big screen, player records, team championships) ranks through this.
 * Sort by score, then tie-break; rows equal on both share the place (1, 1, 3).
 * manualRanks (admin "Edit Ranks") fix a row's place; the other rows are re-ranked
 * around them so a manual rank never silently duplicates an automatic one.
 * @returns Array<{a, score, tie, rank}> best-first, unscored rows dropped.
 */
export function rankRows(list, scoreFn, tieFn = null, manualRanks = null) {
    const rows = list
        .map(a => ({ a, score: scoreFn(a), tie: tieFn ? tieFn(a) : 0 }))
        .filter(x => x.score > 0)
        .sort((x, y) => (milli(y.score) - milli(x.score)) || (milli(y.tie) - milli(x.tie)));
    const manualOf = (r) => { const m = Number(manualRanks?.[r.a?.id]); return m > 0 ? m : 0; };
    const fixed = rows.map(manualOf).filter(Boolean);
    let placed = 0, prev = null;
    rows.forEach(r => {
        if (manualOf(r)) { r.rank = manualOf(r); return; }
        if (prev && milli(prev.score) === milli(r.score) && milli(prev.tie) === milli(r.tie)) {
            r.rank = prev.rank;
        } else {
            let c = placed + 1;
            for (;;) { const need = placed + fixed.filter(m => m <= c).length + 1; if (need > c) c = need; else break; }
            r.rank = c;
        }
        placed++; prev = r;
    });
    return rows.sort((x, y) => x.rank - y.rank || (milli(y.score) - milli(x.score)) || (milli(y.tie) - milli(x.tie)));
}

function rankList(list, scoreFn, manualRanks, tieFn = null) {
    return rankRows(list, scoreFn, tieFn, manualRanks);
}

const titleCase = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : 'Unknown';

// ---------------------------------------------------------------------
// Scorebook competitions (admin enters one final score per apparatus)
// ---------------------------------------------------------------------
export const APPS = [['P', 'Pole'], ['R', 'Rope'], ['H', 'Hanging']];
export const ageLabel = (g) => (g.prefix === 'OPEN' ? 'OPEN' : `${g.prefix}-${g.limit}`) + (g.custom ? ` ${g.custom}` : '');
export const groupKeyOf = (g) => `${ageLabel(g)} / ${g.gender}`;
/** Category name for the screen: "OPEN Open / Men / Pole" reads "OPEN / Men / Pole". Saved names and keys never change. */
export const groupTitle = (key) => String(key ?? '').replace(/^(OPEN|[UA]-\d+)\s+\1(?=\s|$)/i, '$1');
const close = (x, y) => Math.abs(x - y) < 1e-9;

/** Ranks with shared places for equal scores: 1, 1, 3 … */
export function rankShared(list, scoreFn) {
    return rankRows(list, scoreFn);
}

/** How many scores of a team count. Scorebooks made before `teamCount` kept that number in `teamSize`. */
export const teamCountOf = (s) => Math.max(1, Number(s?.teamCount) || (s?.mode === 'scorebook' && Number(s.teamSize)) || 5);
/** The most players a scorebook team may have in one age group. 0: no limit. */
export const teamLimitOf = (s) => (Number(s?.teamCount) && Number(s.teamSize)) || 0;
/**
 * Team championship of one category: the best scores of each team in Competition 1, then their tie-breaks.
 * The results page, the PDF and the history all use this. Rows: { a: { team, count, sum, tie }, rank, score }.
 */
export function teamStandings(members, settings) {
    const count = teamCountOf(settings), teams = new Map();
    members.forEach(a => { const n = phaseTotal(a, 'comp1', settings), tie = phaseTieBreak(a, 'comp1', settings), t = a.team || ''; if (n > 0) teams.set(t, [...(teams.get(t) || []), { n, tie }]); });
    return rankRows([...teams].map(([team, l]) => {
        const top = l.sort((x, y) => (milli(y.n) - milli(x.n)) || (milli(y.tie) - milli(x.tie))).slice(0, count);
        return { id: team, team, count: top.length, sum: top.reduce((t, x) => t + x.n, 0), tie: top.reduce((t, x) => t + x.tie, 0) };
    }), t => t.sum, t => t.tie);
}
/**
 * An invitational has one entry for each apparatus. In a championship a player is one place in the team:
 * their pole, rope and hanging scores are added up first. Two players with the same name stay two.
 */
function onePerPlayer(list) {
    const people = [];
    list.forEach(x => {
        const same = people.find(p => p.team === x.team && !p.apps.has(x.app) && (p.pid && x.pid ? p.pid === x.pid : p.name === x.name));
        if (same) { same.score += x.score; same.apps.add(x.app); same.pid ||= x.pid; } else people.push({ ...x, apps: new Set([x.app]) });
    });
    return people;
}
/** Whether a club may still change an entry it has sent. The organiser chooses: 'always', 'never' or, by default, until the cutoff date. */
export const entryChangesOpen = (config, at = new Date()) => config?.entryChanges === 'always'
    || (config?.entryChanges !== 'never' && !(config?.editCutoffDate && at.toLocaleDateString('en-CA') > config.editCutoffDate));
/** "SHIVNERI B" and "SHIVNERI" are two teams of one club. */
const parentClub = (team) => (/^(.*?)(?:\s+(?:[-–]\s*)?[A-Z])?$/.exec(team || '')?.[1] || team || '').trim();

/** Single source of truth for scorebook rankings — used by the results screen AND the medal tally. */
export function scorebookStandings(comp) {
    const s = comp.competitionSettings || {};
    const st = comp.competitionState || {};
    const rankBy = s.rankBy || 'overall';
    const athletes = comp.allAthletes || [];
    return (s.groups || []).map(g => {
        const key = groupKeyOf(g);
        const apps = APPS.filter(([c]) => g[c.toLowerCase()]);
        const members = athletes.filter(a => `${a.agegroup} / ${a.gender}` === key);
        const final = !!(st[key]?.locked || comp.isArchived);
        const total = (a) => apps.reduce((t, [c]) => t + appScore(a, 'comp1', c), 0);
        const overall = rankShared(members, total);
        const byApp = apps.map(([code, title]) => ({ code, title, rows: rankShared(members, a => appScore(a, 'comp1', code)) }));
        const size = teamCountOf(s), map = Object.create(null);
        overall.forEach(r => (map[r.a.team] ||= []).push(r.score));
        const squads = rankShared(Object.entries(map).map(([team, arr]) => ({ id: team, team, counted: Math.min(arr.length, size), sum: arr.sort((x, y) => y - x).slice(0, size).reduce((t, v) => t + v, 0) })), t => t.sum);
        return { group: g, key, apps, members, final, rankBy, overall, byApp, squads, teams: s.teamChampionship === false ? [] : squads, total };
    });
}

/**
 * The organiser's championships: [{ name, all: true } | { name, groups: [key, …] }].
 * Before these there was one tick box. It counted the best scores of an age group, boys and girls together,
 * and competitions that still use it keep that result (`old`).
 */
export function championshipsOf(s) {
    if (Array.isArray(s?.championships)) return s.championships.filter(c => c.all || c.groups?.length);
    return s?.overallChampionship && s.mode !== 'scorebook' ? [{ name: 'Overall championship', all: true, old: true }] : [];
}

/** Each club's best team in every age group that counts, added up. The results page and the PDF both use this. */
export function championshipStandings(comp) {
    const s = comp.competitionSettings || {}, wanted = championshipsOf(s);
    if (!wanted.length) return [];
    const book = s.mode === 'scorebook', count = teamCountOf(s), st = comp.competitionState || {}, athletes = comp.allAthletes || [];
    const order = (s.groups || []).map(groupKeyOf), bestTeams = (list) => { // [{ team, score }] → club → its best team
        const teams = new Map(), best = new Map();
        list.forEach(({ team, score }) => { if (!teams.has(team)) teams.set(team, []); teams.get(team).push(score); });
        teams.forEach((scores, team) => { const c = parentClub(team), sum = scores.sort((x, y) => y - x).slice(0, count).reduce((t, v) => t + v, 0); best.set(c, Math.max(best.get(c) || 0, sum)); });
        return best;
    };
    const parts = new Map(); // age group → { best, final }
    if (book) scorebookStandings(comp).filter(g => g.members.length).forEach(g => parts.set(g.key, { best: bestTeams(g.overall.map(r => ({ team: r.a.team, score: r.score }))), final: g.final }));
    else {
        const scores = new Map();
        athletes.forEach(a => { const k = `${a.agegroup} / ${a.gender}`, score = phaseTotal(a, 'comp1', s); if (!scores.has(k)) scores.set(k, []); if (score > 0) scores.get(k).push({ team: a.team || '', score, name: nameKey(a.name), pid: a.pid || '', app: titleCase(a.apparatus) }); });
        // An invitational has one state for each apparatus of the group.
        scores.forEach((list, k) => { const own = Object.keys(st).filter(x => x === k || ['Pole', 'Rope', 'Hanging'].some(p => x === `${k} / ${p}`)); parts.set(k, { best: bestTeams(s.type === 'invitational' ? onePerPlayer(list) : list), list, final: !!comp.isArchived || (own.length > 0 && own.every(x => st[x]?.phase && st[x].phase !== 'comp1_scoring')) }); });
    }
    const known = [...new Set([...order, ...parts.keys()])];
    return wanted.map(c => {
        const keys = c.all ? known : known.filter(k => c.groups.includes(k)), used = keys.filter(k => parts.has(k)), clubs = new Map();
        let lists = used.map(k => parts.get(k).best);
        if (c.old) lists = [...new Set(used.map(k => k.split(' / ')[0]))].map(age => bestTeams(used.filter(k => k.split(' / ')[0] === age).flatMap(k => parts.get(k).list)));
        lists.forEach(best => best.forEach((sum, club) => { const x = clubs.get(club) || { id: club, club, groups: 0, sum: 0 }; x.groups++; x.sum += sum; clubs.set(club, x); }));
        return { name: c.name, all: !!c.all, groups: keys, old: !!c.old, rows: rankShared([...clubs.values()], x => x.sum), final: used.length > 0 && used.every(k => parts.get(k).final) };
    });
}

function scorebookResults(comp) {
    const out = new Map();
    const push = (rows, event, group, final) => rows.forEach(({ a, rank, score }) => {
        if (!out.has(a.id)) out.set(a.id, []);
        out.get(a.id).push({ event, group, rank, score, final });
    });
    scorebookStandings(comp).forEach(sg => {
        const showOverall = sg.rankBy !== 'apparatus' || sg.apps.length === 1;
        const showApps = sg.rankBy !== 'overall' && !(sg.apps.length === 1 && showOverall);
        if (showOverall) push(sg.overall, sg.apps.length === 1 ? sg.apps[0][1] : 'Individual Overall', sg.key, sg.final);
        if (showApps) sg.byApp.forEach(b => push(b.rows, b.title, sg.key, sg.final));
    });
    return out;
}

/** In the Best Player final: chosen as a finalist, or marked for it when the entry was made. */
export const inBestPlayer = (a, state) => {
    const best = state?.[`Best Player - ${a.gender}`];
    return !!best && (String(a['best-championship'] || '').toLowerCase() === 'yes' || (best.qualifiers?.comp2_all_round || []).some(id => String(id) === String(a.id)));
};

/**
 * Every placement in a competition.
 * @returns Map<athleteId, Array<{event, group, rank, score, final}>>
 */
export function competitionResults(comp) {
    if (comp.competitionSettings?.mode === 'scorebook') return scorebookResults(comp);
    const out = new Map();
    const settings = comp.competitionSettings || {};
    const state = comp.competitionState || {};
    const athletes = comp.allAthletes || [];
    const isInv = settings.type === 'invitational';
    const archived = !!comp.isArchived;

    const push = (rows, event, group, final) => rows.forEach(({ a, rank, score }) => {
        if (!out.has(a.id)) out.set(a.id, []);
        out.get(a.id).push({ event, group, rank, score, final: final || archived });
    });

    const groups = {};
    athletes.forEach(a => {
        const keys = [];
        if (isInv) {
            keys.push(`${a.agegroup} / ${a.gender} / ${titleCase(a.apparatus)}`);
            if (inBestPlayer(a, state)) {
                keys.push(`Best Player - ${a.gender}`);
            }
        } else {
            keys.push(`${a.agegroup} / ${a.gender}`);
        }
        keys.forEach(k => (groups[k] = groups[k] || []).push(a));
    });

    Object.entries(groups).forEach(([gk, members]) => {
        const st = state[gk];
        if (!st) return;

        if (isInv) {
            if (gk.startsWith('Best Player')) {
                push(rankList(members, a => phaseTotal(a, 'comp2', settings), st.manualRanks, a => phaseTieBreak(a, 'comp2', settings)), 'Best Player', gk, !!st.comp2_locked);
            } else {
                const app = gk.split(' / ')[2] || 'Individual';
                const c3 = state[`${gk} (Comp 3)`], q = st.qualifiers?.[`comp3_${app.toLowerCase()}`] || [], code = app.charAt(0);
                // With a Comp 3 final, Comp 1 is the qualifying round and the final decides the places.
                if (c3) push(rankList(members.filter(a => q.includes(a.id)), a => appScore(a, 'comp3', code), null, a => appTieBreak(a, 'comp3', code)), `${app} Final`, gk, !!c3.comp3_locked);
                else push(rankList(members, a => phaseTotal(a, 'comp1', settings), st.manualRanks, a => phaseTieBreak(a, 'comp1', settings)), app, gk, st.phase !== 'comp1_scoring' && !settings.runComp3);
            }
            return;
        }

        // Federation / school / university
        const c2 = state[`${gk} (Comp 2)`];
        if (settings.runComp2) {
            // Comp 1 is the team round; individual medals come from Comp 2.
            if (c2 || st.comp2_declared) {
                const q = st.qualifiers?.comp2_all_round;
                const pool = q ? members.filter(a => q.includes(a.id)) : members;
                push(rankList(pool, a => phaseTotal(a, 'comp2', settings), st.comp2_declared ? st.manualRanks : null, a => phaseTieBreak(a, 'comp2', settings)),
                    'All-Round', gk, !!(c2?.comp2_locked || st.comp2_locked));
            }
        } else {
            push(rankList(members, a => phaseTotal(a, 'comp1', settings), st.manualRanks, a => phaseTieBreak(a, 'comp1', settings)), 'Individual', gk, st.phase !== 'comp1_scoring');
        }

        const c3 = state[`${gk} (Comp 3)`];
        if (c3) {
            [['Pole', 'P', 'comp3_pole'], ['Rope', 'R', 'comp3_rope'], ['Hanging', 'H', 'comp3_hanging']].forEach(([title, code, qk]) => {
                const q = st.qualifiers?.[qk] || [];
                const pool = members.filter(a => q.includes(a.id));
                push(rankList(pool, a => appScore(a, 'comp3', code), null, a => appTieBreak(a, 'comp3', code)), `${title} Final`, gk, !!c3.comp3_locked);
            });
        }
    });

    return out;
}

/**
 * Results grouped by category/event — the shape public displays need.
 * @returns Array<{ group, event, final, rows: Array<{a, rank, score}> }>, rows best-first.
 */
export function groupStandings(comp) {
    const byAthlete = competitionResults(comp);
    const athletes = new Map((comp.allAthletes || []).map(a => [a.id, a]));
    const buckets = new Map();
    byAthlete.forEach((list, id) => {
        const a = athletes.get(id);
        if (!a) return;
        list.forEach(r => {
            const k = `${r.group}||${r.event}`;
            if (!buckets.has(k)) buckets.set(k, { group: r.group, event: r.event, final: true, rows: [] });
            const b = buckets.get(k);
            b.rows.push({ a, rank: r.rank, score: r.score });
            if (!r.final) b.final = false;
        });
    });
    const out = [...buckets.values()];
    out.forEach(b => b.rows.sort((x, y) => x.rank - y.rank || y.score - x.score));
    return out.sort((x, y) => String(x.group).localeCompare(String(y.group), undefined, { numeric: true }) || String(x.event).localeCompare(String(y.event)));
}

export const medalOf = (rank) => rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : null;

// Cache results per competition snapshot to keep the profile fast.
const resultsCache = new WeakMap();
const resultsFor = (comp) => {
    if (!resultsCache.has(comp)) resultsCache.set(comp, competitionResults(comp));
    return resultsCache.get(comp);
};

// Any organiser writes their own competition: one that is broken is left out, the rest still show.
export const safely = (comp, fn) => { try { fn(); } catch (e) { console.warn('Competition skipped:', comp?.id, e.message); } };

/**
 * Full competitive record for an account.
 */
export function playerRecord(competitions, keys) {
    const entries = [];
    const tally = { gold: 0, silver: 0, bronze: 0 };
    const provisional = { gold: 0, silver: 0, bronze: 0 };

    (competitions || []).forEach(comp => safely(comp, () => {
        const mine = (comp.allAthletes || []).map(a => ({ a, how: linkReason(a, keys) })).filter(x => x.how && !keys.dismissed?.has(`${comp.id}:${x.a.id}`));
        // Matched by name and club only: when two different people could be meant, take neither.
        const slot = (a) => [a.agegroup, a.gender, a.apparatus].join('|').toLowerCase();
        const doubt = (x) => x.how === 'club' && mine.some(y => y !== x && (slot(y.a) === slot(x.a) || (y.how === 'club' && nameKey(y.a.name) !== nameKey(x.a.name))));
        mine.filter(x => !doubt(x)).forEach(({ a, how }) => {
            const results = resultsFor(comp).get(a.id) || [];
            results.forEach(r => {
                const m = medalOf(r.rank);
                if (m) (r.final ? tally : provisional)[m]++;
            });
            entries.push({ comp, athlete: a, results, how });
        });
    }));

    entries.sort((x, y) => String(y.comp.startDate || '').localeCompare(String(x.comp.startDate || '')));
    return { entries, tally, provisional };
}

/**
 * Unlinked entries that look like this player. Shown as "Is this you?".
 */
export function findSuggestions(competitions, keys) {
    if (!keys.nameKey) return [];
    const out = [];
    (competitions || []).forEach(comp => safely(comp, () => {
        (comp.allAthletes || []).forEach(a => {
            if (a.uid || linkReason(a, keys)) return;
            if (a.email && norm(a.email) !== keys.email) return; // belongs to another email
            if ((a.rejectedUids || []).includes(keys.uid)) return;
            if (keys.dismissed.has(`${comp.id}:${a.id}`)) return;
            if (nameKey(a.name) !== keys.nameKey) return;
            if (a.dob && keys.dob && a.dob !== keys.dob) return; // hard conflict
            const dobMatch = !!(a.dob && keys.dob && a.dob === keys.dob);
            const teamMatch = teamRelated(a.team, keys.team);
            if (!dobMatch && !teamMatch) return;
            out.push({ comp, athlete: a, dobMatch, teamMatch, strong: dobMatch && teamMatch && keys.teamApproved });
        });
    }));
    return out;
}

// ---------------------------------------------------------------------
// Safe entry patching
// ---------------------------------------------------------------------
/** Patch athlete entries of one competition atomically. mutate(entry, competition) → true if changed. */
export async function patchEntries(compId, mutate) {
    const ref = doc(ctx.db, path('competitions'), compId);
    try {
        return await runTransaction(ctx.db, async (tx) => {
            const snap = await tx.get(ref);
            if (!snap.exists()) throw new Error('Competition not found');
            const stored = snap.data(), list = Array.isArray(stored.allAthletes) ? stored.allAthletes : [];
            let changed = 0;
            list.forEach(a => { if (a && mutate(a, stored)) changed++; });
            if (changed) tx.update(ref, { allAthletes: list });
            return changed;
        });
    } catch (e) {
        // Only the organiser, admin or a scorer may change a competition (Firestore rules).
        if (e?.code === 'permission-denied') {
            const err = new Error('Only the organiser or the admin can change results in this competition. The request stays open for them.');
            err.code = 'permission-denied';
            throw err;
        }
        throw e;
    }
}

// Competition files are public: the account id alone links the result. No email, no date of birth, and
// no OM-ID, which works like a key.
const stampEntry = (a, uid) => {
    a.uid = uid;
    a.hasAccount = true;
    ['email', 'dob', 'omId', 'legacyOmId'].forEach(k => delete a[k]);
    a.linkedAt = Date.now();
};

/**
 * One audit entry: who (uid + email), when, what. `extra` adds the competition, category,
 * athlete and old → new values. Returns false if it could not be written.
 */
export async function audit(action, details, extra = {}) {
    const user = ctx.getUser();
    if (!user) return false;
    try {
        await addDoc(collection(ctx.db, path('audit_logs')), {
            ...extra, action, details: String(details || '').slice(0, 2000), timestamp: Date.now(),
            userId: user.uid, performedBy: user.email || ''
        });
        return true;
    } catch (e) { console.warn('audit log failed', e); return false; }
}

/**
 * Turn soft links (email / OM-ID) into hard uid links for the signed-in
 * player, so the record survives email changes. Runs quietly.
 */
export async function hardenLinks(record) {
    const user = ctx.getUser(); const profile = ctx.getProfile();
    if (!user || !profile) return;
    const byComp = {};
    record.entries.filter(e => !['account', 'player-id', 'club'].includes(e.how)).forEach(e => (byComp[e.comp.id] = byComp[e.comp.id] || []).push(e.athlete.id));
    for (const [compId, ids] of Object.entries(byComp)) {
        try {
            await patchEntries(compId, a => {
                if (!ids.includes(a.id) || (a.uid && a.uid !== user.uid)) return false;
                if (a.uid === user.uid) return false;
                stampEntry(a, user.uid);
                return true;
            });
        } catch (e) { console.warn('hardenLinks', compId, e.message); }
    }
}

/** Keep a cached tally on the user doc (for listings / leaderboards). */
export async function cacheTally(record) {
    const user = ctx.getUser(); const profile = ctx.getProfile();
    if (!user || !profile) return;
    const t = record.tally, c = profile.medals || {};
    if (c.gold === t.gold && c.silver === t.silver && c.bronze === t.bronze && c.events === record.entries.length) return;
    try {
        await setDoc(doc(ctx.db, path('users'), user.uid), {
            medals: { ...t, events: record.entries.length }, medalsUpdatedAt: Date.now()
        }, { merge: true });
        profile.medals = { ...t, events: record.entries.length };
    } catch (e) { console.warn('cacheTally', e.message); }
}

// ---------------------------------------------------------------------
// Claiming
// ---------------------------------------------------------------------
function findEntry(compId, athleteId) {
    const comp = (ctx.getCompetitions() || []).find(c => c.id === compId);
    const athlete = comp?.allAthletes?.find(a => String(a.id) === String(athleteId));
    return { comp, athlete };
}

export async function claimEntry(compId, athleteId) {
    const user = ctx.getUser(); const profile = ctx.getProfile();
    if (!user || !profile) throw new Error('Sign in first.');
    const { comp, athlete } = findEntry(compId, athleteId);
    if (!athlete) throw new Error('Entry not found.');

    const sug = findSuggestions([comp], accountKeys(user, profile)).find(s => String(s.athlete.id) === String(athleteId));
    if (!sug) throw new Error('This entry cannot be claimed by your account.');

    if (sug.strong) {
        // Same DOB + approved member of the same team: link instantly (when the rules allow this account
        // to write the competition; otherwise it becomes a request below).
        let n = -1;
        try {
            n = await patchEntries(compId, a => {
                if (String(a.id) !== String(athleteId) || a.uid) return false;
                stampEntry(a, user.uid);
                return true;
            });
        } catch (e) { if (e.code !== 'permission-denied') throw e; }
        if (n === 0) throw new Error('Someone already linked this entry.');
        if (n > 0) {
            await audit('ENTRY_LINKED_AUTO', `${profile.name} linked to "${athlete.name}" in ${comp.name}`, { competitionId: compId });
            return 'linked';
        }
    }

    // Otherwise ask the team (or admin) to confirm.
    const existing = await getDocs(query(collection(ctx.db, path('link_requests')),
        where('requesterUid', '==', user.uid), where('compId', '==', compId)));
    if (existing.docs.some(d => String(d.data().athleteId) === String(athleteId) && d.data().status === 'pending')) return 'pending';

    await addDoc(collection(ctx.db, path('link_requests')), {
        compId, compName: comp.name || '', athleteId: athlete.id, athleteName: athlete.name || '',
        team: athlete.team || '', teamKey: norm(athlete.team), agegroup: athlete.agegroup || '',
        // Everyone signed in can read this: no email, no date of birth, and no OM-ID (it works like a key).
        requesterUid: user.uid, requesterName: profile.name || '',
        requesterTeam: profile.team || '', status: 'pending', createdAt: serverTimestamp()
    });
    return 'requested';
}

export async function dismissSuggestion(compId, athleteId) {
    const user = ctx.getUser(); const profile = ctx.getProfile();
    if (!user) return;
    const key = `${compId}:${athleteId}`;
    await setDoc(doc(ctx.db, path('users'), user.uid), { dismissedLinks: arrayUnion(key) }, { merge: true });
    profile.dismissedLinks = [...(profile.dismissedLinks || []), key];
}

/** Player says "this isn't me" on an entry that was linked by email/OM-ID. */
export async function disownEntry(compId, athleteId) {
    const user = ctx.getUser();
    // Remembered on the player's own profile first: only an organiser may change the competition itself.
    await dismissSuggestion(compId, athleteId);
    try { await patchEntries(compId, a => {
        if (String(a.id) !== String(athleteId)) return false;
        if (a.uid && a.uid !== user.uid) return false;
        delete a.uid; delete a.linkedAt;
        if (a.email && norm(a.email) === norm(user.email)) delete a.email;
        a.rejectedUids = [...new Set([...(a.rejectedUids || []), user.uid])];
        return true;
    }); } catch (e) { if (e.code !== 'permission-denied') throw e; }
    await audit('ENTRY_UNLINKED', `${user.email} disowned entry ${athleteId}`, { competitionId: compId });
}

// ---------------------------------------------------------------------
// One-step claiming of placeholder profiles (players added before they registered)
// ---------------------------------------------------------------------
const placeholderLive = (d) => d.isPlaceholder === true && !d.mergedInto && d.role !== 'team';

/** Placeholder profiles that are almost certainly this player: same date of birth AND same name. */
export async function findMyPlaceholders() {
    const profile = ctx.getProfile(); const user = ctx.getUser();
    if (!profile?.dob || !user) return [];
    const snap = await getDocs(query(collection(ctx.db, path('users')), where('dob', '==', profile.dob)));
    const me = nameKey(profile.name || `${profile.fname || ''} ${profile.lname || ''}`);
    return snap.docs.map(userFrom)
        .filter(d => d.uid !== user.uid && placeholderLive(d) && nameKey(d.name) === me);
}

export async function claimPlaceholder(placeholderUid) {
    const found = await findMyPlaceholders();
    if (!found.some(p => p.uid === placeholderUid)) throw new Error('This profile can no longer be claimed automatically.');
    await mergePlaceholder(placeholderUid, ctx.getUser().uid);
}

export async function loadLinkRequests({ teamName = null, mine = false } = {}) {
    // Only what this person may decide or has asked: the club's name and its squads, as in the rules.
    const only = mine ? [where('requesterUid', '==', ctx.getUser()?.uid || '')]
        : teamName ? [where('teamKey', 'in', [norm(teamName), ...[...'abcdefghijklmnopqrstuvwxyz'].map(x => `${norm(teamName)} ${x}`)])] : [];
    const snap = await getDocs(query(collection(ctx.db, path('link_requests')), where('status', '==', 'pending'), ...only, limit(300)));
    const text = (v) => (typeof v === 'string' ? safeText(v) : '');
    let reqs = snap.docs.map(d => { const r = d.data(); return {
        id: d.id, compId: text(r.compId), athleteId: r.athleteId, status: 'pending', createdAt: r.createdAt, requesterUid: text(r.requesterUid),
        requesterName: personName(text(r.requesterName)), requesterTeam: clubCaps(text(r.requesterTeam)), athleteName: personName(text(r.athleteName)),
        team: clubCaps(text(r.team)), agegroup: text(r.agegroup), compName: text(r.compName), ...(r.kind && { kind: 'placeholder' })
    }; });
    if (teamName) reqs = reqs.filter(r => teamOfClub(r.team, teamName));
    // The name on a request was typed by whoever sent it. The admin also sees whose account it is.
    if (!teamName && !mine && ctx.isAdmin?.()) await Promise.all([...new Set(reqs.map(r => r.requesterUid))].filter(Boolean).slice(0, 100).map(async uid => {
        const u = await getDoc(doc(ctx.db, path('users'), uid)).then(s => (s.exists() ? userFrom(s) : null), () => null);
        reqs.filter(r => r.requesterUid === uid).forEach(r => { r.account = u ? `${u.name || 'No name'}, ${u.email || 'no email'}${u.dob ? `, born ${u.dob}` : ''}` : 'no profile'; });
    }));
    return reqs.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function decideLinkRequest(reqId, approve) {
    const ref = doc(ctx.db, path('link_requests'), reqId);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Request not found');
    const r = snap.data();
    if (r.status !== 'pending') throw new Error('This request was already decided.');
    if (approve && r.kind) throw new Error('This is an old kind of request. Reject it, and use “Merge a profile” in Roles and directory.');
    if (approve) {
        const asker = ctx.isAdmin?.() ? await getDoc(doc(ctx.db, path('users'), r.requesterUid)).then(s => norm(s.data()?.email), () => '') : '';
        const n = await patchEntries(r.compId, (a, comp) => {
            if (String(a.id) !== String(r.athleteId)) return false;
            if (a.uid && a.uid !== r.requesterUid) throw new Error('Entry is already linked to a different account.');
            if ((a.rejectedUids || []).includes(r.requesterUid)) throw new Error('This player said before that this result is not theirs. Reject the request.');
            if (a.email && norm(a.email) !== asker) throw new Error(ctx.isAdmin?.() ? 'This result carries another person’s email address. Correct that in the competition first.' : 'This result carries an email address, so only the admin can approve this request.');
            // The words on the request were written by the person who asks: they must be the entry's own.
            const same = [[a.name, r.athleteName], [a.team, r.team], [comp.name, r.compName]].every(([x, y]) => norm(safeText(x)) === norm(safeText(y)));
            if (!same) throw new Error('This request does not describe the result it asks for. Reject it.');
            stampEntry(a, r.requesterUid);
            return true;
        });
        if (!n) throw new Error('Entry no longer exists.');
    }
    await setDoc(ref, { status: approve ? 'approved' : 'rejected', decidedBy: ctx.getUser()?.email || '', decidedAt: serverTimestamp(), ...(ctx.getClubUid?.() && { clubUid: ctx.getClubUid() }) }, { merge: true });
    await audit(approve ? 'LINK_APPROVED' : 'LINK_REJECTED',
        `${r.requesterName} ⇄ "${r.athleteName}" (${r.compName})`, { competitionId: String(r.compId || '') });
}

// ---------------------------------------------------------------------
// Roster-driven linking (team approves a player with an email)
// ---------------------------------------------------------------------
/**
 * Link entries for a player that a team has vouched for. Exact name tokens
 * within that team only; never overwrites another person's link.
 */
export async function linkFromRoster({ email, name, teamName }) {
    email = (email || '').toLowerCase();
    if (!email || !name || !teamName) return 0;
    // Player profiles are private: a team can't look one up. Nothing is linked then, because an email
    // must not go into a public competition file. The player confirms it under "Is this you?" instead.
    const me = ctx.getUser();
    let account = me && (me.email || '').toLowerCase() === email ? { uid: me.uid, omId: ctx.getProfile()?.omId } : null;
    // Only the admin may look a player up by email (profiles are private).
    if (!account && ctx.isAdmin?.()) try {
        const usersSnap = await getDocs(query(collection(ctx.db, path('users')), where('email', '==', email)));
        // Anyone can type any email into their own profile: when two profiles carry it, link neither.
        if (usersSnap.size === 1) account = userFrom(usersSnap.docs[0]);
    } catch (e) { if (e.code !== 'permission-denied') throw e; }
    if (!account) return 0;
    const nk = nameKey(name);
    let total = 0;
    // Only the admin may list or change every competition; anyone else, just the ones they organise.
    const comps = ctx.isAdmin?.() ? (await getDocs(collection(ctx.db, path('competitions')))).docs.map(compFrom)
        : ctx.getCompetitions().filter(c => c.ownerId === me.uid);
    for (const c of comps) {
        if (c.id === 'global_settings') continue;
        const list = c.allAthletes || [];
        const hit = list.some(a => !a.uid && (!a.email || norm(a.email) === email) && nameKey(a.name) === nk && teamOfClub(a.team, teamName));
        if (!hit) continue;
        try {
            total += await patchEntries(c.id, a => {
                if (a.uid || (a.email && norm(a.email) !== email)) return false;
                if (nameKey(a.name) !== nk || !teamOfClub(a.team, teamName)) return false;
                if ((a.rejectedUids || []).includes(account.uid)) return false;
                stampEntry(a, account.uid);
                return true;
            });
        } catch (e) { console.warn('linkFromRoster', c.id, e.message); }
    }
    return total;
}

// ---------------------------------------------------------------------
// Placeholder merge (admin)
// ---------------------------------------------------------------------
/**
 * Move everything a placeholder owns onto a real account: its OM-ID becomes
 * an alias, and every competition entry pointing at it is re-linked.
 */
export async function mergePlaceholder(placeholderUid, targetUid) {
    const usersPath = path('users');
    const [pSnap, tSnap] = await Promise.all([getDoc(doc(ctx.db, usersPath, placeholderUid)), getDoc(doc(ctx.db, usersPath, targetUid))]);
    if (!pSnap.exists()) throw new Error('Placeholder not found.');
    if (!tSnap.exists()) throw new Error('Target account not found.');
    const p = userFrom(pSnap), t = userFrom(tSnap);
    // Only a stand-in profile the admin made may be merged away, never somebody's account.
    if (placeholderUid === targetUid || !placeholderLive(p) || p.email) throw new Error('That is not an unclaimed profile, so nothing was merged.');
    if (t.mergedInto || placeholderLive(t)) throw new Error('Results can only be moved to a person’s own account.');
    const aliasIds = [p.omId, ...(p.linkedOmIds || [])].filter(Boolean);

    let moved = 0;
    const comps = await getDocs(collection(ctx.db, path('competitions')));
    for (const c of comps.docs) {
        if (c.id === 'global_settings') continue;
        const list = compFrom(c).allAthletes || [];
        if (!list.some(a => a.uid === placeholderUid || (a.omId && aliasIds.includes(a.omId)))) continue;
        moved += await patchEntries(c.id, a => {
            if (a.uid !== placeholderUid && !(a.omId && aliasIds.includes(a.omId))) return false;
            if (a.uid && a.uid !== placeholderUid && a.uid !== targetUid) return false;
            stampEntry(a, targetUid);
            return true;
        });
    }

    const update = {};
    if (aliasIds.length) update.linkedOmIds = arrayUnion(...aliasIds);
    if (p.state && !t.state) update.state = p.state;
    if (p.district && !t.district) update.district = p.district;
    if (p.dob && !t.dob) update.dob = p.dob;
    await setDoc(doc(ctx.db, usersPath, targetUid), update, { merge: true });
    if (openRoster(p).length) {
        const [{ roster }] = await whole([{ uid: placeholderUid, ...p }]);
        await change(targetUid, c => ({ roster: [...c.roster, ...roster] }));
    }
    await setDoc(doc(ctx.db, usersPath, placeholderUid), { mergedInto: targetUid, mergedAt: Date.now(), isPlaceholder: true }, { merge: true });

    await audit('PLACEHOLDER_MERGED', `${p.omId || placeholderUid} → ${t.email} (${moved} entries)`, {
        previousData: { uid: placeholderUid, omId: p.omId || null }, newData: { uid: targetUid, omId: t.omId || null }
    });
    return moved;
}

// ---------------------------------------------------------------------
// Rendering (athletic editorial design system — see style.css)
// ---------------------------------------------------------------------
const fmtDate = (s) => {
    if (!s) return '';
    const d = new Date(s);
    return isNaN(d) ? esc(s) : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

const medalChip = (rank) => {
    const m = medalOf(rank);
    if (!m) return `<span class="om-rank">${rank}</span>`;
    return `<span class="om-medal om-medal--${m}" title="${m}">${rank}</span>`;
};

function appLine(a) {
    const cells = ['P', 'R', 'H'].map(c => {
        const v = appScore(a, 'comp1', c);
        return v ? `<span><em>${LONG[c]}</em>${v.toFixed(3)}</span>` : '';
    }).join('');
    return cells ? `<div class="om-applines">${cells}</div>` : '';
}

export function renderRecordHtml(record, suggestions, { requests = [] } = {}) {
    const { tally, provisional, entries } = record;
    const provTotal = provisional.gold + provisional.silver + provisional.bronze;

    let html = `
    <section class="om-tally">
        <div class="om-tally__item om-tally__item--gold"><span class="om-num">${tally.gold}</span><span class="om-label">Gold</span></div>
        <div class="om-tally__item om-tally__item--silver"><span class="om-num">${tally.silver}</span><span class="om-label">Silver</span></div>
        <div class="om-tally__item om-tally__item--bronze"><span class="om-num">${tally.bronze}</span><span class="om-label">Bronze</span></div>
        <div class="om-tally__item"><span class="om-num">${entries.length}</span><span class="om-label">Entries</span></div>
    </section>
    ${provTotal ? `<p class="om-note"><span class="om-live-dot"></span>${provTotal} more medal${provTotal > 1 ? 's' : ''} pending — counted once the organiser locks the results.</p>` : ''}`;

    html += `
    <section class="om-panel">
        <header class="om-panel__head"><h4>Add a player ID</h4></header>
        <p class="om-panel__sub">Got a player ID from your club or coach? Type it here. If your name and date of birth match, your past results show on your account straight away.</p>
        <form class="om-claim" data-acc-claim>
            <input name="omid" class="om-input" aria-label="Player ID" placeholder="OM-XX-XXX-0000000000" autocomplete="off" spellcheck="false" required>
            <button class="om-btn om-btn--primary">Add ID</button>
        </form>
        <p class="om-claim__msg" role="status"></p>
        <div id="om-found-placeholders"></div>
    </section>`;

    if (suggestions.length) {
        html += `
        <section class="om-panel om-panel--accent">
            <header class="om-panel__head"><h4>Is this you?</h4><span class="om-count">${suggestions.length}</span></header>
            <p class="om-panel__sub">These results match your name${suggestions.some(s => s.dobMatch) ? ' and date of birth' : ''} but aren't linked to your account yet.</p>
            <ul class="om-list">
                ${suggestions.map(s => {
                    const pending = requests.some(r => r.compId === s.comp.id && String(r.athleteId) === String(s.athlete.id));
                    return `<li class="om-list__row">
                        <div>
                            <strong>${esc(s.athlete.name)}</strong>
                            <span class="om-meta">${esc(s.athlete.team)} · ${esc(groupTitle(s.athlete.agegroup))} · ${esc(s.comp.name)}</span>
                        </div>
                        <div class="om-actions">
                            ${pending ? `<span class="om-tag">Awaiting team</span>` : `
                            <button class="om-btn om-btn--primary om-btn--sm" data-acc="claim" data-comp="${esc(s.comp.id)}" data-ath="${esc(s.athlete.id)}">${s.strong ? 'Link — it\'s me' : 'Request link'}</button>
                            <button class="om-btn om-btn--ghost om-btn--sm" data-acc="dismiss" data-comp="${esc(s.comp.id)}" data-ath="${esc(s.athlete.id)}">Not me</button>`}
                        </div>
                    </li>`;
                }).join('')}
            </ul>
        </section>`;
    }

    if (!entries.length) {
        html += `<div class="om-empty"><h4>No results yet</h4><p>Results appear here automatically the moment you're scored in a competition you're linked to.</p></div>`;
        return html;
    }

    html += `<section class="om-record">${entries.map(e => `
        <article class="om-card">
            <header class="om-card__head">
                <div>
                    <h5>${esc(e.comp.name)}</h5>
                    <span class="om-meta">${fmtDate(e.comp.startDate)} · ${esc(e.athlete.team)} · ${esc(groupTitle(e.athlete.agegroup))} ${esc(e.athlete.gender || '')}</span>
                </div>
                <button class="om-link" data-acc="disown" data-comp="${esc(e.comp.id)}" data-ath="${esc(e.athlete.id)}" title="Remove this result from your account">Not me?</button>
            </header>
            ${e.results.length ? `<table class="om-table"><tbody>
                ${e.results.map(r => `<tr>
                    <td class="om-table__rank">${medalChip(r.rank)}</td>
                    <td>${esc(r.event)}</td>
                    <td class="om-table__score">${r.score.toFixed(3)}</td>
                    <td class="om-table__status">${r.final ? '<span class="om-tag om-tag--final">Final</span>' : '<span class="om-tag om-tag--live"><span class="om-live-dot"></span>Live</span>'}</td>
                </tr>`).join('')}
            </tbody></table>` : `<p class="om-panel__sub">Not scored yet.</p>`}
            ${appLine(e.athlete)}
        </article>`).join('')}</section>`;
    return html;
}

export function renderFoundPlaceholdersHtml(list) {
    if (!list.length) return '';
    return `<ul class="om-list">${list.map(p => `<li class="om-list__row">
        <div><strong>We found your profile: ${esc(p.omId)}</strong><span class="om-meta">${esc(p.name)} · ${esc(p.team || 'No team')} · created by an organiser</span></div>
        <div class="om-actions"><button class="om-btn om-btn--primary om-btn--sm" data-acc="claimFound" data-id="${esc(p.uid)}">That's me — claim</button></div>
    </li>`).join('')}</ul>`;
}

export function renderRequestsHtml(reqs, { title = 'Result link requests' } = {}) {
    if (!reqs.length) return '';
    return `
    <section class="om-panel om-panel--accent">
        <header class="om-panel__head"><h4>${esc(title)}</h4><span class="om-count">${reqs.length}</span></header>
        <p class="om-panel__sub">Players asking to attach a past result to their account. The name was typed by the person who asks. Approve only if you know it's them.</p>
        <ul class="om-list">
            ${reqs.map(r => `<li class="om-list__row">
                <div>
                    <strong>${esc(r.requesterName)}</strong>${r.requesterTeam ? ` <span class="om-meta">${esc(r.requesterTeam)}</span>` : ''}
                    <span class="om-meta">${r.kind ? 'An old kind of request, which can only be rejected.'
                        : `wants “${esc(r.athleteName)}” — ${esc(r.team)} · ${esc(groupTitle(r.agegroup))} · ${esc(r.compName)}`}</span>
                    ${r.account ? `<span class="om-meta">Account: ${esc(r.account)}</span>` : ''}
                </div>
                <div class="om-actions">
                    <button class="om-btn om-btn--primary om-btn--sm" data-acc="approve" data-id="${esc(r.id)}">Approve</button>
                    <button class="om-btn om-btn--ghost om-btn--sm" data-acc="reject" data-id="${esc(r.id)}">Reject</button>
                </div>
            </li>`).join('')}
        </ul>
    </section>`;
}

// ---------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------
const busy = (btn, text) => { if (btn) { btn.disabled = true; btn.dataset.label = btn.textContent; btn.textContent = text; } };
const unbusy = (btn) => { if (btn) { btn.disabled = false; btn.textContent = btn.dataset.label || btn.textContent; } };

const actions = {
    async claim(compId, athleteId, btn) {
        busy(btn, '…');
        try {
            const res = await claimEntry(compId, athleteId);
            if (res !== 'linked' && btn) btn.closest('.om-actions').innerHTML = '<span class="om-tag">Awaiting team</span>';
            ctx.onChange?.();
        } catch (e) { alert(e.message); unbusy(btn); }
    },
    async dismiss(compId, athleteId, btn) {
        busy(btn, '…');
        try { await dismissSuggestion(compId, athleteId); btn?.closest('.om-list__row')?.remove(); }
        catch (e) { alert(e.message); unbusy(btn); }
    },
    async disown(compId, athleteId, btn) {
        if (!window.confirm('Remove this result from your account?')) return;
        busy(btn, '…');
        try { await disownEntry(compId, athleteId); ctx.onChange?.(); }
        catch (e) { alert(e.message); unbusy(btn); }
    },
    async claimOmId(form) {
        const btn = form.querySelector('button'), now = () => document.querySelector('[data-acc-claim]') || form; // the page may be redrawn meanwhile
        const say = (t) => { const m = now().parentElement?.querySelector('.om-claim__msg'); if (m) m.textContent = t; };
        busy(btn, '…'); say('');
        try {
            await ctx.claimId(form.omid.value);
            now().reset();
            window.omToast?.('Player ID added. Your results are on your account.', 'ok');
            ctx.onChange?.();
        } catch (e) { say(e.message); }
        unbusy(btn);
    },
    async claimFound(uid, btn) {
        busy(btn, '…');
        try { await claimPlaceholder(uid); btn.closest('.om-list__row').innerHTML = '<span class="om-tag om-tag--final">Claimed. Results are on your account</span>'; ctx.onChange?.(); }
        catch (e) { alert(e.message); unbusy(btn); }
    },
    async decide(reqId, approve, btn) {
        busy(btn, '…');
        try { await decideLinkRequest(reqId, approve); btn?.closest('.om-list__row')?.remove(); }
        catch (e) { alert(e.message); unbusy(btn); }
    }
};

document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-acc]');
    if (!b) return;
    const { acc, comp, ath, id } = b.dataset;
    if (acc === 'approve' || acc === 'reject') actions.decide(id, acc === 'approve', b);
    else if (acc === 'claimFound') actions.claimFound(id, b);
    else actions[acc]?.(comp, ath, b);
});
document.addEventListener('submit', (e) => { if (e.target.matches?.('[data-acc-claim]')) { e.preventDefault(); actions.claimOmId(e.target); } });
