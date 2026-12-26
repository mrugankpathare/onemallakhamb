// names.js — people's names are always shown and saved as "First Letter Capital":
// "ROHAN PATIL", "rohan patil" and "rOHAN  patil" all become "Rohan Patil".
// Club and team names are always FULL CAPITALS: "Shivneri club" becomes "SHIVNERI CLUB".
// Both are corrected while typing, when saving, and when older data is read back.

// Names are shown all over the site, so characters that could be read as page code are dropped,
// and an "&" that would start a code for another character (&#39;). Apostrophes and "A & B" stay.
export const safeText = (s) => String(s ?? '').replace(/[<>"`\\]/g, '').replace(/&+(?=#|\w+;)/g, '');
/** An id (of a document or an athlete) is letters, numbers and a few signs. */
export const safeId = (s) => String(s ?? '').replace(/[^\p{L}\p{N}\p{M} _.~:@+()-]/gu, '');

export const personName = (s) => safeText(s).replace(/\s+/g, ' ').trim().toLowerCase()
    .replace(/(^|[\s\-.'’(])(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase());

const NO_TEAM = ['No-Team-Selected', 'Other', 'N/A', '__new__']; // markers, not club names
export const clubCaps = (s) => {
    const t = safeText(s).replace(/\s+/g, ' ').trim();
    return NO_TEAM.includes(t) ? t : t.toUpperCase();
};
const capsTeam = (o) => { if (o && typeof o.team === 'string' && o.team) o.team = clubCaps(o.team); };

const fix = (o, keys) => keys.forEach(k => { if (typeof o[k] === 'string' && o[k]) o[k] = personName(o[k]); });

// Anyone can write most of what is stored, so nothing read back is trusted: every piece of text is
// cleaned wherever it stands (keys too), and what the pages expect to be a list or text is made one.
export const plain = (o) => !!o && typeof o === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(o));
const TIME_PARTS = ['toMillis', 'toDate'];
export function cleanDeep(v) {
    // Names are used as labels in lists: one like "constructor" would find the list's own workings instead.
    if (typeof v === 'string') { const t = safeText(v); return t.trim() in Object.prototype ? '' : t; }
    if (Array.isArray(v)) { v.forEach((x, i) => { v[i] = cleanDeep(x); }); return v; }
    if (!plain(v)) return v; // numbers, yes/no, and the database's own times and references
    Object.keys(v).forEach(k => {
        const key = safeText(k), value = cleanDeep(v[k]);
        if (key !== k) delete v[k];
        // "constructor" and the like would change how the object itself behaves.
        // Only the database's own times have toMillis and toDate: a made-up one would stop the page.
        if (key in Object.prototype || TIME_PARTS.includes(key)) { delete v[k]; return; }
        v[key] = value;
    });
    return v;
}
const asText = (o, keys) => keys.forEach(k => { if (o[k] !== undefined && o[k] !== null && typeof o[k] !== 'string') o[k] = typeof o[k] === 'number' ? String(o[k]) : ''; });
const asMap = (o, keys) => keys.forEach(k => { if (o[k] !== undefined && o[k] !== null && !plain(o[k])) o[k] = {}; });
const asList = (o, keys) => keys.forEach(k => { if (o[k] !== undefined && o[k] !== null && !Array.isArray(o[k])) o[k] = []; });
const objects = (list) => list.filter(plain);

// The site saves banners as pictures inside the document. A link would tell its owner who opens the page.
const IMAGE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

/** Tidy a competition freshly read from the database. Team names are also keys (running order, live panel), so all change together. */
export function tidyComp(comp) {
    if (!plain(comp)) return comp;
    const image = typeof comp.imageUrl === 'string' && IMAGE.test(comp.imageUrl) ? comp.imageUrl : '';
    if (comp.imageUrl) comp.imageUrl = '';
    cleanDeep(comp);
    if (image) comp.imageUrl = image;
    if (comp.id !== undefined) comp.id = safeId(comp.id);
    asText(comp, ['name', 'organizerName', 'state', 'district', 'level', 'startDate', 'endDate', 'date', 'mode', 'ownerId', 'organizerRole']);
    asMap(comp, ['competitionSettings', 'competitionState']);
    asList(comp, ['allAthletes', 'importedRegistrations']);
    if (comp.allAthletes) {
        comp.allAthletes = objects(comp.allAthletes);
        comp.allAthletes.forEach(a => {
            if (typeof a.id !== 'number') a.id = safeId(a.id);
            asText(a, ['name', 'team', 'agegroup', 'gender', 'apparatus', 'email', 'dob', 'uid', 'omId', 'pid', 'best-championship', 'fromClub']);
            asMap(a, ['scores']);
            Object.keys(a.scores || {}).forEach(st => { if (!plain(a.scores[st])) a.scores[st] = {}; });
            asList(a, ['rejectedUids']);
            fix(a, ['name']);
            capsTeam(a);
        });
    }
    const set = comp.competitionSettings;
    if (set) {
        asText(set, ['type', 'mode', 'code', 'rankBy', 'judgingMode']);
        asMap(set, ['registrationConfig', 'scorers']);
        asList(set, ['groups', 'teams', 'championships']);
        if (set.championships) {
            set.championships = objects(set.championships).slice(0, 20);
            set.championships.forEach(c => { asText(c, ['name']); c.name = (c.name || '').slice(0, 80) || 'Championship'; c.all = c.all === true; c.groups = (Array.isArray(c.groups) ? c.groups : []).filter(k => typeof k === 'string'); });
        }
        if (set.teamSize !== undefined && set.teamSize !== null) set.teamSize = Math.min(50, Math.max(1, parseInt(set.teamSize, 10) || 6)); // a number, whatever was stored
        [set, set.registrationConfig].filter(Boolean).forEach(o => {
            asList(o, ['groups']);
            if (o.groups) { o.groups = objects(o.groups); o.groups.forEach(g => asText(g, ['prefix', 'gender', 'custom', 'limit'])); }
        });
        if (set.teams) {
            set.teams = objects(set.teams);
            set.teams.forEach(t => { asText(t, ['id', 'name', 'uid', 'kind']); if (t.name) t.name = clubCaps(t.name); });
        }
    }
    Object.keys(comp.competitionState || {}).forEach(k => {
        const st = comp.competitionState[k];
        if (!plain(st)) { delete comp.competitionState[k]; return; }
        asMap(st, ['qualifiers', 'manualRanks', 'live']);
        Object.keys(st.qualifiers || {}).forEach(q => { if (!Array.isArray(st.qualifiers[q])) st.qualifiers[q] = []; });
        if (st.teamOrder !== undefined) st.teamOrder = Array.isArray(st.teamOrder) ? [...new Set(st.teamOrder.map(clubCaps))] : [];
        if (st.live) { asText(st.live, ['team', 'code']); capsTeam(st.live); }
    });
    return comp;
}
/** A stored document with its real id: a field called "id" or "uid" inside it never counts. */
export const compFrom = (d) => tidyComp({ ...d.data(), id: d.id });
export const userFrom = (d) => tidyUser({ ...d.data(), uid: d.id });

/** Tidy a user profile: a person's own names, or a club's coach, roster and join requests. */
export function tidyUser(u) {
    if (!u) return u;
    cleanDeep(u);
    asText(u, ['role', 'name', 'fname', 'fathername', 'mothername', 'lname', 'headCoachName', 'headEmail', 'email', 'state', 'district', 'country', 'mobile',
        'address', 'pinCode', 'gender', 'team', 'teamStatus', 'omId', 'pid', 'dob', 'mergedInto']);
    asList(u, ['roster', 'pendingRequests', 'athletes', 'coachEmails', 'coachRequests', 'linkedOmIds', 'dismissedLinks', 'hiddenComps', 'acceptedClubs']);
    ['roster', 'pendingRequests', 'athletes', 'coachRequests'].forEach(k => {
        if (!u[k]) return;
        u[k] = objects(u[k]);
        u[k].forEach(p => asText(p, ['name', 'fname', 'lname', 'email', 'dob', 'gender', 'pid', 'uid']));
    });
    ['coachEmails', 'linkedOmIds', 'dismissedLinks', 'hiddenComps', 'acceptedClubs'].forEach(k => { if (u[k]) u[k] = u[k].filter(x => typeof x === 'string'); });
    if (u.role === 'player' || u.role === 'coach') fix(u, ['name', 'fname', 'fathername', 'mothername', 'lname']);
    if (u.role === 'team' && u.name) {
        // Entries sent before names were capitalised are filed under the original spelling.
        Object.defineProperty(u, 'typedName', { value: u.typedName || u.name, enumerable: false });
        u.name = clubCaps(u.name);
    }
    capsTeam(u);
    fix(u, ['headCoachName']);
    [u.roster, u.pendingRequests, u.athletes].forEach(list => Array.isArray(list) && list.forEach(p => p && fix(p, ['name', 'fname', 'lname'])));
    return u;
}

/** One cell of a CSV file. Spreadsheets run text that starts with = + - or @, so an apostrophe goes in front. */
export const csvCell = (v) => `"${(typeof v === 'string' && /^[\s\u0000-\u001f]*[=+\-@]/.test(v) ? `'${v}` : String(v ?? '')).replace(/"/g, '""')}"`;

// Every box that takes a person's name.
const NAME_INPUTS = [
    '#prof-fname', '#prof-fathername', '#prof-guardian-name', '#prof-lname', '#prof-headcoach',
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
