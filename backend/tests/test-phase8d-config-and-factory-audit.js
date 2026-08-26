/**
 * Zeyad For Business — Phase 8D: Script 1
 * Production Configuration, Repository Factory, & Cutover Configuration Dry-Run Audit
 */

const fs = require('fs');
const path = require('path');
const { getRepositories, setRepositoryAdapter, resetRepositories, getActiveAdapterType } = require('../repositories');
const { getPgConfig } = require('../config/pg-database');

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

async function runConfigAndFactoryAudit() {
  console.log('\n======================================================');
  console.log('   PHASE 8D: WORKSTREAM 1 & 2 & 13 AUDIT SUITE');
  console.log('   Configuration, Repository Factory & Cutover Dry-Run');
  console.log('======================================================\n');

  // =========================================================================
  // WORKSTREAM 1: PRODUCTION CONFIGURATION AUDIT
  // =========================================================================
  console.log('--- Workstream 1: Production Configuration Audit ---');
  
  // 1.1 Verify default database type
  const rawEnvDbType = process.env.DATABASE_TYPE;
  const effectiveDefault = getActiveAdapterType();
  check(
    !rawEnvDbType || rawEnvDbType === 'sqlite',
    `Environment DATABASE_TYPE is unset or "sqlite" by default (got: "${rawEnvDbType || 'unset (defaults to sqlite)'}")`
  );
  check(effectiveDefault === 'sqlite', `Active repository adapter defaults to sqlite (got: "${effectiveDefault}")`);

  // 1.2 Verify SQLite Database Path and File
  const sqliteDbPath = path.resolve(__dirname, '..', 'db', 'zeyad.db');
  check(fs.existsSync(sqliteDbPath), `Canonical SQLite database file exists at: ${sqliteDbPath}`);
  const sqliteStat = fs.statSync(sqliteDbPath);
  check(sqliteStat.size > 100000, `SQLite database size is healthy (${Math.round(sqliteStat.size / 1024)} KB)`);

  // 1.3 Verify PostgreSQL Shadow Configuration is isolated
  const pgConf = getPgConfig();
  check(pgConf.port === 5433, `PostgreSQL Shadow port is isolated on 5433 (got: ${pgConf.port})`);
  check(pgConf.database === 'zeyad_shadow', `PostgreSQL Shadow database is zeyad_shadow (got: "${pgConf.database}")`);
  check(pgConf.user === 'zfb_shadow_user', `PostgreSQL Shadow user is zfb_shadow_user (got: "${pgConf.user}")`);
  check(
    pgConf.host === '127.0.0.1' || pgConf.host === 'localhost',
    `PostgreSQL Shadow host is local loopback (${pgConf.host})`
  );

  // 1.4 Connection Pool & Transaction Settings
  check(pgConf.max >= 10, `PostgreSQL connection pool max size configured (${pgConf.max})`);
  check(pgConf.idleTimeoutMillis >= 1000, `PostgreSQL pool idle timeout configured (${pgConf.idleTimeoutMillis}ms)`);
  check(pgConf.connectionTimeoutMillis >= 1000, `PostgreSQL pool connection timeout configured (${pgConf.connectionTimeoutMillis}ms)`);

  // =========================================================================
  // WORKSTREAM 2: REPOSITORY FACTORY CUTOVER AUDIT
  // =========================================================================
  console.log('\n--- Workstream 2: Repository Factory & Architecture Audit ---');

  // 2.1 Audit Services for Direct SQL and DB Branching
  const servicesDir = path.resolve(__dirname, '..', 'services');
  const serviceFiles = fs.readdirSync(servicesDir).filter(f => f.endsWith('.js'));
  let serviceSqlCount = 0;
  let serviceBranchingCount = 0;

  for (const sf of serviceFiles) {
    const content = fs.readFileSync(path.join(servicesDir, sf), 'utf8');
    // Check for SQL keywords in raw strings or db.prepare/exec calls
    if (/(db\.prepare|db\.exec|db\.run|db\.all|db\.get|getDb\(\)|better-sqlite3|pgPool\.query)/i.test(content)) {
      serviceSqlCount++;
      console.error(`  ✖ Service file contains direct SQL: ${sf}`);
    }
    // Check for DB-type branching logic in services
    if (/if\s*\([^)]*(DATABASE_TYPE|isPostgres|isSqlite)/i.test(content)) {
      serviceBranchingCount++;
      console.error(`  ✖ Service file contains DB branching logic: ${sf}`);
    }
  }

  check(serviceSqlCount === 0, `All ${serviceFiles.length} Services have 0 Direct SQL (Found: ${serviceSqlCount})`);
  check(serviceBranchingCount === 0, `All ${serviceFiles.length} Services have 0 Database Branching logic (Found: ${serviceBranchingCount})`);

  // 2.2 Audit Routes for Direct SQL
  const routesDir = path.resolve(__dirname, '..', 'routes');
  function scanRoutes(dir) {
    let files = [];
    for (const item of fs.readdirSync(dir)) {
      const full = path.join(dir, item);
      if (fs.statSync(full).isDirectory()) files = files.concat(scanRoutes(full));
      else if (item.endsWith('.js')) files.push(full);
    }
    return files;
  }
  const routeFiles = scanRoutes(routesDir);
  let routeSqlCount = 0;

  for (const rf of routeFiles) {
    const content = fs.readFileSync(rf, 'utf8');
    if (/(db\.prepare|db\.exec|db\.run|getDb\(\)|better-sqlite3)/i.test(content)) {
      routeSqlCount++;
      console.error(`  ✖ Route file contains direct SQLite calls: ${path.relative(routesDir, rf)}`);
    }
  }

  check(routeSqlCount === 0, `All ${routeFiles.length} Route files have 0 Direct SQL (Found: ${routeSqlCount})`);

  // 2.3 Repository Factory Access Chain Verification
  const defaultRepos = getRepositories();
  const requiredRepoDomains = [
    'products', 'categories', 'departments', 'orders', 'carts', 'coupons',
    'delivery', 'addresses', 'settings', 'cms', 'customers', 'banners',
    'offers', 'wishlists', 'sessions', 'branches', 'ai', 'auth', 'tx'
  ];

  let missingDomainsSqlite = 0;
  for (const dom of requiredRepoDomains) {
    if (!defaultRepos[dom]) missingDomainsSqlite++;
  }
  check(missingDomainsSqlite === 0, `SQLite Repository Factory exposes all ${requiredRepoDomains.length} required domain repositories`);

  setRepositoryAdapter('postgres');
  const pgRepos = getRepositories();
  let missingDomainsPg = 0;
  for (const dom of requiredRepoDomains) {
    if (!pgRepos[dom]) missingDomainsPg++;
  }
  check(missingDomainsPg === 0, `PostgreSQL Repository Factory exposes all ${requiredRepoDomains.length} required domain repositories`);

  // Restore SQLite
  resetRepositories();

  // =========================================================================
  // WORKSTREAM 13: CUTOVER CONFIGURATION DRY RUN
  // =========================================================================
  console.log('\n--- Workstream 13: Cutover Configuration Dry Run ---');

  // Test 13.1 Simulate DATABASE_TYPE=postgres
  const reposPg = getRepositories('postgres');
  check(getActiveAdapterType() === 'postgres', 'Simulation of DATABASE_TYPE=postgres cleanly activates PostgreSQL factory');
  check(typeof reposPg.products.findById === 'function', 'PostgreSQL products repo has findById');
  check(typeof reposPg.tx.run === 'function', 'PostgreSQL transaction manager has run');

  // Test 13.2 Simulate DATABASE_TYPE=sqlite
  const reposSq = getRepositories('sqlite');
  check(getActiveAdapterType() === 'sqlite', 'Simulation of DATABASE_TYPE=sqlite cleanly activates SQLite factory');
  check(typeof reposSq.products.findById === 'function', 'SQLite products repo has findById');
  check(typeof reposSq.tx.run === 'function', 'SQLite transaction manager has run');

  // Test 13.3 Reset to production default
  resetRepositories();
  check(getActiveAdapterType() === 'sqlite', 'Factory reset restores active adapter to canonical sqlite');

  console.log('\n======================================================');
  if (failed === 0) {
    console.log(`   \x1b[32mALL ${passed} CONFIG & FACTORY AUDIT CHECKS PASSED (100%)\x1b[0m`);
  } else {
    console.log(`   \x1b[31m${failed} CHECKS FAILED out of ${passed + failed}\x1b[0m`);
  }
  console.log('======================================================\n');

  return failed === 0;
}

if (require.main === module) {
  runConfigAndFactoryAudit()
    .then(ok => process.exit(ok ? 0 : 1))
    .catch(err => {
      console.error('Audit Error:', err);
      process.exit(1);
    });
}

module.exports = { runConfigAndFactoryAudit };
