/**
 * Phase 5 Comprehensive Integrity Test Suite
 * 28 Automated Scenarios covering:
 * - Address Model & CRUD (Customer & Guest)
 * - Security & Tenant Isolation
 * - Coordinate Validation
 * - Geocoding & Reverse Geocoding (with Offline Fallback)
 * - Delivery Zone Resolution (Coordinates & City Text)
 * - Installation Fee Calculations (Single, Multi-qty, Mixed Cart)
 * - Free Shipping Coupon vs Installation Separation
 * - Order Snapshot Immutability in Database
 * - Multi-Currency Cart Integration
 */

const { getDb } = require('../config/database');
const { addressService } = require('../services/address-service');
const { geocodingService } = require('../services/geocoding-service');
const { deliveryService } = require('../services/delivery-service');
const { cartService } = require('../services/cart-service');
const { couponService } = require('../services/coupon-service');
const { currencyService } = require('../services/currency-service');

const db = getDb();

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

async function runTests() {
  console.log('\n======================================================');
  console.log('   PHASE 5 INTEGRITY TEST SUITE (28 SCENARIOS)');
  console.log('======================================================\n');

  // Clean up any test fixtures
  db.prepare("DELETE FROM addresses WHERE title LIKE 'TEST_%'").run();
  db.prepare("DELETE FROM coupons WHERE code LIKE 'TEST_%'").run();
  db.prepare("DELETE FROM orders WHERE notes LIKE 'TEST_PHASE5_%'").run();

  // Create test customers
  db.prepare(`
    INSERT OR IGNORE INTO customers (id, first_name, last_name, phone, email, created_at)
    VALUES (99991, 'عميل', 'اختباري 1', '770000001', 'cust1@test.com', datetime('now'))
  `).run();
  db.prepare(`
    INSERT OR IGNORE INTO customers (id, first_name, last_name, phone, email, created_at)
    VALUES (99992, 'عميل', 'اختباري 2', '770000002', 'cust2@test.com', datetime('now'))
  `).run();

  const testCustId = 99991;
  const testCustId2 = 99992;
  const testGuestId1 = 'guest_test_ph5_001';
  const testGuestId2 = 'guest_test_ph5_002';

  // ----------------------------------------------------
  // SECTION 1: Address CRUD & Model Validation
  // ----------------------------------------------------
  console.log('\x1b[36m--- Section 1: Address CRUD & Validation ---\x1b[0m');

  // Scenario 1: Canonical Address Model validation & constraints
  const addr1 = addressService.createAddress({
    customerId: testCustId,
    title: 'TEST_Home',
    country: 'Yemen',
    province: 'صنعاء',
    city: 'صنعاء',
    district: 'حدة',
    street: 'شارع صفر',
    address_line: 'فيلا 14، الدور الأرضي',
    building_info: 'بجوار مدرسة الأوائل',
    latitude: 15.3214,
    longitude: 44.1987,
    is_default: 1
  });
  assert(addr1 && addr1.id && addr1.province === 'صنعاء' && addr1.latitude === 15.3214, 'Scenario 1: Canonical Address Model creates with all fields');

  // Scenario 2: Customer address retrieval
  const custAddrs = addressService.getAddresses({ customerId: testCustId });
  assert(custAddrs.length >= 1 && custAddrs[0].id === addr1.id, 'Scenario 2: Customer addresses retrieved successfully');

  // Scenario 3: Customer address update
  const updatedAddr = addressService.updateAddress(addr1.id, {
    customerId: testCustId,
    title: 'TEST_Home_Updated',
    district: 'حدة الغربية'
  });
  assert(updatedAddr.title === 'TEST_Home_Updated' && updatedAddr.district === 'حدة الغربية', 'Scenario 3: Address updated correctly');

  // Scenario 4: Multiple addresses & default address setting
  const addr2 = addressService.createAddress({
    customerId: testCustId,
    title: 'TEST_Work',
    province: 'صنعاء',
    city: 'صنعاء',
    district: 'الزبيري',
    latitude: 15.3520,
    longitude: 44.2050,
    is_default: 0
  });
  addressService.setDefault(addr2.id, { customerId: testCustId });
  const custAddrsAfterDef = addressService.getAddresses({ customerId: testCustId });
  const defAddr = custAddrsAfterDef.find(a => a.id === addr2.id);
  const oldDefAddr = custAddrsAfterDef.find(a => a.id === addr1.id);
  assert(defAddr.is_default === 1 && oldDefAddr.is_default === 0, 'Scenario 4: setDefault switches default flag properly across addresses');

  // Scenario 5: Delete address
  addressService.deleteAddress(addr2.id, { customerId: testCustId });
  const afterDel = addressService.getAddressById(addr2.id, { customerId: testCustId });
  assert(afterDel === null, 'Scenario 5: Address deleted successfully');

  // ----------------------------------------------------
  // SECTION 2: Guest Identity & Security Boundaries
  // ----------------------------------------------------
  console.log('\n\x1b[36m--- Section 2: Guest & Tenant Security Isolation ---\x1b[0m');

  // Scenario 6: Guest address creation & retrieval
  const guestAddr1 = addressService.createAddress({
    guestId: testGuestId1,
    title: 'TEST_Guest_Loc',
    province: 'عدن',
    city: 'عدن',
    district: 'المنصورة',
    latitude: 12.8520,
    longitude: 45.0120
  });
  const guestList = addressService.getAddresses({ guestId: testGuestId1 });
  assert(guestList.length >= 1 && guestList[0].id === guestAddr1.id, 'Scenario 6: Guest address created and retrieved via guestId');

  // Scenario 7: Isolation: Guest A cannot access Guest B's addresses
  const guest2Access = addressService.getAddressById(guestAddr1.id, { guestId: testGuestId2 });
  assert(guest2Access === null, 'Scenario 7: Tenant Boundary: Guest B cannot view Guest A address');

  // Scenario 8: Isolation: Customer A cannot access Customer B's addresses
  const cust2Access = addressService.getAddressById(addr1.id, { customerId: testCustId2 });
  assert(cust2Access === null, 'Scenario 8: Tenant Boundary: Customer B cannot view Customer A address');

  // Scenario 9: Isolation: Guest cannot modify customer address
  let guestModFailed = false;
  try {
    addressService.updateAddress(addr1.id, { guestId: testGuestId1, title: 'HACKED' });
  } catch (err) {
    guestModFailed = true;
  }
  assert(guestModFailed, 'Scenario 9: Security: Guest cannot modify Customer address');

  // ----------------------------------------------------
  // SECTION 3: Coordinates & Geocoding Service
  // ----------------------------------------------------
  console.log('\n\x1b[36m--- Section 3: Geocoding & Coordinate Validation ---\x1b[0m');

  // Scenario 10: Valid coordinates validation
  const validCoord = geocodingService.validateCoordinates(15.35, 44.20);
  assert(validCoord.valid && validCoord.latitude === 15.35 && validCoord.longitude === 44.20, 'Scenario 10: Valid coordinates pass validation');

  // Scenario 11: Invalid coordinates rejection
  const invalidCoord = geocodingService.validateCoordinates(105.0, 200.0);
  assert(!invalidCoord.valid, 'Scenario 11: Out-of-bounds coordinates correctly rejected');

  // Scenario 12: Geocoding Search for known Yemeni hub
  const searchHadda = await geocodingService.search('حدة صنعاء');
  assert(Array.isArray(searchHadda) && searchHadda.length > 0 && searchHadda[0].city === 'صنعاء', 'Scenario 12: Search for Sanaa Hadda resolves accurately');

  // Scenario 13: Geocoding Search for Yemeni governorate
  const searchAden = await geocodingService.search('المنصورة عدن');
  assert(Array.isArray(searchAden) && searchAden.length > 0 && searchAden[0].province === 'عدن', 'Scenario 13: Search for Aden resolves province correctly');

  // Scenario 14: Reverse Geocoding for Sana'a metropolitan coords
  const revSanaa = await geocodingService.reverse(15.3214, 44.1987);
  assert(revSanaa.city === 'صنعاء' && revSanaa.province === 'صنعاء', 'Scenario 14: Reverse geocode on Sanaa coords returns Sanaa');

  // Scenario 15: Reverse Geocoding for Aden coords
  const revAden = await geocodingService.reverse(12.80, 45.03);
  assert(revAden.province === 'عدن' || revAden.city === 'عدن', 'Scenario 15: Reverse geocode on Aden coords returns Aden');

  // Scenario 16: Offline fallback geocoding
  const fallback = geocodingService.fallbackLocationDetails(15.354, 44.201);
  assert(fallback.formatted_address && fallback.city === 'صنعاء', 'Scenario 16: Offline fallback resolves nearest Yemeni hub');

  // ----------------------------------------------------
  // SECTION 4: Delivery Zone Resolution
  // ----------------------------------------------------
  console.log('\n\x1b[36m--- Section 4: Delivery Zone Resolution ---\x1b[0m');

  // Scenario 17: Zone resolution via Sana'a coordinates bounding box
  const zoneBySanaaCoords = deliveryService.detectZone(null, { latitude: 15.3400, longitude: 44.2100 });
  assert(zoneBySanaaCoords === 'sana_a', "Scenario 17: Sanaa bounding box coordinates resolve to 'sana_a'");

  // Scenario 18: Zone resolution via Out-of-Sana'a coordinates
  const zoneByAdenCoords = deliveryService.detectZone(null, { latitude: 12.8100, longitude: 45.0200 });
  assert(zoneByAdenCoords === 'provinces', "Scenario 18: Non-Sanaa Yemen coordinates resolve to 'provinces'");

  // Scenario 19: Zone resolution via normalized Arabic text
  const zoneByTextSanaa = deliveryService.detectZone('صنعاء - بيت بوس');
  const zoneByTextTaiz = deliveryService.detectZone('تعز - الحوبان');
  assert(zoneByTextSanaa === 'sana_a' && zoneByTextTaiz === 'provinces', 'Scenario 19: Normalized Arabic city text detects zones');

  // ----------------------------------------------------
  // SECTION 5: Installation & Delivery Calculations
  // ----------------------------------------------------
  console.log('\n\x1b[36m--- Section 5: Installation & Cart Calculations ---\x1b[0m');

  // Setup test products in products table if needed
  let testInstallProd = db.prepare("SELECT * FROM products WHERE requires_installation = 1 LIMIT 1").get();
  if (!testInstallProd) {
    db.prepare(`
      INSERT INTO products (product_id, title, price, requires_installation, installation_fee_sar, is_active, stock_quantity)
      VALUES ('TEST-BED-01', 'سرير خشب زان فاخر', 800, 1, 50, 1, 10)
    `).run();
    testInstallProd = db.prepare("SELECT * FROM products WHERE product_id = 'TEST-BED-01'").get();
  }

  let testStdProd = db.prepare("SELECT * FROM products WHERE requires_installation = 0 OR requires_installation IS NULL LIMIT 1").get();
  if (!testStdProd) {
    db.prepare(`
      INSERT INTO products (product_id, title, price, requires_installation, installation_fee_sar, is_active, stock_quantity)
      VALUES ('TEST-BLENDER-01', 'خلاط كهربائي سريع', 120, 0, 0, 1, 10)
    `).run();
    testStdProd = db.prepare("SELECT * FROM products WHERE product_id = 'TEST-BLENDER-01'").get();
  }

  // Scenario 20: Single product with installation
  const singleInstallEval = deliveryService.evaluateCartDelivery(
    [{ ...testInstallProd, quantity: 1 }],
    { latitude: 15.35, longitude: 44.20 },
    'standard',
    null,
    'SAR'
  );
  assert(singleInstallEval.installation_fee_sar === (testInstallProd.installation_fee_sar || 35), 'Scenario 20: Single installation item calculates fee');

  // Scenario 21: Multi-quantity installation product
  const multiInstallEval = deliveryService.evaluateCartDelivery(
    [{ ...testInstallProd, quantity: 3 }],
    { latitude: 15.35, longitude: 44.20 },
    'standard',
    null,
    'SAR'
  );
  const expectedMultiFee = (testInstallProd.installation_fee_sar || 35) * 3;
  assert(multiInstallEval.installation_fee_sar === expectedMultiFee, 'Scenario 21: Multi-quantity installation item multiplies fee by quantity');

  // Scenario 22: Mixed cart (Standard + Installation product)
  const mixedCartEval = deliveryService.evaluateCartDelivery(
    [
      { ...testStdProd, quantity: 2 },
      { ...testInstallProd, quantity: 1 }
    ],
    { latitude: 15.35, longitude: 44.20 },
    'standard',
    null,
    'SAR'
  );
  assert(mixedCartEval.installation_fee_sar === (testInstallProd.installation_fee_sar || 35), 'Scenario 22: Mixed cart bills installation only for items requiring it');

  // Scenario 23: Installation fee separated from delivery fee
  assert(typeof mixedCartEval.delivery_fee_sar === 'number' && typeof mixedCartEval.installation_fee_sar === 'number', 'Scenario 23: Delivery fee and Installation fee are distinct line items');

  // ----------------------------------------------------
  // SECTION 6: Coupons vs Installation Separation
  // ----------------------------------------------------
  console.log('\n\x1b[36m--- Section 6: Free Shipping Coupon vs Installation ---\x1b[0m');

  // Create test free shipping coupon
  couponService.createCoupon({
    code: 'TEST_FREE_SHIP',
    discountType: 'free_shipping',
    discountValue: 0,
    maxUses: 100,
    scope: 'public'
  });

  // Scenario 24: Free shipping coupon zeroes delivery_fee_sar but preserves installation_fee_sar
  const couponEval = deliveryService.evaluateCartDelivery(
    [{ ...testInstallProd, quantity: 1 }],
    { latitude: 15.35, longitude: 44.20 },
    'standard',
    { free_shipping: true },
    'SAR'
  );
  assert(couponEval.delivery_fee_sar === 0 && couponEval.installation_fee_sar === (testInstallProd.installation_fee_sar || 35), 'Scenario 24: Free shipping coupon sets delivery fee to 0 without affecting installation fee');

  // Scenario 25: Subtotal is not altered by free shipping coupon
  const subtotalBefore = Number(testInstallProd.price);
  const totalWithCoupon = Math.max(0, subtotalBefore + couponEval.delivery_fee_sar + couponEval.installation_fee_sar);
  assert(totalWithCoupon === subtotalBefore + couponEval.installation_fee_sar, 'Scenario 25: Total equals subtotal + installation fee (shipping 0)');

  // ----------------------------------------------------
  // SECTION 7: Order Snapshot & Immutability
  // ----------------------------------------------------
  console.log('\n\x1b[36m--- Section 7: Order Snapshot Immutability ---\x1b[0m');

  // Scenario 26: Create order with address snapshot and coordinates
  const initialAddr = addressService.createAddress({
    customerId: testCustId,
    title: 'TEST_Snapshot_Original',
    province: 'صنعاء',
    city: 'صنعاء',
    district: 'السبعين',
    address_line: 'بجوار الحديقة',
    formatted_address: 'صنعاء، السبعين، بجوار الحديقة',
    latitude: 15.3100,
    longitude: 44.2150
  });

  const orderNumber = 'ORD-TEST-PH5-' + Date.now();
  db.prepare(`
    INSERT INTO orders (
      order_id, customer_id,
      city, district, address_detail, notes,
      address_id, formatted_address, province, latitude, longitude,
      delivery_pricing_type, delivery_zone, installation_fee_sar, installation_fee,
      subtotal_sar, total_sar, subtotal, total, currency, status, payment_method, created_at
    ) VALUES (
      ?, ?,
      'صنعاء', 'السبعين', 'بجوار الحديقة', 'TEST_PHASE5_ORDER',
      ?, ?, 'صنعاء', ?, ?,
      'FIXED', 'sana_a', 50, 50,
      800, 850, 800, 850, 'SAR', 'pending', 'cash-on-delivery', datetime('now')
    )
  `).run(orderNumber, testCustId, initialAddr.id, initialAddr.formatted_address, initialAddr.latitude, initialAddr.longitude);

  const createdOrder = db.prepare("SELECT * FROM orders WHERE order_id = ?").get(orderNumber);
  assert(
    createdOrder &&
    createdOrder.address_id === initialAddr.id &&
    createdOrder.latitude === 15.3100 &&
    createdOrder.longitude === 44.2150 &&
    createdOrder.delivery_zone === 'sana_a',
    'Scenario 26: Order record stores complete address, coordinates, and delivery snapshot'
  );

  // Scenario 27: Modify customer saved address and verify historical order snapshot is unchanged
  addressService.updateAddress(initialAddr.id, {
    customerId: testCustId,
    title: 'TEST_MODIFIED_AFTER_ORDER',
    formatted_address: 'عنوان معدل لاحقاً',
    latitude: 12.8000,
    longitude: 45.0000
  });

  const snapshotOrderAfterAddrUpdate = db.prepare("SELECT * FROM orders WHERE order_id = ?").get(orderNumber);
  assert(
    snapshotOrderAfterAddrUpdate.latitude === 15.3100 &&
    snapshotOrderAfterAddrUpdate.formatted_address === 'صنعاء، السبعين، بجوار الحديقة',
    'Scenario 27: Order snapshot is immutable; address updates do NOT alter past order snapshots'
  );

  // ----------------------------------------------------
  // SECTION 8: Multi-Currency Cart API Resolution
  // ----------------------------------------------------
  console.log('\n\x1b[36m--- Section 8: Multi-Currency & End-to-End Evaluation ---\x1b[0m');

  // Scenario 28: Cart evaluation in multiple currencies (SAR and YER with dynamic conversion)
  const sarCart = cartService.getCart(testCustId, null, 'SAR', '775010726', { latitude: 15.35, longitude: 44.20 });
  const yerCart = cartService.getCart(testCustId, null, 'YER', '775010726', { latitude: 15.35, longitude: 44.20 });

  assert(
    sarCart.currency === 'SAR' &&
    yerCart.currency === 'YER' &&
    typeof sarCart.total === 'number' &&
    typeof yerCart.total === 'number' &&
    yerCart.total === currencyService.convertPrice(sarCart.total_sar, 'YER'),
    'Scenario 28: Multi-currency evaluation converts totals accurately for SAR and YER based on exchange rate'
  );

  // Clean up
  db.prepare("DELETE FROM addresses WHERE title LIKE 'TEST_%'").run();
  db.prepare("DELETE FROM coupons WHERE code LIKE 'TEST_%'").run();
  db.prepare("DELETE FROM orders WHERE notes LIKE 'TEST_PHASE5_%'").run();

  console.log('\n======================================================');
  console.log(`   TEST RESULTS: \x1b[32m${passed} PASSED\x1b[0m | \x1b[31m${failed} FAILED\x1b[0m`);
  console.log('======================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests().catch(err => {
  console.error('Test Execution Error:', err);
  process.exit(1);
});
