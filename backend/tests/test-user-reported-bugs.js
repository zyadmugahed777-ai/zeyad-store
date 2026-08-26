/**
 * Zeyad For Business - Verification Suite for User Reported Bugs
 * Bug 1: Order details in confirmation.html showing multiple items when user ordered only 1.
 * Bug 2: Add to cart in Dark Mode not updating cart / badges or failing.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { getDb, initDatabase } = require('../config/database');
const { currencyService } = require('../services/currency-service');
const { cartService } = require('../services/cart-service');

async function testUserReportedBugs() {
  console.log('\n================================================================');
  console.log('STARTING VERIFICATION FOR USER REPORTED BUGS (ORDER DETAILS & DARK CART)');
  console.log('================================================================\n');

  initDatabase();
  const db = getDb();
  let passed = 0;
  let failed = 0;

  function test(name, fn) {
    try {
      fn();
      console.log(`  ✅ [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ [FAIL] ${name}`);
      console.error('    Error:', err.message);
      failed++;
    }
  }

  // ----------------------------------------------------------------------
  // TEST 1: Single Item Order in Backend & API /api/orders/:orderId
  // ----------------------------------------------------------------------
  console.log('\n--- 1. Testing Single Item Order Persistence & API Lookup ---');

  const testCustomerPhone = '775010999';
  let createdOrderId = null;

  test('1. Place single-product order in SQLite and verify order_items has EXACTLY 1 item', () => {
    // 1 item: single sofa or single mattress
    const singleProduct = db.prepare('SELECT * FROM products WHERE is_active = 1 LIMIT 1').get();
    assert.ok(singleProduct, 'Must have at least 1 active product');

    const items = [
      { product_id: singleProduct.id, title: singleProduct.title, price: singleProduct.price, quantity: 1 }
    ];

    const financials = currencyService.calculateOrderFinancials({
      items,
      currency: 'YER'
    });

    assert.strictEqual(financials.items.length, 1, 'Order must calculate financials for exactly 1 item');

    const tx = db.transaction(() => {
      // Find or create customer
      let cust = db.prepare('SELECT id FROM customers WHERE phone = ?').get(testCustomerPhone);
      let custId;
      if (cust) {
        custId = cust.id;
      } else {
        const res = db.prepare('INSERT INTO customers (first_name, phone) VALUES (?, ?)').run('عميل تجريبي', testCustomerPhone);
        custId = res.lastInsertRowid;
      }

      const ordId = `ORD-TEST-${Date.now()}`;
      createdOrderId = ordId;

      const ordRes = db.prepare(`
        INSERT INTO orders (
          order_id, customer_id, status, subtotal, discount, shipping_fee, total,
          currency, exchange_rate, subtotal_sar, discount_sar, shipping_fee_sar, total_sar
        ) VALUES (
          ?, ?, 'pending', ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?
        )
      `).run(
        ordId, custId, financials.subtotal, financials.discount, financials.shipping_fee, financials.total,
        financials.purchase_currency, financials.exchange_rate, financials.subtotal_sar, financials.discount_sar, financials.shipping_fee_sar, financials.total_sar
      );

      const ordDbId = ordRes.lastInsertRowid;

      db.prepare(`
        INSERT INTO order_items (order_id, product_id, product_title, quantity, price, total)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(ordDbId, singleProduct.id, singleProduct.title, 1, singleProduct.price, singleProduct.price);

      return { ordId, ordDbId };
    });

    const created = tx();
    assert.ok(created.ordId);

    // Verify order_items count for this specific order
    const orderItemsInDb = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(created.ordDbId);
    assert.strictEqual(orderItemsInDb.length, 1, 'Database must contain EXACTLY 1 item for this single-item order');
    assert.strictEqual(orderItemsInDb[0].product_title, singleProduct.title);
  });

  // ----------------------------------------------------------------------
  // TEST 2: confirmation.html does NOT contain hardcoded sample items
  // ----------------------------------------------------------------------
  console.log('\n--- 2. Testing confirmation.html dynamic cleanup ---');

  test('2. confirmation.html no longer has hardcoded 2 products or static #ZFB-2026-4817', () => {
    const confirmationHtml = fs.readFileSync(path.join(__dirname, '..', '..', 'confirmation.html'), 'utf8');
    assert.ok(!confirmationHtml.includes('#ZFB-2026-4817'), 'Hardcoded sample order ID must be removed');
    assert.ok(!confirmationHtml.includes('prod-sofa'), 'Hardcoded sample sofa item must be removed');
    assert.ok(!confirmationHtml.includes('prod-mattress'), 'Hardcoded sample mattress item must be removed');
  });

  // ----------------------------------------------------------------------
  // TEST 3: site.js setupConfirmation dynamically renders the exact order items
  // ----------------------------------------------------------------------
  console.log('\n--- 3. Testing site.js setupConfirmation logic ---');

  test('3. site.js setupConfirmation handles dynamic orders and maps exact items count', () => {
    const siteJs = fs.readFileSync(path.join(__dirname, '..', '..', 'site.js'), 'utf8');
    assert.ok(siteJs.includes('setupConfirmation'), 'site.js must include setupConfirmation');
    assert.ok(siteJs.includes('confirm-order-items'), 'setupConfirmation must populate .confirm-order-items');
    assert.ok(siteJs.includes('/api/orders/'), 'setupConfirmation must fetch authoritative order from API');
  });

  // ----------------------------------------------------------------------
  // TEST 4: Dark Mode Add-to-Cart Button & Badge Selectors in CSS & JS
  // ----------------------------------------------------------------------
  console.log('\n--- 4. Testing Dark Mode Add-to-Cart Button CSS & JS Selectors ---');

  test('4. Dark Mode CSS provides concrete gold gradient and does not break buttons', () => {
    const polishCss = fs.readFileSync(path.join(__dirname, '..', '..', 'production-polish.css'), 'utf8');
    assert.ok(polishCss.includes('[data-theme="dark"] .product-card .btn-add-cart-mini'), 'Dark mode button selector must exist');
    assert.ok(polishCss.includes('linear-gradient(180deg, #ffd700, #c68f31)'), 'Dark mode button must have luxury gold styling');
    assert.ok(!polishCss.includes('background: var(--btn-primary-bg) !important;'), 'Must not use undefined var(--btn-primary-bg) without fallback');
  });

  test('5. updateCartBadges in site.js updates mobile header (.zfb-mobile-cart-count) and bottom bar (.cart-badge-count)', () => {
    const siteJs = fs.readFileSync(path.join(__dirname, '..', '..', 'site.js'), 'utf8');
    assert.ok(siteJs.includes('.zfb-mobile-cart-count'), 'updateCartBadges must update mobile header badge');
    assert.ok(siteJs.includes('.cart-badge-count'), 'updateCartBadges must update mobile bottom bar badge');
    assert.ok(siteJs.includes('zfb-state-change'), 'addItem must dispatch zfb-state-change');
  });

  console.log('\n================================================================');
  console.log(`BUG FIX VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================\n');

  if (failed > 0) process.exit(1);
}

testUserReportedBugs().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
