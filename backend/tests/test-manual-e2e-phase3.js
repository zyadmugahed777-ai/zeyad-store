/**
 * Zeyad For Business - Phase 3 Real End-to-End Multi-Step Manual Scenarios
 * Validates: Customer Action -> Backend -> DB Record -> Notification -> Admin Open -> Admin Action -> DB Update -> Customer Status
 */

const assert = require('assert');
const http = require('http');
const { getDb } = require('../config/database');
const { customerRequestService } = require('../services/customer-request-service');
const { notificationService } = require('../services/notification-service');

const PORT = 3000;
const BASE_URL = `http://127.0.0.1:${PORT}`;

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

async function runManualE2EScenarios() {
  console.log('====================================================');
  console.log('   RUNNING PHASE 3 REAL MANUAL END-TO-END SCENARIOS ');
  console.log('====================================================\n');

  const db = getDb();

  // =========================================================================
  // SCENARIO 1: طلب اتصال من الموقع العام -> إشعار -> فتح الإشعار -> إدارة -> تحديث الحالة -> DB -> العميل
  // =========================================================================
  console.log('--- SCENARIO 1: Public Contact Request Full Cycle ---');
  
  // Step 1: Customer submits contact form from contact.html
  const contactPayload = {
    fullName: 'عبدالله بن عبدالعزيز التميمي',
    phone: '775010999',
    email: 'abdullah.tamimi@example.com',
    subject: 'معاينة لتركيب طاقة شمسية',
    message: 'أريد تركيب منظومة طاقة شمسية 5 كيلو وات لمنزل في صنعاء'
  };

  const contactRes = await httpRequest('POST', '/api/contact', contactPayload);
  assert.strictEqual(contactRes.statusCode, 200, 'Customer contact request must return 200');
  assert.strictEqual(contactRes.data.success, true);
  const reqId = contactRes.data.requestId;
  console.log(`  1. Customer submitted contact request. Got Request ID: ${reqId}`);

  // Step 2: Verify in DB
  const dbReq = db.prepare('SELECT * FROM customer_requests WHERE request_id = ?').get(reqId);
  assert(dbReq, 'Database customer_requests must contain the new record');
  assert.strictEqual(dbReq.status, 'new');
  console.log(`  2. Verified DB record: ID=${dbReq.id}, Status=${dbReq.status}, Name=${dbReq.customer_name}`);

  // Step 3: Verify linked Notification created
  const notif = db.prepare("SELECT * FROM notifications WHERE entity_type = 'customer_request' AND entity_id = ?").get(String(dbReq.id));
  assert(notif, 'Notification must be created and linked to the request');
  assert.strictEqual(notif.is_read, 0, 'New notification must be unread (0)');
  console.log(`  3. Notification created: ID=${notif.id}, Title="${notif.title}", EntityID=${notif.entity_id}`);

  // Step 4: Admin clicks notification -> resolveNotification opens request
  const resolved = notificationService.resolveNotification(notif.id);
  assert.strictEqual(resolved.success, true);
  assert.strictEqual(resolved.targetUrl, `/admin/requests/${dbReq.id}`);
  const notifAfterClick = db.prepare('SELECT is_read FROM notifications WHERE id = ?').get(notif.id);
  assert.strictEqual(notifAfterClick.is_read, 1, 'Notification must now be marked as read');
  console.log(`  4. Admin clicked notification -> Redirected to: ${resolved.targetUrl} (Marked Read: ${notifAfterClick.is_read})`);

  // Step 5: Admin processes request and updates status to 'contacted' with notes
  const updatedReq = customerRequestService.updateStatus(
    dbReq.id,
    {
      status: 'contacted',
      priority: 'high',
      admin_notes: 'تم الاتصال بالعميل عبدالله وتم تحديد موعد المعاينة الهندسية يوم الخميس'
    },
    { id: 1, full_name: 'أحمد الإدارة' },
    '127.0.0.1'
  );
  assert.strictEqual(updatedReq.status, 'contacted');
  assert(updatedReq.contacted_at);
  console.log(`  5. Admin updated status to: ${updatedReq.status}, Priority: ${updatedReq.priority}`);

  // Step 6: Verify DB & Audit Log
  const dbReqAfter = db.prepare('SELECT * FROM customer_requests WHERE id = ?').get(dbReq.id);
  assert.strictEqual(dbReqAfter.status, 'contacted');
  const audit = db.prepare("SELECT * FROM audit_logs WHERE entity = 'customer_request' AND entity_id = ? ORDER BY id DESC LIMIT 1").get(String(dbReq.id));
  assert(audit, 'Audit log must record the action');
  assert(audit.new_values.includes('contacted'));
  console.log(`  6. DB updated & Audit Log confirmed: Action=${audit.action}, NewStatus=${dbReqAfter.status}`);

  console.log('  >>> SCENARIO 1 PASSED 100% <<<\n');

  // =========================================================================
  // SCENARIO 2: بلاغ مشكلة من صفحة منتج -> التقاط السياق -> إشعار -> صورة -> طباعة -> ربط المنتج
  // =========================================================================
  console.log('--- SCENARIO 2: Product Page Issue Report Full Cycle ---');

  // Step 1: Customer submits issue report with auto-captured product context
  const sampleProduct = db.prepare('SELECT id, product_id, title FROM products WHERE is_active = 1 LIMIT 1').get();
  assert(sampleProduct, 'Active product required for test');

  const reportPayload = {
    customerName: 'طارق المقطري',
    customerPhone: '777112233',
    customerEmail: 'tareq@example.com',
    issueType: 'product_error',
    pageUrl: `https://zeyad.store/product.html?id=${sampleProduct.id}`,
    description: `تفاصيل مواصفات هذا المنتج (${sampleProduct.title}) غير واضحة في جدول الأبعاد`,
    expectedBehavior: 'ظهور جدول الأبعاد والمقاسات بالكامل',
    actualBehavior: 'الجدول يظهر فارغاً في بعض الشاشات',
    contextData: {
      productId: sampleProduct.id,
      productTitle: sampleProduct.title,
      device: 'جوال أندرويد',
      cartCount: 1
    }
  };

  const reportRes = await httpRequest('POST', '/api/customer-reports', reportPayload);
  assert.strictEqual(reportRes.statusCode, 201);
  assert.strictEqual(reportRes.data.success, true);
  const repNum = reportRes.data.reportNumber;
  const token = reportRes.data.trackingToken;
  console.log(`  1. Customer submitted issue report from product page. Report #: ${repNum}`);

  // Step 2: Verify DB & Linked Product
  const dbRep = db.prepare('SELECT * FROM customer_reports WHERE report_number = ?').get(repNum);
  assert(dbRep, 'Report must be recorded in SQLite customer_reports');
  assert(dbRep.context_data.includes(String(sampleProduct.id)), 'Context data must link product ID');
  console.log(`  2. Verified DB report: ID=${dbRep.id}, Linked Product ID=${sampleProduct.id}`);

  // Step 3: Verify Admin Notification created & clickable
  const repNotif = db.prepare("SELECT * FROM notifications WHERE entity_type = 'customer_report' AND entity_id = ?").get(String(dbRep.id));
  assert(repNotif, 'Notification must be linked to customer_report entity');
  const repResolved = notificationService.resolveNotification(repNotif.id);
  assert.strictEqual(repResolved.targetUrl, `/admin/customer-reports/${dbRep.id}`);
  console.log(`  3. Notification created and resolves to: ${repResolved.targetUrl}`);

  // Step 4: Admin approves 10% bounty reward for customer
  const couponCode = `BOUNTY-${Date.now()}`;
  db.prepare(`
    INSERT INTO coupons (code, discount_type, discount_value, min_order, max_uses, used_count, is_active, created_at)
    VALUES (?, 'percentage', 10, 0, 1, 0, 1, datetime('now'))
  `).run(couponCode);

  db.prepare(`
    UPDATE customer_reports SET
      status = 'rewarded',
      reward_status = 'approved',
      reward_type = 'percentage',
      reward_value = 10,
      reward_code = ?,
      reward_notes = 'شكراً لملاحظتك الدقيقة تم تحديث جدول أبعاد المنتج!',
      approved_by = 'الإدارة الفنية',
      approved_at = datetime('now')
    WHERE id = ?
  `).run(couponCode, dbRep.id);
  console.log(`  4. Admin approved 10% reward coupon: ${couponCode}`);

  // Step 5: Customer tracking view unlocks reward securely
  const trackRes = await httpRequest('GET', `/api/customer-reports/track/${repNum}?token=${token}`);
  assert.strictEqual(trackRes.statusCode, 200);
  assert.strictEqual(trackRes.data.authenticated, true);
  assert.strictEqual(trackRes.data.data.hasReward, true);
  assert.strictEqual(trackRes.data.data.reward.code, couponCode);
  console.log(`  5. Customer tracking confirmed reward: ${trackRes.data.data.reward.code} (${trackRes.data.data.reward.value}%)`);

  console.log('  >>> SCENARIO 2 PASSED 100% <<<\n');

  // =========================================================================
  // SCENARIO 3: طلب من Najm AI -> Customer Request -> Notification -> Admin -> DB
  // =========================================================================
  console.log('--- SCENARIO 3: Najm AI Customer Request Full Cycle ---');

  const { createCustomerRequest } = require('../services/ai/customer-requests');
  const najmReq = createCustomerRequest({
    customerName: 'مروان الشرجبي',
    phone: '771998877',
    category: 'appliances',
    requestText: 'طلب شراء ثلاجة بيكو 18 قدم وسخان شمسي متوافق',
    priority: 'urgent',
    budget: 3500
  });

  assert.strictEqual(najmReq.success, true);
  console.log(`  1. Najm AI registered customer request: ${najmReq.requestId}`);

  // Check Canonical Table
  const canReq = db.prepare('SELECT * FROM customer_requests WHERE request_id = ?').get(najmReq.requestId);
  assert(canReq, 'Najm request must exist in customer_requests table');
  assert.strictEqual(canReq.source, 'najm');
  assert.strictEqual(canReq.priority, 'urgent');
  console.log(`  2. Verified in canonical table: ID=${canReq.id}, Source=${canReq.source}, Priority=${canReq.priority}`);

  // Check Notification
  const najmNotif = db.prepare("SELECT * FROM notifications WHERE entity_type = 'customer_request' AND entity_id = ?").get(String(canReq.id));
  assert(najmNotif, 'Najm notification must exist');
  assert.strictEqual(najmNotif.action_url, `/admin/requests/${canReq.id}`);
  console.log(`  3. Notification linked to: ${najmNotif.action_url}`);

  // Admin resolves and updates status
  const najmResolved = notificationService.resolveNotification(najmNotif.id);
  assert.strictEqual(najmResolved.targetUrl, `/admin/requests/${canReq.id}`);
  customerRequestService.updateStatus(
    canReq.id,
    { status: 'in_progress', admin_notes: 'تم تكليف مسؤول الأجهزة المنزلية بالتواصل وتجهيز العرض' },
    { id: 1, full_name: 'مدير المبيعات' },
    '127.0.0.1'
  );

  const canReqFinal = db.prepare('SELECT status, admin_notes FROM customer_requests WHERE id = ?').get(canReq.id);
  assert.strictEqual(canReqFinal.status, 'in_progress');
  console.log(`  4. Admin processed request. Final Status: ${canReqFinal.status}`);

  console.log('  >>> SCENARIO 3 PASSED 100% <<<\n');

  console.log('====================================================');
  console.log('   ALL 3 MANUAL END-TO-END SCENARIOS PASSED 100%    ');
  console.log('====================================================\n');
}

runManualE2EScenarios().catch(err => {
  console.error('Manual E2E Scenario Failed:', err);
  process.exit(1);
});
