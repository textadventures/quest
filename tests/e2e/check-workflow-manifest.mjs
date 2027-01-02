// Manifest check: makes sure every e2e spec actually runs in the nightly e2e workflow.
// Playwright Test only runs a spec that sits in one of playwright.config.mjs's project
// directories, and CI only runs a project that .github/workflows/e2e.yml has a
// `npx playwright test --project=<name>` step for. A spec anywhere else, or a project
// with no step, would pass every check by never running at all. So this fails if:
// - a *.spec.mjs file isn't in a project's testDir;
// - a project in the config has no `--project=<name>` step in e2e.yml (or a step names
//   a project the config doesn't have), unless another project depends on it;
// - a standalone verify-*.mjs script is left in tests/e2e (the old format, which
//   nothing runs any more);
// - a script under tests/e2e passes waitForFunction's options as its second argument.
//   Playwright's signature is waitForFunction(pageFunction, arg, options), so
//   waitForFunction(fn, { timeout: N }) hands that object to fn as its argument and no
//   timeout applies: a stuck wait hangs until the whole test times out instead of
//   failing fast. The options go third: waitForFunction(fn, null, { timeout: N });
// - a script passes waitForFunction an async function. Playwright doesn't await the
//   predicate, and a Promise is truthy, so the wait ends at the first poll with
//   whatever the Promise resolves to. Poll an async check from the test instead;
// - a script imports Playwright's `_electron` itself instead of `electron` from
//   lib/electron.mjs, which starts the app in the background so a local run doesn't
//   keep taking focus. Any import, require() or `x._electron` of it counts, in .mjs,
//   .js or .cjs files.
// Runs on every PR as the required check_e2e_manifest job, with no npm install, so it
// reads the config as text rather than importing it.
//
// Run: node tests/e2e/check-workflow-manifest.mjs  (node builtins only, no deps)
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const here = import.meta.dirname;
const workflow = readFileSync(join(here, '..', '..', '.github', 'workflows', 'e2e.yml'), 'utf8');
const config = readFileSync(join(here, 'playwright.config.mjs'), 'utf8');

const projects = [...config.matchAll(/name:\s*'([^']+)',\s*testDir:\s*'\.\/([^']+)'/g)]
    .map(([, name, dir]) => ({ name, dir }));
const ciProjects = new Set([...workflow.matchAll(/npx playwright test --project=([\w-]+)/g)].map(m => m[1]));

function specsUnder(dir) {
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        if (entry.name === 'node_modules' || entry.name.startsWith('.')) return [];
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return specsUnder(path);
        return entry.name.endsWith('.spec.mjs') ? [relative(here, path).split(sep).join('/')] : [];
    });
}

const problems = [];
if (projects.length === 0) problems.push('Found no projects in playwright.config.mjs (expected `name: \'...\', testDir: \'./...\'`).');

const specs = specsUnder(here);
const outside = specs.filter(spec => !projects.some(p => spec.startsWith(`${p.dir}/`)));
if (outside.length) {
    problems.push(`Not in any project's directory, so Playwright never runs them (move each into one of ${projects.map(p => `${p.dir}/`).join(', ')}):\n  ${outside.join('\n  ')}`);
}

// A project that another project lists in its `dependencies` runs whenever that one does,
// so it needs no step of its own (the electron-build setup check is one), as long as the
// project that depends on it has a step.
const dependencies = new Set([...config.matchAll(/name:\s*'([^']+)'[^}]*?dependencies:\s*\[([^\]]*)\]/g)]
    .filter(([, name]) => ciProjects.has(name))
    .flatMap(([, , list]) => [...list.matchAll(/'([^']+)'/g)].map(m => m[1])));
const notInCi = projects.filter(p => !ciProjects.has(p.name) && !dependencies.has(p.name)).map(p => p.name);
if (notInCi.length) {
    problems.push(`No \`npx playwright test --project=<name>\` step in e2e.yml for:\n  ${notInCi.join('\n  ')}`);
}
const unknown = [...ciProjects].filter(name => !projects.some(p => p.name === name));
if (unknown.length) {
    problems.push(`e2e.yml runs projects that playwright.config.mjs doesn't define:\n  ${unknown.join('\n  ')}`);
}

const oldScripts = readdirSync(here).filter(f => f.startsWith('verify-') && f.endsWith('.mjs'));
if (oldScripts.length) {
    problems.push(`Standalone verify-*.mjs scripts don't run any more; make each a <topic>.spec.mjs in a project directory:\n  ${oldScripts.join('\n  ')}`);
}

// The top-level argument texts of the call whose '(' is at index `open`. Skips over
// strings, template literals and comments, which is enough for these scripts.
function callArgs(src, open) {
    const args = [];
    let depth = 0, start = open + 1;
    for (let i = open; i < src.length; i++) {
        const c = src[i];
        if (c === '"' || c === "'" || c === '`') {
            for (i++; i < src.length && src[i] !== c; i++) {
                if (src[i] === '\\') i++;
                else if (c === '`' && src[i] === '$' && src[i + 1] === '{') {
                    for (let d = 0; i < src.length; i++) {
                        if (src[i] === '{') d++;
                        else if (src[i] === '}' && --d === 0) break;
                    }
                }
            }
        } else if (c === '/' && src[i + 1] === '/') {
            i = src.indexOf('\n', i);
            if (i < 0) break;
        } else if (c === '/' && src[i + 1] === '*') {
            i = src.indexOf('*/', i + 2) + 1;
            if (i <= 0) break;
        } else if ('([{'.includes(c)) {
            depth++;
        } else if (')]}'.includes(c)) {
            if (--depth === 0) { args.push(src.slice(start, i)); break; }
        } else if (c === ',' && depth === 1) {
            args.push(src.slice(start, i));
            start = i + 1;
        }
    }
    const trimmed = args.map(a => a.trim());
    if (trimmed.at(-1) === '') trimmed.pop(); // trailing comma
    return trimmed;
}

function scriptsUnder(dir, pattern = /\.mjs$/) {
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        if (entry.name === 'node_modules' || entry.name.startsWith('.')) return [];
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return scriptsUnder(path, pattern);
        return pattern.test(entry.name) && path !== import.meta.filename ? [path] : [];
    });
}

const misplacedOptions = [], asyncPredicates = [], directElectron = [];
const electronLauncher = join(here, 'lib', 'electron.mjs');
// Any way of getting Playwright's _electron: a static import (named, or alongside a
// default), destructuring a require() or dynamic import(), or a property read such as
// `pw._electron` off a namespace import. Comments are left out first, since several
// spec headers mention the launcher by name.
function reachesPlaywrightElectron(src) {
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
    return /\bimport\s[^;]*?\b_electron\b[^;]*?\bfrom\s*['"](@playwright\/test|playwright(-core)?)['"]/.test(code)
        || /\{[^}]*\b_electron\b[^}]*\}\s*=\s*(await\s+import|require)\s*\(/.test(code)
        || /\._electron\b/.test(code);
}
for (const path of scriptsUnder(here, /\.(mjs|js|cjs)$/)) {
    const src = readFileSync(path, 'utf8');
    if (path !== electronLauncher && reachesPlaywrightElectron(src)) {
        directElectron.push(relative(here, path).split(sep).join('/'));
    }
    for (const m of src.matchAll(/\bwaitForFunction\s*\(/g)) {
        const args = callArgs(src, m.index + m[0].length - 1);
        const where = `${relative(here, path).split(sep).join('/')}:${src.slice(0, m.index).split('\n').length}`;
        if (args.length === 2 && /^\{\s*(timeout|polling)\b/.test(args[1])) misplacedOptions.push(where);
        if (/^async\b/.test(args[0] ?? '')) asyncPredicates.push(where);
    }
}
if (misplacedOptions.length) {
    problems.push(`waitForFunction(fn, { timeout }) hands the options to fn as its argument, so no timeout applies; pass them third, as waitForFunction(fn, null, { timeout }):\n  ${misplacedOptions.join('\n  ')}`);
}
if (asyncPredicates.length) {
    problems.push(`waitForFunction doesn't await an async predicate, and a Promise is truthy, so it stops at the first poll; poll the async check from the test instead:\n  ${asyncPredicates.join('\n  ')}`);
}

if (directElectron.length) {
    problems.push(`Import \`electron\` from lib/electron.mjs instead of Playwright's \`_electron\`, so the app starts in the background and doesn't take focus:\n  ${directElectron.join('\n  ')}`);
}

if (problems.length) {
    console.error(problems.join('\n\n'));
    process.exit(1);
}
console.log(`OK: all ${specs.length} specs are in a project, and all ${projects.length} projects run in e2e.yml`);
