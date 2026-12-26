// championships.js — the organiser's own championships: a name, and the age groups that count for it.
//   competitionSettings.championships: [{ name, all: true } | { name, groups: ['U-14 / Boys', …] }]
// The same editor is used when a competition or a scorebook is created and when it is changed later.
// The places come from Accounts.championshipStandings().
import { ageLabel, groupKeyOf, groupTitle } from "./accounts.js";
import { safeText } from "./names.js";

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MAX = 20;
export const groupName = (key) => groupTitle(key).replace(' / ', ' ');

/** The choice for one age group. `id` stays the same while its age is still being typed. */
export const choice = (g, id = groupKeyOf(g)) => ({ id: String(id), key: groupKeyOf(g), age: groupTitle(ageLabel(g)), gender: g.gender });
const ids = new WeakMap(); let last = 0;
export const rowId = (el) => { if (!ids.has(el)) ids.set(el, `r${++last}`); return ids.get(el); };

// Drawn only when it changed: leaving a field redraws the choices, and a button replaced under the finger loses its click.
const drawn = new WeakMap();
const draw = (el, html) => { if (drawn.get(el) !== html) { drawn.set(el, html); el.innerHTML = html; } };

/**
 * @param host    where the editor goes
 * @param groups  () => choices, the age groups as they are now
 * @param list    the saved championships, or a draft
 * @param watch   an element with the age groups being typed: the choices follow it
 * @param note    a line under the introduction
 */
export function championshipEditor(host, { groups, list = [], watch = null, note = '', onChange = () => { }, draft = false }) {
    let items = list.map(c => ({ name: c.name, all: !!c.all, picked: new Set(c.picked || c.groups || []) })), dirty = draft;
    const changed = () => { dirty = true; onChange(); };
    const boxes = (c, i) => {
        const now = groups();
        return `<label class="champ__all"><input type="checkbox" data-champ-all="${i}" ${c.all ? 'checked' : ''}> All age groups</label>
            ${c.all ? '' : now.map(g => `<label><input type="checkbox" data-champ-group="${i}" value="${esc(g.id)}" ${c.picked.has(g.id) ? 'checked' : ''}> ${esc(`${g.age} ${g.gender}`)}</label>`).join('') || '<span class="om-meta">Add age groups first.</span>'}`;
    };
    function quick() {
        const now = groups(), genders = [...new Set(now.map(g => g.gender))], ages = [...new Set(now.map(g => g.age))].filter(a => new Set(now.filter(g => g.age === a).map(g => g.gender)).size > 1);
        draw(host.querySelector('.champ-quick'), `<button type="button" class="om-btn om-btn--ghost om-btn--sm" data-champ-add="one">+ Add a championship</button>
            ${genders.length > 1 ? `<button type="button" class="om-btn om-btn--ghost om-btn--sm" data-champ-add="gender">+ ${genders.map(esc).join(' and ')} separately</button>` : ''}
            ${ages.length ? '<button type="button" class="om-btn om-btn--ghost om-btn--sm" data-champ-add="age">+ One for each age group</button>' : ''}`);
    }
    function paint() {
        host.innerHTML = `<p class="om-meta">Each championship adds up every club's best team in the age groups you tick. For example: all boys, all girls, or the boys and girls of one age group. In an invitational, a player's scores on pole, rope and hanging are added together and take one place in the team.</p>
            ${note ? `<p class="om-meta">${esc(note)}</p>` : ''}
            <div class="champ-list">${items.map((c, i) => `<div class="champ" role="group" aria-label="Championship ${i + 1}">
                <div class="champ__head"><label class="om-label">Championship name<input type="text" class="om-input" name="champ-${i}" data-champ-name="${i}" maxlength="80" value="${esc(c.name)}" placeholder="e.g. Overall championship, Boys"></label>
                    <button type="button" class="om-link" data-champ-remove="${i}" aria-label="Remove ${esc(c.name || `championship ${i + 1}`)}">Remove</button></div>
                <div class="champ__groups" role="group" aria-label="Age groups that count" data-champ-boxes="${i}"></div></div>`).join('')}</div>
            <div class="champ-quick"></div>`;
        refresh();
    }
    /** The age groups changed: names being typed stay as they are. */
    function refresh() { items.forEach((c, i) => { draw(host.querySelector(`[data-champ-boxes="${i}"]`), boxes(c, i)); }); quick(); }
    const add = (name, picked) => { if (items.length < MAX && !items.some(c => c.name === name && name)) items.push({ name, all: false, picked: new Set(picked.map(g => g.id)) }); };

    host.oninput = (e) => { const i = e.target.dataset.champName; if (i !== undefined) { items[i].name = e.target.value; changed(); } };
    host.onchange = (e) => {
        const { champAll, champGroup } = e.target.dataset, t = e.target;
        if (champAll !== undefined) { items[champAll].all = t.checked; refresh(); host.querySelector(`[data-champ-all="${champAll}"]`).focus(); changed(); }
        if (champGroup !== undefined) { items[champGroup].picked[t.checked ? 'add' : 'delete'](t.value); drawn.set(t.closest('[data-champ-boxes]'), boxes(items[champGroup], champGroup)); changed(); }
    };
    host.onclick = (e) => {
        const b = e.target.closest('[data-champ-add], [data-champ-remove]');
        if (!b) return;
        const now = groups(), kind = b.dataset.champAdd;
        if (b.dataset.champRemove !== undefined) items.splice(Number(b.dataset.champRemove), 1);
        else if (items.length >= MAX) return;
        else if (kind === 'gender') [...new Set(now.map(g => g.gender))].forEach(x => add(`Overall championship, ${x}`, now.filter(g => g.gender === x)));
        else if (kind === 'age') [...new Set(now.map(g => g.age))].forEach(x => { const same = now.filter(g => g.age === x); if (new Set(same.map(g => g.gender)).size > 1) add(`Overall championship, ${x}`, same); });
        else items.push({ name: items.length ? '' : 'Overall championship', all: false, picked: new Set() });
        paint(); changed();
        (kind === 'one' ? [...host.querySelectorAll('[data-champ-name]')].at(-1) : host.querySelector('[data-champ-add]')).focus();
    };
    if (watch) {
        ['input', 'change'].forEach(t => watch.addEventListener(t, refresh));
        new MutationObserver(refresh).observe(watch, { childList: true });
    }
    paint();
    return {
        refresh,
        get count() { return items.length; },
        get dirty() { return dirty; },
        draft: () => items.map(c => ({ ...c, picked: [...c.picked] })),
        reset(next = []) { items = next.map(c => ({ name: c.name, all: !!c.all, picked: new Set(c.groups || []) })); dirty = false; paint(); onChange(); },
        /** What is saved. Throws a plain message when something is missing. */
        read() {
            const now = groups(), names = new Set();
            return items.map((c, i) => {
                const name = safeText(c.name).replace(/\s+/g, ' ').trim(), keys = [...new Set(now.filter(g => c.picked.has(g.id)).map(g => g.key))];
                if (!name) throw new Error(`Give championship ${i + 1} a name, or remove it.`);
                if (names.has(name.toLowerCase())) throw new Error(`Two championships are called "${name}". Give them different names.`);
                names.add(name.toLowerCase());
                if (!c.all && !keys.length) throw new Error(`Tick the age groups that count for "${name}".`);
                return c.all ? { name, all: true } : { name, groups: keys };
            });
        }
    };
}
