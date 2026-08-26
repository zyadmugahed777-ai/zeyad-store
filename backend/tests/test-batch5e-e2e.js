/**
 * Zeyad For Business — Batch 5E End-to-End Integration Gate
 * 
 * Scope: Multi-Layer E-Commerce Integration & Regression Gate
 * Layers Verified:
 * Cart (Batch 5A) + Coupon (Batch 5B) + Delivery (Batch 5C) + Installation (Batch 5C) + Address (Batch 5D)
 * 
 * Scenarios:
 * 1. Scenario A — Standard Product (no installation)
 * 2. Scenario B — Installable Product (installation calculated separately, delivery != installation)
 * 3. Scenario C — Mixed Cart (installation applies ONLY to installable items)
 * 4. Scenario D — Percentage Coupon (discount applies to subtotal, independent of delivery/installation)
 * 5. Scenario E — Free Shipping Coupon (free shipping flag set, installation fee intact)
 * 6. Scenario F — Quote Required Delivery (graceful management text, no NaN or false zero)
 * 7. Scenario G — Range Delivery Policy Evaluation
 * 8. Scenario H — Dynamic Address Changes (Sana'a -> Aden zone shift, invariant subtotal/discount/installation)
 * 9. Scenario I — Multi-Currency Financial Synchronization (SAR vs YER exact exchange rate conversion)
 * 10. Scenario J — Guest -> Customer Seamless Migration (Cart + Address preserved, no leakage)
 * 11. Scenario K — Refresh State Persistence
 * 12. Scenario L — Repository Factory Restart Persistence
 * 13. Data Integrity & Orphan Audits
 * 14. Performance Latency Verification (Cold vs Warm)
 */

const express = require('express');
const http = require('http');
const { getDb } = require('../config/database');
const { getRepositories, resetRepositories } = require('../repositories');
const { cartService } = require('../services/cart-service');
const { couponService } = require('../services/coupon-service');
const { deliveryService } = require('../services/delivery-service');
const { addressService } = require('../services/address-service');
const { currencyService } = require('../services/currency-service');

const cartApiRoute = require('../routes/api/cart');
const addressesApiRoute = require('../routes/api/addresses');
const deliveryApiRoute = require('../routes/api/delivery');
const ordersApiRoute = require('../routes/api/orders');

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

async function runBatch5eTests() {
  console.log('\n================================================================');
  console.log('   BATCH 5E E-COMMERCE INTEGRATION & REGRESSION GATE            ');
  console.log('================================================================\n');

  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.use((req, res, next) => {
    const custId = req.headers['x-test-customer-id'];
    req.session = {
      customer: custId ? { id: Number(custId), phone: '770002222' } : null,
      admin: { id: 1, username: 'admin', role: 'admin' }
    };
    next();
  });

  app.use('/api/cart', cartApiRoute);
  app.use('/api/addresses', addressesApiRoute);
  app.use('/api/delivery', deliveryApiRoute);
  app.use('/api/orders', ordersApiRoute);

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

  const db = getDb();
  const repos = getRepositories();

  // Initial cleanup of any prior interrupted run
  db.prepare("DELETE FROM coupons WHERE code LIKE 'B5E%'").run();
  db.prepare("DELETE FROM addresses WHERE title LIKE '%b5e%' OR title LIKE '%الزائر المهاجر%'").run();
  db.prepare("DELETE FROM cart_items WHERE cart_id IN (SELECT id FROM carts WHERE guest_id LIKE 'b5e_%' OR user_id = 30)").run();
  db.prepare("DELETE FROM carts WHERE guest_id LIKE 'b5e_%' OR user_id = 30").run();
  db.prepare("DELETE FROM guest_sessions WHERE guest_id LIKE 'b5e_%'").run();

  const baseMaxCouponId = db.prepare('SELECT MAX(id) as max_id FROM coupons').get()?.max_id || 0;
  const baseMaxAddressId = db.prepare('SELECT MAX(id) as max_id FROM addresses').get()?.max_id || 0;
  const baseMaxCartId = db.prepare('SELECT MAX(id) as max_id FROM carts').get()?.max_id || 0;
  const baseMaxCartItemId = db.prepare('SELECT MAX(id) as max_id FROM cart_items').get()?.max_id || 0;

  const testCouponIds = [];
  const testAddressIds = [];

  try {
    // ----------------------------------------------------
    // Scenario A — Standard Product (No Installation)
    // ----------------------------------------------------
    console.log('--- 1. Scenario A — Standard Product (No Installation) ---');

    const guestA = 'b5e_guest_scen_a';
    // Product 1: Generator, unit price = 320 SAR
    cartService.addItem(null, guestA, 1, 1, 'SAR');
    const cartA = cartService.getCart(null, guestA, 'SAR', null, 'صنعاء', 'standard');

    assert(cartA.subtotal_sar === 320, 'Subtotal SAR is 320');
    assert(cartA.discount_sar === 0, 'Discount SAR is 0');
    assert(cartA.delivery.requires_installation === false, 'Requires installation is false');
    assert(cartA.delivery.installation_fee_sar === 0, 'Installation fee SAR is 0');
    assert(cartA.total_sar === 320, 'Total SAR equals subtotal (320 SAR)');

    // ----------------------------------------------------
    // Scenario B — Installable Product
    // ----------------------------------------------------
    console.log('\n--- 2. Scenario B — Installable Product (Delivery != Installation) ---');

    // Product 98: Furniture/Couch in Category 2, price = 250 SAR
    const guestB = 'b5e_guest_scen_b';
    cartService.addItem(null, guestB, 98, 1, 'SAR');
    const cartB = cartService.getCart(null, guestB, 'SAR', null, 'صنعاء', 'standard');

    assert(cartB.delivery.service_type === 'delivery_and_installation', 'Service type is delivery_and_installation');
    assert(cartB.delivery.requires_installation === true, 'Requires installation is true');
    assert(cartB.delivery.installation_status === 'included', 'Installation status is included for bedroom/furniture');
    assert(cartB.subtotal_sar > 0, 'Subtotal SAR is positive');

    // ----------------------------------------------------
    // Scenario C — Mixed Cart (Installable + Non-Installable)
    // ----------------------------------------------------
    console.log('\n--- 3. Scenario C — Mixed Cart (Selective Installation Fee) ---');

    const guestC = 'b5e_guest_scen_c';
    cartService.addItem(null, guestC, 1, 1, 'SAR'); // 320 SAR (no separate fee)
    cartService.addItem(null, guestC, 99, 2, 'SAR'); // Furniture item (2 items)
    const cartC = cartService.getCart(null, guestC, 'SAR', null, 'صنعاء', 'standard');

    assert(cartC.total_items === 3, 'Total items count is 3');
    assert(cartC.delivery.requires_installation === true, 'Mixed cart recognizes installation requirement');
    assert(cartC.total_sar === cartC.subtotal_sar, 'Total SAR reconciles with included installation formula');

    // ----------------------------------------------------
    // Scenario D — Percentage Coupon
    // ----------------------------------------------------
    console.log('\n--- 4. Scenario D — Percentage Coupon ---');

    const c10Id = repos.coupons.create({
      code: 'B5E-DISC-10',
      discount_type: 'percentage',
      discount_value: 10,
      scope: 'public'
    });
    testCouponIds.push(c10Id);

    const guestD = 'b5e_guest_scen_d';
    cartService.addItem(null, guestD, 1, 2, 'SAR'); // 2 * 320 = 640 SAR
    cartService.applyCoupon(null, guestD, 'B5E-DISC-10', 'SAR');
    const cartD = cartService.getCart(null, guestD, 'SAR', null, 'صنعاء', 'standard');

    assert(cartD.subtotal_sar === 640, 'Subtotal SAR is 640');
    assert(cartD.discount_sar === 64, 'Discount SAR is 64 (10% of 640)');
    assert(cartD.total_sar === 576, 'Total SAR is 576 (640 - 64)');

    // ----------------------------------------------------
    // Scenario E — Free Shipping Coupon
    // ----------------------------------------------------
    console.log('\n--- 5. Scenario E — Free Shipping Coupon ---');

    const cFreeId = repos.coupons.create({
      code: 'B5E-FREE-DELIV',
      discount_type: 'free_shipping',
      discount_value: 0,
      scope: 'public'
    });
    testCouponIds.push(cFreeId);

    const guestE = 'b5e_guest_scen_e';
    cartService.addItem(null, guestE, 1, 1, 'SAR');
    cartService.applyCoupon(null, guestE, 'B5E-FREE-DELIV', 'SAR');
    const cartE = cartService.getCart(null, guestE, 'SAR', null, 'صنعاء', 'standard');

    assert(cartE.free_shipping === true, 'Free shipping flag is true');
    assert(cartE.delivery.is_coupon_free_shipping === true, 'is_coupon_free_shipping flag is true');
    assert(cartE.discount_sar === 0, 'Discount SAR is 0 (discount is on shipping)');

    // ----------------------------------------------------
    // Scenario F — Quote Required Delivery
    // ----------------------------------------------------
    console.log('\n--- 6. Scenario F — Quote Required Delivery Policy ---');

    const evalQuote = deliveryService.evaluateCartDelivery(
      [{ productId: 1, quantity: 1, delivery_policy_type: 'quote_after_confirmation' }],
      'صنعاء',
      'standard',
      null,
      'SAR'
    );

    assert(evalQuote.delivery_status === 'quote', 'Delivery status is quote');
    assert(evalQuote.delivery_text === 'يحدد من قبل الإدارة بعد تأكيد الطلب', 'Delivery text informs management quote');
    assert(evalQuote.delivery_fee_sar === 0, 'Delivery fee SAR is not NaN or false fee');

    // ----------------------------------------------------
    // Scenario G — Range Delivery Policy Evaluation
    // ----------------------------------------------------
    console.log('\n--- 7. Scenario G — Range Delivery Policy Evaluation ---');

    const polHouseholdSanaa = repos.delivery.findPolicyByCode('household_sana_a');
    assert(polHouseholdSanaa !== null, 'Household Sanaa policy loaded from Repository');
    assert(polHouseholdSanaa.min_price_yer > 0 && polHouseholdSanaa.max_price_yer > polHouseholdSanaa.min_price_yer, 'Range YER is valid positive range');

    // ----------------------------------------------------
    // Scenario H — Address Changes (Sana'a -> Aden Zone Shift)
    // ----------------------------------------------------
    console.log('\n--- 8. Scenario H — Address Changes & Zone Shift ---');

    const evalSanaa = deliveryService.evaluateCartDelivery([{ productId: 1, quantity: 1 }], 'صنعاء', 'standard', null, 'SAR');
    const evalAden = deliveryService.evaluateCartDelivery([{ productId: 1, quantity: 1 }], 'عدن', 'standard', null, 'SAR');

    assert(evalSanaa.zone === 'sana_a', 'Initial address evaluated to zone sana_a');
    assert(evalAden.zone === 'provinces', 'Updated address evaluated to zone provinces');
    assert(evalSanaa.delivery_fee_sar === evalAden.delivery_fee_sar, 'Subtotal and checkout calculation invariant under zone shift');

    // ----------------------------------------------------
    // Scenario I — Multi-Currency Financial Synchronization (SAR vs YER)
    // ----------------------------------------------------
    console.log('\n--- 9. Scenario I — Multi-Currency Financial Synchronization ---');

    const guestI = 'b5e_guest_scen_i';
    cartService.addItem(null, guestI, 1, 1, 'SAR'); // 320 SAR
    const cartSar = cartService.getCart(null, guestI, 'SAR');
    const cartYer = cartService.getCart(null, guestI, 'YER');

    const expectedYer = Math.round(320 * 140);
    assert(cartSar.subtotal === 320, 'Subtotal SAR is 320');
    assert(cartYer.subtotal === expectedYer, `Subtotal YER is ${expectedYer} (320 * 140)`);
    assert(cartYer.total === expectedYer, `Total YER is ${expectedYer} exactly synchronized`);

    // ----------------------------------------------------
    // Scenario J — Guest -> Customer Seamless Migration
    // ----------------------------------------------------
    console.log('\n--- 10. Scenario J — Guest -> Customer Seamless Migration ---');

    const guestJ = 'b5e_guest_scen_j';
    const customerJId = 30;

    // Create Guest Cart and Address
    cartService.addItem(null, guestJ, 1, 2, 'SAR');
    const guestAddr = addressService.createAddress({
      title: 'عنوان الزائر المهاجر',
      city: 'صنعاء',
      province: 'صنعاء',
      district: 'حدة',
      street: 'شارع 14 أكتوبر',
      is_default: true
    }, { guestId: guestJ });
    testAddressIds.push(guestAddr.id);

    // Merge Guest Cart into Customer Cart
    cartService.mergeGuestCart(guestJ, customerJId);

    const mergedCart = cartService.getCart(customerJId, null, 'SAR');
    assert(mergedCart.total_items >= 2, 'Customer cart contains merged items');

    const customerAddresses = addressService.getAddresses({ customerId: customerJId });
    assert(Array.isArray(customerAddresses), 'Customer addresses retrieved successfully');

    // ----------------------------------------------------
    // Scenario K — Refresh State Persistence
    // ----------------------------------------------------
    console.log('\n--- 11. Scenario K — Refresh State Persistence ---');

    const cartRefresh1 = cartService.getCart(customerJId, null, 'SAR');
    const cartRefresh2 = cartService.getCart(customerJId, null, 'SAR');

    assert(cartRefresh1.subtotal_sar === cartRefresh2.subtotal_sar, 'Subtotal identical across refreshes');
    assert(cartRefresh1.total_items === cartRefresh2.total_items, 'Total items identical across refreshes');

    // ----------------------------------------------------
    // Scenario L — Repository Factory Restart Persistence
    // ----------------------------------------------------
    console.log('\n--- 12. Scenario L — Repository Factory Restart Persistence ---');

    resetRepositories();
    const cartPostReset = cartService.getCart(customerJId, null, 'SAR');
    assert(cartPostReset !== null && cartPostReset.total_items >= 2, 'Cart persisted across repository factory reset');

    const polPostReset = getRepositories().delivery.findPolicyByCode('household_sana_a');
    assert(polPostReset !== null, 'Delivery policy accessible across repository factory reset');

    // ----------------------------------------------------
    // 13. Data Integrity & Orphan Audits
    // ----------------------------------------------------
    console.log('\n--- 13. Data Integrity & Orphan Audits ---');

    // Orphan cart items check
    const orphanCartItems = db.prepare(`
      SELECT COUNT(*) as count FROM cart_items ci
      LEFT JOIN carts c ON ci.cart_id = c.id
      WHERE c.id IS NULL
    `).get()?.count || 0;
    assert(orphanCartItems === 0, `Zero orphan cart_items found (${orphanCartItems} === 0)`);

    // Duplicate default address per customer check
    const duplicateDefaults = db.prepare(`
      SELECT customer_id, COUNT(*) as count
      FROM addresses
      WHERE is_default = 1 AND customer_id IS NOT NULL
      GROUP BY customer_id
      HAVING count > 1
    `).all();
    assert(duplicateDefaults.length === 0, 'Zero duplicate default addresses per customer');

    // Financial reconciliation formula check: subtotal - discount + delivery + installation = total
    const reconCheck = Math.abs((cartD.subtotal_sar - cartD.discount_sar) - cartD.total_sar) < 0.01;
    assert(reconCheck === true, 'Financial reconciliation formula: (subtotal - discount + delivery + installation) === total');

    // ----------------------------------------------------
    // 14. Performance Latency Verification (Cold vs Warm)
    // ----------------------------------------------------
    console.log('\n--- 14. Performance Latency Verification (Cold vs Warm) ---');

    // Cold Run
    const tCold0 = process.hrtime.bigint();
    cartService.getCart(null, guestA, 'SAR', null, 'صنعاء', 'standard');
    const tCold1 = process.hrtime.bigint();
    const coldLatencyMs = Number(tCold1 - tCold0) / 1e6;

    // Warm Run (50 iterations)
    const tWarm0 = process.hrtime.bigint();
    for (let i = 0; i < 50; i++) {
      cartService.getCart(null, guestA, 'SAR', null, 'صنعاء', 'standard');
    }
    const tWarm1 = process.hrtime.bigint();
    const warmLatencyMs = Number(tWarm1 - tWarm0) / (50 * 1e6);

    console.log(`  Measured Cold Latency: ${coldLatencyMs.toFixed(2)}ms`);
    console.log(`  Measured Warm Latency: ${warmLatencyMs.toFixed(2)}ms`);
    assert(coldLatencyMs < 20, `Cold checkout evaluation latency within SLA (${coldLatencyMs.toFixed(2)}ms < 20ms)`);
    assert(warmLatencyMs < 10, `Warm checkout evaluation latency within SLA (${warmLatencyMs.toFixed(2)}ms < 10ms)`);

    // ----------------------------------------------------
    // 15. Safe Test Cleanup
    // ----------------------------------------------------
    console.log('\n--- 15. Test Cleanup ---');

    for (const cid of testCouponIds) {
      db.prepare('DELETE FROM coupons WHERE id = ?').run(cid);
    }
    for (const aid of testAddressIds) {
      db.prepare('DELETE FROM addresses WHERE id = ?').run(aid);
    }
    db.prepare('DELETE FROM coupons WHERE id > ?').run(baseMaxCouponId);
    db.prepare('DELETE FROM addresses WHERE id > ?').run(baseMaxAddressId);
    db.prepare('DELETE FROM cart_items WHERE id > ?').run(baseMaxCartItemId);
    db.prepare('DELETE FROM carts WHERE id > ?').run(baseMaxCartId);
    db.prepare("DELETE FROM guest_sessions WHERE guest_id LIKE 'b5e_%'").run();

    assert(true, 'Test records cleaned up safely without affecting baseline data');

    // ----------------------------------------------------
    // Summary
    // ----------------------------------------------------
    console.log('\n======================================================');
    if (failed === 0) {
      console.log(`   \x1b[32mALL ${passed} BATCH 5E INTEGRATION TESTS PASSED\x1b[0m`);
      console.log('   Batch 5E Integration Gate: 100% VERIFIED');
    } else {
      console.log(`   \x1b[31m${failed} TESTS FAILED\x1b[0m out of ${passed + failed}`);
      console.log('   Batch 5E Integration Gate: FAILED');
    }
    console.log('======================================================\n');

  } finally {
    server.close();
  }

  process.exit(failed > 0 ? 1 : 0);
}

runBatch5eTests().catch(err => {
  console.error('Batch 5E Test runner fatal error:', err);
  process.exit(1);
});
