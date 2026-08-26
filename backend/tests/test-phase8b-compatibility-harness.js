/**
 * Zeyad For Business — Phase 8B: SQLite ↔ PostgreSQL Repository Compatibility Harness
 * 
 * Compares semantic query outputs across ALL repositories side-by-side.
 * Ensures that both SQLite (canonical) and PostgreSQL (shadow) adapters
 * return identical structural and semantic payloads.
 */

const { getRepositories: getSqliteRepos, resetRepositories } = require('../repositories');
const { getPgRepositories, resetPgRepositories } = require('../repositories/postgres');
const { getClient, closePgPool } = require('../config/pg-database');

// Direct SQLite instantiation (bypasses singleton to avoid conflict with DATABASE_TYPE=postgres)
const { getDb } = require('../config/database');
const { SqliteTransactionManager } = require('../repositories/transaction-manager');

function createDirectSqliteRepos() {
  const db = getDb();
  const SqliteSettingsRepo = require('../repositories/sqlite/settings-repo');
  const SqliteCategoryRepo = require('../repositories/sqlite/category-repo');
  const SqliteDepartmentRepo = require('../repositories/sqlite/department-repo');
  const SqliteProductRepo = require('../repositories/sqlite/product-repo');
  const SqliteCustomerRepo = require('../repositories/sqlite/customer-repo');
  const SqliteOrderRepo = require('../repositories/sqlite/order-repo');
  const SqliteCartRepo = require('../repositories/sqlite/cart-repo');
  const SqliteCouponRepo = require('../repositories/sqlite/coupon-repo');
  const SqliteNotificationRepo = require('../repositories/sqlite/notification-repo');
  const SqliteCustomerRequestRepo = require('../repositories/sqlite/customer-request-repo');
  const SqliteCmsRepo = require('../repositories/sqlite/cms-repo');
  const SqliteDeliveryRepo = require('../repositories/sqlite/delivery-repo');
  const SqliteAuthRepo = require('../repositories/sqlite/auth-repo');
  const SqliteAiRepo = require('../repositories/sqlite/ai-repo');
  const SqliteBranchRepo = require('../repositories/sqlite/branch-repo');
  const SqliteBannerRepo = require('../repositories/sqlite/banner-repo');
  const SqliteOfferRepo = require('../repositories/sqlite/offer-repo');
  const SqliteWishlistRepo = require('../repositories/sqlite/wishlist-repo');
  const SqliteSessionRepo = require('../repositories/sqlite/session-repo');

  return {
    settings: new SqliteSettingsRepo(db),
    branches: new SqliteBranchRepo(db),
    categories: new SqliteCategoryRepo(db),
    departments: new SqliteDepartmentRepo(db),
    products: new SqliteProductRepo(db),
    customers: new SqliteCustomerRepo(db),
    orders: new SqliteOrderRepo(db),
    carts: new SqliteCartRepo(db),
    coupons: new SqliteCouponRepo(db),
    notifications: new SqliteNotificationRepo(db),
    customerRequests: new SqliteCustomerRequestRepo(db),
    cms: new SqliteCmsRepo(db),
    delivery: new SqliteDeliveryRepo(db),
    auth: new SqliteAuthRepo(db),
    ai: new SqliteAiRepo(db),
    banners: new SqliteBannerRepo(db),
    offers: new SqliteOfferRepo(db),
    wishlists: new SqliteWishlistRepo(db),
    sessions: new SqliteSessionRepo(db),
    tx: new SqliteTransactionManager(db),
  };
}

let passed = 0;
let failed = 0;

function assertSemanticMatch(domainName, operation, sqliteResult, pgResult) {
  // Normalize types for semantic comparison (e.g. SQLite 0/1 vs PG boolean, BigInt vs Number, dates)
  function normalize(val) {
    if (val === null || val === undefined) return null;
    if (typeof val === 'bigint') return Number(val);
    if (typeof val === 'boolean') return val ? 1 : 0;
    if (val instanceof Date) return Math.floor(val.getTime() / 1000);
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(val)) {
      return Math.floor(new Date(val.replace(' ', 'T').replace('Z', '') + 'Z').getTime() / 1000);
    }
    if (typeof val === 'string' && /^\d+$/.test(val)) return parseInt(val, 10);
    if (typeof val === 'string' && /^-?\d+\.\d+$/.test(val)) return parseFloat(parseFloat(val).toFixed(2));
    if (Array.isArray(val)) return val.map(normalize);
    if (typeof val === 'object') {
      const out = {};
      for (const k of Object.keys(val).sort()) {
        const v = val[k];
        if (v === null || v === undefined) {
          out[k] = null;
        } else if (typeof v === 'boolean') {
          out[k] = v ? 1 : 0;
        } else if (typeof v === 'bigint') {
          out[k] = Number(v);
        } else if (v instanceof Date) {
          out[k] = Math.floor(v.getTime() / 1000);
        } else if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(v)) {
          out[k] = Math.floor(new Date(v.replace(' ', 'T').replace('Z', '') + 'Z').getTime() / 1000);
        } else if (typeof v === 'string' && /^\d+$/.test(v) && (k.endsWith('_id') || k === 'id' || k.endsWith('_count') || k.endsWith('_order') || k === 'sort_order' || k === 'totalItems' || k.endsWith('Count') || k === 'active' || k === 'expired' || k === 'exhausted' || k === 'totalRedemptions' || k === 'total' || k === 'count' || k === 'used_count' || k === 'max_uses' || k === 'new' || k === 'in_review' || k === 'contacted' || k === 'in_progress' || k === 'completed' || k === 'rejected')) {
          out[k] = parseInt(v, 10);
        } else if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) && (k.includes('price') || k.includes('total') || k.includes('fee') || k.includes('amount') || k.includes('discount') || k.includes('rate') || k.includes('balance') || k === 'rating' || k === 'min_order' || k === 'reward_value' || k === 'temperature')) {
          out[k] = parseFloat(parseFloat(v).toFixed(2));
        } else if (typeof v === 'number') {
          out[k] = parseFloat(v.toFixed(2));
        } else if (typeof v === 'object') {
          out[k] = normalize(v);
        } else {
          out[k] = v;
        }
      }
      return out;
    }
    return val;
  }

  const sNorm = normalize(sqliteResult);
  const pNorm = normalize(pgResult);

  const sStr = JSON.stringify(sNorm);
  const pStr = JSON.stringify(pNorm);

  if (sStr === pStr) {
    console.log(`  \x1b[32m✔ PASS\x1b[0m: [${domainName}] ${operation}`);
    passed++;
    return true;
  } else {
    console.error(`  \x1b[31m✖ FAIL\x1b[0m: [${domainName}] ${operation}`);
    console.error(`    SQLite:     ${sStr ? sStr.slice(0, 200) : 'null'}`);
    console.error(`    PostgreSQL: ${pStr ? pStr.slice(0, 200) : 'null'}`);
    failed++;
    return false;
  }
}

async function runCompatibilityHarness() {
  console.log('\n======================================================');
  console.log('   PHASE 8B: REPOSITORY COMPATIBILITY HARNESS');
  console.log('======================================================\n');

  const sRepos = createDirectSqliteRepos();
  resetPgRepositories();
  const pRepos = getPgRepositories();

  try {
    // 1. Settings Repository
    console.log('--- 1. Settings Repository ---');
    const sSettingsAll = sRepos.settings.findAll();
    const pSettingsAll = await pRepos.settings.findAll();
    assertSemanticMatch('Settings', 'findAll()', sSettingsAll, pSettingsAll);

    const sSettingsMap = sRepos.settings.getAllAsMap();
    const pSettingsMap = await pRepos.settings.getAllAsMap();
    assertSemanticMatch('Settings', 'getAllAsMap()', sSettingsMap, pSettingsMap);

    const sSiteName = sRepos.settings.findByKey('site_name');
    const pSiteName = await pRepos.settings.findByKey('site_name');
    assertSemanticMatch('Settings', 'findByKey("site_name")', sSiteName, pSiteName);

    const sGroups = sRepos.settings.findByGroup('general');
    const pGroups = await pRepos.settings.findByGroup('general');
    assertSemanticMatch('Settings', 'findByGroup("general")', sGroups, pGroups);

    // 2. Categories & Departments
    console.log('\n--- 2. Categories & Departments Repositories ---');
    const sCats = sRepos.categories.findAll();
    const pCats = await pRepos.categories.findAll();
    assertSemanticMatch('Categories', 'findAll()', sCats, pCats);

    const sDepts = sRepos.departments.findAll();
    const pDepts = await pRepos.departments.findAll();
    assertSemanticMatch('Departments', 'findAll()', sDepts, pDepts);

    if (sCats.length > 0) {
      const catId = sCats[0].id;
      const sCatById = sRepos.categories.findById(catId);
      const pCatById = await pRepos.categories.findById(catId);
      assertSemanticMatch('Categories', `findById(${catId})`, sCatById, pCatById);
    }

    // 3. Products Repository
    console.log('\n--- 3. Products Repository ---');
    const sProd1 = sRepos.products.findById(1);
    const pProd1 = await pRepos.products.findById(1);
    assertSemanticMatch('Products', 'findById(1)', sProd1, pProd1);

    const sProdImages = sRepos.products.findImages(1);
    const pProdImages = await pRepos.products.findImages(1);
    assertSemanticMatch('Products', 'findImages(1)', sProdImages, pProdImages);

    const sProdSpecs = sRepos.products.findSpecs(1);
    const pProdSpecs = await pRepos.products.findSpecs(1);
    assertSemanticMatch('Products', 'findSpecs(1)', sProdSpecs, pProdSpecs);

    const sSearchable = sRepos.products.findSearchable();
    const pSearchable = await pRepos.products.findSearchable();
    assertSemanticMatch('Products', 'findSearchable() count', sSearchable.length, pSearchable.length);

    // 4. Customers Repository
    console.log('\n--- 4. Customers Repository ---');
    const sCustomers = sRepos.customers.findAll();
    const pCustomers = await pRepos.customers.findAll();
    assertSemanticMatch('Customers', 'findAll() count', sCustomers.length, pCustomers.length);

    if (sCustomers.length > 0) {
      const custId = sCustomers[0].id;
      const sCust = sRepos.customers.findById(custId);
      const pCust = await pRepos.customers.findById(custId);
      assertSemanticMatch('Customers', `findById(${custId})`, sCust, pCust);
    }

    // 5. Coupons Repository
    console.log('\n--- 5. Coupons Repository ---');
    const sCoupons = sRepos.coupons.findAll({});
    const pCoupons = await pRepos.coupons.findAll({});
    assertSemanticMatch('Coupons', 'findAll()', sCoupons, pCoupons);

    const sCouponStats = sRepos.coupons.getStats();
    const pCouponStats = await pRepos.coupons.getStats();
    assertSemanticMatch('Coupons', 'getStats()', sCouponStats, pCouponStats);

    // 6. Delivery Repository
    console.log('\n--- 6. Delivery Repository ---');
    const sProvinces = sRepos.delivery.findProvinces();
    const pProvinces = await pRepos.delivery.findProvinces();
    assertSemanticMatch('Delivery', 'findProvinces()', sProvinces, pProvinces);

    const sPolicies = sRepos.delivery.findPolicies();
    const pPolicies = await pRepos.delivery.findPolicies();
    assertSemanticMatch('Delivery', 'findPolicies()', sPolicies, pPolicies);

    // 7. Orders Repository
    console.log('\n--- 7. Orders Repository ---');
    const sOrders = sRepos.orders.findAll({}, 10, 0);
    const pOrders = await pRepos.orders.findAll({}, 10, 0);
    assertSemanticMatch('Orders', 'findAll({}, 10, 0) length', sOrders.length, pOrders.length);

    const sRevenue = sRepos.orders.getRevenueSummary();
    const pRevenue = await pRepos.orders.getRevenueSummary();
    assertSemanticMatch('Orders', 'getRevenueSummary()', sRevenue, pRevenue);

    // 8. CMS Repository
    console.log('\n--- 8. CMS Repository ---');
    const sCmsPages = sRepos.cms.getPages();
    const pCmsPages = await pRepos.cms.getPages();
    assertSemanticMatch('CMS', 'getPages() count', sCmsPages.length, pCmsPages.length);

    // 9. Banners & Offers Repositories
    console.log('\n--- 9. Banners & Offers Repositories ---');
    const sBanners = sRepos.banners.findAll();
    const pBanners = await pRepos.banners.findAll();
    assertSemanticMatch('Banners', 'findAll() totalItems', sBanners.totalItems, pBanners.totalItems);

    const sOffers_all = sRepos.offers.findAll();
    const pOffers_all = await pRepos.offers.findAll();
    assertSemanticMatch('Offers', 'findAll() totalItems', sOffers_all.totalItems, pOffers_all.totalItems);

    // 10. AI Repositories
    console.log('\n--- 10. AI Repositories ---');
    const sAiProv = sRepos.ai.provider.getProviderSettings();
    const pAiProv = await pRepos.ai.provider.getProviderSettings();
    assertSemanticMatch('AI', 'provider.getProviderSettings()', sAiProv, pAiProv);

    const sNajmSet = sRepos.ai.najmSettings.getSettings();
    const pNajmSet = await pRepos.ai.najmSettings.getSettings();
    assertSemanticMatch('AI', 'najmSettings.getSettings()', sNajmSet, pNajmSet);

    // 11. Wishlists & Carts
    console.log('\n--- 11. Wishlists & Carts Repositories ---');
    const sWl = sRepos.wishlists.findByUserId(30);
    const pWl = await pRepos.wishlists.findByUserId(30);
    assertSemanticMatch('Wishlists', 'findByUserId(30)', sWl, pWl);

    const sCart = sRepos.carts.findCartByGuestId('guest_seed_test_1');
    const pCart = await pRepos.carts.findCartByGuestId('guest_seed_test_1');
    assertSemanticMatch('Carts', 'findCartByGuestId()', sCart, pCart);

    // 12. Remaining Repositories (Branches, Notifications, Customer Requests, Admin)
    console.log('\n--- 12. Remaining Repositories ---');
    const sBranches = sRepos.branches.findAll();
    const pBranches = await pRepos.branches.findAll();
    assertSemanticMatch('Branches', 'findAll()', sBranches, pBranches);

    const sNotifications = sRepos.notifications.findAll({}, 10, 0);
    const pNotifications = await pRepos.notifications.findAll({}, 10, 0);
    assertSemanticMatch('Notifications', 'findAll() length', sNotifications.length, pNotifications.length);

    const sRequestsStats = sRepos.customerRequests.getStats();
    const pRequestsStats = await pRepos.customerRequests.getStats();
    assertSemanticMatch('CustomerRequests', 'getStats()', sRequestsStats, pRequestsStats);

    const sAdmin = sRepos.auth.findAdminById(1);
    const pAdmin = await pRepos.auth.findAdminById(1);
    assertSemanticMatch('Auth', 'findAdminById(1)', sAdmin, pAdmin);

    const sAdminList = sRepos.auth.findAllAdminUsers();
    const pAdminList = await pRepos.auth.findAllAdminUsers();
    assertSemanticMatch('Auth', 'findAllAdminUsers() count', sAdminList.length, pAdminList.length);

    console.log('\n======================================================');
    if (failed === 0) {
      console.log(`   \x1b[32mALL ${passed} REPOSITORY COMPATIBILITY TESTS PASSED\x1b[0m`);
    } else {
      console.log(`   \x1b[31m${failed} COMPATIBILITY TESTS FAILED out of ${passed + failed}\x1b[0m`);
    }
    console.log('======================================================\n');

    return failed === 0;
  } finally {
    await closePgPool();
  }
}

if (require.main === module) {
  runCompatibilityHarness()
    .then(ok => process.exit(ok ? 0 : 1))
    .catch(err => {
      console.error('Harness Error:', err);
      process.exit(1);
    });
}

module.exports = { runCompatibilityHarness };
