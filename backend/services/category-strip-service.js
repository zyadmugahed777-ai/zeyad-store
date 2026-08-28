/**
 * Rebuilds a department page's category tiles from the database.
 *
 * The problem
 * -----------
 * The category strips were hardcoded per page and had drifted badly from
 * reality. On the appliances page, of 20 tiles:
 *   - ten named categories that exist nowhere in the database
 *     (ماكينات قهوة, برادات مياه, مكانس, مراوح, سخانات, مكاوي, غلايات,
 *      سماعات, عصارات, قلايات هوائية)
 *   - fifteen linked to offers.html, i.e. they were not filters at all
 *   - the five that did carry ?category= used English slugs (refrigerators,
 *     washers, tvs) that match nothing the admin stores (ثلاجات, غسالات, شاشات)
 * Meanwhile the department's nine real categories were nowhere to be seen.
 *
 * The approach
 * ------------
 * Each page styles its tiles differently -- appliances uses an icon circle and
 * a span, kitchens an image block with a strong and a sub-label, solar another
 * icon variant. Rather than impose one markup and change three designs, the
 * FIRST existing tile is taken as a template and cloned per category, with only
 * the label text and href rewritten. Whatever the page looked like, it still
 * looks like that -- the icons, classes and structure are the page's own.
 *
 * Pages that never had a strip get a plain one built from the site's own design
 * tokens, so it inherits the palette and both themes without new CSS.
 */

/** Which strip belongs to which page, read off the live HTML. */
const STRIPS = {
  'appliances':          '.appliances-categories',
  'appliances-catalog':  '.appliances-categories',
  'appliances_test':     '.appliances-categories',
  'kitchens':            '.kitchen-categories-grid',
  'kitchens-catalog':    '.kitchen-categories-grid',
  'kitchens-modern':     '.kitchen-categories-grid',
  'kitchens-classic':    '.kitchen-categories-grid',
  'kitchen-accessories': '.kitchen-categories-grid',
  'solar':               '.category-icons-grid',
  'solar-catalog':       '.category-icons-grid'
};

/** Pages with no strip at all: where to put a new one. */
const FALLBACK_ANCHOR = {
  'bedrooms':          'div.product-grid.bedrooms-dense-grid',
  'bedrooms-catalog':  'div.product-grid.bedrooms-dense-grid',
  'kids-rooms':        'div.product-grid.bedrooms-dense-grid',
  'majalis':           'div.product-grid.majalis-product-grid',
  'majalis-catalog':   'div.product-grid.majalis-product-grid',
  'furniture':         'div.product-grid.furniture-product-grid.dense-six',
  'furniture-catalog': 'div.product-grid.furniture-product-grid.dense-six',
  'couches':           'div.product-grid.furniture-product-grid.dense-six'
};

function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Highlight for the selected tile, drawn from the site's own tokens. */
const ACTIVE_STYLE = 'outline:2px solid var(--gold,#c79a52); outline-offset:2px; border-radius:12px;';

/**
 * Write a tile's label without disturbing its icon or structure.
 * Tiles come in two shapes: a <strong> headline with a <span> sub-label, or a
 * bare <span>. Both are handled so no page loses its look.
 */
function setLabel($, node, name, sub) {
  const strong = node.find('strong').first();
  if (strong.length) {
    strong.text(name);
    const span = node.find('span').first();
    if (span.length) span.text(sub);
    return;
  }
  const span = node.find('span').first();
  if (span.length) span.text(name);
  else node.append(`<span>${esc(name)}</span>`);
}

function countLabel(n) {
  if (!n) return 'لا توجد منتجات';
  if (n === 1) return 'منتج واحد';
  if (n === 2) return 'منتجان';
  if (n <= 10) return `${n} منتجات`;
  return `${n} منتج`;
}

/**
 * @param {CheerioAPI} $
 * @param {string} slug          page slug
 * @param {Array} categories     the department's categories, with counts
 * @param {string} activeSlug    currently filtered category, or ''
 * @returns {{rendered:number}|null}
 */
function injectCategoryStrip($, slug, categories, activeSlug) {
  if (!categories || categories.length === 0) return null;

  const page = slug + '.html';
  const link = (catSlug) => catSlug ? `${page}?category=${encodeURIComponent(catSlug)}` : page;

  const selector = STRIPS[slug];
  const strip = selector ? $(selector).first() : $();

  if (strip.length && strip.children().length) {
    // Clone the page's own tile so the design is untouched.
    const template = $.html(strip.children().first());
    strip.empty();

    const all = $(template);
    all.attr('href', link(''));
    all.attr('data-category', '');
    setLabel($, all, 'جميع الفئات', countLabel(categories.reduce((s, c) => s + (c.productCount || 0), 0)));
    if (!activeSlug) all.attr('style', ((all.attr('style') || '') + ';' + ACTIVE_STYLE).replace(/^;/, ''));
    strip.append(all);

    for (const c of categories) {
      const node = $(template);
      node.attr('href', link(c.slug));
      node.attr('data-category', c.slug || '');
      // The visual editor keys off data-vid; a cloned tile must not duplicate
      // the template's id or edits would land on every tile at once.
      node.removeAttr('data-vid');
      node.find('[data-vid]').removeAttr('data-vid');
      setLabel($, node, c.name, countLabel(c.productCount || 0));
      if (activeSlug && c.slug === activeSlug) {
        node.attr('style', ((node.attr('style') || '') + ';' + ACTIVE_STYLE).replace(/^;/, ''));
      }
      strip.append(node);
    }
    return { rendered: categories.length };
  }

  // No strip on this page: build a plain one from the site's design tokens.
  const anchorSel = FALLBACK_ANCHOR[slug];
  if (!anchorSel) return null;
  const anchor = $(anchorSel).first();
  if (!anchor.length) return null;

  // data-category is deliberately empty on the "all" chip: it is the absence of
  // a filter, not a category. Putting its label there made it look like a
  // category slug to anything reading the attribute.
  const chip = (href, label, count, active) => `
      <a href="${esc(href)}" data-category=""
         style="display:inline-flex; flex-direction:column; gap:2px; padding:8px 16px; border-radius:999px;
                border:1px solid var(--border-color,#e3d5c3); background:var(--bg-card,#fff);
                color:var(--text-primary,#1c1813); text-decoration:none; font-size:.9rem; white-space:nowrap;
                ${active ? ACTIVE_STYLE : ''}">
        <span style="font-weight:600;">${esc(label)}</span>
        ${count !== null ? `<small style="color:var(--text-muted,#756b5f); font-size:.72rem;">${esc(countLabel(count))}</small>` : ''}
      </a>`;

  const total = categories.reduce((s, c) => s + (c.productCount || 0), 0);
  const html = `
    <nav data-zfb-category-strip aria-label="تصفية حسب الفئة"
         style="display:flex; gap:10px; overflow-x:auto; padding:4px 2px 14px; margin-bottom:8px; -webkit-overflow-scrolling:touch;">
      ${chip(link(''), 'جميع الفئات', total, !activeSlug)}
      ${categories.map((c) => `
      <a href="${esc(link(c.slug))}" data-category="${esc(c.slug || '')}"
         style="display:inline-flex; flex-direction:column; gap:2px; padding:8px 16px; border-radius:999px;
                border:1px solid var(--border-color,#e3d5c3); background:var(--bg-card,#fff);
                color:var(--text-primary,#1c1813); text-decoration:none; font-size:.9rem; white-space:nowrap;
                ${activeSlug && c.slug === activeSlug ? ACTIVE_STYLE : ''}">
        <span style="font-weight:600;">${esc(c.name)}</span>
        <small style="color:var(--text-muted,#756b5f); font-size:.72rem;">${esc(countLabel(c.productCount || 0))}</small>
      </a>`).join('')}
    </nav>`;

  anchor.before(html);
  return { rendered: categories.length };
}

module.exports = { injectCategoryStrip, STRIPS, FALLBACK_ANCHOR };
