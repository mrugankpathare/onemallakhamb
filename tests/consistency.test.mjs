// Unit tests: thousands of made-up competitions. Every place and total is worked out a second time here,
// in whole thousandths and by counting who is better, and must match the site and the PDF.  npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'om-'));
fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
for (const f of ['accounts', 'names', 'judging', 'hub', 'results-pdf', 'clubs', 'club-roster', 'player-ids', 'display', 'set-timer']) fs.writeFileSync(path.join(dir, `${f}.js`), fs.readFileSync(new URL(`../${f}.js`, import.meta.url), 'utf8')
    .replace(/import \{([^}]*)\} from "https:\/\/[^"]+";/gs, (_, n) => `const ${n.split(',').map(x => x.trim()).filter(Boolean).map(x => `${x}=()=>{}`).join(',')};`));
globalThis.window = globalThis; globalThis.addEventListener ??= () => { };
globalThis.document ??= { addEventListener() { }, getElementById: () => null, querySelector: () => null };
const [A, Pdf] = await Promise.all(['accounts', 'results-pdf'].map(f => import(path.join(dir, `${f}.js`))));

let seed = 20270104;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = (l) => l[int(0, l.length - 1)];
const APPS = ['P', 'R', 'H'], LONG = { P: 'Pole', R: 'Rope', H: 'Hanging' }, CLUBS = ['SHIVNERI', 'SHIVNERI B', 'SAMARTH', 'AKHADA', 'AKHADA C'], parent = { 'SHIVNERI B': 'SHIVNERI', 'AKHADA C': 'AKHADA' };
const n3 = (m) => (m / 1000).toFixed(3), sum = (l) => l.reduce((t, x) => t + x, 0);
/** Place = 1 + how many are better. Each item: [name, thousandths, tie-break in thousandths]. */
const places = (list) => list.filter(x => x[1] > 0).map(x => [1 + list.filter(y => y[1] > x[1] || (y[1] === x[1] && y[2] > x[2])).length, x[0], n3(x[1])]);
const sorted = (l) => l.map(String).sort();
const mark = (r) => (r < 0.12 ? null : { score: int(16, 40) * 250, tie: int(16, 38) * 250 }); // steps of 0.25: many ties

function made(mode) {
    const settings = { type: mode === 'book' ? undefined : mode, mode: mode === 'book' ? 'scorebook' : undefined, teamCount: int(1, 4), teamSize: 6, runComp2: mode === 'federation' && rnd() < 0.5, runComp3: false, groups: [], rankBy: 'overall' };
    for (const limit of [14, 16]) for (const gender of ['Boys', 'Girls']) settings.groups.push({ prefix: 'U', limit, gender, custom: '', p: true, r: rnd() < 0.7, h: rnd() < 0.4 });
    const state = {}, athletes = [], truth = [];
    settings.groups.forEach(g => {
        const people = [], key = `U-${g.limit} / ${g.gender}`, own = APPS.filter(c => g[c.toLowerCase()]);
        for (const app of mode === 'invitational' ? own : [null]) {
            state[app ? `${key} / ${LONG[app]}` : key] = { phase: 'comp1_scoring' };
            const free = [...people]; // who may also do this apparatus
            for (let i = int(0, 9); i > 0; i--) {
                const id = athletes.length + 1, who = app && free.length && rnd() < 0.6 ? free.splice(int(0, free.length - 1), 1)[0] : { name: `Kid ${id}`, team: pick(CLUBS) }; if (!people.includes(who)) people.push(who);
                const a = { id, ...who, agegroup: `U-${g.limit}`, gender: g.gender, scores: { comp1: {} } }; let score = 0, tie = 0;
                if (app) a.apparatus = LONG[app];
                for (const c of app ? [app] : own) { const m = mark(rnd()); if (m) { a.scores.comp1[c] = { averageScore: m.score / 1000, tieBreakerScore: m.tie / 1000 }; score += m.score; tie += mode === 'book' ? 0 : m.tie; } }
                athletes.push(a); truth.push({ name: a.name, team: a.team, group: key, cat: app ? `${key} / ${LONG[app]}` : key, score, tie });
            }
        }
    });
    settings.championships = [{ name: 'All', all: true }, { name: 'Boys', groups: ['U-14 / Boys', 'U-16 / Boys'] }, { name: 'U-16', groups: ['U-16 / Boys', 'U-16 / Girls'] }];
    return { comp: { id: 'x', name: 'x', competitionSettings: settings, competitionState: state, allAthletes: athletes }, truth, count: settings.teamCount };
}
const best = (rows, count) => [...new Set(rows.map(r => r.team))].map(t => { const l = rows.filter(r => r.team === t && r.score > 0).sort((a, b) => b.score - a.score || b.tie - a.tie).slice(0, count); return [t, sum(l.map(r => r.score)), sum(l.map(r => r.tie)), l.length]; });

for (const mode of ['federation', 'invitational', 'book']) test(`${mode}: 700 random competitions, every place, team and championship worked out twice`, () => {
    for (let i = 0; i < 700; i++) {
        const { comp, truth, count } = made(mode), before = JSON.stringify(comp), say = () => `competition ${i}: ${before}`;
        for (const cat of new Set(truth.map(r => r.cat))) {
            const rows = truth.filter(r => r.cat === cat), tables = Pdf.categoryTables(comp, cat);
            const person = tables[0].rows.filter(r => /^\d/.test(String(r[0]))).map(r => [r[0], r[1], r.at(-1)]);
            assert.deepEqual(sorted(person), sorted(places(rows.map(r => [r.name, r.score, r.tie]))), `${cat} people, ${say()}`);
            const team = tables.find(t => /^Team/.test(t.title));
            assert.deepEqual(sorted((team?.rows || []).map(r => [r[0], r[1], r[3]])), sorted(places(best(rows, count))), `${cat} teams, ${say()}`);
            const site = A.groupStandings(comp).filter(g => g.group === cat).flatMap(g => g.rows.map(r => [r.rank, r.a.name, r.score.toFixed(3)]));
            if (!comp.competitionSettings.runComp2 && mode !== 'book') assert.deepEqual(sorted(site), sorted(person), `${cat} medals, ${say()}`);
        }
        const got = A.championshipStandings(comp);
        [() => true, (g) => g.endsWith('Boys'), (g) => g.startsWith('U-16')].forEach((wanted, k) => {
            const clubs = new Map();
            for (const g of new Set(truth.map(r => r.group).filter(wanted))) {
                const top = new Map();
                const each = new Map(); // a player's apparatus together are one place
                truth.filter(r => r.group === g).forEach(r => { const x = each.get(r.name) || { ...r, score: 0 }; x.score += r.score; each.set(r.name, x); });
                best([...each.values()], count).forEach(([t, s]) => { const c = parent[t] || t; top.set(c, Math.max(top.get(c) || 0, s)); });
                top.forEach((s, c) => clubs.set(c, (clubs.get(c) || 0) + s));
            }
            assert.deepEqual(sorted(got[k].rows.map(r => [r.rank, r.a.club, r.score.toFixed(3)])), sorted(places([...clubs].map(([c, s]) => [c, s, 0]))), `championship ${k}, ${say()}`);
        });
        assert.equal(JSON.stringify(comp), before, 'working out results changes nothing');
    }
});

test('one player, one place: apparatus are added up, namesakes and other teams stay apart, the old rule is unchanged', () => {
    const a = (name, team, apparatus, score, pid) => ({ id: `${name}${team}${apparatus}${score}`, name, team, apparatus, agegroup: 'U-14', gender: 'Boys', ...(pid && { pid }), scores: { comp1: { [apparatus[0]]: { averageScore: score } } } });
    const total = (list, more = {}) => Object.fromEntries(A.championshipStandings({ competitionSettings: { type: 'invitational', teamCount: 2, championships: [{ name: 'x', all: true }], ...more }, competitionState: {}, allAthletes: list })[0].rows.map(r => [r.a.club, r.score]));
    const om = [a('Om Rao', 'AKHADA', 'Pole', 8), a('Rao Om', 'AKHADA', 'Rope', 7), a('Dev Joshi', 'AKHADA', 'Pole', 6), a('Yash Kale', 'AKHADA', 'Pole', 5)];
    assert.deepEqual(total(om), { AKHADA: 21 });                                       // (8 + 7) + 6
    assert.deepEqual(total([a('Om Rao', 'AKHADA', 'Pole', 8), a('Om Rao', 'AKHADA', 'Pole', 7), a('Dev Joshi', 'AKHADA', 'Rope', 6)]), { AKHADA: 15 }); // two children with one name
    assert.deepEqual(total([a('Om Rao', 'AKHADA', 'Pole', 8, 'p1'), a('Om Rao', 'AKHADA', 'Rope', 7, 'p2'), a('Dev Joshi', 'AKHADA', 'Rope', 6)]), { AKHADA: 15 }); // told apart by their mark
    assert.deepEqual(total(om, { championships: undefined, overallChampionship: true }), { AKHADA: 15 });
});
test('the organiser decides whether a sent entry can be changed', () => {
    const on = (d) => new Date(`${d}T12:00:00`), open = (c, d) => A.entryChangesOpen(c, on(d)), cut = { editCutoffDate: '2027-03-10' };
    assert.deepEqual([open(cut, '2027-03-10'), open(cut, '2027-03-11'), open({}, '2027-03-11'), open({ ...cut, entryChanges: 'always' }, '2027-03-11'), open({ ...cut, entryChanges: 'never' }, '2027-03-01')], [true, false, true, true, false]);
});
