/**
 * Zeyad For Business — PostgreSQL Repository Factory (Phase 8A)
 * 
 * Central factory for all PostgreSQL repository instances.
 */

const { getPgPool } = require('../../config/pg-database');
const { PostgresTransactionManager } = require('./postgres-transaction-manager');

// PostgreSQL Repository Adapters
const PostgresSettingsRepo = require('./settings-repo');
const PostgresCategoryRepo = require('./category-repo');
const PostgresDepartmentRepo = require('./department-repo');
const PostgresProductRepo = require('./product-repo');
const PostgresCustomerRepo = require('./customer-repo');
const PostgresOrderRepo = require('./order-repo');
const PostgresCartRepo = require('./cart-repo');
const PostgresCouponRepo = require('./coupon-repo');
const PostgresNotificationRepo = require('./notification-repo');
const PostgresCustomerRequestRepo = require('./customer-request-repo');
const PostgresCustomerReportRepo = require('./customer-report-repo');
const PostgresCmsRepo = require('./cms-repo');
const PostgresDeliveryRepo = require('./delivery-repo');
const PostgresAddressRepo = require('./address-repo');
const PostgresMediaRepo = require('./media-repo');
const PostgresAuthRepo = require('./auth-repo');
const PostgresAdminRepo = require('./admin-repo');
const PostgresAiRepo = require('./ai-repo');
const PostgresBranchRepo = require('./branch-repo');
const PostgresNewsletterRepo = require('./newsletter-repo');
const PostgresBannerRepo = require('./banner-repo');
const PostgresOfferRepo = require('./offer-repo');
const PostgresWishlistRepo = require('./wishlist-repo');
const PostgresSessionRepo = require('./session-repo');

let pgInstance = null;

function getPgRepositories() {
  const pool = getPgPool();
  if (pgInstance && !pool.ended) {
    return pgInstance;
  }

  const tx = new PostgresTransactionManager(pool);

    pgInstance = {
      settings: new PostgresSettingsRepo(pool),
      branches: new PostgresBranchRepo(pool),
      newsletter: new PostgresNewsletterRepo(pool),
      categories: new PostgresCategoryRepo(pool),
      departments: new PostgresDepartmentRepo(pool),
      products: new PostgresProductRepo(pool),
      customers: new PostgresCustomerRepo(pool),
      orders: new PostgresOrderRepo(pool),
      carts: new PostgresCartRepo(pool),
      coupons: new PostgresCouponRepo(pool),
      notifications: new PostgresNotificationRepo(pool),
      customerRequests: new PostgresCustomerRequestRepo(pool),
      customerReports: new PostgresCustomerReportRepo(pool),
      cms: new PostgresCmsRepo(pool),
      delivery: new PostgresDeliveryRepo(pool),
      addresses: new PostgresAddressRepo(pool),
      media: new PostgresMediaRepo(pool),
      auth: new PostgresAuthRepo(pool),
      admin: new PostgresAdminRepo(pool),
      ai: new PostgresAiRepo(pool),
      banners: new PostgresBannerRepo(pool),
      offers: new PostgresOfferRepo(pool),
      wishlists: new PostgresWishlistRepo(pool),
      sessions: new PostgresSessionRepo(pool),
      tx,
      transactionManager: tx
    };

    // Convenient non-enumerable aliases
    const aliases = {
      cart: pgInstance.carts,
      wishlist: pgInstance.wishlists,
      session: pgInstance.sessions,
      banner: pgInstance.banners,
      offer: pgInstance.offers,
      coupon: pgInstance.coupons,
      order: pgInstance.orders,
      product: pgInstance.products,
      customer: pgInstance.customers,
      category: pgInstance.categories,
      department: pgInstance.departments,
      setting: pgInstance.settings,
      branch: pgInstance.branches
    };

    for (const [alias, repo] of Object.entries(aliases)) {
      Object.defineProperty(pgInstance, alias, {
        value: repo,
        writable: true,
        configurable: true,
        enumerable: false
      });
    }

    return pgInstance;
  }

  function resetPgRepositories() {
  pgInstance = null;
}

module.exports = { getPgRepositories, resetPgRepositories };
