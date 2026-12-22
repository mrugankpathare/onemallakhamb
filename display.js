// display.js — venue screens for one competition (projector / TV / spare laptop).
//
//   • Scoreboard   live standings per category, filterable by age group and gender,
//                  either paging through categories or slowly auto-scrolling each list
//                  top to bottom, with a feed of the latest scores.
//   • Category     one category at a time in order of performance: the team that is
//     panel        up, each athlete's routine (main points, time, time penalty, final),
//                  then the team's total once its athletes have performed, then the next team.
//
// The organiser/admin opens it from the competition page (the button is hidden for
// everyone else); "Copy screen link" gives a URL that opens the same screen, with
// the same settings, on any device without signing in.
import * as Accounts from "./accounts.js";

const APP = { P: 'Pole', R: 'Rope', H: 'Hanging' };
const CODE = { pole: 'P', rope: 'R', hanging: 'H' };
const TIME_LIMIT = 90;            // seconds; matches calculateScores() in app.js
const PAGE_MS = 12000;            // scoreboard: time per category when paging
const SCROLL_PX_PER_S = 36;       // scoreboard auto-scroll speed
const AUTO = '__auto';            // panel category that follows what the scorers put on screen

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const score3 = (n) => (Number(n) || 0).toFixed(3);
const cmp = (x, y) => (x === y ? 0 : x < y ? -1 : 1);
const titleCase = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : 'Unknown';
const clock = () => new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
const fmtTime = (t) => (t > 0 ? `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}` : '—');
const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };

const D = {
    open: false, comp: null, mode: 'board',
    opts: { age: 'all', gender: 'all', flow: 'pages', cat: AUTO, app: 'all' },
    idx: 0, step: 0, lastTs: 0,
    timer: null, clockTimer: null, flash: null, flashTimer: null,
    raf: null, scrollY: 0, holdUntil: 0, edgeAt: 0, lastFrame: 0,
    idleTimer: null, ctlSig: ''
};

// ---------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------
const standingsCache = new WeakMap();
function standings(comp) {
    if (!standingsCache.has(comp)) standingsCache.set(comp, Accounts.groupStandings(comp));
    return standingsCache.get(comp);
}

/** "U-14 / Boys / Pole" → { age: 'U-14', gender: 'Boys' }; "Best Player - Girls" → { age: 'Best Player', gender: 'Girls' } */
function partsOf(group) {
    const g = String(group || '').replace(/ \((Comp 2|Comp 3)\)$/, '');
    if (g.startsWith('Best Player - ')) return { age: 'Best Player', gender: g.slice(14) };
    const p = g.split(' / ');
    return { age: p[0] || '', gender: p[1] || '' };
}

const sameGender = (a, b) => {
    a = String(a || '').toLowerCase(); b = String(b || '').toLowerCase();
    return a === b || (/^[mb]/.test(a) && /^[mb]/.test(b)) || (/^[fgw]/.test(a) && /^[fgw]/.test(b));
};

/** Apparatus an athlete performs in this competition. */
function appsOf(comp, a) {
    const s = comp.competitionSettings || {};
    if (s.type === 'invitational' && a.apparatus) return [CODE[String(a.apparatus).toLowerCase()]].filter(Boolean);
    const g = (s.groups || s.registrationConfig?.groups || []).find(x => Accounts.ageLabel(x) === a.agegroup && sameGender(x.gender, a.gender));
    if (g) return ['P', 'R', 'H'].filter(c => g[c.toLowerCase()]);
    const hanging = /^[mb]/i.test(a.gender || '') && ['A-18', 'U-18', 'U-17', 'U-19'].includes(String(a.agegroup || '').toUpperCase());
    return hanging ? ['P', 'R', 'H'] : ['P', 'R'];
}

/** A single routine's numbers, or null if it hasn't been judged. */
function detail(a, phase, code) {
    const ps = a?.scores?.[phase];
    if (!ps) return null;
    const s = ps[code] ?? ps[APP[code]] ?? ps[APP[code].toLowerCase()];
    if (s === undefined || s === null || s === '') return null;
    if (typeof s !== 'object') {                       // scorebook: one final number
        const v = Number(s);
        return isNaN(v) ? null : { final: v, main: null, time: 0, pen: 0, ded: 0, ts: 0 };
    }
    const j = (s.jScores || []).map(Number).filter(n => !isNaN(n));
    if (s.averageScore === undefined || (!j.length && !Number(s.averageScore))) return null;
    let main = typeof s.baseScore === 'number' ? s.baseScore : null;
    if (main === null && j.length >= 5) { const mid = [...j].sort((x, y) => x - y).slice(1, -1); main = mid.reduce((t, v) => t + v, 0) / mid.length; }
    else if (main === null && j.length) main = j.reduce((t, v) => t + v, 0) / j.length;
    return {
        final: Number(s.averageScore) || 0, main,
        time: Number(s.time) || 0, pen: Number(s.timeDeduction) || 0, ded: Number(s.deductions) || 0,
        ts: Number(s.timestamp) || 0
    };
}

/** Every category that can have a panel screen, with its routines (athlete × apparatus). */
const catCache = new WeakMap();
function categories(comp) {
    if (catCache.has(comp)) return catCache.get(comp);
    const s = comp.competitionSettings || {};
    const st = comp.competitionState || {};
    const ath = comp.allAthletes || [];
    const byId = new Map(ath.map(a => [a.id, a]));
    const inv = s.type === 'invitational';
    const keyOf = (a) => inv ? `${a.agegroup} / ${a.gender} / ${titleCase(a.apparatus)}` : `${a.agegroup} / ${a.gender}`;
    const pick = (ids) => (ids || []).map(id => byId.get(id)).filter(Boolean);
    const routines = (list) => list.flatMap(a => appsOf(comp, a).map(code => ({ a, code })));

    let keys = Object.keys(st);
    if (!keys.length) keys = [...new Set([...(s.groups || []).map(Accounts.groupKeyOf), ...ath.map(keyOf)])];

    const out = [];
    keys.forEach(key => {
        let phase = 'comp1', entries = [], label = key;
        if (key.startsWith('Best Player - ')) {
            phase = 'comp2';
            const members = pick(st[key]?.qualifiers?.comp2_all_round);
            const scored = ['P', 'R', 'H'].filter(c => members.some(a => detail(a, 'comp2', c)));
            entries = members.flatMap(a => (scored.length ? scored : appsOf(comp, a)).map(code => ({ a, code })));
        } else if (key.endsWith(' (Comp 2)')) {
            phase = 'comp2';
            const base = key.slice(0, -9);
            entries = routines(pick(st[key]?.qualifiers?.comp2_all_round || st[base]?.qualifiers?.comp2_all_round));
            label = `${base} · All-round final`;
        } else if (key.endsWith(' (Comp 3)')) {
            phase = 'comp3';
            const base = key.slice(0, -9);
            const q = st[key]?.qualifiers || st[base]?.qualifiers || {};
            entries = [['P', 'comp3_pole'], ['R', 'comp3_rope'], ['H', 'comp3_hanging']].flatMap(([code, qk]) => pick(q[qk]).map(a => ({ a, code })));
            label = `${base} · Apparatus finals`;
        } else {
            entries = routines(ath.filter(a => keyOf(a) === key));
        }
        if (entries.length) out.push({ key, label: Accounts.groupTitle(label), phase, entries, apps: [...new Set(entries.map(e => e.code))], ...partsOf(key) });
    });
    out.sort((x, y) => x.label.localeCompare(y.label, undefined, { numeric: true }));
    catCache.set(comp, out);
    return out;
}

function latestScore(comp) {
    let best = null;
    (comp.allAthletes || []).forEach(a => ['comp1', 'comp2', 'comp3'].forEach(phase => ['P', 'R', 'H'].forEach(code => {
        const s = a.scores?.[phase]?.[code];
        if (s && s.timestamp && (!best || s.timestamp > best.ts)) best = { a, code, phase, ts: s.timestamp, score: Number(s.averageScore ?? s) || 0 };
    })));
    return best;
}

function recentScores(comp, n) {
    const out = [];
    (comp.allAthletes || []).forEach(a => {
        if (!boardFilterMatches(a)) return;
        ['comp1', 'comp2', 'comp3'].forEach(ph => ['P', 'R', 'H'].forEach(code => {
            const s = a.scores?.[ph]?.[code];
            if (s && s.timestamp) out.push({ a, code, score: Number(s.averageScore ?? s) || 0, ts: s.timestamp });
        }));
    });
    return out.sort((x, y) => y.ts - x.ts).slice(0, n);
}

// ---------------------------------------------------------------------
// Scoreboard model
// ---------------------------------------------------------------------
const boardFilterMatches = (a) =>
    (D.opts.age === 'all' || a.agegroup === D.opts.age) && (D.opts.gender === 'all' || sameGender(a.gender, D.opts.gender));

function boardPanes() {
    const all = standings(D.comp).filter(b => {
        const p = partsOf(b.group);
        return (D.opts.age === 'all' || p.age === D.opts.age) && (D.opts.gender === 'all' || p.gender === D.opts.gender);
    });
    const live = all.filter(b => !b.final);
    return live.length ? live : all;
}
const eventLabel = (b) => (String(b.group).toLowerCase().endsWith(String(b.event).toLowerCase()) ? '' : b.event);

// ---------------------------------------------------------------------
// Panel model
// ---------------------------------------------------------------------
/** Live state the scorers set on the scoring page for one category. */
const liveOf = (key) => {
    const l = D.comp?.competitionState?.[key]?.live;
    return l && l.team ? l : null;
};

function panelCat() {
    const cats = categories(D.comp);
    if (D.opts.cat !== AUTO) return cats.find(c => c.key === D.opts.cat) || null;
    // Follow the category a scorer most recently put on screen.
    let best = null;
    cats.forEach(c => { const l = liveOf(c.key); if (l && (!best || (l.at || 0) > (best.l.at || 0))) best = { c, l }; });
    return best ? best.c : (cats[0] || null);
}

/**
 * Teams in the scorers' running order (competitionState[key].teamOrder), with each
 * athlete's routine on the live apparatus, and what is on screen right now.
 */
function panelPlan(cat) {
    const s = D.comp.competitionSettings || {};
    const st = D.comp.competitionState?.[cat.key] || {};
    const live = liveOf(cat.key);
    const code = live?.code && cat.apps.includes(live.code) ? live.code : cat.apps[0];
    const counted = Number(s.teamCount) || 0;
    const order = Array.isArray(st.teamOrder) ? st.teamOrder : [];
    const pos = (t) => { const i = order.indexOf(t); return i < 0 ? Infinity : i; };
    const blocks = new Map();
    cat.entries.filter(e => e.code === code).forEach(e => {
        const team = e.a.team || '—';
        if (!blocks.has(team)) blocks.set(team, { team, code, items: [] });
        blocks.get(team).items.push({ ...e, d: detail(e.a, cat.phase, e.code) });
    });
    const list = [...blocks.values()].sort((x, y) => cmp(pos(x.team), pos(y.team)) || x.team.localeCompare(y.team, undefined, { numeric: true }));
    list.forEach(b => {
        b.done = b.items.filter(i => i.d);
        b.wait = b.items.filter(i => !i.d);
        const finals = b.done.map(i => i.d.final).sort((x, y) => y - x);
        b.counted = counted > 0 && finals.length > counted ? counted : finals.length;
        b.cutoff = finals[b.counted - 1];
        b.total = finals.slice(0, b.counted).reduce((t, v) => t + v, 0);
    });
    const started = list.filter(b => b.done.length).sort((x, y) => y.total - x.total);
    list.forEach(b => { b.rank = started.indexOf(b) + 1; b.of = started.length; });
    const cur = live ? list.find(b => b.team === live.team) || null : null;
    const item = cur && live.athleteId !== null && live.athleteId !== undefined
        ? cur.items.find(i => String(i.a.id) === String(live.athleteId)) || null : null;
    return { list, code, live, cur, item };
}

// ---------------------------------------------------------------------
// Open / close / live updates
// ---------------------------------------------------------------------
const storeKey = (id) => `om-display:${id}`;
function loadOpts(comp, params) {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(storeKey(comp.id)) || '{}'); } catch (e) { /* ignore */ }
    const o = { ...D.opts, ...saved };
    ['age', 'gender', 'flow', 'cat', 'app'].forEach(k => { if (params?.[k]) o[k] = params[k]; });
    const m = params?.display;
    D.mode = m === 'panel' ? 'panel' : (m === 'board' || m === '1') ? 'board' : (saved.mode || 'board');
    D.opts = o;
}
function saveOpts() {
    try { localStorage.setItem(storeKey(D.comp.id), JSON.stringify({ ...D.opts, mode: D.mode })); } catch (e) { /* ignore */ }
}

/**
 * @param comp    competition ({ id, ...data })
 * @param params  optional URL-style settings: display ('board'|'panel'|'1'), age, gender, flow, cat, app
 */
export function openDisplay(comp, params = null) {
    if (!comp) return;
    D.open = true;
    D.comp = comp;
    D.idx = 0; D.step = 0; D.flash = null; D.ctlSig = '';
    D.lastTs = latestScore(comp)?.ts || 0;
    loadOpts(comp, params);

    let el = document.getElementById('om-display');
    if (!el) {
        el = document.createElement('div');
        el.id = 'om-display';
        el.className = 'om-display';
        document.body.appendChild(el);
    }
    el.innerHTML = `
        <header class="om-display__top">
            <div class="om-display__brand"><span class="om-logo" aria-hidden="true"></span><div class="om-brand__word">One<b>Mallakhamb</b></div></div>
            <div class="om-display__title">${esc(comp.name)}</div>
            <div class="om-display__right"><span class="om-live-dot"></span><span id="om-display-clock">${clock()}</span>
                <button class="om-display__x" data-display="close" aria-label="Exit display">✕</button></div>
        </header>
        <div class="om-display__bar" id="om-dbar"></div>
        <div id="om-dflash"></div>
        <div class="om-display__main" id="om-dmain"></div>
        <footer class="om-display__foot" id="om-dfoot"></footer>`;
    el.classList.add('is-open');
    document.body.classList.add('om-display-on');
    clearInterval(D.clockTimer);
    D.clockTimer = setInterval(() => { const c = document.getElementById('om-display-clock'); if (c) c.textContent = clock(); }, 15000);
    wake();
    restart();
    try { if (!document.fullscreenElement) el.requestFullscreen?.().catch(() => {}); } catch (e) { /* optional */ }
}

export function closeDisplay() {
    if (!D.open) return;
    D.open = false;
    clearTimeout(D.timer); clearInterval(D.clockTimer); clearTimeout(D.flashTimer); clearTimeout(D.idleTimer);
    cancelAnimationFrame(D.raf);
    document.getElementById('om-display')?.classList.remove('is-open', 'is-idle');
    document.body.classList.remove('om-display-on');
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}
export const isDisplayOpen = () => D.open;

/** Called on every competition snapshot. */
export function updateDisplay(comp) {
    if (!D.open || !comp || comp.id !== D.comp?.id) return;
    D.comp = comp;
    const L = latestScore(comp);
    if (L && L.ts > D.lastTs) {
        D.lastTs = L.ts;
        if (D.mode === 'board') {
            if (boardFilterMatches(L.a)) {
                D.flash = L;
                const at = boardPanes().findIndex(b => b.rows.some(r => r.a.id === L.a.id));
                if (at >= 0 && at !== cur(boardPanes().length, D.idx)) { D.idx = at; D.scrollY = 0; }
                D.scrollToId = L.a.id;
                clearTimeout(D.flashTimer);
                D.flashTimer = setTimeout(() => { D.flash = null; paint(); }, 8000);
            }
            restart();
            return;
        }
    }
    paint();
}

const cur = (n, i) => (n ? ((i % n) + n) % n : 0);

/** (Re)start the rotation for the current mode, then paint. */
function restart() {
    clearTimeout(D.timer);
    cancelAnimationFrame(D.raf);
    paint();
    if (D.mode !== 'board') return;               // panel: driven by the scorers, never auto-advances
    if (D.opts.flow === 'scroll') {
        D.holdUntil = performance.now() + 2500; D.edgeAt = 0; D.lastFrame = 0;
        D.raf = requestAnimationFrame(scrollTick);
    } else {
        schedule();
    }
}

function schedule() {
    clearTimeout(D.timer);
    D.timer = setTimeout(() => step(1), PAGE_MS);
}

function step(d) {
    if (D.mode !== 'board') return;
    D.idx += d; D.scrollY = 0;
    restart();
}

// Auto-scroll: hold at the top, glide down, hold at the bottom, then the next category.
function scrollTick(now) {
    if (!D.open || D.mode !== 'board' || D.opts.flow !== 'scroll') return;
    const dt = D.lastFrame ? Math.min(100, now - D.lastFrame) : 0;
    D.lastFrame = now;
    const sc = document.getElementById('om-dscroll');
    if (sc && now >= D.holdUntil) {
        const max = sc.scrollHeight - sc.clientHeight;
        if (max <= 2 || D.scrollY >= max - 1) {
            if (!D.edgeAt) D.edgeAt = now;
            if (now - D.edgeAt > (max <= 2 ? PAGE_MS : 4000)) { D.idx++; D.scrollY = 0; D.edgeAt = 0; D.holdUntil = now + 2500; paint(); }
        } else {
            D.scrollY = Math.min(max, D.scrollY + SCROLL_PX_PER_S * dt / 1000);
            sc.scrollTop = D.scrollY;
        }
    }
    D.raf = requestAnimationFrame(scrollTick);
}

// Controls fade away when the mouse is still, so the screen stays clean.
function wake() {
    const el = document.getElementById('om-display');
    if (!el) return;
    el.classList.remove('is-idle');
    clearTimeout(D.idleTimer);
    D.idleTimer = setTimeout(() => {
        if (!el.contains(document.activeElement) || document.activeElement === document.body || document.activeElement?.tagName === 'BUTTON') el.classList.add('is-idle');
    }, 3500);
}

// ---------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------
function paint() {
    if (!D.open || !document.getElementById('om-dmain')) return;
    paintControls();
    if (D.mode === 'panel') paintPanel(); else paintBoard();
}

function paintControls() {
    const bar = document.getElementById('om-dbar');
    if (!bar) return;
    const cats = categories(D.comp);
    const ages = [...new Set(cats.map(c => c.age).filter(Boolean))].sort((x, y) => x.localeCompare(y, undefined, { numeric: true }));
    const genders = [...new Set(cats.map(c => c.gender).filter(Boolean))].sort();
    const sig = JSON.stringify([D.mode, D.opts, ages, genders, cats.map(c => c.key)]);
    if (sig === D.ctlSig) return;
    if (bar.contains(document.activeElement) && document.activeElement.tagName === 'SELECT') return; // don't close an open menu
    D.ctlSig = sig;
    const opt = (v, label, on) => `<option value="${esc(v)}" ${on ? 'selected' : ''}>${esc(label)}</option>`;
    const seg = (v, label) => `<button class="${D.mode === v ? 'is-on' : ''}" data-dmode="${v}">${label}</button>`;
    const boardCtl = `
        <label><span>Age group</span><select data-dopt="age">${opt('all', 'All age groups', D.opts.age === 'all')}${ages.map(a => opt(a, Accounts.groupTitle(a), D.opts.age === a)).join('')}</select></label>
        <label><span>Gender</span><select data-dopt="gender">${opt('all', 'All', D.opts.gender === 'all')}${genders.map(g => opt(g, g, D.opts.gender === g)).join('')}</select></label>
        <label><span>List</span><select data-dopt="flow">${opt('pages', 'Page through categories', D.opts.flow !== 'scroll')}${opt('scroll', 'Auto-scroll top to bottom', D.opts.flow === 'scroll')}</select></label>`;
    const panelCtl = `
        <label><span>Category</span><select data-dopt="cat">${opt(AUTO, 'Follow the scorers (latest live category)', D.opts.cat === AUTO)}${cats.map(c => opt(c.key, c.label, D.opts.cat === c.key)).join('')}</select></label>`;
    bar.innerHTML = `
        <div class="om-display__seg">${seg('board', 'Scoreboard')}${seg('panel', 'Category panel')}</div>
        ${D.mode === 'panel' ? panelCtl : boardCtl}
        <button class="om-display__link" data-display="link">Copy screen link</button>`;
}

function paintFlash() {
    const f = document.getElementById('om-dflash');
    if (!f) return;
    const L = D.mode === 'board' ? D.flash : null;
    f.innerHTML = L ? `<div class="om-display__flash"><span class="om-label">New score · ${APP[L.code]}</span><strong>${esc(L.a.name)}</strong><em>${esc(L.a.team || '')}</em><b>${score3(L.score)}</b></div>` : '';
}

function paintBoard() {
    paintFlash();
    const main = document.getElementById('om-dmain');
    const panes = boardPanes();
    const n = panes.length;
    const i = cur(n, D.idx);
    const pane = panes[i];
    const scroll = D.opts.flow === 'scroll';
    const flashId = D.flash?.a.id;
    const medals = ['gold', 'silver', 'bronze'];
    const fit = Math.max(4, Math.min(12, Math.floor((window.innerHeight - 320) / 76)));
    const rows = pane ? (scroll ? pane.rows : pane.rows.slice(0, fit)) : [];
    const filtered = D.opts.age !== 'all' || D.opts.gender !== 'all';

    const board = pane ? `
        <div class="om-display__cat"><span>${esc(Accounts.groupTitle(pane.group))}</span>${eventLabel(pane) ? `<b>${esc(eventLabel(pane))}</b>` : ''}<span class="om-tag ${pane.final ? 'om-tag--final' : 'om-tag--live'}">${pane.final ? 'Final' : 'Live'}</span></div>
        <div class="om-display__scroll ${scroll ? 'is-scroll' : ''}" id="om-dscroll"><ol class="om-display__rows">${rows.map(r => `
            <li class="om-display__row ${r.a.id === flashId ? 'is-new' : ''}" data-aid="${esc(r.a.id)}">
                <span class="om-medal om-medal--${medals[r.rank - 1] || 'none'}">${r.rank}</span>
                <span class="om-display__who"><strong>${esc(r.a.name)}</strong><em>${esc(r.a.team || '')}</em></span>
                <span class="om-display__score">${score3(r.score)}</span>
            </li>`).join('')}</ol></div>
        ${!scroll && pane.rows.length > fit ? `<p class="om-display__more">+ ${pane.rows.length - fit} more athletes</p>` : ''}`
        : `<p class="om-display__idle">${filtered ? 'No scores in this age group / gender yet.' : 'Scores will appear here as soon as the first routine is judged.'}</p>`;

    const recent = recentScores(D.comp, 7);
    main.innerHTML = `<div class="om-display__body">
        <section class="om-display__board">${board}</section>
        <aside class="om-display__side">
            <p class="om-label">Latest scores</p>
            ${recent.length ? recent.map(r => `<div class="om-display__recent"><span class="om-display__app">${APP[r.code]}</span><span class="om-display__who"><strong>${esc(r.a.name)}</strong><em>${esc(r.a.team || '')}</em></span><span class="om-display__score">${score3(r.score)}</span></div>`).join('')
            : '<p class="om-display__idle" style="font-size:1rem">No scores yet.</p>'}
        </aside></div>`;

    const sc = document.getElementById('om-dscroll');
    if (sc && scroll) {
        if (D.scrollToId != null) {
            const row = sc.querySelector(`[data-aid="${CSS.escape(String(D.scrollToId))}"]`);
            if (row) { D.scrollY = Math.max(0, row.offsetTop - sc.clientHeight / 3); D.holdUntil = performance.now() + 6000; D.edgeAt = 0; }
            D.scrollToId = null;
        }
        sc.scrollTop = D.scrollY;
    }

    document.getElementById('om-dfoot').innerHTML = `
        <button data-display="prev" aria-label="Previous category">‹</button>
        <div class="om-display__dots">${panes.length <= 40 ? panes.map((_, k) => `<span class="${k === i ? 'is-on' : ''}"></span>`).join('') : `<em>${i + 1} / ${n}</em>`}</div>
        <button data-display="next" aria-label="Next category">›</button>`;
}

function statBox(label, value, note = '', cls = '') {
    return `<div class="om-pcard__stat ${cls}"><span>${label}</span><b>${value}</b>${note ? `<em>${note}</em>` : ''}</div>`;
}

function paintPanel() {
    paintFlash();
    const main = document.getElementById('om-dmain');
    const foot = document.getElementById('om-dfoot');
    const cat = panelCat();
    if (!cat) {
        main.innerHTML = '<p class="om-display__idle" style="padding:2rem">No categories in this competition yet.</p>';
        foot.innerHTML = '';
        return;
    }
    const { list, code, live, cur, item } = panelPlan(cat);
    const place = cur ? list.indexOf(cur) + 1 : 0;
    const head = `
        <section class="om-catp__head">
            <div><p class="om-label">${cat.phase === 'comp1' ? 'Category' : 'Final'}</p><h2>${esc(cat.label)}</h2>${cat.apps.length > 1 || cat.phase !== 'comp1' ? `<b>${APP[code]}</b>` : ''}</div>
            ${cur ? `<div class="om-catp__now"><p class="om-label">${item ? 'Now performing' : 'Team'} · ${APP[code]}</p><h3>${esc(cur.team)}</h3>
                <p>Team ${place} of ${list.length} · ${cur.wait.length ? `${cur.done.length} of ${cur.items.length} scored` : `All ${cur.items.length} scored`}</p></div>` : ''}
        </section>`;
    const runningOrder = (hi) => `<p class="om-label">Running order · ${APP[code]}</p><ol class="om-catp__roster om-catp__roster--teams">
        ${list.map((b, n) => `<li class="${b === hi ? 'is-now' : ''} ${b.done.length ? '' : 'is-wait'}"><span><i>${n + 1}</i>${esc(b.team)}</span><b>${b.done.length ? score3(b.total) : '—'}</b></li>`).join('')}
    </ol>`;
    const roster = (b, hiItem) => `<p class="om-label">${esc(b.team)} · ${APP[code]}</p><ol class="om-catp__roster">
        ${b.items.map(i => `<li class="${i === hiItem ? 'is-now' : ''} ${i.d ? '' : 'is-wait'}"><span>${esc(i.a.name)}</span><b>${i.d ? score3(i.d.final) : 'Awaiting'}</b></li>`).join('')}
    </ol>`;

    let stage, side;
    if (!live || !cur) {
        stage = `<div class="om-tcard"><p class="om-label">Running order</p><h1>${esc(cat.label)}</h1>
            <p class="om-tcard__note">Waiting for the scorer to bring the first team on screen.</p></div>`;
        side = runningOrder(null);
    } else if (item) {
        const d = item.d;
        const over = d ? Math.max(0, Math.round(d.time - TIME_LIMIT)) : 0;
        const n = cur.items.indexOf(item) + 1;
        stage = `
            <div class="om-pcard">
                <p class="om-label">${APP[code]} · Athlete ${n} of ${cur.items.length}</p>
                <h1>${esc(item.a.name)}</h1>
                <p class="om-pcard__team">${esc(item.a.team || '')}</p>
                ${d ? `<div class="om-pcard__stats">
                    ${statBox('Main points', d.main === null ? '—' : score3(d.main))}
                    ${statBox('Time', fmtTime(d.time), d.time ? `${Math.round(d.time)} s` : '')}
                    ${statBox('Penalty', d.main === null ? '—' : (d.pen ? `−${score3(d.pen)}` : '0'), d.main === null ? '' : (d.pen ? `${over} s over ${TIME_LIMIT} s` : 'Within time'), d.pen ? 'is-pen' : '')}
                    ${statBox('Final score', score3(d.final), '', 'is-final')}
                </div>
                ${d.ded ? `<p class="om-pcard__note">Includes other deductions of −${score3(d.ded)}</p>` : ''}`
                : `<div class="om-pcard__await"><span>Status</span><b>Awaiting score</b></div>`}
            </div>`;
        side = roster(cur, item);
    } else {
        const b = cur;
        const note = [
            b.counted < b.done.length ? `Best ${b.counted} of ${b.done.length} count` : '',
            b.done.length && b.of > 1 ? `${ordinal(b.rank)} of ${b.of} teams on ${APP[code]}${list.some(o => o.wait.length) ? ' so far' : ''}` : ''
        ].filter(Boolean).join(' · ');
        stage = `
            <div class="om-tcard">
                <p class="om-label">Team total · ${APP[code]}</p>
                <h1>${esc(b.team)}</h1>
                <div class="om-tcard__total">${b.done.length ? score3(b.total) : '—'}</div>
                ${note ? `<p class="om-tcard__note">${note}</p>` : ''}
                <ol class="om-tcard__list">${b.items.map(i => `<li class="${!i.d ? 'is-wait' : (b.counted < b.done.length && i.d.final < b.cutoff ? 'is-drop' : '')}"><span>${esc(i.a.name)}</span><b>${i.d ? score3(i.d.final) : 'Awaiting'}</b></li>`).join('')}</ol>
            </div>`;
        side = runningOrder(b);
    }

    main.innerHTML = `<div class="om-catp">${head}<div class="om-catp__body"><section class="om-catp__stage">${stage}</section><aside class="om-catp__side">${side}</aside></div></div>`;
    foot.innerHTML = '';
}

// ---------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------
function screenLink() {
    const p = new URLSearchParams({ c: D.comp.id, display: D.mode });
    if (D.mode === 'board') {
        if (D.opts.age !== 'all') p.set('age', D.opts.age);
        if (D.opts.gender !== 'all') p.set('gender', D.opts.gender);
        if (D.opts.flow === 'scroll') p.set('flow', 'scroll');
    } else {
        if (D.opts.cat !== AUTO) p.set('cat', D.opts.cat);
    }
    return `${location.origin}${location.pathname}?${p.toString()}`;
}

async function copyLink(btn) {
    const url = screenLink();
    try { await navigator.clipboard.writeText(url); btn.textContent = 'Link copied ✓'; }
    catch (e) { prompt('Copy this link:', url); }
    setTimeout(() => { if (btn.isConnected) btn.textContent = 'Copy screen link'; }, 2500);
}

export function bindDisplay() {
    window.addEventListener('resize', () => { if (D.open) paint(); });
    document.addEventListener('mousemove', () => { if (D.open) wake(); });
    document.addEventListener('click', (e) => {
        if (!D.open) return;
        const m = e.target.closest('[data-dmode]');
        if (m) { D.mode = m.dataset.dmode; D.idx = 0; D.step = 0; D.scrollY = 0; D.flash = null; saveOpts(); restart(); return; }
        const d = e.target.closest('[data-display]');
        if (!d) return;
        const act = d.dataset.display;
        if (act === 'close') closeDisplay();
        else if (act === 'prev') step(-1);
        else if (act === 'next') step(1);
        else if (act === 'link') copyLink(d);
    });
    document.addEventListener('change', (e) => {
        const s = e.target.closest?.('[data-dopt]');
        if (!s || !D.open) return;
        D.opts[s.dataset.dopt] = s.value;
        if (s.dataset.dopt === 'cat') D.opts.app = 'all';
        D.idx = 0; D.step = 0; D.scrollY = 0; D.flash = null; D.ctlSig = '';
        saveOpts();
        s.blur();
        restart();
    });
    document.addEventListener('keydown', (e) => {
        if (!D.open || e.target.closest?.('select')) return;
        if (e.key === 'Escape') closeDisplay();
        if (e.key === 'ArrowRight') step(1);
        if (e.key === 'ArrowLeft') step(-1);
    });
}
