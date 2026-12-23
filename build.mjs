/**
 * Generic JS build script for GoSharry themes.
 *
 * Run from the theme version root (same directory as package.json).
 *
 * Usage:
 *   node build.mjs            → production build  (minified, no sourcemap)
 *   node build.mjs --dev      → development build (not minified, inline sourcemap)
 *   node build.mjs --watch    → watch mode        (not minified, inline sourcemap)
 *   node build.mjs --pack     → production build + create upload zip (state sync disabled by default)
 *   node build.mjs --pack --sync → production build + create upload zip + merge state.json
 *   node build.mjs --sync     → run state-to-schema sync only (no build, no zip)
 *   node build.mjs --no-sync  → explicitly disable state-to-schema sync
 *   node build.mjs --slug=foo → override theme slug
 */

import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, utimesSync } from 'fs';
import { execSync } from 'child_process';
import { createRequire } from 'module';
import { resolve, dirname, join } from 'path';
import { fileURLToPath } from 'url';


process.env.BROWSERSLIST_IGNORE_OLD_DATA = 'true';

const __dirname = dirname(fileURLToPath(import.meta.url));
const require   = createRequire(import.meta.url);

// ── Resolve slug ──────────────────────────────────────────────────────────────

const slugArg = process.argv.find((a) => a.startsWith('--slug='));
let slug;

if (slugArg) {
    slug = slugArg.split('=')[1];
} else {
    const themeJsonPath = [
        resolve(__dirname, 'theme.json'),
        resolve(process.cwd(), 'theme.json'),
    ].find(existsSync);

    if (themeJsonPath) {
        try {
            slug = JSON.parse(readFileSync(themeJsonPath, 'utf8')).slug;
        } catch {
            slug = 'taste';
        }
    } else {
        slug = 'taste';
    }
}

if (!slug) {
    slug = 'taste';
}

// ── Options ───────────────────────────────────────────────────────────────────

const isPack     = process.argv.includes('--pack');
const isWatch    = process.argv.includes('--watch');
const isDev      = isWatch || process.argv.includes('--dev');
const isSyncOnly = process.argv.includes('--sync-only') || (process.argv.includes('--sync') && !isPack);
const isSync     = process.argv.includes('--sync') || process.argv.includes('--sync-state');
const noSync     = process.argv.includes('--no-sync') || process.argv.includes('--skip-sync');

// ── Build Tailwind CSS (Cached / Incremental) ──────────────────────────────────

function shouldBuildTailwind() {
    if (process.argv.includes('--force-css') || process.argv.includes('--css') || process.argv.includes('--rebuild-css')) {
        return true;
    }
    if (process.argv.includes('--no-css')) {
        return false;
    }

    const tailwindOut = resolve(__dirname, 'assets', 'css', 'tailwind.css');
    if (!existsSync(tailwindOut)) return true;

    try {
        const outMtime = statSync(tailwindOut).mtimeMs;
        const configPath = resolve(__dirname, 'tailwind.config.js');
        if (existsSync(configPath) && statSync(configPath).mtimeMs > outMtime) return true;

        const srcCss = resolve(__dirname, 'assets', 'css', 'src', 'tailwind.css');
        if (existsSync(srcCss) && statSync(srcCss).mtimeMs > outMtime) return true;

        const layoutPath = resolve(__dirname, 'layout.liquid');
        if (existsSync(layoutPath) && statSync(layoutPath).mtimeMs > outMtime) return true;

        const dirs = ['sections', 'snippets'];
        for (const dir of dirs) {
            const dirPath = resolve(__dirname, dir);
            if (!existsSync(dirPath)) continue;
            const entries = readdirSync(dirPath, { withFileTypes: true, recursive: true });
            for (const entry of entries) {
                if (entry.isFile()) {
                    const fullPath = join(entry.parentPath || entry.path || dirPath, entry.name);
                    if (statSync(fullPath).mtimeMs > outMtime) return true;
                }
            }
        }

        return false;
    } catch {
        return true;
    }
}

if (!isSyncOnly && (isPack || !isDev)) {
    if (shouldBuildTailwind()) {
        const tailwindBin = resolve(__dirname, 'node_modules', '.bin', process.platform === 'win32' ? 'tailwindcss.cmd' : 'tailwindcss');
        const cmd = existsSync(tailwindBin)
            ? `"${tailwindBin}" -i ./assets/css/src/tailwind.css -o ./assets/css/tailwind.css --minify`
            : `npx tailwindcss -i ./assets/css/src/tailwind.css -o ./assets/css/tailwind.css --minify`;
        execSync(cmd, {
            stdio: 'inherit',
            env: { ...process.env, BROWSERSLIST_IGNORE_OLD_DATA: 'true' }
        });
        const tailwindOut = resolve(__dirname, 'assets', 'css', 'tailwind.css');
        if (existsSync(tailwindOut)) {
            const now = new Date();
            utimesSync(tailwindOut, now, now);
        }
    }
}

// ── Paths ─────────────────────────────────────────────────────────────────────

const THEME_ROOT = __dirname;
const JS_SRC     = resolve(THEME_ROOT, 'assets', 'js', 'index.js');
const JS_OUT     = resolve(THEME_ROOT, 'assets', 'js', `${slug}.js`);
const CSS_OUT    = resolve(THEME_ROOT, 'assets', 'css', `${slug}.css`);

// ── esbuild ───────────────────────────────────────────────────────────────────

function loadEsbuild() {
    const bases = [__dirname, process.cwd()];
    for (const base of bases) {
        try {
            return require(require.resolve('esbuild', { paths: [base] }));
        } catch { /* try next */ }
    }
    throw new Error('[build] Could not resolve "esbuild". Run npm install.');
}

const esbuild = loadEsbuild();

const buildOptions = {
    entryPoints: [JS_SRC],
    bundle:      true,
    format:      'iife',
    outfile:     JS_OUT,
    minify:      !isDev,
    sourcemap:   isDev ? 'inline' : false,
    logLevel:    'info',
};

// ── State → Schema sync ───────────────────────────────────────────────────────
// Reads preview/state.json and merges local customizer values into schema
// defaults so they survive packaging into the theme ZIP.

const SECTIONS_DIR = resolve(THEME_ROOT, 'sections');
const STATE_JSON   = resolve(THEME_ROOT, 'preview', 'state.json');
const THEME_JSON_PATH = resolve(THEME_ROOT, 'theme.json');

function readThemeJsonSync() {
    return JSON.parse(readFileSync(THEME_JSON_PATH, 'utf8'));
}

function writeThemeJsonSync(tj) {
    writeFileSync(THEME_JSON_PATH, JSON.stringify(tj, null, 4) + '\n', 'utf8');
}

function readLiquidSchema(filePath) {
    if (!existsSync(filePath)) return null;
    const src = readFileSync(filePath, 'utf8');
    const match = src.match(/\{%-?\s*schema\s*-?%\}([\s\S]*?)\{%-?\s*endschema\s*-?%\}/i);
    if (!match) return null;
    try { return JSON.parse(match[1].trim()); } catch { return null; }
}

function writeLiquidSchema(filePath, schemaDoc) {
    const src = readFileSync(filePath, 'utf8');
    const blockPattern = /\{%-?\s*schema\s*-?%\}([\s\S]*?)\{%-?\s*endschema\s*-?%\}/i;
    const nextBlock = `{% schema %}\n${JSON.stringify(schemaDoc, null, 4)}\n{% endschema %}`;
    if (!blockPattern.test(src)) {
        writeFileSync(filePath, `${src.trimEnd()}\n\n${nextBlock}\n`, 'utf8');
        return;
    }
    writeFileSync(filePath, src.replace(blockPattern, nextBlock), 'utf8');
}

function getSectionSchemaSource(slug, themeJson) {
    const liquidPath = join(SECTIONS_DIR, `${slug}.liquid`);
    const liquidDoc = readLiquidSchema(liquidPath);
    if (liquidDoc) {
        const settings = Array.isArray(liquidDoc) ? liquidDoc : (Array.isArray(liquidDoc.settings) ? liquidDoc.settings : []);
        const doc = Array.isArray(liquidDoc) ? { settings } : liquidDoc;
        return { source: 'section_liquid', document: doc, settings, filePath: liquidPath };
    }
    const themeSection = (themeJson.sections || []).find(sec => sec.slug === slug);
    if (themeSection) {
        return {
            source: 'theme_json',
            document: {
                slug: themeSection.slug,
                name: themeSection.name || slug,
                category: themeSection.category || 'custom',
                template: themeSection.template || `sections/${slug}.liquid`,
                sort_order: themeSection.sort_order || 0,
                reusable: themeSection.reusable ?? true,
                page_types: themeSection.page_types || [],
                settings: Array.isArray(themeSection.settings) ? themeSection.settings : [],
                defaults: themeSection.defaults || {},
            },
            settings: Array.isArray(themeSection.settings) ? themeSection.settings : [],
            filePath: null,
        };
    }
    return null;
}

function syncStateToSchema() {
    if (!existsSync(STATE_JSON)) {
        console.log('[sync] No preview/state.json found — skipping state-to-schema sync.');
        return;
    }

    let state;
    try { state = JSON.parse(readFileSync(STATE_JSON, 'utf8')); }
    catch (e) { console.warn('[sync] Could not parse state.json:', e.message); return; }

    const themeJson = readThemeJsonSync();
    let themeModified = false;
    const modifiedFiles = new Set();

    // ── 1. Theme-level settings → theme.json defaults ──
    const themeValues = state.theme_settings || {};
    if (Object.keys(themeValues).length > 0) {
        for (const group of (themeJson.settings || [])) {
            for (const field of (group.settings || [])) {
                if (field.id && Object.prototype.hasOwnProperty.call(themeValues, field.id)) {
                    field.default = themeValues[field.id];
                    themeModified = true;
                }
            }
        }
    }

    // ── 2. Section-level settings → schema defaults (last instance wins) ──
    const surfaces = state.surfaces || {};
    const lastValuesBySlug = {}; // slug → { values, source }

    for (const [surfaceName, surface] of Object.entries(surfaces)) {
        const sections = surface.sections || [];
        const sectionSettings = surface.section_settings || {};
        for (const sec of sections) {
            if (sec.enabled === false) continue;
            const uuid = sec.uuid;
            const slug = sec.slug;
            const values = sectionSettings[uuid] || sectionSettings[slug];
            if (slug && values && typeof values === 'object') {
                lastValuesBySlug[slug] = values;
            }
        }
    }

    // Write merged defaults back to each section's schema source
    for (const [slug, values] of Object.entries(lastValuesBySlug)) {
        const schemaSource = getSectionSchemaSource(slug, themeJson);
        if (!schemaSource) continue;

        const merged = Object.assign({}, schemaSource.document.defaults || {}, values);

        if (schemaSource.source === 'section_liquid') {
            const doc = Object.assign({}, schemaSource.document, { defaults: merged });
            writeLiquidSchema(schemaSource.filePath, doc);
            modifiedFiles.add(schemaSource.filePath);
        } else if (schemaSource.source === 'theme_json') {
            const idx = (themeJson.sections || []).findIndex(sec => sec.slug === slug);
            if (idx !== -1) {
                themeJson.sections[idx].defaults = merged;
                themeModified = true;
            }
        }
    }

    if (themeModified) {
        writeThemeJsonSync(themeJson);
        modifiedFiles.add(THEME_JSON_PATH);
    }

    if (modifiedFiles.size > 0) {
        console.log('[sync] ✓ Merged state.json values into schema defaults:');
        for (const f of modifiedFiles) console.log(`  - ${f}`);
    } else {
        console.log('[sync] No state values to merge.');
    }
}

// ── Pack helpers ──────────────────────────────────────────────────────────────

async function createZip() {
    let archiver;
    try {
        archiver = require(require.resolve('archiver', { paths: [__dirname, process.cwd()] }));
    } catch {
        console.error('[build] Could not resolve "archiver". Run npm install.');
        process.exit(1);
    }

    const { createWriteStream } = await import('fs');
    const ZIP_OUT = resolve(THEME_ROOT, `${slug}.zip`);

    console.log(`[${slug}] Creating zip: ${ZIP_OUT}`);

    await new Promise((res, rej) => {
        const output  = createWriteStream(ZIP_OUT);
        const archive = archiver('zip', { zlib: { level: 9 } });

        output.on('close', () => {
            console.log(`[${slug}] ✓ Zip created: ${ZIP_OUT} (${(archive.pointer() / 1024).toFixed(1)} KB)`);
            res();
        });
        archive.on('error', rej);
        archive.pipe(output);

        // Files the platform reads — flat zip (no wrapping folder)
        archive.file(join(THEME_ROOT, 'theme.json'),   { name: 'theme.json' });
        archive.file(join(THEME_ROOT, 'layout.liquid'), { name: 'layout.liquid' });
        archive.directory(join(THEME_ROOT, 'sections'), 'sections');
        archive.directory(join(THEME_ROOT, 'locales'),  'locales');

        // Ship every compiled CSS file in assets/css (excluding dev source folder)
        archive.glob('**/*.css', {
            cwd: join(THEME_ROOT, 'assets', 'css'),
            ignore: ['src/**'],
        }, {
            prefix: 'assets/css/',
        });

        // Ship every JS file in assets/js (bundled theme script + vendor scripts)
        archive.glob('*.js', {
            cwd: join(THEME_ROOT, 'assets', 'js'),
        }, {
            prefix: 'assets/js/',
        });

        archive.finalize();
    });
}

// ── Run ───────────────────────────────────────────────────────────────────────

if (isSyncOnly) {
    console.log(`[${slug}] Running state-to-schema sync...`);
    syncStateToSchema();
    process.exit(0);
}

if (isPack) {
    console.log(`[${slug}] Building for release...`);
    if (isSync && !noSync) {
        syncStateToSchema();
    } else {
        console.log('[sync] State-to-schema sync skipped (use --sync to enable).');
    }
    await esbuild.build(buildOptions);
    console.log(`[${slug}] ✓ JS bundle written to ${JS_OUT}`);
    await createZip();
} else if (isWatch) {
    const ctx = await esbuild.context(buildOptions);
    await ctx.watch();
    console.log(`[${slug}] Watching for JS changes... (Ctrl+C to stop)`);
} else {
    await esbuild.build(buildOptions);
    console.log(`[${slug}] ✓ JS bundle written to ${JS_OUT}`);
}
