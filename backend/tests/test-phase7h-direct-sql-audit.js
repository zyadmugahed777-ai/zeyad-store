const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('====================================================');
console.log('🧪 Phase 7H E2E: Final Direct-SQL Classification & Elimination Audit');
console.log('====================================================\n');

let passedTests = 0;
let failedTests = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✅ PASS: ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ❌ FAIL: ${name}`);
    console.error(`     Error: ${err.message}`);
    failedTests++;
  }
}

async function asyncTest(name, fn) {
  try {
    await fn();
    console.log(`  ✅ PASS: ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ❌ FAIL: ${name}`);
    console.error(`     Error: ${err.message}`);
    failedTests++;
  }
}

function getAllJsFiles(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  for (const file of list) {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      if (!['node_modules', '.git', '.system_generated'].includes(file)) {
        results = results.concat(getAllJsFiles(filePath));
      }
    } else if (file.endsWith('.js')) {
      results.push(filePath);
    }
  }
  return results;
}

const backendDir = path.resolve(__dirname, '..');
const allBackendFiles = getAllJsFiles(backendDir);

const classified = {
  RUNTIME_PRODUCTION: [],
  RUNTIME_PERSISTENCE_ADAPTER: [],
  MAINTENANCE_UTILITY: [],
  CLI_IMPORT_TOOL: [],
  BUILD_TOOL: [],
  CODE_GENERATOR: [],
  TEST_ONLY: [],
  DOCUMENTATION_OR_COMMENT: [],
  DEAD_CODE_OR_UNUSED: []
};

// Scan and classify
for (const file of allBackendFiles) {
  const relative = path.relative(backendDir, file).split(path.sep).join('/');
  const content = fs.readFileSync(file, 'utf8');

  content.split('\n').forEach((line, idx) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) {
      if (/\b(SELECT|INSERT|UPDATE|DELETE|CREATE TABLE|ALTER TABLE|PRAGMA)\b/i.test(line)) {
        classified.DOCUMENTATION_OR_COMMENT.push({ file: relative, line: idx + 1, code: trimmed });
      }
      return;
    }

    const hasSqlPattern = /\b(db\.prepare|db\.exec|db\.run|db\.get|db\.all|db\.transaction|getDb\(\)|prepare\(|exec\(|better-sqlite3)\b/.test(line);
    if (!hasSqlPattern) return;

    if (relative.startsWith('tests/') || relative.startsWith('test_') || relative.includes('test')) {
      classified.TEST_ONLY.push({ file: relative, line: idx + 1, code: trimmed });
    } else if (relative.startsWith('repositories/') || relative === 'config/database.js' || relative.startsWith('database/')) {
      classified.RUNTIME_PERSISTENCE_ADAPTER.push({ file: relative, line: idx + 1, code: trimmed });
    } else if (relative.startsWith('utils/generate_') || relative.startsWith('scripts/generate_')) {
      classified.CODE_GENERATOR.push({ file: relative, line: idx + 1, code: trimmed });
    } else if (relative === 'utils/import-products.js' || relative.startsWith('scripts/import_') || relative === 'extract_categories.js') {
      classified.CLI_IMPORT_TOOL.push({ file: relative, line: idx + 1, code: trimmed });
    } else if (relative === 'utils/sync-frontend.js' || relative === 'utils/sitemap-generator.js') {
      classified.BUILD_TOOL.push({ file: relative, line: idx + 1, code: trimmed });
    } else if (relative === 'utils/repair-images.js' || relative === 'utils/order-number.js' || relative === 'update_db.js' || relative.startsWith('run_') || relative === 'migrate.js' || relative === 'fix_role_id.js' || relative.startsWith('seed_') || relative.startsWith('scripts/')) {
      classified.MAINTENANCE_UTILITY.push({ file: relative, line: idx + 1, code: trimmed });
    } else {
      classified.RUNTIME_PRODUCTION.push({ file: relative, line: idx + 1, code: trimmed });
    }
  });
}

(async () => {
  // Test 1: Absolute 0 Direct SQL in RUNTIME_PRODUCTION
  test('Audit 1: RUNTIME_PRODUCTION code contains exactly 0 direct SQL calls', () => {
    if (classified.RUNTIME_PRODUCTION.length > 0) {
      console.error('Found unclassified or runtime direct SQL in:', classified.RUNTIME_PRODUCTION);
    }
    assert.strictEqual(classified.RUNTIME_PRODUCTION.length, 0, `Expected 0 runtime production SQL calls, found ${classified.RUNTIME_PRODUCTION.length}`);
  });

  // Test 2: Verify all persistence SQL is strictly within approved adapter layer
  test('Audit 2: All runtime persistence SQL belongs to backend/repositories/ or config/database.js', () => {
    assert.ok(classified.RUNTIME_PERSISTENCE_ADAPTER.length > 0, 'Persistence adapters should contain SQL implementations');
    for (const item of classified.RUNTIME_PERSISTENCE_ADAPTER) {
      assert.ok(
        item.file.startsWith('repositories/') || item.file === 'config/database.js',
        `Unexpected persistence adapter file: ${item.file}`
      );
    }
  });

  // Test 3: Verify Code Generators are isolated and non-runtime
  test('Audit 3: Code generators are isolated to utils/generate_*.js', () => {
    for (const item of classified.CODE_GENERATOR) {
      assert.ok(item.file.startsWith('utils/generate_'), `Non-generator categorized as generator: ${item.file}`);
    }
  });

  // Test 4: Verify test suites are strictly in test scope
  test('Audit 4: TEST_ONLY SQL is isolated from runtime deployment', () => {
    for (const item of classified.TEST_ONLY) {
      assert.ok(
        item.file.startsWith('tests/') || item.file.startsWith('test_'),
        `Non-test file categorized as test: ${item.file}`
      );
    }
  });

  // Test 5: Verify AI Customer Tools run cleanly through Repository layer
  await asyncTest('Audit 5: Customer AI tools execute properly via Repository without Direct SQL', async () => {
    const { executeCustomerTool } = require('../services/ai/customer-tools');
    
    // Test categories tool
    const catRes = await executeCustomerTool('get_categories', {});
    assert.strictEqual(catRes.success, true);
    assert.ok(Array.isArray(catRes.categories));

    // Test search tool
    const searchRes = await executeCustomerTool('search_products', { query: 'غسالة' });
    assert.strictEqual(searchRes.success, true);
    assert.ok(Array.isArray(searchRes.products));

    // Test store info tool
    const infoRes = await executeCustomerTool('get_store_information', {});
    assert.strictEqual(infoRes.success, true);
    assert.ok(infoRes.storeName);
  });

  // Test 6: Verify Admin AI Tools run cleanly through Repository layer
  await asyncTest('Audit 6: Admin AI tools execute properly via Repository without Direct SQL', async () => {
    const { getStoreOverview, getSalesSummary, getInventorySummary } = require('../services/ai/tools');
    
    const overview = getStoreOverview();
    assert.ok(overview.products >= 0);

    const sales = getSalesSummary({ period: '30d' });
    assert.ok(sales.orders_count >= 0);

    const inventory = getInventorySummary();
    assert.ok(inventory.totalProducts >= 0);
  });

  // Test 7: Verify Admin AI Overview endpoint logic runs cleanly via Repository
  test('Audit 7: Admin AI Overview stats aggregated via canonical repositories', () => {
    const { getRepositories } = require('../repositories');
    const repos = getRepositories();

    const totalConversations = repos.ai.najmConversations.countTotal();
    const totalMessages = repos.ai.najmConversations.countTotalMessages();
    const totalRequests = repos.ai.najmRequests.countTotal();
    const pendingRequests = repos.ai.najmRequests.countByStatus('pending');
    const assistedOrders = repos.ai.audit.countActionAudits('confirm_order', 'success');
    const cartAdditions = repos.ai.audit.countActionAudits('add_to_cart');
    const topProducts = repos.ai.audit.getTopActionTargets('add_to_cart', 5);

    assert.ok(typeof totalConversations === 'number');
    assert.ok(typeof totalMessages === 'number');
    assert.ok(typeof totalRequests === 'number');
    assert.ok(typeof pendingRequests === 'number');
    assert.ok(typeof assistedOrders === 'number');
    assert.ok(typeof cartAdditions === 'number');
    assert.ok(Array.isArray(topProducts));
  });

  console.log('\n====================================================');
  console.log(`Audit Summary: ${passedTests} passed, ${failedTests} failed`);
  console.log('====================================================\n');

  if (failedTests > 0) {
    process.exit(1);
  } else {
    console.log('🎉 PHASE 7H AUDIT PASSED: 0 DIRECT SQL IN RUNTIME PRODUCTION CODE!');
  }
})();
