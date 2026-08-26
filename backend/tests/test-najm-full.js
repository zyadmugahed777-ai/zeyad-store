const { initDatabase, getDb } = require('../config/database');
const { searchProductsHybrid, normalizeArabicText, extractEntitiesAndIntent } = require('../services/ai/hybrid-search');
const { executeCustomerTool } = require('../services/ai/customer-tools');
const { runNajmAgent } = require('../services/ai/agent');
const { getRecentAudits } = require('../services/ai/audit-service');
const { listCustomerRequests } = require('../services/ai/customer-requests');

async function runAllTests() {
  console.log('====================================================');
  console.log('🧪 RUNNING NAJM AI COMPLETE END-TO-END TEST SUITE');
  console.log('====================================================\n');

  // Initialize DB
  initDatabase();
  const db = getDb();
  console.log('✓ Database connected and schema verified');

  let passed = 0;
  let failed = 0;

  function assert(condition, name) {
    if (condition) {
      console.log(`  ✓ PASS: ${name}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${name}`);
      failed++;
    }
  }

  // ----------------------------------------------------
  // TEST GROUP 1: Arabic Normalization & Entity Extraction
  // ----------------------------------------------------
  console.log('\n--- Group 1: Arabic Normalization & Intent Parsing ---');
  const norm1 = normalizeArabicText('غسّالة أوتوماتيك ٩ كيلو');
  assert(norm1.includes('غساله') && norm1.includes('اوتوماتيك'), 'Arabic normalization converts Alef and Taa Marbuta');

  const intent1 = extractEntitiesAndIntent('اريد كنب مودرن بميزانية 80000 ريال');
  assert(intent1.maxPrice === 80000, `Budget extraction parses numeric budget correctly (${intent1.maxPrice})`);
  assert(intent1.detectedCategory === 'majalis', 'Synonym map resolves كنب to majalis category');

  // ----------------------------------------------------
  // TEST GROUP 2: Hybrid Semantic Search
  // ----------------------------------------------------
  console.log('\n--- Group 2: Hybrid Catalog Search ---');
  const searchRes1 = searchProductsHybrid({ query: 'غرفة نوم', limit: 4 });
  assert(Array.isArray(searchRes1) && searchRes1.length > 0, `Search for "غرفة نوم" returns results (found ${searchRes1.length})`);
  if (searchRes1.length > 0) {
    assert(Boolean(searchRes1[0].priceFormatted), 'Results contain formatted currency (ر.ي)');
    assert(searchRes1[0].is_active !== 0, 'Inactive products are strictly filtered out');
  }

  // ----------------------------------------------------
  // TEST GROUP 3: Tool Gateway & Cart Operations
  // ----------------------------------------------------
  console.log('\n--- Group 3: Tool Gateway & Cart Mutations ---');
  const testSessionId = 'test-sess-' + Date.now();
  const testGuestId = 'guest-' + Date.now();

  // Find an active product for cart test
  const sampleProduct = db.prepare('SELECT id, product_id, title FROM products WHERE is_active = 1 LIMIT 1').get();
  assert(Boolean(sampleProduct), 'Found active test product in catalog');

  const addCartRes = await executeCustomerTool('add_to_cart', {
    product_id: sampleProduct.product_id || sampleProduct.id,
    quantity: 2
  }, { sessionId: testSessionId, guestId: testGuestId, ipAddress: '127.0.0.1' });

  assert(addCartRes.success === true, `add_to_cart succeeded: ${addCartRes.message}`);

  const getCartRes = await executeCustomerTool('get_cart', {}, {
    sessionId: testSessionId,
    guestId: testGuestId
  });
  assert(getCartRes.success === true && getCartRes.count > 0, `get_cart returns ${getCartRes.count} items with total ${getCartRes.totalFormatted}`);

  // ----------------------------------------------------
  // TEST GROUP 4: Two-Stage Draft Order & Confirmation
  // ----------------------------------------------------
  console.log('\n--- Group 4: Two-Stage Draft Order Confirmation ---');
  const draftRes = await executeCustomerTool('prepare_order_draft', {
    customer_name: 'أحمد علي الذماري',
    phone: '775123456',
    city: 'صنعاء',
    address: 'شارع حدة - جوار الفندق',
    payment_method: 'الدفع عند الاستلام'
  }, { sessionId: testSessionId, guestId: testGuestId, ipAddress: '127.0.0.1' });

  assert(draftRes.success === true && Boolean(draftRes.draftOrder?.draftToken), `prepare_order_draft created token: ${draftRes.draftOrder?.draftToken}`);

  const confirmRes = await executeCustomerTool('confirm_order', {
    draft_token: draftRes.draftOrder.draftToken
  }, { sessionId: testSessionId, guestId: testGuestId, ipAddress: '127.0.0.1' });

  assert(confirmRes.success === true && Boolean(confirmRes.orderId), `confirm_order created real Order #${confirmRes.orderId}`);

  // ----------------------------------------------------
  // TEST GROUP 5: Order Tracking Auth & Verification
  // ----------------------------------------------------
  console.log('\n--- Group 5: Verified Order Tracking ---');
  const trackValid = await executeCustomerTool('track_order', {
    order_id: confirmRes.orderId,
    phone: '775123456'
  }, { sessionId: testSessionId, ipAddress: '127.0.0.1' });
  assert(trackValid.success === true && trackValid.order.orderId === confirmRes.orderId, 'track_order succeeds with matching Order ID + Phone');

  const trackInvalid = await executeCustomerTool('track_order', {
    order_id: confirmRes.orderId,
    phone: '770000000'
  }, { sessionId: testSessionId, ipAddress: '127.0.0.1' });
  assert(trackInvalid.success === false, 'track_order securely rejects mismatching phone number');

  // ----------------------------------------------------
  // TEST GROUP 6: Human Handoff Support Ticket
  // ----------------------------------------------------
  console.log('\n--- Group 6: Human Handoff Ticket Engine ---');
  const ticketRes = await executeCustomerTool('create_support_ticket', {
    customer_name: 'فاطمة محمد',
    phone: '771234888',
    category: 'ضمان',
    request_text: 'استفسار عن طريقة تفعيل كرت الضمان للغسالة'
  }, { sessionId: testSessionId, ipAddress: '127.0.0.1' });

  assert(ticketRes.success === true && ticketRes.requestId.startsWith('REQ-'), `Support ticket created: ${ticketRes.requestId}`);

  const allTickets = listCustomerRequests();
  assert(allTickets.some(t => t.request_id === ticketRes.requestId), 'Ticket listed in Admin Customer Requests table');

  // ----------------------------------------------------
  // TEST GROUP 7: Action Audits Log
  // ----------------------------------------------------
  console.log('\n--- Group 7: Action Audits Log ---');
  const recentAudits = getRecentAudits(20);
  assert(recentAudits.length >= 3, `Audits recorded in ai_action_audits (found ${recentAudits.length})`);
  const hasConfirmAudit = recentAudits.some(a => a.action === 'confirm_order');
  assert(hasConfirmAudit, 'confirm_order action is recorded in audit trail');

  // ----------------------------------------------------
  // TEST GROUP 8: Najm Full Agent Orchestration
  // ----------------------------------------------------
  console.log('\n--- Group 8: Najm Agent Orchestration ---');
  const agentRes = await runNajmAgent({
    message: 'ما هي مواعيد الشحن وسياسة الضمان لديكم؟',
    sessionId: testSessionId,
    ipAddress: '127.0.0.1'
  });

  assert(agentRes.success === true, 'Agent executed successfully');
  assert(Boolean(agentRes.answer) && agentRes.answer.length > 20, 'Agent generated informative natural response');
  assert(!agentRes.answer.includes('[REDACTED_SECRET]'), 'No secret token leaks detected in output');

  console.log('\n====================================================');
  console.log(`📊 TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runAllTests().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});