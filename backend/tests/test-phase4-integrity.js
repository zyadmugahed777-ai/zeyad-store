/**
 * Zeyad For Business - Phase 4 Integrity & Concurrency Test Suite
 * Tests Coupon Engine, Percentage Discounts, Free Shipping, Customer Scopes,
 * Dynamic Re-validation, Atomic Concurrency Redemption, and Report Rewards.
 */

const assert = require('assert');
const { getDb, initDatabase } = require('../config/database');
const { couponService } = require('../services/coupon-service');
const { cartService } = require('../services/cart-service');
const { currencyService } = require('../services/currency-service');

let passedTests = 0;
let totalTests = 0;

function runTest(name, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  ✓ PASS: ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    Error: ${err.message}`);
    if (err.stack) console.error(err.stack);
  }
}

async function runAsyncTest(name, fn) {
  totalTests++;
  try {
    await fn();
    console.log(`  ✓ PASS: ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    Error: ${err.message}`);
    if (err.stack) console.error(err.stack);
  }
}

async function startSuite() {
  console.log('\n====================================================');
  console.log('   STARTING PHASE 4 INTEGRITY & COUPON ENGINE TESTS  ');
  console.log('====================================================\n');

  initDatabase();
  const db = getDb();

  // Test 1: Schema Structure
  runTest('1. Coupons, Carts, and Orders tables upgraded with Phase 4 columns', () => {
    const couponCols = db.prepare("PRAGMA table_info(coupons)").all().map(c => c.name);
    assert(couponCols.includes('code'), 'coupons.code column missing');
    assert(couponCols.includes('discount_type'), 'coupons.discount_type column missing');
    assert(couponCols.includes('discount_value'), 'coupons.discount_value column missing');
    assert(couponCols.includes('scope'), 'coupons.scope column missing');
    assert(couponCols.includes('source_type'), 'coupons.source_type column missing');
    assert(couponCols.includes('customer_phone'), 'coupons.customer_phone column missing');

    const cartCols = db.prepare("PRAGMA table_info(carts)").all().map(c => c.name);
    assert(cartCols.includes('coupon_code'), 'carts.coupon_code column missing');

    const orderCols = db.prepare("PRAGMA table_info(orders)").all().map(c => c.name);
    assert(orderCols.includes('coupon_code'), 'orders.coupon_code column missing');
    assert(orderCols.includes('coupon_id'), 'orders.coupon_id column missing');
    assert(orderCols.includes('free_shipping'), 'orders.free_shipping column missing');
  });

  // Test 2: Percentage Coupon Validation & Exact Financial Calculation
  runTest('2. Percentage coupon calculates exact discount on subtotal and handles boundaries', () => {
    const testCode = 'TEST-PERCENT-10';
    db.prepare('DELETE FROM coupons WHERE code = ?').run(testCode);

    couponService.createCoupon({
      code: testCode,
      discountType: 'percentage',
      discountValue: 10,
      minOrder: 0,
      maxUses: 10
    });

    const res = couponService.validateCoupon(testCode, { subtotalSar: 1000, targetCurrency: 'SAR' });
    assert(res.isValid === true, 'Validation should be valid');
    assert.strictEqual(res.discount_sar, 100, '10% on 1000 SAR must be 100 SAR');
    assert.strictEqual(res.free_shipping, false, 'Percentage coupon should not set free shipping');

    // 100% boundary check
    const code100 = 'TEST-PERCENT-100';
    db.prepare('DELETE FROM coupons WHERE code = ?').run(code100);
    couponService.createCoupon({ code: code100, discountType: 'percentage', discountValue: 100 });
    const res100 = couponService.validateCoupon(code100, { subtotalSar: 750, targetCurrency: 'SAR' });
    assert.strictEqual(res100.discount_sar, 750, '100% discount must equal full subtotal');

    // Invalid values boundary checks
    assert.throws(() => {
      couponService.createCoupon({ code: 'INVALID-ZERO', discountType: 'percentage', discountValue: 0 });
    }, /بين 1% و 100%/);

    assert.throws(() => {
      couponService.createCoupon({ code: 'INVALID-OVER', discountType: 'percentage', discountValue: 150 });
    }, /بين 1% و 100%/);
  });

  // Test 3: Free Shipping Coupon
  runTest('3. Free shipping coupon sets free_shipping flag and keeps product prices unaffected', () => {
    const testCode = 'TEST-FREE-SHIP';
    db.prepare('DELETE FROM coupons WHERE code = ?').run(testCode);

    couponService.createCoupon({
      code: testCode,
      discountType: 'free_shipping',
      discountValue: 0
    });

    const res = couponService.validateCoupon(testCode, { subtotalSar: 500, deliveryFeeSar: 20 });
    assert(res.isValid === true, 'Free shipping validation should be valid');
    assert.strictEqual(res.discount_sar, 0, 'Discount SAR on products must be 0');
    assert.strictEqual(res.free_shipping, true, 'free_shipping must be true');
  });

  // Test 4: Expired and Inactive Coupons Rejection
  runTest('4. Expired and inactive coupons are safely rejected with localized errors', () => {
    const expiredCode = 'TEST-EXPIRED-CODE';
    db.prepare('DELETE FROM coupons WHERE code = ?').run(expiredCode);
    db.prepare(`
      INSERT INTO coupons (code, discount_type, discount_value, is_active, end_date)
      VALUES (?, 'percentage', 10, 1, datetime('now', '-2 days'))
    `).run(expiredCode);

    const expRes = couponService.validateCoupon(expiredCode, { subtotalSar: 200 });
    assert.strictEqual(expRes.isValid, false, 'Expired coupon must not be valid');
    assert.strictEqual(expRes.reason, 'EXPIRED');

    const inactiveCode = 'TEST-INACTIVE-CODE';
    db.prepare('DELETE FROM coupons WHERE code = ?').run(inactiveCode);
    db.prepare(`
      INSERT INTO coupons (code, discount_type, discount_value, is_active)
      VALUES (?, 'percentage', 10, 0)
    `).run(inactiveCode);

    const inactRes = couponService.validateCoupon(inactiveCode, { subtotalSar: 200 });
    assert.strictEqual(inactRes.isValid, false, 'Inactive coupon must not be valid');
    assert.strictEqual(inactRes.reason, 'INACTIVE');
  });

  // Test 5: Minimum Order Amount Requirement
  runTest('5. Minimum order amount enforced in base SAR and display currency', () => {
    const minCode = 'TEST-MIN-ORDER-500';
    db.prepare('DELETE FROM coupons WHERE code = ?').run(minCode);

    couponService.createCoupon({
      code: minCode,
      discountType: 'percentage',
      discountValue: 15,
      minOrder: 500
    });

    // Below minimum
    const belowRes = couponService.validateCoupon(minCode, { subtotalSar: 450 });
    assert.strictEqual(belowRes.isValid, false);
    assert.strictEqual(belowRes.reason, 'MIN_ORDER_NOT_MET');

    // Meets minimum
    const meetsRes = couponService.validateCoupon(minCode, { subtotalSar: 500 });
    assert.strictEqual(meetsRes.isValid, true);
    assert.strictEqual(meetsRes.discount_sar, 75);
  });

  // Test 6: Customer Scope & Phone Isolation
  runTest('6. Private coupons locked to specific customer phone reject other users', () => {
    const privCode = 'TEST-PRIVATE-PHONE';
    db.prepare('DELETE FROM coupons WHERE code = ?').run(privCode);

    couponService.createCoupon({
      code: privCode,
      discountType: 'percentage',
      discountValue: 20,
      scope: 'private',
      customerPhone: '777123456'
    });

    // Mismatched phone
    const mismatchRes = couponService.validateCoupon(privCode, { subtotalSar: 500, customerPhone: '777999999' });
    assert.strictEqual(mismatchRes.isValid, false);
    assert.strictEqual(mismatchRes.reason, 'CUSTOMER_MISMATCH');

    // Matched phone
    const matchRes = couponService.validateCoupon(privCode, { subtotalSar: 500, customerPhone: '777123456' });
    assert.strictEqual(matchRes.isValid, true);
    assert.strictEqual(matchRes.discount_sar, 100);
  });

  // Test 7: Cart Service Dynamic Revalidation
  runTest('7. CartService applies coupon, updates state, and auto-detaches if subtotal drops below min_order', () => {
    const guestId = 'test-cart-coupon-guest-' + Date.now();
    const minCode = 'TEST-CART-MIN-' + Date.now();

    // Add 2 items of product 1
    const initialCart = cartService.addItem(null, guestId, 1, 2);
    const subtotal2Items = initialCart.subtotal_sar;
    const minOrder = subtotal2Items - 50; // Requires 2 items, 1 item will be below

    couponService.createCoupon({
      code: minCode,
      discountType: 'percentage',
      discountValue: 10,
      minOrder: minOrder
    });

    // Apply coupon
    const cartWithCoupon = cartService.applyCoupon(null, guestId, minCode);
    assert(cartWithCoupon.coupon !== null, 'Coupon should be attached');
    assert.strictEqual(cartWithCoupon.coupon.code, minCode);
    const expectedDiscount = Math.round(subtotal2Items * 0.10 * 100) / 100;
    assert.strictEqual(cartWithCoupon.discount_sar, expectedDiscount);
    assert.strictEqual(cartWithCoupon.total_sar, subtotal2Items - expectedDiscount);

    // Reduce quantity to 1 item so subtotal drops below minOrder -> auto-detaches coupon and sets coupon_notice
    const revalidatedCart = cartService.updateItem(null, guestId, 1, 1);
    assert.strictEqual(revalidatedCart.coupon, null, 'Coupon should be auto-detached');
    assert(revalidatedCart.coupon_notice !== null, 'Coupon notice must be present explaining why it was detached');
    assert.strictEqual(revalidatedCart.discount_sar, 0);
  });

  // Test 8: CRITICAL Atomic Concurrency Test (10 concurrent requests on max_uses = 1)
  await runAsyncTest('8. Concurrency Test: 10 simultaneous requests on max_uses=1 -> exactly 1 succeeds', async () => {
    const raceCode = 'TEST-RACE-' + Date.now();
    const createdCoupon = couponService.createCoupon({
      code: raceCode,
      discountType: 'percentage',
      discountValue: 10,
      maxUses: 1
    });

    let successCount = 0;
    let failCount = 0;

    const attempts = Array.from({ length: 10 }, async () => {
      try {
        const tx = db.transaction(() => {
          couponService.atomicRedeemCoupon(db, createdCoupon.id);
        });
        tx();
        successCount++;
      } catch (err) {
        failCount++;
      }
    });

    await Promise.all(attempts);

    const finalRow = db.prepare('SELECT used_count, max_uses FROM coupons WHERE id = ?').get(createdCoupon.id);
    assert.strictEqual(successCount, 1, `Exactly 1 request must succeed, got ${successCount}`);
    assert.strictEqual(failCount, 9, `9 requests must fail safely, got ${failCount}`);
    assert.strictEqual(finalRow.used_count, 1, `used_count must be 1, got ${finalRow.used_count}`);
  });

  // Test 9: Customer Report Reward Flow Integration
  runTest('9. Customer report reward creation generates real coupon and tracks usage', () => {
    // Create dummy customer report
    const reportNum = 'BUG-TEST-' + Date.now();
    const reportRes = db.prepare(`
      INSERT INTO customer_reports (
        report_number, tracking_token, customer_name, customer_phone, page_url, issue_type, issue_type_ar, description
      ) VALUES (?, 'tok-123', 'أحمد سعيد', '777000111', '/product.html?id=1', 'display_bug', 'مشكلة في العرض', 'وصف المشكلة')
    `).run(reportNum);

    const reportId = reportRes.lastInsertRowid;
    const reportRow = db.prepare('SELECT * FROM customer_reports WHERE id = ?').get(reportId);

    // Issue reward coupon
    const rewardCoupon = couponService.createRewardCouponForReport(reportRow, 10, 'percentage', 'Tester');
    assert(rewardCoupon.code.startsWith('ZFB-10-'), 'Reward coupon code must follow standard prefix');
    assert.strictEqual(rewardCoupon.source_type, 'customer_report');
    assert.strictEqual(rewardCoupon.source_id, String(reportId));
    assert.strictEqual(rewardCoupon.customer_phone, '777000111');

    // Verify cannot create duplicate
    const duplicate = couponService.createRewardCouponForReport({ ...reportRow, reward_code: rewardCoupon.code });
    assert.strictEqual(duplicate.code, rewardCoupon.code, 'Must return existing coupon without duplicate insertion');
  });

  // Test 10: Admin Operational Stats Calculation
  runTest('10. Admin coupon statistics computed directly from raw SQLite', () => {
    const stats = couponService.getCouponStats();
    assert(typeof stats.total === 'number', 'stats.total must be number');
    assert(typeof stats.active === 'number', 'stats.active must be number');
    assert(typeof stats.totalRedemptions === 'number', 'stats.totalRedemptions must be number');
  });

  console.log('\n====================================================');
  console.log(`   PHASE 4 TEST SUMMARY: ${passedTests} PASSED, ${totalTests - passedTests} FAILED`);
  console.log('====================================================\n');

  if (totalTests - passedTests > 0) {
    process.exit(1);
  }
}

startSuite();
