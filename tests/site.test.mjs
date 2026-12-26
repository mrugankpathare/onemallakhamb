// Checks on the files as they are served.  Run from tests/:  npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const here = import.meta.dirname, root = path.resolve(here, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const pages = fs.readdirSync(root).filter(f => f.endsWith('.html'));

test('vendor/tailwind.css holds every class in use (if not: npm run build:css)', () => {
    const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'om-css-')), 'tw.css');
    execFileSync(path.join(here, 'node_modules/.bin/tailwindcss'), ['-c', 'tailwind.config.cjs', '-i', 'tailwind.in.css', '-o', out, '--minify'], { cwd: here, stdio: 'ignore' });
    assert.ok(read('vendor/tailwind.css') === fs.readFileSync(out, 'utf8'), 'out of date: npm run build:css');
});
test('no page runs a script from another site, except Firebase', () => {
    for (const p of pages) for (const [, src] of read(p).matchAll(/<script[^>]+src="([^"]+)"/g)) assert.ok(!/^(https?:)?\/\//.test(src) || src.startsWith('https://www.gstatic.com/firebasejs/'), `${p}: ${src}`);
});
test('every page asks for the same version of every file', () => {
    const all = new Set(pages.flatMap(p => [...read(p).matchAll(/(?:style\.css|site\.js|tailwind\.css|\/[\w-]+\.js)\?v=(\w+)/g)].map(m => m[1])));
    assert.equal(all.size, 1, [...all].join(', '));
});
