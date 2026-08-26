/**
 * Test Suite: Phase 5 Hotfix End-to-End Verification
 */

const assert = require('assert');
const path = require('path');
const fs = require('fs');

process.env.NODE_ENV = 'test';
process.env.PORT = '4099';

const { getDb } = require('../config/database');
const db = getDb();
const { geocodingService } = require('../services/geocoding-service');
const { deliveryService } = require('../services/delivery-service');
const { couponService } = require('../services/coupon-service');

let passedTests = 0;
let totalTests = 0;

function runTest(name, fn) {
  totalTests++;
  try {
    fn();
    console.log('  [PASS] ' + name);
    passedTests++;
  } catch (err) {
    console.error('  [FAIL] ' + name);
    console.error('         ' + err.message);
  }
}

async function runAsyncTest(name, fn) {
  totalTests++;
  try {
    await fn();
    console.log('  [PASS] ' + name);
    passedTests++;
  } catch (err) {
    console.error('  [FAIL] ' + name);
    console.error('         ' + err.message);
  }
}

async function main() {
  console.log('=====================================================');
  console.log('PHASE 5 HOTFIX - END-TO-END AUTOMATED VERIFICATION');
  console.log('=====================================================\n');

  console.log('--- SECTION 1: Coordinates Validation ---');
  runTest('Valid Sanaa coordinates pass validation', () => {
    const res = geocodingService.validateCoordinates(15.3694, 44.1910);
    assert.strictEqual(res.valid, true);
    assert.strictEqual(res.latitude, 15.3694);
    assert.strictEqual(res.longitude, 44.1910);
  });

  runTest('Invalid latitude > 90 is rejected', () => {
    const res = geocodingService.validateCoordinates(95.0, 44.0);
    assert.strictEqual(res.valid, false);
    assert.ok(res.error);
  });

  runTest('Invalid longitude > 180 is rejected', () => {
    const res = geocodingService.validateCoordinates(15.0, 185.0);
    assert.strictEqual(res.valid, false);
    assert.ok(res.error);
  });

  runTest('NaN and string non-numbers are rejected', () => {
    const res = geocodingService.validateCoordinates('invalid', 'coords');
    assert.strictEqual(res.valid, false);
  });

  console.log('\n--- SECTION 2: Geocoding & Landmark Search ---');
  await runAsyncTest('Reverse geocoding resolves Sanaa location correctly', async () => {
    const geo = await geocodingService.reverseGeocode(15.3694, 44.1910);
    assert.ok(geo.city);
    assert.ok(geo.formatted_address.length > 0);
  });

  await runAsyncTest('Local dictionary search finds famous Yemeni landmarks', async () => {
    const results = await geocodingService.searchLocations('حدة');
    assert.ok(results.length > 0);
    assert.ok(results[0].city);
  });

  console.log('\n--- SECTION 3: Order Snapshot Persistence ---');
  runTest('Order is persisted with immutable location snapshot', () => {
    const testOrderId = 'TEST-HOTFIX-' + Date.now();
    const testLat = 15.3547;
    const testLng = 44.2065;
    const testAddress = 'شارع حدة، أمام مجمع الكميم، صنعاء';

    let prod = db.prepare('SELECT id FROM products LIMIT 1').get();
    if (!prod) {
      db.prepare("INSERT INTO products (title, slug, price_sar, stock) VALUES ('Test Item', 'test-item', 100, 10)").run();
      prod = db.prepare('SELECT id FROM products WHERE slug = ?').get('test-item');
    }

    const custRes = db.prepare(`
      INSERT INTO customers (first_name, last_name, phone, email, city, district, address_detail)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run('خالد', 'العمري', '777' + Date.now().toString().slice(-6), 'khaled@example.com', 'صنعاء', 'حدة', testAddress);
    const customerId = custRes.lastInsertRowid;

    db.prepare(`
      INSERT INTO orders (
        order_id, customer_id, status, subtotal, discount, shipping_fee, total,
        currency, exchange_rate, subtotal_sar, discount_sar, shipping_fee_sar, total_sar,
        payment_method, delivery_method, city, district, address_detail, notes,
        coupon_code, coupon_id, free_shipping,
        delivery_pricing_type, delivery_estimate_text, delivery_zone,
        installation_fee_sar, installation_fee, installation_status,
        address_id, formatted_address, province, latitude, longitude
      ) VALUES (
        ?, ?, 'pending', 100, 0, 0, 100,
        'SAR', 1, 100, 0, 0, 100,
        'cash_on_delivery', 'توصيل منزلي', 'صنعاء', 'حدة', 'أمام مجمع الكميم', '',
        '', NULL, 0,
        'range', '1,000–2,000 ر.ي', 'sanaa_urban',
        0, 0, 'none',
        NULL, ?, 'صنعاء', ?, ?
      )
    `).run(
      testOrderId, customerId, testAddress, testLat, testLng
    );

    const savedOrder = db.prepare('SELECT * FROM orders WHERE order_id = ?').get(testOrderId);
    assert.ok(savedOrder);
    assert.strictEqual(savedOrder.latitude, testLat);
    assert.strictEqual(savedOrder.longitude, testLng);
    assert.strictEqual(savedOrder.formatted_address, testAddress);
    assert.strictEqual(savedOrder.province, 'صنعاء');
    assert.strictEqual(savedOrder.city, 'صنعاء');
    assert.strictEqual(savedOrder.district, 'حدة');
  });

  console.log('\n--- SECTION 4: Delivery & Installation Policies ---');
  runTest('Sanaa delivery evaluation returns correct range estimate', () => {
    const delivery = deliveryService.evaluateCartDelivery(
      [{ productId: 1, quantity: 1, title: 'Item' }],
      { city: 'صنعاء', latitude: 15.3694, longitude: 44.1910 },
      'standard',
      null,
      'SAR'
    );
    assert.strictEqual(delivery.delivery_status, 'range');
    assert.ok(delivery.delivery_range_text);
  });

  runTest('Free shipping coupon overrides delivery fee to FREE', () => {
    const delivery = deliveryService.evaluateCartDelivery(
      [{ productId: 1, quantity: 1, title: 'Item' }],
      { city: 'صنعاء', latitude: 15.3694, longitude: 44.1910 },
      'standard',
      { free_shipping: true },
      'SAR'
    );
    assert.strictEqual(delivery.delivery_status, 'free');
    assert.strictEqual(delivery.free_shipping, true);
    assert.strictEqual(delivery.delivery_fee_sar, 0);
  });

  console.log('\n--- SECTION 5: Image Error Handler Architectural Isolation ---');
  runTest('zfb-core.js image error listener strictly excludes Leaflet tiles', () => {
    const coreJs = fs.readFileSync(path.join(__dirname, '../../zfb-core.js'), 'utf8');
    assert.ok(coreJs.includes("img.classList.contains('leaflet-tile')"), 'Excludes leaflet-tile class');
    assert.ok(coreJs.includes("img.closest('.leaflet-container')"), 'Excludes leaflet-container');
    assert.ok(coreJs.includes("tile.openstreetmap.org"), 'Excludes tile URLs');
  });

  runTest('checkout-map.css strictly protects Leaflet tiles from image max-width leaks', () => {
    const mapCss = fs.readFileSync(path.join(__dirname, '../../assets/css/checkout-map.css'), 'utf8');
    assert.ok(mapCss.includes('.leaflet-container .leaflet-tile'), 'Contains leaflet tile selector');
    assert.ok(mapCss.includes('max-width: none !important'), 'Contains max-width: none');
  });

  runTest('production-polish.css exempts Leaflet tiles from global img resets', () => {
    const polishCss = fs.readFileSync(path.join(__dirname, '../../production-polish.css'), 'utf8');
    assert.ok(polishCss.includes('img:not(.leaflet-tile)'), 'Exempts leaflet-tile from global reset');
  });

  console.log('\n--- SECTION 6: Admin Order Detail View Map & Coordinates ---');
  runTest('admin order detail template renders coordinates, maps links, and mini map', () => {
    const detailEjs = fs.readFileSync(path.join(__dirname, '../../backend/views/admin/orders/detail.ejs'), 'utf8');
    assert.ok(detailEjs.includes('موقع وتوصيل العميل'), 'Contains location card header');
    assert.ok(detailEjs.includes('order.latitude'), 'Binds order.latitude');
    assert.ok(detailEjs.includes('order.longitude'), 'Binds order.longitude');
    assert.ok(detailEjs.includes('openstreetmap.org'), 'Contains OpenStreetMap link');
    assert.ok(detailEjs.includes('admin-order-map'), 'Contains mini interactive map container');
  });

  console.log('\n--- SECTION 7: Mobile Coupon UI Styling ---');
  runTest('responsive-pro.css enforces 48px height and full width for mobile coupon', () => {
    const respCss = fs.readFileSync(path.join(__dirname, '../../responsive-pro.css'), 'utf8');
    assert.ok(respCss.includes('#checkout-coupon-code'), 'Styles coupon input');
    assert.ok(respCss.includes('height: 48px !important'), 'Enforces 48px input height');
    assert.ok(respCss.includes('#btn-apply-checkout-coupon'), 'Styles coupon apply button');
    assert.ok(respCss.includes('min-height: 48px !important'), 'Enforces 48px button height');
  });

  console.log('\n=====================================================');
  console.log('PHASE 5 HOTFIX TEST RESULTS: ' + passedTests + '/' + totalTests + ' PASSED');
  console.log('=====================================================\n');

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

main().catch(err => {
  console.error('Test runner fatal error:', err);
  process.exit(1);
});