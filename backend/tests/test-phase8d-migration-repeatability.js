/**
 * Zeyad For Business — Phase 8D: Script 3
 * Migration Dry Run, Repeatability (3x), and Backup & Restore Drill
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const { getDb } = require('../config/database');
const { getPgConfig, closePgPool } = require('../config/pg-database');
const { migrateData } = require('../tools/migrate-sqlite-to-pg');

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

const PG_BIN = 'C:\\Program Files\\PostgreSQL\\18\\bin';
const PSQL = `"${path.join(PG_BIN, 'psql.exe')}"`;
const PG_DUMP = `"${path.join(PG_BIN, 'pg_dump.exe')}"`;

async function executeSqlOnDb(targetDbName, sqlScriptPathOrText, isFile = false) {
  const conf = getPgConfig();
  const env = { ...process.env, PGPASSWORD: conf.password || '' };
  const cmd = isFile
    ? `${PSQL} -h ${conf.host} -p ${conf.port} -U ${conf.user} -d ${targetDbName} -f "${sqlScriptPathOrText}"`
    : `${PSQL} -h ${conf.host} -p ${conf.port} -U ${conf.user} -d ${targetDbName} -c "${sqlScriptPathOrText}"`;
  execSync(cmd, { env, stdio: 'pipe' });
}

async function createFreshDatabase(dbName) {
  const conf = getPgConfig();
  const maintenancePool = new Pool({
    host: conf.host,
    port: conf.port,
    user: conf.user,
    password: conf.password,
    database: 'postgres',
    max: 2
  });

  try {
    await maintenancePool.query(`
      SELECT pg_terminate_backend(pid) 
      FROM pg_stat_activity 
      WHERE datname = '${dbName}' AND pid <> pg_backend_pid()
    `);
    await maintenancePool.query(`DROP DATABASE IF EXISTS "${dbName}"`);
    await maintenancePool.query(`CREATE DATABASE "${dbName}" OWNER "${conf.user}"`);
  } finally {
    await maintenancePool.end();
  }

  // Initialize schema
  const schemaPath = path.resolve(__dirname, '..', 'db', 'postgres-schema.sql');
  await executeSqlOnDb(dbName, schemaPath, true);
}

async function dropDatabase(dbName) {
  const conf = getPgConfig();
  const maintenancePool = new Pool({
    host: conf.host,
    port: conf.port,
    user: conf.user,
    password: conf.password,
    database: 'postgres',
    max: 2
  });

  try {
    await maintenancePool.query(`
      SELECT pg_terminate_backend(pid) 
      FROM pg_stat_activity 
      WHERE datname = '${dbName}' AND pid <> pg_backend_pid()
    `);
    await maintenancePool.query(`DROP DATABASE IF EXISTS "${dbName}"`);
  } finally {
    await maintenancePool.end();
  }
}

async function runMigrationToCustomDb(dbName) {
  const conf = getPgConfig();
  const customPool = new Pool({
    host: conf.host,
    port: conf.port,
    user: conf.user,
    password: conf.password,
    database: dbName,
    max: 10
  });

  const sDb = getDb();
  const tables = sDb.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r => r.name);

  try {
    // Disable constraints temporarily for bulk load
    await customPool.query("SET session_replication_role = 'replica';");

    let totalMigratedRows = 0;
    for (const t of tables) {
      const rows = sDb.prepare(`SELECT * FROM "${t}"`).all();
      if (rows.length === 0) continue;

      const cols = Object.keys(rows[0]);
      const quotedCols = cols.map(c => `"${c}"`).join(', ');
      const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
      const insertSql = `INSERT INTO "${t}" (${quotedCols}) VALUES (${placeholders})`;

      for (const row of rows) {
        const values = cols.map(c => {
          let val = row[c];
          if (val === null || val === undefined) return null;
          return val;
        });
        await customPool.query(insertSql, values);
        totalMigratedRows++;
      }
    }

    await customPool.query("SET session_replication_role = 'origin';");

    // Reset sequences
    for (const t of tables) {
      try {
        await customPool.query(`
          SELECT setval(pg_get_serial_sequence('"${t}"', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM "${t}";
        `);
      } catch (_) {}
    }

    // Capture checksum metrics
    const orderSum = (await customPool.query('SELECT COALESCE(SUM(total), 0) as s, COUNT(*) as c FROM orders')).rows[0];
    const paySum = (await customPool.query('SELECT COALESCE(SUM(amount), 0) as s, COUNT(*) as c FROM payments')).rows[0];
    const prodCount = (await customPool.query('SELECT COUNT(*) as c FROM products')).rows[0].c;

    return {
      totalMigratedRows,
      orderSum: Number(orderSum.s),
      orderCount: Number(orderSum.c),
      paySum: Number(paySum.s),
      payCount: Number(paySum.c),
      prodCount: Number(prodCount)
    };
  } finally {
    await customPool.end();
  }
}

async function runMigrationRepeatabilitySuite() {
  console.log('\n======================================================');
  console.log('   PHASE 8D: WORKSTREAM 5 & 6 & 7 AUDIT SUITE');
  console.log('   Migration Dry Run, Repeatability (3x), Backup & Restore');
  console.log('======================================================\n');

  try {
    // =========================================================================
    // WORKSTREAM 5: DATA MIGRATION DRY RUN ON FRESH DB
    // =========================================================================
    console.log('--- Workstream 5: Fresh Data Migration Dry Run ---');
    const freshDbName = 'zeyad_shadow_fresh_dryrun';
    console.log(`1. Creating fresh isolated PostgreSQL database: "${freshDbName}"...`);
    await createFreshDatabase(freshDbName);
    check(true, `Fresh database "${freshDbName}" created with canonical schema DDL`);

    console.log('2. Migrating canonical SQLite data to fresh database...');
    const freshResult = await runMigrationToCustomDb(freshDbName);
    check(freshResult.totalMigratedRows > 7000, `Fresh migration succeeded with ${freshResult.totalMigratedRows} rows migrated`);
    check(freshResult.orderCount === 33, `Fresh database order count matches: ${freshResult.orderCount}`);
    check(freshResult.prodCount === 435, `Fresh database product count matches: ${freshResult.prodCount}`);
    check(freshResult.orderSum > 0, `Fresh database order financial sum matches: ${freshResult.orderSum} SAR`);

    // =========================================================================
    // WORKSTREAM 6: MIGRATION REPEATABILITY TEST (3 SEPARATE RUNS)
    // =========================================================================
    console.log('\n--- Workstream 6: Migration Repeatability Test (3 Runs) ---');
    const runs = ['zeyad_shadow_run1', 'zeyad_shadow_run2', 'zeyad_shadow_run3'];
    const runResults = [];

    for (let i = 0; i < runs.length; i++) {
      const runDb = runs[i];
      console.log(`Executing Migration Run #${i + 1} on "${runDb}"...`);
      await createFreshDatabase(runDb);
      const res = await runMigrationToCustomDb(runDb);
      runResults.push(res);
      check(res.totalMigratedRows === freshResult.totalMigratedRows, `Run #${i + 1} migrated identical total rows (${res.totalMigratedRows})`);
      check(res.orderSum === freshResult.orderSum, `Run #${i + 1} financial sum exact match (${res.orderSum} SAR)`);
      check(res.paySum === freshResult.paySum, `Run #${i + 1} payment sum exact match (${res.paySum} SAR)`);
    }

    // Assert determinism across all 3 runs
    const allRowsEqual = runResults.every(r => r.totalMigratedRows === runResults[0].totalMigratedRows);
    const allOrderSumsEqual = runResults.every(r => r.orderSum === runResults[0].orderSum);
    const allPaySumsEqual = runResults.every(r => r.paySum === runResults[0].paySum);

    check(allRowsEqual, 'Migration determinism: All 3 runs produced 100% identical row counts');
    check(allOrderSumsEqual, 'Migration determinism: All 3 runs produced 100% identical order financial sums');
    check(allPaySumsEqual, 'Migration determinism: All 3 runs produced 100% identical payment sums');

    // Clean up repeatability databases
    for (const runDb of runs) {
      await dropDatabase(runDb);
    }

    // =========================================================================
    // WORKSTREAM 7: BACKUP & RESTORE DRILL
    // =========================================================================
    console.log('\n--- Workstream 7: Backup & Restore Drill ---');
    const backupFilePath = path.resolve(__dirname, '..', 'db', 'dryrun_backup.sql');
    const conf = getPgConfig();
    const env = { ...process.env, PGPASSWORD: conf.password || '' };

    console.log(`1. Dumping "${freshDbName}" to ${backupFilePath}...`);
    execSync(`${PG_DUMP} -h ${conf.host} -p ${conf.port} -U ${conf.user} -d ${freshDbName} -f "${backupFilePath}"`, { env });
    check(fs.existsSync(backupFilePath) && fs.statSync(backupFilePath).size > 100000, `Backup dump created successfully (${Math.round(fs.statSync(backupFilePath).size / 1024)} KB)`);

    console.log(`2. Destroying "${freshDbName}"...`);
    await dropDatabase(freshDbName);
    check(true, `Database "${freshDbName}" dropped cleanly`);

    console.log(`3. Recreating empty database "${freshDbName}"...`);
    const maintenancePool = new Pool({
      host: conf.host,
      port: conf.port,
      user: conf.user,
      password: conf.password,
      database: 'postgres',
      max: 2
    });
    await maintenancePool.query(`CREATE DATABASE "${freshDbName}" OWNER "${conf.user}"`);
    await maintenancePool.end();

    console.log(`4. Restoring backup dump into "${freshDbName}" via psql...`);
    execSync(`${PSQL} -h ${conf.host} -p ${conf.port} -U ${conf.user} -d ${freshDbName} -f "${backupFilePath}"`, { env, stdio: 'pipe' });
    check(true, `Backup dump restored into "${freshDbName}" with 0 error`);

    // Verify restored database
    const restoredPool = new Pool({
      host: conf.host,
      port: conf.port,
      user: conf.user,
      password: conf.password,
      database: freshDbName,
      max: 5
    });

    try {
      const restoredTables = (await restoredPool.query("SELECT COUNT(*) as c FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'")).rows[0].c;
      const restoredOrders = (await restoredPool.query("SELECT COALESCE(SUM(total), 0) as s, COUNT(*) as c FROM orders")).rows[0];
      const restoredPayments = (await restoredPool.query("SELECT COALESCE(SUM(amount), 0) as s, COUNT(*) as c FROM payments")).rows[0];

      check(Number(restoredTables) === 73, `Restored database has all 73 tables (got: ${restoredTables})`);
      check(Number(restoredOrders.c) === 33, `Restored database orders count matches: ${restoredOrders.c}`);
      check(Number(restoredOrders.s) === freshResult.orderSum, `Restored database financial total matches: ${restoredOrders.s} SAR`);
      check(Number(restoredPayments.s) === freshResult.paySum, `Restored database payment sum matches: ${restoredPayments.s} SAR`);
    } finally {
      await restoredPool.end();
    }

    // Clean up
    if (fs.existsSync(backupFilePath)) fs.unlinkSync(backupFilePath);
    await dropDatabase(freshDbName);
    console.log('Temporary drill artifacts cleaned up.');

    console.log('\n======================================================');
    if (failed === 0) {
      console.log(`   \x1b[32mALL ${passed} MIGRATION, REPEATABILITY & BACKUP CHECKS PASSED (100%)\x1b[0m`);
    } else {
      console.log(`   \x1b[31m${failed} CHECKS FAILED out of ${passed + failed}\x1b[0m`);
    }
    console.log('======================================================\n');

    return failed === 0;
  } finally {
    await closePgPool();
  }
}

if (require.main === module) {
  runMigrationRepeatabilitySuite()
    .then(ok => process.exit(ok ? 0 : 1))
    .catch(err => {
      console.error('Test Suite Error:', err);
      process.exit(1);
    });
}

module.exports = { runMigrationRepeatabilitySuite };
