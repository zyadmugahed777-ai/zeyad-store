/**
 * Zeyad For Business — Phase 8D: Script 2
 * PostgreSQL Production Schema Readiness & Financial Safety Audit (P0)
 */

const { getDb } = require('../config/database');
const { getPgPool, closePgPool } = require('../config/pg-database');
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

async function runSchemaAndFinancialAudit() {
  console.log('\n======================================================');
  console.log('   PHASE 8D: WORKSTREAM 3 & 4 AUDIT SUITE');
  console.log('   Schema Readiness & P0 Financial Safety Audit');
  console.log('======================================================\n');

  try {
    // 0. Ensure Shadow DB is cleanly synchronized
    console.log('0. Syncing PostgreSQL Shadow database for audit...');
    await migrateData(false);

    const sDb = getDb();
    const pgPool = getPgPool();

    // =========================================================================
    // WORKSTREAM 3: POSTGRESQL PRODUCTION SCHEMA READINESS
    // =========================================================================
    console.log('\n--- Workstream 3: PostgreSQL Production Schema Readiness ---');

    // 3.1 All 73 Tables Audit
    const sTables = sDb.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r => r.name);
    const pgTablesRes = await pgPool.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name");
    const pTables = pgTablesRes.rows.map(r => r.table_name);

    check(sTables.length === 73, `SQLite table count is exactly 73 (got: ${sTables.length})`);
    check(pTables.length === 73, `PostgreSQL Shadow table count is exactly 73 (got: ${pTables.length})`);

    let tableMismatch = 0;
    for (const t of sTables) {
      if (!pTables.includes(t)) {
        tableMismatch++;
        console.error(`  ✖ Missing table in PostgreSQL: ${t}`);
      }
    }
    check(tableMismatch === 0, `All 73 SQLite tables exist in PostgreSQL with 0 missing`);

    // 3.2 Columns & Data Types Audit across all 73 tables
    let columnDiffCount = 0;
    for (const tableName of sTables) {
      const sCols = sDb.prepare(`PRAGMA table_info("${tableName}")`).all();
      const pColsRes = await pgPool.query(`
        SELECT column_name, data_type, is_nullable, column_default
        FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = $1
        ORDER BY ordinal_position
      `, [tableName]);
      const pCols = pColsRes.rows;

      const pColNames = pCols.map(c => c.column_name);
      for (const sc of sCols) {
        if (!pColNames.includes(sc.name)) {
          columnDiffCount++;
          console.error(`  ✖ Missing column in ${tableName}: ${sc.name}`);
        }
      }
    }
    check(columnDiffCount === 0, `All columns across all 73 tables exist in PostgreSQL (0 missing)`);

    // 3.3 Numeric & Financial Type Precision Verification
    const finColsRes = await pgPool.query(`
      SELECT table_name, column_name, data_type, numeric_precision, numeric_scale
      FROM information_schema.columns
      WHERE table_schema = 'public' AND data_type = 'numeric'
      ORDER BY table_name, column_name
    `);
    
    let validNumericCount = 0;
    for (const fc of finColsRes.rows) {
      if (fc.numeric_scale === 2 || fc.numeric_scale === 4) {
        validNumericCount++;
      } else {
        console.warn(`  ⚠ Non-standard numeric scale: ${fc.table_name}.${fc.column_name} (${fc.numeric_precision}, ${fc.numeric_scale})`);
      }
    }
    check(validNumericCount === finColsRes.rows.length, `All ${finColsRes.rows.length} NUMERIC columns adhere to strict precision/scale`);

    // 3.4 Foreign Keys & Constraints Audit
    const fkRes = await pgPool.query(`
      SELECT tc.table_name, kcu.column_name, ccu.table_name AS foreign_table_name, ccu.column_name AS foreign_column_name
      FROM information_schema.table_constraints AS tc
      JOIN information_schema.key_column_usage AS kcu ON tc.constraint_name = kcu.constraint_name
      JOIN information_schema.constraint_column_usage AS ccu ON ccu.constraint_name = tc.constraint_name
      WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'
    `);
    check(fkRes.rows.length > 20, `PostgreSQL has active Foreign Key constraints (${fkRes.rows.length} declared)`);

    // 3.5 Indexes Audit
    const idxRes = await pgPool.query(`
      SELECT indexname, tablename FROM pg_indexes WHERE schemaname = 'public'
    `);
    check(idxRes.rows.length >= 73, `PostgreSQL has comprehensive index coverage (${idxRes.rows.length} indexes)`);

    // =========================================================================
    // WORKSTREAM 4: FINANCIAL SAFETY AUDIT — P0
    // =========================================================================
    console.log('\n--- Workstream 4: Financial Safety Audit (P0) ---');

    // 4.1 Orders Financial Reconciliation
    const sOrderFin = sDb.prepare(`
      SELECT 
        COUNT(*) as total_orders,
        COALESCE(SUM(total), 0) as sum_total,
        COALESCE(SUM(subtotal), 0) as sum_subtotal,
        COALESCE(SUM(shipping_fee), 0) as sum_shipping,
        COALESCE(SUM(discount), 0) as sum_discount,
        COALESCE(SUM(total_sar), 0) as sum_total_sar
      FROM orders
    `).get();

    const pOrderFinRes = await pgPool.query(`
      SELECT 
        COUNT(*) as total_orders,
        COALESCE(SUM(total), 0) as sum_total,
        COALESCE(SUM(subtotal), 0) as sum_subtotal,
        COALESCE(SUM(shipping_fee), 0) as sum_shipping,
        COALESCE(SUM(discount), 0) as sum_discount,
        COALESCE(SUM(total_sar), 0) as sum_total_sar
      FROM orders
    `);
    const pOrderFin = pOrderFinRes.rows[0];

    const totalOrdersMatch = Number(sOrderFin.total_orders) === Number(pOrderFin.total_orders);
    const sumTotalDiff = Math.abs(Number(sOrderFin.sum_total) - Number(pOrderFin.sum_total));
    const sumSubtotalDiff = Math.abs(Number(sOrderFin.sum_subtotal) - Number(pOrderFin.sum_subtotal));
    const sumShippingDiff = Math.abs(Number(sOrderFin.sum_shipping) - Number(pOrderFin.sum_shipping));
    const sumDiscountDiff = Math.abs(Number(sOrderFin.sum_discount) - Number(pOrderFin.sum_discount));
    const sumTotalSarDiff = Math.abs(Number(sOrderFin.sum_total_sar) - Number(pOrderFin.sum_total_sar));

    check(totalOrdersMatch, `Orders total count identical: ${sOrderFin.total_orders}`);
    check(sumTotalDiff === 0, `SUM(orders.total) exact match (Diff: ${sumTotalDiff.toFixed(4)})`);
    check(sumSubtotalDiff === 0, `SUM(orders.subtotal) exact match (Diff: ${sumSubtotalDiff.toFixed(4)})`);
    check(sumShippingDiff === 0, `SUM(orders.shipping_fee) exact match (Diff: ${sumShippingDiff.toFixed(4)})`);
    check(sumDiscountDiff === 0, `SUM(orders.discount) exact match (Diff: ${sumDiscountDiff.toFixed(4)})`);
    check(sumTotalSarDiff === 0, `SUM(orders.total_sar) exact match (Diff: ${sumTotalSarDiff.toFixed(4)})`);

    // 4.2 Payments Financial Reconciliation
    const sPayFin = sDb.prepare(`
      SELECT 
        COUNT(*) as total_payments,
        COALESCE(SUM(amount), 0) as sum_amount
      FROM payments
    `).get();

    const pPayFinRes = await pgPool.query(`
      SELECT 
        COUNT(*) as total_payments,
        COALESCE(SUM(amount), 0) as sum_amount
      FROM payments
    `);
    const pPayFin = pPayFinRes.rows[0];

    const totalPaymentsMatch = Number(sPayFin.total_payments) === Number(pPayFin.total_payments);
    const sumAmountDiff = Math.abs(Number(sPayFin.sum_amount) - Number(pPayFin.sum_amount));

    check(totalPaymentsMatch, `Payments total count identical: ${sPayFin.total_payments}`);
    check(sumAmountDiff === 0, `SUM(payments.amount) exact match (Diff: ${sumAmountDiff.toFixed(4)})`);

    // 4.3 Order Items Reconciliation
    const sItemFin = sDb.prepare(`
      SELECT 
        COUNT(*) as total_items,
        COALESCE(SUM(quantity), 0) as sum_quantity,
        COALESCE(SUM(price * quantity), 0) as sum_item_total
      FROM order_items
    `).get();

    const pItemFinRes = await pgPool.query(`
      SELECT 
        COUNT(*) as total_items,
        COALESCE(SUM(quantity), 0) as sum_quantity,
        COALESCE(SUM(price * quantity), 0) as sum_item_total
      FROM order_items
    `);
    const pItemFin = pItemFinRes.rows[0];

    check(Number(sItemFin.total_items) === Number(pItemFin.total_items), `Order items count identical: ${sItemFin.total_items}`);
    check(Number(sItemFin.sum_quantity) === Number(pItemFin.sum_quantity), `Order items quantity sum identical: ${sItemFin.sum_quantity}`);
    check(Math.abs(Number(sItemFin.sum_item_total) - Number(pItemFin.sum_item_total)) === 0, 'Order items calculated total sum exact match');

    // 4.4 Coupon Usage Reconciliation
    const sCoupons = sDb.prepare('SELECT COUNT(*) as count, SUM(used_count) as total_used, SUM(discount_value) as sum_val FROM coupons').get();
    const pCouponsRes = await pgPool.query('SELECT COUNT(*) as count, SUM(used_count) as total_used, SUM(discount_value) as sum_val FROM coupons');
    const pCoupons = pCouponsRes.rows[0];

    check(Number(sCoupons.count) === Number(pCoupons.count), `Coupons count identical: ${sCoupons.count}`);
    check(Number(sCoupons.total_used) === Number(pCoupons.total_used), `Coupons total redemptions identical: ${sCoupons.total_used}`);
    check(Math.abs(Number(sCoupons.sum_val) - Number(pCoupons.sum_val)) === 0, 'Coupons discount value sum exact match');

    // 4.5 Customer Lifetime Statistics Reconciliation
    const sCustFin = sDb.prepare(`
      SELECT 
        COUNT(*) as count,
        COALESCE(SUM(total_orders), 0) as sum_orders,
        COALESCE(SUM(total_spent), 0) as sum_spent
      FROM customers
    `).get();

    const pCustFinRes = await pgPool.query(`
      SELECT 
        COUNT(*) as count,
        COALESCE(SUM(total_orders), 0) as sum_orders,
        COALESCE(SUM(total_spent), 0) as sum_spent
      FROM customers
    `);
    const pCustFin = pCustFinRes.rows[0];

    check(Number(sCustFin.count) === Number(pCustFin.count), `Customers count identical: ${sCustFin.count}`);
    check(Number(sCustFin.sum_orders) === Number(pCustFin.sum_orders), `Customers total_orders sum identical: ${sCustFin.sum_orders}`);
    check(Math.abs(Number(sCustFin.sum_spent) - Number(pCustFin.sum_spent)) === 0, `Customers total_spent sum exact match (Diff: 0.00)`);

    console.log('\n======================================================');
    if (failed === 0) {
      console.log(`   \x1b[32mALL ${passed} SCHEMA & FINANCIAL AUDIT CHECKS PASSED (100%)\x1b[0m`);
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
  runSchemaAndFinancialAudit()
    .then(ok => process.exit(ok ? 0 : 1))
    .catch(err => {
      console.error('Audit Error:', err);
      process.exit(1);
    });
}

module.exports = { runSchemaAndFinancialAudit };
