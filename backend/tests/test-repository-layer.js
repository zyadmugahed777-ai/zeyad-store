/**
 * Zeyad For Business — Repository Layer Integration Test Suite
 * 
 * Verifies that all repository adapters correctly implement their interfaces
 * against the live SQLite database.
 * 
 * Updated in Phase 1 Batch 4:
 * - Tests SettingsRepo
 * - Tests BranchRepo
 * - Tests NewsletterRepo
 * - Tests CategoryRepo
 * - Tests DepartmentRepo
 * - Tests MediaRepo
 * - Tests AuthRepo
 * - Tests ProductRepo
 * - Tests CustomerRepo (Batch 4)
 * - Tests NotificationRepo (Batch 4)
 * - Tests CustomerRequestRepo (Batch 4)
 * - Tests CustomerReportRepo (Batch 4)
 * - Tests TransactionManager
 * - Tests factory singleton and reset
 * 
 * USAGE: node tests/test-repository-layer.js
 */

const { getDb } = require('../config/database');
const { getRepositories, resetRepositories } = require('../repositories');
const BaseRepository = require('../repositories/base-repository');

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

function runTests() {
  console.log('\n======================================================');
  console.log('   REPOSITORY LAYER INTEGRATION TESTS (BATCH 4)');
  console.log('======================================================\n');

  const db = getDb();

  // =============================================
  // 1. Factory Instantiation
  // =============================================
  console.log('--- 1. Factory Loading ---');
  
  resetRepositories();
  const repos = getRepositories();
  
  assert(repos !== null, 'getRepositories() returns non-null');
  assert(typeof repos === 'object', 'getRepositories() returns object');
  
  const expectedRepos = [
    'settings', 'branches', 'newsletter', 'categories', 'departments',
    'products', 'customers', 'orders', 'carts', 'coupons',
    'notifications', 'customerRequests', 'customerReports', 'cms', 'delivery', 'addresses',
    'media', 'auth', 'admin', 'ai', 'banners', 'offers', 'wishlists', 'sessions', 'tx'
  ];
  
  for (const name of expectedRepos) {
    assert(repos[name] !== undefined, `repos.${name} exists`);
  }
  
  assert(Object.keys(repos).length === expectedRepos.length, `Repo count matches (${Object.keys(repos).length} === ${expectedRepos.length})`);

  // =============================================
  // 2. Singleton Pattern
  // =============================================
  console.log('\n--- 2. Singleton Pattern ---');
  
  const repos2 = getRepositories();
  assert(repos === repos2, 'getRepositories() returns same instance (singleton)');
  
  resetRepositories();
  const repos3 = getRepositories();
  assert(repos !== repos3, 'resetRepositories() creates new instance');

  // =============================================
  // 3. BaseRepository Contract
  // =============================================
  console.log('\n--- 3. BaseRepository Enforcement ---');
  
  let threwNoDb = false;
  try { new BaseRepository(); } catch (e) { threwNoDb = true; }
  assert(threwNoDb, 'BaseRepository requires db (no args)');
  
  let threwNullDb = false;
  try { new BaseRepository(null); } catch (e) { threwNullDb = true; }
  assert(threwNullDb, 'BaseRepository requires db (null)');
  
  let threwUndefDb = false;
  try { new BaseRepository(undefined); } catch (e) { threwUndefDb = true; }
  assert(threwUndefDb, 'BaseRepository requires db (undefined)');
  
  const validRepo = new BaseRepository(db);
  assert(validRepo.db === db, 'BaseRepository stores db reference');

  // =============================================
  // 4. Settings Repo
  // =============================================
  console.log('\n--- 4. Settings Repo ---');
  
  const directSettings = db.prepare('SELECT * FROM settings ORDER BY group_name, key').all();
  const repoSettings = repos3.settings.findAll();
  assert(repoSettings.length === directSettings.length, `Settings count: repo(${repoSettings.length}) === direct(${directSettings.length})`);
  assert(JSON.stringify(repoSettings) === JSON.stringify(directSettings), 'Settings data identical');

  // =============================================
  // 5. Branch Repo
  // =============================================
  console.log('\n--- 5. Branch Repo ---');
  
  const directBranches = db.prepare('SELECT * FROM branches ORDER BY sort_order ASC, id ASC').all();
  const repoBranches = repos3.branches.findAll();
  assert(repoBranches.length === directBranches.length, `Branches count: repo(${repoBranches.length}) === direct(${directBranches.length})`);
  assert(JSON.stringify(repoBranches) === JSON.stringify(directBranches), 'Branches data identical');

  // =============================================
  // 6. Newsletter Repo
  // =============================================
  console.log('\n--- 6. Newsletter Repo ---');
  
  const testEmail = `test_repo_${Date.now()}@example.com`;
  const subResult = repos3.newsletter.subscribe(testEmail);
  assert(subResult === true, 'Newsletter email subscribed');
  
  const unsubResult = repos3.newsletter.unsubscribe(testEmail);
  assert(unsubResult.changes > 0, 'Newsletter email unsubscribed');
  db.prepare('DELETE FROM newsletter WHERE email = ?').run(testEmail);

  // =============================================
  // 7. Category Repo
  // =============================================
  console.log('\n--- 7. Category Repo ---');
  
  const directCategories = db.prepare('SELECT * FROM categories ORDER BY sort_order ASC, id ASC').all();
  const repoCategories = repos3.categories.findAll();
  assert(repoCategories.length === directCategories.length, `Category count: repo(${repoCategories.length}) === direct(${directCategories.length})`);
  assert(JSON.stringify(repoCategories) === JSON.stringify(directCategories), 'Category findAll identical');
  
  const c1 = repos3.categories.findById(1);
  assert(c1 && c1.id === 1, 'Category findById(1) works');
  
  const depCats = repos3.categories.findByDepartment(1);
  assert(Array.isArray(depCats), 'Category findByDepartment returns Array');

  // =============================================
  // 8. Department Repo
  // =============================================
  console.log('\n--- 8. Department Repo ---');
  
  const directDepartments = db.prepare('SELECT * FROM departments ORDER BY sort_order ASC, id ASC').all();
  const repoDepartments = repos3.departments.findAll();
  assert(repoDepartments.length === directDepartments.length, `Department count: repo(${repoDepartments.length}) === direct(${directDepartments.length})`);
  
  const dSimple = repos3.departments.listSimple();
  assert(Array.isArray(dSimple) && dSimple.length === directDepartments.length, 'Department listSimple returns all departments');
  
  const d1 = repos3.departments.findById(1);
  assert(d1 && d1.id === 1, 'Department findById(1) works');

  // =============================================
  // 9. Media Repo
  // =============================================
  console.log('\n--- 9. Media Repo ---');
  
  const directMediaCount = db.prepare('SELECT COUNT(*) as c FROM media').get().c;
  const repoMediaCount = repos3.media.count();
  assert(repoMediaCount === directMediaCount, `Media count: repo(${repoMediaCount}) === direct(${directMediaCount})`);
  
  const repoFolders = repos3.media.getFolders();
  assert(Array.isArray(repoFolders), 'Media getFolders returns Array');

  // =============================================
  // 10. Auth Repo
  // =============================================
  console.log('\n--- 10. Auth Repo ---');
  
  const adminUser = repos3.auth.findAdminByUsername('admin');
  assert(adminUser && adminUser.username === 'admin', 'Auth findAdminByUsername found admin');

  const roles = repos3.auth.findAllRoles();
  assert(Array.isArray(roles) && roles.length >= 2, `Auth findAllRoles returned ${roles.length} roles`);

  const superAdminRole = repos3.auth.findRoleById(1);
  assert(superAdminRole && superAdminRole.name, `Role 1 found: ${superAdminRole.name}`);

  // =============================================
  // 11. Product Repo
  // =============================================
  console.log('\n--- 11. Product Repo ---');
  
  const directSearchable = db.prepare(`
    SELECT p.id, p.product_id, p.title, p.price, p.old_price, p.category_id, p.department_id, p.is_best_seller, p.is_new,
      p.reviews_count, p.rating, p.description, p.brand, p.sku, p.stock_status, p.stock_quantity,
      c.name_ar as category_name,
      (SELECT image_path FROM product_images WHERE product_id = p.id ORDER BY is_primary DESC, sort_order ASC LIMIT 1) as main_image 
    FROM products p 
    LEFT JOIN categories c ON p.category_id = c.id
    WHERE p.is_active = 1 AND (p.is_archived = 0 OR p.is_archived IS NULL)
    ORDER BY p.sort_order ASC, p.id DESC
  `).all();
  const repoSearchable = repos3.products.findSearchable();
  assert(repoSearchable.length === directSearchable.length, `Searchable products: repo(${repoSearchable.length}) === direct(${directSearchable.length})`);

  const p1 = repos3.products.findById(1);
  assert(p1 && p1.id === 1, 'Product findById(1) works');

  const pImages = repos3.products.findImages(1);
  assert(Array.isArray(pImages), 'Product findImages returns Array');

  const pSpecs = repos3.products.findSpecs(1);
  assert(Array.isArray(pSpecs), 'Product findSpecs returns Array');

  const pFaqs = repos3.products.findFaqs(1);
  assert(Array.isArray(pFaqs), 'Product findFaqs returns Array');

  const pColors = repos3.products.findColors(1);
  assert(Array.isArray(pColors), 'Product findColors returns Array');

  const pStock = repos3.products.checkStock(1);
  assert(pStock && pStock.stock_quantity !== undefined, 'Product checkStock returns stock details');

  // =============================================
  // 12. Customer Repo (Batch 4)
  // =============================================
  console.log('\n--- 12. Customer Repo ---');
  
  const directCustomerCount = db.prepare('SELECT COUNT(*) as c FROM customers').get().c;
  const repoCustomerCount = repos3.customers.count();
  assert(repoCustomerCount === directCustomerCount, `Customer count: repo(${repoCustomerCount}) === direct(${directCustomerCount})`);

  const custSamples = repos3.customers.findAll({}, 5, 0);
  assert(Array.isArray(custSamples) && custSamples.length > 0, 'Customer findAll returns list');

  const sampleCust = custSamples[0];
  const foundById = repos3.customers.findById(sampleCust.id);
  assert(foundById && foundById.id === sampleCust.id, `Customer findById(${sampleCust.id}) works`);

  const foundByPhone = repos3.customers.findByPhone(sampleCust.phone);
  assert(foundByPhone && foundByPhone.id === sampleCust.id, `Customer findByPhone(${sampleCust.phone}) works`);

  const custOrders = repos3.customers.findCustomerOrders(sampleCust.id);
  assert(Array.isArray(custOrders), 'Customer findCustomerOrders returns Array');

  // =============================================
  // 13. Notification Repo (Batch 4)
  // =============================================
  console.log('\n--- 13. Notification Repo ---');
  
  const directNotifCount = db.prepare('SELECT COUNT(*) as c FROM notifications').get().c;
  const repoNotifCount = repos3.notifications.count();
  assert(repoNotifCount === directNotifCount, `Notification count: repo(${repoNotifCount}) === direct(${directNotifCount})`);

  const unreadCount = repos3.notifications.getUnreadCount();
  assert(typeof unreadCount === 'number', `Notification unread count is number (${unreadCount})`);

  const recentNotifs = repos3.notifications.getRecent(5);
  assert(Array.isArray(recentNotifs) && recentNotifs.length <= 5, 'Notification getRecent returns list');

  // =============================================
  // 14. Customer Request Repo (Batch 4)
  // =============================================
  console.log('\n--- 14. Customer Request Repo ---');
  
  const directReqCount = db.prepare('SELECT COUNT(*) as c FROM customer_requests').get().c;
  const repoReqCount = repos3.customerRequests.count();
  assert(repoReqCount === directReqCount, `Request count: repo(${repoReqCount}) === direct(${directReqCount})`);

  const reqStats = repos3.customerRequests.getStats();
  assert(reqStats && reqStats.total === directReqCount, 'Request getStats returns matching total');

  const reqList = repos3.customerRequests.findAll({}, 5, 0);
  assert(Array.isArray(reqList), 'Request findAll returns list');

  // =============================================
  // 15. Customer Report Repo (Batch 4)
  // =============================================
  console.log('\n--- 15. Customer Report Repo ---');
  
  const directRepCount = db.prepare('SELECT COUNT(*) as c FROM customer_reports').get().c;
  const repoRepCount = repos3.customerReports.count();
  assert(repoRepCount === directRepCount, `Report count: repo(${repoRepCount}) === direct(${directRepCount})`);

  const repStats = repos3.customerReports.getStats();
  assert(repStats && repStats.total === directRepCount, 'Report getStats returns matching total');

  const repList = repos3.customerReports.findAll({}, 5, 0);
  assert(Array.isArray(repList), 'Report findAll returns list');

  // =============================================
  // 16. Cart Repo (Batch 5A)
  // =============================================
  console.log('\n--- 16. Cart Repo ---');

  repos3.carts.ensureGuestSession('__test_repo_guest__');
  const testCartId = repos3.carts.createCart(null, '__test_repo_guest__');
  assert(testCartId > 0, `Cart created with ID ${testCartId}`);

  const foundCart = repos3.carts.findCartByGuestId('__test_repo_guest__');
  assert(foundCart && foundCart.id === testCartId, 'Cart found by guestId');

  repos3.carts.addItem(testCartId, '1', 1, 1, 2, 'أبيض', '/uploads/test.jpg');
  const cartItems = repos3.carts.findCartItems(testCartId);
  assert(Array.isArray(cartItems) && cartItems.length === 1, 'Cart items returned Array with 1 item');
  assert(cartItems[0].quantity === 2, 'Cart item has quantity 2');

  repos3.carts.updateItem(testCartId, '1', 1, 1, 3);
  const updatedItems = repos3.carts.findCartItems(testCartId);
  assert(updatedItems[0].quantity === 3, 'Cart item quantity updated to 3');

  repos3.carts.setCoupon(testCartId, 'TEST-COUPON');
  const cartWithCoupon = repos3.carts.findCartById(testCartId);
  assert(cartWithCoupon.coupon_code === 'TEST-COUPON', 'Cart coupon set');

  repos3.carts.removeCoupon(testCartId);
  const cartNoCoupon = repos3.carts.findCartById(testCartId);
  assert(cartNoCoupon.coupon_code === null, 'Cart coupon removed');

  repos3.carts.clearCartById(testCartId);
  const clearedItems = repos3.carts.findCartItems(testCartId);
  assert(clearedItems.length === 0, 'Cart items cleared');

  // Clean up
  db.prepare('DELETE FROM cart_items WHERE cart_id = ?').run(testCartId);
  db.prepare('DELETE FROM carts WHERE id = ?').run(testCartId);
  db.prepare("DELETE FROM guest_sessions WHERE guest_id = '__test_repo_guest__'").run();

  // =============================================
  // 17. Coupon Repo (Batch 5B)
  // =============================================
  console.log('\n--- 17. Coupon Repo ---');

  const directCouponCount = db.prepare('SELECT COUNT(*) as c FROM coupons').get().c;
  const repoCouponCount = repos3.coupons.count();
  assert(repoCouponCount === directCouponCount, `Coupon count: repo(${repoCouponCount}) === direct(${directCouponCount})`);

  const couponStats = repos3.coupons.getStats();
  assert(couponStats && couponStats.total === directCouponCount, 'Coupon getStats returns matching total');

  const testCouponId = repos3.coupons.create({
    code: 'TEST-REPO-COUPON',
    discount_type: 'percentage',
    discount_value: 15,
    min_order: 100,
    max_uses: 2,
    scope: 'public'
  });
  assert(testCouponId > 0, `Coupon created with ID ${testCouponId}`);

  const foundByCode = repos3.coupons.findByCode('TEST-REPO-COUPON');
  assert(foundByCode && foundByCode.id === testCouponId, 'Coupon found by uppercase code');

  const increment1 = repos3.coupons.incrementUsage(testCouponId);
  assert(increment1 === true, 'Usage increment 1 succeeded');

  const increment2 = repos3.coupons.incrementUsage(testCouponId);
  assert(increment2 === true, 'Usage increment 2 succeeded');

  const increment3 = repos3.coupons.incrementUsage(testCouponId);
  assert(increment3 === false, 'Usage increment 3 rejected (exhausted max_uses=2)');

  repos3.coupons.delete(testCouponId);
  const deletedCheck = repos3.coupons.findById(testCouponId);
  assert(deletedCheck === null, 'Coupon deleted verified');

  // =============================================
  // 18. Delivery Repo (Batch 5C)
  // =============================================
  console.log('\n--- 18. Delivery Repo ---');

  const directPoliciesCount = db.prepare('SELECT COUNT(*) as c FROM delivery_policies').get().c;
  const repoPolicies = repos3.delivery.findPolicies({ activeOnly: false });
  assert(repoPolicies.length === directPoliciesCount, `Policies count: repo(${repoPolicies.length}) === direct(${directPoliciesCount})`);

  const deliveryStats = repos3.delivery.getStats();
  assert(deliveryStats && deliveryStats.totalPolicies === directPoliciesCount, 'Delivery stats returns matching totalPolicies');

  const directProvincesCount = db.prepare('SELECT COUNT(*) as c FROM delivery_provinces').get().c;
  const repoProvinces = repos3.delivery.findProvinces(false);
  assert(repoProvinces.length === directProvincesCount, `Provinces count: repo(${repoProvinces.length}) === direct(${directProvincesCount})`);

  const householdPolicy = repos3.delivery.findPolicyByCode('household_sana_a');
  assert(householdPolicy && householdPolicy.code === 'household_sana_a', 'Found policy by code');

  const testPolicyId = repos3.delivery.createPolicy({
    code: 'TEST_DELIVERY_B5C',
    name_ar: 'سياسة تجريبية للتوصيل',
    service_type: 'delivery',
    pricing_type: 'fixed',
    fixed_price_yer: 1500,
    fixed_price_sar: 10.71,
    is_active: 1
  });
  assert(testPolicyId > 0, `Delivery policy created with ID ${testPolicyId}`);

  const testPolicy = repos3.delivery.findPolicyById(testPolicyId);
  assert(testPolicy && testPolicy.code === 'TEST_DELIVERY_B5C', 'Policy found by ID');

  const prodDelivInfo = repos3.delivery.findProductsDeliveryInfo([1, 2]);
  assert(Array.isArray(prodDelivInfo) && prodDelivInfo.length >= 1, 'findProductsDeliveryInfo returns product array');

  repos3.delivery.deletePolicy(testPolicyId);
  const deletedPolicyCheck = repos3.delivery.findPolicyById(testPolicyId);
  assert(deletedPolicyCheck === null, 'Delivery policy deleted verified');

  // =============================================
  // 19. Address Repo (Batch 5D)
  // =============================================
  console.log('\n--- 19. Address Repo ---');

  const initialAddrCount = db.prepare('SELECT COUNT(*) as c FROM addresses').get().c;
  const repoAddrCount = repos3.addresses.count();
  assert(repoAddrCount === initialAddrCount, `Address count: repo(${repoAddrCount}) === direct(${initialAddrCount})`);

  const testAddrId = repos3.addresses.create({
    customer_id: 30,
    title: 'عنوان تجريبي للمستودع',
    country: 'اليمن',
    province: 'صنعاء',
    city: 'صنعاء',
    district: 'حدة',
    street: 'شارع بيروت',
    latitude: 15.3214567,
    longitude: 44.1987654,
    is_default: 1
  });
  assert(testAddrId > 0, `Address created with ID ${testAddrId}`);

  const foundAddr = repos3.addresses.findById(testAddrId);
  assert(foundAddr && foundAddr.id === testAddrId, 'Address found by ID');
  assert(foundAddr.latitude === 15.3214567, 'Coordinate latitude preserved');
  assert(foundAddr.longitude === 44.1987654, 'Coordinate longitude preserved');

  const custAddresses = repos3.addresses.findByCustomer(30);
  assert(custAddresses.some(a => a.id === testAddrId), 'Customer addresses contains created address');

  const defaultAddr = repos3.addresses.findDefault(30, null);
  assert(defaultAddr && defaultAddr.id === testAddrId, 'findDefault returned default address');

  repos3.addresses.clearDefaults(30, null);
  const clearedDefault = repos3.addresses.findDefault(30, null);
  assert(clearedDefault === null, 'clearDefaults unset default address');

  repos3.addresses.delete(testAddrId);
  const deletedAddrCheck = repos3.addresses.findById(testAddrId);
  assert(deletedAddrCheck === null, 'Address deleted verified');

  // =============================================
  // 20. Order Repo (Batch 6A)
  // =============================================
  console.log('\n--- 20. Order Repo ---');

  const initialOrderCount = db.prepare('SELECT COUNT(*) as c FROM orders').get().c;
  const repoOrderCount = repos3.orders.count();
  assert(repoOrderCount === initialOrderCount, `Order count: repo(${repoOrderCount}) === direct(${initialOrderCount})`);

  const orderStats = repos3.orders.getStats();
  assert(orderStats.totalOrders === initialOrderCount, 'Order stats returns matching totalOrders');

  const testOrderDbId = repos3.orders.create({
    order_id: 'TEST-B6A-0001',
    customer_id: 30,
    status: 'pending',
    subtotal: 500,
    discount: 50,
    shipping_fee: 0,
    total: 450,
    currency: 'SAR',
    exchange_rate: 140,
    subtotal_sar: 500,
    discount_sar: 50,
    shipping_fee_sar: 0,
    total_sar: 450,
    payment_method: 'cash-on-delivery',
    delivery_method: 'standard',
    city: 'صنعاء',
    district: 'حدة',
    address_detail: 'شارع صفر'
  });
  assert(testOrderDbId > 0, `Order created with ID ${testOrderDbId}`);

  repos3.orders.createOrderItem({
    order_id: testOrderDbId,
    product_id: '1',
    product_title: 'سجادة فاخرة منسوجة يدوياً',
    quantity: 1,
    price: 500,
    total: 500
  });

  const foundOrder = repos3.orders.findById(testOrderDbId);
  assert(foundOrder && foundOrder.order_id === 'TEST-B6A-0001', 'Order found by ID');

  const foundOrderByCode = repos3.orders.findByOrderId('TEST-B6A-0001');
  assert(foundOrderByCode && foundOrderByCode.id === testOrderDbId, 'Order found by order_id string');

  const orderItems = repos3.orders.findItemsByOrderId(testOrderDbId);
  assert(orderItems.length === 1 && orderItems[0].quantity === 1, 'Order items retrieved correctly');

  repos3.orders.updateStatus(testOrderDbId, 'confirmed');
  const updatedOrder = repos3.orders.findById(testOrderDbId);
  assert(updatedOrder.status === 'confirmed', 'Order status updated to confirmed');

  // Clean up test order
  db.prepare('DELETE FROM order_items WHERE order_id = ?').run(testOrderDbId);
  db.prepare('DELETE FROM orders WHERE id = ?').run(testOrderDbId);
  const checkDeletedOrder = repos3.orders.findById(testOrderDbId);
  assert(checkDeletedOrder === null, 'Test order cleaned up verified');

  // =============================================
  // 21. CMS Repo (Batch 6B)
  // =============================================
  console.log('\n--- 21. CMS Repo ---');

  const initialPagesCount = db.prepare('SELECT COUNT(*) as c FROM cms_pages').get().c;
  const repoPages = repos3.cms.getPages();
  assert(repoPages.length === initialPagesCount, `CMS pages count: repo(${repoPages.length}) === direct(${initialPagesCount})`);

  const editablePages = repos3.cms.getEditablePages();
  assert(Array.isArray(editablePages) && editablePages.length > 0, 'Editable pages retrieved');

  const indexPage = repos3.cms.getPageBySlug('index');
  assert(indexPage && indexPage.id === 1, 'Index page found by slug');

  const pageById = repos3.cms.getPageById(indexPage.id);
  assert(pageById && pageById.slug === 'index', 'Page found by ID');

  const testElementId = repos3.cms.saveDraftElement(
    indexPage.id,
    '__test_repo_element',
    'text',
    'محتوى تجريبي للاختبار',
    JSON.stringify({ global: { color: '#000000' } }),
    1
  );
  assert(testElementId > 0, 'Draft element saved via repo');

  const draftElement = repos3.cms.getElementDraft(indexPage.id, '__test_repo_element');
  assert(draftElement && draftElement.content === 'محتوى تجريبي للاختبار', 'Draft element retrieved via repo');

  repos3.cms.createRevision(
    indexPage.id,
    '__test_repo_element',
    'draft_save',
    JSON.stringify({ content: 'محتوى سابق' }),
    1,
    'Test revision'
  );
  const lastRev = repos3.cms.getLastDraftRevision(indexPage.id, '__test_repo_element');
  assert(lastRev !== null, 'Last draft revision retrieved via repo');

  // Clean up test element and revision
  db.prepare('DELETE FROM cms_elements WHERE page_id = ? AND element_key = ?').run(indexPage.id, '__test_repo_element');
  db.prepare('DELETE FROM cms_revisions WHERE page_id = ? AND element_key = ?').run(indexPage.id, '__test_repo_element');

  // =============================================
  // 22. AI Repository (Batch 6C)
  // =============================================
  console.log('\n--- 22. AI Repository (Batch 6C) ---');
  
  // Admin AI Provider Settings
  const aiProviderSettings = repos3.ai.getProviderSettings();
  assert(aiProviderSettings !== null && aiProviderSettings.id === 1, 'AI provider settings retrieved via repo');

  // Admin AI System Instructions
  const activeInstructions = repos3.ai.getActiveSystemInstructions();
  assert(activeInstructions !== null && activeInstructions.body, 'Active system instructions retrieved via repo');

  // Admin AI Knowledge & Memory
  const knowledge = repos3.ai.getKnowledge();
  assert(Array.isArray(knowledge), 'AI store knowledge retrieved via repo');

  // Admin AI Permissions
  const permissions = repos3.ai.getAiPermissions();
  assert(Array.isArray(permissions) && permissions.length > 0, 'AI permissions retrieved via repo');

  // Admin AI Conversations & Messages
  const testConv = repos3.ai.createConversation('__test_ai_conv', 1);
  assert(testConv && testConv.id, 'AI conversation created via repo');
  const msgId = repos3.ai.addMessage(testConv.id, 'user', 'مرحبا');
  assert(msgId > 0, 'AI message added via repo');
  const msgs = repos3.ai.getConversationMessages(testConv.id);
  assert(msgs.length === 1 && msgs[0].content === 'مرحبا', 'AI messages retrieved via repo');

  // Admin AI Confirmations
  const confId = repos3.ai.createConfirmation(testConv.id, 1, 'update_product_price', { productId: 1, price: 999 });
  assert(confId > 0, 'AI confirmation created via repo');
  const pendingConf = repos3.ai.getPendingConfirmation(confId);
  assert(pendingConf && pendingConf.status === 'pending', 'Pending AI confirmation retrieved via repo');
  repos3.ai.confirmAction(confId);
  const confirmedConf = repos3.ai.getConfirmationById(confId);
  assert(confirmedConf && confirmedConf.status === 'confirmed', 'AI confirmation confirmed via repo');
  db.prepare('DELETE FROM ai_action_confirmations WHERE id = ?').run(confId);

  // Admin AI Tasks & Tool runs
  repos3.ai.logToolRun({
    conversationId: testConv.id,
    userId: 1,
    toolName: 'get_store_overview',
    operationType: 'read',
    arguments: {},
    resultSummary: 'success',
    status: 'success'
  });
  const toolRuns = repos3.ai.getToolRuns(5);
  assert(toolRuns.length > 0, 'AI tool runs retrieved via repo');

  // Clean up admin test conversation & tool run
  db.prepare('DELETE FROM ai_tool_runs WHERE conversation_id = ?').run(testConv.id);
  db.prepare('DELETE FROM ai_messages WHERE conversation_id = ?').run(testConv.id);
  db.prepare('DELETE FROM ai_conversations WHERE id = ?').run(testConv.id);

  // Najm Settings & Instructions
  const najmSettings = repos3.ai.getNajmSettings();
  assert(najmSettings !== null && najmSettings.id === 1, 'Najm settings retrieved via repo');
  const activeNajmInst = repos3.ai.getActiveNajmInstructions();
  assert(activeNajmInst !== null && activeNajmInst.full_prompt, 'Active Najm instructions retrieved via repo');

  // Najm Customer Conversations & Messages
  const cconv = repos3.ai.getOrCreateCustomerConversation('__test_session_b6c');
  assert(cconv && cconv.id, 'Najm customer conversation created via repo');
  repos3.ai.addCustomerMessage(cconv.id, 'user', 'أريد غسالة');
  const cmsgs = repos3.ai.getCustomerConversationMessages(cconv.id);
  assert(cmsgs.length === 1 && cmsgs[0].content === 'أريد غسالة', 'Najm customer messages retrieved via repo');

  // Clean up test customer conversation
  db.prepare('DELETE FROM ai_customer_messages WHERE conversation_id = ?').run(cconv.id);
  db.prepare('DELETE FROM ai_customer_conversations WHERE id = ?').run(cconv.id);

  // Najm Order Drafts
  const draftId = repos3.ai.createOrderDraft({
    draftToken: '__test_token_b6c',
    idempotencyKey: 'key-123',
    sessionId: '__test_session_b6c',
    customerPayload: { name: 'Test' },
    itemsPayload: [{ product_id: 1, title: 'Item', quantity: 1, price: 100 }],
    subtotal: 100,
    shippingFee: 0,
    total: 100,
    expiresAt: '2099-01-01'
  });
  assert(draftId > 0, 'Najm order draft created via repo');
  const unconfirmedDraft = repos3.ai.getUnconfirmedOrderDraftByToken('__test_token_b6c');
  assert(unconfirmedDraft && unconfirmedDraft.is_confirmed === 0, 'Unconfirmed draft retrieved via repo');
  repos3.ai.confirmOrderDraft(draftId);
  db.prepare('DELETE FROM ai_order_drafts WHERE id = ?').run(draftId);

  // Shared AI Audit & Analytics
  repos3.ai.logActionAudit({
    action: '__test_audit_b6c',
    result: 'success'
  });
  const recentAudits = repos3.ai.getRecentAudits(5, '__test_audit_b6c');
  assert(recentAudits.length > 0, 'AI action audits retrieved via repo');
  db.prepare("DELETE FROM ai_action_audits WHERE action = '__test_audit_b6c'").run();

  // =============================================
  // 23. TransactionManager — Commit & Rollback
  // =============================================
  console.log('\n--- 23. TransactionManager ---');
  
  const tm = repos3.tx;
  const beforeCount = db.prepare('SELECT COUNT(*) as c FROM settings').get().c;
  
  const txResult = tm.run((txDb) => {
    txDb.prepare(
      "INSERT INTO settings (key, value, type, group_name, updated_at) VALUES (?, ?, ?, ?, datetime('now'))"
    ).run('__test_tx_commit_b6b', 'test_value', 'string', 'test');
    return 'committed';
  });
  
  const afterCount = db.prepare('SELECT COUNT(*) as c FROM settings').get().c;
  assert(txResult === 'committed', 'Transaction returns callback result');
  assert(afterCount === beforeCount + 1, 'Transaction committed');
  db.prepare("DELETE FROM settings WHERE key = '__test_tx_commit_b6b'").run();

  // Rollback test
  let rollbackError = null;
  try {
    tm.run((txDb) => {
      txDb.prepare(
        "INSERT INTO settings (key, value, type, group_name, updated_at) VALUES (?, ?, ?, ?, datetime('now'))"
      ).run('__test_tx_rollback_b6b', 'should_not_exist', 'string', 'test');
      throw new Error('Intentional rollback');
    });
  } catch (e) {
    rollbackError = e;
  }
  
  const postRollbackCount = db.prepare('SELECT COUNT(*) as c FROM settings').get().c;
  assert(rollbackError !== null, 'Transaction error propagated');
  assert(postRollbackCount === beforeCount, 'Transaction rolled back safely');

  // =============================================
  // 24. Banner Repo (Phase 7A)
  // =============================================
  console.log('\n--- 24. Banner Repo (Phase 7A) ---');
  const directBannerCount = db.prepare('SELECT COUNT(*) as c FROM banners').get().c;
  const { banners: allBanners, totalItems: repoBannerCount } = repos3.banners.findAll();
  assert(repoBannerCount === directBannerCount, `Banner count matches: repo(${repoBannerCount}) === direct(${directBannerCount})`);
  
  const createdBanner = repos3.banners.create({
    title: 'بنر اختبار المرحلة 7A',
    subtitle: 'عنوان فرعي تجريبي',
    image: '/uploads/banners/test-banner.webp',
    position: 'home',
    status: 'active'
  });
  assert(createdBanner && createdBanner.id > 0, 'Banner created via repo');
  
  const fetchedBanner = repos3.banners.findById(createdBanner.id);
  assert(fetchedBanner && fetchedBanner.title === 'بنر اختبار المرحلة 7A', 'Banner found by ID');
  
  const activeBanners = repos3.banners.findActiveByPosition('home');
  assert(Array.isArray(activeBanners), 'findActiveByPosition returns array');
  
  repos3.banners.update(createdBanner.id, {
    title: 'بنر اختبار معدل',
    image: '/uploads/banners/test-banner.webp',
    position: 'home',
    status: 'active'
  });
  const updatedBanner = repos3.banners.findById(createdBanner.id);
  assert(updatedBanner.title === 'بنر اختبار معدل', 'Banner updated via repo');
  
  repos3.banners.delete(createdBanner.id);
  const deletedBanner = repos3.banners.findById(createdBanner.id);
  assert(deletedBanner === null, 'Banner deleted verified');

  // =============================================
  // 25. Offer Repo (Phase 7A)
  // =============================================
  console.log('\n--- 25. Offer Repo (Phase 7A) ---');
  const directOfferCount = db.prepare('SELECT COUNT(*) as c FROM offers').get().c;
  const { offers: allOffers, totalItems: repoOfferCount } = repos3.offers.findAll();
  assert(repoOfferCount === directOfferCount, `Offer count matches: repo(${repoOfferCount}) === direct(${directOfferCount})`);
  
  const offerOptions = repos3.offers.listFormOptions();
  assert(Array.isArray(offerOptions.departments), 'listFormOptions returns departments array');
  assert(Array.isArray(offerOptions.categories), 'listFormOptions returns categories array');
  assert(Array.isArray(offerOptions.products), 'listFormOptions returns products array');
  
  const createdOffer = repos3.offers.create({
    title_ar: 'عرض اختبار المرحلة 7A',
    discount_type: 'percentage',
    discount_value: 20,
    status: 'active'
  });
  assert(createdOffer && createdOffer.id > 0, 'Offer created via repo');
  
  const fetchedOffer = repos3.offers.findById(createdOffer.id);
  assert(fetchedOffer && fetchedOffer.title_ar === 'عرض اختبار المرحلة 7A', 'Offer found by ID');
  
  const activeOffers = repos3.offers.findActive();
  assert(Array.isArray(activeOffers), 'findActive returns array');
  
  repos3.offers.update(createdOffer.id, {
    title_ar: 'عرض اختبار معدل',
    discount_type: 'percentage',
    discount_value: 25,
    status: 'active'
  });
  const updatedOffer = repos3.offers.findById(createdOffer.id);
  assert(updatedOffer.title_ar === 'عرض اختبار معدل', 'Offer updated via repo');

  repos3.offers.delete(createdOffer.id);
  const deletedOffer = repos3.offers.findById(createdOffer.id);
  assert(deletedOffer === null, 'Offer deleted verified');

  // =============================================
  // 26. Wishlist Repo (Phase 7B)
  // =============================================
  console.log('\n--- 26. Wishlist Repo (Phase 7B) ---');
  const directWlCount = db.prepare('SELECT COUNT(*) as c FROM wishlists').get().c;
  const directWlItemCount = db.prepare('SELECT COUNT(*) as c FROM wishlist_items').get().c;
  const wlStats = repos3.wishlists.getStats();
  assert(wlStats.totalWishlists === directWlCount, `Wishlist count matches: repo(${wlStats.totalWishlists}) === direct(${directWlCount})`);
  assert(wlStats.totalItems === directWlItemCount, `Wishlist items count matches: repo(${wlStats.totalItems}) === direct(${directWlItemCount})`);

  const testGuestWl = repos3.wishlists.findOrCreateWishlist({ guestId: '__test_repo_guest_b7b' });
  assert(testGuestWl && testGuestWl.id > 0, 'Guest wishlist found or created');

  const addRes1 = repos3.wishlists.addItem(testGuestWl.id, '1');
  assert(addRes1.isAdded === true, 'Item added to wishlist');

  const addRes2 = repos3.wishlists.addItem(testGuestWl.id, '1');
  assert(addRes2.isAdded === false, 'Duplicate item add correctly returned isAdded: false');

  const hasItem = repos3.wishlists.hasItem(testGuestWl.id, '1');
  assert(hasItem === true, 'hasItem confirmed presence');

  const items = repos3.wishlists.getItems(testGuestWl.id);
  assert(Array.isArray(items) && items.length === 1, 'getItems returned item array');

  const toggleRes1 = repos3.wishlists.toggleItem(testGuestWl.id, '1');
  assert(toggleRes1.isAdded === false, 'toggleItem removed existing product');

  const toggleRes2 = repos3.wishlists.toggleItem(testGuestWl.id, '1');
  assert(toggleRes2.isAdded === true, 'toggleItem added non-existing product');

  repos3.wishlists.deleteWishlist(testGuestWl.id);
  db.prepare("DELETE FROM guest_sessions WHERE guest_id = '__test_repo_guest_b7b'").run();
  const checkDeletedWl = repos3.wishlists.findById(testGuestWl.id);
  assert(checkDeletedWl === null, 'Wishlist deleted verified');

  // =============================================
  // 27. Session Repository (Phase 7E)
  // =============================================
  console.log('\n--- 27. Session Repository ---');
  
  const testSid = '__test_repo_session_sid__';
  const testSessData = { user: 'admin', role: 'superadmin', authTime: Date.now() };

  // Set session
  repos3.sessions.set(testSid, testSessData, 3600);
  const fetchedSess = repos3.sessions.get(testSid);
  assert(fetchedSess !== null, 'Session retrieved successfully');
  assert(fetchedSess.user === 'admin', 'Session data payload verified');

  // Touch session
  const touchRes = repos3.sessions.touch(testSid, 7200);
  assert(touchRes === true, 'Session touched successfully');

  // Length
  const sessCount = repos3.sessions.length();
  assert(typeof sessCount === 'number' && sessCount >= 1, 'Session length returns positive number');

  // Destroy
  repos3.sessions.destroy(testSid);
  const destroyedSess = repos3.sessions.get(testSid);
  assert(destroyedSess === null, 'Destroyed session returns null');

  // Guest Session
  const testGuestId = '__test_repo_guest_session__';
  repos3.sessions.ensureGuestSession(testGuestId);
  const guestRecord = repos3.sessions.getGuestSession(testGuestId);
  assert(guestRecord !== null && guestRecord.guest_id === testGuestId, 'Guest session ensured and retrieved');

  repos3.sessions.deleteGuestSession(testGuestId);
  const deletedGuestRecord = repos3.sessions.getGuestSession(testGuestId);
  assert(deletedGuestRecord === null, 'Guest session deleted successfully');

  // =============================================
  // 28. Stub Repos Check
  // =============================================
  console.log('\n--- 28. Stub Repos ---');
  
  const stubNames = [
    'admin'
  ];
  for (const name of stubNames) {
    assert(repos3[name].db === db, `${name} repo has db reference`);
  }

  // =============================================
  // Summary
  // =============================================
  console.log('\n======================================================');
  if (failed === 0) {
    console.log(`   \x1b[32mALL ${passed} TESTS PASSED\x1b[0m`);
    console.log(`   Repository Layer (Phase 7E): VERIFIED`);
  } else {
    console.log(`   \x1b[31m${failed} TESTS FAILED\x1b[0m out of ${passed + failed}`);
    console.log(`   Repository Layer: BROKEN — DO NOT PROCEED`);
  }
  console.log('======================================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

runTests();
