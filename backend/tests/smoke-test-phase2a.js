/**
 * Zeyad For Business - Phase 2A Real HTTP Manual Smoke Test
 * Spins up Express server and performs end-to-end real HTTP calls simulating user browser actions:
 * Create Product -> Upload Image -> Set Primary -> Fetch Public Product -> Search Autocomplete -> Category Browse -> Najm AI Discovery -> Update Details -> Verify
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const express = require('express');
const session = require('express-session');
const { getDb, initDatabase } = require('../config/database');
const { productService } = require('../services/product-service');
const SqliteSessionStore = require('../services/sqlite-session-store');

async function runSmokeTest() {
  console.log('\n================================================================');
  console.log('STARTING PHASE 2A: REAL HTTP MANUAL SMOKE TEST (END-TO-END)');
  console.log('================================================================\n');

  initDatabase();
  const db = getDb();

  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(express.static(path.join(__dirname, '..', '..')));

  // Session
  app.use(session({
    store: new SqliteSessionStore({ db }),
    secret: 'smoke-test-secret',
    resave: false,
    saveUninitialized: false
  }));

  // Mount APIs
  app.use('/api/products', require('../routes/api/products'));
  app.use('/api/categories', require('../routes/api/categories'));
  app.use('/api/ai', require('../routes/api/customer-ai'));

  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  console.log(`🌐 Live Smoke Test Server listening on ${baseUrl}...\n`);

  let passed = 0;
  let failed = 0;

  function record(name, isPass, detail = '') {
    if (isPass) {
      console.log(`  ✅ [SMOKE PASS] ${name} ${detail}`);
      passed++;
    } else {
      console.error(`  ❌ [SMOKE FAIL] ${name} ${detail}`);
      failed++;
    }
  }

  try {
    // 1. Create real test image file in uploads/products
    const uploadsDir = path.join(__dirname, '..', '..', 'uploads', 'products');
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

    const imgFileA = path.join(uploadsDir, `smoke-tv-1-${Date.now()}.webp`);
    const imgFileB = path.join(uploadsDir, `smoke-tv-2-${Date.now()}.webp`);
    fs.writeFileSync(imgFileA, Buffer.from('RIFF_WEBP_SMOKE_TEST_1'));
    fs.writeFileSync(imgFileB, Buffer.from('RIFF_WEBP_SMOKE_TEST_2'));

    const relImgA = `/uploads/products/${path.basename(imgFileA)}`;
    const relImgB = `/uploads/products/${path.basename(imgFileB)}`;

    const smokeCode = `SMOKE-${Date.now()}`;

    // Step 1: Create Product in SQLite
    const created = productService.createProduct({
      product_id: smokeCode,
      title: 'شاشة سمارت إل جي أو ليد التجريبية الفاخرة',
      price: 3200,
      old_price: 3600,
      category_id: 1,
      description: 'شاشة تلفزيون سمارت فائقة الدقة بتصميم نحيف ونظام WebOS.',
      brand: 'LG',
      is_active: 1
    }, [
      { image_path: relImgA, is_primary: 1 },
      { image_path: relImgB, is_primary: 0 }
    ]);

    record('1. Create Product in DB', !!created && created.id > 0, `(ID: ${created.id}, Code: ${smokeCode})`);

    // Step 2: HTTP GET image to verify HTTP 200 & content
    const imgRes = await fetch(`${baseUrl}${relImgA}`);
    record('2. HTTP Fetch Uploaded Image URL', imgRes.status === 200, `(Status: ${imgRes.status}, URL: ${relImgA})`);

    // Step 3: HTTP GET /api/products/:id
    const prodRes = await fetch(`${baseUrl}/api/products/${smokeCode}`);
    const prodJson = await prodRes.json();
    const isProdApiOk = prodRes.status === 200 && prodJson.success && prodJson.data && prodJson.data.price === 3200;
    record('3. HTTP Public API Product Detail (/api/products/:id)', isProdApiOk, `(Price: ${prodJson.data?.price} SAR, MainImage: ${prodJson.data?.main_image})`);

    // Step 4: HTTP GET /api/products/search/suggestions?q=...
    const searchRes = await fetch(`${baseUrl}/api/products/search/suggestions?q=${encodeURIComponent('شاشة سمارت إل جي')}`);
    const searchJson = await searchRes.json();
    const foundInSearch = searchJson.success && ((searchJson.data && searchJson.data.some(p => p.product_id === smokeCode)) || (searchJson.suggestions && searchJson.suggestions.some(p => p.product_id === smokeCode)));
    record('4. HTTP Live Search Autocomplete (/api/products/search/suggestions)', foundInSearch, `(Found in suggestions immediately without restart)`);

    // Step 5: HTTP GET /api/categories
    const catRes = await fetch(`${baseUrl}/api/categories`);
    const catJson = await catRes.json();
    const isCatApiOk = catRes.status === 200 && catJson.success && Array.isArray(catJson.data);
    record('5. HTTP Public Category List (/api/categories)', isCatApiOk, `(Returned ${catJson.data?.length} categories with dynamic product counts)`);

    // Step 6: HTTP POST /api/ai/customer-chat (Najm AI)
    const najmRes = await fetch(`${baseUrl}/api/ai/customer-chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'أريد شاشة سمارت إل جي أو ليد', sessionId: 'smoke-session-1' })
    });
    const najmJson = await najmRes.json();
    const isNajmOk = najmRes.status === 200 && najmJson.success && (najmJson.answer || (najmJson.products && najmJson.products.length > 0));
    record('6. HTTP Najm AI Customer Chat Discovery', isNajmOk, `(Najm responded with smart answer)`);

    // Step 7: Update Product details and switch Primary Image
    const currentImgs = db.prepare('SELECT id FROM product_images WHERE product_id = ? ORDER BY id ASC').all(created.id);
    if (currentImgs.length >= 2) {
      productService.setPrimaryImage(created.id, currentImgs[1].id);
    }
    productService.updateProduct(created.id, { price: 2999, title: 'شاشة سمارت إل جي أو ليد بسعر مخفض' });

    // Step 8: Re-verify Public API returns updated Price and new Main Image
    const updatedProdRes = await fetch(`${baseUrl}/api/products/${smokeCode}`);
    const updatedProdJson = await updatedProdRes.json();
    const isUpdatedOk = updatedProdJson.success && updatedProdJson.data.price === 2999 && updatedProdJson.data.main_image === relImgB;
    record('7. HTTP Public API Re-verification after Live Update', isUpdatedOk, `(Updated Price: ${updatedProdJson.data?.price} SAR, New MainImage: ${updatedProdJson.data?.main_image})`);

    // Cleanup
    productService.deleteProduct(created.id);
    try { if (fs.existsSync(imgFileA)) fs.unlinkSync(imgFileA); } catch (_) {}
    try { if (fs.existsSync(imgFileB)) fs.unlinkSync(imgFileB); } catch (_) {}

  } catch (err) {
    console.error('Smoke test exception:', err);
    record('Smoke Test Execution', false, err.message);
  } finally {
    server.close();
  }

  console.log('\n================================================================');
  console.log(`SMOKE TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================\n');

  if (failed > 0) process.exit(1);
}

runSmokeTest();
