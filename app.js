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
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, onSnapshot, setDoc, deleteDoc, addDoc, collection, query, serverTimestamp, where, getDocs, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// --- State ---
const ADMIN_EMAIL = "mrugankpatharepersonal@gmail.com";
let allAthletes = [], competitionSettings = {}, competitionState = {};
let currentGroupKey = null, currentCompetitionId = null;
let confirmAction = null, db, auth, currentUser = null, currentUserData = null;
let competitions = [];
let unsubscribeCompetition, unsubscribeLobby, unsubscribeBanner;
let parsedRoster = null;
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

// --- Page Elements ---
const pages = { 
    login: document.getElementById('login-page'), 
    onboarding: document.getElementById('onboarding-page'),
    teamDashboard: document.getElementById('team-dashboard-page'),
    playerDashboard: document.getElementById('player-dashboard-page'),
    lobby: document.getElementById('lobby-page'), 
    setup: document.getElementById('setup-page'), 
    dashboard: document.getElementById('dashboard-page'), 
    groupScoring: document.getElementById('group-scoring-page'), 
    finalsScoring: document.getElementById('finals-scoring-page'),
    registration: document.getElementById('registration-page')
};

const loadingOverlay = document.getElementById('loading-overlay');
const userEmailSpan = document.getElementById('user-email');
const loginBtn = document.getElementById('login-btn');
const logoutBtn = document.getElementById('logout-btn');
const createCompBtn = document.getElementById('create-comp-btn');
const adminArchiveBtn = document.getElementById('admin-archive-btn');
const loginError = document.getElementById('login-error');
const getFeaturedBanner = document.getElementById('get-featured-banner');

const featuredCompsSection = document.getElementById('featured-comps-section');
const featuredCompetitionList = document.getElementById('featured-competition-list');
const competitionList = document.getElementById('competition-list');
const searchCompInput = document.getElementById('search-comp-input');

const competitionNameInput = document.getElementById('competition-name');
const organizerPasscodeInput = document.getElementById('organizer-passcode');
const setupError = document.getElementById('setup-error');
const csvFileInput = document.getElementById('csv-file-input');
const csvInstruction = document.getElementById('csv-instruction');
const uploadError = document.getElementById('upload-error');
const fedFormatRadio = document.getElementById('fed-format');
const invitationalFormatRadio = document.getElementById('invitational-format');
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
const addAthleteName = document.getElementById('add-athlete-name');
const addAthleteTeamSelect = document.getElementById('add-athlete-team-select');
const addAthleteTeamCustom = document.getElementById('add-athlete-team-custom');
const addAthleteError = document.getElementById('add-athlete-error');
const addAthleteGroupLabel = document.getElementById('add-athlete-group-label');

const addTeamModal = document.getElementById('add-team-modal');
const addTeamSelect = document.getElementById('add-team-select');
const addTeamCustom = document.getElementById('add-team-custom');
const addTeamNamesArea = document.getElementById('add-team-names');
const addTeamError = document.getElementById('add-team-error');
const addTeamGroupLabel = document.getElementById('add-team-group-label');
const addTeamMaxLimit = document.getElementById('add-team-max-limit');

const dashboardImage = document.getElementById('dashboard-image');
const compImageInput = document.getElementById('comp-image-input');
const imagePreview = document.getElementById('image-preview');
const editAthleteModal = document.getElementById('edit-athlete-modal');
const editAthleteNameInput = document.getElementById('edit-athlete-name');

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
const adminBannerBtn = document.getElementById('admin-banner-btn');
const bannerSettingsModal = document.getElementById('banner-settings-modal');
const newBannerTextInput = document.getElementById('new-banner-text');
const bannerTextList = document.getElementById('banner-text-list');

// Registration UI elements
const regSetupModal = document.getElementById('registration-setup-modal');
const regEnableToggle = document.getElementById('reg-enable-toggle');
const regConfigSection = document.getElementById('reg-config-section');
const regGroupsContainer = document.getElementById('reg-groups-container');
const regSaveBtn = document.getElementById('save-reg-setup-btn');

let currentScoring = {};

// --- Globals functions exposure ---
window.toggleAccordion = function(id) {
    const el = document.getElementById(id);
    if(el) { el.classList.toggle('hidden'); }
};

const formatDate = (start, end) => {
    if (!start && !end) return 'Date TBD';
    const startStr = start ? new Date(start).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
    if (!end || start === end) return startStr;
    const endStr = end ? new Date(end).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
    return `${startStr} - ${endStr}`;
};

// --- Core Functions ---
const switchPage = (pageId) => {
    Object.values(pages).forEach(page => {
        if(page) page.classList.remove('active');
    });
    setTimeout(() => { if(pages[pageId]) pages[pageId].classList.add('active'); }, 50);
    loadingOverlay.style.display = 'none';
};

const routeUserByRole = (role) => {
    // If we are currently trying to view a public registration page, intercept!
    if (new URLSearchParams(window.location.search).get('register')) {
        loadPublicRegistration(new URLSearchParams(window.location.search).get('register'));
        return;
    }

    if (role === 'organizer') {
        switchPage('lobby');
    } else if (role === 'team' || role === 'coach') {
        loadTeamDashboard();
        switchPage('teamDashboard');
    } else if (role === 'player') {
        switchPage('playerDashboard');
    } else {
        switchPage('lobby');
    }
};

const isAssignedScorer = (groupKey) => {
    if (!currentUser) return false;
    if (competitionSettings && competitionSettings.scorers && competitionSettings.scorers[currentUser.email.toLowerCase()]) {
        return competitionSettings.scorers[currentUser.email.toLowerCase()].includes(groupKey);
    }
    return false;
};

const saveStateToFirestore = async (dataToSave) => {
    if (!currentCompetitionId || !currentUser) return;
    
    const isOwner = document.body.classList.contains('is-owner');
    const isAdmin = document.body.classList.contains('is-admin');
    let isAnyScorer = false;
    if (competitionSettings && competitionSettings.scorers && competitionSettings.scorers[currentUser.email.toLowerCase()]) {
        isAnyScorer = true;
    }

    if (!isOwner && !isAdmin && !isAnyScorer) return; 

    const competitionDocRef = doc(db, `/artifacts/${__app_id}/public/data/competitions`, currentCompetitionId);
    try {
        await setDoc(competitionDocRef, dataToSave, { merge: true });
    } catch (error) {
        console.error("Error saving state to Firestore:", error);
    }
};

const validateSetup = () => {
    const name = competitionNameInput.value.trim();
    const startDate = document.getElementById('competition-start-date').value;
    const endDate = document.getElementById('competition-end-date').value;
    const passcode = organizerPasscodeInput.value.trim().length === 6;
    const format = fedFormatRadio.checked || invitationalFormatRadio.checked;
    
    startCompBtn.disabled = !(name && startDate && endDate && passcode && format);
};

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
    if (!pages.lobby || !pages.lobby.classList.contains('active')) return;

    const updateText = () => {
        bannerRotatingText.classList.remove('fade-text');
        void bannerRotatingText.offsetWidth; 
        bannerRotatingText.textContent = bannerTexts[index];
        bannerRotatingText.classList.add('fade-text');
        index = (index + 1) % bannerTexts.length;
    };
    updateText();
    if(bannerTexts.length > 1) {
        bannerInterval = setInterval(updateText, 4000);
    }
}

async function saveBannerSettings() {
     const bannerDocRef = doc(db, `/artifacts/${__app_id}/public/data/competitions`, 'global_settings');
     try {
        await setDoc(bannerDocRef, { bannerTexts: bannerTexts }, { merge: true });
    } catch (error) {
        console.error("Error saving banner settings", error);
    }
}

function renderBannerSettingsList() {
    bannerTextList.innerHTML = bannerTexts.map((text, idx) => `
        <li class="flex justify-between items-center bg-slate-50 p-2 rounded-lg border border-slate-100">
            <span class="text-sm font-medium text-slate-700">${text}</span>
            <button class="text-red-500 hover:text-red-700 font-bold px-2" onclick="removeBannerText(${idx})">&times;</button>
        </li>
    `).join('');
}

window.removeBannerText = (index) => {
    bannerTexts.splice(index, 1);
    renderBannerSettingsList();
    saveBannerSettings();
};

const isHangingEligible = (athlete) => {
    const maleAgeGroups = ['A-18', 'U-18', 'U-17', 'U-19'];
    return athlete.gender.toLowerCase().startsWith('m') && maleAgeGroups.includes(athlete.agegroup.toUpperCase());
};

const getQualifiers = (list, scoreFn, tieBreakFn, count) => {
    const sorted = [...list].sort((a,b) => { const diff = scoreFn(b) - scoreFn(a); return diff !== 0 ? diff : tieBreakFn(b) - tieBreakFn(a); });
    const qualifiers = []; const teamCount = {};
    for(const athlete of sorted){ if(qualifiers.length >= count) break; const key = `${athlete.team}|${athlete.agegroup}|${athlete.gender}`; const tc = teamCount[key] || 0; if(tc < 2){ qualifiers.push(athlete.id); teamCount[key] = tc + 1; } }
    return qualifiers;
};

const calculateScores = (inputs, formatType) => {
    const { j1, j2, j3, j4, superior, time, deductions } = inputs;
    let timeDeduction = 0;
    if (time > 90) {
        const timeOver = time - 90;
        if (timeOver <= 3) timeDeduction = 0.20;
        else if (timeOver <= 5) timeDeduction = 0.30;
        else if (timeOver <= 9) timeDeduction = 0.40;
        else timeDeduction = 0.50;
    }

    if (formatType === '3_judge') {
        const jScores = [j1, j2, j3].filter(s => typeof s === 'number' && !isNaN(s));
        if (jScores.length < 3) return { averageScore: 0, tieBreakerScore: 0, jScores: [], superior: 0, time: 0, deductions: 0, timeDeduction: 0 };
        const total = jScores.reduce((a, b) => a + b, 0);
        const averageScore = (total / 3) - timeDeduction - deductions;
        const tieBreakerScore = j1;
        return { jScores, superior: j1, time, deductions, timeDeduction, averageScore, tieBreakerScore };
    } else { 
        const jScores = [j1, j2, j3, j4].filter(s => typeof s === 'number' && !isNaN(s));
        if (jScores.length < 4) return { averageScore: 0, tieBreakerScore: 0, jScores: [], superior: 0, time: 0, deductions: 0, timeDeduction: 0 };
        const x = (jScores.reduce((a, b) => a + b, 0) - Math.max(...jScores) - Math.min(...jScores)) / 2;
        const averageScore = x - timeDeduction - deductions;
        const baseScore = ((x + superior) / 2) - timeDeduction - deductions;
        const tieBreakerScore = baseScore;
        return { jScores, superior, time, deductions, timeDeduction, averageScore, baseScore, tieBreakerScore };
    }
};

const showConfirm = (title, text, onConfirm) => {
    confirmModalTitle.textContent = title;
    confirmModalText.textContent = text;
    confirmAction = onConfirm;
    confirmModal.classList.add('active');
};

const declareComp2FromComp1 = (groupKey) => {
    const state = competitionState[groupKey];
    if (!state || !state.qualifiers.comp2_all_round) return;
    state.qualifiers.comp2_all_round.forEach(athleteId => {
        const athlete = allAthletes.find(a => a.id === athleteId);
         if (competitionSettings.type === 'invitational') {
             if (!athlete.scores.comp2) athlete.scores.comp2 = {};
         } else {
             if (athlete) athlete.scores.comp2 = JSON.parse(JSON.stringify(athlete.scores.comp1));
         }
    });
    state.comp2_declared = true;
    saveStateToFirestore({ allAthletes, competitionState });
};

const declareComp3FromComp1 = (groupKey) => {
    const state = competitionState[groupKey];
    if (!state) return;
    const apparatuses = ['pole', 'rope', 'hanging'];
    apparatuses.forEach(app => {
        const qualifierKey = `comp3_${app}`;
        if (state.qualifiers[qualifierKey]) {
            state.qualifiers[qualifierKey].forEach(athleteId => {
                const athlete = allAthletes.find(a => a.id === athleteId);
                const eventType = app.charAt(0).toUpperCase();
                if (athlete && athlete.scores.comp1?.[eventType]) {
                    if (!athlete.scores.comp3) athlete.scores.comp3 = {};
                    athlete.scores.comp3[eventType] = JSON.parse(JSON.stringify(athlete.scores.comp1[eventType]));
                }
            });
        }
    });
    state.comp3_declared = true;
    saveStateToFirestore({ allAthletes, competitionState });
};

const downloadCSV = (csvContent, filename) => {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
};

function refreshAllCalculationsAndDisplays() {
    if (!allAthletes || allAthletes.length === 0) return;
    allAthletes.forEach(a => {
        a.comp1_totalScore = (a.scores?.comp1?.P?.averageScore || 0) + (a.scores?.comp1?.R?.averageScore || 0) + (isHangingEligible(a) ? (a.scores?.comp1?.H?.averageScore || 0) : 0);
        a.comp2_totalScore = (a.scores?.comp2?.P?.averageScore || 0) + (a.scores?.comp2?.R?.averageScore || 0) + (isHangingEligible(a) ? (a.scores?.comp2?.H?.averageScore || 0) : 0);
    });
    buildGroupSelectionDashboard();
    if (pages.groupScoring && pages.groupScoring.classList.contains('active')) buildGroupScoringPage(currentGroupKey);
    if (pages.finalsScoring && pages.finalsScoring.classList.contains('active')) buildFinalsScoringPage(currentGroupKey);
    
    buildRecentScoresWidget();
    displayFancyResults();
}

function buildRecentScoresWidget() {
    let recent = [];
    allAthletes.forEach(a => {
        if(a.scores) {
            ['comp1', 'comp2', 'comp3'].forEach(comp => {
                if(a.scores[comp]) {
                    ['P', 'R', 'H'].forEach(evt => {
                        if(a.scores[comp][evt] && a.scores[comp][evt].timestamp) {
                            recent.push({
                                name: a.name,
                                team: a.team,
                                app: {P:'Pole', R:'Rope', H:'Hanging'}[evt],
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
    if(!container) return;

    if(recent.length === 0) {
        container.innerHTML = '<span class="text-xs text-slate-400 italic font-medium">No points scored yet...</span>';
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
    if(rank === 1) return 'bg-yellow-100/70 border-yellow-300 text-yellow-900';
    if(rank === 2) return 'bg-slate-200/70 border-slate-300 text-slate-800';
    if(rank === 3) return 'bg-orange-100/70 border-orange-300 text-orange-900';
    return 'bg-white text-slate-700 hover:bg-slate-50 border-b border-slate-100';
}

function getTeamStandingsHtml(athletesInGroup, scoreField, teamCount) {
    const teamsMap = {};
    athletesInGroup.forEach(a => {
        if (a[scoreField] > 0) {
            if (!teamsMap[a.team]) teamsMap[a.team] = { team: a.team, athletes: [] };
            teamsMap[a.team].athletes.push(a);
        }
    });
    const qualifiedTeams = Object.values(teamsMap);
    if (qualifiedTeams.length === 0) return `<div class="text-slate-400 italic text-sm mt-4">No team scores yet.</div>`;

    qualifiedTeams.forEach(t => {
        t.athletes.sort((x, y) => y[scoreField] - x[scoreField]);
        t.teamTotal = t.athletes.slice(0, teamCount).reduce((s, a) => s + a[scoreField], 0);
        t.contributors = t.athletes.slice(0, teamCount).length;
    });
    qualifiedTeams.sort((x, y) => y.teamTotal - x.teamTotal);

    return `
        <div class="mt-6 border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm">
            <div class="px-5 py-3 bg-indigo-50 border-b border-indigo-100"><h5 class="text-sm font-bold text-indigo-800">Team Championship (Best ${teamCount})</h5></div>
            <div class="max-h-48 overflow-y-auto">
                <table class="w-full text-sm text-left">
                    <thead class="text-[10px] font-bold uppercase bg-white text-slate-400 sticky top-0 border-b border-slate-100">
                        <tr><th class="px-4 py-2">Rank</th><th class="px-4 py-2">Team</th><th class="px-4 py-2 text-right">Total</th></tr>
                    </thead>
                    <tbody>
                        ${qualifiedTeams.map((t, i) => {
                            const rStyle = getRankStyle(i+1);
                            return `<tr class="${rStyle} transition-colors"><td class="px-4 py-2 font-bold text-center w-12 opacity-80">${i+1}</td><td class="px-4 py-2 font-bold">${t.team}</td><td class="px-4 py-2 text-right font-mono font-black">${t.teamTotal.toFixed(3)}</td></tr>`
                        }).join('')}
                    </tbody>
                </table>
            </div>
        </div>`;
}

function displayFancyResults() {
    const container = document.getElementById('fancy-results-content');
    if(!container) return;

    const groupedAthletes = {};
    
    allAthletes.forEach(a => {
        const keys = [];
        if (competitionSettings.type === 'invitational') {
            const app = a.apparatus ? a.apparatus.charAt(0).toUpperCase() + a.apparatus.slice(1).toLowerCase() : 'Unknown';
            keys.push(`${a.agegroup} / ${a.gender} / ${app}`);

            const isBestChamp = a['best-championship'] && a['best-championship'].toLowerCase() === 'yes';
            if(isBestChamp && competitionState[`Best Player - ${a.gender}`]) {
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
        container.innerHTML = `<div class="bg-slate-50 rounded-xl p-8 text-center text-slate-400 italic">No athletes loaded.</div>`;
        return;
    }

    sortedGroupKeys.forEach(groupKey => {
        const athletes = groupedAthletes[groupKey];
        const state = competitionState[groupKey];
        if (!state) return;

        let scoreField = 'comp1_totalScore';
        let isLocked = state.phase !== 'comp1_scoring'; 
        if (competitionSettings.type === 'invitational' && groupKey.startsWith('Best Player')) {
            scoreField = 'comp2_totalScore';
            isLocked = state.comp2_locked;
        } else if (competitionSettings.type !== 'invitational' && competitionSettings.runComp2 && state.phase === 'finals_scoring') {
            scoreField = state.comp2_declared ? 'comp2_totalScore' : 'comp1_totalScore';
            if (state.comp2_locked) isLocked = true;
        }

        const scoredAthletes = athletes.filter(a => a[scoreField] > 0);
        
        scoredAthletes.sort((a,b) => {
            if(b[scoreField] !== a[scoreField]) return b[scoreField] - a[scoreField];
            return 0;
        });

        const tagClass = isLocked ? 'text-green-700 bg-green-100 border-green-200' : 'text-amber-700 bg-amber-100 border-amber-200';
        const tagText = isLocked ? 'Final Result' : 'Live Standings';
        const cleanKey = groupKey.replace(/[\s/]/g, '_');
        
        const overrideBtnHtml = (isAdmin && isLocked) ? `<button data-group="${groupKey}" class="edit-ranks-btn text-[10px] bg-slate-800 hover:bg-black text-white px-2 py-0.5 rounded shadow-sm transition-colors ml-2 uppercase font-bold tracking-wide">Edit Ranks</button>` : '';

        const uniqueTeams = ['All Teams', ...new Set(athletes.map(a => a.team).sort())];

        html += `
        <div class="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden transition-all hover:shadow-md">
            <div class="p-4 cursor-pointer flex justify-between items-center bg-slate-50 hover:bg-slate-100 transition-colors" onclick="toggleAccordion('acc-${cleanKey}')">
                <h3 class="font-bold text-sm md:text-base text-slate-800 flex items-center gap-2">
                    <svg class="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg> 
                    ${groupKey}
                </h3>
                <div class="flex items-center">
                    <span class="${tagClass} border px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide">${tagText}</span>
                    ${overrideBtnHtml}
                </div>
            </div>

            <div id="acc-${cleanKey}" class="hidden border-t border-slate-200 bg-slate-50/30 p-4 md:p-6">
                <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-3">
                    <h4 class="font-bold text-slate-700 text-sm uppercase tracking-wide">Full Leaderboard</h4>
                    <select class="text-sm border-slate-200 rounded-lg focus:ring-blue-100 p-2 outline-none bg-white shadow-sm font-medium w-full sm:w-auto" onchange="document.querySelectorAll('#tbl-${cleanKey} tr').forEach(row => row.style.display = (this.value === 'All Teams' || row.dataset.team === this.value) ? '' : 'none')">
                        ${uniqueTeams.map(t => `<option>${t}</option>`).join('')}
                    </select>
                </div>
                
                <div class="max-h-64 overflow-y-auto border border-slate-200 rounded-xl bg-white shadow-sm">
                    <table class="w-full text-sm text-left">
                        <thead class="text-[10px] font-bold uppercase bg-white text-slate-400 sticky top-0 border-b border-slate-100 shadow-sm z-10">
                            <tr><th class="px-4 py-3">Rank</th><th class="px-4 py-3">Athlete</th><th class="px-4 py-3">Team</th><th class="px-4 py-3 text-right">Score</th></tr>
                        </thead>
                        <tbody id="tbl-${cleanKey}">
                            ${scoredAthletes.map((a, i) => {
                                let computedRank = i + 1;
                                let actualRank = (state.manualRanks && state.manualRanks[a.id]) ? state.manualRanks[a.id] : computedRank;
                                
                                const rStyle = getRankStyle(actualRank);
                                let rankBadge = actualRank;
                                if(actualRank === 1) rankBadge = '🥇 1';
                                if(actualRank === 2) rankBadge = '🥈 2';
                                if(actualRank === 3) rankBadge = '🥉 3';

                                return `<tr data-team="${a.team}" class="${rStyle} transition-colors">
                                    <td class="px-4 py-3 font-bold opacity-80 text-center w-12">${rankBadge}</td>
                                    <td class="px-4 py-3 font-bold">${a.name}</td>
                                    <td class="px-4 py-3 font-medium opacity-80">${a.team}</td>
                                    <td class="px-4 py-3 text-right font-mono font-black">${a[scoreField].toFixed(3)}</td>
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                    ${scoredAthletes.length === 0 ? '<div class="p-6 text-center text-slate-400 italic text-sm">No scores available yet.</div>' : ''}
                </div>
                
                ${getTeamStandingsHtml(athletes, scoreField, competitionSettings.teamCount || 5)}
            </div>
        </div>`;
    });

    container.innerHTML = html;
}

function createCompCard(comp, isFeaturedSection = false) {
    const isAdmin = document.body.classList.contains('is-admin');
    const toggleFeatureBtn = isAdmin && !showArchivedAdmin ? `<button data-id="${comp.id}" data-featured="${comp.isFeatured}" class="toggle-feature-btn bg-purple-500/90 hover:bg-purple-600 text-white font-bold py-2 px-4 rounded-lg text-xs transition-all shadow-sm">${comp.isFeatured ? 'Unfeature' : 'Feature'}</button>` : '';
    
    let adminButtons = '';
    if (showArchivedAdmin) {
        adminButtons = `
            <button data-id="${comp.id}" class="restore-comp-btn bg-green-500/90 hover:bg-green-600 text-white font-bold py-2 px-6 rounded-lg text-sm transition-all flex-grow">Restore</button>
            <button data-id="${comp.id}" class="perm-delete-btn bg-red-600/90 hover:bg-red-700 text-white font-bold py-2 px-4 rounded-lg text-sm transition-all shadow-sm">Delete Forever</button>
        `;
    } else {
        adminButtons = `
            <button data-id="${comp.id}" class="view-comp-btn bg-white/10 hover:bg-white/20 backdrop-blur-sm border border-white/20 text-white font-semibold py-2 px-6 rounded-lg text-sm transition-all flex-grow">View Results</button>
            <div class="owner-controls">
                <button data-id="${comp.id}" data-name="${comp.name}" class="delete-comp-lobby-btn bg-red-500/80 hover:bg-red-600 text-white p-2 rounded-lg transition-colors"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg></button>
            </div>
        `;
    }

    return `
        <div class="comp-card relative aspect-video rounded-2xl shadow-sm overflow-hidden text-white flex flex-col justify-end p-6 cursor-pointer" onclick="document.dispatchEvent(new CustomEvent('comp-card-click', {detail: '${comp.id}'}))" style="background-image: linear-gradient(to top, rgba(15, 23, 42, 0.9), rgba(15, 23, 42, 0.2)), url(${comp.imageUrl || 'https://placehold.co/600x400/1e293b/ffffff?text=Mallakhamb'}); background-size: cover; background-position: center;">
            ${comp.isFeatured && !isFeaturedSection ? `<div class="absolute top-4 right-4 bg-yellow-400 text-yellow-900 text-[10px] font-bold px-2 py-1 rounded shadow-sm tracking-widest uppercase">Featured</div>` : ''}
            <div class="relative z-10 w-full">
                <h3 class="font-bold text-lg md:text-xl mb-1 line-clamp-2 leading-tight break-words">${comp.name}</h3>
                <p class="text-xs text-slate-200 font-bold tracking-wide mb-1 flex items-center gap-1.5 opacity-90"><svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg> ${formatDate(comp.startDate || comp.date, comp.endDate)}</p>
                <p class="text-xs text-slate-300 font-medium tracking-wide mb-4 line-clamp-1">Host: ${comp.ownerEmail}</p>
                <div class="flex items-center gap-3 w-full">
                    ${toggleFeatureBtn}
                    ${adminButtons}
                </div>
            </div>
        </div>
    `;
}

function buildLobby() {
    startBannerRotation();
    
    let filteredComps = competitions.filter(comp => String(comp.name || '').toLowerCase().includes(String(searchCompInput.value || '').toLowerCase()));
    const upcomingCompsSection = document.getElementById('upcoming-comps-section');
    const upcomingCompetitionList = document.getElementById('upcoming-competition-list');

    if (showArchivedAdmin) {
        document.getElementById('lobby-section-title').textContent = "Archived Competitions";
        adminArchiveBtn.textContent = "Exit Archive";
        adminArchiveBtn.classList.replace('bg-amber-500', 'bg-red-500');
        adminArchiveBtn.classList.replace('hover:bg-amber-600', 'hover:bg-red-600');
        filteredComps = filteredComps.filter(c => c.isArchived === true);
        featuredCompsSection.classList.add('hidden');
        upcomingCompsSection.classList.add('hidden');
    } else {
        document.getElementById('lobby-section-title').textContent = "Live Competitions";
        adminArchiveBtn.textContent = "Archives";
        adminArchiveBtn.classList.replace('bg-red-500', 'bg-amber-500');
        adminArchiveBtn.classList.replace('hover:bg-red-600', 'hover:bg-amber-600');
        filteredComps = filteredComps.filter(c => !c.isArchived);
        
        const todayStr = new Date().toISOString().split('T')[0];
        const liveComps = [];
        const upcomingComps = [];
        
        filteredComps.forEach(c => {
            const sortDate = c.startDate || c.date;
            if (sortDate && sortDate > todayStr) {
                upcomingComps.push(c);
            } else {
                liveComps.push(c);
            }
        });

        liveComps.sort((a, b) => {
            const dateA = String(a.startDate || a.date || "");
            const dateB = String(b.startDate || b.date || "");
            const dateDiff = dateB.localeCompare(dateA);
            if (dateDiff !== 0) return dateDiff;
            const aTime = a.createdAt?.toMillis?.() || 0;
            const bTime = b.createdAt?.toMillis?.() || 0;
            return bTime - aTime;
        });
        
        upcomingComps.sort((a, b) => {
            const dateA = String(a.startDate || a.date || "");
            const dateB = String(b.startDate || b.date || "");
            return dateA.localeCompare(dateB);
        });

        filteredComps = liveComps;

        const featuredComps = liveComps.filter(c => c.isFeatured);
        if (featuredComps.length > 0 && !searchCompInput.value) {
            featuredCompetitionList.innerHTML = featuredComps.map(c => createCompCard(c, true)).join('');
            featuredCompsSection.classList.remove('hidden');
        } else {
            featuredCompsSection.classList.add('hidden');
        }

        if (upcomingComps.length > 0 && !searchCompInput.value) {
            upcomingCompetitionList.innerHTML = upcomingComps.map(c => `
                <div class="p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center hover:bg-slate-50 transition-colors gap-3 cursor-pointer" onclick="document.dispatchEvent(new CustomEvent('comp-card-click', {detail: '${c.id}'}))">
                    <div>
                        <h4 class="font-bold text-slate-800 text-lg">${c.name}</h4>
                        <p class="text-xs text-slate-500 mt-1">Host: ${c.ownerEmail}</p>
                    </div>
                    <div class="text-right w-full sm:w-auto">
                        <span class="text-sm font-bold text-blue-700 bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-100 flex items-center justify-center sm:justify-start gap-1.5"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg> ${formatDate(c.startDate || c.date, c.endDate)}</span>
                    </div>
                </div>
            `).join('');
            upcomingCompsSection.classList.remove('hidden');
        } else {
            upcomingCompsSection.classList.add('hidden');
        }
    }

    const totalPages = Math.ceil(filteredComps.length / compsPerPage);
    lobbyCurrentPage = Math.min(lobbyCurrentPage, totalPages || 1);

    const start = (lobbyCurrentPage - 1) * compsPerPage;
    const end = start + compsPerPage;
    const paginatedComps = filteredComps.slice(start, end);

    if (paginatedComps.length === 0) {
        competitionList.innerHTML = `<p class="text-center text-slate-400 py-12 col-span-full italic">No ${showArchivedAdmin ? 'archived' : 'live'} competitions found.</p>`;
        lobbyPagination.innerHTML = '';
        return;
    }
    
    competitionList.innerHTML = paginatedComps.map(c => createCompCard(c, false)).join('');

    let paginationHtml = '';
    if (totalPages > 1) {
        paginationHtml += `<button id="prev-page-btn" class="px-4 py-2 text-sm font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors" ${lobbyCurrentPage === 1 ? 'disabled' : ''}>Previous</button>`;
        paginationHtml += `<span class="text-sm text-slate-500 font-medium px-2">Page ${lobbyCurrentPage} / ${totalPages}</span>`;
        paginationHtml += `<button id="next-page-btn" class="px-4 py-2 text-sm font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors" ${lobbyCurrentPage === totalPages ? 'disabled' : ''}>Next</button>`;
    }
    lobbyPagination.innerHTML = paginationHtml;
}


// --- NEW REGISTRATION LOGIC ---

function validatePlayerAge(birthdateStr, academicYear, groupRule) {
    if (!birthdateStr) return { valid: true }; 
    const birthDate = new Date(birthdateStr);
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

function renderManageRegistrationModal() {
    try {
        const config = competitionSettings.registrationConfig || {
            enabled: false,
            academicYear: new Date().getFullYear(),
            allowMultipleTeams: true,
            groups: []
        };
        
        regEnableToggle.checked = config.enabled;
        regConfigSection.classList.toggle('hidden', !config.enabled);
        regSaveBtn.classList.toggle('hidden', !config.enabled);
        
        document.getElementById('reg-public-link').value = `https://onemallakhamb.in/?register=${currentCompetitionId}`;
        document.getElementById('reg-academic-year').value = config.academicYear;
        document.getElementById('reg-allow-multi-team').checked = config.allowMultipleTeams;
        
        regGroupsContainer.innerHTML = '';
        
        if(config.groups && config.groups.length > 0) {
            config.groups.forEach(g => addRegGroupRow(g));
        } else {
            addRegGroupRow();
        }
    } catch(e) {
        console.error("Error opening registration modal", e);
    }
}

function addRegGroupRow(data = { prefix: 'U', limit: 14, gender: 'Boys', custom: '', p: true, r: true, h: true }) {
    const id = Date.now() + Math.random().toString().slice(2, 6);
    const row = document.createElement('div');
    row.className = "grid grid-cols-1 md:grid-cols-12 gap-2 bg-white p-3 rounded-lg border border-slate-200 items-center shadow-sm reg-group-row";
    row.dataset.id = id;
    
    const limitStyle = data.prefix === 'OPEN' ? 'hidden' : '';
    
    row.innerHTML = `
        <div class="col-span-2">
            <label class="block text-[10px] font-bold text-slate-500 uppercase md:hidden mb-1">Prefix</label>
            <select class="reg-prefix w-full border border-slate-300 rounded p-1.5 text-sm font-semibold text-slate-700 bg-slate-50 outline-none">
                <option value="U" ${data.prefix === 'U' ? 'selected' : ''}>Under (U)</option>
                <option value="A" ${data.prefix === 'A' ? 'selected' : ''}>Above (A)</option>
                <option value="OPEN" ${data.prefix === 'OPEN' ? 'selected' : ''}>OPEN</option>
            </select>
        </div>
        <div class="col-span-2">
            <label class="block text-[10px] font-bold text-slate-500 uppercase md:hidden mb-1">Age Limit</label>
            <input type="number" class="reg-limit w-full border border-slate-300 rounded p-1.5 text-sm font-mono text-center ${limitStyle}" value="${data.limit || ''}" placeholder="Age">
        </div>
        <div class="col-span-2">
            <label class="block text-[10px] font-bold text-slate-500 uppercase md:hidden mb-1">Gender</label>
            <select class="reg-gender w-full border border-slate-300 rounded p-1.5 text-sm font-semibold text-slate-700 bg-slate-50 outline-none">
                <option value="Boys" ${data.gender === 'Boys' ? 'selected' : ''}>Boys</option>
                <option value="Girls" ${data.gender === 'Girls' ? 'selected' : ''}>Girls</option>
                <option value="Both" ${data.gender === 'Both' ? 'selected' : ''}>Both</option>
            </select>
        </div>
        <div class="col-span-2">
            <label class="block text-[10px] font-bold text-slate-500 uppercase md:hidden mb-1">Custom</label>
            <input type="text" class="reg-custom w-full border border-slate-300 rounded p-1.5 text-sm" value="${data.custom || ''}" placeholder="e.g. Para">
        </div>
        <div class="col-span-3 flex justify-center gap-3">
            <label class="block text-[10px] font-bold text-slate-500 uppercase md:hidden mb-1 w-full text-center">Apparatus</label>
            <label class="flex items-center text-xs text-slate-600 font-bold"><input type="checkbox" class="reg-p w-4 h-4 text-blue-600 rounded mr-1" ${data.p ? 'checked' : ''}> P</label>
            <label class="flex items-center text-xs text-slate-600 font-bold"><input type="checkbox" class="reg-r w-4 h-4 text-blue-600 rounded mr-1" ${data.r ? 'checked' : ''}> R</label>
            <label class="flex items-center text-xs text-slate-600 font-bold"><input type="checkbox" class="reg-h w-4 h-4 text-blue-600 rounded mr-1" ${data.h ? 'checked' : ''}> H</label>
        </div>
        <div class="col-span-1 text-right mt-2 md:mt-0">
            <button class="remove-reg-row-btn text-slate-300 hover:text-red-500 font-bold p-1 transition-colors" title="Remove">&times;</button>
        </div>
    `;
    
    const prefixSelect = row.querySelector('.reg-prefix');
    const limitInput = row.querySelector('.reg-limit');
    prefixSelect.addEventListener('change', () => {
        if(prefixSelect.value === 'OPEN') {
            limitInput.classList.add('hidden');
        } else {
            limitInput.classList.remove('hidden');
        }
    });

    regGroupsContainer.appendChild(row);
}

regEnableToggle.addEventListener('change', () => {
    const isEnabled = regEnableToggle.checked;
    regConfigSection.classList.toggle('hidden', !isEnabled);
    regSaveBtn.classList.toggle('hidden', !isEnabled);
});

document.getElementById('add-reg-group-btn').addEventListener('click', () => {
    addRegGroupRow();
});

regSaveBtn.addEventListener('click', async () => {
    try {
        const rows = document.querySelectorAll('.reg-group-row');
        const groups = [];
        let valid = true;

        rows.forEach(row => {
            const prefix = row.querySelector('.reg-prefix').value;
            const limit = parseInt(row.querySelector('.reg-limit').value);
            const gender = row.querySelector('.reg-gender').value;
            const custom = row.querySelector('.reg-custom').value.trim();
            const p = row.querySelector('.reg-p').checked;
            const r = row.querySelector('.reg-r').checked;
            const h = row.querySelector('.reg-h').checked;

            if (prefix !== 'OPEN' && (!limit || isNaN(limit))) {
                valid = false;
                row.querySelector('.reg-limit').classList.add('border-red-500');
            } else {
                row.querySelector('.reg-limit').classList.remove('border-red-500');
                groups.push({ prefix, limit: prefix === 'OPEN' ? null : limit, gender, custom, p, r, h });
            }
        });

        if (!valid) {
            alert("Please fill in missing age limits.");
            return;
        }

        const config = {
            enabled: regEnableToggle.checked,
            academicYear: parseInt(document.getElementById('reg-academic-year').value) || new Date().getFullYear(),
            allowMultipleTeams: document.getElementById('reg-allow-multi-team').checked,
            groups: groups
        };

        if(!competitionSettings) competitionSettings = {};
        competitionSettings.registrationConfig = config;

        const btnText = regSaveBtn.textContent;
        regSaveBtn.textContent = 'Saving...';
        await saveStateToFirestore({ competitionSettings });
        
        regSaveBtn.textContent = btnText;
        const status = document.getElementById('reg-save-status');
        status.classList.remove('hidden');
        setTimeout(() => status.classList.add('hidden'), 3000);
        
    } catch(e) {
        console.error("Error saving reg settings", e);
        alert("Error saving settings.");
    }
});

document.getElementById('copy-reg-link-btn').addEventListener('click', () => {
    const link = document.getElementById('reg-public-link');
    link.select();
    document.execCommand('copy');
    const btn = document.getElementById('copy-reg-link-btn');
    btn.textContent = 'Copied!';
    btn.classList.replace('bg-blue-600', 'bg-green-600');
    btn.classList.replace('hover:bg-blue-700', 'hover:bg-green-700');
    setTimeout(() => {
        btn.textContent = 'Copy';
        btn.classList.replace('bg-green-600', 'bg-blue-600');
        btn.classList.replace('hover:bg-green-700', 'hover:bg-blue-700');
    }, 2000);
});

// Phase 2: Load the Public Form
async function loadPublicRegistration(compId) {
    try {
        const docRef = doc(db, `/artifacts/${__app_id}/public/data/competitions`, compId);
        const docSnap = await getDoc(docRef);
        
        if (!docSnap.exists()) {
            showRegError("Competition not found.", "This registration link is invalid or expired.");
            return;
        }

        const comp = docSnap.data();
        const config = comp.competitionSettings?.registrationConfig;

        if (!config || !config.enabled) {
            showRegError("Registration Closed", "Registration is not currently open for this competition.");
            return;
        }

        // AUTH CHECK - MUST BE LOGGED IN & BE A TEAM/COACH
        if (!currentUser) {
            showRegError("Login Required", "You must be logged in as a Team or Coach to register athletes.");
            document.getElementById('reg-login-redirect-btn').classList.remove('hidden');
            return;
        }
        if (!currentUserData || (currentUserData.role !== 'team' && currentUserData.role !== 'coach')) {
            showRegError("Unauthorized Role", "Only Team Managers and Coaches can submit registrations.");
            return;
        }

        document.getElementById('reg-form-loading').classList.add('hidden');
        document.getElementById('reg-form-container').classList.remove('hidden');
        
        document.getElementById('reg-comp-title').textContent = comp.name;
        document.getElementById('reg-comp-meta').textContent = `Academic Year: ${config.academicYear} • Live Registration`;
        
        // Populate Club detail from Auth context
        let clubName = currentUserData.name || currentUserData.teamName || "Your Club";
        document.getElementById('reg-club-display-name').textContent = clubName;

        buildPublicFormGroups(config, comp.competitionSettings.teamSize || 6);

        document.getElementById('reg-submit-btn').onclick = () => submitRegistration(compId, config, clubName);

    } catch(e) {
        console.error(e);
        showRegError("Error", "Failed to load registration. Check your connection.");
    }
}

document.getElementById('reg-login-redirect-btn').addEventListener('click', async () => {
    try {
        const provider = new GoogleAuthProvider();
        await signInWithPopup(auth, provider);
        // Page will auto-reload the registration view via onAuthStateChanged
    } catch (error) {
        console.error("Login failed", error);
    }
});

function showRegError(title, msg) {
    document.getElementById('reg-form-loading').classList.add('hidden');
    document.getElementById('reg-form-error').classList.remove('hidden');
    document.getElementById('reg-form-error-title').textContent = title;
    document.getElementById('reg-form-error-msg').textContent = msg;
}

// Generates A, B, C... labels
const getTeamLetter = (index) => String.fromCharCode(65 + index); // 0=A, 1=B, etc.

function buildPublicFormGroups(config, teamSize) {
    const wrapper = document.getElementById('reg-groups-wrapper');
    wrapper.innerHTML = '';

    window.regGroupCounts = {}; // Track how many teams per group

    config.groups.forEach((g, gIndex) => {
        window.regGroupCounts[gIndex] = 1; // Start with 1 team (Team A)
        
        let title = '';
        if (g.prefix === 'OPEN') title = `OPEN ${g.gender}`;
        else title = `${g.prefix}-${g.limit} ${g.gender}`;
        if (g.custom) title += ` - ${g.custom}`;

        const groupContainer = document.createElement('div');
        groupContainer.className = "bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm reg-public-group";
        groupContainer.dataset.gidx = gIndex;
        groupContainer.dataset.title = title;
        groupContainer.dataset.p = g.p;
        groupContainer.dataset.r = g.r;
        groupContainer.dataset.h = g.h;

        const headerHtml = `
            <div class="bg-slate-50 px-6 py-4 border-b border-slate-200 flex justify-between items-center">
                <div>
                    <h4 class="font-bold text-slate-800 text-lg">${title}</h4>
                    <p class="text-xs text-slate-500">Max ${teamSize} athletes per sub-team. Apparatus: ${[g.p?'Pole':'', g.r?'Rope':'', g.h?'Hanging':''].filter(Boolean).join(', ')}</p>
                </div>
                ${config.allowMultipleTeams ? `<button class="add-subteam-btn bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold py-1.5 px-3 rounded-lg transition-colors" data-gidx="${gIndex}">+ Add Sub-Team</button>` : ''}
            </div>
            <div class="p-6 space-y-6 subteams-container" id="subteams-container-${gIndex}">
                ${generateSubTeamHtml(gIndex, 0, teamSize)}
            </div>
        `;
        
        groupContainer.innerHTML = headerHtml;
        wrapper.appendChild(groupContainer);
    });

    attachRegListeners(config);
}

function generateSubTeamHtml(gIndex, teamIndex, teamSize) {
    let letter = getTeamLetter(teamIndex);
    let html = `
        <div class="subteam-block border border-slate-200 rounded-xl p-4 bg-white shadow-sm relative" data-tidx="${teamIndex}">
            ${teamIndex > 0 ? `<button class="remove-subteam-btn absolute top-3 right-3 text-red-500 hover:text-red-700 font-bold text-sm bg-red-50 w-6 h-6 rounded-full flex items-center justify-center transition-colors">&times;</button>` : ''}
            <h5 class="text-sm font-bold text-indigo-700 mb-3 bg-indigo-50 inline-block px-3 py-1 rounded-md">Team ${letter}</h5>
            <div class="space-y-3">
    `;

    for(let i=0; i<teamSize; i++) {
        html += `
            <div class="flex flex-col sm:flex-row gap-3 items-start sm:items-center p-2 hover:bg-slate-50 rounded-lg border border-transparent transition-colors">
                <div class="w-6 text-center text-slate-400 font-bold text-xs">${i+1}</div>
                <div class="flex-grow w-full">
                    <input type="text" class="reg-ath-name w-full border border-slate-300 rounded p-2 text-sm focus:border-blue-500 outline-none" placeholder="Athlete Name">
                </div>
                <div class="w-full sm:w-40 shrink-0">
                    <input type="date" class="reg-ath-dob w-full border border-slate-300 rounded p-2 text-sm focus:border-blue-500 outline-none text-slate-600" title="Birthdate">
                </div>
                <div class="w-full sm:w-32 shrink-0">
                    <input type="text" class="reg-ath-custom w-full border border-slate-300 rounded p-2 text-sm focus:border-blue-500 outline-none text-slate-600" placeholder="Notes (e.g. Para)">
                </div>
                <div class="w-full sm:w-auto mt-1 sm:mt-0 reg-ath-error text-[10px] font-bold text-red-500 h-4"></div>
            </div>
        `;
    }
    html += `</div></div>`;
    return html;
}

function attachRegListeners(config) {
    // Live age validation checking
    document.getElementById('reg-groups-wrapper').addEventListener('change', (e) => {
        if (e.target.classList.contains('reg-ath-dob')) {
            const row = e.target.closest('.flex');
            const groupContainer = e.target.closest('.reg-public-group');
            const gIndex = groupContainer.dataset.gidx;
            const groupRule = config.groups[gIndex];
            const errorDiv = row.querySelector('.reg-ath-error');
            
            const valRes = validatePlayerAge(e.target.value, config.academicYear, groupRule);
            if (!valRes.valid && e.target.value) {
                errorDiv.textContent = valRes.error;
                e.target.classList.add('border-red-500', 'bg-red-50');
            } else {
                errorDiv.textContent = valRes.age !== undefined ? `Age: ${valRes.age}` : '';
                errorDiv.classList.replace('text-red-500', 'text-green-600');
                e.target.classList.remove('border-red-500', 'bg-red-50');
            }
        }
    });

    // Add subteam logic
    document.getElementById('reg-groups-wrapper').addEventListener('click', (e) => {
        if (e.target.classList.contains('add-subteam-btn')) {
            const gIndex = e.target.dataset.gidx;
            const container = document.getElementById(`subteams-container-${gIndex}`);
            const teamIndex = window.regGroupCounts[gIndex];
            
            // Get team size from somewhere - assume we can grab it from text or a global
            // Since we don't have comp object here easily, let's just count inputs in team 0
            const teamSize = container.querySelector('.subteam-block').querySelectorAll('.reg-ath-name').length;
            
            const newHtml = generateSubTeamHtml(gIndex, teamIndex, teamSize);
            container.insertAdjacentHTML('beforeend', newHtml);
            window.regGroupCounts[gIndex]++;
        }

        if (e.target.classList.contains('remove-subteam-btn')) {
            const block = e.target.closest('.subteam-block');
            block.remove();
            // Note: Letters might skip (Team A, Team C) if they delete middle ones, but that's fine for now.
        }
    });
}

async function submitRegistration(compId, config, clubName) {
    const btn = document.getElementById('reg-submit-btn');
    const err = document.getElementById('reg-submit-error');
    err.classList.add('hidden');

    const athletesToSubmit = [];
    let hasValidationErrors = false;

    document.querySelectorAll('.reg-public-group').forEach(groupContainer => {
        const gIndex = groupContainer.dataset.gidx;
        const groupRule = config.groups[gIndex];
        
        let agegroupStr = groupRule.prefix === 'OPEN' ? 'OPEN' : `${groupRule.prefix}-${groupRule.limit}`;
        if (groupRule.custom) agegroupStr += ` ${groupRule.custom}`;

        let apparatusStr = [];
        if(groupRule.p) apparatusStr.push('Pole');
        if(groupRule.r) apparatusStr.push('Rope');
        if(groupRule.h) apparatusStr.push('Hanging');
        const mainApparatus = apparatusStr.length > 0 ? apparatusStr[0] : ''; 

        const subTeams = groupContainer.querySelectorAll('.subteam-block');
        
        subTeams.forEach(subteam => {
            const tIndex = subteam.dataset.tidx;
            const teamDesignation = tIndex > 0 ? ` - Team ${getTeamLetter(tIndex)}` : '';
            const finalTeamName = `${clubName}${teamDesignation}`;

            const rows = subteam.querySelectorAll('.flex.items-center');
            rows.forEach(row => {
                const nameInput = row.querySelector('.reg-ath-name');
                const dobInput = row.querySelector('.reg-ath-dob');
                const customInput = row.querySelector('.reg-ath-custom');
                
                const name = nameInput.value.trim();
                const dob = dobInput.value;
                const customNote = customInput.value.trim();

                if (name || dob) { 
                    if (!name || !dob) {
                        hasValidationErrors = true;
                        row.querySelector('.reg-ath-error').textContent = "Name & Birthdate req.";
                        row.querySelector('.reg-ath-error').classList.replace('text-green-600', 'text-red-500');
                    } else {
                        const valRes = validatePlayerAge(dob, config.academicYear, groupRule);
                        if (!valRes.valid) {
                            hasValidationErrors = true;
                        } else {
                            athletesToSubmit.push({
                                name: name,
                                team: finalTeamName,
                                agegroup: agegroupStr,
                                gender: groupRule.gender,
                                dob: dob,
                                customNotes: customNote,
                                apparatus: mainApparatus 
                            });
                        }
                    }
                }
            });
        });
    });

    if (hasValidationErrors) {
        err.textContent = "Please fix the highlighted age errors before submitting.";
        err.classList.remove('hidden');
        return;
    }

    if (athletesToSubmit.length === 0) {
        err.textContent = "You must enter at least one athlete to register.";
        err.classList.remove('hidden');
        return;
    }

    try {
        btn.disabled = true;
        btn.textContent = "Submitting...";

        // 1. Submit Registration to Competition
        await addDoc(collection(db, `/artifacts/${__app_id}/public/data/registrations`), {
            competitionId: compId,
            clubName: clubName,
            submitterUid: currentUser.uid,
            submitterEmail: currentUser.email,
            academicYear: config.academicYear,
            athletes: athletesToSubmit,
            submittedAt: serverTimestamp()
        });

        // 2. Save Athletes to Team's persistent Roster
        if (currentUserData.teamId) {
            const teamRef = doc(db, 'teams', currentUserData.teamId);
            const teamDoc = await getDoc(teamRef);
            let roster = [];
            if (teamDoc.exists()) {
                roster = teamDoc.data().roster || [];
            }
            
            // Merge new athletes
            athletesToSubmit.forEach(newAth => {
                // Check if athlete already exists in roster by name + dob
                const exists = roster.some(r => r.name === newAth.name && r.dob === newAth.dob);
                if (!exists) {
                    roster.push({
                        name: newAth.name,
                        dob: newAth.dob,
                        gender: newAth.gender,
                        addedAt: new Date().toISOString()
                    });
                }
            });
            
            await setDoc(teamRef, { roster: roster }, { merge: true });
        }

        document.getElementById('reg-form-container').classList.add('hidden');
        document.getElementById('reg-form-success').classList.remove('hidden');

    } catch(error) {
        console.error(error);
        err.textContent = "Failed to submit registration. " + error.message;
        err.classList.remove('hidden');
        btn.disabled = false;
        btn.textContent = "Submit Registration";
    }
}
// --- End Registration Logic ---

function renderManageScorersModal() {
    try {
        const groups = Object.keys(competitionState || {}).sort();
        const checkboxContainer = document.getElementById('scorer-group-checkboxes');
        checkboxContainer.innerHTML = groups.map(g => `
            <label class="flex items-center space-x-2 text-sm text-slate-700 bg-white p-2 border border-slate-100 rounded shadow-sm cursor-pointer hover:bg-slate-50">
                <input type="checkbox" class="scorer-group-cb text-blue-600 rounded focus:ring-blue-500" value="${g}">
                <span class="truncate">${g}</span>
            </label>
        `).join('');
        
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
                    <span class="font-bold text-slate-800 text-sm">${email}</span>
                    <div class="flex flex-wrap gap-1 mt-1">
                        ${scorers[email].map(g => `<span class="bg-blue-50 text-blue-600 text-[10px] font-bold px-2 py-0.5 rounded border border-blue-100">${g}</span>`).join('')}
                    </div>
                </div>
                <button class="remove-scorer-btn text-red-500 hover:text-red-700 font-bold p-1" data-email="${email}">&times;</button>
            </li>
        `).join('');
    } catch (e) {
        console.error("Error rendering scorers list", e);
    }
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

    if(groupSelectionDashboard) groupSelectionDashboard.innerHTML = '';
    if(bestPlayerDashboard) bestPlayerDashboard.innerHTML = '';
    
    const sortedGroups = Object.keys(competitionState).sort();
    
    let hasBestPlayerGroups = false;
    let dbStateChanged = false;
    const isAdmin = document.body.classList.contains('is-admin');

    sortedGroups.forEach(groupKey => {
        const state = competitionState[groupKey];
        if (!state) return; 

        if (groupKey.startsWith('Best Player - ')) {
            hasBestPlayerGroups = true;
            const count = state.qualifiers?.comp2_all_round?.length || 0;

            let bpControlHtml = '';
            const currentFormat = state.judgeFormat || 'standard';
            const isSubmitted = state.formatSubmitted;

            if (!isSubmitted) {
                bpControlHtml = `
                    <div class="mt-4 owner-controls bg-purple-50 p-3 rounded-xl border border-purple-200">
                        <span class="text-[10px] font-bold text-purple-600 uppercase block mb-2 tracking-wide">Select Judge Format</span>
                        <div class="flex gap-3 mb-3">
                            <label class="text-xs font-medium text-slate-700 flex items-center cursor-pointer"><input type="radio" name="fmt-${groupKey.replace(/\s/g,'')}" value="standard" ${currentFormat !== '3_judge' ? 'checked' : ''} class="judge-fmt-radio mr-1 text-purple-600" data-group="${groupKey}"> 5 Judges</label>
                            <label class="text-xs font-medium text-slate-700 flex items-center cursor-pointer"><input type="radio" name="fmt-${groupKey.replace(/\s/g,'')}" value="3_judge" ${currentFormat === '3_judge' ? 'checked' : ''} class="judge-fmt-radio mr-1 text-purple-600" data-group="${groupKey}"> 3 Judges</label>
                        </div>
                        <button data-group-key="${groupKey}" class="submit-format-btn w-full bg-purple-800 hover:bg-purple-900 text-white font-bold py-1.5 px-2 rounded-lg text-xs transition-colors">Confirm</button>
                    </div>
                `;
            } else {
                const formatBadge = `<div class="text-[10px] text-green-600 font-bold uppercase tracking-wide mb-1 flex items-center justify-between w-full">
                    <span><span class="w-1.5 h-1.5 rounded-full bg-green-500 inline-block mr-1"></span> ${state.judgeFormat === '3_judge' ? '3 Judges' : '5 Judges'}</span>
                    ${isAdmin ? `<button data-group-key="${groupKey}" class="admin-reset-format-btn text-blue-500 hover:text-blue-700 underline capitalize">Edit Format</button>` : ''}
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
            if(bestPlayerDashboard) bestPlayerDashboard.appendChild(card);
            return; 
        }

        const groupData = groupedAthletes[groupKey] || { count: 0, agegroup: '', gender: '', app: '' };
        
        if (groupData.count === 0 && !groupKey.startsWith('Best Player')) {
            delete competitionState[groupKey];
            dbStateChanged = true;
            return; 
        }

        const isLocked = state.phase !== 'comp1_scoring';

        const card = document.createElement('div');
        card.className = `p-5 bg-white border border-slate-200 rounded-2xl shadow-sm hover:shadow-md transition-all flex flex-col justify-between h-full`;
        
        let lockButtonHtml = '';
        if (!isLocked) {
            lockButtonHtml = `<button data-group-key="${groupKey}" class="lock-btn owner-controls mt-2 w-full text-red-600 border border-red-200 hover:bg-red-50 font-bold py-2 px-4 rounded-xl text-xs transition-colors">Lock Scores</button>`;
        }
        
        const addAthleteButton = `<button data-group-key="${groupKey}" data-age="${groupData.agegroup}" data-gender="${groupData.gender}" data-app="${groupData.app}" class="add-athlete-btn owner-controls text-blue-600 hover:text-blue-800 text-xs font-bold mt-2 flex items-center gap-1 transition-colors"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path></svg> Athlete</button>`;
        
        const addTeamButton = `<button data-group-key="${groupKey}" data-age="${groupData.agegroup}" data-gender="${groupData.gender}" data-app="${groupData.app}" class="add-team-btn owner-controls text-purple-600 hover:text-purple-800 text-xs font-bold mt-2 flex items-center gap-1 transition-colors"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path></svg> Team</button>`;

        let controlHtml = '';
        const currentFormat = state.judgeFormat || 'standard';
        const isSubmitted = state.formatSubmitted;

        let canAccess = isAssignedScorer(groupKey) || document.body.classList.contains('is-owner') || isAdmin;

        if (!isSubmitted) {
            controlHtml = `
                <div class="mt-4 owner-controls bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <span class="text-[10px] font-bold text-slate-500 uppercase block mb-2 tracking-wide">Select Judge Format</span>
                    <div class="flex gap-3 mb-3">
                        <label class="text-xs font-medium text-slate-700 flex items-center cursor-pointer"><input type="radio" name="fmt-${groupKey.replace(/\s/g,'')}" value="standard" ${currentFormat !== '3_judge' ? 'checked' : ''} class="judge-fmt-radio mr-1 text-blue-600" data-group="${groupKey}"> 5 Judges</label>
                        <label class="text-xs font-medium text-slate-700 flex items-center cursor-pointer"><input type="radio" name="fmt-${groupKey.replace(/\s/g,'')}" value="3_judge" ${currentFormat === '3_judge' ? 'checked' : ''} class="judge-fmt-radio mr-1 text-blue-600" data-group="${groupKey}"> 3 Judges</label>
                    </div>
                    <button data-group-key="${groupKey}" class="submit-format-btn w-full bg-slate-800 hover:bg-slate-900 text-white font-bold py-1.5 px-2 rounded-lg text-xs transition-colors">Confirm</button>
                </div>
            `;
        } else {
            const formatBadge = `<div class="text-[10px] text-green-600 font-bold uppercase tracking-wide mb-1 flex items-center justify-between w-full">
                <span><span class="w-1.5 h-1.5 rounded-full bg-green-500 inline-block mr-1"></span> ${state.judgeFormat === '3_judge' ? '3 Judges' : '5 Judges'}</span>
                ${isAdmin ? `<button data-group-key="${groupKey}" class="admin-reset-format-btn text-blue-500 hover:text-blue-700 underline capitalize ml-2">Edit Format</button>` : ''}
            </div>`;

            if (isLocked) {
                let scoreFinalsHtml = '';
                if (!(competitionSettings.type === 'invitational' && competitionSettings.runComp2)) {
                    scoreFinalsHtml = canAccess ? `<button data-group-key="${groupKey}" class="group-btn w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-xl shadow-md shadow-blue-100 transition-all transform active:scale-95 text-sm">Score Finals</button>` : '';
                }
                controlHtml = `
                    <div class="mt-4 flex flex-col gap-2">
                        ${formatBadge}
                        <button data-group-key="${groupKey}" class="view-comp1-btn w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 px-4 rounded-xl text-sm transition-all shadow-sm">View Comp 1</button>
                        ${scoreFinalsHtml}
                        ${isAdmin ? `<button data-group-key="${groupKey}" class="unlock-btn mt-1 w-full text-white bg-slate-800 hover:bg-slate-900 font-bold py-2 px-4 rounded-xl text-xs transition-colors">Admin Unlock</button>` : ''}
                    </div>
                `;
            } else {
                controlHtml = `
                    <div class="mt-4 flex flex-col gap-2">
                        ${formatBadge}
                        ${canAccess ? `
                        <button data-group-key="${groupKey}" class="group-btn w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 px-4 rounded-xl shadow-md shadow-blue-100 transition-all transform active:scale-95 text-sm">Score Comp 1</button>
                        ` : `
                        <button data-group-key="${groupKey}" class="group-btn w-full bg-slate-100 hover:bg-slate-200 text-slate-500 font-bold py-2.5 px-4 rounded-xl shadow-sm text-sm">View Standings</button>
                        `}
                        ${lockButtonHtml}
                    </div>
                `;
            }
        }

        card.innerHTML = `
            <div>
                <div class="flex justify-between items-start mb-2">
                     <span class="font-bold text-lg text-slate-800 leading-tight">${groupKey}</span>
                     <span class="text-[10px] font-bold px-2 py-1 rounded-full ${isLocked ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'} uppercase tracking-wide">${isLocked ? 'Finals' : 'Live'}</span>
                </div>
                <span class="text-xs font-medium text-slate-500">${groupData.count} Athletes</span>
                <div class="flex gap-4">
                    ${addAthleteButton}
                    ${addTeamButton}
                </div>
            </div>
            ${controlHtml}`;
        if(groupSelectionDashboard) groupSelectionDashboard.appendChild(card);
    });
    
    if (dbStateChanged) {
        saveStateToFirestore({ competitionState });
    }

    if (bestPlayerSection) {
        if (hasBestPlayerGroups && competitionSettings.type === 'invitational' && competitionSettings.runComp2) {
            bestPlayerSection.classList.remove('hidden');
        } else {
            bestPlayerSection.classList.add('hidden');
        }
    }
}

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
    
    pages.groupScoring.innerHTML = `
        <section class="bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-slate-100">
            <div class="flex flex-col md:flex-row justify-between items-center mb-6 gap-4">
                <div class="flex items-center gap-4 w-full md:w-auto">
                    <button class="back-to-dashboard-btn bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold py-2 px-4 rounded-xl flex items-center transition-colors">
                        <svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                        Back
                    </button>
                    <h3 class="text-xl font-bold text-slate-900">Scoring: ${groupKey}</h3>
                </div>
                <div class="w-full max-w-xs">
                    <select id="group-filter-team" class="block w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-100">
                        ${teams.map(t=>`<option>${t}</option>`).join('')}
                    </select>
                </div>
            </div>
            <div class="max-h-[60vh] overflow-y-auto border border-slate-200 rounded-xl shadow-sm bg-white">
                <table class="w-full text-sm text-left text-slate-600">
                    <thead class="text-xs font-bold uppercase bg-slate-50 text-slate-500 sticky top-0 border-b border-slate-200 z-10 shadow-sm">
                        <tr>
                            <th class="px-6 py-4">Name</th><th class="px-6 py-4">Team</th>
                            <th class="px-4 py-4 text-center">Pole</th><th class="px-4 py-4 text-center">Rope</th><th class="px-4 py-4 text-center">Hanging</th>
                        </tr>
                    </thead>
                    <tbody id="group-scoring-tbody" class="divide-y divide-slate-100">
                        ${athletesInGroup.map(a => getAthleteRowHtml(a, 'comp1', competitionState[groupKey]?.phase !== 'comp1_scoring')).join('')}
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
        if (competitionSettings.runComp2 && !state.comp2_locked) {
             const btnText = isInvitational ? "Init Best Player" : "Init Comp 2";
             const lockText = isInvitational ? "Lock Best Player" : "Lock Comp 2";

            if (!state.comp2_declared) {
                actionButtonsHtml += `<button data-group-key="${groupKey}" class="declare-comp2-btn bg-blue-100 hover:bg-blue-200 text-blue-700 font-bold py-2 px-4 rounded-lg text-sm transition-colors">${btnText}</button>`;
            }
            actionButtonsHtml += `<button data-group-key="${groupKey}" class="lock-comp2-btn bg-red-100 hover:bg-red-200 text-red-700 font-bold py-2 px-4 rounded-lg text-sm transition-colors">${lockText}</button>`;
        }
        if (competitionSettings.runComp3 && !state.comp3_locked) {
             if (!state.comp3_declared) {
                actionButtonsHtml += `<button data-group-key="${groupKey}" class="declare-comp3-btn bg-blue-100 hover:bg-blue-200 text-blue-700 font-bold py-2 px-4 rounded-lg text-sm transition-colors">Init Comp 3</button>`;
             }
            actionButtonsHtml += `<button data-group-key="${groupKey}" class="lock-comp3-btn bg-red-100 hover:bg-red-200 text-red-700 font-bold py-2 px-4 rounded-lg text-sm transition-colors">Lock Comp 3</button>`;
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
    if (competitionSettings.runComp2 || isBestPlayerMode) {
        const qualifiers = (state.qualifiers.comp2_all_round || []).map(id => allAthletes.find(a => a.id === id)).filter(Boolean);
        const title = (isInvitational || isBestPlayerMode) ? "Best Player Championship" : "Competition 2: All-Round Championship";
        
        comp2Html = `
            <div class="mb-10">
                <h4 class="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2"><span class="w-1.5 h-6 bg-purple-500 rounded-full"></span>${title}</h4>
                <div class="max-h-[60vh] overflow-y-auto border border-slate-200 rounded-xl bg-white shadow-sm">
                    <table class="w-full text-sm">
                        <thead class="text-xs font-bold uppercase bg-slate-50 text-slate-500 sticky top-0 border-b border-slate-200 z-10 shadow-sm">
                            <tr><th class="px-6 py-4 text-left">Name</th><th class="px-6 py-4 text-left">Team</th><th class="text-center px-4">Pole</th><th class="text-center px-4">Rope</th><th class="text-center px-4">Hanging</th></tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100">${qualifiers.map(a => getAthleteRowHtml(a, 'comp2', state.comp2_locked)).join('')}</tbody>
                    </table>
                </div>
            </div>`;
    }

    let comp3Html = '';
    if (competitionSettings.runComp3 && !isBestPlayerMode) {
        const poleQuals = (state.qualifiers.comp3_pole || []).map(id => allAthletes.find(a => a.id === id)).filter(Boolean);
        const ropeQuals = (state.qualifiers.comp3_rope || []).map(id => allAthletes.find(a => a.id === id)).filter(Boolean);
        const hangingQuals = (state.qualifiers.comp3_hanging || []).map(id => allAthletes.find(a => a.id === id)).filter(Boolean);

        comp3Html = `
            <h4 class="text-lg font-bold text-slate-800 mb-4 mt-8 flex items-center gap-2"><span class="w-1.5 h-6 bg-emerald-500 rounded-full"></span>Competition 3: Individual Apparatus</h4>
            <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div>
                    <h5 class="font-bold text-slate-600 mb-3 text-sm uppercase tracking-wide border-b pb-1">Pole Finalists</h5>
                     <div class="max-h-[60vh] overflow-y-auto border border-slate-200 rounded-xl bg-white shadow-sm"><table class="w-full text-sm"><tbody class="divide-y divide-slate-100">${poleQuals.map(a => `<tr data-team="${a.team}"><td class="p-3 font-medium text-slate-700">${a.name}</td><td class="p-3 text-right">${createScoreButton(a,'P','comp3', state.comp3_locked)}</td></tr>`).join('')}</tbody></table></div>
                </div>
                <div>
                    <h5 class="font-bold text-slate-600 mb-3 text-sm uppercase tracking-wide border-b pb-1">Rope Finalists</h5>
                    <div class="max-h-[60vh] overflow-y-auto border border-slate-200 rounded-xl bg-white shadow-sm"><table class="w-full text-sm"><tbody class="divide-y divide-slate-100">${ropeQuals.map(a => `<tr data-team="${a.team}"><td class="p-3 font-medium text-slate-700">${a.name}</td><td class="p-3 text-right">${createScoreButton(a,'R','comp3', state.comp3_locked)}</td></tr>`).join('')}</tbody></table></div>
                </div>
                <div>
                     <h5 class="font-bold text-slate-600 mb-3 text-sm uppercase tracking-wide border-b pb-1">Hanging Finalists</h5>
                     <div class="max-h-[60vh] overflow-y-auto border border-slate-200 rounded-xl bg-white shadow-sm"><table class="w-full text-sm"><tbody class="divide-y divide-slate-100">${hangingQuals.map(a => `<tr data-team="${a.team}"><td class="p-3 font-medium text-slate-700">${a.name}</td><td class="p-3 text-right">${createScoreButton(a,'H','comp3', state.comp3_locked)}</td></tr>`).join('')}</tbody></table></div>
                </div>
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
                <h3 class="text-xl font-bold text-slate-900">Finals: ${groupKey}</h3>
            </div>
            ${actionButtonsHtml}
            ${comp2Html}
            ${comp3Html}
        </section>`;
}

function getAthleteRowHtml(athlete, scoreType, isLocked = false) {
     const editButton = `<button data-id="${athlete.id}" class="edit-athlete-btn ml-2 text-slate-400 hover:text-blue-600 transition-colors" title="Edit Athlete"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" style="pointer-events: none;"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path></svg></button>`;
     const deleteButton = `<button data-id="${athlete.id}" data-name="${athlete.name}" class="delete-athlete-btn ml-1 text-slate-400 hover:text-red-500 transition-colors" title="Delete Athlete"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" style="pointer-events: none;"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg></button>`;

     let isPole = true, isRope = true, isHang = isHangingEligible(athlete);
     
     if (competitionSettings.type === 'invitational') {
         const assignedApp = athlete.apparatus ? athlete.apparatus.toLowerCase() : '';
         isPole = assignedApp === 'pole';
         isRope = assignedApp === 'rope';
         isHang = assignedApp === 'hanging';
     }

     const hangingButton = isHang 
        ? createScoreButton(athlete, 'H', scoreType, isLocked)
        : `<span class="text-slate-300 font-mono">-</span>`;
     
     const poleButton = isPole 
        ? createScoreButton(athlete, 'P', scoreType, isLocked) 
        : `<span class="text-slate-300 font-mono">-</span>`;

     const ropeButton = isRope 
        ? createScoreButton(athlete, 'R', scoreType, isLocked) 
        : `<span class="text-slate-300 font-mono">-</span>`;

    return `
        <tr data-team="${athlete.team}" class="hover:bg-slate-50 transition-colors">
            <td class="px-6 py-4 font-medium text-slate-900 flex items-center">${athlete.name} <span class="owner-controls flex items-center">${editButton}${deleteButton}</span></td>
            <td class="px-6 py-4 text-slate-500">${athlete.team}</td>
            <td class="px-4 py-4 text-center">${poleButton}</td>
            <td class="px-4 py-4 text-center">${ropeButton}</td>
            <td class="px-4 py-4 text-center">${hangingButton}</td>
        </tr>`;
}

function createScoreButton(athlete, eventType, scoreType, isLocked = false) {
    const scoreData = athlete.scores?.[scoreType]?.[eventType];
    const isScored = !!scoreData;
    const score = isScored ? scoreData.averageScore.toFixed(3) : 'Score';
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
    
    return `<button data-id="${athlete.id}" data-type="${eventType}" data-score-type="${scoreType}" class="score-btn font-bold py-1.5 px-4 rounded-lg text-sm border transition-all ${buttonClass}" ${disabledAttr}>${score}</button>`;
}

function applyTeamFilter(selectedTeam, tbodyId) {
    const tbody = document.querySelector(tbodyId);
    if (!tbody) return;
    tbody.querySelectorAll('tr').forEach(row => {
        row.style.display = (selectedTeam === 'All Teams' || row.dataset.team === selectedTeam) ? '' : 'none';
    });
}

async function initializeAppWithAuth() {
    const app = initializeApp(__firebase_config);
    db = getFirestore(app);
    auth = getAuth(app);
    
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
        currentUser = user;
        
        if (user) {
            userEmailSpan.textContent = user.email;
            loginBtn.classList.add('hidden');
            logoutBtn.classList.remove('hidden');
            
            if (user.email === ADMIN_EMAIL) {
                document.body.classList.add('is-admin');
            }

            // Check if user has completed onboarding
            const userDoc = await getDoc(doc(db, 'users', user.uid));
            if (!userDoc.exists()) {
                switchPage('onboarding');
                return;
            }

            currentUserData = userDoc.data();
            document.getElementById('nav-dashboard-btn').classList.remove('hidden');

            if (currentUserData.role === 'organizer') {
                createCompBtn.classList.remove('hidden');
                if (getFeaturedBanner) getFeaturedBanner.classList.remove('hidden');
            }

            // If we're looking at a public reg form, don't change the page. Load it instead.
            const urlParams = new URLSearchParams(window.location.search);
            if (urlParams.get('register')) {
                loadPublicRegistration(urlParams.get('register'));
                return;
            }

            // Route based on role
            routeUserByRole(currentUserData.role);
            
            if (currentCompetitionId) {
                refreshAllCalculationsAndDisplays(); 
            }
            listenForCompetitions(); 

        } else {
            currentUserData = null;
            document.body.classList.remove('is-owner', 'is-admin');
            document.getElementById('nav-dashboard-btn').classList.add('hidden');
            userEmailSpan.textContent = 'Guest';
            loginBtn.classList.remove('hidden');
            logoutBtn.classList.add('hidden');
            createCompBtn.classList.add('hidden');
            if (getFeaturedBanner) getFeaturedBanner.classList.add('hidden');
            
            const urlParams = new URLSearchParams(window.location.search);
            if (urlParams.get('register')) {
                switchPage('registration');
                loadPublicRegistration(urlParams.get('register'));
            } else {
                listenForCompetitions(); 
                switchPage('lobby');
            }
        }
    });
}

// --- ONBOARDING LOGIC ---
const updateOnboardingForm = (role) => {
    document.getElementById('ob-role').value = role;
    
    // Toggle Fields
    const teamFields = document.querySelectorAll('.ob-team-only');
    const personFields = document.querySelectorAll('.ob-person-only');
    const addressField = document.getElementById('ob-address-group');
    const nameLabel = document.getElementById('ob-name-label');

    if (role === 'team') {
        nameLabel.innerHTML = 'Team / Club Name <span class="text-red-500">*</span>';
        addressField.classList.remove('hidden');
        teamFields.forEach(el => el.classList.remove('hidden'));
        personFields.forEach(el => el.classList.add('hidden'));
    } else if (role === 'coach' || role === 'player') {
        nameLabel.innerHTML = 'Full Name <span class="text-red-500">*</span>';
        addressField.classList.add('hidden');
        teamFields.forEach(el => el.classList.add('hidden'));
        personFields.forEach(el => el.classList.remove('hidden'));
        loadTeamsForDropdown();
    } else {
        // Organizer
        nameLabel.innerHTML = 'Name / Organization <span class="text-red-500">*</span>';
        addressField.classList.add('hidden');
        teamFields.forEach(el => el.classList.add('hidden'));
        personFields.forEach(el => el.classList.add('hidden'));
    }
}

document.querySelectorAll('.role-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        const role = e.currentTarget.dataset.role;
        updateOnboardingForm(role);
        document.getElementById('role-selection-step').classList.add('hidden');
        document.getElementById('profile-form-step').classList.remove('hidden');
    });
});

document.getElementById('back-to-roles-btn').addEventListener('click', () => {
    document.getElementById('profile-form-step').classList.add('hidden');
    document.getElementById('role-selection-step').classList.remove('hidden');
});

document.getElementById('ob-district').addEventListener('change', loadTeamsForDropdown);

async function loadTeamsForDropdown() {
    const district = document.getElementById('ob-district').value.trim();
    const select = document.getElementById('ob-team-select');
    
    // Toggle Mumbai Upanagar specific ID field
    const mumbaiGroup = document.getElementById('ob-mumbai-group');
    if (district.toLowerCase() === 'mumbai upanagar') {
        mumbaiGroup.classList.remove('hidden');
    } else {
        mumbaiGroup.classList.add('hidden');
    }

    if (!district) {
        select.innerHTML = '<option value="">Enter district to load teams...</option>';
        return;
    }
    
    select.innerHTML = '<option value="">Loading...</option>';
    try {
        const q = query(collection(db, 'teams'), where("district", "==", district));
        const snap = await getDocs(q);
        if (snap.empty) {
            select.innerHTML = '<option value="">No teams found in this district.</option>';
        } else {
            select.innerHTML = '<option value="">Select your team...</option>' + 
                snap.docs.map(doc => `<option value="${doc.id}">${doc.data().name}</option>`).join('');
        }
    } catch(e) {
        select.innerHTML = '<option value="">Error loading teams.</option>';
    }
}

document.getElementById('onboarding-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('ob-submit-btn');
    const err = document.getElementById('ob-error');
    err.classList.add('hidden');
    btn.disabled = true;
    btn.textContent = 'Saving...';

    const role = document.getElementById('ob-role').value;
    
    const profileData = {
        uid: currentUser.uid,
        email: currentUser.email,
        role: role,
        name: document.getElementById('ob-name').value.trim(),
        country: document.getElementById('ob-country').value.trim(),
        state: document.getElementById('ob-state').value.trim(),
        district: document.getElementById('ob-district').value.trim(),
        createdAt: serverTimestamp()
    };

    try {
        if (role === 'team') {
            profileData.address = document.getElementById('ob-address').value.trim();
            profileData.pinCode = document.getElementById('ob-pincode').value.trim();
            profileData.coachName = document.getElementById('ob-coach-name').value.trim();
            profileData.coachEmail = document.getElementById('ob-coach-email').value.trim();

            // Create team document
            const teamRef = await addDoc(collection(db, 'teams'), {
                name: profileData.name,
                address: profileData.address,
                country: profileData.country,
                state: profileData.state,
                district: profileData.district,
                pinCode: profileData.pinCode,
                coachName: profileData.coachName,
                coachEmail: profileData.coachEmail,
                roster: [],
                ownerUid: currentUser.uid
            });
            profileData.teamId = teamRef.id;
        }

        if (role === 'coach' || role === 'player') {
            profileData.dob = document.getElementById('ob-dob').value;
            profileData.mobile = document.getElementById('ob-mobile').value.trim();
            profileData.aadhar = document.getElementById('ob-aadhar').value.trim();
            profileData.teamId = document.getElementById('ob-team-select').value;
            
            if (profileData.district.toLowerCase() === 'mumbai upanagar') {
                profileData.mumbaiUpanagarId = document.getElementById('ob-mumbai-id').value.trim();
            }
        }

        // Save User Doc
        await setDoc(doc(db, 'users', currentUser.uid), profileData);
        currentUserData = profileData;
        
        // Setup Dash buttons
        if (role === 'organizer') createCompBtn.classList.remove('hidden');
        document.getElementById('nav-dashboard-btn').classList.remove('hidden');

        routeUserByRole(role);
        
    } catch(error) {
        console.error(error);
        err.textContent = "Failed to save profile: " + error.message;
        err.classList.remove('hidden');
        btn.disabled = false;
        btn.textContent = 'Create Profile';
    }
});
// --- END ONBOARDING ---

// --- DASHBOARDS (Team / Player) ---
document.getElementById('nav-dashboard-btn').addEventListener('click', () => {
    if(currentUserData) routeUserByRole(currentUserData.role);
});

async function loadTeamDashboard() {
    if(!currentUserData || !currentUserData.teamId) return;
    try {
        const teamDoc = await getDoc(doc(db, 'teams', currentUserData.teamId));
        if (teamDoc.exists()) {
            const data = teamDoc.data();
            document.getElementById('team-dash-name').textContent = data.name;
            
            const tbody = document.getElementById('team-roster-tbody');
            if (data.roster && data.roster.length > 0) {
                tbody.innerHTML = data.roster.map(a => `
                    <tr class="hover:bg-slate-50 border-b border-slate-50 last:border-0">
                        <td class="px-4 py-3 font-bold text-slate-800">${a.name}</td>
                        <td class="px-4 py-3 text-slate-600">${a.dob || '-'}</td>
                        <td class="px-4 py-3 text-slate-600">${a.gender || '-'}</td>
                        <td class="px-4 py-3"><span class="bg-slate-100 text-slate-500 text-[10px] px-2 py-1 rounded font-mono">${a.email || 'Unlinked'}</span></td>
                    </tr>
                `).join('');
            }
        }
    } catch(e) {
        console.error("Error loading team dashboard", e);
    }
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
                .map(d => ({ id: d.id, ...d.data() }))
                .filter(c => c.id !== 'global_settings');
                
            if (currentUser && currentUser.email !== ADMIN_EMAIL) {
                const pubQ = query(compsRef, where("published", "==", true));
                getDocs(pubQ).then(pubSnap => {
                    try {
                        const pubComps = pubSnap.docs.map(d => ({ id: d.id, ...d.data() })).filter(c => c.id !== 'global_settings');
                        pubComps.forEach(pc => {
                            if (!competitions.find(c => c.id === pc.id)) competitions.push(pc);
                        });
                        buildLobby();
                        loadingOverlay.style.display = 'none';
                    } catch (err) {
                        console.error("Error building lobby UI (Scorer view):", err);
                        loadingOverlay.innerHTML = `<div class='text-center p-6'><p class='text-red-600 font-bold mb-2'>App Error</p><p class='text-sm text-slate-700 font-mono bg-slate-100 p-2 rounded'>${err.message}</p></div>`;
                    }
                }).catch(err => {
                    console.error("Error fetching published comps:", err);
                    loadingOverlay.innerHTML = `<div class='text-center p-6'><p class='text-red-600 font-bold mb-2'>Database Error</p><p class='text-sm text-slate-700 font-mono bg-slate-100 p-2 rounded'>${err.message}</p></div>`;
                });
            } else {
                buildLobby();
                loadingOverlay.style.display = 'none';
            }
        } catch (err) {
            console.error("Error in onSnapshot:", err);
            loadingOverlay.innerHTML = `<div class='text-center p-6'><p class='text-red-600 font-bold mb-2'>App Error</p><p class='text-sm text-slate-700 font-mono bg-slate-100 p-2 rounded'>${err.message}</p></div>`;
        }
    }, (error) => {
        console.error("Firestore permission error:", error);
        loadingOverlay.innerHTML = "<p class='text-red-500 font-bold'>Error loading data. Check permissions.</p>";
    });
}

function selectCompetition(competitionId) {
    currentCompetitionId = competitionId;
    if (unsubscribeCompetition) unsubscribeCompetition();

    if (competitionId) {
        loadingOverlay.style.display = 'flex';
        activeTeamFilter = 'All Teams'; 
        
        const competitionDocRef = doc(db, `/artifacts/${__app_id}/public/data/competitions`, competitionId);
        unsubscribeCompetition = onSnapshot(competitionDocRef, (docSnap) => {
            if (docSnap.exists()) {
                const data = docSnap.data();
                allAthletes = data.allAthletes || [];
                competitionSettings = data.competitionSettings || {};
                competitionState = data.competitionState || {};
                
                const isOwner = currentUser && currentUser.uid === data.ownerId;
                document.body.classList.toggle('is-owner', isOwner);

                dashboardTitle.textContent = data.name;
                dashboardImage.src = data.imageUrl || '';
                dashboardImage.classList.toggle('hidden', !data.imageUrl);

                const isPublished = data.published;
                publishToggleBtn.textContent = isPublished ? 'Unpublish' : 'Publish';
                publishToggleBtn.className = isPublished 
                    ? 'bg-slate-100 text-slate-600 hover:bg-slate-200 border-slate-200 font-bold py-2 px-4 rounded-lg shadow-sm text-xs'
                    : 'bg-amber-100 hover:bg-amber-200 text-amber-700 border-amber-200 font-bold py-2 px-4 rounded-lg shadow-sm text-xs';
                
                let formatName = 'Federation Format';
                 if (competitionSettings.type === 'invitational') formatName = 'Invitational Format';

                let runningParts = [];
                if (competitionSettings.runComp1) runningParts.push('Comp 1');
                if (competitionSettings.runComp2) runningParts.push(competitionSettings.type === 'invitational' ? 'Best Player' : 'Comp 2');
                if (competitionSettings.runComp3) runningParts.push('Comp 3');
                
                competitionSummary.textContent = `${formatName} • ${runningParts.join(', ')}`;

                const activePageId = document.querySelector('.page.active')?.id;
                if (!['dashboard-page', 'group-scoring-page', 'finals-scoring-page'].includes(activePageId)) {
                   switchPage('dashboard');
                }
                refreshAllCalculationsAndDisplays();
                loadingOverlay.style.display = 'none';
            } else {
                selectCompetition(null);
            }
        });
    } else {
        currentCompetitionId = null;
        document.body.classList.remove('is-owner');
        if(currentUserData) routeUserByRole(currentUserData.role);
        else switchPage('lobby');
    }
}
