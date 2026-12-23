// Runs inside the page (see part 4 of judging-browser.mjs). Lists what looks wrong at this width:
// sideways scrolling, things cut off by the screen edge, buttons on two lines, text over text.
window.__phoneAudit = (scope) => {
    const W = innerWidth, out = [], root = scope ? document.querySelector(scope) : document.body;
    const name = (e) => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}.${String(e.className.baseVal ?? e.className).split(/\s+/).slice(0, 3).join('.')} "${(e.innerText || e.value || '').trim().replace(/\s+/g, ' ').slice(0, 40)}"`;
    const chain = (e) => { const a = []; for (let p = e; p && p !== document.documentElement; p = p.parentElement) a.push(p); return a; };
    // What can really be seen of a rectangle, after every clipping parent has had its say.
    const seen = (e, r) => {
        let b = { l: r.left, t: r.top, r: r.right, b: r.bottom };
        for (const p of chain(e)) {
            const s = getComputedStyle(p); if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) < .1) return null;
            if (p !== document.body && /hidden|clip|auto|scroll/.test(s.overflowX + s.overflowY)) { const q = p.getBoundingClientRect(); b = { l: Math.max(b.l, q.left), t: Math.max(b.t, q.top), r: Math.min(b.r, q.right), b: Math.min(b.b, q.bottom) }; }
        }
        return b.r - b.l > 1 && b.b - b.t > 1 ? b : null;
    };
    if (document.documentElement.scrollWidth > W || document.body.scrollWidth > W) out.push(`PAGE ${Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)} wide`);
    const all = [...root.querySelectorAll('*')].filter(e => (e.offsetParent !== null || getComputedStyle(e).position === 'fixed') && e.checkVisibility());
    const skip = (e) => e.closest('.ticker-wrapper, .om-hero__pole, svg svg, option, .om-toasts, [aria-hidden="true"]');
    let cut = [];
    for (const e of all) {
        if (skip(e)) continue;
        const s = getComputedStyle(e);
        if (/auto|scroll/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1 && e.tagName !== 'TEXTAREA' && e.tagName !== 'SELECT') out.push(`SCROLLS ${e.scrollWidth}>${e.clientWidth} ${name(e)}`);
        const b = seen(e, e.getBoundingClientRect());
        if (b && (b.r > W + 1 || b.l < -1) && !cut.some(c => c.contains(e))) { cut.push(e); out.push(`CUT OFF ${Math.round(b.l)}..${Math.round(b.r)} ${name(e)}`); }
        if (b && e.matches('button, a.om-btn, .om-btn, [role="button"], .om-tag, .jd-chip')) {
            const t = (e.innerText || '').trim(), tops = [], w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), own = [...e.children].filter(c => /block|flex|grid/.test(getComputedStyle(c).display) && c.tagName !== 'svg');
            while (w.nextNode()) { if (!w.currentNode.data.trim()) continue; const r = document.createRange(); r.selectNodeContents(w.currentNode); for (const q of r.getClientRects()) if (q.width > 1 && !tops.some(y => Math.abs(y - q.top) < q.height * .6)) tops.push(q.top); }
            if (tops.length > 1 && !own.length && t.length < 32) out.push(`TWO LINES ${name(e)} ${Math.round(b.r - b.l)}px`);
            if (e.scrollWidth > e.clientWidth + 2 && s.textOverflow !== 'ellipsis' && !own.length) out.push(`TEXT OUTSIDE BUTTON ${name(e)}`);
        }
    }
    const leaves = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
        const n = w.currentNode, e = n.parentElement; if (!n.data.trim() || skip(e) || !e.checkVisibility() || /^(SCRIPT|STYLE|OPTION|SELECT)$/.test(e.tagName)) continue;
        if (chain(e).some(p => p !== root && /fixed|sticky/.test(getComputedStyle(p).position))) continue;
        const r = document.createRange(); r.selectNodeContents(n);
        for (const q of r.getClientRects()) { const b = seen(e, q); if (b) leaves.push({ e, b: { ...b, t: b.t + (b.b - b.t) * .18, b: b.b - (b.b - b.t) * .18 } }); }
    }
    for (const e of all) if (e.matches('button, input, select, a.om-btn')) { const b = seen(e, e.getBoundingClientRect()); if (b && !skip(e) && !chain(e).some(p => p !== root && /fixed|sticky/.test(getComputedStyle(p).position))) leaves.push({ e, b, box: true }); }
    const hit = new Set();
    leaves.sort((x, y) => x.b.t - y.b.t);
    leaves.forEach((x, i) => { for (let j = i + 1; j < leaves.length && leaves[j].b.t < x.b.b - 2; j++) { const y = leaves[j]; if (x.e === y.e || x.e.contains(y.e) || y.e.contains(x.e)) continue; if (Math.min(x.b.r, y.b.r) - Math.max(x.b.l, y.b.l) > 3 && Math.min(x.b.b, y.b.b) - y.b.t > 3) { const k = `OVERLAP ${name(x.e)} / ${name(y.e)}`; if (!hit.has(k)) { hit.add(k); out.push(k); } } } });
    return [...new Set(out)];
};
