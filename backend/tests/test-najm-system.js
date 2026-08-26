const assert = require('assert');
const { getDb, initDatabase } = require('../config/database');
const { getNajmSettings, saveNajmSettings, getNajmInstructions, saveNajmInstructions, testNajmConnection } = require('../services/ai/najm-settings-store');
const { getProviderSettings, saveProviderSettings, getSystemInstructions, saveSystemInstructions } = require('../services/ai/settings-store');
const { executeCustomerTool, customerToolsDefinitions } = require('../services/ai/customer-tools');
const { createCustomerRequest, listCustomerRequests, updateCustomerRequestStatus, getCustomerRequest } = require('../services/ai/customer-requests');
const { runNajmAgent } = require('../services/ai/agent');

initDatabase();
const db = getDb();

async function runTests() {
  console.log('🧪 Starting Full System Decoupling & Najm Agent Audit Tests...\n');
  let passed = 0;
  let failed = 0;

  function test(name, fn) {
    try {
      fn();
      console.log(`  ✅ PASSED: ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ FAILED: ${name}`);
      console.error('     ', err.message);
      failed++;
    }
  }

  async function asyncTest(name, fn) {
    try {
      await fn();
      console.log(`  ✅ PASSED: ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ FAILED: ${name}`);
      console.error('     ', err.message);
      failed++;
    }
  }

  // 1. Admin AI vs Najm Provider Settings Independence
  test('1. Admin AI and Najm Provider settings are completely independent', () => {
    saveProviderSettings({
      provider: 'bedrock',
      model: 'anthropic.claude-3-5-sonnet-20240620-v1:0',
      temperature: 0.15
    }, 1);

    saveNajmSettings({
      provider: 'openrouter',
      model: 'meta-llama/llama-3.3-70b-instruct',
      temperature: 0.45
    }, 1);

    const adminSettings = getProviderSettings(false);
    const najmSettings = getNajmSettings(false);

    assert.strictEqual(adminSettings.provider, 'bedrock', 'Admin AI provider must be bedrock');
    assert.strictEqual(adminSettings.temperature, 0.15, 'Admin AI temp must be 0.15');
    assert.strictEqual(najmSettings.provider, 'openrouter', 'Najm provider must be openrouter');
    assert.strictEqual(najmSettings.temperature, 0.45, 'Najm temp must be 0.45');
    assert.notStrictEqual(adminSettings.model, najmSettings.model, 'Models must remain distinct');
  });

  // 2. Token Masking and Security
  test('2. Secret API Tokens are encrypted in DB and masked for responses', () => {
    saveNajmSettings({
      apiToken: 'sk-or-v1-secret-test-token-1234567890abcdef'
    }, 1);

    const masked = getNajmSettings(false);
    assert.strictEqual(masked.apiToken, '', 'apiToken must be empty when secret is false');
    assert.ok(masked.maskedToken.includes('••••'), 'maskedToken must contain bullet masks');

    const rawDb = db.prepare('SELECT encrypted_api_token FROM ai_najm_settings WHERE id = 1').get();
    assert.ok(rawDb.encrypted_api_token, 'DB must contain encrypted token');
    assert.ok(!rawDb.encrypted_api_token.includes('1234567890abcdef'), 'DB must NOT contain raw plaintext token');

    const decrypted = getNajmSettings(true);
    assert.strictEqual(decrypted.apiToken, 'sk-or-v1-secret-test-token-1234567890abcdef', 'Decrypted token must match original');
  });

  // 3. Instructions & Policy Independence
  test('3. Admin AI Instructions and Najm Customer Instructions are completely independent', () => {
    saveSystemInstructions('Instructions for Admin Operations Only', 1);
    saveNajmInstructions({
      agent_identity: 'أنت نجم مستشار العملاء الحصري',
      sales_policy: 'سياسة مبيعات العملاء الفاخرة'
    }, 1);

    const adminInst = getSystemInstructions();
    const najmInst = getNajmInstructions();

    assert.strictEqual(adminInst.body, 'Instructions for Admin Operations Only');
    assert.strictEqual(najmInst.agent_identity, 'أنت نجم مستشار العملاء الحصري');
    assert.ok(najmInst.full_prompt.includes('أنت نجم مستشار العملاء الحصري'));
  });

  // 4. Test Connection Logic (Simulated and Error Handled)
  await asyncTest('4. Test Connection returns structured status with latency and sanitized errors', async () => {
    const res = await testNajmConnection({
      provider: 'openrouter',
      model: 'invalid-model-for-testing',
      apiToken: 'sk-or-test-fake-key-99999999999999'
    });

    assert.strictEqual(typeof res.ok, 'boolean');
    assert.strictEqual(typeof res.latencyMs, 'number');
    assert.ok(res.provider === 'openrouter');
    if (!res.ok) {
      assert.ok(!res.error.includes('99999999999999'), 'Error must not leak raw secret key');
    }
  });

  // 5. Tool: search_products
  await asyncTest('5. Tool search_products returns real database products', async () => {
    const res = await executeCustomerTool('search_products', { query: 'غرفة نوم' });
    assert.strictEqual(res.success, true);
    assert.ok(Array.isArray(res.products));
    assert.ok(res.count > 0, 'Should find at least 1 bedroom product');
    const p = res.products[0];
    assert.ok(p.title, 'Product must have title');
    assert.ok(p.price, 'Product must have real price');
  });

  // 6. Tool: get_product & get_product_price
  await asyncTest('6. Tool get_product & get_product_price return accurate product specs and price', async () => {
    const firstProd = db.prepare('SELECT id, product_id, title, price FROM products WHERE is_active = 1 LIMIT 1').get();
    assert.ok(firstProd, 'Should have active product');

    const details = await executeCustomerTool('get_product', { product_id: firstProd.product_id || firstProd.id });
    assert.strictEqual(details.success, true);
    assert.strictEqual(details.product.title, firstProd.title);

    const priceRes = await executeCustomerTool('get_product_price', { product_id: firstProd.product_id || firstProd.id });
    assert.strictEqual(priceRes.success, true);
    assert.strictEqual(priceRes.priceYer, firstProd.price);
  });

  // 7. Tool: check_product_stock
  await asyncTest('7. Tool check_product_stock returns real stock status', async () => {
    const firstProd = db.prepare('SELECT id, product_id, stock_status FROM products WHERE is_active = 1 LIMIT 1').get();
    const stockRes = await executeCustomerTool('check_product_stock', { product_id: firstProd.product_id || firstProd.id });
    assert.strictEqual(stockRes.success, true);
    assert.strictEqual(stockRes.stockStatus, firstProd.stock_status);
  });

  // 8. Tool: Cart Operations (add_to_cart, get_cart, remove_from_cart)
  await asyncTest('8. Tools add_to_cart, get_cart, update_cart, remove_from_cart operate on SQLite cart tables', async () => {
    const testGuestId = 'test-guest-audit-' + Date.now();
    const prod = db.prepare("SELECT id, product_id FROM products WHERE is_active = 1 AND stock_status = 'in_stock' LIMIT 1").get();
    assert.ok(prod, 'Must have in_stock product');

    // Add to cart
    const addRes = await executeCustomerTool('add_to_cart', { product_id: prod.product_id || prod.id, quantity: 2 }, { guestId: testGuestId });
    assert.strictEqual(addRes.success, true);

    // Get cart
    const cartRes = await executeCustomerTool('get_cart', {}, { guestId: testGuestId });
    assert.strictEqual(cartRes.success, true);
    assert.strictEqual(cartRes.count, 2);
    assert.ok(cartRes.subtotal > 0);

    // Update cart
    const updateRes = await executeCustomerTool('update_cart', { product_id: prod.product_id || prod.id, quantity: 3 }, { guestId: testGuestId });
    assert.strictEqual(updateRes.success, true);

    const cartRes2 = await executeCustomerTool('get_cart', {}, { guestId: testGuestId });
    assert.strictEqual(cartRes2.count, 3);

    // Remove from cart
    const removeRes = await executeCustomerTool('remove_from_cart', { product_id: prod.product_id || prod.id }, { guestId: testGuestId });
    assert.strictEqual(removeRes.success, true);

    const cartRes3 = await executeCustomerTool('get_cart', {}, { guestId: testGuestId });
    assert.strictEqual(cartRes3.count, 0);
  });

  // 9. Tool: Order Draft and Order Confirmation
  await asyncTest('9. Tools create_order_request & confirm_order create real verified SQLite orders', async () => {
    const testGuestId = 'test-order-guest-' + Date.now();
    const prod = db.prepare("SELECT id, product_id FROM products WHERE is_active = 1 AND stock_status = 'in_stock' LIMIT 1").get();

    // Add product to cart
    await executeCustomerTool('add_to_cart', { product_id: prod.product_id || prod.id, quantity: 1 }, { guestId: testGuestId });

    // Prepare Draft
    const draftRes = await executeCustomerTool('create_order_request', {
      customer_name: 'أحمد اليمني',
      phone: '777123456',
      city: 'صنعاء',
      address: 'شارع الستين'
    }, { guestId: testGuestId });

    assert.strictEqual(draftRes.success, true);
    assert.ok(draftRes.draftToken, 'Must generate draftToken');

    // Confirm Order
    const confirmRes = await executeCustomerTool('confirm_order', { draft_token: draftRes.draftToken }, { guestId: testGuestId });
    assert.strictEqual(confirmRes.success, true);
    assert.ok(confirmRes.orderId, 'Must generate real orderId');

    // Verify order exists in DB
    const orderInDb = db.prepare('SELECT * FROM orders WHERE order_id = ?').get(confirmRes.orderId);
    assert.ok(orderInDb, 'Order must exist in SQLite database');
    assert.strictEqual(orderInDb.total, draftRes.total);

    // Track order
    const trackRes = await executeCustomerTool('track_order', { order_id: confirmRes.orderId, phone: '777123456' });
    assert.strictEqual(trackRes.success, true);
    assert.strictEqual(trackRes.orderId, confirmRes.orderId);
  });

  // 10. Tool: create_customer_request (Human Handoff Ticket) & Admin Status Transitions
  await asyncTest('10. create_customer_request creates real ticket and admin can update status', async () => {
    const ticket = await executeCustomerTool('create_customer_request', {
      customer_name: 'علي عبد الله',
      phone: '770987654',
      request_text: 'أريد تفصيل مجلس عربي فاخر بمقاس 6x4 متر بتطريز خاص',
      requested_products: 'مجلس عربي فاخر',
      budget: 850000,
      priority: 'high'
    });

    assert.strictEqual(ticket.success, true);
    assert.ok(ticket.requestId.startsWith('REQ-'));

    // Verify in DB
    const row = getCustomerRequest(ticket.requestId);
    assert.ok(row);
    assert.strictEqual(row.customer_name, 'علي عبد الله');
    assert.strictEqual(row.status, 'pending');

    // Admin updates status to in_progress (قيد المراجعة)
    const updated = updateCustomerRequestStatus(row.id, 'in_progress', 'تم تحويل المقاسات لقسم التفصيل');
    assert.strictEqual(updated.status, 'in_progress');
    assert.strictEqual(updated.admin_notes, 'تم تحويل المقاسات لقسم التفصيل');

    // Admin updates status to resolved (تم التنفيذ)
    const completed = updateCustomerRequestStatus(row.id, 'resolved', 'تم الاتفاق مع العميل');
    assert.strictEqual(completed.status, 'resolved');
  });

  // 11. Najm Agent Fallback Execution (No Key mode)
  await asyncTest('11. Najm Agent runtime responds intelligently and truthfully without crashing', async () => {
    const res = await runNajmAgent({
      message: 'أريد غرف نوم متوفرة',
      sessionId: 'sess-test-agent'
    });

    assert.strictEqual(res.success, true);
    assert.ok(res.answer.length > 0);
    assert.ok(res.products.length > 0);
  });

  // 12. View Include Audit (Ensure no ../../partials/footer or missing includes)
  test('12. Frame Products and all EJS Views have valid partial includes', () => {
    const fs = require('fs');
    const frameProdEjs = fs.readFileSync('d:/played/Zeyad For Business/backend/views/admin/frame-products/index.ejs', 'utf8');
    assert.ok(!frameProdEjs.includes('partials/footer'), 'frame-products/index.ejs must not contain partials/footer');
    assert.ok(frameProdEjs.includes('partials/foot'), 'frame-products/index.ejs must contain partials/foot');
  });

  console.log(`\n========================================`);
  console.log(`Test Summary: ${passed} Passed, ${failed} Failed`);
  console.log(`========================================\n`);

  if (failed > 0) process.exit(1);
}

runTests();
