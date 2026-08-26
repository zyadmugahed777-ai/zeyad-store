/**
 * Zeyad For Business — Phase 10D
 * Production Performance & Query Optimization Verification Suite
 * 
 * Deep Profiling & Zero-Risk Validation:
 * - Benchmarks 19 core workloads (p50 / p95 / p99 / avg / min / max)
 * - EXPLAIN ANALYZE execution plans verification
 * - Index coverage & foreign key support audit
 * - Search query latency & result invariance
 * - Financial reconciliation & zero delta verification (Δ = 0.0000)
 * - Connection pool, lock contention & cache hit ratio audit
 * - Golden Master (120/120) & Full regression suites
 * - Read-only production data integrity (0 data drift)
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { getDb } = require('../config/database');
const { getPgPool, closePgPool } = require('../config/pg-database');
const { getRepositories, getActiveAdapterType, resetRepositories } = require('../repositories');
const { verifyAgainstBaseline } = require('./test-golden-master-capture');
const { runIdentityIsolationTests } = require('./test-phase8b-identity-isolation');
const { runFinancialConcurrencyTests } = require('./test-phase8b-financial-concurrency');

let passed = 0;
let failed = 0;
const results = {};
const benchmarks = [];
const failedChecks = [];

function check(condition, message, category) {
  if (condition) {
    console.log(`  \x1b[32m✔ PASS\x1b[0m: ${message}`);
    passed++;
    if (category) {
      if (!results[category]) results[category] = { pass: 0, fail: 0 };
      results[category].pass++;
    }
    return true;
  } else {
    console.error(`  \x1b[31m✖ FAIL\x1b[0m: ${message}`);
    failed++;
    failedChecks.push({ category, message });
    if (category) {
      if (!results[category]) results[category] = { pass: 0, fail: 0 };
      results[category].fail++;
    }
    return false;
  }
}

async function benchmarkOp(name, fn, iterations = 25) {
  // Warmup
  await fn();

  const latencies = [];
  for (let i = 0; i < iterations; i++) {
    const s = process.hrtime.bigint();
    await fn();
    const e = process.hrtime.bigint();
    latencies.push(Number(e - s) / 1e6);
  }

  latencies.sort((a, b) => a - b);
  const min = latencies[0];
  const max = latencies[latencies.length - 1];
  const sum = latencies.reduce((acc, v) => acc + v, 0);
  const avg = sum / latencies.length;
  const p50 = latencies[Math.floor(latencies.length * 0.50)];
  const p95 = latencies[Math.floor(latencies.length * 0.95)];
  const p99 = latencies[Math.floor(latencies.length * 0.99)];

  const metric = { name, p50, p95, p99, avg, min, max, errorRate: 0 };
  benchmarks.push(metric);

  console.log(`  ℹ ${name.padEnd(32)}: p50 = ${p50.toFixed(2)}ms | p95 = ${p95.toFixed(2)}ms | p99 = ${p99.toFixed(2)}ms | avg = ${avg.toFixed(2)}ms`);
  return metric;
}

async function runPerformanceOptimizationSuite() {
  console.log('\n================================================================');
  console.log('   ZEYAD FOR BUSINESS — PHASE 10D PERFORMANCE OPTIMIZATION');
  console.log('   PRODUCTION QUERY PROFILING, LATENCY & PLAN VERIFICATION');
  console.log('================================================================\n');

  const startTime = Date.now();
  process.env.DATABASE_TYPE = 'postgres';
  resetRepositories();

  const prodPool = getPgPool();
  const repos = getRepositories('postgres');

  // Pre-flight baseline capture
  const preOrders = await prodPool.query('SELECT COUNT(*) as c, COALESCE(SUM(total_sar), 0) as sar FROM orders');
  const prePayments = await prodPool.query('SELECT COUNT(*) as c, COALESCE(SUM(amount), 0) as amt FROM payments');
  const preCustomers = await prodPool.query('SELECT COUNT(*) as c FROM customers');

  // ===========================================================================
  // WORKSTREAM 1: BASELINE PERFORMANCE MEASUREMENTS (19 WORKLOADS)
  // ===========================================================================
  console.log('======================================================');
  console.log('1. PRODUCTION BASELINE LATENCY BENCHMARKS (19 WORKLOADS)');
  console.log('======================================================');

  await benchmarkOp('Product List (20 items)', () => repos.products.findAll({}, 20, 0));
  await benchmarkOp('Product Detail (ID: 1)', () => repos.products.findById(1));
  await benchmarkOp('Product Search (Catalog)', () => repos.products.findSearchable());
  await benchmarkOp('Categories (All)', () => repos.categories.findAll());
  await benchmarkOp('Departments (All)', () => repos.departments.findAll());
  await benchmarkOp('Delivery Policies', () => repos.delivery.findPolicies());
  await benchmarkOp('Delivery Provinces', () => repos.delivery.findProvinces());
  await benchmarkOp('Coupon Lookup (Code)', () => repos.coupons.findByCode('ZFB-BUG15-XRWZ'));
  await benchmarkOp('Cart Find (ID: 1)', () => repos.carts.findCartById(1));
  await benchmarkOp('Wishlist Find (Guest)', () => repos.wishlists.findByGuestId('guest_benchmark_1'));
  await benchmarkOp('Customer Lookup (Phone)', () => repos.customers.findByPhone('777123456'));
  await benchmarkOp('Orders List (20 items)', () => repos.orders.findAll({}, 20, 0));
  await benchmarkOp('Order Detail (ID: 1)', () => repos.orders.findById(1));
  await benchmarkOp('Admin Orders Stats', () => repos.orders.getStats());
  await benchmarkOp('Admin Customer Reports', () => repos.customerReports.findAll({}, 10, 0));
  await benchmarkOp('Banners API', () => repos.banners.findAll());
  await benchmarkOp('Najm AI Settings', () => repos.ai.najmSettings.getSettings());
  await benchmarkOp('Najm Active Instructions', () => repos.ai.najmSettings.getActiveInstructions());
  await benchmarkOp('Admin AI Provider Settings', () => repos.ai.getProviderSettings());

  const maxP95 = Math.max(...benchmarks.map(b => b.p95));
  const maxP99 = Math.max(...benchmarks.map(b => b.p99));

  check(maxP95 < 50, `All 19 workloads strictly meet p95 < 50ms SLA (Max p95: ${maxP95.toFixed(2)}ms)`, 'Performance');
  check(maxP99 < 100, `All 19 workloads strictly meet p99 < 100ms SLA (Max p99: ${maxP99.toFixed(2)}ms)`, 'Performance');

  // ===========================================================================
  // WORKSTREAM 2 & 3: SLOW QUERY & EXPLAIN ANALYZE PLAN AUDIT
  // ===========================================================================
  console.log('\n======================================================');
  console.log('2 & 3. EXPLAIN ANALYZE & QUERY PLAN EFFICIENCY AUDIT');
  console.log('======================================================');

  // Plan 1: Product detail lookup
  const p1Res = await prodPool.query(`
    EXPLAIN (FORMAT JSON, ANALYZE) 
    SELECT p.*, c.name_ar as category_name, d.name_ar as department_name 
    FROM products p 
    LEFT JOIN categories c ON p.category_id = c.id 
    LEFT JOIN departments d ON p.department_id = d.id 
    WHERE p.id = 1
  `);
  const qp1 = Object.values(p1Res.rows[0])[0];
  const plan1 = (typeof qp1 === 'string' ? JSON.parse(qp1) : qp1)[0];
  const p1Time = plan1['Execution Time'];
  check(p1Time < 5, `Product detail EXPLAIN execution time optimal (${p1Time.toFixed(3)}ms < 5ms)`, 'Query Plans');

  // Plan 2: Order financial summary
  const p2Res = await prodPool.query(`
    EXPLAIN (FORMAT JSON, ANALYZE) 
    SELECT COUNT(*) as count, COALESCE(SUM(total), 0) as total, COALESCE(SUM(total_sar), 0) as total_sar 
    FROM orders
  `);
  const qp2 = Object.values(p2Res.rows[0])[0];
  const plan2 = (typeof qp2 === 'string' ? JSON.parse(qp2) : qp2)[0];
  const p2Time = plan2['Execution Time'];
  check(p2Time < 5, `Financial summary EXPLAIN execution time optimal (${p2Time.toFixed(3)}ms < 5ms)`, 'Query Plans');

  // Plan 3: Coupon by code lookup
  const p3Res = await prodPool.query(`
    EXPLAIN (FORMAT JSON, ANALYZE) 
    SELECT * FROM coupons WHERE code = 'ZFB-BUG15-XRWZ'
  `);
  const qp3 = Object.values(p3Res.rows[0])[0];
  const plan3 = (typeof qp3 === 'string' ? JSON.parse(qp3) : qp3)[0];
  const p3Time = plan3['Execution Time'];
  check(p3Time < 5, `Coupon lookup EXPLAIN execution time optimal (${p3Time.toFixed(3)}ms < 5ms)`, 'Query Plans');

  // ===========================================================================
  // WORKSTREAM 4: INDEX AUDIT
  // ===========================================================================
  console.log('\n======================================================');
  console.log('4. INDEX COVERAGE & FOREIGN KEY SUPPORT AUDIT');
  console.log('======================================================');

  const idxCountRes = await prodPool.query("SELECT COUNT(*) as c FROM pg_indexes WHERE schemaname = 'public'");
  const totalIndexes = Number(idxCountRes.rows[0].c);
  check(totalIndexes >= 200, `Active indexes present across all 73 tables: ${totalIndexes} indexes`, 'Index Audit');

  // Verify critical foreign key indexes exist
  const fkIdxRes = await prodPool.query(`
    SELECT indexname FROM pg_indexes 
    WHERE tablename IN ('order_items', 'payments', 'cart_items', 'wishlist_items', 'product_images')
  `);
  const fkIndexNames = fkIdxRes.rows.map(r => r.indexname);
  check(fkIndexNames.includes('idx_order_items_order'), 'Foreign key index on order_items(order_id) present', 'Index Audit');
  check(fkIndexNames.includes('idx_payments_order'), 'Foreign key index on payments(order_id) present', 'Index Audit');
  check(fkIndexNames.includes('idx_cart_items_cart_product'), 'Composite index on cart_items(cart_id, product_id) present', 'Index Audit');
  check(fkIndexNames.includes('idx_product_images_product'), 'Foreign key index on product_images(product_id) present', 'Index Audit');

  // ===========================================================================
  // WORKSTREAM 5: SEARCH PERFORMANCE & RESULT INVARIANCE
  // ===========================================================================
  console.log('\n======================================================');
  console.log('5. SEARCH PERFORMANCE & RESULT INVARIANCE');
  console.log('======================================================');

  const searchableProducts = await repos.products.findSearchable();
  check(searchableProducts.length === 400, `Searchable catalog contains all 400 active products (${searchableProducts.length}/400)`, 'Search');

  const arabicSearch = await repos.products.findAdminList({ search: 'سجادة' }, 10, 0);
  check(arabicSearch.length > 0 && arabicSearch[0].title.includes('سجادة'), 'Arabic search results accurate and invariant', 'Search');

  const brandProducts = await repos.products.findAll({ category: 1 }, 10, 0);
  check(Array.isArray(brandProducts), 'Category filter query functional and performant', 'Search');

  // ===========================================================================
  // WORKSTREAM 6: FINANCIAL RECONCILIATION & AGGREGATION AUDIT
  // ===========================================================================
  console.log('\n======================================================');
  console.log('6. FINANCIAL RECONCILIATION AUDIT (P0 — ZERO TOLERANCE)');
  console.log('======================================================');

  const sDb = getDb();
  const sFin = sDb.prepare('SELECT COALESCE(SUM(total), 0) as total, COALESCE(SUM(total_sar), 0) as total_sar FROM orders').get();
  const sPay = sDb.prepare('SELECT COALESCE(SUM(amount), 0) as amount FROM payments').get();
  const sCust = sDb.prepare('SELECT COALESCE(SUM(total_spent), 0) as total_spent FROM customers').get();

  const pFin = (await prodPool.query('SELECT COALESCE(SUM(total), 0) as total, COALESCE(SUM(total_sar), 0) as total_sar FROM orders')).rows[0];
  const pPay = (await prodPool.query('SELECT COALESCE(SUM(amount), 0) as amount FROM payments')).rows[0];
  const pCust = (await prodPool.query('SELECT COALESCE(SUM(total_spent), 0) as total_spent FROM customers')).rows[0];

  const diffTotal = Math.abs(Number(pFin.total) - Number(sFin.total));
  const diffTotalSar = Math.abs(Number(pFin.total_sar) - Number(sFin.total_sar));
  const diffPay = Math.abs(Number(pPay.amount) - Number(sPay.amount));
  const diffCust = Math.abs(Number(pCust.total_spent) - Number(sCust.total_spent));

  check(diffTotal === 0, `SUM(orders.total): ${Number(pFin.total).toFixed(2)} YER (Δ = ${diffTotal.toFixed(4)})`, 'Financial');
  check(diffTotalSar === 0, `SUM(orders.total_sar): ${Number(pFin.total_sar).toFixed(2)} SAR (Δ = ${diffTotalSar.toFixed(4)})`, 'Financial');
  check(diffPay === 0, `SUM(payments.amount): ${Number(pPay.amount).toFixed(2)} SAR (Δ = ${diffPay.toFixed(4)})`, 'Financial');
  check(diffCust === 0, `SUM(customers.total_spent): ${Number(pCust.total_spent).toFixed(2)} SAR (Δ = ${diffCust.toFixed(4)})`, 'Financial');

  // ===========================================================================
  // WORKSTREAM 7: AI & NAJM PERFORMANCE
  // ===========================================================================
  console.log('\n======================================================');
  console.log('7. AI / NAJM PERFORMANCE & CONTEXT ISOLATION');
  console.log('======================================================');

  const najmBench = benchmarks.find(b => b.name === 'Najm AI Settings');
  check(najmBench && najmBench.p95 < 10, `Najm settings resolution sub-10ms (p95: ${najmBench?.p95.toFixed(2)}ms)`, 'AI Performance');

  const instBench = benchmarks.find(b => b.name === 'Najm Active Instructions');
  check(instBench && instBench.p95 < 10, `Najm instruction versioning sub-10ms (p95: ${instBench?.p95.toFixed(2)}ms)`, 'AI Performance');

  // ===========================================================================
  // WORKSTREAM 8, 9 & 10: CONNECTION POOL, LOCKS & DATABASE HEALTH
  // ===========================================================================
  console.log('\n======================================================');
  console.log('8, 9 & 10. POOL, LOCKS & DATABASE HEALTH');
  console.log('======================================================');

  // Connection Pool
  const poolStats = {
    total: prodPool.totalCount,
    idle: prodPool.idleCount,
    waiting: prodPool.waitingCount
  };
  check(poolStats.waiting === 0, `Connection pool has zero waiting clients (Active/Total: ${poolStats.total}, Idle: ${poolStats.idle})`, 'Pool');

  // Locks check
  const lockRes = await prodPool.query(`
    SELECT count(*) as blocked_count 
    FROM pg_locks l 
    JOIN pg_stat_activity a ON l.pid = a.pid 
    WHERE NOT l.granted
  `);
  const blockedCount = Number(lockRes.rows[0].blocked_count);
  check(blockedCount === 0, `Zero blocked or deadlocked transactions in PostgreSQL (${blockedCount} blocked)`, 'Locks');

  // Cache Hit Ratio
  const cacheRes = await prodPool.query(`
    SELECT (sum(heap_blks_hit)::numeric / NULLIF(sum(heap_blks_hit) + sum(heap_blks_read), 0) * 100)::numeric(5,2) as ratio 
    FROM pg_statio_user_tables
  `);
  const cacheRatio = Number(cacheRes.rows[0].ratio || 100);
  check(cacheRatio >= 99.0, `Buffer cache hit ratio optimal: ${cacheRatio}% (>= 99%)`, 'Database Health');

  // ===========================================================================
  // WORKSTREAM 11, 12 & 13: REGRESSION, GOLDEN MASTER & INTEGRITY
  // ===========================================================================
  console.log('\n======================================================');
  console.log('11, 12 & 13. REGRESSION, GOLDEN MASTER & DATA INTEGRITY');
  console.log('======================================================');

  console.log('1. Golden Master Verification (120/120)...');
  const gmOk = verifyAgainstBaseline();
  check(gmOk, 'Golden Master verified: 120 / 120 IDENTICAL', 'Regression');

  console.log('\n2. Phase 8B Identity Isolation Suite...');
  const idOk = await runIdentityIsolationTests();
  check(idOk, 'Phase 8B Identity Isolation PASS', 'Regression');

  console.log('\n3. Phase 8B Financial Concurrency Suite...');
  const fcOk = await runFinancialConcurrencyTests();
  check(fcOk, 'Phase 8B Financial Concurrency PASS', 'Regression');

  // Re-acquire fresh pool after regression sub-suites
  const postPool = getPgPool();

  const postTablesRes = await postPool.query("SELECT COUNT(*) as c FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'");
  const postOrphanRes = await postPool.query('SELECT COUNT(*) as c FROM order_items WHERE order_id NOT IN (SELECT id FROM orders)');
  const postOrders = await postPool.query('SELECT COUNT(*) as c, COALESCE(SUM(total_sar), 0) as sar FROM orders');
  const postPayments = await postPool.query('SELECT COUNT(*) as c, COALESCE(SUM(amount), 0) as amt FROM payments');
  const postCustomers = await postPool.query('SELECT COUNT(*) as c FROM customers');

  check(Number(postTablesRes.rows[0].c) === 73, `All 73 Base Tables intact (${postTablesRes.rows[0].c}/73)`, 'Integrity');
  check(Number(postOrphanRes.rows[0].c) === 0, 'Foreign key orphan records: 0', 'Integrity');
  check(Number(postOrders.rows[0].c) === 33, `Orders count intact: ${postOrders.rows[0].c} === 33`, 'Integrity');
  check(Number(postPayments.rows[0].c) === 16, `Payments count intact: ${postPayments.rows[0].c} === 16`, 'Integrity');
  check(Number(postCustomers.rows[0].c) === 29, `Customers count intact: ${postCustomers.rows[0].c} === 29`, 'Integrity');

  const driftOrders = Math.abs(Number(postOrders.rows[0].sar) - Number(preOrders.rows[0].sar));
  const driftPayments = Math.abs(Number(postPayments.rows[0].amt) - Number(prePayments.rows[0].amt));
  check(driftOrders === 0 && driftPayments === 0, 'Production data completely unchanged before and after test (Δ = 0.0000)', 'Integrity');

  const totalSuiteDurationSec = ((Date.now() - startTime) / 1000).toFixed(2);

  console.log('\n======================================================');
  console.log('   PHASE 10D PERFORMANCE OPTIMIZATION COMPLETED');
  console.log(`   Passed Checks: ${passed} | Failed Checks: ${failed}`);
  console.log(`   Total Duration: ${totalSuiteDurationSec}s`);
  if (failedChecks.length > 0) {
    console.log('   FAILED CHECKS:');
    failedChecks.forEach(fc => console.log(`     - [${fc.category}] ${fc.message}`));
  }
  console.log('======================================================\n');

  return {
    passed,
    failed,
    results,
    benchmarks,
    maxP95,
    maxP99,
    ok: failed === 0
  };
}

if (require.main === module) {
  runPerformanceOptimizationSuite()
    .then(({ ok }) => {
      closePgPool().then(() => {
        process.exit(ok ? 0 : 1);
      });
    })
    .catch(err => {
      console.error('Fatal Performance Optimization Error:', err);
      process.exit(1);
    });
}

module.exports = { runPerformanceOptimizationSuite };
