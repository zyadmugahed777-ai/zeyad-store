#!/usr/bin/env node
/**
 * Bump the ?v= cache stamp on the site's versioned CSS and JS.
 *
 * Why this matters: backend/server.js serves .css and .js with
 * `Cache-Control: public, max-age=604800`. A returning visitor therefore keeps
 * whatever copy they already have for a week. The ?v= query string in each
 * page's <link>/<script> tag is the only thing that makes a browser fetch a
 * changed file, so editing an asset without bumping its stamp means the change
 * reaches nobody who has visited before -- the file is correct on the server
 * and stale in every browser.
 *
 * Two bugs this replaces:
 *
 *  1. `dir` was hardcoded to 'd:/played/Zeyad For Business'. Run from a git
 *     worktree -- or from any clone -- it silently rewrote the *main* checkout
 *     instead of the tree you were working in. It now resolves from __dirname.
 *
 *  2. It bumped `styles.css` and nothing else, while the pages also version
 *     production-polish.css, responsive-pro.css, mobile-first.css, site.js and
 *     the core scripts. Editing any of those produced exactly the symptom
 *     above: "I changed it and the browser shows the old thing."
 *
 * Usage:
 *   node bump-cache.js              bump every asset listed below
 *   node bump-cache.js <substring>  bump only assets whose name matches
 */

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;

// Assets the pages reference with a ?v= stamp. Add to this list when a new
// versioned asset is introduced -- an asset missing from here is an asset
// whose updates will not reach returning visitors.
const ASSETS = [
  'styles.css',
  'production-polish.css',
  'responsive-pro.css',
  'mobile-first.css',
  'product-page.css',
  'site.js',
  'assets/js/core/global-ux.js',
  'assets/js/core/auth.js'
];

const filter = process.argv[2];
const targets = filter ? ASSETS.filter(a => a.includes(filter)) : ASSETS;

if (!targets.length) {
  console.error(`No asset matches "${filter}". Known assets:\n  ${ASSETS.join('\n  ')}`);
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 8) + '-v' +
              new Date().toISOString().replace(/\D/g, '').slice(8, 12);

function htmlFiles(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      // node_modules and the agent/tooling directories hold no site pages, and
      // archive/ is deliberately frozen.
      if (/^(node_modules|\.git|archive|backups|scratch|\.claude|\.agents?|backend)$/.test(entry.name)) continue;
      htmlFiles(path.join(dir, entry.name), acc);
    } else if (entry.name.endsWith('.html')) {
      acc.push(path.join(dir, entry.name));
    }
  }
  return acc;
}

const pages = htmlFiles(ROOT);
const touched = new Map();

for (const page of pages) {
  const before = fs.readFileSync(page, 'utf8');
  let after = before;

  for (const asset of targets) {
    // Match the asset path with an optional existing stamp and rewrite the
    // whole thing, so repeated runs replace rather than append.
    const escaped = asset.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(escaped + '(\\?v=[0-9A-Za-z.\\-]+)?', 'g');
    const next = after.replace(re, `${asset}?v=${stamp}`);
    if (next !== after) {
      touched.set(asset, (touched.get(asset) || 0) + 1);
      after = next;
    }
  }

  if (after !== before) fs.writeFileSync(page, after);
}

console.log(`Cache stamp: ?v=${stamp}`);
console.log(`Scanned ${pages.length} page(s) under ${ROOT}\n`);
for (const asset of targets) {
  const n = touched.get(asset) || 0;
  console.log(`  ${n ? String(n).padStart(3) : '  -'}  ${asset}${n ? '' : '  (not referenced)'}`);
}
