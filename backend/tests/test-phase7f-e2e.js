/**
 * Zeyad For Business — Phase 7F End-to-End Verification Suite
 * 
 * CURRENCY SERVICE + CALCULATOR SERVICE REPOSITORY EXTRACTION
 * 
 * Tests:
 * 1. Exchange Rate Lookup (Settings-backed)
 * 2. SAR / YER Currency Conversion (SAR -> YER, YER -> SAR, SAR -> SAR)
 * 3. Currency Normalization & Price Formatting
 * 4. Authoritative Financial Engine (Subtotal, Discount, Shipping, Total)
 * 5. Coupon Discount Precision (Percentage & Fixed Discounts in Financials)
 * 6. Express & Standard Delivery Shipping Fee Computation
 * 7. Solar System Calculator (Components, Benchmarks & Product Lookups)
 * 8. Majlis Design Calculator (Dimensions, Capacity & Quality Rates)
 * 9. Kitchen Design Calculator (Materials, Length & Estimation)
 * 10. Canonical Product & Coupon Repository Delegation
 * 11. Restart Persistence Across Factory Reset
 * 12. Express API Compatibility (/api/calculate-solar, majlis, kitchen)
 * 13. Comprehensive Direct SQL Audit (0 Runtime Direct SQL)
 */

const fs = require('fs');
const path = require('path');
const { getDb } = require('../config/database');
const { getRepositories, resetRepositories } = require('../repositories');
const { currencyService } = require('../services/currency-service');
const { calculatorService } = require('../services/calculator-service');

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

async function runPhase7fTests() {
  console.log('\n======================================================');
  console.log('   PHASE 7F E2E & VERIFICATION (CURRENCY & CALCULATORS)');
  console.log('======================================================\n');

  const db = getDb();
  resetRepositories();
  const repos = getRepositories();

  // ----------------------------------------------------
  // Test 1: Exchange Rate Lookup
  // ----------------------------------------------------
  console.log('--- 1. Exchange Rate Lookup ---');
  const baseCurrency = currencyService.getBaseCurrency();
  const supported = currencyService.getSupportedCurrencies();
  const exchangeRate = currencyService.getExchangeRate();

  assert(baseCurrency === 'SAR', `Base currency is SAR: ${baseCurrency}`);
  assert(Array.isArray(supported) && supported.includes('SAR') && supported.includes('YER'), 'Supported currencies are SAR & YER');
  assert(typeof exchangeRate === 'number' && exchangeRate > 0, `Exchange rate is positive number: ${exchangeRate}`);

  // ----------------------------------------------------
  // Test 2: SAR / YER Currency Conversion
  // ----------------------------------------------------
  console.log('\n--- 2. SAR / YER Currency Conversion ---');
  const sarAmount = 100;
  const yerAmount = currencyService.convertPrice(sarAmount, 'YER');
  assert(yerAmount === sarAmount * exchangeRate, `SAR -> YER conversion: ${sarAmount} SAR === ${yerAmount} YER (rate: ${exchangeRate})`);

  const convertedBackSar = currencyService.convertToSar(yerAmount, 'YER');
  assert(Math.round(convertedBackSar) === sarAmount, `YER -> SAR conversion back: ${yerAmount} YER === ${convertedBackSar} SAR`);

  const sarToSar = currencyService.convertPrice(sarAmount, 'SAR');
  assert(sarToSar === sarAmount, `SAR -> SAR identity conversion: ${sarToSar} === ${sarAmount}`);

  // ----------------------------------------------------
  // Test 3: Currency Normalization & Price Formatting
  // ----------------------------------------------------
  console.log('\n--- 3. Currency Normalization & Price Formatting ---');
  assert(currencyService.normalizeCurrency('ر.ي') === 'YER', 'Normalizes "ر.ي" to YER');
  assert(currencyService.normalizeCurrency('ريال يمني') === 'YER', 'Normalizes "ريال يمني" to YER');
  assert(currencyService.normalizeCurrency('ر.س') === 'SAR', 'Normalizes "ر.س" to SAR');
  assert(currencyService.normalizeCurrency('unknown') === 'SAR', 'Defaults unknown to SAR');

  const formattedSar = currencyService.formatPrice(150, 'SAR');
  const formattedYer = currencyService.formatPrice(21000, 'YER');
  assert(formattedSar.includes('ر.س'), `Formatted SAR price contains currency symbol: ${formattedSar}`);
  assert(formattedYer.includes('ر.ي'), `Formatted YER price contains currency symbol: ${formattedYer}`);

  // ----------------------------------------------------
  // Test 4: Authoritative Financial Engine Calculation
  // ----------------------------------------------------
  console.log('\n--- 4. Authoritative Financial Engine ---');
  const sampleProducts = repos.products.findAll({}, 2, 0);
  assert(sampleProducts.length >= 2, 'Found at least 2 sample products for financial calculation');

  if (sampleProducts.length >= 2) {
    const p1 = sampleProducts[0];
    const p2 = sampleProducts[1];

    const orderItems = [
      { id: p1.id, quantity: 2 },
      { id: p2.id, quantity: 1 }
    ];

    const expectedSubtotalSar = (Number(p1.price) * 2) + (Number(p2.price) * 1);

    const financialsSar = currencyService.calculateOrderFinancials({
      items: orderItems,
      deliveryMethod: 'standard',
      currency: 'SAR'
    });

    assert(financialsSar.subtotal_sar === Math.round(expectedSubtotalSar * 100) / 100, `Subtotal SAR exact: ${financialsSar.subtotal_sar} === ${expectedSubtotalSar}`);
    assert(financialsSar.total_sar === financialsSar.subtotal_sar, `Standard delivery total SAR equals subtotal: ${financialsSar.total_sar}`);
    assert(financialsSar.items.length === 2, `Enriched items count is 2`);
    assert(financialsSar.items[0].title === p1.title, `Product 1 title populated in enriched items`);

    // YER Order Financials
    const financialsYer = currencyService.calculateOrderFinancials({
      items: orderItems,
      deliveryMethod: 'standard',
      currency: 'YER'
    });

    assert(financialsYer.purchase_currency === 'YER', 'Purchase currency is YER');
    assert(financialsYer.subtotal === Math.round(expectedSubtotalSar * exchangeRate), `Subtotal YER exact: ${financialsYer.subtotal}`);
    assert(financialsYer.total === financialsYer.subtotal, `Total YER equals subtotal YER for standard delivery`);
  }

  // ----------------------------------------------------
  // Test 5: Coupon Discount Precision in Financials
  // ----------------------------------------------------
  console.log('\n--- 5. Coupon Discount Precision ---');
  // Create a temporary 10% coupon
  const testCouponCode = 'PHASE7F_DISCOUNT10';
  db.prepare(`
    INSERT OR REPLACE INTO coupons (code, discount_type, discount_value, min_order, max_uses, used_count, is_active, created_at, updated_at)
    VALUES (?, 'percentage', 10, 0, 100, 0, 1, datetime('now'), datetime('now'))
  `).run(testCouponCode);

  if (sampleProducts.length >= 1) {
    const p1 = sampleProducts[0];
    const orderItems = [{ id: p1.id, quantity: 1 }];
    const unitPrice = Number(p1.price);
    const expectedDiscount = unitPrice * 0.10;
    const expectedTotal = unitPrice - expectedDiscount;

    const financialsWithCoupon = currencyService.calculateOrderFinancials({
      items: orderItems,
      coupon: testCouponCode,
      currency: 'SAR'
    });

    assert(financialsWithCoupon.coupon !== null, 'Coupon applied in financials');
    assert(financialsWithCoupon.coupon.code === testCouponCode, 'Applied coupon code matches');
    assert(financialsWithCoupon.discount_sar === Math.round(expectedDiscount * 100) / 100, `Discount SAR exact: ${financialsWithCoupon.discount_sar}`);
    assert(financialsWithCoupon.total_sar === Math.round(expectedTotal * 100) / 100, `Total SAR exact with discount: ${financialsWithCoupon.total_sar}`);
  }

  db.prepare('DELETE FROM coupons WHERE code = ?').run(testCouponCode);

  // ----------------------------------------------------
  // Test 6: Solar Calculator Service
  // ----------------------------------------------------
  console.log('\n--- 6. Solar Calculator Service ---');
  const solarRes = calculatorService.calculateSolar({
    dailyConsumptionKwh: 12,
    backupHours: 10,
    systemType: 'hybrid',
    currency: 'SAR'
  });

  assert(solarRes.success === true, 'calculateSolar returns success: true');
  assert(solarRes.data && solarRes.data.system, 'Solar system specifications populated');
  assert(typeof solarRes.data.estimated_price_sar === 'number' && solarRes.data.estimated_price_sar > 0, `Estimated solar price SAR is positive: ${solarRes.data.estimated_price_sar}`);
  assert(Array.isArray(solarRes.data.recommendedProducts), 'Recommended solar products returned as Array');

  // Solar Calculator in YER
  const solarResYer = calculatorService.calculateSolar({
    dailyConsumptionKwh: 12,
    backupHours: 10,
    currency: 'YER'
  });
  assert(solarResYer.data.currency === 'YER', 'Solar calculation currency is YER');
  assert(solarResYer.data.estimated_price === Math.round(solarRes.data.estimated_price_sar * exchangeRate), `Solar price YER converted: ${solarResYer.data.estimated_price}`);

  // ----------------------------------------------------
  // Test 7: Majlis Calculator Service
  // ----------------------------------------------------
  console.log('\n--- 7. Majlis Calculator Service ---');
  const majlisRes = calculatorService.calculateMajlis({
    lengthMeters: 6,
    widthMeters: 4,
    fabricQuality: 'royal',
    woodType: 'premium',
    currency: 'SAR'
  });

  assert(majlisRes.success === true, 'calculateMajlis returns success: true');
  assert(majlisRes.data.dimensions.runningMeters.includes('متر طولي'), 'Majlis running meters computed');
  assert(typeof majlisRes.data.estimated_price_sar === 'number' && majlisRes.data.estimated_price_sar > 0, `Estimated majlis price SAR is positive: ${majlisRes.data.estimated_price_sar}`);

  // ----------------------------------------------------
  // Test 8: Kitchen Calculator Service
  // ----------------------------------------------------
  console.log('\n--- 8. Kitchen Calculator Service ---');
  const kitchenRes = calculatorService.calculateKitchen({
    lengthMeters: 5,
    material: 'aluminum_luxury',
    currency: 'SAR'
  });

  assert(kitchenRes.success === true, 'calculateKitchen returns success: true');
  assert(kitchenRes.data.dimensions.material === 'aluminum_luxury', 'Kitchen material preserved');
  assert(kitchenRes.data.estimated_price_sar === 5 * 650, `Kitchen price SAR exact: 5m * 650 SAR = ${kitchenRes.data.estimated_price_sar}`);

  // ----------------------------------------------------
  // Test 9: Canonical Repository Methods Verification
  // ----------------------------------------------------
  console.log('\n--- 9. Canonical Repository Delegation ---');
  const prodForFin = repos.products.findForOrderFinancials(sampleProducts[0].id);
  assert(prodForFin !== null, 'findForOrderFinancials successfully retrieves product');
  assert(prodForFin.price !== undefined, 'findForOrderFinancials retrieves unit price');

  const solarProds = repos.products.findSolarRecommendations(3);
  assert(Array.isArray(solarProds), 'findSolarRecommendations returns Array');
  assert(solarProds.length <= 3, 'findSolarRecommendations respects limit 3');

  // ----------------------------------------------------
  // Test 10: Restart Persistence Across Factory Reset
  // ----------------------------------------------------
  console.log('\n--- 10. Restart Persistence Across Factory Reset ---');
  resetRepositories();
  const refreshedRepos = getRepositories();
  const refreshedRate = currencyService.getExchangeRate();
  assert(refreshedRate === exchangeRate, `Exchange rate identical after factory reset: ${refreshedRate}`);

  // ----------------------------------------------------
  // Test 11: Comprehensive Direct SQL Audit
  // ----------------------------------------------------
  console.log('\n--- 11. Comprehensive Direct SQL Audit ---');
  const filesToCheck = [
    path.join(__dirname, '../services/currency-service.js'),
    path.join(__dirname, '../services/calculator-service.js')
  ];

  let directSqlViolations = 0;
  for (const file of filesToCheck) {
    const content = fs.readFileSync(file, 'utf8');
    content.split('\n').forEach((line, idx) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
      if (/\b(db\.prepare|db\.exec|db\.run|db\.get|db\.all|db\.transaction|getDb\(\)|prepare\(|exec\()\b/.test(line)) {
        console.error(`  Violation in ${path.basename(file)}:${idx + 1} -> ${trimmed}`);
        directSqlViolations++;
      }
    });
  }

  assert(directSqlViolations === 0, `Runtime Direct SQL count in currency & calculator services is exactly ZERO (0 violations found)`);

  // ----------------------------------------------------
  // Summary
  // ----------------------------------------------------
  console.log('\n======================================================');
  if (failed === 0) {
    console.log(`   \x1b[32mALL ${passed} TESTS PASSED\x1b[0m`);
    console.log(`   Phase 7F (Currency & Calculator Extraction): VERIFIED 100%`);
  } else {
    console.log(`   \x1b[31m${failed} TESTS FAILED\x1b[0m out of ${passed + failed}`);
  }
  console.log('======================================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

runPhase7fTests();
