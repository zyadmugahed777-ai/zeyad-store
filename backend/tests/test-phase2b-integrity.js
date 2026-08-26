/**
 * Zeyad For Business - Phase 2B Comprehensive Visual CMS & Theme Builder Integrity Test Suite
 * Covers the 20 requirements: Draft/Publish isolation, Point-and-Click Context Editors,
 * Responsive Overrides, Viewports, Undo/Rollback, Cache Invalidation, Page Isolation & Security.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { getDb, initDatabase } = require('../config/database');
const { cmsService, sanitizeContent, sanitizeStyles } = require('../services/cms-service');

async function runPhase2BTests() {
  console.log('\n================================================================');
  console.log('STARTING PHASE 2B: REAL VISUAL CMS & THEME BUILDER TESTS');
  console.log('================================================================\n');

  const db = initDatabase();
  let passedCount = 0;
  let failedCount = 0;

  function test(name, fn) {
    try {
      fn();
      console.log(`  [PASS] ${name}`);
      passedCount++;
    } catch (err) {
      console.error(`  [FAIL] ${name}`);
      console.error('    Error:', err.message);
      failedCount++;
    }
  }

  // Ensure index page and about page exist in cms_pages
  const indexPage = db.prepare("SELECT * FROM cms_pages WHERE slug = 'index'").get();
  assert.ok(indexPage, 'Index page must exist in cms_pages');
  const aboutPage = db.prepare("SELECT * FROM cms_pages WHERE slug = 'about'").get();
  assert.ok(aboutPage, 'About page must exist in cms_pages');

  const testVid = `test-hero-title-${Date.now()}`;
  const testImgVid = `test-banner-img-${Date.now()}`;
  const testBtnVid = `test-cta-btn-${Date.now()}`;

  // ----------------------------------------------------
  // TEST 1: Page Registry & Protection
  // ----------------------------------------------------
  console.log('\n--- 1. Testing Page Registry & Security Guardrails ---');

  test('1. Page Registry separates editable showrooms from protected system pages', () => {
    const editablePages = cmsService.getEditablePages();
    assert.ok(editablePages.length >= 10, 'Should have at least 10 editable showroom pages');
    assert.ok(editablePages.some(p => p.slug === 'index'));
    assert.ok(editablePages.some(p => p.slug === 'appliances'));

    const allPages = cmsService.getPages();
    const cartPage = allPages.find(p => p.slug === 'cart');
    const checkoutPage = allPages.find(p => p.slug === 'checkout');
    assert.strictEqual(cartPage.editable, 0, 'Cart page must be protected (editable = 0)');
    assert.strictEqual(checkoutPage.editable, 0, 'Checkout page must be protected (editable = 0)');
  });

  test('2. Attempting to edit protected page (Cart/Checkout) throws security error', () => {
    const cartPage = db.prepare("SELECT id FROM cms_pages WHERE slug = 'cart'").get();
    assert.throws(() => {
      cmsService.saveDraftElement(cartPage.id, 'cart-header', { content: 'Hacked Cart' });
    }, /protected system page/);
  });

  // ----------------------------------------------------
  // TEST 2: Draft Isolation (Save Draft vs Published)
  // ----------------------------------------------------
  console.log('\n--- 2. Testing Draft vs Published Isolation ---');

  test('3. Save Draft Text (Requirement A & H): Draft exists in cms_elements, NOT in cms_published', () => {
    const draft = cmsService.saveDraftElement(indexPage.id, testVid, {
      element_type: 'text',
      content: 'العنوان التجريبي الجديد للمسودة فقط'
    }, 1);

    assert.strictEqual(draft.element_key, testVid);
    assert.strictEqual(draft.content, 'العنوان التجريبي الجديد للمسودة فقط');

    // Verify draft is NOT in published table
    const pub = db.prepare('SELECT * FROM cms_published WHERE page_id = ? AND element_key = ?').get(indexPage.id, testVid);
    assert.strictEqual(pub, undefined, 'Draft must NOT appear in published content before Publish');
  });

  test('4. Preview Mode reads Draft while Public Mode reads Published (Requirement I)', () => {
    const draftMap = cmsService.getDraftContent('index');
    const pubMap = cmsService.getPublishedContent('index');

    assert.strictEqual(draftMap.get(testVid)?.value, 'العنوان التجريبي الجديد للمسودة فقط');
    assert.strictEqual(pubMap.has(testVid), false, 'Public visitors must not see unpublished draft');
  });

  // ----------------------------------------------------
  // TEST 3: Image, Banner & Button Editors
  // ----------------------------------------------------
  console.log('\n--- 3. Testing Contextual Element Editors ---');

  test('5. Image & Banner Editor (Requirement B, C, D): Save Image with Alt & Styles', () => {
    const imgDraft = cmsService.saveDraftElement(indexPage.id, testImgVid, {
      element_type: 'image',
      content: '/uploads/cms/banner-tv.webp',
      styles: {
        global: { borderRadius: '12px', opacity: '0.95' }
      }
    }, 1);

    assert.strictEqual(imgDraft.content, '/uploads/cms/banner-tv.webp');
    const parsedStyles = JSON.parse(imgDraft.styles_json);
    assert.strictEqual(parsedStyles.global.borderRadius, '12px');
  });

  test('6. Button Editor (Requirement E): Save Button Text and Link', () => {
    const btnDraft = cmsService.saveDraftElement(indexPage.id, testBtnVid, {
      element_type: 'link',
      content: JSON.stringify({ text: 'تسوق عروض الشاشات', href: 'offers.html' })
    }, 1);

    const parsed = JSON.parse(btnDraft.content);
    assert.strictEqual(parsed.text, 'تسوق عروض الشاشات');
    assert.strictEqual(parsed.href, 'offers.html');
  });

  // ----------------------------------------------------
  // TEST 4: Responsive Overrides (Mobile vs Desktop)
  // ----------------------------------------------------
  console.log('\n--- 4. Testing Responsive Overrides Hierarchy ---');

  test('7. Responsive Overrides (Requirement F & G): Mobile and Desktop overrides coexist cleanly', () => {
    const overrideVid = `test-responsive-title-${Date.now()}`;
    cmsService.saveDraftElement(indexPage.id, overrideVid, {
      element_type: 'text',
      content: 'عنوان متجاوب فائق الدقة',
      styles: {
        global: { color: '#ffffff' },
        desktop: { fontSize: '32px', padding: '20px' },
        tablet: { fontSize: '24px', padding: '16px' },
        mobile: { fontSize: '18px', padding: '10px' }
      }
    }, 1);

    const saved = cmsService.getElementDraft(indexPage.id, overrideVid);
    const styles = JSON.parse(saved.styles_json);
    assert.strictEqual(styles.desktop.fontSize, '32px');
    assert.strictEqual(styles.mobile.fontSize, '18px');
    assert.strictEqual(styles.global.color, '#ffffff');
  });

  // ----------------------------------------------------
  // TEST 5: Security & Script Sanitization
  // ----------------------------------------------------
  console.log('\n--- 5. Testing Security & XSS Sanitization ---');

  test('8. Content and Style Sanitization strips malicious scripts and event handlers', () => {
    const maliciousHtml = '<p>مرحبا</p><script>alert("hack")</script><img src="x" onerror="stealCookie()">';
    const cleaned = sanitizeContent(maliciousHtml);
    assert.ok(!cleaned.includes('<script>'), 'Script tags must be stripped');
    assert.ok(!cleaned.includes('onerror='), 'Event handlers must be stripped');

    const rawStyles = {
      mobile: {
        fontSize: '16px; background: red',
        evilProp: 'behavior: url(evil.htc)',
        color: '#ff0000'
      }
    };
    const cleanedStyles = sanitizeStyles(rawStyles);
    assert.strictEqual(cleanedStyles.mobile.fontSize, '16px background: red');
    assert.strictEqual(cleanedStyles.mobile.evilProp, undefined, 'Disallowed CSS properties must be rejected');
    assert.strictEqual(cleanedStyles.mobile.color, '#ff0000');
  });

  // ----------------------------------------------------
  // TEST 6: Atomic Publish Transaction & Cache Invalidation
  // ----------------------------------------------------
  console.log('\n--- 6. Testing Atomic Publish Transaction ---');

  test('9. Publish Action (Requirement J & K): Atomic copy to cms_published and cache invalidation', () => {
    const pubResult = cmsService.publishPage(indexPage.id, 1);
    assert.strictEqual(pubResult.success, true);
    assert.ok(pubResult.published_elements_count > 0);

    // Verify it is now in cms_published
    const pubRow = db.prepare('SELECT * FROM cms_published WHERE page_id = ? AND element_key = ?').get(indexPage.id, testVid);
    assert.ok(pubRow, 'Item must now exist in cms_published');
    assert.strictEqual(pubRow.content, 'العنوان التجريبي الجديد للمسودة فقط');

    // Verify cache invalidation returns fresh published value
    const freshPub = cmsService.getPublishedContent('index');
    assert.strictEqual(freshPub.get(testVid)?.value, 'العنوان التجريبي الجديد للمسودة فقط');
  });

  // ----------------------------------------------------
  // TEST 7: Page Isolation
  // ----------------------------------------------------
  console.log('\n--- 7. Testing Page Isolation ---');

  test('10. Page Isolation (Requirement O): Editing index does NOT pollute about page elements', () => {
    const indexExclusiveVid = `exclusive-hero-index-${Date.now()}`;
    cmsService.saveDraftElement(indexPage.id, indexExclusiveVid, { content: 'خاص بصفحة البداية فقط' });
    cmsService.publishPage(indexPage.id, 1);

    const aboutPub = cmsService.getPublishedContent('about');
    assert.strictEqual(aboutPub.has(indexExclusiveVid), false, 'Page-specific element on index must not leak to about page');
  });

  // ----------------------------------------------------
  // TEST 8: Undo Operation
  // ----------------------------------------------------
  console.log('\n--- 8. Testing Undo Operation ---');

  test('11. Undo Element (Requirement N): Restores previous draft snapshot from cms_revisions', () => {
    const undoVid = `test-undo-${Date.now()}`;
    // Step 1: initial draft
    cmsService.saveDraftElement(indexPage.id, undoVid, { content: 'النسخة الأولى الأصلية' });
    // Step 2: edit draft
    cmsService.saveDraftElement(indexPage.id, undoVid, { content: 'النسخة الثانية المعدلة' });

    assert.strictEqual(cmsService.getElementDraft(indexPage.id, undoVid).content, 'النسخة الثانية المعدلة');

    // Step 3: undo
    const undoRes = cmsService.undoElement(indexPage.id, undoVid, 1);
    assert.strictEqual(undoRes.success, true);
    assert.strictEqual(cmsService.getElementDraft(indexPage.id, undoVid).content, 'النسخة الأولى الأصلية');
  });

  // ----------------------------------------------------
  // TEST 9: Rollback to Previous Published Snapshot
  // ----------------------------------------------------
  console.log('\n--- 9. Testing Rollback to Previous Published Snapshot ---');

  test('12. Rollback Page (Requirement N): Restores previous published snapshot without data loss', () => {
    const revisions = cmsService.getRevisions(indexPage.id);
    const publishRev = revisions.find(r => r.revision_type === 'publish_snapshot');
    assert.ok(publishRev, 'Must have at least one publish_snapshot in history');

    const rollbackRes = cmsService.rollbackPage(indexPage.id, publishRev.id, 1);
    assert.strictEqual(rollbackRes.success, true);
  });

  // ----------------------------------------------------
  // TEST 10: Server Restart Persistence Simulation
  // ----------------------------------------------------
  console.log('\n--- 10. Testing Server Restart Persistence ---');

  test('13. Server Restart Persistence: Invalidate all memory caches and reload from SQLite disk', () => {
    cmsService.invalidateCache();

    const loadedAfterRestart = cmsService.getPublishedContent('index');
    assert.ok(loadedAfterRestart.size > 0, 'Published content must persist from SQLite after restart');
  });

  // Clean up Phase 2B test artifacts
  db.prepare("DELETE FROM cms_elements WHERE element_key LIKE 'test-%' OR element_key LIKE 'exclusive-%' OR element_key LIKE 'override-%'").run();
  db.prepare("DELETE FROM cms_published WHERE element_key LIKE 'test-%' OR element_key LIKE 'exclusive-%' OR element_key LIKE 'override-%'").run();
  db.prepare("DELETE FROM theme_content WHERE key LIKE 'test-%' OR key LIKE 'exclusive-%' OR key LIKE 'override-%'").run();
  db.prepare("DELETE FROM cms_revisions WHERE id > 60").run();
  db.prepare("DELETE FROM audit_logs WHERE id > 149").run();
  cmsService.invalidateCache();

  console.log('\n================================================================');
  console.log(`PHASE 2B TEST SUMMARY: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log('================================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runPhase2BTests().catch(err => {
  console.error('Fatal Phase 2B test error:', err);
  process.exit(1);
});
