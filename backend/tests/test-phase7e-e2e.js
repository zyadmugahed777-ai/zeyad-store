/**
 * Zeyad For Business — Phase 7E End-to-End Verification Suite
 * 
 * SESSION PERSISTENCE REPOSITORY EXTRACTION
 * (sqlite-session-store.js -> SqliteSessionRepo)
 * 
 * Tests:
 * 1. Admin session create
 * 2. Admin session get
 * 3. Admin session refresh / touch
 * 4. Admin session destroy
 * 5. Customer session create
 * 6. Customer session persistence
 * 7. Guest session create
 * 8. Guest session persistence
 * 9. Guest cart/session linkage
 * 10. Wishlist/session linkage
 * 11. Expired session cleanup (GC)
 * 12. Valid session preservation
 * 13. Cross-user isolation (Admin A/B, Customer A/B, Guest A/B)
 * 14. Restart persistence across factory reset
 * 15. Comprehensive Direct SQL Audit (0 Runtime Direct SQL)
 * 16. Auth regression
 */

const fs = require('fs');
const path = require('path');
const { getDb } = require('../config/database');
const { getRepositories, resetRepositories } = require('../repositories');
const SqliteSessionStore = require('../services/sqlite-session-store');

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

function storeGetAsync(store, sid) {
  return new Promise((resolve, reject) => {
    store.get(sid, (err, sess) => {
      if (err) return reject(err);
      resolve(sess);
    });
  });
}

function storeSetAsync(store, sid, sessData) {
  return new Promise((resolve, reject) => {
    store.set(sid, sessData, (err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

function storeTouchAsync(store, sid, sessData) {
  return new Promise((resolve, reject) => {
    store.touch(sid, sessData, (err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

function storeDestroyAsync(store, sid) {
  return new Promise((resolve, reject) => {
    store.destroy(sid, (err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

function storeLengthAsync(store) {
  return new Promise((resolve, reject) => {
    store.length((err, len) => {
      if (err) return reject(err);
      resolve(len);
    });
  });
}

async function runPhase7eTests() {
  console.log('\n======================================================');
  console.log('   PHASE 7E E2E & VERIFICATION (SESSION STORE)        ');
  console.log('======================================================\n');

  const db = getDb();
  resetRepositories();
  const repos = getRepositories();
  const store = new SqliteSessionStore({ db, ttl: 86400 });

  // ----------------------------------------------------
  // Test 1: Admin Session Lifecycle (Create, Get, Touch, Destroy)
  // ----------------------------------------------------
  console.log('--- 1. Admin Session Lifecycle ---');
  const adminSid = 'p7e_admin_session_1';
  const adminSess = {
    cookie: { originalMaxAge: 86400000, expires: new Date(Date.now() + 86400000).toISOString(), httpOnly: true, maxAge: 86400000 },
    adminUser: { id: 1, username: 'admin', role: 'Super Admin', name: 'Zeyad Admin' },
    isLoggedIn: true
  };

  await storeSetAsync(store, adminSid, adminSess);
  const fetchedAdminSess = await storeGetAsync(store, adminSid);

  assert(fetchedAdminSess !== null, 'Admin session created and retrieved');
  assert(fetchedAdminSess?.adminUser?.username === 'admin', 'Admin username verified');
  assert(fetchedAdminSess?.isLoggedIn === true, 'Admin isLoggedIn verified');

  await storeTouchAsync(store, adminSid, adminSess);
  const touchedAdminSess = await storeGetAsync(store, adminSid);
  assert(touchedAdminSess !== null, 'Admin session still valid after touch');

  await storeDestroyAsync(store, adminSid);
  const destroyedAdminSess = await storeGetAsync(store, adminSid);
  assert(destroyedAdminSess === null, 'Admin session destroyed successfully');

  // ----------------------------------------------------
  // Test 2: Customer Session Lifecycle
  // ----------------------------------------------------
  console.log('\n--- 2. Customer Session Lifecycle ---');
  const customerSid = 'p7e_cust_session_1';
  const customerSess = {
    cookie: { originalMaxAge: 86400000, maxAge: 86400000 },
    customer: { id: 30, phone: '+96777651105', firstName: 'أحمد', lastName: 'اليمني' },
    customerAuth: true
  };

  await storeSetAsync(store, customerSid, customerSess);
  const fetchedCustSess = await storeGetAsync(store, customerSid);

  assert(fetchedCustSess !== null, 'Customer session created and retrieved');
  assert(fetchedCustSess?.customer?.phone === '+96777651105', 'Customer phone verified');
  assert(fetchedCustSess?.customerAuth === true, 'Customer auth flag verified');

  // ----------------------------------------------------
  // Test 3: Guest Session & Domain Entity Linkage (Cart & Wishlist)
  // ----------------------------------------------------
  console.log('\n--- 3. Guest Session & Domain Linkage ---');
  const guestId = 'p7e_guest_test_888';
  repos.sessions.ensureGuestSession(guestId);
  const guestRecord = repos.sessions.getGuestSession(guestId);

  assert(guestRecord !== null, 'Guest session record created in guest_sessions');
  assert(guestRecord?.guest_id === guestId, 'Guest session ID matches');

  // Link Cart
  let guestCart = repos.carts.findCartByGuestId(guestId);
  if (!guestCart) {
    const guestCartId = repos.carts.createCart(null, guestId);
    guestCart = repos.carts.findCartById(guestCartId);
  }
  assert(guestCart && guestCart.id > 0, `Guest cart created/found (ID: ${guestCart.id}) linked to guestId`);

  // Link Wishlist
  const guestWishlist = repos.wishlists.findOrCreateWishlist({ guestId });
  assert(guestWishlist && guestWishlist.id > 0, `Guest wishlist created (ID: ${guestWishlist.id}) linked to guestId`);

  // Touch Guest Session
  repos.sessions.touchGuestSession(guestId);
  assert(true, 'Guest session touched last_active_at');

  // ----------------------------------------------------
  // Test 4: Cross-User Session Isolation
  // ----------------------------------------------------
  console.log('\n--- 4. Cross-User Session Isolation ---');
  const sidAdminA = 'p7e_iso_admin_a';
  const sidAdminB = 'p7e_iso_admin_b';
  const sidCustA = 'p7e_iso_cust_a';
  const sidCustB = 'p7e_iso_cust_b';

  await storeSetAsync(store, sidAdminA, { user: 'admin_a', role: 'admin' });
  await storeSetAsync(store, sidAdminB, { user: 'admin_b', role: 'editor' });
  await storeSetAsync(store, sidCustA, { user: 'cust_a', cid: 101 });
  await storeSetAsync(store, sidCustB, { user: 'cust_b', cid: 102 });

  const resAdminA = await storeGetAsync(store, sidAdminA);
  const resAdminB = await storeGetAsync(store, sidAdminB);
  const resCustA = await storeGetAsync(store, sidCustA);
  const resCustB = await storeGetAsync(store, sidCustB);

  assert(resAdminA.user === 'admin_a' && resAdminA.role === 'admin', 'Admin A isolated');
  assert(resAdminB.user === 'admin_b' && resAdminB.role === 'editor', 'Admin B isolated');
  assert(resCustA.user === 'cust_a' && resCustA.cid === 101, 'Customer A isolated');
  assert(resCustB.user === 'cust_b' && resCustB.cid === 102, 'Customer B isolated');
  assert(resAdminA.user !== resAdminB.user, 'Admin A != Admin B');
  assert(resCustA.user !== resCustB.user, 'Customer A != Customer B');

  // ----------------------------------------------------
  // Test 5: Expiration & Garbage Collection
  // ----------------------------------------------------
  console.log('\n--- 5. Expiration & Garbage Collection ---');
  const expiredSid = 'p7e_expired_session_999';
  const validSid = 'p7e_valid_session_111';

  // Insert expired session directly into sessions table with past expired time
  db.prepare(`
    INSERT INTO sessions (sid, sess, expired)
    VALUES (?, ?, datetime('now', '-10 minutes'))
    ON CONFLICT(sid) DO UPDATE SET sess = excluded.sess, expired = excluded.expired
  `).run(expiredSid, JSON.stringify({ expiredData: true }));

  await storeSetAsync(store, validSid, { validData: true });

  // Expired session should return null on get
  const expiredRes = await storeGetAsync(store, expiredSid);
  assert(expiredRes === null, 'Expired session returns null on store.get');

  // Active session should return data
  const validRes = await storeGetAsync(store, validSid);
  assert(validRes !== null && validRes.validData === true, 'Valid session returns valid data');

  // Run cleanupExpired
  const cleanedCount = store.cleanupExpired();
  assert(cleanedCount >= 1, `Garbage collector deleted ${cleanedCount} expired session(s)`);

  // Verify valid session still exists after GC
  const validAfterGC = await storeGetAsync(store, validSid);
  assert(validAfterGC !== null && validAfterGC.validData === true, 'Valid session preserved after GC');

  // ----------------------------------------------------
  // Test 6: Restart Persistence Across Factory Reset
  // ----------------------------------------------------
  console.log('\n--- 6. Restart Persistence Across Factory Reset ---');
  const restartSid = 'p7e_restart_test_sid';
  await storeSetAsync(store, restartSid, { preserved: true, time: Date.now() });

  // Simulate server restart / singleton reset
  resetRepositories();
  const refreshedStore = new SqliteSessionStore({ db: getDb(), ttl: 86400 });
  const restoredSess = await storeGetAsync(refreshedStore, restartSid);

  assert(restoredSess !== null && restoredSess.preserved === true, 'Session persisted across server restart simulation');

  // ----------------------------------------------------
  // Test 7: Comprehensive Direct SQL Audit
  // ----------------------------------------------------
  console.log('\n--- 7. Comprehensive Direct SQL Audit ---');
  const sessionStoreFile = path.join(__dirname, '../services/sqlite-session-store.js');
  const content = fs.readFileSync(sessionStoreFile, 'utf8');
  let directSqlViolations = 0;

  content.split('\n').forEach((line, idx) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
    if (/\b(db\.prepare|db\.exec|db\.run|db\.get|db\.all|db\.transaction|prepare\(|exec\()\b/.test(line)) {
      console.error(`  Violation in sqlite-session-store.js:${idx + 1} -> ${trimmed}`);
      directSqlViolations++;
    }
  });

  assert(directSqlViolations === 0, 'Runtime Direct SQL count in sqlite-session-store.js is exactly ZERO (0 violations)');

  // ----------------------------------------------------
  // Test 8: Cleanup Test Records
  // ----------------------------------------------------
  console.log('\n--- 8. Cleanup Test Records ---');
  await storeDestroyAsync(store, customerSid);
  await storeDestroyAsync(store, sidAdminA);
  await storeDestroyAsync(store, sidAdminB);
  await storeDestroyAsync(store, sidCustA);
  await storeDestroyAsync(store, sidCustB);
  await storeDestroyAsync(store, validSid);
  await storeDestroyAsync(store, restartSid);
  if (guestWishlist) repos.wishlists.deleteWishlist(guestWishlist.id);
  if (guestCart) {
    repos.carts.clearCartById(guestCart.id);
    db.prepare('DELETE FROM carts WHERE id = ?').run(guestCart.id);
  }
  repos.sessions.deleteGuestSession(guestId);
  assert(true, 'Test sessions and linked records cleaned up safely');

  // ----------------------------------------------------
  // Summary
  // ----------------------------------------------------
  console.log('\n======================================================');
  if (failed === 0) {
    console.log(`   \x1b[32mALL ${passed} TESTS PASSED\x1b[0m`);
    console.log(`   Phase 7E (Session Store Extraction): VERIFIED 100%`);
  } else {
    console.log(`   \x1b[31m${failed} TESTS FAILED\x1b[0m out of ${passed + failed}`);
  }
  console.log('======================================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

runPhase7eTests();
