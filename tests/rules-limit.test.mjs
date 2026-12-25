// Firestore refuses a write whose rules take more than 1000 steps. The longest one is a score, so this
// adds steps to that rule and checks how many still fit. Run from tests/:  npm run test:rules
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, runTransaction, serverTimestamp as now } from 'firebase/firestore';

const RULES = fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const C = 'artifacts/mallakkhamb/public/data/competitions/c1', N = 60;
const seats = { J1: 'j1', J2: 'j2', J3: 'j3', J4: 'j4', J5: 'j5' };
let envNo = 0;

/** Does the write pass with `extra` more steps in the rule? */
async function passes(extra, { who, i, type, stage }) {
    const at = 'changesOneScore()\n'; assert.equal(RULES.split(at).length, 2);
    const rules = RULES.replace(at, `changesOneScore()${' && 1 == 1'.repeat(extra)}\n`);
    const env = await initializeTestEnvironment({ projectId: `demo-limit-${process.pid}-${envNo++}`, firestore: { rules, host: '127.0.0.1', port: Number((process.env.FIRESTORE_EMULATOR_HOST || ':8080').split(':').pop()) } });
    const inv = type === 'invitational', base = `U-14 / Boys${inv ? ' / Pole' : ''}`, cat = inv && stage === 'comp2' ? 'Best Player - Boys' : base, sid = `${stage}_P_${i + 1}`, S = `${C}/judging/${sid}`;
    const people = Array.from({ length: N }, (_, k) => ({ id: k + 1, name: `A${k}`, team: 'T', agegroup: 'U-14', gender: 'Boys', apparatus: 'Pole', scores: { comp1: {}, comp2: {}, comp3: {} }, comp1_totalScore: 0, comp2_totalScore: 0 }));
    try {
        await env.withSecurityRulesDisabled(async (c) => {
            const db = c.firestore();
            await setDoc(doc(db, C), { name: 'Cup', ownerId: 'owner', published: true, allAthletes: people, competitionState: { [base]: { phase: 'comp1_scoring' }, [`${base} (Comp 2)`]: {}, [`${base} (Comp 3)`]: {}, 'Best Player - Boys': {} }, competitionSettings: { type, judgingMode: who === 'j1' ? 'judges' : 'manual' } });
            await setDoc(doc(db, `${C}/private/config`), { passcode: '1', scorers: { 'scorer@example.com': [`${cat} - Pole`] }, scorerEmails: ['scorer@example.com'] });
            await setDoc(doc(db, `${C}/private/judging`), { superiorUids: ['j0', 'j1'] });
            await setDoc(doc(db, `${C}/private/scores`), { marks: {} });
            await setDoc(doc(db, S), { seats, judgeUids: Object.values(seats), superiorUid: 'j1', size: 5, athleteId: String(i + 1), category: cat, stage, apparatus: 'P', time: 80, panelSeenAt: 1, panelId: 'p1', status: 'open' });
            for (const u of Object.values(seats)) await setDoc(doc(db, `${S}/marks/${u}`), { total: 800, judgeUid: u, competitionId: 'c1', scoreId: sid });
        });
        const db = env.authenticatedContext(who, { email: `${who}@example.com`, email_verified: true }).firestore(), key = `${i + 1}|${stage}|P`;
        const list = people.map((a, k) => (k === i ? { ...a, scores: { ...a.scores, [stage]: { P: { averageScore: 8, digital: true, timestamp: 1 } } }, comp1_totalScore: 8 } : a));
        // What the site reads in the same transaction is checked again when it saves, and counts too.
        const save = runTransaction(db, async (tx) => {
            await tx.get(doc(db, C));
            if (who === 'j1') { await tx.get(doc(db, S)); for (const u of Object.values(seats)) await tx.get(doc(db, `${S}/marks/${u}`)); }
            tx.update(doc(db, C), { allAthletes: list, lastEdit: { by: who, at: now(), i, key, group: cat, stage, app: 'P', scoreId: sid } });
            tx.set(doc(db, `${C}/private/scores`), { marks: { [key]: { jScores: [8] } } }, { merge: true });
            if (who === 'j1') tx.update(doc(db, S), { status: 'confirmed', confirmedAt: now(), confirmedBy: 'j1', otherDeduction: 0, deductionReason: '' });
        });
        return await save.then(() => true, (e) => { if (!/1000 expressions/.test(e.message)) throw e; return false; });
    } finally { await env.cleanup(); }
}

const CASES = [['j1', 'federation', 'comp1'], ['j1', 'federation', 'comp3'], ['j1', 'invitational', 'comp1'], ['j1', 'invitational', 'comp2'], ['scorer', 'invitational', 'comp3'], ['scorer', 'federation', 'comp2']];
for (const [who, type, stage] of CASES) test(`${who === 'j1' ? 'a Superior confirms' : 'a scorer saves'} a score, ${type} ${stage}: room to spare`, async () => {
    for (const i of [0, 30, N - 1]) {
        if (process.env.LIMIT_PROBE) { let k = 0; while (k < 400 && await passes(k, { who, type, stage, i })) k += 20; console.log(who, type, stage, i, 'fits', k - 20); } else assert.ok(await passes(100, { who, type, stage, i }), `athlete ${i}`);
    }
});
