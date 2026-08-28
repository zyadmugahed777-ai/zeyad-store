/**
 * Link mobile-first.css into every storefront page.
 *
 * The site already loads its CSS in layers -- styles.css, then
 * production-polish.css, then responsive-pro.css -- so the corrections go in a
 * fourth layer loaded last rather than by editing rules the other pages share.
 * responsive-pro.css uses !important throughout; load order is the only way to
 * correct it without touching it.
 *
 * Inserted immediately after the responsive-pro.css link so the cascade reads
 * in the order it is written. Pages without that link get it after their last
 * stylesheet instead.
 *
 * Safe to re-run: a page that already has the link is left alone.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..', '..');

/**
 * The cache-busting stamp is derived from the file's own contents, not written
 * by hand.
 *
 * The site's other stylesheets carry stamps like ?v=20260820-v51 that someone
 * has to remember to bump. With CSS now cached for a week, a forgotten bump
 * means every returning visitor sees the old stylesheet for seven days -- which
 * happened here during development and cost a full verification round before it
 * was spotted. A content hash cannot be forgotten: change the file and the URL
 * changes with it; leave it alone and the cache still hits.
 */
const CSS_PATH = path.join(ROOT, 'mobile-first.css');
const VERSION = crypto
  .createHash('sha1')
  .update(fs.readFileSync(CSS_PATH))
  .digest('hex')
  .slice(0, 8);

const LINK = `  <link rel="stylesheet" href="mobile-first.css?v=${VERSION}">`;

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'backend' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith('.html')) out.push(full);
  }
  return out;
}

let linked = 0, already = 0, skipped = 0, restamped = 0;

for (const file of walk(ROOT)) {
  let src = fs.readFileSync(file, 'utf8');

  // Already linked: refresh the stamp if the stylesheet has changed since,
  // then move on. This is what makes the script the single place the version
  // lives.
  const existing = src.match(/(<link[^>]+href="[^"]*mobile-first\.css)\?v=[^"]*(")/);
  if (existing) {
    const updated = src.replace(existing[0], existing[1] + '?v=' + VERSION + existing[2]);
    if (updated !== src) { fs.writeFileSync(file, updated, 'utf8'); restamped++; }
    else already++;
    continue;
  }
  if (src.includes('mobile-first.css')) { already++; continue; }

  // Depth of the file decides how the href has to be written.
  const rel = path.relative(path.dirname(file), ROOT).replace(/\\/g, '/');
  const prefix = rel ? rel + '/' : '';
  const link = LINK.replace('href="mobile-first.css', `href="${prefix}mobile-first.css`);

  // Preferred anchor: straight after the responsive layer.
  const responsive = src.match(/^.*<link[^>]+responsive-pro\.css[^>]*>.*$/m);
  let out;

  if (responsive) {
    out = src.replace(responsive[0], responsive[0] + '\n' + link);
  } else {
    // Otherwise after the last stylesheet on the page.
    const all = [...src.matchAll(/^.*<link[^>]+rel=["']stylesheet["'][^>]*>.*$/gm)];
    if (all.length === 0) { skipped++; continue; }
    const last = all[all.length - 1][0];
    out = src.replace(last, last + '\n' + link);
  }

  fs.writeFileSync(file, out, 'utf8');
  linked++;
}

console.log(`linked ${linked} page(s); ${already} already had it; ${skipped} had no stylesheet to anchor to.`);
