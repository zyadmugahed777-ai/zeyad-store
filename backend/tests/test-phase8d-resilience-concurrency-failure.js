/**
 * Zeyad For Business — Phase 8D: Script 4
 * Rollback Readiness, Failure Injection, and Production Concurrency Simulation
 */

const { Pool } = require('pg');
const { getRepositories, setRepositoryAdapter, resetRepositories, getActiveAdapterType } = require('../repositories');
const { getPgConfig, getPgPool, closePgPool } = require('../config/pg-database');
const { currencyService } = require('../services/currency-service');

let passed = 0;
let failed = 0;

function check(condition, message) {
  if (condition) {
    console.log(`  \x1b[32m✔ PASS\x1b[0m: ${message}`);
    passed++;
  } else {
    console.error(`  \x1b[31m✖ FAIL\x1b[0m: ${message}`);
    failed++;
  }
}

async function runResilienceAndConcurrencySuite() {
  console.log('\n======================================================');
  console.log('   PHASE 8D: WORKSTREAM 8 & 9 & 10 AUDIT SUITE');
  console.log('   Rollback Readiness, Failure Injection & Concurrency');
  console.log('======================================================\n');

  try {
    // =========================================================================
    // WORKSTREAM 8: ROLLBACK READINESS (POSTGRESQL -> SQLITE)
    // =========================================================================
    console.log('--- Workstream 8: Rollback Readiness ---');

    // 8.1 Start on PostgreSQL Adapter
    setRepositoryAdapter('postgres');
    check(getActiveAdapterType() === 'postgres', 'Application operating on PostgreSQL Adapter');
    const pProd = await getRepositories().products.findById(1);
    check(pProd && Number(pProd.id) === 1, 'PostgreSQL read operation succeeded');

    // 8.2 Simulate failure condition triggering adapter fallback/rollback
    console.log('Simulating infrastructure trigger requiring rollback to SQLite...');
    resetRepositories(); // Revert to Canonical SQLite
    check(getActiveAdapterType() === 'sqlite', 'Adapter cleanly rolled back to Canonical SQLite');

    // 8.3 Verify SQLite functions perfectly post-rollback
    const sProd = getRepositories().products.findById(1);
    check(sProd && Number(sProd.id) === 1, 'SQLite canonical read operation succeeded post-rollback');
    check(sProd.title === pProd.title, 'Data integrity preserved identically across rollback boundary');

    // 8.4 Perform a complete cart lifecycle on SQLite post-rollback
    const testGuestRollback = 'rb_guest_' + Date.now();
    getRepositories().carts.ensureGuestSession(testGuestRollback);
    const rbCartId = getRepositories().carts.createCart(null, testGuestRollback);
    getRepositories().carts.addItem(rbCartId, '1', 1, 1, 3, 'Default', null);
    const rbItems = getRepositories().carts.findCartItems(rbCartId);
    check(rbItems.length === 1 && rbItems[0].quantity === 3, 'Full cart operations functional on SQLite after rollback');
    getRepositories().carts.clearCartById(rbCartId);

    // =========================================================================
    // WORKSTREAM 9: FAILURE INJECTION & TRANSACTION RECOVERY
    // =========================================================================
    console.log('\n--- Workstream 9: Failure Injection ---');
    setRepositoryAdapter('postgres');
    const pool = getPgPool();

    // 9.1 Injected Transaction Abort during Order Creation
    const testOrderId = 'FAIL-INJ-' + Date.now();
    let txThrew = false;
    try {
      await getRepositories().tx.run(async (client) => {
        // Step 1: Insert Order
        await client.query(`
          INSERT INTO orders (order_id, subtotal, total, currency, status, created_at, updated_at)
          VALUES ($1, 500, 500, 'SAR', 'pending', NOW(), NOW())
        `, [testOrderId]);

        // Step 2: Insert Item
        await client.query(`
          INSERT INTO order_items (order_id, product_id, product_title, price, quantity, total)
          VALUES ((SELECT id FROM orders WHERE order_id = $1), '1', 'Test Product', 500, 1, 500)
        `, [testOrderId]);

        // Step 3: INJECT FORCED FATAL ERROR before payment
        throw new Error('FATAL_INJECTED_PAYMENT_GATEWAY_CRASH');
      });
    } catch (err) {
      if (err.message === 'FATAL_INJECTED_PAYMENT_GATEWAY_CRASH') {
        txThrew = true;
      }
    }

    check(txThrew, 'Injected transaction failure correctly caught');

    // Verify 0 orphan orders or items exist in DB
    const orphanOrders = (await pool.query('SELECT COUNT(*) as c FROM orders WHERE order_id = $1', [testOrderId])).rows[0].c;
    const orphanItems = (await pool.query("SELECT COUNT(*) as c FROM order_items WHERE product_title = 'Test Product' AND total = 500")).rows[0].c;

    check(Number(orphanOrders) === 0, `Atomicity guaranteed: 0 orphan orders committed (got: ${orphanOrders})`);
    check(Number(orphanItems) === 0, `Atomicity guaranteed: 0 orphan order items committed (got: ${orphanItems})`);

    // 9.2 Connection Pool Exhaustion & Queue Resilience
    console.log('Testing Connection Pool exhaustion handling...');
    const poolConfig = getPgConfig();
    const stressPool = new Pool({
      host: poolConfig.host,
      port: poolConfig.port,
      user: poolConfig.user,
      password: poolConfig.password,
      database: poolConfig.database,
      max: 5, // Constrain to 5 connections
      connectionTimeoutMillis: 3000
    });

    try {
      // Launch 25 concurrent queries through a 5-connection pool
      const queryPromises = Array.from({ length: 25 }).map((_, idx) => {
        return stressPool.query('SELECT $1::INT as idx, pg_sleep(0.02)', [idx]);
      });
      const stressResults = await Promise.all(queryPromises);
      check(stressResults.length === 25, `Pool queued and successfully fulfilled all 25 queries under 5x connection saturation`);
    } finally {
      await stressPool.end();
    }

    // =========================================================================
    // WORKSTREAM 10: CONCURRENCY PRODUCTION SIMULATION
    // =========================================================================
    console.log('\n--- Workstream 10: Production Concurrency Simulation ---');

    // 10.1 Coupon Concurrency (max_uses = 10 with 100 concurrent requests)
    const couponCode = 'CONCUR-PROD-100-' + Date.now();
    const couponInsertRes = await pool.query(`
      INSERT INTO coupons (code, discount_type, discount_value, min_order, max_uses, used_count, is_active, scope, created_at, updated_at)
      VALUES ($1, 'percentage', 20.00, 100.00, 10, 0, TRUE, 'public', NOW(), NOW())
      RETURNING id
    `, [couponCode]);
    const couponId = couponInsertRes.rows[0].id;

    console.log(`Firing 100 concurrent redemption requests against coupon (max_uses = 10)...`);
    const couponPromises = Array.from({ length: 100 }).map(() => {
      return getRepositories().coupons.incrementUsage(couponId);
    });

    const couponResults = await Promise.all(couponPromises);
    const successes = couponResults.filter(r => r === true).length;
    const rejections = couponResults.filter(r => r === false).length;

    const finalCouponRow = (await pool.query('SELECT used_count, max_uses FROM coupons WHERE id = $1', [couponId])).rows[0];

    check(successes === 10, `Exactly 10 redemptions succeeded out of 100 concurrent requests (got: ${successes})`);
    check(rejections === 90, `Exactly 90 redemptions rejected (got: ${rejections})`);
    check(Number(finalCouponRow.used_count) === 10, `Database used_count strictly locked at 10 (got: ${finalCouponRow.used_count})`);

    // Clean up test coupon
    await pool.query('DELETE FROM coupons WHERE id = $1', [couponId]);

    // 10.2 Concurrent Cart Operations
    const guestConcur = 'guest_concur_prod_' + Date.now();
    await getRepositories().carts.ensureGuestSession(guestConcur);
    const concurCartId = await getRepositories().carts.createCart(null, guestConcur);

    // Concurrent add items
    const cartPromises = [1, 2, 3, 4, 5].map(pid => {
      return getRepositories().carts.addItem(concurCartId, String(pid), pid, pid, 1, 'Color-' + pid, null);
    });
    await Promise.all(cartPromises);

    const cItems = await getRepositories().carts.findCartItems(concurCartId);
    check(cItems.length === 5, `Concurrent cart additions committed all 5 distinct items without deadlocks (got: ${cItems.length})`);
    await getRepositories().carts.clearCartById(concurCartId);

    // 10.3 Concurrent Session Writes
    const sidPrefix = 'sess_concur_' + Date.now();
    const sessionPromises = Array.from({ length: 20 }).map((_, i) => {
      return getRepositories().sessions.set(`${sidPrefix}_${i}`, { user: `User_${i}`, role: 'customer' }, 1800);
    });
    await Promise.all(sessionPromises);

    const checkSessPromises = Array.from({ length: 20 }).map((_, i) => {
      return getRepositories().sessions.get(`${sidPrefix}_${i}`);
    });
    const retrievedSess = await Promise.all(checkSessPromises);
    const validSessCount = retrievedSess.filter(s => s && s.role === 'customer').length;
    check(validSessCount === 20, `All 20 concurrent session writes/reads persisted cleanly`);

    // Cleanup sessions
    await Promise.all(Array.from({ length: 20 }).map((_, i) => getRepositories().sessions.destroy(`${sidPrefix}_${i}`)));

    console.log('\n======================================================');
    if (failed === 0) {
      console.log(`   \x1b[32mALL ${passed} RESILIENCE, FAILURE & CONCURRENCY CHECKS PASSED (100%)\x1b[0m`);
    } else {
      console.log(`   \x1b[31m${failed} CHECKS FAILED out of ${passed + failed}\x1b[0m`);
    }
    console.log('======================================================\n');

    return failed === 0;
  } finally {
    resetRepositories();
    await closePgPool();
  }
}

if (require.main === module) {
  runResilienceAndConcurrencySuite()
    .then(ok => process.exit(ok ? 0 : 1))
    .catch(err => {
      console.error('Suite Error:', err);
      process.exit(1);
    });
}

module.exports = { runResilienceAndConcurrencySuite };
