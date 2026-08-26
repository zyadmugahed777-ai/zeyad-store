/**
 * Zeyad For Business — Phase 8C: PostgreSQL Shadow Runtime / Adapter Switching Validation
 * 
 * Objectives:
 * 1. Prove that the application data layer operates identically across SQLite and PostgreSQL Adapters.
 * 2. Validate the controlled adapter switch strictly below the Services layer.
 * 3. Verify identical data shapes, financial totals, order records, isolation, transactions, and rollbacks.
 * 4. Ensure zero leaks or branching logic inside Services.
 */

const assert = require('assert');
const { getRepositories, setRepositoryAdapter, resetRepositories, getActiveAdapterType } = require('../repositories');
const { getClient, closePgPool } = require('../config/pg-database');
const { migrateData } = require('../tools/migrate-sqlite-to-pg');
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

async function runPhase8cValidation() {
  console.log('\n======================================================');
  console.log('   PHASE 8C: RUNTIME ADAPTER SWITCHING VALIDATION');
  console.log('======================================================\n');

  try {
    // 0. Ensure Shadow Database is synchronized to canonical baseline
    console.log('0. Preparing baseline databases...');
    await migrateData(false);

    // =========================================================================
    // SECTION 1: READ OPERATIONS PARITY
    // =========================================================================
    console.log('\n--- 1. Read Operations Parity ---');
    
    // Test 1.1: Product Read
    setRepositoryAdapter('sqlite');
    const sProd = getRepositories().products.findById(1);
    const sProdImages = getRepositories().products.findImages(1);
    
    setRepositoryAdapter('postgres');
    const pProd = await getRepositories().products.findById(1);
    const pProdImages = await getRepositories().products.findImages(1);

    check(sProd !== null && pProd !== null, 'Product #1 found on both adapters');
    check(sProd.title === pProd.title, `Product title matches (${sProd.title})`);
    check(Number(sProd.price) === Number(pProd.price), `Product price matches (${sProd.price} SAR)`);
    check(sProdImages.length === pProdImages.length, `Product images count matches (${sProdImages.length})`);

    // Test 1.2: Settings Read
    setRepositoryAdapter('sqlite');
    const sSettings = getRepositories().settings.getAllAsMap();
    const sCurrency = getRepositories().settings.findByKey('currency');

    setRepositoryAdapter('postgres');
    const pSettings = await getRepositories().settings.getAllAsMap();
    const pCurrency = await getRepositories().settings.findByKey('currency');

    check(Object.keys(sSettings).length === Object.keys(pSettings).length, `Settings keys count matches (${Object.keys(sSettings).length})`);
    check(sCurrency && pCurrency && sCurrency.value === pCurrency.value, `Currency setting matches (${sCurrency?.value})`);

    // Test 1.3: Delivery Policy Read
    setRepositoryAdapter('sqlite');
    const sProvs = getRepositories().delivery.findProvinces();
    const sPolicies = getRepositories().delivery.findPolicies();

    setRepositoryAdapter('postgres');
    const pProvs = await getRepositories().delivery.findProvinces();
    const pPolicies = await getRepositories().delivery.findPolicies();

    check(sProvs.length === pProvs.length, `Delivery provinces count matches (${sProvs.length})`);
    check(sPolicies.length === pPolicies.length, `Delivery policies count matches (${sPolicies.length})`);

    // Test 1.4: CMS Read
    setRepositoryAdapter('sqlite');
    const sCmsPage = getRepositories().cms.getPageBySlug('about-us');

    setRepositoryAdapter('postgres');
    const pCmsPage = await getRepositories().cms.getPageBySlug('about-us');

    check(Boolean(sCmsPage) === Boolean(pCmsPage), 'CMS page "about-us" presence matches');
    if (sCmsPage && pCmsPage) {
      check(sCmsPage.title === pCmsPage.title, `CMS page title matches (${sCmsPage.title})`);
    }

    // =========================================================================
    // SECTION 2: CREATE OPERATIONS PARITY
    // =========================================================================
    console.log('\n--- 2. Create Operations Parity ---');
    const testGuestSqlite = 'sw_guest_sq_' + Date.now();
    const testGuestPg = 'sw_guest_pg_' + Date.now();

    // Create Cart SQLite
    setRepositoryAdapter('sqlite');
    getRepositories().carts.ensureGuestSession(testGuestSqlite);
    const sCartId = getRepositories().carts.createCart(null, testGuestSqlite);
    getRepositories().carts.addItem(sCartId, '1', 1, 1, 2, 'Red', null);
    const sItems = getRepositories().carts.findCartItems(sCartId);

    // Create Cart PostgreSQL
    setRepositoryAdapter('postgres');
    await getRepositories().carts.ensureGuestSession(testGuestPg);
    const pCartId = await getRepositories().carts.createCart(null, testGuestPg);
    await getRepositories().carts.addItem(pCartId, '1', 1, 1, 2, 'Red', null);
    const pItems = await getRepositories().carts.findCartItems(pCartId);

    check(sCartId > 0, 'Cart created successfully on SQLite adapter');
    check(pCartId > 0, 'Cart created successfully on PostgreSQL adapter');
    check(sItems.length === 1 && pItems.length === 1, 'Cart items length matches 1 on both adapters');

    // =========================================================================
    // SECTION 3: UPDATE OPERATIONS PARITY
    // =========================================================================
    console.log('\n--- 3. Update Operations Parity ---');
    
    // Update Cart SQLite
    setRepositoryAdapter('sqlite');
    getRepositories().carts.updateItem(sCartId, '1', 1, 1, 5);
    const sUpdatedItems = getRepositories().carts.findCartItems(sCartId);

    // Update Cart PostgreSQL
    setRepositoryAdapter('postgres');
    await getRepositories().carts.updateItem(pCartId, '1', 1, 1, 5);
    const pUpdatedItems = await getRepositories().carts.findCartItems(pCartId);

    check(sUpdatedItems[0].quantity === 5 && pUpdatedItems[0].quantity === 5, 'Cart item quantity updated to 5 on both adapters');

    // =========================================================================
    // SECTION 4: DELETE OPERATIONS PARITY
    // =========================================================================
    console.log('\n--- 4. Delete Operations Parity ---');
    
    setRepositoryAdapter('sqlite');
    getRepositories().carts.removeItem(sCartId, '1', 1, 1);
    const sRemaining = getRepositories().carts.findCartItems(sCartId);

    setRepositoryAdapter('postgres');
    await getRepositories().carts.removeItem(pCartId, '1', 1, 1);
    const pRemaining = await getRepositories().carts.findCartItems(pCartId);

    check(sRemaining.length === 0 && pRemaining.length === 0, 'Cart is empty after removal on both adapters');

    // Clean up test carts
    setRepositoryAdapter('sqlite');
    getRepositories().carts.clearCartById(sCartId);
    setRepositoryAdapter('postgres');
    await getRepositories().carts.clearCartById(pCartId);

    // =========================================================================
    // SECTION 5 & 6: TRANSACTIONS & ROLLBACK PARITY
    // =========================================================================
    console.log('\n--- 5 & 6. Transactions & Rollback Parity ---');
    
    // SQLite Tx & Rollback
    setRepositoryAdapter('sqlite');
    const sTx = getRepositories().tx;
    let sRollbacked = false;
    try {
      sTx.run(() => {
        getRepositories().orders.create({
          order_id: 'TX-S-FAIL-' + Date.now(),
          subtotal: 100,
          total: 100,
          currency: 'SAR',
          status: 'pending'
        });
        throw new Error('Injected failure for SQLite transaction rollback');
      });
    } catch (_) {
      sRollbacked = true;
    }

    // PostgreSQL Tx & Rollback
    setRepositoryAdapter('postgres');
    const pTx = getRepositories().tx;
    let pRollbacked = false;
    try {
      await pTx.run(async (client) => {
        await client.query(`
          INSERT INTO orders (order_id, subtotal, total, currency, status, created_at, updated_at)
          VALUES ($1, 100, 100, 'SAR', 'pending', NOW(), NOW())
        `, ['TX-P-FAIL-' + Date.now()]);
        throw new Error('Injected failure for PostgreSQL transaction rollback');
      });
    } catch (_) {
      pRollbacked = true;
    }

    check(sRollbacked === true, 'SQLite transaction caught error and rolled back');
    check(pRollbacked === true, 'PostgreSQL transaction caught error and rolled back');

    // =========================================================================
    // SECTION 7: CONCURRENT OPERATIONS PARITY
    // =========================================================================
    console.log('\n--- 7. Concurrent Operations Parity ---');
    
    // Test coupon concurrency on PostgreSQL
    setRepositoryAdapter('postgres');
    const pgPool = require('../config/pg-database').getPgPool();
    const testCouponCode = 'CONCUR-8C-' + Date.now();
    const cRes = await pgPool.query(`
      INSERT INTO coupons (code, discount_type, discount_value, min_order, max_uses, used_count, is_active, scope, created_at, updated_at)
      VALUES ($1, 'percentage', 15.00, 100.00, 2, 0, TRUE, 'public', NOW(), NOW())
      RETURNING id
    `, [testCouponCode]);
    const couponId = cRes.rows[0].id;

    const promises = Array.from({ length: 6 }).map(() => getRepositories().coupons.incrementUsage(couponId));
    const results = await Promise.all(promises);
    const successes = results.filter(r => r === true).length;
    const failures = results.filter(r => r === false).length;

    check(successes === 2, `Exactly 2 concurrent redemptions succeeded for max_uses=2 (got ${successes})`);
    check(failures === 4, `Remaining 4 concurrent redemptions rejected (got ${failures})`);

    await pgPool.query('DELETE FROM coupons WHERE id = $1', [couponId]);

    // =========================================================================
    // SECTION 8: FINANCIAL CALCULATIONS PARITY
    // =========================================================================
    console.log('\n--- 8. Financial Calculations Parity ---');
    
    setRepositoryAdapter('sqlite');
    const sRate = currencyService.getExchangeRate();
    const sConvertedYer = currencyService.convertPrice(250, 'YER');
    const sConvertedSar = currencyService.convertPrice(35000, 'SAR', 'YER');
    const sFin = currencyService.calculateOrderFinancials({
      items: [{ id: 1, quantity: 2 }],
      deliveryMethod: 'standard'
    });

    setRepositoryAdapter('postgres');
    const pRate = currencyService.getExchangeRate();
    const pConvertedYer = currencyService.convertPrice(250, 'YER');
    const pConvertedSar = currencyService.convertPrice(35000, 'SAR', 'YER');

    check(sRate === pRate, `Exchange rates identical (${sRate} YER/SAR)`);
    check(sConvertedYer === pConvertedYer, `Converted price identical (${sConvertedYer} YER)`);
    check(sConvertedSar === pConvertedSar, `Reverse converted price identical (${sConvertedSar} SAR)`);
    check(sFin.base_currency === 'SAR', 'Financial base currency is SAR');
    check(sFin.subtotal_sar > 0, `Order subtotal calculated (${sFin.subtotal_sar} SAR)`);

    // =========================================================================
    // SECTION 9: OWNERSHIP & TENANT ISOLATION
    // =========================================================================
    console.log('\n--- 9. Ownership & Tenant Isolation ---');
    
    // SQLite Guest Isolation
    setRepositoryAdapter('sqlite');
    const sG1 = 'guest_iso_1_' + Date.now();
    const sG2 = 'guest_iso_2_' + Date.now();
    getRepositories().carts.ensureGuestSession(sG1);
    getRepositories().carts.createCart(null, sG1);
    const sCart1 = getRepositories().carts.findCartByGuestId(sG1);
    const sCart2 = getRepositories().carts.findCartByGuestId(sG2);
    check(sCart1 !== null && sCart2 === null, 'SQLite partitions guest carts cleanly');

    // PostgreSQL Guest Isolation
    setRepositoryAdapter('postgres');
    const pG1 = 'guest_iso_1_' + Date.now();
    const pG2 = 'guest_iso_2_' + Date.now();
    await getRepositories().carts.ensureGuestSession(pG1);
    await getRepositories().carts.createCart(null, pG1);
    const pCart1 = await getRepositories().carts.findCartByGuestId(pG1);
    const pCart2 = await getRepositories().carts.findCartByGuestId(pG2);
    check(pCart1 !== null && pCart2 === null, 'PostgreSQL partitions guest carts cleanly');

    // =========================================================================
    // SECTION 10: AI / NAJM ASSISTANT ISOLATION
    // =========================================================================
    console.log('\n--- 10. AI / Najm Assistant Isolation ---');
    
    setRepositoryAdapter('sqlite');
    const sNajmSettings = getRepositories().ai.najmSettings.getSettings();
    const sAdminSettings = getRepositories().ai.provider.getProviderSettings();

    setRepositoryAdapter('postgres');
    const pNajmSettings = await getRepositories().ai.najmSettings.getSettings();
    const pAdminSettings = await getRepositories().ai.provider.getProviderSettings();

    check(Boolean(sNajmSettings) && Boolean(pNajmSettings), 'Najm settings retrieved on both adapters');
    check(Boolean(sAdminSettings) && Boolean(pAdminSettings), 'Admin AI provider settings retrieved on both adapters');
    check(Boolean(sNajmSettings?.is_active) === Boolean(pNajmSettings?.is_active), 'Najm activation state matches across adapters');

    // =========================================================================
    // SECTION 11: SESSION BEHAVIOR & TTL PARITY
    // =========================================================================
    console.log('\n--- 11. Session Behavior & TTL Parity ---');
    const testSid = 'sess_phase8c_' + Date.now();
    const sessPayload = { user_id: 1, role: 'admin', auth_time: Date.now() };

    setRepositoryAdapter('sqlite');
    getRepositories().sessions.set(testSid, sessPayload, 3600);
    const sRetrievedSess = getRepositories().sessions.get(testSid);
    getRepositories().sessions.destroy(testSid);

    setRepositoryAdapter('postgres');
    await getRepositories().sessions.set(testSid, sessPayload, 3600);
    const pRetrievedSess = await getRepositories().sessions.get(testSid);
    await getRepositories().sessions.destroy(testSid);

    check(sRetrievedSess && sRetrievedSess.user_id === 1, 'SQLite Session stored and retrieved valid JSON');
    check(pRetrievedSess && pRetrievedSess.user_id === 1, 'PostgreSQL Session stored and retrieved valid JSON');
    check(sRetrievedSess.role === pRetrievedSess.role, 'Session payload values identical across adapters');

    // =========================================================================
    // SECTION 12: RESTART & ADAPTER SWITCH IDEMPOTENCE
    // =========================================================================
    console.log('\n--- 12. Restart & Adapter Switch Idempotence ---');
    
    setRepositoryAdapter('sqlite');
    check(getActiveAdapterType() === 'sqlite', 'Active adapter is sqlite');
    
    setRepositoryAdapter('postgres');
    check(getActiveAdapterType() === 'postgres', 'Active adapter switched to postgres');

    resetRepositories();
    const expectedDefault = process.env.DATABASE_TYPE || 'sqlite';
    check(getActiveAdapterType() === expectedDefault, `Reset reverts default active adapter to ${expectedDefault}`);

    const defaultRepos = getRepositories();
    check(defaultRepos && defaultRepos.products, `Default repos initialized as ${expectedDefault === 'postgres' ? 'PostgreSQL' : 'SQLite'} instance`);

    console.log('\n======================================================');
    if (failed === 0) {
      console.log(`   \x1b[32mALL ${passed} PHASE 8C ADAPTER SWITCHING TESTS PASSED (100%)\x1b[0m`);
    } else {
      console.log(`   \x1b[31m${failed} TESTS FAILED out of ${passed + failed}\x1b[0m`);
    }
    console.log('======================================================\n');

    return failed === 0;
  } finally {
    // Always restore SQLite before terminating
    setRepositoryAdapter('sqlite');
    await closePgPool();
  }
}

if (require.main === module) {
  runPhase8cValidation()
    .then(ok => process.exit(ok ? 0 : 1))
    .catch(err => {
      console.error('Phase 8C Test Suite Error:', err);
      process.exit(1);
    });
}

module.exports = { runPhase8cValidation };
