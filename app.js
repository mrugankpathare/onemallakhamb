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

// --- State Variables ---
const ADMIN_EMAIL = "mrugankpatharepersonal@gmail.com";
let allAthletes = [], competitionSettings = {}, competitionState = {};
let currentGroupKey = null, currentCompetitionId = null;
let confirmAction = null, db, auth, currentUser = null;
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

// --- NEW REGISTRATION LOGIC ---

// Helper function to calculate strict age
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

// Render the Setup Modal for Organizers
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

// Add a Dynamic Category Row to Organizer Setup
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

// Toggle visibility of the config section
regEnableToggle.addEventListener('change', () => {
    const isEnabled = regEnableToggle.checked;
    regConfigSection.classList.toggle('hidden', !isEnabled);
    regSaveBtn.classList.toggle('hidden', !isEnabled);
});

// Add Group Row Click Handler
document.getElementById('add-reg-group-btn').addEventListener('click', () => {
    addRegGroupRow();
});

// Organizer Save Configuration Logic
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

// Phase 2: Load the Public Form if '?register=' is in the URL
async function loadPublicRegistration(compId) {
    try {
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

        document.getElementById('reg-form-loading').classList.add('hidden');
        document.getElementById('reg-form-container').classList.remove('hidden');
        
        document.getElementById('reg-comp-title').textContent = comp.name;
        document.getElementById('reg-comp-meta').textContent = `Academic Year: ${config.academicYear} • Live Registration`;

        if (config.allowMultipleTeams) {
            document.getElementById('reg-team-designation-wrapper').classList.remove('hidden');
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

function buildPublicFormGroups(config, teamSize) {
    const wrapper = document.getElementById('reg-groups-wrapper');
    wrapper.innerHTML = '';

    config.groups.forEach((g, gIndex) => {
        let title = '';
        if (g.prefix === 'OPEN') title = `OPEN ${g.gender}`;
        else title = `${g.prefix}-${g.limit} ${g.gender}`;
        if (g.custom) title += ` (${g.custom})`;

        let groupHtml = `
            <div class="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm reg-public-group" data-gidx="${gIndex}">
                <div class="bg-slate-50 px-6 py-4 border-b border-slate-200">
                    <h4 class="font-bold text-slate-800 text-lg">${title}</h4>
                    <p class="text-xs text-slate-500">Max ${teamSize} athletes. Apparatus: ${[g.p?'Pole':'', g.r?'Rope':'', g.h?'Hanging':''].filter(Boolean).join(', ')}</p>
                </div>
                <div class="p-6">
                    <div class="space-y-4">
        `;

        for(let i=0; i<teamSize; i++) {
            groupHtml += `
                <div class="flex flex-col sm:flex-row gap-4 items-start sm:items-center p-3 hover:bg-slate-50 rounded-lg border border-transparent transition-colors">
                    <div class="w-8 text-center text-slate-400 font-bold">${i+1}</div>
                    <div class="flex-grow w-full">
                        <input type="text" class="reg-ath-name w-full border border-slate-300 rounded p-2 text-sm focus:border-blue-500 outline-none" placeholder="Athlete Name">
                    </div>
                    <div class="w-full sm:w-48 shrink-0">
                        <input type="date" class="reg-ath-dob w-full border border-slate-300 rounded p-2 text-sm focus:border-blue-500 outline-none text-slate-600" title="Birthdate">
                    </div>
                    <div class="w-full sm:w-auto mt-1 sm:mt-0 reg-ath-error text-[10px] font-bold text-red-500 h-4"></div>
                </div>
            `;
        }

        groupHtml += `</div></div></div>`;
        wrapper.innerHTML += groupHtml;
    });

    // Attach live age validation checking
    document.querySelectorAll('.reg-ath-dob').forEach(input => {
        input.addEventListener('change', (e) => {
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
        });
    });
}

async function submitRegistration(compId, config) {
    const btn = document.getElementById('reg-submit-btn');
    const err = document.getElementById('reg-submit-error');
    err.classList.add('hidden');

    const clubName = document.getElementById('reg-club-name').value.trim();
    if (!clubName) {
        err.textContent = "Institution / Club Name is required.";
        err.classList.remove('hidden');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
    }

    let teamDesignation = '';
    if (config.allowMultipleTeams) {
        const desig = document.getElementById('reg-team-designation').value;
        if (desig !== 'Main') teamDesignation = ` - Team ${desig}`;
    }

    const finalTeamName = `${clubName}${teamDesignation}`;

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

        const rows = groupContainer.querySelectorAll('.flex.items-center');
        rows.forEach(row => {
            const nameInput = row.querySelector('.reg-ath-name');
            const dobInput = row.querySelector('.reg-ath-dob');
            const name = nameInput.value.trim();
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
                        athletesToSubmit.push({
                            name: name,
                            team: finalTeamName,
                            agegroup: agegroupStr,
                            gender: groupRule.gender,
                            dob: dob,
                            apparatus: mainApparatus 
                        });
                    }
                }
            }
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
            teamName: finalTeamName,
            academicYear: config.academicYear,
            athletes: athletesToSubmit,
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

// --- Initialization Routing ---
const urlParams = new URLSearchParams(window.location.search);
const registerCompId = urlParams.get('register');

if (registerCompId) {
    // Intercept normal load, hide header, show only Registration Form
    document.getElementById('main-header').style.display = 'none';
    const app = initializeApp(__firebase_config);
    db = getFirestore(app);
    switchPage('registration-page');
    loadPublicRegistration(registerCompId);
} else {
    initializeAppWithAuth();
}
