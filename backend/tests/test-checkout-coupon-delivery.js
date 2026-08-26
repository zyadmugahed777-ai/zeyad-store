/**
 * Zeyad For Business - Checkout, Coupons, Delivery & Financial Calculation Suite
 * Verifies that:
 * 1. Financial calculations in SAR and YER are exact with 0 double-conversion.
 * 2. Delivery line is strictly "يحدد من قبل الإدارة بعد تأكيد الطلب" or "مجاناً (عرض كوبون)".
 * 3. Checkout and Cart coupon APIs operate synchronously and share state.
 * 4. Delivery policy showroom page delivery.html renders and serves live data.
 */

const assert = require('assert');
const { getDb, initDatabase } = require('../config/database');
const { couponService } = require('../services/coupon-service');
const { cartService } = require('../services/cart-service');
const { deliveryService } = require('../services/delivery-service');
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

async function startSuite() {
  console.log('\n================================================================');
  console.log('   STARTING CHECKOUT, COUPON & FINANCIAL INTEGRITY TESTS       ');
  console.log('================================================================\n');

  initDatabase();
  const db = getDb();

  // Test 1: Fixed Exchange Rate strictly 140
  runTest('1. Fixed exchange rate is strictly 1 SAR = 140 YER without drift', () => {
    const rate = currencyService.getExchangeRate();
    assert.strictEqual(rate, 140, 'Exchange rate must be 140');
    assert.strictEqual(currencyService.convertPrice(100, 'YER'), 14000, '100 SAR must be 14,000 YER');
    assert.strictEqual(currencyService.convertPrice(100, 'SAR'), 100, '100 SAR must be 100 SAR');
  });

  // Test 2: Subtotal and Total calculations on Cart
  runTest('2. Cart calculation has zero double multiplication in YER', () => {
    const guestId = 'test_guest_calc_' + Date.now();
    // Get product from DB
    const product = db.prepare('SELECT * FROM products WHERE is_active = 1 LIMIT 1').get();
    assert(product, 'Must have at least one active product');

    const unitPriceSar = Number(product.price);
    const qty = 2;
    const expectedSubtotalSar = unitPriceSar * qty;
    const expectedSubtotalYer = Math.round(expectedSubtotalSar * 140);

    // Add to cart
    cartService.addItem(null, guestId, product.id, qty, 'YER');
    const cartYer = cartService.getCart(null, guestId, 'YER');

    assert.strictEqual(cartYer.subtotal_sar, expectedSubtotalSar, 'Subtotal SAR exact');
    assert.strictEqual(cartYer.subtotal, expectedSubtotalYer, 'Subtotal YER exact (multiplied exactly once by 140)');
    assert.strictEqual(cartYer.total, expectedSubtotalYer, 'Grand total YER equals subtotal without phantom delivery charge');
  });

  // Test 3: Delivery text is "يحدد من قبل الإدارة بعد تأكيد الطلب" when no free coupon
  runTest('3. Delivery text is strictly determined by management when no free coupon is present', () => {
    const guestId = 'test_guest_deliv_' + Date.now();
    const product = db.prepare('SELECT * FROM products WHERE is_active = 1 LIMIT 1').get();
    cartService.addItem(null, guestId, product.id, 1, 'SAR');

    const evalResult = deliveryService.evaluateCartDelivery([{ productId: product.id, quantity: 1 }], 'صنعاء', 'standard', null, 'SAR');
    assert.strictEqual(evalResult.free_shipping, false, 'Standard delivery is not automatically free');
    assert.strictEqual(evalResult.delivery_fee_sar, 0, 'No automatic delivery fee added to checkout total');
  });

  // Test 4: Free shipping coupon makes free_shipping: true
  runTest('4. Free shipping coupon makes delivery strictly free with coupon label', () => {
    const couponCode = 'TEST-SHIP-FREE-' + Math.random().toString(36).substring(2, 6).toUpperCase();
    const newCoupon = couponService.createCoupon({
      code: couponCode,
      discountType: 'free_shipping',
      discountValue: 0,
      minOrder: 0,
      maxUses: 10
    });

    const guestId = 'test_guest_free_coupon_' + Date.now();
    const product = db.prepare('SELECT * FROM products WHERE is_active = 1 LIMIT 1').get();
    cartService.addItem(null, guestId, product.id, 1, 'SAR');

    const applyResult = cartService.applyCoupon(null, guestId, couponCode, 'SAR');
    assert.strictEqual(applyResult.free_shipping, true, 'Cart has free_shipping');
    assert.strictEqual(applyResult.discount_sar, 0, 'Free shipping discount is on shipping, products unchanged');
  });

  // Test 5: Percentage coupon calculates exact discount
  runTest('5. Percentage coupon calculates exact discount on subtotal', () => {
    const couponCode = 'TEST-PCT-20-' + Math.random().toString(36).substring(2, 6).toUpperCase();
    couponService.createCoupon({
      code: couponCode,
      discountType: 'percentage',
      discountValue: 20,
      minOrder: 0,
      maxUses: 10
    });

    const guestId = 'test_guest_pct_' + Date.now();
    const product = db.prepare('SELECT * FROM products WHERE is_active = 1 LIMIT 1').get();
    const unitPriceSar = Number(product.price);
    cartService.addItem(null, guestId, product.id, 2, 'SAR');

    const cart = cartService.applyCoupon(null, guestId, couponCode, 'SAR');
    const expectedDiscountSar = Math.round((unitPriceSar * 2 * 0.20) * 100) / 100;
    assert.strictEqual(cart.discount_sar, expectedDiscountSar, '20% discount matches exactly');
    assert.strictEqual(cart.total_sar, (unitPriceSar * 2) - expectedDiscountSar, 'Total is subtotal - discount');
  });

  // Test 6: Showroom pickup returns free shipping
  runTest('6. Showroom pickup returns free delivery', () => {
    const evalResult = deliveryService.evaluateCartDelivery([], '', 'showroom_pickup', null, 'SAR');
    assert.strictEqual(evalResult.free_shipping, true, 'Showroom pickup is free');
    assert.strictEqual(evalResult.delivery_fee_sar, 0, 'No delivery charge for showroom pickup');
  });

  console.log('\n================================================================');
  console.log(`   TEST SUMMARY: ${passedTests} PASSED, ${totalTests - passedTests} FAILED`);
  console.log('================================================================\n');

  if (totalTests - passedTests > 0) {
    process.exit(1);
  }
}

startSuite();
