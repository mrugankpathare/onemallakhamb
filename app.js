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
let confirmAction = null, db, auth, currentUser = null, userProfile = null;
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
    lobby: document.getElementById('lobby-page'), 
    setup: document.getElementById('setup-page'), 
    dashboard: document.getElementById('dashboard-page'), 
    groupScoring: document.getElementById('group-scoring-page'), 
    finalsScoring: document.getElementById('finals-scoring-page'),
    registration: document.getElementById('registration-page'),
    portal: document.getElementById('user-portal-page')
};

const loadingOverlay = document.getElementById('loading-overlay');
const userEmailSpan = document.getElementById('user-email');
const loginBtn = document.getElementById('login-btn');
const logoutBtn = document.getElementById('logout-btn');
const navDashboardBtn = document.getElementById('nav-dashboard-btn');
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

// --- Globals functions exposure (For inline HTML event handlers) ---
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
    Object.values(pages).forEach(page => page.classList.remove('active'));
    setTimeout(() => pages[pageId]?.classList.add('active'), 50);
    loadingOverlay.style.display = 'none';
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
    if (!pages.lobby.classList.contains('active')) return;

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
    if (pages.groupScoring.classList.contains('active')) buildGroupScoringPage(currentGroupKey);
    if (pages.finalsScoring.classList.contains('active')) buildFinalsScoringPage(currentGroupKey);
    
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


// --- REGISTRATION & ONBOARDING LOGIC ---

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

function addRegGroupRow(data = { prefix: 'U', limit: 14, gender: 'Both', custom: '', p: true, r: true, h: true }) {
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

// Load the Public Form
async function loadPublicRegistration(compId) {
    try {
        if (!currentUser) {
            document.getElementById('reg-form-loading').classList.add('hidden');
            document.getElementById('reg-auth-overlay').classList.remove('hidden');
            return;
        }

        const docRef = doc(db, `/artifacts/${__app_id}/public/data/competitions`, compId);
        const docSnap = await getDoc(docRef);
        
        if (!docSnap.exists()) {
            showRegError("Competition not found.");
            return;
        }

        const comp = docSnap.data();
        const config = comp.competitionSettings?.registrationConfig;

        if (!config || !config.enabled) {
            showRegError("Registration is not currently open for this competition.");
            return;
        }

        document.getElementById('reg-auth-overlay').classList.add('hidden');
        document.getElementById('reg-form-loading').classList.add('hidden');
        document.getElementById('reg-form-container').classList.remove('hidden');
        
        document.getElementById('reg-comp-title').textContent = comp.name;
        document.getElementById('reg-comp-meta').textContent = `Academic Year: ${config.academicYear} • Live Registration`;
        
        if (userProfile && (userProfile.role === 'team' || userProfile.role === 'coach')) {
             document.getElementById('reg-club-name').value = userProfile.teamName || userProfile.team || '';
        }

        if (config.allowMultipleTeams) {
            document.getElementById('reg-team-designation-wrapper').classList.remove('hidden');
        } else {
            document.getElementById('reg-team-designation-wrapper').classList.add('hidden');
        }

        buildPublicFormGroups(config, comp.competitionSettings.teamSize || 6);

        document.getElementById('reg-submit-btn').onclick = () => submitRegistration(compId, config);

    } catch(e) {
        console.error(e);
        showRegError("Failed to load registration. Check your connection.");
    }
}

function showRegError(msg) {
    document.getElementById('reg-form-loading').classList.add('hidden');
    document.getElementById('reg-form-error').classList.remove('hidden');
    document.getElementById('reg-form-error-msg').textContent = msg;
}

function getTeamLabel(index) {
    if (index === 0) return "Main Team";
    return `Team ${String.fromCharCode(64 + index)}`; // 1->A, 2->B, etc
}

function buildAthleteRowsHtml(teamSize, startIndex = 1) {
    let html = '';
    for(let i=0; i<teamSize; i++) {
        html += `
            <div class="flex flex-col md:flex-row gap-4 items-start md:items-center p-3 hover:bg-slate-50 rounded-lg border border-transparent transition-colors">
                <div class="w-6 text-center text-slate-400 font-bold">${startIndex + i}</div>
                <div class="flex-grow w-full">
                    <input type="text" class="reg-ath-name w-full border border-slate-300 rounded p-2 text-sm focus:border-blue-500 outline-none" placeholder="Athlete Name">
                </div>
                <div class="w-full md:w-40 shrink-0">
                    <input type="date" class="reg-ath-dob w-full border border-slate-300 rounded p-2 text-sm focus:border-blue-500 outline-none text-slate-600" title="Birthdate">
                </div>
                <div class="w-full md:w-48 shrink-0">
                    <input type="email" class="reg-ath-email w-full border border-slate-300 rounded p-2 text-sm focus:border-blue-500 outline-none" placeholder="Google Email (Connects Profile)">
                </div>
                <div class="w-full md:w-32 shrink-0">
                    <input type="text" class="reg-ath-custom-val w-full border border-slate-300 rounded p-2 text-sm focus:border-blue-500 outline-none" placeholder="Custom Details">
                </div>
                <div class="w-full md:w-24 mt-1 md:mt-0 reg-ath-error text-[10px] font-bold text-red-500 h-4 md:h-auto"></div>
            </div>
        `;
    }
    return html;
}

function buildPublicFormGroups(config, teamSize) {
    const wrapper = document.getElementById('reg-groups-wrapper');
    wrapper.innerHTML = '';

    config.groups.forEach((g, gIndex) => {
        let title = '';
        if (g.prefix === 'OPEN') title = `OPEN ${g.gender}`;
        else title = `${g.prefix}-${g.limit} ${g.gender}`;
        if (g.custom) title += ` - ${g.custom}`;

        let groupHtml = `
            <div class="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm reg-public-group mb-6" data-gidx="${gIndex}">
                <div class="bg-slate-50 px-6 py-4 border-b border-slate-200 flex justify-between items-center">
                    <div>
                        <h4 class="font-bold text-slate-800 text-lg">${title}</h4>
                        <p class="text-xs text-slate-500">Max ${teamSize} athletes per squad. Apparatus: ${[g.p?'Pole':'', g.r?'Rope':'', g.h?'Hanging':''].filter(Boolean).join(', ')}</p>
                    </div>
                </div>
                <div class="p-6">
                    <div class="teams-wrapper" id="teams-wrapper-${gIndex}">
                        <div class="reg-squad border border-slate-200 rounded-xl mb-6 bg-white overflow-hidden shadow-sm" data-squad-index="0">
                            <div class="bg-indigo-50 px-4 py-2 border-b border-indigo-100"><h5 class="text-sm font-bold text-indigo-900">${getTeamLabel(0)}</h5></div>
                            <div class="p-4 space-y-4">
                                ${buildAthleteRowsHtml(teamSize)}
                            </div>
                        </div>
                    </div>
                    ${config.allowMultipleTeams ? `
                    <div class="text-center mt-2">
                        <button type="button" class="add-squad-btn text-sm font-bold text-indigo-600 bg-indigo-50 border border-indigo-200 py-2 px-6 rounded-lg hover:bg-indigo-100 transition-colors" data-gidx="${gIndex}" data-teamsize="${teamSize}">+ Add Extra Squad (B, C...)</button>
                    </div>
                    ` : ''}
                </div>
            </div>
        `;
        wrapper.innerHTML += groupHtml;
    });

    document.querySelectorAll('.add-squad-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const gIndex = e.target.dataset.gidx;
            const size = parseInt(e.target.dataset.teamsize);
            const wrapper = document.getElementById(`teams-wrapper-${gIndex}`);
            const currentSquads = wrapper.querySelectorAll('.reg-squad').length;
            
            const div = document.createElement('div');
            div.className = "reg-squad border border-slate-200 rounded-xl mb-6 bg-white overflow-hidden shadow-sm";
            div.dataset.squadIndex = currentSquads;
            div.innerHTML = `
                <div class="bg-indigo-50 px-4 py-2 border-b border-indigo-100 flex justify-between items-center">
                    <h5 class="text-sm font-bold text-indigo-900">${getTeamLabel(currentSquads)}</h5>
                    <button type="button" class="text-red-500 hover:text-red-700 font-bold px-2 remove-squad-btn">&times;</button>
                </div>
                <div class="p-4 space-y-4">
                    ${buildAthleteRowsHtml(size)}
                </div>
            `;
            wrapper.appendChild(div);
            attachValidationListeners(div, config.academicYear, config.groups[gIndex]);
            
            div.querySelector('.remove-squad-btn').addEventListener('click', () => {
                div.remove();
                // recalculate labels
                Array.from(wrapper.querySelectorAll('.reg-squad')).forEach((squad, idx) => {
                    squad.dataset.squadIndex = idx;
                    squad.querySelector('h5').textContent = getTeamLabel(idx);
                });
            });
        });
    });

    attachValidationListeners(document, config.academicYear, config.groups);
}

function attachValidationListeners(container, academicYear, groupsConfig) {
    container.querySelectorAll('.reg-ath-dob').forEach(input => {
        input.addEventListener('change', (e) => {
            const row = e.target.closest('.flex');
            const groupContainer = e.target.closest('.reg-public-group');
            const gIndex = groupContainer.dataset.gidx;
            const groupRule = Array.isArray(groupsConfig) ? groupsConfig[gIndex] : groupsConfig;
            const errorDiv = row.querySelector('.reg-ath-error');
            
            const valRes = validatePlayerAge(e.target.value, academicYear, groupRule);
            if (!valRes.valid && e.target.value) {
                errorDiv.textContent = valRes.error;
                e.target.classList.add('border-red-500', 'bg-red-50');
            } else {
                errorDiv.textContent = valRes.age !== undefined ? `Age: ${valRes.age}` : '';
                errorDiv.classList.replace('text-red-500', 'text-green-600');
                e.target.classList.remove('border-red-500', 'bg-red-50');
            }
        });
    });
}

async function submitRegistration(compId, config) {
    const btn = document.getElementById('reg-submit-btn');
    const err = document.getElementById('reg-submit-error');
    err.classList.add('hidden');

    const clubName = document.getElementById('reg-club-name').value.trim();
    if (!clubName) {
        err.textContent = "Institution / Club Name is required. Complete your profile first.";
        err.classList.remove('hidden');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
    }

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

        const squads = groupContainer.querySelectorAll('.reg-squad');
        squads.forEach(squad => {
            const squadIdx = parseInt(squad.dataset.squadIndex);
            let finalTeamName = clubName;
            if (squadIdx > 0) finalTeamName += ` - ${getTeamLabel(squadIdx)}`;

            const rows = squad.querySelectorAll('.flex');
            rows.forEach(row => {
                const nameInput = row.querySelector('.reg-ath-name');
                const dobInput = row.querySelector('.reg-ath-dob');
                const emailInput = row.querySelector('.reg-ath-email');
                const customInput = row.querySelector('.reg-ath-custom-val');
                
                if (!nameInput) return; // Ignore headers
                
                const name = nameInput.value.trim();
                const dob = dobInput.value;
                const email = emailInput.value.trim().toLowerCase();
                const customVal = customInput.value.trim();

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
                            athletesToSubmit.push({
                                name: name,
                                team: finalTeamName,
                                agegroup: agegroupStr,
                                gender: groupRule.gender,
                                dob: dob,
                                email: email,
                                customField: customVal,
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

        await addDoc(collection(db, `/artifacts/${__app_id}/public/data/registrations`), {
            competitionId: compId,
            clubName: clubName,
            academicYear: config.academicYear,
            athletes: athletesToSubmit,
            submittedBy: currentUser.uid,
            submittedAt: serverTimestamp()
        });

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


// --- User Profile & Dashboard Logic ---
async function handleOnboardingSubmit() {
    const role = document.querySelector('input[name="user-role"]:checked').value;
    const errorEl = document.getElementById('ob-error');
    errorEl.classList.add('hidden');

    let profileData = {
        role: role,
        email: currentUser.email,
        uid: currentUser.uid,
        updatedAt: serverTimestamp()
    };

    if (role === 'team') {
        const tName = document.getElementById('ob-team-name').value.trim();
        if(!tName) { errorEl.textContent = "Team Name is required"; errorEl.classList.remove('hidden'); return; }
        profileData = { ...profileData, 
            teamName: tName,
            address: document.getElementById('ob-team-address').value.trim(),
            country: document.getElementById('ob-team-country').value.trim(),
            state: document.getElementById('ob-team-state').value.trim(),
            district: document.getElementById('ob-team-district').value.trim(),
            pin: document.getElementById('ob-team-pin').value.trim(),
            coachName: document.getElementById('ob-team-coach-name').value.trim(),
            coachEmail: document.getElementById('ob-team-coach-email').value.trim()
        };
    } else if (role === 'coach' || role === 'player') {
        const indName = document.getElementById('ob-ind-name').value.trim();
        const indDob = document.getElementById('ob-ind-dob').value;
        const indMobile = document.getElementById('ob-ind-mobile').value.trim();
        const indCountry = document.getElementById('ob-ind-country').value.trim();
        const indState = document.getElementById('ob-ind-state').value.trim();
        const indDistrict = document.getElementById('ob-ind-district').value.trim();
        const aadhar = document.getElementById('ob-ind-aadhar').value.trim();
        
        if(!indName || !indDob || !indMobile || !indCountry || !indState || !indDistrict || !aadhar) {
            errorEl.textContent = "Please fill out all required fields marked with *"; 
            errorEl.classList.remove('hidden'); return;
        }

        profileData = { ...profileData,
            name: indName, dob: indDob, mobile: indMobile, country: indCountry, state: indState, district: indDistrict,
            team: document.getElementById('ob-ind-team').value,
            aadhar: aadhar,
            mumbaiId: document.getElementById('ob-ind-mumbai-id').value.trim()
        };
    }

    try {
        await setDoc(doc(db, `/artifacts/${__app_id}/public/data/users`, currentUser.uid), profileData);
        userProfile = profileData;
        document.getElementById('onboarding-modal').classList.remove('active');
        updateAuthUI(currentUser);
        
        if (registerCompId) {
            loadPublicRegistration(registerCompId);
        } else {
            switchPage('lobby');
        }
    } catch (e) {
        console.error(e);
        errorEl.textContent = "Error saving profile.";
        errorEl.classList.remove('hidden');
    }
}

async function fetchTeamsByDistrict(district) {
    if (!district) return [];
    try {
        const usersRef = collection(db, `/artifacts/${__app_id}/public/data/users`);
        const q = query(usersRef, where("role", "==", "team"), where("district", "==", district));
        const snap = await getDocs(q);
        return snap.docs.map(d => d.data().teamName);
    } catch(e) {
        console.error("Error fetching teams", e);
        return [];
    }
}

async function buildUserPortal() {
    if (!userProfile || !currentUser) return;
    document.getElementById('portal-user-role').textContent = userProfile.role;
    const content = document.getElementById('portal-content');
    content.innerHTML = '<div class="text-center py-12"><div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div><p class="mt-4 text-slate-500">Loading data...</p></div>';

    try {
        const compsRef = collection(db, `/artifacts/${__app_id}/public/data/competitions`);
        const pubSnap = await getDocs(query(compsRef, where("published", "==", true)));
        const allPublishedComps = pubSnap.docs.map(d => ({id: d.id, ...d.data()})).filter(c=>c.id !== 'global_settings');

        if (userProfile.role === 'player') {
            let myHistory = [];
            allPublishedComps.forEach(comp => {
                if(comp.allAthletes) {
                    const me = comp.allAthletes.find(a => a.email && a.email.toLowerCase() === currentUser.email.toLowerCase() || a.name.toLowerCase() === userProfile.name.toLowerCase());
                    if (me) {
                        myHistory.push({ compName: comp.name, date: comp.startDate || comp.date, team: me.team, data: me });
                    }
                }
            });

            if (myHistory.length === 0) {
                content.innerHTML = `<div class="bg-blue-50 p-6 rounded-xl text-center text-blue-800"><h3 class="font-bold mb-2">No Records Found</h3><p class="text-sm">Your email (${currentUser.email}) hasn't been linked to any competition rosters yet. Make sure your team manager includes your email when registering.</p></div>`;
            } else {
                myHistory.sort((a,b) => new Date(b.date) - new Date(a.date));
                content.innerHTML = `
                    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <div class="lg:col-span-1 space-y-6">
                            <div class="bg-indigo-600 text-white p-6 rounded-2xl shadow-lg">
                                <h3 class="text-2xl font-bold">${userProfile.name}</h3>
                                <p class="text-indigo-200">${userProfile.team || 'Independent'}</p>
                                <div class="mt-4 pt-4 border-t border-indigo-500 grid grid-cols-2 gap-4">
                                    <div><p class="text-[10px] uppercase tracking-wider text-indigo-300">Competitions</p><p class="text-xl font-bold">${myHistory.length}</p></div>
                                    <div><p class="text-[10px] uppercase tracking-wider text-indigo-300">District</p><p class="font-medium">${userProfile.district}</p></div>
                                </div>
                            </div>
                        </div>
                        <div class="lg:col-span-2">
                            <h3 class="text-xl font-bold text-slate-800 mb-4">Competition History</h3>
                            <div class="space-y-4">
                                ${myHistory.map(h => {
                                    const score1 = h.data.comp1_totalScore ? h.data.comp1_totalScore.toFixed(3) : 'N/A';
                                    const score2 = h.data.comp2_totalScore ? h.data.comp2_totalScore.toFixed(3) : 'N/A';
                                    return `
                                    <div class="bg-white border border-slate-200 p-4 rounded-xl shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4 hover:border-blue-300 transition-colors">
                                        <div>
                                            <h4 class="font-bold text-slate-800">${h.compName}</h4>
                                            <p class="text-xs text-slate-500">${formatDate(h.date)} • Rep: ${h.team}</p>
                                        </div>
                                        <div class="flex gap-4">
                                            <div class="bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100 text-center"><span class="block text-[10px] text-slate-400 font-bold uppercase">Comp 1</span><span class="font-mono font-bold text-slate-700">${score1}</span></div>
                                            <div class="bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100 text-center"><span class="block text-[10px] text-slate-400 font-bold uppercase">Comp 2</span><span class="font-mono font-bold text-blue-600">${score2}</span></div>
                                        </div>
                                    </div>`;
                                }).join('')}
                            </div>
                        </div>
                    </div>
                `;
            }
        } else if (userProfile.role === 'team' || userProfile.role === 'coach') {
            const teamIdentifier = userProfile.teamName || userProfile.team;
            let rosterMembers = new Set();
            let teamComps = [];

            allPublishedComps.forEach(comp => {
                if(comp.allAthletes) {
                    const myAthletes = comp.allAthletes.filter(a => a.team && a.team.toLowerCase().includes(teamIdentifier.toLowerCase()));
                    if (myAthletes.length > 0) {
                        teamComps.push({ compName: comp.name, date: comp.startDate || comp.date, players: myAthletes.length });
                        myAthletes.forEach(a => rosterMembers.add(a.name));
                    }
                }
            });

            content.innerHTML = `
                <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div class="lg:col-span-1 space-y-6">
                        <div class="bg-blue-600 text-white p-6 rounded-2xl shadow-lg">
                            <h3 class="text-xl font-bold mb-1">${teamIdentifier}</h3>
                            <p class="text-blue-200 text-sm mb-4">${userProfile.district || 'Unspecified District'}</p>
                            <div class="grid grid-cols-2 gap-4 border-t border-blue-500 pt-4">
                                <div><p class="text-[10px] uppercase tracking-wider text-blue-300">Total Athletes</p><p class="text-2xl font-bold">${rosterMembers.size}</p></div>
                                <div><p class="text-[10px] uppercase tracking-wider text-blue-300">Events Participated</p><p class="text-2xl font-bold">${teamComps.length}</p></div>
                            </div>
                        </div>
                    </div>
                    <div class="lg:col-span-2">
                        <h3 class="text-xl font-bold text-slate-800 mb-4">Event Analytics</h3>
                        ${teamComps.length === 0 ? '<p class="text-slate-500 italic">No participation history found for this team yet.</p>' : `
                            <div class="space-y-3 max-h-96 overflow-y-auto pr-2">
                                ${teamComps.map(tc => `
                                    <div class="flex justify-between items-center p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
                                        <div><h4 class="font-bold text-slate-800">${tc.compName}</h4><p class="text-xs text-slate-500">${formatDate(tc.date)}</p></div>
                                        <div class="text-right"><span class="bg-blue-50 text-blue-700 font-bold px-3 py-1 rounded-lg text-sm">${tc.players} Athletes fielded</span></div>
                                    </div>
                                `).join('')}
                            </div>
                        `}
                    </div>
                </div>
            `;
        } else {
             content.innerHTML = `<div class="p-6 bg-slate-50 rounded-xl text-center"><p>Welcome, Organizer! Use the lobby to create and manage your events.</p></div>`;
        }

    } catch (e) {
        console.error(e);
        content.innerHTML = '<p class="text-red-500 text-center">Failed to load portal data.</p>';
    }
}

// Ensure the UI opens Onboarding if no profile
document.querySelectorAll('input[name="user-role"]').forEach(r => {
    r.addEventListener('change', (e) => {
        const role = e.target.value;
        if(role === 'team') {
            document.getElementById('onboarding-team-fields').classList.remove('hidden');
            document.getElementById('onboarding-individual-fields').classList.add('hidden');
        } else if (role === 'coach' || role === 'player') {
            document.getElementById('onboarding-team-fields').classList.add('hidden');
            document.getElementById('onboarding-individual-fields').classList.remove('hidden');
        } else {
            document.getElementById('onboarding-team-fields').classList.add('hidden');
            document.getElementById('onboarding-individual-fields').classList.add('hidden');
        }
    });
});

document.getElementById('ob-ind-district').addEventListener('blur', async (e) => {
    const dist = e.target.value.trim();
    if(dist) {
        if(dist.toLowerCase() === 'mumbai upanagar') document.getElementById('ob-ind-mumbai-wrap').classList.remove('hidden');
        else document.getElementById('ob-ind-mumbai-wrap').classList.add('hidden');

        const teams = await fetchTeamsByDistrict(dist);
        const teamSelect = document.getElementById('ob-ind-team');
        const warn = document.getElementById('ob-ind-team-warn');
        if(teams.length > 0) {
            teamSelect.innerHTML = teams.map(t=>`<option value="${t}">${t}</option>`).join('');
            warn.classList.add('hidden');
        } else {
            teamSelect.innerHTML = `<option value="">No registered teams in ${dist}</option>`;
            warn.classList.remove('hidden');
        }
    }
});

document.getElementById('save-onboarding-btn').addEventListener('click', handleOnboardingSubmit);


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

    groupSelectionDashboard.innerHTML = '';
    bestPlayerDashboard.innerHTML = '';
    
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
            bestPlayerDashboard.appendChild(card);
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
        groupSelectionDashboard.appendChild(card);
    });
    
    if (dbStateChanged) {
        saveStateToFirestore({ competitionState });
    }

    if (hasBestPlayerGroups && competitionSettings.type === 'invitational' && competitionSettings.runComp2) {
        bestPlayerSection.classList.remove('hidden');
    } else {
        bestPlayerSection.classList.add('hidden');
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
            try {
                const profileDoc = await getDoc(doc(db, `/artifacts/${__app_id}/public/data/users`, user.uid));
                if (!profileDoc.exists() && user.email !== ADMIN_EMAIL) {
                    document.getElementById('ob-ind-email').value = user.email;
                    document.getElementById('onboarding-modal').classList.add('active');
                } else {
                    userProfile = profileDoc.exists() ? profileDoc.data() : { role: 'admin' };
                    updateAuthUI(user);
                    if (registerCompId) {
                        loadPublicRegistration(registerCompId);
                    } else if (currentCompetitionId) {
                        refreshAllCalculationsAndDisplays(); 
                    } else {
                        listenForCompetitions(); 
                    }
                }
            } catch (e) {
                console.error("Profile check error", e);
            }
        } else {
            userProfile = null;
            updateAuthUI(user);
            if (!registerCompId) listenForCompetitions();
            if (!user && !currentCompetitionId && !registerCompId) {
                switchPage('lobby');
            }
        }
    });
}

function updateAuthUI(user) {
    document.body.classList.remove('is-owner', 'is-admin');
    if (user) {
        userEmailSpan.textContent = user.email;
        loginBtn.classList.add('hidden');
        logoutBtn.classList.remove('hidden');
        
        if (userProfile && userProfile.role !== 'player') {
            createCompBtn.classList.remove('hidden');
        } else {
            createCompBtn.classList.add('hidden');
        }

        if (userProfile && userProfile.role !== 'admin') {
            navDashboardBtn.classList.remove('hidden');
        } else {
            navDashboardBtn.classList.add('hidden');
        }

        if (getFeaturedBanner) getFeaturedBanner.classList.remove('hidden');
        
        if (user.email === ADMIN_EMAIL) {
            document.body.classList.add('is-admin');
        }
        
        if (currentCompetitionId) {
            refreshAllCalculationsAndDisplays(); 
        }
    } else {
        userEmailSpan.textContent = 'Guest';
        loginBtn.classList.remove('hidden');
        logoutBtn.classList.add('hidden');
        createCompBtn.classList.add('hidden');
        navDashboardBtn.classList.add('hidden');
        if (getFeaturedBanner) getFeaturedBanner.classList.add('hidden');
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
        switchPage('lobby');
    }
}

// --- Listeners ---
document.body.addEventListener('change', (e) => {
     if (e.target.id === 'group-filter-team') {
         activeTeamFilter = e.target.value;
         applyTeamFilter(activeTeamFilter, '#group-scoring-tbody');
     }
});

document.body.addEventListener('click', async (e) => {
    const target = e.target;
    
    if (target.closest('#login-btn') || target.closest('#reg-google-login-btn')) {
        loginError.textContent = '';
        loginError.classList.add('hidden');
        try {
            const provider = new GoogleAuthProvider();
            await signInWithPopup(auth, provider);
        } catch (error) {
            console.error("Google Sign-in Error:", error);
            if(loginError) {
                loginError.textContent = error.message;
                loginError.classList.remove('hidden');
            }
        }
    }
    if (target.closest('#logout-btn')) signOut(auth);
    
    if (target.closest('#nav-dashboard-btn')) {
        switchPage('portal');
        buildUserPortal();
    }

    if (target.closest('#back-to-lobby-btn') || target.closest('#back-to-lobby-btn-setup') || target.closest('#back-to-lobby-btn-dash') || target.closest('.back-to-dashboard-btn')) {
        if (target.closest('#back-to-lobby-btn') || target.closest('#back-to-lobby-btn-setup') || target.closest('#back-to-lobby-btn-dash')) {
            selectCompetition(null);
        } else {
            switchPage('dashboard');
        }
    }
    if (target.closest('#create-comp-btn')) switchPage('setup');
    
    if (target.closest('#admin-archive-btn')) {
        showArchivedAdmin = !showArchivedAdmin;
        buildLobby();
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

    // Registration Setup Nav
    if (target.closest('#setup-registration-btn')) {
        promptSecurityCode(() => {
            renderManageRegistrationModal();
            regSetupModal.classList.add('active');
        });
        return;
    }
    if (target.closest('#close-reg-setup-btn')) {
        regSetupModal.classList.remove('active');
        return;
    }
    if (target.closest('.remove-reg-row-btn')) {
        const row = target.closest('.reg-group-row');
        row.remove();
        return;
    }

    // Manage Scorers Modal
    if (target.closest('#manage-scorers-dash-btn')) {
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

        if (!competitionSettings) competitionSettings = {};
        if (!competitionSettings.scorers) competitionSettings.scorers = {};
        competitionSettings.scorers[email] = selectedGroups;
        
        saveStateToFirestore({ competitionSettings }).then(() => {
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
            if(competitionSettings && competitionSettings.scorers) {
                delete competitionSettings.scorers[email];
                saveStateToFirestore({ competitionSettings }).then(() => {
                    renderScorersList();
                });
            }
        }
        return;
    }
    
    // Setup & Comp Creation
    if (target.closest('#start-comp-btn') && !target.closest('#start-comp-btn').disabled) {
        const btn = target.closest('#start-comp-btn');
        btn.disabled = true;
        setupError.textContent = '';
        setupError.classList.add('hidden');

        try {
            const competitionName = competitionNameInput.value.trim();
            const startDate = document.getElementById('competition-start-date').value;
            const endDate = document.getElementById('competition-end-date').value;
            const passcode = organizerPasscodeInput.value.trim();
            
            const compsRef = collection(db, `/artifacts/${__app_id}/public/data/competitions`);
            const q = query(compsRef, where("name", "==", competitionName));
            const querySnapshot = await getDocs(q);

            if (!querySnapshot.empty) {
                setupError.textContent = "A competition with this name already exists.";
                setupError.classList.remove('hidden');
                btn.disabled = false;
                return;
            }

            const compType = document.querySelector('input[name="comp-type"]:checked').value;
            let settings = {};
            const commonSettings = {
                 teamSize: parseInt(teamMaxSizeInput.value) || 6,
                 teamCount: parseInt(teamCountScoresInput.value) || 5,
                 passcode: passcode,
                 scorers: {} 
            };

            if (compType === 'invitational') {
                settings = {
                    ...commonSettings,
                    type: compType,
                    runComp1: true,
                    runComp2: bestPlayerCheckbox.checked, 
                    runComp3: false,
                    bestPlayerCount: parseInt(bestPlayerQualifiersInput.value) || 1
                };
            } else {
                settings = { 
                    ...commonSettings,
                    type: compType,
                    runComp1: document.getElementById('comp1').checked, 
                    runComp2: document.getElementById('comp2').checked, 
                    runComp3: document.getElementById('comp3').checked
                };
            }
            
            const grouped = {};
            const parsedGenders = new Set();
            
            if (parsedRoster) {
                parsedRoster.forEach(a => { 
                    parsedGenders.add(a.gender);
                    let key;
                    if (compType === 'invitational') {
                        const app = a.apparatus ? a.apparatus.charAt(0).toUpperCase() + a.apparatus.slice(1).toLowerCase() : 'Unknown';
                        key = `${a.agegroup} / ${a.gender} / ${app}`;
                    } else {
                        key = `${a.agegroup} / ${a.gender}`;
                    }
                    grouped[key] = true; 
                });
            }
            
            const state = {};
            Object.keys(grouped).forEach(key => { 
                state[key] = { 
                    phase: 'comp1_scoring', 
                    qualifiers: {}, 
                    comp2_declared: false, 
                    comp3_declared: false, 
                    comp2_locked: false, 
                    comp3_locked: false,
                    judgeFormat: 'standard',
                    formatSubmitted: false
                }; 
            });

            if (settings.type === 'invitational' && settings.runComp2) {
                parsedGenders.forEach(g => {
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
            
            const newComp = { name: competitionName, startDate: startDate, endDate: endDate, ownerId: currentUser.uid, ownerEmail: currentUser.email, createdAt: serverTimestamp(), allAthletes: parsedRoster || [], competitionSettings: settings, competitionState: state, imageUrl: competitionImageBase64, published: publishCompCheckbox.checked, isArchived: false, isFeatured: false };
            
            const newDocRef = await addDoc(collection(db, `/artifacts/${__app_id}/public/data/competitions`), newComp);
            selectCompetition(newDocRef.id);
        } catch (error) {
            console.error("Error creating competition:", error);
            setupError.textContent = `Error: ${error.message}`;
            setupError.classList.remove('hidden');
            btn.disabled = false;
        }
    }

    if (target.closest('#edit-comp-btn')) {
        promptSecurityCode(() => {
            const comp = competitions.find(c => c.id === currentCompetitionId);
            if (!comp) return;
            document.getElementById('edit-comp-name').value = comp.name || '';
            document.getElementById('edit-comp-start-date').value = comp.startDate || comp.date || '';
            document.getElementById('edit-comp-end-date').value = comp.endDate || comp.date || '';
            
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
        if (!name || !startDate || !endDate) return;

        await saveStateToFirestore({
            name: name,
            startDate: startDate,
            endDate: endDate,
            date: startDate,
            imageUrl: editingCompImageBase64
        });
        document.getElementById('edit-comp-modal').classList.remove('active');
    }
    
    const editRanksBtn = target.closest('.edit-ranks-btn');
    if (editRanksBtn) {
        editRanksGroupKey = editRanksBtn.dataset.group;
        const state = competitionState[editRanksGroupKey];
        document.getElementById('edit-ranks-group-name').textContent = editRanksGroupKey;
        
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
        
        const scoredAthletes = athletes.filter(a => a[scoreField] > 0);
        scoredAthletes.sort((a,b) => b[scoreField] - a[scoreField]);

        tbody.innerHTML = scoredAthletes.map((a, i) => {
            const defaultRank = i + 1;
            const manualRank = (state.manualRanks && state.manualRanks[a.id]) ? state.manualRanks[a.id] : defaultRank;
            return `
                <tr>
                    <td class="px-4 py-2 font-medium">${a.name}</td>
                    <td class="px-4 py-2 text-right font-mono" data-score="${a[scoreField]}">${a[scoreField].toFixed(3)}</td>
                    <td class="px-4 py-2">
                        <input type="number" min="1" class="manual-rank-input w-full text-center border rounded p-1" data-id="${a.id}" value="${manualRank}">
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
                id: parseInt(input.dataset.id),
                score: score,
                rank: parseInt(input.value) || 1
            });
        });

        for (let i = 1; i < ranksArray.length; i++) {
            const prev = ranksArray[i-1];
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
            const newManualRanks = {};
            ranksArray.forEach(item => {
                newManualRanks[item.id] = item.rank;
            });
            
            competitionState[editRanksGroupKey].manualRanks = newManualRanks;
            await saveStateToFirestore({ competitionState });
            document.getElementById('edit-ranks-modal').classList.remove('active');
            refreshAllCalculationsAndDisplays();
        }
    }

    const resetFormatBtn = target.closest('.admin-reset-format-btn');
    if (resetFormatBtn) {
        const groupKey = resetFormatBtn.dataset.groupKey;
        if (confirm(`Admin Action: This will let you edit the format for ${groupKey}. Proceed?`)) {
            competitionState[groupKey].formatSubmitted = false;
            saveStateToFirestore({ competitionState });
            refreshAllCalculationsAndDisplays();
        }
    }

    const editFinalistsBtn = target.closest('.edit-finalists-btn');
    if (editFinalistsBtn) {
        editFinalistsGroupKey = editFinalistsBtn.dataset.groupKey;
        const gender = editFinalistsGroupKey.split(' - ')[1];
        const state = competitionState[editFinalistsGroupKey];
        document.getElementById('edit-finalists-group-name').textContent = editFinalistsGroupKey;
        
        const athletesOfGender = allAthletes.filter(a => a.gender === gender);
        athletesOfGender.sort((a, b) => a.name.localeCompare(b.name));

        const currentQualifiers = state.qualifiers?.comp2_all_round || [];

        document.getElementById('edit-finalists-list').innerHTML = athletesOfGender.map(a => `
            <label class="flex items-center p-2 hover:bg-slate-100 rounded cursor-pointer border border-transparent hover:border-slate-200">
                <input type="checkbox" class="finalist-checkbox w-4 h-4 text-purple-600 rounded mr-3" value="${a.id}" ${currentQualifiers.includes(a.id) ? 'checked' : ''}>
                <span class="text-sm font-medium text-slate-700">${a.name} <span class="text-xs text-slate-400">(${a.team})</span></span>
            </label>
        `).join('');

        document.getElementById('edit-finalists-modal').classList.add('active');
    }

    if (target.closest('#cancel-finalists-btn')) {
        document.getElementById('edit-finalists-modal').classList.remove('active');
    }

    if (target.closest('#save-finalists-btn')) {
        const checkboxes = document.querySelectorAll('.finalist-checkbox');
        const newQualifiers = [];
        checkboxes.forEach(cb => {
            if (cb.checked) {
                const id = parseInt(cb.value);
                newQualifiers.push(id);
                const ath = allAthletes.find(a => a.id === id);
                if (ath && !ath.scores.comp2) {
                    ath.scores.comp2 = {};
                }
            }
        });

        competitionState[editFinalistsGroupKey].qualifiers.comp2_all_round = newQualifiers;
        await saveStateToFirestore({ competitionState, allAthletes });
        document.getElementById('edit-finalists-modal').classList.remove('active');
        refreshAllCalculationsAndDisplays();
    }
    
    const restoreCompBtn = target.closest('.restore-comp-btn');
    if (restoreCompBtn) {
        e.stopPropagation();
        if(confirm("Restore this competition?")) {
            const id = restoreCompBtn.dataset.id;
            await setDoc(doc(db, `/artifacts/${__app_id}/public/data/competitions`, id), { isArchived: false }, { merge: true });
        }
    }

    const permDeleteBtn = target.closest('.perm-delete-btn');
    if (permDeleteBtn) {
        e.stopPropagation();
        if (confirm("Permanently delete this competition? This CANNOT be undone.")) {
            await deleteDoc(doc(db, `/artifacts/${__app_id}/public/data/competitions`, permDeleteBtn.dataset.id));
        }
    }

    const featureBtn = target.closest('.toggle-feature-btn');
    if (featureBtn) {
        e.stopPropagation();
        const id = featureBtn.dataset.id;
        const isFeat = featureBtn.dataset.featured === 'true';
        await setDoc(doc(db, `/artifacts/${__app_id}/public/data/competitions`, id), { isFeatured: !isFeat }, { merge: true });
    }

    const deleteLobbyBtn = target.closest('.delete-comp-lobby-btn');
    if (deleteLobbyBtn) {
         e.stopPropagation(); 
         alert("Please enter the dashboard and select 'Delete' from the top right to safely remove this competition.");
    }
    
    if(e.type === 'comp-card-click') {
         selectCompetition(e.detail);
    }

    const viewBtn = target.closest('.view-comp-btn');
    if (viewBtn) {
        e.stopPropagation();
        selectCompetition(viewBtn.dataset.id);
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
        if (state.phase === 'comp1_scoring') {
            buildGroupScoringPage(groupKey); switchPage('groupScoring');
        } else {
            buildFinalsScoringPage(groupKey); switchPage('finalsScoring');
        }
    }

    const unlockBtn = target.closest('.unlock-btn');
    if (unlockBtn) {
        const groupKey = unlockBtn.dataset.groupKey;
        if (confirm(`Admin Action: Unlock scoring for ${groupKey}?`)) {
            competitionState[groupKey].phase = 'comp1_scoring';
            competitionState[groupKey].comp2_locked = false;
            competitionState[groupKey].comp3_locked = false;
            saveStateToFirestore({ competitionState });
        }
    }
    
    const deleteAthleteBtn = target.closest('.delete-athlete-btn');
    if (deleteAthleteBtn) {
        const id = parseInt(deleteAthleteBtn.dataset.id, 10);
        const name = deleteAthleteBtn.dataset.name;
        if (confirm(`Delete athlete ${name}? This will erase their scores entirely.`)) {
            allAthletes = allAthletes.filter(a => a.id !== id);
            saveStateToFirestore({ allAthletes });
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
            
            addAthleteGroupLabel.textContent = addingAthleteGroupKey;
            addAthleteName.value = '';
            addAthleteTeamSelect.innerHTML = teams.map(t => `<option value="${t}">${t}</option>`).join('') + '<option value="__new__">+ Add New Team</option>';
            addAthleteTeamCustom.value = '';
            
            if (addAthleteTeamSelect.value === '__new__') {
                addAthleteTeamCustom.classList.remove('hidden');
            } else {
                addAthleteTeamCustom.classList.add('hidden');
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
            
            addTeamGroupLabel.textContent = addingAthleteGroupKey;
            addTeamSelect.innerHTML = teams.map(t => `<option value="${t}">${t}</option>`).join('') + '<option value="__new__">+ Add New Team</option>';
            addTeamCustom.value = '';
            
            if (addTeamSelect.value === '__new__') {
                addTeamCustom.classList.remove('hidden');
            } else {
                addTeamCustom.classList.add('hidden');
            }
            
            addTeamNamesArea.value = '';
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
                ? 'Finalize scores? Top players will move to Best Player Championship.' 
                : 'Finalize scores and qualifiers? This cannot be undone.';
            
            showConfirm(`Lock ${groupKey}?`, text, () => {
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
                
                const tieBreakerFn = a => (a.scores.comp1.P?.tieBreakerScore||0)+(a.scores.comp1.R?.tieBreakerScore||0)+(a.scores.comp1.H?.tieBreakerScore||0);
                const eventTieBreakerFn = (a, event) => a.scores.comp1[event]?.tieBreakerScore || 0;

                if (competitionSettings.type === 'invitational') {
                    if (competitionSettings.runComp2) {
                        const sampleAthlete = athletesInGroup[0];
                        const allowsBestChamp = !sampleAthlete.hasOwnProperty('best-championship') || (sampleAthlete['best-championship'] && sampleAthlete['best-championship'].toLowerCase() === 'yes');
                        
                        if (allowsBestChamp) {
                            const app = sampleAthlete.apparatus ? sampleAthlete.apparatus.charAt(0).toUpperCase() : 'P';
                            const count = competitionSettings.bestPlayerCount || 1;
                            const qualifiers = getQualifiers(athletesInGroup, a => a.scores.comp1[app]?.averageScore || 0, a => eventTieBreakerFn(a, app), count);
                            
                            const bpKey = `Best Player - ${sampleAthlete.gender}`;
                            
                            if (!competitionState[bpKey]) {
                                competitionState[bpKey] = {
                                    phase: 'finals_scoring', qualifiers: { comp2_all_round: [] },
                                    comp2_declared: true, comp3_declared: true, comp2_locked: false, comp3_locked: false, judgeFormat: 'standard', formatSubmitted: false
                                };
                            }

                            if(competitionState[bpKey]) {
                                qualifiers.forEach(id => {
                                    if(!competitionState[bpKey].qualifiers.comp2_all_round.includes(id)){
                                        competitionState[bpKey].qualifiers.comp2_all_round.push(id);
                                    }
                                    const ath = allAthletes.find(a => a.id === id);
                                    if (ath && !ath.scores.comp2) ath.scores.comp2 = {};
                                });
                            }
                        }
                    }
                } else {
                    state.qualifiers.comp2_all_round = getQualifiers(athletesInGroup, a => a.comp1_totalScore, tieBreakerFn, 18);
                    state.qualifiers.comp3_pole = getQualifiers(athletesInGroup.filter(a => a.scores?.comp1?.P), a => a.scores.comp1.P.averageScore, a => eventTieBreakerFn(a, 'P'), 8);
                    state.qualifiers.comp3_rope = getQualifiers(athletesInGroup.filter(a => a.scores?.comp1?.R), a => a.scores.comp1.R.averageScore, a => eventTieBreakerFn(a, 'R'), 8);
                    state.qualifiers.comp3_hanging = getQualifiers(athletesInGroup.filter(a => a.scores?.comp1?.H && isHangingEligible(a)), a => a.scores.comp1.H.averageScore, a => eventTieBreakerFn(a, 'H'), 8);
                }

                if (!competitionSettings.runComp2) declareComp2FromComp1(groupKey);
                if (competitionSettings.type !== 'invitational' && !competitionSettings.runComp3) declareComp3FromComp1(groupKey);
                else saveStateToFirestore({ competitionState, allAthletes });
            });
        });
    }
    
    const submitFormatBtn = target.closest('.submit-format-btn');
    if (submitFormatBtn) {
        promptSecurityCode(() => {
            const groupKey = submitFormatBtn.dataset.groupKey;
            const radios = document.querySelectorAll(`input[name="fmt-${groupKey.replace(/\s/g,'')}"]`);
            let selected = 'standard';
            radios.forEach(r => { if(r.checked) selected = r.value; });
            
            if(competitionState[groupKey]) {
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
                                            const newScores = calculateScores({
                                                j1: typeof oldScore.jScores?.[0] === 'number' ? oldScore.jScores[0] : NaN,
                                                j2: typeof oldScore.jScores?.[1] === 'number' ? oldScore.jScores[1] : NaN,
                                                j3: typeof oldScore.jScores?.[2] === 'number' ? oldScore.jScores[2] : NaN,
                                                j4: typeof oldScore.jScores?.[3] === 'number' ? oldScore.jScores[3] : NaN,
                                                superior: typeof oldScore.superior === 'number' ? oldScore.superior : NaN,
                                                time: typeof oldScore.time === 'number' ? oldScore.time : 0,
                                                deductions: typeof oldScore.deductions === 'number' ? oldScore.deductions : 0
                                            }, selected);
                                            newScores.timestamp = oldScore.timestamp || Date.now();
                                            a.scores[scoreType][evt] = newScores;
                                        }
                                    }
                                });
                            }
                        });
                    }
                });

                saveStateToFirestore({ competitionState, allAthletes });
                refreshAllCalculationsAndDisplays();
            }
        });
    }
    
    const declareComp2Btn = target.closest('.declare-comp2-btn');
    if (declareComp2Btn) {
        promptSecurityCode(() => {
            const groupKey = declareComp2Btn.dataset.groupKey;
            const text = competitionSettings.type === 'invitational' ? 'Initialize Best Player Finalists?' : 'Declare Comp 2 Results?';
            showConfirm(text, 'This cannot be undone.', () => declareComp2FromComp1(groupKey));
        });
    }

    const declareComp3Btn = target.closest('.declare-comp3-btn');
    if (declareComp3Btn) {
        promptSecurityCode(() => {
            const groupKey = declareComp3Btn.dataset.groupKey;
            showConfirm('Declare Comp 3 Results?', 'Uses Comp 1 scores as final. Cannot be undone.', () => declareComp3FromComp1(groupKey));
        });
    }

    const lockComp2Btn = target.closest('.lock-comp2-btn');
    if(lockComp2Btn) {
        promptSecurityCode(() => {
            const groupKey = lockComp2Btn.dataset.groupKey;
            const text = competitionSettings.type === 'invitational' || groupKey.startsWith('Best Player') ? 'Lock Championship Scores?' : 'Lock Comp 2?';
            showConfirm(text, 'Scores will be final.', () => { 
                competitionState[groupKey].comp2_locked = true; 
                
                if (groupKey.startsWith('Best Player')) {
                    competitionState[groupKey].phase = 'finals_scoring';
                }
                saveStateToFirestore({competitionState}); 
            });
        });
    }

    const lockComp3Btn = target.closest('.lock-comp3-btn');
    if(lockComp3Btn) {
        promptSecurityCode(() => {
            const groupKey = lockComp3Btn.dataset.groupKey;
            showConfirm('Lock Comp 3?', 'Scores will be final.', () => { 
                competitionState[groupKey].comp3_locked = true; 
                saveStateToFirestore({competitionState}); 
            });
        });
    }

    const scoreBtn = target.closest('.score-btn');
    if (scoreBtn) {
        const athleteId = parseInt(scoreBtn.dataset.id, 10);
        const athlete = allAthletes.find(a => a.id === athleteId);
        if (!athlete) return;

        currentScoring = { athleteId: athlete.id, eventType: scoreBtn.dataset.type, scoreType: scoreBtn.dataset.scoreType };
        
         let groupKey;
         if (competitionSettings.type === 'invitational' && currentScoring.scoreType === 'comp2') {
             groupKey = `Best Player - ${athlete.gender}`;
         } else if (competitionSettings.type === 'invitational') {
             const app = athlete.apparatus ? athlete.apparatus.charAt(0).toUpperCase() + athlete.apparatus.slice(1).toLowerCase() : 'Unknown';
             groupKey = `${athlete.agegroup} / ${athlete.gender} / ${app}`;
         } else {
             groupKey = `${athlete.agegroup} / ${athlete.gender}`;
         }
        const state = competitionState[groupKey];
        const format = state?.judgeFormat || 'standard';

        if (format === '3_judge') {
            modalJ1Label.textContent = 'J1 / Superior';
            modalJ4Wrapper.style.display = 'none';
            modalSuperiorWrapper.style.display = 'none';
        } else {
            modalJ1Label.textContent = 'Judge 1';
            modalJ4Wrapper.style.display = 'block';
            modalSuperiorWrapper.style.display = 'block';
        }

        const eventName = {P:'Pole',R:'Rope',H:'Hanging'}[currentScoring.eventType];
        modalTitle.textContent = `Scoring ${eventName} (${currentScoring.scoreType.replace('comp','Comp ')}) - ${athlete.name}`;
        const scoreData = athlete.scores?.[currentScoring.scoreType]?.[currentScoring.eventType];
        Object.keys(modalInputs).forEach(k => modalInputs[k].value = '');
        if(scoreData) { 
            modalInputs.j1.value = scoreData.jScores?.[0] || ''; modalInputs.j2.value = scoreData.jScores?.[1] || ''; 
            modalInputs.j3.value = scoreData.jScores?.[2] || '';
            if (format !== '3_judge') {
                modalInputs.j4.value = scoreData.jScores?.[3] || ''; 
                modalInputs.superior.value = scoreData.superior || ''; 
            }
            modalInputs.time.value = scoreData.time || ''; 
            modalInputs.deductions.value = scoreData.deductions || '0'; 
        }
        modal.classList.add('active');
    }

    if (target.closest('#export-summary-btn')) promptSecurityCode(() => handleExport(false));
    if (target.closest('#export-detailed-btn')) promptSecurityCode(() => handleExport(true));
    
    if (target.closest('#delete-comp-btn')) {
        promptSecurityCode(() => {
            showConfirm('Archive This Competition?', 'This will hide it from view. Contact Admin to restore within 24hrs.', async () => {
                await setDoc(doc(db, `/artifacts/${__app_id}/public/data/competitions`, currentCompetitionId), { isArchived: true, archivedAt: serverTimestamp() }, { merge: true });
            });
        });
    }
    
    const editBtn = target.closest('.edit-athlete-btn');
    if (editBtn) {
        promptSecurityCode(() => {
            editingAthleteId = parseInt(editBtn.dataset.id, 10);
            const athlete = allAthletes.find(a => a.id === editingAthleteId);
            if (athlete) {
                editAthleteNameInput.value = athlete.name;
                
                const teams = [...new Set(allAthletes.map(a => a.team))].sort();
                editAthleteTeamSelect.innerHTML = teams.map(t => `<option value="${t}">${t}</option>`).join('') + '<option value="__new__">+ Add New Team</option>';
                if (teams.includes(athlete.team)) {
                    editAthleteTeamSelect.value = athlete.team;
                    editAthleteTeamCustom.classList.add('hidden');
                } else {
                     const opt = document.createElement('option'); opt.value = athlete.team; opt.text = athlete.team; opt.selected = true;
                     editAthleteTeamSelect.insertBefore(opt, editAthleteTeamSelect.lastChild); editAthleteTeamCustom.classList.add('hidden');
                }

                const ages = [...new Set(allAthletes.map(a => a.agegroup))].sort();
                editAthleteAgeSelect.innerHTML = ages.map(a => `<option value="${a}">${a}</option>`).join('') + '<option value="__new__">+ Custom</option>';
                if (ages.includes(athlete.agegroup)) {
                    editAthleteAgeSelect.value = athlete.agegroup;
                    editAthleteAgeCustom.classList.add('hidden');
                } else {
                     const opt = document.createElement('option'); opt.value = athlete.agegroup; opt.text = athlete.agegroup; opt.selected = true;
                     editAthleteAgeSelect.insertBefore(opt, editAthleteAgeSelect.lastChild); editAthleteAgeCustom.classList.add('hidden');
                }

                const genders = [...new Set(allAthletes.map(a => a.gender))].sort();
                editAthleteGenderSelect.innerHTML = genders.map(g => `<option value="${g}">${g}</option>`).join('') + '<option value="__new__">+ Custom</option>';
                if (genders.includes(athlete.gender)) {
                    editAthleteGenderSelect.value = athlete.gender;
                    editAthleteGenderCustom.classList.add('hidden');
                } else {
                     const opt = document.createElement('option'); opt.value = athlete.gender; opt.text = athlete.gender; opt.selected = true;
                     editAthleteGenderSelect.insertBefore(opt, editAthleteGenderSelect.lastChild); editAthleteGenderCustom.classList.add('hidden');
                }

                editAthleteModal.classList.add('active');
            }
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
        const filteredComps = competitions.filter(comp => String(comp.name || '').toLowerCase().includes(String(searchCompInput.value || '').toLowerCase()));
        const totalPages = Math.ceil(filteredComps.length / compsPerPage);
        if (lobbyCurrentPage < totalPages) {
            lobbyCurrentPage++;
            buildLobby();
        }
    }
});

// Modal Select Change Events
addAthleteTeamSelect.addEventListener('change', () => {
    if (addAthleteTeamSelect.value === '__new__') {
        addAthleteTeamCustom.classList.remove('hidden'); addAthleteTeamCustom.focus();
    } else { addAthleteTeamCustom.classList.add('hidden'); }
});

addTeamSelect.addEventListener('change', () => {
    if (addTeamSelect.value === '__new__') {
        addTeamCustom.classList.remove('hidden'); addTeamCustom.focus();
    } else { addTeamCustom.classList.add('hidden'); }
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

// Add Bulk Team Save Logic
document.getElementById('add-team-save-btn').addEventListener('click', () => {
    let team = addTeamSelect.value;
    if (team === '__new__') team = addTeamCustom.value.trim();
    
    const rawNames = addTeamNamesArea.value.split('\n').map(n => n.trim()).filter(n => n);
    
    if (!team || rawNames.length === 0) {
        addTeamError.textContent = "Team name and at least one athlete name are required.";
        addTeamError.classList.remove('hidden');
        return;
    }
    
    const modalEl = document.getElementById('add-team-modal');
    const age = modalEl.dataset.age;
    const gender = modalEl.dataset.gender;
    const app = modalEl.dataset.app; 

    const athletesInTeam = allAthletes.filter(a => a.team === team && a.agegroup === age && a.gender === gender);
    const limit = competitionSettings.teamSize || 6;
    
    if (athletesInTeam.length + rawNames.length > limit) {
         addTeamError.textContent = `Adding ${rawNames.length} players exceeds max limit (${limit}) for Team ${team}. Currently has ${athletesInTeam.length}.`;
         addTeamError.classList.remove('hidden');
         return;
    }

    let currentMaxId = allAthletes.length > 0 ? Math.max(...allAthletes.map(a => a.id)) : -1;
    
    rawNames.forEach(name => {
        currentMaxId++;
        const newAthlete = {
            id: currentMaxId,
            name: name,
            team: team,
            agegroup: age,
            gender: gender,
            scores: { comp1:{}, comp2:{}, comp3:{} }
        };
        if (competitionSettings.type === 'invitational' && app) {
            newAthlete.apparatus = app;
            newAthlete['best-championship'] = 'No'; 
        }
        allAthletes.push(newAthlete);
    });

    saveStateToFirestore({ allAthletes });
    addTeamModal.classList.remove('active');
});
document.getElementById('add-team-cancel-btn').addEventListener('click', () => addTeamModal.classList.remove('active'));

document.getElementById('add-athlete-save-btn').addEventListener('click', () => {
     const name = addAthleteName.value.trim();
     let team = addAthleteTeamSelect.value;
     if (team === '__new__') team = addAthleteTeamCustom.value.trim();
     
     if (!name || !team) {
         addAthleteError.textContent = "Name and Team required.";
         addAthleteError.classList.remove('hidden');
         return;
     }
     
     const modalEl = document.getElementById('add-athlete-modal');
     const age = modalEl.dataset.age;
     const gender = modalEl.dataset.gender;
     const app = modalEl.dataset.app; 

     const athletesInTeam = allAthletes.filter(a => a.team === team && a.agegroup === age && a.gender === gender);
     const limit = competitionSettings.teamSize || 6;
     if (athletesInTeam.length >= limit) {
         addAthleteError.textContent = `Team ${team} is full (Max ${limit}).`;
         addAthleteError.classList.remove('hidden');
         return;
     }

     const newId = allAthletes.length > 0 ? Math.max(...allAthletes.map(a => a.id)) + 1 : 0;
     const newAthlete = {
         id: newId,
         name: name,
         team: team,
         agegroup: age,
         gender: gender,
         scores: { comp1:{}, comp2:{}, comp3:{} }
     };
     
     if (competitionSettings.type === 'invitational') {
         if (app) {
             newAthlete.apparatus = app;
             newAthlete['best-championship'] = 'No'; 
         }
     }

     allAthletes.push(newAthlete);
     saveStateToFirestore({ allAthletes });
     addAthleteModal.classList.remove('active');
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

document.getElementById('modal-save-btn').addEventListener('click', () => {
    const { athleteId, eventType, scoreType } = currentScoring;
    const athlete = allAthletes.find(a => a.id === athleteId);
    
     let groupKey;
     if (competitionSettings.type === 'invitational' && scoreType === 'comp2') {
         groupKey = `Best Player - ${athlete.gender}`;
     } else if (competitionSettings.type === 'invitational') {
         const app = athlete.apparatus ? athlete.apparatus.charAt(0).toUpperCase() + athlete.apparatus.slice(1).toLowerCase() : 'Unknown';
         groupKey = `${athlete.agegroup} / ${athlete.gender} / ${app}`;
     } else {
         groupKey = `${athlete.agegroup} / ${athlete.gender}`;
     }
    const state = competitionState[groupKey];
    const format = state?.judgeFormat || 'standard';

    const scores = calculateScores({
        j1: parseFloat(modalInputs.j1.value), j2: parseFloat(modalInputs.j2.value),
        j3: parseFloat(modalInputs.j3.value), j4: parseFloat(modalInputs.j4.value),
        superior: parseFloat(modalInputs.superior.value), time: parseFloat(modalInputs.time.value),
        deductions: parseFloat(modalInputs.deductions.value) || 0,
    }, format);
    
    scores.timestamp = Date.now();

    if (!athlete.scores) athlete.scores = {};
    if (!athlete.scores[scoreType]) athlete.scores[scoreType] = {};
    athlete.scores[scoreType][eventType] = scores;
    modal.classList.remove('active');
    saveStateToFirestore({ allAthletes });
});

document.getElementById('confirm-modal-cancel-btn').addEventListener('click', () => { confirmModal.classList.remove('active'); confirmAction = null; });
document.getElementById('confirm-modal-confirm-btn').addEventListener('click', () => { if (typeof confirmAction === 'function') { confirmAction(); } confirmModal.classList.remove('active'); confirmAction = null; });

const handleFormatChange = () => {
    const isFederation = fedFormatRadio.checked;
    const isInvitational = invitationalFormatRadio.checked;
    federationOptions.classList.toggle('hidden', !isFederation);
    invitationalOptions.classList.toggle('hidden', !isInvitational);
    
    if (isInvitational) {
        csvInstruction.innerHTML = "Select CSV with columns: <code class='bg-slate-100 px-1 py-0.5 rounded text-slate-800 font-mono text-xs'>name, age group, team, gender, apparatus, best-championship</code>.";
    } else {
        csvInstruction.innerHTML = "Select CSV with columns: <code class='bg-slate-100 px-1 py-0.5 rounded text-slate-800 font-mono text-xs'>name, age group, team, gender</code>.";
    }
    validateSetup();
};
fedFormatRadio.addEventListener('change', handleFormatChange);
invitationalFormatRadio.addEventListener('change', handleFormatChange);
bestPlayerCheckbox.addEventListener('change', () => {
     bestPlayerCountWrapper.classList.toggle('hidden', !bestPlayerCheckbox.checked);
});

document.getElementById('modal-cancel-btn').addEventListener('click', () => modal.classList.remove('active'));

const parseCSV = (text) => {
    const lines = text.trim().split('\n');
    const headers = lines.shift().toLowerCase().trim().split(',').map(h => h.trim().replace(/\s+/g, ''));
    const requiredBase = ['name', 'agegroup', 'team', 'gender'];
    if (!requiredBase.every(h => headers.includes(h))) { 
        uploadError.textContent = `CSV must have headers: name, age group, team, gender.`; return null; 
    }
    return lines.map((line, index) => {
        const values = line.split(',');
        const athlete = { id: index, scores: { comp1:{}, comp2:{}, comp3:{} } };
        headers.forEach((h, i) => {
            let val = values[i] ? values[i].trim() : '';
            if (h === 'best-championship') h = 'best-championship'; 
            athlete[h] = val;
        });
        return athlete;
    });
};
csvFileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (re) => { 
        parsedRoster = parseCSV(re.target.result);
        if(parsedRoster) {
            uploadError.textContent = '';
            validateSetup();
        } else {
            parsedRoster = null;
        }
    };
    reader.readAsText(file);
});

function handleExport(isDetailed) {
    const getGroupedAthletes = () => {
        const grouped = {};
        allAthletes.forEach(a => {
            let keys = [];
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
                if (!grouped[key]) grouped[key] = [];
                if (!grouped[key].some(existing => existing.id === a.id)) {
                     grouped[key].push(a);
                }
            });
        });
        return grouped;
    };

    const groupedAthletes = getGroupedAthletes();

    for (const groupKey in groupedAthletes) {
        const athletesInGroup = groupedAthletes[groupKey];
        const cleanGroupKey = groupKey.replace(/[\s/]/g, '_');

        ['comp1', 'comp2'].forEach(compType => {
            const totalScoreField = `${compType}_totalScore`;
            const scoredAthletes = athletesInGroup.filter(a => a[totalScoreField] > 0);
            if (scoredAthletes.length === 0) return;
            
            scoredAthletes.sort((a,b) => b[totalScoreField] - a[totalScoreField]);

            let headers, rows;
            if (isDetailed) {
                headers = ['Rank', 'Name', 'Team', 'Pole_J1', 'Pole_J2', 'Pole_J3', 'Pole_J4', 'Pole_Sup', 'Pole_Time', 'Pole_TimeDed', 'Pole_OthDed', 'Pole_Avg', 'Pole_Base', 'Rope_J1', 'Rope_J2', 'Rope_J3', 'Rope_J4', 'Rope_Sup', 'Rope_Time', 'Rope_TimeDed', 'Rope_OthDed', 'Rope_Avg', 'Rope_Base', 'Hanging_J1', 'Hanging_J2', 'Hanging_J3', 'Hanging_J4', 'Hanging_Sup', 'Hanging_Time', 'Hanging_TimeDed', 'Hanging_OthDed', 'Hanging_Avg', 'Hanging_Base', 'Total_Score'];
                rows = scoredAthletes.map((a, i) => {
                    const p = a.scores?.[compType]?.P || {}; const r = a.scores?.[compType]?.R || {}; const h = a.scores?.[compType]?.H || {};
                    return [i + 1, a.name, a.team, p.jScores?.[0]||'', p.jScores?.[1]||'', p.jScores?.[2]||'', p.jScores?.[3]||'', p.superior||'', p.time||'', p.timeDeduction||'', p.deductions||'', p.averageScore?.toFixed(3)||'', p.baseScore?.toFixed(3)||'', r.jScores?.[0]||'', r.jScores?.[1]||'', r.jScores?.[2]||'', r.jScores?.[3]||'', r.superior||'', r.time||'', r.timeDeduction||'', r.deductions||'', r.averageScore?.toFixed(3)||'', r.baseScore?.toFixed(3)||'', h.jScores?.[0]||'', h.jScores?.[1]||'', h.jScores?.[2]||'', h.jScores?.[3]||'', h.superior||'', h.time||'', h.timeDeduction||'', h.deductions||'', h.averageScore?.toFixed(3)||'', h.baseScore?.toFixed(3)||'', a[totalScoreField].toFixed(3)];
                });
            } else {
                headers = ['Rank', 'Name', 'Team', 'Pole_Score', 'Rope_Score', 'Hanging_Score', 'Total_Score'];
                rows = scoredAthletes.map((a, i) => [i + 1, a.name, a.team, a.scores?.[compType]?.P?.averageScore?.toFixed(3) || '0.000', a.scores?.[compType]?.R?.averageScore?.toFixed(3) || '0.000', a.scores?.[compType]?.H?.averageScore?.toFixed(3) || '0.000', a[totalScoreField].toFixed(3)]);
            }
            const csv = [headers.join(','), ...rows.map(row => row.map(val => `"${val}"`).join(','))].join('\n');
            downloadCSV(csv, `${dashboardTitle.textContent}_${compType.replace('comp','Comp')}_AllRound_${cleanGroupKey}_${isDetailed ? 'Detailed' : 'Summary'}.csv`);
        });

        if (competitionSettings.type !== 'invitational') {
            const comp3Scored = athletesInGroup.filter(a => a.scores?.comp3 && Object.keys(a.scores.comp3).length > 0);
             if (comp3Scored.length > 0) {
                ['P', 'R', 'H'].forEach(evt => {
                    const eventName = {P:'Pole', R:'Rope', H:'Hanging'}[evt];
                    const finalists = comp3Scored.filter(a => a.scores.comp3[evt]);
                    if (finalists.length === 0) return;

                    finalists.sort((a,b) => (b.scores.comp3[evt].averageScore - a.scores.comp3[evt].averageScore) || (b.scores.comp3[evt].tieBreakerScore - a.scores.comp3[evt].tieBreakerScore));
                    
                    let headers, rows;
                    if (isDetailed) {
                        headers = ['Rank', 'Name', 'Team', 'J1', 'J2', 'J3', 'J4', 'Superiority', 'Time', 'Time_Deduction', 'Other_Deductions', 'Average_Score', 'Base_Score'];
                        rows = finalists.map((a, i) => { const s = a.scores.comp3[evt]; return [i + 1, a.name, a.team, s.jScores?.[0]||'', s.jScores?.[1]||'', s.jScores?.[2]||'', s.jScores?.[3]||'', s.superior||'', s.time||'', s.timeDeduction||'', s.deductions||'', s.averageScore?.toFixed(3)||'', s.baseScore?.toFixed(3)||'']; });
                    } else {
                        headers = ['Rank', 'Name', 'Team', 'Final_Score'];
                        rows = finalists.map((a, i) => [i + 1, a.name, a.team, a.scores.comp3[evt].averageScore.toFixed(3)]);
                    }
                    const csv = [headers.join(','), ...rows.map(row => row.map(val => `"${val}"`).join(','))].join('\n');
                    downloadCSV(csv, `${dashboardTitle.textContent}_Comp3_${eventName}_${cleanGroupKey}_${isDetailed ? 'Detailed' : 'Summary'}.csv`);
                });
             }
        }
    }
}

document.getElementById('edit-athlete-save-btn').addEventListener('click', () => {
    const athlete = allAthletes.find(a => a.id === editingAthleteId);
    if (athlete) {
        athlete.name = editAthleteNameInput.value.trim();
        
        let newTeam = editAthleteTeamSelect.value;
        if (newTeam === '__new__') newTeam = editAthleteTeamCustom.value.trim();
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
        errorEl.textContent = "Cannot load image.";
    };

    img.onload = function () {
        URL.revokeObjectURL(this.src);
        const [newWidth, newHeight] = calculateSize(img, MAX_WIDTH, MAX_HEIGHT);
        const canvas = document.createElement("canvas");
        canvas.width = newWidth;
        canvas.height = newHeight;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, newWidth, newHeight);
        canvas.toBlob(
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
            },
            MIME_TYPE,
            QUALITY
        );
    };
};

compImageInput.addEventListener('change', (e) => {
     handleImageUpload(e.target.files[0], imagePreview, uploadError, (base64) => {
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

// --- URL Parameter Initialization (For Phase 2 Public Link) ---
const urlParams = new URLSearchParams(window.location.search);
const registerCompId = urlParams.get('register');

if (registerCompId) {
    document.getElementById('main-header').style.display = 'none';
    initializeAppWithAuth();
} else {
    initializeAppWithAuth();
}
