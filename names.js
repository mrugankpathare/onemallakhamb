// names.js — people's names are always shown and saved as "First Letter Capital":
// "ROHAN PATIL", "rohan patil" and "rOHAN  patil" all become "Rohan Patil".
// Club and team names are always FULL CAPITALS: "Shivneri club" becomes "SHIVNERI CLUB".
// Both are corrected while typing, when saving, and when older data is read back.

export const personName = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase()
    .replace(/(^|[\s\-.'’(])(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase());

const NO_TEAM = ['No-Team-Selected', 'Other', 'N/A', '__new__']; // markers, not club names
export const clubCaps = (s) => {
    const t = String(s ?? '').replace(/\s+/g, ' ').trim();
    return NO_TEAM.includes(t) ? t : t.toUpperCase();
};
const capsTeam = (o) => { if (o && typeof o.team === 'string' && o.team) o.team = clubCaps(o.team); };

const fix = (o, keys) => keys.forEach(k => { if (typeof o[k] === 'string' && o[k]) o[k] = personName(o[k]); });

/** Tidy a competition freshly read from the database. Team names are also keys (running order, live panel), so all change together. */
export function tidyComp(comp) {
    (comp?.allAthletes || []).forEach(a => { if (a) { fix(a, ['name']); capsTeam(a); } });
    const listed = comp?.competitionSettings?.teams;
    if (Array.isArray(listed)) listed.forEach(t => { if (t?.name) t.name = clubCaps(t.name); });
    Object.values(comp?.competitionState || {}).forEach(st => {
        if (Array.isArray(st?.teamOrder)) st.teamOrder = [...new Set(st.teamOrder.map(clubCaps))];
        capsTeam(st?.live);
    });
    return comp;
}

/** Tidy a user profile: a person's own names, or a club's coach, roster and join requests. */
export function tidyUser(u) {
    if (!u) return u;
    if (u.role === 'player' || u.role === 'coach') fix(u, ['name', 'fname', 'fathername', 'mothername', 'lname']);
    if (u.role === 'team' && u.name) {
        // Entries sent before names were capitalised are filed under the original spelling.
        Object.defineProperty(u, 'typedName', { value: u.typedName || u.name, enumerable: false });
        u.name = clubCaps(u.name);
    }
    capsTeam(u);
    fix(u, ['headCoachName']);
    [u.roster, u.pendingRequests].forEach(list => Array.isArray(list) && list.forEach(p => p && fix(p, ['name', 'fname', 'lname'])));
    return u;
}

// Every box that takes a person's name.
const NAME_INPUTS = [
    '#prof-fname', '#prof-fathername', '#prof-mothername', '#prof-lname', '#prof-headcoach',
    '#new-roster-fname', '#new-roster-lname', '#add-athlete-fname', '#add-athlete-lname',
    '#edit-athlete-fname', '#edit-athlete-lname',
    '#sb-fname', '#sb-lname', '.reg-ath-fname', '.reg-ath-lname', '.b-fname', '.b-lname', '.admin-roster-name'
].join(',');

// Every box that takes a club or team name.
const CLUB_INPUTS = [
    '#prof-team-name', '#reg-club-name', '#admin-team-edit-name', '#edit-athlete-team-custom',
    '#add-team-custom', '#add-athlete-team-custom', '#sb-team', 'form[data-sb-form="team"] [name="name"]'
].join(',');

/** People's names are corrected on leaving the box; club names turn to capitals as they are typed. */
export function bindNameInputs() {
    document.addEventListener('focusout', (e) => {
        if (e.target.matches?.(NAME_INPUTS)) e.target.value = personName(e.target.value);
    });
    document.addEventListener('input', (e) => {
        const t = e.target;
        if (e.isComposing || !t.matches?.(CLUB_INPUTS)) return;
        const up = t.value.toUpperCase();
        if (up === t.value) return;
        const at = t.selectionStart;
        t.value = up;
        try { t.setSelectionRange(at, at); } catch (err) { /* not a text box */ }
    }, true);
}
