// site.js — shared by every page: mobile menu, theme, messages, keyboard and screen-reader support.
(() => {
    const d = document;
    const isApp = !!d.getElementById('lobby-page');

    // --- Copyright year ---
    d.querySelectorAll('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });

    // --- Theme button (the main app has its own handler) ---
    if (!isApp) d.getElementById('theme-toggle-btn')?.addEventListener('click', () => {
        const dark = d.documentElement.classList.toggle('dark');
        try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch (e) { /* storage blocked */ }
    });

    // --- Mobile menu ---
    const menuBtn = d.getElementById('om-menu-btn'), menu = d.getElementById('om-menu');
    const setMenu = (open) => {
        if (!menuBtn || !menu) return;
        menu.hidden = !open;
        menuBtn.setAttribute('aria-expanded', String(open));
        menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
        // Account buttons in the menu stand in for the header ones, and show only when those are in use.
        if (open) menu.querySelectorAll('[data-proxy]').forEach(b => {
            const real = d.getElementById(b.dataset.proxy);
            b.hidden = !real || real.classList.contains('hidden');
        });
    };
    menuBtn?.addEventListener('click', () => setMenu(menu.hidden));
    menu?.addEventListener('click', (e) => {
        const proxy = e.target.closest('[data-proxy]');
        if (proxy) d.getElementById(proxy.dataset.proxy)?.click();
        if (e.target.closest('a, button')) setMenu(false);
    });
    d.addEventListener('click', (e) => { if (menu && !menu.hidden && !e.target.closest('.om-header')) setMenu(false); });

    // --- Messages: replaces blocking alert() boxes with ones screen readers announce ---
    const PROBLEM = /error|fail|could ?n.t|could not|cannot|can.t|isn.t|hasn.t|invalid|incorrect|wrong|please|must|already|private|no longer|unauthori|denied|currently off|missing|select|enter/i;
    let stack;
    const toast = (message, type) => {
        if (!stack) { stack = d.createElement('div'); stack.className = 'om-toasts'; d.body.appendChild(stack); }
        const kind = type || (PROBLEM.test(message) ? 'error' : 'ok');
        const el = d.createElement('div');
        el.className = `om-toast om-toast--${kind}`;
        el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
        const text = d.createElement('span'); text.textContent = message;
        const x = d.createElement('button'); x.type = 'button'; x.textContent = 'Dismiss';
        x.addEventListener('click', () => el.remove());
        el.append(text, x);
        stack.appendChild(el);
        setTimeout(() => el.remove(), kind === 'error' ? 10000 : 5000);
    };
    window.omToast = toast;
    window.alert = (m) => toast(String(m));
    if (isApp) {
        window.addEventListener('offline', () => toast('You are offline. Keep this page open: changes are sent when the connection returns.', 'error'));
        window.addEventListener('online', () => toast('Back online.', 'ok'));
    }

    if (!isApp) {
        d.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu && !menu.hidden) { setMenu(false); menuBtn.focus(); } });
        return;
    }

    // ---------------------------------------------------------------------
    // Everything below is for the app page only.
    // ---------------------------------------------------------------------
    const MODALS = '.modal-overlay, #lobby-dashboard-modal';
    const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';
    const visible = (el) => !!(el.offsetWidth || el.offsetHeight);
    const isOpen = (m) => m.id === 'lobby-dashboard-modal' ? !m.classList.contains('hidden') : m.classList.contains('active');
    const openModals = []; // newest last
    const closeModal = (m) => [...m.querySelectorAll('button')].find(b =>
        /cancel|close/i.test(b.id) || /^(cancel|close)$/i.test(b.textContent.trim()) || (b.textContent.trim() === '×' && b.getAttribute('aria-label') === 'Close') || /remove\('active'\)/.test(b.getAttribute('onclick') || ''))?.click();

    const watchModal = (m) => {
        if (m.dataset.omWatched) return;
        m.dataset.omWatched = '1';
        m.setAttribute('role', 'dialog');
        m.setAttribute('aria-modal', 'true');
        const h = m.querySelector('h2, h3');
        if (h) { h.id = h.id || `${m.id || 'om-modal'}-heading`; m.setAttribute('aria-labelledby', h.id); }
        const sync = () => {
            const at = openModals.findIndex(o => o.m === m);
            if (isOpen(m) && at < 0) {
                openModals.push({ m, back: d.activeElement });
                setTimeout(() => {
                    if (!isOpen(m) || m.contains(d.activeElement)) return;
                    [...m.querySelectorAll(FOCUSABLE)].find(visible)?.focus();
                }, 60);
            } else if (!isOpen(m) && at >= 0) {
                const { back } = openModals.splice(at, 1)[0];
                if (back?.isConnected && visible(back)) back.focus();
            }
        };
        new MutationObserver(sync).observe(m, { attributes: true, attributeFilter: ['class'] });
        sync();
    };

    d.addEventListener('keydown', (e) => {
        const top = openModals[openModals.length - 1]?.m;
        if (e.key === 'Escape') {
            if (top) closeModal(top);
            else if (menu && !menu.hidden) { setMenu(false); menuBtn.focus(); }
        } else if (e.key === 'Tab' && top) {
            const items = [...top.querySelectorAll(FOCUSABLE)].filter(visible);
            if (!items.length) return;
            const first = items[0], last = items[items.length - 1];
            if (e.shiftKey && d.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && d.activeElement === last) { e.preventDefault(); first.focus(); }
        } else if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset?.omPress) {
            e.preventDefault(); e.target.click();
        }
    });

    // Markup generated while the app runs: name unnamed controls and make clickable rows reachable by keyboard.
    const tidy = () => {
        d.querySelectorAll(MODALS).forEach(watchModal);
        d.querySelectorAll('input:not([type="hidden"]), select, textarea').forEach(el => {
            if (el.labels?.length || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')) return;
            const name = el.placeholder || el.title
                || (el.matches('.reg-ath-select') ? 'Choose an athlete from your roster' : '')
                || (el.matches('.manual-rank-input') ? `Rank for ${el.closest('tr')?.cells[0]?.textContent.trim()}` : '')
                || (el.tagName === 'SELECT' ? el.options[0]?.textContent.trim() : '');
            if (name) el.setAttribute('aria-label', name.replace(/\s*\*$/, ''));
        });
        d.querySelectorAll('button:not([aria-label])').forEach(b => {
            const t = b.textContent.trim();
            if (t === '×') b.setAttribute('aria-label', /close|cancel/i.test(b.id) ? 'Close' : 'Remove');
            else if (!t && b.title) b.setAttribute('aria-label', b.title);
        });
        d.querySelectorAll('[onclick]:not(button):not(a):not(input):not(select):not(summary):not([data-om-press])').forEach(el => {
            if (el.querySelector('button, a, input, select')) return; // already has its own control inside
            el.dataset.omPress = '1'; el.tabIndex = 0;
            if (!el.matches('tr')) el.setAttribute('role', 'button');
        });
        tables();
    };
    const tables = () => {
        // Ranked tables (results, standings): on phones each row stacks instead of scrolling sideways
        // (CSS in style.css, .om-stack). Middle cells get their column name as a label.
        d.querySelectorAll('table:not(.om-stack)').forEach(t => {
            const heads = [...(t.tHead?.rows[0]?.cells || [])].map(c => c.textContent.trim());
            if (heads.length < 3 || !/^(rank|#|pos|place)/i.test(heads[0]) || heads.slice(1, -1).some(h => !h)
                || t.querySelector('input, select, textarea')) return;
            t.classList.add('om-stack');
        });
        // Other wide tables (scoring, admin lists): each row becomes a card with labelled cells (.om-cards).
        d.querySelectorAll('table:not(.om-stack):not(.om-cards):not(.jd-marks):not(.om-pairs)').forEach(t => {
            if ((t.tHead?.rows[0]?.cells.length || 0) >= (t.matches('.om-table') ? 5 : 3)) t.classList.add('om-cards');
        });
        d.querySelectorAll('table.om-cards').forEach(t => t.classList.toggle('om-cards--scores', !!t.querySelector('.om-team-row')));
        d.querySelectorAll('table.om-cards tbody tr:not([data-om-l])').forEach(r => {
            r.dataset.omL = '1';
            const heads = [...(r.closest('table').tHead?.rows[0]?.cells || [])].map(c => c.textContent.trim());
            [...r.cells].forEach((c, i) => { if (i && c.colSpan === 1 && heads[i] && !/^actions?$/i.test(heads[i])) c.dataset.label = heads[i]; });
        });
        d.querySelectorAll('table.om-stack tbody tr:not([data-om-l])').forEach(r => {
            r.dataset.omL = '1';
            const heads = [...(r.closest('table').tHead?.rows[0]?.cells || [])].map(c => c.textContent.trim());
            [...r.cells].forEach((c, i) => { if (i > 2 && i < r.cells.length - 1 && heads[i]) c.dataset.label = heads[i]; });
        });
    };
    let queued = false;
    const holdsTable = (n) => n.nodeType === 1 && (n.matches('table, tbody, tr') || !!n.querySelector('table'));
    new MutationObserver((changes) => {
        // Before the page is painted, so a redrawn table never shows in its wide form on a phone.
        if (changes.some(c => [...c.addedNodes].some(holdsTable))) tables();
        if (queued) return;
        queued = true;
        setTimeout(() => { queued = false; tidy(); }, 200);
    }).observe(d.body, { childList: true, subtree: true });
    tidy();

    // Lobby filter buttons: say which one is on.
    const tabs = d.querySelectorAll('[data-lobby-tab]');
    const syncTabs = () => tabs.forEach(t => t.setAttribute('aria-pressed', String(t.classList.contains('is-active'))));
    tabs.forEach(t => new MutationObserver(syncTabs).observe(t, { attributes: true, attributeFilter: ['class'] }));
    syncTabs();
})();
