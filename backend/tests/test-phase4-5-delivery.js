/**
 * Zeyad For Business - Phase 4.5 Delivery Policy & Pricing Foundation Test Suite
 * Tests Central Delivery Engine, Zone Pricing, Product Overrides, Installation Separation,
 * Mixed Carts, Free Shipping Coupon Interoperability, Admin Live Updates, and Najm AI.
 */

const assert = require('assert');
const { getDb, initDatabase } = require('../config/database');
const { deliveryService } = require('../services/delivery-service');
const { couponService } = require('../services/coupon-service');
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
  console.log('   STARTING PHASE 4.5 DELIVERY & PRICING TESTS      ');
  console.log('====================================================\n');

  initDatabase();
  const db = getDb();

  // Ensure clean baseline rates
  try {
    const pol = deliveryService.getPolicyByCode('household_sana_a');
    if (pol) {
      deliveryService.updatePolicy(pol.id, { min_price_yer: 1000, max_price_yer: 2000 });
    }
  } catch (_) {}

  // Test 1: Schema Structure
  runTest('1. delivery_policies and delivery_provinces tables exist and are properly seeded', () => {
    const polCols = db.prepare('PRAGMA table_info(delivery_policies)').all().map(c => c.name);
    assert(polCols.includes('code'), 'delivery_policies.code missing');
    assert(polCols.includes('pricing_type'), 'delivery_policies.pricing_type missing');
    assert(polCols.includes('min_price_yer'), 'delivery_policies.min_price_yer missing');
    assert(polCols.includes('max_price_yer'), 'delivery_policies.max_price_yer missing');
    assert(polCols.includes('zone_scope'), 'delivery_policies.zone_scope missing');
    assert(polCols.includes('service_type'), 'delivery_policies.service_type missing');

    const provCols = db.prepare('PRAGMA table_info(delivery_provinces)').all().map(c => c.name);
    assert(provCols.includes('name_ar'), 'delivery_provinces.name_ar missing');
    assert(provCols.includes('zone_type'), 'delivery_provinces.zone_type missing');

    const prodCols = db.prepare('PRAGMA table_info(products)').all().map(c => c.name);
    assert(prodCols.includes('delivery_policy_type'), 'products.delivery_policy_type missing');
    assert(prodCols.includes('requires_installation'), 'products.requires_installation missing');
    assert(prodCols.includes('installation_fee_sar'), 'products.installation_fee_sar missing');

    const orderCols = db.prepare('PRAGMA table_info(orders)').all().map(c => c.name);
    assert(orderCols.includes('delivery_pricing_type'), 'orders.delivery_pricing_type missing');
    assert(orderCols.includes('installation_fee_sar'), 'orders.installation_fee_sar missing');
    assert(orderCols.includes('installation_status'), 'orders.installation_status missing');
  });

  // Test 2: Standard Household Delivery Pricing (Sana'a vs Provinces)
  runTest('2. Standard household delivery: 1,000–2,000 YER in Sana\'a vs 3,000–6,000 YER in Provinces', () => {
    const items = [{ productId: 1, quantity: 1, categoryCode: 'appliances' }];

    // Inside Sana'a (in YER)
    const resSanaa = deliveryService.evaluateCartDelivery(items, 'صنعاء', 'standard', null, 'YER');
    assert.strictEqual(resSanaa.zone, 'sana_a');
    assert.strictEqual(resSanaa.delivery_status, 'range');
    assert.strictEqual(resSanaa.delivery_range_yer.min, 1000);
    assert.strictEqual(resSanaa.delivery_range_yer.max, 2000);
    assert(resSanaa.delivery_text.includes('1,000') || resSanaa.delivery_text.includes('١٬٠٠٠') || resSanaa.delivery_text.includes('١,٠٠٠'), 'Delivery text should include min price');

    // In Provinces (Aden) in YER
    const resAden = deliveryService.evaluateCartDelivery(items, 'عدن', 'standard', null, 'YER');
    assert.strictEqual(resAden.zone, 'provinces');
    assert.strictEqual(resAden.delivery_status, 'range');
    assert.strictEqual(resAden.delivery_range_yer.min, 3000);
    assert.strictEqual(resAden.delivery_range_yer.max, 6000);
  });

  // Test 3: Bedroom Furniture Delivery + Installation
  runTest('3. Bedroom furniture delivery: 10,000–12,000 YER (Sana\'a) & 20,000–30,000 YER (Provinces) with installation', () => {
    const bedroomItems = [{ productId: 'bed-01', quantity: 1, categoryCode: 'bedroom_furniture', categoryName: 'غرف نوم' }];

    // Sana'a
    const resSanaa = deliveryService.evaluateCartDelivery(bedroomItems, 'صنعاء', 'standard', null, 'YER');
    assert.strictEqual(resSanaa.service_type, 'delivery_and_installation');
    assert.strictEqual(resSanaa.requires_installation, true);
    assert.strictEqual(resSanaa.installation_status, 'included');
    assert.strictEqual(resSanaa.delivery_range_yer.min, 10000);
    assert.strictEqual(resSanaa.delivery_range_yer.max, 12000);

    // Provinces (Taiz)
    const resTaiz = deliveryService.evaluateCartDelivery(bedroomItems, 'تعز', 'standard', null, 'YER');
    assert.strictEqual(resTaiz.service_type, 'delivery_and_installation');
    assert.strictEqual(resTaiz.delivery_range_yer.min, 20000);
    assert.strictEqual(resTaiz.delivery_range_yer.max, 30000);
  });

  // Test 4: Free Sana'a Product Setting & Regional Fallback
  runTest('4. Product with "free_sana_a" setting is Free in Sana\'a, but applies standard range in Provinces', () => {
    const freeItem = [{ productId: 'item-free-sana', quantity: 1, delivery_policy_type: 'free_sana_a' }];

    // In Sana'a -> Free
    const resSanaa = deliveryService.evaluateCartDelivery(freeItem, 'صنعاء', 'standard', null, 'YER');
    assert.strictEqual(resSanaa.delivery_status, 'free');
    assert.strictEqual(resSanaa.free_shipping, true);
    assert(resSanaa.delivery_text.includes('مجاني'));

    // In Provinces (Ibb) -> Standard range
    const resIbb = deliveryService.evaluateCartDelivery(freeItem, 'إب', 'standard', null, 'YER');
    assert.strictEqual(resIbb.delivery_status, 'range');
    assert.strictEqual(resIbb.free_shipping, false);
    assert.strictEqual(resIbb.delivery_range_yer.min, 3000);
  });

  // Test 5: "Quote After Confirmation" Product Setting
  runTest('5. Product with "quote_after_confirmation" sets status to quote and never returns 0 or "مجاني"', () => {
    const quoteItem = [{ productId: 'heavy-solar-station', quantity: 1, delivery_policy_type: 'quote_after_confirmation' }];

    const res = deliveryService.evaluateCartDelivery(quoteItem, 'صنعاء', 'standard', null, 'SAR');
    assert.strictEqual(res.delivery_status, 'quote');
    assert.strictEqual(res.free_shipping, false);
    assert.strictEqual(res.delivery_fee_sar, 0);
    assert.strictEqual(res.delivery_text, 'سيتم تقدير رسوم التوصيل والتواصل معك لتأكيد السعر');
  });

  // Test 6: Mixed Cart Logic (Free Item + Non-Free Item)
  runTest('6. Mixed Cart: 1 Free Sana\'a item + 1 Standard item does not grant full cart free delivery in Sana\'a', () => {
    const mixedItems = [
      { productId: 'item-free', quantity: 1, delivery_policy_type: 'free_sana_a' },
      { productId: 'item-standard', quantity: 1, delivery_policy_type: 'default' }
    ];

    const res = deliveryService.evaluateCartDelivery(mixedItems, 'صنعاء', 'standard', null, 'YER');
    assert.strictEqual(res.delivery_status, 'range', 'Cart should not be free because 1 item is non-free');
    assert.strictEqual(res.free_shipping, false);
    assert.strictEqual(res.delivery_range_yer.min, 1000);
  });

  // Test 7: Free Shipping Coupon Override on Top of Policy
  runTest('7. Free Shipping Coupon overrides delivery charge to 0 without altering installation fee', () => {
    const itemsWithSeparateInst = [
      { productId: 'inst-item', quantity: 1, requires_installation: 1, installation_fee_sar: 25 }
    ];

    const coupon = { free_shipping: true };
    const res = deliveryService.evaluateCartDelivery(itemsWithSeparateInst, 'صنعاء', 'standard', coupon, 'SAR');
    assert.strictEqual(res.free_shipping, true);
    assert.strictEqual(res.delivery_fee_sar, 0);
    assert.strictEqual(res.is_coupon_free_shipping, true);
    assert.strictEqual(res.installation_fee_sar, 25, 'Installation fee must remain 25 SAR');
  });

  // Test 8: CRITICAL Admin Price Change Instant Propagation
  runTest('8. Admin updates Household Sana\'a to 1,500–2,500 YER -> instantly reflected in service and Najm without restart', () => {
    const pol = deliveryService.getPolicyByCode('household_sana_a');
    assert(pol, 'household_sana_a policy must exist');

    // Update to 1500–2500 YER
    deliveryService.updatePolicy(pol.id, {
      min_price_yer: 1500,
      max_price_yer: 2500
    }, { full_name: 'Admin Tester' });

    // 1. Check evaluateCartDelivery
    const items = [{ productId: 1, quantity: 1 }];
    const evalRes = deliveryService.evaluateCartDelivery(items, 'صنعاء', 'standard', null, 'YER');
    assert.strictEqual(evalRes.delivery_range_yer.min, 1500, 'Min price should immediately be 1500');
    assert.strictEqual(evalRes.delivery_range_yer.max, 2500, 'Max price should immediately be 2500');

    // 2. Check Najm AI Knowledge Output
    const najmAnswer = deliveryService.getNajmDeliveryAnswer('كم توصيل الأدوات المنزلية في صنعاء؟', { city: 'صنعاء' });
    assert(najmAnswer.includes('1,500') || najmAnswer.includes('١٬٥٠٠') || najmAnswer.includes('١,٥٠٠'), `Najm answer should contain 1,500. Got: ${najmAnswer}`);
    assert(najmAnswer.includes('2,500') || najmAnswer.includes('٢٬٥٠٠') || najmAnswer.includes('٢,٥٠٠'), `Najm answer should contain 2,500. Got: ${najmAnswer}`);

    // Restore to standard 1,000–2,000 YER
    deliveryService.updatePolicy(pol.id, {
      min_price_yer: 1000,
      max_price_yer: 2000
    });
  });

  // Test 9: Showroom Pickup Free Policy
  runTest('9. Showroom Pickup returns free delivery with explicit showroom label', () => {
    const items = [{ productId: 1, quantity: 2 }];
    const res = deliveryService.evaluateCartDelivery(items, 'صنعاء', 'showroom_pickup', null, 'SAR');
    assert.strictEqual(res.service_type, 'showroom_pickup');
    assert.strictEqual(res.delivery_status, 'free');
    assert.strictEqual(res.free_shipping, true);
    assert.strictEqual(res.delivery_fee_sar, 0);
  });

  // Test 10: Public Delivery Page Structured Data
  runTest('10. getPublicDeliveryInfo returns complete structured sections, timeline, and FAQs', () => {
    const info = deliveryService.getPublicDeliveryInfo();
    assert(info.sana_a, 'sana_a section missing');
    assert(info.provinces, 'provinces section missing');
    assert(Array.isArray(info.provinces.provincesList), 'provinces list missing');
    assert(info.provinces.provincesList.length >= 20, 'Should cover all major Yemen provinces');
    assert(Array.isArray(info.faqs) && info.faqs.length >= 3, 'FAQs missing');
  });

  console.log('\n====================================================');
  console.log(`   PHASE 4.5 TEST SUMMARY: ${passedTests} PASSED, ${totalTests - passedTests} FAILED`);
  console.log('====================================================\n');

  if (totalTests - passedTests > 0) {
    process.exit(1);
  }
}

startSuite();
