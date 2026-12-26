// judges.js — screens for digital judging: registration, judge home, slip, scorer's desk,
// Superior's confirm, panels, and the organiser's score check. The rules of the sport are in
// judging.js; who may read and write what is enforced in firestore.rules.
// Addresses: #judge, #judge/register, #judge/slip/<comp>/<score>, #judge/desk/<comp>/<score>,
//            #judge/assign/<comp>, #judge/check/<comp>, #judge/stats[/<judge>]
import {
    doc, collection, collectionGroup, getDoc, getDocs, setDoc, updateDoc, deleteDoc, onSnapshot, query, where, limit, runTransaction, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import * as J from "./judging.js";
import * as Accounts from "./accounts.js";
import { esc, clubOf, todayStr, startOf, endOf } from "./hub.js";
import { personName, clubCaps, safeText, cleanDeep, compFrom } from "./names.js";
import * as Stats from "./judge-stats-page.js";
import { timerSlot, paintTimer, stoppedTime, clearTimer } from "./set-timer.js";

let ctx, me = null, supervisor = false, resolveMe, meReady = new Promise(r => { resolveMe = r; });
let offMe = [], route = [], offs = new Map(), view = {}, flushing = false, flushTimer = null;
const page = () => document.getElementById('judging-page');
const $ = (s) => page().querySelector(s);
const APP = { P: 'Pole', R: 'Rope', H: 'Hanging' };
const STAGE = { comp1: 'Comp 1', comp2: 'Comp 2', comp3: 'Comp 3' };
const say = (msg, kind = 'ok') => window.omToast?.(msg, kind);
const pts = J.fmt, ms = (t) => t?.toMillis?.() ?? (typeof t === 'number' ? t : 0);
const base = () => `artifacts/${ctx.appId}/public/data`;
const ref = (...p) => doc(ctx.db, base(), ...p);
const col = (...p) => collection(ctx.db, base(), ...p);
const compRef = (c) => ref('competitions', c);
const scoreRef = (c, s, ...more) => ref('competitions', c, 'judging', s, ...more);
const uid = () => ctx.getUser()?.uid;
const isAdmin = () => ctx.isAdmin();

export const isDigital = (settings) => settings?.judgingMode === 'judges';
/** Judges and supervisors may use the site without a player, coach or club profile. */
export const skipsProfile = async () => { await Promise.race([meReady, new Promise(r => setTimeout(r, 4000))]); return !!me || supervisor; };
export const judge = () => me;

// ---------------------------------------------------------------------
// Start, sign-in, addresses
// ---------------------------------------------------------------------
export function initJudging(c) {
    ctx = c;
    Stats.initStats({ ...c, col, ref, comp: loadComp, supervisor: () => supervisor || isAdmin(), sheet, page, keep, go });
    window.addEventListener('hashchange', () => { if (onRoute()) show(); else if (page().classList.contains('active')) ctx.leave(); });
    window.addEventListener('online', flush);
    const p = page();
    p.addEventListener('click', onClick);
    p.addEventListener('input', onInput);
    p.addEventListener('change', onChange);
    p.addEventListener('submit', onSubmit);
    bindLongPress(p);
    document.getElementById('om-judge-desk').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });
}

/** Follow who is signed in: their judge profile and whether they are a Judge Supervisor. */
export function setUser(user) {
    offMe.forEach(f => f()); offMe = [];
    stop(); me = null; supervisor = false;
    // The last account's marks and statistics leave the screen with it.
    Stats.resetStats(); page().innerHTML = ''; document.querySelectorAll('.jd-sheet').forEach(d => d.dispatchEvent(new Event('cancel', { cancelable: true })));
    meReady = new Promise(r => { resolveMe = r; });
    paintDesk();
    if (!user) { resolveMe(); return; }
    const again = () => { paintDesk(); if (onRoute() && page().classList.contains('active')) render(); };
    let left = user.email ? 2 : 1; const got = () => { if (--left <= 0) resolveMe(); };
    offMe.push(onSnapshot(ref('judges', user.uid), s => { me = s.exists() ? { ...s.data(), uid: user.uid } : null; got(); again(); }, got));
    if (user.email) offMe.push(onSnapshot(ref('judge_supervisors', user.email.toLowerCase()), s => { supervisor = s.exists(); got(); again(); }, got));
    flush();
}

export const onRoute = (hash = location.hash) => /^#judge(\/|$)/.test(hash);
export function go(to = '') { const h = `#judge${to ? `/${to}` : ''}`; if (location.hash === h) show(); else location.hash = h; }
/** Opens the judging page at the current address. */
export function show() {
    if (!ctx.getUser()) { ctx.signIn(); return; }
    const next = location.hash.split('/').slice(1).map(p => { try { return decodeURIComponent(p); } catch (e) { return ''; } });
    if (next.join('/') !== route.join('/')) { stop(); view = {}; window.scrollTo(0, 0); }
    route = next;
    if (!page().classList.contains('active')) ctx.switchPage('judging');
    render();
}
export function stop() { offs.forEach(f => f()); offs.clear(); lastHtml = ''; route = []; view = {}; document.body.classList.remove('jd-bar-on'); }

/** One live listener per key, dropped when the page changes. */
const live = {};
function watch(key, target, take) {
    if (offs.has(key)) return live[key];
    live[key] = undefined;
    // A listener ends at its first error, so it is started again: a judge's page must not stand still on a bad connection.
    const listen = (tries) => {
        const off = onSnapshot(target, s => { if (offs.get(key) !== stop) return; live[key] = take(s); if (view.denied === key) view.denied = ''; render(); }, e => {
            console.warn('judging', key, e.code);
            if (offs.get(key) !== stop) return;
            if (tries) { timer = setTimeout(() => { if (offs.get(key) === stop) end = listen(tries - 1); }, 1500); if (live[key] !== undefined || tries > 2) return; }
            live[key] = live[key] ?? null; view.denied = key; render();
        });
        return off;
    };
    let timer = 0, end = () => { };
    const stop = () => { clearTimeout(timer); end(); };
    offs.set(key, stop);
    end = listen(3);
    return live[key];
}
// Panels, marks and notes come from other people's accounts: their text is cleaned like a competition's.
const read = (d) => ({ ...cleanDeep(d.data()), id: d.id });
const docs = (s) => s.docs.map(read);
const link = (...parts) => esc(parts.map(encodeURIComponent).join('/'));
const watchComp = (c) => watch(`comp:${c}`, compRef(c), s => s.exists() ? compFrom(s) : null);
const watchScore = (c, s) => watch(`score:${c}/${s}`, scoreRef(c, s), d => d.exists() ? read(d) : null);
const loadComp = async (c) => { const s = await getDoc(compRef(c)); return s.exists() ? compFrom(s) : null; };

// ---------------------------------------------------------------------
// Painting: keeps the field you are in, what you typed there, and an open slider drag
// ---------------------------------------------------------------------
let lastHtml = '', dragging = false;
document.addEventListener('pointerdown', e => { if (e.target.type === 'range') dragging = true; });
['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, () => { if (dragging) { dragging = false; setTimeout(render); } }));
function keep(html, bar = '') {
    const p = page(), all = `<div class="jd ${bar ? 'jd--bar' : ''}">${html}</div>${bar ? `<div class="jd-bar"><div>${bar}</div></div>` : ''}`;
    if (all === lastHtml || dragging) return;
    const f = document.activeElement, key = p.contains(f) ? f.dataset.f : null, typed = key && 'value' in f ? f.value : null;
    let sel = null; try { sel = [f.selectionStart, f.selectionEnd]; } catch (e) { }
    lastHtml = all;
    p.innerHTML = all;
    document.body.classList.toggle('jd-bar-on', !!bar);
    const g = key && p.querySelector(`[data-f="${CSS.escape(key)}"]`);
    if (!g) return;
    if (typed !== null && g.tagName === f.tagName && g.type !== 'range' && g.tagName !== 'BUTTON') g.value = typed;
    g.focus({ preventScroll: true });
    try { if (sel?.[0] != null) g.setSelectionRange(...sel); } catch (e) { }
}
const head = (title, sub, seat = '', back = '') => `${back !== null ? `<button class="jd-back" data-go="${esc(back)}">← ${back ? 'Back' : 'Judging'}</button>` : ''}
    <div class="jd-who"><div><h1>${esc(title)}</h1><p>${sub}</p></div>${seat ? `<span class="jd-seat">${esc(seat)}</span>` : ''}</div>`;
const note = (t) => `<p class="jd-note">${t}</p>`;
const card = (inner, title = '', right = '') => `<section class="jd-card">${title ? `<div class="jd-hd"><h2>${title}</h2><span>${right}</span></div>` : ''}${inner}</section>`;
const line = (a, b, cls = '') => `<div class="jd-line ${cls}"><span>${a}</span><b>${b}</b></div>`;
const wait = () => keep(note('Loading…'));

/** A small dialog. Resolves with the pressed button's value, or null. `fields` are read back in `values`. */
export function sheet(title, inner, buttons = [['ok', 'Close', 'ghost']]) {
    return new Promise(done => {
        const d = document.createElement('dialog');
        d.className = 'jd-sheet';
        d.innerHTML = `<h2>${esc(title)}</h2><div class="jd-sheet__body">${inner}</div><div class="jd-sheet__acts">${buttons.map(([v, t, k]) => `<button value="${v}" class="om-btn om-btn--${k || 'ghost'}">${esc(t)}</button>`).join('')}</div>`;
        const end = (v) => { const values = Object.fromEntries([...d.querySelectorAll('[name]')].map(i => [i.name, i.type === 'checkbox' ? i.checked : i.value.trim()])); d.close(); d.remove(); done(v ? { action: v, values } : null); };
        d.addEventListener('click', e => { const b = e.target.closest('.jd-sheet__acts button'); if (b) end(b.value === 'cancel' ? null : b.value); else if (e.target === d) end(null); });
        d.addEventListener('cancel', e => { e.preventDefault(); end(null); });
        document.body.append(d);
        d.showModal();
    });
}

function render() {
    if (!ctx || !page().classList.contains('active') && !onRoute()) return;
    if (!ctx.getUser()) return;
    const [name = '', a, b] = route;
    ({ '': home, register, slip: () => slip(a, b), desk: () => desk(a, b), assign: () => assign(a), check: () => check(a), stats: () => Stats.render(a) }[name] || home)();
}

// ---------------------------------------------------------------------
// Lobby card
// ---------------------------------------------------------------------
export function paintDesk() {
    const el = document.getElementById('om-judge-desk');
    if (!el) return;
    const user = ctx?.getUser(), stats = user && (supervisor || isAdmin());
    el.hidden = !user;
    if (!user) return;
    el.innerHTML = `<div><strong>${me ? `Judge: ${esc(me.name)}` : 'Are you a judge?'}</strong>${me?.verified ? ' <span class="jd-ok">Verified</span>' : ''}</div>
        <div class="jd-acts">${me ? '<button class="om-btn om-btn--primary om-btn--sm" data-go="">Open judging</button>' : '<button class="om-btn om-btn--ghost om-btn--sm" data-go="register">Register as a judge</button>'}
        ${stats ? '<button class="om-btn om-btn--ghost om-btn--sm" data-go="stats">Judge statistics</button>' : ''}</div>`;
}

// ---------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------
function register() {
    if (me && view.contact === undefined) {
        view.contact = null;
        getDoc(ref('judges', uid(), 'private', 'contact')).then(s => { view.contact = s.exists() ? s.data() : {}; lastHtml = ''; render(); }, () => { view.contact = {}; render(); });
    }
    if (me && !view.contact) return wait();
    const p = ctx.getProfile() || {}, v = me || { name: ['player', 'coach'].includes(p.role) ? p.name || '' : ctx.getUser().displayName || '', state: p.state || '', district: p.district || '', club: p.role === 'team' ? p.name : p.team || '' };
    const f = (id, label, value, extra = '') => `<label class="jd-field">${label}<input class="om-input" name="${id}" data-f="${id}" value="${esc(value || '')}" ${extra}></label>`;
    keep(`${head(me ? 'Your judge details' : 'Register as a judge', 'This is added to your account. It does not replace your player, coach or club profile.', '', '')}
        <form class="jd-card jd-form" data-form="register">
            ${f('name', 'Full name', v.name, 'required maxlength="100" autocomplete="name"')}
            ${f('phone', 'Phone', view.contact?.phone, 'required type="tel" maxlength="20" autocomplete="tel" pattern="[0-9+ \\(\\)\\-]{7,20}" title="7 to 20 digits"')}
            ${f('state', 'State', v.state, 'required list="om-state-list" maxlength="60"')}
            ${f('district', 'District', v.district, 'required maxlength="60"')}
            ${f('club', 'Club (write "No club" if you have none)', v.club, 'required maxlength="120"')}
            ${f('certificate', 'Judge qualification or certificate number (optional)', view.contact?.certificate, 'maxlength="80"')}
            ${note('Only you and the admin can see your phone and certificate number. Organisers see your name, state, district and club. An organiser has to put you on a panel before you can mark anyone.')}
            ${me?.verified ? note('Changing your name, club, district or state removes the Verified badge until the admin checks it again.') : ''}
            <button class="om-btn om-btn--primary om-btn--block" ${view.saving ? 'disabled' : ''}>${me ? 'Save' : 'Register'}</button>
        </form>`);
}
async function saveRegistration(form) {
    const d = Object.fromEntries(new FormData(form));
    const name = personName(d.name), club = /^no club$/i.test(d.club.trim()) ? 'No club' : clubCaps(d.club);
    if (name.length < 2) return say('Enter your full name.', 'error');
    const isNew = !me;
    try {
        await setDoc(ref('judges', uid()), {
            uid: uid(), name, state: safeText(d.state).trim(), district: safeText(d.district).trim(), club,
            verified: !!me?.verified && me.name === name && me.club === club && me.state === safeText(d.state).trim() && me.district === safeText(d.district).trim(), registeredAt: me?.registeredAt || serverTimestamp(), updatedAt: serverTimestamp()
        });
        await setDoc(ref('judges', uid(), 'private', 'contact'), { phone: safeText(d.phone).trim(), certificate: safeText(d.certificate).trim(), email: ctx.getUser().email || '', updatedAt: serverTimestamp() });
        say(isNew ? 'You are registered as a judge.' : 'Saved.');
        ctx.onRegistered();
        go('');
    } catch (e) { console.error(e); say('Your details were not saved. Check your connection and try again.', 'error'); }
}

// ---------------------------------------------------------------------
// Categories, stages and athletes of a competition
// ---------------------------------------------------------------------
const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : 'Unknown';
const isInv = (comp) => comp.competitionSettings?.type === 'invitational';
/** Which Code of Points a competition is judged by. A missing value is the new one. */
const codeOf = (comp) => comp.competitionSettings?.code === 'old' ? 'old' : 'new';
export function categoryOf(comp, a, stage) {
    if (!isInv(comp)) return `${a.agegroup} / ${a.gender}`;
    return stage === 'comp2' ? `Best Player - ${a.gender}` : `${a.agegroup} / ${a.gender} / ${cap(a.apparatus)}`;
}
/** competitionState entry that holds this stage's lock and "now performing". */
// Best Player finals keep their own category; every Comp 3, invitational ones too, has a " (Comp 3)" entry.
const stateKey = (comp, category, stage) => stage === 'comp1' || (isInv(comp) && stage === 'comp2') ? category : `${category} (${STAGE[stage]})`;
export function isStageLocked(comp, category, stage) {
    const st = comp.competitionState?.[stateKey(comp, category, stage)];
    if (!st) return false;
    return stage === 'comp1' ? st.phase !== 'comp1_scoring' : st[`${stage}_locked`] === true;
}
function stagesOf(comp, category) {
    if (category.startsWith('Best Player')) return ['comp2'];
    const s = comp.competitionSettings || {};
    return isInv(comp) ? ['comp1', s.runComp3 && 'comp3'].filter(Boolean) : ['comp1', s.runComp2 && 'comp2', s.runComp3 && 'comp3'].filter(Boolean);
}
function appsOf(comp, category) {
    if (category.startsWith('Best Player')) return ['P', 'R', 'H'];
    if (isInv(comp)) return [Object.keys(APP).find(k => category.endsWith(` / ${APP[k]}`))].filter(Boolean);
    const s = comp.competitionSettings || {}, g = (s.groups || s.registrationConfig?.groups || []).find(x => Accounts.groupKeyOf(x) === category);
    if (g) return ['P', 'R', 'H'].filter(k => g[k.toLowerCase()] && J.rulesOf(codeOf(comp)).COMBINATION[k]);
    return ['P', 'R', ...((comp.allAthletes || []).some(a => categoryOf(comp, a, 'comp1') === category && ctx.hanging(a, s)) && codeOf(comp) === 'new' ? ['H'] : [])];
}
function athletesOf(comp, category, stage, app) {
    const all = comp.allAthletes || [], q = comp.competitionState?.[stateKey(comp, category, stage)]?.qualifiers || {};
    if (stage === 'comp1') return all.filter(a => categoryOf(comp, a, 'comp1') === category);
    const ids = (stage === 'comp2' ? q.comp2_all_round : q[`comp3_${APP[app].toLowerCase()}`]) || [];
    return ids.map(id => all.find(a => String(a.id) === String(id))).filter(Boolean);
}
const categoriesOf = (comp) => [...new Set([...(comp.allAthletes || []).map(a => categoryOf(comp, a, 'comp1')), ...Object.keys(comp.competitionState || {}).filter(k => !/ \(Comp [23]\)$/.test(k))])]
    .filter(k => comp.competitionState?.[k] || (comp.allAthletes || []).some(a => categoryOf(comp, a, 'comp1') === k)).sort();
const catTitle = (c) => esc(Accounts.groupTitle(c));
const scoreId = (stage, app, athleteId) => `${stage}_${app}_${athleteId}`;
const panelIdOf = (stage, app, category) => `${stage}_${app}_${category.replace(/\s*\/\s*/g, '~').replace(/\s+/g, '_')}`;
const panelFor = (panels, category, stage, app) => panels.find(p => p.category === category && p.stage === stage && p.apparatus === app) || panels.find(p => p.category === category && p.stage === stage && p.apparatus === 'ALL');
const seatOf = (d, id = uid()) => J.SEATS(5).find(s => d.seats?.[s] === id);

// ---------------------------------------------------------------------
// Marks waiting on this device. A mark is "Submitted" only once the server has it.
// ---------------------------------------------------------------------
const boxKey = (kind, c, s) => `om-judge:${uid()}:${kind}:${c}:${s}`;
const box = {
    get(kind, c, s) { try { return JSON.parse(localStorage.getItem(boxKey(kind, c, s))); } catch (e) { return null; } },
    set(kind, c, s, v) { try { localStorage.setItem(boxKey(kind, c, s), JSON.stringify({ ...v, kind, c, s })); } catch (e) { say('This device could not save your draft. Do not close the page before you submit.', 'error'); } },
    drop(kind, c, s) { localStorage.removeItem(boxKey(kind, c, s)); },
    waiting() { return Object.keys(localStorage).filter(k => k.startsWith(`om-judge:${uid()}:`)).map(k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }).filter(x => x?.send); }
};
const timed = (p, t = 15000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no({ code: 'unavailable' }), t))]);

/** Sends one mark. Reads first, so a mark that did arrive before the line dropped is not sent twice. */
async function sendMark(x) {
    await runTransaction(ctx.db, async tx => {
        const mine = scoreRef(x.c, x.s, 'marks', uid());
        if ((await tx.get(mine)).exists()) return;
        const j = (await tx.get(scoreRef(x.c, x.s))).data();
        const pRef = ref('competitions', x.c, 'panels', j.panelId), p = (await tx.get(pRef)).data();
        if (!p?.marked) tx.update(pRef, { marked: true });
        tx.set(mine, { ...J.buildMark(x, j.required, j.apparatus, j.code), judgeUid: uid(), competitionId: x.c, scoreId: x.s, at: serverTimestamp() });
    });
}
async function sendChange(x) {
    await runTransaction(ctx.db, async tx => {
        const cRef = scoreRef(x.c, x.s, 'changes', x.id);
        const j = (await tx.get(scoreRef(x.c, x.s))).data();
        if (!j.panelSeenAt) throw { code: 'not-yet' };
        if ((await tx.get(cRef).catch(() => null))?.exists()) return;
        tx.set(cRef, { judgeUid: uid(), superiorUid: j.superiorUid, kind: 'request', status: 'pending', old: x.old, mark: J.buildMark(x, j.required, j.apparatus, j.code), reason: x.reason, afterSeen: false, at: serverTimestamp(), competitionId: x.c, scoreId: x.s });
    });
}
export async function flush() {
    clearTimeout(flushTimer);
    if (flushing || !uid()) return;
    flushing = true;
    for (const x of box.waiting()) {
        if (!navigator.onLine) break;
        try {
            await timed(x.kind === 'mark' ? sendMark(x) : sendChange(x));
            box.drop(x.kind, x.c, x.s);
            // It is in: the slip must not look open again while the page waits to hear the same from the server.
            if (x.kind === 'mark') { const k = `mark:${x.c}/${x.s}`, sc = live[`score:${x.c}/${x.s}`]; if (sc && offs.has(k) && !live[k]) live[k] = { ...J.buildMark(x, sc.required, sc.apparatus, sc.code), judgeUid: uid() }; }
            if (!(route[0] === 'slip' && route[2] === x.s)) say(x.kind === 'mark' ? `Submitted: ${x.name}.` : `Change request sent: ${x.name}.`); // the open slip says so itself
        } catch (e) {
            console.warn('send', e.code || e);
            // Only a clear "no" from the server ends the wait. The draft stays on the device.
            if (['permission-denied', 'not-found', 'invalid-argument', 'failed-precondition'].includes(e.code) || e instanceof TypeError) {
                box.set(x.kind, x.c, x.s, { ...x, send: false, refused: true });
                say(`${x.name}: the server did not accept this. You may have been replaced, or the score is already confirmed.`, 'error');
            }
        }
        render();
    }
    flushing = false;
    if (uid() && box.waiting().length) flushTimer = setTimeout(flush, 6000);
}

// ---------------------------------------------------------------------
// Judge home
// ---------------------------------------------------------------------
// Any organiser can put any registered judge on a panel, so a judge can put a competition away on this device.
const hideKey = () => `om-judge-hidden:${uid()}`;
const hiddenComps = () => { try { const l = JSON.parse(localStorage.getItem(hideKey())); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
function home() {
    const user = uid();
    if (!me) {
        keep(`${head('Judging', 'Register once, then organisers can put you on a panel.', '', null)}<button class="om-btn om-btn--primary om-btn--block" data-go="register">Register as a judge</button>
            ${supervisor || isAdmin() ? '<button class="om-btn om-btn--ghost om-btn--block jd-gap" data-go="stats">Judge statistics</button>' : ''}<button class="om-btn om-btn--ghost om-btn--block jd-gap" data-act="exit">Back to competitions</button>`);
        return;
    }
    const panels = watch('panels', query(collectionGroup(ctx.db, 'panels'), where('judgeUids', 'array-contains', user), limit(500)), docs);
    if (panels === undefined) return wait();
    const compIds = [...new Set((panels || []).map(p => p.competitionId))];
    // A competition that was put away is not opened, so whoever added this judge costs them nothing more.
    const away = hiddenComps(), wanted = compIds.filter(c => view.all || !away.includes(c)), loading = wanted.some(c => watchComp(c) === undefined);
    const mineNow = wanted.map(watchComp).filter(Boolean).filter(c => isDigital(c.competitionSettings) && !c.isArchived);
    const comps = mineNow, put = compIds.length - wanted.length;
    const today = todayStr(), isToday = (c) => startOf(c) <= today && endOf(c) >= today;
    comps.sort((x, y) => isToday(y) - isToday(x) || endOf(y).localeCompare(endOf(x)));
    const open = comps.find(c => c.id === view.comp) || comps[0];
    let body = '';
    if (!open) body = note(loading ? 'Loading your competitions…' : 'You are not on a panel yet. When an organiser adds you, the category shows here by itself.');
    else {
        // One broken competition must not take the page away from the others.
        try { body = homeComp(open, panels.filter(p => p.competitionId === open.id)); }
        catch (e) { console.error('Competition', open.id, e); body = note('This competition could not be shown. Its organiser has to correct it.'); }
        body += `<div class="jd-acts"><button class="om-link" data-hide="${esc(open.id)}">${away.includes(open.id) ? 'Show this competition again' : 'I am not judging here: hide it'}</button></div>`;
    }
    if (put) body += `<div class="jd-acts"><button class="om-link" data-act="show-hidden">Show ${put} hidden competition${put === 1 ? '' : 's'}</button></div>`;
    keep(`${head('Judging', `${esc(me.name)}${me.verified ? ' · <span class="jd-ok">Verified</span>' : ''}`, '', null)}
        ${comps.length > 1 ? `<label class="jd-field">Competition<select class="om-input" data-f="comp" data-pick="comp">${comps.map(c => `<option value="${esc(c.id)}" ${c === open ? 'selected' : ''}>${esc(c.name)}${isToday(c) ? ' (today)' : ''}</option>`).join('')}</select></label>` : ''}
        ${body}<div class="jd-acts jd-foot"><button class="om-link" data-go="register">My judge details</button>${supervisor || isAdmin() ? '<button class="om-link" data-go="stats">Judge statistics</button>' : ''}<button class="om-link" data-act="exit">Back to competitions</button></div>`);
}
function homeComp(comp, panels) {
    const user = uid(), c = comp.id;
    const scores = watch(`mine:${c}`, query(col('competitions', c, 'judging'), where('judgeUids', 'array-contains', user)), docs) || [];
    const marks = watch(`marks:${c}`, query(collectionGroup(ctx.db, 'marks'), where('judgeUid', '==', user), where('competitionId', '==', c)), docs) || [];
    const asked = watch(`asked:${c}`, query(collectionGroup(ctx.db, 'changes'), where('judgeUid', '==', user), where('competitionId', '==', c)), docs) || [];
    const waitingOnMe = panels.some(p => p.superiorUid === user) ? watch(`super:${c}`, query(collectionGroup(ctx.db, 'changes'), where('superiorUid', '==', user), where('competitionId', '==', c)), docs) || [] : [];
    const rows = [];
    panels.forEach(p => (p.apparatus === 'ALL' ? appsOf(comp, p.category).filter(a => panelFor(panels.concat(), p.category, p.stage, a) === p) : [p.apparatus]).forEach(app => {
        const lv = comp.competitionState?.[stateKey(comp, p.category, p.stage)]?.live;
        athletesOf(comp, p.category, p.stage, app).forEach(a => {
            const id = scoreId(p.stage, app, a.id), s = scores.find(x => x.id === id), b = box.get('mark', c, id);
            const mine = marks.some(m => m.scoreId === id), change = asked.some(x => x.scoreId === id && x.status === 'pending' && x.kind === 'request') || box.get('change', c, id)?.send;
            const now = lv && String(lv.athleteId) === String(a.id) && lv.code === app;
            const sup = s?.superiorUid === user, request = waitingOnMe.some(x => x.scoreId === id && x.status === 'pending');
            const state = change ? ['Change requested', 'warn'] : mine ? (request ? ['Request to decide', 'warn'] : sup && s.status !== 'confirmed' ? ['Confirm score', 'todo'] : ['Submitted', 'ok']) : b?.send ? ['Waiting to send', 'warn'] : !s ? ['Not called yet', 'off'] : ['To mark', 'todo'];
            rows.push({ a, id, app, p, s, now, state, key: `${p.id}|${app}` });
        });
    }));
    const row = (r, big) => `<button class="jd-row ${big ? 'jd-row--now' : ''}" data-go="slip/${link(c, r.id)}" ${r.s ? '' : 'disabled'}><span><strong>${esc(r.a.name)}</strong><small>${big ? `Now performing · ${catTitle(r.p.category)} · ${APP[r.app]}` : esc(r.a.team || '')}</small></span><span class="jd-chip jd-chip--${r.state[1]}">${r.state[0]}</span></button>`;
    const keys = [...new Set(rows.map(r => r.key))], nowRows = rows.filter(r => r.now), todo = (k) => rows.filter(r => r.key === k && r.state[1] === 'todo').length;
    const cur = keys.includes(view.key) ? view.key : (nowRows[0]?.key || keys[0]);
    const list = rows.filter(r => r.key === cur), p = list[0]?.p;
    return `${comps1(comp)}${nowRows.map(r => row(r, true)).join('') || note('Nobody is performing right now. The next athlete shows here when the scorer calls them.')}
        ${keys.length > 1 ? `<label class="jd-field">Category<select class="om-input" data-f="key" data-pick="key">${keys.map(k => { const r = rows.find(x => x.key === k); return `<option value="${esc(k)}" ${k === cur ? 'selected' : ''}>${catTitle(r.p.category)} · ${APP[r.app]} · ${STAGE[r.p.stage]}${todo(k) ? ` (${todo(k)} to mark)` : ''}</option>`; }).join('')}</select></label>` : ''}
        ${p ? card(list.map(r => row(r)).join(''), `${catTitle(p.category)} · ${APP[list[0].app]}`, `${STAGE[p.stage]} · ${seatOf(p)}${seatOf(p) === 'J1' ? ' Superior' : ''}`) : note('No athletes in your categories yet.')}`;
}
const comps1 = (comp) => `<p class="jd-comp">${esc(comp.name)}</p>`;

// ---------------------------------------------------------------------
// The slip
// ---------------------------------------------------------------------
const EMPTY = () => ({ counts: { a: 0, b: 0, c: 0 }, ticks: [], execution: 0, originality: false });
const pick = (m) => ({ counts: { ...m.counts }, ticks: [...m.ticks], execution: m.execution, originality: m.originality });
const scoreSub = (s) => `${catTitle(s.category)} · ${APP[s.apparatus]} · ${STAGE[s.stage]}`;
const breakdown = (m, s) => `D ${pts(m.difficulty)} · C ${pts(m.combination)} · E ${pts(m.execution)}${hasOrig(s) ? ` · O ${pts(m.originality ? 20 : 0)}` : ''}`;
/** The Old Code of Points has no originality. */
const hasOrig = (s) => J.rulesOf(s?.code).MAX.originality > 0;

function slip(c, id) {
    const comp = watchComp(c), s = watchScore(c, id);
    if (s === undefined || comp === undefined) return wait();
    if (!s) return keep(`${head('Not open', 'This athlete has not been called yet, or you are not on the panel.', '', '')}`);
    const mine = watch(`mark:${c}/${id}`, scoreRef(c, id, 'marks', uid()), d => d.exists() ? d.data() : false);
    if (mine === undefined) return wait();
    const asked = mine ? watch(`myasks:${c}/${id}`, query(collectionGroup(ctx.db, 'changes'), where('judgeUid', '==', uid()), where('competitionId', '==', c)), d => docs(d).filter(x => x.scoreId === id)) || [] : [];
    const nowMark = mine ? J.effectiveMark(mine, asked) : null;
    if (s.superiorUid === uid() && mine && !view.editing) return panelView(comp, s, nowMark);
    const boxed = box.get('mark', c, id), wants = box.get('change', c, id);
    if (!view.d) view.d = !mine && boxed ? { ...EMPTY(), ...pick(boxed) } : mine ? pick(nowMark) : EMPTY();
    const locked = !view.editing && (!!mine || !!boxed?.send);
    if (locked && mine) view.d = pick(nowMark);
    const pending = asked.find(x => x.status === 'pending'), last = [...asked].sort((x, y) => ms(y.at) - ms(x.at))[0];
    const seat = seatOf(s) || '';
    const msg = view.editing ? 'Set the new values, then send them with a reason. Your first mark stays on record.'
        : wants?.send ? 'Change request: waiting to send. It goes once the Superior Judge has opened the panel.'
        : pending ? 'Change requested. The Superior Judge will decide.'
        : last && mine ? (last.kind === 'superior' ? 'You changed this mark. The first one stays on record.' : `Your last change request was ${last.status}.`)
        : mine ? 'Submitted.' : boxed?.send ? 'Waiting to send. Keep this page open, or come back to it when you are online.' : boxed?.refused ? 'The server did not accept this mark. Ask the organiser if you are still on this panel.' : '';
    view.locked = locked;
    const bar = view.editing ? ['Send change', 'send-change', ''] : mine ? [pending || wants?.send ? 'Change requested' : 'Request a change', 'edit', pending || wants?.send ? 'disabled' : ''] : boxed?.send ? ['Waiting to send', '', 'disabled'] : s.status === 'confirmed' ? ['Already confirmed', '', 'disabled'] : ['Submit marks', 'submit', ''];
    keep(`${head(s.athleteName, scoreSub(s), `You: ${seat}`, '')}${msg ? `<p class="jd-msg ${mine && !pending && !view.editing && !wants?.send ? 'jd-msg--ok' : ''}" role="status">${msg}</p>` : ''}${slipHtml(s, view.d, locked)}`,
        `<div class="jd-tot" id="jd-tot">${totHtml(s, view.d)}</div>${view.editing ? '<button class="om-btn om-btn--ghost" data-act="cancel-edit">Cancel</button>' : ''}<button class="om-btn om-btn--primary jd-go" data-act="${bar[1]}" ${bar[2]}>${bar[0]}</button>`);
}
const totHtml = (s, d) => { const m = J.buildMark(d, s.required, s.apparatus, s.code); return `<div>${pts(m.total)}</div><small>${breakdown(m, s)}</small>`; };
function slipHtml(s, d, locked) {
    const r = s.required, R = J.rulesOf(s.code), max = R.MAX, F = J.difficulty(d.counts, r), dis = locked ? 'disabled' : '', L = (k) => k.toUpperCase();
    const fillMsg = (k) => {
        const used = ['a', 'b'].filter(t => F.from[t][k]).map(t => `${F.from[t][k]} used as ${L(t)}`), got = F.from[k] ? ['b', 'c'].filter(f => F.from[k][f]).map(f => `${F.from[k][f]} from ${L(f)}`) : [];
        return [...used, ...got].join(', ') || (F.spare[k] ? `+${F.spare[k]} not scored` : '');
    };
    const tick = (on, id, label, v, big) => `<button class="jd-tick ${big ? 'jd-tick--big' : ''}" ${big ? 'data-act="orig"' : `data-tick="${id}"`} data-f="t-${id}" aria-pressed="${on}" ${dis}><i>${on ? '✓' : ''}</i><span>${esc(label)}</span><small>${pts(v)}</small></button>`;
    return `${card(`<div class="jd-cnt">${J.CLASSES.map(k => `<div class="jd-c ${F.need[k] ? '' : 'is-full'}"><div class="jd-c__l"><b>${L(k)}</b> · ${pts(J.VALUE[k])}</div><div class="jd-c__n" aria-live="polite">${d.counts[k]}<i> / ${r[k]}</i></div><div class="jd-c__m">${fillMsg(k)}</div>
            <div class="jd-c__b"><button data-count="${k}" data-by="-1" data-f="${k}-" aria-label="Remove one ${L(k)}" ${dis}>−</button><button data-count="${k}" data-by="1" data-f="${k}+" aria-label="Add one ${L(k)}" ${dis}>+</button></div></div>`).join('')}</div>`, 'Difficulty', `${pts(F.points)} <i>/ ${pts(max.difficulty)}</i>`)}
        ${card(`<div class="jd-ticks">${R.COMBINATION[s.apparatus].map(i => tick(d.ticks.includes(i.id), i.id, i.label, i.points)).join('')}</div>`, 'Combination <button class="jd-info" data-act="rules" aria-label="Show the combination rules">Rules</button>', `${pts(J.combination(s.apparatus, d.ticks, s.code))} <i>/ ${pts(max.combination)}</i>`)}
        ${card(`<div class="jd-exe"><label for="jd-ei">Execution</label><span><input id="jd-ei" data-f="ei" inputmode="decimal" autocomplete="off" value="${pts(d.execution)}" ${dis}> <i>/ ${pts(max.execution)}</i></span></div><input id="jd-er" data-f="er" type="range" min="0" max="${max.execution}" step="5" value="${d.execution}" aria-label="Execution slider" ${dis}>`)}
        ${hasOrig(s) ? tick(d.originality, 'orig', 'Originality', max.originality, true) : ''}`;
}
function saveDraft() {
    const [, c, id] = route, s = live[`score:${c}/${id}`];
    if (!view.editing) box.set('mark', c, id, { ...view.d, name: s.athleteName });
}
const curScore = () => live[`score:${route[1]}/${route[2]}`];
const fourParts = (m, s) => `<div class="jd-parts">${line('Difficulty', pts(m.difficulty))}${line('Combination', pts(m.combination))}${line('Execution', pts(m.execution))}${hasOrig(s) ? line('Originality', pts(m.originality ? 20 : 0)) : ''}${line('Total', pts(m.total), 'jd-line--big')}</div>`;

async function submitMark() {
    const [, c, id] = route, s = curScore(), m = J.buildMark(view.d, s.required, s.apparatus, s.code);
    const ok = await sheet(`Submit marks for ${s.athleteName}?`, fourParts(m, s) + note('You cannot edit it afterwards. You can ask for a change.'), [['cancel', 'Go back'], ['ok', 'Submit', 'primary']]);
    if (!ok) return;
    box.set('mark', c, id, { ...view.d, name: s.athleteName, send: true });
    render(); flush();
}
async function sendEdit() {
    const [, c, id] = route, s = curScore(), own = s.superiorUid === uid(), mine = live[`mark:${c}/${id}`];
    const changes = live[`changes:${c}/${id}`] || live[`myasks:${c}/${id}`] || [], old = J.effectiveMark(mine, changes), m = J.buildMark(view.d, s.required, s.apparatus, s.code);
    if (JSON.stringify(pick(old)) === JSON.stringify(pick(m))) return say('Nothing is different from your current mark.', 'error');
    if (own && s.status === 'confirmed' && isStageLocked(live[`comp:${c}`], s.category, s.stage)) return say('This category is locked. The admin has to unlock it first.', 'error');
    const res = await sheet(own ? 'Change your marks?' : 'Ask for a change?', `${beforeAfter(old, m, s)}<label class="jd-field">Reason${own ? ' (optional)' : ''}<textarea class="om-input" name="reason" maxlength="500" rows="2"></textarea></label>${note(own ? 'This applies at once and is recorded with your first mark.' : 'The Superior Judge approves or rejects it. Your first mark stays on record.')}`, [['cancel', 'Go back'], ['ok', own ? 'Change my marks' : 'Send request', 'primary']]);
    if (!res) return;
    if (!own && res.values.reason.length < 3) return say('Write a short reason.', 'error');
    if (own) {
        const ch = { judgeUid: uid(), superiorUid: uid(), kind: 'superior', status: 'approved', old: bare(old), mark: m, reason: res.values.reason, afterSeen: !!s.panelSeenAt, at: serverTimestamp(), competitionId: c, scoreId: id };
        try { await publish(c, id, { newChange: ch }); view.editing = false; view.d = null; say('Your marks are changed.'); } catch (e) { failed(e, 'Your change was not saved.'); }
    } else {
        box.set('change', c, id, { ...view.d, old: bare(old), reason: res.values.reason, name: s.athleteName, send: true, id: crypto.randomUUID?.() || `c${Date.now()}` });
        view.editing = false; view.d = null; flush();
    }
    render();
}
const bare = ({ counts, ticks, execution, originality, difficulty, combination, total }) => ({ counts, ticks, execution, originality, difficulty, combination, total });
function beforeAfter(a, b, s) {
    a = J.safeMark(a); b = J.safeMark(b);
    const abc = (m) => J.CLASSES.map(k => m.counts[k]).join('/'), rows = [['A/B/C', abc(a), abc(b)], ['Difficulty', pts(a.difficulty), pts(b.difficulty)], ['Combination', pts(a.combination), pts(b.combination)], ['Execution', pts(a.execution), pts(b.execution)], ...(hasOrig(s) ? [['Originality', pts(a.originality ? 20 : 0), pts(b.originality ? 20 : 0)]] : []), ['Total', pts(a.total), pts(b.total)]];
    const items = [...b.ticks.filter(t => !a.ticks.includes(t)).map(t => `+ ${J.itemLabel(t)}`), ...a.ticks.filter(t => !b.ticks.includes(t)).map(t => `− ${J.itemLabel(t)}`)];
    return `<table class="jd-table"><thead><tr><th></th><th>Before</th><th>After</th></tr></thead><tbody>${rows.map(([t, x, y]) => `<tr><td>${t}</td><td>${x}</td><td>${x === y ? y : `<b>${y}</b>`}</td></tr>`).join('')}</tbody></table>${items.length ? note(esc(items.join(', '))) : ''}`;
}
const failed = (e, msg) => { console.error(e); say(e.say || `${msg} ${e.code === 'permission-denied' ? 'The server refused it.' : 'Check your connection and try again.'}`, 'error'); };

// ---------------------------------------------------------------------
// Everyone's marks: Superior, scorer, organiser, admin, supervisor
// ---------------------------------------------------------------------
function readPanel(s) {
    const c = s.competitionId, at = `${c}/${s.id}`, flagsToo = canFlag(s);
    const all = watch(`all:${at}`, collection(ctx.db, base(), 'competitions', c, 'judging', s.id, 'marks'), d => Object.fromEntries(d.docs.map(x => [x.id, cleanDeep(x.data())]))) || {};
    // This judge's own mark is in once the server took it, also when the list has not caught up.
    const own = live[`mark:${at}`], marks = own && !all[uid()] && seatOf(s) ? { ...all, [uid()]: own } : all;
    const changes = flagsToo ? watch(`changes:${at}`, collection(ctx.db, base(), 'competitions', c, 'judging', s.id, 'changes'), docs) || [] : [];
    const stored = flagsToo ? watch(`flags:${at}`, collection(ctx.db, base(), 'competitions', c, 'judging', s.id, 'flags'), docs) : [];
    const reviews = flagsToo ? watch(`reviews:${at}`, collection(ctx.db, base(), 'competitions', c, 'judging', s.id, 'reviews'), docs) || [] : [];
    return { marks, changes, stored, reviews };
}
const isOwner = (c) => (live[`comp:${c}`] || {}).ownerId === uid();
const canFlag = (s) => isAdmin() || supervisor || isOwner(s.competitionId) || s.superiorUid === uid();
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`;
const effective = (s, marks, changes) => J.SEATS(s.size).map(seat => marks[s.seats[seat]] && J.effectiveMark(marks[s.seats[seat]], changes));

function marksTable(s, marks, changes, withFlags) {
    const now = effective(s, marks, changes), all = now.every(Boolean), far = withFlags && all ? J.computeFlags(s.seats, marks, changes).filter(f => f.type === 'far').map(f => f.judgeUid) : [];
    const most = (list) => { const n = {}; list.forEach(x => { n[x] = (n[x] || 0) + 1; }); return Object.keys(n).sort((x, y) => n[y] - n[x])[0]; };
    const abc = now.map(m => m && J.CLASSES.map(k => m.counts[k]).join('/')), usual = most(abc.filter(Boolean)), box10 = most(now.filter(Boolean).map(m => [...m.ticks].sort().join()));
    return `<div class="jd-scroll"><table class="jd-table jd-marks"><thead><tr><th>Judge</th><th>A/B/C</th><th>Diff.</th><th>Comb.</th><th>Exec.</th>${hasOrig(s) ? '<th>Orig.</th>' : ''}<th>Total</th></tr></thead><tbody>${J.SEATS(s.size).map((seat, i) => {
        const m = now[i], id = s.seats[seat], mark = (v, on, cls = '') => withFlags && on ? `<span class="jd-mk ${cls}">${v}</span>` : v;
        const name = `${seat}${id === uid() ? ' (you)' : seat === 'J1' ? ' Sup.' : ''}<small>${esc(s.names?.[seat] || '')}</small>`;
        return m ? `<tr><td>${name}</td><td>${mark(abc[i], abc[i] !== usual)}</td><td>${pts(m.difficulty)}</td><td>${mark(pts(m.combination), [...m.ticks].sort().join() !== box10)}</td><td>${pts(m.execution)}</td>${hasOrig(s) ? `<td>${m.originality ? '0.20' : '–'}</td>` : ''}<td><b>${mark(pts(m.total), far.includes(id), 'jd-mk--far')}</b></td></tr>` : `<tr><td>${name}</td><td colspan="${hasOrig(s) ? 6 : 5}" class="jd-wait">Waiting</td></tr>`;
    }).join('')}</tbody></table></div>`;
}
function calcCards(s, marks, changes, { base: showBase = false, other = 0 } = {}) {
    const now = effective(s, marks, changes);
    if (!now.every(Boolean)) return { html: '', f: null };
    const f = J.finalScore(now.map(m => m.total), s.time || 0, other), off = J.timeDeduction(s.time || 0), three = s.size === 3;
    const html = card(`${line(three ? 'Average of all three' : 'Average of the middle two', pts(f.average, 3))}${s.time === null ? line('Time', 'Not entered yet') : line(`Time ${mmss(s.time)} (from the scorer)`, off ? `−${pts(off)}` : '0.00')}${other ? line('Other deductions', `−${pts(other)}`) : ''}${line('Final score', f.score.toFixed(3), 'jd-line--big')}`)
        + (three ? note('With 3 judges there is no tolerance check and no Base Score.') : showBase ? card(`${line('Superior against the average', `<span class="${f.over ? 'jd-mk' : ''}">${pts(f.gap, 3)} apart</span>`)}${line('Tolerance limit', pts(f.limit))}${line('Base Score', pts(f.base, 4).replace(/0$/, ''))}${f.over ? '<p class="jd-over">Over the tolerance limit. Talk it over with the panel. You can still confirm.</p>' : ''}${note('The Base Score only breaks ties. It does not change the final score.')}`) : '');
    return { html, f };
}
/** Flags are always worked out again from the marks. Stored ones are added, and missing ones are stored. */
function flagCard(s, p) {
    const found = J.computeFlags(s.seats, p.marks, p.changes, s.names), all = [...found, ...(p.stored || []).filter(f => !found.some(x => x.id === f.id))];
    if (p.stored && !isStoreOnly() && (isAdmin() || isOwner(s.competitionId) || s.superiorUid === uid())) found.filter(f => !p.stored.some(x => x.id === f.id)).forEach(f => storeFlag(s, f));
    return card(all.length ? all.map(f => `<div class="jd-flag jd-flag--${['quiet', 'strong', 'red'].includes(f.level) ? f.level : 'quiet'}"><b>${esc(f.title)}</b><p>${esc(f.text)}</p>${p.reviews.filter(r => r.flagId === f.id).map(r => `<p class="jd-rev">Reviewed by ${esc(whoIs(s, r))}${r.note ? `: ${esc(r.note)}` : ''}</p>`).join('')}<button class="om-link" data-review="${esc(f.id)}">Add a "Reviewed" note</button></div>`).join('') : note('Nothing to review.'), 'Flags', "<i>Judges can't see these</i>");
}
/** Who wrote a note: worked out from the account, because the name on it was typed by its writer. */
function whoIs(s, r) {
    const seat = seatOf(s, r.by), owner = (live[`comp:${s.competitionId}`] || {}).ownerId === r.by;
    return seat ? `${seat}${s.names?.[seat] ? `, ${s.names[seat]}` : ''}` : owner ? 'the organiser' : 'a supervisor or the admin';
}
const isStoreOnly = () => !navigator.onLine;
const storing = new Set();
function storeFlag(s, f) {
    const k = `${s.competitionId}/${s.id}/${f.id}`;
    if (storing.has(k)) return; storing.add(k);
    const { id, ...rest } = f;
    setDoc(scoreRef(s.competitionId, s.id, 'flags', id), { ...rest, competitionId: s.competitionId, scoreId: s.id, by: uid(), at: serverTimestamp() }).catch(e => { console.warn('flag', e.code); });
}
const requestCards = (s, changes, decide, marks) => changes.filter(x => x.kind === 'request' && x.status === 'pending').map(x => card(`${beforeAfter(J.markBefore(marks[x.judgeUid], changes, x), x.mark, s)}${note(`Reason: "${esc(x.reason)}"`)}${decide ? `<div class="jd-two"><button class="om-btn om-btn--ghost" data-decide="rejected" data-id="${esc(x.id)}">Reject</button><button class="om-btn om-btn--primary" data-decide="approved" data-id="${esc(x.id)}">Approve</button></div>` : note('The Superior Judge decides.')}`, `Change request from ${seatOf(s, x.judgeUid) || 'a judge'}`)).join('');
const history = (s, changes, marks) => { const done = changes.filter(x => x.status !== 'pending').sort((a, b) => ms(a.at) - ms(b.at)); return done.length ? card(done.map(x => `<p class="jd-hist"><b>${seatOf(s, x.judgeUid) || 'A replaced judge'}</b> ${pts(J.markBefore(marks[x.judgeUid], changes, x).total)} → ${pts(J.safeMark(x.mark).total)} · ${x.kind === 'superior' ? `own change, ${x.afterSeen ? 'after' : 'before'} seeing the other marks` : x.status}${x.reason ? `<br><small>"${esc(x.reason)}"</small>` : ''}</p>`).join(''), 'Changes on record') : ''; };

function panelView(comp, s, mine) {
    const c = s.competitionId;
    if (!s.panelSeenAt) {
        keep(`${head(s.athleteName, scoreSub(s), 'Superior', '')}<p class="jd-msg jd-msg--ok" role="status">Your mark is in: ${pts(mine.total)}</p>
            ${note('Open the panel to see the other marks. Any change to your own mark after that is recorded as made after seeing them.')}<button class="om-btn om-btn--primary om-btn--block" data-act="open-panel">Open the panel</button><button class="om-btn om-btn--ghost om-btn--block jd-gap" data-act="edit">Change my marks first</button>`);
        return;
    }
    const p = readPanel(s), inn = J.SEATS(s.size).filter(x => p.marks[s.seats[x]]).length, all = inn === s.size, locked = comp && isStageLocked(comp, s.category, s.stage);
    const other = view.other ?? s.otherDeduction ?? 0, { html, f } = calcCards(s, p.marks, p.changes, { base: true, other });
    const why = locked ? 'This category is locked.' : !all ? `Waiting for ${J.SEATS(s.size).filter(x => !p.marks[s.seats[x]]).join(', ')}. If a judge is missing, the organiser can replace them or change the panel size.` : s.time === null ? 'Waiting for the time from the scorer.' : '';
    keep(`${head(s.athleteName, `${scoreSub(s)} · ${inn} of ${s.size} marks in`, 'Superior', '')}
        ${s.status === 'confirmed' ? '<p class="jd-msg jd-msg--ok" role="status">Confirmed and public.</p>' : s.status === 'recheck' ? '<p class="jd-msg" role="status">The scorer changed the time. Confirm the score again. The earlier score stays public until you do.</p>' : ''}
        ${requestCards(s, p.changes, true, p.marks)}
        ${card(`${marksTable(s, p.marks, p.changes, true)}<button class="om-btn om-btn--ghost om-btn--block jd-gap" data-act="edit">Edit my marks (will be noted)</button>`)}
        ${html}${all ? card(`<label class="jd-field jd-field--row">Other deductions<input class="om-input" data-f="other" data-other inputmode="decimal" value="${pts(other)}" ${locked ? 'disabled' : ''}></label><label class="jd-field">Reason for it<input class="om-input" data-f="oreason" data-oreason maxlength="200" value="${esc(view.oreason ?? s.deductionReason ?? '')}" ${locked ? 'disabled' : ''}></label>`) : ''}
        ${why ? note(why) : ''}${all ? flagCard(s, p) : ''}${history(s, p.changes, p.marks)}`,
        `<div class="jd-tot"><div>${f ? f.score.toFixed(3) : '–'}</div><small>${f ? 'Final score' : `${inn} of ${s.size} marks in`}</small></div><button class="om-btn om-btn--primary jd-go" data-act="confirm" ${!all || s.time === null || locked || view.busy ? 'disabled' : ''}>${s.status === 'confirmed' ? 'Confirm again' : 'Confirm score'}</button>`);
}

/**
 * Confirm, or save a change to a confirmed score. In one transaction: read the competition again,
 * work the score out from the stored marks, and change only this athlete's one score.
 */
async function publish(c, id, { newChange = null, decide = null, other = null, reason = null, confirm = false, seen = null } = {}) {
    // The newest list of changes: one that arrived a moment ago must count too.
    const known = await timed(getDocs(collection(ctx.db, base(), 'competitions', c, 'judging', id, 'changes'))).then(d => d.docs.map(x => x.id), () => (live[`changes:${c}/${id}`] || []).map(x => x.id));
    const out = await timed(J.retrying(() => runTransaction(ctx.db, async tx => {
        const s = (await tx.get(scoreRef(c, id))).data(), changes = [];
        for (const k of known) changes.push({ ...(await tx.get(scoreRef(c, id, 'changes', k))).data(), id: k });
        const writeScore = confirm || (s.status === 'confirmed' && (newChange || decide?.status === 'approved'));
        let result = null;
        if (writeScore) {
            const snap = await tx.get(compRef(c)), comp = snap.data();
            if (isStageLocked({ ...comp, id: c }, s.category, s.stage)) throw { say: 'This category is locked. The admin has to unlock it first.' };
            const marks = {};
            for (const seat of J.SEATS(s.size)) { const m = await tx.get(scoreRef(c, id, 'marks', s.seats[seat])); if (!m.exists()) throw { say: `${seat} has not submitted yet.` }; marks[s.seats[seat]] = m.data(); }
            if (typeof s.time !== 'number') throw { say: 'The time is not in yet.' };
            const at = Date.now(), list = changes.map(x => decide && x.id === decide.id ? { ...x, ...decide, decidedAt: at } : { ...x, decidedAt: ms(x.decidedAt), at: ms(x.at) });
            if (newChange) list.push({ ...newChange, at, decidedAt: at });
            const now = effective(s, marks, list), extra = other ?? s.otherDeduction ?? 0, i = comp.allAthletes.findIndex(a => String(a.id) === s.athleteId);
            if (i < 0) throw { say: 'This athlete is no longer in the competition.' };
            const was = comp.allAthletes[i], old = was.scores?.[s.stage]?.[s.apparatus], score = { ...J.toSiteScore(now.map(m => m.total), s.time, extra), timestamp: old?.digital ? old.timestamp : at, digital: true };
            // What goes public is what the Superior just read on the screen.
            if (seen && (s.time !== seen.time || Math.abs(score.averageScore - seen.score) > 0.0005)) throw { say: 'The time or a mark has just changed. Look at the new score, then confirm it.' };
            // The public list gets the final score only. The marks go to the private document.
            const { athlete, marks: hidden } = J.withScore(was, s.stage, s.apparatus, score);
            if (isAdmin() || comp.ownerId === uid()) ctx.totals(athlete, comp.competitionSettings || {}); // the rules take nothing but the score from a judge
            const allAthletes = [...comp.allAthletes]; allAthletes[i] = athlete;
            tx.update(compRef(c), { allAthletes, lastEdit: J.editOf(uid(), serverTimestamp(), i, athlete, s.category, s.stage, s.apparatus, { scoreId: id }) });
            tx.set(ref('competitions', c, 'private', 'scores'), { marks: hidden }, { merge: true });
            tx.update(scoreRef(c, id), { status: 'confirmed', confirmedAt: serverTimestamp(), confirmedBy: uid(), otherDeduction: extra, deductionReason: reason ?? s.deductionReason ?? '' });
            result = { old, score, s, name: comp.name };
        }
        if (decide) tx.update(scoreRef(c, id, 'changes', decide.id), { status: decide.status, decidedBy: uid(), decidedAt: serverTimestamp() });
        if (newChange) { const { ...ch } = newChange; tx.set(doc(collection(ctx.db, base(), 'competitions', c, 'judging', id, 'changes')), ch); }
        return result;
    })), 25000);
    if (out) Accounts.audit(out.old ? 'SCORE_MODIFIED' : 'SCORE_SAVED', `${confirm ? 'Confirmed by the Superior Judge' : 'Recalculated after a mark change'}: ${out.score.jScores.join(' / ')}`, {
        competitionId: c, competitionName: out.name || '', category: `${out.s.category} · ${STAGE[out.s.stage]} · ${APP[out.s.apparatus]}`, athleteId: out.s.athleteId, athleteName: out.s.athleteName,
        oldValue: out.old ? String(out.old.averageScore) : '', newValue: String(out.score.averageScore)
    });
    return out;
}
async function confirmScore() {
    const [, c, id] = route, s = curScore(), p = readPanel(s), other = view.other ?? s.otherDeduction ?? 0, reason = view.oreason ?? s.deductionReason ?? '';
    if (other && !reason.trim()) return say('Write a reason for the other deduction.', 'error');
    const { f } = calcCards(s, p.marks, p.changes, { other }), asks = p.changes.filter(x => x.status === 'pending').length;
    const had = athleteScore(live[`comp:${c}`], s), hand = had?.byHand;
    const ok = await sheet(`Confirm ${s.athleteName}?`, `<div class="jd-parts">${line('Final score', f.score.toFixed(3), 'jd-line--big')}</div>${f.over ? '<p class="jd-over">Over the tolerance limit.</p>' : ''}${asks ? note('A change request is still open. You can decide it after confirming too.') : ''}${hand ? note(`This replaces ${Number(had.averageScore).toFixed(3)}, which was entered by hand.`) : ''}${note('The score goes public.')}`, [['cancel', 'Go back'], ['ok', 'Confirm score', 'primary']]);
    if (!ok) return;
    view.busy = true; render();
    try { await publish(c, id, { confirm: true, other, reason: reason.trim(), seen: { time: s.time, score: f.score } }); } catch (e) { failed(e, 'The score was not confirmed.'); }
    view.busy = false; view.other = view.oreason = undefined; render();
}
const athleteScore = (comp, s) => (comp?.allAthletes || []).find(a => String(a.id) === s.athleteId)?.scores?.[s.stage]?.[s.apparatus];

// ---------------------------------------------------------------------
// Scorer's desk
// ---------------------------------------------------------------------
/** Opens (creates) an athlete's score with a copy of the panel. Returns its id, or null. */
export async function openScore(comp, athlete, stage, app, quiet = false) {
    const c = comp.id, category = categoryOf(comp, athlete, stage), id = scoreId(stage, app, athlete.id);
    try {
        const s = await getDoc(scoreRef(c, id));
        if (s.exists()) return id;
        const panel = panelFor(docs(await getDocs(col('competitions', c, 'panels'))), category, stage, app);
        if (!panel) { say(`No judges assigned to ${Accounts.groupTitle(category)}, ${STAGE[stage]} yet. The organiser does that under "Judges".`, 'error'); return null; }
        const { seats, names, clubs, judgeUids, superiorUid, size, required, code } = panel;
        await setDoc(scoreRef(c, id), {
            competitionId: c, competitionName: comp.name || '', competitionDate: startOf(comp), panelId: panel.id, athleteId: String(athlete.id), athleteName: athlete.name || '', team: athlete.team || '',
            district: athlete.district || '', state: athlete.state || '', gender: athlete.gender || '', agegroup: athlete.agegroup || '', category, stage, apparatus: app,
            seats, names, clubs, judgeUids, superiorUid, size, required, ...(code ? { code } : {}), time: null, timeAt: null, status: 'open', openedAt: serverTimestamp(), openedBy: uid()
        });
        return id;
    } catch (e) { if (!quiet || e.code !== 'permission-denied') failed(e, 'This athlete was not opened for the judges.'); return null; }
}
export async function openDesk(comp, athlete, stage, app) { const id = await openScore(comp, athlete, stage, app); if (id) go(`desk/${comp.id}/${encodeURIComponent(id)}`); }

function desk(c, id) {
    const comp = watchComp(c), s = watchScore(c, id);
    if (!comp || s === undefined) return wait();
    if (!s) return keep(head('Not found', 'This score is not open.', '', null));
    const boss = isAdmin() || isOwner(c), seated = s.judgeUids.includes(uid()), locked = isStageLocked(comp, s.category, s.stage), canTime = !supervisor || boss;
    const mine = seated ? watch(`mark:${c}/${id}`, scoreRef(c, id, 'marks', uid()), d => d.exists() ? d.data() : false) : true;
    if (mine === undefined) return wait();
    const blind = seated && !mine || (s.superiorUid === uid() && !s.panelSeenAt && !isAdmin()), p = blind ? null : readPanel(s);
    const inn = p ? J.SEATS(s.size).filter(x => p.marks[s.seats[x]]).length : 0, lv = comp.competitionState?.[stateKey(comp, s.category, s.stage)]?.live, now = lv && String(lv.athleteId) === s.athleteId && lv.code === s.apparatus;
    const showBase = boss || supervisor, sc = athleteScore(comp, s), t = s.time;
    keep(`<button class="jd-back" data-act="to-comp">← ${esc(comp.name)}</button>${head(s.athleteName, `${scoreSub(s)}<br>${esc(s.team)}`, boss ? 'Organiser' : supervisor ? 'Supervisor' : 'Scorer', null)}
        ${canTime ? `<button class="om-btn om-btn--${now ? 'ghost' : 'primary'} om-btn--block" data-act="now" ${now || locked ? 'disabled' : ''}>${now ? 'Now performing' : 'Set as now performing'}</button>
        ${locked ? '' : timerSlot(`${c}/${id}`, s.athleteName)}
        <form class="jd-card jd-time jd-gap" data-form="time"><label for="jd-time">Time<small>Minutes:seconds (1:32) or seconds (92)</small></label><input id="jd-time" data-f="time" class="om-input" inputmode="text" autocomplete="off" placeholder="1:30" value="${t === null ? '' : mmss(t)}" ${locked ? 'disabled' : ''}><button class="om-btn om-btn--primary" ${locked ? 'disabled' : ''}>Save time</button>${t !== null ? note(J.timeDeduction(t) ? `Time deduction ${pts(J.timeDeduction(t))}.` : 'No time deduction.') : ''}</form>` : ''}
        ${s.status === 'confirmed' ? `<p class="jd-msg jd-msg--ok">Confirmed by the Superior Judge: ${sc ? Number(sc.averageScore).toFixed(3) : ''}</p>` : s.status === 'recheck' ? '<p class="jd-msg">The time changed after the score was confirmed. The Superior Judge has to confirm again.</p>' : ''}
        ${blind ? card(note('You are on this panel. Submit your own mark first, then the others show here.') + `<button class="om-btn om-btn--primary om-btn--block" data-go="slip/${link(c, id)}">Open my slip</button>`)
        : card(marksTable(s, p.marks, p.changes, showBase), 'Marks', `${inn} of ${s.size} in`)}
        ${p && showBase ? `${requestCards(s, p.changes, isAdmin(), p.marks)}${calcCards(s, p.marks, p.changes, { base: true, other: s.otherDeduction || 0 }).html}${inn === s.size ? flagCard(s, p) : ''}${history(s, p.changes, p.marks)}` : ''}
        ${isAdmin() && p && inn === s.size && t !== null && !locked && s.status !== 'confirmed' ? '<button class="om-btn om-btn--ghost om-btn--block" data-act="confirm">Confirm as admin (if the Superior cannot)</button>' : ''}
        ${boss && !locked ? '<button class="om-btn om-btn--ghost om-btn--block jd-gap" data-act="hand">Enter this score by hand</button>' : ''}`);
    paintTimer();
    fillTime(`${c}/${id}`);
}
/** A time the timer just stopped at goes in the box; the scorer saves it. */
function fillTime(key) {
    const sec = stoppedTime(key), box = $('#jd-time');
    if (sec !== null && box && document.activeElement !== box) box.value = mmss(sec);
}
document.addEventListener('om-timer-stop', e => { if (route[0] === 'desk' && e.detail.key === `${route[1]}/${route[2]}`) fillTime(e.detail.key); });
export function parseTime(v) {
    const t = String(v).trim().replace(',', '.'), m = /^(\d{1,2}):([0-5]?\d(?:\.\d+)?)$/.exec(t), n = m ? Number(m[1]) * 60 + Number(m[2]) : /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
    return n >= 0 && n <= 3600 ? n : NaN;
}
async function saveTime(form) {
    const [, c, id] = route, s = curScore(), t = parseTime(form.querySelector('input').value);
    if (Number.isNaN(t)) return say('Write the time as 1:32 or 92.', 'error');
    if (t === s.time) { clearTimer(`${c}/${id}`); return say('That time is already saved.'); }
    if (s.status === 'confirmed') { const ok = await sheet('Change the time?', note('This score is confirmed. The Superior Judge will have to confirm it again. The earlier score stays public until then.'), [['cancel', 'Go back'], ['ok', 'Change time', 'primary']]); if (!ok) return; }
    try {
        await timed(updateDoc(scoreRef(c, id), { time: t, ...(s.timeAt ? {} : { timeAt: serverTimestamp() }), ...(s.status === 'confirmed' ? { status: 'recheck' } : {}) }));
        Accounts.audit('TIME_SAVED', `${s.athleteName}: ${mmss(t)}`, { competitionId: c, competitionName: s.competitionName, category: `${s.category} · ${STAGE[s.stage]} · ${APP[s.apparatus]}`, athleteId: s.athleteId, athleteName: s.athleteName, oldValue: s.time === null ? '' : String(s.time), newValue: String(t) });
        clearTimer(`${c}/${id}`);
        say('Time saved.');
    } catch (e) { failed(e, 'The time was not saved.'); }
}

// ---------------------------------------------------------------------
// Panels (organiser)
// ---------------------------------------------------------------------
function assign(c) {
    const comp = watchComp(c);
    if (!comp) return wait();
    if (!isAdmin() && comp.ownerId !== uid()) return keep(head('Judges', 'Only the organiser and the admin assign judges.', '', null));
    const panels = watch(`panelsOf:${c}`, col('competitions', c, 'panels'), docs), judges = watch('judges', col('judges'), docs);
    if (!panels || !judges) return wait();
    const cats = categoriesOf(comp), cat = cats.includes(view.cat) ? view.cat : null;
    const top = `<button class="jd-back" data-act="to-comp">← ${esc(comp.name)}</button>`;
    if (!isDigital(comp.competitionSettings)) return keep(`${top}${head('Judges', 'Digital judging is off for this competition. The organiser turns it on under "Edit details", before the first score.', '', null)}`);
    if (!cat) {
        return keep(`${top}${head('Judges', 'Pick a category to set its panel.', '', null)}${card(cats.map(k => {
            const mine = panels.filter(p => p.category === k), st = stagesOf(comp, k);
            const label = st.map(x => { const p = mine.filter(q => q.stage === x); return `${st.length > 1 ? `${STAGE[x]}: ` : ''}${p.length ? [...new Set(p.map(q => `${q.size} judges`))].join(', ') : 'no panel'}`; }).join(' · ');
            return `<button class="jd-row" data-cat="${esc(k)}"><span><strong>${catTitle(k)}</strong><small>${label}</small></span><span class="jd-chip jd-chip--${st.every(x => mine.some(p => p.stage === x)) ? 'ok' : 'todo'}">${st.every(x => mine.some(p => p.stage === x)) ? 'Set' : 'To do'}</span></button>`;
        }).join('') || note('Add athletes or categories first.'))}${note(`${judges.length} registered judge${judges.length === 1 ? '' : 's'}. A judge registers from the home page with "Register as a judge".`)}`);
    }
    const code = codeOf(comp), most = pts(J.rulesOf(code).MAX.difficulty), stages = stagesOf(comp, cat), stage = stages.includes(view.stage) ? view.stage : stages[0], apps = appsOf(comp, cat), perApp = view.perApp ?? panels.some(p => p.category === cat && p.stage === stage && p.apparatus !== 'ALL');
    const app = perApp && apps.length > 1 ? (apps.includes(view.app) ? view.app : apps[0]) : 'ALL', key = [cat, stage, app].join('|');
    const have = panels.find(p => p.id === panelIdOf(stage, app, cat)), all = panels.find(p => p.id === panelIdOf(stage, 'ALL', cat)), first = panelFor(panels, cat, 'comp1', app === 'ALL' ? apps[0] : app), from = have || all || (stage !== 'comp1' && first);
    if (view.key !== key) { view.key = key; view.p = { size: from?.size || 5, seats: { ...(from?.seats || {}) }, required: { ...(have?.required || (all && all.stage === stage ? all.required : J.requiredFor(stage, code))) } }; view.find = {}; }
    const P = view.p, by = Object.fromEntries(judges.map(j => [j.uid, j])), full = J.requiredIsFull(P.required, code);
    const seg = (items, cur, attr) => `<div class="jd-seg">${items.map(([v, t]) => `<button ${attr}="${v}" aria-pressed="${String(v) === String(cur)}">${t}</button>`).join('')}</div>`;
    const person = (j) => `<strong>${esc(j.name)}</strong>${j.verified ? ' <span class="jd-ok">Verified</span>' : ''}<small>${esc([j.club, j.district, j.state].filter(Boolean).join(' · '))}</small>`;
    keep(`<button class="jd-back" data-cat="">← All categories</button>${head(Accounts.groupTitle(cat), 'J1 is always the Superior Judge.', '', null)}
        ${stages.length > 1 ? seg(stages.map(x => [x, STAGE[x]]), stage, 'data-stage') : ''}
        ${!have && from && from !== have ? note(from.stage !== stage ? 'Copied from Comp 1. Check it and save.' : 'Copied from the panel for all apparatus. Check it and save.') : ''}
        ${apps.length > 1 ? `<label class="jd-check"><input type="checkbox" data-perapp ${perApp ? 'checked' : ''}> A different panel for each apparatus</label>${perApp ? seg(apps.map(x => [x, APP[x]]), app, 'data-app') : ''}` : ''}
        ${seg([[5, '5 judges'], [4, '4 judges'], [3, '3 judges']], P.size, 'data-size')}
        ${card(J.SEATS(P.size).map(seat => {
            const j = by[P.seats[seat]], q = (view.find[seat] || '').toLowerCase(), taken = J.SEATS(P.size).map(x => P.seats[x]);
            const hits = q.length < 2 ? [] : judges.filter(x => !taken.includes(x.uid) && [x.name, x.club, x.district, x.state].some(v => String(v || '').toLowerCase().includes(q))).slice(0, 6);
            return `<div class="jd-place"><b>${seat}${seat === 'J1' ? '<small>Superior</small>' : ''}</b>${j ? `<div>${person(j)}</div><button class="om-btn om-btn--ghost om-btn--sm" data-clear="${seat}" aria-label="Remove ${esc(j.name)} from ${seat}">Change</button>` : `<div class="jd-find"><input class="om-input" data-f="find-${seat}" data-find="${seat}" placeholder="Search name, club or district" aria-label="Search a judge for ${seat}" autocomplete="off" value="${esc(view.find[seat] || '')}">${hits.map(x => `<button class="jd-hit" data-seat="${seat}" data-uid="${esc(x.uid)}">${person(x)}</button>`).join('')}${q.length >= 2 && !hits.length ? note('Nobody found.') : ''}</div>`}</div>`;
        }).join(''))}
        ${card(`<div class="jd-req">${J.CLASSES.map(k => `<label class="jd-field">${k.toUpperCase()} (${pts(J.VALUE[k])})<input class="om-input" type="number" min="0" max="19" data-f="r-${k}" data-req="${k}" value="${P.required[k]}" ${have?.marked ? 'disabled' : ''}></label>`).join('')}</div>${note(have?.marked ? 'Fixed, because a judge has already submitted a mark.' : full ? `These add up to ${most}. Fixed after the first mark.` : `<span class="jd-bad">These must add up to ${most}.</span>`)}`, 'Required elements')}`,
        `<div class="jd-tot"><small>${have ? 'A replacement counts only for athletes that judge has not marked yet.' : 'Not saved yet'}</small></div><button class="om-btn om-btn--primary jd-go" data-act="save-panel" ${J.SEATS(P.size).every(x => by[P.seats[x]]) && full && !view.busy ? '' : 'disabled'}>Save panel</button>`);
}
/** Who may publish scores: the Superiors on a panel, or on a score that is still open. Somebody who was replaced is off the list, for scores they confirmed too. */
async function saveSuperiors(c) {
    const now = (await Promise.all(['panels', 'judging'].map(x => getDocs(col('competitions', c, x))))).flatMap(docs);
    const uids = [...new Set(now.filter(x => x.status !== 'confirmed').map(x => x.superiorUid).filter(Boolean))];
    await setDoc(ref('competitions', c, 'private', 'judging'), { superiorUids: uids });
    return now.filter(x => x.status === 'confirmed' && !uids.includes(x.superiorUid)).length;
}
async function savePanel() {
    const [, c] = route, comp = live[`comp:${c}`], panels = live[`panelsOf:${c}`], by = Object.fromEntries(live.judges.map(j => [j.uid, j])), [category, stage, apparatus] = view.key.split('|'), P = view.p;
    const seats = Object.fromEntries(J.SEATS(P.size).map(s => [s, P.seats[s]])), of = (f) => Object.fromEntries(J.SEATS(P.size).map(s => [s, by[seats[s]][f] || '']));
    const make = (st, required, marked) => ({ competitionId: c, category, stage: st, apparatus, seats, names: of('name'), clubs: of('club'), judgeUids: Object.values(seats), superiorUid: seats.J1, size: P.size, required: { a: +required.a, b: +required.b, c: +required.c }, ...(codeOf(comp) === 'old' ? { code: 'old' } : {}), marked, updatedAt: serverTimestamp(), updatedBy: uid() });
    view.busy = true; render();
    try {
        const saved = [], put = async (st, required) => { const id = panelIdOf(st, apparatus, category), old = panels.find(p => p.id === id), p = make(st, old?.marked ? old.required : required, !!old?.marked); await setDoc(ref('competitions', c, 'panels', id), p); saved.push({ id, ...p }); };
        await put(stage, P.required);
        // Comp 2 and Comp 3 start with a copy of the Comp 1 panel.
        if (stage === 'comp1') for (const st of stagesOf(comp, category).slice(1)) if (!panels.some(p => p.category === category && p.stage === st && (p.apparatus === apparatus || p.apparatus === 'ALL'))) await put(st, J.requiredFor(st, codeOf(comp)));
        const scores = docs(await getDocs(col('competitions', c, 'judging')));
        let moved = 0, left = 0;
        for (const s of scores.filter(x => x.panelId === saved[0].id && x.status !== 'confirmed')) {
            try {
                const marked = (await getDocs(col('competitions', c, 'judging', s.id, 'marks'))).docs.map(d => d.id), next = J.replaceSeats(s.seats, marked, seats);
                const required = saved[0].marked ? s.required : saved[0].required;
                if (!next && JSON.stringify(required) === JSON.stringify(s.required)) { if (J.SEATS(5).some(x => s.seats[x] !== seats[x])) left++; continue; }
                const n = next || s.seats, info = (f, field) => Object.fromEntries(Object.entries(n).map(([k, u]) => [k, by[u]?.[field] || Object.entries(s.seats).filter(([, v]) => v === u).map(([o]) => s[f]?.[o])[0] || '']));
                await updateDoc(scoreRef(c, s.id), { seats: n, names: info('names', 'name'), clubs: info('clubs', 'club'), judgeUids: Object.values(n), superiorUid: n.J1, size: Object.keys(n).length, required });
                moved++;
            } catch (e) { console.warn('replace', s.id, e.code); left++; }
        }
        const closed = await saveSuperiors(c);
        Accounts.audit('PANEL_SET', J.SEATS(P.size).map(s => `${s} ${by[seats[s]].name}`).join(', '), { competitionId: c, competitionName: comp.name || '', category: `${category} · ${STAGE[stage]}${apparatus === 'ALL' ? '' : ` · ${APP[apparatus]}`}`, oldValue: '', newValue: `${P.size} judges` });
        say(`Panel saved${moved ? `, and ${moved} open score${moved === 1 ? '' : 's'} updated` : ''}.${left ? ` ${left} kept as they were, because a judge you removed has already marked.` : ''}${closed ? ` ${closed} confirmed score${closed === 1 ? '' : 's'} of a replaced Superior can now be changed only by the admin.` : ''}`);
        view.key = null;
    } catch (e) { failed(e, 'The panel was not saved.'); }
    view.busy = false; render();
}
async function dropPerApp() {
    const [, c] = route, [category, stage] = view.key.split('|'), mine = live[`panelsOf:${c}`].filter(p => p.category === category && p.stage === stage && p.apparatus !== 'ALL');
    if (mine.some(p => p.marked)) { say('A separate panel has already marked athletes, so it stays.', 'error'); view.perApp = true; }
    else { view.perApp = false; for (const p of mine) await deleteDoc(ref('competitions', c, 'panels', p.id)).catch(e => failed(e, 'The separate panel was not removed.')); await saveSuperiors(c).catch(e => failed(e, 'The list of Superior Judges was not updated.')); }
    lastHtml = ''; render();
}

// ---------------------------------------------------------------------
// Score check (organiser and admin): tolerance and Base Score of every saved score
// ---------------------------------------------------------------------
function check(c) {
    const comp = watchComp(c);
    if (!comp) return wait();
    if (!isAdmin() && comp.ownerId !== uid() && !supervisor) return keep(head('Score details', 'Only the organiser and the admin can open this.', '', null));
    const hidden = watch(`hidden:${c}`, ref('competitions', c, 'private', 'scores'), s => s.data()?.marks || {});
    if (hidden === undefined) return wait();
    J.joinMarks(comp.allAthletes, hidden);
    const digital = isDigital(comp.competitionSettings), scores = digital ? watch(`scoresOf:${c}`, col('competitions', c, 'judging'), docs) || [] : [];
    const rows = (comp.allAthletes || []).flatMap(a => ['comp1', 'comp2', 'comp3'].flatMap(st => ['P', 'R', 'H'].map(app => {
        const s = a.scores?.[st]?.[app], m = J.seatMarks(s);
        return m && { a, st, app, s, t: J.toleranceOf(s), copy: J.isCopiedScore(a, st, app), j: scores.find(x => x.id === scoreId(st, app, a.id)) };
    }).filter(Boolean)));
    const open = scores.filter(x => x.status !== 'confirmed' && !athleteScore(comp, x)?.byHand), over = rows.filter(r => r.t?.over && !r.copy).length;
    rows.sort((x, y) => (y.t?.over && !y.copy ? 1 : 0) - (x.t?.over && !x.copy ? 1 : 0) || (y.s.timestamp || 0) - (x.s.timestamp || 0));
    keep(`<button class="jd-back" data-act="to-comp">← ${esc(comp.name)}</button>${head('Score details', `${rows.length} scores · ${over} over the tolerance limit`, '', null)}
        ${note('Only the organiser, the admin and Judge Supervisors see this page. Being over the limit never changes a score. The average here is the rulebook one: the middle two judges.')}
        ${open.length ? card(open.map(s => `<button class="jd-row" data-go="desk/${link(c, s.id)}"><span><strong>${esc(s.athleteName)}</strong><small>${scoreSub(s)}</small></span><span class="jd-chip jd-chip--todo">Not confirmed</span></button>`).join(''), 'Waiting for the Superior', String(open.length)) : ''}
        ${rows.length ? card(`<div class="jd-scroll"><table class="jd-table jd-table--wide"><thead><tr><th>Athlete</th><th>Score</th><th>Superior</th><th>Average</th><th>Apart</th><th>Limit</th><th>Base Score</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r.j ? `<button class="om-link" data-go="desk/${link(c, r.j.id)}">${esc(r.a.name)}</button>` : esc(r.a.name)}<small>${catTitle(categoryOf(comp, r.a, r.st))} · ${APP[r.app]} · ${STAGE[r.st]}${r.copy ? ' · <b>Copied from Comp 1</b>' : ''}${r.s.byHand ? ' · <b>Entered by hand</b>' : ''}</small></td><td>${Number(r.s.averageScore).toFixed(3)}</td>${r.t ? `<td>${pts(J.seatMarks(r.s)[0])}</td><td>${pts(r.t.average, 3)}</td><td>${r.t.over ? `<span class="jd-mk">${pts(r.t.gap, 3)}</span>` : pts(r.t.gap, 3)}</td><td>${pts(r.t.limit)}</td><td>${pts(r.t.base, 4).replace(/0$/, '')}</td>` : '<td colspan="5" class="jd-wait">3 judges: no check</td>'}</tr>`).join('')}</tbody></table></div>`) : note('No scores yet.')}`);
}

/** The check under the scorer's form. marks: J1 (Superior) first, in points. Returns HTML. */
export function formCheck(marks, showBase) {
    const m = marks.map(J.toCents);
    if (m.length < 4 || m.some(x => !(x >= 0 && x <= 1000))) return '';
    const r = J.panelResult(m);
    return `<div class="jd-check-box ${r.over ? 'is-over' : ''}">${line('Superior against the average of the middle two', `${pts(r.gap, 3)} apart`)}${line('Tolerance limit', pts(r.limit))}${showBase ? line('Base Score (organiser and admin only)', pts(r.base, 4).replace(/0$/, '')) : ''}${r.over ? '<p class="jd-over" role="alert">Over the tolerance limit. Tell the Superior Judge before saving.</p>' : ''}</div>`;
}

// ---------------------------------------------------------------------
// Taps, typing
// ---------------------------------------------------------------------
let pressed = false;
function bindLongPress(p) {
    let t;
    const rule = (el) => { const i = J.itemOf(el.dataset.tick); if (i) sheet(i.label, note(`${esc(i.rule)} (No. ${i.no}, ${pts(i.points)})`)); };
    p.addEventListener('pointerdown', e => { const b = e.target.closest('[data-tick]'); pressed = false; clearTimeout(t); if (b) t = setTimeout(() => { pressed = true; rule(b); }, 550); });
    ['pointerup', 'pointercancel', 'pointerleave', 'pointermove'].forEach(n => p.addEventListener(n, e => { if (n !== 'pointermove' || Math.abs(e.movementX) + Math.abs(e.movementY) > 6) clearTimeout(t); }));
    p.addEventListener('contextmenu', e => { if (e.target.closest('[data-tick]')) e.preventDefault(); });
}
function edited() { saveDraft(); render(); }
async function onClick(e) {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const d = b.dataset, [, c, id] = route;
    if (Stats.click(b)) return;
    if (d.go !== undefined) return go(d.go);
    if (d.hide) {
        const l = hiddenComps(), next = l.includes(d.hide) ? l.filter(x => x !== d.hide) : [...l, d.hide];
        try { localStorage.setItem(hideKey(), JSON.stringify(next)); } catch (err) { say('This device could not save that.', 'error'); }
        view.comp = undefined; return render();
    }
    if (d.count) { const n = view.d.counts; n[d.count] = Math.min(J.MAX_COUNT, Math.max(0, n[d.count] + Number(d.by))); return edited(); }
    if (d.tick) { if (pressed) { pressed = false; return; } const t = view.d.ticks; view.d.ticks = t.includes(d.tick) ? t.filter(x => x !== d.tick) : [...t, d.tick]; return edited(); }
    if (d.cat !== undefined) { view = { find: {}, cat: d.cat || null }; window.scrollTo(0, 0); return render(); }
    if (d.stage) { view.stage = d.stage; view.perApp = undefined; return render(); }
    if (d.app) { view.app = d.app; return render(); }
    if (d.size) { view.p.size = Number(d.size); return render(); }
    if (d.clear) { delete view.p.seats[d.clear]; render(); $(`[data-find="${d.clear}"]`)?.focus(); return; }
    if (d.seat) { view.p.seats[d.seat] = d.uid; view.find[d.seat] = ''; return render(); }
    if (d.decide) {
        const s = curScore(), x = (live[`changes:${c}/${id}`] || []).find(y => y.id === d.id);
        const ok = await sheet(d.decide === 'approved' ? 'Approve this change?' : 'Reject this change?', beforeAfter(J.markBefore(live[`all:${c}/${id}`]?.[x.judgeUid], live[`changes:${c}/${id}`], x), x.mark, s) + (d.decide === 'approved' && s.status === 'confirmed' ? note('The public score is worked out again at once.') : ''), [['cancel', 'Go back'], ['ok', d.decide === 'approved' ? 'Approve' : 'Reject', 'primary']]);
        if (!ok) return;
        try { await publish(c, id, { decide: { id: d.id, status: d.decide } }); say(d.decide === 'approved' ? 'Approved.' : 'Rejected.'); } catch (err) { failed(err, 'Your decision was not saved.'); }
        return;
    }
    if (d.review) {
        const r = await sheet('Add a "Reviewed" note', '<label class="jd-field">Note (optional)<textarea class="om-input" name="note" maxlength="500" rows="3"></textarea></label>' + note('The flag itself stays on record.'), [['cancel', 'Go back'], ['ok', 'Save note', 'primary']]);
        if (!r) return;
        setDoc(doc(collection(ctx.db, base(), 'competitions', c, 'judging', id, 'reviews')), { flagId: d.review, note: r.values.note, by: uid(), byName: me?.name || (isAdmin() ? 'Admin' : isOwner(c) ? 'Organiser' : 'Judge Supervisor'), at: serverTimestamp(), competitionId: c, scoreId: id }).then(() => say('Note saved.'), err => failed(err, 'The note was not saved.'));
        return;
    }
    switch (d.act) {
        case 'exit': return ctx.leave();
        case 'show-hidden': view.all = true; return render();
        case 'to-comp': return ctx.openComp(c);
        case 'orig': view.d.originality = !view.d.originality; return edited();
        case 'rules': return void sheet('Combination rules', J.rulesOf(curScore().code).COMBINATION[curScore().apparatus].map(i => `<p><b>${esc(i.label)}</b> (${pts(i.points)})<br>${esc(i.rule)}</p>`).join(''));
        case 'submit': return submitMark();
        case 'edit': { const ch = live[`changes:${c}/${id}`] || live[`myasks:${c}/${id}`] || []; view.d = pick(J.effectiveMark(live[`mark:${c}/${id}`], ch)); view.editing = true; window.scrollTo(0, 0); return render(); }
        case 'cancel-edit': view.editing = false; view.d = null; return render();
        case 'send-change': return sendEdit();
        case 'open-panel': return void updateDoc(scoreRef(c, id), { panelSeenAt: serverTimestamp() }).catch(err => failed(err, 'The panel did not open.'));
        case 'confirm': return confirmScore();
        case 'now': { const s = curScore(), comp = live[`comp:${c}`]; return ctx.setLive(stateKey(comp, s.category, s.stage), { team: s.team, athleteId: comp.allAthletes.find(a => String(a.id) === s.athleteId)?.id ?? null, code: s.apparatus }, c); }
        case 'hand': { const s = curScore(); return ctx.byHand(live[`comp:${c}`], s); }
        case 'save-panel': return savePanel();
    }
}
function onInput(e) {
    const t = e.target, d = t.dataset;
    if (t.id === 'jd-er') { view.d.execution = J.snapExecution(t.value, curScore().code); $('#jd-ei').value = pts(view.d.execution); $('#jd-tot').innerHTML = totHtml(curScore(), view.d); saveDraft(); }
    else if (d.find) { view.find[d.find] = t.value; render(); }
    else if (d.oreason !== undefined) view.oreason = t.value;
    else Stats.input(t);
}
function onChange(e) {
    const t = e.target, d = t.dataset;
    if (t.id === 'jd-ei') { view.d.execution = J.snapExecution(J.toCents(parseFloat(t.value.replace(',', '.'))), curScore().code); t.value = pts(view.d.execution); edited(); }
    else if (d.other !== undefined) { const v = J.toCents(parseFloat(t.value.replace(',', '.'))); view.other = Math.min(1000, Math.max(0, v || 0)); t.value = pts(view.other); render(); }
    else if (d.pick) { view[d.pick] = t.value; if (d.pick === 'comp') view.key = null; render(); }
    else if (d.req) { view.p.required[d.req] = Math.max(0, Math.round(Number(t.value) || 0)); render(); }
    else if (d.perapp !== undefined) { if (t.checked) { view.perApp = true; render(); } else dropPerApp(); }
    else Stats.input(t);
}
function onSubmit(e) {
    e.preventDefault();
    const f = e.target.dataset.form;
    if (f === 'register') saveRegistration(e.target);
    if (f === 'time') saveTime(e.target);
}

// ---------------------------------------------------------------------
// Admin: Judge Supervisors and the Verified badge (roles screen)
// ---------------------------------------------------------------------
export async function renderAdmin(el) {
    if (!isAdmin()) return;
    try {
        const [sup, list] = await Promise.all([getDocs(col('judge_supervisors')), getDocs(col('judges'))]);
        const contact = Object.fromEntries(await Promise.all(list.docs.map(async d => [d.id, (await getDoc(ref('judges', d.id, 'private', 'contact')).catch(() => null))?.data() || {}])));
        const typed = el.querySelector('input')?.value || '', typing = el.contains(document.activeElement) && document.activeElement.matches('input'); // a redraw keeps an address being typed
        el.innerHTML = `<h2>Judge Supervisors</h2><p class="jd-note">They can read flags and statistics for every competition. It sits beside any other role they have.</p>
            <form class="jd-acts"><input class="om-input" type="email" required placeholder="Email" aria-label="Supervisor's email"><button class="om-btn om-btn--primary om-btn--sm">Add supervisor</button></form>
            ${sup.docs.map(d => `<div class="jd-row jd-row--static"><span><strong>${esc(d.id)}</strong></span><button class="om-link" data-revoke="${esc(d.id)}">Remove</button></div>`).join('') || note('None yet.')}
            <h2 class="jd-gap">Registered judges</h2>${docs(list).sort((a, b) => String(a.name).localeCompare(String(b.name))).map(j => `<div class="jd-row jd-row--static"><span><strong>${esc(j.name)}</strong><small>${esc([j.club, j.district, j.state].filter(Boolean).join(' · '))}<br>${esc([contact[j.id].phone, contact[j.id].email, contact[j.id].certificate && `Certificate ${contact[j.id].certificate}`].filter(Boolean).join(' · '))}</small></span><button class="om-btn om-btn--${j.verified ? 'ghost' : 'primary'} om-btn--sm" data-verify="${esc(j.id)}" data-on="${j.verified ? '' : '1'}">${j.verified ? 'Remove Verified' : 'Mark as Verified'}</button></div>`).join('') || note('None yet.')}`;
        const field = el.querySelector('input'); field.value = typed; if (typing) field.focus({ preventScroll: true });
        el.onsubmit = async e => { e.preventDefault(); const box = el.querySelector('input'), email = box.value.trim().toLowerCase(); box.value = ''; await setDoc(ref('judge_supervisors', email), { email, assignedAt: Date.now() }).then(() => say('Supervisor added.'), err => { failed(err, 'Not added.'); const now = el.querySelector('input'); if (now && !now.value) now.value = email; }); renderAdmin(el); };
        el.onclick = async e => {
            const b = e.target.closest('button'); if (!b) return;
            if (b.dataset.revoke && confirm(`Remove ${b.dataset.revoke} as Judge Supervisor?`)) await deleteDoc(ref('judge_supervisors', b.dataset.revoke)).catch(err => failed(err, 'Not removed.'));
            else if (b.dataset.verify) await runTransaction(ctx.db, async tx => {
                // The badge is for the details on the screen, not for ones changed a second ago.
                const now = read(await tx.get(ref('judges', b.dataset.verify))), seen = docs(list).find(j => j.id === b.dataset.verify);
                if (b.dataset.on && ['name', 'club', 'district', 'state'].some(k => now[k] !== seen[k])) throw { say: 'This judge has just changed their details. Check them again.' };
                tx.update(ref('judges', b.dataset.verify), { verified: !!b.dataset.on });
            }).catch(err => failed(err, 'Not saved.'));
            else return;
            renderAdmin(el);
        };
    } catch (e) { console.error(e); el.innerHTML = note('Judges did not load. The new Firestore rules may not be deployed yet.'); }
}
