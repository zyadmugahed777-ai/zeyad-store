/**
 * Zeyad For Business — Phase 8A PostgreSQL Shadow Environment & Adapters E2E Suite
 * 
 * Tests and verifies:
 *  1. PostgreSQL Shadow Server Connectivity (127.0.0.1:5433)
 *  2. 73-Table Schema Matching
 *  3. Data Migration & 73-Table Row Count Parity
 *  4. Financial Checksum Exact Decimal Parity
 *  5. Foreign Key Integrity (0 orphans)
 *  6. PostgreSQL Repository Factory Instantiation
 *  7. Domain Repository Adapters Execution
 *  8. PostgreSQL Transaction Manager (Commit & Rollback)
 *  9. Query Latency Benchmarking (p50 / p95 / p99)
 */

const { getDb } = require('../config/database');
const { getClient, closePgPool } = require('../config/pg-database');
const { getPgRepositories, resetPgRepositories } = require('../repositories/postgres');
const { verifyPgSchema } = require('../tools/verify-pg-schema');
const { verifyMigration } = require('../tools/verify-pg-migration');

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

async function runPhase8aTests() {
  console.log('\n======================================================');
  console.log('   PHASE 8A: POSTGRESQL SHADOW ENVIRONMENT & ADAPTERS');
  console.log('======================================================\n');

  const pgClient = await getClient();

  try {
    // ----------------------------------------------------
    // 1. Connection & Timezone
    // ----------------------------------------------------
    console.log('--- 1. PostgreSQL Shadow Connection & Health ---');
    const versionRes = await pgClient.query('SELECT version(), current_setting($1) as tz;', ['timezone']);
    assert(versionRes.rows.length === 1, 'PostgreSQL Shadow connection successful');
    assert(versionRes.rows[0].version.includes('PostgreSQL'), 'PostgreSQL engine confirmed');
    assert(versionRes.rows[0].tz.toUpperCase() === 'UTC', 'Database timezone is strictly UTC');

    // ----------------------------------------------------
    // 2. Schema Verification (73 Tables)
    // ----------------------------------------------------
    console.log('\n--- 2. Schema Validation (73 Application Tables) ---');
    const schemaOk = await verifyPgSchema();
    assert(schemaOk === true, 'All 73 tables exist with matching columns and NUMERIC money types');

    // ----------------------------------------------------
    // 3. Data Integrity & Financial Validation
    // ----------------------------------------------------
    console.log('\n--- 3. Data Integrity & Financial Validator ---');
    const dataOk = await verifyMigration();
    assert(dataOk === true, 'All 73 tables match SQLite row counts and exact decimal financials');

    // ----------------------------------------------------
    // 4. PostgreSQL Repository Factory
    // ----------------------------------------------------
    console.log('\n--- 4. PostgreSQL Repository Factory Loading ---');
    resetPgRepositories();
    const repos = getPgRepositories();
    assert(repos !== null, 'getPgRepositories() returns non-null instance');
    assert(typeof repos.settings === 'object', 'repos.settings is loaded');
    assert(typeof repos.products === 'object', 'repos.products is loaded');
    assert(typeof repos.orders === 'object', 'repos.orders is loaded');
    assert(typeof repos.categories === 'object', 'repos.categories is loaded');
    assert(typeof repos.carts === 'object', 'repos.carts is loaded');
    assert(typeof repos.coupons === 'object', 'repos.coupons is loaded');
    assert(typeof repos.cms === 'object', 'repos.cms is loaded');
    assert(typeof repos.tx === 'object', 'repos.tx transaction manager is loaded');

    // ----------------------------------------------------
    // 5. Settings Repository Adapter Test
    // ----------------------------------------------------
    console.log('\n--- 5. Settings Repository Adapter ---');
    const allSettings = await repos.settings.findAll();
    assert(allSettings.length === 35, `findAll returns 35 settings (got ${allSettings.length})`);
    const settingsMap = await repos.settings.getAllAsMap();
    assert(typeof settingsMap === 'object' && Object.keys(settingsMap).length === 35, 'getAllAsMap returns 35 keys');
    const siteName = await repos.settings.findByKey('site_name');
    assert(siteName && siteName.key === 'site_name', 'findByKey(site_name) works');

    // ----------------------------------------------------
    // 6. Category & Department Repository Adapters
    // ----------------------------------------------------
    console.log('\n--- 6. Category & Department Adapters ---');
    const cats = await repos.categories.findAll();
    assert(cats.length === 43, `categories.findAll returns 43 categories (got ${cats.length})`);
    const depts = await repos.departments.findAll();
    assert(depts.length === 7, `departments.findAll returns 7 departments (got ${depts.length})`);

    // ----------------------------------------------------
    // 7. Product Repository Adapter Test
    // ----------------------------------------------------
    console.log('\n--- 7. Product Repository Adapter ---');
    const prod1 = await repos.products.findById(1);
    assert(prod1 && Number(prod1.id) === 1, 'products.findById(1) returns product 1');
    assert(typeof prod1.price === 'string' || typeof prod1.price === 'number', 'product price is accessible');
    const prodImages = await repos.products.findImages(1);
    assert(Array.isArray(prodImages), 'findImages returns array');
    const prodSpecs = await repos.products.findSpecs(1);
    assert(Array.isArray(prodSpecs), 'findSpecs returns array');

    // ----------------------------------------------------
    // 8. Order Repository Adapter Test
    // ----------------------------------------------------
    console.log('\n--- 8. Order Repository Adapter ---');
    const revSummary = await repos.orders.getRevenueSummary();
    assert(Number(revSummary.total_sar) > 0, `getRevenueSummary total_sar > 0 (${revSummary.total_sar})`);

    // ----------------------------------------------------
    // 9. Transaction Manager Test (Atomic Rollback & Commit)
    // ----------------------------------------------------
    console.log('\n--- 9. PostgreSQL Transaction Manager ---');
    // Test Commit
    const testKey = 'test_tx_commit_setting';
    await repos.tx.run(async (client) => {
      await client.query("INSERT INTO settings (key, value, type, group_name, updated_at) VALUES ($1, 'committed', 'string', 'general', NOW()) ON CONFLICT (key) DO UPDATE SET value = 'committed';", [testKey]);
    });
    const checkCommit = await repos.settings.findByKey(testKey);
    assert(checkCommit && checkCommit.value === 'committed', 'Transaction committed successfully');

    // Test Rollback
    try {
      await repos.tx.run(async (client) => {
        await client.query("UPDATE settings SET value = 'rolled_back' WHERE key = $1;", [testKey]);
        throw new Error('Simulated transaction failure');
      });
    } catch {
      // expected error
    }
    const checkRollback = await repos.settings.findByKey(testKey);
    assert(checkRollback && checkRollback.value === 'committed', 'Transaction rolled back safely on error');

    // Clean up test key
    await pgClient.query('DELETE FROM settings WHERE key = $1;', [testKey]);

    // ----------------------------------------------------
    // 10. Performance Benchmarks (p50 / p95 / p99)
    // ----------------------------------------------------
    console.log('\n--- 10. Performance Latency Benchmarking ---');
    const iterations = 50;
    const latencies = [];

    for (let i = 0; i < iterations; i++) {
      const start = process.hrtime.bigint();
      await repos.products.findById(1);
      const end = process.hrtime.bigint();
      latencies.push(Number(end - start) / 1e6); // convert to ms
    }

    latencies.sort((a, b) => a - b);
    const p50 = latencies[Math.floor(iterations * 0.5)].toFixed(2);
    const p95 = latencies[Math.floor(iterations * 0.95)].toFixed(2);
    const p99 = latencies[Math.floor(iterations * 0.99)].toFixed(2);

    console.log(`  Product fetch latencies (${iterations} runs): p50 = ${p50}ms, p95 = ${p95}ms, p99 = ${p99}ms`);
    assert(parseFloat(p50) < 10.0, `p50 latency within SLA (${p50}ms < 10.0ms)`);
    assert(parseFloat(p95) < 25.0, `p95 latency within SLA (${p95}ms < 25.0ms)`);

    // ----------------------------------------------------
    // Summary
    // ----------------------------------------------------
    console.log('\n======================================================');
    if (failed === 0) {
      console.log(`   \x1b[32mALL ${passed} PHASE 8A TESTS PASSED (100% VERIFIED)\x1b[0m`);
    } else {
      console.log(`   \x1b[31m${failed} TESTS FAILED out of ${passed + failed}\x1b[0m`);
    }
    console.log('======================================================\n');

    return failed === 0;
  } finally {
    pgClient.release();
    await closePgPool();
  }
}

if (require.main === module) {
  runPhase8aTests()
    .then(ok => process.exit(ok ? 0 : 1))
    .catch(err => {
      console.error('Test Suite Error:', err);
      process.exit(1);
    });
}

module.exports = { runPhase8aTests };
