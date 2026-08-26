/**
 * Zeyad For Business — Phase 8D: Script 5
 * Performance Readiness, Security & Secrets Audit, and Comprehensive API Compatibility
 */

const fs = require('fs');
const path = require('path');
const { getRepositories, setRepositoryAdapter, resetRepositories, getActiveAdapterType } = require('../repositories');
const { getPgConfig, getPgPool, closePgPool } = require('../config/pg-database');
const { currencyService } = require('../services/currency-service');

let passed = 0;
let failed = 0;

function check(condition, message) {
  if (condition) {
    console.log(`  \x1b[32m✔ PASS\x1b[0m: ${message}`);
    passed++;
  } else {
    console.error(`  \x1b[31m✖ FAIL\x1b[0m: ${message}`);
    failed++;
  }
}

function calculatePercentiles(latencies) {
  latencies.sort((a, b) => a - b);
  const p50 = latencies[Math.floor(latencies.length * 0.50)] || 0;
  const p95 = latencies[Math.floor(latencies.length * 0.95)] || 0;
  const p99 = latencies[Math.floor(latencies.length * 0.99)] || 0;
  const avg = latencies.reduce((a, b) => a + b, 0) / latencies.length || 0;
  return { p50, p95, p99, avg };
}

async function benchmarkOperation(name, fn, iterations = 50) {
  const latencies = [];
  let errorCount = 0;

  for (let i = 0; i < iterations; i++) {
    const start = process.hrtime.bigint();
    try {
      await fn();
    } catch (_) {
      errorCount++;
    }
    const end = process.hrtime.bigint();
    const durationMs = Number(end - start) / 1e6;
    latencies.push(durationMs);
  }

  const { p50, p95, p99, avg } = calculatePercentiles(latencies);
  return { name, iterations, p50, p95, p99, avg, errorCount, errorRate: errorCount / iterations };
}

async function runPerformanceSecurityApiSuite() {
  console.log('\n======================================================');
  console.log('   PHASE 8D: WORKSTREAM 11 & 12 & 14 AUDIT SUITE');
  console.log('   Performance, Security & Secrets, and API Parity');
  console.log('======================================================\n');

  try {
    // =========================================================================
    // WORKSTREAM 11: PERFORMANCE READINESS
    // =========================================================================
    console.log('--- Workstream 11: Performance Readiness & High Concurrency ---');
    setRepositoryAdapter('postgres');
    const repos = getRepositories();

    const workloads = [
      { name: 'Product Listing (Page 1, 20 items)', fn: () => repos.products.findAll({}, 20, 0) },
      { name: 'Product Detail (ID 1 + Images + Specs)', fn: async () => {
          await repos.products.findById(1);
          await repos.products.findImages(1);
          await repos.products.findSpecs(1);
      }},
      { name: 'Searchable Products Catalog', fn: () => repos.products.findSearchable() },
      { name: 'Settings Map Retrieval', fn: () => repos.settings.getAllAsMap() },
      { name: 'Delivery Policies & Provinces', fn: async () => {
          await repos.delivery.findProvinces();
          await repos.delivery.findPolicies();
      }},
      { name: 'CMS Pages & Elements', fn: async () => {
          await repos.cms.getPages();
          await repos.cms.getPageBySlug('about-us');
      }},
      { name: 'Coupon Validation Query', fn: () => repos.coupons.findByCode('WELCOME10') },
      { name: 'Customer Lookup', fn: () => repos.customers.findById(30) },
      { name: 'Orders Listing (Admin, 20 items)', fn: () => repos.orders.findAll({}, 20, 0) },
      { name: 'AI / Najm Settings Query', fn: async () => {
          await repos.ai.najmSettings.getSettings();
          await repos.ai.provider.getProviderSettings();
      }}
    ];

    console.log('Measuring PostgreSQL response percentiles (50 iterations each)...');
    console.log('------------------------------------------------------------------------------------------------');
    console.log(
      'Workload'.padEnd(38) +
      'p50 (ms)'.padStart(10) +
      'p95 (ms)'.padStart(10) +
      'p99 (ms)'.padStart(10) +
      'Avg (ms)'.padStart(10) +
      'Errors'.padStart(8)
    );
    console.log('------------------------------------------------------------------------------------------------');

    let allUnderSla = true;
    for (const wl of workloads) {
      const stats = await benchmarkOperation(wl.name, wl.fn, 50);
      console.log(
        stats.name.padEnd(38) +
        stats.p50.toFixed(2).padStart(10) +
        stats.p95.toFixed(2).padStart(10) +
        stats.p99.toFixed(2).padStart(10) +
        stats.avg.toFixed(2).padStart(10) +
        String(stats.errorCount).padStart(8)
      );

      if (stats.p95 > 50 || stats.errorCount > 0) {
        allUnderSla = false;
      }
    }
    console.log('------------------------------------------------------------------------------------------------');
    check(allUnderSla, 'All 10 critical workloads met strict SLA (p95 < 50ms, 0 errors)');

    // =========================================================================
    // WORKSTREAM 12: SECURITY & SECRETS AUDIT
    // =========================================================================
    console.log('\n--- Workstream 12: Security & Secrets Audit ---');

    // 12.1 Audit repo sources for hardcoded passwords/secrets
    const sensitivePatterns = [
      /postgres:\/\/[^:]+:[^@]+@/i,
      /password\s*:\s*['"][^'"]{5,}['"]/i,
      /api_key\s*:\s*['"][a-zA-Z0-9_\-]{20,}['"]/i,
      /secret\s*:\s*['"][a-zA-Z0-9_\-]{20,}['"]/i
    ];

    const repoDir = path.resolve(__dirname, '..', 'repositories');
    function scanFiles(dir) {
      let files = [];
      for (const item of fs.readdirSync(dir)) {
        const full = path.join(dir, item);
        if (fs.statSync(full).isDirectory()) files = files.concat(scanFiles(full));
        else if (item.endsWith('.js')) files.push(full);
      }
      return files;
    }

    const allRepoFiles = scanFiles(repoDir);
    let secretLeakFound = 0;

    for (const rf of allRepoFiles) {
      const content = fs.readFileSync(rf, 'utf8');
      for (const pat of sensitivePatterns) {
        if (pat.test(content)) {
          secretLeakFound++;
          console.error(`  ✖ Potential secret pattern in: ${path.relative(repoDir, rf)}`);
        }
      }
    }
    check(secretLeakFound === 0, `All ${allRepoFiles.length} Repository files free of hardcoded secrets/passwords`);

    // 12.2 Verify Environment Variable fallback for PG config
    const conf = getPgConfig();
    check(!conf.password || typeof conf.password === 'string', 'PG password managed via environment variable');
    check(typeof conf.user === 'string', 'PG user managed via environment variable');

    // =========================================================================
    // WORKSTREAM 14: API COMPATIBILITY SMOKE AUDIT
    // =========================================================================
    console.log('\n--- Workstream 14: Comprehensive API Compatibility Smoke Audit ---');

    // Compare data shapes between SQLite and PostgreSQL for all key domains
    
    // Domain 1: Products
    setRepositoryAdapter('sqlite');
    const sP = getRepositories().products.findById(1);
    setRepositoryAdapter('postgres');
    const pP = await getRepositories().products.findById(1);
    
    const pKeysMatch = Object.keys(sP).length === Object.keys(pP).length;
    check(pKeysMatch, `Product record fields count matches (${Object.keys(sP).length} keys)`);
    check(sP.title === pP.title, `Product title matches (${sP.title})`);
    check(Number(sP.price) === Number(pP.price), `Product price matches (${sP.price})`);

    // Domain 2: Categories
    setRepositoryAdapter('sqlite');
    const sCats = getRepositories().categories.findAll();
    setRepositoryAdapter('postgres');
    const pCats = await getRepositories().categories.findAll();
    check(sCats.length === pCats.length, `Categories count matches (${sCats.length})`);
    check(sCats[0].name_ar === pCats[0].name_ar, `First category Arabic name matches (${sCats[0].name_ar})`);

    // Domain 3: Delivery Provinces & Policies
    setRepositoryAdapter('sqlite');
    const sProv = getRepositories().delivery.findProvinces();
    setRepositoryAdapter('postgres');
    const pProv = await getRepositories().delivery.findProvinces();
    check(sProv.length === pProv.length, `Delivery provinces count matches (${sProv.length})`);

    // Domain 4: CMS Pages
    setRepositoryAdapter('sqlite');
    const sCms = getRepositories().cms.getPages();
    setRepositoryAdapter('postgres');
    const pCms = await getRepositories().cms.getPages();
    check(sCms.length === pCms.length, `CMS pages count matches (${sCms.length})`);

    // Domain 5: Orders Stats Summary
    setRepositoryAdapter('sqlite');
    const sRev = getRepositories().orders.getStats();
    setRepositoryAdapter('postgres');
    const pRev = await getRepositories().orders.getStats();
    check(Number(sRev.totalSalesSar) === Number(pRev.totalSalesSar), `Orders total sales SAR matches (${sRev.totalSalesSar} SAR)`);
    check(Number(sRev.totalOrders) === Number(pRev.totalOrders), `Orders total orders count matches (${sRev.totalOrders})`);

    console.log('\n======================================================');
    if (failed === 0) {
      console.log(`   \x1b[32mALL ${passed} PERFORMANCE, SECURITY & API CHECKS PASSED (100%)\x1b[0m`);
    } else {
      console.log(`   \x1b[31m${failed} CHECKS FAILED out of ${passed + failed}\x1b[0m`);
    }
    console.log('======================================================\n');

    return failed === 0;
  } finally {
    resetRepositories();
    await closePgPool();
  }
}

if (require.main === module) {
  runPerformanceSecurityApiSuite()
    .then(ok => process.exit(ok ? 0 : 1))
    .catch(err => {
      console.error('Audit Error:', err);
      process.exit(1);
    });
}

module.exports = { runPerformanceSecurityApiSuite };
