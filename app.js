// --- Configuration ---
const __firebase_config = {
    apiKey: "AIzaSyAT5M76tmMbXHm2Cd3WE0ozVrfRrhGQ-Vk",
    authDomain: "mallakkhamb.firebaseapp.com",
    projectId: "mallakkhamb",
    storageBucket: "mallakkhamb.appspot.com",
    messagingSenderId: "1021098712929",
    appId: "1:1021098712929:web:982374cb69f68314522f20",
    measurementId: "G-MYCNN9WWK5"
};
const __app_id = "mallakkhamb";

// --- Imports ---
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, GoogleAuthProvider, OAuthProvider, signInWithPopup, signOut, onAuthStateChanged, connectAuthEmulator, signInWithCredential } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, onSnapshot, setDoc, deleteDoc, addDoc, collection, query, serverTimestamp, where, getDocs, getDoc, deleteField, runTransaction, writeBatch, updateDoc, FieldPath, orderBy, limit, connectFirestoreEmulator } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Local testing only: on localhost with ?emulator=1 the app talks to the Firebase emulators
// (never the live project) and exposes a test sign-in. It does nothing on the live site.
function useLocalEmulators(db, auth) {
    const local = ['localhost', '127.0.0.1'].includes(location.hostname);
    try { if (local && new URLSearchParams(location.search).has('emulator')) sessionStorage.setItem('om-emulator', '1'); } catch (e) { }
    let on = false;
    try { on = local && sessionStorage.getItem('om-emulator') === '1'; } catch (e) { }
    if (!on) return;
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    window.__omTestSignIn = (email) => signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true })));
    window.__omTestAdminEmail = () => ADMIN_EMAIL;
    console.info('OneMallakhamb: using local Firebase emulators');
}
import * as Accounts from "./accounts.js";
import * as Scorebook from "./scorebook.js";
import * as Hub from "./hub.js";
import * as Judging from "./judging.js";
import * as Judges from "./judges.js";
import * as PlayerIds from "./player-ids.js";
import * as Clubs from "./clubs.js";
import * as Roster from "./club-roster.js";
import * as Invites from "./invites.js";
import { championshipEditor, choice, groupName, rowId } from "./championships.js";
import { openResultsPdf } from "./results-pdf.js";
import { timerSlot, paintTimer, stoppedTime, clearTimer } from "./set-timer.js";
import * as Stats from "./player-stats-page.js";
import { teamStatsHtml, bindTeamStats } from "./team-stats-page.js";
import { initCleanup, openCleanup } from "./cleanup.js";
import { clubCaps, personName, safeText, safeId, tidyComp, tidyUser, compFrom, userFrom, cleanDeep, csvCell, bindNameInputs } from "./names.js";
import { INDIA_STATES, DISTRICTS } from "./locations.js";
bindNameInputs();
const OFFICIAL_ROLES = Hub.OFFICIAL_ROLES;

// --- State ---
const ADMIN_EMAIL = "mrugankpatharepersonal@gmail.com";
let allAthletes = [], competitionSettings = {}, competitionState = {};
let allTeamRosters = {};
let currentGroupKey = null, currentCompetitionId = null;
let confirmAction = null, db, auth, currentUser = null, userProfile = null;
let competitions = [];
let unsubscribeCompetition, unsubscribeLobby, unsubscribeBanner, unsubscribeUser;
let competitionImageBase64 = null;
let editingAthleteId = null;
let editingCompImageBase64 = null;
let lobbyCurrentPage = 1;
const compsPerPage = 6;
let securityCallback = null;
let addingAthleteGroupKey = null;
let bannerTexts = ["powered by Mallakhamb Ek Dhyas"];
let bannerInterval = null;
let activeTeamFilter = 'All Teams';
let showArchivedAdmin = false;
let editRanksGroupKey = null;
let editFinalistsGroupKey = null;
let allUsersList = [];
let adminTeamsList = [];
let pendingCSVState = null;

// Date of the privacy policy and terms people agree to. Change it when either page changes
// in a way that matters, and everyone is asked again the next time they save their profile.
const CONSENT_VERSION = '2026-12-17';

// --- Page Elements ---
const pages = {
    login: document.getElementById('login-page'),
    lobby: document.getElementById('lobby-page'),
    setup: document.getElementById('setup-page'),
    dashboard: document.getElementById('dashboard-page'),
    groupScoring: document.getElementById('group-scoring-page'),
    finalsScoring: document.getElementById('finals-scoring-page'),
    registration: document.getElementById('registration-page'),
    profile: document.getElementById('profile-page'),
    'role-management': document.getElementById('role-management-page'),
    'audit-logs': document.getElementById('audit-logs-page'),
    jurisdiction: document.getElementById('jurisdiction-page'),
    scorebook: document.getElementById('scorebook-page'),
    judging: document.getElementById('judging-page'),
    unpublished: document.getElementById('unpublished-page')
};

const loadingOverlay = document.getElementById('loading-overlay');
const userEmailSpan = document.getElementById('user-email');
const loginBtn = document.getElementById('login-btn');
const themeToggleBtn = document.getElementById('theme-toggle-btn');
const logoutBtn = document.getElementById('logout-btn');
const profileBtn = document.getElementById('profile-btn');
const createCompBtn = document.getElementById('create-comp-btn');
const adminArchiveBtn = document.getElementById('admin-archive-btn');
const adminBannerBtn = document.getElementById('admin-banner-btn');
const adminUsersBtn = document.getElementById('admin-users-btn');
const adminTeamsBtn = document.getElementById('admin-teams-btn');
const adminPlayersBtn = document.getElementById('admin-players-btn');
const adminInboxBtn = document.getElementById('admin-inbox-btn');
const loginError = document.getElementById('login-error');
const getFeaturedBanner = document.getElementById('get-featured-banner');

const featuredCompsSection = document.getElementById('featured-comps-section');
const featuredCompetitionList = document.getElementById('featured-competition-list');
const competitionList = document.getElementById('competition-list');
const searchCompInput = document.getElementById('search-comp-input');

const competitionNameInput = document.getElementById('competition-name');
const organizerNameInput = document.getElementById('organizer-name');
const organizerPasscodeInput = document.getElementById('organizer-passcode');
const setupError = document.getElementById('setup-error');
const competitionModeSelect = document.getElementById('competition-mode');
const federationOptions = document.getElementById('federation-options');
const invitationalOptions = document.getElementById('invitational-options');
const bestPlayerCheckbox = document.getElementById('best-player-checkbox');
const bestPlayerCountWrapper = document.getElementById('best-player-count-wrapper');
const bestPlayerQualifiersInput = document.getElementById('best-player-qualifiers');
const teamMaxSizeInput = document.getElementById('team-max-size');
const teamCountScoresInput = document.getElementById('team-count-scores');
const startCompBtn = document.getElementById('start-comp-btn');
const dashboardTitle = document.getElementById('dashboard-title');
const competitionSummary = document.getElementById('competition-summary');
const groupSelectionSection = document.getElementById('group-selection-section');
const groupSelectionDashboard = document.getElementById('group-selection-dashboard');

const setupGroupsContainer = document.getElementById('setup-groups-container');
const addSetupGroupBtn = document.getElementById('add-setup-group-btn');

const bestPlayerSection = document.getElementById('best-player-section');
const bestPlayerDashboard = document.getElementById('best-player-dashboard');

const modal = document.getElementById('scoring-modal');
const modalTitle = document.getElementById('modal-title');
const modalInputs = { j1: document.getElementById('modal-j1'), j2: document.getElementById('modal-j2'), j3: document.getElementById('modal-j3'), j4: document.getElementById('modal-j4'), superior: document.getElementById('modal-superior'), time: document.getElementById('modal-time'), deductions: document.getElementById('modal-deductions') };
const modalJ1Label = document.getElementById('modal-j1-label');
const modalJ4Wrapper = document.getElementById('modal-j4-wrapper');
const modalSuperiorWrapper = document.getElementById('modal-superior-wrapper');

const confirmModal = document.getElementById('confirm-modal');
const confirmModalTitle = document.getElementById('confirm-modal-title');
const confirmModalText = document.getElementById('confirm-modal-text');

const securityModal = document.getElementById('security-code-modal');
const securityCodeInput = document.getElementById('security-code-input');
const securityCodeError = document.getElementById('security-code-error');

const addAthleteModal = document.getElementById('add-athlete-modal');
const addAthleteFname = document.getElementById('add-athlete-fname');
const addAthleteLname = document.getElementById('add-athlete-lname');
const addAthleteTeamSelect = document.getElementById('add-athlete-team-select');
const addAthleteTeamCustom = document.getElementById('add-athlete-team-custom');
const addAthleteError = document.getElementById('add-athlete-error');
const addAthleteGroupLabel = document.getElementById('add-athlete-group-label');

const addTeamModal = document.getElementById('add-team-modal');
const addTeamSelect = document.getElementById('add-team-select');
const addTeamCustom = document.getElementById('add-team-custom');
const addTeamError = document.getElementById('add-team-error');
const addTeamGroupLabel = document.getElementById('add-team-group-label');
const addTeamMaxLimit = document.getElementById('add-team-max-limit');

const dashboardImage = document.getElementById('dashboard-image');
const compImageInput = document.getElementById('comp-image-input');
const imagePreview = document.getElementById('image-preview');
const editAthleteModal = document.getElementById('edit-athlete-modal');
const editAthleteFnameInput = document.getElementById('edit-athlete-fname');
const editAthleteLnameInput = document.getElementById('edit-athlete-lname');

const editAthleteTeamSelect = document.getElementById('edit-athlete-team-select');
const editAthleteTeamCustom = document.getElementById('edit-athlete-team-custom');
const editAthleteAgeSelect = document.getElementById('edit-athlete-age-select');
const editAthleteAgeCustom = document.getElementById('edit-athlete-age-custom');
const editAthleteGenderSelect = document.getElementById('edit-athlete-gender-select');
const editAthleteGenderCustom = document.getElementById('edit-athlete-gender-custom');

const publishCompCheckbox = document.getElementById('publish-comp-checkbox');
const publishToggleBtn = document.getElementById('publish-toggle-btn');
const lobbyPagination = document.getElementById('lobby-pagination');

const bannerRotatingText = document.getElementById('banner-rotating-text');
const bannerSettingsModal = document.getElementById('banner-settings-modal');
const newBannerTextInput = document.getElementById('new-banner-text');
const bannerTextList = document.getElementById('banner-text-list');

const regSetupModal = document.getElementById('registration-setup-modal');
const regEnableToggle = document.getElementById('reg-enable-toggle');
const regConfigSection = document.getElementById('reg-config-section');
const regSaveBtn = document.getElementById('save-reg-setup-btn');

const adminUsersModal = document.getElementById('admin-users-modal');
const adminUserRoleFilter = document.getElementById('admin-user-role-filter');
const adminUserSearch = document.getElementById('admin-user-search');
const adminUsersTbody = document.getElementById('admin-users-tbody');
const adminEditUserModal = document.getElementById('admin-edit-user-modal');

let currentScoring = {};
let serverState = {}; // the categories as last received
let serverAthletes = []; // the athlete list as last received (see saveStateToFirestore)
/** Which stage a dashboard card scores: comp1, comp2 (also Best Player) or comp3. */
const stageOfCard = (groupKey) => groupKey.endsWith('(Comp 3)') ? 'comp3' : groupKey.endsWith('(Comp 2)') || groupKey.startsWith('Best Player') ? 'comp2' : 'comp1';
const FORMAT_NAME = { standard: '5 judges', '4_judge': '4 judges', '3_judge': '3 judges' };
const formatName = (f) => FORMAT_NAME[f] || FORMAT_NAME.standard;

// --- Globals functions exposure ---
window.toggleAccordion = function (id) {
    const el = document.getElementById(id);
    if (el) { el.classList.toggle('hidden'); }
};

const formatDate = (start, end) => {
    if (!start && !end) return 'Date TBD';
    const startStr = start ? new Date(start).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
    if (!end || start === end) return startStr;
    const endStr = end ? new Date(end).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
    return `${startStr} - ${endStr}`;
};

const groupTitle = Accounts.groupTitle; // for text on screen only; data-* attributes keep the full key
/** Values written inside onclick="fn(...)". Nothing a person typed can end the text or the attribute. */
const js = (...args) => Hub.esc(args.map(a => JSON.stringify(a === undefined ? null : a)).join(', '));
const normalizeString = (str) => (str || '').replace(/\s+/g, ' ').trim().toLowerCase();

// An association role (district / state / national) and its territory come only from
// admin_roles, which only the admin can write. A role typed into a profile is ignored:
// a profile claiming one without an assignment has to choose player, coach or club again.
async function applyOfficialRole(user) {
    if (!userProfile || !user) return;
    userProfile.storedRole = userProfile.role;
    let assigned = null;
    try {
        const snap = await getDoc(doc(db, `/artifacts/${__app_id}/public/data/admin_roles`, (user.email || '').toLowerCase()));
        assigned = snap.exists() ? snap.data() : false;
    } catch (e) {
        console.warn('Association role check failed', e);
    }
    if (assigned && OFFICIAL_ROLES.includes(assigned.role)) {
        userProfile.role = assigned.role;
        userProfile.state = assigned.state || userProfile.state;
        userProfile.district = assigned.district || userProfile.district;
    } else if (OFFICIAL_ROLES.includes(userProfile.role)) {
        // No assignment: back to choosing a role. If the check itself failed, act as signed-in only.
        userProfile.role = assigned === false ? '' : 'pending';
        if (assigned !== false) window.omToast?.('Your association role could not be checked. Reload the page to try again.', 'error');
    }
}

// --- Player IDs, clubs, performance (player-ids.js, clubs.js, player-stats-page.js) ---
function initPlayerTools() {
    const c = { db, appId: __app_id, getUser: () => currentUser, getProfile: () => userProfile, onChange: onClubsChanged, onSwitch: onClubSwitched };
    PlayerIds.initPlayerIds(c);
    Clubs.initClubs(c);
    Invites.initInvites({ ...c, onInvites: onInvitesChanged, enterTeam: (id) => checkRegistrationAccess(id) });
    initCleanup(c);
    Stats.bindStats(() => paintPlayerStats());
    bindTeamStats();
}
let paintPlayerStats = () => { };

// The club being worked on; for an association, its own profile (it enters a district or state team).
const clubOrMe = () => Clubs.current() || userProfile;
let entryNeedsClub = null; // a competition the coach opened before having a club
let editingAthlete = null; // the roster athlete in the form, or null while adding

// A coach's clubs loaded or changed: by this coach, another coach, or a player asking to join.
function onClubsChanged() {
    Invites.watchInvites();
    if (!currentUser || !userProfile) return;
    const onProfile = pages.profile.classList.contains('active');
    if (entryNeedsClub && onProfile && Clubs.current()) { const id = entryNeedsClub; entryNeedsClub = null; checkRegistrationAccess(id); return; }
    if (!registerCompId) updateAuthUI(currentUser);
    if (onProfile) renderUserDashboard().catch(console.error);
}
function onInvitesChanged() {
    if (!registerCompId) Hub.renderHub();
    const box = document.getElementById('club-invitations'); // its own place, so what the coach is typing stays
    if (box) box.innerHTML = Invites.invitesHtml();
}
function onClubSwitched() {
    editingAthlete = null;
    if (pages.registration.classList.contains('active')) { checkRegistrationAccess(entryCompId); return; }
    document.getElementById('user-dash-content').innerHTML = ''; // nothing typed for one club may land in another
    onClubsChanged();
}
let entryCompId = null;
let preRegisteredClub = false; // the admin set up a club for this new account

// Claims a club's ID for the signed-in player. A first ID also decides the club, because the club made it.
async function claimPlayerId(rawId) {
    const got = await PlayerIds.claim(rawId, userProfile);
    // One ID per person: the first ID a club gave replaces the one made at sign-up, which stays linked.
    if (got && userProfile.omId !== got.omId && !PlayerIds.claimedIds().some(d => d.omId !== got.omId && d.clubUid)) {
        const linkedOmIds = [...new Set([got.omId, userProfile.omId, ...(userProfile.linkedOmIds || [])].filter(Boolean))];
        await setDoc(doc(db, `/artifacts/${__app_id}/public/data/users`, currentUser.uid), { omId: got.omId, linkedOmIds }, { merge: true });
        Object.assign(userProfile, { omId: got.omId, linkedOmIds });
    }
    const noClub = !userProfile.team || ['No-Team-Selected', 'Other'].includes(userProfile.team);
    if (got?.team && (noClub || clubCaps(userProfile.team) === got.team)) {
        await setDoc(doc(db, `/artifacts/${__app_id}/public/data/users`, currentUser.uid), { team: got.team, teamStatus: 'approved' }, { merge: true });
        Object.assign(userProfile, { team: got.team, teamStatus: 'approved' });
    }
    return got;
}

const ownPlayerId = () => PlayerIds.ensureOwnId(userProfile).catch(e => console.warn('Own player ID', e.message));

// Player profiles are private: only the player and the admin may change one. A club never
// looks a player up by email; the player's own sign-in (autoLinkPlayerToTeam) reads the
// club's roster and sets their club status. Returns false when there is nothing this account may do.
async function updateUserByEmail(email, data) {
    if (!email || !currentUser) return false;
    const usersPath = `/artifacts/${__app_id}/public/data/users`;
    if ((currentUser.email || '').toLowerCase() === email.toLowerCase()) {
        await setDoc(doc(db, usersPath, currentUser.uid), data, { merge: true });
        return true;
    }
    if (currentUser.email !== ADMIN_EMAIL) return false;
    const snap = await getDocs(query(collection(db, usersPath), where("email", "==", email)));
    const players = snap.docs.filter(d => d.data().role === 'player');
    if (players.length !== 1) return false; // none, or not clear whose it is
    await setDoc(doc(db, usersPath, players[0].id), data, { merge: true });
    return true;
}
let lastProfileSaveAt = 0;
let savedProfileOf = null; // the account whose profile was saved on this page

// --- Auto-Sync Player Globals ---
window.autoSyncPlayerGlobals = async (email, name, teamName) => {
    if (!email || !name || !teamName) return;
    email = email.toLowerCase();

    try {
        // 1. Ensure user profile is properly linked to the team
        await updateUserByEmail(email, { team: teamName, teamStatus: 'approved' });

        // 2. Link this player's results in every competition — exact name within this team only,
        //    done transactionally so live scores are never overwritten.
        await Accounts.linkFromRoster({ email, name, teamName });
    } catch (e) {
        console.error("Auto-sync background task failed:", e);
        window.omToast?.(`${name}'s club link was not updated. Try again.`, 'error');
    }
};

window.syncTeamRosterEmailsToCompetitions = async (teamName, roster) => {
    try {
        for (const r of (roster || [])) {
            if (r.email && r.name) await Accounts.linkFromRoster({ email: r.email, name: r.name, teamName });
        }
    } catch (e) { console.error("Deep roster sync failed:", e); }
};

// --- Roster Auto-Sync Utility ---
async function fetchAllTeamRosters() {
    if (!currentUser) { allTeamRosters = {}; return; } // rosters are private to signed-in users
    const usersRef = collection(db, `/artifacts/${__app_id}/public/data/users`);
    
    let conditions = [where("role", "==", "team")];

    if (typeof competitionSettings !== 'undefined' && competitionSettings && competitionSettings.type !== 'invitational' && competitionSettings.type !== 'regular') {
        if (userProfile && userProfile.role === 'district_admin') {
            conditions.push(where("state", "==", userProfile.state));
            conditions.push(where("district", "==", userProfile.district));
        } else if (userProfile && userProfile.role === 'state_admin') {
            conditions.push(where("state", "==", userProfile.state));
        }
    }

    const qTeams = query(usersRef, ...conditions);
    const teamSnap = await getDocs(qTeams);
    allTeamRosters = {};
    teamSnap.docs.forEach(doc => {
        const data = tidyUser(doc.data());
        allTeamRosters[data.name] = { uid: doc.id, roster: Roster.openRoster(data) }; // names only: the rest is the club's
    });
}

async function syncPlayersToTeamRoster(teamName, playersArray) {
    teamName = clubCaps(teamName);
    let teamUid;

    const isAdminUser = currentUser?.email === ADMIN_EMAIL;
    // A club's roster belongs to the club: only its coaches or the admin add to it.
    // Organisers' new athletes stay in the competition; the club adds them to its roster.
    if (allTeamRosters[teamName] && !isAdminUser && !Clubs.all().some(c => c.uid === allTeamRosters[teamName].uid)) return;
    if (!allTeamRosters[teamName]) {
        // Create a placeholder club account (admin only: nobody else may create another account's profile).
        if (isAdminUser) {
            try {
                teamUid = "placeholder_" + Date.now() + "_" + Math.floor(Math.random()*1000);
                const placeholderEmail = `placeholder_${Date.now()}@placeholder.com`;
                const newTeamData = {
                    name: teamName,
                    role: 'team',
                    email: placeholderEmail,
                    isPlaceholder: true,
                    athletes: [],
                    state: userProfile?.state || '',
                    district: userProfile?.district || ''
                };
                await setDoc(doc(db, `/artifacts/${__app_id}/public/data/users`, teamUid), newTeamData);
                allTeamRosters[teamName] = { uid: teamUid, roster: [] };
            } catch (err) {
                console.error("Failed to create placeholder team", err);
                window.omToast?.(`A club account for ${teamName} was not created. The athletes are still in the competition.`, 'error');
                return;
            }
        } else {
            return;
        }
    } else {
        teamUid = allTeamRosters[teamName].uid;
    }

    const isNew = (roster) => (p, i, all) => [...roster, ...all.slice(0, i)].every(r => r.name.toLowerCase() !== p.name.toLowerCase());
    if (playersArray.some(isNew(allTeamRosters[teamName].roster))) {
        try {
            const saved = await Clubs.change(teamUid, c => ({
                roster: [...c.roster, ...playersArray.filter(isNew(c.roster)).map(p => ({
                    name: p.name,
                    dob: p.dob || '',
                    gender: p.gender || 'Boys',
                    district: p.district || '',
                    addedAt: Date.now(),
                    isPlaceholder: true
                }))]
            }));
            allTeamRosters[teamName].roster = saved.roster;
            await window.syncTeamRosterEmailsToCompetitions(teamName, saved.roster);
        } catch (e) {
            console.error("Roster sync failed", e);
            window.omToast?.(`${teamName}'s roster was not updated. The athletes are still in the competition.`, 'error');
        }
    }
}

// Club accounts by name, whatever capitals the stored name was typed in.
async function teamDocsNamed(name) {
    const snap = await getDocs(query(collection(db, `/artifacts/${__app_id}/public/data/users`), where("role", "==", "team")));
    return snap.docs.filter(d => clubCaps(d.data().name) === clubCaps(name));
}

async function syncPlayerProfileToRoster(profileData, userEmail) {
    if (profileData.role !== 'player') return;
    const teamName = profileData.team;
    if (!teamName || teamName === 'Other' || teamName === 'No-Team-Selected') {
        await PlayerIds.askClub(userProfile, '').catch(e => console.warn('Player ID', e.message));
        return;
    }

    // A club nobody has checked yet gets no player's date of birth.
    const named = await teamDocsNamed(teamName), teamDocs = named.filter(d => d.data().confirmed !== false);
    if (named.length && !teamDocs.length) window.omToast?.(`Your profile is saved. The site administrator has not confirmed ${clubCaps(teamName)} yet, so no request was sent. Save your profile again in a few days.`, 'error');
    const myId = PlayerIds.claimedIds().find(d => d.omId === userProfile?.omId);

    if (teamDocs.length) {
        await PlayerIds.askClub(userProfile, teamDocs[0].id).catch(e => console.warn('Player ID not shown to the club', e.message));
        for (const teamDoc of teamDocs) {
            const myPids = PlayerIds.claimedIds().map(d => d.pid);
            const existingInRoster = await Roster.myLine(teamDoc.id, teamDoc.data(), { email: userEmail, name: profileData.name, pids: myPids, anyName: true });

            if (existingInRoster) {
                // Already on the club's roster: only the player's own status changes.
                // (The roster belongs to the club; the club adds the player's email there.)
                await setDoc(doc(db, `/artifacts/${__app_id}/public/data/users`, currentUser.uid), { teamStatus: 'approved' }, { merge: true });
                if (userProfile) userProfile.teamStatus = 'approved';

                // Automatically Link and Sync with Active Competitions
                window.autoSyncPlayerGlobals(userEmail, profileData.name, clubCaps(teamDoc.data().name));
            }
            // Linked by ID: an earlier request has nothing left to ask.
            if (existingInRoster && myPids.includes(existingInRoster.pid)) await removePlayerFromOldTeam(teamName, userEmail);
            // On the roster but not yet with this account's ID: the coach still says yes, which links the two.
            if (!existingInRoster || (myId && !myPids.includes(existingInRoster.pid))) {
                const asked = await Roster.myRequest(teamDoc.id, teamDoc.data(), userEmail).catch(() => null);
                if (!asked || (myId && asked.pid !== myId.pid)) {
                    try {
                        // Only this player, the club's coaches and the admin can read it.
                        await Roster.ask(teamDoc.id, currentUser.uid, { name: profileData.name, dob: profileData.dob, gender: profileData.gender, email: userEmail, ...(myId && { pid: myId.pid }) });
                    } catch (e) {
                        console.error('Join request failed', e);
                        window.omToast?.(`Your profile was saved, but the request to join ${clubCaps(teamDoc.data().name)} was not sent. Save your profile again to retry.`, 'error');
                    }
                }
            }
        }
    }
}

async function autoLinkPlayerToTeam(userEmail, userUid, currentSelectedTeam) {
    try {
        const usersRef = collection(db, `/artifacts/${__app_id}/public/data/users`);
        const qTeams = query(usersRef, where("role", "==", "team"));
        const teamSnap = await getDocs(qTeams);

        let matchedTeam = null;
        let stillPending = false;
        const me = String(userEmail || '').toLowerCase();
        const myIds = await PlayerIds.loadMine().catch(() => []), myPids = myIds.map(d => d.pid);
        // A coach put them on the roster with their ID, whatever club their profile names.
        const byId = teamSnap.docs.find(t => Roster.openRoster(t.data()).some(p => p.pid && myIds.some(d => d.pid === p.pid && d.clubUid === t.id)));

        // The player's status follows the club's own lists: on the roster (by email, or by name
        // where the club gave no email) = approved; gone from roster and requests = rejected/removed.
        for (const club of teamSnap.docs.filter(d => clubCaps(d.data().name) === clubCaps(currentSelectedTeam))) {
            if (await Roster.myLine(club.id, club.data(), { email: me, name: userProfile?.name, pids: myPids })) matchedTeam = clubCaps(club.data().name);
            if (await Roster.myRequest(club.id, club.data(), me)) stillPending = true;
        }
        if (!matchedTeam && !stillPending && byId) matchedTeam = clubCaps(byId.data().name);
        const clubExists = teamSnap.docs.some(d => clubCaps(d.data().name) === clubCaps(currentSelectedTeam));

        if (!matchedTeam && clubExists && userProfile?.teamStatus === 'pending' && !stillPending
            && Date.now() - lastProfileSaveAt > 15000) {
            await setDoc(doc(db, `/artifacts/${__app_id}/public/data/users`, userUid), { teamStatus: 'rejected' }, { merge: true });
        } else if (matchedTeam) {
            if (userProfile && (userProfile.teamStatus !== 'approved' || clubCaps(userProfile.team) !== matchedTeam)) {
                await setDoc(doc(db, `/artifacts/${__app_id}/public/data/users`, userUid), {
                    team: matchedTeam,
                    teamStatus: 'approved'
                }, { merge: true });
                if (currentUser?.uid !== userUid || !userProfile) return; // signed out meanwhile
                Object.assign(userProfile, { team: matchedTeam, teamStatus: 'approved' });
                if (pages.profile.classList.contains('active')) renderUserDashboard().catch(console.error);
            }
        } else if (userProfile && userProfile.teamStatus === 'approved' && userProfile.team && userProfile.team !== 'No-Team-Selected') {
            if (teamSnap.docs.some(d => clubCaps(d.data().name) === clubCaps(userProfile.team))) {
                await setDoc(doc(db, `/artifacts/${__app_id}/public/data/users`, userUid), {
                    teamStatus: 'removed',
                    team: 'No-Team-Selected'
                }, { merge: true });
            }
        }
    } catch (e) {
        console.error("AutoLink error:", e);
    }
}

async function removePlayerFromOldTeam(oldTeamName, userEmail) {
    if (!oldTeamName || oldTeamName === 'Other' || oldTeamName === 'No-Team-Selected') return;

    const [teamDoc] = await teamDocsNamed(oldTeamName);

    if (teamDoc) {
        // A player can withdraw their own pending request; only the club changes its roster.
        try {
            await Roster.withdraw(teamDoc.id, userEmail);
        } catch (e) {
            console.error('Withdrawing join request failed', e);
            window.omToast?.(`Your request to join ${clubCaps(oldTeamName)} could not be withdrawn. Ask the club to reject it.`, 'error');
        }
    }
}

const sameRequest = (a, b) => (a.email || '').toLowerCase() === (b.email || '').toLowerCase() && a.name === b.name;
window.approvePlayerRequest = async (index) => {
    const club = Clubs.current(), p = club?.pendingRequests?.[index];
    if (!p) return;

    try {
        // A player who already has their own ID keeps it: approving links it to the club.
        const own = await PlayerIds.askedId(club.uid, p.pid);
        if (own) await Clubs.addPlayer(club, own.omId, p.email);
        else await Clubs.change(club.uid, c => {
            if (!c.pendingRequests.some(r => sameRequest(r, p))) return null; // another coach has just answered it
            const athlete = { name: p.name, dob: p.dob || '', gender: p.gender || 'Boys', email: p.email || '', addedAt: Date.now() };
            return {
                roster: c.roster.some(a => Clubs.samePerson(a, athlete)) ? c.roster.map(a => (Clubs.samePerson(a, athlete) ? { ...a, email: a.email || athlete.email } : a)) : [...c.roster, athlete],
                pendingRequests: c.pendingRequests.filter(r => !sameRequest(r, p))
            };
        }, true);
    } catch (e) {
        console.error('Approve failed', e);
        window.omToast?.(/another account/.test(e.message) ? e.message : `${p.name} was not added. Check your connection and try again.`, 'error');
        return;
    }
    // The player's account picks up "approved" from this roster the next time they sign in.
    window.omToast?.(`${p.name} added to your roster.`, 'ok');
};

window.rejectPlayerRequest = async (index) => {
    const club = Clubs.current(), p = club?.pendingRequests?.[index];
    if (!p) return;
    if (!confirm("Are you sure you want to reject this request?")) return;

    try {
        await Clubs.change(club.uid, c => ({ pendingRequests: c.pendingRequests.filter(r => !sameRequest(r, p)) }), true);
        // The player's account shows "rejected" the next time they sign in.
    } catch (e) {
        console.error('Reject failed', e);
        window.omToast?.('The request was not rejected. Check your connection and try again.', 'error');
    }
};

window.editRosterPlayer = (index) => {
    const p = Clubs.current()?.roster?.[index];
    if (!p) return;
    const parts = p.name.split(' ');

    document.getElementById('new-roster-fname').value = parts[0] || '';
    document.getElementById('new-roster-lname').value = parts.slice(1).join(' ') || '';
    document.getElementById('new-roster-dob').value = p.dob;
    document.getElementById('new-roster-email').value = p.email || '';
    document.getElementById('new-roster-gender').value = p.gender || 'Boys';

    const btn = document.getElementById('add-to-roster-btn');
    btn.textContent = "Update Player";
    editingAthlete = { ...p };
    window.scrollTo({ top: document.getElementById('new-roster-fname').offsetTop - 100, behavior: 'smooth' });
};

window.deleteRosterPlayer = async (index) => {
    const club = Clubs.current(), p = club?.roster?.[index];
    if (!p) return;
    if (!confirm(`Are you sure you want to remove ${p.name} from your roster?`)) return;

    try {
        await Clubs.change(club.uid, c => {
            const at = c.roster.findIndex(a => Clubs.samePerson(a, p)); // one entry, even if a name is listed twice
            return at < 0 ? null : { roster: c.roster.filter((_, i) => i !== at) };
        });
        if (editingAthlete && Clubs.samePerson(editingAthlete, p)) editingAthlete = null;
        // The player's account shows "removed" the next time they sign in.
    } catch (e) {
        alert("The player was not removed. Check your connection and try again.");
    }
};

window.deleteAdminRosterPlayer = async (uid, index) => {
    const t = adminTeamsList.find(x => x.uid === uid);
    if (!t || !t.roster) return;
    if (!confirm(`Remove ${t.roster[index].name} from ${t.name}?`)) return;

    const { k, email: pEmail } = t.roster[index];
    try {
        await Clubs.change(uid, c => ({ roster: c.roster.filter(r => r.k !== k) }));
        t.roster.splice(index, 1);
        if (pEmail) {
            const snapU = await getDocs(query(collection(db, `/artifacts/${__app_id}/public/data/users`), where("email", "==", pEmail)));
            const theirs = snapU.docs.filter(d => d.data().role === 'player' && clubCaps(d.data().team) === clubCaps(t.name));
            if (theirs.length === 1) await setDoc(theirs[0].ref, { teamStatus: 'removed', team: 'No-Team-Selected' }, { merge: true });
        }
    } catch (e) { saveFailed(e); return; }

    const rosterUl = document.getElementById('admin-team-edit-roster');
    if (t.roster.length > 0) {
        rosterUl.innerHTML = t.roster.map((r, i) => `
            <li class="flex items-center gap-2 p-2 border-b border-slate-100">
                <input type="text" class="admin-roster-name flex-grow border border-slate-300 rounded p-1 text-sm" value="${Hub.esc(r.name)}">
                <input type="date" class="admin-roster-dob w-28 border border-slate-300 rounded p-1 text-sm text-slate-600" value="${r.dob || ''}">
                <input type="email" class="admin-roster-email w-40 border border-slate-300 rounded p-1 text-sm text-slate-600" value="${r.email || ''}" placeholder="Email (For Sync)">
                <button onclick="deleteAdminRosterPlayer(${js(uid, i)})" class="text-red-500 hover:text-red-700 font-bold px-2">&times;</button>
            </li>
        `).join('');
    } else {
        rosterUl.innerHTML = '<li class="p-2 text-slate-400 italic text-xs">No roster members remaining.</li>';
    }
};

window.deleteAdminTeam = async (uid, teamName) => {
    if (!confirm(`Are you sure you want to permanently delete the team "${teamName}" and its entire roster? This cannot be undone.`)) return;
    try {
        if (!uid.startsWith('comp_')) {
            await Roster.removeClub(uid);
        } else {
            alert("This team was generated from a CSV and doesn't have a dedicated user profile yet. It will disappear when the competition is deleted.");
            return;
        }
        adminTeamsList = adminTeamsList.filter(t => t.uid !== uid);
        loadAdminTeams();
    } catch (e) {
        alert("Error deleting team: " + e.message);
    }
};

window.viewPlayerDetails = (name, dob, team, email, source, uid) => {
    const modal = document.getElementById('admin-player-details-modal');
    const content = document.getElementById('admin-player-details-content');
    content.innerHTML = `
        <div class="flex border-b border-slate-100 pb-2"><span class="w-1/3 font-bold">Name:</span> <span class="w-2/3">${Hub.esc(name)}</span></div>
        <div class="flex border-b border-slate-100 py-2"><span class="w-1/3 font-bold">DOB:</span> <span class="w-2/3">${Hub.esc(dob)}</span></div>
        <div class="flex border-b border-slate-100 py-2"><span class="w-1/3 font-bold">Team:</span> <span class="w-2/3">${Hub.esc(team)}</span></div>
        <div class="flex border-b border-slate-100 py-2"><span class="w-1/3 font-bold">Email:</span> <span class="w-2/3">${Hub.esc(email)}</span></div>
        <div class="flex border-b border-slate-100 py-2"><span class="w-1/3 font-bold">Source:</span> <span class="w-2/3 bg-slate-100 px-2 rounded w-max">${Hub.esc(source)}</span></div>
    `;
    modal.classList.add('active');
}

// Only rows with their own profile have this button; the others go with their club, entry or competition.
window.deleteAdminPlayer = async (uid) => {
    if (!uid || !confirm("Are you sure you want to delete this player?")) return;
    try {
        await deleteDoc(doc(db, `/artifacts/${__app_id}/public/data/users`, uid));
        await loadAdminPlayers();
    } catch (e) { console.error(e); alert("Error deleting player."); }
};


// --- Core Functions ---
const HOME_TITLE = document.title;
const PAGE_TITLES = {
    login: 'Sign in', setup: 'New competition', registration: 'Enter athletes', profile: 'My profile',
    'role-management': 'Roles and directory', 'audit-logs': 'Audit log', jurisdiction: 'My area'
};
const COMP_PAGES = ['dashboard', 'groupScoring', 'finalsScoring', 'scorebook', 'unpublished', 'judging'];
let judgingFrom = null; // the competition page the judging page was opened from
const setTitle = (pageId) => {
    const name = COMP_PAGES.includes(pageId) ? currentCompetitionData?.name : PAGE_TITLES[pageId];
    document.title = name ? `${name} | OneMallakhamb` : HOME_TITLE;
};

let pageTimer;
const switchPage = (pageId) => {
    // Leaving a competition for any other page also drops ?c= from the address, so a refresh
    // stays on the page shown. (Not before the opening ?c= link itself has been followed.)
    if (!COMP_PAGES.includes(pageId) && deepLinkDone && currentCompetitionId) leaveCompetition();
    if (pageId === 'judging') judgingFrom = ['groupScoring', 'finalsScoring'].find(p => pages[p].classList.contains('active')) || null;
    else {
        if (pages.judging.classList.contains('active')) Judges.stop();
        if (Judges.onRoute()) history.replaceState(history.state, '', location.pathname + location.search);
    }
    setTitle(pageId);
    if (PAGE_TITLES[pageId] || pageId === 'lobby') window.scrollTo(0, 0);
    Object.values(pages).forEach(page => {
        if(page) page.classList.remove('active')
    });
    clearTimeout(pageTimer); // two quick switches must not leave both pages showing
    pageTimer = setTimeout(() => {
        if(pages[pageId]) pages[pageId].classList.add('active')
    }, 50);
    loadingOverlay.style.display = 'none';
};

// --- Admin dropdown (header) ---
(() => {
    const wrap = document.getElementById('om-admin');
    const toggle = document.getElementById('om-admin-toggle');
    if (!wrap || !toggle) return;
    const setOpen = (open) => { wrap.classList.toggle('open', open); toggle.setAttribute('aria-expanded', String(open)); };
    toggle.addEventListener('click', (e) => { e.stopPropagation(); setOpen(!wrap.classList.contains('open')); });
    wrap.querySelector('.om-admin__menu').addEventListener('click', () => setOpen(false));
    document.addEventListener('click', (e) => { if (!wrap.contains(e.target)) setOpen(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
})();

// --- Dark Mode Logic ---
if (localStorage.getItem('theme') === 'dark' || (!('theme' in localStorage) && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
    document.documentElement.classList.add('dark');
} else {
    document.documentElement.classList.remove('dark');
}

themeToggleBtn?.addEventListener('click', () => {
    if (document.documentElement.classList.contains('dark')) {
        document.documentElement.classList.remove('dark');
        localStorage.setItem('theme', 'light');
    } else {
        document.documentElement.classList.add('dark');
        localStorage.setItem('theme', 'dark');
    }
});

const isAssignedScorer = (groupKey, app = null) => {
    if (document.body.classList.contains('is-admin') || document.body.classList.contains('is-owner')) return true;
    if (!currentUser) return false;
    const assignedGroups = (competitionSettings && competitionSettings.scorers && competitionSettings.scorers[currentUser.email.toLowerCase()]) || [];

    // Exact match (full access)
    if (assignedGroups.includes(groupKey)) return true;

    // Apparatus-specific match (e.g. U-14 / Boys - Pole)
    if (app && assignedGroups.includes(`${groupKey} - ${app}`)) return true;

    // General check: if checking group access (app is null), allow if they have ANY apparatus in this group
    if (!app && assignedGroups.some(g => g.startsWith(`${groupKey} - `))) return true;

    return false;
};

// --- Private competition config (passcode + scorer assignments) ---
// Lives at competitions/{id}/private/config, readable only by owner, admin and the scorers listed
// in it. It is merged into competitionSettings in memory only, and never saved to the public doc.
const privateConfigRef = (compId) => doc(db, `/artifacts/${__app_id}/public/data/competitions/${compId}/private/config`);
let privateConfig = null;
let unsubscribePrivateConfig = null;

function applyPrivateConfig() {
    if (!competitionSettings) return;
    if (privateConfig) {
        competitionSettings.scorers = privateConfig.scorers || {};
        competitionSettings.passcode = privateConfig.passcode;
    }
    const email = (currentUser?.email || '').toLowerCase();
    document.body.classList.toggle('is-scorer', !!(email && competitionSettings.scorers && competitionSettings.scorers[email]));
}

// The judges' marks behind each final score live in private/scores (see splitMarks in judging.js).
// They are joined to allAthletes in memory, for the organiser, admin and scorers only.
const scoreMarksRef = (compId) => doc(db, `/artifacts/${__app_id}/public/data/competitions/${compId}/private/scores`);
let scoreMarks = null; // null until loaded
let unsubscribeScoreMarks = null;
const marksLoaded = () => {
    if (!scoreMarks) window.omToast?.("The judges' marks are still loading. Try again in a moment.", 'error');
    return !!scoreMarks;
};

function watchPrivateConfig(compId) {
    if (unsubscribePrivateConfig) { unsubscribePrivateConfig(); unsubscribePrivateConfig = null; }
    if (unsubscribeScoreMarks) { unsubscribeScoreMarks(); unsubscribeScoreMarks = null; }
    privateConfig = null;
    scoreMarks = null;
    document.body.classList.remove('is-scorer');
    if (!compId || !currentUser) return;
    unsubscribeScoreMarks = onSnapshot(scoreMarksRef(compId), (snap) => {
        if (compId !== currentCompetitionId) return;
        scoreMarks = cleanDeep(snap.data()?.marks || {});
        Judging.joinMarks(allAthletes, scoreMarks);
    }, () => { /* the public: no marks */ });
    unsubscribePrivateConfig = onSnapshot(privateConfigRef(compId), (snap) => {
        if (compId !== currentCompetitionId) return;
        privateConfig = snap.exists() ? cleanDeep(snap.data()) : null;
        if (privateConfig) privateConfig.scorers = Object.fromEntries(Object.entries(privateConfig.scorers || {}).filter(([, v]) => Array.isArray(v)));
        applyPrivateConfig();
        if (pages.dashboard?.classList.contains('active')) buildGroupSelectionDashboard();
        Scorebook.refresh();
    }, () => { /* not owner, admin or a listed scorer: nothing to show */ });
}

/** Write scorers/passcode to the private doc (owner or admin only). */
async function savePrivateConfig(changes) {
    try {
        // What is not being changed is read again: it may not have loaded yet, or another device changed it.
        const now = (await getDoc(privateConfigRef(currentCompetitionId))).data() || {};
        const scorers = changes.scorers ?? now.scorers ?? {};
        const data = {
            passcode: changes.passcode ?? now.passcode ?? '',
            scorers,
            scorerEmails: Object.keys(scorers).map(e => e.toLowerCase())
        };
        await setDoc(privateConfigRef(currentCompetitionId), data);
        privateConfig = data;
        applyPrivateConfig();
        return true;
    } catch (e) {
        console.error('Error saving private config', e);
        window.omToast?.('That change was not saved. Only the organiser or admin can change scorers.', 'error');
        return false;
    }
}

const saveStateToFirestore = async (dataToSave) => {
    if (!currentCompetitionId || !currentUser) return;

    // Passcode and scorer emails are private: never write them back to the public competition doc.
    if (dataToSave.competitionSettings) {
        const { scorers, passcode, ...publicSettings } = dataToSave.competitionSettings;
        dataToSave = { ...dataToSave, competitionSettings: publicSettings };
    }

    // Only the organiser and the admin save this way. A scorer saves one score (saveOneScore) or the
    // running order and big screen of their category (saveStage), and the rules refuse anything wider.
    if (!isBoss()) return;

    // Recalculate totals before saving, so the saved total is never one score behind the screen.
    if (Array.isArray(dataToSave.allAthletes)) dataToSave.allAthletes.forEach(computeTotals);

    const competitionDocRef = doc(db, `/artifacts/${__app_id}/public/data/competitions`, currentCompetitionId);
    // Each part is replaced whole. Merging inside it would bring back what was taken out (a changed rank, a running order).
    const mergeFields = Object.entries(dataToSave).flatMap(([k, v]) => (k === 'competitionSettings' ? Object.keys(v).map(s => new FieldPath(k, s)) : [k]));
    try {
        // Scorers and Superior Judges save scores at the same time. Read the list again and apply only
        // what changed on this device, so nobody's score is wiped.
        // Either way the public list gets final scores only, and the marks go to the private document
        // in the same write.
        if (Array.isArray(dataToSave.allAthletes)) {
            const { athletes: local, marks } = Judging.splitMarks(dataToSave.allAthletes);
            const changed = Object.fromEntries(Object.entries(marks).filter(([k, m]) => !Judging.sameMarks(m, scoreMarks?.[k])));
            const base = Judging.splitMarks(serverAthletes).athletes;
            await runTransaction(db, async (tx) => {
                const server = Judging.splitMarks((await tx.get(competitionDocRef)).data()?.allAthletes).athletes;
                const merged = Judging.mergeAthletes(base, local, server);
                merged.forEach(a => computeTotals(a));
                tx.set(competitionDocRef, { ...dataToSave, allAthletes: merged }, { mergeFields });
                if (Object.keys(changed).length) tx.set(scoreMarksRef(currentCompetitionId), { marks: changed }, { merge: true });
            });
            return true;
        }
        await setDoc(competitionDocRef, dataToSave, { mergeFields });
        return true;
    } catch (error) {
        saveFailed(error);
        // The change is still in memory here: go back to what is saved, so it isn't shown or saved later by mistake.
        if (competitionDocRef.id !== currentCompetitionId) return;
        allAthletes = JSON.parse(JSON.stringify(serverAthletes));
        competitionState = JSON.parse(JSON.stringify(serverState));
        Judging.joinMarks(allAthletes, scoreMarks);
        refreshAllCalculationsAndDisplays();
    }
};
const isBoss = () => document.body.classList.contains('is-owner') || document.body.classList.contains('is-admin');
const saveFailed = (e) => {
    console.error('Not saved', e);
    window.omToast?.(e?.say || (e?.code === 'permission-denied' ? 'Not saved. The category is locked, or you are not a scorer for it.' : 'That change was not saved. Check your connection and try again.'), 'error');
    return false;
};

/** Saves one score of one athlete, and nothing else, on the newest copy of the competition. */
async function saveOneScore(athleteId, stage, code, score, group) {
    const compId = currentCompetitionId, ref = doc(db, `/artifacts/${__app_id}/public/data/competitions`, compId);
    try {
        await Judging.retrying(() => runTransaction(db, async (tx) => {
            const comp = (await tx.get(ref)).data(), i = (comp?.allAthletes || []).findIndex(a => String(a.id) === String(athleteId));
            if (i < 0) throw { say: 'Not saved. This athlete is no longer in the competition.' };
            if (Judges.isStageLocked({ ...comp, id: compId }, group, stage)) throw { say: 'Not saved. This category was locked in the meantime.' };
            const { athlete, marks } = Judging.withScore(comp.allAthletes[i], stage, code, score);
            if (isBoss()) totalsIn(athlete, comp.competitionSettings || {}); // the rules take nothing but the score from a scorer
            let list = [...comp.allAthletes]; list[i] = athlete;
            // Scores from the older site still have their marks in the public list. The organiser's saves move them.
            if (isBoss()) { const rest = Judging.splitMarks(list); list = rest.athletes; Object.assign(marks, rest.marks); }
            tx.update(ref, { allAthletes: list, lastEdit: Judging.editOf(currentUser.uid, serverTimestamp(), i, athlete, group, stage, code) });
            if (Object.keys(marks).length) tx.set(scoreMarksRef(compId), { marks }, { merge: true });
        }));
        return true;
    } catch (e) { return saveFailed(e); }
}

/** Saves the running order or the big screen of one category, so scorers of other categories aren't overwritten. */
async function saveStage(stateKey, field, value, compId = currentCompetitionId) {
    if (!compId || !currentUser) return false;
    try {
        await updateDoc(doc(db, `/artifacts/${__app_id}/public/data/competitions`, compId), new FieldPath('competitionState', stateKey, field), value,
            'lastEdit', { by: currentUser.uid, at: serverTimestamp(), group: stateKey });
        return true;
    } catch (e) { return saveFailed(e); }
}

// --- Audit log: one entry per score, lock, rank or format change (written after the save succeeds) ---
const auditVal = (v) => (v === null || v === undefined ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v))).slice(0, 20000);
const scoreSummary = (s) => s ? `${(s.jScores || []).join(' / ')}${s.time ? ` · time ${s.time}` : ''}${s.deductions ? ` · penalty ${s.deductions}` : ''}` : '';
function logChange(action, { category = '', athlete = null, oldValue = null, newValue = null, details = '' } = {}) {
    return Accounts.audit(action, details, {
        competitionId: currentCompetitionId || '', competitionName: currentCompetitionData?.name || '',
        category, athleteId: athlete ? String(athlete.id) : '', athleteName: athlete?.name || '',
        oldValue: auditVal(oldValue), newValue: auditVal(newValue)
    });
}

const validateSetup = () => {
    const name = competitionNameInput.value.trim();
    const startDate = document.getElementById('competition-start-date').value;
    const endDate = document.getElementById('competition-end-date').value;
    const passcode = organizerPasscodeInput.value.trim().length === 6;
    const format = !!(competitionModeSelect && competitionModeSelect.value);
    const datesInOrder = !startDate || !endDate || endDate >= startDate;

    startCompBtn.disabled = !(name && startDate && endDate && datesInOrder && passcode && format);

    // Say why the button is greyed out.
    const missing = [!name && 'a name', !startDate && 'a start date', !endDate && 'an end date', !passcode && 'a 6-digit passcode', !format && 'a competition mode'].filter(Boolean);
    document.getElementById('setup-hint').textContent = !datesInOrder ? 'The end date is before the start date. Choose an end date on or after the start date.'
        : missing.length ? `To create the competition, add ${missing.length > 1 ? `${missing.slice(0, -1).join(', ')} and ${missing.at(-1)}` : missing[0]}.` : '';
};

/** Marks category rows that can't be saved. Returns what is wrong with the first one, or ''. */
function checkSetupGroups() {
    let problem = '';
    document.querySelectorAll('.setup-group-row').forEach((row, i) => {
        const limitEl = row.querySelector('.setup-limit');
        const needsAge = row.querySelector('.setup-prefix').value !== 'OPEN';
        const badAge = needsAge && !/^[1-9]\d?$/.test(limitEl.value.trim());
        const noApparatus = !['.setup-p', '.setup-r', '.setup-h'].some(s => row.querySelector(s).checked);
        limitEl.classList.toggle('border-red-500', badAge);
        row.classList.toggle('border-red-500', badAge || noApparatus);
        if (problem || !(badAge || noApparatus)) return;
        problem = `Category ${i + 1} (${row.querySelector('.setup-gender').value}) is incomplete: ${badAge ? 'enter an age limit from 1 to 99, or choose OPEN' : 'tick at least one apparatus'}.`;
        (badAge ? limitEl : row.querySelector('.setup-p')).focus();
    });
    if (!problem && competitionModeSelect.value === 'federation-old' && document.getElementById('digital-judging-checkbox').checked
        && [...document.querySelectorAll('.setup-group-row .setup-h')].some(b => b.checked)) problem = OLD_CODE_HANGING;
    return problem;
}
// The age groups typed so far; one without an age is no choice yet.
const setupChampionships = championshipEditor(document.getElementById('setup-championships'), {
    watch: setupGroupsContainer,
    groups: () => [...setupGroupsContainer.querySelectorAll('.setup-group-row')].flatMap(row => {
        const v = (k) => row.querySelector(`.setup-${k}`).value.trim(), prefix = v('prefix');
        return prefix === 'OPEN' || /^[1-9]\d?$/.test(v('limit')) ? [choice({ prefix, limit: v('limit'), gender: v('gender'), custom: v('custom') }, rowId(row))] : [];
    })
});
let editChampionships = null; // the same editor in "Edit details"
const OLD_CODE_HANGING = 'The Old Code has no combination rules for hanging, so judges cannot mark it on their phones. Untick hanging (H), or turn digital judging off.';

competitionNameInput.addEventListener('input', validateSetup);
document.getElementById('competition-start-date').addEventListener('input', validateSetup);
document.getElementById('competition-end-date').addEventListener('input', validateSetup);
organizerPasscodeInput.addEventListener('input', validateSetup);

const promptSecurityCode = (callback) => {
    if (currentUser && currentUser.email === ADMIN_EMAIL) {
        callback();
        return;
    }
    securityCallback = callback;
    securityCodeInput.value = '';
    securityCodeError.classList.add('hidden');
    securityModal.classList.add('active');
    securityCodeInput.focus();
};

function startBannerRotation() {
    if (bannerInterval) clearInterval(bannerInterval);
    let index = 0;
    if (!bannerTexts || bannerTexts.length === 0) {
        bannerRotatingText.textContent = "powered by Mallakhamb Ek Dhyas";
        return;
    }
    if (!pages.lobby.classList.contains('active')) return;

    const updateText = () => {
        bannerRotatingText.classList.remove('fade-text');
        void bannerRotatingText.offsetWidth;
        bannerRotatingText.textContent = bannerTexts[index];
        bannerRotatingText.classList.add('fade-text');
        index = (index + 1) % bannerTexts.length;
    };
    updateText();
    if (bannerTexts.length > 1) {
        bannerInterval = setInterval(updateText, 4000);
    }
}

async function saveBannerSettings() {
    const bannerDocRef = doc(db, `/artifacts/${__app_id}/public/data/competitions`, 'global_settings');
    try {
        await setDoc(bannerDocRef, { bannerTexts: bannerTexts }, { merge: true });
        window.omToast?.('Banner saved.', 'ok');
    } catch (error) {
        console.error("Error saving banner settings", error);
        window.omToast?.('The banner was not saved. Try again.', 'error');
    }
}

function renderBannerSettingsList() {
    bannerTextList.innerHTML = bannerTexts.map((text, idx) => `
        <li class="flex justify-between items-center bg-slate-50 p-2 rounded-lg border border-slate-100">
            <span class="text-sm font-medium text-slate-700">${Hub.esc(text)}</span>
            <button class="text-red-500 hover:text-red-700 font-bold px-2" onclick="removeBannerText(${idx})">&times;</button>
        </li>
    `).join('');
}

window.removeBannerText = (index) => {
    bannerTexts.splice(index, 1);
    renderBannerSettingsList();
    saveBannerSettings();
};

const isHangingEligible = (athlete, settings) => hangingIn(athlete, settings || competitionSettings);
const hangingIn = (athlete, competitionSettings) => {
    if (typeof competitionSettings !== 'undefined' && competitionSettings && competitionSettings.groups) {
        const groupConfig = competitionSettings.groups.find(g => {
            let agegroupStr = g.prefix === 'OPEN' ? 'OPEN' : `${g.prefix}-${g.limit}`;
            if (g.custom) agegroupStr += ` ${g.custom}`;

            const athleteGender = (athlete.gender || '').toLowerCase();
            const groupGender = (g.gender || '').toLowerCase();

            const genderMatches = (groupGender === athleteGender) ||
                (groupGender === 'boys' && (athleteGender.startsWith('m') || athleteGender.startsWith('b'))) ||
                (groupGender === 'girls' && (athleteGender.startsWith('f') || athleteGender.startsWith('g')));

            return agegroupStr.toLowerCase() === (athlete.agegroup || '').toLowerCase() && genderMatches;
        });

        if (groupConfig) {
            return !!groupConfig.h;
        }
    }

    // Fallback if no settings found (legacy behavior)
    const maleAgeGroups = ['A-18', 'U-18', 'U-17', 'U-19'];
    const isMale = (athlete.gender || '').toLowerCase().startsWith('m') || (athlete.gender || '').toLowerCase().startsWith('b');
    return isMale && maleAgeGroups.includes((athlete.agegroup || '').toUpperCase());
};

const getQualifiers = (list, scoreFn, tieBreakFn, count) => {
    const sorted = list.filter(a => scoreFn(a) > 0).sort((a, b) => { const diff = scoreFn(b) - scoreFn(a); return diff !== 0 ? diff : tieBreakFn(b) - tieBreakFn(a); });
    const qualifiers = []; const teamCount = {};
    for (const athlete of sorted) { if (qualifiers.length >= count) break; const key = `${athlete.team}|${athlete.agegroup}|${athlete.gender}`; const tc = teamCount[key] || 0; if (tc < 2) { qualifiers.push(athlete.id); teamCount[key] = tc + 1; } }
    return qualifiers;
};

/**
 * One saved score, the same way for manual and digital judging (judging.js):
 * 5 judges = the middle two of J2 to J5, with the Superior (J1) left out; 4 = the middle two; 3 = all three.
 * `marks` are in points, J1 first. A missing mark leaves the score empty.
 */
const calculateScores = (marks, time, deductions) => {
    if (marks.some(m => typeof m !== 'number' || isNaN(m))) return { averageScore: 0, tieBreakerScore: 0, jScores: [], superior: 0, time: 0, deductions: 0, timeDeduction: 0 };
    // Clamp here too, so bad data can never inflate a score: judges 0–10, penalties and time never negative.
    return Judging.toSiteScore(marks.map(m => Judging.toCents(Math.min(10, Math.max(0, m)))), Math.max(0, Number(time) || 0), Judging.toCents(Math.max(0, Number(deductions) || 0)));
};
const FORMAT_SIZE = { standard: 5, '4_judge': 4, '3_judge': 3 };

const showConfirm = (title, text, onConfirm) => {
    confirmModalTitle.textContent = title;
    confirmModalText.textContent = text;
    confirmAction = onConfirm;
    confirmModal.classList.add('active');
};

/** A declared final holds copies of Comp 1 scores. True when Comp 1 was corrected, or a finalist added, after the copy. */
const copyIsOld = (groupKey, n) => {
    const q = competitionState[groupKey]?.qualifiers || {}, stage = `comp${n}`;
    return Accounts.APPS.some(([code, title]) => (q[n === 2 ? 'comp2_all_round' : `comp3_${title.toLowerCase()}`] || []).some(id => {
        const a = allAthletes.find(x => x.id === id), from = a?.scores?.comp1?.[code], to = a?.scores?.[stage]?.[code];
        if (!from || (code === 'H' && !isHangingEligible(a))) return false;
        return !to || (from.timestamp || 0) > (to.timestamp || 0) || (from.timestamp === to.timestamp && from.averageScore !== to.averageScore);
    }));
};

const autoCreateComp2 = (groupKey) => {
    const state = competitionState[groupKey];
    if (!state || !state.qualifiers.comp2_all_round) return;

    const newKey = `${groupKey} (Comp 2)`;
    if (!competitionState[newKey]) {
        competitionState[newKey] = JSON.parse(JSON.stringify(state));
        competitionState[newKey].phase = 'comp2_scoring';
    }
    // Comp 1 locked again after a correction: the finalists follow the corrected scores.
    competitionState[newKey].qualifiers = { comp2_all_round: [...state.qualifiers.comp2_all_round] };

    state.qualifiers.comp2_all_round.forEach(athleteId => {
        const athlete = allAthletes.find(a => a.id === athleteId);
        if (athlete) {
            if (!athlete.scores.comp2) athlete.scores.comp2 = {};
        }
    });
    // state.comp2_declared = true; // DO NOT set declared true here. Declared means scores are copy-pasted.
};

const autoCreateComp3 = (groupKey) => {
    const state = competitionState[groupKey];
    if (!state) return;

    const newKey = `${groupKey} (Comp 3)`;
    if (!competitionState[newKey]) {
        competitionState[newKey] = JSON.parse(JSON.stringify(state));
        competitionState[newKey].phase = 'comp3_scoring';
    }
    competitionState[newKey].qualifiers = {
        comp3_pole: state.qualifiers.comp3_pole ? [...state.qualifiers.comp3_pole] : [],
        comp3_rope: state.qualifiers.comp3_rope ? [...state.qualifiers.comp3_rope] : [],
        comp3_hanging: state.qualifiers.comp3_hanging ? [...state.qualifiers.comp3_hanging] : []
    };

    const apparatuses = ['pole', 'rope', 'hanging'];
    apparatuses.forEach(app => {
        const qualifierKey = `comp3_${app}`;
        if (state.qualifiers[qualifierKey]) {
            state.qualifiers[qualifierKey].forEach(athleteId => {
                const athlete = allAthletes.find(a => a.id === athleteId);
                const eventType = app.charAt(0).toUpperCase();
                if (athlete) {
                    if (!athlete.scores.comp3) athlete.scores.comp3 = {};
                }
            });
        }
    });
};

// New athletes get a random unique id (no clashes when two people add at once). Existing
// numeric ids are never changed, so ids read back from the page may be either kind.
const newAthleteId = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
const athIdFrom = (v) => /^\d+$/.test(String(v)) ? Number(v) : String(v);

// Scores and totals are kept in whole thousandths so the saved total always equals the displayed one.
const round3 = (x) => Math.round((Number(x) || 0) * 1000) / 1000;
function computeTotals(a) { totalsIn(a, competitionSettings); }
function totalsIn(a, settings) {
    const getAppScoreSafe = (c, s, l) => Number(a.scores?.[c]?.[s]?.averageScore ?? a.scores?.[c]?.[s] ?? a.scores?.[c]?.[l]?.averageScore ?? a.scores?.[c]?.[l] ?? 0) || 0;
    const hanging = isHangingEligible(a, settings);
    a.comp1_totalScore = round3(getAppScoreSafe('comp1', 'P', 'Pole') + getAppScoreSafe('comp1', 'R', 'Rope') + (hanging ? getAppScoreSafe('comp1', 'H', 'Hanging') : 0));
    a.comp2_totalScore = round3(getAppScoreSafe('comp2', 'P', 'Pole') + getAppScoreSafe('comp2', 'R', 'Rope') + (hanging ? getAppScoreSafe('comp2', 'H', 'Hanging') : 0));
}

function refreshAllCalculationsAndDisplays() {
    // Also runs with no athletes yet: otherwise a new competition keeps showing the last one opened.
    if (!allAthletes) return;
    allAthletes.forEach(computeTotals);
    buildGroupSelectionDashboard();
    if (pages.groupScoring.classList.contains('active')) buildGroupScoringPage(currentGroupKey);
    if (pages.finalsScoring.classList.contains('active')) buildFinalsScoringPage(currentGroupKey);

    buildRecentScoresWidget();
    displayFancyResults();
}

function buildRecentScoresWidget() {
    let recent = [];
    allAthletes.forEach(a => {
        if (a.scores) {
            ['comp1', 'comp2', 'comp3'].forEach(comp => {
                if (a.scores[comp]) {
                    ['P', 'R', 'H'].forEach(evt => {
                        if (a.scores[comp][evt] && a.scores[comp][evt].timestamp) {
                            recent.push({
                                name: a.name,
                                team: a.team,
                                app: { P: 'Pole', R: 'Rope', H: 'Hanging' }[evt],
                                score: a.scores[comp][evt].averageScore,
                                ts: a.scores[comp][evt].timestamp
                            });
                        }
                    });
                }
            });
        }
    });

    recent.sort((x, y) => y.ts - x.ts);
    recent = recent.slice(0, 6);

    const container = document.getElementById('recent-scores-widget');
    if (!container) return;

    document.getElementById('recent-scores-block')?.classList.toggle('hidden', recent.length === 0);
    if (recent.length === 0) {
        container.innerHTML = '';
        return;
    }

    container.innerHTML = `
        <div class="ticker-wrapper bg-slate-50 border border-slate-200 rounded-lg py-3 shadow-inner">
            <div class="ticker-content px-4 gap-8">
                ${recent.map(r => `
                    <div class="flex items-center gap-3 min-w-max">
                        <span class="text-[10px] font-bold text-white bg-blue-500 px-2 py-0.5 rounded uppercase tracking-wider">${r.app}</span>
                        <span class="text-sm font-bold text-slate-800">${r.name}</span>
                        <span class="text-[10px] font-medium text-slate-500 bg-white border border-slate-200 px-1.5 rounded">${r.team}</span>
                        <span class="text-sm font-mono font-black text-blue-600 ml-1">${r.score.toFixed(3)}</span>
                    </div>
                `).join('<span class="text-slate-300 font-light flex items-center">|</span>')}
            </div>
        </div>
    `;
}

function getRankStyle(rank) {
    if (rank === 1) return 'bg-yellow-100/70 border-yellow-300 text-yellow-900';
    if (rank === 2) return 'bg-slate-200/70 border-slate-300 text-slate-800';
    if (rank === 3) return 'bg-orange-100/70 border-orange-300 text-orange-900';
    return 'bg-white text-slate-700 hover:bg-slate-50 border-b border-slate-100';
}

function getTeamStandingsHtml(athletesInGroup) {
    const qualifiedTeams = Accounts.teamStandings(athletesInGroup, competitionSettings).map(r => ({ team: r.a.team, rank: r.rank, teamTotal: r.score }));
    if (qualifiedTeams.length === 0) return `<div class="text-slate-400 italic text-sm mt-4">No team scores yet.</div>`;

    return `
        <div class="mt-6 border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm">
            <div class="px-5 py-3 bg-indigo-50 border-b border-indigo-100"><h5 class="text-sm font-bold text-indigo-800">Team Championship (Best ${Accounts.teamCountOf(competitionSettings)})</h5></div>
            <div class="max-h-48 overflow-y-auto">
                <table class="w-full text-sm text-left">
                    <thead class="text-[10px] font-bold uppercase bg-white text-slate-400 sticky top-0 border-b border-slate-100">
                        <tr><th class="px-4 py-2">Rank</th><th class="px-4 py-2">Team</th><th class="px-4 py-2 text-right">Total</th></tr>
                    </thead>
                    <tbody>
                        ${qualifiedTeams.map((t, i) => {
        const rStyle = getRankStyle(t.rank);
        let rankBadge = t.rank;
        if (t.rank === 1) rankBadge = '🥇 1';
        else if (t.rank === 2) rankBadge = '🥈 2';
        else if (t.rank === 3) rankBadge = '🥉 3';
        return `<tr class="${rStyle} transition-colors"><td class="px-4 py-2 font-bold text-center w-16 opacity-80">${rankBadge}</td><td class="px-4 py-2 font-bold">${t.team}</td><td class="px-4 py-2 text-right font-mono font-black">${t.teamTotal.toFixed(3)}</td></tr>`
    }).join('')}
                    </tbody>
                </table>
            </div>
        </div>`;
}

function displayFancyResults() {
    const container = document.getElementById('fancy-results-content');
    if (!container) return;

    let overallChampHtml = '';
    {
        const best = Accounts.teamCountOf(competitionSettings);
        Accounts.championshipStandings({ ...(currentCompetitionData || {}), competitionSettings, competitionState, allAthletes }).filter(c => c.rows.length).forEach(champ => {
            overallChampHtml += `
            <div class="champ-result bg-gradient-to-r from-amber-100 to-yellow-100 border border-amber-300 rounded-2xl shadow-md overflow-hidden mb-8">
                <div class="p-4 border-b border-amber-200 bg-amber-200/50">
                    <h3 class="font-black text-amber-900 text-xl text-center uppercase tracking-widest">🏆 ${Hub.esc(champ.name)} 🏆</h3>
                    <p class="text-sm text-amber-900 text-center mt-1">${Hub.esc(champ.all ? 'All age groups' : champ.groups.map(groupName).join(', '))}. ${champ.old ? `Best ${best} in each age group.` : `Each club's best team in each age group, best ${best} scores.`}${champ.final ? '' : ' Not final yet.'}</p>
                </div>
                <div class="p-0">
                    <table class="w-full text-sm text-left">
                        <thead class="text-xs font-bold uppercase text-amber-800 bg-amber-200/30">
                            <tr><th class="px-6 py-3 text-center w-16">Rank</th><th class="px-6 py-3">Club / Base Team</th><th class="px-6 py-3 text-right">Total Score</th></tr>
                        </thead>
                        <tbody class="divide-y divide-amber-200/50">
                            ${champ.rows.map((r, i) => `
                                <tr class="hover:bg-amber-50/50 transition-colors ${i === 0 ? 'bg-white/60' : ''}">
                                    <td class="px-6 py-3 font-black text-center text-amber-900 text-lg">${r.rank}</td>
                                    <td class="px-6 py-3 font-bold text-slate-800 text-lg">${Hub.esc(r.a.club)}</td>
                                    <td class="px-6 py-3 text-right font-mono font-black text-lg text-amber-700">${r.score.toFixed(3)}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
            `;
        });
    }

    const groupedAthletes = {};
    allAthletes.forEach(a => {
        const keys = [];
        if (competitionSettings.type === 'invitational') {
            const app = a.apparatus ? a.apparatus.charAt(0).toUpperCase() + a.apparatus.slice(1).toLowerCase() : 'Unknown';
            keys.push(`${a.agegroup} / ${a.gender} / ${app}`);

            if (Accounts.inBestPlayer(a, competitionState)) {
                keys.push(`Best Player - ${a.gender}`);
            }
        } else {
            keys.push(`${a.agegroup} / ${a.gender}`);
        }

        keys.forEach(key => {
            if (!groupedAthletes[key]) groupedAthletes[key] = [];
            groupedAthletes[key].push(a);
        });
    });

    const sortedGroupKeys = Object.keys(groupedAthletes).sort();
    const isAdmin = document.body.classList.contains('is-admin');

    let html = '';
    if (sortedGroupKeys.length === 0) {
        container.innerHTML = `<div class="bg-slate-50 rounded-xl p-8 text-center text-slate-400">Athletes and results will appear here once entries are added.</div>`;
        return;
    }

    sortedGroupKeys.forEach(groupKey => {
        const athletes = groupedAthletes[groupKey];
        const state = competitionState[groupKey];
        if (!state) return;

        // Comp 1 is the team round and stays on the page. The all-round final has its own table below it.
        const isBest = competitionSettings.type === 'invitational' && groupKey.startsWith('Best Player');
        const scoreField = isBest ? 'comp2_totalScore' : 'comp1_totalScore';
        const isLocked = isBest ? state.comp2_locked : state.phase !== 'comp1_scoring';
        // Once Comp 2 is declared, the admin's edited ranks belong to it (the same rule as in accounts.js and the PDF).
        const ranksAreComp2 = !isBest && competitionSettings.type !== 'invitational' && competitionSettings.runComp2 && state.comp2_declared;

        let scoredAthletes = athletes.filter(a => a[scoreField] > 0);
        const rankPhase = isBest ? 'comp2' : 'comp1';
        const rankTie = a => Accounts.phaseTieBreak(a, rankPhase, competitionSettings);
        const rankedRows = Accounts.rankRows(scoredAthletes, a => a[scoreField], rankTie, ranksAreComp2 ? null : state.manualRanks);
        scoredAthletes = rankedRows.map(r => r.a);
        const rankOf = new Map(rankedRows.map(r => [r.a.id, r.rank]));

        const tagClass = isLocked ? 'text-green-700 bg-green-100 border-green-200' : 'text-amber-700 bg-amber-100 border-amber-200';
        const tagText = isLocked ? 'Final Result' : 'Live Standings';
        // Stands inside page code below, so nothing an organiser typed goes in: letters, numbers and _ only.
        const cleanKey = `${sortedGroupKeys.indexOf(groupKey)}_${groupKey.replace(/[^\p{L}\p{N}]/gu, '_')}`;

        const overrideBtnHtml = (isAdmin && isLocked) ? `<button data-group="${groupKey}" class="edit-ranks-btn text-[10px] bg-slate-800 hover:bg-black text-white px-2 py-0.5 rounded shadow-sm transition-colors ml-2 uppercase font-bold tracking-wide">Edit Ranks</button>` : '';

        const uniqueTeams = ['All Teams', ...new Set(athletes.map(a => a.team).sort())];
        const resultPhase = scoreField === 'comp2_totalScore' ? 'comp2' : (scoreField === 'comp3_totalScore' ? 'comp3' : 'comp1');
        const appValue = (a, appShort, appLong) => {
            const s = a.scores?.[resultPhase];
            if (!s) return null;
            const v = s[appShort]?.averageScore ?? s[appShort] ?? s[appLong]?.averageScore ?? s[appLong]
                ?? s[appShort.toLowerCase()]?.averageScore ?? s[appShort.toLowerCase()] ?? s[appLong.toLowerCase()]?.averageScore ?? s[appLong.toLowerCase()];
            return (v !== undefined && v !== null && typeof v !== 'object' && !isNaN(parseFloat(v))) ? Number(v) : null;
        };
        // Invitational groups are one apparatus each, so apparatus columns would only repeat the score.
        const appCols = (competitionSettings.type === 'invitational' && !groupKey.startsWith('Best Player')) ? [] :
            [['P', 'Pole'], ['R', 'Rope'], ['H', 'Hanging']].filter(([sh, lg]) => scoredAthletes.some(a => appValue(a, sh, lg) !== null));

        html += `
        <div class="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden transition-all hover:shadow-md">
            <div class="p-4 cursor-pointer flex justify-between items-center bg-slate-50 hover:bg-slate-100 transition-colors" onclick="toggleAccordion('acc-${cleanKey}')">
                <h3 class="font-bold text-sm md:text-base text-slate-800 flex items-center gap-2">
                    <svg class="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg> 
                    ${groupTitle(groupKey)}
                </h3>
                <div class="flex items-center">
                    <span class="${tagClass} border px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide">${tagText}</span>
                    ${overrideBtnHtml}
                </div>
            </div>

            <div id="acc-${cleanKey}" class="hidden border-t border-slate-200 bg-slate-50/30 p-4 md:p-6">
                <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-3">
                    <h4 class="font-bold text-slate-700 text-sm uppercase tracking-wide">Competition ${scoreField === 'comp2_totalScore' ? '2 (Overall)' : (scoreField === 'comp3_totalScore' ? '3 (Apparatus)' : '1 (Team)')} Points</h4>
                    <select class="text-sm border-slate-200 rounded-lg focus:ring-blue-100 p-2 outline-none bg-white shadow-sm font-medium w-full sm:w-auto" onchange="document.querySelectorAll('#tbl-${cleanKey} tr').forEach(row => row.style.display = (this.value === 'All Teams' || row.dataset.team === this.value) ? '' : 'none')">
                        ${uniqueTeams.map(t => `<option>${t}</option>`).join('')}
                    </select>
                </div>
                
                <div class="max-h-64 overflow-y-auto border border-slate-200 rounded-xl bg-white shadow-sm">
                    <table class="w-full text-sm text-left">
                        <thead class="text-[10px] font-bold uppercase bg-white text-slate-400 sticky top-0 border-b border-slate-100 shadow-sm z-10">
                            <tr><th class="px-4 py-3">Rank</th><th class="px-4 py-3">Athlete</th><th class="px-4 py-3">Team</th>${appCols.map(([, lg]) => `<th class="px-2 py-3 text-center">${lg}</th>`).join('')}<th class="px-4 py-3 text-right">Score</th></tr>
                        </thead>
                        <tbody id="tbl-${cleanKey}">
                            ${scoredAthletes.map((a, i) => {
            let actualRank = rankOf.get(a.id);

            const rStyle = getRankStyle(actualRank);
            let rankBadge = actualRank;

            return `<tr data-team="${a.team}" class="${rStyle} transition-colors">
                                    <td class="px-4 py-3 font-bold opacity-80 text-center w-12">${rankBadge}</td>
                                    <td class="px-4 py-3 font-bold">${a.name}</td>
                                    <td class="px-4 py-3 font-medium opacity-80">${a.team}</td>
                                    ${appCols.map(([sh, lg]) => { const v = appValue(a, sh, lg); return `<td class="px-2 py-3 text-center font-mono text-xs opacity-70">${v === null ? '–' : v.toFixed(3)}</td>`; }).join('')}
                                    <td class="px-4 py-3 text-right font-mono font-black">${(a[scoreField] || 0).toFixed(3)}</td>
                                </tr>`;
        }).join('')}
                        </tbody>
                    </table>
                    ${scoredAthletes.length === 0 ? `<div class="p-6 text-center text-slate-400 text-sm">No scores yet: ${athletes.length} athlete${athletes.length === 1 ? '' : 's'} entered in this category.</div>` : ''}
                </div>
                
                ${isBest ? '' : getTeamStandingsHtml(athletes)}

                ${(() => {
                let extraHtml = '';
                // Render Comp 2
                const comp2Key = `${groupKey} (Comp 2)`;
                const comp2State = competitionState[comp2Key];
                if (!isBest && (comp2State || ranksAreComp2)) {
                    const isLocked2 = comp2State?.comp2_locked === true || state.comp2_locked === true;
                    const qualifiers2 = (state.qualifiers?.comp2_all_round || []).map(id => allAthletes.find(a => a.id === id)).filter(Boolean);
                    const scored2 = qualifiers2.filter(a => a.scores?.comp2 && (a.scores.comp2.P || a.scores.comp2.R || a.scores.comp2.H));
                    if (scored2.length > 0) {
                        const getVal2 = (x, k) => Number(x.scores.comp2?.[k]?.averageScore ?? x.scores.comp2?.[k] ?? 0) || 0;
                        const tie2 = (x) => Accounts.appTieBreak(x, 'comp2', 'P') + Accounts.appTieBreak(x, 'comp2', 'R') + Accounts.appTieBreak(x, 'comp2', 'H');
                        const ranked2 = Accounts.rankRows(scored2, x => getVal2(x, 'P') + getVal2(x, 'R') + getVal2(x, 'H'), tie2, ranksAreComp2 ? state.manualRanks : null);
                        const rank2 = new Map(ranked2.map(r => [r.a.id, r.rank]));
                        scored2.length = 0; ranked2.forEach(r => scored2.push(r.a));
                        const tagClass = isLocked2 ? 'text-green-700 bg-green-100 border-green-200' : 'text-amber-700 bg-amber-100 border-amber-200';
                        const tagText = isLocked2 ? 'Final Result' : 'Live Standings';
                        extraHtml += `
                            <div class="mt-6 border-t border-slate-200 bg-slate-50/50 p-4 md:p-6 border-l-4 border-l-purple-500">
                                <div class="flex justify-between items-center mb-4">
                                    <h4 class="font-bold text-slate-800 text-sm uppercase tracking-wide flex items-center gap-2">
                                        <span class="w-2 h-2 rounded-full bg-purple-500"></span>
                                        All Round Championship
                                    </h4>
                                    <span class="${tagClass} border px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide">${tagText}</span>
                                </div>
                                <div class="max-h-64 overflow-y-auto border border-slate-200 rounded-xl bg-white shadow-sm">
                                    <table class="w-full text-sm text-left">
                                        <thead class="text-[10px] font-bold uppercase bg-slate-50 text-slate-400 sticky top-0 border-b border-slate-100 shadow-sm z-10">
                                            <tr><th class="px-4 py-3">Rank</th><th class="px-4 py-3">Athlete</th><th class="px-4 py-3">Team</th><th class="px-2 py-3 text-center">P</th><th class="px-2 py-3 text-center">R</th><th class="px-2 py-3 text-center">H</th><th class="px-4 py-3 text-right">Total</th></tr>
                                        </thead>
                                        <tbody>
                                            ${scored2.map((a, i) => {
                            const rk = rank2.get(a.id);
                            let rankBadge = rk;
                            if (rk === 1) rankBadge = '🥇 1';
                            else if (rk === 2) rankBadge = '🥈 2';
                            else if (rk === 3) rankBadge = '🥉 3';
                            const getV = (k, l) => Number(a.scores.comp2?.[k]?.averageScore ?? a.scores.comp2?.[k] ?? a.scores.comp2?.[l]?.averageScore ?? a.scores.comp2?.[l] ?? 0) || 0;
                            const pScore = getV('P', 'Pole');
                            const rScore = getV('R', 'Rope');
                            const hScore = getV('H', 'Hanging');
                            const tScore = pScore + rScore + hScore;
                            return `<tr class="hover:bg-slate-50 border-b border-slate-50 transition-colors">
                                                    <td class="px-4 py-3 font-black text-slate-800">${rankBadge}</td>
                                                    <td class="px-4 py-3 font-bold text-slate-700">${a.name}</td>
                                                    <td class="px-4 py-3 text-slate-500">${a.team}</td>
                                                    <td class="px-2 py-3 text-center text-slate-500 font-mono text-xs">${pScore ? pScore.toFixed(3) : '-'}</td>
                                                    <td class="px-2 py-3 text-center text-slate-500 font-mono text-xs">${rScore ? rScore.toFixed(3) : '-'}</td>
                                                    <td class="px-2 py-3 text-center text-slate-500 font-mono text-xs">${hScore ? hScore.toFixed(3) : '-'}</td>
                                                    <td class="px-4 py-3 text-right font-mono font-bold text-slate-800">${tScore.toFixed(3)}</td>
                                                </tr>`;
                        }).join('')}
                                        </tbody>
                                    </table>
                                </div>
                            </div>`;
                    }
                }

                // Render Comp 3
                const comp3Key = `${groupKey} (Comp 3)`;
                const comp3State = competitionState[comp3Key];
                if (comp3State) {
                    const isLocked3 = comp3State.comp3_locked === true;
                    const tagClass3 = isLocked3 ? 'text-green-700 bg-green-100 border-green-200' : 'text-amber-700 bg-amber-100 border-amber-200';
                    const tagText3 = isLocked3 ? 'Final Result' : 'Live Standings';

                    const renderApp = (title, code, qualKey) => {
                        const quals = (state.qualifiers?.[qualKey] || []).map(id => allAthletes.find(a => a.id === id)).filter(Boolean);
                        const scored = quals.filter(a => a.scores?.comp3?.[code] || a.scores?.comp3?.[title]);
                        const getV3 = (x) => Number(x.scores.comp3?.[code]?.averageScore ?? x.scores.comp3?.[code] ?? x.scores.comp3?.[title]?.averageScore ?? x.scores.comp3?.[title] ?? 0) || 0;
                        const ranked3 = Accounts.rankRows(scored, getV3, x => Accounts.appTieBreak(x, 'comp3', code));
                        const rank3 = new Map(ranked3.map(r => [r.a.id, r.rank]));
                        scored.length = 0; ranked3.forEach(r => scored.push(r.a));
                        if (scored.length === 0) return '';
                        return `<div class="mt-4 border border-slate-200 rounded-xl bg-white shadow-sm overflow-hidden">
                                <div class="bg-slate-50 border-b border-slate-100 px-4 py-3 flex justify-between items-center">
                                    <h5 class="font-bold text-slate-700 text-xs uppercase tracking-wide flex items-center gap-2">
                                        <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>${title} Apparatus Championship
                                    </h5>
                                    <span class="${tagClass3} border px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide">${tagText3}</span>
                                </div>
                                <div class="max-h-48 overflow-y-auto">
                                    <table class="w-full text-sm text-left">
                                        <thead class="text-[10px] font-bold uppercase bg-white text-slate-400 sticky top-0 border-b border-slate-100 shadow-sm z-10">
                                            <tr><th class="px-4 py-3">Rank</th><th class="px-4 py-3">Athlete</th><th class="px-4 py-3">Team</th><th class="px-4 py-3 text-right">Score</th></tr>
                                        </thead>
                                        <tbody class="divide-y divide-slate-100">
                                            ${scored.map((a, i) => {
                            const rk = rank3.get(a.id);
                            let rankBadge = rk;
                            if (rk === 1) rankBadge = '🥇 1';
                            else if (rk === 2) rankBadge = '🥈 2';
                            else if (rk === 3) rankBadge = '🥉 3';
                            const appScore = Number(a.scores.comp3?.[code]?.averageScore ?? a.scores.comp3?.[code] ?? a.scores.comp3?.[title]?.averageScore ?? a.scores.comp3?.[title] ?? 0) || 0;
                            return `<tr class="hover:bg-slate-50 transition-colors">
                                                <td class="px-4 py-3 font-black text-slate-800">${rankBadge}</td>
                                                <td class="px-4 py-3 font-bold text-slate-700 truncate max-w-[100px] sm:max-w-none">${a.name}</td>
                                                <td class="px-4 py-3 text-slate-500 truncate max-w-[80px] sm:max-w-none">${a.team}</td>
                                                <td class="px-4 py-3 text-right font-mono font-bold text-slate-800 w-24">${appScore.toFixed(3)}</td>
                                            </tr>`}).join('')}
                                        </tbody>
                                    </table>
                                </div>
                            </div>`;
                    };

                    const pHtml = renderApp('Pole', 'P', 'comp3_pole');
                    const rHtml = renderApp('Rope', 'R', 'comp3_rope');
                    const hHtml = renderApp('Hanging', 'H', 'comp3_hanging');

                    if (pHtml || rHtml || hHtml) {
                        const appsCount = [pHtml, rHtml, hHtml].filter(Boolean).length;
                        const gridCols = appsCount === 1 ? 'lg:grid-cols-1' : (appsCount === 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-3');
                        extraHtml += `<div class="mt-6 border-t border-slate-200 bg-emerald-50/20 p-4 md:p-6 border-l-4 border-l-emerald-500">
                                <h4 class="font-bold text-slate-800 text-sm uppercase tracking-wide mb-2 flex items-center gap-2">
                                    <span class="w-2 h-2 rounded-full bg-emerald-500"></span> Apparatus Championships
                                </h4>
                                <div class="grid grid-cols-1 ${gridCols} gap-4">${pHtml ? `<div>${pHtml}</div>` : ''}${rHtml ? `<div>${rHtml}</div>` : ''}${hHtml ? `<div>${hHtml}</div>` : ''}</div>
                            </div>`;
                    }
                }
                return extraHtml;
            })()}
            </div>
        </div>`;
    });

    container.innerHTML = overallChampHtml + html;
}

function createCompCard(comp, isFeaturedSection = false) {
    const isAdmin = document.body.classList.contains('is-admin');
    const safeName = Hub.esc(comp.name);
    const toggleFeatureBtn = isAdmin && !showArchivedAdmin
        ? `<button data-id="${comp.id}" data-featured="${comp.isFeatured}" class="toggle-feature-btn om-btn om-btn--ghost om-btn--sm">${comp.isFeatured ? 'Unfeature' : 'Feature'}</button>` : '';

    let adminButtons = '';
    if (showArchivedAdmin) {
        adminButtons = `
            <button data-id="${comp.id}" class="restore-comp-btn om-btn om-btn--primary om-btn--sm flex-grow">Restore</button>
            <button data-id="${comp.id}" class="perm-delete-btn om-btn om-btn--ghost om-btn--sm" style="color:#d33">Delete forever</button>`;
    } else {
        adminButtons = `
            <button data-id="${comp.id}" class="view-comp-btn om-btn om-btn--dark om-btn--sm">View results →</button>
            <div class="owner-controls">
                <button data-id="${comp.id}" data-name="${safeName}" class="delete-comp-lobby-btn om-icon-btn" style="color:#d33;border-color:var(--line)" title="Archive competition" aria-label="Archive competition"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 7l-.9 12.1A2 2 0 0116.1 21H7.9a2 2 0 01-2-1.9L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></button>
            </div>`;
    }

    // Status from dates: LIVE during the event, UPCOMING before, RESULTS after.
    const today = Hub.todayStr();
    const start = String(comp.startDate || comp.date || '').slice(0, 10);
    const end = String(comp.endDate || comp.startDate || comp.date || '').slice(0, 10);
    let status = '<span class="om-comp__status">Results</span>';
    if (start && today < start) status = '<span class="om-comp__status om-comp__status--upcoming">Upcoming</span>';
    else if (start && today >= start && (!end || today <= end)) status = '<span class="om-comp__status om-comp__status--live"><span class="om-live-dot" style="background:#fff"></span>Live</span>';
    const featured = comp.isFeatured && !isFeaturedSection ? '<span class="om-comp__status om-comp__featured">Featured</span>' : '';
    const img = comp.imageUrl ? `background-image:url(${Hub.esc(comp.imageUrl)})` : `background-image:repeating-linear-gradient(90deg, rgba(255,255,255,.04) 0 1px, transparent 1px 28px)`;
    const kind = comp.competitionSettings?.type === 'invitational' ? 'Invitational' : comp.competitionSettings?.type || '';
    const meta = [comp.level, kind.toLowerCase() === String(comp.level || '').toLowerCase() ? '' : kind, comp.competitionSettings?.code === 'old' ? 'Old Code' : '', comp.state].filter(Boolean).join(' · ');

    return `
        <article class="om-comp comp-card" onclick="if (!event.target.closest('button')) document.dispatchEvent(new CustomEvent('comp-card-click', {detail: ${js(comp.id)}}))">
            <div class="om-comp__media" style="${img}">
                <div class="om-comp__badges">${status}${featured}</div>
            </div>
            <div class="om-comp__body">
                <div>
                    <h3 class="om-comp__title">${safeName}</h3>
                    <p class="om-comp__date">${formatDate(comp.startDate || comp.date, comp.endDate)}${meta ? ` · <span class="capitalize">${Hub.esc(meta)}</span>` : ''}</p>
                </div>
                <div class="om-comp__actions">
                    ${toggleFeatureBtn}
                    ${adminButtons}
                </div>
            </div>
        </article>
    `;
}

// --- Lobby "live strip": what's on right now, replaces the old full-height hero ---
function renderLiveStrip() {
    const liveEl = document.getElementById('om-live-now');
    const statsEl = document.getElementById('om-strip-stats');
    if (!liveEl || !statsEl) return;
    const today = Hub.todayStr();
    const visible = competitions.filter(c => !c.isArchived && c.published); // same public numbers for everyone
    const startOf = c => String(c.startDate || c.date || '').slice(0, 10);
    const endOf = c => String(c.endDate || c.startDate || c.date || '').slice(0, 10);
    const live = visible.filter(c => startOf(c) && startOf(c) <= today && endOf(c) >= today);
    const upcoming = visible.filter(c => startOf(c) > today).sort((a, b) => startOf(a).localeCompare(startOf(b)));
    const done = visible.filter(c => endOf(c) && endOf(c) < today);
    const open = id => `document.dispatchEvent(new CustomEvent('comp-card-click', {detail: ${js(id)}}))`;
    const esc = Hub.esc;

    if (live.length) {
        document.getElementById('om-strip-label').innerHTML = `<span class="om-live-dot"></span> Live now`;
        liveEl.innerHTML = live.slice(0, 3).map(c => `
            <button class="om-strip__item" onclick="${open(c.id)}">
                <span class="om-strip__name">${esc(c.name)}</span>
                <span class="om-strip__meta">${esc([c.level, c.state].filter(Boolean).join(' · '))}</span>
                <span class="om-strip__go">Watch →</span>
            </button>`).join('') + (live.length > 3 ? `<p class="om-strip__more">+${live.length - 3} more below</p>` : '');
    } else if (upcoming.length) {
        const n = upcoming[0];
        document.getElementById('om-strip-label').textContent = 'Next up';
        liveEl.innerHTML = `<div class="om-strip__item om-strip__item--static">
                <span class="om-strip__name">${esc(n.name)}</span>
                <span class="om-strip__meta">${formatDate(n.startDate || n.date, n.endDate)}${n.state ? ' · ' + esc(n.state) : ''}</span>
            </div>`;
    } else {
        document.getElementById('om-strip-label').textContent = 'Live now';
        liveEl.innerHTML = `<p class="om-strip__idle">No competitions are live right now.</p>`;
    }
    statsEl.innerHTML = [[live.length, 'Live'], [upcoming.length, 'Upcoming'], [done.length, 'Completed']]
        .map(([n, l]) => `<div><span class="om-num">${n}</span><span class="om-label">${l}</span></div>`).join('');
}

let lobbyTab = 'all';

// --- Region selector: a state, then optionally a district, shows only the competitions held there ---
const placeKey = (v) => String(v || '').trim().toLowerCase();
const region = (() => {
    try { return JSON.parse(localStorage.getItem('region')) || { state: '', district: '' }; } catch (e) { return { state: '', district: '' }; }
})();
const saveRegion = () => { try { localStorage.setItem('region', JSON.stringify(region)); } catch (e) { /* storage blocked */ } };
// Show a place the way the official list spells it, whatever capitals it was typed in.
const placeName = (v, list) => list.find(x => placeKey(x) === placeKey(v)) || String(v || '').trim();

/** National and international events that are on, coming up, or ended in the last 60 days. They lead the list everywhere. */
const isBigEvent = (c) => c.official !== false && /^(inter)?national$/i.test(c.level || '') && // a club's own event cannot lead the list by calling itself national
   
    (Hub.statusOf(c) !== 'results' || Date.now() - new Date(c.endDate || c.startDate || c.date || 0).getTime() < 60 * 864e5);
/** The viewer's own area: the one chosen above the list, or the one in their profile. */
const homeArea = () => (region.state ? region : { state: userProfile?.state || '', district: userProfile?.district || '' });
/** 0 nationals, 1 the viewer's area, 2 everything else. */
const lobbySection = (c, home) => (isBigEvent(c) ? 0 : home.state && placeKey(c.state) === placeKey(home.state) ? 1 : 2);

function filterByRegion(list) {
    return list.filter(c => (!region.state || placeKey(c.state) === placeKey(region.state)) &&
        (!region.district || placeKey(c.district) === placeKey(region.district)));
}

function renderRegionPicker() {
    const stateSel = document.getElementById('region-filter-select');
    const districtSel = document.getElementById('district-filter-select');
    const note = document.getElementById('om-region-note');
    if (!stateSel) return;
    const visible = competitions.filter(c => !!c.isArchived === !!showArchivedAdmin);
    const count = (key, pick) => visible.filter(c => placeKey(pick(c)) === key).length;
    const opt = (value, label, n) => `<option value="${Hub.esc(value)}">${Hub.esc(label)}${n ? ` (${n})` : ''}</option>`;

    // States that have competitions come first, with how many; every other state follows.
    const held = [...new Set(visible.map(c => placeKey(c.state)).filter(Boolean))]
        .map(k => placeName(k, INDIA_STATES)).sort();
    const rest = INDIA_STATES.filter(s => !held.some(h => placeKey(h) === placeKey(s)));
    stateSel.innerHTML = '<option value="">All of India</option>' +
        (held.length ? `<optgroup label="With competitions">${held.map(s => opt(s, s, count(placeKey(s), c => c.state))).join('')}</optgroup>` : '') +
        `<optgroup label="Other states and territories">${rest.map(s => opt(s, s)).join('')}</optgroup>`;
    stateSel.value = region.state ? placeName(region.state, [...held, ...rest]) : '';
    if (stateSel.value === '' && region.state) { region.state = ''; region.district = ''; }

    if (!region.state) {
        districtSel.classList.add('hidden');
        districtSel.innerHTML = '';
    } else {
        const inState = visible.filter(c => placeKey(c.state) === placeKey(region.state));
        const known = DISTRICTS[placeName(region.state, INDIA_STATES)] || [];
        const usedKeys = [...new Set(inState.map(c => placeKey(c.district)).filter(Boolean))];
        const used = usedKeys.map(k => placeName(k, known)).sort();
        const others = known.filter(d => !usedKeys.includes(placeKey(d)));
        districtSel.innerHTML = '<option value="">All districts</option>' +
            (used.length ? `<optgroup label="With competitions">${used.map(d => opt(d, d, count(placeKey(d), c => placeKey(c.state) === placeKey(region.state) ? c.district : ''))).join('')}</optgroup>` : '') +
            (others.length ? `<optgroup label="Other districts">${others.map(d => opt(d, d)).join('')}</optgroup>` : '');
        districtSel.value = region.district ? placeName(region.district, [...used, ...others]) : '';
        if (districtSel.value === '') region.district = '';
        districtSel.classList.toggle('hidden', !used.length && !others.length);
    }

    if (region.state) {
        const where = [region.district, placeName(region.state, INDIA_STATES)].filter(Boolean).join(', ');
        const n = filterByRegion(visible).length;
        note.innerHTML = `<span>${n ? `${n} competition${n === 1 ? '' : 's'} in ${Hub.esc(where)}` : `No competitions in ${Hub.esc(where)} yet`}</span> <button type="button" class="om-link" id="om-region-clear">Show all of India</button>`;
        note.classList.remove('hidden');
    } else note.classList.add('hidden');
}

document.getElementById('region-filter-select')?.addEventListener('change', (e) => {
    region.state = e.target.value; region.district = ''; saveRegion();
    lobbyCurrentPage = 1; buildLobby();
});
document.getElementById('district-filter-select')?.addEventListener('change', (e) => {
    region.district = e.target.value; saveRegion();
    lobbyCurrentPage = 1; buildLobby();
});
document.addEventListener('click', (e) => {
    if (!e.target.closest('#om-region-clear')) return;
    region.state = ''; region.district = ''; saveRegion();
    lobbyCurrentPage = 1; buildLobby();
    document.getElementById('region-filter-select').focus();
});

function buildLobby() {
    startBannerRotation();
    renderLiveStrip();
    Hub.renderHub();
    renderRegionPicker();

    const levelSelect = document.getElementById('level-filter-select');
    const search = String(searchCompInput.value || '').toLowerCase().trim();

    let pool = competitions.filter(c => !!c.isArchived === !!showArchivedAdmin);
    const inRegion = new Set(filterByRegion(pool)), home = homeArea();
    pool = pool.filter(c => inRegion.has(c) || (!showArchivedAdmin && isBigEvent(c))); // nationals show whatever state is chosen
    if (search) pool = pool.filter(c => [c.name, c.organizerName, c.state, c.district].some(v => String(v || '').toLowerCase().includes(search)));
    if (levelSelect && levelSelect.value !== 'all') pool = pool.filter(c => c.level === levelSelect.value);

    const order = { live: 0, upcoming: 1, results: 2 };
    const counts = { all: pool.length, live: 0, upcoming: 0, results: 0 };
    pool.forEach(c => counts[Hub.statusOf(c)]++);
    Object.entries(counts).forEach(([k, n]) => { const el = document.getElementById(`om-count-${k}`); if (el) el.textContent = n; });
    document.querySelectorAll('[data-lobby-tab]').forEach(t => t.classList.toggle('is-active', t.dataset.lobbyTab === lobbyTab));

    let list = lobbyTab === 'all' ? pool : pool.filter(c => Hub.statusOf(c) === lobbyTab);
    const sectionOf = new Map(list.map(c => [c, showArchivedAdmin ? 2 : lobbySection(c, home)]));
    const near = (c) => (sectionOf.get(c) === 1 && home.district && placeKey(c.district) === placeKey(home.district) ? 0 : 1);
    list.sort((a, b) => {
        const sa = Hub.statusOf(a), sb = Hub.statusOf(b);
        if (sectionOf.get(a) !== sectionOf.get(b)) return sectionOf.get(a) - sectionOf.get(b);
        if (sa !== sb) return order[sa] - order[sb];
        if (near(a) !== near(b)) return near(a) - near(b); // your district before the rest of your state
        if (sa === 'upcoming') return Hub.startOf(a).localeCompare(Hub.startOf(b));
        return Hub.startOf(b).localeCompare(Hub.startOf(a)) || ((b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
    });

    document.getElementById('lobby-section-title').textContent = showArchivedAdmin ? 'Archived competitions' : 'Competitions';
    adminArchiveBtn.textContent = showArchivedAdmin ? 'Exit archive' : 'Archives';

    const featured = list.filter(c => c.isFeatured && Hub.statusOf(c) !== 'results');
    if (!showArchivedAdmin && featured.length && !search && lobbyTab === 'all') {
        featuredCompetitionList.innerHTML = featured.map(c => createCompCard(c, true)).join('');
        featuredCompsSection.classList.remove('hidden');
    } else {
        featuredCompsSection.classList.add('hidden');
    }

    const totalPages = Math.ceil(list.length / compsPerPage);
    lobbyCurrentPage = Math.min(lobbyCurrentPage, totalPages || 1);
    const paginated = list.slice((lobbyCurrentPage - 1) * compsPerPage, lobbyCurrentPage * compsPerPage);

    if (paginated.length === 0) {
        const what = { all: '', live: 'live ', upcoming: 'upcoming ', results: 'completed ' }[lobbyTab];
        const where = region.state ? ` in ${[region.district, region.state].filter(Boolean).join(', ')}` : '';
        competitionList.innerHTML = `<p class="om-empty col-span-full">No ${showArchivedAdmin ? 'archived ' : what}competitions${Hub.esc(where)}${search || (levelSelect && levelSelect.value !== 'all') ? ' match your filters' : ' yet'}.</p>`;
        lobbyPagination.innerHTML = '';
        return;
    }

    // Headings only when the list has more than one part.
    const parts = new Set(sectionOf.values()).size > 1, where = placeName(home.state, INDIA_STATES);
    const titles = ['National and international', `In ${home === region && home.district ? `${home.district}, ${where}` : where}`, home.state ? 'Rest of India' : 'More competitions'];
    competitionList.innerHTML = paginated.map((c, i) => {
        const part = sectionOf.get(c), first = parts && (!i || part !== sectionOf.get(paginated[i - 1]));
        return `${first ? `<h3 class="om-sec">${Hub.esc(titles[part])}</h3>` : ''}${createCompCard(c, false)}`;
    }).join('');

    let paginationHtml = '';
    if (totalPages > 1) {
        paginationHtml += `<button id="prev-page-btn" class="om-btn om-btn--ghost om-btn--sm" ${lobbyCurrentPage === 1 ? 'disabled' : ''}>← Previous</button>`;
        paginationHtml += `<span class="om-meta" style="margin:0">Page ${lobbyCurrentPage} of ${totalPages}</span>`;
        paginationHtml += `<button id="next-page-btn" class="om-btn om-btn--ghost om-btn--sm" ${lobbyCurrentPage === totalPages ? 'disabled' : ''}>Next →</button>`;
    }
    lobbyPagination.innerHTML = paginationHtml;
}

document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-lobby-tab]');
    if (!t) return;
    lobbyTab = t.dataset.lobbyTab;
    lobbyCurrentPage = 1;
    buildLobby();
});
document.getElementById('level-filter-select')?.addEventListener('change', () => { lobbyCurrentPage = 1; buildLobby(); });

// --- NEW PROFILE / ONBOARDING LOGIC ---
const updateProfileFormVisibility = () => {
    const role = document.getElementById('profile-role').value;
    const container = document.getElementById('profile-fields-container');

    if (!role) {
        container.classList.add('hidden');
        document.getElementById('save-profile-btn').classList.add('hidden');
        document.getElementById('prof-consent').classList.add('hidden');
        return;
    }
    container.classList.remove('hidden');
    document.getElementById('save-profile-btn').classList.remove('hidden');

    const isCoachOrPlayer = role === 'coach' || role === 'player';
    const isTeam = role === 'team'; // a club made before clubs were run by coaches
    document.querySelectorAll('.prof-player-only').forEach(el => el.classList.toggle('hidden', role !== 'player'));

    document.getElementById('prof-team-name-wrapper').classList.toggle('hidden', !isTeam);
    document.getElementById('prof-person-name-wrapper').classList.toggle('hidden', isTeam);

    document.querySelectorAll('.prof-coach-player-only').forEach(el => el.classList.toggle('hidden', !isCoachOrPlayer));
    document.querySelectorAll('.prof-team-only').forEach(el => el.classList.toggle('hidden', !isTeam));
    // Asked once, at sign-up. Later it is in the player's own record ("Add a player ID").
    document.getElementById('prof-player-id-wrapper').classList.toggle('hidden', role !== 'player' || !!userProfile?.role);
    document.getElementById('prof-consent').classList.remove('hidden');
    updateGuardianFields();
};

// Under-18s need a parent or guardian's permission before a profile is saved.
const isUnder18 = (dob) => {
    if (!dob) return false;
    const b = new Date(dob);
    return new Date(b.getFullYear() + 18, b.getMonth(), b.getDate()) > new Date();
};
const needsGuardian = () => ['player', 'coach'].includes(document.getElementById('profile-role').value) && isUnder18(document.getElementById('prof-dob').value);
function updateGuardianFields() {
    document.getElementById('prof-guardian').classList.toggle('hidden', !needsGuardian());
}
document.getElementById('prof-dob').addEventListener('change', updateGuardianFields);
document.getElementById('prof-dob').max = Hub.todayStr();

/** The consent record to save with the profile, or null after showing what is missing. */
function readConsent(showError) {
    const guardian = needsGuardian();
    const guardianName = personName(document.getElementById('prof-guardian-name').value);
    if (guardian && !guardianName) return showError("Enter the parent or guardian's full name.", 'prof-guardian-name');
    if (guardian && !document.getElementById('prof-guardian-ok').checked) return showError('A parent or guardian must agree for a player under 18.', 'prof-guardian-ok');
    if (!document.getElementById('prof-consent-ok').checked) return showError('Please read the privacy policy and accept the terms.', 'prof-consent-ok');
    const was = userProfile?.consent;
    const same = was?.version === CONSENT_VERSION && !!was.guardian === guardian && (was.guardianName || '') === (guardian ? guardianName : '');
    return same ? was : { version: CONSENT_VERSION, at: Date.now(), guardian, guardianName: guardian ? guardianName : '' };
}

['country', 'state', 'district'].forEach(field => {
    const select = document.getElementById(`prof-${field}`);
    const custom = document.getElementById(`prof-${field}-custom`);
    if (select && custom) {
        select.addEventListener('change', () => {
            const picked = select.value;
            // "Other" opens the typing box here and in the boxes below it.
            if (field === 'country') {
                loadLocationData(picked, null, null);
            } else if (field === 'state') {
                const country = document.getElementById('prof-country').value;
                const typedCountry = document.getElementById('prof-country-custom').value;
                loadLocationData(country, picked, null);
                document.getElementById('prof-country-custom').value = typedCountry;
            }
            if (picked === 'Other') {
                if (custom.value === 'Other') custom.value = '';
                custom.classList.remove('hidden');
                custom.focus();
            } else {
                custom.classList.add('hidden');
            }
        });
    }
});

const profTeamSelect = document.getElementById('prof-team-select');
if (profTeamSelect) {
    profTeamSelect.addEventListener('change', () => {
        if (profTeamSelect.value === 'Other') {
            document.getElementById('prof-other-team-container').classList.remove('hidden');
        } else {
            document.getElementById('prof-other-team-container').classList.add('hidden');
        }
    });
}

document.getElementById('profile-role').addEventListener('change', updateProfileFormVisibility);

// Fills the three location boxes from locations.js. Anything not in a list is typed by hand.
function loadLocationData(country, state, district) {
    const fill = (field, options, value, prompt) => {
        const select = document.getElementById(`prof-${field}`);
        const custom = document.getElementById(`prof-${field}-custom`);
        const list = options || [];
        select.innerHTML = (list.length ? `<option value="" disabled selected>${prompt}</option>` : '') +
            list.map(o => `<option value="${o}">${o}</option>`).join('') +
            `<option value="Other">${list.length ? 'Other' : 'Type it below'}</option>`;
        select.disabled = false;
        const known = value && list.includes(value);
        if (known) select.value = value;
        else if (value || !list.length) select.value = 'Other';
        custom.value = known ? '' : (value || '');
        custom.classList.toggle('hidden', select.value !== 'Other');
    };
    const waiting = (field, text) => {
        const select = document.getElementById(`prof-${field}`);
        select.innerHTML = `<option value="" disabled selected>${text}</option>`;
        select.disabled = true;
        document.getElementById(`prof-${field}-custom`).classList.add('hidden');
    };

    fill('country', ['India'], country, 'Choose a country');
    if (!country) { waiting('state', 'Choose a country first'); waiting('district', 'Choose a state first'); return; }
    const states = country === 'India' ? INDIA_STATES : null;
    fill('state', states, state, 'Choose a state');
    if (!state && states) { waiting('district', 'Choose a state first'); return; }
    fill('district', country === 'India' ? DISTRICTS[state] : null, district, 'Choose a district');
}

/** Association types are in the account type list only for an account the admin gave that role, and
 *  "Club" only for a club that had its own login before coaches ran clubs. */
function syncOfficialOption(role) {
    const select = document.getElementById('profile-role');
    [...select.options].filter(o => OFFICIAL_ROLES.includes(o.value) || o.value === 'team').forEach(o => o.remove());
    if (role === 'team') select.add(new Option('Club', 'team'));
    if (OFFICIAL_ROLES.includes(role)) select.add(new Option(`${Hub.ROLE_LABEL[role]} (assigned by admin)`, role));
}

/** Nothing one account typed or saw stays on the page for the next one on the same device. */
let profileFormOf = null;
function clearAccountScreens() {
    profileFormOf = null;
    document.querySelectorAll('#profile-page input, #profile-page select, #profile-page textarea').forEach(f => {
        if (f.type === 'checkbox') f.checked = false;
        else if (f.tagName === 'SELECT') f.selectedIndex = 0;
        else f.value = '';
    });
    if (profTeamSelect) profTeamSelect.disabled = false;
    ['user-dash-content', 'lobby-dashboard-content', 'admin-users-tbody', 'admin-teams-tbody', 'admin-players-tbody', 'admin-inbox-tbody', 'admin-link-requests',
        'admin-player-details-content', 'admin-team-edit-roster', 'reg-groups-wrapper', 'current-scorers-list', 'audit-logs-list', 'assigned-roles-list',
        'directory-hierarchy-list', 'directory-main-list', 'directory-action-panel', 'judge-admin'].forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = ''; });
    document.getElementById('user-dashboard-area').classList.add('hidden');
    document.querySelectorAll('.modal-overlay.active').forEach(m => m.classList.remove('active'));
    document.getElementById('lobby-dashboard-modal').classList.add('hidden');
    allUsersList = []; adminTeamsList = []; allTeamRosters = {}; pendingRegistrations = []; pendingRegKey = '';
    editingAthlete = null; paintPlayerStats = () => { };
    Hub.resetJurisdiction();
}

async function loadProfileForEditing() {
    if (!currentUser) return;
    syncOfficialOption(userProfile?.role);
    document.getElementById('profile-judge-link').classList.toggle('hidden', !!userProfile?.role || !!Judges.judge());
    if (Judges.judge()) document.getElementById('profile-to-lobby-btn').classList.remove('hidden');
    if (profileFormOf !== currentUser.uid) { clearAccountScreens(); profileFormOf = currentUser.uid; }
    document.getElementById('profile-error').classList.add('hidden');
    document.getElementById('profile-success').classList.add('hidden');
    document.getElementById('prof-email').value = currentUser.email;

    try {
        const freshDoc = await getDoc(doc(db, `/artifacts/${__app_id}/public/data/users`, currentUser.uid));
        if (freshDoc.exists()) {
            userProfile = tidyUser(freshDoc.data());
            await applyOfficialRole(currentUser);
            syncOfficialOption(userProfile.role);
        }

        const usersRef = collection(db, `/artifacts/${__app_id}/public/data/users`);
        const qTeams = query(usersRef, where("role", "==", "team"));
        const teamSnap = await getDocs(qTeams);
        // Club accounts, plus clubs seen in competitions ("BOMBAY YMCA A" and "B" are one club).
        const accountClubs = teamSnap.docs.map(doc => clubCaps(doc.data().name)).filter(Boolean);
        const known = new Set(accountClubs.map(t => Accounts.norm(Hub.clubOf(t))));
        const comps = competitions.length ? competitions
            : (await getDocs(query(collection(db, `/artifacts/${__app_id}/public/data/competitions`), where('published', '==', true))).catch(() => ({ docs: [] }))).docs.map(d => compFrom(d));
        const compClubs = comps.filter(c => c.published && !c.isArchived).flatMap(c => (c.allAthletes || []).map(a => clubCaps(Hub.clubOf(a?.team))))
            .filter(t => t && !['No-Team-Selected', 'Other', 'N/A', '__new__'].includes(t) && !known.has(Accounts.norm(t)));
        const teams = [...new Set([...accountClubs, ...compClubs])].sort();

        if (profTeamSelect) {
            profTeamSelect.innerHTML = '<option value="" disabled selected>Select Team...</option>' +
                teams.map(t => `<option value="${Hub.esc(t)}">${Hub.esc(t)}</option>`).join('') +
                '<option value="Other">Other (My Team is not listed)</option>';
        }

        if (!userProfile || !userProfile.role) {
            let matchedTeam = null;
            let matchedPlayer = null;

            // A club listed them with this email. (Only a match by email: no name is given.)
            const lines = await Promise.all(teamSnap.docs.map(d => Roster.myLine(d.id, d.data(), { email: currentUser.email }).catch(() => null)));
            lines.forEach((found, i) => {
                if (found) {
                    matchedTeam = clubCaps(teamSnap.docs[i].data().name);
                    matchedPlayer = found;
                }
            });

            if (preRegisteredClub) document.getElementById('profile-role').value = 'coach';
            else if (matchedPlayer) {
                document.getElementById('profile-role').value = 'player';
                document.getElementById('prof-fname').value = matchedPlayer.fname || matchedPlayer.name.split(' ')[0] || '';
                document.getElementById('prof-lname').value = matchedPlayer.lname || matchedPlayer.name.split(' ').slice(1).join(' ') || '';
                document.getElementById('prof-dob').value = matchedPlayer.dob || ''; // private to the club: the player types it
                profTeamSelect.value = matchedTeam;
                profTeamSelect.disabled = true;
            }
        }

        if (userProfile && userProfile.role) {
            document.getElementById('profile-header-title').textContent = "Edit Your Profile";
            document.getElementById('profile-role').value = userProfile.role;
            document.getElementById('profile-role').disabled = true;
            document.getElementById('profile-admin-notice').classList.remove('hidden');
            document.getElementById('profile-to-lobby-btn').classList.remove('hidden');

            if (userProfile.role === 'team') {
                document.getElementById('prof-team-name').value = userProfile.name || '';
            } else {
                document.getElementById('prof-fname').value = userProfile.fname || '';
                document.getElementById('prof-fathername').value = userProfile.fathername || '';
                document.getElementById('prof-lname').value = userProfile.lname || '';

                if (!userProfile.fname && userProfile.name) {
                    const parts = userProfile.name.split(' ');
                    document.getElementById('prof-fname').value = parts[0] || '';
                    document.getElementById('prof-lname').value = parts.slice(1).join(' ') || '';
                }
            }

            document.getElementById('prof-dob').value = userProfile.dob || '';
            document.getElementById('prof-mobile').value = userProfile.mobile || '';
            document.getElementById('prof-gender').value = userProfile.gender || '';
            const agreed = userProfile.consent?.version === CONSENT_VERSION;
            document.getElementById('prof-consent-ok').checked = agreed;
            document.getElementById('prof-guardian-ok').checked = agreed && !!userProfile.consent.guardian;
            document.getElementById('prof-guardian-name').value = userProfile.consent?.guardianName || '';

            if (userProfile.country) {
                await loadLocationData(userProfile.country, userProfile.state, userProfile.district);
            } else {
                await loadLocationData();
            }

            if (userProfile.team) {
                const teamOptExists = Array.from(profTeamSelect.options).some(opt => opt.value === userProfile.team);
                if (teamOptExists) {
                    profTeamSelect.value = userProfile.team;
                    document.getElementById('prof-other-team-container').classList.add('hidden');
                } else if (userProfile.team === 'No-Team-Selected') {
                    profTeamSelect.value = 'Other';
                    document.getElementById('prof-other-team-container').classList.add('hidden');
                } else {
                    profTeamSelect.value = 'Other';
                    document.getElementById('prof-other-team-container').classList.remove('hidden');
                }
            }

            document.getElementById('prof-headcoach').value = userProfile.headCoachName || '';
            document.getElementById('prof-address').value = userProfile.address || '';
            document.getElementById('prof-pincode').value = userProfile.pinCode || '';

            await renderUserDashboard();
        } else {
            await loadLocationData();
            document.getElementById('profile-header-title').textContent = "Complete Your Profile";
            document.getElementById('profile-role').disabled = false;
            document.getElementById('profile-admin-notice').classList.add('hidden');
            document.getElementById('profile-to-lobby-btn').classList.add('hidden');
            document.getElementById('user-dashboard-area').classList.add('hidden');
        }
        updateProfileFormVisibility();
    } catch (e) {
        console.error("Error loading profile data", e);
        window.omToast?.('Your profile did not load fully. Check your connection and reload the page.', 'error');
    }
}

document.getElementById('save-profile-btn').addEventListener('click', async () => {
    const errEl = document.getElementById('profile-error');
    const succEl = document.getElementById('profile-success');
    errEl.classList.add('hidden');
    succEl.classList.add('hidden');

    // Says what is missing next to the form, and moves the keyboard to that box.
    const showError = (message, fieldId) => {
        errEl.textContent = message;
        errEl.classList.remove('hidden');
        const field = fieldId && document.getElementById(fieldId);
        (field || errEl).scrollIntoView({ block: 'center' });
        field?.focus();
        return null;
    };

    if (!currentUser) { showError('You are signed out. Sign in again to save your profile.'); return; }
    const role = document.getElementById('profile-role').value;
    if (!role) { showError('Choose an account type.', 'profile-role'); return; }

    let country = document.getElementById('prof-country').value;
    if (country === 'Other') country = document.getElementById('prof-country-custom').value.trim();
    let state = document.getElementById('prof-state').value;
    if (state === 'Other') state = document.getElementById('prof-state-custom').value.trim();
    let district = document.getElementById('prof-district').value;
    if (district === 'Other') district = document.getElementById('prof-district-custom').value.trim();
    // An association's territory is set by the admin role assignment, never by the profile form.
    if (OFFICIAL_ROLES.includes(role) && userProfile) {
        country = userProfile.country || country || 'India';
        state = userProfile.state || state;
        district = role === 'district_admin' ? (userProfile.district || district) : (district || userProfile.district || '');
    }

    const profileData = {
        role: role,
        email: currentUser.email,
        country: country,
        state: state,
        district: district
    };

    if (role === 'team') {
        profileData.name = clubCaps(document.getElementById('prof-team-name').value);
    } else {
        profileData.fname = personName(document.getElementById('prof-fname').value);
        profileData.fathername = personName(document.getElementById('prof-fathername').value);
        profileData.lname = personName(document.getElementById('prof-lname').value);

        profileData.name = [profileData.fname, profileData.fathername, profileData.lname]
            .filter(Boolean)
            .join(' ')
            .trim();
    }

    // Check everything before anything is saved or sent.
    const isPerson = role === 'coach' || role === 'player';
    const val = (id) => document.getElementById(id).value.trim();
    const missing = (role === 'team' ? [['prof-team-name', 'the club or team name']]
        : isPerson ? [['prof-fname', 'your first name'], ['prof-fathername', "your father's name"], ['prof-lname', 'your last name'],
            ['prof-gender', 'your gender'], ['prof-dob', 'your date of birth'], ...(role === 'player' ? [['prof-team-select', 'your club']] : [])] : [])
        .find(([id]) => !val(id));
    if (missing) { showError(`Fill in ${missing[1]}.`, missing[0]); return; }
    if (!OFFICIAL_ROLES.includes(role)) {
        const place = [['country', country], ['state', state], ['district', district]].find(([, v]) => !v);
        if (place) {
            const sel = document.getElementById(`prof-${place[0]}`);
            showError(`Fill in your ${place[0]}.`, sel.value === 'Other' ? `prof-${place[0]}-custom` : `prof-${place[0]}`);
            return;
        }
    }
    if (!profileData.name) { showError('Fill in your name.', 'prof-fname'); return; }
    const consent = readConsent(showError);
    if (!consent) return;
    profileData.consent = consent;

    if (isPerson) {
        profileData.dob = document.getElementById('prof-dob').value;
        profileData.gender = document.getElementById('prof-gender').value;
        profileData.mobile = document.getElementById('prof-mobile').value.trim();
    }
    // A coach's club is on the club page, not in the profile.
    if (role === 'player') {
        let team = document.getElementById('prof-team-select').value;
        if (team === 'Other') {
            team = 'No-Team-Selected';
            const inboxInfo = document.getElementById('prof-other-team-info').value.trim();
            if (inboxInfo) Clubs.tellAdmin(`${profileData.name}: ${inboxInfo}`).catch(console.error);
        }

        profileData.team = team;

        if (team && team !== 'No-Team-Selected' && team !== 'Other') {
            if (userProfile && userProfile.team !== team) {
                profileData.teamStatus = 'pending';
                await removePlayerFromOldTeam(userProfile.team, currentUser.email);
            } else if (!userProfile || !userProfile.team || !userProfile.teamStatus) {
                profileData.teamStatus = 'pending';
            } else {
                profileData.teamStatus = userProfile.teamStatus;
            }
        } else {
            profileData.teamStatus = 'none';
            if (userProfile && userProfile.team) {
                await removePlayerFromOldTeam(userProfile.team, currentUser.email);
            }
        }
    }

    if (role === 'team') {
        // Under another name it could pass for another club, so the admin confirms it again.
        if (userProfile?.name && clubCaps(userProfile.name) !== profileData.name) profileData.confirmed = false;
        profileData.headCoachName = personName(document.getElementById('prof-headcoach').value);
        profileData.address = document.getElementById('prof-address').value.trim();
        profileData.pinCode = document.getElementById('prof-pincode').value.trim();
    }

    if (!profileData.omId) {
        if (userProfile && userProfile.omId) {
            profileData.omId = userProfile.omId;
        } else {
            profileData.omId = PlayerIds.newOmId(state, district);
        }
    }
    
    // Non-placeholder if a real user is logging in and saving
    profileData.isPlaceholder = false;
    // Association roles live in admin_roles: the profile keeps whatever role it already had.
    if (OFFICIAL_ROLES.includes(role)) delete profileData.role;
    lastProfileSaveAt = Date.now();

    try {
        document.getElementById('save-profile-btn').textContent = "Saving...";
        document.getElementById('save-profile-btn').disabled = true;

        await setDoc(doc(db, `/artifacts/${__app_id}/public/data/users`, currentUser.uid), profileData, { merge: true });
        // OneMallakhamb no longer collects Aadhaar numbers: erase any stored one on save.
        if (userProfile && 'aadhar' in userProfile) {
            await setDoc(doc(db, `/artifacts/${__app_id}/public/data/users`, currentUser.uid), { aadhar: deleteField() }, { merge: true });
            delete userProfile.aadhar;
        }
        savedProfileOf = currentUser.uid;
        userProfile = userProfile ? { ...userProfile, ...profileData } : profileData;

        // The ID is checked against the profile just saved.
        const typedId = role === 'player' && document.getElementById('prof-player-id').value.trim();
        if (typedId) {
            try {
                await claimPlayerId(typedId);
                Object.assign(profileData, { team: userProfile.team, teamStatus: userProfile.teamStatus });
                document.getElementById('prof-player-id').value = '';
            } catch (e) {
                console.warn('Player ID', e.message);
                lastProfileSaveAt = Date.now();
                await ownPlayerId();
                await syncPlayerProfileToRoster(profileData, currentUser.email);
                showError(`Your profile is saved, but the player ID was not added. ${e.message}`, 'prof-player-id');
                return;
            }
        }

        if (role === 'player') {
            await ownPlayerId(); // no club ID typed: the player gets their own
            await syncPlayerProfileToRoster(profileData, currentUser.email);
            // Only a club can approve a player: while the request waits, or without a club, nothing is linked.
            if (userProfile.teamStatus === 'approved') await window.autoSyncPlayerGlobals(currentUser.email, profileData.name, profileData.team);
        }

        updateAuthUI(currentUser);
        listenForCompetitions(); openDeepLinkOnce();

        succEl.classList.remove('hidden');
        window.omToast?.('Profile saved.', 'ok');
        if (role === 'coach') {
            await Clubs.ready();
            // A club the admin set up in advance has no place yet: it takes the head coach's.
            const bare = Clubs.all().filter(c => Clubs.isHead(c) && c.uid !== currentUser.uid && !c.state);
            for (const c of bare) await Clubs.change(c.uid, () => ({ country, state, district, headCoachName: profileData.name })).catch(e => console.warn('Club place', e));
            if (!Clubs.current()) { // next step for a new coach: the club
                entryNeedsClub = entryNeedsClub || registerCompId;
                await loadProfileForEditing();
                document.getElementById('user-dashboard-area').scrollIntoView({ block: 'start' });
                return;
            }
        }
        setTimeout(() => {
            if (registerCompId) {
                checkRegistrationAccess(registerCompId);
            } else if (!currentCompetitionId) { // a shared ?c= link opens its competition instead
                switchPage('lobby');
            }
        }, 1500);

    } catch (e) {
        console.error("Profile save error:", e);
        showError('Your profile was not saved. Check your connection and try again.');
    } finally {
        document.getElementById('save-profile-btn').textContent = "Save Profile";
        document.getElementById('save-profile-btn').disabled = false;
    }
});

document.getElementById('profile-to-lobby-btn').addEventListener('click', () => switchPage('lobby'));

async function renderUserDashboard() {
    if (!userProfile) return;
    const area = document.getElementById('user-dashboard-area');
    const content = document.getElementById('user-dash-content');
    area.classList.remove('hidden');

    if (userProfile.role === 'team' || userProfile.role === 'coach') {
        document.getElementById('user-dash-title').textContent = 'My club';
        await Clubs.ready();
        let registeredEmails = [];
        // Players' accounts are private: only the admin may list them.
        if (currentUser.email === ADMIN_EMAIL) try {
            const usersSnap = await getDocs(query(collection(db, `/artifacts/${__app_id}/public/data/users`), where("role", "in", ["player", "coach"])));
            registeredEmails = usersSnap.docs.map(d => d.data().email?.toLowerCase()).filter(Boolean);
        } catch (e) { }
        if (!userProfile || !currentUser) return; // signed out meanwhile
        const club = Clubs.current(); // read after the waits above, so a slow page never shows an older roster
        if (!club) {
            // A club search in progress stays on screen.
            if (!document.getElementById('club-setup') || !content.contains(document.activeElement)) content.innerHTML = Clubs.noClubHtml();
            return;
        }
        const roster = club.roster || [];

        let rosterHtml = `<div id="club-invitations">${Invites.invitesHtml()}</div>
            <div class="mb-8 bg-blue-50 border border-blue-200 p-5 rounded-2xl">
                <h4 class="font-bold text-blue-900 mb-3">Manage Roster Player</h4>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                    <input type="text" id="new-roster-fname" placeholder="First Name *" class="border border-slate-300 p-2.5 rounded-lg outline-none focus:border-blue-500">
                    <input type="text" id="new-roster-lname" placeholder="Last Name *" class="border border-slate-300 p-2.5 rounded-lg outline-none focus:border-blue-500">
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <select id="new-roster-gender" aria-label="Gender" class="border border-slate-300 p-2.5 rounded-lg outline-none focus:border-blue-500 bg-white">
                        <option value="Boys">Boys</option>
                        <option value="Girls">Girls</option>
                    </select>
                    <input type="date" id="new-roster-dob" class="border border-slate-300 p-2.5 rounded-lg outline-none focus:border-blue-500 text-slate-600" title="Date of Birth *" max="${Hub.todayStr()}">
                    <input type="email" id="new-roster-email" placeholder="Player Email (Optional)" class="border border-slate-300 p-2.5 rounded-lg outline-none focus:border-blue-500">
                    <button id="add-to-roster-btn" class="bg-blue-600 hover:bg-blue-700 text-white font-bold px-4 py-2.5 rounded-lg transition-colors">Add to Team</button>
                </div>
                <p id="roster-error" role="alert" class="text-xs text-red-500 mt-2 font-bold hidden"></p>
                <p class="om-fine mt-2">Their player ID is made automatically. Add athletes only with their permission, and a parent or guardian's if they are under 18.</p>
            </div>
        ` + Clubs.addByIdHtml();

        const pending = club.pendingRequests || [];
        if (pending.length > 0) {
            rosterHtml += `
                <div class="mb-8 border border-amber-200 rounded-xl shadow-sm bg-white overflow-hidden">
                    <div class="bg-amber-50 px-5 py-3 border-b border-amber-200 flex justify-between items-center">
                        <h4 class="font-bold text-amber-900">Pending Player Approvals</h4>
                        <span class="bg-amber-100 text-amber-800 text-xs font-black px-2 py-1 rounded-full">${pending.length}</span>
                    </div>
                    <table class="w-full text-sm text-left">
                        <thead class="text-xs font-bold uppercase bg-amber-50/50 text-amber-800 border-b border-amber-100">
                            <tr><th class="px-4 py-3">Name</th><th class="px-4 py-3">Gender</th><th class="px-4 py-3">DOB</th><th class="px-4 py-3">Email</th><th class="px-4 py-3 text-right">Actions</th></tr>
                        </thead>
                        <tbody class="divide-y divide-amber-100/50">
                            ${pending.map((a, idx) => `
                                <tr class="hover:bg-amber-50/30 transition-colors">
                                    <td class="px-4 py-3 font-bold text-slate-800">${Hub.esc(a.name)}${PlayerIds.rosterPlace(roster, a) > -1 ? '<span class="om-meta">Already on your roster. Approve to link their account.</span>' : ''}</td>
                                    <td class="px-4 py-3 text-slate-600">${Hub.esc(a.gender || 'Boys')}</td>
                                    <td class="px-4 py-3 text-slate-600">${Hub.esc(a.dob)}</td>
                                    <td class="px-4 py-3 text-slate-600">${Hub.esc(a.email) || '<span class="text-slate-400 italic text-xs">No Email</span>'}</td>
                                    <td class="px-4 py-3 text-right">
                                        <button onclick="approvePlayerRequest(${idx})" class="text-emerald-600 hover:text-emerald-800 font-bold px-2 text-xs">Approve</button>
                                        <button onclick="rejectPlayerRequest(${idx})" class="text-red-500 hover:text-red-700 font-bold px-2 text-xs">Reject</button>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `;
        }

        if (roster.length === 0) {
            rosterHtml += "<p class='text-slate-500 italic'>No athletes in roster yet. Add them above.</p>";
        } else {
            rosterHtml += `
                <div class="overflow-x-auto border border-slate-200 rounded-xl shadow-sm bg-white">
                    <table class="w-full text-sm text-left">
                        <thead class="text-xs font-bold uppercase bg-slate-50 text-slate-500 border-b border-slate-200">
                            <tr><th class="px-4 py-3">Name</th><th class="px-4 py-3">Gender</th><th class="px-4 py-3">DOB</th><th class="px-4 py-3">Player ID</th><th class="px-4 py-3">Email Account</th><th class="px-4 py-3 text-right">Actions</th></tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100">
                            ${roster.map((a, idx) => {
                const isSynced = a.email && registeredEmails.includes(a.email.toLowerCase());
                const syncBadge = isSynced
                    ? '<span class="ml-2 bg-emerald-100 text-emerald-700 border border-emerald-200 text-[9px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider">Synced</span>'
                    : '<span data-unsynced class="ml-2 bg-slate-100 text-slate-500 border border-slate-200 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider">Unsynced</span>';
                return `
                                <tr class="hover:bg-slate-50 transition-colors">
                                    <td class="px-4 py-3 font-bold text-slate-800 flex items-center">
                                        ${Hub.esc(a.name)} ${syncBadge}
                                    </td>
                                    <td class="px-4 py-3 text-slate-600">${Hub.esc(a.gender || 'Boys')}</td>
                                    <td class="px-4 py-3 text-slate-600">${Hub.esc(a.dob)}</td>
                                    <td class="px-4 py-3" data-pid-row="${idx}">${PlayerIds.idCell(a, null)}</td>
                                    <td class="px-4 py-3 text-slate-600">${Hub.esc(a.email) || '<span class="text-slate-400 italic text-xs">No Email</span>'}</td>
                                    <td class="px-4 py-3 text-right">
                                        <button onclick="editRosterPlayer(${idx})" class="text-blue-600 hover:text-blue-800 font-bold px-2 text-xs">Edit</button>
                                        <button onclick="deleteRosterPlayer(${idx})" class="text-red-500 hover:text-red-700 font-bold px-2 text-xs">Delete</button>
                                    </td>
                                </tr>
                            `}).join('')}
                        </tbody>
                    </table>
                </div>
            `;
        }
        let teamCompsHtml = `
            <div class="mt-10 mb-8 border-t border-slate-200 pt-8">
                <h4 class="font-bold text-slate-800 mb-4 text-xl flex items-center gap-2">
                    <span class="w-2 h-6 bg-indigo-500 rounded-full"></span> Team Performance History
                </h4>
        `;

        const teamCompsMap = {};
        competitions.forEach(c => {
            if (!c.allAthletes) return;
            const teamAthletesInComp = c.allAthletes.filter(a => Accounts.teamRelated(a.team, club.name)); // "SAMARTH B" is SAMARTH; "SAMARTH NAGAR" is not

            if (teamAthletesInComp.length > 0) {
                teamCompsMap[c.id] = { comp: c, athletes: teamAthletesInComp };
            }
        });

        const getAppScoresHtml = (scores, compKey) => {
            const getV = (app) => Number(scores?.[compKey]?.[app]?.averageScore ?? scores?.[compKey]?.[app] ?? 0) || 0;
            const p = getV('P') || getV('Pole');
            const r = getV('R') || getV('Rope');
            const h = getV('H') || getV('Hanging');
            const tot = p + r + h;
            if (tot === 0 && !scores?.[compKey]?.P && !scores?.[compKey]?.R && !scores?.[compKey]?.H && !scores?.[compKey]?.Pole && !scores?.[compKey]?.Rope && !scores?.[compKey]?.Hanging) return '';
            return `
                <div class="mt-2 bg-slate-50 p-2 rounded-lg border border-slate-100">
                    <h5 class="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">${compKey.toUpperCase()}</h5>
                    <div class="flex flex-wrap gap-2 font-mono text-xs">
                        <span class="bg-blue-50 text-blue-700 px-2 py-0.5 rounded border border-blue-100">P: ${p.toFixed(3)}</span>
                        <span class="bg-blue-50 text-blue-700 px-2 py-0.5 rounded border border-blue-100">R: ${r.toFixed(3)}</span>
                        <span class="bg-blue-50 text-blue-700 px-2 py-0.5 rounded border border-blue-100">H: ${h.toFixed(3)}</span>
                        <span class="bg-slate-800 text-white font-bold px-2 py-0.5 rounded shadow-sm">Tot: ${tot.toFixed(3)}</span>
                    </div>
                </div>`;
        };

        if (Object.keys(teamCompsMap).length === 0) {
            teamCompsHtml += "<p class='text-slate-500 italic'>No competition history found yet.</p>";
        } else {
            teamCompsHtml += `<div class="space-y-6">`;
            Object.values(teamCompsMap).forEach(data => {
                teamCompsHtml += `
                    <div class="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                        <div class="bg-slate-50 px-5 py-3 border-b border-slate-200">
                            <h5 class="font-bold text-slate-800">${Hub.esc(data.comp.name)}</h5>
                            <p class="text-xs text-slate-500">${formatDate(data.comp.startDate, data.comp.endDate)}</p>
                        </div>
                        <div class="divide-y divide-slate-100">
                            ${data.athletes.map(a => {
                    const c1 = getAppScoresHtml(a.scores, 'comp1');
                    const c2 = getAppScoresHtml(a.scores, 'comp2');
                    const c3 = getAppScoresHtml(a.scores, 'comp3');
                    if (!c1 && !c2 && !c3) return '';
                    return `
                                <div class="p-4 hover:bg-slate-50 transition-colors">
                                    <div class="flex items-center justify-between mb-1">
                                        <strong class="text-sm text-slate-700">${Hub.esc(a.name)}</strong>
                                        <span class="text-[10px] bg-slate-200 text-slate-600 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">${Hub.esc(groupTitle(a.agegroup))}</span>
                                    </div>
                                    <div class="flex flex-col gap-2">
                                        ${c1}${c2}${c3}
                                    </div>
                                </div>`;
                }).join('')}
                        </div>
                    </div>`;
            });
            teamCompsHtml += `</div>`;
        }
        teamCompsHtml += `</div>`;

        const idHelp = roster.length ? '<p class="om-fine mb-3">Every athlete has a player ID, made automatically. Use “Copy for player” to send it to them privately. When they sign up with the same name and date of birth, their past results move to their account.</p>' : '';
        // Saving a new ID redraws this page a moment later: keep what is being typed for the next athlete.
        const typing = document.getElementById('club-setup') ? [] : [...content.querySelectorAll('input[id], select[id]:not([data-club-switch]), textarea[id]')].map(f => [f.id, f.value]);
        const opened = [...content.querySelectorAll('details[open][id]')].map(d => d.id);
        const focused = content.contains(document.activeElement) ? document.activeElement.id : '';
        content.innerHTML = Clubs.headerHtml(club) + '<div id="team-link-requests"></div>' + rosterHtml + idHelp + Clubs.accessHtml(club) + teamStatsHtml(competitions, club) + teamCompsHtml;
        typing.forEach(([id, v]) => { const f = document.getElementById(id); if (f) f.value = v; });
        opened.forEach(id => { const d = document.getElementById(id); if (d) d.open = true; });
        if (editingAthlete) document.getElementById('add-to-roster-btn').textContent = 'Update Player';
        if (focused) document.getElementById(focused)?.focus({ preventScroll: true });
        Clubs.fillIds(content, club.uid, roster);
        Accounts.loadLinkRequests({ teamName: club.name }).then(reqs => {
            const slot = document.getElementById('team-link-requests');
            if (slot) slot.innerHTML = Accounts.renderRequestsHtml(reqs);
        }).catch(e => console.warn('link requests', e.message));

    } else if (userProfile.role === 'player') {
        document.getElementById('user-dash-title').textContent = "My Dashboard";

        let activeBanner = '';
        if (userProfile.team && userProfile.team !== 'No-Team-Selected') {
            if (userProfile.teamStatus === 'approved') {
                activeBanner = `
                    <div class="bg-emerald-50 border border-emerald-200 p-5 rounded-2xl mb-6 flex items-center gap-4 shadow-sm">
                        <div class="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center shrink-0 shadow-inner">
                            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                        </div>
                        <div>
                            <h4 class="text-emerald-800 font-extrabold text-base">Active Player</h4>
                            <p class="text-emerald-600 text-sm font-medium mt-0.5">You are officially synced as an active player for <strong class="text-emerald-800 uppercase tracking-wide bg-emerald-100/50 px-2 py-0.5 rounded">${Hub.esc(userProfile.team)}</strong>.</p>
                        </div>
                    </div>
                `;
            } else if (userProfile.teamStatus === 'pending') {
                activeBanner = `
                    <div class="bg-amber-50 border border-amber-200 p-5 rounded-2xl mb-6 flex items-center gap-4 shadow-sm">
                        <div class="w-12 h-12 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center shrink-0 shadow-inner">
                            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                        </div>
                        <div>
                            <h4 class="text-amber-800 font-extrabold text-base">Pending Approval</h4>
                            <p class="text-amber-600 text-sm font-medium mt-0.5">Your request to join <strong class="text-amber-800 uppercase tracking-wide bg-amber-100/50 px-2 py-0.5 rounded">${Hub.esc(userProfile.team)}</strong> is pending. You will not appear on their active roster until the coach approves it.</p>
                        </div>
                    </div>
                `;
            } else if (userProfile.teamStatus === 'rejected') {
                activeBanner = `
                    <div class="bg-red-50 border border-red-200 p-5 rounded-2xl mb-6 shadow-sm">
                        <h4 class="text-red-800 font-extrabold text-base">Request Rejected</h4>
                        <p class="text-red-600 text-sm mt-0.5">Your request to join <strong>${Hub.esc(userProfile.team)}</strong> was declined by the coach. Please update your profile to select the correct team.</p>
                    </div>
                `;
            } else if (userProfile.teamStatus === 'removed') {
                activeBanner = `
                    <div class="bg-red-50 border border-red-200 p-5 rounded-2xl mb-6 shadow-sm">
                        <h4 class="text-red-800 font-extrabold text-base">Removed from Team</h4>
                        <p class="text-red-600 text-sm mt-0.5">You were removed from the active roster of your previous team. Please update your profile.</p>
                    </div>
                `;
            }
        }

        document.getElementById('user-dash-title').textContent = "My Record";

        // --- Accounts engine: hard links only, medals derived from official results ---
        await PlayerIds.loadMine().catch(e => console.warn('player ids', e.message));
        if (userProfile && !PlayerIds.claimedIds().length) await ownPlayerId(); // signed up before players got their own ID
        if (!userProfile || !currentUser) return; // signed out meanwhile
        const canShare = PlayerIds.claimedIds().some(d => d.omId === userProfile.omId);
        const keys = Accounts.accountKeys(currentUser, userProfile);
        const record = Accounts.playerRecord(competitions, keys);
        const suggestions = Accounts.findSuggestions(competitions, keys);
        const idLine = userProfile.omId ? `<div class="om-idcard"><span class="om-label">OneMallakhamb ID</span><span class="om-idcard__id">${Hub.esc(userProfile.omId)}</span></div>${canShare ? `<p class="om-fine mb-6">${userProfile.teamStatus === 'approved' ? 'Your account is linked to your club. Share this ID only with your coach.' : 'This ID was made for you. Send it only to your coach: when they type it on their club page, you join the club with this account.'}</p>` : ''}` : '';

        paintPlayerStats = () => {
            const slot = document.getElementById('player-stats');
            if (slot) slot.innerHTML = Stats.renderStatsHtml(record, competitions, userProfile);
        };
        let foundHtml = '';
        const paint = (myRequests = []) => {
            // Every new score in any competition redraws this page: keep an ID that is being typed, and the answer to it.
            const field = () => content.querySelector('[data-acc-claim] input'), note = () => content.querySelector('.om-claim__msg');
            const typed = field()?.value || '', said = note()?.textContent || '', focused = !!field() && document.activeElement === field();
            content.innerHTML = activeBanner + idLine + '<div id="player-stats"></div>' + Accounts.renderRecordHtml(record, suggestions, { requests: myRequests });
            if (field()) { field().value = typed; note().textContent = said; if (focused) field().focus({ preventScroll: true }); }
            paintPlayerStats();
            const slot = document.getElementById('om-found-placeholders');
            if (slot) slot.innerHTML = foundHtml;
        };
        paint();
        // Profiles an organiser created for this player before they registered (same name + DOB).
        Accounts.findMyPlaceholders().then(list => {
            foundHtml = Accounts.renderFoundPlaceholdersHtml(list);
            const slot = document.getElementById('om-found-placeholders');
            if (slot) slot.innerHTML = foundHtml;
        }).catch(() => {});

        if (suggestions.length) {
            Accounts.loadLinkRequests({ mine: true }).then(paint).catch(() => {});
        }
        // Quietly convert email/OM-ID matches into permanent uid links, and cache the tally.
        Accounts.hardenLinks(record).catch(() => {});
        Accounts.cacheTally(record).catch(() => {});
    } else {
        area.classList.add('hidden');
    }
}

// --- NEW REGISTRATION LOGIC ---

function validatePlayerAge(birthdateStr, academicYear, groupRule) {
    if (!birthdateStr) return { valid: true };
    const birthDate = new Date(birthdateStr);

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (birthDate > today) {
        return { valid: false, error: "Date of birth cannot be in the future." };
    }

    const cutoffDate = new Date(academicYear, 11, 31);

    let ageOnCutoff = cutoffDate.getFullYear() - birthDate.getFullYear();
    const m = cutoffDate.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && cutoffDate.getDate() < birthDate.getDate())) {
        ageOnCutoff--;
    }

    if (groupRule.prefix === 'OPEN') return { valid: true, age: ageOnCutoff };

    const limit = parseInt(groupRule.limit);
    if (groupRule.prefix === 'U') {
        if (ageOnCutoff < limit) return { valid: true, age: ageOnCutoff };
        return { valid: false, error: `Must be under ${limit}. Age will be ${ageOnCutoff}.` };
    }

    if (groupRule.prefix === 'A') {
        if (ageOnCutoff >= limit) return { valid: true, age: ageOnCutoff };
        return { valid: false, error: `Must be ${limit}+. Age will be ${ageOnCutoff}.` };
    }

    return { valid: false, error: "Invalid rule." };
}

const openInvites = () => Invites.openInvitePanel({ ...(currentCompetitionData || {}), id: currentCompetitionId, competitionSettings });
function renderManageRegistrationModal() {
    try {
        const config = competitionSettings.registrationConfig || {
            enabled: false,
            academicYear: new Date().getFullYear(),
            allowMultipleTeams: true
        };

        regEnableToggle.checked = config.enabled;
        regConfigSection.classList.toggle('hidden', !config.enabled);
        regSaveBtn.classList.toggle('hidden', !config.enabled);

        document.getElementById('reg-public-link').value = `${location.origin}${location.pathname}?register=${currentCompetitionId}`;
        document.getElementById('reg-academic-year').value = config.academicYear;
        document.getElementById('reg-allow-multi-team').checked = config.allowMultipleTeams || false;
        document.getElementById('reg-edit-cutoff-date').value = config.editCutoffDate || '';
        document.getElementById('reg-entry-changes').value = ['always', 'never'].includes(config.entryChanges) ? config.entryChanges : 'cutoff';
        openInvites();

    } catch (e) {
        console.error("Error opening registration modal", e);
    }
}

// --- Federation apparatus rules ---
// Boys U-12 / U-14: Pole + Rope. Boys U-18 / A-18: Pole + Rope + Hanging.
// Girls (U-12, U-14, U-16, A-16): Pole + Rope. Invitational groups stay fully custom.
const isFederationModeSelected = () => ['federation', 'federation-old'].includes(competitionModeSelect?.value);
// The Old Code of Points is played on pole and rope, so hanging starts unticked there.
const federationApparatusFor = (prefix, limit, gender) => ({ ...Scorebook.apparatusRule(prefix, limit, gender), ...(competitionModeSelect?.value === 'federation-old' ? { h: false } : {}) });
/** Which finals columns the category rows show: both in a federation event, Comp 3 alone in an invitational that runs it. */
const setupColumns = () => isFederationModeSelected() ? 'both' : competitionModeSelect?.value === 'invitational' && document.getElementById('inv-comp3').checked ? 'comp3' : '';
const setupGrid = () => ({ both: 'md:grid-cols-12', comp3: 'md:grid-cols-10' }[setupColumns()] || 'md:grid-cols-8');
function applyFederationApparatus(row) {
    if (!isFederationModeSelected()) return;
    const rule = federationApparatusFor(row.querySelector('.setup-prefix').value, row.querySelector('.setup-limit').value, row.querySelector('.setup-gender').value);
    row.querySelector('.setup-p').checked = rule.p;
    row.querySelector('.setup-r').checked = rule.r;
    row.querySelector('.setup-h').checked = rule.h;
}

function addSetupGroupRow(data = { prefix: 'U', limit: 14, gender: 'Boys', custom: '', p: true, r: true, h: false, comp2_qualifiers: 18, comp3_qualifiers: 8 }) {
    if (!setupGroupsContainer) return;

    const columns = setupColumns();
    const gridColsClass = setupGrid();

    const id = Date.now() + Math.random().toString().slice(2, 6);
    const row = document.createElement('div');
    row.className = `grid grid-cols-1 ${gridColsClass} gap-2 bg-slate-50 p-3 rounded-lg border border-slate-200 items-center shadow-sm setup-group-row mt-2`;
    row.dataset.id = id;

    const limitStyle = data.prefix === 'OPEN' ? 'hidden' : '';

    const isComp2Enabled = document.getElementById('comp2') && document.getElementById('comp2').checked;
    const isComp3Enabled = columns === 'comp3' || (document.getElementById('comp3') && document.getElementById('comp3').checked);
    const c2DisabledStr = isComp2Enabled ? '' : 'disabled';
    const c3DisabledStr = isComp3Enabled ? '' : 'disabled';
    const c2ClassStr = isComp2Enabled ? '' : 'bg-slate-100 text-slate-400';
    const c3ClassStr = isComp3Enabled ? '' : 'bg-slate-100 text-slate-400';

    row.innerHTML = `
        <div class="col-span-1">
            <label class="block text-[10px] font-bold text-slate-500 uppercase md:hidden mb-1">Prefix</label>
            <select class="setup-prefix w-full border border-slate-300 rounded p-1.5 text-sm font-semibold text-slate-700 bg-white outline-none">
                <option value="U" ${data.prefix === 'U' ? 'selected' : ''}>Under (U)</option>
                <option value="A" ${data.prefix === 'A' ? 'selected' : ''}>Above (A)</option>
                <option value="OPEN" ${data.prefix === 'OPEN' ? 'selected' : ''}>OPEN</option>
            </select>
        </div>
        <div class="col-span-1">
            <label class="block text-[10px] font-bold text-slate-500 uppercase md:hidden mb-1">Limit</label>
            <input type="number" class="setup-limit w-full border border-slate-300 rounded p-1.5 text-sm font-mono text-center ${limitStyle}" value="${data.limit || ''}" placeholder="Age">
        </div>
        <div class="col-span-1">
            <label class="block text-[10px] font-bold text-slate-500 uppercase md:hidden mb-1">Gender</label>
            <select class="setup-gender w-full border border-slate-300 rounded p-1.5 text-sm font-semibold text-slate-700 bg-white outline-none">
                <option value="Boys" ${data.gender === 'Boys' ? 'selected' : ''}>Boys</option>
                <option value="Girls" ${data.gender === 'Girls' ? 'selected' : ''}>Girls</option>
            </select>
        </div>
        <div class="col-span-1">
            <label class="block text-[10px] font-bold text-slate-500 uppercase md:hidden mb-1">Custom</label>
            <input type="text" class="setup-custom w-full border border-slate-300 rounded p-1.5 text-sm" value="${Hub.esc(data.custom || '')}" placeholder="e.g. Para">
        </div>
        <div class="col-span-3 flex justify-center gap-3">
            <label class="block text-[10px] font-bold text-slate-500 uppercase md:hidden mb-1 w-full text-center">Apparatus</label>
            <label class="flex items-center text-xs text-slate-600 font-bold"><input type="checkbox" class="setup-p w-4 h-4 text-blue-600 rounded mr-1" ${data.p ? 'checked' : ''}> P</label>
            <label class="flex items-center text-xs text-slate-600 font-bold"><input type="checkbox" class="setup-r w-4 h-4 text-blue-600 rounded mr-1" ${data.r ? 'checked' : ''}> R</label>
            <label class="flex items-center text-xs text-slate-600 font-bold"><input type="checkbox" class="setup-h w-4 h-4 text-blue-600 rounded mr-1" ${data.h ? 'checked' : ''}> H</label>
        </div>
        <div class="col-span-2 text-center federation-only-col ${columns === 'both' ? '' : 'hidden'}">
            <label class="block text-[10px] font-bold text-slate-500 uppercase md:hidden mb-1">Competition 2 Qualifiers</label>
            <input type="number" class="setup-comp2-qual w-full border border-slate-300 rounded p-1.5 text-sm font-mono text-center ${c2ClassStr}" value="${data.comp2_qualifiers !== undefined ? data.comp2_qualifiers : 18}" ${c2DisabledStr}>
        </div>
        <div class="col-span-2 text-center federation-only-col comp3-col ${columns ? '' : 'hidden'}">
            <label class="block text-[10px] font-bold text-slate-500 uppercase md:hidden mb-1">Competition 3 Qualifiers</label>
            <input type="number" class="setup-comp3-qual w-full border border-slate-300 rounded p-1.5 text-sm font-mono text-center ${c3ClassStr}" value="${data.comp3_qualifiers !== undefined ? data.comp3_qualifiers : 8}" ${c3DisabledStr}>
        </div>
        <div class="col-span-1 text-right mt-2 md:mt-0">
            <button type="button" class="remove-setup-row-btn text-slate-300 hover:text-red-500 font-bold p-1 transition-colors" title="Remove">&times;</button>
        </div>
    `;

    const prefixSelect = row.querySelector('.setup-prefix');
    const limitInput = row.querySelector('.setup-limit');
    prefixSelect.addEventListener('change', () => {
        if (prefixSelect.value === 'OPEN') {
            limitInput.classList.add('hidden');
        } else {
            limitInput.classList.remove('hidden');
        }
    });

    // In federation mode, changing age/gender re-applies the official apparatus set.
    ['.setup-prefix', '.setup-limit', '.setup-gender'].forEach(sel =>
        row.querySelector(sel).addEventListener('change', () => applyFederationApparatus(row)));

    setupGroupsContainer.appendChild(row);
    return row;
}

if (addSetupGroupBtn) {
    addSetupGroupBtn.addEventListener('click', () => {
        applyFederationApparatus(addSetupGroupRow());
    });
}

regEnableToggle.addEventListener('change', async () => {
    const isEnabled = regEnableToggle.checked;
    regConfigSection.classList.toggle('hidden', !isEnabled);
    regSaveBtn.classList.toggle('hidden', !isEnabled);
    // Turning it off closes registration at once: there is nothing left to fill in, so no Save button to press.
    if (!isEnabled && competitionSettings?.registrationConfig?.enabled) {
        regEnableToggle.disabled = true;
        const closed = await saveRegistrationConfig({ ...competitionSettings.registrationConfig, enabled: false });
        regEnableToggle.disabled = false;
        if (closed) window.omToast?.('Registration is closed. Clubs can no longer send entries.', 'ok');
        else renderManageRegistrationModal();
    }
});

async function saveRegistrationConfig(config) {
    const settings = { ...competitionSettings, registrationConfig: config };
    const ok = await saveStateToFirestore({ competitionSettings: settings });
    if (ok) competitionSettings = settings;
    return !!ok;
}

regSaveBtn.addEventListener('click', async () => {
    const btnText = regSaveBtn.textContent;
    regSaveBtn.disabled = true; regSaveBtn.textContent = 'Saving...';
    const ok = await saveRegistrationConfig({
        enabled: regEnableToggle.checked,
        academicYear: parseInt(document.getElementById('reg-academic-year').value) || new Date().getFullYear(),
        allowMultipleTeams: document.getElementById('reg-allow-multi-team').checked,
        editCutoffDate: document.getElementById('reg-edit-cutoff-date').value || '',
        entryChanges: document.getElementById('reg-entry-changes').value,
        groups: competitionSettings?.groups || []
    });
    regSaveBtn.disabled = false; regSaveBtn.textContent = btnText;
    if (!ok) return; // saveStateToFirestore has said why
    openInvites();
    const status = document.getElementById('reg-save-status');
    status.classList.remove('hidden');
    setTimeout(() => status.classList.add('hidden'), 3000);
});

window.checkRegistrationAccess = async function(compId) {
    switchPage('registration');
    document.getElementById('reg-form-loading').classList.remove('hidden');
    document.getElementById('reg-auth-required').classList.add('hidden');
    document.getElementById('reg-form-error').classList.add('hidden');
    document.getElementById('reg-form-container').classList.add('hidden');
    // Nothing from the entry opened before, for this or another competition, stays on the form.
    document.getElementById('reg-form-success').classList.add('hidden');
    document.getElementById('reg-submit-error').classList.add('hidden');
    document.getElementById('reg-consent-ok').checked = false;
    const submitBtn = document.getElementById('reg-submit-btn');
    submitBtn.disabled = false;
    submitBtn.textContent = 'Submit entry';
    submitBtn.classList.remove('opacity-50', 'cursor-not-allowed');

    if (!currentUser) {
        document.getElementById('reg-form-loading').classList.add('hidden');
        document.getElementById('reg-auth-required').classList.remove('hidden');
        return;
    }

    if (!userProfile) {
        switchPage('profile');
        return;
    }

    const allowedRoles = ['team', 'coach', 'district_admin', 'state_admin', 'national_admin', 'admin'];
    if (!allowedRoles.includes(userProfile.role)) {
        showRegError("Only Teams, Coaches, or Admins can submit registrations.");
        return;
    }

    entryCompId = compId; entrySentFor = '';
    await Clubs.ready();
    if (!currentUser || !userProfile) return; // signed out meanwhile
    if (['team', 'coach'].includes(userProfile.role) && !Clubs.current()) {
        entryNeedsClub = compId; // the entry opens by itself once there is a club
        document.getElementById('main-header').style.display = '';
        switchPage('profile');
        await loadProfileForEditing();
        window.omToast?.('Create your club first, or ask to join one. Your entry opens after that.', 'ok');
        return;
    }
    entryNeedsClub = null;

    await loadPublicRegistration(compId);
}

document.getElementById('reg-force-login-btn').addEventListener('click', async () => {
    try {
        await signInWithPopup(auth, googleProvider());
    } catch (e) { console.error(e); alert(signInMessage(e)); }
});

/** Google sign-in that always asks which account to use, for shared phones and laptops. */
function googleProvider() {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    return provider;
}

/** Firebase's sign-in errors in plain words. */
function signInMessage(e) {
    return {
        'auth/popup-blocked': 'Your browser blocked the sign-in window. Allow pop-ups for this site and try again.',
        'auth/popup-closed-by-user': 'The sign-in window closed before you finished. Please try again.',
        'auth/cancelled-popup-request': 'The sign-in window closed before you finished. Please try again.',
        'auth/network-request-failed': 'Sign-in could not connect. Check your internet and try again.',
        'auth/operation-not-allowed': 'This way of signing in is not available. Please use Google.',
        'auth/account-exists-with-different-credential': 'This email is already used with the other sign-in button. Please use that one.'
    }[e?.code] || 'Sign-in did not work. Please try again.';
}

async function loadPublicRegistration(compId) {
    try {
        const docRef = doc(db, `/artifacts/${__app_id}/public/data/competitions`, compId);
        const docSnap = await getDoc(docRef);

        if (!docSnap.exists()) {
            showRegError("Competition not found.");
            return;
        }

        const comp = tidyComp(docSnap.data());

        competitionSettings = comp.competitionSettings || {};
        const config = competitionSettings.registrationConfig;

        if (!config || !config.enabled || comp.isArchived) {
            showRegError("Registration Unavailable: The organizer has not opened registration for this event yet.");
            return;
        }

        document.getElementById('reg-form-loading').classList.add('hidden');
        document.getElementById('reg-form-container').classList.remove('hidden');

        document.getElementById('reg-comp-title').textContent = comp.name;
        document.getElementById('reg-comp-meta').textContent = `Academic Year: ${config.academicYear} • Live Registration`;

        const clubInput = document.getElementById('reg-club-name');
        clubInput.value = clubOrMe().name || '';
        document.getElementById('reg-club-switch').innerHTML = Clubs.switcherHtml('reg-club-pick');
        if (['district_admin', 'state_admin', 'national_admin', 'admin'].includes(userProfile.role)) {
            clubInput.readOnly = false;
            clubInput.classList.remove('cursor-not-allowed', 'bg-slate-50', 'dark:bg-slate-900');
            clubInput.classList.add('bg-white', 'dark:bg-slate-800');
            if (userProfile.role === 'district_admin') clubInput.value = `${userProfile.district || 'District'} Team`;
            if (userProfile.role === 'state_admin') clubInput.value = `${userProfile.state || 'State'} Team`;
            if (userProfile.role === 'national_admin') clubInput.value = `National Team`;
            clubInput.value = clubCaps(clubInput.value);
        } else {
            clubInput.readOnly = true;
            clubInput.classList.add('cursor-not-allowed', 'bg-slate-50', 'dark:bg-slate-900');
            clubInput.classList.remove('bg-white', 'dark:bg-slate-800');
        }

        let activeGroups = competitionSettings.groups || config.groups || [];

        if (activeGroups.length === 0 && comp.competitionState) {
            const groupKeys = Object.keys(comp.competitionState).filter(k => !k.startsWith('Best Player'));
            groupKeys.forEach(k => {
                const parts = k.split(' / ');
                if (parts.length >= 2) {
                    const agePart = parts[0];
                    const gender = parts[1];
                    const app = parts[2] ? parts[2].toLowerCase() : null;
                    let prefix = 'OPEN', limit = null, custom = '';
                    if (agePart !== 'OPEN') {
                        const match = agePart.match(/^([UA])-(\d+)(?:\s+(.*))?$/);
                        if (match) {
                            prefix = match[1];
                            limit = parseInt(match[2]);
                            if (match[3]) custom = match[3];
                        }
                    }
                    activeGroups.push({
                        prefix, limit, gender, custom,
                        p: app === 'pole' || !app,
                        r: app === 'rope' || !app,
                        h: app === 'hanging' || !app
                    });
                }
            });
            const uniqueGroups = [];
            activeGroups.forEach(ag => {
                const existing = uniqueGroups.find(u => u.prefix === ag.prefix && u.limit === ag.limit && u.gender === ag.gender && u.custom === ag.custom);
                if (existing) {
                    if (ag.p) existing.p = true;
                    if (ag.r) existing.r = true;
                    if (ag.h) existing.h = true;
                } else {
                    uniqueGroups.push(ag);
                }
            });
            activeGroups = uniqueGroups;
        }

        if (activeGroups && activeGroups.length > 0) {
            buildPublicFormGroups({ ...config, groups: activeGroups }, comp.competitionSettings.teamSize || 6);

            try {
                // Readable: this account's own entries, and those any coach sent for the club.
                const club = Clubs.current(), regs = collection(db, `/artifacts/${__app_id}/public/data/registrations`), here = where("competitionId", "==", compId);
                const sent = await Promise.all([where("submittedBy", "==", currentUser.uid), ...(club ? [where("clubUid", "==", club.uid)] : [])].map(w => getDocs(query(regs, here, w))));
                const me = clubOrMe(), myClubs = new Set([me.name || '', me.typedName || me.name || ''].map(clubCaps)), official = !club; // an association enters under a name it types
                const regDocs = [...new Map(sent.flatMap(s => s.docs).map(d => [d.id, d])).values()].filter(d => official ? !d.data().clubUid : myClubs.has(clubCaps(d.data().clubName)));

                if (regDocs.length) {
                    let latestReg = null;
                    let latestTime = 0;
                    regDocs.forEach(d => {
                        const t = d.data().submittedAt?.toMillis?.() || 0;
                        if (t >= latestTime) { latestTime = t; latestReg = cleanDeep(d.data()); }
                    });

                    if (latestReg && Array.isArray(latestReg.athletes)) {
                        if (official) clubInput.value = clubCaps(latestReg.clubName);
                        populateRegistrationForm(latestReg.athletes.map(a => ({ ...a, name: personName(a.name), team: clubCaps(a.team) })), activeGroups, comp.competitionSettings.teamSize || 6, clubInput.value);
                    }

                    entrySentFor = compId;
                    if (!Accounts.entryChangesOpen(config)) lockSentEntry();
                }
            } catch (e) {
                console.warn("Failed to load existing registration:", e);
            }
        } else {
            showRegError("No age groups defined for this competition. Please contact the organizer.");
            return;
        }

        document.getElementById('reg-submit-btn').onclick = () => submitRegistration(compId, config, activeGroups);

    } catch (e) {
        console.error("Load Error:", e);
        showRegError(`Failed to load registration. Check your connection. Error: ${e.message}`);
    }
}

let entrySentFor = ''; // the competition on the form, when this club has already sent an entry for it
/** The entry stays readable, but the organiser takes no more changes to it. */
function lockSentEntry() {
    document.querySelectorAll('.reg-public-group input, .reg-public-group select, .reg-public-group button').forEach(el => el.disabled = true);
    const err = document.getElementById('reg-submit-error'), btn = document.getElementById('reg-submit-btn');
    err.textContent = 'This is the entry you sent. The organiser takes no more changes to entries. To correct something, contact the organiser.';
    err.classList.remove('hidden');
    document.getElementById('reg-comp-meta').textContent = 'Entry sent • Closed for changes';
    btn.textContent = 'Submit entry';
    btn.disabled = true;
    btn.classList.add('opacity-50', 'cursor-not-allowed');
}

function showRegError(msg) {
    document.getElementById('reg-form-loading').classList.add('hidden');
    document.getElementById('reg-form-error').classList.remove('hidden');
    document.getElementById('reg-form-error-msg').textContent = msg;
}

const histGroupOf = (comp, a) => `${a.agegroup} / ${a.gender || ''}` + (comp.competitionSettings?.type === 'invitational' && a.apparatus ? ` / ${a.apparatus}` : '');
/** Places for the history screens, with the same ties, tie-breaks and finalists as the results page (accounts.js). */
function computeCompetitionRanks(comp) {
    const athletes = {}, teams = {}, of = (id) => (athletes[id] ||= {});
    const total = (a, stage) => totalOf(a, stage, comp.competitionSettings || {}), groups = {};
    (comp.allAthletes || []).forEach(a => (groups[histGroupOf(comp, a)] ||= []).push(a));
    Object.entries(groups).forEach(([gk, list]) => {
        const s = comp.competitionSettings || {}, st = comp.competitionState?.[gk] || {}, tie = (a) => Accounts.phaseTieBreak(a, 'comp1', s);
        // Once Comp 2 is declared, the admin's edited ranks belong to it.
        Accounts.rankRows(list, a => total(a, 'comp1'), tie, s.type !== 'invitational' && s.runComp2 && st.comp2_declared ? null : st.manualRanks).forEach(r => { of(r.a.id).comp1Rank = r.rank; });
        teams[gk] = {};
        Accounts.teamStandings(list, s).forEach(r => { teams[gk][r.a.team] = { rank: r.rank, score: r.score }; });
    });
    Accounts.competitionResults(comp).forEach((list, id) => list.forEach(r => {
        const app = /^(Pole|Rope|Hanging) Final$/.exec(r.event);
        if (app) (of(id).comp3Ranks ||= {})[app[1].charAt(0)] = r.rank;
        else if (r.event === 'All-Round' || r.event === 'Best Player') of(id).comp2Rank = r.rank;
    }));
    return { athletes, teams };
}

function renderHistoryCompetition(comp, athletesToDisplay, ranks) {
    if (athletesToDisplay.length === 0) return '';
    
    let cHtml = `<details class="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden mb-6 group">
        <summary class="bg-indigo-50 px-6 py-4 border-b border-indigo-100 flex justify-between items-center cursor-pointer list-none">
            <div>
                <h4 class="font-bold text-indigo-900 text-lg">${Hub.esc(comp.name)}</h4>
                <p class="text-indigo-700 text-sm">${Hub.esc([formatDate(comp.startDate || comp.date, comp.endDate), comp.level, comp.competitionSettings?.type || 'federation'].filter(Boolean).join(' • '))}</p>
            </div>
            <div class="flex items-center gap-4">
                <div class="text-indigo-600 transition-transform group-open:rotate-180">
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
                </div>
            </div>
        </summary>
        <div class="p-4 bg-white overflow-x-auto">
            <div class="flex justify-end mb-4">
                <button onclick="document.getElementById('lobby-dashboard-modal').classList.add('hidden'); document.dispatchEvent(new CustomEvent('comp-card-click', {detail: ${js(comp.id)}}));" class="bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold px-5 py-2.5 rounded-lg shadow-sm transition-colors flex items-center gap-2">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"></path></svg>
                    View the Entire Competition Leaderboard
                </button>
            </div>`;

    // Group athletesToDisplay by agegroup+gender
    const groups = {};
    athletesToDisplay.forEach(a => {
        const gk = histGroupOf(comp, a);
        if (!groups[gk]) groups[gk] = [];
        groups[gk].push(a);
    });

    Object.keys(groups).sort().forEach(gk => {
        const groupAthletes = groups[gk];
        const names = [...new Set(groupAthletes.map(a => a.team))].filter(t => ranks.teams[gk]?.[t]);
        const teamRankHtml = names.map(t => `<span class="ml-3 px-2 py-1 bg-yellow-100 border border-yellow-200 text-yellow-800 rounded-lg text-xs font-bold shadow-sm">${names.length > 1 ? `${Hub.esc(t)}: ` : 'Team Rank: '}#${ranks.teams[gk][t].rank} (Score: ${ranks.teams[gk][t].score.toFixed(3)})</span>`).join('');

        cHtml += `
            <div class="mb-6 last:mb-0">
                <h5 class="font-bold text-slate-800 text-md mb-3 bg-slate-50 border border-slate-200 p-3 rounded-lg shadow-sm flex flex-wrap items-center gap-y-2">${Hub.esc(groupTitle(gk))} ${teamRankHtml}</h5>
                <div class="border border-slate-200 rounded-lg overflow-hidden">
                    <table class="w-full text-left border-collapse text-sm min-w-[700px]">
                        <thead>
                            <tr class="bg-slate-50 text-slate-700 border-b border-slate-200">
                                <th class="p-3 font-semibold">Player</th>
                                <th class="p-3 font-semibold text-center border-l border-slate-200 bg-blue-50/50">Comp 1</th>
                                <th class="p-3 font-semibold text-center border-l border-slate-200 bg-purple-50/50">Comp 2</th>
                                <th class="p-3 font-semibold text-center border-l border-slate-200 bg-emerald-50/50">Comp 3 (Apparatus)</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100">`;

        groupAthletes.forEach(a => {
            const r = ranks.athletes[a.id] || {};

            const getHtmlForTotal = (cKey) => {
                const getV = (k, l) => Number(a.scores?.[cKey]?.[k]?.averageScore ?? a.scores?.[cKey]?.[k] ?? a.scores?.[cKey]?.[l]?.averageScore ?? a.scores?.[cKey]?.[l] ?? 0) || 0;
                const p = getV('P', 'Pole');
                const rp = getV('R', 'Rope');
                const h = getV('H', 'Hanging');
                const total = p + rp + h;
                const rank = cKey === 'comp1' ? r.comp1Rank : r.comp2Rank;
                if (total === 0) return '<span class="text-slate-300">-</span>';
                return `
                    <div class="flex flex-col gap-1 text-xs">
                        <div class="font-bold text-slate-800 text-sm">Total: ${total.toFixed(3)}</div>
                        <div class="text-slate-500 font-medium border-b border-slate-100 pb-1 mb-1">Rank: ${rank ? '#' + rank : '-'}</div>
                        <div class="text-slate-400 grid grid-cols-3 gap-1 text-[10px]">
                            <div>P: ${p ? p.toFixed(2) : '-'}</div>
                            <div>R: ${rp ? rp.toFixed(2) : '-'}</div>
                            <div>H: ${h ? h.toFixed(2) : '-'}</div>
                        </div>
                    </div>
                `;
            };

            const getHtmlForApparatus = () => {
                const p = Number(a.scores?.comp3?.P?.averageScore ?? a.scores?.comp3?.P ?? a.scores?.comp3?.Pole?.averageScore ?? a.scores?.comp3?.Pole ?? 0) || 0;
                const rp = Number(a.scores?.comp3?.R?.averageScore ?? a.scores?.comp3?.R ?? a.scores?.comp3?.Rope?.averageScore ?? a.scores?.comp3?.Rope ?? 0) || 0;
                const h = Number(a.scores?.comp3?.H?.averageScore ?? a.scores?.comp3?.H ?? a.scores?.comp3?.Hanging?.averageScore ?? a.scores?.comp3?.Hanging ?? 0) || 0;
                if (p === 0 && rp === 0 && h === 0) return '<span class="text-slate-300">-</span>';
                return `
                    <div class="flex flex-col gap-1 text-xs">
                        ${p > 0 ? `<div class="flex justify-between items-center bg-slate-50 px-2 py-1 rounded border border-slate-100"><span class="text-slate-500 font-bold uppercase text-[10px]">Pole</span> <span class="font-bold text-slate-700">${p.toFixed(3)}</span> ${r.comp3Ranks?.P ? `<span class="bg-orange-100 text-orange-700 text-[10px] px-1.5 rounded-md ml-1">#${r.comp3Ranks.P}</span>` : ''}</div>` : ''}
                        ${rp > 0 ? `<div class="flex justify-between items-center bg-slate-50 px-2 py-1 rounded border border-slate-100"><span class="text-slate-500 font-bold uppercase text-[10px]">Rope</span> <span class="font-bold text-slate-700">${rp.toFixed(3)}</span> ${r.comp3Ranks?.R ? `<span class="bg-orange-100 text-orange-700 text-[10px] px-1.5 rounded-md ml-1">#${r.comp3Ranks.R}</span>` : ''}</div>` : ''}
                        ${h > 0 ? `<div class="flex justify-between items-center bg-slate-50 px-2 py-1 rounded border border-slate-100"><span class="text-slate-500 font-bold uppercase text-[10px]">Hanging</span> <span class="font-bold text-slate-700">${h.toFixed(3)}</span> ${r.comp3Ranks?.H ? `<span class="bg-orange-100 text-orange-700 text-[10px] px-1.5 rounded-md ml-1">#${r.comp3Ranks.H}</span>` : ''}</div>` : ''}
                    </div>`;
            };

            cHtml += `<tr class="hover:bg-slate-50/80 transition-colors">
                <td class="p-3 text-slate-800 font-medium">${Hub.esc(a.name)}</td>
                <td class="p-3 text-center border-l border-slate-100 align-middle">${getHtmlForTotal('comp1')}</td>
                <td class="p-3 text-center border-l border-slate-100 align-middle">${getHtmlForTotal('comp2')}</td>
                <td class="p-3 text-center border-l border-slate-100 align-middle w-48">${getHtmlForApparatus()}</td>
            </tr>`;
        });
        
        cHtml += `</tbody></table></div></div>`;
    });

    cHtml += `</div></details>`;
    return cHtml;
}

// The roster form is on the profile page, which is drawn first.
window.editFromDashboard = async (idx) => {
    document.getElementById('lobby-dashboard-modal').classList.add('hidden');
    switchPage('profile');
    await loadProfileForEditing();
    if (document.getElementById('new-roster-fname')) window.editRosterPlayer(idx);
};
window.showPastScores = (name) => {
    const modal = document.getElementById('lobby-dashboard-modal');
    modal.dataset.viewMode = 'player-scores'; modal.dataset.targetPlayer = name;
    document.getElementById('lobby-dashboard-title').textContent = `Past Scores: ${name}`;
    window.renderLobbyDashboard();
};

window.renderLobbyDashboard = function() {
    const modal = document.getElementById('lobby-dashboard-modal');
    const viewMode = modal.dataset.viewMode;
    const content = document.getElementById('lobby-dashboard-content');
    content.innerHTML = '';
    
    const startDate = document.getElementById('filter-dash-start')?.value;
    const endDate = document.getElementById('filter-dash-end')?.value;
    const level = document.getElementById('filter-dash-level').value;
    const type = document.getElementById('filter-dash-type').value;
    
    if (viewMode === 'team-roster') {
        const roster = clubOrMe()?.roster || [];
        if (roster.length === 0) {
            content.innerHTML = `<p class="text-center text-slate-500 py-10">No athletes in roster.</p>`;
            return;
        }
        let html = `<div class="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            <table class="w-full text-left border-collapse">
                <thead><tr class="bg-slate-50 text-slate-600 border-b border-slate-200"><th class="p-4 font-semibold text-sm">Name</th><th class="p-4 font-semibold text-sm">DOB</th><th class="p-4 font-semibold text-sm">Gender</th><th class="p-4 font-semibold text-sm">Email</th><th class="p-4 font-semibold text-sm text-right">Actions</th></tr></thead>
                <tbody>`;
        roster.forEach((r, idx) => {
            html += `<tr class="border-b border-slate-100 last:border-0 hover:bg-slate-50 transition-colors">
                <td class="p-4 text-slate-800 font-medium">${Hub.esc(r.name)}</td>
                <td class="p-4 text-slate-600 text-sm">${Hub.esc(r.dob)}</td>
                <td class="p-4 text-slate-600 text-sm">${Hub.esc(r.gender || '-')}</td>
                <td class="p-4 text-slate-600 text-sm">${Hub.esc(r.email) || '<span class="text-slate-400 italic">No Email</span>'}</td>
                <td class="p-4 text-right">
                    <button onclick="editFromDashboard(${idx})" class="text-indigo-600 hover:text-indigo-800 font-bold px-2 text-xs">Edit Details</button>
                    <button onclick="showPastScores(${js(r.name)})" class="text-purple-600 hover:text-purple-800 font-bold px-2 text-xs">Past Points</button>
                </td>
            </tr>`;
        });
        html += `</tbody></table></div>`;
        content.innerHTML = html;
        return;
    }
    
    let matchedComps = (competitions || []).filter(c => !c.isArchived);
    const dateOf = (c) => Hub.startOf(c);
    
    if (startDate) {
        matchedComps = matchedComps.filter(c => {
            return dateOf(c) >= startDate;
        });
    }
    if (endDate) {
        matchedComps = matchedComps.filter(c => {
            return dateOf(c) <= endDate;
        });
    }
    if (level) {
        matchedComps = matchedComps.filter(c => (c.level || '').toLowerCase() === level.toLowerCase());
    }
    if (type) {
        matchedComps = matchedComps.filter(c => (c.competitionSettings?.type || 'federation') === type);
    }
    
    if (matchedComps.length === 0) {
        content.innerHTML = `<p class="text-center text-slate-500 py-10">No competitions found matching filters.</p>`;
        return;
    }
    
    if (viewMode === 'team-history') {
        let hasData = false;
        matchedComps.forEach(comp => {
            const teamAthletes = (comp.allAthletes || []).filter(a => Accounts.teamRelated(a.team, clubOrMe()?.name));
            if (teamAthletes.length > 0) {
                hasData = true;
                const ranks = computeCompetitionRanks(comp);
                content.innerHTML += renderHistoryCompetition(comp, teamAthletes, ranks);
            }
        });
        if (!hasData) content.innerHTML = `<p class="text-center text-slate-500 py-10">No history found for your team in the selected competitions.</p>`;
    } else if (viewMode === 'upcoming-competitions') {
        let hasData = false;
        const today = Hub.todayStr();
        const upcomingComps = matchedComps.filter(c => Hub.endOf(c) >= today);
        
        upcomingComps.forEach(comp => {
            const teamAthletes = (comp.allAthletes || []).filter(a => Accounts.teamRelated(a.team, clubOrMe()?.name));
            if (teamAthletes.length > 0) {
                hasData = true;
                let cHtml = `<div class="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden mb-6">
                    <div class="bg-blue-50 px-6 py-4 border-b border-blue-100 flex justify-between items-center">
                        <div>
                            <h4 class="font-bold text-blue-900 text-lg">${Hub.esc(comp.name)}</h4>
                            <p class="text-blue-700 text-sm">${formatDate(comp.startDate || comp.date, comp.endDate)} • ${teamAthletes.length} Entries</p>
                        </div>
                        <button onclick="document.getElementById('lobby-dashboard-modal').classList.add('hidden'); checkRegistrationAccess(${js(comp.id)});" class="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2 rounded-lg shadow-sm transition-colors">Edit Entry</button>
                    </div>
                    <div class="p-4 bg-white">
                        <table class="w-full text-left border-collapse text-sm">
                            <thead><tr class="bg-slate-50 text-slate-600 border-b border-slate-200">
                                <th class="p-3 font-semibold">Player Name</th>
                                <th class="p-3 font-semibold">Group</th>
                            </tr></thead>
                            <tbody>`;
                teamAthletes.forEach(a => {
                    cHtml += `<tr class="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                        <td class="p-3 text-slate-800 font-medium">${Hub.esc(a.name)}</td>
                        <td class="p-3 text-slate-600">${Hub.esc(`${groupTitle(a.agegroup)} ${a.gender || ''}`)}</td>
                    </tr>`;
                });
                cHtml += `</tbody></table></div></div>`;
                content.innerHTML += cHtml;
            }
        });
        if (!hasData) content.innerHTML = `<p class="text-center text-slate-500 py-10">No upcoming competition entries found for your team.</p>`;
    } else if (viewMode === 'player-scores') {
        let hasData = false;
        const targetPlayer = modal.dataset.targetPlayer;
        
        matchedComps.forEach(comp => {
            const playerAthletes = (comp.allAthletes || []).filter(a => {
                if (targetPlayer) {
                    return (a.name || '').toLowerCase() === targetPlayer.toLowerCase() && Accounts.teamRelated(a.team, clubOrMe()?.name);
                } else {
                    return !!Accounts.linkReason(a, Accounts.accountKeys(currentUser, userProfile)); // the same links as "My Record", never a name alone
                }
            });
            if (playerAthletes.length > 0) {
                hasData = true;
                const ranks = computeCompetitionRanks(comp);
                content.innerHTML += renderHistoryCompetition(comp, playerAthletes, ranks);
            }
        });
        if (!hasData) content.innerHTML = `<p class="text-center text-slate-500 py-10">No scores found for you in the selected competitions.</p>`;
    }
};

function getTeamLetter(index) {
    if (index === 0) return 'Main Team';
    return `Team ${String.fromCharCode(64 + index)}`;
}

window.addTeamBlock = function (btn, teamSize, configIndex) {
    const groupContainer = btn.closest('.reg-public-group');
    const blockContainer = groupContainer.querySelector('.team-blocks-container');
    const count = blockContainer.children.length;

    const letterLabel = count === 0 ? 'Main Team (A)' : `Team ${String.fromCharCode(65 + count)}`;

    const config = competitionSettings.registrationConfig;
    const activeGroups = competitionSettings.groups || config.groups || [];
    const groupRule = activeGroups[configIndex];

    let rosterCount = 0;
    let eligibleRosterOptions = '';

    const clubRoster = clubOrMe()?.roster || [], hasRoster = clubRoster.length > 0;

    if (hasRoster) {
        eligibleRosterOptions += '<option value="" disabled selected>Select from Roster...</option>';
        clubRoster.forEach(player => {
            const valRes = validatePlayerAge(player.dob, config.academicYear, groupRule);
            const isGenderMatch = !groupRule.gender || player.gender === groupRule.gender || !player.gender;

            if (valRes.valid && isGenderMatch) {
                eligibleRosterOptions += `<option value="${Hub.esc(`${player.name}|${player.dob}`)}">${Hub.esc(player.name)} (Age: ${valRes.age})</option>`;
                rosterCount++;
            } else {
                eligibleRosterOptions += `<option value="${Hub.esc(`${player.name}|${player.dob}`)}" disabled>${Hub.esc(player.name)} (Age: ${valRes.age || '?'}) - Not Eligible</option>`;
            }
        });
        eligibleRosterOptions += '<option value="custom">+ Add New Player (Manual Entry)</option>';
    } else {
        eligibleRosterOptions += '<option value="" disabled>No players in roster</option>';
        eligibleRosterOptions += '<option value="custom" selected>+ Add New Player (Manual Entry)</option>';
    }

    const todayStr = Hub.todayStr();

    let html = `
        <div class="team-block border border-blue-100 bg-blue-50/20 rounded-xl p-4 mt-6" data-team-suffix="${count === 0 ? '' : ` ${String.fromCharCode(65 + count)}`}">
            <h5 class="font-bold text-blue-800 text-sm mb-4 border-b border-blue-100 pb-2">${letterLabel}</h5>
            <div class="space-y-4">
    `;

    for (let i = 0; i < teamSize; i++) {
        html += `
            <div class="flex flex-col sm:flex-row gap-4 items-start sm:items-center p-3 bg-white border border-slate-200 rounded-lg shadow-sm transition-colors ath-row-container">
                <div class="w-8 text-center text-slate-400 font-bold">${i + 1}</div>
                
                <div class="flex-grow w-full">
                    <select class="reg-ath-select w-full border border-slate-300 rounded p-2 text-sm focus:border-blue-500 outline-none font-bold text-slate-700 bg-slate-50 ${hasRoster ? '' : 'hidden'}">
                        ${eligibleRosterOptions}
                    </select>
                    <div class="reg-ath-name-group flex gap-2 ${hasRoster ? 'hidden mt-2' : ''}">
                        <input type="text" class="reg-ath-fname w-1/2 border border-slate-300 rounded p-2 text-sm focus:border-blue-500 outline-none" placeholder="First Name">
                        <input type="text" class="reg-ath-lname w-1/2 border border-slate-300 rounded p-2 text-sm focus:border-blue-500 outline-none" placeholder="Last Name">
                    </div>
                </div>
                
                <div class="w-full sm:w-48 shrink-0">
                    <input type="date" class="reg-ath-dob ${hasRoster ? 'hidden' : ''} w-full border border-slate-300 rounded p-2 text-sm focus:border-blue-500 outline-none text-slate-600" title="Birthdate" max="${todayStr}">
                    <div class="reg-ath-dob-display text-sm font-mono text-slate-500 mt-2 sm:mt-0 p-2 border border-transparent ${hasRoster ? 'hidden' : ''}">DOB Auto-filled</div>
                </div>
                
                <div class="w-full sm:w-auto mt-1 sm:mt-0 reg-ath-error text-[10px] font-bold text-red-500 h-4 min-w-[80px]"></div>
            </div>
        `;
    }

    html += `</div></div>`;
    blockContainer.insertAdjacentHTML('beforeend', html);

    const newBlock = blockContainer.lastElementChild;

    const updateDropdowns = () => {
        const allSelects = document.querySelectorAll('#reg-groups-wrapper .reg-ath-select');
        const selectedVals = Array.from(allSelects).map(s => s.value).filter(v => v !== 'custom' && v !== '');
        
        allSelects.forEach(select => {
            Array.from(select.options).forEach(opt => {
                if (opt.value === 'custom' || opt.value === '') return;
                // If this option is selected elsewhere, disable it. Otherwise, follow normal logic.
                if (selectedVals.includes(opt.value) && select.value !== opt.value) {
                    opt.disabled = true;
                } else if (opt.dataset.origDisabled !== 'true') {
                    opt.disabled = false;
                }
            });
        });
    };

    newBlock.querySelectorAll('.reg-ath-select').forEach(select => {
        // Store original disabled state for not eligible options
        Array.from(select.options).forEach(opt => {
            if (opt.disabled) opt.dataset.origDisabled = 'true';
        });

        select.addEventListener('change', (e) => {
            updateDropdowns();
            const row = e.target.closest('.ath-row-container');
            const nameGroup = row.querySelector('.reg-ath-name-group');
            const fnameInput = row.querySelector('.reg-ath-fname');
            const lnameInput = row.querySelector('.reg-ath-lname');
            const dobInput = row.querySelector('.reg-ath-dob');
            const dobDisplay = row.querySelector('.reg-ath-dob-display');
            const errorDiv = row.querySelector('.reg-ath-error');
            errorDiv.textContent = '';

            if (e.target.value === 'custom') {
                nameGroup.classList.remove('hidden');
                dobInput.classList.remove('hidden');
                dobDisplay.classList.add('hidden');
                fnameInput.value = '';
                lnameInput.value = '';
                dobInput.value = '';
            } else {
                nameGroup.classList.add('hidden');
                dobInput.classList.add('hidden');
                dobDisplay.classList.remove('hidden');

                const [rName, rDob] = e.target.value.split('|');
                const nameParts = rName.split(' ');
                fnameInput.value = nameParts[0] || '';
                lnameInput.value = nameParts.slice(1).join(' ') || '';
                dobInput.value = rDob;
                dobDisplay.textContent = rDob;

                const valRes = validatePlayerAge(rDob, config.academicYear, groupRule);
                if (!valRes.valid) {
                    errorDiv.textContent = valRes.error;
                    errorDiv.classList.replace('text-green-600', 'text-red-500');
                } else {
                    errorDiv.textContent = 'Age: ' + valRes.age;
                    errorDiv.classList.replace('text-red-500', 'text-green-600');
                }
            }
        });
    });

    if (newBlock.querySelectorAll('.reg-ath-select').length > 0) {
        updateDropdowns();
    }

    newBlock.querySelectorAll('.reg-ath-dob').forEach(input => {
        input.addEventListener('change', (e) => {
            const row = e.target.closest('.ath-row-container');
            const errorDiv = row.querySelector('.reg-ath-error');
            const valRes = validatePlayerAge(e.target.value, config.academicYear, groupRule);
            if (!valRes.valid && e.target.value) {
                errorDiv.textContent = valRes.error;
                e.target.classList.add('border-red-500', 'bg-red-50');
            } else if (e.target.value) {
                errorDiv.textContent = valRes.age !== undefined ? `Age: ${valRes.age}` : '';
                errorDiv.classList.replace('text-red-500', 'text-green-600');
                e.target.classList.remove('border-red-500', 'bg-red-50');
            }
        });
    });
};

function buildPublicFormGroups(config, teamSize) {
    const wrapper = document.getElementById('reg-groups-wrapper');
    wrapper.innerHTML = '';

    config.groups.forEach((g, gIndex) => {
        let title = '';
        if (g.prefix === 'OPEN') title = `OPEN ${g.gender}`;
        else title = `${g.prefix}-${g.limit} ${g.gender}`;
        if (g.custom && groupTitle(Accounts.ageLabel(g)) === Accounts.ageLabel(g)) title += ` - ${g.custom}`; // not when it only repeats the age group

        let addBtnHtml = config.allowMultipleTeams ?
            `<div class="mt-4 text-center"><button type="button" onclick="addTeamBlock(this, ${teamSize}, ${gIndex})" class="bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 font-bold py-2 px-6 rounded-lg text-sm transition-colors">+ Add Another Team (B, C...) for this Group</button></div>`
            : '';

        let groupHtml = `
                <div class="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm reg-public-group" data-gidx="${gIndex}">
                    <div class="bg-slate-50 px-6 py-4 border-b border-slate-200">
                        <h4 class="font-bold text-slate-800 text-lg">${Hub.esc(title)}</h4>
                        <p class="text-xs text-slate-500">Max ${teamSize} athletes per team. Apparatus: ${[g.p ? 'Pole' : '', g.r ? 'Rope' : '', g.h ? 'Hanging' : ''].filter(Boolean).join(', ')}</p>
                    </div>
                    <div class="p-6">
                        <div class="team-blocks-container"></div>
                        ${addBtnHtml}
                    </div>
                </div>`;
        wrapper.innerHTML += groupHtml;
    });

    document.querySelectorAll('.reg-public-group').forEach(el => {
        addTeamBlock(el.querySelector('.team-blocks-container') || el, teamSize, el.dataset.gidx);
    });
}

function populateRegistrationForm(athletes, groups, teamSize, clubName) {
    
    document.querySelectorAll('.reg-public-group').forEach(groupContainer => {
        const gIndex = groupContainer.dataset.gidx;
        const groupRule = groups[gIndex];
        
        let agegroupStr = groupRule.prefix === 'OPEN' ? 'OPEN' : `${groupRule.prefix}-${groupRule.limit}`;
        if (groupRule.custom) agegroupStr += ` ${groupRule.custom}`;
        
        const groupAthletes = athletes.filter(a => a.agegroup === agegroupStr && (!groupRule.gender || a.gender === groupRule.gender));
        
        const teamsMap = {};
        groupAthletes.forEach(a => {
            const team = a.team || '', suffix = team.startsWith(clubName) ? team.slice(clubName.length).trim() : '';
            const list = teamsMap[suffix] ||= [];
            // An invitational entry has one line per apparatus: the athlete shows once.
            if (!list.some(b => b.name === a.name && b.dob === a.dob)) list.push(a);
        });

        const suffixes = Object.keys(teamsMap).sort();
        const blockContainer = groupContainer.querySelector('.team-blocks-container');

        suffixes.forEach((suffix, i) => {
            // Team B goes back into block B, even when there is no main team.
            const sIdx = /^[B-Z]$/.test(suffix) ? suffix.charCodeAt(0) - 65 : i;
            while (blockContainer.children.length <= sIdx) addTeamBlock(groupContainer, teamSize, gIndex);
            const block = blockContainer.children[sIdx];
            
            if (block) {
                const rows = block.querySelectorAll('.ath-row-container');
                const teamAthletes = teamsMap[suffix];
                
                teamAthletes.forEach((a, aIdx) => {
                    if (aIdx < rows.length) {
                        const row = rows[aIdx];
                        const select = row.querySelector('.reg-ath-select');
                        const fnameInput = row.querySelector('.reg-ath-fname');
                        const lnameInput = row.querySelector('.reg-ath-lname');
                        const dobInput = row.querySelector('.reg-ath-dob');
                        
                        const option = Array.from(select.options).find(opt => opt.value.toLowerCase() === `${a.name}|${a.dob}`.toLowerCase());
                        
                        if (option) {
                            select.value = option.value;
                            select.dispatchEvent(new Event('change'));
                        } else {
                            select.value = 'custom';
                            select.dispatchEvent(new Event('change'));
                            
                            const nameParts = a.name.split(' ');
                            fnameInput.value = nameParts[0] || '';
                            lnameInput.value = nameParts.slice(1).join(' ') || '';
                            dobInput.value = a.dob;
                            dobInput.dispatchEvent(new Event('change'));
                        }
                    }
                });
            }
        });
    });
}

async function submitRegistration(compId, config, groups) {
    const btn = document.getElementById('reg-submit-btn');
    const err = document.getElementById('reg-submit-error');
    err.classList.add('hidden');

    const consentBox = document.getElementById('reg-consent-ok');
    if (!consentBox.checked) {
        err.textContent = 'Please confirm that the athletes, and the parents of those under 18, have agreed.';
        err.classList.remove('hidden');
        consentBox.focus();
        return;
    }

    const clubName = clubCaps(document.getElementById('reg-club-name').value);
    if (!clubName) {
        err.textContent = "Club Name is required (check profile).";
        err.classList.remove('hidden');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
    }

    const athletesToSubmit = [];
    let hasValidationErrors = false;
    const seenAthletes = new Set();

    document.querySelectorAll('.reg-public-group').forEach(groupContainer => {
        const gIndex = groupContainer.dataset.gidx;
        const groupRule = groups[gIndex];

        let agegroupStr = groupRule.prefix === 'OPEN' ? 'OPEN' : `${groupRule.prefix}-${groupRule.limit}`;
        if (groupRule.custom) agegroupStr += ` ${groupRule.custom}`;

        let apparatusStr = [];
        if (groupRule.p) apparatusStr.push('Pole');
        if (groupRule.r) apparatusStr.push('Rope');
        if (groupRule.h) apparatusStr.push('Hanging');
        // An invitational event scores each apparatus on its own, so an athlete has one entry for each.
        const entries = competitionSettings.type === 'invitational' && apparatusStr.length ? apparatusStr : [apparatusStr[0] || ''];

        groupContainer.querySelectorAll('.team-block').forEach(block => {
            const teamSuffix = block.dataset.teamSuffix || '';
            const specificTeamName = `${clubName}${teamSuffix}`;

            const rows = block.querySelectorAll('.ath-row-container');
            rows.forEach(row => {
                const fname = personName(row.querySelector('.reg-ath-fname').value);
                const lname = personName(row.querySelector('.reg-ath-lname').value);
                const dobInput = row.querySelector('.reg-ath-dob');

                const name = fname || lname ? `${fname} ${lname}`.trim() : '';
                const dob = dobInput.value;

                if (name || dob) {
                    if (!name || !dob) {
                        hasValidationErrors = true;
                        row.querySelector('.reg-ath-error').textContent = "Name & Birthdate required.";
                        row.querySelector('.reg-ath-error').classList.replace('text-green-600', 'text-red-500');
                    } else {
                        const valRes = validatePlayerAge(dob, config.academicYear, groupRule);
                        if (!valRes.valid) {
                            hasValidationErrors = true;
                        } else {
                            const uniqueKey = `${name.toLowerCase()}|${dob}`;
                            if (seenAthletes.has(uniqueKey)) {
                                hasValidationErrors = true;
                                row.querySelector('.reg-ath-error').textContent = "Player already added.";
                                row.querySelector('.reg-ath-error').classList.replace('text-green-600', 'text-red-500');
                            } else {
                                seenAthletes.add(uniqueKey);
                                entries.forEach(apparatus => athletesToSubmit.push({
                                    name: name,
                                    team: specificTeamName,
                                    agegroup: agegroupStr,
                                    gender: groupRule.gender,
                                    dob: dob,
                                    apparatus
                                }));
                            }
                        }
                    }
                }
            });
        });
    });

    if (hasValidationErrors) {
        err.textContent = "Please fix the highlighted errors before submitting.";
        err.classList.remove('hidden');
        return;
    }

    if (!athletesToSubmit.length || athletesToSubmit.length > 300) {
        err.textContent = athletesToSubmit.length ? 'One entry can hold up to 300 lines. Send the age groups in two entries.' : "You must enter at least one athlete to register.";
        err.classList.remove('hidden');
        return;
    }

    try {
        btn.disabled = true;
        btn.textContent = "Sending…";

        // The organiser may have closed changes while this form was open.
        if (entrySentFor === compId) {
            const now = await getDoc(doc(db, `/artifacts/${__app_id}/public/data/competitions`, compId));
            if (now.exists() && !Accounts.entryChangesOpen(compFrom(now).competitionSettings?.registrationConfig)) { lockSentEntry(); return; }
        }

        // A club's athletes go on its roster first, so each entry can carry the mark that links it to the
        // athlete's player ID. If this fails, the entry is still sent.
        const club = Clubs.current();
        if (club) {
            try {
                const saved = await Clubs.change(club.uid, c => {
                    const roster = [...c.roster];
                    athletesToSubmit.forEach(ath => {
                        if (!roster.some(a => Clubs.samePerson(a, ath))) roster.push({ name: ath.name, dob: ath.dob, gender: ath.gender || 'Boys', addedAt: Date.now() });
                    });
                    return { roster };
                });
                const ids = await PlayerIds.syncIds(club.uid);
                athletesToSubmit.forEach(ath => {
                    const d = saved.roster.find(a => a.pid && Clubs.samePerson(a, ath)) || ids.find(x => x.dob === ath.dob && x.name.toLowerCase() === ath.name.toLowerCase());
                    if (d) ath.pid = d.pid;
                });
            } catch (e) { console.error('Roster or player IDs not updated', e); }
        }

        await addDoc(collection(db, `/artifacts/${__app_id}/public/data/registrations`), {
            competitionId: compId,
            clubName: clubName,
            academicYear: config.academicYear,
            athletes: athletesToSubmit,
            submittedAt: serverTimestamp(),
            submittedBy: currentUser.uid,
            ...(club && { clubUid: club.uid }), // the club's other coaches can open and correct it
            consent: { version: CONSENT_VERSION, at: Date.now(), by: currentUser.uid }
        });

        // Clubs never write into the competition itself: the organiser imports
        // registrations from the dashboard ("Import entries"), see importRegistrations().

        document.getElementById('reg-form-container').classList.add('hidden');
        document.getElementById('reg-form-success').classList.remove('hidden');
        btn.textContent = 'Submit entry';
        if (club) Invites.markEntered(compId, club.uid);

    } catch (error) {
        console.error(error);
        err.textContent = 'Your entry was not sent. Check your connection and try again.';
        err.classList.remove('hidden');
        btn.disabled = false;
        btn.textContent = "Submit entry";
    }
}
// --- Import registrations into the competition (owner / admin) ---
// Clubs submit to the registrations collection only. The organiser pulls them in here.
// Re-importing never duplicates: imported registration ids are remembered on the competition,
// and athletes already entered (same name, team, category, apparatus) are skipped.
let pendingRegistrations = [];
let pendingRegKey = '';
let regSender = new Map(); // registration id → who sent it, imported ones too
const senderOf = (r) => r.clubUid || r.submittedBy || '';
// Apparatus only tells entries apart in invitational events (one entry per apparatus).
const regAthleteKey = (a, isInv) => [Accounts.norm(a.name), Accounts.norm(a.team), a.agegroup || '', a.gender || '', isInv ? (a.apparatus || '').toLowerCase() : ''].join('|');
const hasAnyScore = (a) => ['comp1', 'comp2', 'comp3'].some(c => a.scores?.[c] && Object.keys(a.scores[c]).length);

async function refreshPendingRegistrations(force = false) {
    const btn = document.getElementById('import-entries-btn');
    if (!btn) return;
    const canImport = currentCompetitionId && (document.body.classList.contains('is-owner') || document.body.classList.contains('is-admin'));
    if (!canImport || Scorebook.isScorebook(currentCompetitionData || {})) { btn.classList.add('hidden'); return; }
    const key = `${currentCompetitionId}|${(currentCompetitionData?.importedRegistrations || []).length}`;
    if (!force && key === pendingRegKey) return;
    pendingRegKey = key;
    try {
        const snap = await getDocs(query(collection(db, `/artifacts/${__app_id}/public/data/registrations`), where('competitionId', '==', currentCompetitionId)));
        const done = new Set(currentCompetitionData?.importedRegistrations || []);
        const regs = snap.docs.map(d => ({ ...cleanDeep(d.data()), id: d.id, clubUid: safeId(d.data().clubUid), submittedBy: safeId(d.data().submittedBy) }));
        regs.forEach(r => { r.athletes = (Array.isArray(r.athletes) ? r.athletes : []).filter(a => a && typeof a === 'object'); });
        const sentAt = (r) => r.submittedAt?.toMillis?.() || 0;
        regs.forEach(r => { r.again = regs.some(x => senderOf(x) === senderOf(r) && clubCaps(x.clubName) === clubCaps(r.clubName) && sentAt(x) < sentAt(r)); });
        regSender = new Map(regs.map(r => [r.id, senderOf(r)]));
        pendingRegistrations = regs
            .filter(r => !done.has(r.id))
            .sort((x, y) => (x.submittedAt?.toMillis?.() || 0) - (y.submittedAt?.toMillis?.() || 0));
        const n = pendingRegistrations.reduce((t, r) => t + (r.athletes?.length || 0), 0);
        btn.textContent = `Import entries (${n})`;
        btn.classList.toggle('hidden', pendingRegistrations.length === 0);
    } catch (e) {
        console.warn('Could not read registrations', e);
        btn.classList.add('hidden');
    }
}

/** What the organiser should know before letting an entry in. Anyone signed in can send one. */
function registrationNotes(reg) {
    const cfg = competitionSettings.registrationConfig || {}, groups = competitionSettings.groups || [], notes = [];
    if (!reg.clubUid) notes.push('Not sent from a club account. Check who sent it.');
    const sent = reg.submittedAt?.toDate?.();
    if (cfg.editCutoffDate && sent && sent.toLocaleDateString('en-CA') > cfg.editCutoffDate) notes.push('Sent after the cutoff date.');
    if (reg.again && sent && !Accounts.entryChangesOpen(cfg, sent)) notes.push('Changes an entry this club sent before, which you do not allow.');
    const old = reg.athletes.filter(a => { const g = groups.find(x => Accounts.ageLabel(x) === a.agegroup && x.gender === a.gender); return g && !validatePlayerAge(a.dob, cfg.academicYear || new Date().getFullYear(), g).valid; }).map(a => personName(a.name));
    if (old.length) notes.push(`Outside the age limit: ${[...new Set(old)].join(', ')}.`);
    return notes;
}

/** Lists the waiting entries. The organiser unticks or deletes the ones that don't belong. Gives the chosen ones, or null. */
function chooseRegistrations(summary) {
    return new Promise((resolve) => {
        const box = document.createElement('dialog'); box.id = 'import-dialog'; box.className = 'om-import'; box.setAttribute('aria-labelledby', 'import-title');
        box.innerHTML = `<h3 id="import-title">Import entries</h3><p class="om-meta">Untick an entry to leave it for later.</p>
            <ul>${pendingRegistrations.map((r, i) => `<li><label><input type="checkbox" data-reg="${i}" checked> <span><strong>${Hub.esc(clubCaps(r.clubName) || 'No club name')}</strong>
                <span class="om-meta">${new Set(r.athletes.map(a => `${a.name}|${a.dob}`)).size} athletes${r.submittedAt?.toDate ? `, sent ${Hub.esc(r.submittedAt.toDate().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }))}` : ''}</span>
                ${registrationNotes(r).map(n => `<span class="om-import__note">${Hub.esc(n)}</span>`).join('')}</span></label>
                <button type="button" class="om-btn om-btn--ghost om-btn--sm" data-reg-del="${i}">Delete</button></li>`).join('')}</ul>
            <p id="import-summary" class="om-meta" aria-live="polite"></p>
            <div class="om-import__foot"><button type="button" class="om-btn om-btn--ghost" data-import="no">Cancel</button><button type="button" class="om-btn om-btn--primary" data-import="yes">Import</button></div>`;
        const chosen = () => [...box.querySelectorAll('[data-reg]:checked')].map(c => pendingRegistrations[c.dataset.reg]);
        const paint = () => { const list = chosen(); box.querySelector('#import-summary').textContent = list.length ? summary(list) : 'No entry is ticked.'; box.querySelector('[data-import="yes"]').disabled = !list.length; };
        const end = (v) => { box.close(); box.remove(); resolve(v); };
        box.addEventListener('change', paint);
        box.addEventListener('cancel', (e) => { e.preventDefault(); end(null); });
        box.addEventListener('click', async (e) => {
            const go = e.target.closest('[data-import]'), del = e.target.closest('[data-reg-del]');
            if (go) end(go.dataset.import === 'yes' ? chosen() : null);
            if (!del) return;
            const reg = pendingRegistrations[del.dataset.regDel];
            if (!confirm(`Delete the entry from ${reg.clubName}? The club can send a new one.`)) return;
            try { await deleteDoc(doc(db, `/artifacts/${__app_id}/public/data/registrations`, reg.id)); } catch (x) { saveFailed(x); return; }
            Invites.entryDeleted(reg.competitionId, reg.clubUid);
            pendingRegKey = '';
            if (del.closest('ul').children.length === 1) { end(null); refreshPendingRegistrations(true); return; }
            del.closest('li').remove(); paint();
        });
        document.body.append(box); box.showModal(); paint();
    });
}

async function importRegistrations() {
    await refreshPendingRegistrations(true);
    if (!pendingRegistrations.length) { window.omToast?.('No new entries to import.', 'ok'); return; }
    const compId = currentCompetitionId, compRef = doc(db, `/artifacts/${__app_id}/public/data/competitions`, compId);

    // Work out the change against the current doc; the same function runs inside the transaction.
    const plan = (data, chosen) => {
        const done = new Set(data.importedRegistrations || []);
        let list = [...(data.allAthletes || [])];
        const isInv = data.competitionSettings?.type === 'invitational', groups = data.competitionSettings?.groups || [];
        const inEvent = (a) => !groups.length || groups.some(g => Accounts.ageLabel(g) === a.agegroup && g.gender === a.gender && (!isInv || g[String(a.apparatus || '').charAt(0).toLowerCase()]));
        // A locked category has its results: nobody is added to it or taken out of it.
        const locked = (a) => { const st = data.competitionState?.[`${a.agegroup} / ${a.gender}${isInv ? ` / ${a.apparatus}` : ''}`]; return !!st && (st.phase || 'comp1_scoring') !== 'comp1_scoring'; };
        let added = 0, replaced = 0, skipped = 0, refused = 0;
        chosen.forEach(reg => {
            if (done.has(reg.id)) return;
            const club = clubCaps(reg.clubName);
            const athletes = reg.athletes.map(a => ({ name: personName(a.name), team: clubCaps(a.team), agegroup: String(a.agegroup || ''), gender: String(a.gender || ''), apparatus: String(a.apparatus || ''), pid: a.pid }))
                .filter(a => { const ok = a.name && a.name.length <= 120 && (a.team === club || new RegExp('^ [B-Z]$').test(a.team.slice(club.length)) && a.team.startsWith(club)) && inEvent(a) && !locked(a); if (!ok) refused++; return ok; });
            const key = (a) => regAthleteKey(a, isInv);
            const incoming = new Set(athletes.map(key));
            // A newer entry replaces the earlier one of the same sender, but only unscored athletes that
            // came from a registration are ever removed (never manual or scored entries).
            const before = list.length;
            list = list.filter(a => !(a.fromRegistration && regSender.get(a.fromRegistration) && regSender.get(a.fromRegistration) === senderOf(reg) && a.fromClub === reg.clubName && !incoming.has(key(a)) && !hasAnyScore(a) && !locked(a)));
            replaced += before - list.length;
            const existing = new Set(list.map(key));
            athletes.forEach(a => {
                if (existing.has(key(a))) { skipped++; return; }
                const entry = { id: newAthleteId(), name: a.name, team: a.team, agegroup: a.agegroup, gender: a.gender, scores: { comp1: {}, comp2: {}, comp3: {} }, fromRegistration: reg.id, fromClub: reg.clubName };
                // Competition files are public, so no email, date of birth or player ID goes in. `pid` only links.
                if (typeof a.pid === 'string') entry.pid = a.pid.slice(0, 200); // whole: it holds an account's id
                if (isInv) { entry.apparatus = a.apparatus; entry['best-championship'] = 'No'; }
                list.push(entry);
                existing.add(key(a));
                added++;
            });
            done.add(reg.id);
        });
        return { list, done: [...done], added, replaced, skipped, refused };
    };

    const chosen = await chooseRegistrations((list) => {
        const p = plan(currentCompetitionData || {}, list);
        return `${p.added} new athlete entries will be added. ${p.skipped} are already entered.` + (p.replaced ? ` ${p.replaced} unscored from an earlier entry of the same club will be taken out.` : '')
            + (p.refused ? ` ${p.refused} do not fit: the category is locked or not part of this competition, or the team is not the club's.` : '');
    });
    if (!chosen || compId !== currentCompetitionId) return;

    try {
        const res = await runTransaction(db, async (tx) => {
            const snap = await tx.get(compRef);
            if (!snap.exists()) throw new Error('Competition not found');
            const p = plan(snap.data(), chosen);
            p.list.forEach(computeTotals);
            tx.update(compRef, { allAthletes: p.list, importedRegistrations: p.done });
            return p;
        });
        window.omToast?.(`Imported: ${res.added} added, ${res.skipped} already entered${res.replaced ? `, ${res.replaced} replaced` : ''}${res.refused ? `, ${res.refused} left out` : ''}.`, 'ok');
        pendingRegKey = '';
    } catch (e) {
        console.error('Import failed', e);
        window.omToast?.('Entries were not imported. Only the organiser or admin can import. Try again.', 'error');
    }
}
// --- End Registration Logic ---

// --- NEW ADMIN USERS & TEAMS LOGIC ---
async function loadAdminUsers() {
    try {
        const usersRef = collection(db, `/artifacts/${__app_id}/public/data/users`);
        const snap = await getDocs(usersRef);
        allUsersList = snap.docs.map(doc => userFrom(doc)).filter(d => !d.isVirtual && d.email);
        renderAdminUsers();
    } catch (e) {
        console.error("Error loading users:", e);
    }
}

function renderAdminUsers() {
    const filterRole = adminUserRoleFilter.value;
    const searchQ = adminUserSearch.value.toLowerCase();

    const filtered = allUsersList.filter(u => {
        if (filterRole !== 'all' && u.role !== filterRole) return false;
        const name = (u.name || '').toLowerCase();
        const email = (u.email || '').toLowerCase();
        if (searchQ && !name.includes(searchQ) && !email.includes(searchQ)) return false;
        return true;
    });

    adminUsersTbody.innerHTML = filtered.map(u => `
        <tr class="hover:bg-slate-50 transition-colors">
            <td class="px-4 py-3 font-bold text-slate-800">${Hub.esc(u.name || '-')}</td>
            <td class="px-4 py-3 text-slate-500">${Hub.esc(u.email || '-')}</td>
            <td class="px-4 py-3 uppercase text-xs font-bold text-slate-500">${Hub.esc(u.role || '-')}</td>
            <td class="px-4 py-3 text-slate-600">${Hub.esc(u.gender || '-')}</td>
            <td class="px-4 py-3 text-slate-600 truncate max-w-[200px]">${Hub.esc(u.team || u.address || '-')}</td>
            <td class="px-4 py-3 text-right">
                <button class="admin-edit-user-btn text-indigo-600 hover:text-indigo-800 font-bold text-xs bg-indigo-50 px-3 py-1 rounded" data-uid="${Hub.esc(u.uid)}">Edit</button>
            </td>
        </tr>
    `).join('');
}

adminUserRoleFilter.addEventListener('change', renderAdminUsers);
adminUserSearch.addEventListener('input', renderAdminUsers);


async function loadAdminTeams() {
    const usersRef = collection(db, `/artifacts/${__app_id}/public/data/users`);
    const qT = query(usersRef, where("role", "==", "team"));
    const snap = await getDocs(qT);
    adminTeamsList = snap.docs.map(d => userFrom(d)).filter(d => !d.isVirtual && (d.email || d.headEmail)); // a club run by coaches has no email of its own



    paintAdminTeams();
}
/** Clubs waiting for a check come first. Until then players can't send them a date of birth. */
function paintAdminTeams() {
    adminTeamsList.sort((a, b) => (a.confirmed === false ? 0 : 1) - (b.confirmed === false ? 0 : 1));
    document.getElementById('admin-teams-tbody').innerHTML = adminTeamsList.map(t => `
        <tr>
            <td class="px-4 py-3 font-bold">${Hub.esc(t.name)}${t.confirmed === false ? '<span class="om-meta">New. Does this coach really run it?</span>' : ''}</td>
            <td class="px-4 py-3 text-slate-500">${Hub.esc(Clubs.headEmail(t)) || '<span class="italic text-slate-400">None</span>'}</td>
            <td class="px-4 py-3 text-center">${(t.roster || Roster.openRoster(t)).length}</td>
            <td class="px-4 py-3 text-right">
                ${t.confirmed === false ? `<button class="om-btn om-btn--primary om-btn--sm" data-confirm-club="${Hub.esc(t.uid)}">Confirm club</button>` : ''}
                <button class="edit-admin-team-btn text-indigo-600 font-bold mr-2" data-uid="${Hub.esc(t.uid)}">Edit</button>
                <button class="delete-admin-team-btn text-red-500 hover:text-red-700 font-bold" data-uid="${Hub.esc(t.uid)}" data-name="${Hub.esc(t.name)}">&times;</button>
            </td>
        </tr>
    `).join('');
}

async function loadAdminPlayers() {
    const usersRef = collection(db, `/artifacts/${__app_id}/public/data/users`);
    const snap = await getDocs(usersRef);
    const allPlayers = [];
    // One row per person: same name and club, unless two known dates of birth differ.
    const byPerson = new Map();
    const addPlayer = ({ uid = null, name, dob, team, email, source }) => {
        if (!name) return;
        const key = `${Accounts.norm(name)}|${Accounts.norm(Hub.clubOf(team))}`;
        const same = (byPerson.get(key) || []).find(p => !uid && (!dob || p.dob === 'N/A' || p.dob === dob));
        if (same) {
            if (dob && same.dob === 'N/A') same.dob = dob;
            if (email && same.email === 'N/A') same.email = email;
            same.sources.add(source);
            return;
        }
        const row = { uid, name, dob: dob || 'N/A', team: team || 'No-Team-Selected', email: email || 'N/A', sources: new Set([source]) };
        byPerson.set(key, [...(byPerson.get(key) || []), row]);
        allPlayers.push(row);
    };

    const people = snap.docs.map(d => userFrom(d));
    people.filter(u => u.role === 'player' && !u.mergedInto).forEach(u => addPlayer({ ...u, source: 'User Profile' }));
    (await Roster.whole(people.filter(u => u.role === 'team'))).forEach(u => (u.roster || []).forEach(p => addPlayer({ name: personName(p.name), dob: p.dob, email: p.email, team: u.name, source: 'Club roster' })));
    try {
        const regs = await getDocs(collection(db, `/artifacts/${__app_id}/public/data/registrations`));
        regs.forEach(r => (Array.isArray(r.data().athletes) ? r.data().athletes : []).forEach(a => a && addPlayer({ name: personName(a.name), dob: safeText(a.dob), team: clubCaps(a.team), source: 'Registration' })));
    } catch (e) {
        console.error('Registrations did not load', e);
        window.omToast?.('Club registrations did not load, so they are missing from this list.', 'error');
    }
    competitions.forEach(c => (c.allAthletes || []).forEach(a => a && addPlayer({ name: a.name, dob: a.dob, team: a.team, email: a.email, source: c.name })));
    allPlayers.sort((a, b) => a.name.localeCompare(b.name));

    let registeredEmails = [];
    try {
        registeredEmails = snap.docs.map(d => {
            const data = d.data();
            if (d.id.length > 20 && data.email) {
                return data.email.toLowerCase();
            }
            return null;
        }).filter(Boolean);
    } catch (e) { }

    const searchEl = document.getElementById('admin-players-search');
    const renderTable = () => {
        const q = searchEl.value.toLowerCase();
        const filtered = allPlayers.filter(p => {
            return p.name?.toLowerCase().includes(q) || p.team?.toLowerCase().includes(q) || p.email?.toLowerCase().includes(q);
        });
        const esc = Hub.esc;
        document.getElementById('admin-players-count').textContent = `${filtered.length} of ${allPlayers.length} players, from player accounts, club rosters, registrations and competitions.`;
        document.getElementById('admin-players-tbody').innerHTML = filtered.map(p => {
            const source = [...p.sources].join(', ');
            const args = [p.name, p.dob, p.team, p.email, source, p.uid].map(v => JSON.stringify(v)).join(', ');
            const isSynced = p.email && p.email !== 'N/A' && registeredEmails.includes(p.email.toLowerCase());
            const syncBadge = isSynced
                ? '<span class="ml-2 bg-emerald-100 text-emerald-700 border border-emerald-200 text-[9px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider">Synced</span>'
                : '<span class="ml-2 bg-slate-100 text-slate-500 border border-slate-200 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider">Unsynced</span>';

            return `
            <tr class="hover:bg-slate-50 border-b border-slate-100">
                <td class="p-3 font-bold flex items-center">
                    ${esc(p.name)} ${p.uid ? syncBadge : ''}
                </td>
                <td class="p-3 text-slate-600">${esc(p.dob)}</td>
                <td class="p-3">${esc(p.team)}</td>
                <td class="p-3 text-xs text-slate-500">${esc(p.email)}</td>
                <td class="p-3 text-xs text-slate-500">${esc(source)}</td>
                <td class="p-3 text-right whitespace-nowrap">${p.uid ? `
                    <button class="text-blue-500 hover:text-blue-700 font-bold px-1.5 py-1 text-xs" onclick="viewPlayerDetails(${esc(args)})">Details</button>
                    <button class="text-red-500 hover:text-red-700 font-bold px-1.5 py-1 text-xs" onclick="deleteAdminPlayer(${js(p.uid)})">Delete</button>` : ''}
                </td>
            </tr>
        `}).join('');
    };

    searchEl.oninput = renderTable; // replaced, not added, each time the list is opened
    renderTable();
}

async function loadAdminInbox() {
    const tbody = document.getElementById('admin-inbox-tbody');
    let linkSlot = document.getElementById('admin-link-requests');
    if (!linkSlot && tbody) {
        linkSlot = document.createElement('div');
        linkSlot.id = 'admin-link-requests';
        linkSlot.className = 'mb-4';
        const scroller = tbody.closest('.overflow-y-auto');
        scroller?.parentNode.insertBefore(linkSlot, scroller);
    }
    Accounts.loadLinkRequests().then(reqs => {
        if (linkSlot) linkSlot.innerHTML = Accounts.renderRequestsHtml(reqs, { title: 'Result link requests (all teams)' });
    }).catch(e => console.warn('link requests', e.message));

    const inboxRef = collection(db, `/artifacts/${__app_id}/public/data/admin_inbox`);
    const snap = await getDocs(query(inboxRef, orderBy('createdAt', 'desc'), limit(300)));
    let messages = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    messages.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));

    document.getElementById('admin-inbox-tbody').innerHTML = messages.map(m => `
        <tr class="border-b border-slate-100 hover:bg-slate-50">
            <td class="p-3 font-bold text-sm">${Hub.esc(m.userName)}<br><span class="text-xs text-slate-500 font-normal">${Hub.esc(m.userEmail)}</span></td>
            <td class="p-3 text-sm text-slate-700 whitespace-pre-wrap">${Hub.esc(m.message)}</td>
            <td class="p-3 text-right">
                <button class="delete-inbox-msg-btn text-red-500 hover:text-red-700 font-bold px-2" data-id="${Hub.esc(m.id)}">&times;</button>
            </td>
        </tr>
    `).join('');
}

// --- End Admin Users Logic ---

// --- NEW CSV PARSER & GENERATOR LOGIC ---
function parseAgeGroup(ageGroupStr) {
    let prefix = 'OPEN', limit = null, gender = 'Both', custom = '';
    ageGroupStr = ageGroupStr.trim();

    const uMatch = ageGroupStr.match(/([UA])\s*[-]?\s*(\d+)\s*(Boys|Girls|Men|Women|Both)?/i);
    if (uMatch) {
        prefix = uMatch[1].toUpperCase();
        limit = parseInt(uMatch[2], 10);
        if (uMatch[3]) gender = uMatch[3].charAt(0).toUpperCase() + uMatch[3].slice(1).toLowerCase();
    } else {
        const gMatch = ageGroupStr.match(/(Boys|Girls|Men|Women|Both)$/i);
        if (gMatch) {
            gender = gMatch[1].charAt(0).toUpperCase() + gMatch[1].slice(1).toLowerCase();
            custom = ageGroupStr.replace(gMatch[1], '').trim();
        } else {
            custom = ageGroupStr;
        }
    }
    return { prefix, limit, gender, custom };
}




function renderManageScorersModal() {
    try {
        const book = Scorebook.isScorebook(currentCompetitionData), setup = competitionSettings?.groups || [];
        const groups = book ? setup.map(Accounts.groupKeyOf) : Object.keys(competitionState || {}).sort();
        const checkboxContainer = document.getElementById('scorer-group-checkboxes');
        let html = '';
        groups.forEach(g => {
            html += `
            <div class="bg-white p-3 border border-slate-100 rounded shadow-sm mb-2">
                <label class="flex items-center space-x-2 text-sm font-bold text-slate-800 cursor-pointer">
                    <input type="checkbox" class="scorer-group-cb text-blue-600 rounded focus:ring-blue-500" value="${Hub.esc(g)}">
                    <span class="truncate">${Hub.esc(groupTitle(g))} (Full Access)</span>
                </label>
            `;
            if (competitionSettings && competitionSettings.type !== 'invitational' && !g.startsWith('Best Player')) {
                html += `
                <div class="pl-6 mt-2 grid grid-cols-1 md:grid-cols-3 gap-2">
                    ${Accounts.APPS.filter(([c]) => !book || setup.find(x => Accounts.groupKeyOf(x) === g)?.[c.toLowerCase()]).map(([, title]) => `<label class="flex items-center space-x-2 text-xs text-slate-600 cursor-pointer hover:bg-slate-50 p-1 rounded">
                        <input type="checkbox" class="scorer-group-cb text-blue-500 rounded focus:ring-blue-500" value="${Hub.esc(g)} - ${title}">
                        <span>${title} Only</span>
                    </label>`).join('')}
                </div>`;
            }
            html += `</div>`;
        });
        checkboxContainer.innerHTML = html;

        renderScorersList();
    } catch (e) {
        console.error("Error rendering scorers modal", e);
    }
}

function renderScorersList() {
    try {
        const list = document.getElementById('current-scorers-list');
        const scorers = (competitionSettings && competitionSettings.scorers) ? competitionSettings.scorers : {};

        if (Object.keys(scorers).length === 0) {
            list.innerHTML = '<li class="p-4 text-sm text-slate-500 italic text-center">No scorers added yet.</li>';
            return;
        }

        list.innerHTML = Object.keys(scorers).map(email => `
            <li class="p-3 flex justify-between items-start gap-4">
                <div class="flex-grow">
                    <span class="font-bold text-slate-800 text-sm">${Hub.esc(email)}</span>
                    <div class="flex flex-wrap gap-1 mt-1">
                        ${scorers[email].map(g => `<span class="bg-blue-50 text-blue-600 text-[10px] font-bold px-2 py-0.5 rounded border border-blue-100">${Hub.esc(groupTitle(g))}</span>`).join('')}
                    </div>
                </div>
                <button class="remove-scorer-btn text-red-500 hover:text-red-700 font-bold p-1" data-email="${Hub.esc(email)}">&times;</button>
            </li>
        `).join('');
    } catch (e) {
        console.error("Error rendering scorers list", e);
    }
}

/** Once a category is locked its judge format is fixed: changing it would recalculate final scores. */
function isFormatLocked(groupKey) {
    const s = competitionState[groupKey];
    if (!s) return false;
    if (groupKey.startsWith('Best Player') || groupKey.endsWith('(Comp 2)')) return s.comp2_locked === true;
    if (groupKey.endsWith('(Comp 3)')) return s.comp3_locked === true;
    return s.phase !== 'comp1_scoring';
}

function buildGroupSelectionDashboard() {
    if (!competitionState) return;
    const groupedAthletes = {};

    allAthletes.forEach(athlete => {
        let groupKey, app = '';
        if (competitionSettings.type === 'invitational') {
            app = athlete.apparatus ? athlete.apparatus.charAt(0).toUpperCase() + athlete.apparatus.slice(1).toLowerCase() : 'Unknown';
            groupKey = `${athlete.agegroup} / ${athlete.gender} / ${app}`;
        } else {
            groupKey = `${athlete.agegroup} / ${athlete.gender}`;
        }

        if (!groupedAthletes[groupKey]) {
            groupedAthletes[groupKey] = { count: 0, agegroup: athlete.agegroup, gender: athlete.gender, app: app };
        }
        groupedAthletes[groupKey].count++;

        if (!competitionState[groupKey] && !groupKey.startsWith('Best Player')) {
            competitionState[groupKey] = {
                phase: 'comp1_scoring', qualifiers: {}, comp2_declared: false,
                comp3_declared: false, comp2_locked: false, comp3_locked: false,
                judgeFormat: 'standard', formatSubmitted: false
            };
        }
    });

    groupSelectionDashboard.innerHTML = '';
    bestPlayerDashboard.innerHTML = '';

    const sortedGroups = Object.keys(competitionState).sort();

    let hasBestPlayerGroups = false;
    let dbStateChanged = false;
    const isAdmin = document.body.classList.contains('is-admin');

    // With digital judging the panel decides how many judges there are, so no format is picked here.
    const digital = Judges.isDigital(competitionSettings);
    const formatRadio = (groupKey, current, value, colour) => `<label class="text-xs font-medium text-slate-700 flex items-center cursor-pointer"><input type="radio" name="fmt-${groupKey.replace(/\s/g, '')}" value="${value}" ${current === value ? 'checked' : ''} class="judge-fmt-radio mr-1 text-${colour}-600" data-group="${groupKey}"> ${formatName(value).replace('j', 'J')}</label>`;

    // Assigned scorers (not owner/admin) see only the categories they score.
    const scorerOnly = document.body.classList.contains('is-scorer') && !isAdmin && !document.body.classList.contains('is-owner');

    sortedGroups.forEach(groupKey => {
        const state = competitionState[groupKey];
        if (!state) return;
        if (scorerOnly && !isAssignedScorer(groupKey) && !isAssignedScorer(groupKey.replace(/ \(Comp [23]\)$/, ''))) return;

        if (groupKey.startsWith('Best Player - ')) {
            hasBestPlayerGroups = true;
            const count = state.qualifiers?.comp2_all_round?.length || 0;

            let bpControlHtml = '';
            const currentFormat = state.judgeFormat || 'standard';
            const isSubmitted = digital || state.formatSubmitted;

            if (!isSubmitted) {
                bpControlHtml = `
                    <div class="mt-4 owner-controls flex-col bg-purple-50 p-3 rounded-xl border border-purple-200">
                        <span class="text-[10px] font-bold text-purple-600 uppercase block mb-2 tracking-wide">Select Judge Format</span>
                        <div class="flex gap-3 mb-3">
                            ${['standard', '4_judge', '3_judge'].map(v => formatRadio(groupKey, currentFormat, v, 'purple')).join('')}
                        </div>
                        <button data-group-key="${groupKey}" class="submit-format-btn w-full bg-purple-800 hover:bg-purple-900 text-white font-bold py-1.5 px-2 rounded-lg text-xs transition-colors">Confirm</button>
                    </div>
                `;
            } else {
                const formatBadge = `<div class="text-[10px] text-green-600 font-bold uppercase tracking-wide mb-1 flex items-center justify-between w-full">
                    <span><span class="w-1.5 h-1.5 rounded-full bg-green-500 inline-block mr-1"></span> ${digital ? 'Digital judging' : formatName(state.judgeFormat).replace('j', 'J')}</span>
                    ${isAdmin && !digital && !isFormatLocked(groupKey) ? `<button data-group-key="${groupKey}" class="admin-reset-format-btn text-blue-500 hover:text-blue-700 underline capitalize">Edit Format</button>` : ''}
                </div>`;

                let buttonText = 'Score Championship';
                let canAccess = isAssignedScorer(groupKey) || document.body.classList.contains('is-owner') || isAdmin;

                bpControlHtml = `
                    <div class="mt-4">
                        ${formatBadge}
                        ${canAccess ? `
                        <button data-group-key="${groupKey}" class="group-btn w-full bg-purple-600 hover:bg-purple-700 text-white font-bold py-2.5 px-4 rounded-xl shadow-md shadow-purple-200 transition-all transform active:scale-95 text-sm mb-1">
                            ${buttonText}
                        </button>` : `<button data-group-key="${groupKey}" class="group-btn w-full bg-slate-100 hover:bg-slate-200 text-slate-500 font-bold py-2.5 px-4 rounded-xl shadow-sm text-sm mb-1">View Results</button>`}
                        ${isAdmin ? `<button data-group-key="${groupKey}" class="edit-finalists-btn mt-1 w-full text-purple-700 bg-purple-100 border border-purple-200 hover:bg-purple-200 font-bold py-2 px-4 rounded-xl text-xs transition-colors">Edit Finalists (Admin)</button>` : ''}
                        ${isAdmin && state.comp2_locked ? `<button data-group-key="${groupKey}" class="unlock-btn mt-1 w-full text-white bg-slate-800 hover:bg-slate-900 font-bold py-2 px-4 rounded-xl text-xs transition-colors">Admin Unlock</button>` : ''}
                    </div>
                `;
            }

            const card = document.createElement('div');
            card.className = `p-5 bg-purple-50 border border-purple-100 rounded-2xl shadow-sm flex flex-col justify-between h-full`;
            card.innerHTML = `
                <div>
                    <div class="flex justify-between items-start mb-2">
                         <span class="font-bold text-lg text-purple-900 leading-tight">${groupKey}</span>
                    </div>
                    <span class="text-xs font-medium text-purple-600">${count} Finalists</span>
                </div>
                ${bpControlHtml}
            `;
            bestPlayerDashboard.appendChild(card);
            return;
        }

        // An empty category takes its details from its own name, so the first athlete added lands in it.
        const parts = groupKey.split(' / ');
        const keyApp = competitionSettings.type === 'invitational' ? (parts.pop() || '') : '';
        const keyGender = parts.pop() || '';
        const groupData = groupedAthletes[groupKey] || { count: 0, agegroup: parts.join(' / '), gender: keyGender, app: keyApp };

        if (groupData.count === 0 && !groupKey.startsWith('Best Player')) {
            if (competitionSettings.groups || !allAthletes.length) {
                // Keep if defined in settings
            } else {
                delete competitionState[groupKey];
                dbStateChanged = true;
                return;
            }
        }

        let isLocked;
        if (groupKey.endsWith('(Comp 2)')) {
            isLocked = state.comp2_locked === true;
        } else if (groupKey.endsWith('(Comp 3)')) {
            isLocked = state.comp3_locked === true;
        } else {
            isLocked = state.phase !== 'comp1_scoring';
        }

        const card = document.createElement('div');
        card.className = `p-5 bg-white border border-slate-200 rounded-2xl shadow-sm hover:shadow-md transition-all flex flex-col justify-between h-full`;

        let lockButtonHtml = '';
        if (!isLocked) {
            let lockClass = 'lock-btn';
            let lockText = 'Lock Scores';
            if (groupKey.endsWith('(Comp 2)')) {
                lockClass = 'lock-comp2-btn';
                lockText = 'Lock Comp 2';
            } else if (groupKey.endsWith('(Comp 3)')) {
                lockClass = 'lock-comp3-btn';
                lockText = 'Lock Comp 3';
            }
            lockButtonHtml = `<button data-group-key="${groupKey}" class="${lockClass} owner-controls mt-2 w-full text-red-600 border border-red-200 hover:bg-red-50 font-bold py-2 px-4 rounded-xl text-xs transition-colors">${lockText}</button>`;
        }

        let addAthleteButton = '';
        let addTeamButton = '';
        if (!groupKey.endsWith('(Comp 2)') && !groupKey.endsWith('(Comp 3)')) {
            addAthleteButton = `<button data-group-key="${groupKey}" data-age="${groupData.agegroup}" data-gender="${groupData.gender}" data-app="${groupData.app}" class="add-athlete-btn owner-controls text-blue-600 hover:text-blue-800 text-xs font-bold mt-2 flex items-center gap-1 transition-colors"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path></svg> Athlete</button>`;
            addTeamButton = `<button data-group-key="${groupKey}" data-age="${groupData.agegroup}" data-gender="${groupData.gender}" data-app="${groupData.app}" class="add-team-btn owner-controls text-purple-600 hover:text-purple-800 text-xs font-bold mt-2 flex items-center gap-1 transition-colors"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path></svg> Team</button>`;
        }

        let controlHtml = '';
        const currentFormat = state.judgeFormat || 'standard';
        const isSubmitted = digital || state.formatSubmitted;

        let canAccess = isAssignedScorer(groupKey) || document.body.classList.contains('is-owner') || isAdmin;

        if (!isSubmitted) {
            controlHtml = `
                <div class="mt-4 owner-controls flex-col bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <span class="text-[10px] font-bold text-slate-500 uppercase block mb-2 tracking-wide">Select Judge Format</span>
                    <div class="flex gap-3 mb-3">
                        ${['standard', '4_judge', '3_judge'].map(v => formatRadio(groupKey, currentFormat, v, 'blue')).join('')}
                    </div>
                    <button data-group-key="${groupKey}" class="submit-format-btn w-full bg-slate-800 hover:bg-slate-900 text-white font-bold py-1.5 px-2 rounded-lg text-xs transition-colors">Confirm</button>
                </div>
            `;
        } else {
            const formatBadge = `<div class="text-[10px] text-green-600 font-bold uppercase tracking-wide mb-1 flex items-center justify-between w-full">
                <span><span class="w-1.5 h-1.5 rounded-full bg-green-500 inline-block mr-1"></span> ${digital ? 'Digital judging' : formatName(state.judgeFormat).replace('j', 'J')}</span>
                ${isAdmin && !digital && !isFormatLocked(groupKey) ? `<button data-group-key="${groupKey}" class="admin-reset-format-btn text-blue-500 hover:text-blue-700 underline capitalize ml-2">Edit Format</button>` : ''}
            </div>`;

            let scoreBtnText = 'Score Comp 1';
            let viewBtnText = 'View Standings';
            if (groupKey.endsWith('(Comp 2)')) {
                scoreBtnText = 'Score Comp 2';
                viewBtnText = 'View Comp 2 Standings';
            } else if (groupKey.endsWith('(Comp 3)')) {
                scoreBtnText = 'Score Comp 3';
                viewBtnText = 'View Comp 3 Standings';
            }

            if (isLocked) {
                let scoreFinalsHtml = '';

                // Only show "Score Finals" if this is literally the Comp 2 or Comp 3 card
                if (groupKey.endsWith('(Comp 2)') || groupKey.endsWith('(Comp 3)')) {
                    scoreFinalsHtml = canAccess ? `<button data-group-key="${groupKey}" class="group-btn w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-xl shadow-md shadow-blue-100 transition-all transform active:scale-95 text-sm">${scoreBtnText}</button>` : '';
                } else {
                    // This is the Comp 1 card.
                    if (isAdmin || document.body.classList.contains('is-owner')) {
                        // In an invitational, locking a category sends its best to the Best Player final: there is nothing to declare.
                        if (competitionSettings.runComp2 && competitionSettings.type !== 'invitational' && (!state.comp2_declared || copyIsOld(groupKey, 2)) && !(competitionState[`${groupKey} (Comp 2)`]?.comp2_locked)) {
                            const btnText = state.comp2_declared ? 'Comp 1 has changed: declare Comp 2 again' : 'Declare Comp 2 based on Comp 1';
                            scoreFinalsHtml += `<button data-group-key="${groupKey}" class="declare-comp2-btn w-full bg-indigo-100 hover:bg-indigo-200 text-indigo-700 font-bold py-2 px-4 rounded-xl shadow-sm text-sm transition-colors mt-2">${btnText}</button>`;
                        }
                        if (competitionSettings.runComp3 && (!state.comp3_declared || copyIsOld(groupKey, 3)) && !(competitionState[`${groupKey} (Comp 3)`]?.comp3_locked)) {
                            scoreFinalsHtml += `<button data-group-key="${groupKey}" class="declare-comp3-btn w-full bg-emerald-100 hover:bg-emerald-200 text-emerald-700 font-bold py-2 px-4 rounded-xl shadow-sm text-sm transition-colors mt-2">${state.comp3_declared ? 'Comp 1 has changed: declare Comp 3 again' : 'Declare Comp 3 based on Comp 1'}</button>`;
                        }
                    }
                }

                let viewBtnHtml = `<button data-group-key="${groupKey}" class="view-comp1-btn w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 px-4 rounded-xl text-sm transition-all shadow-sm">${viewBtnText}</button>`;
                if (groupKey.endsWith('(Comp 2)') || groupKey.endsWith('(Comp 3)')) {
                    viewBtnHtml = '';
                }

                controlHtml = `
                    <div class="mt-4 flex flex-col gap-2">
                        ${formatBadge} 
                        ${viewBtnHtml}
                        ${scoreFinalsHtml}
                        ${(groupKey.endsWith('(Comp 2)') || groupKey.endsWith('(Comp 3)')) && isAdmin ? `<button data-group-key="${groupKey}" class="edit-finalists-btn mt-1 w-full text-blue-700 bg-blue-100 border border-blue-200 hover:bg-blue-200 font-bold py-2 px-4 rounded-xl text-xs transition-colors">Edit List</button>` : ''}
                        ${isAdmin ? `<button data-group-key="${groupKey}" class="unlock-btn mt-1 w-full text-white bg-slate-800 hover:bg-slate-900 font-bold py-2 px-4 rounded-xl text-xs transition-colors">Admin Unlock</button>` : ''}
                    </div>
                `;
            } else {
                controlHtml = `
                    <div class="mt-4 flex flex-col gap-2">
                        ${formatBadge}
                        ${canAccess ? `
                        <button data-group-key="${groupKey}" class="group-btn w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 px-4 rounded-xl shadow-md shadow-blue-100 transition-all transform active:scale-95 text-sm">${scoreBtnText}</button>
                        ` : `
                        <button data-group-key="${groupKey}" class="group-btn w-full bg-slate-100 hover:bg-slate-200 text-slate-500 font-bold py-2.5 px-4 rounded-xl shadow-sm text-sm">${viewBtnText}</button>
                        `}
                        ${lockButtonHtml}
                        ${(groupKey.endsWith('(Comp 2)') || groupKey.endsWith('(Comp 3)')) && isAdmin ? `<button data-group-key="${groupKey}" class="edit-finalists-btn mt-1 w-full text-blue-700 bg-blue-100 border border-blue-200 hover:bg-blue-200 font-bold py-2 px-4 rounded-xl text-xs transition-colors">Edit List</button>` : ''}
                    </div>
                `;
            }
        }

        let displayTitle = groupTitle(groupKey);
        if (groupKey.endsWith('(Comp 2)')) displayTitle = displayTitle.replace('(Comp 2)', '- All Round Individual Championship');
        if (groupKey.endsWith('(Comp 3)')) displayTitle = displayTitle.replace('(Comp 3)', '- Apparatus Championship');

        card.innerHTML = `
            <div>
                <div class="flex justify-between items-start mb-2">
                     <span class="font-bold text-lg text-slate-800 leading-tight">${displayTitle}</span>
                     <span class="text-[10px] font-bold px-2 py-1 rounded-full ${isLocked ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'} uppercase tracking-wide">${isLocked ? 'Finals' : 'Live'}</span>
                </div>
                <span class="text-xs font-medium text-slate-500">${/\(Comp [23]\)$/.test(groupKey) ? `${new Set(Object.values(state.qualifiers || {}).flat()).size} Finalists` : `${groupData.count} Athletes`}</span>
                <div class="flex gap-4">
                    ${addAthleteButton}
                    ${addTeamButton}
                </div>
            </div>
            ${controlHtml}`;
        groupSelectionDashboard.appendChild(card);
    });

    if (dbStateChanged && isBoss()) {
        saveStateToFirestore({ competitionState });
    }

    if (hasBestPlayerGroups && competitionSettings.type === 'invitational' && competitionSettings.runComp2) {
        bestPlayerSection.classList.remove('hidden');
    } else {
        bestPlayerSection.classList.add('hidden');
    }
}

// --- Running order & big-screen "live" controls (scoring pages) -------------
// competitionState[key].teamOrder = [team, …]   order teams perform in (big-screen panel follows it)
// competitionState[key].live = { team, athleteId|null, code, at }   what the category panel shows
const LIVE_APPS = { P: 'Pole', R: 'Rope', H: 'Hanging' };
const liveAppChoice = {};   // per category: apparatus the scorer is running (multi-apparatus groups)

function orderedTeams(stateKey, teams) {
    const order = competitionState[stateKey]?.teamOrder || [];
    const pos = (t) => { const i = order.indexOf(t); return i < 0 ? Infinity : i; };
    return [...new Set(teams)].sort((a, b) => (pos(a) - pos(b)) || (pos(a) === Infinity ? a.localeCompare(b, undefined, { numeric: true }) : 0));
}

function liveAppFor(stateKey, apps) {
    const l = competitionState[stateKey]?.live;
    if (!liveAppChoice[stateKey]) liveAppChoice[stateKey] = (l?.code && apps.includes(l.code)) ? l.code : apps[0];
    if (!apps.includes(liveAppChoice[stateKey])) liveAppChoice[stateKey] = apps[0];
    return liveAppChoice[stateKey];
}

function liveBarHtml(stateKey, apps) {
    if (!isAssignedScorer(stateKey.replace(' (Comp 2)', '').replace(' (Comp 3)', '')) && !isAssignedScorer(stateKey)) return '';
    const l = competitionState[stateKey]?.live;
    const who = l?.team ? (l.athleteId !== null && l.athleteId !== undefined
        ? `${Hub.esc(allAthletes.find(a => String(a.id) === String(l.athleteId))?.name || 'Athlete')} <span class="opacity-70">· ${Hub.esc(l.team)}${l.code ? ' · ' + LIVE_APPS[l.code] : ''}</span>`
        : `Team total: ${Hub.esc(l.team)}${l.code ? ' · ' + LIVE_APPS[l.code] : ''}`) : 'Running order (nothing live)';
    const app = apps.length > 1 ? `<label class="text-xs uppercase tracking-wider opacity-80">Apparatus <select data-live-app="${Hub.esc(stateKey)}">${apps.map(c => `<option value="${c}" ${liveAppFor(stateKey, apps) === c ? 'selected' : ''}>${LIVE_APPS[c]}</option>`).join('')}</select></label>` : '';
    return `<div class="om-live-bar"><div class="om-live-bar__now"><span class="om-label">On the big screen panel</span>${who}</div>${app}
        ${l?.team ? `<button data-live-clear="${Hub.esc(stateKey)}">Show running order</button>` : ''}</div>`;
}

/** Table rows grouped by team, in running order, with reorder + live buttons for scorers. */
function teamGroupedRowsHtml(stateKey, athletes, colCount, rowFn) {
    const canRun = isAssignedScorer(stateKey.replace(' (Comp 2)', '').replace(' (Comp 3)', '')) || isAssignedScorer(stateKey);
    const teams = orderedTeams(stateKey, athletes.map(a => a.team));
    const live = competitionState[stateKey]?.live;
    return teams.map((team, i) => {
        const members = athletes.filter(a => a.team === team);
        const t = Hub.esc(team), k = Hub.esc(stateKey);
        const isLiveTeam = live?.team === team && (live.athleteId === null || live.athleteId === undefined);
        const head = `<tr class="om-team-row" data-team="${t}"><td colspan="${colCount}"><div class="om-team-row__in">
            <span class="om-team-row__n">${i + 1}</span><span class="om-team-row__name">${t}</span>
            <span class="om-team-row__meta">${members.length} athlete${members.length === 1 ? '' : 's'}</span>
            ${canRun ? `<button class="om-ord-btn" title="Move team earlier" data-order-key="${k}" data-order-team="${t}" data-dir="-1" ${i === 0 ? 'disabled' : ''}>↑</button>
            <button class="om-ord-btn" title="Move team later" data-order-key="${k}" data-order-team="${t}" data-dir="1" ${i === teams.length - 1 ? 'disabled' : ''}>↓</button>
            <button class="om-live-btn ${isLiveTeam ? 'is-on' : ''}" data-live-key="${k}" data-live-team="${t}" title="Show this team's total on the big-screen panel">${isLiveTeam ? '● Team on screen' : 'Show team'}</button>` : ''}
        </div></td></tr>`;
        return head + members.map(rowFn).join('');
    }).join('');
}

function liveBtnHtml(stateKey, athlete, code = '') {
    const k = stateKey.replace(' (Comp 2)', '').replace(' (Comp 3)', '');
    if (!isAssignedScorer(k) && !isAssignedScorer(stateKey)) return '';
    const l = competitionState[stateKey]?.live;
    const on = l && String(l.athleteId) === String(athlete.id) && (!code || l.code === code);
    return `<button class="om-live-btn ${on ? 'is-on' : ''}" data-live-key="${Hub.esc(stateKey)}" data-live-team="${Hub.esc(athlete.team || '')}" data-live-id="${Hub.esc(athlete.id)}" ${code ? `data-live-code="${code}"` : ''} title="Show this athlete on the big-screen panel">${on ? '● Live' : '▶ Live'}</button>`;
}

function setLive(stateKey, live) {
    if (!competitionState[stateKey]) return;
    competitionState[stateKey].live = live ? { ...live, at: Date.now() } : null;
    saveStage(stateKey, 'live', competitionState[stateKey].live);
    refreshAllCalculationsAndDisplays();
}

function moveTeam(stateKey, team, dir, btn) {
    const tbody = btn?.closest('tbody');
    const current = [...(tbody?.querySelectorAll('.om-team-row') || [])].map(r => r.dataset.team);
    const order = current.length ? current : orderedTeams(stateKey, allAthletes.map(a => a.team));
    const i = order.indexOf(team), j = i + dir;
    if (i < 0 || j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    competitionState[stateKey].teamOrder = order;
    saveStage(stateKey, 'teamOrder', order);
    refreshAllCalculationsAndDisplays();
}

document.addEventListener('click', (e) => {
    const ord = e.target.closest('[data-order-key]');
    if (ord) { moveTeam(ord.dataset.orderKey, ord.dataset.orderTeam, Number(ord.dataset.dir), ord); return; }
    const clr = e.target.closest('[data-live-clear]');
    if (clr) { setLive(clr.dataset.liveClear, null); return; }
    const lb = e.target.closest('[data-live-key]');
    if (lb) {
        const key = lb.dataset.liveKey;
        const code = lb.dataset.liveCode || liveAppChoice[key] || competitionState[key]?.live?.code || '';
        const id = lb.dataset.liveId;
        const athlete = id !== undefined ? allAthletes.find(a => String(a.id) === String(id)) : null;
        setLive(key, { team: lb.dataset.liveTeam, athleteId: athlete ? athlete.id : null, code });
        // Calling an athlete opens their slip on the judges' phones.
        if (athlete && code && Judges.isDigital(competitionSettings)) Judges.openScore(currentCompetitionData, athlete, key.endsWith('(Comp 3)') ? 'comp3' : key.endsWith('(Comp 2)') || key.startsWith('Best Player') ? 'comp2' : 'comp1', code);
    }
});
document.addEventListener('change', (e) => {
    const sel = e.target.closest?.('[data-live-app]');
    if (!sel) return;
    const key = sel.dataset.liveApp;
    liveAppChoice[key] = sel.value;
    const l = competitionState[key]?.live;
    if (l?.team) setLive(key, { team: l.team, athleteId: l.athleteId ?? null, code: sel.value });
});

function buildGroupScoringPage(groupKey) {
    currentGroupKey = groupKey;

    let athletesInGroup;
    if (competitionSettings.type === 'invitational') {
        athletesInGroup = allAthletes.filter(a => {
            const app = a.apparatus ? a.apparatus.charAt(0).toUpperCase() + a.apparatus.slice(1).toLowerCase() : 'Unknown';
            return `${a.agegroup} / ${a.gender} / ${app}` === groupKey;
        });
    } else {
        athletesInGroup = allAthletes.filter(a => `${a.agegroup} / ${a.gender}` === groupKey);
    }

    const teams = ['All Teams', ...new Set(athletesInGroup.map(a => a.team).sort())];

    let showPole = true, showRope = true, showHang = true;
    if (athletesInGroup.length > 0) {
        if (competitionSettings.type === 'invitational') {
            const assignedApp = athletesInGroup[0].apparatus ? athletesInGroup[0].apparatus.toLowerCase() : '';
            showPole = assignedApp === 'pole';
            showRope = assignedApp === 'rope';
            showHang = assignedApp === 'hanging';
        } else {
            const a = athletesInGroup[0];
            const activeGroups = competitionSettings.groups || competitionSettings.registrationConfig?.groups || [];
            let matchedRule = activeGroups.find(g => {
                let agegroupStr = g.prefix === 'OPEN' ? 'OPEN' : `${g.prefix}-${g.limit}`;
                if (g.custom) agegroupStr += ` ${g.custom}`;
                return a.agegroup === agegroupStr && (!g.gender || a.gender === g.gender);
            });
            if (matchedRule) {
                showPole = matchedRule.p;
                showRope = matchedRule.r;
                showHang = matchedRule.h;
            } else {
                showHang = isHangingEligible(a);
            }
        }
    }

    const liveApps = [showPole && 'P', showRope && 'R', showHang && 'H'].filter(Boolean);
    if (liveApps.length) liveAppFor(groupKey, liveApps);

    pages.groupScoring.innerHTML = `
        <section class="bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-slate-100">
            <div class="flex flex-col md:flex-row justify-between items-center mb-6 gap-4">
                <div class="flex items-center gap-4 w-full md:w-auto">
                    <button class="back-to-dashboard-btn bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold py-2 px-4 rounded-xl flex items-center transition-colors">
                        <svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                        Back
                    </button>
                    <h3 class="text-xl font-bold text-slate-900">Scoring: ${groupTitle(groupKey)}</h3>
                </div>
                <div class="w-full max-w-xs">
                    <select id="group-filter-team" class="block w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-100">
                        ${teams.map(t => `<option>${t}</option>`).join('')}
                    </select>
                </div>
            </div>
            ${liveBarHtml(groupKey, liveApps)}
            <div class="max-h-[60vh] overflow-y-auto border border-slate-200 rounded-xl shadow-sm bg-white">
                <table class="w-full text-sm text-left text-slate-600">
                    <thead class="text-xs font-bold uppercase bg-slate-50 text-slate-500 sticky top-0 border-b border-slate-200 z-10 shadow-sm">
                        <tr>
                            <th class="px-6 py-4">Name</th><th class="px-6 py-4">Team</th>
                            ${showPole ? '<th class="px-4 py-4 text-center">Pole</th>' : ''}
                            ${showRope ? '<th class="px-4 py-4 text-center">Rope</th>' : ''}
                            ${showHang ? '<th class="px-4 py-4 text-center">Hanging</th>' : ''}
                        </tr>
                    </thead>
                    <tbody id="group-scoring-tbody" class="divide-y divide-slate-100">
                        ${teamGroupedRowsHtml(groupKey, athletesInGroup, 2 + liveApps.length, a => getAthleteRowHtml(a, 'comp1', competitionState[groupKey]?.phase !== 'comp1_scoring', showPole, showRope, showHang, groupKey))}
                    </tbody>
                </table>
            </div>
        </section>`;

    const filterEl = document.getElementById('group-filter-team');
    if (filterEl) {
        if (teams.includes(activeTeamFilter)) {
            filterEl.value = activeTeamFilter;
        } else {
            activeTeamFilter = 'All Teams';
            filterEl.value = 'All Teams';
        }
        applyTeamFilter(activeTeamFilter, '#group-scoring-tbody');
    }
}

function buildFinalsScoringPage(groupKey) {
    currentGroupKey = groupKey;
    const state = competitionState[groupKey];
    const isInvitational = competitionSettings.type === 'invitational';
    const isBestPlayerMode = groupKey.startsWith('Best Player');
    const isAdmin = document.body.classList.contains('is-admin');

    let actionButtonsHtml = '<div class="flex flex-wrap gap-3 mb-8 owner-controls">';

    if (!isBestPlayerMode) {
        if (groupKey.endsWith('(Comp 2)')) {
            if (!state.comp2_locked) {
                actionButtonsHtml += `<button data-group-key="${groupKey}" class="lock-comp2-btn bg-red-100 hover:bg-red-200 text-red-700 font-bold py-2 px-4 rounded-lg text-sm transition-colors">Lock Comp 2</button>`;
            } else if (isAdmin) {
                actionButtonsHtml += `<button data-group-key="${groupKey}" class="unlock-btn bg-slate-800 hover:bg-slate-900 text-white font-bold py-2 px-4 rounded-lg text-sm transition-colors">Admin Unlock</button>`;
            }
        } else if (groupKey.endsWith('(Comp 3)')) {
            if (!state.comp3_locked) {
                actionButtonsHtml += `<button data-group-key="${groupKey}" class="lock-comp3-btn bg-red-100 hover:bg-red-200 text-red-700 font-bold py-2 px-4 rounded-lg text-sm transition-colors">Lock Comp 3</button>`;
            } else if (isAdmin) {
                actionButtonsHtml += `<button data-group-key="${groupKey}" class="unlock-btn bg-slate-800 hover:bg-slate-900 text-white font-bold py-2 px-4 rounded-lg text-sm transition-colors">Admin Unlock</button>`;
            }
        }
    } else {
        if (!state.comp2_locked) {
            actionButtonsHtml += `<button data-group-key="${groupKey}" class="lock-comp2-btn bg-red-100 hover:bg-red-200 text-red-700 font-bold py-2 px-4 rounded-lg text-sm transition-colors">Lock Championship Scores</button>`;
        } else if (isAdmin) {
            actionButtonsHtml += `<button data-group-key="${groupKey}" class="unlock-btn bg-slate-800 hover:bg-slate-900 text-white font-bold py-2 px-4 rounded-lg text-sm transition-colors">Admin Unlock</button>`;
        }
    }

    actionButtonsHtml += '</div>';

    let comp2Html = '';
    if (groupKey.endsWith('(Comp 2)') || isBestPlayerMode) {
        const qualifiers = (state.qualifiers.comp2_all_round || []).map(id => allAthletes.find(a => a.id === id)).filter(Boolean);
        const title = (isInvitational || isBestPlayerMode) ? "Best Player Championship" : "Competition 2: All-Round Championship";

        let showPole = true, showRope = true, showHang = true;
        if (qualifiers.length > 0) {
            if (isInvitational && !isBestPlayerMode) {
                const assignedApp = qualifiers[0].apparatus ? qualifiers[0].apparatus.toLowerCase() : '';
                showPole = assignedApp === 'pole';
                showRope = assignedApp === 'rope';
                showHang = assignedApp === 'hanging';
            } else if (!isBestPlayerMode) {
                const a = qualifiers[0];
                const activeGroups = competitionSettings.groups || competitionSettings.registrationConfig?.groups || [];
                let matchedRule = activeGroups.find(g => {
                    let agegroupStr = g.prefix === 'OPEN' ? 'OPEN' : `${g.prefix}-${g.limit}`;
                    if (g.custom) agegroupStr += ` ${g.custom}`;
                    return a.agegroup === agegroupStr && (!g.gender || a.gender === g.gender);
                });
                if (matchedRule) {
                    showPole = matchedRule.p;
                    showRope = matchedRule.r;
                    showHang = matchedRule.h;
                } else {
                    showHang = isHangingEligible(a);
                }
            }
        }

        const comp2Apps = [showPole && 'P', showRope && 'R', showHang && 'H'].filter(Boolean);
        if (comp2Apps.length) liveAppFor(groupKey, comp2Apps);
        comp2Html = `
            <div class="mb-10">
                <h4 class="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2"><span class="w-1.5 h-6 bg-purple-500 rounded-full"></span>${title}</h4>
                ${liveBarHtml(groupKey, comp2Apps)}
                <div class="max-h-[60vh] overflow-y-auto border border-slate-200 rounded-xl bg-white shadow-sm">
                    <table class="w-full text-sm">
                        <thead class="text-xs font-bold uppercase bg-slate-50 text-slate-500 sticky top-0 border-b border-slate-200 z-10 shadow-sm">
                            <tr>
                                <th class="px-6 py-4 text-left">Name</th><th class="px-6 py-4 text-left">Team</th>
                                ${showPole ? '<th class="text-center px-4">Pole</th>' : ''}
                                ${showRope ? '<th class="text-center px-4">Rope</th>' : ''}
                                ${showHang ? '<th class="text-center px-4">Hanging</th>' : ''}
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100">${teamGroupedRowsHtml(groupKey, qualifiers, 2 + comp2Apps.length, a => getAthleteRowHtml(a, 'comp2', state.comp2_locked, showPole, showRope, showHang, groupKey))}</tbody>
                    </table>
                </div>
            </div>`;
    }

    let comp3Html = '';
    if (groupKey.endsWith('(Comp 3)') && !isBestPlayerMode) {
        const poleQuals = (state.qualifiers.comp3_pole || []).map(id => allAthletes.find(a => a.id === id)).filter(Boolean);
        const ropeQuals = (state.qualifiers.comp3_rope || []).map(id => allAthletes.find(a => a.id === id)).filter(Boolean);
        const hangingQuals = (state.qualifiers.comp3_hanging || []).map(id => allAthletes.find(a => a.id === id)).filter(Boolean);

        const c3Row = (a, code) => `<tr data-team="${a.team}" class="${String(competitionState[groupKey]?.live?.athleteId) === String(a.id) && competitionState[groupKey]?.live?.code === code ? 'is-live-row' : ''}"><td class="p-3 font-medium text-slate-700">${a.name}${liveBtnHtml(groupKey, a, code)}</td><td class="p-3 text-right">${createScoreButton(a, code, 'comp3', state.comp3_locked)}</td></tr>`;
        comp3Html = `
            <h4 class="text-lg font-bold text-slate-800 mb-4 mt-8 flex items-center gap-2"><span class="w-1.5 h-6 bg-emerald-500 rounded-full"></span>Competition 3: Individual Apparatus</h4>
            ${liveBarHtml(groupKey, [])}
            <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
                ${[['Pole', 'P', poleQuals], ['Rope', 'R', ropeQuals], ['Hanging', 'H', hangingQuals]]
        .filter(([title]) => !isInvitational || groupKey.endsWith(` / ${title} (Comp 3)`)) // an invitational category is one apparatus
        .map(([title, code, quals]) => `<div>
                    <h5 class="font-bold text-slate-600 mb-3 text-sm uppercase tracking-wide border-b pb-1">${title} Finalists</h5>
                    <div class="max-h-[60vh] overflow-y-auto border border-slate-200 rounded-xl bg-white shadow-sm"><table class="w-full text-sm"><tbody class="divide-y divide-slate-100">${quals.map(a => c3Row(a, code)).join('')}</tbody></table></div>
                </div>`).join('')}
            </div>
        `;
    }

    pages.finalsScoring.innerHTML = `
        <section class="bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-slate-100">
             <div class="flex items-center gap-4 mb-6">
                <button class="back-to-dashboard-btn bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold py-2 px-4 rounded-xl flex items-center transition-colors">
                    <svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                    Back
                </button>
                <h3 class="text-xl font-bold text-slate-900">Finals: ${groupTitle(groupKey)}</h3>
            </div>
            ${actionButtonsHtml}
            ${comp2Html}
            ${comp3Html}
        </section>`;
}

function getAthleteRowHtml(athlete, scoreType, isLocked = false, showPole = true, showRope = true, showHang = true, liveKey = null) {
    const editButton = `<button data-id="${athlete.id}" class="edit-athlete-btn ml-2 text-slate-400 hover:text-blue-600 transition-colors" title="Edit Athlete"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" style="pointer-events: none;"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path></svg></button>`;
    const deleteButton = `<button data-id="${athlete.id}" data-name="${athlete.name}" class="delete-athlete-btn ml-1 text-slate-400 hover:text-red-500 transition-colors" title="Delete Athlete"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" style="pointer-events: none;"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg></button>`;

    let isPole = true, isRope = true, isHang = isHangingEligible(athlete);

    if (competitionSettings.type === 'invitational') {
        const assignedApp = athlete.apparatus ? athlete.apparatus.toLowerCase() : '';
        isPole = assignedApp === 'pole';
        isRope = assignedApp === 'rope';
        isHang = assignedApp === 'hanging';
    } else {
        const activeGroups = competitionSettings.groups || competitionSettings.registrationConfig?.groups || [];
        let matchedRule = activeGroups.find(g => {
            let agegroupStr = g.prefix === 'OPEN' ? 'OPEN' : `${g.prefix}-${g.limit}`;
            if (g.custom) agegroupStr += ` ${g.custom}`;
            return athlete.agegroup === agegroupStr && (!g.gender || athlete.gender === g.gender);
        });
        if (matchedRule) {
            isPole = matchedRule.p;
            isRope = matchedRule.r;
            isHang = matchedRule.h;
        }
    }

    const baseGroupKey = currentGroupKey.replace(' (Comp 2)', '').replace(' (Comp 3)', '');
    const canEditPole = isAssignedScorer(baseGroupKey, 'Pole') || isAssignedScorer(currentGroupKey, 'Pole');
    const canEditRope = isAssignedScorer(baseGroupKey, 'Rope') || isAssignedScorer(currentGroupKey, 'Rope');
    const canEditHang = isAssignedScorer(baseGroupKey, 'Hanging') || isAssignedScorer(currentGroupKey, 'Hanging');

    const hangingButton = isHang
        ? createScoreButton(athlete, 'H', scoreType, isLocked || !canEditHang)
        : `<span class="text-slate-300 font-mono">-</span>`;

    const poleButton = isPole
        ? createScoreButton(athlete, 'P', scoreType, isLocked || !canEditPole)
        : `<span class="text-slate-300 font-mono">-</span>`;

    const ropeButton = isRope
        ? createScoreButton(athlete, 'R', scoreType, isLocked || !canEditRope)
        : `<span class="text-slate-300 font-mono">-</span>`;

    const pCell = showPole ? `<td class="px-4 py-4 text-center">${poleButton}</td>` : '';
    const rCell = showRope ? `<td class="px-4 py-4 text-center">${ropeButton}</td>` : '';
    const hCell = showHang ? `<td class="px-4 py-4 text-center">${hangingButton}</td>` : '';

    const live = liveKey ? competitionState[liveKey]?.live : null;
    const isLiveRow = live && String(live.athleteId) === String(athlete.id);
    return `
        <tr data-team="${athlete.team}" class="hover:bg-slate-50 transition-colors ${isLiveRow ? 'is-live-row' : ''}">
            <td class="px-6 py-4 font-medium text-slate-900 flex items-center">${athlete.name} <span class="owner-controls flex items-center">${editButton}${deleteButton}</span>${liveKey ? liveBtnHtml(liveKey, athlete) : ''}</td>
            <td class="px-6 py-4 text-slate-500">${athlete.team}</td>
            ${pCell}
            ${rCell}
            ${hCell}
        </tr>`;
}

function createScoreButton(athlete, eventType, scoreType, isLocked = false) {
    const longName = { 'P': 'Pole', 'R': 'Rope', 'H': 'Hanging' }[eventType] || eventType;
    let scoreData = athlete.scores?.[scoreType]?.[eventType] ?? athlete.scores?.[scoreType]?.[longName];
    
    const val = scoreData?.averageScore ?? scoreData;
    const isScored = val !== undefined && typeof Number(val) === 'number' && !isNaN(Number(val));
    let score = isScored ? Number(val).toFixed(3) : 'Score';
    
    if (!isScored && isLocked) {
        score = '0.000';
    }
    
    let buttonClass = isScored ? 'bg-green-100 text-green-700 hover:bg-green-200 border-green-200' : 'bg-blue-600 text-white hover:bg-blue-700 shadow-md shadow-blue-100 border-transparent';
    let disabledAttr = '';
    const isOwner = document.body.classList.contains('is-owner');
    const isAdmin = document.body.classList.contains('is-admin');

    const allowedAsScorer = isAssignedScorer(currentGroupKey);

    if (isLocked || (!isOwner && !isAdmin && !allowedAsScorer)) {
        buttonClass = isScored ? 'bg-green-50 text-green-700 border-transparent' : 'bg-slate-100 text-slate-400 border-transparent';
        buttonClass += ' cursor-default shadow-none';
        disabledAttr = 'disabled';
    }

    return `<button data-id="${athlete.id}" data-type="${eventType}" data-score-type="${scoreType}" class="score-btn font-bold py-1.5 px-4 rounded-lg text-sm border transition-all ${buttonClass}" ${disabledAttr}>${score}</button>${Judges.isDigital(competitionSettings) && Judging.isCopiedScore(athlete, scoreType, eventType) ? '<span class="jd-copied">Copied from Comp 1</span>' : ''}`;
}

function applyTeamFilter(selectedTeam, tbodyId) {
    const tbody = document.querySelector(tbodyId);
    if (!tbody) return;
    tbody.querySelectorAll('tr').forEach(row => {
        row.style.display = (selectedTeam === 'All Teams' || row.dataset.team === selectedTeam) ? '' : 'none';
    });
}

function updateAuthUI(user) {
    document.body.classList.remove('is-admin');
    // This also runs when the profile changes (a club's roster grows as it adds athletes). The organiser
    // of the open competition must stay the organiser, or what they are saving is silently dropped.
    document.body.classList.toggle('is-owner', !!user && !!currentCompetitionData && currentCompetitionData.ownerId === user.uid);

    if (adminUsersBtn) adminUsersBtn.style.display = 'none';
    if (adminTeamsBtn) adminTeamsBtn.style.display = 'none';
    if (adminArchiveBtn) adminArchiveBtn.style.display = 'none';
    if (adminBannerBtn) adminBannerBtn.style.display = 'none';
    if (adminPlayersBtn) adminPlayersBtn.style.display = 'none';
    if (adminInboxBtn) adminInboxBtn.style.display = 'none';

    if (user) {
        userEmailSpan.textContent = user.email;
        loginBtn.classList.add('hidden');
        logoutBtn.classList.remove('hidden');
        profileBtn.classList.remove('hidden');

        Clubs.watch();
        if (Clubs.current()) {
            createCompBtn.classList.remove('hidden');
            document.getElementById('lobby-action-buttons')?.classList.remove('hidden');
            document.getElementById('btn-team-upcoming')?.classList.remove('hidden');
            document.getElementById('btn-team-history')?.classList.remove('hidden');
            document.getElementById('btn-team-roster')?.classList.remove('hidden');
            document.getElementById('btn-player-scores')?.classList.add('hidden');
        } else if (userProfile && userProfile.role === 'player') {
            createCompBtn.classList.add('hidden');
            document.getElementById('lobby-action-buttons')?.classList.remove('hidden');
            document.getElementById('btn-team-upcoming')?.classList.add('hidden');
            document.getElementById('btn-team-history')?.classList.add('hidden');
            document.getElementById('btn-team-roster')?.classList.add('hidden');
            document.getElementById('btn-player-scores')?.classList.remove('hidden');
        } else if (userProfile && OFFICIAL_ROLES.includes(userProfile.role)) {
            createCompBtn.classList.remove('hidden');
        } else {
            createCompBtn.classList.add('hidden');
        }
        // Legacy quick-action row is replaced by the role desk (hub.js); keep it hidden.
        document.getElementById('lobby-action-buttons')?.classList.add('hidden');
        profileBtn.textContent = userProfile && OFFICIAL_ROLES.includes(userProfile.role) ? 'Profile' : (['team', 'coach'].includes(userProfile?.role) ? 'My Club' : 'My Record');

        if (user.email === ADMIN_EMAIL) {
            document.body.classList.add('is-admin');
            if (adminUsersBtn) adminUsersBtn.style.display = 'inline-block';
            if (adminTeamsBtn) adminTeamsBtn.style.display = 'inline-block';
            if (adminArchiveBtn) adminArchiveBtn.style.display = 'inline-block';
            if (adminBannerBtn) adminBannerBtn.style.display = 'inline-block';
            if (adminPlayersBtn) adminPlayersBtn.style.display = 'inline-block';
            if (adminInboxBtn) adminInboxBtn.style.display = 'inline-block';
            createCompBtn.classList.remove('hidden');
        }

        if (currentCompetitionId) {
            refreshAllCalculationsAndDisplays();
        }
    } else {
        Clubs.watch(); // stops following the last person's clubs
        Invites.watchInvites();
        userEmailSpan.textContent = 'Guest';
        loginBtn.classList.remove('hidden');
        logoutBtn.classList.add('hidden');
        profileBtn.classList.add('hidden');
        createCompBtn.classList.add('hidden');
    }
    if (pages.lobby.classList.contains('active')) Hub.renderHub();
    Judges.paintDesk();
}

/** Someone who is only a judge (or supervisor) uses the site without making a player, coach or club profile. */
async function enterWithoutProfile(user) {
    if (!Judges.onRoute(openingHash) && !Judges.onRoute() && !await Judges.skipsProfile()) return false;
    if (currentUser !== user) return true;
    updateAuthUI(user);
    listenForCompetitions(); openDeepLinkOnce();
    if (!document.querySelector('.page.active') || pages.login.classList.contains('active')) { if (!Judges.onRoute() && !currentCompetitionId) switchPage('lobby'); }
    loadingOverlay.style.display = 'none';
    return true;
}

/** Back from a judging page to where it was opened. */
function leaveJudging() {
    if (!currentCompetitionId) { switchPage('lobby'); listenForCompetitions(); return; }
    const to = judgingFrom || 'dashboard';
    if (to === 'groupScoring') buildGroupScoringPage(currentGroupKey);
    if (to === 'finalsScoring') buildFinalsScoringPage(currentGroupKey);
    switchPage(to);
    refreshAllCalculationsAndDisplays();
}

async function initializeAppWithAuth() {
    const app = initializeApp(__firebase_config);
    db = getFirestore(app);
    auth = getAuth(app);
    useLocalEmulators(db, auth);
    Accounts.initAccounts({
        db, appId: __app_id,
        getUser: () => currentUser,
        getProfile: () => userProfile,
        getCompetitions: () => competitions,
        isAdmin: () => !!currentUser && currentUser.email === ADMIN_EMAIL,
        onChange: () => renderUserDashboard(),
        getClaimedIds: PlayerIds.claimedIds,
        getClubUid: () => Clubs.current()?.uid,
        claimId: claimPlayerId
    });
    initPlayerTools();
    Scorebook.initScorebook({
        db, appId: __app_id,
        getUser: () => currentUser,
        isAdmin: () => !!currentUser && currentUser.email === ADMIN_EMAIL,
        scorerGroups: () => competitionSettings?.scorers?.[(currentUser?.email || '').toLowerCase()],
        notify: (text, kind) => window.omToast?.(text, kind),
        open: (id) => selectCompetition(id),
        close: () => selectCompetition(null)
    });
    Scorebook.mount();
    initHubContext();
    Judges.initJudging({
        db, appId: __app_id,
        getUser: () => currentUser,
        getProfile: () => userProfile,
        isAdmin: () => !!currentUser && currentUser.email === ADMIN_EMAIL,
        switchPage: (id) => switchPage(id),
        signIn: () => { openingHash = location.hash; switchPage('login'); },
        leave: leaveJudging,
        onRegistered: () => { document.getElementById('profile-judge-link').classList.add('hidden'); if (!competitions.length) listenForCompetitions(); },
        openComp: (id) => { if (id === currentCompetitionId) leaveJudging(); else { history.replaceState(null, '', location.pathname + location.search); selectCompetition(id); } },
        totals: totalsIn,
        hanging: isHangingEligible,
        setLive: (key, live, id) => { if (id === currentCompetitionId) setLive(key, live); else selectCompetition(id); },
        byHand: (comp, s) => { if (comp.id !== currentCompetitionId) { selectCompetition(comp.id); return; } openScoringModal(allAthletes.find(a => String(a.id) === s.athleteId), s.apparatus, s.stage, s); }
    });

    const bannerDocRef = doc(db, `/artifacts/${__app_id}/public/data/competitions`, 'global_settings');
    unsubscribeBanner = onSnapshot(bannerDocRef, (docSnap) => {
        if (docSnap.exists()) {
            const data = docSnap.data();
            if (data && data.bannerTexts) {
                bannerTexts = data.bannerTexts;
                startBannerRotation();
                if (bannerSettingsModal.classList.contains('active')) {
                    renderBannerSettingsList();
                }
            }
        }
    });

    onAuthStateChanged(auth, async user => {
        if (currentUser && currentUser.uid !== user?.uid) clearAccountScreens();
        currentUser = user;
        Judges.setUser(user);
        if (currentCompetitionId) watchPrivateConfig(currentCompetitionId);
        if (unsubscribeUser) {
            unsubscribeUser();
            unsubscribeUser = null;
        }

        if (user) {
            try {
                const emailForSync = user.email ? user.email.toLowerCase() : null;
                if (emailForSync) {
                    const preRegRef = doc(db, `/artifacts/${__app_id}/public/data/pre_registered_teams`, emailForSync);
                    const preRegSnap = await getDoc(preRegRef);

                    if (preRegSnap.exists()) {
                        const preRegData = preRegSnap.data();
                        const userDocRef = doc(db, `/artifacts/${__app_id}/public/data/users`, user.uid);
                        const userDocSnap = await getDoc(userDocRef);

                        const own = userDocSnap.exists() ? userDocSnap.data() : {};
                        if (own.role === 'team' && clubCaps(own.name) === clubCaps(preRegData.teamName)) {
                            await Clubs.change(user.uid, c => ({
                                roster: [...c.roster, ...(preRegData.roster || []).filter(n => !c.roster.some(p => p.name.toLowerCase() === n.name.toLowerCase()))]
                            }));
                            await deleteDoc(preRegRef);
                        } else if (own.role !== 'player' && !(await teamDocsNamed(preRegData.teamName)).length) {
                            // The admin set this club up for its coach: it becomes a club they run.
                            await Clubs.create(preRegData.teamName, preRegData.roster || []);
                            await deleteDoc(preRegRef);
                            preRegisteredClub = !own.role;
                        }
                    }

                    // A profile the admin made for this email before they signed up. (A club made for them is
                    // not copied: they run it as a coach, see clubs.js.)
                    const usersRef = collection(db, `/artifacts/${__app_id}/public/data/users`);
                    const qEmail = query(usersRef, where("email", "==", emailForSync));
                    const emailSnap = await getDocs(qEmail);

                    if (!emailSnap.empty) {
                        const matchedDocs = emailSnap.docs.filter(d => d.id !== user.uid && d.data().role !== 'team' && !d.data().mergedInto);
                        for (const matchedDoc of matchedDocs) {
                            const { isPlaceholder, ...dataToMove } = tidyUser(matchedDoc.data());

                            const realUserDoc = await getDoc(doc(db, `/artifacts/${__app_id}/public/data/users`, user.uid));
                            if (realUserDoc.exists()) continue; // their own profile stands
                            await setDoc(doc(db, `/artifacts/${__app_id}/public/data/users`, user.uid), dataToMove, { merge: true });

                            await deleteDoc(doc(db, `/artifacts/${__app_id}/public/data/users`, matchedDoc.id));
                        }
                    }
                }
            } catch (e) {
                console.error("Auth Migration Error:", e);
            } finally {
                loadingOverlay.style.display = 'none';
            }

            if (currentUser !== user) return; // somebody else signed in, or signed out, in the meantime
            let hadProfile = false;
            unsubscribeUser = onSnapshot(doc(db, `/artifacts/${__app_id}/public/data/users`, user.uid), async (userDocSnap) => {
                if (userDocSnap.exists()) {
                    if (!userDocSnap.metadata.hasPendingWrites && !userDocSnap.metadata.fromCache) hadProfile = true; // confirmed by the server
                    const before = userProfile?.role;
                    userProfile = tidyUser(userDocSnap.data());
                    await applyOfficialRole(user);
                    if (currentUser !== user) return;
                    if (OFFICIAL_ROLES.includes(before) && before !== userProfile.role) clearAccountScreens(); // the role was taken away

                    if (!userProfile.role && user.email !== ADMIN_EMAIL) {
                        if (await enterWithoutProfile(user)) return;
                        updateAuthUI(user);
                        if (!pages.profile.classList.contains('active')) {
                            switchPage('profile');
                            loadProfileForEditing();
                        }
                        loadingOverlay.style.display = 'none';
                    } else {
                        if (userProfile.role === 'player') {
                            autoLinkPlayerToTeam(user.email, user.uid, userProfile.team);
                        }
                        updateAuthUI(user);
                        listenForCompetitions(); openDeepLinkOnce();

                        if (pages.profile.classList.contains('active')) {
                            renderUserDashboard().catch(console.error);
                        } else if (registerCompId) {
                            checkRegistrationAccess(registerCompId);
                        } else if (pages.login.classList.contains('active')) {
                            switchPage('lobby');
                        }
                        loadingOverlay.style.display = 'none';
                    }
                } else {
                    if (!hadProfile && savedProfileOf === user.uid) return; // an answer from before the profile was saved
                    userProfile = null;
                    if (user.email === ADMIN_EMAIL) {
                        updateAuthUI(user);
                        listenForCompetitions(); openDeepLinkOnce();
                        if (!currentCompetitionId && !Judges.onRoute()) switchPage('lobby');
                    } else {
                        if (await enterWithoutProfile(user)) return;
                        updateAuthUI(user);
                        if (!pages.profile.classList.contains('active')) {
                            switchPage('profile');
                            loadProfileForEditing();
                        }
                    }
                    loadingOverlay.style.display = 'none';
                }
            });

        } else {
            userProfile = null;
            updateAuthUI(null);
            if (registerCompId) {
                checkRegistrationAccess(registerCompId);
            } else {
                switchPage('lobby');
                listenForCompetitions(); openDeepLinkOnce();
            }
            loadingOverlay.style.display = 'none';
        }
    });
}

// Lobby rebuilds on every competitions snapshot; while the profile is open the
// player's record re-renders instead, so newly linked/locked results show live.
function onCompetitionsUpdated() {
    if (registerCompId) return;
    if (!pages.profile.classList.contains('active')) buildLobby();
    // A club's statistics and history come from the same list. What the coach is typing stays.
    else if (userProfile && (userProfile.role === 'player' || (['team', 'coach'].includes(userProfile.role) && Clubs.current()))) renderUserDashboard().catch(console.error);
}

function listenForCompetitions() {
    let q;
    const compsRef = collection(db, `/artifacts/${__app_id}/public/data/competitions`);

    if (currentUser) {
        if (currentUser.email === ADMIN_EMAIL) {
            q = query(compsRef);
        } else {
            q = query(compsRef, where("ownerId", "==", currentUser.uid));
        }
    } else {
        q = query(compsRef, where("published", "==", true));
    }

    if (unsubscribeLobby) unsubscribeLobby();
    unsubscribeLobby = onSnapshot(q, (snapshot) => {
        try {
            competitions = snapshot.docs
                .map(d => compFrom(d))
                .filter(c => c.id !== 'global_settings');

            if (currentUser && currentUser.email !== ADMIN_EMAIL) {
                const pubQ = query(compsRef, where("published", "==", true));
                getDocs(pubQ).then(pubSnap => {
                    try {
                        const pubComps = pubSnap.docs.map(d => compFrom(d)).filter(c => c.id !== 'global_settings');
                        pubComps.forEach(pc => {
                            if (!competitions.find(c => c.id === pc.id)) competitions.push(pc);
                        });
                        onCompetitionsUpdated();
                        loadingOverlay.style.display = 'none';
                    } catch (err) {
                        console.error("Error building lobby UI:", err);
                    }
                }).catch(err => {
                    console.error("Error fetching published comps:", err);
                });
            } else {
                onCompetitionsUpdated();
                loadingOverlay.style.display = 'none';
            }
        } catch (err) {
            console.error("Error in onSnapshot:", err);
        }
    }, (error) => {
        console.error("Firestore permission error:", error);
    });
}

let currentCompetitionData = null;
function setCompUrl(competitionId) {
    const want = competitionId ? `?c=${encodeURIComponent(competitionId)}` : location.pathname;
    const now = new URLSearchParams(location.search).get('c');
    if ((now || null) !== (competitionId || null)) history.pushState({ c: competitionId || null }, '', want);
}
window.addEventListener('popstate', () => {
    const c = new URLSearchParams(location.search).get('c');
    if (c !== currentCompetitionId) selectCompetition(c || null, { fromHistory: true });
});

/** Stop following the open competition, so its live updates can't pull the user back to it. */
function leaveCompetition() {
    setCompUrl(null);
    Hub.closeDisplay();
    if (unsubscribeCompetition) unsubscribeCompetition();
    unsubscribeCompetition = null;
    currentCompetitionId = null;
    currentCompetitionData = null;
    watchPrivateConfig(null);
    document.body.classList.remove('is-owner');
}

// Before a competition is published only its organiser, its scorers and the admin may open it.
// Scorers are recognised by being able to read the private config; asked once per opening.
let scorerCheck = null;
async function canSeeUnpublished(competitionId, data) {
    if (!currentUser) return false;
    if (currentUser.email === ADMIN_EMAIL || currentUser.uid === data.ownerId) return true;
    scorerCheck ||= getDoc(privateConfigRef(competitionId)).then(s => s.exists(), e => e.code !== 'permission-denied'); // a lost connection must not shut a scorer out
    return scorerCheck;
}

function showUnpublished() {
    Hub.closeDisplay();
    pendingDisplay = null;
    currentCompetitionData = null;
    allAthletes = []; competitionSettings = {}; competitionState = {};
    document.body.classList.remove('is-owner');
    document.getElementById('unpublished-note').textContent = currentUser
        ? `You are signed in as ${currentUser.email}. The organiser and scorers can open it with their own account.`
        : 'If you are the organiser or a scorer, sign in to open it.';
    document.getElementById('unpublished-login-btn').classList.toggle('hidden', !!currentUser);
    if (!pages.unpublished.classList.contains('active')) switchPage('unpublished');
    loadingOverlay.style.display = 'none';
}
document.getElementById('unpublished-home-btn').addEventListener('click', () => selectCompetition(null));
document.getElementById('unpublished-login-btn').addEventListener('click', async () => {
    // Signs in without leaving the page, so the link's competition opens straight after.
    try { await signInWithPopup(auth, googleProvider()); }
    catch (e) { console.error(e); window.omToast?.(signInMessage(e), 'error'); }
});

/** Admin only: whose account the competition belongs to, by name and email instead of its id. */
const ownerNames = {};
async function showOwner(competitionId, data) {
    const box = document.getElementById('admin-organizer-info');
    const isAdmin = document.body.classList.contains('is-admin');
    box.classList.toggle('hidden', !isAdmin);
    if (!isAdmin) { box.textContent = ''; return; }
    const paint = (owner) => { box.innerHTML = `<div><dt>Organiser</dt><dd>${Hub.esc(data.organizerName || 'Not given')}</dd></div><div><dt>Owner account</dt><dd>${Hub.esc(owner)}</dd></div>`; };
    const id = data.ownerId;
    if (!ownerNames[id]) {
        if (id === currentUser.uid) ownerNames[id] = `you (${currentUser.email})`;
        else {
            paint(data.ownerEmail || 'loading…');
            try {
                const snap = await getDoc(doc(db, `/artifacts/${__app_id}/public/data/users`, id));
                const u = snap.exists() ? userFrom(snap) : {};
                ownerNames[id] = (u.name && u.email ? `${u.name} (${u.email})` : u.name || u.email) || data.ownerEmail || 'account no longer exists';
            } catch (e) { console.warn('Owner did not load', e); }
            if (competitionId !== currentCompetitionId) return;
        }
    }
    paint(ownerNames[id] || data.ownerEmail || 'could not be loaded');
}

function selectCompetition(competitionId, opts = {}) {
    scorerCheck = null;
    if (!opts.fromHistory) setCompUrl(competitionId);
    if (!competitionId) { Hub.closeDisplay(); currentCompetitionData = null; }
    currentCompetitionId = competitionId;
    if (unsubscribeCompetition) unsubscribeCompetition();
    watchPrivateConfig(competitionId);

    if (competitionId) {
        loadingOverlay.style.display = 'flex';
        activeTeamFilter = 'All Teams';

        const competitionDocRef = doc(db, `/artifacts/${__app_id}/public/data/competitions`, competitionId);
        unsubscribeCompetition = onSnapshot(competitionDocRef, async (docSnap) => {
            if (docSnap.exists()) {
                const data = compFrom(docSnap);
                if (!data.published) {
                    const allowed = await canSeeUnpublished(competitionId, data);
                    if (competitionId !== currentCompetitionId) return; // left while checking
                    if (!allowed) { showUnpublished(); return; }
                }
                currentCompetitionData = { ...data, id: competitionId };
                Hub.updateDisplay(currentCompetitionData);
                if (pendingDisplay) { const p = pendingDisplay; pendingDisplay = null; Hub.openDisplay(currentCompetitionData, p); }
                allAthletes = data.allAthletes || [];
                competitionSettings = data.competitionSettings || {};
                competitionState = data.competitionState || {};
                const digital = Judges.isDigital(competitionSettings);
                serverAthletes = JSON.parse(JSON.stringify(allAthletes));
                serverState = JSON.parse(JSON.stringify(competitionState));
                Judging.joinMarks(allAthletes, scoreMarks);
                document.getElementById('judges-btn').classList.toggle('hidden', !digital);
                applyPrivateConfig();

                // Admin scorebook competitions have their own screen (direct final scores, no judges).
                if (Scorebook.isScorebook(data)) {
                    document.body.classList.toggle('is-owner', !!currentUser && currentUser.uid === data.ownerId);
                    Scorebook.render({ ...data, id: competitionId });
                    if (document.querySelector('.page.active')?.id !== 'scorebook-page') switchPage('scorebook');
                    loadingOverlay.style.display = 'none';
                    return;
                }

                const isOwner = currentUser && currentUser.uid === data.ownerId;
                document.body.classList.toggle('is-owner', isOwner);

                dashboardTitle.textContent = data.name;
                setTitle('dashboard');
                dashboardImage.alt = data.imageUrl ? `Banner for ${data.name}` : '';
                dashboardImage.src = data.imageUrl || 'data:,';
                dashboardImage.classList.toggle('hidden', !data.imageUrl);

                const isPublished = data.published;
                publishToggleBtn.textContent = isPublished ? 'Unpublish' : 'Publish';
                publishToggleBtn.className = isPublished ? 'om-btn om-btn--ghost om-btn--sm' : 'om-btn om-btn--primary om-btn--sm';
                publishToggleBtn.title = isPublished ? 'Hide from the public home page' : 'Not public yet: publish to list it on the home page';

                let formatName = competitionSettings.code === 'old' ? 'Federation Format (Old Code of Points)' : 'Federation Format';
                if (competitionSettings.type === 'invitational') formatName = 'Invitational Format';

                let runningParts = [];
                if (competitionSettings.runComp1) runningParts.push('Comp 1');
                if (competitionSettings.runComp2) runningParts.push(competitionSettings.type === 'invitational' ? 'Best Player' : 'Comp 2');
                if (competitionSettings.runComp3) runningParts.push('Comp 3');

                competitionSummary.textContent = `${formatName} • ${runningParts.join(', ')}`;

                const activePageId = document.querySelector('.page.active')?.id;
                if (!['dashboard-page', 'group-scoring-page', 'finals-scoring-page'].includes(activePageId) && !Judges.onRoute()) {
                    switchPage('dashboard');
                }

                showOwner(competitionId, data);

                fetchAllTeamRosters();
                refreshPendingRegistrations();

                refreshAllCalculationsAndDisplays();
                loadingOverlay.style.display = 'none';
            } else {
                selectCompetition(null);
            }
        }, (err) => {
            console.error('Competition not readable', err);
            loadingOverlay.style.display = 'none';
            alert('This competition is private or no longer exists.');
            selectCompetition(null);
        });
    } else {
        currentCompetitionId = null;
        document.body.classList.remove('is-owner');
        switchPage('lobby');
    }
}

document.addEventListener('comp-card-click', (e) => {
    const compId = e.detail;
    const comp = competitions.find(c => c.id === compId);

    if (comp) {
        const isAdmin = currentUser && currentUser.email === ADMIN_EMAIL;
        const isOwner = currentUser && currentUser.uid === comp.ownerId;
        const sortDate = comp.startDate || comp.date;
        const isUpcoming = sortDate && sortDate > Hub.todayStr();

        if (isUpcoming && !isAdmin && !isOwner) {
            // Assigned scorers can read the private config; everyone else is told to wait.
            if (!currentUser) { alert("This competition hasn't started yet. Only the organizer, scorers and admins can view the dashboard."); return; }
            getDoc(privateConfigRef(compId)).then(() => selectCompetition(compId)).catch(() =>
                alert("This competition hasn't started yet. Only the organizer, scorers and admins can view the dashboard."));
            return;
        }
        selectCompetition(compId);
    }
});


// --- Listeners ---
document.body.addEventListener('change', (e) => {
    if (e.target.id === 'group-filter-team') {
        activeTeamFilter = e.target.value;
        applyTeamFilter(activeTeamFilter, '#group-scoring-tbody');
    }
});

document.body.addEventListener('click', async (e) => {
    const target = e.target;

    if (target.closest('#copy-reg-link-btn')) {
        const linkInput = document.getElementById('reg-public-link');
        const btn = document.getElementById('copy-reg-link-btn');

        if (!regEnableToggle.checked || !competitionSettings?.registrationConfig?.enabled) {
            alert("Registration is currently OFF or Unsaved. Please check the toggle and click 'Save Settings' before copying the link.");
            return;
        }

        try {
            await navigator.clipboard.writeText(linkInput.value);
            btn.textContent = 'Copied!';
            btn.classList.replace('bg-blue-600', 'bg-green-600');
            btn.classList.replace('hover:bg-blue-700', 'hover:bg-green-700');
            setTimeout(() => {
                btn.textContent = 'Copy';
                btn.classList.replace('bg-green-600', 'bg-blue-600');
                btn.classList.replace('hover:bg-green-700', 'hover:bg-blue-700');
            }, 2000);
        } catch (err) {
            linkInput.select();
            document.execCommand('copy');
            btn.textContent = 'Copied!';
            btn.classList.replace('bg-blue-600', 'bg-green-600');
            setTimeout(() => {
                btn.textContent = 'Copy';
                btn.classList.replace('bg-green-600', 'bg-blue-600');
            }, 2000);
        }
        return;
    }

    if (target.closest('#confirm-duplicates-btn')) {
        if (!pendingCSVState) return;
        const selects = document.querySelectorAll('.dup-action-select');
        const finalAthletesToAppend = [];

        selects.forEach(select => {
            const index = parseInt(select.dataset.index);
            const dup = pendingCSVState.duplicates[index];
            if (select.value === 'use_existing') {
                dup.parsedAthlete.name = dup.match.name;
                dup.parsedAthlete.dob = dup.match.dob;
                if (!dup.parsedAthlete.team && dup.match.teamName) dup.parsedAthlete.team = dup.match.teamName;
                finalAthletesToAppend.push(dup.parsedAthlete);
            } else {
                finalAthletesToAppend.push(dup.parsedAthlete);
                if (!pendingCSVState.teamRostersToSync[dup.team]) pendingCSVState.teamRostersToSync[dup.team] = [];
                pendingCSVState.teamRostersToSync[dup.team].push({ name: dup.parsedAthlete.name, dob: dup.dob });
            }
        });

        const mergedValid = [...pendingCSVState.validAthletes, ...finalAthletesToAppend];
        document.getElementById('duplicate-csv-modal').classList.remove('active');
        document.getElementById('import-csv-btn').textContent = "Finalizing...";
        finalizeCSVImport(mergedValid, pendingCSVState.uniqueGroupsMap, pendingCSVState.teamRostersToSync);
        pendingCSVState = null;
        return;
    }

    if (target.closest('#add-to-roster-btn')) {
        const btn = document.getElementById('add-to-roster-btn');
        const fname = personName(document.getElementById('new-roster-fname').value);
        const lname = personName(document.getElementById('new-roster-lname').value);
        const name = fname || lname ? `${fname} ${lname}`.trim() : '';
        const dob = document.getElementById('new-roster-dob').value;
        const email = document.getElementById('new-roster-email').value.trim().toLowerCase();
        const gender = document.getElementById('new-roster-gender').value;
        const errEl = document.getElementById('roster-error');

        if (!name || !dob) {
            errEl.textContent = "First/Last Name and Date of Birth are mandatory.";
            errEl.classList.remove('hidden');
            return;
        }

        const club = Clubs.current(), was = editingAthlete;
        if (!club) return;
        errEl.classList.add('hidden');
        btn.textContent = was ? "Updating..." : "Adding...";
        let problem = '';

        try {
            const saved = await Clubs.change(club.uid, c => {
                const athlete = { name, dob, gender, email }, at = was ? c.roster.findIndex(a => Clubs.samePerson(a, was)) : -1;
                problem = was && at < 0 ? 'This athlete is no longer on the roster.'
                    : c.roster.some((a, i) => i !== at && a.name.toLowerCase() === name.toLowerCase() && a.dob === dob) ? 'Player already exists in roster.' : '';
                if (problem) return null;
                return { roster: at < 0 ? [...c.roster, { ...athlete, addedAt: Date.now() }] : c.roster.map((a, i) => (i === at ? { ...a, ...athlete } : a)) };
            });
            if (problem) {
                document.getElementById('roster-error').textContent = problem;
                document.getElementById('roster-error').classList.remove('hidden');
                btn.textContent = was ? 'Update Player' : 'Add to Team';
                return;
            }
            editingAthlete = null;
            btn.textContent = 'Add to Team';
            await window.syncTeamRosterEmailsToCompetitions(club.name, saved.roster);

            document.getElementById('new-roster-fname').value = '';
            document.getElementById('new-roster-lname').value = '';
            document.getElementById('new-roster-dob').value = '';
            document.getElementById('new-roster-email').value = '';
            document.getElementById('new-roster-gender').value = 'Boys';

            // Re-render happens via onSnapshot in background
        } catch (e) {
            console.error('Roster', e);
            document.getElementById('roster-error').textContent = "Not saved. Check your connection and try again.";
            document.getElementById('roster-error').classList.remove('hidden');
            btn.textContent = was ? 'Update Player' : 'Add to Team';
        }
        return;
    }

    if (target.closest('#btn-team-upcoming')) {
        document.getElementById('lobby-dashboard-modal').classList.remove('hidden');
        document.getElementById('lobby-dashboard-title').textContent = "Upcoming Competitions & Entries";
        document.getElementById('lobby-dashboard-filters').classList.remove('hidden');
        document.getElementById('lobby-dashboard-modal').dataset.viewMode = 'upcoming-competitions';
        renderLobbyDashboard();
        return;
    }

    if (target.closest('#btn-team-history')) {
        document.getElementById('lobby-dashboard-modal').classList.remove('hidden');
        document.getElementById('lobby-dashboard-title').textContent = "Past Competition History";
        document.getElementById('lobby-dashboard-filters').classList.remove('hidden');
        document.getElementById('lobby-dashboard-modal').dataset.viewMode = 'team-history';
        renderLobbyDashboard();
        return;
    }

    if (target.closest('#btn-team-roster')) {
        document.getElementById('lobby-dashboard-modal').classList.remove('hidden');
        document.getElementById('lobby-dashboard-title').textContent = "Team Roster";
        document.getElementById('lobby-dashboard-filters').classList.add('hidden');
        document.getElementById('lobby-dashboard-modal').dataset.viewMode = 'team-roster';
        renderLobbyDashboard();
        return;
    }

    if (target.closest('#btn-player-scores')) {
        document.getElementById('lobby-dashboard-modal').classList.remove('hidden');
        document.getElementById('lobby-dashboard-title').textContent = "Past Competition Scores";
        document.getElementById('lobby-dashboard-filters').classList.remove('hidden');
        document.getElementById('lobby-dashboard-modal').dataset.viewMode = 'player-scores';
        delete document.getElementById('lobby-dashboard-modal').dataset.targetPlayer;
        renderLobbyDashboard();
        return;
    }

    if (target.closest('#close-lobby-dashboard-btn')) {
        document.getElementById('lobby-dashboard-modal').classList.add('hidden');
        return;
    }

    if (target.closest('#btn-apply-dash-filters')) {
        renderLobbyDashboard();
        return;
    }

    if (target.closest('#login-btn')) switchPage('login');
    if (target.closest('#logout-btn')) signOut(auth);
    if (target.closest('#profile-btn')) {
        switchPage('profile');
        loadProfileForEditing();
    }
    if (target.closest('#edit-profile-jump')) document.getElementById('profile-header-title').scrollIntoView({ block: 'center' });

    if (target.closest('#back-to-lobby-btn') || target.closest('#back-to-lobby-btn-setup') || target.closest('#back-to-lobby-btn-dash') || target.closest('.back-to-dashboard-btn')) {
        if (target.closest('#back-to-lobby-btn') || target.closest('#back-to-lobby-btn-setup') || target.closest('#back-to-lobby-btn-dash')) {
            selectCompetition(null);
        } else {
            switchPage('dashboard');
        }
    }
    if (target.closest('#create-comp-btn')) {
        switchPage('setup');
        competitionNameInput.value = '';
        organizerNameInput.value = clubOrMe()?.name || '';
        document.getElementById('competition-start-date').value = '';
        document.getElementById('competition-end-date').value = '';
        organizerPasscodeInput.value = '';
        setupError.classList.add('hidden');
        setupChampionships.reset();
        if (setupGroupsContainer) setupGroupsContainer.innerHTML = '';
        addSetupGroupRow();
        configureSetupForRole();
        validateSetup();
    }

    if (target.closest('#admin-archive-btn')) {
        showArchivedAdmin = !showArchivedAdmin;
        buildLobby();
    }

    if (target.closest('#admin-users-btn')) {
        loadAdminUsers();
        adminUsersModal.classList.add('active');
    }
    if (target.closest('#close-admin-users-btn')) {
        adminUsersModal.classList.remove('active');
    }

    if (target.closest('#admin-teams-btn')) {
        loadAdminTeams();
        document.getElementById('admin-teams-modal').classList.add('active');
    }
    if (target.closest('#close-admin-teams-btn')) {
        document.getElementById('admin-teams-modal').classList.remove('active');
    }

    if (target.closest('#admin-players-btn')) {
        loadAdminPlayers();
        document.getElementById('admin-players-modal').classList.add('active');
    }
    if (target.closest('#close-admin-players-btn')) {
        document.getElementById('admin-players-modal').classList.remove('active');
    }

    if (target.closest('#admin-inbox-btn')) {
        loadAdminInbox();
        document.getElementById('admin-inbox-modal').classList.add('active');
    }
    if (target.closest('#close-admin-inbox-btn')) {
        document.getElementById('admin-inbox-modal').classList.remove('active');
    }

    const delInboxBtn = target.closest('.delete-inbox-msg-btn');
    if (delInboxBtn) {
        if (confirm("Delete this message?")) {
            deleteDoc(doc(db, `/artifacts/${__app_id}/public/data/admin_inbox`, delInboxBtn.dataset.id)).then(() => loadAdminInbox());
        }
    }

    if (target.closest('#google-login-btn')) {
        loginError.textContent = '';
        loginError.classList.add('hidden');
        try {
            await signInWithPopup(auth, googleProvider());
        } catch (error) {
            console.error("Google Sign-in Error:", error);
            loginError.textContent = signInMessage(error);
            loginError.classList.remove('hidden');
        }
    }

    if (target.closest('#apple-login-btn')) {
        loginError.textContent = '';
        loginError.classList.add('hidden');
        try {
            const provider = new OAuthProvider('apple.com');
            provider.addScope('email');
            provider.addScope('name');
            await signInWithPopup(auth, provider);
        } catch (error) {
            console.error("Apple Sign-in Error:", error);
            loginError.textContent = signInMessage(error);
            loginError.classList.remove('hidden');
        }
    }

    if (target.closest('#admin-banner-btn')) {
        renderBannerSettingsList();
        bannerSettingsModal.classList.add('active');
    }
    if (target.closest('#add-banner-text-btn')) {
        const text = newBannerTextInput.value.trim();
        if (text) { bannerTexts.push(text); newBannerTextInput.value = ''; renderBannerSettingsList(); saveBannerSettings(); }
    }
    if (target.closest('#close-banner-modal')) bannerSettingsModal.classList.remove('active');

    if (target.closest('#setup-registration-btn')) {
        promptSecurityCode(() => {
            renderManageRegistrationModal();
            regSetupModal.classList.add('active');
        });
        return;
    }
    if (target.closest('#close-reg-setup-btn')) {
        regSetupModal.classList.remove('active');
        Invites.closeInvitePanel();
        return;
    }
    if (target.closest('.remove-setup-row-btn')) {
        const row = target.closest('.setup-group-row');
        row.remove();
        return;
    }

    if (target.closest('#import-entries-btn')) {
        importRegistrations();
        return;
    }

    // A scorebook has the same tools in its own header.
    const tool = target.closest('[data-comp-act]')?.dataset.compAct;
    if (tool === 'scorers' || target.closest('#manage-scorers-dash-btn')) {
        promptSecurityCode(() => {
            renderManageScorersModal();
            document.getElementById('manage-scorers-modal').classList.add('active');
        });
        return;
    }

    if (target.closest('#close-scorers-btn')) {
        document.getElementById('manage-scorers-modal').classList.remove('active');
        return;
    }

    if (target.closest('#add-scorer-btn')) {
        const emailInput = document.getElementById('new-scorer-email');
        const email = emailInput.value.trim().toLowerCase();
        if (!email) { alert("Please enter a valid email."); return; }

        const selectedGroups = Array.from(document.querySelectorAll('.scorer-group-cb:checked')).map(cb => cb.value);
        if (selectedGroups.length === 0) { alert("Please select at least one group."); return; }

        const scorers = { ...(competitionSettings?.scorers || {}), [email]: selectedGroups };

        savePrivateConfig({ scorers }).then((ok) => {
            if (!ok) return;
            emailInput.value = '';
            document.querySelectorAll('.scorer-group-cb').forEach(cb => cb.checked = false);
            renderScorersList();
        });
        return;
    }

    const removeScorerBtn = target.closest('.remove-scorer-btn');
    if (removeScorerBtn) {
        const email = removeScorerBtn.dataset.email;
        if (confirm(`Remove scorer ${email}?`)) {
            if (competitionSettings && competitionSettings.scorers) {
                const scorers = { ...competitionSettings.scorers };
                delete scorers[email];
                savePrivateConfig({ scorers }).then(() => {
                    renderScorersList();
                });
            }
        }
        return;
    }

    if (target.closest('#start-comp-btn') && !target.closest('#start-comp-btn').disabled) {
        const btn = target.closest('#start-comp-btn');
        btn.disabled = true;
        setupError.textContent = '';
        setupError.classList.add('hidden');

        try {
            const competitionName = competitionNameInput.value.trim();
            const organizerName = document.getElementById('organizer-name').value.trim();
            const startDate = document.getElementById('competition-start-date').value;
            const endDate = document.getElementById('competition-end-date').value;
            const passcode = organizerPasscodeInput.value.trim();

            let problem = endDate < startDate ? 'The end date is before the start date.' : checkSetupGroups(), championships = [];
            if (!problem) try { championships = setupChampionships.read(); } catch (e) { problem = e.message; }
            if (problem) {
                setupError.textContent = problem;
                setupError.classList.remove('hidden');
                document.getElementById('setup-hint').textContent = problem; // beside the button too
                window.omToast?.(problem, 'error');
                btn.disabled = false;
                return;
            }

            const compsRef = collection(db, `/artifacts/${__app_id}/public/data/competitions`);
            const q = query(compsRef, where("name", "==", competitionName));
            // Non-admins may not run this query under the list rule; fall back to the competitions they can see.
            const nameTaken = await getDocs(q).then(s => !s.empty)
                .catch(() => competitions.some(c => (c.name || '').trim().toLowerCase() === competitionName.toLowerCase()));

            if (nameTaken) {
                setupError.textContent = "A competition with this name already exists.";
                setupError.classList.remove('hidden');
                btn.disabled = false;
                return;
            }

            // Both federation modes run on the same scoring engine; the Old Code of Points only changes how judges mark.
            const compMode = competitionModeSelect.value;
            const compType = compMode === 'federation-old' ? 'federation' : compMode;

            const groupRows = document.querySelectorAll('.setup-group-row');
            const groupsToSave = [];
            groupRows.forEach(row => {
                const prefix = row.querySelector('.setup-prefix').value;
                const limit = parseInt(row.querySelector('.setup-limit').value);
                const gender = row.querySelector('.setup-gender').value;
                const custom = row.querySelector('.setup-custom').value.trim();
                const p = row.querySelector('.setup-p').checked;
                const r = row.querySelector('.setup-r').checked;
                const h = row.querySelector('.setup-h').checked;
                const comp2_qualifiers = parseInt(row.querySelector('.setup-comp2-qual').value) || 18;
                const comp3_qualifiers = parseInt(row.querySelector('.setup-comp3-qual').value) || 8;
                groupsToSave.push({ prefix, limit: prefix === 'OPEN' ? null : limit, gender, custom, p, r, h, comp2_qualifiers, comp3_qualifiers });
            });

            if (groupsToSave.length === 0) {
                setupError.textContent = "Please add at least one Age Group category.";
                setupError.classList.remove('hidden');
                btn.disabled = false;
                return;
            }

            let settings = {};
            const commonSettings = {
                teamSize: parseInt(teamMaxSizeInput.value) || 6,
                teamCount: parseInt(teamCountScoresInput.value) || 5,
                championships,
                groups: groupsToSave
            };

            if (compType === 'invitational') {
                settings = {
                    ...commonSettings,
                    type: compType,
                    runComp1: true,
                    runComp2: bestPlayerCheckbox.checked,
                    runComp3: document.getElementById('inv-comp3').checked,
                    bestPlayerCount: parseInt(bestPlayerQualifiersInput.value) || 1
                };
            } else {
                settings = {
                    ...commonSettings,
                    type: compType,
                    runComp1: document.getElementById('comp1').checked,
                    runComp2: document.getElementById('comp2').checked,
                    runComp3: document.getElementById('comp3').checked,
                    ...(compMode === 'federation-old' ? { code: 'old' } : {}) // no code saved means the new one
                };
            }

            if (document.getElementById('digital-judging-checkbox').checked) settings.judgingMode = 'judges';

            const state = {};
            groupsToSave.forEach(g => {
                let agegroupStr = g.prefix === 'OPEN' ? 'OPEN' : `${g.prefix}-${g.limit}`;
                if (g.custom) agegroupStr += ` ${g.custom}`;

                const defaultState = {
                    phase: 'comp1_scoring', qualifiers: {}, comp2_declared: false,
                    comp3_declared: false, comp2_locked: false, comp3_locked: false,
                    judgeFormat: 'standard', formatSubmitted: false
                };

                if (compType === 'invitational') {
                    if (g.p) state[`${agegroupStr} / ${g.gender} / Pole`] = JSON.parse(JSON.stringify(defaultState));
                    if (g.r) state[`${agegroupStr} / ${g.gender} / Rope`] = JSON.parse(JSON.stringify(defaultState));
                    if (g.h) state[`${agegroupStr} / ${g.gender} / Hanging`] = JSON.parse(JSON.stringify(defaultState));
                } else {
                    state[`${agegroupStr} / ${g.gender}`] = JSON.parse(JSON.stringify(defaultState));
                }
            });

            if (settings.type === 'invitational' && settings.runComp2) {
                const uniqueGenders = new Set(groupsToSave.map(g => g.gender));
                uniqueGenders.forEach(g => {
                    state[`Best Player - ${g}`] = {
                        phase: 'finals_scoring',
                        qualifiers: { comp2_all_round: [] },
                        comp2_declared: true,
                        comp3_declared: true,
                        comp2_locked: false,
                        comp3_locked: false,
                        judgeFormat: 'standard',
                        formatSubmitted: false
                    };
                });
            }

            const compLevel = document.getElementById('competition-level').value;
            let compState = placeName(document.getElementById('competition-territory-state').value, INDIA_STATES);
            let compDistrict = placeName(document.getElementById('competition-territory-district').value, Object.values(DISTRICTS).flat());
            if (!compState) compState = userProfile?.state || '';
            if (!compDistrict) compDistrict = userProfile?.district || '';
            // Associations can only create events inside their own territory.
            if (userProfile?.role === 'district_admin') { compState = userProfile.state || compState; compDistrict = userProfile.district || compDistrict; }
            if (userProfile?.role === 'state_admin') compState = userProfile.state || compState;

            const newComp = { name: competitionName, organizerName: organizerName, startDate: startDate, endDate: endDate, ownerId: currentUser.uid, createdAt: serverTimestamp(), allAthletes: [], competitionSettings: settings, competitionState: state, imageUrl: competitionImageBase64, published: publishCompCheckbox.checked, isArchived: false, isFeatured: false, level: compLevel, state: compState, district: compDistrict, mode: compMode, official: OFFICIAL_ROLES.includes(userProfile?.role) || currentUser.email === ADMIN_EMAIL, organizerRole: currentUser.email === ADMIN_EMAIL ? 'admin' : (userProfile?.role || '') };

            const newDocRef = await addDoc(collection(db, `/artifacts/${__app_id}/public/data/competitions`), newComp);
            // Passcode and scorers live in the private config doc, never in the public competition.
            await setDoc(privateConfigRef(newDocRef.id), { passcode, scorers: {}, scorerEmails: [] });
            window.omToast?.(newComp.published ? 'Competition created and published.' : 'Competition created. Press Publish when you want it on the home page.', 'ok');
            selectCompetition(newDocRef.id);
        } catch (error) {
            console.error("Error creating competition:", error);
            setupError.textContent = 'The competition was not created. Check your connection and try again.';
            setupError.classList.remove('hidden');
            btn.disabled = false;
        }
    }

    if (tool === 'edit' || target.closest('#edit-comp-btn')) {
        promptSecurityCode(() => {
            const comp = competitions.find(c => c.id === currentCompetitionId) || currentCompetitionData;
            if (!comp) return;
            document.getElementById('edit-comp-name').value = comp.name || '';
            document.getElementById('edit-comp-start-date').value = comp.startDate || comp.date || '';
            document.getElementById('edit-comp-end-date').value = comp.endDate || comp.date || '';
            const levelBox = document.getElementById('edit-comp-level'), level = comp.level || 'District';
            if (![...levelBox.options].some(o => o.value === level)) levelBox.add(new Option(level, level)); // an older scorebook level
            levelBox.value = level;
            // Associations keep their events inside their own territory.
            const lock = SETUP_RULES[userProfile?.role] || {};
            const isAdmin = currentUser?.email === ADMIN_EMAIL;
            [['edit-comp-state', comp.state, lock.lockState], ['edit-comp-district', comp.district, lock.lockDistrict]].forEach(([id, v, locked]) => {
                const el = document.getElementById(id);
                el.value = v || '';
                el.readOnly = !!locked && !isAdmin;
                el.classList.toggle('opacity-60', el.readOnly);
            });
            fillDistrictList(comp.state);

            // How marks are entered is fixed once a score exists.
            const digitalBox = document.getElementById('edit-digital-judging'), started = allAthletes.some(hasAnyScore);
            digitalBox.checked = Judges.isDigital(competitionSettings);
            digitalBox.disabled = started;
            digitalBox.closest('label').style.display = Scorebook.isScorebook(comp) ? 'none' : ''; // a scorebook has no judges
            document.getElementById('edit-digital-note').textContent = Scorebook.isScorebook(comp) ? '' : started ? "Fixed, because this competition already has scores." : "Leave this off if a scorer enters the judges' marks.";

            const book = Scorebook.isScorebook(comp), now = Accounts.championshipsOf(competitionSettings); // a scorebook has them in "Teams & groups"
            document.getElementById('edit-champ-box').hidden = book;
            editChampionships = book ? null : championshipEditor(document.getElementById('edit-championships'), {
                groups: () => (competitionSettings.groups || []).map(g => choice(g)), list: now,
                note: now.some(c => c.old) ? `Until now, the best ${Accounts.teamCountOf(competitionSettings)} scores of an age group counted, boys and girls together. If you change anything here, boys and girls count as separate age groups${competitionSettings.type === 'invitational' ? ', and a player\'s apparatus scores together take one place in the team' : ''}.` : ''
            });

            const preview = document.getElementById('edit-comp-image-preview');
            if (comp.imageUrl) {
                preview.src = comp.imageUrl;
                preview.classList.remove('hidden');
                editingCompImageBase64 = comp.imageUrl;
            } else {
                preview.src = '';
                preview.classList.add('hidden');
                editingCompImageBase64 = null;
            }

            document.getElementById('edit-comp-upload-error').textContent = '';
            document.getElementById('edit-comp-image-input').value = '';
            document.getElementById('edit-comp-modal').classList.add('active');
        });
    }

    if (target.closest('#cancel-comp-edit-btn')) {
        document.getElementById('edit-comp-modal').classList.remove('active');
    }

    if (target.closest('#save-comp-edit-btn')) {
        const name = document.getElementById('edit-comp-name').value.trim();
        const startDate = document.getElementById('edit-comp-start-date').value;
        const endDate = document.getElementById('edit-comp-end-date').value;
        const level = document.getElementById('edit-comp-level').value;
        if (!name || !startDate || !endDate) { alert('Please fill in the name and both dates.'); return; }
        if (endDate < startDate) { alert('Please choose an end date on or after the start date.'); return; }

        const wantsDigital = document.getElementById('edit-digital-judging').checked, wasDigital = Judges.isDigital(competitionSettings);
        if (wantsDigital && !wasDigital && competitionSettings.code === 'old' && (competitionSettings.groups || []).some(g => g.h)) { alert('The Old Code has no combination rules for hanging, so this competition needs a scorer to enter the marks.'); return; }
        const setting = wantsDigital !== wasDigital && !allAthletes.some(hasAnyScore) ? { judgingMode: wantsDigital ? 'judges' : 'manual' } : {};
        // Only when something was changed: an older competition keeps its result otherwise.
        if (editChampionships?.dirty) try { setting.championships = editChampionships.read(); } catch (e) { alert(e.message); return; }
        const saved = await saveStateToFirestore({
            ...(Object.keys(setting).length ? { competitionSettings: setting } : {}),
            name: name,
            startDate: startDate,
            endDate: endDate,
            date: startDate,
            level: level,
            state: placeName(document.getElementById('edit-comp-state').value, INDIA_STATES),
            district: placeName(document.getElementById('edit-comp-district').value, Object.values(DISTRICTS).flat()),
            imageUrl: editingCompImageBase64
        });
        if (!saved) return;
        window.omToast?.('Details saved.', 'ok');
        document.getElementById('edit-comp-modal').classList.remove('active');
    }

    const editRanksBtn = target.closest('.edit-ranks-btn');
    if (editRanksBtn) {
        editRanksGroupKey = editRanksBtn.dataset.group;
        const state = competitionState[editRanksGroupKey];
        document.getElementById('edit-ranks-group-name').textContent = groupTitle(editRanksGroupKey);

        const tbody = document.getElementById('edit-ranks-tbody');
        const athletes = allAthletes.filter(a => {
            if (competitionSettings.type === 'invitational' && editRanksGroupKey.startsWith('Best Player')) {
                return state.qualifiers?.comp2_all_round?.includes(a.id);
            } else if (competitionSettings.type === 'invitational') {
                const app = a.apparatus ? a.apparatus.charAt(0).toUpperCase() + a.apparatus.slice(1).toLowerCase() : 'Unknown';
                return `${a.agegroup} / ${a.gender} / ${app}` === editRanksGroupKey;
            } else {
                return `${a.agegroup} / ${a.gender}` === editRanksGroupKey;
            }
        });

        let scoreField = 'comp1_totalScore';
        if (competitionSettings.type === 'invitational' && editRanksGroupKey.startsWith('Best Player')) {
            scoreField = 'comp2_totalScore';
        } else if (competitionSettings.type !== 'invitational' && competitionSettings.runComp2 && state.phase === 'finals_scoring' && state.comp2_declared) {
            scoreField = 'comp2_totalScore';
        }

        // Automatic ranks (score, then tie-break, else shared) from the shared ranking function.
        const rankPhase = scoreField === 'comp2_totalScore' ? 'comp2' : 'comp1';
        const autoRows = Accounts.rankRows(athletes, a => a[scoreField], a => Accounts.phaseTieBreak(a, rankPhase, competitionSettings));
        const scoredAthletes = autoRows.map(r => r.a);
        const autoRank = new Map(autoRows.map(r => [r.a.id, r.rank]));

        tbody.innerHTML = scoredAthletes.map((a, i) => {
            const defaultRank = autoRank.get(a.id);
            const manualRank = (state.manualRanks && state.manualRanks[a.id]) ? state.manualRanks[a.id] : defaultRank;
            return `
                <tr>
                    <td class="px-4 py-2 font-medium">${a.name}</td>
                    <td class="px-4 py-2 text-right font-mono" data-score="${a[scoreField]}">${a[scoreField].toFixed(3)}</td>
                    <td class="px-4 py-2">
                        <input type="number" min="1" class="manual-rank-input w-full text-center border rounded p-1" data-id="${a.id}" data-auto="${defaultRank}" value="${manualRank}">
                    </td>
                </tr>
            `;
        }).join('');

        document.getElementById('edit-ranks-error').classList.add('hidden');
        document.getElementById('edit-ranks-modal').classList.add('active');
    }

    if (target.closest('#cancel-ranks-btn')) {
        document.getElementById('edit-ranks-modal').classList.remove('active');
    }

    if (target.closest('#save-ranks-btn')) {
        const inputs = document.querySelectorAll('.manual-rank-input');
        let valid = true;
        const ranksArray = [];

        inputs.forEach(input => {
            const row = input.closest('tr');
            const score = parseFloat(row.querySelector('td[data-score]').dataset.score);
            ranksArray.push({
                id: athIdFrom(input.dataset.id),
                score: score,
                rank: parseInt(input.value) || 1,
                auto: parseInt(input.dataset.auto) || 0
            });
        });

        for (let i = 1; i < ranksArray.length; i++) {
            const prev = ranksArray[i - 1];
            const curr = ranksArray[i];

            if (curr.score < prev.score && curr.rank <= prev.rank) {
                valid = false;
                document.getElementById('edit-ranks-error').textContent = `Validation failed: Score ${curr.score.toFixed(3)} cannot have rank ${curr.rank} if score ${prev.score.toFixed(3)} has rank ${prev.rank}.`;
                document.getElementById('edit-ranks-error').classList.remove('hidden');
                break;
            }
            if (curr.score === prev.score && curr.rank < prev.rank) {
                valid = false;
                document.getElementById('edit-ranks-error').textContent = `Validation failed: Equal scores must have equal ranks, or logically incremented.`;
                document.getElementById('edit-ranks-error').classList.remove('hidden');
                break;
            }
        }

        if (valid) {
            // Keep only ranks the admin changed; the rest are re-ranked around them automatically.
            const newManualRanks = {};
            ranksArray.forEach(item => {
                if (item.rank !== item.auto) newManualRanks[item.id] = item.rank;
            });

            const oldManualRanks = competitionState[editRanksGroupKey].manualRanks || {};
            const named = (m) => Object.entries(m).map(([id, r]) => `${allAthletes.find(a => String(a.id) === String(id))?.name || id}: ${r}`).join(', ') || 'automatic';
            competitionState[editRanksGroupKey].manualRanks = newManualRanks;
            if (await saveStateToFirestore({ competitionState })) {
                logChange('RANKS_EDITED', { category: editRanksGroupKey, oldValue: named(oldManualRanks), newValue: named(newManualRanks) });
            }
            document.getElementById('edit-ranks-modal').classList.remove('active');
            refreshAllCalculationsAndDisplays();
        }
    }

    const resetFormatBtn = target.closest('.admin-reset-format-btn');
    if (resetFormatBtn) {
        const groupKey = resetFormatBtn.dataset.groupKey;
        if (isFormatLocked(groupKey)) window.omToast?.('This category is locked. Unlock it before changing the judge format.', 'error');
        else if (confirm(`Admin Action: This will let you edit the format for ${groupTitle(groupKey)}. Proceed?`)) {
            competitionState[groupKey].formatSubmitted = false;
            const fmt = formatName(competitionState[groupKey].judgeFormat);
            saveStateToFirestore({ competitionState }).then(ok => ok &&
                logChange('FORMAT_REOPENED', { category: groupKey, oldValue: `${fmt} (confirmed)`, newValue: `${fmt} (open to change)` }));
            refreshAllCalculationsAndDisplays();
        }
    }

    const editFinalistsBtn = target.closest('.edit-finalists-btn');
    if (editFinalistsBtn) {
        editFinalistsGroupKey = editFinalistsBtn.dataset.groupKey;
        const state = competitionState[editFinalistsGroupKey];
        document.getElementById('edit-finalists-group-name').textContent = groupTitle(editFinalistsGroupKey);

        let athletesInGroup = [];
        if (editFinalistsGroupKey.startsWith('Best Player')) {
            const gender = editFinalistsGroupKey.split(' - ')[1];
            athletesInGroup = allAthletes.filter(a => a.gender === gender);
        } else {
            const baseGroupKey = editFinalistsGroupKey.replace(' (Comp 2)', '').replace(' (Comp 3)', '');
            if (competitionSettings.type === 'invitational') {
                athletesInGroup = allAthletes.filter(a => {
                    const app = a.apparatus ? a.apparatus.charAt(0).toUpperCase() + a.apparatus.slice(1).toLowerCase() : 'Unknown';
                    return `${a.agegroup} / ${a.gender} / ${app}` === baseGroupKey;
                });
            } else {
                athletesInGroup = allAthletes.filter(a => `${a.agegroup} / ${a.gender}` === baseGroupKey);
            }
        }
        athletesInGroup.sort((a, b) => a.name.localeCompare(b.name));

        const isComp3 = editFinalistsGroupKey.endsWith('(Comp 3)');

        if (isComp3) {
            const poleQuals = state.qualifiers?.comp3_pole || [];
            const ropeQuals = state.qualifiers?.comp3_rope || [];
            const hangQuals = state.qualifiers?.comp3_hanging || [];
            const boxes = [['Pole', 'pole', poleQuals], ['Rope', 'rope', ropeQuals], ['Hanging', 'hang', hangQuals]]
                .filter(([title]) => competitionSettings.type !== 'invitational' || editFinalistsGroupKey.endsWith(` / ${title} (Comp 3)`));

            document.getElementById('edit-finalists-list').innerHTML = athletesInGroup.map(a => `
                <div class="p-3 border-b border-slate-100 hover:bg-slate-50 transition-colors">
                    <div class="font-bold text-sm text-slate-800 mb-2">${a.name} <span class="text-xs text-slate-400 font-normal">(${a.team})</span></div>
                    <div class="flex gap-4">
                        ${boxes.map(([title, cls, quals]) => `<label class="flex items-center cursor-pointer text-xs font-medium text-slate-600"><input type="checkbox" class="finalist-cb-${cls} w-3.5 h-3.5 text-emerald-600 rounded mr-1.5" value="${a.id}" ${quals.includes(a.id) ? 'checked' : ''}> ${title}</label>`).join('')}
                    </div>
                </div>
            `).join('');
        } else {
            const currentQualifiers = state.qualifiers?.comp2_all_round || [];
            document.getElementById('edit-finalists-list').innerHTML = athletesInGroup.map(a => `
                <label class="flex items-center p-2 hover:bg-slate-100 rounded cursor-pointer border border-transparent hover:border-slate-200">
                    <input type="checkbox" class="finalist-checkbox w-4 h-4 text-purple-600 rounded mr-3" value="${a.id}" ${currentQualifiers.includes(a.id) ? 'checked' : ''}>
                    <span class="text-sm font-medium text-slate-700">${a.name} <span class="text-xs text-slate-400">(${a.team})</span></span>
                </label>
            `).join('');
        }

        document.getElementById('edit-finalists-modal').classList.add('active');
    }

    if (target.closest('#cancel-finalists-btn')) {
        document.getElementById('edit-finalists-modal').classList.remove('active');
    }

    if (target.closest('#save-finalists-btn')) {
        const isComp3 = editFinalistsGroupKey.endsWith('(Comp 3)');
        const state = competitionState[editFinalistsGroupKey];

        if (isComp3) {
            const pQuals = [], rQuals = [], hQuals = [];
            document.querySelectorAll('.finalist-cb-pole:checked').forEach(cb => pQuals.push(athIdFrom(cb.value)));
            document.querySelectorAll('.finalist-cb-rope:checked').forEach(cb => rQuals.push(athIdFrom(cb.value)));
            document.querySelectorAll('.finalist-cb-hang:checked').forEach(cb => hQuals.push(athIdFrom(cb.value)));

            state.qualifiers.comp3_pole = pQuals;
            state.qualifiers.comp3_rope = rQuals;
            state.qualifiers.comp3_hanging = hQuals;

            const baseGroupKey = editFinalistsGroupKey.replace(' (Comp 3)', '');
            if (competitionState[baseGroupKey]) {
                competitionState[baseGroupKey].qualifiers.comp3_pole = pQuals;
                competitionState[baseGroupKey].qualifiers.comp3_rope = rQuals;
                competitionState[baseGroupKey].qualifiers.comp3_hanging = hQuals;
            }

            [...pQuals, ...rQuals, ...hQuals].forEach(id => {
                const ath = allAthletes.find(a => a.id === id);
                if (ath && !ath.scores.comp3) ath.scores.comp3 = {};
            });

        } else {
            const checkboxes = document.querySelectorAll('.finalist-checkbox:checked');
            const newQualifiers = Array.from(checkboxes).map(cb => athIdFrom(cb.value));

            state.qualifiers.comp2_all_round = newQualifiers;

            const baseGroupKey = editFinalistsGroupKey.replace(' (Comp 2)', '');
            if (competitionState[baseGroupKey]) {
                competitionState[baseGroupKey].qualifiers.comp2_all_round = newQualifiers;
            }

            newQualifiers.forEach(id => {
                const ath = allAthletes.find(a => a.id === id);
                if (ath && !ath.scores.comp2) ath.scores.comp2 = {};
            });
        }

        await saveStateToFirestore({ competitionState, allAthletes });
        document.getElementById('edit-finalists-modal').classList.remove('active');
        refreshAllCalculationsAndDisplays();
    }

    // --- Admin Edit User Modal Listeners ---
    const adminEditUserBtn = target.closest('.admin-edit-user-btn');
    if (adminEditUserBtn) {
        const uid = adminEditUserBtn.dataset.uid;
        const u = allUsersList.find(x => x.uid === uid);
        if (u) {
            const parts = (u.name || '').split(' ');
            document.getElementById('admin-edit-user-id').value = u.uid;
            document.getElementById('admin-edit-user-fname').value = parts[0] || '';
            document.getElementById('admin-edit-user-lname').value = parts.slice(1).join(' ') || '';
            document.getElementById('admin-edit-user-role').value = u.role || 'player';
            document.getElementById('admin-edit-user-email').value = u.email || '';
            document.getElementById('admin-edit-user-gender').value = u.gender || '';
            document.getElementById('admin-edit-user-mobile').value = u.mobile || '';
            document.getElementById('admin-edit-user-dob').value = u.dob || '';
            const teamSel = document.getElementById('admin-edit-user-team');
            const teamNames = new Set(allUsersList.filter(x => x.role === 'team' && x.name).map(x => x.name));
            if (u.team) teamNames.add(u.team); // keep the current team selectable so saving never clears it
            teamSel.innerHTML = '<option value="">Select Team...</option>' +
                [...teamNames].sort().map(t => `<option value="${Hub.esc(t)}">${Hub.esc(t)}</option>`).join('');
            teamSel.value = u.team || '';
            document.getElementById('admin-edit-user-address').value = u.address || '';

            adminEditUserModal.classList.add('active');
        }
    }

    if (target.closest('#admin-edit-user-cancel')) {
        adminEditUserModal.classList.remove('active');
    }

    if (target.closest('#admin-edit-user-save')) {
        const uid = document.getElementById('admin-edit-user-id').value;
        const btn = document.getElementById('admin-edit-user-save');
        btn.textContent = 'Saving...';
        btn.disabled = true;

        // This form also edits clubs, whose names are in capitals.
        const typed = `${document.getElementById('admin-edit-user-fname').value} ${document.getElementById('admin-edit-user-lname').value}`.trim();
        const name = document.getElementById('admin-edit-user-role').value === 'team' ? clubCaps(typed) : personName(typed);

        const updatedData = {
            name: name,
            role: document.getElementById('admin-edit-user-role').value,
            gender: document.getElementById('admin-edit-user-gender').value,
            mobile: document.getElementById('admin-edit-user-mobile').value.trim(),
            dob: document.getElementById('admin-edit-user-dob').value,
            aadhar: deleteField(),
            team: document.getElementById('admin-edit-user-team').value.trim(),
            address: document.getElementById('admin-edit-user-address').value.trim()
        };

        try {
            await setDoc(doc(db, `/artifacts/${__app_id}/public/data/users`, uid), updatedData, { merge: true });
            const uIndex = allUsersList.findIndex(x => x.uid === uid);
            if (uIndex > -1) {
                allUsersList[uIndex] = { ...allUsersList[uIndex], ...updatedData, aadhar: undefined };
            }
            renderAdminUsers();
            adminEditUserModal.classList.remove('active');
        } catch (e) {
            console.error(e);
            alert("Error updating user.");
        } finally {
            btn.textContent = 'Save Details';
            btn.disabled = false;
        }
    }

    // --- Admin Edit TEAM Link Listeners ---
    const deleteAdminTeamBtn = target.closest('.delete-admin-team-btn');
    if (deleteAdminTeamBtn) {
        deleteAdminTeam(deleteAdminTeamBtn.dataset.uid, deleteAdminTeamBtn.dataset.name);
    }

    const confirmClubBtn = target.closest('[data-confirm-club]');
    if (confirmClubBtn) {
        const club = adminTeamsList.find(x => x.uid === confirmClubBtn.dataset.confirmClub);
        if (club && confirm(`Confirm ${club.name}, run by ${Clubs.headEmail(club) || 'nobody yet'}? Players can then send this club their date of birth, and it can approve past results under its name.`)) try {
            await updateDoc(doc(db, `/artifacts/${__app_id}/public/data/users`, club.uid), { confirmed: true });
            club.confirmed = true; paintAdminTeams(); window.omToast?.(`${club.name} is confirmed.`, 'ok');
        } catch (e) { saveFailed(e); }
    }

    const adminEditTeamBtn = target.closest('.edit-admin-team-btn');
    if (adminEditTeamBtn) {
        const uid = adminEditTeamBtn.dataset.uid;
        const t = adminTeamsList.find(x => x.uid === uid);
        if (t) {
            try {
                if (Roster.isOld(t)) await Roster.movePrivate(uid);
                const now = tidyUser((await getDoc(doc(db, `/artifacts/${__app_id}/public/data/users`, uid))).data());
                delete t.roster; delete t.pendingRequests;
                Object.assign(t, (await Roster.whole([{ ...now, uid }]))[0]);
            } catch (e) {
                console.error('Club did not open', e);
                window.omToast?.(`${t.name} did not open. Check your connection and try again.`, 'error');
                return;
            }
            document.getElementById('admin-team-edit-title').textContent = `Edit Team: ${t.name}`;
            document.getElementById('admin-team-edit-name').value = t.name;
            document.getElementById('admin-team-edit-email').value = Clubs.headEmail(t);
            const others = t.coachEmails || [], asked = (t.coachRequests || []).map(r => r.email);
            document.getElementById('admin-team-edit-help').textContent = ['The head coach runs the club and decides which other coaches have access.', others.length && `Other coaches: ${others.join(', ')}.`, asked.length && `Asked to join: ${asked.join(', ')}.`].filter(Boolean).join(' ');
            document.getElementById('admin-team-edit-email').dataset.uid = uid;

            const rosterUl = document.getElementById('admin-team-edit-roster');
            if (t.roster && t.roster.length > 0) {
                rosterUl.innerHTML = t.roster.map((r, i) => `
                    <li class="flex items-center gap-2 p-2 border-b border-slate-100">
                        <input type="text" class="admin-roster-name flex-grow border border-slate-300 rounded p-1 text-sm" value="${r.name}">
                        <input type="date" class="admin-roster-dob w-28 border border-slate-300 rounded p-1 text-sm text-slate-600" value="${r.dob || ''}">
                        <input type="email" class="admin-roster-email w-40 border border-slate-300 rounded p-1 text-sm text-slate-600" value="${r.email || ''}" placeholder="Email (For Sync)">
                        <button onclick="deleteAdminRosterPlayer(${js(uid, i)})" class="text-red-500 hover:text-red-700 font-bold px-2">&times;</button>
                    </li>
                `).join('');
            } else {
                rosterUl.innerHTML = '<li class="p-2 text-slate-400 italic text-xs">No roster members yet.</li>';
            }
            document.getElementById('admin-team-edit-modal').classList.add('active');
        }
    }

    if (target.closest('#admin-team-edit-cancel')) {
        document.getElementById('admin-team-edit-modal').classList.remove('active');
    }

    if (target.closest('#admin-team-edit-save')) {
        const emailInput = document.getElementById('admin-team-edit-email');
        const nameInput = document.getElementById('admin-team-edit-name');
        const uid = emailInput.dataset.uid;
        const newEmail = emailInput.value.trim().toLowerCase();
        const newName = clubCaps(nameInput.value);

        // extract roster changes
        const t = adminTeamsList.find(x => x.uid === uid);
        if (!t || !newName) { window.omToast?.(t ? 'Enter the name of the team.' : 'This team is no longer in the list. Close this window and open it again.', 'error'); return; }
        const rosterUl = document.getElementById('admin-team-edit-roster');
        const updatedRoster = [];
        if (t && t.roster) {
            const rows = rosterUl.querySelectorAll('li');
            rows.forEach((row, i) => {
                const nameInput = row.querySelector('.admin-roster-name');
                const dobInput = row.querySelector('.admin-roster-dob');
                const pEmailInput = row.querySelector('.admin-roster-email');
                if (nameInput && dobInput) {
                    updatedRoster.push({
                        ...t.roster[i],
                        name: personName(nameInput.value),
                        dob: dobInput.value,
                        email: pEmailInput ? pEmailInput.value.trim().toLowerCase() : ''
                    });
                }
            });
        }

        try {
            // A new head coach takes over: they leave the list of other coaches and of requests.
            const newHead = newEmail && newEmail !== Clubs.headEmail(t) ? {
                headEmail: newEmail, headCoachName: '',
                coachEmails: (t.coachEmails || []).filter(x => x !== newEmail), coachRequests: (t.coachRequests || []).filter(r => (r.email || '').toLowerCase() !== newEmail)
            } : {};
            await Clubs.change(uid, c => ({ ...newHead, name: newName, roster: c.roster.map(r => { const u = updatedRoster.find(x => x.k === r.k); return u ? { ...r, name: u.name, dob: u.dob, email: u.email } : r; }) }));
            const tIndex = adminTeamsList.findIndex(x => x.uid === uid);
            if (tIndex > -1) {
                Object.assign(adminTeamsList[tIndex], newHead);
                adminTeamsList[tIndex].name = newName;
                adminTeamsList[tIndex].roster = updatedRoster;
            }

            paintAdminTeams();

            // Automatically sync the newly defined emails to the actual global comp arrays
            for (let player of updatedRoster) {
                if (player.email) {
                    await window.autoSyncPlayerGlobals(player.email, player.name, newName);
                }
            }

            document.getElementById('admin-team-edit-modal').classList.remove('active');
        } catch (e) {
            console.error(e);
            alert("Error updating team.");
        }
    }

    const restoreCompBtn = target.closest('.restore-comp-btn');
    if (restoreCompBtn) {
        e.stopPropagation();
        if (confirm("Restore this competition?")) {
            const id = restoreCompBtn.dataset.id;
            await setDoc(doc(db, `/artifacts/${__app_id}/public/data/competitions`, id), { isArchived: false }, { merge: true }).catch(saveFailed);
        }
    }

    const permDeleteBtn = target.closest('.perm-delete-btn');
    if (permDeleteBtn) {
        e.stopPropagation();
        if (confirm("Permanently delete this competition and every club registration sent to it? This CANNOT be undone.")) {
            const id = permDeleteBtn.dataset.id;
            try {
                // Registrations first, so a competition is never deleted while its entries stay behind.
                const regs = await getDocs(query(collection(db, `/artifacts/${__app_id}/public/data/registrations`), where('competitionId', '==', id)));
                await Promise.all(regs.docs.map(d => deleteDoc(d.ref)));
                await Invites.deleteInvites(id);
                // Then who scored and judged it, and the marks. A panel with marks stays, as the record of who judged.
                const compPath = `/artifacts/${__app_id}/public/data/competitions/${id}`;
                const panels = await getDocs(query(collection(db, `${compPath}/panels`), where('marked', '==', false)));
                await Promise.all(panels.docs.map(d => deleteDoc(d.ref)));
                for (const part of ['judging', 'scores', 'dobs', 'config']) await deleteDoc(doc(db, `${compPath}/private/${part}`));
                // The id goes on the list of used ids in the same step, so nobody can take it over with a competition of their own.
                const batch = writeBatch(db);
                batch.set(doc(db, `/artifacts/${__app_id}/public/data/deleted_competitions`, id), { by: currentUser.uid, at: serverTimestamp() });
                batch.delete(doc(db, `/artifacts/${__app_id}/public/data/competitions`, id));
                await batch.commit();
                window.omToast?.(`Competition deleted, with ${regs.size} registration${regs.size === 1 ? '' : 's'}.`, 'ok');
            } catch (err) {
                console.error('Permanent delete failed', err);
                window.omToast?.('The competition was not fully deleted. Try again.', 'error');
            }
        }
    }

    const featureBtn = target.closest('.toggle-feature-btn');
    if (featureBtn) {
        e.stopPropagation();
        const id = featureBtn.dataset.id;
        const isFeat = featureBtn.dataset.featured === 'true';
        await setDoc(doc(db, `/artifacts/${__app_id}/public/data/competitions`, id), { isFeatured: !isFeat }, { merge: true }).catch(saveFailed);
    }

    const deleteLobbyBtn = target.closest('.delete-comp-lobby-btn');
    if (deleteLobbyBtn) {
        e.stopPropagation();
        alert("Open the competition and choose 'Archive' at the top right to remove it from the site.");
    }

    const viewBtn = target.closest('.view-comp-btn');
    if (viewBtn) {
        e.stopPropagation();
        // Same check as clicking the card: upcoming competitions open only for their organiser and scorers.
        document.dispatchEvent(new CustomEvent('comp-card-click', { detail: viewBtn.dataset.id }));
    }

    const viewComp1Btn = target.closest('.view-comp1-btn');
    if (viewComp1Btn) {
        const groupKey = viewComp1Btn.dataset.groupKey;
        buildGroupScoringPage(groupKey); switchPage('groupScoring');
    }

    const groupBtn = target.closest('.group-btn');
    if (groupBtn) {
        const groupKey = groupBtn.dataset.groupKey;
        const state = competitionState[groupKey];
        if (state.phase === 'comp1_scoring' && stageOfCard(groupKey) === 'comp1') {
            buildGroupScoringPage(groupKey); switchPage('groupScoring');
        } else {
            buildFinalsScoringPage(groupKey); switchPage('finalsScoring');
        }
    }

    const unlockBtn = target.closest('.unlock-btn');
    if (unlockBtn) {
        const groupKey = unlockBtn.dataset.groupKey;
        if (confirm(`Admin Action: Unlock scoring for ${groupTitle(groupKey)}?`)) {
            const s = competitionState[groupKey], stage = stageOfCard(groupKey);
            const before = stage !== 'comp1' ? stage.replace('comp', 'Comp ') : [s.phase !== 'comp1_scoring' && 'Comp 1', s.comp2_locked && 'Comp 2', s.comp3_locked && 'Comp 3'].filter(Boolean).join(', ') || 'none';
            if (stage === 'comp1') {
                s.phase = 'comp1_scoring';
                s.comp2_locked = false;
                s.comp3_locked = false;
            } else {
                // A Comp 2, Comp 3 or Best Player card stays in its own stage. (An older version could
                // leave it marked as Comp 1 scoring; that is put right here.)
                s[`${stage}_locked`] = false;
                if (s.phase === 'comp1_scoring') s.phase = groupKey.startsWith('Best Player') ? 'finals_scoring' : `${stage}_scoring`;
            }
            saveStateToFirestore({ competitionState }).then(ok => ok &&
                logChange('SCORES_UNLOCKED', { category: groupKey, oldValue: `locked: ${before}`, newValue: 'open' }));
        }
    }

    const deleteAthleteBtn = target.closest('.delete-athlete-btn');
    if (deleteAthleteBtn) {
        const id = athIdFrom(deleteAthleteBtn.dataset.id);
        const name = deleteAthleteBtn.dataset.name;
        if (confirm(`Delete athlete ${name}? This will erase their scores entirely.`)) {
            allAthletes = allAthletes.filter(a => a.id !== id);
            // They leave the lists of finalists too.
            Object.values(competitionState).forEach(s => Object.keys(s.qualifiers || {}).forEach(q => { s.qualifiers[q] = s.qualifiers[q].filter(x => x !== id); }));
            saveStateToFirestore({ allAthletes, competitionState });
        }
    }

    const addAthleteBtn = target.closest('.add-athlete-btn');
    if (addAthleteBtn) {
        promptSecurityCode(() => {
            addingAthleteGroupKey = addAthleteBtn.dataset.groupKey;
            const age = addAthleteBtn.dataset.age;
            const gender = addAthleteBtn.dataset.gender;
            const app = addAthleteBtn.dataset.app;

            const modalEl = document.getElementById('add-athlete-modal');
            modalEl.dataset.age = age;
            modalEl.dataset.gender = gender;
            modalEl.dataset.app = app;

            const teams = [...new Set(allAthletes.map(a => a.team))].sort();

            addAthleteGroupLabel.textContent = groupTitle(addingAthleteGroupKey);
            addAthleteFname.value = '';
            addAthleteLname.value = '';
            addAthleteTeamSelect.innerHTML = teams.map(t => `<option value="${t}">${t}</option>`).join('') + '<option value="__new__">+ Add New Team</option>';
            addAthleteTeamCustom.value = '';

            if (addAthleteTeamSelect.value === '__new__') {
                addAthleteTeamCustom.classList.remove('hidden');
            } else {
                addAthleteTeamCustom.classList.add('hidden');
            }

            // Populate Roster Dropdown for this specific team if exists
            const teamVal = addAthleteTeamSelect.value;
            const rosterWrap = document.getElementById('add-athlete-roster-wrapper');
            const rosterSel = document.getElementById('add-athlete-roster-select');

            if (teamVal !== '__new__' && allTeamRosters[teamVal] && allTeamRosters[teamVal].roster.length > 0) {
                rosterSel.innerHTML = '<option value="" disabled selected>Select from roster...</option>' +
                    allTeamRosters[teamVal].roster.map(r => `<option value="${r.name}">${r.name}</option>`).join('');
                rosterWrap.classList.remove('hidden');
            } else {
                rosterWrap.classList.add('hidden');
                rosterSel.innerHTML = '';
            }

            addAthleteError.textContent = '';
            addAthleteError.classList.add('hidden');

            modalEl.classList.add('active');
        });
    }

    const addTeamBtn = target.closest('.add-team-btn');
    if (addTeamBtn) {
        promptSecurityCode(() => {
            addingAthleteGroupKey = addTeamBtn.dataset.groupKey;
            const age = addTeamBtn.dataset.age;
            const gender = addTeamBtn.dataset.gender;
            const app = addTeamBtn.dataset.app;

            const modalEl = document.getElementById('add-team-modal');
            modalEl.dataset.age = age;
            modalEl.dataset.gender = gender;
            modalEl.dataset.app = app;

            const teams = [...new Set(allAthletes.map(a => a.team))].sort();

            addTeamGroupLabel.textContent = groupTitle(addingAthleteGroupKey);
            addTeamSelect.innerHTML = teams.map(t => `<option value="${t}">${t}</option>`).join('') + '<option value="__new__">+ Add New Team</option>';
            addTeamCustom.value = '';

            if (addTeamSelect.value === '__new__') {
                addTeamCustom.classList.remove('hidden');
            } else {
                addTeamCustom.classList.add('hidden');
            }

            addTeamSelect.dispatchEvent(new Event('change')); // one row for each free place in the team

            document.getElementById('add-team-email').value = '';
            // Pre-registering a club email is an admin task.
            document.getElementById('add-team-email').closest('div').classList.toggle('hidden', currentUser?.email !== ADMIN_EMAIL);
            addTeamError.textContent = '';
            addTeamError.classList.add('hidden');
            addTeamMaxLimit.textContent = competitionSettings.teamSize || 6;

            modalEl.classList.add('active');
        });
    }

    const lockBtn = target.closest('.lock-btn');
    if (lockBtn) {
        promptSecurityCode(() => {
            const groupKey = lockBtn.dataset.groupKey;
            const text = competitionSettings.type === 'invitational'
                ? `Finalize scores?${competitionSettings.runComp3 ? ' Top players will move to the Competition 3 final.' : ''}${competitionSettings.runComp2 ? ' Top players will move to Best Player Championship.' : ''}`
                : 'Finalize scores and qualifiers? This cannot be undone.';

            showConfirm(`Lock ${groupTitle(groupKey)}?`, text, () => {
                const state = competitionState[groupKey];
                state.phase = 'finals_scoring';

                let athletesInGroup;
                if (competitionSettings.type === 'invitational') {
                    athletesInGroup = allAthletes.filter(a => {
                        const app = a.apparatus ? a.apparatus.charAt(0).toUpperCase() + a.apparatus.slice(1).toLowerCase() : 'Unknown';
                        return `${a.agegroup} / ${a.gender} / ${app}` === groupKey;
                    });
                } else {
                    athletesInGroup = allAthletes.filter(a => `${a.agegroup} / ${a.gender}` === groupKey);
                }

                const tieBreakerFn = a => (a.scores.comp1.P?.tieBreakerScore || 0) + (a.scores.comp1.R?.tieBreakerScore || 0) + (a.scores.comp1.H?.tieBreakerScore || 0);
                const eventTieBreakerFn = (a, event) => a.scores.comp1[event]?.tieBreakerScore || 0;

                if (competitionSettings.type === 'invitational') {
                    if (competitionSettings.runComp3 && athletesInGroup.length && !competitionState[`${groupKey} (Comp 3)`]?.comp3_locked) {
                        // One apparatus per category, so its final has one list.
                        const [code, title] = Accounts.APPS.find(([, t]) => groupKey.endsWith(` / ${t}`)) || ['P', 'Pole'];
                        const config = (competitionSettings.groups || []).find(g => `${Accounts.groupKeyOf(g)} / ${title}` === groupKey);
                        state.qualifiers = { ...state.qualifiers, [`comp3_${title.toLowerCase()}`]: getQualifiers(athletesInGroup.filter(a => a.scores?.comp1?.[code]), a => a.scores.comp1[code].averageScore, a => eventTieBreakerFn(a, code), config?.comp3_qualifiers ?? 8) };
                    }
                    if (competitionSettings.runComp2 && athletesInGroup.length) {
                        const sampleAthlete = athletesInGroup[0];
                        {
                            const app = sampleAthlete.apparatus ? sampleAthlete.apparatus.charAt(0).toUpperCase() : 'P';
                            const count = competitionSettings.bestPlayerCount || 1; const qualifiers = getQualifiers(athletesInGroup, a => a.scores?.comp1?.[app]?.averageScore || 0, a => eventTieBreakerFn(a, app), count);

                            const bpKey = `Best Player - ${sampleAthlete.gender}`;

                            if (!competitionState[bpKey]) {
                                competitionState[bpKey] = {
                                    phase: 'finals_scoring', qualifiers: { comp2_all_round: [] },
                                    comp2_declared: true, comp3_declared: true, comp2_locked: false, comp3_locked: false, judgeFormat: 'standard', formatSubmitted: false
                                };
                            }

                            // Locked again after a correction: this category's earlier finalists make way for the new ones.
                            // A child who comes first on two apparatus has two entries but one place in the final.
                            const best = competitionState[bpKey], here = new Set(athletesInGroup.map(a => a.id));
                            const person = (id) => { const a = allAthletes.find(x => x.id === id); return a && [a.name, a.team, a.agegroup].join('|').toLowerCase(); };
                            if (!best.comp2_locked) {
                                const list = (best.qualifiers?.comp2_all_round || []).filter(id => !here.has(id));
                                qualifiers.forEach(id => {
                                    if (list.some(x => person(x) === person(id))) return;
                                    list.push(id);
                                    const ath = allAthletes.find(a => a.id === id);
                                    if (ath && !ath.scores.comp2) ath.scores.comp2 = {};
                                });
                                best.qualifiers = { ...best.qualifiers, comp2_all_round: list };
                            } else window.omToast?.('The Best Player final is already locked, so its finalists did not change.', 'error');
                        }
                    }
                } else {
                    let comp2Limit = 18;
                    let comp3Limit = 8;
                    if (competitionSettings.groups && athletesInGroup.length > 0) {
                        const athlete = athletesInGroup[0];
                        const groupConfig = competitionSettings.groups.find(g => {
                            let agegroupStr = g.prefix === 'OPEN' ? 'OPEN' : `${g.prefix}-${g.limit}`;
                            if (g.custom) agegroupStr += ` ${g.custom}`;

                            const athleteGender = (athlete.gender || '').toLowerCase();
                            const groupGender = (g.gender || '').toLowerCase();

                            const genderMatches = (groupGender === athleteGender) ||
                                (groupGender === 'boys' && (athleteGender.startsWith('m') || athleteGender.startsWith('b'))) ||
                                (groupGender === 'girls' && (athleteGender.startsWith('f') || athleteGender.startsWith('g')));

                            return agegroupStr.toLowerCase() === (athlete.agegroup || '').toLowerCase() && genderMatches;
                        });

                        if (groupConfig) {
                            comp2Limit = groupConfig.comp2_qualifiers !== undefined ? groupConfig.comp2_qualifiers : 18;
                            comp3Limit = groupConfig.comp3_qualifiers !== undefined ? groupConfig.comp3_qualifiers : 8;
                        }
                    }

                    // A final that is already locked keeps its finalists, whatever is corrected in Comp 1.
                    const was = { ...state.qualifiers }, done = (n) => competitionState[`${groupKey} (Comp ${n})`]?.[`comp${n}_locked`];
                    state.qualifiers.comp2_all_round = getQualifiers(athletesInGroup, a => a.comp1_totalScore, tieBreakerFn, comp2Limit);
                    state.qualifiers.comp3_pole = getQualifiers(athletesInGroup.filter(a => a.scores?.comp1?.P), a => a.scores.comp1.P.averageScore, a => eventTieBreakerFn(a, 'P'), comp3Limit);
                    state.qualifiers.comp3_rope = getQualifiers(athletesInGroup.filter(a => a.scores?.comp1?.R), a => a.scores.comp1.R.averageScore, a => eventTieBreakerFn(a, 'R'), comp3Limit);
                    state.qualifiers.comp3_hanging = getQualifiers(athletesInGroup.filter(a => a.scores?.comp1?.H && isHangingEligible(a)), a => a.scores.comp1.H.averageScore, a => eventTieBreakerFn(a, 'H'), comp3Limit);
                    Object.keys(was).filter(q => done(q.charAt(4))).forEach(q => { state.qualifiers[q] = was[q]; });
                }

                if (competitionSettings.runComp2 && !competitionState[`${groupKey} (Comp 2)`]?.comp2_locked) autoCreateComp2(groupKey);
                if (competitionSettings.runComp3 && !competitionState[`${groupKey} (Comp 3)`]?.comp3_locked) autoCreateComp3(groupKey);

                saveStateToFirestore({ competitionState, allAthletes }).then(ok => ok &&
                    logChange('SCORES_LOCKED', { category: `${groupKey} · Comp 1`, oldValue: 'open', newValue: 'locked' }));
            });
        });
    }

    const submitFormatBtn = target.closest('.submit-format-btn');
    if (submitFormatBtn) {
        promptSecurityCode(() => {
            const groupKey = submitFormatBtn.dataset.groupKey;
            const radios = document.querySelectorAll(`input[name="fmt-${groupKey.replace(/\s/g, '')}"]`);
            let selected = 'standard';
            radios.forEach(r => { if (r.checked) selected = r.value; });

            if (competitionState[groupKey] && marksLoaded()) {
                const fmtName = formatName;
                const oldFormat = competitionState[groupKey].formatSubmitted ? fmtName(competitionState[groupKey].judgeFormat) : 'not set';
                competitionState[groupKey].judgeFormat = selected;
                competitionState[groupKey].formatSubmitted = true;

                let athletesInGroup = [];
                if (competitionSettings.type === 'invitational' && groupKey.startsWith('Best Player')) {
                    const qualIds = competitionState[groupKey].qualifiers?.comp2_all_round || [];
                    athletesInGroup = allAthletes.filter(a => qualIds.includes(a.id));
                } else if (competitionSettings.type === 'invitational') {
                    athletesInGroup = allAthletes.filter(a => {
                        const app = a.apparatus ? a.apparatus.charAt(0).toUpperCase() + a.apparatus.slice(1).toLowerCase() : 'Unknown';
                        return `${a.agegroup} / ${a.gender} / ${app}` === groupKey;
                    });
                } else {
                    athletesInGroup = allAthletes.filter(a => `${a.agegroup} / ${a.gender}` === groupKey);
                }

                let scoreTypesToRecalc = [];
                if (competitionSettings.type === 'invitational') {
                    if (groupKey.startsWith('Best Player')) {
                        scoreTypesToRecalc = ['comp2'];
                    } else {
                        scoreTypesToRecalc = ['comp1'];
                    }
                } else {
                    if (competitionState[groupKey].phase === 'comp1_scoring') scoreTypesToRecalc.push('comp1');
                    if (!competitionState[groupKey].comp2_locked) scoreTypesToRecalc.push('comp2');
                    if (!competitionState[groupKey].comp3_locked) scoreTypesToRecalc.push('comp3');
                }

                athletesInGroup.forEach(a => {
                    if (a.scores) {
                        scoreTypesToRecalc.forEach(scoreType => {
                            if (a.scores[scoreType]) {
                                ['P', 'R', 'H'].forEach(evt => {
                                    if (a.scores[scoreType][evt]) {
                                        const oldScore = a.scores[scoreType][evt];
                                        if (typeof oldScore.averageScore !== 'undefined') {
                                            // Every judge keeps their seat, J1 the Superior. A seat with no mark
                                            // leaves the score to be entered again.
                                            const seats = Judging.seatMarks(oldScore) || [];
                                            const marks = Array.from({ length: FORMAT_SIZE[selected] || 5 }, (_, i) => i < seats.length ? seats[i] / 100 : NaN);
                                            a.scores[scoreType][evt] = { ...calculateScores(marks, oldScore.time, oldScore.deductions), timestamp: oldScore.timestamp || Date.now() };
                                        }
                                    }
                                });
                            }
                        });
                    }
                });

                saveStateToFirestore({ competitionState, allAthletes }).then(ok => ok &&
                    logChange('FORMAT_SET', { category: groupKey, oldValue: oldFormat, newValue: fmtName(selected) }));
                refreshAllCalculationsAndDisplays();
            }
        });
    }

    const declareComp2Btn = target.closest('.declare-comp2-btn');
    if (declareComp2Btn) {
        promptSecurityCode(() => {
            const groupKey = declareComp2Btn.dataset.groupKey;
            showConfirm('Declare Comp 2 Results?','This will explicitly copy Comp 1 scores into Comp 2 for the finalists. This cannot be undone.', () => {
                const state = competitionState[groupKey];
                const qualifiers2 = state.qualifiers?.comp2_all_round || [];
                qualifiers2.forEach(id => {
                    const athlete = allAthletes.find(a => a.id === id);
                    if (athlete && athlete.scores?.comp1) {
                        if (!athlete.scores.comp2) athlete.scores.comp2 = {};
                        if (athlete.scores.comp1.P) athlete.scores.comp2.P = JSON.parse(JSON.stringify(athlete.scores.comp1.P));
                        if (athlete.scores.comp1.R) athlete.scores.comp2.R = JSON.parse(JSON.stringify(athlete.scores.comp1.R));
                        if (athlete.scores.comp1.H && isHangingEligible(athlete)) athlete.scores.comp2.H = JSON.parse(JSON.stringify(athlete.scores.comp1.H));
                        athlete.comp2_totalScore = (athlete.scores.comp2?.P?.averageScore || 0) + (athlete.scores.comp2?.R?.averageScore || 0) + (athlete.scores.comp2?.H?.averageScore || 0);
                    }
                });
                state.comp2_declared = true;
                saveStateToFirestore({ competitionState, allAthletes });
                refreshAllCalculationsAndDisplays();
            });
        });
    }

    const declareComp3Btn = target.closest('.declare-comp3-btn');
    if (declareComp3Btn) {
        promptSecurityCode(() => {
            const groupKey = declareComp3Btn.dataset.groupKey;
            showConfirm('Declare Comp 3 Results?', 'This will explicitly copy Comp 1 scores into Comp 3 for the finalists. This cannot be undone.', () => {
                const state = competitionState[groupKey];
                const apparatuses = ['pole', 'rope', 'hanging'];
                apparatuses.forEach(app => {
                    const qualifierKey = `comp3_${app}`;
                    if (state.qualifiers?.[qualifierKey]) {
                        state.qualifiers[qualifierKey].forEach(athleteId => {
                            const athlete = allAthletes.find(a => a.id === athleteId);
                            const eventType = app.charAt(0).toUpperCase();
                            if (athlete && athlete.scores?.comp1?.[eventType]) {
                                if (!athlete.scores.comp3) athlete.scores.comp3 = {};
                                athlete.scores.comp3[eventType] = JSON.parse(JSON.stringify(athlete.scores.comp1[eventType]));
                            }
                        });
                    }
                });
                state.comp3_declared = true;
                saveStateToFirestore({ competitionState, allAthletes });
                refreshAllCalculationsAndDisplays();
            });
        });
    }

    const lockComp2Btn = target.closest('.lock-comp2-btn');
    if (lockComp2Btn) {
        promptSecurityCode(() => {
            const groupKey = lockComp2Btn.dataset.groupKey;
            const text = competitionSettings.type === 'invitational' || groupKey.startsWith('Best Player') ? 'Lock Championship Scores?' : 'Lock Comp 2?';
            showConfirm(text, 'Scores will be final.', () => {
                competitionState[groupKey].comp2_locked = true;

                if (groupKey.startsWith('Best Player')) {
                    competitionState[groupKey].phase = 'finals_scoring';
                }
                saveStateToFirestore({ competitionState }).then(ok => ok &&
                    logChange('SCORES_LOCKED', { category: `${groupKey} · Comp 2`, oldValue: 'open', newValue: 'locked' }));
            });
        });
    }

    const lockComp3Btn = target.closest('.lock-comp3-btn');
    if (lockComp3Btn) {
        promptSecurityCode(() => {
            const groupKey = lockComp3Btn.dataset.groupKey;
            showConfirm('Lock Comp 3?', 'Scores will be final.', () => {
                competitionState[groupKey].comp3_locked = true;
                saveStateToFirestore({ competitionState }).then(ok => ok &&
                    logChange('SCORES_LOCKED', { category: `${groupKey} · Comp 3`, oldValue: 'open', newValue: 'locked' }));
            });
        });
    }

    const scoreBtn = target.closest('.score-btn');
    if (scoreBtn) {
        const athleteId = athIdFrom(scoreBtn.dataset.id);
        const athlete = allAthletes.find(a => a.id === athleteId);
        if (!athlete) return;
        // Digital judging: the judges mark on their phones, so this opens the time entry and incoming marks.
        if (Judges.isDigital(competitionSettings)) Judges.openDesk(currentCompetitionData, athlete, scoreBtn.dataset.scoreType, scoreBtn.dataset.type);
        else openScoringModal(athlete, scoreBtn.dataset.type, scoreBtn.dataset.scoreType);
    }

    if (target.closest('#judges-btn')) Judges.go(`assign/${currentCompetitionId}`);
    if (target.closest('#score-check-btn')) Judges.go(`check/${currentCompetitionId}`);

    if (tool === 'pdf' || target.closest('#results-pdf-btn')) promptSecurityCode(() => openResultsPdf(() => ({ ...currentCompetitionData, allAthletes, competitionSettings, competitionState }), marksLoaded));

    if (tool === 'archive' || target.closest('#delete-comp-btn')) {
        promptSecurityCode(() => {
            showConfirm('Archive This Competition?', currentUser?.email === ADMIN_EMAIL ? 'This hides it from everyone. From Archives on the home page you can restore it or delete it for good.' : 'This will hide it from view. Contact Admin to restore within 24hrs.', async () => {
                try {
                    await setDoc(doc(db, `/artifacts/${__app_id}/public/data/competitions`, currentCompetitionId), { isArchived: true, archivedAt: serverTimestamp() }, { merge: true });
                    window.omToast?.('Competition archived.', 'ok');
                    selectCompetition(null);
                } catch (err) {
                    console.error('Archive failed', err);
                    window.omToast?.('The competition was not archived. Check your connection and try again.', 'error');
                }
            });
        });
    }

    if (target.closest('#publish-toggle-btn')) {
        promptSecurityCode(() => {
            const currentComp = competitions.find(c => c.id === currentCompetitionId);
            const isCurrentlyPublished = currentComp.published;
            showConfirm(
                `${isCurrentlyPublished ? 'Unpublish' : 'Publish'} Competition?`,
                `${isCurrentlyPublished ? 'Hidden from lobby.' : 'Visible in lobby.'}`,
                () => saveStateToFirestore({ published: !isCurrentlyPublished })
            );
        });
    }

    if (target.closest('#prev-page-btn')) {
        if (lobbyCurrentPage > 1) {
            lobbyCurrentPage--;
            buildLobby();
        }
    }

    if (target.closest('#next-page-btn')) {
        // buildLobby works out the page count from the current filters and stops at the last page.
        lobbyCurrentPage++;
        buildLobby();
    }
});

// --- Modal Select Change Events ---
addAthleteTeamSelect.addEventListener('change', () => {
    if (addAthleteTeamSelect.value === '__new__') {
        addAthleteTeamCustom.classList.remove('hidden'); addAthleteTeamCustom.focus();
    } else { addAthleteTeamCustom.classList.add('hidden'); }

    const teamVal = addAthleteTeamSelect.value;
    const rosterWrap = document.getElementById('add-athlete-roster-wrapper');
    const rosterSel = document.getElementById('add-athlete-roster-select');

    if (teamVal !== '__new__' && allTeamRosters[teamVal] && allTeamRosters[teamVal].roster.length > 0) {
        rosterSel.innerHTML = '<option value="" disabled selected>Select from roster...</option>' +
            allTeamRosters[teamVal].roster.map(r => `<option value="${r.name}">${r.name}</option>`).join('');
        rosterWrap.classList.remove('hidden');
    } else {
        rosterWrap.classList.add('hidden');
        rosterSel.innerHTML = '';
    }
});

// Sync dropdown choice to first/last name inputs for single athlete
document.getElementById('add-athlete-roster-select').addEventListener('change', (e) => {
    if (e.target.value) {
        const parts = e.target.value.split(' ');
        addAthleteFname.value = parts[0] || '';
        addAthleteLname.value = parts.slice(1).join(' ') || '';
    }
});

/** A team's athletes already in the category of an open "add" window. An invitational category is one apparatus. */
const alreadyIn = (team, { age, gender, app }) => allAthletes.filter(a => a.team === team && a.agegroup === age && a.gender === gender
    && (competitionSettings.type !== 'invitational' || !app || (a.apparatus || '').toLowerCase() === app.toLowerCase()));

addTeamSelect.addEventListener('change', () => {
    if (addTeamSelect.value === '__new__') {
        addTeamCustom.classList.remove('hidden'); addTeamCustom.focus();
    } else { addTeamCustom.classList.add('hidden'); }

    const modalEl = document.getElementById('add-team-modal');
    const limit = competitionSettings.teamSize || 6;

    let currentTeam = addTeamSelect.value;
    if (currentTeam === '__new__') currentTeam = clubCaps(addTeamCustom.value);

    // Calculate dynamically based on selected team
    const currentCount = alreadyIn(currentTeam, modalEl.dataset).length;
    const allowedToAdd = Math.max(0, limit - currentCount);

    // Rerender rows to potentially update dropdowns and slot counts
    const wrap = document.getElementById('add-team-rows');
    let rosterOpts = '<option value="">Manual Entry</option>';

    if (currentTeam !== '__new__' && allTeamRosters[currentTeam] && allTeamRosters[currentTeam].roster.length > 0) {
        rosterOpts += allTeamRosters[currentTeam].roster.map(r => `<option value="${r.name}">${r.name}</option>`).join('');
    }

    let rowsHtml = '';
    const rowCountToRender = allowedToAdd > 0 ? allowedToAdd : 1; // Fallback to limit if somehow 0, or just show 1

    for (let i = 0; i < rowCountToRender; i++) {
        rowsHtml += `
        <div class="flex flex-col sm:flex-row gap-2 bg-white p-2 rounded shadow-sm border border-slate-100 bulk-add-row">
            <select class="bulk-roster-sel w-full sm:w-1/3 border border-slate-300 rounded p-2 text-xs" onchange="const tr = this.closest('.bulk-add-row'); if(this.value){ const pts = this.value.split(' '); tr.querySelector('.b-fname').value=pts[0]||''; tr.querySelector('.b-lname').value=pts.slice(1).join(' ')||''; } else { tr.querySelector('.b-fname').value=''; tr.querySelector('.b-lname').value=''; }">
                ${rosterOpts}
            </select>
            <input type="text" class="b-fname w-full sm:w-1/3 border border-slate-300 rounded p-2 text-sm" placeholder="First Name">
            <input type="text" class="b-lname w-full sm:w-1/3 border border-slate-300 rounded p-2 text-sm" placeholder="Last Name">
        </div>`;
    }
    wrap.innerHTML = rowsHtml;
});

editAthleteTeamSelect.addEventListener('change', () => {
    if (editAthleteTeamSelect.value === '__new__') {
        editAthleteTeamCustom.classList.remove('hidden'); editAthleteTeamCustom.focus();
    } else { editAthleteTeamCustom.classList.add('hidden'); }
});
editAthleteAgeSelect.addEventListener('change', () => {
    if (editAthleteAgeSelect.value === '__new__') {
        editAthleteAgeCustom.classList.remove('hidden'); editAthleteAgeCustom.focus();
    } else { editAthleteAgeCustom.classList.add('hidden'); }
});
editAthleteGenderSelect.addEventListener('change', () => {
    if (editAthleteGenderSelect.value === '__new__') {
        editAthleteGenderCustom.classList.remove('hidden'); editAthleteGenderCustom.focus();
    } else { editAthleteGenderCustom.classList.add('hidden'); }
});

// Setup Edit Athlete pre-population logic when clicking the button
document.body.addEventListener('click', (e) => {
    const editBtn = e.target.closest('.edit-athlete-btn');
    if (editBtn) {
        editingAthleteId = athIdFrom(editBtn.dataset.id);
        const athlete = allAthletes.find(a => a.id === editingAthleteId);
        if (athlete) {
            const parts = athlete.name.split(' ');
            editAthleteFnameInput.value = parts[0] || '';
            editAthleteLnameInput.value = parts.slice(1).join(' ') || '';

            const teams = [...new Set(allAthletes.map(a => a.team))].sort();
            editAthleteTeamSelect.innerHTML = teams.map(t => `<option value="${t}">${t}</option>`).join('') + '<option value="__new__">+ Add New Team</option>';
            if (teams.includes(athlete.team)) {
                editAthleteTeamSelect.value = athlete.team;
                editAthleteTeamCustom.classList.add('hidden');
            } else {
                editAthleteTeamSelect.value = '__new__';
                editAthleteTeamCustom.value = athlete.team;
                editAthleteTeamCustom.classList.remove('hidden');
            }

            const agegroups = [...new Set(allAthletes.map(a => a.agegroup))].sort();
            editAthleteAgeSelect.innerHTML = agegroups.map(g => `<option value="${g}">${groupTitle(g)}</option>`).join('') + '<option value="__new__">+ Add New Age</option>';
            if (agegroups.includes(athlete.agegroup)) {
                editAthleteAgeSelect.value = athlete.agegroup;
                editAthleteAgeCustom.classList.add('hidden');
            } else {
                editAthleteAgeSelect.value = '__new__';
                editAthleteAgeCustom.value = athlete.agegroup;
                editAthleteAgeCustom.classList.remove('hidden');
            }

            const genders = [...new Set(allAthletes.map(a => a.gender))].sort();
            editAthleteGenderSelect.innerHTML = genders.map(g => `<option value="${g}">${g}</option>`).join('') + '<option value="__new__">+ Add New</option>';
            if (genders.includes(athlete.gender)) {
                editAthleteGenderSelect.value = athlete.gender;
                editAthleteGenderCustom.classList.add('hidden');
            } else {
                editAthleteGenderSelect.value = '__new__';
                editAthleteGenderCustom.value = athlete.gender;
                editAthleteGenderCustom.classList.remove('hidden');
            }

            editAthleteModal.classList.add('active');
        }
    }
});


// --- Athlete Edit Save / Cancel Logic ---
document.getElementById('edit-athlete-save-btn').addEventListener('click', () => {
    const athlete = allAthletes.find(a => a.id === editingAthleteId);
    if (athlete) {
        const fname = personName(editAthleteFnameInput.value);
        const lname = personName(editAthleteLnameInput.value);
        if (!fname && !lname) { window.omToast?.('Enter the name of the athlete.', 'error'); return; }
        athlete.name = `${fname} ${lname}`.trim();

        let newTeam = editAthleteTeamSelect.value;
        if (newTeam === '__new__') newTeam = clubCaps(editAthleteTeamCustom.value);
        if (newTeam) athlete.team = newTeam;

        let newAge = editAthleteAgeSelect.value;
        if (newAge === '__new__') newAge = editAthleteAgeCustom.value.trim();
        if (newAge) athlete.agegroup = newAge;

        let newGender = editAthleteGenderSelect.value;
        if (newGender === '__new__') newGender = editAthleteGenderCustom.value.trim();
        if (newGender) athlete.gender = newGender;

        let newGroupKey;
        if (competitionSettings.type === 'invitational') {
            const app = athlete.apparatus ? athlete.apparatus.charAt(0).toUpperCase() + athlete.apparatus.slice(1).toLowerCase() : 'Unknown';
            newGroupKey = `${athlete.agegroup} / ${athlete.gender} / ${app}`;
        } else {
            newGroupKey = `${athlete.agegroup} / ${athlete.gender}`;
        }

        if (!competitionState[newGroupKey]) {
            competitionState[newGroupKey] = {
                phase: 'comp1_scoring', qualifiers: {}, comp2_declared: false,
                comp3_declared: false, comp2_locked: false, comp3_locked: false,
                judgeFormat: 'standard', formatSubmitted: false
            };
        }

        saveStateToFirestore({ allAthletes, competitionState });
    }
    editAthleteModal.classList.remove('active');
    editingAthleteId = null;
});

document.getElementById('edit-athlete-cancel-btn').addEventListener('click', () => {
    editAthleteModal.classList.remove('active');
    editingAthleteId = null;
});

/** Runs a save with its button off, so a second press can't add everyone twice. */
async function savingWith(btnId, save) {
    const btn = document.getElementById(btnId);
    btn.disabled = true;
    try { return await save(); } finally { btn.disabled = false; }
}

// Add Bulk Team Save Logic
document.getElementById('add-team-save-btn').addEventListener('click', async () => {
    let team = addTeamSelect.value;
    if (team === '__new__') team = clubCaps(addTeamCustom.value);

    // Extract names from dynamically added rows
    const rows = document.querySelectorAll('.bulk-add-row');
    const athletesToAdd = [];

    rows.forEach(r => {
        const f = personName(r.querySelector('.b-fname').value);
        const l = personName(r.querySelector('.b-lname').value);
        const name = f || l ? `${f} ${l}`.trim() : '';
        if (name) {
            athletesToAdd.push({ name });
        }
    });

    if (!team || athletesToAdd.length === 0) {
        addTeamError.textContent = "Team name and at least one athlete name are required.";
        addTeamError.classList.remove('hidden');
        return;
    }

    const modalEl = document.getElementById('add-team-modal');
    const age = modalEl.dataset.age;
    const gender = modalEl.dataset.gender;
    const app = modalEl.dataset.app;

    const athletesInTeam = alreadyIn(team, modalEl.dataset);
    const limit = competitionSettings.teamSize || 6;

    if (athletesInTeam.length + athletesToAdd.length > limit) {
        addTeamError.textContent = `Adding ${athletesToAdd.length} players exceeds max limit (${limit}) for Team ${team}. Currently has ${athletesInTeam.length}.`;
        addTeamError.classList.remove('hidden');
        return;
    }

    athletesToAdd.forEach(player => {
        const newAthlete = {
            id: newAthleteId(),
            name: player.name,
            team: team,
            agegroup: age,
            gender: gender,
            scores: { comp1: {}, comp2: {}, comp3: {} }
        };
        if (competitionSettings.type === 'invitational' && app) {
            newAthlete.apparatus = app;
            newAthlete['best-championship'] = 'No';
        }
        allAthletes.push(newAthlete);
    });
    // The competition first: the window stays open with the names in it if they were not saved.
    if (!await savingWith('add-team-save-btn', () => saveStateToFirestore({ allAthletes }))) return;
    addTeamModal.classList.remove('active');

    // --- Sync newly typed players back to existing roster dynamically ---
    await syncPlayersToTeamRoster(team, athletesToAdd);

    // --- Pre-Register Team Email for Auto-Sync ---
    const teamEmailInput = document.getElementById('add-team-email');
    const teamEmail = teamEmailInput ? teamEmailInput.value.trim().toLowerCase() : '';
    // Only the admin pre-registers a club's email (the club picks it up when it first signs in).
    if (teamEmail && currentUser?.email === ADMIN_EMAIL) {
        const teamDocRef = doc(db, `/artifacts/${__app_id}/public/data/pre_registered_teams`, teamEmail);
        getDoc(teamDocRef).then(teamSnap => {
            let existingRoster = teamSnap.exists() ? (teamSnap.data().roster || []) : [];
            athletesToAdd.forEach(n => {
                if (!existingRoster.find(r => r.name.toLowerCase() === n.name.toLowerCase())) {
                    existingRoster.push({ name: n.name, addedAt: Date.now() });
                }
            });
            return setDoc(teamDocRef, { teamName: team, roster: existingRoster }, { merge: true });
        }).catch(e => {
            console.error('Pre-registration failed', e);
            window.omToast?.(`The club email ${teamEmail} was not saved. The athletes were still added.`, 'error');
        });
    }
});

document.getElementById('add-team-cancel-btn').addEventListener('click', () => addTeamModal.classList.remove('active'));

document.getElementById('add-athlete-save-btn').addEventListener('click', async () => {
    const fname = personName(addAthleteFname.value);
    const lname = personName(addAthleteLname.value);
    const name = fname || lname ? `${fname} ${lname}`.trim() : '';

    let team = addAthleteTeamSelect.value;
    if (team === '__new__') team = clubCaps(addAthleteTeamCustom.value);

    if (!name || !team) {
        addAthleteError.textContent = "Name and Team required.";
        addAthleteError.classList.remove('hidden');
        return;
    }

    const modalEl = document.getElementById('add-athlete-modal');
    const age = modalEl.dataset.age;
    const gender = modalEl.dataset.gender;
    const app = modalEl.dataset.app;

    const athletesInTeam = alreadyIn(team, modalEl.dataset);
    const limit = competitionSettings.teamSize || 6;
    if (athletesInTeam.length >= limit) {
        addAthleteError.textContent = `Team ${team} is full (Max ${limit}).`;
        addAthleteError.classList.remove('hidden');
        return;
    }

    const newAthlete = {
        id: newAthleteId(),
        name: name,
        team: team,
        agegroup: age,
        gender: gender,
        scores: { comp1: {}, comp2: {}, comp3: {} }
    };

    if (competitionSettings.type === 'invitational') {
        if (app) {
            newAthlete.apparatus = app;
            newAthlete['best-championship'] = 'No';
        }
    }

    const isAdmin = currentUser?.email === ADMIN_EMAIL, omId = PlayerIds.newOmId();
    if (isAdmin) newAthlete.omId = omId;
    allAthletes.push(newAthlete);
    if (!await savingWith('add-athlete-save-btn', () => saveStateToFirestore({ allAthletes }))) return; // not saved: the window stays open
    addAthleteModal.classList.remove('active');

    // --- Sync newly typed players back to existing roster dynamically ---
    await syncPlayersToTeamRoster(team, [{ name: name }]);

    // --- Placeholder profile (admin only: nobody else may create another person's profile).
    // Others' athletes are claimed later by the player ("Is this you?") or linked by the club roster.
    if (isAdmin) {
        try {
            await addDoc(collection(db, `/artifacts/${__app_id}/public/data/users`), {
                isPlaceholder: true,
                name: name,
                team: team,
                role: 'player',
                omId: omId,
                createdAt: serverTimestamp()
            });
        } catch (e) {
            console.error("Error creating placeholder", e);
            window.omToast?.(`No placeholder profile was made for ${name}. The athlete is still added.`, 'error');
        }
    }
});

document.getElementById('add-athlete-cancel-btn').addEventListener('click', () => addAthleteModal.classList.remove('active'));

document.getElementById('security-code-confirm-btn').addEventListener('click', () => {
    const inputCode = securityCodeInput.value;
    if (inputCode === competitionSettings.passcode) {
        securityModal.classList.remove('active');
        if (securityCallback) securityCallback();
    } else {
        securityCodeError.classList.remove('hidden');
    }
});

document.getElementById('security-code-cancel-btn').addEventListener('click', () => {
    securityModal.classList.remove('active');
    securityCallback = null;
});

/**
 * The score form. `byHand` is the digital score it stands in for (organiser and admin only).
 * J1 is always the Superior. With 5 judges J2 to J5 use the first four fields and the Superior its own,
 * which is also how they are stored. `seats` lists the fields in seat order, J1 first.
 */
const scoringSeats = (format) => {
    if (format === 'standard') return { keys: ['j1', 'j2', 'j3', 'j4', 'superior'], seats: ['superior', 'j1', 'j2', 'j3', 'j4'], names: { j1: 'J2', j2: 'J3', j3: 'J4', j4: 'J5', superior: 'J1 / Superior' } };
    const keys = ['j1', 'j2', 'j3', 'j4'].slice(0, FORMAT_SIZE[format]);
    return { keys, seats: keys, names: { j1: 'J1 / Superior', j2: 'J2', j3: 'J3', ...(keys[3] && { j4: 'J4' }) } };
};

function openScoringModal(athlete, eventType, scoreType, byHand = null) {
    if (!athlete || !marksLoaded()) return;
    const groupKey = Judges.categoryOf(currentCompetitionData, athlete, scoreType);
    const format = byHand ? { 3: '3_judge', 4: '4_judge', 5: 'standard' }[byHand.size] : (competitionState[groupKey]?.judgeFormat || 'standard');
    currentScoring = { athleteId: athlete.id, eventType, scoreType, groupKey, format, byHand: !!byHand };

    const { keys, names } = scoringSeats(format);
    Object.entries(names).forEach(([k, name]) => { document.getElementById(`modal-${k}-label`).textContent = name; });
    modalJ4Wrapper.style.display = keys.includes('j4') ? 'block' : 'none';
    modalSuperiorWrapper.style.display = keys.includes('superior') ? 'block' : 'none';
    document.getElementById('modal-reason-wrapper').classList.toggle('hidden', !byHand);
    document.getElementById('modal-reason').value = '';

    const eventName = { P: 'Pole', R: 'Rope', H: 'Hanging' }[eventType];
    modalTitle.textContent = `Scoring ${eventName} (${scoreType.replace('comp', 'Comp ')}) - ${athlete.name}`;
    const scoreData = athlete.scores?.[scoreType]?.[eventType];
    Object.keys(modalInputs).forEach(k => { modalInputs[k].value = ''; modalInputs[k].classList.remove('border-red-500'); });
    document.getElementById('modal-error').classList.add('hidden');
    if (scoreData) {
        ['j1', 'j2', 'j3', 'j4'].filter(k => keys.includes(k)).forEach((k, i) => { modalInputs[k].value = scoreData.jScores?.[i] ?? ''; });
        if (keys.includes('superior')) modalInputs.superior.value = scoreData.superior ?? '';
        modalInputs.time.value = scoreData.time || '';
        modalInputs.deductions.value = scoreData.deductions || '0';
    }
    document.getElementById('modal-timer').innerHTML = timerSlot(modalTimerKey(), athlete.name);
    paintTimer();
    if (stoppedTime(modalTimerKey()) !== null) modalInputs.time.value = stoppedTime(modalTimerKey());
    showToleranceCheck();
    modal.classList.add('active');
}
const modalTimerKey = () => `${currentCompetitionId}/${currentScoring.scoreType}_${currentScoring.eventType}_${currentScoring.athleteId}`;
document.addEventListener('om-timer-stop', (e) => { if (modal.classList.contains('active') && e.detail.key === modalTimerKey()) modalInputs.time.value = e.detail.seconds; });

/** Superior against the average, under the form. It warns; it never changes or blocks the score. */
function showToleranceCheck() {
    const marks = scoringSeats(currentScoring.format).seats.map(k => modalInputs[k].value.trim() === '' ? NaN : Number(modalInputs[k].value));
    const boss = document.body.classList.contains('is-owner') || document.body.classList.contains('is-admin');
    document.getElementById('modal-check').innerHTML = Judges.formCheck(marks, boss);
}
modal.addEventListener('input', showToleranceCheck);

document.getElementById('modal-save-btn').addEventListener('click', async () => {
    const { athleteId, eventType, scoreType, groupKey, format, byHand } = currentScoring;
    const athlete = allAthletes.find(a => a.id === athleteId);
    if (!athlete) { modal.classList.remove('active'); window.omToast?.('This athlete is no longer in the competition.', 'error'); return; }

    // Validate before saving: judges 0–10 (max 2 decimals), penalties and time not negative.
    const errEl = document.getElementById('modal-error');
    const { keys: judgeKeys, names: judgeName, seats } = scoringSeats(format);
    Object.values(modalInputs).forEach(el => el.classList.remove('border-red-500'));
    const fail = (key, msg) => {
        errEl.textContent = msg;
        errEl.classList.remove('hidden');
        modalInputs[key].classList.add('border-red-500');
        modalInputs[key].focus();
    };
    const reason = document.getElementById('modal-reason').value.trim();
    if (byHand && reason.length < 3) { errEl.textContent = 'Write why this is entered by hand.'; errEl.classList.remove('hidden'); document.getElementById('modal-reason').focus(); return; }
    const allBlank = !byHand && judgeKeys.every(k => modalInputs[k].value.trim() === '');
    if (!allBlank) {
        for (const k of judgeKeys) {
            const raw = modalInputs[k].value.trim();
            const v = Number(raw);
            if (raw === '') return fail(k, `${judgeName[k]}: enter a score.`);
            if (isNaN(v) || v < 0 || v > 10) return fail(k, `${judgeName[k]}: score must be between 0 and 10.`);
            if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(raw)) return fail(k, `${judgeName[k]}: use at most 2 decimal places.`);
        }
    }
    const timeRaw = modalInputs.time.value.trim();
    if (timeRaw !== '' && (isNaN(Number(timeRaw)) || Number(timeRaw) < 0)) return fail('time', 'Time cannot be negative.');
    const dedRaw = modalInputs.deductions.value.trim();
    if (dedRaw !== '' && (isNaN(Number(dedRaw)) || Number(dedRaw) < 0)) return fail('deductions', 'Penalties cannot be negative.');
    errEl.classList.add('hidden');

    const scores = calculateScores(seats.map(k => parseFloat(modalInputs[k].value)), parseFloat(modalInputs.time.value), parseFloat(modalInputs.deductions.value));
    if (byHand) scores.byHand = true;

    scores.timestamp = Date.now();

    const oldScore = athlete.scores?.[scoreType]?.[eventType];
    const timerKey = modalTimerKey(), saveBtn = document.getElementById('modal-save-btn');
    // The form stays open until the server has the score, so nothing typed is lost when saving fails.
    saveBtn.disabled = true;
    const saved = await saveOneScore(athleteId, scoreType, eventType, scores, groupKey);
    saveBtn.disabled = false;
    if (saved) {
        modal.classList.remove('active');
        const shown = allAthletes.find(a => a.id === athleteId);
        if (shown) { shown.scores ||= {}; (shown.scores[scoreType] ||= {})[eventType] = scores; refreshAllCalculationsAndDisplays(); }
        clearTimer(timerKey);
        const eventName = { P: 'Pole', R: 'Rope', H: 'Hanging' }[eventType] || eventType;
        if (byHand) window.omToast?.('Score saved by hand and logged.', 'ok');
        logChange(byHand ? 'SCORE_BY_HAND' : oldScore ? 'SCORE_MODIFIED' : 'SCORE_SAVED', {
            category: `${groupKey} · ${scoreType.replace('comp', 'Comp ')} · ${eventName}`, athlete,
            oldValue: oldScore ? oldScore.averageScore : null, newValue: scores.averageScore,
            details: (byHand ? `Reason: ${reason}. ` : '') + (oldScore ? `${scoreSummary(oldScore)} → ${scoreSummary(scores)}` : scoreSummary(scores))
        });
    }
});

document.getElementById('confirm-modal-cancel-btn').addEventListener('click', () => { confirmModal.classList.remove('active'); confirmAction = null; });
document.getElementById('confirm-modal-confirm-btn').addEventListener('click', () => { if (typeof confirmAction === 'function') { confirmAction(); } confirmModal.classList.remove('active'); confirmAction = null; });

const handleFormatChange = () => {
    const val = competitionModeSelect.value;
    federationOptions.classList.toggle('hidden', !isFederationModeSelected());
    invitationalOptions.classList.toggle('hidden', val !== 'invitational');
    document.getElementById('old-code-note').classList.toggle('hidden', val !== 'federation-old');

    const columns = setupColumns(), grid = setupGrid();
    document.querySelectorAll('#setup-groups-header, .setup-group-row').forEach(row => {
        row.classList.remove('md:grid-cols-8', 'md:grid-cols-10', 'md:grid-cols-12');
        row.classList.add(grid);
    });

    document.querySelectorAll('.federation-only-col').forEach(col => {
        col.classList.toggle('hidden', !(columns === 'both' || (columns === 'comp3' && col.classList.contains('comp3-col'))));
    });

    handleCompQualifiersToggle();
    validateSetup();
};

const handleCompQualifiersToggle = () => {
    const isComp2Enabled = document.getElementById('comp2') && document.getElementById('comp2').checked;
    const isComp3Enabled = setupColumns() === 'comp3' || (document.getElementById('comp3') && document.getElementById('comp3').checked);

    document.querySelectorAll('.setup-comp2-qual').forEach(input => {
        input.disabled = !isComp2Enabled;
        if (!isComp2Enabled) input.classList.add('bg-slate-100', 'text-slate-400');
        else input.classList.remove('bg-slate-100', 'text-slate-400');
    });

    document.querySelectorAll('.setup-comp3-qual').forEach(input => {
        input.disabled = !isComp3Enabled;
        if (!isComp3Enabled) input.classList.add('bg-slate-100', 'text-slate-400');
        else input.classList.remove('bg-slate-100', 'text-slate-400');
    });
};

document.getElementById('comp2').addEventListener('change', handleCompQualifiersToggle);
document.getElementById('comp3').addEventListener('change', handleCompQualifiersToggle);
document.getElementById('inv-comp3').addEventListener('change', () => handleFormatChange());

competitionModeSelect.addEventListener('change', () => {
    handleFormatChange();
    // Switching into an official mode applies the federation apparatus set to every group.
    document.querySelectorAll('.setup-group-row').forEach(applyFederationApparatus);
});

const compLevelSelect = document.getElementById('competition-level');

// Suggestions for the state and district boxes, so places are spelled the same everywhere.
document.getElementById('om-state-list').innerHTML = INDIA_STATES.map(s => `<option value="${s}"></option>`).join('');
function fillDistrictList(state) {
    const list = DISTRICTS[placeName(state, INDIA_STATES)] || [];
    document.getElementById('om-district-list').innerHTML = list.map(d => `<option value="${d}"></option>`).join('');
}
['competition-territory-state', 'edit-comp-state'].forEach(id =>
    document.getElementById(id).addEventListener('input', (e) => fillDistrictList(e.target.value)));
document.getElementById('competition-territory-district').addEventListener('focus', () =>
    fillDistrictList(document.getElementById('competition-territory-state').value));
document.getElementById('edit-comp-district').addEventListener('focus', () =>
    fillDistrictList(document.getElementById('edit-comp-state').value));
bestPlayerCheckbox.addEventListener('change', () => {
    bestPlayerCountWrapper.classList.toggle('hidden', !bestPlayerCheckbox.checked);
});

document.getElementById('modal-cancel-btn').addEventListener('click', () => modal.classList.remove('active'));

// --- Image Upload Utilities ---
function calculateSize(img, maxWidth, maxHeight) {
    let width = img.width;
    let height = img.height;

    if (width > height) {
        if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
        }
    } else {
        if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
        }
    }
    return [width, height];
}

const handleImageUpload = (file, previewEl, errorEl, onSuccess) => {
    if (!file) return;

    const MAX_WIDTH = 800;
    const MAX_HEIGHT = 800;
    const MIME_TYPE = "image/jpeg";
    const QUALITY = 0.7;

    const blobURL = URL.createObjectURL(file);
    const img = new Image();
    img.src = blobURL;

    img.onerror = function () {
        URL.revokeObjectURL(this.src);
        errorEl.textContent = "That file could not be read as an image. Try a JPG or PNG.";
        errorEl.classList.remove('hidden');
    };

    img.onload = function () {
        URL.revokeObjectURL(this.src);
        const [newWidth, newHeight] = calculateSize(img, MAX_WIDTH, MAX_HEIGHT);
        const canvas = document.createElement("canvas");
        canvas.width = newWidth;
        canvas.height = newHeight;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, newWidth, newHeight);
        // Every visitor downloads this picture with the results, so keep it to about 100 KB.
        const compress = (quality, done) => canvas.toBlob(b => (b && b.size > 100000 && quality > 0.4) ? compress(quality - 0.1, done) : done(b), MIME_TYPE, quality);
        compress(QUALITY,
            (blob) => {
                const reader = new FileReader();
                reader.onload = (re) => {
                    const resultBase64 = re.target.result;

                    if (resultBase64.length > 1000000) {
                        errorEl.textContent = "Image is too large even after compression. Please choose a smaller file.";
                        previewEl.src = '';
                        previewEl.classList.add('hidden');
                        onSuccess(null);
                    } else {
                        errorEl.textContent = "";
                        previewEl.src = resultBase64;
                        previewEl.classList.remove('hidden');
                        onSuccess(resultBase64);
                    }
                };
                reader.readAsDataURL(blob);
            }
        );
    };
};

compImageInput.addEventListener('change', (e) => {
    handleImageUpload(e.target.files[0], imagePreview, setupError, (base64) => {
        competitionImageBase64 = base64;
        validateSetup();
    });
});

document.getElementById('edit-comp-image-input').addEventListener('change', (e) => {
    handleImageUpload(e.target.files[0], document.getElementById('edit-comp-image-preview'), document.getElementById('edit-comp-upload-error'), (base64) => {
        editingCompImageBase64 = base64;
    });
});

searchCompInput.addEventListener('input', () => {
    lobbyCurrentPage = 1;
    buildLobby();
});



// --- Role-aware competition setup ---------------------------------------
// Clubs run invitationals; district/state/national bodies run official events in their own territory.
const SETUP_RULES = {
    admin: { modes: null, levels: null, level: 'District' },
    national_admin: { modes: null, levels: null, level: 'National', title: 'New national competition' },
    state_admin: { modes: null, levels: ['District', 'Zonal', 'State'], level: 'State', title: 'New state competition', lockState: true },
    district_admin: { modes: null, levels: ['District', 'Zonal'], level: 'District', title: 'New district competition', lockState: true, lockDistrict: true },
    team: { modes: ['invitational'], levels: null, level: 'District', title: 'New invitational competition', mode: 'invitational' }
};
function configureSetupForRole() {
    const r = currentUser?.email === ADMIN_EMAIL ? 'admin' : (userProfile?.role || 'team');
    const rule = SETUP_RULES[r] || SETUP_RULES.team;
    const levelSel = document.getElementById('competition-level');
    [...competitionModeSelect.options].forEach(o => {
        if (!o.value) return;
        const ok = !rule.modes || rule.modes.includes(o.value);
        o.disabled = !ok; o.hidden = !ok;
    });
    [...levelSel.options].forEach(o => {
        const ok = !rule.levels || rule.levels.includes(o.value);
        o.disabled = !ok; o.hidden = !ok;
    });
    levelSel.value = rule.level;
    competitionModeSelect.value = rule.mode || '';
    handleFormatChange();
    document.querySelectorAll('.setup-group-row').forEach(applyFederationApparatus);
    const st = document.getElementById('competition-territory-state');
    const di = document.getElementById('competition-territory-district');
    st.value = userProfile?.state || ''; di.value = userProfile?.district || '';
    st.readOnly = !!rule.lockState; di.readOnly = !!rule.lockDistrict;
    st.classList.toggle('opacity-60', !!rule.lockState); di.classList.toggle('opacity-60', !!rule.lockDistrict);
    levelSel.dispatchEvent(new Event('change'));
    const title = document.getElementById('setup-title');
    if (title) title.textContent = rule.title || 'New competition';
    const note = document.getElementById('setup-role-note');
    if (note) {
        const msg = ['team', 'coach'].includes(r) ? 'Clubs can run invitational competitions. Federation and School Games events are run by district, state and national associations.'
            : OFFICIAL_ROLES.includes(r) ? `As ${Hub.ROLE_LABEL[r].toLowerCase()} for ${Hub.jurisdictionOf(userProfile, r).title}, this competition will be listed as an official event in your territory.` : '';
        note.textContent = msg;
        note.classList.toggle('hidden', !msg);
    }
}

// --- Deep links: ?c=<competitionId>[&display=board|panel&age=&gender=&flow=&cat=&app=] ---
// Screen links are copied from the big screen by the organiser/admin and open on any device.
let deepLinkDone = false;
let pendingDisplay = null;
let openingHash = location.hash; // #judge… address the site was opened with, or was on before signing in
function openDeepLinkOnce() {
    followCompLink();
    if (!Judges.onRoute(openingHash)) return;
    const to = openingHash;
    if (!currentUser) { switchPage('login'); return; }
    openingHash = '';
    if (location.hash === to) Judges.show(); else location.hash = to;
}
function followCompLink() {
    if (deepLinkDone) {
        // Signed in from the "not published yet" page: check again who may open the competition.
        if (currentUser && currentCompetitionId && pages.unpublished.classList.contains('active')) selectCompetition(currentCompetitionId, { fromHistory: true });
        return;
    }
    deepLinkDone = true;
    const params = new URLSearchParams(location.search);
    const c = params.get('c');
    if (!c) return;
    pendingDisplay = params.get('display') ? Object.fromEntries(params) : null;
    selectCompetition(c, { fromHistory: true });
}

// --- Hub (home desks, podiums, jurisdiction, big screen) -------
function initHubContext() {
    Hub.initHub({
        db, appId: __app_id,
        getCompetitions: () => competitions,
        getUser: () => currentUser,
        getProfile: () => userProfile,
        getClub: () => Clubs.current(),
        isHead: Clubs.isHead,
        getInvites: Invites.openInvites,
        invitesHtml: Invites.invitesHtml,
        isAdmin: () => !!currentUser && currentUser.email === ADMIN_EMAIL,
        switchPage: (id) => switchPage(id),
        openComp: (id) => document.dispatchEvent(new CustomEvent('comp-card-click', { detail: id })),
        goHome: () => { selectCompetition(null); },
        actions: {
            newComp: () => createCompBtn.click(),
            newScorebook: () => Scorebook.openCreateModal(),
            openRecord: () => profileBtn.click(),
            enterTeam: (id) => checkRegistrationAccess(id),
            lobbyDash: (mode) => document.getElementById(`btn-${mode}`)?.click()
        }
    });
}
Hub.bindHub();

document.addEventListener('click', async (e) => {
    // Big screen: only the organiser (competition owner) and the admin get the button.
    if (e.target.closest('[data-om-display]') && currentCompetitionData) {
        const canPresent = !!currentUser && (currentUser.email === ADMIN_EMAIL || currentUser.uid === currentCompetitionData.ownerId);
        if (canPresent) Hub.openDisplay(currentCompetitionData);
    }
    const share = e.target.closest('[data-om-share]');
    if (share && currentCompetitionId) {
        const url = `${location.origin}${location.pathname}?c=${encodeURIComponent(currentCompetitionId)}`;
        try {
            if (navigator.share && /Mobi|Android|iPhone/i.test(navigator.userAgent)) await navigator.share({ title: currentCompetitionData?.name || 'OneMallakhamb', url });
            else { await navigator.clipboard.writeText(url); share.textContent = 'Link copied ✓'; setTimeout(() => { share.textContent = 'Share link'; }, 2000); }
        } catch (err) { prompt('Copy this link:', url); }
    }
});

// --- URL Parameter Initialization (For Public Registration Link) ---
const urlParams = new URLSearchParams(window.location.search);
const registerCompId = urlParams.get('register');

if (registerCompId) {
    document.getElementById('main-header').style.display = 'none';
    const app = initializeApp(__firebase_config);
    db = getFirestore(app);
    auth = getAuth(app);
    useLocalEmulators(db, auth);
    Accounts.initAccounts({
        db, appId: __app_id,
        getUser: () => currentUser,
        getProfile: () => userProfile,
        getCompetitions: () => competitions,
        isAdmin: () => !!currentUser && currentUser.email === ADMIN_EMAIL,
        onChange: () => renderUserDashboard(),
        getClaimedIds: PlayerIds.claimedIds,
        getClubUid: () => Clubs.current()?.uid,
        claimId: claimPlayerId
    });
    initPlayerTools();

    switchPage('registration');

    onAuthStateChanged(auth, async user => {
        if (currentUser && currentUser.uid !== user?.uid) clearAccountScreens();
        currentUser = user;
        if (user) {
            const userDoc = await getDoc(doc(db, `/artifacts/${__app_id}/public/data/users`, user.uid));
            if (userDoc.exists()) {
                userProfile = tidyUser(userDoc.data());
                await applyOfficialRole(user);
                checkRegistrationAccess(registerCompId);
            } else if (savedProfileOf === user.uid) {
                return; // an answer from before the profile was saved
            } else if (user.email === ADMIN_EMAIL) {
                // The admin account has no profile of its own and must not be sent off to make one.
                userProfile = { role: 'admin', name: '' };
                checkRegistrationAccess(registerCompId);
            } else {
                userProfile = null;
                document.getElementById('main-header').style.display = 'block';
                switchPage('profile');
                loadProfileForEditing();
            }
        } else {
            userProfile = null;
            checkRegistrationAccess(registerCompId);
        }
    });
} else {
    initializeAppWithAuth();
}

// --- Admin Roles Dashboard Logic ---
const adminRolesBtn = document.getElementById('admin-roles-btn');
document.getElementById('create-scorebook-btn')?.addEventListener('click', () => Scorebook.openCreateModal());

if (adminRolesBtn) {
    adminRolesBtn.addEventListener('click', () => {
        switchPage('role-management');
        loadAdminRoles();
        Judges.renderAdmin(document.getElementById('judge-admin'));
        if (typeof loadAdminDirectory === 'function') loadAdminDirectory();
    });
}

const loadAdminRoles = async () => {
    const listEl = document.getElementById('assigned-roles-list');
    listEl.innerHTML = '<tr><td colspan="4" class="p-4 text-center">Loading...</td></tr>';
    try {
        const q = query(collection(db, `/artifacts/${__app_id}/public/data/admin_roles`));
        const snap = await getDocs(q);
        listEl.innerHTML = '';
        if (snap.empty) {
            listEl.innerHTML = '<tr><td colspan="4" class="p-4 text-center text-slate-500">No roles assigned yet.</td></tr>';
            return;
        }
        snap.forEach(docSnap => {
            const data = cleanDeep(docSnap.data());
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td class="p-3 border-b border-slate-100 dark:border-slate-800 font-medium">${data.email}</td>
                <td class="p-3 border-b border-slate-100 dark:border-slate-800"><span class="bg-blue-100 text-blue-700 px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider">${data.role}</span></td>
                <td class="p-3 border-b border-slate-100 dark:border-slate-800">${data.state || '-'}${data.district ? ' / ' + data.district : ''}</td>
                <td class="p-3 border-b border-slate-100 dark:border-slate-800">
                    <button class="delete-role-btn text-red-500 hover:text-red-700 font-bold text-xs uppercase" data-id="${docSnap.id}">Revoke</button>
                </td>
            `;
            listEl.appendChild(tr);
        });

        document.querySelectorAll('.delete-role-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                if (confirm('Revoke this role?')) {
                    await deleteDoc(doc(db, `/artifacts/${__app_id}/public/data/admin_roles`, e.target.dataset.id)).catch(saveFailed);
                    loadAdminRoles();
                }
            });
        });
    } catch (e) {
        console.error(e);
        listEl.innerHTML = '<tr><td colspan="4" class="p-4 text-center text-red-500">Error loading roles.</td></tr>';
    }
};

const assignRoleBtn = document.getElementById('assign-role-btn');
if (assignRoleBtn) {
    assignRoleBtn.addEventListener('click', async () => {
        const email = document.getElementById('assign-role-email').value.trim().toLowerCase();
        const role = document.getElementById('assign-role-select').value;
        const state = document.getElementById('assign-role-state').value.trim();
        const district = document.getElementById('assign-role-district').value.trim();
        const msg = document.getElementById('assign-role-msg');
        
        const roleError = !email ? 'Email is required'
            : (role === 'district_admin' && (!state || !district)) ? 'A district association needs both a state and a district.'
            : (role === 'state_admin' && !state) ? 'A state association needs a state.' : '';
        if (roleError) {
            msg.textContent = roleError;
            msg.className = 'mt-3 text-sm font-semibold text-red-500 block';
            return;
        }

        try {
            assignRoleBtn.disabled = true;
            assignRoleBtn.textContent = 'Saving...';
            await setDoc(doc(db, `/artifacts/${__app_id}/public/data/admin_roles`, email), {
                email, role, state, district,
                assignedAt: Date.now(),
                assignedBy: currentUser.email
            });
            msg.textContent = 'Role assigned successfully!';
            msg.className = 'mt-3 text-sm font-semibold text-green-500 block';
            document.getElementById('assign-role-email').value = '';
            document.getElementById('assign-role-state').value = '';
            document.getElementById('assign-role-district').value = '';
            loadAdminRoles();
        } catch (e) {
            console.error(e);
            msg.textContent = 'Failed to assign role.';
            msg.className = 'mt-3 text-sm font-semibold text-red-500 block';
        } finally {
            assignRoleBtn.disabled = false;
            assignRoleBtn.textContent = 'Assign Role';
            setTimeout(() => { msg.classList.add('hidden'); }, 3000);
        }
    });
}

document.getElementById('admin-cleanup-btn')?.addEventListener('click', openCleanup);

// --- Audit Logs Logic ---
const adminAuditBtn = document.getElementById('admin-audit-btn');
if (adminAuditBtn) {
    adminAuditBtn.addEventListener('click', () => {
        switchPage('audit-logs');
        loadAuditLogs();
    });
}

const refreshAuditBtn = document.getElementById('refresh-audit-btn');
if (refreshAuditBtn) {
    refreshAuditBtn.addEventListener('click', () => loadAuditLogs());
}

const loadAuditLogs = async () => {
    const listEl = document.getElementById('audit-logs-list');
    listEl.innerHTML = '<tr><td colspan="7" class="p-4 text-center">Loading audit logs...</td></tr>';
    
    try {
        const auditRef = collection(db, `/artifacts/${__app_id}/public/data/audit_logs`);
        const snap = await getDocs(query(auditRef, orderBy('timestamp', 'desc'), limit(500)));
        
        if (snap.empty) {
            listEl.innerHTML = '<tr><td colspan="7" class="p-4 text-center text-slate-500">No audit logs found.</td></tr>';
            return;
        }

        const logs = [];
        snap.forEach(docSnap => logs.push({ id: docSnap.id, ...docSnap.data() }));
        
        // Sort manually by timestamp desc
        logs.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

        listEl.innerHTML = '';
        const esc = Hub.esc;
        const cell = 'p-3 border-b border-slate-100 dark:border-slate-800 text-xs align-top';
        const label = (a) => String(a || '').toLowerCase().replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
        // Newest first; older entries written before the audit format was settled still show.
        logs.slice(0, 500).forEach(log => {
            const who = log.performedBy || log.userId || log.user_id || '—';
            const comp = log.competitionName || log.competitionId || log.competition_id || '';
            const what = [log.category || (log.event_type ? `${log.event_type} / ${log.score_type}` : ''), log.athleteName || log.athleteId || log.athlete_id || ''].filter(Boolean).join(' · ');
            const oldV = log.oldValue ?? log.old_score ?? '';
            const newV = log.newValue ?? log.new_score ?? '';
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td class="${cell} whitespace-nowrap">${log.timestamp ? new Date(log.timestamp).toLocaleString() : '—'}</td>
                <td class="${cell} font-semibold">${esc(label(log.action))}</td>
                <td class="${cell}">${esc(who)}</td>
                <td class="${cell}">${esc(comp)}</td>
                <td class="${cell}">${esc(what)}${log.details ? `<div class="text-slate-500 mt-1">${esc(log.details)}</div>` : ''}</td>
                <td class="${cell} text-right font-mono">${esc(String(oldV)) || '—'}</td>
                <td class="${cell} text-right font-mono font-bold">${esc(String(newV)) || '—'}</td>
            `;
            listEl.appendChild(tr);
        });

    } catch (e) {
        console.error(e);
        listEl.innerHTML = '<tr><td colspan="7" class="p-4 text-center text-red-500">Error loading audit logs.</td></tr>';
    }
};


// --- Admin Directory Logic ---

let adminDirectoryData = {
    states: {}, // Format: { "Maharashtra": { districts: { "Mumbai": [] }, items: [] } }
};
let allSystemUsers = [];

async function loadAdminDirectory() {
    const hierarchyList = document.getElementById('directory-hierarchy-list');
    hierarchyList.innerHTML = '<p class="text-xs text-slate-500 italic">Loading territories...</p>';

    try {
        const usersRef = collection(db, `/artifacts/${__app_id}/public/data/users`);
        const snap = await getDocs(usersRef);
        
        allSystemUsers = [];
        adminDirectoryData = { states: {} };

        snap.docs.forEach(doc => {
            const item = userFrom(doc);
            if (item.mergedInto) return; // merged placeholders live on only as OM-ID aliases
            allSystemUsers.push(item);
            
            const state = item.state || 'Unassigned';
            const district = item.district || 'Unassigned';

            if (!adminDirectoryData.states[state]) {
                adminDirectoryData.states[state] = { districts: {}, items: [] };
            }
            if (!adminDirectoryData.states[state].districts[district]) {
                adminDirectoryData.states[state].districts[district] = { items: [] };
            }

            adminDirectoryData.states[state].items.push(item);
            adminDirectoryData.states[state].districts[district].items.push(item);
        });

        renderDirectoryHierarchy();
    } catch (err) {
        console.error("Error loading directory", err);
        hierarchyList.innerHTML = '<p class="text-xs text-red-500 italic">Failed to load territories.</p>';
    }
}

function renderDirectoryHierarchy() {
    // Feed the role-assignment suggestions with the exact spellings players use.
    const states = Object.keys(adminDirectoryData.states).filter(s => s !== 'Unassigned').sort();
    const districts = [...new Set(states.flatMap(s => Object.keys(adminDirectoryData.states[s].districts)))].filter(d => d !== 'Unassigned').sort();
    const sl = document.getElementById('om-state-list'), dl = document.getElementById('om-district-list');
    if (sl) sl.innerHTML = states.map(s => `<option value="${Hub.esc(s)}">`).join('');
    if (dl) dl.innerHTML = districts.map(d => `<option value="${Hub.esc(d)}">`).join('');

    const list = document.getElementById('directory-hierarchy-list');
    let html = '<ul class="space-y-1 text-sm">';
    
    Object.keys(adminDirectoryData.states).sort().forEach(state => {
        html += `
            <li>
                <div class="flex items-center justify-between p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded cursor-pointer transition font-semibold text-slate-700 dark:text-slate-200" onclick="selectDirectoryTerritory(${js(state, null)})">
                    <span>${state}</span>
                    <span class="text-xs bg-slate-300 dark:bg-slate-600 px-1.5 rounded">${adminDirectoryData.states[state].items.length}</span>
                </div>
                <ul class="ml-4 pl-2 border-l border-slate-300 dark:border-slate-600 space-y-1 mt-1 hidden" id="dir-state-${state.replace(/\s/g,'')}">
        `;
        
        Object.keys(adminDirectoryData.states[state].districts).sort().forEach(district => {
            html += `
                <li class="flex items-center justify-between p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded cursor-pointer transition text-slate-600 dark:text-slate-300" onclick="selectDirectoryTerritory(${js(state, district)})">
                    <span class="text-xs">${district}</span>
                    <span class="text-[10px] bg-slate-200 dark:bg-slate-700 px-1.5 rounded">${adminDirectoryData.states[state].districts[district].items.length}</span>
                </li>
            `;
        });
        
        html += '</ul></li>';
    });
    
    html += '</ul>';
    list.innerHTML = html;
}

window.selectDirectoryTerritory = function(state, district) {
    if(!district) {
        const ul = document.getElementById(`dir-state-${state.replace(/\s/g,'')}`);
        if(ul) ul.classList.toggle('hidden');
    }

    const title = district ? `${district}, ${state}` : state;
    document.getElementById('directory-main-title').textContent = title;
    
    let items = [];
    if (district) {
        items = adminDirectoryData.states[state].districts[district].items;
    } else {
        items = adminDirectoryData.states[state].items;
    }
    
    renderDirectoryMainList(items);
    document.getElementById('directory-action-panel').innerHTML = '<p class="text-sm text-slate-500 italic text-center mt-10">Select an item to view actions.</p>';
};

function renderDirectoryMainList(items) {
    const list = document.getElementById('directory-main-list');
    if (items.length === 0) {
        list.innerHTML = '<tr><td colspan="3" class="p-8 text-center text-slate-400 italic">No items found</td></tr>';
        return;
    }
    
    let html = '';
    items.forEach(item => {
        let typeBadge = '';
        if(item.role === 'team') typeBadge = '<span class="bg-blue-100 text-blue-700 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider">Team</span>';
        else if(item.role === 'player') typeBadge = '<span class="bg-purple-100 text-purple-700 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider">Player</span>';
        else typeBadge = `<span class="bg-amber-100 text-amber-700 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider">${item.role}</span>`;
        
        const isPlaceholder = item.isPlaceholder ? '<span class="ml-2 text-red-500 text-[10px] font-bold">(Placeholder)</span>' : '';
        
        html += `
            <tr class="hover:bg-slate-50 dark:hover:bg-slate-800 border-b border-slate-100 dark:border-slate-800 cursor-pointer transition" onclick="selectDirectoryItem(${js(item.uid)})">
                <td class="p-3 font-semibold flex items-center">${item.name || item.email || 'Unknown'} ${isPlaceholder}</td>
                <td class="p-3">${typeBadge}</td>
                <td class="p-3 text-xs text-slate-500">${item.email || 'N/A'}</td>
            </tr>
        `;
    });
    
    list.innerHTML = html;
}

window.selectDirectoryItem = function(uid) {
    const item = allSystemUsers.find(u => u.uid === uid);
    if (!item) return;
    
    const panel = document.getElementById('directory-action-panel');
    let html = `
        <div class="mb-6">
            <h4 class="text-xl font-bold text-slate-800 dark:text-slate-100">${item.name || 'Unknown'}</h4>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-1 uppercase tracking-wider font-bold">${item.role}</p>
        </div>
        <div class="space-y-3 text-sm text-slate-700 dark:text-slate-200 mb-8">
            <div class="flex justify-between border-b border-slate-200 dark:border-slate-700 pb-1">
                <span class="font-semibold">Email:</span> <span>${item.email || 'N/A'}</span>
            </div>
            <div class="flex justify-between border-b border-slate-200 dark:border-slate-700 pb-1">
                <span class="font-semibold">State:</span> <span>${item.state || 'N/A'}</span>
            </div>
            <div class="flex justify-between border-b border-slate-200 dark:border-slate-700 pb-1">
                <span class="font-semibold">District:</span> <span>${item.district || 'N/A'}</span>
            </div>
        </div>
    `;
    
    if (item.isPlaceholder && currentUser && currentUser.email === ADMIN_EMAIL) {
        html += `
            <div class="bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 p-4 rounded-xl shadow-sm">
                <h5 class="font-bold text-blue-700 dark:text-blue-400 mb-2 flex items-center gap-1">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"></path></svg>
                    Merge Account
                </h5>
                <p class="text-xs text-slate-600 dark:text-slate-400 mb-3">Merge this placeholder into a real user's account. This transfers all points and rosters, then deletes this placeholder.</p>
                <input type="email" id="merge-target-email" placeholder="Target Account Email" class="w-full text-sm p-2 border border-slate-300 dark:border-slate-600 rounded bg-slate-50 dark:bg-slate-800 mb-3 outline-none focus:ring-2 focus:ring-blue-500">
                <button onclick="executeMerge(${js(uid)})" class="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 rounded text-sm transition">Execute Merge</button>
                <div id="merge-status" class="mt-2 text-xs font-bold hidden"></div>
            </div>
        `;
    }
    
    panel.innerHTML = html;
};

window.executeMerge = async function(placeholderUid) {
    if(currentUser.email !== ADMIN_EMAIL) return alert("Unauthorized.");
    
    const targetEmail = document.getElementById('merge-target-email').value.trim().toLowerCase();
    const statusEl = document.getElementById('merge-status');
    
    if(!targetEmail) {
        statusEl.textContent = "Please enter an email.";
        statusEl.classList.add('text-red-500');
        statusEl.classList.remove('hidden');
        return;
    }
    
    statusEl.textContent = "Processing...";
    statusEl.classList.remove('text-red-500');
    statusEl.classList.add('text-blue-500');
    statusEl.classList.remove('hidden');
    
    try {
        const usersRef = collection(db, `/artifacts/${__app_id}/public/data/users`);
        const q = query(usersRef, where("email", "==", targetEmail));
        const snap = await getDocs(q);
        
        const people = snap.docs.map(d => userFrom(d)).filter(u => !u.isPlaceholder && !u.mergedInto);
        if (people.length !== 1) {
            statusEl.textContent = people.length ? 'More than one account has this email. Remove the wrong one first.' : 'No account found with this email.';
            statusEl.classList.add('text-red-500');
            return;
        }
        const targetUid = people[0].uid, from = allSystemUsers.find(u => u.uid === placeholderUid);
        if (!confirm(`Move everything from "${from?.name || 'this placeholder'}"${from?.team ? ` (${from.team})` : ''} to ${people[0].name || 'the account'} (${targetEmail}, ${people[0].team || 'no club'})? This cannot be undone.`)) { statusEl.classList.add('hidden'); return; }
        const moved = await Accounts.mergePlaceholder(placeholderUid, targetUid);
        statusEl.textContent = `Merge successful — ${moved} competition result(s) moved.`;

        statusEl.classList.replace('text-blue-500', 'text-green-500');
        
        setTimeout(() => {
            loadAdminDirectory();
        }, 1500);
        
    } catch(err) {
        console.error(err);
        statusEl.textContent = "Error: " + err.message;
        statusEl.classList.add('text-red-500');
    }
}
