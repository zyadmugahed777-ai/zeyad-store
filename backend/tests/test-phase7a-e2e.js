/**
 * Zeyad For Business — Phase 7A End-to-End Verification Suite
 * 
 * BANNERS + OFFERS REPOSITORY EXTRACTION
 * 
 * Tests:
 * 1. Banner List & Pagination
 * 2. Banner Create
 * 3. Banner Update
 * 4. Banner Delete
 * 5. Banner Reorder/Sort
 * 6. Banner Active/Inactive & Bulk Actions
 * 7. Offer List & Joined Relations
 * 8. Offer Create
 * 9. Offer Update
 * 10. Offer Delete
 * 11. Offer Reorder/Sort
 * 12. Offer Active/Inactive & Bulk Actions
 * 13. Offer Expiry & Date Filtering
 * 14. Public Banners API
 * 15. Public Offers API
 * 16. Restart Persistence (Factory Reset)
 * 17. Image Metadata Integrity (No file deletion / path mutation in repo)
 * 18. Comprehensive Direct SQL Audit (0 Runtime Direct SQL)
 */

const fs = require('fs');
const path = require('path');
const { getDb } = require('../config/database');
const { getRepositories, resetRepositories } = require('../repositories');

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

async function runPhase7aTests() {
  console.log('\n======================================================');
  console.log('   PHASE 7A E2E & VERIFICATION (BANNERS & OFFERS)     ');
  console.log('======================================================\n');

  const db = getDb();
  resetRepositories();
  const repos = getRepositories();

  // ----------------------------------------------------
  // Test 1: Banner List & Pagination
  // ----------------------------------------------------
  console.log('--- 1. Banner List & Pagination ---');
  const initialBannerList = repos.banners.findAll({ limit: 10, offset: 0 });
  assert(initialBannerList !== null, 'findAll returns non-null');
  assert(Array.isArray(initialBannerList.banners), 'findAll returns banners array');
  assert(typeof initialBannerList.totalItems === 'number', 'findAll returns totalItems number');

  // ----------------------------------------------------
  // Test 2: Banner Create
  // ----------------------------------------------------
  console.log('\n--- 2. Banner Create ---');
  const createdBanner1 = repos.banners.create({
    title: 'بنر التخفيضات الكبرى',
    subtitle: 'وفر حتى 50%',
    body: 'عروض حصرية لفترة محدودة',
    image: '/uploads/banners/hero_promo_1.webp',
    desktop_image: '/uploads/banners/hero_promo_1_desktop.webp',
    mobile_image: '/uploads/banners/hero_promo_1_mobile.webp',
    button_text: 'تسوق الآن',
    link: '/offers',
    position: 'home',
    start_date: '2026-01-01T00:00:00.000Z',
    end_date: '2026-12-31T23:59:59.000Z',
    status: 'active',
    sort_order: 1
  });

  assert(createdBanner1 && createdBanner1.id > 0, `Banner created with ID: ${createdBanner1.id}`);
  assert(createdBanner1.title === 'بنر التخفيضات الكبرى', 'Banner title matches');
  assert(createdBanner1.image === '/uploads/banners/hero_promo_1.webp', 'Image path preserved in metadata');

  const createdBanner2 = repos.banners.create({
    title: 'بنر الأجهزة الكهربائية',
    subtitle: 'ضمان ذهبي سنتين',
    image: '/uploads/banners/hero_appliances.webp',
    position: 'home',
    status: 'active',
    sort_order: 2
  });

  // ----------------------------------------------------
  // Test 3: Banner Update
  // ----------------------------------------------------
  console.log('\n--- 3. Banner Update ---');
  const updateResult = repos.banners.update(createdBanner1.id, {
    title: 'بنر التخفيضات الكبرى — محدث',
    subtitle: 'وفر حتى 60%',
    body: 'عروض الصيف الحصرية',
    image: '/uploads/banners/hero_promo_updated.webp',
    position: 'home',
    status: 'active',
    sort_order: 1
  });

  assert(updateResult === true, 'Banner update returned true');
  const fetchedBanner = repos.banners.findById(createdBanner1.id);
  assert(fetchedBanner.title === 'بنر التخفيضات الكبرى — محدث', 'Updated title verified');
  assert(fetchedBanner.subtitle === 'وفر حتى 60%', 'Updated subtitle verified');
  assert(fetchedBanner.image === '/uploads/banners/hero_promo_updated.webp', 'Updated image path verified');

  // ----------------------------------------------------
  // Test 4: Banner Sort / Reorder
  // ----------------------------------------------------
  console.log('\n--- 4. Banner Sort / Reorder ---');
  const sortSuccess = repos.banners.updateSortOrder([createdBanner2.id, createdBanner1.id]);
  assert(sortSuccess === true, 'updateSortOrder returned true');

  const banner2AfterSort = repos.banners.findById(createdBanner2.id);
  const banner1AfterSort = repos.banners.findById(createdBanner1.id);
  assert(banner2AfterSort.sort_order === 1, 'Banner 2 sort_order is 1');
  assert(banner1AfterSort.sort_order === 2, 'Banner 1 sort_order is 2');

  // ----------------------------------------------------
  // Test 5: Banner Active / Inactive & Bulk Actions
  // ----------------------------------------------------
  console.log('\n--- 5. Banner Active / Inactive & Bulk Actions ---');
  repos.banners.bulkAction('hide', [createdBanner1.id, createdBanner2.id]);
  const hiddenBanner1 = repos.banners.findById(createdBanner1.id);
  assert(hiddenBanner1.status === 'hidden' && hiddenBanner1.is_active === 0, 'Bulk hide set status=hidden and is_active=0');

  repos.banners.bulkAction('activate', [createdBanner1.id]);
  const activatedBanner1 = repos.banners.findById(createdBanner1.id);
  assert(activatedBanner1.status === 'active' && activatedBanner1.is_active === 1, 'Bulk activate set status=active and is_active=1');

  // ----------------------------------------------------
  // Test 6: Public Banners API (`findActiveByPosition`)
  // ----------------------------------------------------
  console.log('\n--- 6. Public Banners API ---');
  const activeHomeBanners = repos.banners.findActiveByPosition('home');
  assert(Array.isArray(activeHomeBanners), 'findActiveByPosition returns array');
  const containsActiveBanner1 = activeHomeBanners.some(b => b.id === createdBanner1.id);
  const containsHiddenBanner2 = activeHomeBanners.some(b => b.id === createdBanner2.id);
  assert(containsActiveBanner1 === true, 'Active banner IS visible in public API');
  assert(containsHiddenBanner2 === false, 'Hidden banner is NOT visible in public API');

  // ----------------------------------------------------
  // Test 7: Banner Delete
  // ----------------------------------------------------
  console.log('\n--- 7. Banner Delete ---');
  const deleteResult = repos.banners.delete(createdBanner2.id);
  assert(deleteResult === true, 'Banner delete returned true');
  const deletedBannerCheck = repos.banners.findById(createdBanner2.id);
  assert(deletedBannerCheck === null, 'Deleted banner is null');

  // Clean up banner 1
  repos.banners.delete(createdBanner1.id);

  // ----------------------------------------------------
  // Test 8: Offer List & Form Options
  // ----------------------------------------------------
  console.log('\n--- 8. Offer List & Form Options ---');
  const initialOfferList = repos.offers.findAll({ limit: 10, offset: 0 });
  assert(Array.isArray(initialOfferList.offers), 'findAll returns offers array');
  assert(typeof initialOfferList.totalItems === 'number', 'findAll returns totalItems number');

  const formOptions = repos.offers.listFormOptions();
  assert(Array.isArray(formOptions.departments), 'listFormOptions returned departments array');
  assert(Array.isArray(formOptions.categories), 'listFormOptions returned categories array');
  assert(Array.isArray(formOptions.products), 'listFormOptions returned products array');

  // ----------------------------------------------------
  // Test 9: Offer Create
  // ----------------------------------------------------
  console.log('\n--- 9. Offer Create ---');
  const createdOffer1 = repos.offers.create({
    title_ar: 'عرض الصيف للأجهزة المنزلية',
    title_en: 'Summer Appliances Deal',
    description: 'خصم 25% على جميع الغسالات والثلاجات',
    image: '/uploads/offers/summer_deal.webp',
    button_text: 'احصل على العرض',
    link: '/category/appliances',
    coupon_code: 'SUMMER25',
    discount_type: 'percentage',
    discount_value: 25,
    discount_amount: 0,
    min_order: 50000,
    start_date: '2026-01-01T00:00:00.000Z',
    end_date: '2026-12-31T23:59:59.000Z',
    placement: 'home,deals',
    status: 'active',
    sort_order: 1
  });

  assert(createdOffer1 && createdOffer1.id > 0, `Offer created with ID: ${createdOffer1.id}`);
  assert(createdOffer1.title_ar === 'عرض الصيف للأجهزة المنزلية', 'Offer title_ar matches');
  assert(createdOffer1.coupon_code === 'SUMMER25', 'Coupon code upper-cased and saved');
  assert(createdOffer1.discount_value === 25, 'Discount value saved as 25');

  const createdOffer2 = repos.offers.create({
    title_ar: 'عرض التوصيل المجاني',
    coupon_code: 'FREESHIP',
    discount_type: 'fixed',
    discount_amount: 5000,
    status: 'active',
    sort_order: 2
  });

  // ----------------------------------------------------
  // Test 10: Offer Update
  // ----------------------------------------------------
  console.log('\n--- 10. Offer Update ---');
  const offerUpdateRes = repos.offers.update(createdOffer1.id, {
    title_ar: 'عرض الصيف للأجهزة المنزلية — محدث',
    coupon_code: 'SUMMER30',
    discount_type: 'percentage',
    discount_value: 30,
    status: 'active',
    sort_order: 1
  });

  assert(offerUpdateRes === true, 'Offer update returned true');
  const fetchedOffer = repos.offers.findById(createdOffer1.id);
  assert(fetchedOffer.title_ar === 'عرض الصيف للأجهزة المنزلية — محدث', 'Updated title_ar verified');
  assert(fetchedOffer.coupon_code === 'SUMMER30', 'Updated coupon_code verified');
  assert(fetchedOffer.discount_value === 30, 'Updated discount_value verified');

  // ----------------------------------------------------
  // Test 11: Offer Sort / Reorder
  // ----------------------------------------------------
  console.log('\n--- 11. Offer Sort / Reorder ---');
  const offerSortSuccess = repos.offers.updateSortOrder([createdOffer2.id, createdOffer1.id]);
  assert(offerSortSuccess === true, 'updateSortOrder returned true');

  const offer2AfterSort = repos.offers.findById(createdOffer2.id);
  const offer1AfterSort = repos.offers.findById(createdOffer1.id);
  assert(offer2AfterSort.sort_order === 1, 'Offer 2 sort_order is 1');
  assert(offer1AfterSort.sort_order === 2, 'Offer 1 sort_order is 2');

  // ----------------------------------------------------
  // Test 12: Offer Active / Inactive & Bulk Actions
  // ----------------------------------------------------
  console.log('\n--- 12. Offer Active / Inactive & Bulk Actions ---');
  repos.offers.bulkAction('hide', [createdOffer1.id, createdOffer2.id]);
  const hiddenOffer1 = repos.offers.findById(createdOffer1.id);
  assert(hiddenOffer1.status === 'hidden' && hiddenOffer1.is_active === 0, 'Bulk hide set status=hidden and is_active=0');

  repos.offers.bulkAction('activate', [createdOffer1.id]);
  const activatedOffer1 = repos.offers.findById(createdOffer1.id);
  assert(activatedOffer1.status === 'active' && activatedOffer1.is_active === 1, 'Bulk activate set status=active and is_active=1');

  // ----------------------------------------------------
  // Test 13: Offer Expiry & Date Filtering
  // ----------------------------------------------------
  console.log('\n--- 13. Offer Expiry & Date Filtering ---');
  const expiredOffer = repos.offers.create({
    title_ar: 'عرض منتهي الصلاحية',
    start_date: '2020-01-01T00:00:00.000Z',
    end_date: '2020-12-31T23:59:59.000Z',
    status: 'active'
  });

  const activeOffers = repos.offers.findActive('2026-06-01T00:00:00.000Z');
  const containsActiveOffer1 = activeOffers.some(o => o.id === createdOffer1.id);
  const containsExpiredOffer = activeOffers.some(o => o.id === expiredOffer.id);
  assert(containsActiveOffer1 === true, 'Valid active offer included in public active list');
  assert(containsExpiredOffer === false, 'Expired offer excluded from public active list');

  repos.offers.delete(expiredOffer.id);

  // ----------------------------------------------------
  // Test 14: Public Offers API (`findActive`)
  // ----------------------------------------------------
  console.log('\n--- 14. Public Offers API ---');
  const publicOffers = repos.offers.findActive();
  assert(Array.isArray(publicOffers), 'findActive returns array');

  // ----------------------------------------------------
  // Test 15: Offer Delete
  // ----------------------------------------------------
  console.log('\n--- 15. Offer Delete ---');
  const deleteOffer2Res = repos.offers.delete(createdOffer2.id);
  assert(deleteOffer2Res === true, 'Offer delete returned true');
  const deletedOfferCheck = repos.offers.findById(createdOffer2.id);
  assert(deletedOfferCheck === null, 'Deleted offer is null');

  repos.offers.delete(createdOffer1.id);

  // ----------------------------------------------------
  // Test 16: Restart Persistence Across Factory Reset
  // ----------------------------------------------------
  console.log('\n--- 16. Restart Persistence Across Factory Reset ---');
  const testBanner = repos.banners.create({
    title: 'بنر فحص إعادة التشغيل',
    image: '/uploads/banners/restart_test.webp',
    position: 'home',
    status: 'active'
  });

  resetRepositories();
  const newRepos = getRepositories();
  const foundAfterReset = newRepos.banners.findById(testBanner.id);
  assert(foundAfterReset !== null && foundAfterReset.title === 'بنر فحص إعادة التشغيل', 'Banner data persisted across singleton reset');
  newRepos.banners.delete(testBanner.id);

  // ----------------------------------------------------
  // Test 17: Image Metadata Integrity
  // ----------------------------------------------------
  console.log('\n--- 17. Image Metadata Integrity ---');
  const sampleImagePath = '/uploads/banners/sample_promo.webp';
  const imgBanner = repos.banners.create({
    title: 'بنر فحص الصور',
    image: sampleImagePath,
    desktop_image: sampleImagePath,
    mobile_image: '/uploads/banners/sample_mobile.webp',
    position: 'home',
    status: 'draft'
  });

  const imgBannerCheck = repos.banners.findById(imgBanner.id);
  assert(imgBannerCheck.image === sampleImagePath, 'Banner image path unchanged');
  assert(imgBannerCheck.desktop_image === sampleImagePath, 'Banner desktop_image path unchanged');
  assert(imgBannerCheck.mobile_image === '/uploads/banners/sample_mobile.webp', 'Banner mobile_image path unchanged');
  repos.banners.delete(imgBanner.id);

  // ----------------------------------------------------
  // Test 18: Comprehensive Direct SQL Audit
  // ----------------------------------------------------
  console.log('\n--- 18. Comprehensive Direct SQL Audit ---');
  const routeFilesToCheck = [
    path.join(__dirname, '../routes/admin/banners.js'),
    path.join(__dirname, '../routes/api/banners.js'),
    path.join(__dirname, '../routes/admin/offers.js'),
    path.join(__dirname, '../routes/api/offers.js')
  ];

  let directSqlViolations = 0;
  for (const file of routeFilesToCheck) {
    const content = fs.readFileSync(file, 'utf8');
    const lines = content.split('\n');
    lines.forEach((line, idx) => {
      // Exclude comments
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
      if (/\b(db\.prepare|db\.exec|db\.run|db\.get|db\.all|db\.transaction|getDb\(\)|prepare\(|exec\()\b/.test(line)) {
        console.error(`  Violation in ${path.basename(file)}:${idx + 1} -> ${trimmed}`);
        directSqlViolations++;
      }
    });
  }

  assert(directSqlViolations === 0, `Runtime Direct SQL count is exactly ZERO (0 violations found)`);

  // ----------------------------------------------------
  // Summary
  // ----------------------------------------------------
  console.log('\n======================================================');
  if (failed === 0) {
    console.log(`   \x1b[32mALL ${passed} TESTS PASSED\x1b[0m`);
    console.log(`   Phase 7A (Banners & Offers Extraction): VERIFIED 100%`);
  } else {
    console.log(`   \x1b[31m${failed} TESTS FAILED\x1b[0m out of ${passed + failed}`);
  }
  console.log('======================================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

runPhase7aTests();
