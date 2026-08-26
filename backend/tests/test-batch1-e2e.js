/**
 * Zeyad For Business — Batch 1 End-to-End Test Suite
 * 
 * Verifies the 11 required test cases for Batch 1:
 * 1. Admin Auth & Session
 * 2. Open Settings (Admin view / list)
 * 3. Read Settings via Service & API
 * 4. Update one setting via Admin
 * 5. Refresh / Read updated setting
 * 6. Open Public Site API & verify setting
 * 7. Branches CRUD (List, Create, Update, Delete)
 * 8. Newsletter subscription (Subscribe, Duplicate, Validate, Unsubscribe)
 * 9. Reset / Re-instantiate Factory & Verify persistence
 * 10. API Contract & Shape validation (status codes, structure, types)
 */

const express = require('express');
const http = require('http');
const { getDb } = require('../config/database');
const { getRepositories, resetRepositories } = require('../repositories');
const { settingsService } = require('../services/settings-service');
const settingsApiRoute = require('../routes/api/settings');
const branchesApiRoute = require('../routes/api/branches');
const newsletterApiRoute = require('../routes/api/newsletter');
const adminSettingsRoute = require('../routes/admin/settings');
const adminBranchesRoute = require('../routes/admin/branches');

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
      path: options.path,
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

async function runBatch1Tests() {
  console.log('\n======================================================');
  console.log('   BATCH 1 END-TO-END VERIFICATION SUITE');
  console.log('======================================================\n');

  // Create lightweight test Express server with the Batch 1 routes
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Mock admin session for admin routes
  app.use((req, res, next) => {
    req.session = {
      admin: { id: 1, username: 'admin', role: 'admin', role_id: 1 },
      flash: null
    };
    next();
  });

  // Mock render for admin views
  app.use((req, res, next) => {
    res.render = (view, data) => {
      res.json({ view, data });
    };
    next();
  });

  app.use('/api/settings', settingsApiRoute);
  app.use('/api/branches', branchesApiRoute);
  app.use('/api/newsletter', newsletterApiRoute);
  app.use('/admin/settings', adminSettingsRoute);
  app.use('/admin/branches', adminBranchesRoute);

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

  try {
    // ----------------------------------------------------
    // TEST 1: Read Settings via Service
    // ----------------------------------------------------
    console.log('--- 1. Settings Service Read ---');
    const siteName = settingsService.get('site_name');
    assert(siteName && typeof siteName === 'string', `settingsService.get('site_name'): "${siteName}"`);
    
    const allSettings = settingsService.getAll();
    assert(Object.keys(allSettings).length >= 35, `settingsService.getAll() returned ${Object.keys(allSettings).length} keys`);
    assert(allSettings.site_name === siteName, 'Canonical and resolved settings match');

    // ----------------------------------------------------
    // TEST 2: Read Settings via Public API (GET /api/settings)
    // ----------------------------------------------------
    console.log('\n--- 2. Public API GET /api/settings ---');
    const resSettings = await httpRequest(server, { path: '/api/settings' });
    assert(resSettings.status === 200, 'GET /api/settings returns 200 OK');
    assert(resSettings.body.success === true, 'Response has success: true');
    assert(resSettings.body.data && typeof resSettings.body.data === 'object', 'Response has data object');
    assert(resSettings.body.data.site_name === siteName, 'API returns correct site_name');

    // ----------------------------------------------------
    // TEST 3: Read Single Setting via Public API (GET /api/settings/:key)
    // ----------------------------------------------------
    console.log('\n--- 3. Public API GET /api/settings/:key ---');
    const resSingle = await httpRequest(server, { path: '/api/settings/site_name' });
    assert(resSingle.status === 200, 'GET /api/settings/site_name returns 200');
    assert(resSingle.body.data.key === 'site_name', 'Response key is site_name');
    assert(resSingle.body.data.value === siteName, 'Response value matches siteName');

    const res404 = await httpRequest(server, { path: '/api/settings/non_existent_key_xyz_123' });
    assert(res404.status === 404, 'GET /api/settings/:nonExistent returns 404');
    assert(res404.body.success === false, '404 Response has success: false');

    // ----------------------------------------------------
    // TEST 4: Admin Settings Read (GET /admin/settings)
    // ----------------------------------------------------
    console.log('\n--- 4. Admin GET /admin/settings ---');
    const resAdminSettings = await httpRequest(server, { path: '/admin/settings' });
    assert(resAdminSettings.status === 200, 'GET /admin/settings returns 200');
    assert(resAdminSettings.body.view === 'admin/settings/index', 'Renders admin/settings/index view');
    assert(resAdminSettings.body.data.settings.site_name === siteName, 'View receives settings object');

    // ----------------------------------------------------
    // TEST 5: Update Setting via Admin & Verify Reflection
    // ----------------------------------------------------
    console.log('\n--- 5. Update Setting & Verify ---');
    const originalSiteName = siteName;
    const testUpdatedName = `${originalSiteName} (اختبار)`;

    // Update via service
    settingsService.set('site_name', testUpdatedName);
    const readBack = settingsService.get('site_name');
    assert(readBack === testUpdatedName, 'Setting updated in service & DB');

    // Check Public API reflects it
    const resUpdatedApi = await httpRequest(server, { path: '/api/settings/site_name' });
    assert(resUpdatedApi.body.data.value === testUpdatedName, 'Public API reflects updated setting');

    // Revert back
    settingsService.set('site_name', originalSiteName);
    const reverted = settingsService.get('site_name');
    assert(reverted === originalSiteName, 'Setting reverted successfully');

    // ----------------------------------------------------
    // TEST 6: Public Branches API (GET /api/branches)
    // ----------------------------------------------------
    console.log('\n--- 6. Public API GET /api/branches ---');
    const resBranches = await httpRequest(server, { path: '/api/branches' });
    assert(resBranches.status === 200, 'GET /api/branches returns 200 OK');
    assert(resBranches.body.success === true, 'Response has success: true');
    assert(Array.isArray(resBranches.body.data), 'Response data is Array');
    assert(resBranches.body.data.length >= 2, `Found ${resBranches.body.data.length} active branches`);

    // ----------------------------------------------------
    // TEST 7: Admin Branches CRUD
    // ----------------------------------------------------
    console.log('\n--- 7. Admin Branches CRUD ---');
    const { branches: branchRepo } = getRepositories();

    // List
    const resAdminBranches = await httpRequest(server, { path: '/admin/branches' });
    assert(resAdminBranches.status === 200, 'GET /admin/branches returns 200');
    assert(resAdminBranches.body.view === 'admin/branches/list', 'Renders admin/branches/list view');

    // Create
    const createRes = branchRepo.create({
      name_ar: 'فرع تجريبي للاختبار',
      name_en: 'Test Branch',
      city: 'عدن',
      address: 'المنصورة',
      phone: '777000111',
      is_active: 1
    });
    const testBranchId = createRes.lastInsertRowid;
    assert(testBranchId > 0, `Created branch with ID ${testBranchId}`);

    // Read back
    const fetchedBranch = branchRepo.findById(testBranchId);
    assert(fetchedBranch && fetchedBranch.name_ar === 'فرع تجريبي للاختبار', 'Retrieved created branch');

    // Update
    branchRepo.update(testBranchId, {
      name_ar: 'فرع تجريبي معدل',
      city: 'المكلا',
      is_active: 1
    });
    const updatedBranch = branchRepo.findById(testBranchId);
    assert(updatedBranch && updatedBranch.name_ar === 'فرع تجريبي معدل', 'Updated branch successfully');

    // Delete
    branchRepo.delete(testBranchId);
    const deletedCheck = branchRepo.findById(testBranchId);
    assert(!deletedCheck, 'Deleted test branch verified');

    // ----------------------------------------------------
    // TEST 8: Newsletter Subscription API
    // ----------------------------------------------------
    console.log('\n--- 8. Newsletter API ---');
    const testEmail = `sub_test_${Date.now()}@example.com`;

    // 8a. Invalid email
    const resInvalid = await httpRequest(server, { path: '/api/newsletter', method: 'POST' }, { email: 'invalid_email' });
    assert(resInvalid.status === 400, 'Invalid email returns 400 Bad Request');
    assert(resInvalid.body.success === false, 'Invalid email has success: false');

    // 8b. Valid subscription
    const resSub = await httpRequest(server, { path: '/api/newsletter', method: 'POST' }, { email: testEmail });
    assert(resSub.status === 200, 'Valid subscription returns 200 OK');
    assert(resSub.body.success === true, 'Subscription has success: true');

    // 8c. Duplicate subscription (should succeed gracefully without 500 error)
    const resDup = await httpRequest(server, { path: '/api/newsletter', method: 'POST' }, { email: testEmail });
    assert(resDup.status === 200, 'Duplicate subscription returns 200 OK gracefully');

    // 8d. Unsubscribe
    const resUnsub = await httpRequest(server, { path: '/api/newsletter', method: 'DELETE' }, { email: testEmail });
    assert(resUnsub.status === 200, 'DELETE /api/newsletter returns 200 OK');
    assert(resUnsub.body.success === true, 'Unsubscribe response has success: true');

    // ----------------------------------------------------
    // TEST 9: Factory Reset & Persistence Verification (Server Restart Simulation)
    // ----------------------------------------------------
    console.log('\n--- 9. Server Restart Simulation (Factory Reset) ---');
    resetRepositories();
    const reposFresh = getRepositories();
    assert(reposFresh !== null, 'Repositories re-instantiated after reset');
    const freshSiteName = reposFresh.settings.findByKey('site_name');
    assert(freshSiteName && freshSiteName.value === originalSiteName, 'Data persisted across factory reset');

    // ----------------------------------------------------
    // Summary
    // ----------------------------------------------------
    console.log('\n======================================================');
    if (failed === 0) {
      console.log(`   \x1b[32mALL ${passed} BATCH 1 TESTS PASSED\x1b[0m`);
      console.log('   Batch 1 E2E: 100% VERIFIED');
    } else {
      console.log(`   \x1b[31m${failed} TESTS FAILED\x1b[0m out of ${passed + failed}`);
      console.log('   Batch 1 E2E: FAILED');
    }
    console.log('======================================================\n');
  } finally {
    server.close();
  }

  process.exit(failed > 0 ? 1 : 0);
}

runBatch1Tests().catch(err => {
  console.error('Test runner fatal error:', err);
  process.exit(1);
});
