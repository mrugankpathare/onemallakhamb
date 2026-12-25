// Unit tests for the shared ranking function in accounts.js.  Run from tests/:  npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// accounts.js imports Firebase from a CDN; swap those imports for stubs so Node can load it.
let src = fs.readFileSync(new URL('../accounts.js', import.meta.url), 'utf8');
src = src.replace(/import \{[^}]*\} from "https:\/\/[^"]+";/s,
    'const doc=0,getDoc=0,setDoc=0,addDoc=0,collection=0,query=0,where=0,getDocs=0,serverTimestamp=0,runTransaction=0,arrayUnion=0;');
src = src.replace('"./names.js"', JSON.stringify(new URL('../names.js', import.meta.url).href));
src = src.replace('import { change, whole, openRoster } from "./club-roster.js";', '');
src = 'globalThis.window = globalThis.window || {};\n' + src;
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'om-')), 'accounts.mjs');
fs.writeFileSync(tmp, src);
globalThis.document ??= { addEventListener() { } }; // names.js listens for typing when it loads
const A = await import(tmp);

const rank = (rows, manual) => A.rankRows(rows, r => r.s, r => r.t, manual).map(r => `${r.a.id}:${r.rank}`).join(' ');

test('equal scores are ordered by tie-break (brief repro: 8.000 with 7.0 / 8.0 / 8.1)', () => {
    const rows = [{ id: 'a', s: 8, t: 7.0 }, { id: 'b', s: 8, t: 8.0 }, { id: 'c', s: 8, t: 8.1 }];
    assert.equal(rank(rows), 'c:1 b:2 a:3');
});

test('equal score and equal tie-break share the place: 1, 1, 3', () => {
    const rows = [{ id: 'a', s: 8.3, t: 8.25 }, { id: 'b', s: 8.3, t: 8.25 }, { id: 'c', s: 8.2, t: 8 }];
    assert.equal(rank(rows), 'a:1 b:1 c:3');
});

test('floating-point noise does not break ties (8.300000000000002 == 8.3)', () => {
    const rows = [{ id: 'a', s: 8.300000000000002, t: 8.25 }, { id: 'b', s: 8.3, t: 8.25 }];
    assert.equal(rank(rows), 'a:1 b:1');
});

test('unscored athletes are dropped', () => {
    assert.equal(rank([{ id: 'a', s: 0, t: 0 }, { id: 'b', s: 5, t: 5 }]), 'b:1');
});

test('a manual rank never duplicates an automatic one: the rest re-rank around it', () => {
    const rows = [{ id: 'a', s: 9, t: 9 }, { id: 'b', s: 8, t: 8 }, { id: 'c', s: 7, t: 7 }];
    assert.equal(rank(rows, { c: 1 }), 'c:1 a:2 b:3');
    assert.equal(rank(rows, { a: 2 }), 'b:1 a:2 c:3');
});

test('manual ties chosen by the admin are kept', () => {
    const rows = [{ id: 'a', s: 9, t: 9 }, { id: 'b', s: 8, t: 8 }, { id: 'c', s: 7, t: 7 }];
    assert.equal(rank(rows, { a: 1, b: 1 }), 'a:1 b:1 c:3');
});

test('team totals: tie-break then shared place (24.400 vs 24.400)', () => {
    const teams = [{ id: 'X', s: 24.4, t: 24.0 }, { id: 'Y', s: 24.4, t: 24.0 }, { id: 'Z', s: 25, t: 25 }];
    assert.equal(rank(teams), 'Z:1 X:2 Y:2');
});

test('competitionResults uses the tie-break summed over counted apparatus', () => {
    const sc = (avg, tb) => ({ averageScore: avg, tieBreakerScore: tb });
    const comp = {
        competitionSettings: { type: 'federation' },
        competitionState: { 'U-14 / Boys': { phase: 'comp1_scoring' } },
        allAthletes: [
            { id: 1, agegroup: 'U-14', gender: 'Boys', scores: { comp1: { P: sc(8, 7.0) } } },
            { id: 2, agegroup: 'U-14', gender: 'Boys', scores: { comp1: { P: sc(8, 8.0) } } },
            { id: 3, agegroup: 'U-14', gender: 'Boys', scores: { comp1: { P: sc(8, 8.1) } } },
        ],
    };
    const res = A.competitionResults(comp);
    assert.deepEqual([1, 2, 3].map(id => res.get(id)[0].rank), [3, 2, 1]);
});
