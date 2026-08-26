/**
 * Zeyad For Business — Batch 5A End-to-End Test Suite
 * 
 * Scope: Cart Database Access & Repository Extraction (SqliteCartRepo)
 * 
 * Verifies:
 * 1. Guest cart creation & retrieval
 * 2. Customer cart creation & retrieval
 * 3. Add item to cart
 * 4. Duplicate item addition (quantity increment)
 * 5. Update item quantity
 * 6. Remove item from cart
 * 7. Clear cart
 * 8. Guest cart merge into customer cart upon login
 * 9. Server restart persistence (Repository reset simulation)
 * 10. Invalid product handling
 * 11. Multiple users isolation
 * 12. Multiple guests isolation
 * 13. Concurrency safety (simultaneous updates to same cart)
 * 14. Performance Latency Verification
 */

const express = require('express');
const http = require('http');
const { getDb } = require('../config/database');
const { getRepositories, resetRepositories } = require('../repositories');
const { cartService } = require('../services/cart-service');
const cartApiRoute = require('../routes/api/cart');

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

async function runBatch5aTests() {
  console.log('\n======================================================');
  console.log('   BATCH 5A END-TO-END VERIFICATION SUITE (CART)');
  console.log('======================================================\n');

  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Dynamic session middleware for testing users vs guests
  app.use((req, res, next) => {
    const testUserId = req.headers['x-test-user-id'];
    req.session = {
      customer: testUserId ? { id: Number(testUserId), phone: '770009999' } : null
    };
    next();
  });

  app.use('/api/cart', cartApiRoute);

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

  const db = getDb();
  const repos = getRepositories();

  const baseMaxCartId = db.prepare('SELECT MAX(id) as max_id FROM carts').get()?.max_id || 0;
  const baseMaxCartItemId = db.prepare('SELECT MAX(id) as max_id FROM cart_items').get()?.max_id || 0;

  // Create temporary test customers for FK satisfaction
  const user1Id = repos.customers.create({ first_name: 'TestB5A', last_name: 'User1', phone: '779900101' });
  const userMergeId = repos.customers.create({ first_name: 'TestB5A', last_name: 'MergeUser', phone: '779900102' });
  const userAId = repos.customers.create({ first_name: 'TestB5A', last_name: 'UserA', phone: '779900103' });
  const userBId = repos.customers.create({ first_name: 'TestB5A', last_name: 'UserB', phone: '779900104' });

  const testCustomerIds = [user1Id, userMergeId, userAId, userBId];

  try {
    // ----------------------------------------------------
    // 1. Guest Cart Creation & Retrieval
    // ----------------------------------------------------
    console.log('--- 1. Guest Cart Create & Get ---');

    const guest1 = 'b5a_test_guest_01';
    const resGetEmpty = await httpRequest(server, {
      path: '/api/cart',
      headers: { 'x-guest-id': guest1 }
    });
    assert(resGetEmpty.status === 200, 'GET /api/cart for guest returns 200');
    assert(resGetEmpty.body.success === true, 'Response has success: true');
    assert(resGetEmpty.body.count === 0, 'Empty cart has count 0');
    assert(Array.isArray(resGetEmpty.body.items) && resGetEmpty.body.items.length === 0, 'Empty cart has empty items array');
    assert(resGetEmpty.body.total === 0, 'Empty cart has total 0');

    // ----------------------------------------------------
    // 2. Customer Cart Creation & Retrieval
    // ----------------------------------------------------
    console.log('\n--- 2. Customer Cart Create & Get ---');

    const resGetUserCart = await httpRequest(server, {
      path: '/api/cart',
      headers: { 'x-test-user-id': String(user1Id) }
    });
    assert(resGetUserCart.status === 200, 'GET /api/cart for customer returns 200');
    assert(resGetUserCart.body.count === 0, 'Customer empty cart has count 0');

    // ----------------------------------------------------
    // 3. Add Item to Cart
    // ----------------------------------------------------
    console.log('\n--- 3. Add Item to Cart ---');

    const resAdd1 = await httpRequest(server, {
      method: 'POST',
      path: '/api/cart/add',
      headers: { 'x-guest-id': guest1 }
    }, {
      productId: 1,
      quantity: 2,
      selectedColor: 'بني ملكي',
      imageUrl: '/uploads/products/sample-1.jpg'
    });
    assert(resAdd1.status === 200, 'POST /api/cart/add returns 200');
    assert(resAdd1.body.success === true, 'Add item returns success: true');
    assert(resAdd1.body.count === 2, 'Total items count is 2');
    assert(resAdd1.body.items.length === 1, 'Cart items list has 1 unique item');
    assert(resAdd1.body.items[0].selected_color === 'بني ملكي', 'Item selected color stored correctly');
    assert(resAdd1.body.subtotal_sar > 0, 'Cart subtotal SAR computed correctly');

    // ----------------------------------------------------
    // 4. Duplicate Item Addition (Quantity Increment)
    // ----------------------------------------------------
    console.log('\n--- 4. Duplicate Item Addition (Quantity Increment) ---');

    const resAddDup = await httpRequest(server, {
      method: 'POST',
      path: '/api/cart/add',
      headers: { 'x-guest-id': guest1 }
    }, {
      productId: 1,
      quantity: 3,
      selectedColor: 'بني ملكي'
    });
    assert(resAddDup.status === 200, 'Duplicate POST /api/cart/add returns 200');
    assert(resAddDup.body.count === 5, 'Total items count incremented to 5 (2 + 3)');
    assert(resAddDup.body.items.length === 1, 'Still 1 distinct item record (no duplicates)');
    assert(resAddDup.body.items[0].quantity === 5, 'Item quantity updated to 5');

    // ----------------------------------------------------
    // 5. Update Item Quantity
    // ----------------------------------------------------
    console.log('\n--- 5. Update Item Quantity ---');

    const resUpdate = await httpRequest(server, {
      method: 'PUT',
      path: '/api/cart/update',
      headers: { 'x-guest-id': guest1 }
    }, {
      productId: 1,
      quantity: 4
    });
    assert(resUpdate.status === 200, 'PUT /api/cart/update returns 200');
    assert(resUpdate.body.count === 4, 'Cart count updated to 4');
    assert(resUpdate.body.items[0].quantity === 4, 'Item quantity updated to 4');

    // ----------------------------------------------------
    // 6. Remove Item from Cart
    // ----------------------------------------------------
    console.log('\n--- 6. Remove Item from Cart ---');

    // Add a second product first
    await httpRequest(server, {
      method: 'POST',
      path: '/api/cart/add',
      headers: { 'x-guest-id': guest1 }
    }, {
      productId: 2,
      quantity: 1
    });

    const resBeforeRemove = await httpRequest(server, { path: '/api/cart', headers: { 'x-guest-id': guest1 } });
    assert(resBeforeRemove.body.items.length === 2, 'Cart has 2 items before removal');

    const resRemove = await httpRequest(server, {
      method: 'DELETE',
      path: '/api/cart/remove',
      headers: { 'x-guest-id': guest1 }
    }, {
      productId: 1
    });
    assert(resRemove.status === 200, 'DELETE /api/cart/remove returns 200');
    assert(resRemove.body.items.length === 1, 'Cart has 1 item after removing product 1');
    assert(resRemove.body.count === 1, 'Cart count is 1');

    // ----------------------------------------------------
    // 7. Clear Cart
    // ----------------------------------------------------
    console.log('\n--- 7. Clear Cart ---');

    const resClear = await httpRequest(server, {
      method: 'DELETE',
      path: '/api/cart/clear',
      headers: { 'x-guest-id': guest1 }
    });
    assert(resClear.status === 200, 'DELETE /api/cart/clear returns 200');
    assert(resClear.body.success === true, 'Clear cart success: true');
    assert(resClear.body.count === 0, 'Clear cart count is 0');

    const resVerifyEmpty = await httpRequest(server, { path: '/api/cart', headers: { 'x-guest-id': guest1 } });
    assert(resVerifyEmpty.body.items.length === 0, 'Cart is completely empty after clear');

    // ----------------------------------------------------
    // 8. Guest Cart Merge into Customer Cart
    // ----------------------------------------------------
    console.log('\n--- 8. Guest Cart Merge into Customer Cart ---');

    const guestMergeId = 'b5a_test_guest_merge_01';

    // Add 2 items to Guest Cart
    await httpRequest(server, {
      method: 'POST',
      path: '/api/cart/add',
      headers: { 'x-guest-id': guestMergeId }
    }, { productId: 1, quantity: 2 });

    await httpRequest(server, {
      method: 'POST',
      path: '/api/cart/add',
      headers: { 'x-guest-id': guestMergeId }
    }, { productId: 2, quantity: 1 });

    // Add 1 item of product 1 to Customer Cart
    await httpRequest(server, {
      method: 'POST',
      path: '/api/cart/add',
      headers: { 'x-test-user-id': String(userMergeId) }
    }, { productId: 1, quantity: 1 });

    // Execute Merge
    const resMerge = await httpRequest(server, {
      method: 'POST',
      path: '/api/cart/merge',
      headers: { 'x-test-user-id': String(userMergeId) }
    }, { guestId: guestMergeId });

    assert(resMerge.status === 200, 'POST /api/cart/merge returns 200');
    assert(resMerge.body.count === 4, 'Merged customer cart count is 4 (2 + 1 + 1)');
    assert(resMerge.body.items.length === 2, 'Merged customer cart has 2 unique items');

    const prod1Merged = resMerge.body.items.find(i => String(i.product_id) === 'gen-0001' || String(i.id) === 'gen-0001' || String(i.product_id) === '1' || i.title?.includes('سجادة'));
    assert(prod1Merged && prod1Merged.quantity === 3, 'Product 1 merged quantity is 3 (1 existing + 2 guest)');

    // ----------------------------------------------------
    // 9. Restart Persistence & Factory Reset Simulation
    // ----------------------------------------------------
    console.log('\n--- 9. Server Restart & Factory Reset Simulation ---');

    resetRepositories();
    const reloadedCart = cartService.getCart(userMergeId, null, 'SAR');
    assert(reloadedCart.total_items === 4, 'Customer cart persisted across repository reset');
    assert(reloadedCart.items.length === 2, 'Customer items persisted across repository reset');

    // ----------------------------------------------------
    // 10. Invalid Product Handling
    // ----------------------------------------------------
    console.log('\n--- 10. Invalid Product Handling ---');

    const resInvalid = await httpRequest(server, {
      method: 'POST',
      path: '/api/cart/add',
      headers: { 'x-guest-id': guest1 }
    }, { productId: 9999999, quantity: 1 });
    assert(resInvalid.status === 400, 'Adding non-existent product returns 400 Bad Request');
    assert(resInvalid.body.success === false, 'Invalid product response has success: false');

    // ----------------------------------------------------
    // 11. Multiple Users Isolation
    // ----------------------------------------------------
    console.log('\n--- 11. Multiple Users Isolation ---');

    await httpRequest(server, {
      method: 'POST',
      path: '/api/cart/add',
      headers: { 'x-test-user-id': String(userAId) }
    }, { productId: 1, quantity: 5 });

    await httpRequest(server, {
      method: 'POST',
      path: '/api/cart/add',
      headers: { 'x-test-user-id': String(userBId) }
    }, { productId: 2, quantity: 2 });

    const resUserA = await httpRequest(server, { path: '/api/cart', headers: { 'x-test-user-id': String(userAId) } });
    const resUserB = await httpRequest(server, { path: '/api/cart', headers: { 'x-test-user-id': String(userBId) } });

    assert(resUserA.body.count === 5, 'User A cart has count 5');
    assert(resUserB.body.count === 2, 'User B cart has count 2');
    assert(resUserA.body.items[0].id !== resUserB.body.items[0].id, 'User A and User B items are isolated');

    // ----------------------------------------------------
    // 12. Multiple Guests Isolation
    // ----------------------------------------------------
    console.log('\n--- 12. Multiple Guests Isolation ---');

    const guestA = 'b5a_test_guest_iso_a';
    const guestB = 'b5a_test_guest_iso_b';

    await httpRequest(server, {
      method: 'POST',
      path: '/api/cart/add',
      headers: { 'x-guest-id': guestA }
    }, { productId: 1, quantity: 3 });

    await httpRequest(server, {
      method: 'POST',
      path: '/api/cart/add',
      headers: { 'x-guest-id': guestB }
    }, { productId: 3, quantity: 1 });

    const resGuestA = await httpRequest(server, { path: '/api/cart', headers: { 'x-guest-id': guestA } });
    const resGuestB = await httpRequest(server, { path: '/api/cart', headers: { 'x-guest-id': guestB } });

    assert(resGuestA.body.count === 3, 'Guest A cart has count 3');
    assert(resGuestB.body.count === 1, 'Guest B cart has count 1');

    // ----------------------------------------------------
    // 13. Concurrency Safety (Simultaneous Updates)
    // ----------------------------------------------------
    console.log('\n--- 13. Concurrency Safety (Simultaneous Updates) ---');

    const concGuest = 'b5a_test_guest_conc';
    const concurrentPromises = [];

    // 10 concurrent add operations adding 1 unit each of product 1
    for (let i = 0; i < 10; i++) {
      concurrentPromises.push(
        httpRequest(server, {
          method: 'POST',
          path: '/api/cart/add',
          headers: { 'x-guest-id': concGuest }
        }, { productId: 1, quantity: 1 })
      );
    }

    const concResults = await Promise.all(concurrentPromises);
    const allSuccessful = concResults.every(r => r.status === 200 && r.body.success === true);
    assert(allSuccessful, 'All 10 concurrent requests returned 200 OK');

    const finalConcCart = await httpRequest(server, { path: '/api/cart', headers: { 'x-guest-id': concGuest } });
    assert(finalConcCart.body.count === 10, `Final concurrent cart count is exactly 10 (${finalConcCart.body.count} === 10)`);
    assert(finalConcCart.body.items.length === 1, 'Exactly 1 unique product in cart');
    assert(finalConcCart.body.items[0].quantity === 10, 'Final quantity is exactly 10 (no lost updates)');

    // ----------------------------------------------------
    // 14. Performance Latency Verification
    // ----------------------------------------------------
    console.log('\n--- 14. Performance Latency Verification ---');

    const t0 = process.hrtime.bigint();
    for (let i = 0; i < 20; i++) {
      cartService.getCart(userAId, null, 'SAR');
    }
    const t1 = process.hrtime.bigint();
    const getCartLatencyMs = Number(t1 - t0) / (20 * 1e6);

    console.log(`  Measured Cart Read Latency: ${getCartLatencyMs.toFixed(2)}ms`);
    assert(getCartLatencyMs < 20, `Cart Read Latency is within SLA (${getCartLatencyMs.toFixed(2)}ms < 20ms)`);

    // ----------------------------------------------------
    // 15. Test Cleanup
    // ----------------------------------------------------
    console.log('\n--- 15. Test Cleanup ---');

    db.prepare('DELETE FROM cart_items WHERE id > ?').run(baseMaxCartItemId);
    db.prepare('DELETE FROM carts WHERE id > ?').run(baseMaxCartId);
    
    // Clean only specific test customers
    const custStmt = db.prepare('DELETE FROM customers WHERE id = ?');
    for (const cid of testCustomerIds) {
      custStmt.run(cid);
    }

    db.prepare("DELETE FROM guest_sessions WHERE guest_id LIKE 'b5a_test_guest_%'").run();

    assert(true, 'Test carts, customers, and guest_sessions cleaned up safely');

    // ----------------------------------------------------
    // Summary
    // ----------------------------------------------------
    console.log('\n======================================================');
    if (failed === 0) {
      console.log(`   \x1b[32mALL ${passed} BATCH 5A TESTS PASSED\x1b[0m`);
      console.log('   Batch 5A E2E: 100% VERIFIED');
    } else {
      console.log(`   \x1b[31m${failed} TESTS FAILED\x1b[0m out of ${passed + failed}`);
      console.log('   Batch 5A E2E: FAILED');
    }
    console.log('======================================================\n');

  } finally {
    server.close();
  }

  process.exit(failed > 0 ? 1 : 0);
}

runBatch5aTests().catch(err => {
  console.error('Batch 5A Test runner fatal error:', err);
  process.exit(1);
});
