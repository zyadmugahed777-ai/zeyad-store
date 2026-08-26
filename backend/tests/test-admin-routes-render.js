/**
 * Zeyad For Business - Admin Views & Routes Smoke Test
 * Verifies that all Admin EJS templates compile and render cleanly without ReferenceErrors.
 */

const assert = require('assert');
const path = require('path');
const ejs = require('ejs');
const { getDb, initDatabase } = require('../config/database');
const { formatPrice, formatDate, formatDateTime, parsePagination, paginationInfo, statusLabel, statusColor, paymentLabel } = require('../utils/helpers');

let passedTests = 0;
let totalTests = 0;

function runTest(name, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  ✓ PASS: ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    Error: ${err.message}`);
    if (err.stack) console.error(err.stack);
  }
}

async function startSuite() {
  console.log('\n====================================================');
  console.log('   TESTING ADMIN VIEWS COMPILATION & RENDERING      ');
  console.log('====================================================\n');

  initDatabase();
  const db = getDb();

  const mockLocals = {
    title: 'لوحة التحكم',
    active: 'coupons',
    activeMenu: 'coupons',
    user: { id: 1, full_name: 'Admin', username: 'admin' },
    admin: { id: 1, full_name: 'Admin', username: 'admin' },
    currentCurrency: 'SAR',
    exchangeRate: 140,
    csrfToken: 'test-csrf-token',
    helpers: {
      formatPrice: (amount, cur = 'SAR') => formatPrice(amount, cur, 140),
      formatDate,
      formatDateTime,
      parsePagination,
      paginationInfo,
      statusLabel,
      statusColor,
      paymentLabel
    }
  };

  const viewsDir = path.join(__dirname, '../views');

  // Test 1: Sidebar partial
  runTest('1. sidebar.ejs compiles without activeMenu error when activeMenu is undefined', () => {
    const sidebarPath = path.join(viewsDir, 'partials/sidebar.ejs');
    const html = ejs.renderFile(sidebarPath, { active: 'coupons' }, { root: viewsDir }, (err, str) => {
      if (err) throw err;
      assert(str.includes('الكوبونات والخصومات'), 'Sidebar rendered coupons');
    });
  });

  // Test 2: Coupons List view
  runTest('2. admin/coupons/list.ejs renders cleanly', (done) => {
    const listPath = path.join(viewsDir, 'admin/coupons/list.ejs');
    const coupons = db.prepare('SELECT * FROM coupons ORDER BY id DESC LIMIT 5').all();
    ejs.renderFile(listPath, {
      ...mockLocals,
      active: 'coupons',
      coupons,
      stats: { total: 1, active: 1, expired: 0, redeemed: 0 },
      search: '',
      type: '',
      page: 1,
      totalPages: 1,
      totalItems: coupons.length
    }, { root: viewsDir }, (err, str) => {
      if (err) throw err;
      assert(str.includes('إدارة الكوبونات والخصومات') || str.includes('الكوبونات'), 'Rendered coupons page');
    });
  });

  // Test 3: Delivery Index view
  runTest('3. admin/delivery/index.ejs renders cleanly', (done) => {
    const delivPath = path.join(viewsDir, 'admin/delivery/index.ejs');
    const policies = db.prepare('SELECT * FROM delivery_policies').all();
    const provinces = db.prepare('SELECT * FROM delivery_provinces').all();
    ejs.renderFile(delivPath, {
      ...mockLocals,
      active: 'delivery',
      policies,
      provinces,
      stats: { totalPolicies: policies.length, activePolicies: policies.length, totalProvinces: provinces.length, activeProvinces: provinces.length }
    }, { root: viewsDir }, (err, str) => {
      if (err) throw err;
      assert(str.includes('سياسات وأسعار التوصيل'), 'Rendered delivery index');
    });
  });

  // Test 4: Orders List view
  runTest('4. admin/orders/list.ejs renders cleanly with dual currencies', (done) => {
    const ordersPath = path.join(viewsDir, 'admin/orders/list.ejs');
    const orders = db.prepare('SELECT o.*, c.first_name, c.phone FROM orders o LEFT JOIN customers c ON o.customer_id = c.id LIMIT 5').all();
    ejs.renderFile(ordersPath, {
      ...mockLocals,
      active: 'orders',
      orders,
      search: '',
      status: '',
      page: 1,
      totalPages: 1,
      totalItems: orders.length
    }, { root: viewsDir }, (err, str) => {
      if (err) throw err;
      assert(str.includes('الطلبات'), 'Rendered orders list');
    });
  });

  console.log('\n====================================================');
  console.log(`   ADMIN VIEWS SUMMARY: ${passedTests} PASSED, ${totalTests - passedTests} FAILED`);
  console.log('====================================================\n');

  if (totalTests - passedTests > 0) {
    process.exit(1);
  }
}

startSuite();
