/**
 * Zeyad For Business - Phase 3 Automated Verification Suite
 * Customer Operations Integrity, Unified Requests, Notifications, Reports, Print & Audit
 */

const assert = require('assert');
const http = require('http');
const { getDb } = require('../config/database');
const { customerRequestService } = require('../services/customer-request-service');
const { notificationService } = require('../services/notification-service');

let BASE_URL = 'http://127.0.0.1:3000';

function httpRequest(method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const options = {
      method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: {
        'Accept': 'application/json',
        ...headers
      }
    };

    let postData = null;
    if (body) {
      if (typeof body === 'object') {
        postData = JSON.stringify(body);
        options.headers['Content-Type'] = 'application/json';
      } else {
        postData = String(body);
      }
      options.headers['Content-Length'] = Buffer.byteLength(postData);
    }

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        let parsed = null;
        try {
          parsed = JSON.parse(data);
        } catch (_) {
          parsed = data;
        }
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          data: parsed
        });
      });
    });

    req.on('error', reject);
    if (postData) req.write(postData);
    req.end();
  });
}

async function runPhase3Tests() {
  console.log('====================================================');
  console.log('   STARTING PHASE 3 INTEGRITY & CUSTOMER OPS TESTS  ');
  console.log('====================================================\n');

  const app = require('../server');
  const server = app.listen(0);
  const port = server.address().port;
  BASE_URL = `http://127.0.0.1:${port}`;

  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`  ✓ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ✗ FAIL: ${name}`);
      console.error(`    Error: ${err.message}`);
      failed++;
    }
  }

  const db = getDb();

  // ----------------------------------------------------
  // TEST 1: Schema Integrity for Phase 3
  // ----------------------------------------------------
  await test('1. customer_requests table exists with canonical schema and indexes', async () => {
    const table = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='customer_requests'").get();
    assert(table, 'customer_requests table must exist in SQLite');

    const columns = db.prepare("PRAGMA table_info(customer_requests)").all().map(c => c.name);
    const requiredCols = ['id', 'request_id', 'request_type', 'customer_name', 'phone', 'status', 'priority', 'source', 'entity_type', 'entity_id', 'admin_notes'];
    for (const col of requiredCols) {
      assert(columns.includes(col), `Missing required column ${col} in customer_requests`);
    }

    const notifCols = db.prepare("PRAGMA table_info(notifications)").all().map(c => c.name);
    assert(notifCols.includes('entity_type'), 'notifications must have entity_type column');
    assert(notifCols.includes('entity_id'), 'notifications must have entity_id column');
    assert(notifCols.includes('action_url'), 'notifications must have action_url column');
  });

  // ----------------------------------------------------
  // TEST 2: Canonical CustomerRequestService Creation & Anti-Spoofing
  // ----------------------------------------------------
  await test('2. CustomerRequestService creates request with sequential ID and anti-spoofs invalid product ID', async () => {
    // Valid product ID check
    const validProd = db.prepare('SELECT id FROM products LIMIT 1').get();
    const req1 = customerRequestService.createRequest({
      requestType: 'quote',
      customerName: 'فؤاد المهندس',
      phone: '771234567',
      subject: 'طلب تسعير نظام طاقة',
      message: 'أريد عرض سعر للمنظومة',
      entityType: 'product',
      entityId: validProd ? String(validProd.id) : '1'
    });

    assert(req1.requestId.startsWith('REQ-2026-'), 'Request ID must follow REQ-2026-XXXXXX format');
    assert.strictEqual(req1.status, 'new');

    const savedRow = customerRequestService.getRequest(req1.id);
    assert.strictEqual(savedRow.customer_name, 'فؤاد المهندس');
    if (validProd) {
      assert.strictEqual(savedRow.entity_type, 'product');
      assert.strictEqual(String(savedRow.entity_id), String(validProd.id));
    }

    // Invalid product ID spoofing check
    const reqSpoofed = customerRequestService.createRequest({
      requestType: 'quote',
      customerName: 'مخترق تجريبي',
      phone: '779999999',
      subject: 'محاولة ربط منتج وهمي',
      message: 'فحص الحماية',
      entityType: 'product',
      entityId: '99999999' // Non-existent product
    });

    const savedSpoofed = customerRequestService.getRequest(reqSpoofed.id);
    assert.strictEqual(savedSpoofed.entity_id, null, 'Non-existent product ID must be rejected by anti-spoofing filter');
  });

  // ----------------------------------------------------
  // TEST 3: Status Transition and Audit Logging
  // ----------------------------------------------------
  await test('3. Request status update updates timestamps and records in audit_logs', async () => {
    const testReq = customerRequestService.createRequest({
      requestType: 'contact',
      customerName: 'صالح علي',
      phone: '772233445',
      subject: 'طلب اتصال للمعاينة',
      message: 'يرجى الاتصال بي غداً'
    });

    const updated = customerRequestService.updateStatus(
      testReq.id,
      {
        status: 'contacted',
        priority: 'high',
        admin_notes: 'تم الاتصال بالعميل والاتفاق على المعاينة يوم الإثنين'
      },
      { id: 1, full_name: 'مدير العمليات' },
      '192.168.1.100'
    );

    assert.strictEqual(updated.status, 'contacted');
    assert.strictEqual(updated.priority, 'high');
    assert(updated.contacted_at, 'contacted_at must be populated when status changes to contacted');

    const auditRow = db.prepare(`
      SELECT * FROM audit_logs
      WHERE entity = 'customer_request' AND entity_id = ?
      ORDER BY id DESC LIMIT 1
    `).get(String(testReq.id));

    assert(auditRow, 'Audit log entry must be recorded in audit_logs');
    assert.strictEqual(auditRow.action, 'UPDATE_REQUEST_STATUS');
    assert(auditRow.new_values.includes('contacted'), 'Audit log must capture new status');
  });

  // ----------------------------------------------------
  // TEST 4: Public Contact API ("طلب اتصال — نحن نتصل بك")
  // ----------------------------------------------------
  await test('4. POST /api/contact creates DB record and linked notification', async () => {
    const res = await httpRequest('POST', '/api/contact', {
      fullName: 'جميل عبدالكريم',
      phone: '775566778',
      email: 'jameel@example.com',
      subject: 'استشارة أثاث وتنسيق',
      message: 'أريد تأثيث شقة جديدة'
    });

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.data.success, true);
    assert(res.data.requestId, 'API response must return canonical requestId');

    // Verify row in database
    const dbReq = db.prepare('SELECT * FROM customer_requests WHERE request_id = ?').get(res.data.requestId);
    assert(dbReq, 'Database must contain the new customer request');
    assert.strictEqual(dbReq.customer_name, 'جميل عبدالكريم');
    assert.strictEqual(dbReq.status, 'new');

    // Verify linked notification
    const notif = db.prepare(`
      SELECT * FROM notifications
      WHERE entity_type = 'customer_request' AND entity_id = ?
    `).get(String(dbReq.id));

    assert(notif, 'Notification must be linked to customer_request entity');
    assert(notif.title.includes('طلب'), 'Notification title must indicate request');
    assert.strictEqual(notif.is_read, 0);
  });

  // ----------------------------------------------------
  // TEST 5: Public Quote API Integration
  // ----------------------------------------------------
  await test('5. POST /api/quotes routes into CustomerRequestService and creates DB record', async () => {
    const res = await httpRequest('POST', '/api/quotes', {
      fullName: 'مجموعة المجد للتجارة',
      phone: '773344556',
      companyName: 'المجد الدولية',
      email: 'info@al-majd.com',
      projectType: 'تجهيز مكاتب',
      productsDetails: 'مطلوب 10 مكاتب و 20 كرسي مريح'
    });

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.data.success, true);
    assert(res.data.requestId, 'Quote request must return canonical requestId');

    const dbReq = db.prepare('SELECT * FROM customer_requests WHERE request_id = ?').get(res.data.requestId);
    assert(dbReq, 'Database customer_requests must contain quote request');
    assert.strictEqual(dbReq.request_type, 'quote');
  });

  // ----------------------------------------------------
  // TEST 6: Public Appointment API Integration
  // ----------------------------------------------------
  await test('6. POST /api/appointments routes into CustomerRequestService', async () => {
    const res = await httpRequest('POST', '/api/appointments', {
      fullName: 'عمرو فهد',
      phone: '778899001',
      branch: 'فرع شارع الزبيري - صنعاء',
      date: '2026-09-01',
      time: '17:00',
      visitType: 'استشارة فنية للأجهزة',
      notes: 'زيارة لمعاينة أجهزة المطبخ'
    });

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.data.success, true);
    assert(res.data.requestId, 'Appointment must return canonical requestId');

    const dbReq = db.prepare('SELECT * FROM customer_requests WHERE request_id = ?').get(res.data.requestId);
    assert.strictEqual(dbReq.request_type, 'appointment');
  });

  // ----------------------------------------------------
  // TEST 7: Notification Service Entity Resolution & Safe Click
  // ----------------------------------------------------
  await test('7. Notification resolution resolves entity to target URL and marks read', async () => {
    const testReq = customerRequestService.createRequest({
      requestType: 'consultation',
      customerName: 'خالد مروان',
      phone: '770011223',
      subject: 'استشارة طاقة شمسية'
    });

    const notifRow = db.prepare(`
      SELECT id FROM notifications
      WHERE entity_type = 'customer_request' AND entity_id = ?
    `).get(String(testReq.id));

    assert(notifRow, 'Notification must exist');

    // Call resolveNotification
    const resolved = notificationService.resolveNotification(notifRow.id);
    assert.strictEqual(resolved.success, true);
    assert.strictEqual(resolved.targetUrl, `/admin/requests/${testReq.id}`);

    // Verify marked as read
    const updatedNotif = db.prepare('SELECT is_read FROM notifications WHERE id = ?').get(notifRow.id);
    assert.strictEqual(updatedNotif.is_read, 1, 'Notification must be marked is_read=1 after resolution');
  });

  // ----------------------------------------------------
  // TEST 8: Live Notifications Polling API
  // ----------------------------------------------------
  await test('8. GET /api/notifications/poll returns live unread counts and timestamp', async () => {
    const res = await httpRequest('GET', '/api/notifications/poll');
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.data.success, true);
    assert(typeof res.data.unreadCount === 'number');
    assert(Array.isArray(res.data.latest));
    assert(res.data.timestamp);
  });

  // ----------------------------------------------------
  // TEST 9: Customer Issue Reports Anti-Spoofing & Context Verification
  // ----------------------------------------------------
  await test('9. POST /api/customer-reports verifies context data and creates linked notification', async () => {
    const validProd = db.prepare('SELECT id, title FROM products LIMIT 1').get();

    const res = await httpRequest('POST', '/api/customer-reports', {
      customerName: 'فارس الحكيمي',
      customerPhone: '771122334',
      customerEmail: 'fares@example.com',
      issueType: 'product_error',
      pageUrl: 'https://zeyad.store/product.html?id=1',
      description: 'زر إضافة إلى السلة لا يستجيب عند الضغط في الوضع الليلي',
      expectedBehavior: 'إضافة المنتج فوراً وإظهار إشعار السلة',
      actualBehavior: 'الزر لا يتغير ولا تظهر السلة',
      contextData: {
        productId: validProd ? validProd.id : 1,
        cartCount: 2,
        device: 'جوال'
      }
    });

    assert.strictEqual(res.statusCode, 201);
    assert.strictEqual(res.data.success, true);
    assert(res.data.reportNumber.startsWith('BUG-2026-'), 'Report number must follow BUG-2026-XXXXXX format');
    assert(res.data.trackingToken, 'Tracking token must be returned');

    // Verify DB context
    const dbRep = db.prepare('SELECT * FROM customer_reports WHERE report_number = ?').get(res.data.reportNumber);
    assert(dbRep, 'Report must be saved in customer_reports');
    assert(dbRep.context_data.includes(String(validProd ? validProd.id : 1)), 'Verified product ID must be in context');

    // Verify linked notification
    const repNotif = db.prepare(`
      SELECT * FROM notifications
      WHERE entity_type = 'customer_report' AND entity_id = ?
    `).get(String(dbRep.id));
    assert(repNotif, 'Notification must be linked to customer_report');
  });

  // ----------------------------------------------------
  // TEST 10: Secure Customer Report Tracking
  // ----------------------------------------------------
  await test('10. Customer report tracking protects private data and unlocks full data with token/phone', async () => {
    // 1. Submit report
    const submitRes = await httpRequest('POST', '/api/customer-reports', {
      customerName: 'مازن السروري',
      customerPhone: '776655443',
      description: 'فحص التتبع الآمن للبلاغات وحماية الملاحظات الداخلية',
      issueType: 'ui_bug'
    });

    const repNum = submitRes.data.reportNumber;
    const token = submitRes.data.trackingToken;

    // Admin sets internal notes and approves reward
    const repRow = db.prepare('SELECT id FROM customer_reports WHERE report_number = ?').get(repNum);
    db.prepare(`
      UPDATE customer_reports SET
        admin_notes = 'ملاحظات فريق العمل السرية: لا يجب أن تظهر للعميل أبداً',
        reward_status = 'approved',
        reward_type = 'percentage',
        reward_value = 15,
        reward_code = 'REWARD-SECURE-15'
      WHERE id = ?
    `).run(repRow.id);

    // 2. Unauthenticated public view
    const pubView = await httpRequest('GET', `/api/customer-reports/track/${repNum}`);
    assert.strictEqual(pubView.statusCode, 200);
    assert.strictEqual(pubView.data.authenticated, false);
    assert.strictEqual(pubView.data.data.admin_notes, undefined, 'Public tracking must NEVER expose admin_notes');
    assert.strictEqual(pubView.data.data.ip_address, undefined, 'Public tracking must NEVER expose IP');
    assert.strictEqual(pubView.data.data.reward, undefined, 'Public tracking must NOT expose reward code without auth');

    // 3. Authenticated owner view (via tracking token)
    const authView = await httpRequest('GET', `/api/customer-reports/track/${repNum}?token=${token}`);
    assert.strictEqual(authView.statusCode, 200);
    assert.strictEqual(authView.data.authenticated, true);
    assert.strictEqual(authView.data.data.hasReward, true);
    assert.strictEqual(authView.data.data.reward.code, 'REWARD-SECURE-15');
    assert.strictEqual(authView.data.data.admin_notes, undefined, 'Authenticated customer tracking must STILL NOT expose admin_notes');
  });

  // ----------------------------------------------------
  // TEST 11: Admin Operational Reports DB Verification
  // ----------------------------------------------------
  await test('11. Admin operational stats compute from raw SQLite without fake counts', async () => {
    const stats = customerRequestService.getRequestStats();
    const actualTotal = db.prepare('SELECT COUNT(*) as count FROM customer_requests').get().count;
    const actualNew = db.prepare("SELECT COUNT(*) as count FROM customer_requests WHERE status = 'new'").get().count;

    assert.strictEqual(stats.total, actualTotal);
    assert.strictEqual(stats.new, actualNew);
  });

  // ----------------------------------------------------
  // TEST 12: Najm AI Assistant Sync to Canonical Requests
  // ----------------------------------------------------
  await test('12. Najm AI customer requests sync to customer_requests and generate notifications', async () => {
    const { createCustomerRequest } = require('../services/ai/customer-requests');
    const najmResult = createCustomerRequest({
      customerName: 'نبيل القاسمي',
      phone: '774433221',
      category: 'solar',
      requestText: 'استفسار عبر مساعد نجم عن بطاريات ليثيوم 200 أمبير',
      priority: 'high'
    });

    assert.strictEqual(najmResult.success, true);
    assert(najmResult.requestId.startsWith('REQ-'));

    // Check canonical customer_requests table
    const canRow = db.prepare('SELECT * FROM customer_requests WHERE request_id = ?').get(najmResult.requestId);
    assert(canRow, 'Najm request must sync to customer_requests');
    assert.strictEqual(canRow.source, 'najm');
    assert.strictEqual(canRow.request_type, 'ai_najm');

    // Check notification
    const canNotif = db.prepare(`
      SELECT * FROM notifications
      WHERE entity_type = 'customer_request' AND entity_id = ?
    `).get(String(canRow.id));
    assert(canNotif, 'Najm request must generate linked notification');
  });

  // Cleanup test artifacts
  db.prepare("DELETE FROM customer_requests WHERE id > 31").run();
  db.prepare("DELETE FROM customer_reports WHERE id > 21").run();
  db.prepare("DELETE FROM notifications WHERE id > 67").run();
  db.prepare("DELETE FROM audit_logs WHERE id > 149").run();
  db.prepare("DELETE FROM contact_messages WHERE id > 10").run();
  db.prepare("DELETE FROM quote_requests WHERE id > 5").run();
  db.prepare("DELETE FROM appointments WHERE id > 5").run();

  server.close();

  console.log('\n====================================================');
  console.log(`   PHASE 3 TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runPhase3Tests().catch(err => {
  console.error('Fatal Test Suite Error:', err);
  process.exit(1);
});
