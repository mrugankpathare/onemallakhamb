// One-off cleanup (Phase 2.4): delete registrations whose competition no longer exists.
// Before Phase 2, "Delete forever" removed a competition but left its registrations
// (with athletes' dates of birth) behind.
//
//   Dry run (default, deletes nothing):  node cleanup-orphan-registrations.mjs
//   Apply (ONLY after approval):         node cleanup-orphan-registrations.mjs --apply
//
// Live runs use Application Default Credentials for project mallakkhamb
// (gcloud auth application-default login). Set FIRESTORE_EMULATOR_HOST to run against the emulator.
// --apply first writes every registration it will delete to ./orphan-registrations-backup-<time>.json
// (that file holds children's dates of birth: keep it off GitHub, delete it once checked).
import fs from 'node:fs';

const APPLY = process.argv.includes('--apply');
const PROJECT = process.env.GCLOUD_PROJECT || 'mallakkhamb';
const BASE = 'artifacts/mallakkhamb/public/data';

/** Registrations whose competitionId is missing or points at no competition. */
export function findOrphans(registrations, competitionIds) {
    const ids = new Set(competitionIds);
    return registrations.filter(r => !r.competitionId || !ids.has(r.competitionId));
}

async function main() {
    const { initializeApp, applicationDefault } = await import('firebase-admin/app');
    const { getFirestore } = await import('firebase-admin/firestore');
    initializeApp(process.env.FIRESTORE_EMULATOR_HOST ? { projectId: PROJECT } : { credential: applicationDefault(), projectId: PROJECT });
    const db = getFirestore();

    const comps = await db.collection(`${BASE}/competitions`).select().get();
    const regs = await db.collection(`${BASE}/registrations`).get();
    const all = regs.docs.map(d => ({ id: d.id, ...d.data() }));
    const orphans = findOrphans(all, comps.docs.map(d => d.id));

    console.log(`${comps.size} competitions, ${all.length} registrations, ${orphans.length} orphaned.\n`);
    const byComp = {};
    orphans.forEach(r => (byComp[r.competitionId || '(none)'] ||= []).push(r));
    Object.entries(byComp).forEach(([cid, list]) => {
        console.log(`• missing competition ${cid}: ${list.length} registration(s)`);
        list.forEach(r => console.log(`    ${r.id}  ${r.clubName || '?'}  ${(r.athletes || []).length} athlete(s)  ${r.submittedAt?.toDate?.().toISOString?.().slice(0, 10) || ''}`));
    });

    if (!APPLY) { console.log('\nDry run: nothing deleted. Re-run with --apply after approval.'); return; }
    if (!orphans.length) return;

    const backup = `orphan-registrations-backup-${Date.now()}.json`;
    fs.writeFileSync(backup, JSON.stringify(orphans, null, 2));
    console.log(`\nBackup written to ${backup}`);
    // Re-check each one just before deleting, in case its competition was restored meanwhile.
    let deleted = 0;
    for (const r of orphans) {
        if (r.competitionId && (await db.doc(`${BASE}/competitions/${r.competitionId}`).get()).exists) continue;
        await db.doc(`${BASE}/registrations/${r.id}`).delete();
        deleted++;
    }
    console.log(`Deleted ${deleted} orphaned registration(s).`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e); process.exit(1); });
