/**
 * Zeyad For Business — Phase 8B: Critical Behavioral Parity Test Suite
 * 
 * Explicitly tests:
 * 1. Pagination
 * 2. Filtering
 * 3. Search
 * 4. NULL handling
 * 5. BOOLEAN semantics
 * 6. Timestamps / UTC normalization
 * 7. UPSERT behavior
 * 8. Transactions
 * 9. Rollback
 * 10. Ordering
 * 11. Aggregate calculations
 */

const { getRepositories: getSqliteRepos } = require('../repositories');
const { getPgRepositories, resetPgRepositories } = require('../repositories/postgres');
const { getClient, closePgPool } = require('../config/pg-database');

// Direct SQLite instantiation (bypasses singleton to avoid conflict with DATABASE_TYPE=postgres)
const { getDb } = require('../config/database');
const { SqliteTransactionManager } = require('../repositories/transaction-manager');

function createDirectSqliteRepos() {
  const db = getDb();
  const SqliteSettingsRepo = require('../repositories/sqlite/settings-repo');
  const SqliteCategoryRepo = require('../repositories/sqlite/category-repo');
  const SqliteDepartmentRepo = require('../repositories/sqlite/department-repo');
  const SqliteProductRepo = require('../repositories/sqlite/product-repo');
  const SqliteCustomerRepo = require('../repositories/sqlite/customer-repo');
  const SqliteOrderRepo = require('../repositories/sqlite/order-repo');
  const SqliteCartRepo = require('../repositories/sqlite/cart-repo');
  const SqliteCouponRepo = require('../repositories/sqlite/coupon-repo');
  const SqliteNotificationRepo = require('../repositories/sqlite/notification-repo');
  const SqliteCustomerRequestRepo = require('../repositories/sqlite/customer-request-repo');
  const SqliteCmsRepo = require('../repositories/sqlite/cms-repo');
  const SqliteDeliveryRepo = require('../repositories/sqlite/delivery-repo');
  const SqliteAuthRepo = require('../repositories/sqlite/auth-repo');
  const SqliteAiRepo = require('../repositories/sqlite/ai-repo');
  const SqliteBranchRepo = require('../repositories/sqlite/branch-repo');
  const SqliteBannerRepo = require('../repositories/sqlite/banner-repo');
  const SqliteOfferRepo = require('../repositories/sqlite/offer-repo');
  const SqliteWishlistRepo = require('../repositories/sqlite/wishlist-repo');
  const SqliteSessionRepo = require('../repositories/sqlite/session-repo');

  return {
    settings: new SqliteSettingsRepo(db),
    branches: new SqliteBranchRepo(db),
    categories: new SqliteCategoryRepo(db),
    departments: new SqliteDepartmentRepo(db),
    products: new SqliteProductRepo(db),
    customers: new SqliteCustomerRepo(db),
    orders: new SqliteOrderRepo(db),
    carts: new SqliteCartRepo(db),
    coupons: new SqliteCouponRepo(db),
    notifications: new SqliteNotificationRepo(db),
    customerRequests: new SqliteCustomerRequestRepo(db),
    cms: new SqliteCmsRepo(db),
    delivery: new SqliteDeliveryRepo(db),
    auth: new SqliteAuthRepo(db),
    ai: new SqliteAiRepo(db),
    banners: new SqliteBannerRepo(db),
    offers: new SqliteOfferRepo(db),
    wishlists: new SqliteWishlistRepo(db),
    sessions: new SqliteSessionRepo(db),
    tx: new SqliteTransactionManager(db),
  };
}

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

async function runBehavioralParityTests() {
  console.log('\n======================================================');
  console.log('   PHASE 8B: CRITICAL BEHAVIORAL PARITY SUITE');
  console.log('======================================================\n');

  const sRepos = createDirectSqliteRepos();
  resetPgRepositories();
  const pRepos = getPgRepositories();

  try {
    // 1. Pagination Parity
    console.log('--- 1. Pagination Parity ---');
    const sPage1 = sRepos.products.findAdminList({}, 5, 0);
    const pPage1 = await pRepos.products.findAdminList({}, 5, 0);
    const sPage2 = sRepos.products.findAdminList({}, 5, 5);
    const pPage2 = await pRepos.products.findAdminList({}, 5, 5);

    assert(sPage1.length === pPage1.length && sPage1.length === 5, 'Page 1 length matches (5 items)');
    assert(sPage2.length === pPage2.length && sPage2.length === 5, 'Page 2 length matches (5 items)');
    assert(Number(sPage1[0].id) === Number(pPage1[0].id), 'Page 1 first item ID matches');
    assert(Number(sPage2[0].id) === Number(pPage2[0].id), 'Page 2 first item ID matches');
    assert(Number(sPage1[0].id) !== Number(sPage2[0].id), 'Page 1 and Page 2 are disjoint');

    // 2. Filtering Parity
    console.log('\n--- 2. Filtering Parity ---');
    const sActiveProds = sRepos.products.findAdminList({}, 10, 0);
    const pActiveProds = await pRepos.products.findAdminList({}, 10, 0);
    assert(sActiveProds.length === pActiveProds.length, `Admin products list count matches (${sActiveProds.length})`);

    const sCatProds = sRepos.products.findAdminList({ category: 1 }, 10, 0);
    const pCatProds = await pRepos.products.findAdminList({ category: 1 }, 10, 0);
    assert(sCatProds.length === pCatProds.length, `Category filter count matches (${sCatProds.length})`);

    // 3. Search Parity (Case-insensitive)
    console.log('\n--- 3. Search Parity ---');
    const sSearch = sRepos.products.findAdminList({ search: 'طاقة' }, 10, 0);
    const pSearch = await pRepos.products.findAdminList({ search: 'طاقة' }, 10, 0);
    assert(sSearch.length === pSearch.length, `Arabic keyword search count matches (${sSearch.length})`);

    const sSearchEng = sRepos.products.findAdminList({ search: 'solar' }, 10, 0);
    const pSearchEng = await pRepos.products.findAdminList({ search: 'solar' }, 10, 0);
    assert(sSearchEng.length === pSearchEng.length, `English keyword search count matches (${sSearchEng.length})`);

    // 4. NULL Handling Parity
    console.log('\n--- 4. NULL Handling Parity ---');
    const sNullCust = sRepos.customers.findById(99999999);
    const pNullCust = await pRepos.customers.findById(99999999);
    assert(sNullCust === null || sNullCust === undefined, 'Non-existent SQLite customer returns null/undefined');
    assert(pNullCust === null || pNullCust === undefined, 'Non-existent PostgreSQL customer returns null/undefined');

    const sNullProd = sRepos.products.findById(99999999);
    const pNullProd = await pRepos.products.findById(99999999);
    assert(!sNullProd && !pNullProd, 'Non-existent product returns null/undefined on both');

    // 5. BOOLEAN Semantics Parity
    console.log('\n--- 5. BOOLEAN Semantics Parity ---');
    const sActiveCoupon = sRepos.coupons.findByCode('E2E-PERCENT-10-1787445639346');
    const pActiveCoupon = await pRepos.coupons.findByCode('E2E-PERCENT-10-1787445639346');
    assert(Boolean(sActiveCoupon.is_active) === true, 'SQLite boolean is truthy');
    assert(pActiveCoupon.is_active === true || pActiveCoupon.is_active === 1, 'PostgreSQL boolean is true/1');

    // 6. Timestamps & UTC Normalization Parity
    console.log('\n--- 6. Timestamps & UTC Normalization Parity ---');
    const sSet = sRepos.settings.findByKey('site_name');
    const pSet = await pRepos.settings.findByKey('site_name');
    const sTime = new Date(sSet.updated_at.replace(' ', 'T') + 'Z').getTime();
    const pTime = new Date(pSet.updated_at).getTime();
    assert(Math.abs(sTime - pTime) < 1000, `Timestamp equivalence within 1s (diff=${Math.abs(sTime - pTime)}ms)`);

    // 7. UPSERT / Insert or Ignore Behavior
    console.log('\n--- 7. UPSERT Behavior ---');
    // Test guest session upsert/ensure
    const testGuestId = 'test_guest_parity_' + Date.now();
    sRepos.carts.ensureGuestSession(testGuestId);
    await pRepos.carts.ensureGuestSession(testGuestId);

    const client = await getClient();
    const pgGuest = await client.query('SELECT * FROM guest_sessions WHERE guest_id = $1', [testGuestId]);
    client.release();
    assert(pgGuest.rows.length === 1, 'Guest session upserted successfully in PG Shadow');

    // Re-upsert (should not throw duplicate key error)
    await pRepos.carts.ensureGuestSession(testGuestId);
    assert(true, 'Second ensureGuestSession idempotent call succeeded with 0 error');

    // 8. Transactions & Atomic Commit
    console.log('\n--- 8. Transactions & Atomic Commit ---');
    const testOrderNum = 'PARITY-TX-' + Date.now();
    let createdId = null;

    await pRepos.transactionManager.run(async (txClient) => {
      const res = await txClient.query(
        `INSERT INTO orders (order_id, customer_id, city, district, address_detail, payment_method, subtotal, shipping_fee, total, currency, status, created_at, updated_at)
         VALUES ($1, NULL, 'Sanaa', 'Hadda', 'Street 1', 'cash-on-delivery', 100.00, 10.00, 110.00, 'SAR', 'pending', NOW(), NOW())
         RETURNING id`,
        [testOrderNum]
      );
      createdId = res.rows[0].id;
      await txClient.query(
        `INSERT INTO order_items (order_id, product_title, quantity, price, total)
         VALUES ($1, 'Parity Test Item', 1, 100.00, 100.00)`,
        [createdId]
      );
    });

    const verifyClient = await getClient();
    const txVerify = await verifyClient.query('SELECT * FROM orders WHERE id = $1', [createdId]);
    const itemsVerify = await verifyClient.query('SELECT * FROM order_items WHERE order_id = $1', [createdId]);
    verifyClient.release();

    assert(txVerify.rows.length === 1, 'Transaction committed order record');
    assert(itemsVerify.rows.length === 1, 'Transaction committed order item record');

    // 9. Rollback on Failure
    console.log('\n--- 9. Rollback Parity ---');
    const failOrderNum = 'PARITY-FAIL-' + Date.now();
    let failedCleanly = false;

    try {
      await pRepos.transactionManager.run(async (txClient) => {
        await txClient.query(
          `INSERT INTO orders (order_id, customer_id, city, district, address_detail, payment_method, subtotal, shipping_fee, total, currency, status, created_at, updated_at)
           VALUES ($1, NULL, 'Sanaa', 'Hadda', 'Street 1', 'cash-on-delivery', 50.00, 5.00, 55.00, 'SAR', 'pending', NOW(), NOW())`,
          [failOrderNum]
        );
        // Inject intentional syntax / constraint error
        await txClient.query('INSERT INTO non_existent_table_for_rollback_test VALUES (1)');
      });
    } catch (e) {
      failedCleanly = true;
    }

    const rbClient = await getClient();
    const rbVerify = await rbClient.query('SELECT * FROM orders WHERE order_id = $1', [failOrderNum]);
    rbClient.release();

    assert(failedCleanly, 'Intentional error triggered catch block');
    assert(rbVerify.rows.length === 0, 'Rollback guaranteed 0 partial records in database');

    // Clean up test order
    if (createdId) {
      const delClient = await getClient();
      await delClient.query('DELETE FROM order_items WHERE order_id = $1', [createdId]);
      await delClient.query('DELETE FROM orders WHERE id = $1', [createdId]);
      delClient.release();
    }

    // 10. Ordering Parity
    console.log('\n--- 10. Ordering Parity ---');
    const sProvs = sRepos.delivery.findProvinces(false);
    const pProvs = await pRepos.delivery.findProvinces(false);
    let orderMatches = true;
    for (let i = 0; i < Math.min(sProvs.length, pProvs.length); i++) {
      if (Number(sProvs[i].id) !== Number(pProvs[i].id)) {
        orderMatches = false;
        break;
      }
    }
    assert(orderMatches && sProvs.length === pProvs.length, 'Order by sort_order, id preserved across all records');

    // 11. Aggregate Calculations Parity
    console.log('\n--- 11. Aggregate Calculations Parity ---');
    const sCouponStats = sRepos.coupons.getStats();
    const pCouponStats = await pRepos.coupons.getStats();
    assert(Number(sCouponStats.total) === Number(pCouponStats.total), `Coupon total count matches (${sCouponStats.total})`);
    assert(Number(sCouponStats.active) === Number(pCouponStats.active), `Active coupons match (${sCouponStats.active})`);
    assert(Number(sCouponStats.totalRedemptions) === Number(pCouponStats.totalRedemptions), `Total redemptions match (${sCouponStats.totalRedemptions})`);

    const sOrdersRev = sRepos.orders.getRevenueSummary();
    const pOrdersRev = await pRepos.orders.getRevenueSummary();
    assert(parseFloat(Number(sOrdersRev.total_sar || 0).toFixed(2)) === parseFloat(Number(pOrdersRev.total_sar || 0).toFixed(2)), `Total SAR revenue matches (${sOrdersRev.total_sar})`);
    assert(parseFloat(Number(sOrdersRev.total_native || 0).toFixed(2)) === parseFloat(Number(pOrdersRev.total_native || 0).toFixed(2)), `Total native revenue matches (${sOrdersRev.total_native})`);

    const sOrdersStats = sRepos.orders.getStats();
    const pOrdersStats = await pRepos.orders.getStats();
    assert(Number(sOrdersStats.totalOrders) === Number(pOrdersStats.totalOrders), `Total orders match (${sOrdersStats.totalOrders})`);

    console.log('\n======================================================');
    if (failed === 0) {
      console.log(`   \x1b[32mALL ${passed} CRITICAL BEHAVIORAL PARITY TESTS PASSED\x1b[0m`);
    } else {
      console.log(`   \x1b[31m${failed} BEHAVIORAL TESTS FAILED out of ${passed + failed}\x1b[0m`);
    }
    console.log('======================================================\n');

    return failed === 0;
  } finally {
    await closePgPool();
  }
}

if (require.main === module) {
  runBehavioralParityTests()
    .then(ok => process.exit(ok ? 0 : 1))
    .catch(err => {
      console.error('Parity Test Error:', err);
      process.exit(1);
    });
}

module.exports = { runBehavioralParityTests };
