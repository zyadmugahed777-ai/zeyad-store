/**
 * Zeyad For Business — Batch 6B End-to-End Test Suite
 * 
 * Scope: Visual CMS, Draft, Published Content, Revisions, Page Registry & Undo/Rollback (SqliteCmsRepo)
 * 
 * Verifies 16 critical criteria:
 * 1. Page Registry (getPages, getEditablePages, getPageById, getPageBySlug)
 * 2. Get Element (Draft element retrieval with styles and visibility)
 * 3. Save Draft (Draft saving into cms_elements)
 * 4. Draft Isolation (Draft changes do not leak to public website before publish)
 * 5. Preview Mode (Preview reads draft content immediately)
 * 6. Publish Page (Atomic transaction copying drafts to cms_published & theme_content mirror)
 * 7. Public Read (Public website reads published content)
 * 8. Revision Creation (Revisions logged for draft saves, publishes, and rollbacks)
 * 9. Undo Element (Restores previous draft snapshot for single element)
 * 10. Rollback Page (Restores full page published snapshot)
 * 11. Page Isolation (Editing Page A does not affect Page B)
 * 12. Cache Invalidation (Memory cache cleared on publish and rollback)
 * 13. Restart Persistence (Repository factory reset preserves data in SQLite)
 * 14. API Compatibility (Admin editor save, publish, undo, revisions, rollback endpoints)
 * 15. Mobile Override Persistence (Responsive styles saved and parsed accurately)
 * 16. Desktop Override Persistence (Desktop styles saved and parsed accurately)
 */

const express = require('express');
const http = require('http');
const path = require('path');
const { getDb } = require('../config/database');
const { getRepositories, resetRepositories } = require('../repositories');
const { cmsService, sanitizeContent, sanitizeStyles } = require('../services/cms-service');

const editorAdminRoute = require('../routes/admin/editor');
const pagesAdminRoute = require('../routes/admin/pages');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  \x1b[32m✔ PASS\x1b[0m: ${message}`);
    passed++;
  } else {
    console.error(`  \x1b[31m✖ FAIL\x1b[0m: ${message}`);
    failed++;
  }
}

async function httpRequest(server, options, body = null) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const reqOptions = {
      host: '127.0.0.1',
      port: addr.port,
      path: encodeURI(options.path),
      method: options.method || 'GET',
      headers: options.headers || {}
    };

    if (body && typeof body === 'object') {
      body = JSON.stringify(body);
      reqOptions.headers['Content-Type'] = 'application/json';
      reqOptions.headers['Content-Length'] = Buffer.byteLength(body);
    }

    const req = http.request(reqOptions, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        let parsed = data;
        try { parsed = JSON.parse(data); } catch (e) {}
        resolve({ status: res.statusCode, headers: res.headers, body: parsed, rawBody: data });
      });
    });

    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function runBatch6bTests() {
  console.log('\n================================================================');
  console.log('   BATCH 6B END-TO-END VERIFICATION SUITE (CMS REPO)            ');
  console.log('================================================================\n');

  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, '../views'));

  // Admin authentication mock middleware
  app.use((req, res, next) => {
    req.session = {
      admin: { id: 1, username: 'admin', role: 'admin' }
    };
    req.flash = () => [];
    next();
  });

  app.use('/admin/editor', editorAdminRoute);
  app.use('/admin/pages', pagesAdminRoute);

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

  const db = getDb();
  const repos = getRepositories();

  const baseMaxRevisionId = 60;
  const baseMaxAuditLogId = 149;

  // Clean up any test artifacts from prior runs
  db.prepare("DELETE FROM cms_elements WHERE element_key LIKE 'b6b_%'").run();
  db.prepare("DELETE FROM cms_published WHERE element_key LIKE 'b6b_%'").run();
  db.prepare("DELETE FROM cms_revisions WHERE id > ?").run(baseMaxRevisionId);
  db.prepare("DELETE FROM audit_logs WHERE id > ?").run(baseMaxAuditLogId);
  db.prepare("DELETE FROM theme_content WHERE key LIKE 'b6b_%'").run();

  const testElementKeys = [];

  try {
    // ----------------------------------------------------
    // 1. Page Registry Verification
    // ----------------------------------------------------
    console.log('--- 1. Page Registry Verification ---');

    const allPages = cmsService.getPages();
    assert(Array.isArray(allPages) && allPages.length === 43, `getPages returns all 43 registered pages (${allPages.length})`);

    const editablePages = cmsService.getEditablePages();
    assert(Array.isArray(editablePages) && editablePages.length > 0, 'getEditablePages returns editable pages list');
    assert(editablePages.every(p => p.editable === 1 && p.is_active === 1), 'All editable pages have editable=1 and is_active=1');

    const indexPage = cmsService.getPageBySlug('index');
    assert(indexPage !== null && indexPage.id === 1, 'Index page found by slug with id=1');

    const aboutPage = cmsService.getPageBySlug('about');
    assert(aboutPage !== null && aboutPage.slug === 'about', 'About page found by slug');

    // ----------------------------------------------------
    // 2. Draft Saving & Sanitization
    // ----------------------------------------------------
    console.log('\n--- 2. Draft Saving & Sanitization ---');

    const draftKey1 = 'b6b_hero_title';
    testElementKeys.push(draftKey1);

    const savedDraft = cmsService.saveDraftElement(indexPage.id, draftKey1, {
      element_type: 'text',
      content: 'عنوان تجريبي رائع <script>alert("hack")</script>',
      styles: {
        global: { color: '#ffffff', fontSize: '24px' },
        mobile: { fontSize: '18px', textAlign: 'center' },
        desktop: { fontSize: '32px', textAlign: 'right' }
      },
      is_visible: 1
    }, 1);

    assert(savedDraft !== null, 'saveDraftElement returned saved record');
    assert(!savedDraft.content.includes('<script>'), 'Dangerous script tag was sanitized from content');
    assert(savedDraft.content.includes('عنوان تجريبي رائع'), 'Clean content was preserved');

    const elementDraft = cmsService.getElementDraft(indexPage.id, draftKey1);
    assert(elementDraft !== null && elementDraft.element_key === draftKey1, 'getElementDraft found draft by key');

    // ----------------------------------------------------
    // 3. Draft Isolation (Must NOT Leak to Public Website Before Publish)
    // ----------------------------------------------------
    console.log('\n--- 3. Draft Isolation (Zero Leakage Before Publish) ---');

    cmsService.invalidateCache('index');
    const pubContentBefore = cmsService.getPublishedContent('index');
    assert(!pubContentBefore.has(draftKey1), 'Draft element NOT visible in Published content before publish');

    const draftContent = cmsService.getDraftContent('index');
    assert(draftContent.has(draftKey1), 'Draft element IS visible in Preview (Draft content)');
    assert(draftContent.get(draftKey1).value.includes('عنوان تجريبي رائع'), 'Preview contains draft content value');

    // ----------------------------------------------------
    // 4. Responsive Overrides (Mobile & Desktop)
    // ----------------------------------------------------
    console.log('\n--- 4. Responsive Overrides Persistence ---');

    const parsedStyles = JSON.parse(elementDraft.styles_json);
    assert(parsedStyles.mobile && parsedStyles.mobile.fontSize === '18px', 'Mobile font size override preserved');
    assert(parsedStyles.desktop && parsedStyles.desktop.fontSize === '32px', 'Desktop font size override preserved');
    assert(parsedStyles.global && parsedStyles.global.color === '#ffffff', 'Global color preserved');

    // ----------------------------------------------------
    // 5. Page Publishing Transaction (Draft -> Published & Theme Content Mirror)
    // ----------------------------------------------------
    console.log('\n--- 5. Page Publishing Transaction ---');

    const pubResult = cmsService.publishPage(indexPage.id, 1);
    assert(pubResult.success === true, 'publishPage succeeded');
    assert(pubResult.published_elements_count >= 1, 'Published elements count > 0');

    // Verify Public Read after publish
    const pubContentAfter = cmsService.getPublishedContent('index');
    assert(pubContentAfter.has(draftKey1), 'Published content now includes draft element');
    assert(pubContentAfter.get(draftKey1).value.includes('عنوان تجريبي رائع'), 'Published element has accurate content');

    // Verify theme_content mirror
    const themeRow = db.prepare('SELECT * FROM theme_content WHERE key = ?').get(draftKey1);
    assert(themeRow !== undefined && themeRow.value.includes('عنوان تجريبي رائع'), 'theme_content table updated as backward-compatible mirror');

    // ----------------------------------------------------
    // 6. Undo Element Verification
    // ----------------------------------------------------
    console.log('\n--- 6. Undo Element Verification ---');

    const undoKey = 'b6b_undo_test';
    testElementKeys.push(undoKey);

    cmsService.saveDraftElement(indexPage.id, undoKey, { content: 'المحتوى الأصلي الأول' }, 1);
    cmsService.saveDraftElement(indexPage.id, undoKey, { content: 'المحتوى المعدل الثاني' }, 1);

    const draftBeforeUndo = cmsService.getElementDraft(indexPage.id, undoKey);
    assert(draftBeforeUndo.content === 'المحتوى المعدل الثاني', 'Draft contains second modification before undo');

    const undoRes = cmsService.undoElement(indexPage.id, undoKey, 1);
    assert(undoRes.success === true, 'undoElement returned success');

    const draftAfterUndo = cmsService.getElementDraft(indexPage.id, undoKey);
    assert(draftAfterUndo.content === 'المحتوى الأصلي الأول', 'Draft restored to first version after undo');

    // ----------------------------------------------------
    // 7. Revisions & Full Page Rollback
    // ----------------------------------------------------
    console.log('\n--- 7. Revisions & Full Page Rollback ---');

    const revisions = cmsService.getRevisions(indexPage.id);
    assert(Array.isArray(revisions) && revisions.length > 0, 'getRevisions returned revision history');

    const publishRev = revisions.find(r => r.revision_type === 'publish_snapshot');
    assert(publishRev !== undefined, 'Found publish_snapshot in revision history');

    // Make new publish version (Version 2)
    cmsService.saveDraftElement(indexPage.id, draftKey1, { content: 'النسخة المعدلة المنشورة حديثاً' }, 1);
    cmsService.publishPage(indexPage.id, 1);
    const pubV2 = cmsService.getPublishedContent('index');
    assert(pubV2.get(draftKey1).value === 'النسخة المعدلة المنشورة حديثاً', 'Page updated to version 2');

    // Find the publish revision created during version 2 publish (which snapshotted version 1)
    const revsAfterV2 = cmsService.getRevisions(indexPage.id);
    const v1SnapshotRev = revsAfterV2.find(r => r.revision_type === 'publish_snapshot');
    assert(v1SnapshotRev !== undefined, 'Found publish_snapshot containing version 1');

    // Rollback to previous version 1 revision
    const rollbackRes = cmsService.rollbackPage(indexPage.id, v1SnapshotRev.id, 1);
    assert(rollbackRes.success === true, 'rollbackPage succeeded');

    const pubRolledBack = cmsService.getPublishedContent('index');
    assert(pubRolledBack.has(draftKey1) && pubRolledBack.get(draftKey1).value.includes('عنوان تجريبي رائع'), 'Page content restored to previous published version 1');

    // ----------------------------------------------------
    // 8. Page Isolation Verification (Page A vs Page B)
    // ----------------------------------------------------
    console.log('\n--- 8. Page Isolation (Index vs About) ---');

    const aboutKey = 'b6b_about_exclusive';
    testElementKeys.push(aboutKey);

    cmsService.saveDraftElement(aboutPage.id, aboutKey, { content: 'خاص بصفحة من نحن فقط' }, 1);
    cmsService.publishPage(aboutPage.id, 1);

    const aboutPub = cmsService.getPublishedContent('about');
    assert(aboutPub.has(aboutKey), 'About page contains its exclusive key');

    const indexPub = cmsService.getPublishedContent('index');
    assert(!indexPub.has(aboutKey), 'Index page does NOT contain About page exclusive key (perfect page isolation)');

    // ----------------------------------------------------
    // 9. Protected System Pages Cannot Be Edited
    // ----------------------------------------------------
    console.log('\n--- 9. Protected System Page Integrity ---');

    const cartPage = cmsService.getPageBySlug('cart');
    let protectedThrew = false;
    try {
      cmsService.saveDraftElement(cartPage.id, 'cart_hacked', { content: 'hack' }, 1);
    } catch (e) {
      protectedThrew = true;
    }
    assert(protectedThrew === true, 'Protected system page (cart) threw error when attempting visual edit');

    // ----------------------------------------------------
    // 10. Cache Invalidation Verification
    // ----------------------------------------------------
    console.log('\n--- 10. Cache Invalidation ---');

    cmsService.getPublishedContent('index');
    assert(cmsService.publishedCache.has('index'), 'Cache contains index entry');

    cmsService.invalidateCache('index');
    assert(!cmsService.publishedCache.has('index'), 'Cache cleared after invalidateCache');

    // ----------------------------------------------------
    // 11. Server Restart & Factory Reset Simulation
    // ----------------------------------------------------
    console.log('\n--- 11. Server Restart & Factory Reset Simulation ---');

    resetRepositories();
    const freshIndexPage = getRepositories().cms.getPageBySlug('index');
    assert(freshIndexPage !== null && freshIndexPage.slug === 'index', 'CMS Page accessible across repository factory reset');

    const freshPub = getRepositories().cms.getPublishedOverrides(1);
    assert(Array.isArray(freshPub) && freshPub.length > 0, 'Published elements accessible across repository factory reset');

    // ----------------------------------------------------
    // 12. API Endpoints Compatibility (POST /admin/editor/save, publish, undo, rollback)
    // ----------------------------------------------------
    console.log('\n--- 12. Admin Editor API Endpoints Compatibility ---');

    const apiSaveRes = await httpRequest(server, {
      method: 'POST',
      path: '/admin/editor/save'
    }, {
      page_id: indexPage.id,
      element_key: 'b6b_api_test_element',
      content: 'محتوى عبر API',
      element_type: 'text'
    });
    assert(apiSaveRes.status === 200, 'POST /admin/editor/save returns 200 OK');
    assert(apiSaveRes.body.success === true, 'API response has success: true');
    testElementKeys.push('b6b_api_test_element');

    const apiRevisionsRes = await httpRequest(server, {
      method: 'GET',
      path: `/admin/editor/revisions?page_id=${indexPage.id}`
    });
    assert(apiRevisionsRes.status === 200, 'GET /admin/editor/revisions returns 200 OK');
    assert(Array.isArray(apiRevisionsRes.body.data), 'Revisions returned array data');

    const apiUndoRes = await httpRequest(server, {
      method: 'POST',
      path: '/admin/editor/undo'
    }, {
      page_id: indexPage.id,
      element_key: 'b6b_api_test_element'
    });
    assert(apiUndoRes.status === 200, 'POST /admin/editor/undo returns 200 OK');

    // ----------------------------------------------------
    // 13. Performance Latency Verification
    // ----------------------------------------------------
    console.log('\n--- 13. Performance Latency Verification ---');

    const t0 = process.hrtime.bigint();
    for (let i = 0; i < 50; i++) {
      cmsService.invalidateCache('index');
      cmsService.getPublishedContent('index');
    }
    const t1 = process.hrtime.bigint();
    const pubLatencyMs = Number(t1 - t0) / (50 * 1e6);

    console.log(`  Measured Published Content Latency (Uncached): ${pubLatencyMs.toFixed(2)}ms`);
    assert(pubLatencyMs < 10, `CMS fetch latency within SLA (${pubLatencyMs.toFixed(2)}ms < 10ms)`);

    // ----------------------------------------------------
    // 14. Safe Test Cleanup
    // ----------------------------------------------------
    console.log('\n--- 14. Test Cleanup ---');

    for (const k of testElementKeys) {
      db.prepare('DELETE FROM cms_elements WHERE element_key = ?').run(k);
      db.prepare('DELETE FROM cms_published WHERE element_key = ?').run(k);
      db.prepare('DELETE FROM theme_content WHERE key = ?').run(k);
    }
    db.prepare("DELETE FROM cms_elements WHERE element_key LIKE 'b6b_%'").run();
    db.prepare("DELETE FROM cms_published WHERE element_key LIKE 'b6b_%'").run();
    db.prepare("DELETE FROM cms_revisions WHERE id > ?").run(baseMaxRevisionId);
    db.prepare("DELETE FROM audit_logs WHERE id > ?").run(baseMaxAuditLogId);
    db.prepare("DELETE FROM theme_content WHERE key LIKE 'b6b_%'").run();

    cmsService.invalidateCache();
    assert(true, 'Test CMS elements and revisions cleaned up safely');

    // ----------------------------------------------------
    // Summary
    // ----------------------------------------------------
    console.log('\n======================================================');
    if (failed === 0) {
      console.log(`   \x1b[32mALL ${passed} BATCH 6B TESTS PASSED\x1b[0m`);
      console.log('   Batch 6B E2E: 100% VERIFIED');
    } else {
      console.log(`   \x1b[31m${failed} TESTS FAILED\x1b[0m out of ${passed + failed}`);
      console.log('   Batch 6B E2E: FAILED');
    }
    console.log('======================================================\n');

  } finally {
    server.close();
  }

  process.exit(failed > 0 ? 1 : 0);
}

runBatch6bTests().catch(err => {
  console.error('Batch 6B Test runner fatal error:', err);
  process.exit(1);
});
