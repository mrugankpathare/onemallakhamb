// Browser rehearsal of digital judging with made-up people, on the local emulators only.
// Run from tests/:  npm run test:browser      (needs Playwright; screenshots go to $OM_SHOTS if set)
// The parts are independent: OM_PART=1 (federation, statistics), OM_PART=2 (regular, 3 and 4 judges) OM_PART=3 (manual, Admin Unlock)
// OM_PART=4 (every screen at phone widths), OM_PART=5 (player IDs, player and team statistics, clean-up)
// OM_PART=6 (competition modes, Old Code of Points, scorebook tools, home page order)
// or OM_PART=7 (a whole season: invited, entered, scored, corrected, locked, and the same places on every screen).
// The parts can run side by side when each has its own emulators: point --config at a copy of firebase.json with other ports.
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import zlib from 'node:zlib';
import path from 'node:path';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import * as J from '../judging.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(import.meta.dirname, '..'), PROJECT = 'demo-mallakkhamb', SHOTS = process.env.OM_SHOTS;
if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Run this inside the emulators: npm run test:browser');
initializeApp({ projectId: PROJECT });
const db = getFirestore(), BASE = 'artifacts/mallakkhamb/public/data', at = (p) => db.doc(`${BASE}/${p}`);
const get = async (p) => (await at(p).get()).data();

// ---------- Site, with Firebase served from node_modules and nothing else reachable ----------
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
const server = http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    let body = fs.readFileSync(f);
    if (path.basename(f) === 'app.js') body = body.toString().replace(/projectId: "[^"]+"/, `projectId: "${PROJECT}"`).replace("'127.0.0.1', 8080", `'127.0.0.1', ${process.env.FIRESTORE_EMULATOR_HOST.split(':').pop()}`).replace('127.0.0.1:9099', `127.0.0.1:${process.env.FIREBASE_AUTH_EMULATOR_HOST.split(':').pop()}`);
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body);
}).listen(0);
await new Promise(r => server.once('listening', r));
const SITE = `http://localhost:${server.address().port}/index.html?emulator=1`;
const lib = Object.fromEntries(['app', 'auth', 'firestore'].map(n => [n, fs.readFileSync(path.join(import.meta.dirname, `node_modules/firebase/firebase-${n}.js`), 'utf8').replace(/firebasejs\/[\d.]+\//g, 'firebasejs/10.12.2/')]));

const browser = await chromium.launch({ env: { ...process.env, LC_ALL: 'C.UTF-8' } }); // so downloads keep Marathi file names
const problems = [], warnings = []; // the last warnings are printed when a check fails
async function open(name, { width = 375, height = 667, hash = '', dark = false } = {}) {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: width < 500, deviceScaleFactor: SHOTS ? 2 : 1, colorScheme: dark ? 'dark' : 'light' });
    await ctx.route('**/*', (r) => {
        const u = new URL(r.request().url());
        if (['localhost', '127.0.0.1'].includes(u.hostname)) return r.continue();
        const m = /firebase-(app|auth|firestore)\.js$/.exec(u.pathname);
        if (m) return r.fulfill({ contentType: 'text/javascript', body: lib[m[1]] });
        return r.abort();
    });
    ctx.setDefaultTimeout(12000);
    await ctx.addInitScript(() => { Element.prototype.requestFullscreen = undefined; }); // so the window can be resized
    const p = await ctx.newPage();
    p.who = name;
    p.on('pageerror', e => problems.push(`${name}: ${e.message}`));
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|WebChannel|Could not reach/.test(m.text())) problems.push(`${name} console: ${m.text()}`); });
    p.on('console', m => { if (m.type() === 'warning' && !/tailwind|enableMultiTab|persistence/i.test(m.text())) warnings.push(`${new Date().toISOString().slice(14, 23)} ${name}: ${m.text().slice(0, 300)}`); });
    p.on('dialog', d => d.accept());
    await p.goto(SITE + hash);
    await p.waitForFunction(() => window.__omTestSignIn && document.querySelector('.page.active'));
    return p;
}
const uids = {};
async function account(name, email) {
    const r = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=x`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ requestUri: 'http://localhost', returnSecureToken: true, postBody: `providerId=google.com&id_token=${encodeURIComponent(JSON.stringify({ sub: email, email, email_verified: true }))}` }) });
    uids[name] = (await r.json()).localId; return email;
}
const signIn = (p, email) => p.evaluate(e => window.__omTestSignIn(e).then(() => { }), email);
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }); };
const wide = async (p, what) => { const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert.ok(w[0] <= w[1], `${p.who} ${what}: page is ${w[0]}px wide on a ${w[1]}px screen`); };
const goto = (p, hash) => p.evaluate(h => { location.hash = h; }, hash);
const see = (p, text, o = {}) => p.locator('.page.active, dialog[open], #scoring-modal.active').getByText(text, { exact: false, ...o }).first().waitFor({ timeout: 12000 });
const btn = (p, name) => p.locator('#judging-page').getByRole('button', { name }).first();
const inSheet = (p, name) => p.locator('dialog.jd-sheet').getByRole('button', { name, exact: true });
const until = async (what, f) => { for (let i = 0; i < 60; i++) { if (await f()) return; await new Promise(r => setTimeout(r, 200)); } throw new Error(`Timed out: ${what}`); };
let step = 0;
const hidden = (id) => get(`competitions/${id}/private/scores`);
const noMarks = (s) => ['jScores', 'superior'].forEach(k => assert.equal(k in s, false, `${k} is public`));
const PART = Number(process.env.OM_PART) || 0;
const check = async (what, f, part = 1) => { if (PART && part && part !== PART) return; try { await f(); console.log(`ok ${++step} - ${what}`); } catch (e) { console.log(`not ok ${++step} - ${what}\n${e.stack}\n${new Date().toISOString().slice(14, 23)}\n${warnings.slice(-15).join('\n')}\nproblems: ${problems.join('\n')}`); for (const p of pages) await p.screenshot({ path: path.join(SHOTS || '/tmp', `fail-${p.who}.png`) }).catch(() => { }); console.log(problems.join('\n')); await browser.close(); process.exit(1); } };

// ---------- Phone widths ----------
const WIDTHS = (process.env.OM_WIDTHS || '320,344,360,375,390,414,430,768').split(',').map(Number), found = new Map(), code = fs.readFileSync(path.join(import.meta.dirname, 'phone-audit.js'), 'utf8');
const audit = async (p, what, scope) => {
    await p.waitForTimeout(250); await p.evaluate(code);
    for (const w of WIDTHS) {
        await p.setViewportSize({ width: w, height: 740 }); await p.waitForTimeout(60);
        for (const x of await p.evaluate(s => window.__phoneAudit(s), scope)) { const k = `${what}: ${x.replace(/(SCROLLS|CUT OFF|PAGE) [\d.>-]+/, '$1').replace(/ \d+px$/, '')}`; found.set(k, [...(found.get(k) || []), w]); }
        if (SHOTS && [320, 390].includes(w)) await p.screenshot({ path: path.join(SHOTS, `m-${what.replace(/\W+/g, '-')}-${w}.png`) });
    }
};
const phonesOk = () => { for (const [k, w] of found) console.log(`# ${k} @ ${w.join(',')}`); assert.equal(found.size, 0, `${found.size} things look wrong on a phone`); };

// ---------- Made-up data ----------
const G1 = 'U-14 / Boys', G2 = 'U-14 / Girls';
const JUDGES = ['Asha Jadhav', 'Sanjay Pawar', 'Meera Kulkarni', 'Ravi Shinde', 'Anil Deshmukh', 'Kavita More', 'Nitin Patil', 'Pooja Sawant', 'Vijay Kale', 'Leela Naik'];
const E = {}, app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
E.admin = app.match(/ADMIN_EMAIL = "([^"]+)"/)[1];
for (const n of ['owner', 'scorer', 'super', ...JUDGES.map((_, i) => `j${i + 1}`)]) E[n] = `${n}@example.com`;
for (const [n, e] of Object.entries(E)) await account(n, e);
for (const n of ['owner', 'scorer']) await at(`users/${uids[n]}`).set({ role: 'coach', name: `Test ${n}`, team: 'Test Club', email: E[n], state: 'Maharashtra', district: 'Pune' });
for (const [i, name] of JUDGES.entries()) if (i !== 4) {
    await at(`judges/${uids[`j${i + 1}`]}`).set({ uid: uids[`j${i + 1}`], name, state: 'Maharashtra', district: 'Pune', club: i % 2 ? 'Samarth Vyayam Shala' : 'No club', verified: i === 0 });
    await at(`judges/${uids[`j${i + 1}`]}/private/contact`).set({ phone: '9999999999', certificate: '', email: E[`j${i + 1}`] });
}
await at('judge_supervisors/super@example.com').set({ email: E.super });
const day = new Date().toLocaleDateString('en-CA');
const group = (gender) => ({ prefix: 'U', limit: 14, gender, custom: '', p: true, r: true, h: false, comp2_qualifiers: 18, comp3_qualifiers: 8 });
const st = (over = {}) => ({ phase: 'comp1_scoring', qualifiers: {}, comp2_declared: false, comp3_declared: false, comp2_locked: false, comp3_locked: false, judgeFormat: 'standard', formatSubmitted: false, ...over });
const kid = (id, name, team, gender) => ({ id, name, team, gender, agegroup: 'U-14', gradeType: 'Main', scores: { comp1: {}, comp2: {}, comp3: {} } });
const kids = () => [kid(101, 'Arjun Patil', 'Samarth Vyayam Shala', 'Boys'), kid(102, 'Kabir Rane', 'Shivaji Akhada', 'Boys'), kid(103, 'Dev Joshi', 'Samarth Vyayam Shala', 'Boys'), kid(201, 'Tara Bhosale', 'Shivaji Akhada', 'Girls'), kid(202, 'Isha Gore', 'Samarth Vyayam Shala', 'Girls')];
async function comp(id, name, settings, state) {
    await at(`competitions/${id}`).set({ name, organizerName: 'Test', startDate: day, endDate: day, date: day, ownerId: uids.owner, published: true, isArchived: false, allAthletes: kids(), mode: 'federation', level: 'District', state: 'Maharashtra', district: 'Pune', createdAt: new Date(), competitionSettings: { type: 'federation', runComp1: true, runComp2: true, runComp3: true, teamSize: 6, teamCount: 5, groups: [group('Boys'), group('Girls')], ...settings }, competitionState: state });
    await at(`competitions/${id}/private/config`).set({ passcode: '1234', scorers: { [E.scorer]: [G1, G2] }, scorerEmails: [E.scorer] });
}
await comp('dig', 'Pune Digital Cup', { judgingMode: 'judges' }, { [G1]: st(), [G2]: st() });
await comp('man', 'Pune Manual Cup', {}, { [G1]: st({ formatSubmitted: true }), [G2]: st({ formatSubmitted: true, judgeFormat: '4_judge' }) });

const pages = [], P = {};
const user = async (n, o) => { const p = P[n] = await open(n, o); pages.push(p); if (E[n]) await signIn(p, E[n]); return p; };

// ---------- Registration ----------
await check('a judge with no profile registers and is not sent to the profile page', async () => {
    const p = await user('j5');
    await p.locator('#profile-page.active').waitFor(); await p.getByRole('link', { name: 'Register as a judge' }).click();
    await see(p, 'This is added to your account'); await wide(p, 'registration'); await shot(p, '01-register');
    for (const [k, v] of Object.entries({ name: 'anil deshmukh', phone: '98765 43210', state: 'Maharashtra', district: 'Pune', club: 'No club' })) await p.fill(`[name=${k}]`, v);
    await btn(p, 'Register').click(); await see(p, 'You are not on a panel yet');
    assert.equal((await get(`judges/${uids.j5}`)).name, 'Anil Deshmukh'); assert.equal((await get(`judges/${uids.j5}`)).phone, undefined);
    await p.reload(); await see(p, 'You are not on a panel yet');
    await btn(p, 'Back to competitions').click(); await p.locator('#lobby-page.active').waitFor(); await see(p, 'Judge: Anil Deshmukh');
});
await check('the admin sees judges, marks one as Verified and adds a supervisor', async () => {
    const p = await user('admin', { width: 1100, height: 800 });
    await p.locator('#om-judge-desk:visible').waitFor(); await p.waitForTimeout(1500); await p.evaluate(() => document.getElementById('admin-roles-btn').click());
    await p.locator('#judge-admin').getByText('Anil Deshmukh').waitFor();
    await p.locator(`[data-verify="${uids.j5}"]`).click(); await until('verified', async () => (await get(`judges/${uids.j5}`)).verified);
    await p.fill('#judge-admin input[type=email]', 'Second@Example.com'); await p.getByRole('button', { name: 'Add supervisor' }).click();
    await until('supervisor', async () => await get('judge_supervisors/second@example.com')); await shot(p, '02-admin');
});

// ---------- Panels ----------
async function panel(p, cat, from) {
    await p.locator(`[data-cat="${cat}"]`).click();
    for (let i = 0; i < 5; i++) { await p.locator(`[data-find="J${i + 1}"]`).fill(JUDGES[from + i].split(' ')[0].toLowerCase()); await p.locator(`.jd-hit[data-seat="J${i + 1}"]`).first().click(); }
    await shot(p, `03-panel-${from}`); await wide(p, 'panel'); await btn(p, 'Save panel').click(); await p.getByText('Panel saved').first().waitFor();
    await p.locator('[data-cat=""]').click();
}
await check('the organiser sets two panels; Comp 2 and 3 copy the Comp 1 judges with their own element counts', async () => {
    const p = await user('owner'); await p.locator('#lobby-page.active, #profile-page.active').first().waitFor();
    await p.goto(`${SITE}&c=dig`); await p.locator('#dashboard-page.active').waitFor(); await p.locator('#judges-btn').click();
    await see(p, 'Pick a category'); await panel(p, G1, 0); await panel(p, G2, 5);
    await until('six panels and both Superiors', async () => (await db.collection(`${BASE}/competitions/dig/panels`).get()).size === 6 && (await get('competitions/dig/private/judging'))?.superiorUids.length === 2);
    const ps = Object.fromEntries((await db.collection(`${BASE}/competitions/dig/panels`).get()).docs.map(d => [d.id, d.data()]));
    assert.equal(Object.keys(ps).length, 6); assert.deepEqual(ps['comp2_ALL_U-14~Boys'].required, { a: 1, b: 6, c: 2 }); assert.deepEqual(ps['comp1_ALL_U-14~Boys'].required, { a: 4, b: 6, c: 1 });
    assert.deepEqual((await get('competitions/dig/private/judging')).superiorUids.sort(), [uids.j1, uids.j6].sort());
});

// ---------- One athlete, five judges ----------
const scorerOpen = async (p, group, id, ap) => { await p.goto(`${SITE}&c=dig`); await p.locator('#dashboard-page.active').waitFor(); await p.locator(`.group-btn[data-group-key="${group}"]`).first().click(); await p.locator(`.score-btn[data-id="${id}"][data-type="${ap}"]:visible`).first().click(); await p.locator('#jd-time').waitFor(); };
await check('judges see everyone, with "Not called yet"', async () => {
    for (let i = 1; i <= 10; i++) if (i !== 5) await user(`j${i}`, { hash: '#judge' });
    await goto(P.j5, '#judge');
    for (let i = 1; i <= 10; i++) await see(P[`j${i}`], 'Not called yet');
    await see(P.j2, 'Nobody is performing right now');
});
await check('the scorer opens an athlete, sets now performing and types the time', async () => {
    const p = await user('scorer'); await p.locator('.page.active').first().waitFor();
    await scorerOpen(p, G1, 101, 'P'); await btn(p, 'Set as now performing').click(); await btn(p, 'Now performing').waitFor();
    // The voice timer: every call in order, over the limit it keeps counting, and a refresh does not lose it.
    const voice = () => p.evaluate(() => { window.__said = []; Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => ['Rishi|com.apple.voice.compact.en-IN.Rishi|en-IN', 'Zarvox|com.apple.speech.synthesis.voice.Zarvox|en-US', 'Microsoft Neerja Online (Natural) - English (India)|neerja|en-IN|web', 'Daniel (Enhanced)|daniel|en-GB', 'Lekha|lekha|hi-IN'].map(x => x.split('|')).map(([name, voiceURI, lang, web]) => ({ name, voiceURI, lang, localService: !web })), speak: u => { window.__said.push(u.text); window.__voice = u.voice?.voiceURI; if (window.__noNet && u.voice?.localService === false) setTimeout(() => u.onerror({ error: 'network' })); }, cancel() { } } });
        window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } }; });
    const jump = (s) => p.evaluate(x => { window.__real ??= Date.now.bind(Date); window.__off = JSON.parse(sessionStorage.getItem('om-set-timer')).start + x * 1000 - window.__real(); Date.now = () => window.__real() + window.__off; }, s), said = () => p.evaluate(() => window.__said);
    await voice(); await p.evaluate(async () => (await import('./set-timer.js')).paintTimer(true)); await audit(p, 'timer ready'); await p.setViewportSize({ width: 390, height: 844 });
    // The best voice first, joke voices last, other languages left out; the scorer's pick is kept; no internet falls back to the phone.
    assert.deepEqual(await p.locator('#st-voice option').evaluateAll(l => l.map(o => o.value)), ['neerja', 'daniel', 'com.apple.voice.compact.en-IN.Rishi', 'com.apple.speech.synthesis.voice.Zarvox']);
    await p.evaluate(() => { window.__noNet = true; }); await btn(p, 'Listen').click(); await until('own voice', async () => await p.evaluate(() => window.__voice) === 'daniel'); await p.selectOption('#st-voice', 'com.apple.voice.compact.en-IN.Rishi'); assert.equal(await p.evaluate(() => window.__voice), 'com.apple.voice.compact.en-IN.Rishi'); assert.equal(await p.evaluate(() => localStorage.getItem('om-timer-voice')), 'com.apple.voice.compact.en-IN.Rishi'); await p.evaluate(() => { window.__said = []; }); await btn(p, 'Get ready').click(); await btn(p, 'Start please').click(); await btn(p, 'Start timer').click(); await btn(p, 'Stop: set finished').waitFor(); await audit(p, 'timer running'); await jump(59); await p.waitForTimeout(300); assert.equal((await said()).length, 2); await jump(60); await until('one minute', async () => (await said()).includes('One minute over.'));
    await jump(88); await p.waitForTimeout(300); assert.equal((await said()).includes('Time up.'), false); await jump(90); await until('time up', async () => (await said()).at(-1) === 'Time up.'); await jump(95);
    const who = (await get('competitions/dig/judging/comp1_P_101')).athleteName; assert.deepEqual(await said(), [`${who}, get ready.`, `${who}, start please.`, 'One minute over.', 'Time up.']);
    await btn(p, 'Stop: set finished').click(); await until('time filled in', async () => /^1:(3\d|4\d)$/.test(await p.inputValue('#jd-time'))); assert.equal((await get('competitions/dig/judging/comp1_P_101')).time, null, 'nothing is saved before the scorer says so');
    await audit(p, 'timer stopped'); await btn(p, 'Keep counting').click(); await btn(p, 'Stop: set finished').waitFor(); assert.equal((await said()).length, 4); await btn(p, 'Stop: set finished').click(); await p.setViewportSize({ width: 390, height: 844 });
    await p.fill('#jd-time', '1:32'); await btn(p, 'Save time').click(); await see(p, 'No time deduction'); await btn(p, 'Start timer').waitFor();
    await btn(p, 'Start timer').click(); await p.reload(); await btn(p, 'Stop: set finished').waitFor(); await btn(p, 'Stop: set finished').click(); await btn(p, 'Reset').click(); await btn(p, 'Start timer').waitFor();
    await wide(p, 'desk'); await shot(p, '04-desk'); await until('time saved', async () => (await get('competitions/dig/judging/comp1_P_101')).time === 92);
    await see(P.j2, 'Now performing'); await wide(P.j2, 'home'); await shot(P.j2, '05-home');
});
const slip = (p, id) => goto(p, `#judge/slip/dig/${id}`);
async function mark(p, { a = 4, b = 6, c = 1, skip = [], exe = '3.10', orig = false }) {
    await p.locator('[data-count]').first().waitFor();
    assert.deepEqual(await p.evaluate(() => { const y = q => document.querySelector(`#judging-page ${q}`).getBoundingClientRect().top; const l = [['difficulty', y('[data-count]')], ['combination', y('[data-tick]')], ['execution', y('#jd-ei')], ['originality', y('[data-act=orig]')]]; return l.sort((a, b) => a[1] - b[1]).map(x => x[0]); }), ['difficulty', 'combination', 'execution', 'originality']);
    for (const [k, n] of [['a', a], ['b', b], ['c', c]]) for (let i = 0; i < n; i++) await p.locator(`[data-count="${k}"][data-by="1"]`).click();
    for (const id of await p.locator('[data-tick]').evaluateAll(l => l.map(x => x.dataset.tick))) if (!skip.includes(id)) await p.locator(`[data-tick="${id}"]`).click();
    await p.fill('#jd-ei', exe); await p.locator('#jd-ei').blur();
    if (orig) await p.locator('[data-act="orig"]').click();
}
const submit = async (p) => { await btn(p, 'Submit marks').click(); await inSheet(p, 'Submit').click(); };
const total = (p) => p.locator('#jd-tot > div').innerText();
const items = J.COMBINATION.P.map(i => i.id);
await check('the slip fits 375px, scrolls under one screen, and marks what fills what', async () => {
    const p = P.j2; await p.locator('.jd-row--now').click(); await p.locator('[data-count]').first().waitFor(); await wide(p, 'slip');
    const small = await p.locator('#judging-page button:visible, #judging-page input:visible').evaluateAll(l => l.map(b => [b.textContent || b.id, b.getBoundingClientRect().height]).filter(x => x[1] < 43.5)); assert.deepEqual(small.filter(x => !/Rules|Judging/.test(x[0])), []);
    await mark(p, { a: 5, b: 4, c: 3, exe: '3.12', skip: [items[2]] });
    await see(p, '2 used as B'); await see(p, '2 from C'); await see(p, '+1 not scored'); assert.equal(await p.inputValue('#jd-ei'), '3.10');
    await p.evaluate(() => scrollTo(0, 0)); assert.equal(await p.evaluate(() => Math.round(document.querySelector('.jd-bar').getBoundingClientRect().bottom)), 667, 'the bar is fixed to the bottom of the screen'); await shot(p, '06-slip');
    const screens = await p.evaluate(() => document.querySelector('.jd').getBoundingClientRect().height / innerHeight); console.log(`# slip height: ${screens.toFixed(2)} screens at 375×667`); assert.ok(screens < 1.5);
});
await check('a refresh in the middle of a slip keeps the draft', async () => {
    const p = P.j2, before = await total(p); await p.reload(); await p.locator('[data-count]').first().waitFor(); assert.equal(await total(p), before); assert.equal(await p.locator('[data-tick][aria-pressed=true]').count(), items.length - 1);
});
await check('offline: "Waiting to send", never "Submitted"; it sends itself when back', async () => {
    const p = P.j2; await p.context().setOffline(true); await submit(p); await see(p, 'Waiting to send'); assert.equal(await p.locator('.jd-msg', { hasText: 'Submitted' }).count(), 0); await shot(p, '07-waiting');
    assert.equal(await get(`competitions/dig/judging/comp1_P_101/marks/${uids.j2}`), undefined);
    await p.context().setOffline(false); await p.locator('.jd-msg', { hasText: 'Submitted' }).waitFor({ timeout: 40000 });
    assert.ok(await get(`competitions/dig/judging/comp1_P_101/marks/${uids.j2}`)); assert.equal(await p.locator('[data-count]').first().isDisabled(), true); await shot(p, '08-submitted');
});
await check('a judge sees no other marks; the Superior sees none before their own', async () => {
    await slip(P.j1, 'comp1_P_101'); await P.j1.locator('[data-count]').first().waitFor(); assert.doesNotMatch(await P.j1.locator('#judging-page').innerText(), /Sanjay|Waiting for/);
    assert.doesNotMatch(await P.j2.locator('#judging-page').innerText(), /flag|Asha|Meera/i);
});
await check('five judges mark at the same moment, with a missing cancel handled as final', async () => {
    const all = { j1: { exe: '3.90', orig: true }, j3: { a: 4, b: 5, exe: '3.10' }, j4: { exe: '3.00' }, j5: { exe: '2.00', skip: items.slice(0, 5) } };
    await Promise.all(Object.entries(all).map(async ([n, m]) => { await slip(P[n], 'comp1_P_101'); await mark(P[n], m); }));
    await Promise.all(Object.keys(all).map(n => submit(P[n])));
    await see(P.scorer, '5 of 5 in'); assert.doesNotMatch(await P.scorer.locator('#judging-page').innerText(), /flag|Base Score|tolerance|review/i);
    assert.equal((await get('competitions/dig')).allAthletes[0].scores.comp1.P, undefined, 'nothing public before confirm');
});
await check('the Superior opens the panel, sees flags and the calculation, and confirms', async () => {
    const p = P.j1; await btn(p, 'Open the panel').click(); await see(p, 'Average of the middle two'); await see(p, 'Base Score'); await see(p, "Judges can't see these"); await see(p, 'Over the tolerance limit');
    await wide(p, 'Superior'); assert.ok(await p.evaluate(() => { const e = document.querySelector('.jd-scroll'); return e.scrollWidth <= e.clientWidth; }), 'the marks table fits'); await shot(p, '09-superior'); await btn(p, 'Confirm score').click(); await shot(p, '10-confirm'); await inSheet(p, 'Confirm score').click(); await see(p, 'Confirmed and public');
    const marks = await Promise.all([1, 2, 3, 4, 5].map(i => get(`competitions/dig/judging/comp1_P_101/marks/${uids[`j${i}`]}`))), f = J.finalScore(marks.map(m => m.total), 92, 0), a = (await get('competitions/dig')).allAthletes[0];
    assert.equal(a.scores.comp1.P.averageScore, f.score); assert.equal((await get('competitions/dig')).allAthletes.length, 5);
    await until('flags stored', async () => (await db.collection(`${BASE}/competitions/dig/judging/comp1_P_101/flags`).get()).size >= 3);
});

// ---------- Change request ----------
await check('a change request after confirming: approved, recalculated, audited; first mark untouched', async () => {
    const id = 'comp1_P_101', p = P.j3, first = await get(`competitions/dig/judging/${id}/marks/${uids.j3}`), was = (await get('competitions/dig')).allAthletes[0].scores.comp1.P.averageScore;
    await btn(p, 'Request a change').click(); await p.locator('[data-count="b"][data-by="1"]').click(); await btn(p, 'Send change').click(); await p.fill('dialog textarea', 'Missed one B element'); await shot(p, '11-request'); await inSheet(p, 'Send request').click(); await see(p, 'Change requested. The Superior Judge will decide');
    await see(P.j1, 'Change request from J3'); await shot(P.j1, '12-decide'); await btn(P.j1, 'Approve').click(); await inSheet(P.j1, 'Approve').click(); await see(p, 'Your last change request was approved');
    const now = (await get('competitions/dig')).allAthletes[0].scores.comp1.P.averageScore; assert.notEqual(now, was); assert.deepEqual(await get(`competitions/dig/judging/${id}/marks/${uids.j3}`), first);
    await until('audit', async () => (await db.collection(`${BASE}/audit_logs`).get()).docs.some(d => /Recalculated/.test(d.data().details)));
});
await check('a time changed after confirming sends the score back to the Superior', async () => {
    const p = P.scorer; await p.fill('#jd-time', '1:35'); await btn(p, 'Save time').click(); await inSheet(p, 'Change time').click(); await see(P.j1, 'The scorer changed the time');
    await btn(P.j1, 'Confirm score').click(); await inSheet(P.j1, 'Confirm score').click(); await see(P.j1, 'Confirmed and public');
    { const s = (await get('competitions/dig')).allAthletes[0].scores.comp1.P; noMarks(s); assert.equal(s.timeDeduction, .1); }
});

// ---------- Two panels at once ----------
await check('two panels confirm at the same moment while the organiser saves: nothing is lost', async () => {
    const p = P.scorer;
    for (const [g, id] of [[G1, 102], [G2, 201]]) { await scorerOpen(p, g, id, 'P'); await p.fill('#jd-time', '80'); await btn(p, 'Save time').click(); await see(p, 'No time deduction'); }
    const seat = [...[1, 2, 3, 4, 5].map(i => [`j${i}`, 'comp1_P_102']), ...[6, 7, 8, 9, 10].map(i => [`j${i}`, 'comp1_P_201'])];
    await Promise.all(seat.map(async ([n, id], i) => { await slip(P[n], id); await mark(P[n], { exe: (3 + (i % 5) * .05).toFixed(2) }); await submit(P[n]); }));
    for (const id of ['comp1_P_102', 'comp1_P_201']) await until(`all five marks of ${id} are stored`, async () => (await db.collection(`${BASE}/competitions/dig/judging/${id}/marks`).get()).size === 5);
    for (const n of ['j1', 'j6']) { await btn(P[n], 'Open the panel').click(); await see(P[n], '5 of 5 marks in'); await btn(P[n], 'Confirm score').click(); }
    const o = P.owner; await o.goto(`${SITE}&c=dig`); await o.locator('#dashboard-page.active').waitFor();
    await Promise.all(['j1', 'j6'].map(n => inSheet(P[n], 'Confirm score').click()));
    await Promise.all(['j1', 'j6'].map(n => see(P[n], 'Confirmed and public')));
    const all = (await get('competitions/dig')).allAthletes, s = (id) => all.find(a => a.id === id).scores.comp1.P?.averageScore; assert.ok(s(101) > 0 && s(102) > 0 && s(201) > 0, JSON.stringify([s(101), s(102), s(201)]));
});

// ---------- Hand entry, score details, guest ----------
await check('organiser: enter by hand needs a reason and is logged; score details show the Base Score', async () => {
    const p = P.owner; await scorerOpen(p, G1, 103, 'P'); await btn(p, 'Enter this score by hand').click(); await p.locator('#scoring-modal.active').waitFor();
    for (const [k, v] of Object.entries({ superior: 8, j1: 8.1, j2: 8.2, j3: 7.9, j4: 8, time: 70 })) await p.fill(`#modal-${k}`, String(v));
    await p.locator('#modal-check').getByText('Base Score').waitFor(); await p.click('#modal-save-btn'); await see(p, 'Write why this is entered by hand'); await shot(p, '13-by-hand');
    await p.fill('#modal-reason', 'Phone battery died'); await p.click('#modal-save-btn'); await until('saved', async () => (await get('competitions/dig')).allAthletes[2].scores.comp1.P?.byHand);
    const s = (await get('competitions/dig')).allAthletes[2].scores.comp1.P; assert.equal(s.averageScore, 8.05); assert.equal(s.tieBreakerScore, 8.025);
    await goto(p, '#judge/check/dig'); await see(p, 'Entered by hand'); await wide(p, 'details'); await shot(p, '14-details');
});
await check('a guest sees the score but no tolerance, Base Score, flags or judging pages', async () => {
    const g = await user('guest'); await g.goto(`${SITE}&c=dig`); await g.locator('#dashboard-page.active').waitFor(); assert.equal(await g.locator('#score-check-btn').isVisible(), false); assert.equal(await g.locator('#om-judge-desk').isVisible(), false);
    assert.doesNotMatch(await g.locator('body').innerText(), /tolerance|base score|superior|\bJ[1-5]\b/i); await goto(g, '#judge/stats'); await g.locator('#login-page.active').waitFor();
});

// ---------- Manual competition ----------
await check('manual competition: scored like a digital one, tolerance warning, Base Score for the organiser only', async () => {
    for (const n of ['scorer', 'owner', 'guest']) P[n] || await user(n);
    for (const n of ['scorer', 'owner']) {
        const p = P[n]; await p.goto(`${SITE}&c=man`); await p.locator('#dashboard-page.active').waitFor(); assert.equal(await p.locator('#judges-btn').isVisible(), false);
        await p.locator(`.group-btn[data-group-key="${G1}"]`).first().click(); await p.locator('.score-btn[data-id="101"][data-type="P"]:visible').first().click();
        if (n === 'scorer') { const m = p.locator('#scoring-modal'); await m.getByRole('button', { name: 'Start timer' }).click(); await p.waitForTimeout(1300); await audit(p, 'manual timer'); phonesOk(); await p.setViewportSize({ width: 390, height: 844 }); await m.getByRole('button', { name: 'Stop: set finished' }).click(); assert.ok(Number(await p.inputValue('#modal-time')) >= 1); }
        for (const [k, v] of Object.entries({ j1: 8, j2: 8.2, j3: 7.8, j4: 8.1, superior: 9, time: 96 })) await p.fill(`#modal-${k}`, String(v));
        await p.locator('#modal-check').getByText('Over the tolerance limit. Tell the Superior Judge before saving.').waitFor(); assert.equal(await p.locator('#modal-check').getByText('Base Score').count(), n === 'owner' ? 1 : 0); await shot(p, `15-manual-${n}`); await wide(p, 'manual');
        await p.click('#modal-save-btn'); await until('manual saved', async () => (await get('competitions/man')).allAthletes[0].scores.comp1.P);
        // The middle two of J2 to J5, less 0.20 for time. The Superior's 9 is left out.
        const s = (await get('competitions/man')).allAthletes[0].scores.comp1.P; assert.equal(s.averageScore, 7.85); noMarks(s);
        assert.deepEqual((await hidden('man')).marks['101|comp1|P'].jScores, [8, 8.2, 7.8, 8.1, 9]);
        assert.deepEqual([s.averageScore, s.tieBreakerScore], [J.toSiteScore([900, 800, 820, 780, 810], 96).averageScore, J.toSiteScore([900, 800, 820, 780, 810], 96).tieBreakerScore]);
        await p.reload(); await p.locator('.score-btn[data-id="101"][data-type="P"]:visible, .group-btn:visible').first().waitFor(); if (!await p.locator('.score-btn[data-id="101"][data-type="P"]:visible').count()) await p.locator(`.group-btn[data-group-key="${G1}"]`).first().click();
        await until('marks are back in the form', async () => { await p.locator('.score-btn[data-id="101"][data-type="P"]:visible').first().click(); return await p.locator('#modal-superior').inputValue() === '9' && await p.locator('#modal-j2').inputValue() === '8.2'; });
    }
    const p = P.scorer; await p.goto(`${SITE}&c=man`); await p.locator('#dashboard-page.active').waitFor(); await p.locator(`.group-btn[data-group-key="${G2}"]`).first().click(); await p.locator('.score-btn[data-id="201"][data-type="P"]:visible').first().click();
    assert.equal(await p.locator('#modal-superior').isVisible(), false); for (const [k, v] of Object.entries({ j1: 8, j2: 8.2, j3: 7.8, j4: 8.1 })) await p.fill(`#modal-${k}`, String(v));
    await p.click('#modal-save-btn'); await until('4 judges', async () => (await get('competitions/man')).allAthletes[3].scores.comp1.P); assert.equal((await get('competitions/man')).allAthletes[3].scores.comp1.P.averageScore, 8.05);
    const g = P.guest; await g.goto(`${SITE}&c=man`); await g.locator('#dashboard-page.active').waitFor(); const clean = async (what) => { const t = await g.locator('body').innerText(); assert.match(t, /7\.850/, what); assert.doesNotMatch(t, /tolerance|base score|superior|\bJ[1-5]\b|8\.20?\b|7\.80?\b/i, what); };
    await g.locator('#dashboard-page').getByText(G1, { exact: true }).locator('visible=true').first().click(); await g.getByText('7.850').locator('visible=true').first().waitFor(); await shot(g, '21-public-results'); await clean('standings');
    await at('competitions/man').set({ competitionState: { [G1]: { live: { team: 'Samarth Vyayam Shala', athleteId: 101, code: 'P', at: Date.now() } } } }, { merge: true }); await g.goto('about:blank'); await g.goto(`${SITE}&c=man&display=panel`); await g.locator('.om-pcard').waitFor(); await clean('big screen'); assert.match(await g.locator('.om-pcard').innerText(), /Final score\s*7\.850\s*Main points\s*8\.050\s*Time\s*1:36\s*Penalty\s*−0\.20/); await shot(g, '21-big-screen');
    // Scores saved by the older site still have their marks in the public document. Any save moves them.
    await at('competitions/man').update({ allAthletes: (await get('competitions/man')).allAthletes.map(a => a.id === 102 ? { ...a, scores: { ...a.scores, comp1: { P: { jScores: [8, 8, 8, 8, 8], superior: 8, time: 80, deductions: 0, timeDeduction: 0, averageScore: 8, tieBreakerScore: 8, timestamp: 1 } } } } : a) });
    const o = P.owner; await o.goto(`${SITE}&c=man`); await o.locator('#dashboard-page.active').waitFor(); await o.locator(`.group-btn[data-group-key="${G1}"]`).first().click(); await o.locator('.score-btn[data-id="103"][data-type="P"]:visible').first().click(); for (const k of ['j1', 'j2', 'j3', 'j4', 'superior']) await o.fill(`#modal-${k}`, '7'); await o.click('#modal-save-btn');
    await until('old marks moved', async () => (await hidden('man'))?.marks['102|comp1|P']); const old = (await get('competitions/man')).allAthletes[1].scores.comp1.P; assert.equal(old.averageScore, 8); noMarks(old);
}, 3);
await check('Admin Unlock keeps a Comp 2, Comp 3 or Best Player card in its own stage', async () => {
    const q = { comp2_all_round: [101], comp3_pole: [101], comp3_rope: [101], comp3_hanging: [] }, c2 = `${G1} (Comp 2)`, c3 = `${G1} (Comp 3)`, done = { formatSubmitted: true, comp2_declared: true, comp3_declared: true, qualifiers: q };
    await comp('unl', 'Pune Unlock Cup', {}, { [G1]: st({ ...done, phase: 'finals_scoring' }), [c2]: st({ ...done, phase: 'comp2_scoring', comp2_locked: true }), [c3]: st({ ...done, phase: 'comp3_scoring', comp3_locked: true }) });
    const p = P.admin || await user('admin', { width: 1100, height: 800 }), S = async (k) => (await get('competitions/unl')).competitionState[k]; await p.goto(`${SITE}&c=unl`); await p.locator('#dashboard-page.active').waitFor();
    for (const [k, n] of [[c2, 2], [c3, 3]]) {
        await p.locator(`.unlock-btn[data-group-key="${k}"]:visible`).click(); await until('unlocked', async () => (await S(k))[`comp${n}_locked`] === false); assert.equal((await S(k)).phase, `comp${n}_scoring`);
        await p.locator(`.group-btn[data-group-key="${k}"]:visible`).first().click(); await p.locator('#finals-scoring-page.active').waitFor(); await p.locator('.score-btn[data-id="101"]:visible').first().waitFor(); await shot(p, `22-unlocked-comp${n}`);
        await p.goto('about:blank'); await p.goto(`${SITE}&c=unl`); await p.locator('#dashboard-page.active').waitFor();
    }
    assert.equal((await S(G1)).phase, 'finals_scoring'); // Comp 1 stays locked
    await comp('unb', 'Pune Best Cup', { type: 'invitational', runComp3: false, bestPlayerCount: 1 }, { 'Best Player - Boys': st({ ...done, phase: 'finals_scoring', comp2_locked: true }) });
    await p.goto('about:blank'); await p.goto(`${SITE}&c=unb`); await p.locator('.unlock-btn[data-group-key="Best Player - Boys"]').click(); await until('best player unlocked', async () => (await get('competitions/unb')).competitionState['Best Player - Boys'].comp2_locked === false); assert.equal((await get('competitions/unb')).competitionState['Best Player - Boys'].phase, 'finals_scoring');
}, 3);

// ---------- Replacement and lock ----------
await check('replacing judges mid-way: the one who marked stays, the other seat changes; a locked category refuses the Superior', async () => {
    const id = 'comp1_R_102', doc = () => get(`competitions/dig/judging/${id}`);
    await scorerOpen(P.scorer, G1, 102, 'R'); await slip(P.j2, id); await mark(P.j2, {}); await submit(P.j2); await until('J2 in', async () => await get(`competitions/dig/judging/${id}/marks/${uids.j2}`));
    const o = P.owner; await o.goto(`${SITE}&c=dig`); await o.locator('#dashboard-page.active').waitFor(); await o.locator('#judges-btn').click(); await o.locator(`[data-cat="${G1}"]`).click();
    for (const [seat, name] of [['J2', 'nitin'], ['J3', 'kavita']]) { await o.locator(`[data-clear="${seat}"]`).click(); await o.locator(`[data-find="${seat}"]`).fill(name); await o.locator('.jd-hit').first().click(); }
    await btn(o, 'Save panel').click(); await until('J3 replaced', async () => (await doc()).seats.J3 === uids.j6); assert.equal((await doc()).seats.J2, uids.j2); assert.equal((await get('competitions/dig/judging/comp1_P_101')).seats.J3, uids.j3, 'a confirmed score keeps its judges');
    await slip(P.j6, id); await P.j6.locator('[data-count]').first().waitFor(); await slip(P.j3, id); await see(P.j3, 'not on the panel');
    await at('competitions/dig').set({ competitionState: { [G1]: { phase: 'finals_scoring' } } }, { merge: true });
    await slip(P.j1, 'comp1_P_102'); await see(P.j1, 'This category is locked'); assert.equal(await btn(P.j1, 'Confirm again').isDisabled(), true);
});

// ---------- Statistics ----------
await check('a supervisor reads statistics; a judge cannot', async () => {
    const p = await user('super', { hash: '#judge/stats' }); await btn(p, 'Sanjay Pawar').waitFor(); await wide(p, 'stats'); await shot(p, '16-stats'); await btn(p, 'Sanjay Pawar').click(); await see(p, 'Gap from the panel, by club'); await see(p, 'Not enough marks'); await wide(p, 'judge page'); await shot(p, '17-judge');
    await btn(p, 'Usual gap from the panel').click(); await p.locator('dialog.jd-sheet').getByText('Arjun Patil').first().waitFor(); await inSheet(p, 'Close').click();
    const [file] = await Promise.all([p.waitForEvent('download'), btn(p, 'Export CSV').click()]); const text = fs.readFileSync(await file.path(), 'utf8'); assert.match(text, /"Judge","Club"/); assert.doesNotMatch(text, /NaN|undefined|bias|cheat/i);
    await goto(P.j2, '#judge/stats'); await see(P.j2, 'Only the admin and Judge Supervisors'); 
    await goto(p, '#judge/check/dig'); await see(p, 'Score details');
});
await check('dark mode and the header', async () => {
    await P.j2.evaluate(() => document.documentElement.classList.add('dark')); await slip(P.j2, 'comp1_P_101'); await P.j2.locator('[data-count]').first().waitFor(); await shot(P.j2, '18-dark-slip');
    await P.j1.evaluate(() => document.documentElement.classList.add('dark')); await slip(P.j1, 'comp1_P_101'); await see(P.j1, 'Average of the middle two'); await shot(P.j1, '19-dark-superior');
    await goto(P.admin, '#judge/stats'); await btn(P.admin, 'Asha Jadhav').waitFor(); await shot(P.admin, '20-desktop');
});
await check('judge, Superior, scorer and statistics screens at phone widths', async () => {
    await Promise.all([
        (async () => { const p = P.j2; await audit(p, 'slip'); await goto(p, '#judge'); await audit(p, 'judge home with athletes'); })(),
        audit(P.j1, 'superior panel'),
        (async () => { const p = P.super; await goto(p, '#judge/stats'); await btn(p, 'Sanjay Pawar').waitFor(); await audit(p, 'statistics with marks'); await btn(p, 'Sanjay Pawar').click(); await see(p, 'Gap from the panel, by club'); await audit(p, 'judge statistics'); await goto(p, '#judge/check/dig'); await see(p, 'Score details'); await audit(p, 'score details'); })(),
        (async () => { const p = P.owner; await goto(p, '#judge/desk/dig/comp1_P_101'); await p.locator('#jd-time').waitFor(); await audit(p, 'desk'); })()
    ]);
    phonesOk();
});
// ---------- Results PDF, header and titles ----------
await check('results PDF: one category or all, marks only when ticked; header and titles fit on phones', async () => {
    const r = (n) => ({ averageScore: n, tieBreakerScore: n, panelSize: 5 }), P1 = 'U-14 / Boys';
    await comp('pdf', 'Young gymnasts: गिरगाव Trophy', { runComp2: false, runComp3: false }, { [P1]: st({ phase: 'finals_scoring' }), [G2]: st() });
    await at('competitions/pdf').update({ allAthletes: kids().map((a, i) => ({ ...a, name: i === 1 ? 'मृगांक पठारे' : a.name, scores: { ...a.scores, comp1: { P: r(8 - i / 10) } }, comp1_totalScore: 8 - i / 10 })) });
    await at('competitions/pdf/private/scores').set({ marks: { '101|comp1|P': { jScores: [8, 8, 8, 8, 7.77], superior: 7.77, final: 8, ts: null } } });
    const p = P.admin || await user('admin', { width: 1100, height: 800 }); await p.goto('about:blank'); await p.goto(`${SITE}&c=pdf`); await p.locator('#dashboard-page.active').waitFor();
    const save = async (b) => { const [d] = await Promise.all([p.waitForEvent('download'), b.click()]), f = path.join(SHOTS || os.tmpdir(), d.suggestedFilename()); await d.saveAs(f); return [d.suggestedFilename(), fs.readFileSync(f)]; }, box = p.locator('#results-pdf'), pages = (b) => (b.toString('latin1').match(/\/Type \/Page\b(?!s)/g) || []).length;
    await p.locator('#results-pdf-btn').click(); await box.getByText('Or download one category').waitFor();
    const [n1, one] = await save(box.getByRole('button', { name: 'Download U-14 / Boys' })), [n2, all] = await save(box.getByRole('button', { name: 'All categories in one PDF' }));
    assert.equal(n1, 'Young gymnasts गिरगाव Trophy - U-14 Boys.pdf'); assert.equal(n2, 'Young gymnasts गिरगाव Trophy - All results.pdf'); assert.equal(one.subarray(0, 5).toString(), '%PDF-'); assert.deepEqual([pages(one), pages(all)], [1, 2]);
    const text = (b) => { let out = ''; for (let i = b.indexOf('stream\n'); i >= 0; i = b.indexOf('stream\n', i + 7)) { try { out += zlib.inflateSync(b.subarray(i + 7)).toString('latin1'); } catch { /* not text */ } } return out; };
    for (const f of [one, all]) { assert.match(text(f), /Arjun Patil/); assert.doesNotMatch(text(f), /7\.77|marks|Do not share/); }
    await p.locator('#results-pdf-marks').check(); const [n3, full] = await save(box.getByRole('button', { name: 'Download U-14 / Boys' })); assert.match(n3, /judges' marks\.pdf$/); assert.match(text(full), /7\.77/); assert.match(text(full), /Do not share/);
    await audit(p, 'results pdf', '#results-pdf'); await p.setViewportSize({ width: 1100, height: 800 }); await box.getByRole('button', { name: 'Close' }).click();
    // The header with a wide font, signed out and signed in, and the titles on the cards.
    for (const x of [p, P.guest || await user('guest')]) {
        await x.goto('about:blank'); await x.goto(SITE); await x.locator('.om-comp__title:visible').first().waitFor();
        for (const wideFont of [false, true]) {
            if (wideFont) await x.addStyleTag({ content: '.om-header * { font-family: Verdana, "DejaVu Sans", sans-serif !important; }' });
            for (let w = 320; w <= 480; w += 6) {
                await x.setViewportSize({ width: w, height: 740 });
                const bad = await x.evaluate(() => [...document.querySelectorAll('.om-header a, .om-header button')].filter(e => e.offsetWidth).flatMap(e => { const b = e.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(e); const tall = !e.querySelector('*') && new Set([...g.getClientRects()].map(q => Math.round(q.top))).size > 1; return tall || b.right > innerWidth + .5 || b.left < -.5 ? [`${e.id || e.textContent.trim()} ${tall ? 'wraps' : `ends at ${Math.round(b.right)}`}`] : []; }));
                assert.deepEqual(bad, [], `${x.who} header at ${w}px${wideFont ? ', wide font' : ''}`);
            }
            if (SHOTS) { await x.setViewportSize({ width: 390, height: 740 }); await shot(x, `h-${x.who}-${wideFont ? 'wide' : 'own'}`); }
        }
        assert.equal(await x.evaluate(() => [...document.querySelectorAll('.om-comp__title')].filter(e => e.offsetWidth && e.scrollHeight > e.clientHeight && e.getClientRects().length && e.textContent.length < 40).length), 0, 'a title is cut off');
    }
    await p.setViewportSize({ width: 1100, height: 800 }); await p.goto('about:blank'); await p.goto(`${SITE}&c=pdf&display=panel`); await p.locator('#om-display.is-open .om-brand__word').waitFor();
    for (const dark of [false, true]) { await p.evaluate(d => document.documentElement.classList.toggle('dark', d), dark); assert.equal(await p.locator('#om-display .om-brand__word').evaluate(e => getComputedStyle(e).color), 'rgb(245, 245, 247)'); }
    await shot(p, '30-big-screen');
}, 2);
// ---------- Regular (invitational) competition ----------
await check('regular competition: 4 judges on pole, 3 on Best Player; middle two and all three', async () => {
    const pole = 'U-14 / Boys / Pole', best = 'Best Player - Boys', a = { ...kid(301, 'Om Salvi', 'Shivaji Akhada', 'Boys'), apparatus: 'pole' }, D = () => get('competitions/reg');
    await comp('reg', 'Pune Regular Cup', { judgingMode: 'judges', type: 'invitational', runComp3: false, bestPlayerCount: 1, groups: [{ ...group('Boys'), r: false }] }, { [pole]: st(), [best]: st({ phase: 'finals_scoring', comp2_declared: true, comp3_declared: true, qualifiers: { comp2_all_round: [301] } }) });
    await at('competitions/reg').set({ allAthletes: [a] }, { merge: true });
    const o = P.owner || await user('owner'), js = []; for (const n of ['j6', 'j7', 'j8', 'j9']) js.push(P[n] || await user(n, { hash: '#judge' }));
    await o.waitForTimeout(1000); await o.goto(`${SITE}&c=reg#judge/assign/reg`);
    for (const [cat, size, want] of [[pole, 4, { a: 4, b: 6, c: 1 }], [best, 3, { a: 1, b: 6, c: 2 }]]) {
        await o.locator(`[data-cat="${cat}"]`).click(); await o.locator(`[data-size="${size}"]`).click();
        for (let i = 0; i < size; i++) { await o.locator(`[data-find="J${i + 1}"]`).fill(JUDGES[5 + i].split(' ')[0]); await o.locator('.jd-hit').first().click(); }
        await btn(o, 'Save panel').click(); let p; await until('panel', async () => p = (await db.collection(`${BASE}/competitions/reg/panels`).get()).docs.map(d => d.data()).find(x => x.category === cat)); assert.equal(p.size, size); console.log(`# ${cat}: required ${JSON.stringify(p.required)}`); assert.deepEqual(p.required, want);
        await until('Superior listed', async () => (await get('competitions/reg/private/judging'))?.superiorUids.includes(uids.j6)); await o.locator('[data-cat=""]').click();
    }
    for (const [stage, size, cat] of [['comp1', 4, pole], ['comp2', 3, best]]) {
        const id = `${stage}_P_301`; await o.goto(`${SITE}&c=reg`); await o.locator('#dashboard-page.active').waitFor(); await o.locator(`.group-btn[data-group-key="${cat}"]`).first().click(); await o.locator('.score-btn[data-id="301"][data-type="P"]:visible').first().click(); await o.locator('#jd-time').waitFor(); await o.fill('#jd-time', '88'); await btn(o, 'Save time').click(); await see(o, 'No time deduction');
        await Promise.all(js.slice(0, size).map(async (p, i) => { await goto(p, `#judge/slip/reg/${id}`); await mark(p, { exe: ['3.00', '3.20', '3.45', '2.50'][i] }); await submit(p); }));
        const s = js[0]; await btn(s, 'Open the panel').click(); await see(s, `${size} of ${size} marks in`); if (size === 3) await see(s, 'With 3 judges there is no tolerance check'); await btn(s, 'Confirm score').click(); await inSheet(s, 'Confirm score').click(); await see(s, 'Confirmed and public');
        const score = (await D()).allAthletes[0].scores[stage].P, marks = await Promise.all(['j6', 'j7', 'j8', 'j9'].slice(0, size).map(async n => (await get(`competitions/reg/judging/${id}/marks/${uids[n]}`)).total)), t = [...marks].sort((x, y) => x - y);
        assert.equal(score.averageScore, Math.round((size === 4 ? (t[1] + t[2]) / 2 : (t[0] + t[1] + t[2]) / 3) * 10) / 1000); assert.equal(score.panelSize, size); noMarks(score); assert.equal((await hidden('reg')).marks[`301|${stage}|P`].jScores.length, size);
    }
}, 2);
// ---------- Phones ----------
await check('phone widths: no sideways scrolling, nothing cut off, no two-line buttons, no text over text', async () => {
    const load = async (p, q) => { await p.goto('about:blank'); await p.goto(SITE + q); await p.waitForFunction(() => window.__omTestSignIn && document.querySelector('.page.active')); await p.waitForTimeout(900); };
    const long = [['Venkatasubramanian Krishnamoorthy', 'Shree Samarth Vyayam Mandir, Dadar'], ['Arjun Patil', 'Shivaji Akhada'], ['Dev Joshi', 'Shree Samarth Vyayam Mandir, Dadar']];
    const sc = (n) => ({ ...J.toSiteScore([800 + n, 810 + n, 790 + n, 805, 815], 96, 10), timestamp: 1000 + n }), full = (n) => ({ P: sc(n), R: sc(n + 1), H: sc(n + 2) });
    const list = long.map(([n, t], i) => ({ ...kid(101 + i, n, t, 'Boys'), scores: { comp1: full(i), comp2: full(i + 2), comp3: full(i + 4) } }));
    const g3 = { ...group('Boys'), h: true }, q = { comp2_all_round: [101, 102, 103], comp3_pole: [101, 102], comp3_rope: [101, 103], comp3_hanging: [102, 103] }, done = { formatSubmitted: true, comp2_declared: true, comp3_declared: true, qualifiers: q, live: { team: long[0][1], athleteId: 101, code: 'P', at: Date.now() } };
    for (const [id, name] of [['big', 'Maharashtra State Mallakhamb Championship 2026'], ['bigd', 'Maharashtra State Digital Championship 2026']]) {
        await comp(id, name, { groups: [g3], ...(id === 'bigd' && { judgingMode: 'judges' }) }, { [G1]: st({ formatSubmitted: true, live: done.live }), [`${G1} (Comp 2)`]: st({ ...done, phase: 'comp2_scoring' }), [`${G1} (Comp 3)`]: st({ ...done, phase: 'comp3_scoring', comp3_locked: true }), 'U-14 / Girls': st({ formatSubmitted: false }) });
        const { athletes, marks } = J.splitMarks(list); await at(`competitions/${id}`).set({ allAthletes: athletes }, { merge: true }); await at(`competitions/${id}/private/scores`).set({ marks }); await at(`competitions/${id}/private/config`).set({ passcode: '1234', scorers: { [E.scorer]: [G1, `${G1} (Comp 2)`] }, scorerEmails: [E.scorer] });
    }
    for (let i = 0; i < 2; i++) await at(`audit_logs/a${i}`).set({ action: 'SCORE_MODIFIED', userId: uids.scorer, userEmail: E.scorer, userName: 'Test Scorer', timestamp: Date.now() - i, competitionId: 'big', competitionName: 'Maharashtra State Mallakhamb Championship 2026', category: `${G1} · Comp 1 · Pole`, athleteId: '101', athleteName: long[0][0], oldValue: '7.800', newValue: '7.850', details: '8 / 8.1 / 8.2 / 7.9 / 8 · time 96' });
    await comp('sb', 'Khelo India Scorebook Championship 2026', { mode: 'scorebook', type: 'scorebook', rankBy: 'overall', teamChampionship: true, teamSize: 5, groups: [g3], teams: [{ id: 't1', name: long[0][1], kind: 'club' }, { id: 't2', name: long[1][1], kind: 'club' }] }, { [G1]: st() });
    await at('competitions/sb').set({ ownerId: uids.admin, allAthletes: long.map(([n, t], i) => ({ ...kid(101 + i, n, t, 'Boys'), scores: { comp1: { P: 8.1, R: 7.955, H: 8 } } })) }, { merge: true });
    await comp('regf', 'Pune Open Registration Cup 2026', { groups: [g3], registrationConfig: { enabled: true, academicYear: 2026, allowMultipleTeams: true, groups: [g3] } }, { [G1]: st() });
    await at('admin_roles/super@example.com').set({ role: 'district_admin', state: 'Maharashtra', district: 'Pune', email: E.super });
    await at(`users/${uids.super}`).set({ role: 'coach', name: 'Test Association', team: 'Test Club', email: E.super, state: 'Maharashtra', district: 'Pune', roster: long.map(([name]) => ({ name, dob: '2013-01-01', gender: 'Boys' })) });
    const jobs = {
        entries: async () => { const p = await user('owner'); await p.goto(`${SITE}&register=regf`); await p.waitForTimeout(2500); await audit(p, 'registration form'); },
        tv: async () => { const p = await open('tv', { width: 1920, height: 1080 }); pages.push(p); await load(p, '&c=big&display=panel'); await p.waitForTimeout(3500); await shot(p, '23-tv'); await p.setViewportSize({ width: 1024, height: 768 }); await load(p, ''); await p.evaluate(code); assert.deepEqual((await p.evaluate(() => window.__phoneAudit())).filter(x => /PAGE|CUT/.test(x)), []); },
        guest: async () => {
            const p = await user('guest'); await load(p, ''); await audit(p, 'guest home'); await p.click('#om-menu-btn').catch(() => { }); await audit(p, 'guest menu', '#om-menu');
            await p.setViewportSize({ width: 375, height: 740 }); await load(p, ''); await p.click('#login-btn'); await audit(p, 'login');
            await load(p, '&c=big'); await audit(p, 'guest competition'); await p.evaluate(() => document.querySelectorAll('#fancy-results-content .hidden').forEach(e => e.classList.remove('hidden'))); await audit(p, 'guest results');
            for (const d of ['board', 'panel']) { await load(p, `&c=big&display=${d}`); await p.evaluate(() => document.querySelector('.om-display').classList.add('is-idle')); await audit(p, `big screen ${d}`, '.om-display'); }
        },
        pages: async () => { const p = await user('pages'); for (const f of ['about', 'med', 'creator', 'contact', 'cookies', 'privacy', 'refunds', 'terms', '404']) { await p.goto(SITE.replace('index', f)); await audit(p, f); } },
        owner: async () => {
            const p = await user('owner'); await load(p, ''); await audit(p, 'organiser home');
            for (const c of ['big', 'bigd']) {
                await load(p, `&c=${c}`); await audit(p, `organiser ${c}`);
                for (const [k, n] of [[G1, 1], [`${G1} (Comp 2)`, 2], [`${G1} (Comp 3)`, 3]]) { await load(p, `&c=${c}`); await p.locator(`.group-btn[data-group-key="${k}"]`).first().waitFor({ state: 'attached' }); await p.evaluate(x => [...document.querySelectorAll('.group-btn')].find(b => b.dataset.groupKey === x).click(), k); await audit(p, `scoring ${c} ${n}`); }
            }
            await load(p, '&c=big#judge/check/big'); await audit(p, 'score details'); await load(p, '&c=bigd#judge/assign/bigd'); await audit(p, 'panels'); await p.locator(`[data-cat="${G1}"]`).click(); await audit(p, 'panel');
            await load(p, ''); await p.evaluate(() => document.getElementById('create-comp-btn').click()); await audit(p, 'new competition');
            await load(p, ''); await p.evaluate(() => document.getElementById('profile-btn').click()); await audit(p, 'coach record');
        },
        scorer: async () => { const p = await user('scorer'); await load(p, '&c=big'); await audit(p, 'scorer competition'); await p.evaluate(x => [...document.querySelectorAll('.group-btn')].find(b => b.dataset.groupKey === x).click(), `${G1} (Comp 2)`); await audit(p, 'scorer scoring'); await p.evaluate(() => document.querySelector('.score-btn:not([disabled])').click()); await audit(p, 'score form', '#scoring-modal'); },
        admin: async () => {
            const p = await user('admin', { width: 1100, height: 800 }); await load(p, ''); await audit(p, 'admin home');
            for (const b of ['inbox', 'players', 'teams', 'users', 'roles', 'archive', 'banner', 'audit']) { await load(p, ''); await p.evaluate(x => document.getElementById(`admin-${x}-btn`).click(), b); await p.waitForTimeout(500); await audit(p, `admin ${b}`); }
            await load(p, '&c=sb'); await audit(p, 'scorebook'); for (const t of await p.evaluate(() => [...document.querySelectorAll('#scorebook-page .om-tabs__tab')].map((b, i) => i))) { await p.evaluate(i => document.querySelectorAll('#scorebook-page .om-tabs__tab')[i]?.click(), t); await audit(p, `scorebook tab ${t}`); }
            await load(p, '&c=big'); await audit(p, 'admin competition');
            for (const id of await p.evaluate(() => [...document.querySelectorAll('.modal-overlay')].map(m => m.id))) { await p.evaluate(x => { document.querySelectorAll('.modal-overlay.active').forEach(m => m.classList.remove('active')); document.getElementById(x).classList.add('active'); }, id); await audit(p, `popup ${id}`, `#${id}`); }
        },
        judge: async () => {
            const p = await user('j1'); await load(p, '#judge'); await audit(p, 'judge home'); await load(p, '#judge/register'); await audit(p, 'judge registration');
        },
        super: async () => { const p = await user('super'); await load(p, '#judge/stats'); await audit(p, 'statistics'); await load(p, ''); await audit(p, 'association home'); await p.evaluate(() => document.querySelector('[data-hub-action="jurisdiction"]').click()); await audit(p, 'association athletes'); }
    };
    for (const n of Object.keys(jobs)) if (!P[n]) P[n] = null;
    await Promise.all(Object.entries(jobs).filter(([n]) => !process.env.OM_ONLY || process.env.OM_ONLY.split(',').includes(n)).map(([n, f]) => f().catch(e => found.set(`${n} stopped: ${e.message.split('\n')[0]}`, []))));
    phonesOk();
}, 4);
// ---------- Player IDs, statistics, clean-up ----------
if (PART === 5 || !PART) {
    const CLUB = 'SAMARTH VYAYAM SHALA', who = (i) => ({ name: `${['Om', 'Dev', 'Yash', 'Neel', 'Arya'][i % 5]} ${['Rao', 'Joshi', 'Pawar', 'Shinde', 'Kale', 'More'][i % 6]}${i > 29 ? 'kar' : ''}`, dob: `2013-0${1 + i % 9}-1${i % 10}`, gender: 'Boys' });
    for (const n of ['club5', 'coach5', 'lead5', 'rohan5']) { E[n] = `${n}@example.com`; await account(n, E[n]); }
    await at(`users/${uids.club5}`).set({ role: 'team', name: CLUB, email: E.club5, state: 'Maharashtra', district: 'Pune', headCoachName: 'Head Coach', address: 'Road', pinCode: '411001', roster: [{ name: 'Rohan Patil', dob: '2013-05-04', gender: 'Boys' }, ...Array.from({ length: 24 }, (_, i) => who(i))] });
    await at(`users/${uids.coach5}`).set({ role: 'coach', name: 'Mina Kadam', fname: 'Mina', lname: 'Kadam', team: CLUB, email: E.coach5, state: 'Maharashtra', district: 'Pune', dob: '1985-01-01' });
    const past = async (id, name, date, scores, time) => at(`competitions/${id}`).set({
        name, organizerName: 'Test', startDate: date, endDate: date, date, ownerId: uids.owner, published: true, isArchived: false, mode: 'invitational', createdAt: new Date(), state: 'Maharashtra', district: 'Pune',
        competitionSettings: { type: 'invitational', groups: [{ ...group('Boys'), r: false }] }, competitionState: { 'U-14 / Boys / Pole': st({ phase: 'finished', comp1_locked: true, status: 'locked', locked: true }) },
        allAthletes: scores.map((s, i) => ({ id: i + 1, name: i === 3 ? 'Rohan Patil' : `Kid ${'ABCDEFGHIJKL'[i]} Test`, team: i % 2 ? CLUB : 'SHIVAJI AKHADA', gender: 'Boys', agegroup: 'U-14', apparatus: 'Pole', ...(i < 3 ? { dob: '2013-01-01' } : {}), scores: { comp1: { P: { averageScore: s, tieBreakerScore: s, baseScore: s + .1, time: i === 3 ? time : 80, timeDeduction: i === 3 && time > 90 ? 0.1 : 0, deductions: 0, jScores: [s, s, s], superior: null, timestamp: 1 } }, comp2: {}, comp3: {} } }))
    });
    await past('old1', 'Ajinkyatara Chashak', '2026-04-17', [7.6, 7.1, 6.8, 8, 6.2, 5.9, 5.5, 5], 84);
    await past('old2', 'Mumbaicha Raja Chashak Invitational 2026', '2026-05-26', [8.85, 8.7, 8.5, 8, 8.4, 8.3, 8.2, 8.1, 7.9], 97);
    await comp('next5', 'Pune Open Cup', { registrationConfig: { enabled: true, academicYear: new Date().getFullYear() } }, { [G1]: st(), [G2]: st() });
    await at('competitions/next5').update({ allAthletes: [], startDate: `${new Date().getFullYear() + 1}-01-20`, endDate: `${new Date().getFullYear() + 1}-01-21` });
    const ids = async () => (await db.collection(`${BASE}/player_ids`).get()).docs.map(d => ({ omId: d.id, ...d.data() }));
    // The club as its coaches see it: the public list with the private part added.
    const clubDoc = async () => { const at = `users/${uids.club5}`, c = await get(at), priv = (await get(`${at}/private/roster`))?.people || {}, asks = (await db.collection(`${BASE}/${at}/requests`).get()).docs.map(d => d.data()); const coaches = (await db.collection(`${BASE}/${at}/coach_requests`).get()).docs.map(d => d.data()); return { ...c, roster: (c.athletes || c.roster || []).map(a => ({ ...a, ...(priv[a.k] || {}) })), pendingRequests: [...asks, ...(c.pendingRequests || [])], coachRequests: [...coaches, ...(c.coachRequests || [])] }; };
    const record = (p) => p.evaluate(() => document.getElementById('profile-btn').click());
    const fits = async (p, what) => { await audit(p, what); await p.setViewportSize({ width: 375, height: 740 }); };
    let rohan;
    await check('a club opens its roster and every athlete has an ID', async () => {
        const p = await user('club5'); await p.locator('#lobby-page.active').waitFor(); await record(p);
        await until('25 IDs', async () => (await ids()).length === 25);
        rohan = (await ids()).find(d => d.name === 'Rohan Patil');
        await p.locator('#user-dash-content').getByText(rohan.omId).waitFor();
        await until('marks on the roster', async () => (await clubDoc()).roster.every(r => r.pid)); assert.equal(JSON.stringify((await clubDoc()).roster).includes('OM-'), false);
        for (const [k, v] of Object.entries({ fname: 'Veer', lname: 'Sawant', dob: '2014-02-03' })) await p.fill(`#new-roster-${k}`, v);
        await p.click('#add-to-roster-btn'); await until('26 IDs', async () => (await ids()).length === 26); await p.waitForTimeout(800); assert.equal((await ids()).length, 26);
        await p.fill('#club-coach-email', E.coach5); await p.locator('[data-club-add] button').click(); await until('coach saved', async () => (await clubDoc()).coachEmails?.length === 1);
        const open = JSON.stringify(await get(`users/${uids.club5}`)); assert.equal(/"dob"|"roster"|"pendingRequests"|20\d\d-\d\d-\d\d/.test(open), false, 'the part everyone can read'); assert.equal((await clubDoc()).roster.filter(r => /^\d{4}-/.test(r.dob)).length, 26); // the older club moved by itself
        await p.evaluate(() => document.querySelectorAll('[data-pid-row] .om-mono').forEach(x => { x.textContent = 'OM-MA-PUN-WWWWWWWWWW'; })); // the widest ID there can be
        await fits(p, 'club roster');
    }, 5);
    const addAthlete = async (p, v) => { for (const [k, x] of Object.entries(v)) if (k === 'gender') await p.selectOption('#new-roster-gender', x); else await p.fill(`#new-roster-${k}`, x); await p.click('#add-to-roster-btn'); };
    await check('another coach adds, corrects and removes an athlete, but cannot change who has access', async () => {
        const p = await user('coach5'); await p.locator('#lobby-page.active').waitFor(); await record(p);
        // Anyone can type an email into their club: nothing happens until the coach says yes.
        await p.locator('[data-club-invite=join]').waitFor(); assert.equal(await p.locator('#club-coaches').count(), 0); await fits(p, 'club invitation'); await p.locator('[data-club-invite=join]').click();
        await p.locator('#club-coaches').waitFor(); await until('accepted', async () => (await get(`users/${uids.coach5}`)).acceptedClubs?.includes(uids.club5));
        await addAthlete(p, { fname: 'isha', lname: 'gore', dob: '2014-06-07', gender: 'Girls' });
        await until('27 IDs', async () => (await ids()).length === 27); const d = (await ids()).find(x => x.name === 'Isha Gore'); assert.equal(d.clubUid, uids.club5);
        await p.locator('#user-dash-content').getByText(d.omId).waitFor(); assert.equal((await clubDoc()).roster.length, 27);
        const act = (n, b) => p.locator('#user-dash-content tr', { hasText: n }).getByRole('button', { name: b }).click();
        await act('Isha Gore', 'Edit'); await p.fill('#new-roster-lname', 'Gorey'); await p.click('#add-to-roster-btn'); await until('corrected', async () => (await clubDoc()).roster.some(r => r.name === 'Isha Gorey') && (await ids()).some(x => x.omId === d.omId && x.name === 'Isha Gorey'));
        await p.locator('#user-dash-content tr', { hasText: 'Isha Gorey' }).waitFor(); await act('Isha Gorey', 'Delete'); await until('removed', async () => (await clubDoc()).roster.length === 26);
        assert.equal((await ids()).length, 27); // two coaches had the club open: nobody got a second ID
        assert.equal(await p.locator('[data-club-add], [data-club-do=remove], [data-club-do=head]').count(), 0); assert.equal(await p.locator('[data-club-do=leave]').count(), 1); await fits(p, 'coach club');
    }, 5);
    await check('a new coach signs up, asks to join a club, and creates their own', async () => {
        const p = await user('lead5'); await p.locator('#profile-page.active').waitFor(); assert.deepEqual(await p.locator('#profile-role option').evaluateAll(o => o.map(x => x.value)), ['', 'coach', 'player']);
        await p.selectOption('#profile-role', 'coach'); for (const [k, v] of Object.entries({ fname: 'Lata', fathername: 'Anil', lname: 'Desai', dob: '1984-05-05' })) await p.fill(`#prof-${k}`, v);
        assert.equal(await p.locator('#prof-team-select').isVisible(), false); await p.selectOption('#prof-gender', 'Girls'); await p.selectOption('#prof-country', 'India'); await p.selectOption('#prof-state', 'Maharashtra'); await p.selectOption('#prof-district', 'Pune'); await p.check('#prof-consent-ok'); await fits(p, 'coach sign-up'); await p.click('#save-profile-btn');
        const find = async (box, name) => { await p.fill(`${box} [data-club-find] input`, name); await p.locator(`${box} [data-club-find] button`).click(); };
        await p.locator('#club-setup').waitFor(); await fits(p, 'club set-up'); await find('#club-setup', 'samarth vyayam  shala'); await p.locator('#club-setup').getByText('This club is already here.').waitFor(); assert.equal(await p.locator('[data-club-create]').count(), 0); await fits(p, 'club already here');
        await p.locator('[data-club-ask]').click(); await until('request', async () => (await clubDoc()).coachRequests?.[0]?.email === E.lead5); await p.locator('#club-setup').getByText('has to say yes').waitFor();
        await find('#club-setup', 'Samarth Vyayam Shal'); await p.locator('#club-setup').getByText('Is it one of these').waitFor(); await fits(p, 'club almost the same');
        await find('#club-setup', "St. John's Mallakhamb & Yoga"); await p.locator('[data-club-create]').click(); await p.locator('#club-coaches').waitFor();
        const id = 'club_ST. JOHN-S MALLAKHAMB - YOGA', mine = () => get(`users/${id}`); await until('the new club is stored', mine); assert.equal((await mine()).headEmail, E.lead5); assert.equal((await mine()).name, "ST. JOHN'S MALLAKHAMB & YOGA");
        await addAthlete(p, { fname: 'Tara', lname: 'Joshi', dob: '2015-02-02', gender: 'Girls' }); await until('28 IDs', async () => (await ids()).length === 28); assert.equal((await ids()).find(d => d.name === 'Tara Joshi').clubUid, id); await fits(p, 'new club');
        // The head coach of the first club lets them in, on a page that is already open.
        const h = P.club5; await h.locator('#club-asks').getByText(E.lead5).waitFor(); await fits(h, 'club requests'); await h.locator('[data-club-do=accept]').click(); await until('let in', async () => (await clubDoc()).coachEmails.includes(E.lead5) && !(await clubDoc()).coachRequests.length);
        await p.locator('#club-switch').waitFor(); await fits(p, 'club switcher'); await p.selectOption('#club-switch', uids.club5); await p.locator('.club-head h4', { hasText: CLUB }).waitFor(); assert.equal(await p.locator('[data-club-add]').count(), 0);
        await until('IDs loaded', () => p.evaluate(() => { const c = [...document.querySelectorAll('[data-pid-row]')]; return c.length > 0 && !c.some(x => x.textContent.includes('Loading')); }));
        await p.locator('[data-club-do=leave]').click(); await until('left', async () => !(await clubDoc()).coachEmails.includes(E.lead5)); await p.locator('.club-head h4', { hasText: 'ST. JOHN' }).waitFor();
        // Hand the new club over, then see that the old head coach is an ordinary coach.
        await p.fill('#club-coach-email', E.coach5); await p.locator('[data-club-add] button').click(); await until('coach added', async () => (await mine()).coachEmails[0] === E.coach5);
        await p.locator('[data-club-do=head]').click(); await until('handed over', async () => (await mine()).headEmail === E.coach5 && (await mine()).coachEmails[0] === E.lead5); await p.locator('[data-club-do=leave]').waitFor(); assert.equal(await p.locator('[data-club-add]').count(), 0);
        await P.coach5.locator('#club-switch').waitFor(); assert.equal((await get(`users/${uids.coach5}`)).role, 'coach');
        await p.goto(SITE); await see(p, "ST. JOHN'S"); assert.equal(await p.evaluate(() => document.getElementById('create-comp-btn').classList.contains('hidden')), false);
    }, 5);
    await check('a club the admin set up in advance waits for its coach; the admin can name a new head coach', async () => {
        E.pre5 = 'pre5@example.com'; await account('pre5', E.pre5); await at(`pre_registered_teams/${E.pre5}`).set({ teamName: 'Advance Club', roster: [{ name: 'Ira Kale' }] });
        const p = await user('pre5'); await p.locator('#profile-page.active').waitFor(); await until('club made', async () => (await get('users/club_ADVANCE CLUB'))?.headEmail === E.pre5); await until('coach chosen', () => p.evaluate(() => document.getElementById('profile-role').value === 'coach')); assert.equal(await get(`users/${uids.pre5}`), undefined);
        const a = await user('admin'); await a.locator('#lobby-page.active').waitFor(); await a.evaluate(() => document.getElementById('admin-teams-btn').click()); const b = a.locator('.edit-admin-team-btn[data-uid="club_ADVANCE CLUB"]'); await b.waitFor(); await b.click(); await a.locator('#admin-team-edit-modal.active').waitFor(); assert.equal(await a.inputValue('#admin-team-edit-email'), E.pre5); await fits(a, 'admin club');
        await a.fill('#admin-team-edit-email', E.lead5); await a.click('#admin-team-edit-save'); await until('new head', async () => (await get('users/club_ADVANCE CLUB')).headEmail === E.lead5);
        // A club somebody created themselves waits for the admin, who was told about it.
        const id = 'club_ST. JOHN-S MALLAKHAMB - YOGA'; assert.equal((await get(`users/${id}`)).confirmed, false); assert.match((await get(`admin_inbox/${uids.lead5}_1`)).message, /New club: ST\. JOHN/);
        await a.goto(SITE); await a.locator('#lobby-page.active').waitFor(); await a.waitForTimeout(800); await a.evaluate(() => document.getElementById('admin-teams-btn').click()); const yes = a.locator(`[data-confirm-club="${id}"]`); await yes.waitFor(); await fits(a, 'club to confirm');
        await yes.click(); await until('confirmed', async () => (await get(`users/${id}`)).confirmed === true); await yes.waitFor({ state: 'detached' });
    }, 5);
    await check("a category name from an organiser never runs as code on the results page", async () => {
        const bad = "x'),window.__ran=1,('", key = `${bad} / Boys`;
        await past('bad5', 'Odd Names Cup', '2026-01-05', [8, 7], 80);
        await at('competitions/bad5').set({ ...(await get('competitions/bad5')), competitionSettings: { type: 'federation' }, competitionState: { [key]: st({ phase: 'finished' }), [G1]: st({ phase: 'finished' }) }, allAthletes: (await get('competitions/bad5')).allAthletes.map((x, i) => ({ ...x, agegroup: i ? 'U-14' : bad, name: i ? '<img src=x onerror=window.__ran=1>' : 'constructor' })), createdAt: { toMillis: 1, seconds: 1 } });
        const g = await open('odd5'); await g.goto(`${SITE}&c=bad5`); await g.locator('[onclick^="toggleAccordion"]').first().waitFor();
        for (const x of await g.locator('[onclick^="toggleAccordion"]').all()) await x.click(); await g.waitForTimeout(500);
        assert.equal(await g.evaluate(() => window.__ran), undefined); await g.locator('[id^="acc-"]:not(.hidden)').first().waitFor(); await at('competitions/bad5').delete(); await g.close();
    }, 5);
    await check('a coach answers players who ask to join; an entry link leads a coach without a club to set one up, then opens the entry', async () => {
        const ask = (n, e) => ({ name: n, dob: '2014-04-04', gender: 'Boys', email: e, requestedAt: 1 }), p = P.coach5; await p.bringToFront(); await p.selectOption('#club-switch', uids.club5).catch(() => { });
        await at(`users/${uids.club5}`).update({ pendingRequests: [ask('Kabir Naik', 'kabir@example.com'), ask('Zed Wrong', 'zed@example.com')] }); const row = (n, b) => p.locator('#user-dash-content tr', { hasText: n }).getByRole('button', { name: b });
        await row('Kabir Naik', 'Approve').click(); await until('approved', async () => (await clubDoc()).roster.some(r => r.email === 'kabir@example.com' && r.pid) && (await clubDoc()).pendingRequests.length === 1);
        await p.locator('#user-dash-content tr', { hasText: 'Kabir Naik' }).getByRole('button', { name: 'Edit' }).waitFor(); await row('Zed Wrong', 'Reject').click(); await until('rejected', async () => (await clubDoc()).pendingRequests.length === 0); assert.equal((await clubDoc()).roster.some(r => r.name === 'Zed Wrong'), false);
        E.solo5 = 'solo5@example.com'; await account('solo5', E.solo5); await at(`users/${uids.solo5}`).set({ role: 'coach', name: 'Uma Rane', fname: 'Uma', lname: 'Rane', email: E.solo5, state: 'Maharashtra', district: 'Pune', dob: '1985-01-01' });
        const q = await user('solo5'); await q.locator('#lobby-page.active').waitFor(); await see(q, 'Set up your club'); await fits(q, 'coach home without a club'); await q.goto(`${SITE}&register=next5`); await q.fill('#club-setup input', 'Solo Akhada'); await q.locator('#club-setup [data-club-find] button').click(); await q.locator('[data-club-create]').click();
        await q.locator('#registration-page.active').waitFor(); await until('club in the entry', () => q.evaluate(() => document.getElementById('reg-club-name').value === 'SOLO AKHADA'));
    }, 5);
    await check('a player signs up: a wrong date of birth is refused, the right one brings the results', async () => {
        const p = await user('rohan5'); await p.locator('#profile-page.active').waitFor(); await p.selectOption('#profile-role', 'player');
        for (const [k, v] of Object.entries({ fname: 'Rohan', fathername: 'Suresh', lname: 'Patil', dob: '2013-05-05', mobile: '9876543210', 'player-id': rohan.omId.toLowerCase() })) if (await p.locator(`#prof-${k}`).count()) await p.fill(`#prof-${k}`, v);
        await p.selectOption('#prof-gender', { index: 1 }).catch(() => { });
        await p.selectOption('#prof-country', 'India'); await p.selectOption('#prof-state', 'Maharashtra'); await p.selectOption('#prof-district', 'Pune').catch(() => { });
        for (const b of await p.locator('#prof-consent input').all()) if (await b.isVisible()) { if (await b.getAttribute('type') === 'checkbox') await b.check(); else await b.fill((await b.getAttribute('type')) === 'email' ? 'parent@example.com' : (await b.getAttribute('type')) === 'tel' ? '9876543210' : 'Suresh Patil'); }
        await p.selectOption('#prof-team-select', CLUB);
        await fits(p, 'sign-up'); await p.click('#save-profile-btn');
        await p.locator('#profile-error').getByText("doesn't match your profile").waitFor(); await fits(p, 'sign-up refused'); assert.equal((await ids()).find(d => d.pid === rohan.pid).claimedBy, null);
        await p.fill('#prof-dob', '2013-05-04'); await p.click('#save-profile-btn');
        await until('claimed', async () => (await ids()).find(d => d.pid === rohan.pid).claimedBy === uids.rohan5);
        await p.locator('#lobby-page.active').waitFor(); await until('club approved', async () => { const u = await get(`users/${uids.rohan5}`); return u.team === CLUB && u.teamStatus === 'approved' && u.omId === rohan.omId; });
        await p.waitForTimeout(1500); await record(p); const s = p.locator('#ps'); await s.waitFor();
        const text = await s.innerText(); for (const t of ['1st of 8', '8th of 9', '1:37']) assert.ok(text.includes(t), `${t} missing in: ${text}`);
        await p.locator('#ps-upcoming').getByText('Pune Open Cup').waitFor(); await fits(p, 'player record');
        await p.locator('.ps-all summary').click(); await fits(p, 'player scores');
        const u = await get(`users/${uids.rohan5}`); assert.equal(u.teamStatus, 'approved');
        if (SHOTS) for (const dark of [false, true]) { await p.emulateMedia({ colorScheme: dark ? 'dark' : 'light' }); await p.evaluate(d => document.documentElement.classList.toggle('dark', d), dark); await p.setViewportSize({ width: 1100, height: 900 }); await p.waitForTimeout(300); await p.addStyleTag({ content: '#main-header, .om-toasts, #om-toasts { display: none !important }' }); await s.screenshot({ path: path.join(SHOTS, `p-stats-${dark ? 'dark' : 'light'}.png`) }); await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(200); await s.screenshot({ path: path.join(SHOTS, `p-stats-m-${dark ? 'dark' : 'light'}.png`) }); }
    }, 5);
    const signUp = async (n, v, club) => { E[n] = `${n}@example.com`; await account(n, E[n]); return signUpHere(await user(n), v, club); };
    const signUpHere = async (p, v, club, timeout = 12000) => {
        await p.locator('#profile-page.active').waitFor({ timeout }); await p.locator('#prof-team-select option').nth(1).waitFor({ state: 'attached', timeout }); await p.selectOption('#profile-role', 'player');
        for (const [k, x] of Object.entries(v)) await p.fill(`#prof-${k}`, x); await p.selectOption('#prof-gender', 'Boys');
        await p.selectOption('#prof-country', 'India'); await p.selectOption('#prof-state', 'Maharashtra'); await p.selectOption('#prof-district', 'Pune'); await p.selectOption('#prof-team-select', club);
        for (const b of await p.locator('#prof-consent input').all()) if (await b.isVisible()) { if (await b.getAttribute('type') === 'checkbox') await b.check(); else await b.fill((await b.getAttribute('type')) === 'email' ? 'parent@example.com' : (await b.getAttribute('type')) === 'tel' ? '9876543210' : 'Anil Test'); }
        await p.click('#save-profile-btn'); await p.locator('#lobby-page.active').waitFor({ timeout }); return p;
    };
    await check('sign-up on a slow, uneven connection: the profile is kept, and each player gets one ID their club can look up', async () => {
        for (const [i, first] of ['Isha', 'Kiran', 'Tejas', 'Neel'].entries()) {
            const n = `slow${i}`; E[n] = `${n}@example.com`; await account(n, E[n]); const p = await user(n); await p.locator('#profile-page.active').waitFor();
            // Every answer from the database comes late, each by a different amount.
            let k = i; await p.route(/google\.firestore/, async r => { await new Promise(t => setTimeout(t, [40, 700, 150, 1100, 300][k++ % 5])); await r.continue().catch(() => { }); });
            await p.reload(); await signUpHere(p, { fname: first, fathername: 'Anil', lname: 'Mane', dob: `2012-05-0${i + 1}` }, CLUB, 40000);
            await until('one ID, open to the club', async () => { const own = (await ids()).filter(d => d.claimedBy === uids[n]); return own.length === 1 && own[0].askedClub === uids.club5 && (await get(`users/${uids[n]}`)).omId; });
            await p.waitForTimeout(1500); const own = (await ids()).filter(d => d.claimedBy === uids[n]); assert.equal(own.length, 1); await p.unrouteAll({ behavior: 'ignoreErrors' });
            await at(`users/${uids.club5}/requests/${uids[n]}`).delete(); await p.context().close(); // the next checks count requests
        }
    }, 5);
    const openClub = async (p) => { await p.goto(SITE); await p.locator('#lobby-page.active').waitFor(); await record(p); await p.locator('#club-coaches').waitFor(); if (await p.locator('#club-switch').count()) await p.selectOption('#club-switch', uids.club5); await p.locator('.club-head h4', { hasText: CLUB }).waitFor(); };
    await check('a player who signs up first gets their own ID; the coach types it and the account is linked', async () => {
        const p = await signUp('aarav5', { fname: 'Aarav', fathername: 'Anil', lname: 'Lele', dob: '2012-03-04' }, 'Other');
        const u = () => get(`users/${uids.aarav5}`), mine = async () => (await ids()).filter(d => d.claimedBy === uids.aarav5); await until('own ID', async () => (await mine()).length === 1); const [d] = await mine();
        assert.equal(d.omId, (await u()).omId); assert.deepEqual([d.clubUid, d.team], ['', '']); await record(p); await p.getByText('Send it only to your coach').waitFor(); await fits(p, 'player with own ID');
        const c = P.coach5; await openClub(c); const add = async (id) => { await c.fill('#club-player-id', id); await c.locator('[data-club-player] button').click(); }, n = (await clubDoc()).roster.length;
        await add('OM-MA-PUN-WRONG2'); await c.locator('#club-player').getByText('was not found').waitFor(); await fits(c, 'add by ID'); assert.equal((await clubDoc()).roster.length, n);
        await add(d.omId.toLowerCase()); await until('on the roster', async () => (await clubDoc()).roster.some(r => r.pid === d.pid)); await c.locator('#user-dash-content tr', { hasText: 'Aarav' }).getByText('Linked to their account').waitFor(); await add(d.omId); await c.waitForTimeout(800); assert.equal((await clubDoc()).roster.length, n + 1);
        await p.goto(SITE); await until('club on the account', async () => (await u()).team === CLUB && (await u()).teamStatus === 'approved'); assert.equal((await ids()).filter(x => x.name.startsWith('Aarav')).length, 1); assert.equal(JSON.stringify((await clubDoc()).roster).includes('OM-'), false);
    }, 5);
    await check('a player already on the roster signs up without the ID: the coach approves, and both IDs belong to one account', async () => {
        const p = await signUp('veer5', { fname: 'Veer', fathername: 'Anil', lname: 'Sawant', dob: '2014-02-03' }, CLUB), old = (await ids()).find(d => d.name === 'Veer Sawant'), n = (await clubDoc()).roster.length;
        await until('request', async () => (await clubDoc()).pendingRequests.some(r => r.pid) && (await ids()).some(d => d.claimedBy === uids.veer5 && d.askedClub === uids.club5)); const own = (await ids()).find(d => d.claimedBy === uids.veer5); assert.equal(old.claimedBy, null);
        const status = async () => (await get(`users/${uids.veer5}`)).teamStatus; assert.equal(await status(), 'pending'); await p.goto(SITE); await p.locator('#lobby-page.active').waitFor(); await p.waitForTimeout(1500); assert.equal(await status(), 'pending');
        const c = P.coach5; await openClub(c); const row = c.locator('#user-dash-content tr', { hasText: 'Already on your roster' }); await row.waitFor(); await fits(c, 'request already on roster'); await row.getByRole('button', { name: 'Approve' }).click();
        await until('linked', async () => (await clubDoc()).roster.some(r => r.pid === own.pid) && !(await clubDoc()).pendingRequests.length); assert.equal((await clubDoc()).roster.length, n);
        const now = await ids(); assert.equal(now.find(d => d.pid === old.pid).claimedBy, uids.veer5); assert.equal(now.find(d => d.pid === own.pid).clubUid, uids.club5); await c.waitForTimeout(1000); assert.equal((await ids()).length, now.length);
        await p.goto(SITE); await until('approved', async () => (await get(`users/${uids.veer5}`)).teamStatus === 'approved');
    }, 5);
    await check('an organiser invites clubs on the website, and a coach answers there', async () => {
        for (const [k, name, district] of [['x1', 'Nashik Akhada', 'Nashik'], ['x2', 'Satara Mandal', 'Satara']]) await at(`users/${k}`).set({ role: 'team', name, headEmail: `${k}@example.com`, coachEmails: [], athletes: [], state: 'Maharashtra', district });
        await at('users/x3').set({ role: 'team', name: 'Nobody Runs This', coachEmails: [], athletes: [], state: 'Maharashtra', district: 'Pune' });
        const INV = async () => Object.fromEntries((await db.collection(`${BASE}/invitations`).get()).docs.map(d => [d.id, d.data().status])), mine = `next5_${uids.club5}`, NAME = (await get(`users/${uids.club5}`)).name;
        const o = await user('owner'); await o.locator('#lobby-page.active').waitFor(); await o.goto('about:blank'); await o.goto(`${SITE}&c=next5`); await o.locator('#dashboard-page.active').waitFor(); await o.waitForTimeout(800);
        const open = async () => { await o.evaluate(() => document.getElementById('setup-registration-btn').click()); await o.locator('#security-code-modal.active').waitFor(); await o.fill('#security-code-input', '1234'); await o.click('#security-code-confirm-btn'); await o.locator('#registration-setup-modal.active').waitFor(); await o.locator('.invite-list li').first().waitFor(); };
        await open(); const row = (n) => o.locator('.invite-list li', { hasText: n }); assert.equal(await row('Nobody Runs This').count(), 0); assert.equal(await o.locator('#invite-send').isDisabled(), true);
        await o.fill('#invite-search', 'nashik'); await until('one club shown', async () => await o.locator('.invite-list li').count() === 1); await o.check('#invite-all'); await o.fill('#invite-search', ''); await row(NAME).locator('input').check(); await audit(o, 'invite clubs', '#registration-setup-modal'); await o.setViewportSize({ width: 1100, height: 900 }); await shot(o, '50-invite');
        await o.getByRole('button', { name: 'Send 2 invitations' }).click(); await until('two invitations', async () => Object.keys(await INV()).length === 2); assert.deepEqual(await INV(), { next5_x1: 'sent', [mine]: 'sent' });
        await row('Nashik').getByRole('button', { name: /Withdraw/ }).click(); await until('withdrawn', async () => Object.keys(await INV()).length === 1);
        const p = P.club5; await p.goto(SITE); const desk = p.locator('#om-desk .invites'); await desk.getByText('Pune Open Cup').waitFor(); assert.equal(await p.locator('.om-desk__entry', { hasText: 'Pune Open Cup' }).count(), 0); await fits(p, 'invitation on the home page'); await shot(p, '51-invited');
        await desk.getByRole('button', { name: 'Not going' }).click(); await until('declined', async () => (await INV())[mine] === 'declined'); await desk.waitFor({ state: 'detached' });
        await o.locator('#close-reg-setup-btn').click(); await open(); await row(NAME).getByText('Not going').waitFor(); await row(NAME).getByRole('button', { name: /Invite/ }).click(); await until('invited again', async () => (await INV())[mine] === 'sent');
        await record(p); await p.locator('#club-invitations').getByText('Pune Open Cup').waitFor(); await fits(p, 'invitation on the club page'); await p.locator('#club-invitations').getByRole('button', { name: 'Enter team' }).click(); await p.locator('#reg-comp-title').getByText('Pune Open Cup').waitFor();
    }, 5);
    await check('a club entry carries the link into the competition, never the ID or date of birth', async () => {
        const p = P.club5 || await user('club5'); await p.goto(`${SITE}&register=next5`); const sel = p.locator('.reg-ath-select').first(); await sel.waitFor({ state: 'attached' }).catch(() => { });
        if (!await sel.count()) await p.evaluate(() => [...document.querySelectorAll('#reg-groups-wrapper button')][0]?.click());
        await sel.selectOption('Rohan Patil|2013-05-04'); await p.check('#reg-consent-ok'); await p.click('#reg-submit-btn'); await p.locator('#reg-form-success').waitFor(); await until('the invitation is answered', async () => (await get(`invitations/next5_${uids.club5}`)).status === 'entered');
        const c = P.coach5; await c.goto(`${SITE}&register=next5`); await c.locator('#reg-club-pick').waitFor(); await c.selectOption('#reg-club-pick', uids.club5); await until('the other coach sees the entry', () => c.evaluate(() => [...document.querySelectorAll('.reg-ath-select')].some(x => x.value === 'Rohan Patil|2013-05-04'))); await fits(c, 'entry by another coach');
        const o = await user('owner'); await o.goto(`${SITE}&c=next5`); await o.locator('#import-entries-btn').waitFor({ state: 'attached' }); await until('import offered', () => o.evaluate(() => !document.getElementById('import-entries-btn').classList.contains('hidden'))); await o.evaluate(() => document.getElementById('import-entries-btn').click()); await o.locator('#import-dialog').waitFor(); await fits(o, 'import list'); await o.locator('#import-dialog [data-import="yes"]').click();
        await until('imported', async () => (await get('competitions/next5')).allAthletes.length === 1); const [a] = (await get('competitions/next5')).allAthletes;
        assert.equal(a.pid, rohan.pid); assert.equal(/OM-|2013-05/.test(JSON.stringify(a)), false);
    }, 5);
    await check("a coach sees the team's statistics, picks an apparatus and opens one athlete", async () => {
        const p = P.club5 || await user('club5'); await p.goto(SITE); await p.locator('#lobby-page.active').waitFor(); await record(p); const box = p.locator('#team-stats'); await box.getByText('Usual gap').first().waitFor();
        const text = await box.innerText(); assert.match(text, /Ajinkyatara Chashak/); assert.match(text, /Rohan Patil/); assert.doesNotMatch(text, /difficulty|combination|execution|main points|base score|\bJ[1-5]\b/i);
        await box.getByRole('button', { name: 'Rohan Patil' }).click(); await box.locator('#ts-one').getByText('Highest').first().waitFor(); await fits(p, 'team statistics');
        if (SHOTS) for (const w of [390, 1100]) { await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(200); await box.screenshot({ path: path.join(SHOTS, `team-${w}.png`) }); }
        if (SHOTS) { await p.evaluate(() => document.documentElement.classList.add('dark')); await box.screenshot({ path: path.join(SHOTS, 'team-dark.png') }); await p.evaluate(() => document.documentElement.classList.remove('dark')); }
        await box.getByRole('button', { name: 'Rohan Patil' }).click(); await box.locator('#ts-one').waitFor({ state: 'detached' });
        // Any organiser can type a club's name: the club leaves such a competition out, and can count it again.
        await box.locator('#ts-comps summary').click(); await box.locator('[data-ts-comp=old1]').click(); await until('left out', async () => (await get(`users/${uids.club5}`)).hiddenComps?.[0] === 'old1'); await box.getByRole('button', { name: 'Count again' }).waitFor(); await fits(p, 'competitions that count');
        await box.locator('[data-ts-comp=old1]').click(); await until('counted again', async () => (await get(`users/${uids.club5}`)).hiddenComps.length === 0);
    }, 5);
    await check('the admin clean-up moves marks and dates out of public data and changes no score', async () => {
        await at('users/oldclub').set({ role: 'team', name: 'OLD CLUB', email: 'oldclub@example.com', roster: [{ name: 'Ojas Bhat', dob: '2012-12-12', gender: 'Boys', email: 'ojas@example.com', pid: 'p_ojas' }, { name: 'Ojas Bhat', dob: '2014-01-02', gender: 'Boys' }], pendingRequests: [{ name: 'Nia Shah', dob: '2013-03-03', gender: 'Girls', email: 'nia@example.com', requestedAt: 1 }] }); await at('link_requests/oldlink').set({ requesterUid: 'x', requesterDob: '2011-11-11', status: 'approved' });
        const before = await get('competitions/old2'), p = await user('admin'); await p.goto(SITE); await p.locator('#lobby-page.active').waitFor(); await p.waitForTimeout(800);
        await p.evaluate(() => document.getElementById('admin-cleanup-btn').click()); await see(p, "9 scores with judges' marks, 3 dates of birth"); await fits(p, 'clean-up');
        const dl = p.waitForEvent('download'); await p.locator('[data-clean=run]').click(); assert.match((await dl).suggestedFilename(), /backup/); await see(p, 'Finished'); await fits(p, 'clean-up done');
        const now = await get('competitions/old2'); assert.equal(/jScores|superior|"dob"/.test(JSON.stringify(now)), false);
        assert.deepEqual(now.allAthletes.map(a => a.scores.comp1.P.averageScore), before.allAthletes.map(a => a.scores.comp1.P.averageScore)); assert.deepEqual(now.competitionState, before.competitionState);
        assert.deepEqual((await get('competitions/old2/private/scores')).marks['1|comp1|P'].jScores, [8.85, 8.85, 8.85]); assert.equal((await get('competitions/old2/private/dobs')).dobs[1], '2013-01-01');
    }, 5);
    await check('the clean-up moved the older club whole, and an outsider can read no date of birth', async () => {
        const c = await get('users/oldclub'), priv = (await get('users/oldclub/private/roster')).people; assert.equal('roster' in c || 'pendingRequests' in c, false);
        assert.deepEqual(c.athletes.map(a => [a.name, a.pid, a.mail, priv[a.k].dob, priv[a.k].email]), [['Ojas Bhat', 'p_ojas', true, '2012-12-12', 'ojas@example.com'], ['Ojas Bhat', undefined, undefined, '2014-01-02', undefined]]);
        assert.equal((await get('users/oldclub/members/ojas@example.com')).k, c.athletes[0].k); const asks = (await db.collection(`${BASE}/users/oldclub/requests`).get()).docs.map(d => d.data()); assert.deepEqual(asks.map(r => [r.name, r.dob]), [['Nia Shah', '2013-03-03']]); assert.equal('requesterDob' in await get('link_requests/oldlink'), false);
        const clubs = (await db.collection(`${BASE}/users`).where('role', '==', 'team').get()).docs.map(d => d.data()); assert.ok(clubs.length > 3); assert.equal(clubs.some(x => 'roster' in x || /"dob"/.test(JSON.stringify(x))), false);
        // A player the club listed by email, under a slightly different name, is recognised at sign-up.
        E.ojas5 = 'ojas@example.com'; await account('ojas5', E.ojas5); const p = await user('ojas5'); await p.locator('#profile-page.active').waitFor(); await until('club offered', () => p.evaluate(() => document.getElementById('prof-team-select').value === 'OLD CLUB' && document.getElementById('prof-lname').value === 'Bhat')); assert.equal(await p.inputValue('#prof-dob'), ''); await fits(p, 'listed player signs up');
        // The admin still sees and corrects a roster, and deletes a club with everything in it.
        const a = P.admin; await a.goto(SITE); await a.locator('#lobby-page.active').waitFor(); await a.evaluate(() => document.getElementById('admin-teams-btn').click()); await a.locator('.edit-admin-team-btn[data-uid="oldclub"]').click(); await a.locator('#admin-team-edit-modal.active').waitFor();
        assert.equal(await a.locator('.admin-roster-dob').first().inputValue(), '2012-12-12'); await a.locator('.admin-roster-email').first().fill('ojas.new@example.com'); await a.click('#admin-team-edit-save'); await until('email changed', async () => (await get('users/oldclub/members/ojas.new@example.com'))?.k === c.athletes[0].k); assert.equal(await get('users/oldclub/members/ojas@example.com'), undefined);
        await until('saved', () => a.evaluate(() => !document.getElementById('admin-team-edit-modal').classList.contains('active'))); await a.locator('.delete-admin-team-btn[data-uid="oldclub"]').click(); await until('deleted', async () => !(await get('users/oldclub')) && !(await get('users/oldclub/private/roster')));
    }, 5);
    await check('no script errors on the new screens', async () => assert.deepEqual(problems, []), 5);
    await check('the new screens fit every phone width', async () => phonesOk(), 5);
}
// ---------- Competition modes, Old Code, scorebook tools, home page ----------
if (PART === 6 || !PART) {
    const load = async (p, q) => { await p.goto('about:blank'); await p.goto(SITE + q); await p.waitForFunction(() => window.__omTestSignIn && document.querySelector('.page.active')); await p.waitForTimeout(900); };
    const found6 = async (name) => (await db.collection(`${BASE}/competitions`).where('name', '==', name).get()).docs[0], row = (p, i = 0) => p.locator('.setup-group-row').nth(i);
    const setup = async (p, mode, name) => {
        await load(p, ''); await p.locator('#create-comp-btn:visible').waitFor(); await p.evaluate(() => document.getElementById('create-comp-btn').click()); await p.locator('#setup-page.active').waitFor();
        await p.fill('#competition-name', name); await p.fill('#organizer-name', 'Test Body'); await p.fill('#competition-start-date', day); await p.fill('#competition-end-date', day); await p.fill('#organizer-passcode', '123456'); await p.fill('#competition-territory-state', 'Maharashtra'); await p.selectOption('#competition-mode', mode);
        if (!await p.locator('.setup-group-row').count()) await p.click('#add-setup-group-btn');
    };
    const create = async (p, name) => { await p.click('#start-comp-btn'); let d; await until(`created ${name}`, async () => d = await found6(name)); return d; };
    let old;
    await check('the form offers exactly three modes, and saves each one as chosen', async () => {
        const p = await user('admin', { width: 1100, height: 900 }); await p.locator('#lobby-page.active').waitFor(); await setup(p, 'federation', 'New Code Cup');
        assert.deepEqual((await p.locator('#competition-mode option').allInnerTexts()).filter(t => !/^(select|choose)/i.test(t.trim())).map(t => t.trim()), ['Federation (New Code of Points)', 'Invitational', 'Federation (Old Code of Points, for School Games)']);
        let s = (await create(p, 'New Code Cup')).data().competitionSettings; assert.deepEqual([s.type, s.code], ['federation', undefined]);
        await setup(p, 'invitational', 'Invitational Cup'); assert.equal(await row(p).locator('.setup-comp3-qual').isVisible(), false); await p.check('#inv-comp3'); assert.equal(await row(p).locator('.setup-comp3-qual').isEnabled(), true); assert.equal(await row(p).locator('.setup-comp2-qual').isVisible(), false);
        await audit(p, 'setup invitational'); await p.setViewportSize({ width: 1100, height: 900 }); await shot(p, '60-setup-invitational');
        s = (await create(p, 'Invitational Cup')).data().competitionSettings; assert.deepEqual([s.type, s.runComp2, s.runComp3, s.groups[0].comp3_qualifiers], ['invitational', false, true, 8]);
        await setup(p, 'federation-old', 'School Cup'); assert.equal(await row(p).locator('.setup-h').isChecked(), false); await audit(p, 'setup old code'); await p.setViewportSize({ width: 1100, height: 900 }); await shot(p, '61-setup-old');
        await p.check('#digital-judging-checkbox'); await row(p).locator('.setup-h').check(); await p.click('#start-comp-btn'); await p.locator('#setup-error').getByText('no combination rules for hanging').waitFor(); assert.equal(await found6('School Cup'), undefined);
        await row(p).locator('.setup-h').uncheck(); old = await create(p, 'School Cup'); s = old.data().competitionSettings; assert.deepEqual([s.type, s.code, s.judgingMode], ['federation', 'old', 'judges']);
    }, 6);
    await check('custom championships of a normal competition: made with it, changed later, and shown with the results', async () => {
        const p = P.admin; await setup(p, 'federation', 'Khelo Cup'); while (await p.locator('.setup-group-row').count() < 3) await p.click('#add-setup-group-btn');
        const box = p.locator('#setup-championships'), said = (l) => l.locator('.champ__groups label:not(.champ__all)').allInnerTexts().then(x => x.map(t => t.trim()));
        await row(p, 1).locator('.setup-gender').selectOption('Girls'); await row(p, 2).locator('.setup-limit').fill('18');
        await box.locator('[data-champ-add=age]').click(); await box.locator('[data-champ-add=gender]').click(); assert.equal(await box.locator('.champ').count(), 3);
        assert.deepEqual(await box.locator('[data-champ-name]').evaluateAll(l => l.map(x => x.value)), ['Overall championship, U-14', 'Overall championship, Boys', 'Overall championship, Girls']);
        await box.locator('[data-champ-add=one]').click(); await p.click('#start-comp-btn'); await p.locator('#setup-error').getByText('Give championship 4 a name').waitFor(); await box.locator('[data-champ-remove="3"]').click();
        await row(p, 2).locator('.setup-limit').fill('16'); assert.deepEqual(await said(box.locator('.champ').nth(1)), ['U-14 Boys', 'U-14 Girls', 'U-16 Boys']); // the ticks follow the age being typed
        await audit(p, 'setup championships'); await p.setViewportSize({ width: 1100, height: 1000 }); await box.scrollIntoViewIfNeeded(); await shot(p, '63-setup-championships');
        const d = await create(p, 'Khelo Cup'), D = async () => (await d.ref.get()).data().competitionSettings.championships;
        assert.deepEqual(await D(), [{ name: 'Overall championship, U-14', groups: [G1, G2] }, { name: 'Overall championship, Boys', groups: [G1, 'U-16 / Boys'] }, { name: 'Overall championship, Girls', groups: [G2] }]);
        const sc = (n) => ({ comp1: { P: { averageScore: n } }, comp2: {}, comp3: {} }); await d.ref.update({ published: true, allAthletes: kids().map((a, i) => ({ ...a, scores: sc([8, 7, 6, 9, 5][i]) })) });
        const g = await user('guestK', { width: 1100, height: 1000, hash: `&c=${d.id}` }); const res = g.locator('#fancy-results-content .champ-result'); await until('three championships', async () => await res.count() === 3);
        const table = (i) => res.nth(i).locator('tbody tr').allInnerTexts().then(l => l.map(t => t.replace(/\s+/g, ' ').trim())); assert.deepEqual(await table(0), ['1 SAMARTH VYAYAM SHALA 19.000', '2 SHIVAJI AKHADA 16.000']); assert.deepEqual(await table(2), ['1 SHIVAJI AKHADA 9.000', '2 SAMARTH VYAYAM SHALA 5.000']);
        await audit(g, 'championship results'); await g.setViewportSize({ width: 1100, height: 1000 }); await shot(g, '64-championship-results');
        // Later: Edit details changes them, and the results follow.
        await load(p, `&c=${d.id}`); await p.locator('#dashboard-page.active').waitFor(); await p.waitForTimeout(500); await p.evaluate(() => document.getElementById('edit-comp-btn').click()); await p.locator('#edit-comp-modal.active').waitFor(); const ed = p.locator('#edit-championships');
        await ed.locator('[data-champ-remove="2"]').click(); await ed.locator('[data-champ-remove="1"]').click(); await ed.locator('[data-champ-name]').fill('Khelo Trophy'); await audit(p, 'edit championships', '#edit-comp-modal'); await p.setViewportSize({ width: 1100, height: 1000 }); await shot(p, '64-edit-championships'); await p.click('#save-comp-edit-btn');
        await until('changed', async () => JSON.stringify(await D()) === JSON.stringify([{ name: 'Khelo Trophy', groups: [G1, G2] }])); await until('one championship', async () => await res.count() === 1); await res.getByText('Khelo Trophy').waitFor();
    }, 6);
    await check('Old Code: 3.40, 1.60 and 5.00, its own boxes, no originality, from the panel to the public score', async () => {
        await comp('oldc', 'School Games Trial', { judgingMode: 'judges', code: 'old' }, { [G1]: st(), [G2]: st() }); const o = await user('owner'); await o.locator('.page.active').first().waitFor(); await o.waitForTimeout(800); await load(o, '&c=oldc#judge/assign/oldc');
        await o.locator(`[data-cat="${G1}"]`).click(); await o.locator('[data-size="3"]').click(); await see(o, '3.40'); await audit(o, 'old code panel');
        const js = []; for (const n of ['j6', 'j7', 'j8']) js.push(await user(n, { hash: '#judge' }));
        for (let i = 0; i < 3; i++) { await o.locator(`[data-find="J${i + 1}"]`).fill(JUDGES[5 + i].split(' ')[0]); await o.locator('.jd-hit').first().click(); }
        await btn(o, 'Save panel').click(); const panels = async () => (await db.collection(`${BASE}/competitions/oldc/panels`).get()).docs.map(d => d.data()); await until('three panels', async () => (await panels()).length === 3); await until('Superior listed', async () => (await get('competitions/oldc/private/judging'))?.superiorUids.includes(uids.j6));
        for (const p of await panels()) assert.deepEqual([p.code, p.required], ['old', J.requiredFor(p.stage, 'old')]);
        for (const app of ['P', 'R']) {
            await load(o, '&c=oldc'); await o.locator(`.group-btn[data-group-key="${G1}"]`).first().click(); await o.locator(`.score-btn[data-id="101"][data-type="${app}"]:visible`).first().click(); await o.locator('#jd-time').waitFor(); await o.fill('#jd-time', '88'); await btn(o, 'Save time').click(); await see(o, 'No time deduction');
            const id = `comp1_${app}_101`, list = J.rulesOf('old').COMBINATION[app], need = J.requiredFor('comp1', 'old');
            await Promise.all(js.map(async (p, i) => {
                await goto(p, `#judge/slip/oldc/${id}`); await until('its own boxes', async () => (await p.locator('[data-tick]').evaluateAll(l => l.map(x => x.dataset.tick))).join() === list.map(x => x.id).join());
                assert.equal(await p.locator('[data-act="orig"]').count(), 0); if (!i) { await audit(p, `old slip ${app}`); await p.setViewportSize({ width: 390, height: 844 }); await shot(p, `62-old-slip-${app}`); }
                for (const k of ['a', 'b', 'c']) for (let n = 0; n < need[k]; n++) await p.locator(`[data-count="${k}"][data-by="1"]`).click();
                for (const x of list) await p.locator(`[data-tick="${x.id}"]`).click();
                await p.fill('#jd-ei', ['5.00', '4.80', '4.90'][i]); await p.locator('#jd-ei').blur(); assert.match(await p.locator('#jd-tot > div').innerText(), [/10\.00/, /9\.80/, /9\.90/][i]); await submit(p);
            }));
            const s = js[0]; await btn(s, 'Open the panel').click(); await see(s, '3 of 3 marks in'); assert.equal(await s.locator('.jd-marks th', { hasText: 'Orig' }).count(), 0); await audit(s, `old panel ${app}`); await btn(s, 'Confirm score').click(); await inSheet(s, 'Confirm score').click(); await see(s, 'Confirmed and public');
            assert.equal((await get('competitions/oldc')).allAthletes[0].scores.comp1[app].averageScore, 9.9);
        }
    }, 6);
    await check('Invitational Comp 3: locking Comp 1 opens a final on that apparatus, and the final decides the medals', async () => {
        const K = 'U-14 / Boys / Pole', F = `${K} (Comp 3)`, a = (id, name, s) => ({ ...kid(id, name, `Team ${name}`, 'Boys'), apparatus: 'Pole', scores: { comp1: { P: { averageScore: s, tieBreakerScore: s, time: 80, timeDeduction: 0, deductions: 0, timestamp: id } }, comp2: {}, comp3: {} } });
        await comp('inv3', 'Shivneri Chashak', { type: 'invitational', runComp2: false, runComp3: true, groups: [{ ...group('Boys'), r: false, comp3_qualifiers: 2 }] }, { [K]: st({ formatSubmitted: true }) }); await at('competitions/inv3').update({ allAthletes: [a(1, 'Asim Rao', 9), a(2, 'Bala Rao', 8), a(3, 'Chetan Rao', 7)] });
        const p = P.admin || await user('admin', { width: 1100, height: 900 }); await p.setViewportSize({ width: 1100, height: 900 }); await load(p, '&c=inv3'); await shot(p, '63-owner-bar'); assert.match(await p.locator('#admin-organizer-info').innerText(), /Organiser\s+Test\s+Owner account/); await audit(p, 'admin competition header'); await p.setViewportSize({ width: 1100, height: 900 });
        await p.locator(`.lock-btn[data-group-key="${K}"]`).first().click(); await p.click('#confirm-modal-confirm-btn');
        await until('final opened', async () => (await get('competitions/inv3')).competitionState[F]); assert.deepEqual((await get('competitions/inv3')).competitionState[K].qualifiers.comp3_pole, [1, 2]);
        await load(p, '&c=inv3'); await p.locator(`.group-btn[data-group-key="${F}"]`).first().click(); await p.locator('.score-btn[data-id="1"]:visible').first().waitFor(); const t = await p.locator('.page.active').innerText(); assert.match(t, /Pole Finalists/i); assert.doesNotMatch(t, /Rope Finalists|Hanging Finalists/i); await audit(p, 'invitational final'); await p.setViewportSize({ width: 1100, height: 900 });
        await at('competitions/inv3').update({ allAthletes: (await get('competitions/inv3')).allAthletes.map(x => x.id === 3 ? x : { ...x, scores: { ...x.scores, comp3: { P: { averageScore: x.id === 1 ? 7 : 8, tieBreakerScore: 8, time: 80, timestamp: 9 } } } }), competitionState: { ...(await get('competitions/inv3')).competitionState, [F]: { ...(await get('competitions/inv3')).competitionState[F], comp3_locked: true, comp3_declared: true } } });
        const g = P.guest || await user('guest'); await load(g, '&c=inv3'); const seen = await g.locator('#dashboard-page').innerText(); assert.ok(seen.includes('Bala Rao'), 'the winner of the final is listed'); await shot(g, '64-inv3-public');
    }, 6);
    await check('scorebook: custom age groups, edit details, scorers, results PDF and archive', async () => {
        const p = P.admin || await user('admin', { width: 1100, height: 900 }); await p.setViewportSize({ width: 1100, height: 900 }); await load(p, ''); await p.locator('#create-scorebook-btn:visible').waitFor(); await p.evaluate(() => document.getElementById('create-scorebook-btn').click()); const m = p.locator('#sb-create-modal');
        for (const [k, v] of Object.entries({ name: 'Mini Book', startDate: day, endDate: day, state: 'Maharashtra', district: 'Pune' })) await m.locator(`[name=${k}]`).first().fill(v);
        assert.equal(await m.getByText('Federation').count(), 0); const r = m.locator('.sb-row'); assert.equal(await r.count(), 1); await r.locator('[data-sb-delrow]').click(); await m.getByRole('button', { name: 'Create & open' }).click(); await m.getByText('Add at least one age group').waitFor(); await m.getByRole('button', { name: 'Add another age group' }).click();
        assert.equal(await m.locator('[name=teamChampionship]').isChecked(), true); assert.equal(await m.locator('.champ').count(), 0); await m.locator('[name=teamSize]').fill('2'); await m.locator('[name=teamCount]').fill('3'); await m.getByRole('button', { name: 'Create & open' }).click(); await m.getByText('at least one apparatus').or(m.getByText("3 scores can't count")).first().waitFor();
        await m.locator('[name=teamCount]').fill('1'); await m.locator('[data-champ-add=one]').click(); await m.locator('[data-champ-name]').fill('Mini shield'); await m.locator('[data-champ-group]').first().check(); assert.match(await m.locator('[data-sb-champ-note]').innerText(), /best 1 of 2 scores/); await r.locator('[name=limit]').fill('9'); await r.locator('[name=custom]').fill('Mini'); await r.locator('[name=app-P]').uncheck(); await r.locator('[name=app-R]').uncheck(); await m.getByRole('button', { name: 'Create & open' }).click(); await m.getByText('at least one apparatus').waitFor();
        await r.locator('[name=app-P]').check(); await r.locator('[name=app-H]').check(); await audit(p, 'scorebook create', '#sb-create-modal'); await p.setViewportSize({ width: 1100, height: 900 }); await shot(p, '65-book-create'); await m.getByRole('button', { name: 'Create & open' }).click();
        await p.locator('#scorebook-page.active').waitFor(); const id = (await found6('Mini Book')).id, D = () => get(`competitions/${id}`); let d = await D(); assert.deepEqual(d.competitionSettings.groups.map(g => [g.prefix, g.limit, g.custom, g.p, g.r, g.h]), [['U', 9, 'Mini', true, false, true]]); { const c = d.competitionSettings; assert.deepEqual([c.teamChampionship, c.championships, c.teamSize, c.teamCount], [true, [{ name: 'Mini shield', groups: ['U-9 Mini / Boys'] }], 2, 1]); }
        await p.locator('[data-sb-tab=setup]').first().click(); const f = p.locator('form[data-sb-form=group]'); await f.locator('[name=prefix]').selectOption('OPEN'); await f.locator('[name=gender]').selectOption('Girls'); await f.locator('[name=app-R]').uncheck(); await f.getByRole('button', { name: 'Add group' }).click();
        await until('group added', async () => (await D()).competitionSettings.groups.length === 2); d = await D(); assert.deepEqual([d.competitionSettings.groups[1].p, d.competitionSettings.groups[1].r], [true, false]); await audit(p, 'scorebook groups'); await p.setViewportSize({ width: 1100, height: 900 }); await shot(p, '66-book-groups');
        const KEY = 'U-9 Mini / Boys'; assert.ok(d.competitionState[KEY], Object.keys(d.competitionState).join()); await at(`competitions/${id}`).update({ published: true, allAthletes: [['a1', 'Asim Rao'], ['a2', 'Bala Rao']].map(([i, name]) => ({ id: i, name, team: 'Shivneri', agegroup: 'U-9 Mini', gender: 'Boys', scores: {} })) });
        await p.locator('[data-comp-act=edit]').click(); await p.locator('#edit-comp-modal.active').waitFor(); assert.equal(await p.locator('#edit-digital-judging').isVisible(), false); await p.fill('#edit-comp-name', 'Mini Book 2026'); await p.selectOption('#edit-comp-level', 'State'); await audit(p, 'scorebook edit', '#edit-comp-modal'); await p.setViewportSize({ width: 1100, height: 900 }); await p.click('#save-comp-edit-btn');
        await until('details saved', async () => (await D()).name === 'Mini Book 2026'); d = await D(); assert.deepEqual([d.level, d.competitionSettings.mode, d.competitionSettings.groups.length], ['State', 'scorebook', 2]);
        await p.locator('[data-comp-act=scorers]').click(); await p.fill('#new-scorer-email', E.scorer); assert.equal(await p.locator(`.scorer-group-cb[value="${KEY} - Rope"]`).count(), 0); await p.locator(`.scorer-group-cb[value="${KEY} - Pole"]`).check(); await p.click('#add-scorer-btn'); await until('scorer saved', async () => (await get(`competitions/${id}/private/config`)).scorerEmails.includes(E.scorer)); await audit(p, 'scorebook scorers', '#manage-scorers-modal'); await p.setViewportSize({ width: 1100, height: 900 }); await p.click('#close-scorers-btn');
        assert.equal(/scorer@/.test(JSON.stringify(await D())), false, 'scorer emails stay private');
        const s = await user('scorer'); await load(s, `&c=${id}`); await s.locator('input[data-ath="a1"][data-app="P"]').waitFor(); assert.deepEqual([await s.locator('input[data-ath="a1"][data-app="H"]').isDisabled(), await s.locator('[data-sb-lock], [data-comp-act], [data-sb-remove], [data-sb-tab=setup], #sb-add').count(), await s.locator('.om-sheet').count()], [true, 0, 1]);
        for (const [i, v] of [['a1', '8.5'], ['a2', '9']]) { const x = s.locator(`input[data-ath="${i}"][data-app="P"]`); await x.fill(v); await x.press('Enter'); await until('scorer score', async () => (await D()).allAthletes.find(a => a.id === i).scores.comp1?.P?.averageScore === Number(v)); } await audit(s, 'scorebook scorer');
        const g = P.guest || await user('guest'); await load(g, `&c=${id}`); await g.locator('#scorebook-page').getByText('Bala Rao').first().waitFor(); assert.equal(await g.locator('[data-comp-act], input[data-sb-score]').count(), 0);
        const over = g.locator('.sb-overall'); await over.getByText('SHIVNERI', { exact: false }).first().waitFor(); assert.match(await over.innerText(), /9\.000/); assert.match(await g.locator('.om-card--team').first().innerText(), /Best 1 of 2 scores/); await audit(g, 'scorebook championships'); await g.setViewportSize({ width: 1100, height: 900 }); await shot(g, '66-book-championships');
        // A full team: the third player is refused, with what to do instead. The settings change it.
        await p.locator('[data-sb-tab=sheet]').first().click(); for (const [k, v] of Object.entries({ fname: 'Chetan', lname: 'Rao', dob: '2019-01-01', team: 'Shivneri' })) await p.fill(`#sb-${k}`, v); await p.selectOption('#sb-group', KEY); await p.click('#sb-add-btn'); await p.locator('#sb-add-msg').getByText('already has 2 players').waitFor(); assert.equal((await D()).allAthletes.length, 2);
        await p.locator('[data-sb-tab=setup]').first().click(); const set = p.locator('form[data-sb-form=settings]'); await set.locator('[name=teamSize]').fill('3'); await set.locator('[name=teamCount]').fill('2');
        await set.locator('[data-champ-add=one]').click(); await set.locator('[data-champ-name="1"]').fill('Everything'); await at(`competitions/${id}`).update({ updatedByTest: 1 }); await p.waitForTimeout(500); assert.equal(await set.locator('[data-champ-name="1"]').inputValue(), 'Everything'); assert.equal(await set.locator('[name=teamCount]').inputValue(), '2'); // a live update keeps what is typed
        await set.getByRole('button', { name: 'Save' }).click(); await set.getByText('Tick the age groups that count for "Everything"').waitFor(); await set.locator('[data-champ-all="1"]').check(); await audit(p, 'scorebook settings'); await p.setViewportSize({ width: 1100, height: 900 }); await shot(p, '66-book-settings'); await set.getByRole('button', { name: 'Save' }).click();
        await until('championship saved', async () => { const c = (await D()).competitionSettings; return c.teamSize === 3 && c.teamCount === 2 && c.championships.length === 2 && c.championships[1].all; }); await until('both on the results page', async () => await g.locator('.sb-overall').count() === 2); await g.locator('.sb-overall').last().getByText('17.500').waitFor();
        await p.locator('[data-comp-act=pdf]').click(); const box = p.locator('#results-pdf'); await box.waitFor(); assert.equal(await box.locator('.rp-marks').isVisible(), false); const dl = p.waitForEvent('download'); await box.locator('[data-pdf=all]').click(); const file = await dl; assert.equal(file.suggestedFilename(), 'Mini Book 2026 - All results.pdf'); if (SHOTS) await file.saveAs(path.join(SHOTS, 'book.pdf')); await box.locator('[data-pdf=close]').click();
        await audit(p, 'scorebook header'); await p.setViewportSize({ width: 1100, height: 900 }); await p.locator('[data-sb-tab=sheet]').first().click(); await shot(p, '67-book');
        await p.locator('[data-comp-act=archive]').click(); await p.locator('#confirm-modal-text').getByText('delete it for good').waitFor(); await p.click('#confirm-modal-confirm-btn'); await until('archived', async () => (await D()).isArchived === true); await p.locator('#lobby-page.active').waitFor();
    }, 6);
    await check('home page: nationals first, then your state with your district ahead, then the rest', async () => {
        const next = `${new Date().getFullYear() + 1}-02-01`, add = async (id, name, o) => { await comp(id, name, {}, { [G1]: st() }); await at(`competitions/${id}`).update({ startDate: next, endDate: next, date: next, ...o }); };
        for (const d of (await db.collection(`${BASE}/competitions`).get()).docs) if (d.id !== 'global_settings') await d.ref.update({ published: false });
        await add('h1', 'Kerala Open', { state: 'Kerala', district: 'Kollam', startDate: day, endDate: day }); await add('h2', 'Nashik Cup', { district: 'Nashik' }); await add('h3', 'Pune Cup', { district: 'Pune' }); await add('h4', 'National Championship', { level: 'National', state: 'Goa', district: 'North Goa' }); await add('h5', 'Old National', { level: 'National', state: 'Goa', startDate: '2020-01-01', endDate: '2020-01-02', date: '2020-01-01' });
        const list = (p) => p.locator('#competition-list').evaluate(l => [...l.children].map(e => e.matches('.om-sec') ? `[${e.textContent}]` : e.querySelector('h2,h3,h4,.om-comp__name')?.textContent.trim()));
        const c = await user('j9'); await at(`users/${uids.j9}`).set({ role: 'coach', name: 'Test Home', fname: 'Test', lname: 'Home', team: 'Test Club', email: E.j9, state: 'Maharashtra', district: 'Pune', dob: '1990-01-01', gender: 'Boys' }); await load(c, ''); await c.locator('.om-sec').first().waitFor();
        assert.deepEqual(await list(c), ['[National and international]', 'National Championship', '[In Maharashtra]', 'Pune Cup', 'Nashik Cup', '[Rest of India]', 'Kerala Open', 'Old National']); await audit(c, 'home sections'); await c.setViewportSize({ width: 1100, height: 900 }); await c.locator('#competition-list').scrollIntoViewIfNeeded(); await shot(c, '68-home');
        const g = P.guest || await user('guest'); await load(g, ''); await g.locator('.om-sec').first().waitFor(); assert.equal((await list(g))[1], 'National Championship'); await g.selectOption('#region-filter-select', 'Kerala'); assert.deepEqual(await list(g), ['[National and international]', 'National Championship', '[In Kerala]', 'Kerala Open']);
    }, 6);
    await check('the changed screens fit every phone width', async () => phonesOk(), 6);
}
// ---------- A whole season, every role ----------
if (PART === 7 || !PART) {
    const load = async (p, q) => { await p.goto('about:blank'); await p.goto(SITE + q); await p.waitForFunction(() => window.__omTestSignIn && document.querySelector('.page.active')); await p.waitForTimeout(900); };
    const click = (p, sel) => p.evaluate(s => document.querySelector(s).click(), sel), yes = async (p) => { await p.locator('#confirm-modal.active').waitFor(); await p.click('#confirm-modal-confirm-btn'); };
    const code = async (p) => { const m = p.locator('#security-code-modal.active'); if (await m.waitFor({ timeout: 900 }).then(() => true, () => false)) { await p.fill('#security-code-input', '123456'); await p.click('#security-code-confirm-btn'); } };
    const card = async (p, cls, key) => { await p.locator(`.${cls}[data-group-key="${key}"]:visible`).first().click(); await code(p); };
    const CLUBS7 = { c7a: 'SHIVNERI AKHADA', c7b: 'RAIGAD AKHADA' }, KIDS = { c7a: ['Aarav Pawar', 'Vihaan Pawar', 'Ishaan Pawar'], c7b: ['Rudra Kadam', 'Atharva Kadam', 'Shaurya Kadam'] };
    for (const n of ['dist7', 'c7a', 'c7b', 'p7']) { E[n] = `${n}@example.com`; await account(n, E[n]); }
    await at(`admin_roles/${E.dist7}`).set({ role: 'district_admin', state: 'Maharashtra', district: 'Pune', email: E.dist7 });
    await at(`users/${uids.dist7}`).set({ role: 'coach', name: 'Pune District Body', fname: 'Pune', lname: 'Body', email: E.dist7, state: 'Maharashtra', district: 'Pune', dob: '1980-01-01' });
    for (const [n, name] of Object.entries(CLUBS7)) await at(`users/${uids[n]}`).set({ role: 'team', name, email: E[n], state: 'Maharashtra', district: 'Pune', headCoachName: 'Head Coach', address: 'Road', pinCode: '411001', roster: KIDS[n].map((k, i) => ({ name: k, dob: `2013-0${i + 1}-11`, gender: 'Boys' })) });
    await at(`users/${uids.p7}`).set({ role: 'player', name: 'Aarav Pawar', fname: 'Aarav', lname: 'Pawar', email: E.p7, state: 'Maharashtra', district: 'Pune', dob: '2013-01-11', gender: 'Boys', team: CLUBS7.c7a, teamStatus: 'approved' });
    let id; const D = () => get(`competitions/${id}`), later = `${new Date().getFullYear() + 1}-03-10`;
    const inv = async (n) => (await get(`invitations/${id}_${uids[n]}`))?.status, regs = async () => (await db.collection(`${BASE}/registrations`).where('competitionId', '==', id).get()).docs;
    const enter = async (n) => { const p = P[n]; await load(p, `&register=${id}`); await p.locator('#reg-groups-wrapper').waitFor(); if (!await p.locator('.reg-ath-select').count()) await click(p, '#reg-groups-wrapper button'); const sel = p.locator('.reg-ath-select'); await sel.first().waitFor({ state: 'attached' }); for (const [i, k] of KIDS[n].entries()) await sel.nth(i).selectOption({ value: `${k}|2013-0${i + 1}-11` }); await p.check('#reg-consent-ok'); await p.click('#reg-submit-btn'); await p.locator('#reg-form-success').waitFor(); await until(`${n} entered`, async () => await inv(n) === 'entered'); };
    /** The places and totals of every table on the results page, and of the PDF, as plain rows. */
    const onSite = (p, key) => p.evaluate(k => { const box = [...document.querySelectorAll('#fancy-results-content [id^="acc-"]')].find(x => x.parentElement.querySelector('h3')?.textContent.trim() === k); return [...box.querySelectorAll('table')].map(t => [...t.tBodies[0].rows].map(r => { const c = [...r.cells].map(x => x.textContent.trim()); return [c[0].replace(/\D/g, ''), c[1], c.at(-1)]; })); }, key);
    const onPdf = async (p, key) => p.evaluate(async ([c, k]) => { const m = await import(new URL('results-pdf.js', location.href).href); return m.categoryTables(c, k).map(t => t.rows.filter(r => /^\d+$/.test(String(r[0]))).map(r => [String(r[0]), r[1], r.at(-1)])); }, [JSON.parse(JSON.stringify({ ...await D(), id })), key]);
    const same = async (p, what) => { await load(p, `&c=${id}`); await p.locator('#fancy-results-content [id^="acc-"]').first().waitFor({ state: 'attached' }); const a = (await onSite(p, G1)).filter(t => t.length), b = (await onPdf(p, G1)).filter(t => t.length); assert.deepEqual(a, b, what); return a; };
    await check('season: a district creates a championship with entries, and invites two clubs', async () => {
        const p = await user('dist7', { width: 1100, height: 900 }); await p.locator('#om-desk [data-hub-action=new-comp]').click(); await p.locator('#setup-page.active').waitFor(); assert.equal(await p.locator('#competition-territory-district').getAttribute('readonly') !== null, true);
        for (const [k, v] of Object.entries({ 'competition-name': 'Pune District Championship', 'organizer-name': 'Pune District Body', 'competition-start-date': later, 'competition-end-date': later, 'organizer-passcode': '123456' })) await p.fill(`#${k}`, v);
        await p.selectOption('#competition-mode', 'federation'); await p.check('#comp2'); await p.check('#comp3'); if (!await p.locator('.setup-group-row').count()) await p.click('#add-setup-group-btn'); await p.locator('#setup-championships [data-champ-add=one]').click(); await p.locator('[data-champ-name]').first().fill('District Shield'); await p.locator('#setup-championships [data-champ-all]').first().check();
        await p.click('#start-comp-btn'); await until('created', async () => { const d = (await db.collection(`${BASE}/competitions`).where('name', '==', 'Pune District Championship').get()).docs[0]; id = d?.id; return id; });
        const c = await D(); assert.deepEqual([c.ownerId, c.organizerRole, c.level, c.district, c.competitionSettings.championships], [uids.dist7, 'district_admin', 'District', 'Pune', [{ name: 'District Shield', all: true }]]);
        await at(`competitions/${id}`).update({ published: true, 'competitionSettings.registrationConfig': { enabled: true, academicYear: new Date().getFullYear() } }); await load(p, `&c=${id}`);
        await click(p, '#setup-registration-btn'); await code(p); await p.locator('.invite-list li').first().waitFor(); for (const n of Object.values(CLUBS7)) await p.locator('.invite-list li', { hasText: n }).locator('input').check(); await p.click('#invite-send'); await until('invited', async () => await inv('c7a') === 'sent' && await inv('c7b') === 'sent');
        await p.selectOption('#reg-entry-changes', 'never'); await audit(p, 'registration settings', '#registration-setup-modal'); await p.setViewportSize({ width: 1100, height: 900 }); await shot(p, '70-registration'); await p.locator('#registration-setup-modal').getByRole('button', { name: /^Save/ }).click(); await until('setting saved', async () => (await D()).competitionSettings.registrationConfig.entryChanges === 'never'); await p.click('#close-reg-setup-btn');
    }, 7);
    await check('season: both clubs enter; an entry the organiser deletes opens the invitation again, without a reload', async () => {
        await Promise.all(Object.keys(CLUBS7).map(async n => { const p = await user(n); await p.locator('#om-desk .invites').getByText('Pune District Championship').waitFor(); await enter(n); }));
        // The organiser said no changes: the entry can be read, not changed. Then yes, although the cutoff date has passed. Then no again, while the form is open.
        const a = P.c7a, set = (v) => at(`competitions/${id}`).update({ 'competitionSettings.registrationConfig.entryChanges': v, 'competitionSettings.registrationConfig.editCutoffDate': '2026-01-01' }), again = async () => { await load(a, `&register=${id}`); await a.locator('.reg-ath-select').first().waitFor({ state: 'attached' }); };
        await again(); await a.locator('#reg-submit-error').getByText('takes no more changes').waitFor(); await a.getByText('Closed for changes').waitFor(); assert.equal(await a.locator('#reg-submit-btn').isDisabled(), true); await audit(a, 'entry closed for changes'); await a.setViewportSize({ width: 375, height: 740 }); await shot(a, '71-entry-closed');
        await set('always'); await again(); assert.equal(await a.locator('#reg-submit-btn').isDisabled(), false); await a.check('#reg-consent-ok'); await set('cutoff'); await a.click('#reg-submit-btn'); await a.locator('#reg-submit-error').getByText('takes no more changes').waitFor(); assert.equal((await regs()).length, 2);
        const o = P.dist7, b = P.c7b; await load(b, ''); await b.locator('#om-desk .invites').getByText('Entry sent').first().waitFor();
        await load(o, `&c=${id}`); await click(o, '#import-entries-btn'); await o.locator('#import-dialog').waitFor(); assert.equal(await o.locator('#import-dialog').getByText('Sent after the cutoff date').count(), 2); await o.locator('#import-dialog li', { hasText: CLUBS7.c7b }).locator('[data-reg-del]').click();
        await until('invitation open again', async () => await inv('c7b') === 'sent'); assert.equal((await regs()).length, 1); assert.equal(await inv('c7a'), 'entered'); await b.locator('#om-desk .invites').getByRole('button', { name: 'Enter team' }).waitFor(); await o.locator('#import-dialog [data-import=no]').click().catch(() => { });
        await enter('c7b'); await load(b, ''); await b.locator('#om-desk .invites').waitFor(); await at(`competitions/${id}`).update({ 'competitionSettings.registrationConfig.enabled': false }); await b.locator('#om-desk .invites').waitFor({ state: 'detached' }); // entries closed: gone at once
        await at(`competitions/${id}`).update({ 'competitionSettings.registrationConfig.enabled': true }); await b.locator('#om-desk .invites').waitFor();
        await load(o, `&c=${id}`); await click(o, '#import-entries-btn'); await o.locator('#import-dialog [data-import="yes"]').click(); await until('imported', async () => (await D()).allAthletes.length === 6);
    }, 7);
    const put = async (stage, marks) => { const c = await D(), all = c.allAthletes.map(a => { const m = marks[a.name]; if (!m) return a; const sc = Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { averageScore: v, tieBreakerScore: v + 0.1, time: 80, timeDeduction: 0, deductions: 0, timestamp: Date.now() }])); return { ...a, scores: { ...a.scores, [stage]: { ...a.scores?.[stage], ...sc } } }; }); await at(`competitions/${id}`).update({ allAthletes: all }); };
    await check('season: a scorer scores Comp 1, the organiser locks it, and the page and the PDF agree', async () => {
        const o = P.dist7, c0 = await D(); await at(`competitions/${id}`).update({ startDate: day, endDate: day, date: day, competitionState: { [G1]: { ...st(), ...c0.competitionState[G1], formatSubmitted: true } } });
        await at(`competitions/${id}/private/config`).set({ scorers: { [E.scorer]: [G1] }, scorerEmails: [E.scorer] }, { merge: true });
        await put('comp1', { 'Aarav Pawar': { P: 8, R: 8 }, 'Vihaan Pawar': { P: 7, R: 7.5 }, 'Ishaan Pawar': { P: 6, R: 6 }, 'Rudra Kadam': { P: 8.2, R: 7.8 }, 'Atharva Kadam': { P: 7.4, R: 7.1 }, 'Shaurya Kadam': { P: 6.5 } });
        const s = await user('scorer'); await load(s, `&c=${id}`); const last = (await D()).allAthletes.find(a => a.name === 'Shaurya Kadam'); await s.locator(`.group-btn[data-group-key="${G1}"]`).first().click(); await s.locator(`.score-btn[data-id="${last.id}"][data-type="R"]:visible`).first().click(); for (const [k, v] of Object.entries({ j1: 7, j2: 7, j3: 7, j4: 7, superior: 7, time: 80 })) await s.fill(`#modal-${k}`, String(v)); await s.click('#modal-save-btn'); await until('scored', async () => (await D()).allAthletes.find(a => a.id === last.id).scores.comp1.R?.averageScore === 7);
        await load(o, `&c=${id}`); await card(o, 'lock-btn', G1); await yes(o); await until('locked', async () => (await D()).competitionState[`${G1} (Comp 2)`]); const t = await same(P.guest || await user('guest'), 'after Comp 1');
        assert.deepEqual(t[1], [['1', CLUBS7.c7b, '44.000'], ['2', CLUBS7.c7a, '42.500']]);
    }, 7);
    await check('season: finals are declared; a corrected Comp 1 score offers to declare them again; the medals follow', async () => {
        const o = P.dist7, g = P.guest, C2 = `${G1} (Comp 2)`, C3 = `${G1} (Comp 3)`; await load(o, `&c=${id}`); assert.equal(await o.locator('.unlock-btn').count(), 0, 'only the admin unlocks');
        await card(o, 'declare-comp2-btn', G1); await yes(o); await until('Comp 2 declared', async () => (await D()).competitionState[G1].comp2_declared); await load(o, `&c=${id}`); await card(o, 'declare-comp3-btn', G1); await yes(o); await until('Comp 3 declared', async () => (await D()).competitionState[G1].comp3_declared);
        await load(o, `&c=${id}`); assert.equal(await o.locator('.declare-comp2-btn, .declare-comp3-btn').count(), 0); let t = await same(g, 'declared'); assert.equal(t.length, 5); assert.deepEqual(t[1][0], ['1', CLUBS7.c7b, '44.000'], 'the team championship still counts Comp 1');
        const a = P.admin || await user('admin', { width: 1100, height: 900 }); await load(a, `&c=${id}`); await a.locator(`.unlock-btn[data-group-key="${G1}"]:visible`).click(); await until('unlocked', async () => (await D()).competitionState[G1].phase === 'comp1_scoring');
        await put('comp1', { 'Vihaan Pawar': { P: 9.5, R: 9.5 } }); await load(o, `&c=${id}`); await card(o, 'lock-btn', G1); await yes(o); await until('locked again', async () => (await D()).competitionState[G1].phase === 'finals_scoring');
        await load(o, `&c=${id}`); await o.getByText('declare Comp 2 again').waitFor(); await card(o, 'declare-comp2-btn', G1); await yes(o); await until('copied again', async () => (await D()).allAthletes.find(x => x.name === 'Vihaan Pawar').scores.comp2.P.averageScore === 9.5); await load(o, `&c=${id}`); await card(o, 'declare-comp3-btn', G1); await yes(o); await until('Comp 3 again', async () => (await D()).allAthletes.find(x => x.name === 'Vihaan Pawar').scores.comp3.R?.averageScore === 9.5);
        await load(o, `&c=${id}`); assert.equal(await o.locator('.declare-comp2-btn, .declare-comp3-btn').count(), 0); await card(o, 'lock-comp2-btn', C2); await yes(o); await until('Comp 2 locked', async () => (await D()).competitionState[C2].comp2_locked); await load(o, `&c=${id}`); await card(o, 'lock-comp3-btn', C3); await yes(o); await until('Comp 3 locked', async () => (await D()).competitionState[C3].comp3_locked);
        t = await same(g, 'locked'); const all = t[2]; assert.deepEqual(all[0], ['1', 'Vihaan Pawar', '19.000']); assert.deepEqual(all.slice(1, 3).map(r => r[2]), ['16.000', '16.000']); assert.deepEqual(t[1][0], ['1', CLUBS7.c7a, '47.000']); // SHIVNERI 16 + 19 + 12
        assert.match(await g.locator('.champ-result').first().innerText(), /District Shield[\s\S]*SHIVNERI AKHADA[\s\S]*47\.000/); await audit(g, 'season results');
        // The admin's edited ranks after Comp 2 change the all-round places only, on the page and in the PDF.
        await load(a, `&c=${id}`); const first = JSON.stringify(t[0]); await a.evaluate(k => [...document.querySelectorAll('.edit-ranks-btn')].find(b => b.dataset.group === k).click(), G1); await a.locator('#edit-ranks-modal.active').waitFor(); const ranks = a.locator('.manual-rank-input'); assert.equal(await ranks.count(), all.length); await ranks.nth(1).fill('2'); await ranks.nth(2).fill('3'); await a.click('#save-ranks-btn'); await until('ranks saved', async () => Object.keys((await D()).competitionState[G1].manualRanks || {}).length > 0);
        t = await same(g, 'edited ranks'); assert.equal(JSON.stringify(t[0]), first, 'Comp 1 keeps its places'); assert.deepEqual(t[2].slice(0, 3).map(r => r[0]), ['1', '2', '3']);
    }, 7);
    await check('season: the player, the coach and the history show the same places; archiving takes it away', async () => {
        const p = await user('p7'); await p.locator('#lobby-page.active').waitFor(); await click(p, '#profile-btn'); const mine = (await db.collection(`${BASE}/player_ids`).where('clubUid', '==', uids.c7a).get()).docs.find(d => d.data().name === 'Aarav Pawar'); const box = p.locator('[data-acc-claim] input'); await box.fill(mine.id); await at(`competitions/${id}`).update({ updatedByTest: 7 }); await p.waitForTimeout(1200); assert.equal(await box.inputValue(), mine.id, 'a live update keeps what is typed'); await p.locator('[data-acc-claim] button').click(); await until('linked', async () => (await mine.ref.get()).data().claimedBy === uids.p7); await p.locator('#ps').getByText('Pune District Championship').first().waitFor(); await audit(p, 'season player');
        const k = P.c7a; await load(k, ''); await click(k, '#profile-btn'); await k.locator('#team-stats').getByText('Pune District Championship').first().waitFor({ state: 'attached' });
        const o = P.dist7; await load(o, `&c=${id}`); await click(o, '#delete-comp-btn'); await code(o); await yes(o); await until('archived', async () => (await D()).isArchived === true);
        const g = P.guest; await load(g, ''); await g.waitForTimeout(600); assert.equal(await g.locator('#competition-list').getByText('Pune District Championship').count(), 0); await load(P.c7b, ''); await P.c7b.waitForTimeout(600); assert.equal(await P.c7b.locator('#om-desk .invites').count(), 0);
    }, 7);
    await check('season: the screens fit every phone width', async () => phonesOk(), 7);
}
await check('no script errors anywhere', async () => assert.deepEqual(problems, []), 0);
console.log('# all passed'); await browser.close(); server.close(); process.exit(0);
