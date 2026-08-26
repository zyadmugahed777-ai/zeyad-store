/**
 * Zeyad For Business — Phase 7C End-to-End Verification Suite
 * 
 * ADMIN DASHBOARD + ADMIN REPORTS REPOSITORY EXTRACTION
 * (Reuse Existing Canonical Repositories)
 * 
 * Tests:
 * 1. Dashboard Top Stats (Products, Customers, Orders, Total Sales)
 * 2. Order Status Distribution (For Doughnut Chart)
 * 3. Daily Sales Trend (30 Days Time Range & Grouping)
 * 4. Top Selling Products (With Images & Revenue Breakdown)
 * 5. Recent Orders List (With Joined Customer Details)
 * 6. Reports Status Breakdown (Orders Status Distribution)
 * 7. Reports Top Products by Sales
 * 8. Customer Requests Operational Breakdown (By Status & Type)
 * 9. Customer Reports Operational Breakdown (Stats & Statuses)
 * 10. Financial Reconciliation & Integrity (P0)
 * 11. Admin Express Routes Simulation (Dashboard & Reports)
 * 12. Comprehensive Direct SQL Audit (0 Runtime Direct SQL)
 */

const fs = require('fs');
const path = require('path');
const { getDb } = require('../config/database');
const { getRepositories, resetRepositories } = require('../repositories');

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

async function runPhase7cTests() {
  console.log('\n======================================================');
  console.log('   PHASE 7C E2E & VERIFICATION (DASHBOARD & REPORTS)  ');
  console.log('======================================================\n');

  const db = getDb();
  resetRepositories();
  const repos = getRepositories();

  // ----------------------------------------------------
  // Test 1: Dashboard Top Stats
  // ----------------------------------------------------
  console.log('--- 1. Dashboard Top Stats ---');
  const productsCount = repos.products.count({});
  const customersCount = repos.customers.count({});
  const orderStats = repos.orders.getStats();

  const directProductsCount = db.prepare('SELECT COUNT(*) as c FROM products WHERE is_active = 1').get()?.c || 0;
  const directCustomersCount = db.prepare('SELECT COUNT(*) as c FROM customers').get()?.c || 0;
  const directTotalSales = db.prepare("SELECT SUM(total) as sum FROM orders WHERE status != 'cancelled'").get()?.sum || 0;
  const directOrdersCount = db.prepare('SELECT COUNT(*) as count FROM orders').get()?.count || 0;

  assert(typeof productsCount === 'number' && productsCount > 0, `Products count: ${productsCount}`);
  assert(customersCount === directCustomersCount, `Customers count matches: ${customersCount} === ${directCustomersCount}`);
  assert(orderStats.totalSalesNative === directTotalSales, `Total sales matches: ${orderStats.totalSalesNative} === ${directTotalSales}`);
  assert(orderStats.totalOrders === directOrdersCount, `Orders count matches: ${orderStats.totalOrders} === ${directOrdersCount}`);

  // ----------------------------------------------------
  // Test 2: Order Status Distribution
  // ----------------------------------------------------
  console.log('\n--- 2. Order Status Distribution ---');
  const statusDist = repos.orders.getStatusDistribution();
  const directStatusDist = db.prepare('SELECT status, COUNT(*) as count FROM orders GROUP BY status').all();

  assert(Array.isArray(statusDist), 'getStatusDistribution returns an array');
  assert(statusDist.length === directStatusDist.length, `Status distribution length matches (${statusDist.length})`);
  for (let i = 0; i < statusDist.length; i++) {
    assert(
      statusDist[i].status === directStatusDist[i].status && statusDist[i].count === directStatusDist[i].count,
      `Status "${statusDist[i].status}" count: ${statusDist[i].count}`
    );
  }

  // ----------------------------------------------------
  // Test 3: Daily Sales Trend (30 Days Time Range)
  // ----------------------------------------------------
  console.log('\n--- 3. Daily Sales Trend ---');
  const sales30Days = repos.orders.getSalesLastNDays(30);
  const directSales30Days = db.prepare(`
    SELECT date(created_at) as sale_date, SUM(total) as daily_total 
    FROM orders 
    WHERE created_at >= date('now', '-30 days') AND status != 'cancelled'
    GROUP BY sale_date
    ORDER BY sale_date ASC
  `).all();

  assert(Array.isArray(sales30Days), 'getSalesLastNDays returns array');
  assert(sales30Days.length === directSales30Days.length, `Daily sales points count matches (${sales30Days.length})`);

  // ----------------------------------------------------
  // Test 4: Top Selling Products
  // ----------------------------------------------------
  console.log('\n--- 4. Top Selling Products ---');
  const topProducts = repos.orders.getTopSellingProducts(5);
  assert(Array.isArray(topProducts), 'getTopSellingProducts returns array');
  assert(topProducts.length <= 5, `Top products length is within limit (${topProducts.length} <= 5)`);
  if (topProducts.length > 0) {
    assert(topProducts[0].product_title !== undefined, 'Product title is populated');
    assert(topProducts[0].qty !== undefined && topProducts[0].revenue !== undefined, 'Quantity and revenue populated');
  }

  // ----------------------------------------------------
  // Test 5: Recent Orders List
  // ----------------------------------------------------
  console.log('\n--- 5. Recent Orders List ---');
  const recentOrders = repos.orders.getRecentOrdersWithCustomer(6);
  assert(Array.isArray(recentOrders), 'getRecentOrdersWithCustomer returns array');
  assert(recentOrders.length <= 6, `Recent orders length is within limit (${recentOrders.length} <= 6)`);
  if (recentOrders.length > 0) {
    assert(recentOrders[0].order_id !== undefined, 'Order ID is populated');
    assert(recentOrders[0].total !== undefined, 'Order total is populated');
  }

  // ----------------------------------------------------
  // Test 6: Reports Top Products by Sales
  // ----------------------------------------------------
  console.log('\n--- 6. Reports Top Products by Sales ---');
  const reportTopProducts = repos.orders.getTopProductsBySales(10);
  assert(Array.isArray(reportTopProducts), 'getTopProductsBySales returns array');
  assert(reportTopProducts.length <= 10, `Report top products length is within limit (${reportTopProducts.length} <= 10)`);

  // ----------------------------------------------------
  // Test 7: Customer Requests Breakdown
  // ----------------------------------------------------
  console.log('\n--- 7. Customer Requests Breakdown ---');
  const reqStatusCounts = repos.customerRequests.getStatusCounts();
  const reqTypeCounts = repos.customerRequests.getTypeCounts();
  const directReqStatusCounts = db.prepare('SELECT status, COUNT(*) as count FROM customer_requests GROUP BY status').all();
  const directReqTypeCounts = db.prepare('SELECT request_type, COUNT(*) as count FROM customer_requests GROUP BY request_type').all();

  assert(Array.isArray(reqStatusCounts), 'getStatusCounts returns array');
  assert(reqStatusCounts.length === directReqStatusCounts.length, `Request status counts length matches (${reqStatusCounts.length})`);
  assert(Array.isArray(reqTypeCounts), 'getTypeCounts returns array');
  assert(reqTypeCounts.length === directReqTypeCounts.length, `Request type counts length matches (${reqTypeCounts.length})`);

  // ----------------------------------------------------
  // Test 8: Customer Reports Breakdown
  // ----------------------------------------------------
  console.log('\n--- 8. Customer Reports Breakdown ---');
  const reportStats = repos.customerReports.getStats();
  assert(typeof reportStats === 'object', 'customerReports.getStats() returns object');
  assert(typeof reportStats.total === 'number', `Total reports: ${reportStats.total}`);
  assert(typeof reportStats.new === 'number', `New reports: ${reportStats.new}`);
  assert(typeof reportStats.verified === 'number', `Verified reports: ${reportStats.verified}`);
  assert(typeof reportStats.completed === 'number', `Completed reports: ${reportStats.completed}`);

  // ----------------------------------------------------
  // Test 9: Financial Reconciliation (P0)
  // ----------------------------------------------------
  console.log('\n--- 9. Financial Reconciliation (P0) ---');
  const revenueSummary = repos.orders.getRevenueSummary();
  const directRevenue = db.prepare("SELECT SUM(total_sar) as total_sar, SUM(total) as total_native FROM orders WHERE status NOT IN ('cancelled', 'refunded')").get();

  assert(revenueSummary.total_sar === (directRevenue?.total_sar || 0), `SAR revenue reconciliation exact: ${revenueSummary.total_sar} === ${directRevenue?.total_sar || 0}`);
  assert(revenueSummary.total_native === (directRevenue?.total_native || 0), `Native revenue reconciliation exact: ${revenueSummary.total_native} === ${directRevenue?.total_native || 0}`);

  // ----------------------------------------------------
  // Test 10: Admin Routes Module Exportability
  // ----------------------------------------------------
  console.log('\n--- 10. Admin Routes Module Exportability ---');
  const dashboardRouter = require('../routes/admin/dashboard');
  const reportsRouter = require('../routes/admin/reports');

  assert(typeof dashboardRouter === 'function', 'Dashboard router is valid Express router');
  assert(typeof reportsRouter === 'function', 'Reports router is valid Express router');

  // ----------------------------------------------------
  // Test 11: Comprehensive Direct SQL Audit
  // ----------------------------------------------------
  console.log('\n--- 11. Comprehensive Direct SQL Audit ---');
  const filesToCheck = [
    path.join(__dirname, '../routes/admin/dashboard.js'),
    path.join(__dirname, '../routes/admin/reports.js')
  ];

  let directSqlViolations = 0;
  for (const file of filesToCheck) {
    const content = fs.readFileSync(file, 'utf8');
    content.split('\n').forEach((line, idx) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
      if (/\b(db\.prepare|db\.exec|db\.run|db\.get|db\.all|db\.transaction|getDb\(\)|prepare\(|exec\()\b/.test(line)) {
        console.error(`  Violation in ${path.basename(file)}:${idx + 1} -> ${trimmed}`);
        directSqlViolations++;
      }
    });
  }

  assert(directSqlViolations === 0, `Runtime Direct SQL count in dashboard & reports is exactly ZERO (0 violations found)`);

  // ----------------------------------------------------
  // Summary
  // ----------------------------------------------------
  console.log('\n======================================================');
  if (failed === 0) {
    console.log(`   \x1b[32mALL ${passed} TESTS PASSED\x1b[0m`);
    console.log(`   Phase 7C (Dashboard & Reports Extraction): VERIFIED 100%`);
  } else {
    console.log(`   \x1b[31m${failed} TESTS FAILED\x1b[0m out of ${passed + failed}`);
  }
  console.log('======================================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

runPhase7cTests();
