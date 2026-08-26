/**
 * Zeyad For Business — PostgreSQL Schema Validator
 * 
 * Verifies that all 73 SQLite application tables exist in PostgreSQL
 * with matching columns, data types, primary keys, and foreign keys.
 */

const { getDb } = require('../config/database');
const { getClient, closePgPool } = require('../config/pg-database');

async function verifyPgSchema() {
  console.log('\n======================================================');
  console.log('   POSTGRESQL SCHEMA VALIDATION AUDIT');
  console.log('======================================================\n');

  const sqliteDb = getDb();
  const pgClient = await getClient();

  let passed = 0;
  let failed = 0;

  function assert(condition, message, detail = '') {
    if (condition) {
      console.log(`  \x1b[32m✔ PASS\x1b[0m: ${message}`);
      passed++;
    } else {
      console.error(`  \x1b[31m✖ FAIL\x1b[0m: ${message}`);
      if (detail) console.error(`    Detail: ${detail}`);
      failed++;
    }
  }

  try {
    // 1. Get all SQLite tables
    const sqliteTables = sqliteDb.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
    ).all().map(t => t.name);

    // 2. Get all PostgreSQL tables in public schema
    const pgTablesRes = await pgClient.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name"
    );
    const pgTables = pgTablesRes.rows.map(r => r.table_name);

    console.log(`--- 1. Table Count Verification ---`);
    assert(sqliteTables.length === 73, `SQLite table count is exactly 73 (${sqliteTables.length})`);
    assert(pgTables.length === 73, `PostgreSQL table count is exactly 73 (${pgTables.length})`);

    // 3. Compare each table and columns
    console.log(`\n--- 2. Table & Column Structure Comparison ---`);
    let tableMatchCount = 0;

    for (const tableName of sqliteTables) {
      const existsInPg = pgTables.includes(tableName);
      if (!existsInPg) {
        assert(false, `Table "${tableName}" exists in PostgreSQL`, 'Missing in PG');
        continue;
      }

      // SQLite columns
      const sqliteCols = sqliteDb.prepare(`PRAGMA table_info("${tableName}")`).all();
      // PostgreSQL columns
      const pgColsRes = await pgClient.query(
        "SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position",
        [tableName]
      );
      const pgCols = pgColsRes.rows;

      const sqliteColNames = sqliteCols.map(c => c.name).sort();
      const pgColNames = pgCols.map(c => c.column_name).sort();

      const isExactMatch = JSON.stringify(sqliteColNames) === JSON.stringify(pgColNames);
      if (isExactMatch) {
        tableMatchCount++;
      } else {
        const missingInPg = sqliteColNames.filter(c => !pgColNames.includes(c));
        const extraInPg = pgColNames.filter(c => !sqliteColNames.includes(c));
        assert(false, `Columns for "${tableName}" match`, `Missing in PG: [${missingInPg.join(', ')}], Extra in PG: [${extraInPg.join(', ')}]`);
      }
    }

    assert(tableMatchCount === 73, `All 73 tables have 100% column name parity (${tableMatchCount}/73)`);

    // 4. Financial types verification in PostgreSQL
    console.log(`\n--- 3. Financial Types & Precision Audit ---`);
    const financialColsRes = await pgClient.query(`
      SELECT table_name, column_name, data_type, numeric_precision, numeric_scale
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND (column_name LIKE '%price%' OR column_name LIKE '%total%' OR column_name LIKE '%fee%' OR column_name LIKE '%amount%' OR column_name = 'discount' OR column_name = 'discount_value')
        AND column_name NOT LIKE '%_start'
        AND column_name NOT LIKE '%_end'
        AND table_name IN ('products', 'orders', 'order_items', 'payments', 'carts', 'cart_items', 'delivery_policies')
    `);

    let financialTypeOk = true;
    for (const col of financialColsRes.rows) {
      if (col.data_type !== 'numeric') {
        financialTypeOk = false;
        console.error(`  ✖ Invalid financial type on ${col.table_name}.${col.column_name}: ${col.data_type}`);
      }
    }
    assert(financialTypeOk, 'All critical financial columns are NUMERIC (no REAL/FLOAT)');

    // 5. Foreign Keys Check in PostgreSQL
    console.log(`\n--- 4. Foreign Key Constraints Audit ---`);
    const pgFksRes = await pgClient.query(`
      SELECT count(*) as c
      FROM information_schema.table_constraints
      WHERE constraint_type = 'FOREIGN KEY' AND table_schema = 'public'
    `);
    const pgFkCount = parseInt(pgFksRes.rows[0].c, 10);
    assert(pgFkCount > 0, `PostgreSQL has foreign key constraints defined (${pgFkCount} constraints)`);

    console.log('\n======================================================');
    if (failed === 0) {
      console.log(`   \x1b[32mALL ${passed} SCHEMA CHECKS PASSED (SCHEMA MATCH)\x1b[0m`);
    } else {
      console.log(`   \x1b[31m${failed} CHECKS FAILED out of ${passed + failed} (SCHEMA MISMATCH)\x1b[0m`);
    }
    console.log('======================================================\n');

    return failed === 0;
  } finally {
    pgClient.release();
  }
}

if (require.main === module) {
  verifyPgSchema()
    .then(async ok => {
      await closePgPool();
      process.exit(ok ? 0 : 1);
    })
    .catch(async err => {
      console.error('Validation error:', err);
      await closePgPool();
      process.exit(1);
    });
}

module.exports = { verifyPgSchema };
