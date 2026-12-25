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

// ---------- The voice: the best one this phone has, or the one the scorer picked ----------
const VOICE = 'om-timer-voice';
let picked = ''; try { picked = localStorage.getItem(VOICE) || ''; } catch (e) { }
/** How good a voice is likely to sound. Phones say so only in its name, and Indian English says the names best. */
export function voiceRank(v) {
    const id = `${v.name} ${v.voiceURI}`.toLowerCase(), lang = v.lang.replace('_', '-').toLowerCase();
    return (/premium|natural|neural/.test(id) ? 30 : /enhanced/.test(id) ? 20 : /siri|google/.test(id) ? 10 : 0)
        - (/eloquence|espeak|speech\.synthesis\.voice/.test(id) ? 60 : /compact/.test(id) ? 20 : 0) // robots and joke voices
        + (lang.startsWith('en-in') ? 25 : lang.startsWith('en-gb') ? 5 : 0);
}
/** This phone's English voices, best first. */
export const voiceList = (all) => all.filter(v => /^en([-_]|$)/i.test(v.lang)).sort((a, b) => voiceRank(b) - voiceRank(a));
const voices = () => voiceList(window.speechSynthesis?.getVoices() || []);
/** The scorer's own pick, or the best. Without internet, only a voice that is on the phone itself. */
function voiceNow(localOnly) {
    const list = voices().filter(v => !(localOnly || navigator.onLine === false) || v.localService !== false);
    return list.find(v => v.voiceURI === picked) || list[0] || null;
}
function voicePicker() {
    const list = voices(), now = voiceNow();
    if (list.length < 2) return '';
    const label = (v) => `${v.name}${/india|en.in/i.test(v.name) || !/^en.in/i.test(v.lang) ? '' : ' (India)'}`;
    return `<div class="st__voice"><label for="st-voice">Voice</label><select id="st-voice" class="om-input" data-timer-voice>${list.map(v => `<option value="${esc(v.voiceURI)}" ${v === now ? 'selected' : ''}>${esc(label(v))}</option>`).join('')}</select>${btn('hear', 'Listen', 'ghost')}</div>`;
}
document.addEventListener('change', (e) => {
    if (!e.target.matches?.('[data-timer-voice]')) return;
    picked = e.target.value; try { localStorage.setItem(VOICE, picked); } catch (err) { }
    sample(e.target);
});
const sample = (el) => speak(`${el.closest('[data-timer-slot]').dataset.timerName}, get ready.`);
// Most browsers bring their voices a moment after the page.
window.speechSynthesis?.addEventListener?.('voiceschanged', () => { if (!running() && document.activeElement?.id !== 'st-voice') paintTimer(true); });

function speak(text, localOnly = false) {
    const synth = window.speechSynthesis;
    if (!synth || !window.SpeechSynthesisUtterance) { silent = true; return; }
    const u = speaking = new SpeechSynthesisUtterance(text); // kept, or some browsers drop it halfway
    u.voice = voiceNow(localOnly);
    u.lang = u.voice?.lang || 'en-IN'; u.rate = .95; u.volume = 1;
    u.onerror = (e) => {
        if (['canceled', 'interrupted'].includes(e.error)) return;
        if (!localOnly && u.voice?.localService === false) return speak(text, true); // an internet voice failed: say it with the phone's own
        console.warn('Timer voice', e.error); silent = true; paintTimer(true);
    };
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
        ${quiet || '<p class="st__note">The first two buttons call the athlete by name. Turn the volume up. Only you see the timer.</p>'}${silent ? '' : voicePicker()}`;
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
    if (act === 'hear') return sample(b);
    if (act === 'start') run = { key, name, start: Date.now(), stop: null, said: 0 };
    if (act === 'stop') run.stop = Date.now();
    if (act === 'resume') { run.stop = null; run.said = CALLS.filter(([at]) => passed() >= at).length; }
    if (act === 'reset') run = null;
    save(); follow(); paintTimer(true);
    if (act === 'stop') document.dispatchEvent(new CustomEvent('om-timer-stop', { detail: { key: run.key, seconds: passed() } }));
});
