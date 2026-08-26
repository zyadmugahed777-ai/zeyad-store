/**
 * Comprehensive Priority Fix Test Suite
 * Tests Theme, Header, Drawer Site Map, Najm Integration, Uploads, Products, Cart, Viewports.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

async function runTests() {
  console.log('====================================================');
  console.log('🧪 RUNNING PRIORITY FIX COMPREHENSIVE VERIFICATION');
  console.log('====================================================');

  // Group 1: Centralized Theme Architecture & CSS Variables
  console.log('--- Group 1: Centralized Theme Architecture & CSS Variables ---');
  const stylesCss = fs.readFileSync(path.resolve('styles.css'), 'utf8');
  assert(stylesCss.includes('--bg-primary') && stylesCss.includes('--bg-card') && stylesCss.includes('--text-primary'), 'styles.css defines centralized CSS variables in :root');
  assert(stylesCss.includes(':root[data-theme="dark"]') && stylesCss.includes('--bg-card: #142019'), 'styles.css defines dark mode CSS variables');

  const themeJs = fs.readFileSync(path.resolve('assets/js/core/theme.js'), 'utf8');
  assert(themeJs.includes("data-theme', isDark ? 'dark' : 'light'"), 'theme.js explicitly sets data-theme to light/dark');
  assert(themeJs.includes('zfb-theme-change'), 'theme.js broadcasts zfb-theme-change event');
  assert(themeJs.includes('localStorage.setItem(THEME_KEY'), 'theme.js persists selected theme in localStorage');

  const prodPolishCss = fs.readFileSync(path.resolve('production-polish.css'), 'utf8');
  assert(prodPolishCss.includes('[data-theme="dark"] .order-summary') && prodPolishCss.includes('.cart-item'), 'production-polish.css covers .order-summary and .cart-item in dark mode');
  assert(prodPolishCss.includes('[data-theme="dark"] .btn-checkout') && prodPolishCss.includes('.btn-continue-shopping'), 'production-polish.css covers checkout and continue-shopping buttons in dark mode');
  assert(prodPolishCss.includes('[data-theme="dark"] .cart-reservation') && prodPolishCss.includes('.shipping-info'), 'production-polish.css covers reservation and shipping-info cards in dark mode');
  assert(prodPolishCss.includes('[data-theme="dark"] .cart-trust-row') && prodPolishCss.includes('.mobile-checkout-bar'), 'production-polish.css covers cart trust row and mobile checkout bar');
  assert(prodPolishCss.includes('[data-theme="dark"] .product-card') && prodPolishCss.includes('[data-theme="dark"] .category-card'), 'production-polish.css covers product and category cards in dark mode');
  assert(prodPolishCss.includes('[data-theme="dark"] .najm-page') && prodPolishCss.includes('.najm-hero-card'), 'production-polish.css covers Najm assistant in dark mode');
  assert(prodPolishCss.includes('.mobile-drawer-accordion-group'), 'production-polish.css has mobile drawer accordion styles');
  assert(!prodPolishCss.includes('[data-theme="dark"] .product-gallery-stage {\n  background: #ffffff !important;'), 'production-polish.css does not force pure white canvas in dark mode');

  // Group 2: Global Header & Site Map Mobile Drawer
  console.log('\n--- Group 2: Global Header & Site Map Mobile Drawer ---');
  const globalUx = fs.readFileSync(path.resolve('assets/js/core/global-ux.js'), 'utf8');
  assert(globalUx.includes('zfb-mobile-header') && globalUx.includes('zfb-mobile-actions'), 'global-ux.js creates unified zfb-mobile-header');
  assert(globalUx.includes('toggleMobileDrawer(true)'), 'Menu button triggers toggleMobileDrawer');
  assert(globalUx.includes('drawer-acc-item'), 'Mobile Drawer includes collapsible accordion items');
  assert(globalUx.includes('majalis.html') && globalUx.includes('bedrooms.html') && globalUx.includes('kitchens.html') && globalUx.includes('appliances.html') && globalUx.includes('solar.html') && globalUx.includes('furniture.html'), 'Mobile Drawer Site Map contains all 6 core showroom departments');
  assert(globalUx.includes('isNajmPage') && globalUx.includes("aiBtn.style.display = 'none'"), 'Floating AI button is suppressed on Najm page to avoid collision');

  // Group 3: Najm HTML & Chat Controller
  console.log('\n--- Group 3: Najm Page & Vision Image Upload ---');
  const najmHtml = fs.readFileSync(path.resolve('najm.html'), 'utf8');
  assert(!najmHtml.includes('<header class="najm-app-header">'), 'najm.html does NOT contain old conflicting private header');
  assert(najmHtml.includes('assets/js/core/global-ux.js'), 'najm.html links to global-ux.js');
  assert(najmHtml.includes('id="najmVisionFileInput"'), 'najm.html has file input for vision analysis');

  const najmChatJs = fs.readFileSync(path.resolve('assets/js/najm-chat.js'), 'utf8');
  assert(najmChatJs.includes('/api/ai/upload-image'), 'najm-chat.js uploads images to /api/ai/upload-image');
  assert(najmChatJs.includes('zfb-cart-updated') || najmChatJs.includes('zfb-state-change'), 'najm-chat.js broadcasts state change on adding to cart');

  // Group 4: Product Cards in index.html
  console.log('\n--- Group 4: Product Cards Verification ---');
  const indexHtml = fs.readFileSync(path.resolve('index.html'), 'utf8');
  const cardMatches = indexHtml.match(/<article class="product-card"/g) || [];
  assert(cardMatches.length >= 14, `index.html contains ${cardMatches.length} product cards in main grid (expected >= 14)`);
  assert(indexHtml.includes('data-product-id="maj-0001"'), 'index.html contains majalis product maj-0001');
  assert(indexHtml.includes('data-product-id="bed-0001"'), 'index.html contains bedroom product bed-0001');
  assert(indexHtml.includes('data-product-id="sol-0001"'), 'index.html contains solar product sol-0001');

  // Group 5: Backend Live API & Assistant Queries
  console.log('\n--- Group 5: Live API & Najm Assistant Query & Cart ---');
  const { initDatabase, getDb } = require('../config/database');
  initDatabase();
  const db = getDb();

  const { executeCustomerTool } = require('../services/ai/customer-tools');
  const { searchProductsHybrid } = require('../services/ai/hybrid-search');

  // Test Najm catalog consultation for modern living room
  const searchResults = searchProductsHybrid({ query: 'كنب مودرن', limit: 4 });
  assert(Array.isArray(searchResults) && searchResults.length > 0, `Najm Hybrid Search for "كنب مودرن" returned ${searchResults.length} matching products`);
  assert(Boolean(searchResults[0].priceFormatted), `First product has formatted price: ${searchResults[0].priceFormatted}`);

  // Test Add to Cart mutation via customer tool gateway
  const testSessionId = 'test-priority-sess-' + Date.now();
  const testGuestId = 'test-priority-guest-' + Date.now();
  const testProductId = searchResults[0].product_id || searchResults[0].id;

  const cartAddRes = await executeCustomerTool('add_to_cart', {
    product_id: testProductId,
    quantity: 1
  }, { sessionId: testSessionId, guestId: testGuestId, ipAddress: '127.0.0.1' });
  assert(cartAddRes && cartAddRes.success, `Product ${testProductId} successfully added to cart via tool gateway`);

  const cartGetRes = await executeCustomerTool('get_cart', {}, { sessionId: testSessionId, guestId: testGuestId });
  assert(cartGetRes && cartGetRes.success && cartGetRes.count > 0, `Cart retrieved with ${cartGetRes.count} items, total: ${cartGetRes.totalFormatted}`);

  // Test image upload endpoint simulation with valid base64
  const sampleUploadRes = await testImageProcessing();
  assert(sampleUploadRes.success === true && sampleUploadRes.mimeType === 'image/webp', 'Image processing pipeline compresses image to WebP with base64 and public URL');

  console.log('\n====================================================');
  console.log(`📊 TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

async function testImageProcessing() {
  const { processAndSaveImage } = require('../services/ai/image-service');
  // 1x1 transparent PNG buffer
  const pngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const buffer = Buffer.from(pngBase64, 'base64');
  const result = await processAndSaveImage(buffer, 'image/png');
  return {
    success: Boolean(result && result.base64 && result.publicUrl),
    ...result
  };
}

runTests().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
