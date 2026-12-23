// set-timer.js — the scorer's stopwatch with a voice. It runs only on the scorer's own phone: nothing about it
// is sent to the big screen, the public pages or the judges. Stopping it fills in the time box, and the scorer saves.
//   Get ready → "Rohan Patil, get ready."   Start please → "Rohan Patil, start please."
//   Start timer → 1:00 "One minute over."   1:30 "Time up."   It keeps counting until Stop.
// A page shows it with timerSlot(key, name) in its HTML, then paintTimer(). `om-timer-stop` carries the time.
import { esc } from "./hub.js";

const CALLS = [[60, 'One minute over.'], [90, 'Time up.']];
const STORE = 'om-set-timer';
let run = null, tick = 0, lock = null, speaking = null, silent = false; // run: { key, name, start, stop, said }
try { run = JSON.parse(sessionStorage.getItem(STORE)); } catch (e) { } // a refresh in the middle of a set keeps the time

const save = () => { try { if (run) sessionStorage.setItem(STORE, JSON.stringify(run)); else sessionStorage.removeItem(STORE); } catch (e) { } };
const running = () => !!run && run.stop === null;
const passed = () => (run ? Math.max(0, Math.floor(((run.stop ?? Date.now()) - run.start) / 1000)) : 0); // whole seconds only
export const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function speak(text) {
    const synth = window.speechSynthesis;
    if (!synth || !window.SpeechSynthesisUtterance) { silent = true; return; }
    const voices = synth.getVoices(), find = (l) => voices.find(v => v.lang.replace('_', '-').toLowerCase().startsWith(l));
    const u = speaking = new SpeechSynthesisUtterance(text); // kept, or some browsers drop it halfway
    u.voice = find('en-in') || find('en-gb') || find('en') || null;
    u.lang = u.voice?.lang || 'en-IN'; u.rate = .95; u.volume = 1;
    u.onerror = (e) => { if (!['canceled', 'interrupted'].includes(e.error)) { console.warn('Timer voice', e.error); silent = true; paintTimer(true); } };
    if (synth.speaking || synth.pending) synth.cancel();
    synth.speak(u);
}

// The phone must not go to sleep in the middle of a set, or the calls would come late.
async function stayAwake(on) {
    try {
        if (on && !lock) { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); if (!running()) stayAwake(false); }
        if (!on) { await lock?.release(); lock = null; }
    } catch (e) { lock = null; }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && running()) stayAwake(true); });

function beat() {
    if (!running()) return;
    const s = passed();
    CALLS.forEach(([at, text], i) => {
        if (s < at || run.said > i) return;
        run.said = i + 1; save();
        if (s - at < 3) speak(text); // a call that comes late would only confuse
    });
    document.querySelectorAll('[data-timer-clock]').forEach(el => { if (el.textContent !== clock(s)) el.textContent = clock(s); el.classList.toggle('is-over', s >= 90); });
}
function follow() { clearInterval(tick); tick = 0; if (running()) { tick = setInterval(beat, 100); stayAwake(true); } else stayAwake(false); }

export const timerSlot = (key, name) => `<section class="st" data-timer-slot="${esc(key)}" data-timer-name="${esc(name)}" aria-label="Timer"></section>`;
const btn = (act, label, kind) => `<button type="button" class="om-btn om-btn--${kind}" data-timer="${act}" data-f="timer-${act}">${label}</button>`;
function html(slot) {
    const mine = run?.key === slot.dataset.timerSlot, s = passed();
    const face = `<div class="st__clock ${s >= 90 ? 'is-over' : ''}" role="timer" data-timer-clock>${clock(s)}</div>`;
    const quiet = silent ? '<p class="st__note">This phone has no voice for the calls. Make them yourself.</p>' : '';
    if (running() && !mine) return `<p class="st__note">The timer is running for <strong>${esc(run.name)}</strong>.</p>${face}<div class="st__acts">${btn('reset', 'Stop and clear it', 'ghost')}</div>`;
    if (running()) return `${face}<div class="st__acts">${btn('stop', 'Stop: set finished', 'primary')}</div>${quiet || (navigator.userActivation?.hasBeenActive === false ? '<p class="st__note">Tap the screen once to turn the voice back on.</p>' : '')}`;
    if (mine) return `${face}<div class="st__acts st__acts--two">${btn('resume', 'Keep counting', 'ghost')}${btn('reset', 'Reset', 'ghost')}</div><p class="st__note">Stopped. The time is filled in. Save it, or tap “Keep counting” if you stopped too early.</p>`;
    return `<div class="st__acts st__acts--two">${btn('ready', 'Get ready', 'ghost')}${btn('call', 'Start please', 'ghost')}</div><div class="st__acts">${btn('start', 'Start timer', 'primary')}</div>
        ${quiet || '<p class="st__note">The first two buttons call the athlete by name. Turn the volume up. Only you see the timer.</p>'}`;
}
/** Fills the slots on the page. Safe to call after every redraw. */
export function paintTimer(force = false) {
    document.querySelectorAll('[data-timer-slot]').forEach(slot => {
        if (!force && slot.childElementCount) return;
        const f = slot.contains(document.activeElement);
        slot.innerHTML = html(slot);
        if (f) slot.querySelector('button')?.focus({ preventScroll: true });
    });
    if (running() && !tick) follow();
}
/** The time of a stopped set that is not saved yet, in seconds, or null. */
export const stoppedTime = (key) => (run?.key === key && run.stop !== null ? passed() : null);
/** The time was saved: ready for the next athlete. */
export function clearTimer(key) { if (run?.key === key && run.stop !== null) { run = null; save(); paintTimer(true); } }

document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-timer]');
    if (!b) return;
    const { timerSlot: key, timerName: name } = b.closest('[data-timer-slot]').dataset, act = b.dataset.timer;
    if (act === 'ready') return speak(`${name}, get ready.`);
    if (act === 'call') return speak(`${name}, start please.`);
    if (act === 'start') run = { key, name, start: Date.now(), stop: null, said: 0 };
    if (act === 'stop') run.stop = Date.now();
    if (act === 'resume') { run.stop = null; run.said = CALLS.filter(([at]) => passed() >= at).length; }
    if (act === 'reset') run = null;
    save(); follow(); paintTimer(true);
    if (act === 'stop') document.dispatchEvent(new CustomEvent('om-timer-stop', { detail: { key: run.key, seconds: passed() } }));
});
