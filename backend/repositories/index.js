/**
 * Zeyad For Business — Repository Factory (Phase 8C Adapter Switch Architecture)
 * 
 * Central access point for all repository instances.
 * Defaults strictly to SQLite in production.
 * Supports controlled runtime adapter switching for PostgreSQL shadow validation testing.
 * 
 * ARCHITECTURE RULES:
 * - SQLite remains CANONICAL PRODUCTION SOURCE by default.
 * - Adapter switching occurs strictly below the Services layer.
 * - Zero database branching or SQL in Services/Routes.
 * - Zero impact on production when DATABASE_TYPE is unset or 'sqlite'.
 */

const { getDb } = require('../config/database');
const { SqliteTransactionManager } = require('./transaction-manager');

// SQLite Repository Adapters
const SqliteSettingsRepo = require('./sqlite/settings-repo');
const SqliteCategoryRepo = require('./sqlite/category-repo');
const SqliteDepartmentRepo = require('./sqlite/department-repo');
const SqliteProductRepo = require('./sqlite/product-repo');
const SqliteCustomerRepo = require('./sqlite/customer-repo');
const SqliteOrderRepo = require('./sqlite/order-repo');
const SqliteCartRepo = require('./sqlite/cart-repo');
const SqliteCouponRepo = require('./sqlite/coupon-repo');
const SqliteNotificationRepo = require('./sqlite/notification-repo');
const SqliteCustomerRequestRepo = require('./sqlite/customer-request-repo');
const SqliteCustomerReportRepo = require('./sqlite/customer-report-repo');
const SqliteCmsRepo = require('./sqlite/cms-repo');
const SqliteDeliveryRepo = require('./sqlite/delivery-repo');
const SqliteAddressRepo = require('./sqlite/address-repo');
const SqliteMediaRepo = require('./sqlite/media-repo');
const SqliteAuthRepo = require('./sqlite/auth-repo');
const SqliteAdminRepo = require('./sqlite/admin-repo');
const SqliteAiRepo = require('./sqlite/ai-repo');
const SqliteBranchRepo = require('./sqlite/branch-repo');
const SqliteNewsletterRepo = require('./sqlite/newsletter-repo');
const SqliteBannerRepo = require('./sqlite/banner-repo');
const SqliteOfferRepo = require('./sqlite/offer-repo');
const SqliteWishlistRepo = require('./sqlite/wishlist-repo');
const SqliteSessionRepo = require('./sqlite/session-repo');

let instance = null;
let currentAdapterType = null;

function attachAliases(target) {
  const aliases = {
    cart: target.carts,
    wishlist: target.wishlists,
    session: target.sessions,
    banner: target.banners,
    offer: target.offers,
    coupon: target.coupons,
    order: target.orders,
    product: target.products,
    customer: target.customers,
    category: target.categories,
    department: target.departments,
    setting: target.settings,
    branch: target.branches
  };

  for (const [alias, repo] of Object.entries(aliases)) {
    Object.defineProperty(target, alias, {
      value: repo,
      writable: true,
      configurable: true,
      enumerable: false
    });
  }
}

function createSqliteRepositories() {
  const db = getDb();
  const tx = new SqliteTransactionManager(db);

  const repos = {
    settings: new SqliteSettingsRepo(db),
    branches: new SqliteBranchRepo(db),
    newsletter: new SqliteNewsletterRepo(db),
    categories: new SqliteCategoryRepo(db),
    departments: new SqliteDepartmentRepo(db),
    products: new SqliteProductRepo(db),
    customers: new SqliteCustomerRepo(db),
    orders: new SqliteOrderRepo(db),
    carts: new SqliteCartRepo(db),
    coupons: new SqliteCouponRepo(db),
    notifications: new SqliteNotificationRepo(db),
    customerRequests: new SqliteCustomerRequestRepo(db),
    customerReports: new SqliteCustomerReportRepo(db),
    cms: new SqliteCmsRepo(db),
    delivery: new SqliteDeliveryRepo(db),
    addresses: new SqliteAddressRepo(db),
    media: new SqliteMediaRepo(db),
    auth: new SqliteAuthRepo(db),
    admin: new SqliteAdminRepo(db),
    ai: new SqliteAiRepo(db),
    banners: new SqliteBannerRepo(db),
    offers: new SqliteOfferRepo(db),
    wishlists: new SqliteWishlistRepo(db),
    sessions: new SqliteSessionRepo(db),
    tx,
    transactionManager: tx
  };

  attachAliases(repos);
  return repos;
}

/**
 * Get all repository instances (singleton).
 * Defaults to SQLite in production.
 * Supports controlled switching to 'postgres' for shadow testing.
 *
 * @param {string} [adapterType] Optional override ('sqlite' | 'postgres')
 * @param {import('pg').PoolClient} [transactionClient] When on the postgres
 *   adapter, pass the client handed to a PostgresTransactionManager.run()
 *   callback to get a fresh, uncached repo bundle bound to that client
 *   instead of the pool-bound singleton -- so writes made through the
 *   returned repos actually participate in that open transaction. Ignored
 *   on the sqlite adapter (legacy/frozen, not in active use).
 */
function getRepositories(adapterType, transactionClient) {
  const requestedType = adapterType || currentAdapterType || process.env.DATABASE_TYPE || 'sqlite';

  // A missing/misspelled DATABASE_TYPE env var used to silently fall back to
  // the frozen legacy SQLite database with zero warning -- the app would
  // boot and appear to work while actually serving stale, pre-migration
  // data. Not hard-failing here since some tests/tooling intentionally rely
  // on the sqlite default with no DATABASE_TYPE set, but this must never be
  // silent again.
  if (!adapterType && !currentAdapterType && !process.env.DATABASE_TYPE) {
    console.error('[repositories] DATABASE_TYPE is not set -- falling back to legacy SQLite. If PostgreSQL was intended, check that .env is present and DATABASE_TYPE=postgres is spelled correctly.');
  }

  if (requestedType === 'postgres' || requestedType === 'postgresql') {
    const { getPgRepositories } = require('./postgres');
    const { getPgPool } = require('../config/pg-database');

    if (transactionClient) {
      return getPgRepositories(transactionClient);
    }

    const pool = getPgPool();
    if (instance && currentAdapterType === requestedType && !pool.ended) {
      return instance;
    }
    currentAdapterType = requestedType;
    instance = getPgRepositories();
    return instance;
  } else {
    if (instance && currentAdapterType === requestedType) {
      return instance;
    }
    currentAdapterType = requestedType;
    instance = createSqliteRepositories();
    return instance;
  }
}

/**
 * Explicitly set the active repository adapter type (for testing only).
 * @param {'sqlite' | 'postgres'} type
 */
function setRepositoryAdapter(type) {
  const target = type || 'sqlite';
  instance = null;
  currentAdapterType = target;
  return getRepositories(target);
}

/**
 * Reset repository instances (for testing only).
 */
function resetRepositories() {
  instance = null;
  currentAdapterType = null;
  try {
    const { resetPgRepositories } = require('./postgres');
    resetPgRepositories();
  } catch (_) {}
}

/**
 * Get currently active adapter name ('sqlite' | 'postgres')
 */
function getActiveAdapterType() {
  return currentAdapterType || process.env.DATABASE_TYPE || 'sqlite';
}

module.exports = {
  getRepositories,
  resetRepositories,
  setRepositoryAdapter,
  getActiveAdapterType
};
