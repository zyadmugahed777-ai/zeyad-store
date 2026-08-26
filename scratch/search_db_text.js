const { getDb, initDatabase } = require('../backend/config/database');

initDatabase();
const db = getDb();

console.log('=== DEEP DATABASE TEXT AUDIT ===\n');

// 1. cms_elements
try {
  const els = db.prepare("SELECT * FROM cms_elements WHERE content LIKE '%مجاني%' OR content LIKE '%مجان%'").all();
  console.log(`cms_elements matches: ${els.length}`);
  els.forEach(e => console.log(`  [cms_element ID ${e.id}] page_id=${e.page_id}, key=${e.element_key}, content=${e.content}`));
} catch (e) { console.error('cms_elements:', e.message); }

// 2. cms_published
try {
  const pubs = db.prepare("SELECT * FROM cms_published WHERE content LIKE '%مجاني%' OR content LIKE '%مجان%'").all();
  console.log(`cms_published matches: ${pubs.length}`);
  pubs.forEach(p => console.log(`  [cms_published ID ${p.id}] page_id=${p.page_id}, key=${p.element_key}, content=${p.content}`));
} catch (e) { console.error('cms_published:', e.message); }

// 3. theme_content
try {
  const tc = db.prepare("SELECT * FROM theme_content WHERE value LIKE '%مجاني%' OR value LIKE '%مجان%'").all();
  console.log(`theme_content matches: ${tc.length}`);
  tc.forEach(t => console.log(`  [theme_content] ${t.key}: ${t.value}`));
} catch (e) { console.error('theme_content:', e.message); }

// 4. banners
try {
  const b = db.prepare("SELECT * FROM banners WHERE title LIKE '%مجاني%' OR subtitle LIKE '%مجاني%' OR body LIKE '%مجاني%'").all();
  console.log(`banners matches: ${b.length}`);
  b.forEach(x => console.log(`  [banner ID ${x.id}] title=${x.title}, sub=${x.subtitle}`));
} catch (e) { console.error('banners:', e.message); }

// 5. offers
try {
  const o = db.prepare("SELECT * FROM offers WHERE title_ar LIKE '%مجاني%' OR description LIKE '%مجاني%'").all();
  console.log(`offers matches: ${o.length}`);
  o.forEach(x => console.log(`  [offer ID ${x.id}] title=${x.title_ar}, desc=${x.description}`));
} catch (e) { console.error('offers:', e.message); }

// 6. pages
try {
  const pg = db.prepare("SELECT * FROM pages WHERE meta_title LIKE '%مجاني%' OR meta_description LIKE '%مجاني%'").all();
  console.log(`pages matches: ${pg.length}`);
  pg.forEach(x => console.log(`  [page ID ${x.id}] title=${x.title}, desc=${x.meta_description}`));
} catch (e) { console.error('pages:', e.message); }

// 7. content_blocks
try {
  const cb = db.prepare("SELECT * FROM content_blocks WHERE value LIKE '%مجاني%'").all();
  console.log(`content_blocks matches: ${cb.length}`);
  cb.forEach(x => console.log(`  [content_block ID ${x.id}] key=${x.key}, val=${x.value}`));
} catch (e) { console.error('content_blocks:', e.message); }

// 8. ai_najm_instructions
try {
  const najm = db.prepare("SELECT * FROM ai_najm_instructions").all();
  console.log(`ai_najm_instructions entries: ${najm.length}`);
  najm.forEach(n => {
    ['sales_policy', 'pricing_policy', 'orders_and_reservation_policy', 'full_prompt'].forEach(k => {
      if (n[k] && (n[k].includes('مجاني') || n[k].includes('مجان'))) {
        console.log(`  [najm_instruction ID ${n.id}] field=${k} has matches:\n    ${n[k].substring(0, 200)}`);
      }
    });
  });
} catch (e) { console.error('ai_najm_instructions:', e.message); }

// 9. products
try {
  const prods = db.prepare("SELECT id, title_ar, description_ar, delivery_policy FROM products WHERE delivery_policy LIKE '%free%' OR delivery_policy LIKE '%مجاني%' OR description_ar LIKE '%توصيل مجاني%' OR description_ar LIKE '%تركيب مجاني%'").all();
  console.log(`products matches: ${prods.length}`);
  prods.forEach(p => console.log(`  [product ID ${p.id}] title=${p.title_ar}, policy=${p.delivery_policy}`));
} catch (e) { console.error('products:', e.message); }
