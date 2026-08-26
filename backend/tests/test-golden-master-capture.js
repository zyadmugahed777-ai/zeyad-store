/**
 * Zeyad For Business — Golden Master Baseline Capture
 * 
 * This script captures the current state of all critical API responses
 * and database counts as a "Golden Master" snapshot.
 * 
 * PURPOSE:
 * - Run BEFORE any Repository Layer refactoring
 * - Run AFTER each Batch to compare
 * - Any difference = STOP immediately
 * 
 * CAPTURES:
 * - Database row counts for all 68 tables
 * - Financial checksums (SUM of order totals)
 * - Settings key-value pairs
 * - Category tree structure
 * - Sample product data shapes
 * - Sample order data shapes
 * 
 * OUTPUT: JSON file at tests/golden-master-baseline.json
 * 
 * USAGE:
 *   node tests/test-golden-master-capture.js          → Capture baseline
 *   node tests/test-golden-master-capture.js --verify  → Compare against baseline
 */

const { getDb } = require('../config/database');
const fs = require('fs');
const path = require('path');

const BASELINE_PATH = path.join(__dirname, 'golden-master-baseline.json');
const db = getDb();

function captureBaseline() {
  const baseline = {};

  // =============================================
  // 1. Table Row Counts
  // =============================================
  console.log('Capturing table row counts...');
  const tables = db.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
  ).all().map(t => t.name);

  baseline.tableCounts = {};
  for (const table of tables) {
    try {
      baseline.tableCounts[table] = db.prepare(`SELECT COUNT(*) as c FROM "${table}"`).get().c;
    } catch (e) {
      baseline.tableCounts[table] = `ERROR: ${e.message}`;
    }
  }
  console.log(`  Captured ${Object.keys(baseline.tableCounts).length} tables`);

  // =============================================
  // 2. Financial Checksums
  // =============================================
  console.log('Capturing financial checksums...');
  baseline.financials = {};
  try {
    const orderSums = db.prepare(`
      SELECT 
        COUNT(*) as order_count,
        COALESCE(SUM(subtotal), 0) as sum_subtotal,
        COALESCE(SUM(total), 0) as sum_total,
        COALESCE(SUM(discount), 0) as sum_discount,
        COALESCE(SUM(shipping_fee), 0) as sum_shipping,
        COALESCE(SUM(installation_fee), 0) as sum_installation,
        COALESCE(SUM(subtotal_sar), 0) as sum_subtotal_sar,
        COALESCE(SUM(total_sar), 0) as sum_total_sar
      FROM orders
    `).get();
    baseline.financials.orders = orderSums;
  } catch (e) {
    baseline.financials.orders = { error: e.message };
  }

  try {
    const paymentSums = db.prepare(`
      SELECT 
        COUNT(*) as payment_count,
        COALESCE(SUM(amount), 0) as sum_amount
      FROM payments
    `).get();
    baseline.financials.payments = paymentSums;
  } catch (e) {
    baseline.financials.payments = { error: e.message };
  }

  // =============================================
  // 3. Settings Snapshot
  // =============================================
  console.log('Capturing settings...');
  baseline.settings = {};
  const settings = db.prepare('SELECT key, value, type, group_name FROM settings ORDER BY key').all();
  for (const s of settings) {
    baseline.settings[s.key] = { value: s.value, type: s.type, group: s.group_name };
  }

  // =============================================
  // 4. Category Structure
  // =============================================
  console.log('Capturing categories...');
  baseline.categories = db.prepare(
    'SELECT id, name_ar, slug, parent_id, department_id, is_active, sort_order FROM categories ORDER BY id'
  ).all();

  // =============================================
  // 5. Departments
  // =============================================
  console.log('Capturing departments...');
  baseline.departments = db.prepare(
    'SELECT id, name_ar, slug, is_active, sort_order FROM departments ORDER BY id'
  ).all();

  // =============================================
  // 6. Sample Product Shape (first 3)
  // =============================================
  console.log('Capturing product samples...');
  const sampleProducts = db.prepare(
    'SELECT * FROM products WHERE is_active = 1 ORDER BY id LIMIT 3'
  ).all();
  baseline.sampleProducts = sampleProducts.map(p => {
    // Capture the SHAPE (column names + types) not just values
    const shape = {};
    for (const [key, val] of Object.entries(p)) {
      shape[key] = { type: typeof val, isNull: val === null };
    }
    return { id: p.id, product_id: p.product_id, title: p.title, shape };
  });

  // =============================================
  // 7. Sample Order Shape (first 3)
  // =============================================
  console.log('Capturing order samples...');
  const sampleOrders = db.prepare(
    'SELECT * FROM orders ORDER BY id LIMIT 3'
  ).all();
  baseline.sampleOrders = sampleOrders.map(o => {
    const shape = {};
    for (const [key, val] of Object.entries(o)) {
      shape[key] = { type: typeof val, isNull: val === null };
    }
    return { id: o.id, order_id: o.order_id, status: o.status, total: o.total, shape };
  });

  // =============================================
  // 8. Coupon State
  // =============================================
  console.log('Capturing coupons...');
  baseline.couponStats = db.prepare(`
    SELECT 
      COUNT(*) as total,
      SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) as active,
      SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END) as inactive
    FROM coupons
  `).get();

  // =============================================
  // 9. Index Count
  // =============================================
  console.log('Capturing indexes...');
  baseline.indexCount = db.prepare(
    "SELECT COUNT(*) as c FROM sqlite_master WHERE type='index'"
  ).get().c;

  // =============================================
  // 10. Foreign Key Integrity
  // =============================================
  console.log('Checking foreign key integrity...');
  try {
    const fkCheck = db.pragma('foreign_key_check');
    baseline.foreignKeyViolations = fkCheck.length;
  } catch (e) {
    baseline.foreignKeyViolations = `ERROR: ${e.message}`;
  }

  // =============================================
  // 11. Roles & Permissions
  // =============================================
  console.log('Capturing roles...');
  baseline.roles = db.prepare('SELECT id, name, description FROM roles ORDER BY id').all();
  baseline.permissionCount = db.prepare('SELECT COUNT(*) as c FROM role_permissions').get().c;

  // =============================================
  // Metadata
  // =============================================
  baseline.capturedAt = new Date().toISOString();
  baseline.nodeVersion = process.version;
  baseline.sqliteVersion = db.prepare('SELECT sqlite_version() as v').get().v;

  return baseline;
}

function verifyAgainstBaseline() {
  if (!fs.existsSync(BASELINE_PATH)) {
    console.error('ERROR: No baseline file found at', BASELINE_PATH);
    console.error('Run without --verify first to capture baseline.');
    process.exit(1);
  }

  const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
  const current = captureBaseline();

  let passed = 0;
  let failed = 0;

  function check(label, expected, actual) {
    if (JSON.stringify(expected) === JSON.stringify(actual)) {
      console.log(`  \x1b[32m✔ PASS\x1b[0m: ${label}`);
      passed++;
    } else {
      console.error(`  \x1b[31m✖ FAIL\x1b[0m: ${label}`);
      console.error(`    Expected: ${JSON.stringify(expected)}`);
      console.error(`    Actual:   ${JSON.stringify(actual)}`);
      failed++;
    }
  }

  console.log('\n======================================================');
  console.log('   GOLDEN MASTER VERIFICATION');
  console.log('======================================================\n');

  // Compare table counts
  console.log('--- Table Row Counts ---');
  for (const [table, count] of Object.entries(baseline.tableCounts)) {
    // Allow session/cart/guest counts to change (they're dynamic)
    if (['sessions', 'guest_sessions', 'carts', 'cart_items'].includes(table)) {
      console.log(`  ⏭ SKIP (dynamic): ${table}`);
      continue;
    }
    check(`${table} count`, count, current.tableCounts[table]);
  }

  // Compare financial checksums
  console.log('\n--- Financial Checksums ---');
  check('Order sums', baseline.financials.orders, current.financials.orders);
  check('Payment sums', baseline.financials.payments, current.financials.payments);

  // Compare settings
  console.log('\n--- Settings ---');
  check('Settings count', Object.keys(baseline.settings).length, Object.keys(current.settings).length);
  for (const key of Object.keys(baseline.settings)) {
    check(`Setting: ${key}`, baseline.settings[key], current.settings[key]);
  }

  // Compare categories
  console.log('\n--- Categories ---');
  check('Category count', baseline.categories.length, current.categories.length);

  // Compare departments
  console.log('\n--- Departments ---');
  check('Department count', baseline.departments.length, current.departments.length);

  // Compare product shapes
  console.log('\n--- Product Shape ---');
  for (let i = 0; i < baseline.sampleProducts.length; i++) {
    const bShape = Object.keys(baseline.sampleProducts[i].shape);
    const cShape = Object.keys(current.sampleProducts[i].shape);
    check(`Product ${baseline.sampleProducts[i].id} columns`, bShape, cShape);
  }

  // Compare order shapes
  console.log('\n--- Order Shape ---');
  for (let i = 0; i < baseline.sampleOrders.length; i++) {
    const bShape = Object.keys(baseline.sampleOrders[i].shape);
    const cShape = Object.keys(current.sampleOrders[i].shape);
    check(`Order ${baseline.sampleOrders[i].id} columns`, bShape, cShape);
  }

  // Compare coupons
  console.log('\n--- Coupons ---');
  check('Coupon stats', baseline.couponStats, current.couponStats);

  // Compare integrity
  console.log('\n--- Integrity ---');
  check('Index count', baseline.indexCount, current.indexCount);
  check('FK violations', baseline.foreignKeyViolations, current.foreignKeyViolations);
  check('Roles', baseline.roles, current.roles);
  check('Permission count', baseline.permissionCount, current.permissionCount);

  // Summary
  console.log('\n======================================================');
  if (failed === 0) {
    console.log(`   \x1b[32mALL ${passed} CHECKS PASSED\x1b[0m`);
    console.log(`   Golden Master: IDENTICAL`);
  } else {
    console.log(`   \x1b[31m${failed} CHECKS FAILED\x1b[0m out of ${passed + failed}`);
    console.log(`   Golden Master: MISMATCH — STOP AND INVESTIGATE`);
  }
  console.log('======================================================\n');

  if (require.main === module) {
    process.exit(failed > 0 ? 1 : 0);
  }
  return failed === 0;
}

// =============================================
// MAIN
// =============================================
if (require.main === module) {
  const isVerify = process.argv.includes('--verify');

  if (isVerify) {
    verifyAgainstBaseline();
  } else {
    console.log('\n======================================================');
    console.log('   GOLDEN MASTER BASELINE CAPTURE');
    console.log('======================================================\n');

    const baseline = captureBaseline();

    fs.writeFileSync(BASELINE_PATH, JSON.stringify(baseline, null, 2), 'utf8');
    console.log(`\nBaseline saved to: ${BASELINE_PATH}`);
    console.log(`Tables: ${Object.keys(baseline.tableCounts).length}`);
    console.log(`Settings: ${Object.keys(baseline.settings).length}`);
    console.log(`Categories: ${baseline.categories.length}`);
    console.log(`FK violations: ${baseline.foreignKeyViolations}`);
    console.log(`Captured at: ${baseline.capturedAt}`);
    console.log('\nRun with --verify flag after changes to compare.');
  }
}

module.exports = { captureBaseline, verifyAgainstBaseline };
