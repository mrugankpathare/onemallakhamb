// player-stats.js — a player's performance worked out from public results. Pure functions, no page code.
// A score means little on its own: 8.00 can win one competition and come ninth in another. So every score
// is compared with the athletes who did the same apparatus, in the same category, at the same competition.
import { inBestPlayer, rankRows, appTieBreak, groupTitle, safely } from "./accounts.js";

export const CODES = { P: 'Pole', R: 'Rope', H: 'Hanging' };
export const TIME_LIMIT = 90;
const num = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : null);
const mean = (l) => (l.length ? l.reduce((t, v) => t + v, 0) / l.length : null);
export const median = (l) => { if (!l.length) return null; const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** One saved score, whichever way it was stored. Null when there is none. */
export function scoreOf(a, stage, code) {
    const st = a?.scores?.[stage], v = st?.[code] ?? st?.[CODES[code]] ?? st?.[CODES[code].toLowerCase()];
    if (v === undefined || v === null) return null;
    if (typeof v !== 'object') return Number(v) > 0 ? { final: Number(v), time: null, lostTime: null } : null;
    const final = Number(v.averageScore) || 0;
    if (!(final > 0)) return null;
    const time = num(v.time);
    return { final, time: time > 0 ? time : null, lostTime: num(v.timeDeduction) }; // players see the final score, the time and its penalty, never the judges' parts
}

const inv = (comp) => comp.competitionSettings?.type === 'invitational' && comp.competitionSettings?.mode !== 'scorebook';
const title = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '');
const low = (v) => String(v || '').toLowerCase();
const fields = new WeakMap(); // one ranked list per competition, category, stage and apparatus

/** Everyone scored on this apparatus in the same category, best first, with the same places as the results page. */
export function fieldOf(comp, a, stage, code) {
    const best = inv(comp) && stage === 'comp2';
    const key = JSON.stringify([stage, code, a.gender, ...(best ? [] : [a.agegroup, inv(comp) ? low(a.apparatus) : ''])]), kept = fields.get(comp) || fields.set(comp, new Map()).get(comp);
    if (!kept.has(key)) kept.set(key, rankField(comp, a, stage, code, best));
    return kept.get(key);
}
function rankField(comp, a, stage, code, best) {
    const list = (comp.allAthletes || []).filter(x => x.gender === a.gender && (best ? inBestPlayer(x, comp.competitionState)
        : x.agegroup === a.agegroup && (!inv(comp) || low(x.apparatus) === low(a.apparatus))));
    const manual = inv(comp) && !best ? comp.competitionState?.[`${a.agegroup} / ${a.gender} / ${title(a.apparatus)}`]?.manualRanks : null;
    return rankRows(list, x => scoreOf(x, stage, code)?.final || 0, x => appTieBreak(x, stage, code), manual);
}
const shapes = new WeakMap();
const shape = (rows) => shapes.get(rows) || shapes.set(rows, shapeOf(rows)).get(rows);
const shapeOf = (rows) => {
    const s = rows.map(r => r.score).sort((x, y) => y - x);
    return { n: s.length, avg: mean(s), top: s[0], third: s[2] ?? null, low: s[s.length - 1] };
};

/** "Under 14", "U-14" and "OPEN Under 14" are the same age class. */
export function ageClass(agegroup) {
    const t = String(agegroup || '').toLowerCase();
    const u = /(?:under|\bu)[\s-]*(\d+)/.exec(t), o = /(?:above|over|\ba)[\s-]*(\d+)/.exec(t);
    return u ? `U${u[1]}` : o ? `A${o[1]}` : groupTitle(agegroup).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
const isGirl = (g) => /^(g|f|w)/i.test(g || '');

/** Every score in a player's record, newest first, next to its category. */
export function performances(record) {
    const out = [];
    (record?.entries || []).forEach(({ comp, athlete: a }) => safely(comp, () => ['comp1', 'comp2', 'comp3'].forEach(stage => Object.keys(CODES).forEach(code => {
        const s = scoreOf(a, stage, code);
        if (!s) return;
        const rows = fieldOf(comp, a, stage, code), me = rows.find(r => r.a.id === a.id);
        if (!me) return;
        const f = shape(rows);
        out.push({
            compId: comp.id, comp: comp.name || '', date: String(comp.startDate || '').slice(0, 10), stage, code, athleteId: a.id,
            category: `${groupTitle(a.agegroup)} ${a.gender || ''}`.trim(), age: ageClass(a.agegroup), girl: isGirl(a.gender),
            ...s, ...f, rank: me.rank, diff: s.final - f.avg, beat: f.n > 3 ? (f.n - me.rank) / (f.n - 1) : null
        });
    }))));
    return out.sort((x, y) => y.date.localeCompare(x.date) || y.stage.localeCompare(x.stage) || 'PRH'.indexOf(x.code) - 'PRH'.indexOf(y.code));
}

/** Headline numbers for one list of performances. */
export function summary(list) {
    const timed = list.filter(p => p.time);
    return {
        comps: new Set(list.map(p => p.compId)).size, scores: list.length,
        best: [...list].sort((x, y) => x.rank - y.rank || y.n - x.n)[0] || null,
        beat: median(list.map(p => p.beat).filter(v => v !== null)),
        diff: mean(list.filter(p => p.n > 1).map(p => p.diff)),
        time: mean(timed.map(p => p.time)), timed: timed.length, over: timed.filter(p => p.time > TIME_LIMIT).length
    };
}

/** Where one score would have come in the same age class and apparatus at every published competition. */
export function elsewhere(competitions, p) {
    if (!p) return [];
    const out = [];
    (competitions || []).filter(c => c.published !== false && !c.isArchived).forEach(comp => safely(comp, () => {
        const seen = new Set();
        (comp.allAthletes || []).forEach(a => {
            const key = `${a.agegroup}|${a.gender}|${a.apparatus || ''}`;
            if (seen.has(key) || ageClass(a.agegroup) !== p.age || isGirl(a.gender) !== p.girl || !scoreOf(a, 'comp1', p.code)) return;
            seen.add(key);
            const rows = fieldOf(comp, a, 'comp1', p.code);
            if (rows.length < 4) return;
            const own = comp.id === p.compId && p.stage === 'comp1';
            out.push({ compId: comp.id, comp: comp.name || '', date: String(comp.startDate || '').slice(0, 10), own, ...shape(rows), place: own ? p.rank : 1 + rows.filter(r => r.score > p.final + 1e-9).length });
        });
    }));
    return out.sort((x, y) => y.date.localeCompare(x.date));
}

/** Can this player enter this category? 'yes', 'no', or 'ask' for an open category with no age in its name. */
export function fits(group, dob, gender, year) {
    if (!dob || isGirl(group.gender) !== isGirl(gender)) return 'no';
    const age = Number(year) - Number(String(dob).slice(0, 4)); // age on 31 December of the season
    const c = ageClass(group.prefix === 'OPEN' ? `${group.custom || 'open'}` : `${group.prefix}-${group.limit}`);
    const m = /^([UA])(\d+)$/.exec(c);
    if (!m) return 'ask';
    return (m[1] === 'U' ? age < Number(m[2]) : age >= Number(m[2])) ? 'yes' : 'no';
}

/** Upcoming and live competitions with a category for this player. Of several "Under" classes, the closest one. */
export function openTo(competitions, profile, statusOf) {
    return (competitions || []).filter(c => c.published && !c.isArchived && statusOf(c) !== 'results').map(comp => {
        const s = comp.competitionSettings || {}, reg = s.registrationConfig || {};
        const year = reg.academicYear || String(comp.startDate || '').slice(0, 4);
        const ok = (s.groups || []).map(g => ({ g, fit: fits(g, profile?.dob, profile?.gender, year), limit: /^U(\d+)$/.exec(ageClass(g.prefix === 'OPEN' ? g.custom || 'open' : `${g.prefix}-${g.limit}`))?.[1] })).filter(x => x.fit !== 'no');
        const least = Math.min(...ok.filter(x => x.limit).map(x => Number(x.limit)));
        const groups = ok.filter(x => !x.limit || Number(x.limit) === least).map(x => ({
            label: `${groupTitle((x.g.prefix === 'OPEN' ? 'OPEN' : `${x.g.prefix}-${x.g.limit}`) + (x.g.custom ? ` ${x.g.custom}` : '')).replace(/^OPEN (?=under|above)/i, '')} ${x.g.gender || ''}`.trim(),
            apps: Object.keys(CODES).filter(k => x.g[k.toLowerCase()]).map(k => CODES[k]), sure: x.fit === 'yes'
        }));
        return { comp, groups, entries: !!reg.enabled };
    }).filter(x => x.groups.length).sort((x, y) => String(x.comp.startDate || '').localeCompare(String(y.comp.startDate || '')));
}
