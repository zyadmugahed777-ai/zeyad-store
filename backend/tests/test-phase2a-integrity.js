/**
 * Zeyad For Business - Phase 2A Comprehensive Content & Image Integrity Test Suite
 * Covers the 17-step full product lifecycle scenario, Primary Image engine,
 * Dynamic Category Counts, Cache Consistency, Najm Lookup, and Zero-Restart Reflection.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { getDb, initDatabase } = require('../config/database');
const { productService } = require('../services/product-service');
const { searchProductsHybrid } = require('../services/ai/hybrid-search');

async function runPhase2ATests() {
  console.log('\n================================================================');
  console.log('STARTING PHASE 2A: PRODUCT & CATEGORY CONTENT INTEGRITY TESTS');
  console.log('================================================================\n');

  const db = initDatabase();
  let passedCount = 0;
  let failedCount = 0;

  function test(name, fn) {
    try {
      fn();
      console.log(`  [PASS] ${name}`);
      passedCount++;
    } catch (err) {
      console.error(`  [FAIL] ${name}`);
      console.error('    Error:', err.message);
      failedCount++;
    }
  }

  async function testAsync(name, fn) {
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
      passedCount++;
    } catch (err) {
      console.error(`  [FAIL] ${name}`);
      console.error('    Error:', err.message);
      failedCount++;
    }
  }

  // Find two existing categories for testing
  const categories = db.prepare('SELECT id, name_ar, slug FROM categories WHERE is_active = 1 LIMIT 2').all();
  assert.ok(categories.length >= 2, 'Need at least 2 categories in database');
  const catA = categories[0];
  const catB = categories[1];

  const initialCatACount = db.prepare(`
    SELECT COUNT(*) as c FROM products WHERE category_id = ? AND is_active = 1 AND (is_archived = 0 OR is_archived IS NULL)
  `).get(catA.id).c;

  const initialCatBCount = db.prepare(`
    SELECT COUNT(*) as c FROM products WHERE category_id = ? AND is_active = 1 AND (is_archived = 0 OR is_archived IS NULL)
  `).get(catB.id).c;

  console.log(`  [Setup] Category A: "${catA.name_ar}" (ID: ${catA.id}, Initial Count: ${initialCatACount})`);
  console.log(`  [Setup] Category B: "${catB.name_ar}" (ID: ${catB.id}, Initial Count: ${initialCatBCount})`);

  let testProduct = null;
  const testProdCode = `P2A-TEST-${Date.now()}`;
  let uploadedImagePaths = [];

  // Create real test image files on disk in uploads/products
  const uploadsDir = path.join(__dirname, '..', '..', 'uploads', 'products');
  if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

  const dummyImage1 = path.join(uploadsDir, `test-img-1-${Date.now()}.webp`);
  const dummyImage2 = path.join(uploadsDir, `test-img-2-${Date.now()}.webp`);
  const dummyImage3 = path.join(uploadsDir, `test-img-3-${Date.now()}.webp`);

  fs.writeFileSync(dummyImage1, Buffer.from('RIFF....WEBPVP8 ...fake image data 1...'));
  fs.writeFileSync(dummyImage2, Buffer.from('RIFF....WEBPVP8 ...fake image data 2...'));
  fs.writeFileSync(dummyImage3, Buffer.from('RIFF....WEBPVP8 ...fake image data 3...'));

  const relImg1 = `/uploads/products/${path.basename(dummyImage1)}`;
  const relImg2 = `/uploads/products/${path.basename(dummyImage2)}`;
  const relImg3 = `/uploads/products/${path.basename(dummyImage3)}`;
  uploadedImagePaths = [relImg1, relImg2, relImg3];

  // ----------------------------------------------------
  // STEP 1 & 2: Product Create with 3 Uploaded Images
  // ----------------------------------------------------
  console.log('\n--- Step 1 & 2: Product Create with Multi-Image Upload ---');

  test('1. Create Product in SQLite with 3 Images', () => {
    testProduct = productService.createProduct({
      product_id: testProdCode,
      category_id: catA.id,
      title: 'شاشة سامسونج كيو ليد الذكية فئة الاختبار الشامل',
      name_en: 'Samsung QLED Smart TV Phase 2A Test Model',
      description: 'شاشة بدقة 4K فائقة الوضوح مع دعم تقنيات الذكاء الاصطناعي والصوت المحيطي ونظام توفير الطاقة.',
      short_description: 'شاشة ذكية 4K فائقة الوضوح',
      price: 2400,
      old_price: 2800,
      sku: `SKU-${testProdCode}`,
      barcode: '8806091234567',
      brand: 'سامسونج',
      origin: 'فيتنام',
      warranty: 'سنتان شامل الصيانة',
      shipping: 'شحن سريع لجميع المحافظات',
      delivery_time: '24-48 ساعة',
      installation: 1,
      is_active: 1,
      stock_quantity: 15,
      stock_status: 'in_stock'
    }, [
      { image_path: relImg1, is_primary: 1 },
      { image_path: relImg2, is_primary: 0 },
      { image_path: relImg3, is_primary: 0 }
    ], [
      { label: 'المقاس', value: '65 بوصة' },
      { label: 'الدقة', value: '4K Ultra HD' }
    ], [
      { q: 'هل تشمل القاعدة الجدارية؟', a: 'نعم تشمل قاعدة جدارية مجاناً' }
    ]);

    assert.ok(testProduct, 'Product must be created');
    assert.strictEqual(testProduct.product_id, testProdCode);
    assert.strictEqual(testProduct.price, 2400);
    assert.strictEqual(testProduct.images.length, 3);
    assert.strictEqual(testProduct.main_image, relImg1);
  });

  // ----------------------------------------------------
  // STEP 3: Primary Image Verification
  // ----------------------------------------------------
  console.log('\n--- Step 3: Primary Image Logic in DB & Service ---');

  test('2. Verify is_primary = 1 for Main Image and 0 for Others', () => {
    const dbImages = db.prepare('SELECT * FROM product_images WHERE product_id = ? ORDER BY sort_order ASC').all(testProduct.id);
    assert.strictEqual(dbImages.length, 3);
    assert.strictEqual(dbImages[0].is_primary, 1);
    assert.strictEqual(dbImages[1].is_primary, 0);
    assert.strictEqual(dbImages[2].is_primary, 0);
    assert.strictEqual(dbImages[0].image_path, relImg1);
  });

  // ----------------------------------------------------
  // STEP 4: Immediate SQLite & Static Cache Read
  // ----------------------------------------------------
  console.log('\n--- Step 4: Zero-Restart Persistence & Static Cache Sync ---');

  test('3. Immediate Read from SQLite & Static Cache Match', () => {
    const fetched = productService.getProductById(testProduct.id);
    assert.strictEqual(fetched.title, 'شاشة سامسونج كيو ليد الذكية فئة الاختبار الشامل');
    assert.strictEqual(fetched.category_id, catA.id);

    // Verify static cache file products_db.json
    const cachePath = path.join(__dirname, '..', '..', 'products_db.json');
    const cache = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    const cachedItem = cache.find(p => p.id === testProduct.id || p.product_id === testProdCode);
    assert.ok(cachedItem, 'Product must be present in static cache without server restart');
    assert.strictEqual(Number(cachedItem.price), 2400);
    assert.strictEqual(cachedItem.main_image, relImg1);
  });

  // ----------------------------------------------------
  // STEP 5: Update Product Price, Description & Category
  // ----------------------------------------------------
  console.log('\n--- Step 5: Update Product Details & Category Switch ---');

  test('4. Update Price, Description, and Category Switch to Cat B', () => {
    const updated = productService.updateProduct(testProduct.id, {
      title: 'شاشة سامسونج كيو ليد المحدثة بالكامل',
      price: 2250,
      old_price: 2700,
      category_id: catB.id,
      description: 'تم تحديث الوصف بإضافة ميزة التحكم الصوتي باللغة العربية.',
      brand: 'سامسونج العالمية'
    });

    assert.strictEqual(updated.price, 2250);
    assert.strictEqual(updated.category_id, catB.id);
    assert.strictEqual(updated.brand, 'سامسونج العالمية');

    // Verify in SQLite directly
    const directDb = db.prepare('SELECT price, category_id, title FROM products WHERE id = ?').get(testProduct.id);
    assert.strictEqual(directDb.price, 2250);
    assert.strictEqual(directDb.category_id, catB.id);
  });

  // ----------------------------------------------------
  // STEP 6: Public API Verification
  // ----------------------------------------------------
  console.log('\n--- Step 6: Public API Data Contract Verification ---');

  test('5. Public API contract for Single Product & List', () => {
    const apiProduct = productService.getProductById(testProduct.id);
    assert.ok(apiProduct.id);
    assert.ok(apiProduct.product_id);
    assert.ok(apiProduct.title);
    assert.strictEqual(typeof apiProduct.price, 'number');
    assert.ok(apiProduct.main_image.startsWith('/'));
    assert.ok(Array.isArray(apiProduct.images));
    assert.ok(Array.isArray(apiProduct.gallery));
    assert.ok(Array.isArray(apiProduct.specs));
    assert.ok(Array.isArray(apiProduct.faqs));
  });

  // ----------------------------------------------------
  // STEP 7: Instant Search Reflection
  // ----------------------------------------------------
  console.log('\n--- Step 7: Instant Search Reflection without Restart ---');

  test('6. Search by new title finds product immediately', () => {
    const searchRes = productService.listProducts({ search: 'سامسونج المحدثة' }, { page: 1, limit: 10 });
    assert.ok(searchRes.products.length > 0, 'Search should immediately find updated title');
    const found = searchRes.products.some(p => p.id === testProduct.id || p.product_id === testProdCode);
    assert.ok(found, 'Updated product must appear in search results');
  });

  // ----------------------------------------------------
  // STEP 8: Dynamic Category Product Counts
  // ----------------------------------------------------
  console.log('\n--- Step 8: Dynamic Category Product Counts in DB ---');

  test('7. Category counts dynamically update after Category Switch', () => {
    const newCatACount = db.prepare(`
      SELECT COUNT(*) as c FROM products WHERE category_id = ? AND is_active = 1 AND (is_archived = 0 OR is_archived IS NULL)
    `).get(catA.id).c;

    const newCatBCount = db.prepare(`
      SELECT COUNT(*) as c FROM products WHERE category_id = ? AND is_active = 1 AND (is_archived = 0 OR is_archived IS NULL)
    `).get(catB.id).c;

    assert.strictEqual(newCatACount, initialCatACount, 'Category A count must return to initial');
    assert.strictEqual(newCatBCount, initialCatBCount + 1, 'Category B count must increase by 1');
  });

  test('8. Deactivating Product decreases Category Active Count', () => {
    productService.updateProduct(testProduct.id, { is_active: 0 });
    
    const catBActiveCount = db.prepare(`
      SELECT COUNT(*) as c FROM products WHERE category_id = ? AND is_active = 1 AND (is_archived = 0 OR is_archived IS NULL)
    `).get(catB.id).c;

    assert.strictEqual(catBActiveCount, initialCatBCount, 'Inactive product must not be counted in active category count');

    // Reactivate for remaining tests
    productService.updateProduct(testProduct.id, { is_active: 1 });
  });

  // ----------------------------------------------------
  // STEP 9: Najm AI Product Lookup
  // ----------------------------------------------------
  console.log('\n--- Step 9: Najm AI Assistant Product Discovery ---');

  test('9. Najm queries SQLite and finds the test product', () => {
    const najmResults = searchProductsHybrid(db, 'سامسونج المحدثة', { maxPrice: null, minPrice: null, sort: null });
    assert.ok(najmResults.length > 0, 'Najm hybrid search must discover product in DB');
    const matched = najmResults.some(p => p.id === testProduct.id || p.product_id === testProdCode);
    assert.ok(matched, 'Najm must find the specific test product');
  });

  // ----------------------------------------------------
  // STEP 10: Change Primary Image
  // ----------------------------------------------------
  console.log('\n--- Step 10: Change Primary Image (setPrimaryImage) ---');

  test('10. Switch Primary Image to Image 2 and verify API & DB', () => {
    const currentImages = db.prepare('SELECT id, image_path FROM product_images WHERE product_id = ? ORDER BY sort_order ASC').all(testProduct.id);
    const secondImgId = currentImages[1].id;

    const afterSet = productService.setPrimaryImage(testProduct.id, secondImgId);
    assert.strictEqual(afterSet.main_image, relImg2, 'Main image must now be image 2');

    const checkDb = db.prepare('SELECT id, image_path, is_primary FROM product_images WHERE product_id = ? ORDER BY is_primary DESC').all(testProduct.id);
    assert.strictEqual(checkDb[0].id, secondImgId);
    assert.strictEqual(checkDb[0].is_primary, 1);
    assert.strictEqual(checkDb[1].is_primary, 0);
  });

  // ----------------------------------------------------
  // STEP 11: Delete Secondary Image
  // ----------------------------------------------------
  console.log('\n--- Step 11: Safe Secondary Image Deletion ---');

  test('11. Delete Secondary Image (Image 3) and verify physical file removal', () => {
    const currentImages = db.prepare('SELECT id, image_path FROM product_images WHERE product_id = ? ORDER BY is_primary ASC').all(testProduct.id);
    const nonPrimaryImg = currentImages[0]; // Is not primary

    productService.deleteProductImage(testProduct.id, nonPrimaryImg.id);

    const remaining = db.prepare('SELECT * FROM product_images WHERE product_id = ?').all(testProduct.id);
    assert.strictEqual(remaining.length, 2, 'Product must now have 2 images');

    // Verify physical file was unlinked
    const expectedDeletedFile = path.join(__dirname, '..', '..', nonPrimaryImg.image_path.replace(/^\//, ''));
    assert.strictEqual(fs.existsSync(expectedDeletedFile), false, 'Physical uploaded image file must be safely deleted');
  });

  // ----------------------------------------------------
  // STEP 12: Delete Primary Image (Auto-Fallback)
  // ----------------------------------------------------
  console.log('\n--- Step 12: Delete Primary Image with Auto-Promotion ---');

  test('12. Deleting current Primary Image auto-promotes remaining image', () => {
    const currentPrimary = db.prepare('SELECT id, image_path FROM product_images WHERE product_id = ? AND is_primary = 1').get(testProduct.id);
    
    productService.deleteProductImage(testProduct.id, currentPrimary.id);

    const remaining = db.prepare('SELECT * FROM product_images WHERE product_id = ?').all(testProduct.id);
    assert.strictEqual(remaining.length, 1, 'Product must now have 1 image remaining');
    assert.strictEqual(remaining[0].is_primary, 1, 'Remaining image must be automatically promoted to primary');

    const fetched = productService.getProductById(testProduct.id);
    assert.strictEqual(fetched.main_image, remaining[0].image_path, 'Product main_image must point to promoted image');
  });

  // ----------------------------------------------------
  // STEP 13: Cache Consistency Check
  // ----------------------------------------------------
  console.log('\n--- Step 13: SQLite vs Static Cache Consistency Verification ---');

  test('13. Full Cache Consistency Verification (DB <-> products_db.json)', () => {
    const report = productService.verifyCacheConsistency();
    assert.strictEqual(report.isConsistent, true, `Cache must be 100% consistent with DB. Discrepancies: ${JSON.stringify(report.discrepancies)}`);
    assert.ok(report.dbCount > 0);
  });

  // ----------------------------------------------------
  // STEP 14: HTTP Image Availability & Path Normalization
  // ----------------------------------------------------
  console.log('\n--- Step 14: Image Path Normalization & Integrity ---');

  test('14. Image paths are clean and standard (/uploads/products/...)', () => {
    const allImages = db.prepare('SELECT image_path FROM product_images LIMIT 100').all();
    for (const img of allImages) {
      const p = img.image_path;
      assert.ok(!p.startsWith('C:'), 'No Windows absolute paths allowed in DB');
      assert.ok(!p.includes('/uploads/assets/'), 'No malformed /uploads/assets/ paths');
      assert.ok(p.startsWith('/') || p.startsWith('http') || p.startsWith('data:'), `Image path must start with / or http: ${p}`);
    }
  });

  // ----------------------------------------------------
  // STEP 15: Light / Dark Mode Style Safety
  // ----------------------------------------------------
  console.log('\n--- Step 15: Dark / Light Mode Image Rendering Safety ---');

  test('15. Dark Mode CSS does not hide or invert product photos', () => {
    const polishCss = fs.readFileSync(path.join(__dirname, '..', '..', 'production-polish.css'), 'utf8');
    assert.ok(!polishCss.includes('[data-theme="dark"] img { display: none'), 'Images must not be hidden in Dark Mode');
    assert.ok(!polishCss.includes('[data-theme="dark"] img { opacity: 0'), 'Images must not have zero opacity in Dark Mode');
  });

  // ----------------------------------------------------
  // STEP 16: Product Editor Resilience
  // ----------------------------------------------------
  console.log('\n--- Step 16: Product Editor Resilience (0 Images & Corrupt Data) ---');

  test('16. Zero-image product returns safe placeholder and does not crash', () => {
    const lastImg = db.prepare('SELECT id FROM product_images WHERE product_id = ?').get(testProduct.id);
    if (lastImg) {
      productService.deleteProductImage(testProduct.id, lastImg.id);
    }

    const noImgProduct = productService.getProductById(testProduct.id);
    assert.strictEqual(noImgProduct.images.length, 0);
    assert.strictEqual(noImgProduct.main_image, '/assets/placeholder.svg', 'Zero images must return neutral placeholder');
    assert.strictEqual(noImgProduct.gallery[0], '/assets/placeholder.svg');
  });

  // ----------------------------------------------------
  // STEP 17: Restart Persistence Simulation
  // ----------------------------------------------------
  console.log('\n--- Step 17: Server Restart Persistence Simulation ---');

  test('17. Invalidate all RAM caches and reload from SQLite disk', () => {
    productService.invalidateSearchCache();

    const diskProduct = productService.getProductById(testProduct.id);
    assert.strictEqual(diskProduct.title, 'شاشة سامسونج كيو ليد المحدثة بالكامل');
    assert.strictEqual(diskProduct.price, 2250);
    assert.strictEqual(diskProduct.category_id, catB.id);

    const searchAfterRestart = productService.listProducts({ search: 'سامسونج' }, { page: 1, limit: 5 });
    assert.ok(searchAfterRestart.products.length > 0);
  });

  // Cleanup test product
  productService.deleteProduct(testProduct.id);

  console.log('\n================================================================');
  console.log(`PHASE 2A TEST SUMMARY: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log('================================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runPhase2ATests().catch(err => {
  console.error('Fatal Phase 2A test error:', err);
  process.exit(1);
});
