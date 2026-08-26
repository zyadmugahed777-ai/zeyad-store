/**
 * Zeyad For Business - Phase 4 Manual End-to-End Real Scenarios
 * Tests 3 full life-cycle customer journeys:
 * Scenario A: Admin 10% Coupon -> Customer Cart -> Discount -> Order -> Usage Recorded
 * Scenario B: Admin Free Shipping -> Customer Cart -> Free Delivery -> Order Saved
 * Scenario C: Customer Report Reward -> Real Coupon Created -> Customer Cart -> Order -> Report Linked
 */

const assert = require('assert');
const http = require('http');
const app = require('../server');
const { getDb, initDatabase } = require('../config/database');
const { couponService } = require('../services/coupon-service');

let server;
let baseUrl;

function request(options, data = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          const parsed = body ? JSON.parse(body) : null;
          resolve({ status: res.statusCode, headers: res.headers, data: parsed, raw: body });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, raw: body });
        }
      });
    });
    req.on('error', reject);
    if (data) {
      req.write(typeof data === 'string' ? data : JSON.stringify(data));
    }
    req.end();
  });
}

async function runManualE2E() {
  console.log('\n====================================================');
  console.log('   RUNNING PHASE 4 REAL MANUAL END-TO-END SCENARIOS ');
  console.log('====================================================\n');

  initDatabase();
  const db = getDb();

  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const port = server.address().port;
      baseUrl = `http://localhost:${port}`;
      resolve();
    });
  });

  try {
    // -------------------------------------------------------------
    // SCENARIO A: 10% Percentage Discount Flow
    // -------------------------------------------------------------
    console.log('--- SCENARIO A: Admin 10% Coupon -> Cart -> Order -> Usage Increment ---');

    const codeA = 'E2E-PERCENT-10-' + Date.now();
    const couponA = couponService.createCoupon({
      code: codeA,
      discountType: 'percentage',
      discountValue: 10,
      minOrder: 100,
      maxUses: 5
    }, { full_name: 'Super Admin' });
    console.log(`  1. Admin created 10% Coupon: ${couponA.code}`);

    const guestIdA = 'e2e-guest-a-' + Date.now();

    const p1 = db.prepare('SELECT price FROM products WHERE id = 1').get();
    const p1Price = Number(p1?.price) || 200;

    const subtotalA = p1Price * 2;
    const discountA = Math.round(subtotalA * 0.10 * 100) / 100;
    const totalA = subtotalA - discountA;
    const totalOrderA = totalA + 20; // + 20 standard delivery

    // Add Product 1
    const addResA = await request({
      hostname: 'localhost',
      port: server.address().port,
      path: '/api/cart/add',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-guest-id': guestIdA }
    }, { productId: 1, quantity: 2 });
    assert.strictEqual(addResA.status, 200);
    console.log(`  2. Customer added 2x Product 1 to cart (Subtotal: ${subtotalA} SAR)`);

    // Apply Coupon
    const applyResA = await request({
      hostname: 'localhost',
      port: server.address().port,
      path: '/api/cart/coupon',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-guest-id': guestIdA }
    }, { code: codeA });
    assert.strictEqual(applyResA.status, 200);
    assert.strictEqual(applyResA.data.discount_sar, discountA);
    assert.strictEqual(applyResA.data.total_sar, totalA);
    console.log(`  3. Customer applied coupon ${codeA}. Discount verified: -${discountA} SAR. Total: ${totalA} SAR`);

    // Checkout & Place Order
    const orderResA = await request({
      hostname: 'localhost',
      port: server.address().port,
      path: '/api/orders',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-guest-id': guestIdA }
    }, {
      customer: { firstName: 'طارق', lastName: 'العمري', phone: '777112233' },
      items: [{ id: 1, quantity: 2 }],
      couponCode: codeA,
      deliveryMethod: 'standard'
    });
    assert.strictEqual(orderResA.status, 201);
    const orderIdA = orderResA.data.orderId;
    console.log(`  4. Customer placed Order: #${orderIdA}`);

    // Verify DB Order snapshot & Coupon used_count
    const orderRowA = db.prepare('SELECT * FROM orders WHERE order_id = ?').get(orderIdA);
    assert(orderRowA, 'Order row must exist in DB');
    assert.strictEqual(orderRowA.coupon_code, codeA);
    assert.strictEqual(orderRowA.discount_sar, discountA);
    assert.strictEqual(orderRowA.total_sar, totalOrderA);

    const updatedCouponA = db.prepare('SELECT used_count FROM coupons WHERE id = ?').get(couponA.id);
    assert.strictEqual(updatedCouponA.used_count, 1, 'used_count must increment to 1');
    console.log(`  5. SQLite verified: coupon used_count = 1, Order snapshot saved.`);
    console.log('  >>> SCENARIO A PASSED 100% <<<\n');


    // -------------------------------------------------------------
    // SCENARIO B: Free Shipping Flow
    // -------------------------------------------------------------
    console.log('--- SCENARIO B: Free Shipping Coupon -> Zero Delivery Fee ---');

    const codeB = 'E2E-FREESHIP-' + Date.now();
    const couponB = couponService.createCoupon({
      code: codeB,
      discountType: 'free_shipping',
      discountValue: 0,
      minOrder: 0,
      maxUses: 10
    }, { full_name: 'Admin' });
    console.log(`  1. Admin created Free Shipping Coupon: ${couponB.code}`);

    const guestIdB = 'e2e-guest-b-' + Date.now();

    // Add Product 1 (price p1Price SAR)
    await request({
      hostname: 'localhost',
      port: server.address().port,
      path: '/api/cart/add',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-guest-id': guestIdB }
    }, { productId: 1, quantity: 1 });

    // Place order with express delivery (standard 35 SAR), with free shipping coupon
    const orderResB = await request({
      hostname: 'localhost',
      port: server.address().port,
      path: '/api/orders',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-guest-id': guestIdB }
    }, {
      customer: { firstName: 'ماجد', lastName: 'الحكيمي', phone: '777445566' },
      items: [{ id: 1, quantity: 1 }],
      couponCode: codeB,
      deliveryMethod: 'express'
    });
    assert.strictEqual(orderResB.status, 201);
    const orderIdB = orderResB.data.orderId;
    console.log(`  2. Customer placed Order with Free Shipping: #${orderIdB}`);

    const orderRowB = db.prepare('SELECT * FROM orders WHERE order_id = ?').get(orderIdB);
    assert.strictEqual(orderRowB.free_shipping, 1, 'free_shipping flag must be 1');
    assert.strictEqual(orderRowB.shipping_fee_sar, 0, 'shipping_fee_sar must be 0 SAR');
    assert.strictEqual(orderRowB.subtotal_sar, p1Price, `Product subtotal must remain ${p1Price} SAR`);
    assert.strictEqual(orderRowB.total_sar, p1Price, `Total must equal ${p1Price} SAR with zero shipping`);
    console.log(`  3. SQLite verified: subtotal = ${p1Price}, shipping_fee = 0, total = ${p1Price}.`);
    console.log('  >>> SCENARIO B PASSED 100% <<<\n');


    // -------------------------------------------------------------
    // SCENARIO C: Customer Report Reward -> Real Coupon -> Order
    // -------------------------------------------------------------
    console.log('--- SCENARIO C: Customer Report Reward -> Coupon -> Order Redemption ---');

    // 1. Submit Report
    const reportRes = await request({
      hostname: 'localhost',
      port: server.address().port,
      path: '/api/customer-reports',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      name: 'هيثم القاضي',
      phone: '777889900',
      issueType: 'pricing_error',
      description: 'هناك خطأ في عرض سعر المنتج في شاشة العرض',
      pageUrl: '/product.html?id=1',
      productId: '1'
    });
    assert.strictEqual(reportRes.status, 201);
    const reportNum = reportRes.data.reportNumber;
    const reportToken = reportRes.data.trackingToken;
    console.log(`  1. Customer submitted bug report: #${reportNum}`);

    // 2. Admin Approves 10% Reward
    const dbReport = db.prepare('SELECT * FROM customer_reports WHERE report_number = ?').get(reportNum);
    const rewardCoupon = couponService.createRewardCouponForReport(dbReport, 10, 'percentage', 'Manager');
    db.prepare(`
      UPDATE customer_reports 
      SET reward_status = 'approved', reward_code = ?, status = 'rewarded'
      WHERE id = ?
    `).run(rewardCoupon.code, dbReport.id);
    console.log(`  2. Admin approved 10% reward -> Real Coupon: ${rewardCoupon.code}`);

    // 3. Customer Tracks & Retrieves Code
    const trackRes = await request({
      hostname: 'localhost',
      port: server.address().port,
      path: `/api/customer-reports/track/${reportNum}?token=${reportToken}`,
      method: 'GET'
    });
    assert.strictEqual(trackRes.status, 200);
    assert.strictEqual(trackRes.data.data.reward.code, rewardCoupon.code);
    console.log(`  3. Customer authenticated & retrieved reward code: ${trackRes.data.data.reward.code}`);

    // 4. Customer Places Order with Reward Code
    const guestIdC = 'e2e-guest-c-' + Date.now();
    const orderResC = await request({
      hostname: 'localhost',
      port: server.address().port,
      path: '/api/orders',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-guest-id': guestIdC }
    }, {
      customer: { firstName: 'هيثم', lastName: 'القاضي', phone: '777889900' },
      items: [{ id: 1, quantity: 1 }],
      couponCode: rewardCoupon.code,
      deliveryMethod: 'standard'
    });
    assert.strictEqual(orderResC.status, 201);
    const orderIdC = orderResC.data.orderId;
    console.log(`  4. Customer completed Order using Reward Coupon: #${orderIdC}`);

    // 5. Verify Reward Coupon Usage & Linked Report
    const updatedRewardCoupon = db.prepare('SELECT used_count FROM coupons WHERE code = ?').get(rewardCoupon.code);
    assert.strictEqual(updatedRewardCoupon.used_count, 1, 'Reward coupon usage must be 1');
    const orderRowC = db.prepare('SELECT coupon_code FROM orders WHERE order_id = ?').get(orderIdC);
    assert.strictEqual(orderRowC.coupon_code, rewardCoupon.code);
    console.log(`  5. SQLite verified: Reward coupon redeemed in Order #${orderIdC}`);
    console.log('  >>> SCENARIO C PASSED 100% <<<\n');

    console.log('====================================================');
    console.log('   ALL 3 MANUAL END-TO-END SCENARIOS PASSED 100%    ');
    console.log('====================================================\n');
    process.exit(0);

  } catch (err) {
    console.error('Fatal E2E error:', err);
    process.exit(1);
  } finally {
    if (server) server.close();
  }
}

runManualE2E();
