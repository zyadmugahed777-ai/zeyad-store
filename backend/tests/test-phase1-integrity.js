/**
 * Zeyad For Business - Phase 1 Comprehensive Integrity Test Suite
 * Validates Product Source of Truth, Cart State, Currency & Orders, Session Store, Settings, and Broken Routes.
 */

const assert = require('assert');
const { getDb, initDatabase } = require('../config/database');
const { productService } = require('../services/product-service');
const { cartService } = require('../services/cart-service');
const { currencyService } = require('../services/currency-service');
const { settingsService } = require('../services/settings-service');
const { calculatorService } = require('../services/calculator-service');
const SqliteSessionStore = require('../services/sqlite-session-store');

async function runTests() {
  console.log('\n==================================================');
  console.log('STARTING PHASE 1 CORE COMMERCE INTEGRITY TESTS');
  console.log('==================================================\n');

  const db = initDatabase();
  let passedCount = 0;
  let failedCount = 0;

  function test(name, fn) {
    try {
      fn();
      console.log(`  [PASS] ${name}`);
      passedCount++;
    } catch (err) {
      console.error(`  [FAIL] ${name}`);
      console.error('    Error:', err.message);
      failedCount++;
    }
  }

  async function testAsync(name, fn) {
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
      passedCount++;
    } catch (err) {
      console.error(`  [FAIL] ${name}`);
      console.error('    Error:', err.message);
      failedCount++;
    }
  }

  // ----------------------------------------------------
  // UNIT 1: Product Source of Truth & Central Service
  // ----------------------------------------------------
  console.log('\n--- 1. Testing Product Single Source of Truth & Service ---');

  const testProductCode = `TEST-P-${Date.now()}`;
  let createdProduct = null;

  test('Create Product in SQLite via ProductService', () => {
    createdProduct = productService.createProduct({
      product_id: testProductCode,
      title: 'مكيف سبليت تجريبي للتأكد من مصدر الحقيقة',
      price: 1500,
      old_price: 1700,
      brand: 'توشيبا',
      sku: `SKU-${testProductCode}`,
      stock_quantity: 25,
      is_active: 1
    }, ['/uploads/products/sample.webp'], [{ label: 'القدرة', value: '18000 وحدة' }], [{ q: 'هل يشمل التركيب؟', a: 'نعم' }]);

    assert.ok(createdProduct, 'Product should be created');
    assert.strictEqual(createdProduct.title, 'مكيف سبليت تجريبي للتأكد من مصدر الحقيقة');
    assert.strictEqual(createdProduct.price, 1500);

    // Verify in SQLite directly
    const directDbRow = db.prepare('SELECT * FROM products WHERE id = ?').get(createdProduct.id);
    assert.ok(directDbRow, 'Product must exist in SQLite products table');
    assert.strictEqual(directDbRow.product_id, testProductCode);
  });

  test('Read Product by ID and Code', () => {
    const byId = productService.getProductById(createdProduct.id);
    const byCode = productService.getProductById(testProductCode);
    assert.strictEqual(byId.id, createdProduct.id);
    assert.strictEqual(byCode.id, createdProduct.id);
    assert.strictEqual(byId.specs.length, 1);
    assert.strictEqual(byId.faqs.length, 1);
  });

  test('Search Product with Arabic normalization', () => {
    const { products } = productService.listProducts({ search: 'مكيف سبليت تجريبي' }, { page: 1, limit: 10 });
    assert.ok(products.length > 0, 'Search should find products matching query');
    const found = products.some(p => p.id === createdProduct.id || p.product_id === testProductCode);
    assert.ok(found, 'Created product must be in search results');
  });

  test('Update Product and verify SQLite persistence', () => {
    const updated = productService.updateProduct(createdProduct.id, {
      title: 'مكيف سبليت تجريبي محدث بالكامل',
      price: 1450
    });
    assert.strictEqual(updated.title, 'مكيف سبليت تجريبي محدث بالكامل');
    assert.strictEqual(updated.price, 1450);

    const directDbRow = db.prepare('SELECT title, price FROM products WHERE id = ?').get(createdProduct.id);
    assert.strictEqual(directDbRow.title, 'مكيف سبليت تجريبي محدث بالكامل');
    assert.strictEqual(directDbRow.price, 1450);
  });

  test('Check Stock Availability', () => {
    const availOk = productService.checkStockAvailability(createdProduct.id, 5);
    assert.strictEqual(availOk.available, true);

    const availFail = productService.checkStockAvailability(createdProduct.id, 100);
    assert.strictEqual(availFail.available, false);
  });

  test('Delete Product (Soft archive)', () => {
    productService.deleteProduct(createdProduct.id);
    const archivedProduct = db.prepare('SELECT is_active, is_archived FROM products WHERE id = ?').get(createdProduct.id);
    assert.strictEqual(archivedProduct.is_archived, 1);
    assert.strictEqual(archivedProduct.is_active, 0);

    const checkFetch = productService.getProductById(createdProduct.id);
    assert.strictEqual(checkFetch, null);
  });

  // ----------------------------------------------------
  // UNIT 2: Currency & Financial Engine (P0)
  // ----------------------------------------------------
  console.log('\n--- 2. Testing Currency Architecture & Financial Engine ---');

  test('Base Currency & Exchange Rate rules', () => {
    assert.strictEqual(currencyService.getBaseCurrency(), 'SAR', 'Base currency must be SAR');
    const rate = currencyService.getExchangeRate();
    assert.strictEqual(rate, 140, 'Fixed exchange rate must be 140');
  });

  test('Currency Conversion Calculations (SAR <-> YER)', () => {
    const yerPrice = currencyService.convertPrice(100, 'YER');
    assert.strictEqual(yerPrice, 14000);

    const bigYer = currencyService.convertPrice(1800, 'YER');
    assert.strictEqual(bigYer, 252000);

    const sarPrice = currencyService.convertPrice(1800, 'SAR');
    assert.strictEqual(sarPrice, 1800);

    const sarBack = currencyService.convertToSar(252000, 'YER');
    assert.strictEqual(sarBack, 1800);
  });

  test('Calculate Order Financials in SAR and YER', () => {
    const tempProd = productService.createProduct({
      product_id: `FIN-TEST-${Date.now()}`,
      title: 'منتج اختبار العملة',
      price: 500,
      stock_quantity: 10,
      is_active: 1
    });

    const finSar = currencyService.calculateOrderFinancials({
      items: [{ id: tempProd.id, quantity: 2 }],
      deliveryMethod: 'standard',
      currency: 'SAR'
    });
    assert.strictEqual(finSar.subtotal_sar, 1000);
    assert.strictEqual(finSar.subtotal, 1000);
    assert.strictEqual(finSar.total, 1000);
    assert.strictEqual(finSar.purchase_currency, 'SAR');

    const finYer = currencyService.calculateOrderFinancials({
      items: [{ id: tempProd.id, quantity: 2 }],
      deliveryMethod: 'standard',
      currency: 'YER'
    });
    assert.strictEqual(finYer.subtotal_sar, 1000);
    assert.strictEqual(finYer.total_sar, 1000);
    assert.strictEqual(finYer.subtotal, 140000);
    assert.strictEqual(finYer.total, 140000);
    assert.strictEqual(finYer.purchase_currency, 'YER');
    assert.strictEqual(finYer.exchange_rate, 140);

    productService.deleteProduct(tempProd.id);
  });

  // ----------------------------------------------------
  // UNIT 3: Central Cart Service & Guest Stability
  // ----------------------------------------------------
  console.log('\n--- 3. Testing Cart Service & Single Source of Truth ---');

  const testGuestId = `guest_test_${Date.now()}`;
  const cartProduct = productService.createProduct({
    product_id: `CART-TEST-${Date.now()}`,
    title: 'منتج اختبار السلة',
    price: 300,
    stock_quantity: 50,
    is_active: 1
  });

  test('Add item to Guest Cart in SQLite', () => {
    const cart = cartService.addItem(null, testGuestId, cartProduct.id, 2, 'SAR');
    assert.strictEqual(cart.total_items, 2);
    assert.strictEqual(cart.subtotal_sar, 600);
    assert.strictEqual(cart.items.length, 1);
    assert.strictEqual(cart.items[0].quantity, 2);

    const dbCartItems = db.prepare(`
      SELECT ci.* FROM cart_items ci
      JOIN carts c ON ci.cart_id = c.id
      WHERE c.guest_id = ?
    `).all(testGuestId);
    assert.strictEqual(dbCartItems.length, 1);
    assert.strictEqual(dbCartItems[0].quantity, 2);
  });

  test('Update item quantity in Cart', () => {
    const cart = cartService.updateItem(null, testGuestId, cartProduct.id, 5, 'SAR');
    assert.strictEqual(cart.total_items, 5);
    assert.strictEqual(cart.subtotal_sar, 1500);
  });

  test('Get Cart in Yemeni Currency (YER)', () => {
    const cartYer = cartService.getCart(null, testGuestId, 'YER');
    assert.strictEqual(cartYer.currency, 'YER');
    assert.strictEqual(cartYer.subtotal_sar, 1500);
    assert.strictEqual(cartYer.subtotal, 210000);
  });

  test('Merge Guest Cart into Customer Account', () => {
    // Create real customer for FK constraint
    const custRes = db.prepare("INSERT INTO customers (first_name, phone) VALUES (?, ?)").run('عميل دمج', `+96777${Date.now().toString().slice(-6)}`);
    const testCustomerId = custRes.lastInsertRowid;

    cartService.mergeGuestCart(testGuestId, testCustomerId);

    const userCart = cartService.getCart(testCustomerId, null, 'SAR');
    assert.strictEqual(userCart.total_items, 5);
    assert.strictEqual(userCart.subtotal_sar, 1500);

    const oldGuestCart = db.prepare('SELECT * FROM carts WHERE guest_id = ?').get(testGuestId);
    assert.strictEqual(oldGuestCart, undefined);

    cartService.clearCart(testCustomerId, null);
  });

  // ----------------------------------------------------
  // UNIT 4: Order Transaction & Server Cart Cleanup (P0)
  // ----------------------------------------------------
  console.log('\n--- 4. Testing Order Creation & Server Cart Cleanup ---');

  test('Order Transaction with Automatic Server Cart Cleanup', () => {
    const orderGuestId = `order_guest_${Date.now()}`;
    
    // 1. Add product to guest cart
    cartService.addItem(null, orderGuestId, cartProduct.id, 3, 'SAR');
    const initialCart = cartService.getCart(null, orderGuestId, 'SAR');
    assert.strictEqual(initialCart.total_items, 3, 'Cart should have 3 items before order');

    // 2. Perform Order transaction simulating /api/orders
    const financials = currencyService.calculateOrderFinancials({
      items: [{ id: cartProduct.id, quantity: 3 }],
      currency: 'YER'
    });

    const tx = db.transaction(() => {
      // Create Customer
      const custRes = db.prepare('INSERT INTO customers (first_name, phone) VALUES (?, ?)').run('علي سالم', `+96777${Date.now().toString().slice(-6)}`);
      const custId = custRes.lastInsertRowid;

      // Create Order
      db.prepare(`
        INSERT INTO orders (
          order_id, customer_id, status, subtotal, discount, shipping_fee, total,
          currency, exchange_rate, subtotal_sar, total_sar
        ) VALUES (?, ?, 'pending', ?, 0, 0, ?, 'YER', 140, ?, ?)
      `).run(
        `ORD-TEST-${Date.now()}`, custId, financials.subtotal, financials.total, financials.subtotal_sar, financials.total_sar
      );

      // Clear server cart for guest and customer
      cartService.clearCart(custId, orderGuestId);
    });

    tx();

    // 3. Verify server cart is now completely EMPTY
    const postOrderCart = cartService.getCart(null, orderGuestId, 'SAR');
    assert.strictEqual(postOrderCart.total_items, 0, 'Server cart must be cleared after order placement');
    assert.strictEqual(postOrderCart.items.length, 0);
  });

  // Cleanup cartProduct
  productService.deleteProduct(cartProduct.id);

  // ----------------------------------------------------
  // UNIT 5: Persistent Session Store (SQLite)
  // ----------------------------------------------------
  console.log('\n--- 5. Testing Persistent SQLite Session Store ---');

  const sessionStore = new SqliteSessionStore({ db });
  const testSid = `sess_unit_test_${Date.now()}`;
  const testSessionData = {
    admin: { id: 1, username: 'admin', role: 'Super Admin' },
    customer: { id: 55, phone: '+967775010726', name: 'زياد' },
    cookie: { maxAge: 86400000 }
  };

  await testAsync('Set and Get Persistent Session in SQLite', async () => {
    await new Promise((resolve, reject) => {
      sessionStore.set(testSid, testSessionData, (err) => {
        if (err) return reject(err);
        resolve();
      });
    });

    const retrieved = await new Promise((resolve, reject) => {
      sessionStore.get(testSid, (err, sess) => {
        if (err) return reject(err);
        resolve(sess);
      });
    });

    assert.ok(retrieved, 'Session must be retrieved from SQLite');
    assert.strictEqual(retrieved.admin.username, 'admin');
    assert.strictEqual(retrieved.customer.name, 'زياد');

    const directRow = db.prepare('SELECT * FROM sessions WHERE sid = ?').get(testSid);
    assert.ok(directRow, 'Session row must exist in SQLite sessions table');
  });

  await testAsync('Destroy Session in SQLite', async () => {
    await new Promise((resolve, reject) => {
      sessionStore.destroy(testSid, (err) => {
        if (err) return reject(err);
        resolve();
      });
    });

    const retrievedAfterDestroy = await new Promise((resolve, reject) => {
      sessionStore.get(testSid, (err, sess) => {
        if (err) return reject(err);
        resolve(sess);
      });
    });

    assert.strictEqual(retrievedAfterDestroy, null, 'Destroyed session must return null');
  });

  // ----------------------------------------------------
  // UNIT 6: Canonical Settings Mapping
  // ----------------------------------------------------
  console.log('\n--- 6. Testing Canonical Settings Service ---');

  test('Canonical Settings aliases and synchronization', () => {
    settingsService.set('site_name', 'زياد للتجارة - المقر الرئيسي');
    
    const canonicalVal = settingsService.get('site_name');
    const legacyVal = settingsService.get('store_name_ar');
    assert.strictEqual(canonicalVal, 'زياد للتجارة - المقر الرئيسي');
    assert.strictEqual(legacyVal, 'زياد للتجارة - المقر الرئيسي');

    settingsService.set('contact_phone', '+967775010726');
    const phoneVal = settingsService.get('support_phone');
    assert.strictEqual(phoneVal, '+967775010726');
  });

  // ----------------------------------------------------
  // UNIT 7: Broken Routes & Calculators Fixed
  // ----------------------------------------------------
  console.log('\n--- 7. Testing Broken Routes Resolution & Calculators ---');

  test('Solar Calculator Service Calculation', () => {
    const result = calculatorService.calculateSolar({ dailyConsumptionKwh: 15, backupHours: 10, currency: 'SAR' });
    assert.strictEqual(result.success, true);
    assert.ok(result.data.estimated_price_sar > 0);
    assert.strictEqual(result.data.currency, 'SAR');
  });

  test('Majlis Calculator Service Calculation', () => {
    const result = calculatorService.calculateMajlis({ lengthMeters: 6, widthMeters: 4, currency: 'YER' });
    assert.strictEqual(result.success, true);
    assert.ok(result.data.estimated_price > 0);
    assert.strictEqual(result.data.currency, 'YER');
  });

  test('Kitchen Calculator Service Calculation', () => {
    const result = calculatorService.calculateKitchen({ lengthMeters: 5, material: 'aluminum', currency: 'SAR' });
    assert.strictEqual(result.success, true);
    assert.strictEqual(result.data.estimated_price_sar, 2250);
  });

  // ----------------------------------------------------
  // SUMMARY
  // ----------------------------------------------------
  console.log('\n==================================================');
  console.log(`TEST SUMMARY: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log('==================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
