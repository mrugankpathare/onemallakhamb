// One-off migration (Phase 1.5): move competitionSettings.passcode and competitionSettings.scorers
// out of every public competition doc into competitions/{id}/private/config.
//
//   Dry run (default, writes nothing):   node migrate-private-config.mjs
//   Offline dry run from a JSON export:   node migrate-private-config.mjs --snapshot <dir of {id,...}.json>
//   Apply (ONLY after approval):          node migrate-private-config.mjs --apply
//
// Live runs use Application Default Credentials for project mallakkhamb
// (gcloud auth application-default login). Set FIRESTORE_EMULATOR_HOST to run against the emulator.
// --apply first writes a backup of every competitionSettings it touches to ./migration-backup-<time>.json.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const snapIdx = args.indexOf('--snapshot');
const SNAPSHOT = snapIdx >= 0 ? args[snapIdx + 1] : null;
const PROJECT = process.env.GCLOUD_PROJECT || 'mallakkhamb';
const COMPS = 'artifacts/mallakkhamb/public/data/competitions';

/** What to do for one competition. Existing private config wins; public values only fill gaps. */
export function planFor(id, comp, existingPrivate) {
    const s = comp.competitionSettings || {};
    const hasPublic = s.passcode !== undefined || s.scorers !== undefined;
    if (!hasPublic) return null;
    const scorers = {};
    Object.entries(s.scorers || {}).forEach(([e, g]) => (scorers[e.toLowerCase()] = g));
    Object.entries(existingPrivate?.scorers || {}).forEach(([e, g]) => (scorers[e.toLowerCase()] = g));
    const config = {
        passcode: existingPrivate?.passcode ?? s.passcode ?? '',
        scorers,
        scorerEmails: Object.keys(scorers),
    };
    return { id, name: comp.name || id, config, removeFromPublic: ['competitionSettings.passcode', 'competitionSettings.scorers'].filter(f => s[f.split('.')[1]] !== undefined) };
}

const show = (p) => {
    console.log(`\n• ${p.name} (${p.id})`);
    console.log(`    private/config ← passcode: ${p.config.passcode ? '******' : '(none)'}, scorers: ${p.config.scorerEmails.length}`);
    Object.entries(p.config.scorers).forEach(([e, g]) => console.log(`        ${e.replace(/(.{2}).*(@.*)/, '$1…$2')}: ${g.join(', ')}`));
    console.log(`    public doc: delete ${p.removeFromPublic.join(', ')}`);
};

async function main() {
    if (SNAPSHOT) {
        if (APPLY) throw new Error('--snapshot is read-only; it cannot be combined with --apply.');
        const plans = fs.readdirSync(SNAPSHOT).filter(f => f.endsWith('.json'))
            .map(f => JSON.parse(fs.readFileSync(path.join(SNAPSHOT, f), 'utf8')))
            .filter(c => c.id !== 'global_settings')
            .map(c => planFor(c.id, c, null)).filter(Boolean);
        plans.forEach(show);
        console.log(`\nDRY RUN (offline snapshot): ${plans.length} competition(s) would change. Nothing was written.`);
        return;
    }

    const { initializeApp, applicationDefault } = await import('firebase-admin/app');
    const { getFirestore, FieldValue } = await import('firebase-admin/firestore');
    initializeApp(process.env.FIRESTORE_EMULATOR_HOST ? { projectId: PROJECT } : { credential: applicationDefault(), projectId: PROJECT });
    const db = getFirestore();

    const snap = await db.collection(COMPS).get();
    const plans = [];
    for (const d of snap.docs) {
        if (d.id === 'global_settings') continue;
        const priv = await db.doc(`${COMPS}/${d.id}/private/config`).get();
        const p = planFor(d.id, d.data(), priv.exists ? priv.data() : null);
        if (p) { plans.push({ ...p, settings: d.data().competitionSettings }); }
    }
    plans.forEach(show);

    if (!APPLY) {
        console.log(`\nDRY RUN: ${plans.length} competition(s) would change. Nothing was written. Re-run with --apply to write.`);
        return;
    }

    const backup = `migration-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    fs.writeFileSync(backup, JSON.stringify(plans.map(p => ({ id: p.id, competitionSettings: p.settings })), null, 2));
    console.log(`\nBackup of the original settings written to ${backup}`);

    for (const p of plans) {
        const batch = db.batch();
        batch.set(db.doc(`${COMPS}/${p.id}/private/config`), p.config);
        const del = {};
        p.removeFromPublic.forEach(f => (del[f] = FieldValue.delete()));
        batch.update(db.doc(`${COMPS}/${p.id}`), del);
        await batch.commit(); // both writes or neither, per competition
        console.log(`  ✓ ${p.name}`);
    }
    console.log(`\nAPPLIED to ${plans.length} competition(s).`);
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
    main().catch(e => { console.error(e); process.exit(1); });
}
