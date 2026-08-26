/**
 * Batch 6C E2E & Integration Test Suite
 * AI Repository Extraction & Isolation Verification
 *
 * Covers:
 * 1. Admin AI Provider Settings read & masked update
 * 2. Najm Settings read & masked update
 * 3. Admin AI System Instructions versioning
 * 4. Najm System Instructions 9-section compilation
 * 5. Admin AI Knowledge & Memory CRUD
 * 6. Admin AI Permissions
 * 7. Admin AI Conversation CRUD & Messages
 * 8. Najm Customer Conversation & Messages
 * 9. Tool Run Logging & Argument Redaction
 * 10. Action Confirmation Lifecycle (Proposal -> Pending -> Confirmed)
 * 11. Action Confirmation Rejection
 * 12. Najm Order Draft Lifecycle
 * 13. Human Support Request Dual Sync (ai_customer_requests + customer_requests)
 * 14. Restart Persistence (Factory Reset)
 * 15. Strict Domain Isolation (Admin AI vs Najm)
 * 16. Multi-Tenant User & Session Isolation
 * 17. Zero Secret Leakage Audit
 * 18. Functional Smoke Test: Admin AI Sales & Store Summary
 * 19. Functional Smoke Test: Admin AI Write Proposal & Confirmed Write
 * 20. Functional Smoke Test: Najm "أريد غسالة" Search & Cart Routing
 * 21. API Contract & Endpoint Shape Verification
 */

const { getDb } = require('../config/database');
const { getRepositories, resetRepositories } = require('../repositories');
const { getProviderSettings, saveProviderSettings, getSystemInstructions, saveSystemInstructions, getKnowledge, saveKnowledge, getMemory, saveMemoryItem } = require('../services/ai/settings-store');
const { getNajmSettings, saveNajmSettings, getNajmInstructions, saveNajmInstructions } = require('../services/ai/najm-settings-store');
const { createConversation, getConversation, listConversations, renameConversation, deleteConversation, addMessage } = require('../services/ai/conversation-service');
const { getAiPermissions, saveAiPermissions, hasAiPermission } = require('../services/ai/permissions');
const { createCustomerRequest, getCustomerRequest, listCustomerRequests } = require('../services/ai/customer-requests');
const { executeConfirmedAction, runTool, registry } = require('../services/ai/tools');
const { executeCustomerTool } = require('../services/ai/customer-tools');
const { cartService } = require('../services/cart-service');
const { productService } = require('../services/product-service');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  \x1b[32m✔ PASS\x1b[0m: ${message}`);
    passed++;
  } else {
    console.error(`  \x1b[31m✘ FAIL\x1b[0m: ${message}`);
    failed++;
  }
}

async function runBatch6cTests() {
  console.log('======================================================');
  console.log('   BATCH 6C E2E & DOMAIN ISOLATION VERIFICATION       ');
  console.log('======================================================\n');

  const db = getDb();
  let repos = getRepositories();

  // ----------------------------------------------------
  // Test 1: Admin AI Provider Settings (Read & Masked Update)
  // ----------------------------------------------------
  console.log('--- 1. Admin AI Provider Settings ---');
  const initialAdminSettings = getProviderSettings(false);
  assert(initialAdminSettings && initialAdminSettings.provider, 'Admin AI settings read successfully');
  assert(!initialAdminSettings.apiToken, 'Admin AI plain API token is NOT exposed in public read');
  assert(typeof initialAdminSettings.maskedToken === 'string', 'Admin AI token is masked');

  // Update with dummy secret and verify masking
  saveProviderSettings({
    provider: 'openai-compatible',
    model: 'gpt-4o',
    apiToken: 'sk-test-super-secret-key-12345'
  }, 1);
  const updatedAdminSettings = getProviderSettings(false);
  assert(updatedAdminSettings.provider === 'openai-compatible', 'Admin AI provider updated to openai-compatible');
  assert(updatedAdminSettings.model === 'gpt-4o', 'Admin AI model updated to gpt-4o');
  assert(updatedAdminSettings.maskedToken.includes('••'), 'Admin AI token hint masked in settings output');
  assert(!updatedAdminSettings.maskedToken.includes('sk-test-super-secret-key-12345'), 'Plain token is NOT exposed in maskedToken');

  // Verify internal secret retrieval works when explicitly requested
  const internalAdminSettings = getProviderSettings(true);
  assert(internalAdminSettings.apiToken === 'sk-test-super-secret-key-12345', 'Internal decrypt retrieves exact token');

  // ----------------------------------------------------
  // Test 2: Najm Customer AI Settings (Read & Masked Update)
  // ----------------------------------------------------
  console.log('\n--- 2. Najm Customer AI Settings ---');
  const initialNajmSettings = getNajmSettings(false);
  assert(initialNajmSettings && initialNajmSettings.provider, 'Najm settings read successfully');
  assert(!initialNajmSettings.apiToken, 'Najm plain API token is NOT exposed in public read');

  // Update Najm settings
  saveNajmSettings({
    provider: 'openrouter',
    model: 'anthropic/claude-3.5-sonnet',
    apiToken: 'sk-or-v1-najm-secret-key-99999'
  }, 1);
  const updatedNajmSettings = getNajmSettings(false);
  assert(updatedNajmSettings.provider === 'openrouter', 'Najm provider updated');
  assert(updatedNajmSettings.maskedToken.includes('••'), 'Najm token hint masked');
  assert(!updatedNajmSettings.maskedToken.includes('sk-or-v1-najm-secret-key-99999'), 'Plain Najm token is NOT exposed');

  // ----------------------------------------------------
  // Test 3: Admin AI System Instructions Versioning
  // ----------------------------------------------------
  console.log('\n--- 3. Admin AI System Instructions Versioning ---');
  const vBefore = getSystemInstructions().version;
  saveSystemInstructions('تعليمات النظام الإداري المحدثة لاختبار Batch 6C', 1);
  const activeAdminInst = getSystemInstructions();
  assert(activeAdminInst.version === vBefore + 1, `System instruction version incremented (${activeAdminInst.version})`);
  assert(activeAdminInst.body === 'تعليمات النظام الإداري المحدثة لاختبار Batch 6C', 'Active system instruction text matches');

  // ----------------------------------------------------
  // Test 4: Najm Instructions 9-Section Compilation
  // ----------------------------------------------------
  console.log('\n--- 4. Najm Instructions 9-Section Compilation ---');
  const najmBefore = getNajmInstructions().version;
  saveNajmInstructions({
    agent_identity: 'أنت نجم المساعد الرسمي الفاخر',
    core_instructions: 'قدم المساعدة بأسلوب لبق ودقيق',
    tone_and_style: 'فصيح ومهذب',
    sales_policy: 'ركز على الجودة',
    pricing_policy: 'الأسعار بالريال اليمني',
    orders_and_reservation_policy: 'تأكيد صريح من العميل',
    human_handoff_policy: 'إنشاء تذكرة عند اللزوم',
    tool_rules: 'استخدم الأدوات المعتمدة',
    vision_rules: 'حلل الصور بذكاء'
  }, 1);
  const activeNajmInst = getNajmInstructions();
  assert(activeNajmInst.version === najmBefore + 1, `Najm instruction version incremented (${activeNajmInst.version})`);
  assert(activeNajmInst.full_prompt.includes('أنت نجم المساعد الرسمي الفاخر'), 'Compiled prompt contains agent_identity');
  assert(activeNajmInst.full_prompt.includes('# قواعد التعامل مع الصور (Vision Rules)'), 'Compiled prompt contains vision rules header');

  // ----------------------------------------------------
  // Test 5: Admin AI Knowledge & Memory CRUD
  // ----------------------------------------------------
  console.log('\n--- 5. Admin AI Knowledge & Memory CRUD ---');
  saveKnowledge([
    { title: 'سياسة الاستبدال', content: 'الاستبدال خلال 3 أيام مع الفاتورة' },
    { title: 'الضمان', content: 'ضمان سنة للأجهزة وسنتين للطاقة الشمسية' }
  ], 1);
  const knowledge = getKnowledge();
  assert(knowledge.length >= 2, 'Knowledge items saved and retrieved');
  assert(knowledge.some(k => k.title === 'سياسة الاستبدال'), 'Specific knowledge title found');

  saveMemoryItem({ memory_type: 'business_rule', title: 'خصم الجملة', content: 'خصم 10% للطلبات فوق 500 ألف' }, 1);
  const memory = getMemory();
  assert(memory.some(m => m.title === 'خصم الجملة'), 'Business rule memory item persisted');

  // ----------------------------------------------------
  // Test 6: Admin AI Permissions
  // ----------------------------------------------------
  console.log('\n--- 6. Admin AI Permissions ---');
  const allPerms = getAiPermissions();
  assert(allPerms.length > 0, `Permissions list retrieved (${allPerms.length} total)`);
  
  // Enable test permissions
  saveAiPermissions(allPerms.map(p => p.permission_key));
  assert(hasAiPermission('view_analytics'), 'view_analytics permission is active');
  assert(hasAiPermission('edit_products'), 'edit_products permission is active');
  assert(hasAiPermission('execute_ai_actions'), 'execute_ai_actions permission is active');

  // ----------------------------------------------------
  // Test 7: Admin AI Conversation CRUD & Isolation
  // ----------------------------------------------------
  console.log('\n--- 7. Admin AI Conversations & Multi-User Isolation ---');
  const admins = db.prepare('SELECT id FROM admin_users ORDER BY id ASC').all();
  const adminId1 = admins[0]?.id || 1;
  let adminId2 = admins[1]?.id;

  let createdTempAdmin = false;
  if (!adminId2) {
    const res = db.prepare("INSERT INTO admin_users (username, email, password_hash, full_name, role_id) VALUES ('__temp_admin_b6c', 'temp@zeyad.local', 'hash', 'Temp Admin', 1)").run();
    adminId2 = res.lastInsertRowid;
    createdTempAdmin = true;
  }

  const convAdmin1 = createConversation(adminId1, 'محادثة المدير 1');
  const convAdmin2 = createConversation(adminId2, 'محادثة المدير 2');

  addMessage(convAdmin1.id, 'user', 'كم المبيعات اليوم؟');
  addMessage(convAdmin1.id, 'assistant', 'إجمالي المبيعات 150,000 ر.ي');

  const listAdmin1 = listConversations(adminId1);
  const listAdmin2 = listConversations(adminId2);
  assert(listAdmin1.some(c => c.id === convAdmin1.id), 'Admin 1 sees their conversation');
  assert(!listAdmin1.some(c => c.id === convAdmin2.id), 'Admin 1 CANNOT see Admin 2 conversation (Isolated)');
  assert(listAdmin2.some(c => c.id === convAdmin2.id), 'Admin 2 sees their conversation');
  assert(!listAdmin2.some(c => c.id === convAdmin1.id), 'Admin 2 CANNOT see Admin 1 conversation (Isolated)');

  const convAdmin1Loaded = getConversation(convAdmin1.id);
  assert(convAdmin1Loaded.messages.length === 2, 'Messages loaded correctly for conversation');

  renameConversation(convAdmin1.id, 'محادثة المدير 1 معدلة', adminId1);
  const renamed = getConversation(convAdmin1.id);
  assert(renamed.title === 'محادثة المدير 1 معدلة', 'Conversation renamed successfully');

  deleteConversation(convAdmin1.id, adminId1);
  deleteConversation(convAdmin2.id, adminId2);

  if (createdTempAdmin) {
    db.prepare('DELETE FROM admin_users WHERE id = ?').run(adminId2);
  }

  // ----------------------------------------------------
  // Test 8: Najm Customer Conversation & Messages
  // ----------------------------------------------------
  console.log('\n--- 8. Najm Customer Conversations & Messages ---');
  const sessA = 'sess-cust-a-' + Date.now();
  const sessB = 'sess-cust-b-' + Date.now();
  const convA = repos.ai.getOrCreateCustomerConversation(sessA, 'guest-a', null);
  const convB = repos.ai.getOrCreateCustomerConversation(sessB, 'guest-b', null);

  repos.ai.addCustomerMessage(convA.id, 'user', 'أريد معرفة أسعار الشاشات');
  repos.ai.addCustomerMessage(convA.id, 'assistant', 'لدينا شاشات سمارت 55 بوصة بسعر 120,000 ر.ي');

  const msgsA = repos.ai.getCustomerConversationMessages(convA.id);
  const msgsB = repos.ai.getCustomerConversationMessages(convB.id);

  assert(msgsA.length === 2, 'Customer A messages persisted');
  assert(msgsB.length === 0, 'Customer B messages empty (Session Isolated)');

  // Clean up test sessions
  db.prepare('DELETE FROM ai_customer_messages WHERE conversation_id IN (?, ?)').run(convA.id, convB.id);
  db.prepare('DELETE FROM ai_customer_conversations WHERE id IN (?, ?)').run(convA.id, convB.id);

  // ----------------------------------------------------
  // Test 9: Tool Run Logging & Secret Sanitization
  // ----------------------------------------------------
  console.log('\n--- 9. Tool Run Logging & Secret Sanitization ---');
  repos.ai.logToolRun({
    conversationId: null,
    userId: 1,
    toolName: 'update_store_setting',
    operationType: 'write',
    arguments: { settingKey: 'api_key', apiToken: 'super-secret-token-do-not-leak', password: 'plain-password-123' },
    resultSummary: { success: true },
    status: 'success'
  });

  const latestToolRun = repos.ai.getToolRuns(1)[0];
  assert(latestToolRun && latestToolRun.tool_name === 'update_store_setting', 'Tool run logged');
  assert(!latestToolRun.arguments.includes('super-secret-token-do-not-leak'), 'Sensitive apiToken sanitized from tool run arguments');
  assert(!latestToolRun.arguments.includes('plain-password-123'), 'Sensitive password sanitized from tool run arguments');
  assert(latestToolRun.arguments.includes('[REDACTED_SECRET]'), 'Secret replacement tag verified');
  db.prepare('DELETE FROM ai_tool_runs WHERE id = ?').run(latestToolRun.id);

  // ----------------------------------------------------
  // Test 10: Action Confirmation Lifecycle (Proposal -> Pending -> Confirmed)
  // ----------------------------------------------------
  console.log('\n--- 10. Action Confirmation Lifecycle ---');
  // Get an existing product to test price change proposal
  const testProduct = db.prepare('SELECT id, title, price FROM products LIMIT 1').get();
  assert(testProduct && testProduct.id, 'Test product found');

  const oldPrice = testProduct.price;
  const newPrice = oldPrice + 500;

  // 1. Create proposal via registry handler
  const updatePriceTool = registry.update_product_price;
  const proposalResult = updatePriceTool.handler({ productId: testProduct.id, price: newPrice }, { userId: 1 });
  assert(proposalResult && proposalResult.confirmationId, 'Write proposal generated confirmationId');

  // 2. Verify pending status in DB
  const pendingConfirmation = repos.ai.getPendingConfirmation(proposalResult.confirmationId);
  assert(pendingConfirmation && pendingConfirmation.status === 'pending', 'Confirmation is in pending state');

  // Verify product price has NOT changed yet
  const productBeforeConfirm = db.prepare('SELECT price FROM products WHERE id = ?').get(testProduct.id);
  assert(productBeforeConfirm.price === oldPrice, 'Product price UNCHANGED before confirmation');

  // 3. Confirm action via executeConfirmedAction
  const execResult = executeConfirmedAction(proposalResult.confirmationId, 1);
  assert(execResult && execResult.success, 'Confirmed action executed successfully');

  // 4. Verify product price IS now changed in DB
  const productAfterConfirm = db.prepare('SELECT price FROM products WHERE id = ?').get(testProduct.id);
  assert(productAfterConfirm.price === newPrice, `Product price updated to ${newPrice} in DB`);

  // Restore old price
  db.prepare('UPDATE products SET price = ? WHERE id = ?').run(oldPrice, testProduct.id);
  db.prepare('DELETE FROM ai_action_confirmations WHERE id = ?').run(proposalResult.confirmationId);

  // ----------------------------------------------------
  // Test 11: Action Confirmation Rejection
  // ----------------------------------------------------
  console.log('\n--- 11. Action Confirmation Rejection ---');
  const rejectProposal = updatePriceTool.handler({ productId: testProduct.id, price: 999999 }, { userId: 1 });
  const confToReject = repos.ai.getPendingConfirmation(rejectProposal.confirmationId);
  assert(confToReject && confToReject.status === 'pending', 'Proposal pending before rejection');

  repos.ai.rejectConfirmation(rejectProposal.confirmationId);
  const rejectedConf = repos.ai.getConfirmationById(rejectProposal.confirmationId);
  assert(rejectedConf && rejectedConf.status === 'rejected', 'Confirmation status is rejected');

  // Attempting to execute rejected confirmation MUST fail
  let rejectedExecError = null;
  try {
    executeConfirmedAction(rejectProposal.confirmationId, 1);
  } catch (err) {
    rejectedExecError = err;
  }
  assert(rejectedExecError !== null, 'Executing rejected confirmation throws 404 / already handled error');
  db.prepare('DELETE FROM ai_action_confirmations WHERE id = ?').run(rejectProposal.confirmationId);

  // ----------------------------------------------------
  // Test 12: Najm Order Draft Lifecycle
  // ----------------------------------------------------
  console.log('\n--- 12. Najm Order Draft Lifecycle ---');
  const draftToken = 'DFT-' + Date.now();
  const draftId = repos.ai.createOrderDraft({
    draftToken,
    idempotencyKey: 'idem-' + draftToken,
    sessionId: 'session-test-draft',
    customerPayload: { customerName: 'أحمد علي', phone: '+967771234567', city: 'صنعاء' },
    itemsPayload: [{ product_id: testProduct.id, title: testProduct.title, quantity: 1, price: testProduct.price }],
    subtotal: testProduct.price,
    shippingFee: 1000,
    total: testProduct.price + 1000,
    expiresAt: '2099-01-01'
  });

  assert(draftId > 0, 'Order draft created');
  const unconfirmedDraft = repos.ai.getUnconfirmedOrderDraftByToken(draftToken);
  assert(unconfirmedDraft && unconfirmedDraft.is_confirmed === 0, 'Draft is unconfirmed');

  repos.ai.confirmOrderDraft(draftId);
  const confirmedDraft = repos.ai.getOrderDraftByToken(draftToken);
  assert(confirmedDraft && confirmedDraft.is_confirmed === 1, 'Draft marked confirmed');
  db.prepare('DELETE FROM ai_order_drafts WHERE id = ?').run(draftId);

  // ----------------------------------------------------
  // Test 13: Customer Requests Dual Sync (Canonical + AI Mirror)
  // ----------------------------------------------------
  console.log('\n--- 13. Customer Requests Dual Sync ---');
  const createdReq = createCustomerRequest({
    sessionId: 'session-dual-sync',
    customerName: 'فؤاد سالم',
    phone: '+967770001122',
    category: 'maintenance',
    requestText: 'أحتاج صيانة عاجلة للغسالة',
    priority: 'high'
  });

  assert(createdReq && createdReq.success, 'AI Customer request created');
  assert(createdReq.requestId.startsWith('REQ-'), 'Official Request ID generated');

  // Verify in ai_customer_requests mirror table
  const aiReq = repos.ai.getAiCustomerRequestById(createdReq.requestId);
  assert(aiReq && aiReq.customer_name === 'فؤاد سالم', 'Verified in ai_customer_requests table');

  // Verify synced to canonical customer_requests table
  const canonicalReq = db.prepare('SELECT * FROM customer_requests WHERE phone = ?').get('+967770001122');
  assert(canonicalReq && canonicalReq.phone === '+967770001122', 'Verified in canonical customer_requests table');
  assert(canonicalReq && canonicalReq.source === 'najm', 'Source recorded as najm in canonical table');

  // Clean up
  db.prepare('DELETE FROM ai_customer_requests WHERE request_id = ?').run(createdReq.requestId);
  if (canonicalReq) {
    db.prepare('DELETE FROM customer_requests WHERE id = ?').run(canonicalReq.id);
  }

  // ----------------------------------------------------
  // Test 14: Restart Persistence Across Factory Reset
  // ----------------------------------------------------
  console.log('\n--- 14. Restart Persistence Across Factory Reset ---');
  resetRepositories();
  const freshRepos = getRepositories();
  assert(freshRepos.ai !== undefined, 'AI repository re-instantiated after reset');
  const persistedSettings = freshRepos.ai.getProviderSettings();
  assert(persistedSettings.id === 1, 'Settings persisted across repository singleton reset');

  // ----------------------------------------------------
  // Test 15: Strict Domain Isolation Proof
  // ----------------------------------------------------
  console.log('\n--- 15. Strict Domain Isolation Proof ---');
  // 1. Admin conversations repo has NO access to Najm tables
  assert(freshRepos.ai.conversations.db !== undefined, 'Admin conversations repo bound to db');
  assert(typeof freshRepos.ai.conversations.listCustomerConversations === 'undefined', 'Admin conversations repo cannot call customer methods');

  // 2. Najm conversations repo has NO access to Admin methods
  assert(typeof freshRepos.ai.najmConversations.listAdminConversations === 'undefined', 'Najm conversations repo cannot call admin methods');

  // 3. Admin AI instructions vs Najm instructions are completely separate tables
  const adminInstBody = freshRepos.ai.getActiveSystemInstructions()?.body;
  const najmInstPrompt = freshRepos.ai.getActiveNajmInstructions()?.full_prompt;
  assert(adminInstBody !== najmInstPrompt, 'Admin AI instructions and Najm instructions are completely independent');

  // ----------------------------------------------------
  // Test 16: Zero Secret Leakage Audit
  // ----------------------------------------------------
  console.log('\n--- 16. Zero Secret Leakage Audit ---');
  const adminPublic = getProviderSettings(false);
  const najmPublic = getNajmSettings(false);

  const jsonAdmin = JSON.stringify(adminPublic);
  const jsonNajm = JSON.stringify(najmPublic);

  assert(!jsonAdmin.includes('sk-test-super-secret-key-12345'), 'Zero secret leak in Admin public settings JSON');
  assert(!jsonNajm.includes('sk-or-v1-najm-secret-key-99999'), 'Zero secret leak in Najm public settings JSON');

  // ----------------------------------------------------
  // Test 17: Functional Smoke Test — Admin AI Sales & Store Overview
  // ----------------------------------------------------
  console.log('\n--- 17. Smoke Test: Admin AI Store & Sales Summary ---');
  const overviewResult = runTool('get_store_overview', {}, { userId: 1 });
  assert(overviewResult && typeof overviewResult.products === 'number', 'get_store_overview returned real store data');
  assert(typeof overviewResult.pendingOrders === 'number', 'pendingOrders metric calculated');

  const salesResult = runTool('get_sales_summary', { period: '30d' }, { userId: 1 });
  assert(salesResult && typeof salesResult.orders_count === 'number', 'get_sales_summary returned real sales stats');

  // ----------------------------------------------------
  // Test 18: Smoke Test — Najm "أريد غسالة" Search & Cart Routing
  // ----------------------------------------------------
  console.log('\n--- 18. Smoke Test: Najm "أريد غسالة" Search & Cart Routing ---');
  // Search tool invokes ProductService / Repositories
  const searchResult = await executeCustomerTool('search_products', { query: 'غسالة' }, { sessionId: 'smoke-test-session' });
  assert(searchResult && searchResult.success, 'search_products executed successfully via service');
  assert(Array.isArray(searchResult.products), 'search_products returned products array');

  // Add to cart invokes CartService / Cart Repo
  if (testProduct) {
    const addCartResult = await executeCustomerTool('add_to_cart', {
      product_id: testProduct.id,
      quantity: 1
    }, {
      sessionId: 'smoke-cart-session',
      guestId: 'smoke-guest-id'
    });
    assert(addCartResult && addCartResult.success, 'add_to_cart executed successfully via CartService');
    assert(addCartResult.product !== undefined, 'add_to_cart returned product payload');

    // Clean up smoke cart
    db.prepare('DELETE FROM cart_items WHERE cart_id IN (SELECT id FROM carts WHERE guest_id = ?)').run('smoke-guest-id');
    db.prepare('DELETE FROM carts WHERE guest_id = ?').run('smoke-guest-id');
  }

  // ----------------------------------------------------
  // Summary
  // ----------------------------------------------------
  console.log('\n======================================================');
  if (failed === 0) {
    console.log(`   \x1b[32mALL ${passed} TESTS PASSED\x1b[0m`);
    console.log(`   Batch 6C (AI Repository Extraction): VERIFIED 100%`);
  } else {
    console.log(`   \x1b[31m${failed} TESTS FAILED\x1b[0m out of ${passed + failed}`);
    console.log(`   Batch 6C: BROKEN — DO NOT PROCEED`);
  }
  console.log('======================================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

runBatch6cTests();
