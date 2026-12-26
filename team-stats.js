// team-stats.js — a club's performance worked out from public results. Pure functions, no page code.
// It covers results entered under the club's name (all its squads) and results linked to the athletes on its roster.
import { groupStandings, nameKey, norm, safely } from "./accounts.js";
import { performances, median, TIME_LIMIT } from "./player-stats.js";
import { clubOf } from "./hub.js";

const mean = (l) => (l.length ? l.reduce((t, v) => t + v, 0) / l.length : null);
const COLOURS = ['gold', 'silver', 'bronze'];

/** Everyone's results: { people: [{ id, name, list }], medals: [{ compId, date, person, colour, … }] } */
export function teamRecord(competitions, club) {
    const key = norm(clubOf(club?.name)), roster = club?.roster || [], people = new Map(), medals = [];
    if (!key) return { people: [], medals };
    const rosterPids = new Set(roster.map(r => r.pid).filter(Boolean)), pidsOf = new Map();
    const hidden = new Set(club.hiddenComps || []); // any organiser can type a club's name: the club leaves out what isn't its own
    const mine = (competitions || []).filter(c => c.published !== false && !c.isArchived && !hidden.has(c.id))
        .map(comp => ({ comp, list: (comp.allAthletes || []).filter(a => norm(clubOf(a.team)) === key || (a.pid && rosterPids.has(a.pid))) })).filter(x => x.list.length);
    const know = (name, pid) => { if (pid) { const k = nameKey(name); pidsOf.set(k, (pidsOf.get(k) || new Set()).add(pid)); } };
    roster.forEach(r => know(r.name, r.pid)); mine.forEach(x => x.list.forEach(a => know(a.name, a.pid)));
    // Older entries carry no link: they join a linked athlete only when a single one has that name.
    const idOf = (a) => { const s = pidsOf.get(nameKey(a.name)); return a.pid || (s?.size === 1 ? [...s][0] : `n:${nameKey(a.name)}`); };
    const names = new Map(roster.filter(r => r.pid).map(r => [r.pid, r.name]));
    mine.forEach(({ comp, list }) => safely(comp, () => {
        const ids = new Map(list.map(a => [a.id, idOf(a)]));
        list.forEach(a => {
            const id = ids.get(a.id);
            if (!people.has(id)) people.set(id, { id, name: names.get(id) || a.name, entries: [] });
            people.get(id).entries.push({ comp, athlete: a });
        });
        groupStandings(comp).filter(g => g.final).forEach(g => g.rows.forEach(r => {
            if (r.rank <= 3 && ids.has(r.a.id)) medals.push({ compId: comp.id, date: String(comp.startDate || '').slice(0, 10), person: ids.get(r.a.id), colour: COLOURS[r.rank - 1], event: g.event, group: g.group });
        }));
    }));
    return { people: [...people.values()].map(({ entries, ...p }) => ({ ...p, list: performances({ entries }) })).filter(p => p.list.length), medals };
}

const gapOf = (list) => mean(list.filter(p => p.n > 1).map(p => p.diff));
export const countMedals = (l) => Object.fromEntries(COLOURS.map(c => [c, l.filter(m => m.colour === c).length]));

/** The figures on the page. `code` is P, R or H, or empty for every apparatus. */
export function teamSummary(record, code = '') {
    const people = record.people.map(p => ({ ...p, list: code ? p.list.filter(x => x.code === code) : p.list })).filter(p => p.list.length);
    const all = people.flatMap(p => p.list.map(x => ({ ...x, person: p.id }))), timed = all.filter(x => x.time);
    const by = (keyOf) => { const m = new Map(); all.forEach(x => { const k = keyOf(x); m.get(k)?.push(x) ?? m.set(k, [x]); }); return [...m.entries()]; };
    const row = (l) => ({ gap: gapOf(l), athletes: new Set(l.map(x => x.person)).size, scores: l.length });
    return {
        people: people.map(p => {
            const l = p.list, t = l.filter(x => x.time), compared = l.filter(x => x.n > 1), comps = [...new Set(compared.map(x => x.compId))];
            const of = (id) => gapOf(compared.filter(x => x.compId === id));
            return {
                id: p.id, name: p.name, comps: new Set(l.map(x => x.compId)).size, best: [...l].sort((x, y) => x.rank - y.rank || y.n - x.n)[0],
                gap: gapOf(l), change: comps.length > 1 ? of(comps[0]) - of(comps[1]) : null, // the latest competition against the one before
                time: median(t.map(x => x.time)), late: t.filter(x => x.time > TIME_LIMIT).length, timed: t.length, medals: countMedals(record.medals.filter(m => m.person === p.id))
            };
        }).sort((x, y) => (y.gap ?? -99) - (x.gap ?? -99) || x.name.localeCompare(y.name)),
        athletes: people.length, comps: new Set(all.map(x => x.compId)).size, gap: gapOf(all), medals: countMedals(record.medals),
        time: median(timed.map(x => x.time)), timed: timed.length, late: timed.filter(x => x.time > TIME_LIMIT).length,
        lost: timed.reduce((t, x) => t + (x.lostTime || 0), 0),
        byComp: by(x => x.compId).map(([id, l]) => ({ id, name: l[0].comp, date: l[0].date, medals: countMedals(record.medals.filter(m => m.compId === id)), ...row(l) })).sort((x, y) => y.date.localeCompare(x.date)),
        byAge: by(x => `${x.age}|${x.girl}`).map(([, l]) => ({ name: l[0].category, ...row(l) })).sort((x, y) => (y.gap ?? -99) - (x.gap ?? -99)),
        byApp: by(x => x.code).map(([c, l]) => ({ code: c, ...row(l) })).sort((x, y) => (y.gap ?? -99) - (x.gap ?? -99))
    };
}
