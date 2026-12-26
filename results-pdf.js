// results-pdf.js — competition results as a formatted PDF: one category at a time, or all of them in one file.
// Places and totals come from Accounts, the same as on the results page. The judges' marks are left out unless
// the organiser ticks the box; the tolerance check and the Base Score are never in the file.
import * as Accounts from "./accounts.js";
import * as Judging from "./judging.js";
import { esc } from "./hub.js";

const n3 = (n) => (Number(n) || 0).toFixed(3);
const num = (v) => { const x = Number(v); return v === undefined || v === null || v === '' || typeof v === 'object' || Number.isNaN(x) ? null : x; };
const capital = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : 'Unknown');
const routineOf = (a, phase, code) => { const s = a.scores?.[phase], l = Accounts.APPS.find(x => x[0] === code)[1]; return s?.[code] ?? s?.[l] ?? s?.[l.toLowerCase()] ?? null; };
const finalOf = (a, phase, code) => { const s = routineOf(a, phase, code); return num(s?.averageScore ?? s); };
const isInv = (comp) => comp.competitionSettings?.type === 'invitational';
const isBook = (comp) => comp.competitionSettings?.mode === 'scorebook'; // one final score per apparatus, no judges

// ---------- What goes in the file ----------
const keyOf = (comp, a) => `${a.agegroup} / ${a.gender}${isInv(comp) ? ` / ${capital(a.apparatus)}` : ''}`;
const membersOf = (comp, key) => (comp.allAthletes || []).filter(a => (key.startsWith('Best Player - ')
    ? isInv(comp) && Accounts.inBestPlayer(a, comp.competitionState) && key === `Best Player - ${a.gender}`
    : keyOf(comp, a) === key));

/** Every category with athletes: [{ key, title, scored }] */
export function pdfCategories(comp) {
    const keys = [...new Set((comp.allAthletes || []).map(a => keyOf(comp, a)))];
    if (isInv(comp)) Object.keys(comp.competitionState || {}).filter(k => k.startsWith('Best Player - ') && membersOf(comp, k).length).forEach(k => keys.push(k));
    return keys.sort((x, y) => x.localeCompare(y, undefined, { numeric: true })).map(key => {
        const phases = key.startsWith('Best Player - ') ? ['comp2'] : ['comp1', 'comp2', 'comp3'];
        return { key, title: Accounts.groupTitle(key), scored: membersOf(comp, key).some(a => phases.some(ph => Accounts.APPS.some(([c]) => finalOf(a, ph, c) > 0))) };
    });
}

const scoreTable = (title, rows, phase, final, unscored = [], one = null) => {
    // One apparatus: its column would only repeat the score.
    const apps = one ? [] : Accounts.APPS.filter(([c]) => rows.some(r => finalOf(r.a, phase, c) !== null));
    return {
        title, final, head: ['Rank', 'Athlete', 'Team', ...apps.map(x => x[1]), apps.length ? 'Total' : 'Score'],
        rows: [...rows.map(r => [r.rank, r.a.name, r.a.team, ...apps.map(([c]) => { const v = finalOf(r.a, phase, c); return v === null ? '–' : n3(v); }), n3(r.score)]),
            ...unscored.map(a => ['–', a.name, a.team, ...apps.map(() => '–'), '–'])]
    };
};

/** A scorebook category: the same lists as its results page. */
function scorebookTables(comp, key) {
    const g = Accounts.scorebookStandings(comp).find(x => x.key === key);
    if (!g) return [];
    const out = [], one = g.apps.length === 1, ranked = new Set(g.overall.map(r => r.a)), size = Accounts.teamCountOf(comp.competitionSettings);
    if (g.rankBy !== 'apparatus' || one) out.push(scoreTable('Individual results', g.overall, 'comp1', g.final, g.members.filter(a => !ranked.has(a)), one));
    if (g.rankBy !== 'overall' && !one) g.byApp.forEach(b => out.push(scoreTable(b.title, b.rows, 'comp1', g.final, [], b.code)));
    if (g.teams.length) out.push({ title: `Team championship (best ${size})`, final: g.final, head: ['Rank', 'Team', 'Scores counted', 'Total'], rows: g.teams.map(r => [r.rank, r.a.team, r.a.counted, n3(r.score)]) });
    return out;
}

/** The tables of one category. */
export function categoryTables(comp, key, withMarks = false) {
    if (isBook(comp)) return scorebookTables(comp, key);
    const s = comp.competitionSettings || {}, st = comp.competitionState?.[key] || {}, members = membersOf(comp, key), best = key.startsWith('Best Player - ');
    const events = Accounts.groupStandings(comp).filter(g => g.group === key), out = [];
    const done1 = !!comp.isArchived || (!!st.phase && st.phase !== 'comp1_scoring');
    // Once Comp 2 is declared, the admin's edited ranks belong to Comp 2, not to these scores.
    const comp1 = Accounts.rankRows(members, a => Accounts.phaseTotal(a, 'comp1', s), a => Accounts.phaseTieBreak(a, 'comp1', s), !isInv(comp) && s.runComp2 && st.comp2_declared ? null : st.manualRanks);
    if (!best) {
        const has = new Set(comp1.map(r => r.a));
        out.push(scoreTable(isInv(comp) || !s.runComp2 ? 'Individual results' : 'Competition 1 (team round)', comp1, 'comp1', done1, members.filter(a => !has.has(a)), isInv(comp)));
        const size = s.teamCount || 5, teams = Object.create(null);
        comp1.forEach(r => (teams[r.a.team] ||= []).push(r));
        const list = Object.entries(teams).map(([team, rs]) => { const top = [...rs].sort((x, y) => y.score - x.score).slice(0, size); return { team, count: top.length, sum: top.reduce((t, r) => t + r.score, 0), tie: top.reduce((t, r) => t + r.tie, 0) }; });
        if (list.length) out.push({ title: `Team championship (best ${size})`, final: done1, head: ['Rank', 'Team', 'Scores counted', 'Total'], rows: Accounts.rankRows(list, t => t.sum, t => t.tie).map(r => [r.rank, r.a.team, r.a.count, n3(r.score)]) });
    }
    const order = (e) => ['Best Player', 'All-Round', 'Pole Final', 'Rope Final', 'Hanging Final'].indexOf(e.event);
    events.filter(e => order(e) >= 0).sort((x, y) => order(x) - order(y)).forEach(e => {
        const app = /^(\w+) Final$/.exec(e.event)?.[1];
        out.push(scoreTable(app ? `${app} championship` : e.event === 'All-Round' ? 'All-round championship' : 'Best player championship', e.rows, app ? 'comp3' : 'comp2', e.final, [], app));
    });
    if (best && !out.length) out.push(scoreTable('Best player championship', [], 'comp2', false, members));
    if (withMarks) (best ? ['comp2'] : ['comp1', 'comp2', 'comp3']).forEach(phase => Accounts.APPS.forEach(([code, long]) => {
        const marked = members.map(a => ({ a, s: routineOf(a, phase, code) })).map(x => ({ ...x, m: Judging.seatMarks(x.s) })).filter(x => x.m);
        if (!marked.length) return;
        const seats = Math.max(...marked.map(x => x.m.length));
        out.push({
            title: `Judges' marks: ${long}${isInv(comp) ? '' : `, Competition ${phase.slice(-1)}`}`, marks: true,
            head: ['Athlete', 'Team', 'J1 Sup.', ...Array.from({ length: seats - 1 }, (_, i) => `J${i + 2}`), 'Time', 'Time pen.', 'Other pen.', 'Final'],
            rows: marked.map(({ a, s, m }) => [a.name, a.team, ...Array.from({ length: seats }, (_, i) => (i < m.length ? (m[i] / 100).toFixed(2) : '')), s.time ? `${s.time} s` : '–', (Number(s.timeDeduction) || 0).toFixed(2), (Number(s.deductions) || 0).toFixed(2), n3(s.averageScore)])
        });
    }));
    return out;
}

/** The overall championship: each club's best team in every age group, added up. */
export function overallTable(comp) {
    const s = comp.competitionSettings || {}, clubs = Object.create(null);
    if (!s.overallChampionship) return null;
    if (isBook(comp)) {
        const o = Accounts.scorebookOverall(comp);
        return o.rows.length ? { title: 'Overall championship', final: o.final, head: ['Rank', 'Club', 'Groups counted', 'Total'], rows: o.rows.map(r => [r.rank, r.a.club, r.a.groups, n3(r.score)]) } : null;
    }
    (comp.allAthletes || []).map(a => ({ a, total: Accounts.phaseTotal(a, 'comp1', s) })).filter(x => x.total > 0).forEach(({ a, total }) => {
        const m = /^(.*?)(?:\s+([A-Z]))?$/.exec(a.team || ''), club = (m?.[1] || a.team || '').trim();
        (((clubs[club] ||= Object.create(null))[a.agegroup] ||= {})[m?.[2] || 'A'] ||= []).push(total);
    });
    const list = Object.entries(clubs).map(([club, ages]) => ({ club, total: Object.values(ages).reduce((t, kids) => t + Math.max(...Object.values(kids).map(l => l.sort((x, y) => y - x).slice(0, s.teamCount || 5).reduce((p, v) => p + v, 0))), 0) }));
    return list.length ? { title: 'Overall championship', head: ['Rank', 'Club', 'Total'], rows: Accounts.rankRows(list, c => c.total).map(r => [r.rank, r.a.club, n3(r.score)]) } : null;
}

// ---------- Drawing ----------
let lib = null;
const script = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error(`${src} did not load`)); }; document.head.append(s); });
const loadPdf = () => (lib ||= script('./vendor/jspdf.umd.min.js?v=4.2.1').then(() => script('./vendor/jspdf.plugin.autotable.min.js?v=5.0.9')).then(() => window.jspdf.jsPDF).catch(e => { lib = null; throw e; }));

const MM = 25.4 / 72, BLUE = [0, 113, 227], INK = [29, 29, 31], GREY = [110, 110, 115];
// The PDF's own font has Latin letters only. Anything else (Marathi, Hindi) is drawn by the browser and placed as a sharp picture.
export const plain = (t) => /^[\x20-\x7e\xa0-\xff–—‘’“”•…]*$/.test(t);
const pictures = new Map();
function picture(text, bold, color) {
    const id = `${bold}|${color}|${text}`;
    if (!pictures.has(id)) {
        const font = `${bold ? 700 : 400} 64px -apple-system, "Noto Sans Devanagari", "Kohinoor Devanagari", "Nirmala UI", Mangal, Arial, sans-serif`, c = document.createElement('canvas');
        let g = c.getContext('2d'); g.font = font;
        c.width = Math.ceil(g.measureText(text).width) + 8; c.height = 100;
        g = c.getContext('2d'); g.font = font; g.fillStyle = `rgb(${color})`; g.textBaseline = 'alphabetic'; g.fillText(text, 4, 70);
        pictures.set(id, { data: c.toDataURL('image/png'), w: c.width / 64, h: 100 / 64, id: `t${pictures.size}` });
    }
    return pictures.get(id);
}
/** Writes text with its baseline at y and returns the height used. */
function write(pdf, text, x, y, { size = 10, bold = false, color = INK, width = 180, align = 'left' } = {}) {
    const em = size * MM;
    pdf.setFont('helvetica', bold ? 'bold' : 'normal'); pdf.setFontSize(size); pdf.setTextColor(...color);
    if (plain(text)) { const lines = pdf.splitTextToSize(text, width); pdf.text(lines, x, y, { align }); return lines.length * em * 1.15; }
    const p = picture(text, bold, color), k = Math.min(1, width / (p.w * em)), w = p.w * em * k;
    pdf.addImage(p.data, 'PNG', align === 'right' ? x - w : x, y - (70 / 64) * em * k, w, p.h * em * k, p.id, 'FAST');
    return em * 1.15;
}

const dateOf = (s) => { const d = new Date(s); return s && !Number.isNaN(+d) ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : ''; };
/** Builds the file. `keys` are the categories to include, in order. */
export async function buildPdf(comp, keys, { marks = false } = {}) {
    const JsPDF = await loadPdf(), pdf = new JsPDF({ unit: 'mm', format: 'a4', compress: true }), W = 210, M = 14, titles = new Map(pdfCategories(comp).map(c => [c.key, c.title]));
    const from = dateOf(comp.startDate || comp.date), to = dateOf(comp.endDate);
    const sub = [to && to !== from ? `${from} – ${to}` : from, [comp.district, comp.state].filter(Boolean).join(', '), comp.organizerName && `Organiser: ${comp.organizerName}`].filter(Boolean).join('   •   ');
    const sections = keys.map(key => categoryTables(comp, key, marks)), hasMarks = sections.flat().some(t => t.marks);
    let y = 0;
    const starts = new Map(); // page number: the category that begins there
    const page = (title, first) => {
        if (!first) pdf.addPage();
        starts.set(pdf.getNumberOfPages(), title);
        pdf.setFillColor(...BLUE); pdf.rect(0, 0, W, 3, 'F');
        write(pdf, 'OneMallakhamb', W - M, 12, { size: 9, bold: true, color: GREY, align: 'right', width: 40 });
        y = 14; y += write(pdf, comp.name || 'Competition', M, y, { size: 16, bold: true, width: 140 });
        if (sub) y += write(pdf, sub, M, y - 1, { size: 9, color: GREY, width: 182 });
        y += 3; pdf.setDrawColor(210, 210, 215); pdf.setLineWidth(.3); pdf.line(M, y - 2, W - M, y - 2);
        y += 6; y += write(pdf, title, M, y, { size: 14, bold: true, color: BLUE, width: 182 });
    };
    const table = (t) => {
        if (y > 250) { pdf.addPage(); y = 18; }
        y += 3; write(pdf, t.title, M, y, { size: 11, bold: true, width: 130 });
        if (t.final !== undefined) write(pdf, t.final ? 'Final result' : 'Provisional', W - M, y, { size: 9, bold: true, color: t.final ? [20, 120, 60] : [170, 95, 0], align: 'right', width: 40 });
        const ranked = t.head[0] === 'Rank', words = ['Athlete', 'Team', 'Club'], size = t.marks ? 8 : 9.5;
        pdf.autoTable({
            startY: y + 2.5, margin: { left: M, right: M, top: 16, bottom: 18 }, theme: 'grid', rowPageBreak: 'avoid',
            head: [t.head], body: t.rows.length ? t.rows.map(r => r.map(String)) : [[{ content: 'No scores yet', colSpan: t.head.length, styles: { textColor: GREY } }]],
            styles: { font: 'helvetica', fontSize: size, cellPadding: { vertical: 1.7, horizontal: 2 }, textColor: INK, lineColor: [225, 225, 230], lineWidth: .2, valign: 'middle', overflow: 'linebreak' },
            headStyles: { fillColor: [240, 243, 248], textColor: [70, 70, 75], fontStyle: 'bold', fontSize: size - 1 },
            columnStyles: Object.fromEntries(t.head.map((h, i) => [i, h === 'Rank' ? { halign: 'center', cellWidth: 14, fontStyle: 'bold' } : words.includes(h) ? (h === 'Team' && t.head[1] === 'Athlete' ? {} : { fontStyle: 'bold' }) : { halign: 'right', cellWidth: t.marks ? 'wrap' : h === 'Scores counted' ? 32 : 21, ...(i === t.head.length - 1 && { fontStyle: 'bold' }) }])),
            didParseCell: ({ cell, column, section, row }) => {
                if (section === 'head') { if (!words.includes(t.head[column.index])) cell.styles.halign = t.head[column.index] === 'Rank' ? 'center' : 'right'; return; }
                const place = ranked && Number(row.raw[0]);
                if (place >= 1 && place <= 3) cell.styles.fillColor = [[255, 246, 214], [241, 242, 245], [253, 236, 222]][place - 1];
                const text = cell.text.join(' ');
                if (words.includes(t.head[column.index]) && !plain(text)) { cell.om = text; cell.text = ['']; cell.styles.minCellWidth = Math.min(55, picture(text, cell.styles.fontStyle === 'bold', INK).w * size * MM + 5); }
            },
            didDrawCell: ({ cell, section }) => { if (section === 'body' && cell.om) write(pdf, cell.om, cell.x + 2, cell.y + cell.height / 2 + size * MM * .36, { size, bold: cell.styles.fontStyle === 'bold', width: cell.width - 4 }); }
        });
        y = pdf.lastAutoTable.finalY + 8;
    };
    const overall = keys.length > 1 ? overallTable(comp) : null;
    if (overall) { page('Overall', true); table(overall); }
    keys.forEach((key, i) => { page(titles.get(key) || key, !i && !overall); sections[i].forEach(table); });
    const pages = pdf.getNumberOfPages(), made = `Made on ${new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
    for (let i = 1, on = ''; i <= pages; i++) {
        pdf.setPage(i);
        if (starts.has(i)) on = starts.get(i);
        else { write(pdf, comp.name || 'Competition', M, 11, { size: 9, color: GREY, width: 100 }); write(pdf, `${on} (continued)`, W - M, 11, { size: 9, bold: true, color: BLUE, align: 'right', width: 75 }); }
        write(pdf, `${made}${hasMarks ? "   •   Organiser's copy with judges' marks. Do not share." : ''}`, M, 289, { size: 8, color: GREY, width: 150 });
        write(pdf, `Page ${i} of ${pages}`, W - M, 289, { size: 8, color: GREY, align: 'right', width: 30 });
    }
    pdf.setProperties({ title: `${comp.name || 'Competition'} results`, creator: 'OneMallakhamb' });
    pictures.clear();
    return pdf;
}
const fileName = (...parts) => `${parts.filter(Boolean).join(' - ').replace(/\s*\/\s*/g, ' ').replace(/[\\:*?"<>|\x00-\x1f]/g, '').replace(/\s+/g, ' ').trim()}.pdf`;

// ---------- The window ----------
/** `getComp` returns the competition as it is now; `marksReady` says whether the judges' marks have loaded. */
export function openResultsPdf(getComp, marksReady) {
    const comp = getComp(), cats = pdfCategories(comp);
    if (!cats.length) { window.omToast?.('No athletes yet, so there are no results to download.', 'error'); return; }
    let box = document.getElementById('results-pdf');
    if (!box) { box = document.createElement('dialog'); box.id = 'results-pdf'; box.className = 'om-dialog'; box.setAttribute('aria-labelledby', 'results-pdf-title'); document.body.append(box); }
    const ready = cats.filter(c => c.scored);
    box.innerHTML = `<h3 id="results-pdf-title">Download results</h3>
        <button type="button" class="om-btn om-btn--primary om-btn--block" data-pdf="all" ${ready.length ? '' : 'disabled'}>All categories in one PDF</button>
        <label class="rp-marks" ${isBook(comp) ? 'style="display:none"' : ''}><input type="checkbox" id="results-pdf-marks"> <span>Add the judges' marks (for the organiser only)</span></label>
        <p class="om-fine">Or download one category:</p>
        <ul class="rp-list">${cats.map((c, i) => `<li><span>${esc(c.title)}</span>${c.scored ? `<button type="button" class="om-btn om-btn--ghost om-btn--sm" data-pdf="${i}" aria-label="Download ${esc(c.title)}">PDF</button>` : '<span class="om-meta">No scores yet</span>'}</li>`).join('')}</ul>
        <p class="om-fine" role="status" id="results-pdf-msg"></p>
        <div class="om-actions"><button type="button" class="om-btn om-btn--ghost" data-pdf="close">Close</button></div>`;
    box.onclick = async (e) => {
        const b = e.target.closest('[data-pdf]');
        if (!b) return;
        if (b.dataset.pdf === 'close') return box.close();
        const marks = box.querySelector('#results-pdf-marks').checked, msg = box.querySelector('#results-pdf-msg'), one = cats[b.dataset.pdf], label = b.textContent;
        if (marks && !marksReady()) return;
        const all = [...box.querySelectorAll('button[data-pdf]:not([data-pdf=close]):not([disabled])')];
        all.forEach(x => { x.disabled = true; }); b.textContent = one ? '…' : 'Making the PDF…'; msg.textContent = '';
        try {
            const now = getComp(), pdf = await buildPdf(now, one ? [one.key] : ready.map(c => c.key), { marks });
            pdf.save(fileName(now.name, one ? one.title : 'All results', marks && "judges' marks"));
            msg.textContent = 'Done. The PDF is in your downloads.';
        } catch (err) { console.error('Results PDF', err); msg.textContent = 'The PDF was not made. Check your connection and try again.'; }
        all.forEach(x => { x.disabled = false; }); b.textContent = label;
    };
    box.showModal();
}
