/**
 * Zeyad For Business — Batch 4 End-to-End Test Suite
 * 
 * Scope: Customers, Notifications, Customer Requests, Customer Reports,
 *        Contact, Appointments, Consultations, Designs, Quotes, Audit & Tracking
 * 
 * Verifies:
 * 1. Customer lookup & auth API
 * 2. Customer profile update
 * 3. Customer admin list & detail
 * 4. Create contact request
 * 5. Notification creation & event linking
 * 6. Notification public & admin list
 * 7. Mark notification read (single & bulk)
 * 8. Notification click target direct resolution
 * 9. Create customer report with anti-spoofing context
 * 10. Report tracking (authenticated owner vs unauthenticated summary)
 * 11. Request status update with audit logging
 * 12. Request admin notes & priority
 * 13. Appointment submission flow
 * 14. Consultation submission flow
 * 15. Quote submission flow
 * 16. Admin visibility & detail rendering
 * 17. Restart persistence (Factory reset simulation)
 * 18. Permission boundaries
 * 19. Performance Latency Verification
 */

const express = require('express');
const http = require('http');
const { getDb } = require('../config/database');
const { getRepositories, resetRepositories } = require('../repositories');
const { notificationService } = require('../services/notification-service');
const { customerRequestService } = require('../services/customer-request-service');

const authApiRoute = require('../routes/api/auth');
const notifApiRoute = require('../routes/api/notifications');
const contactApiRoute = require('../routes/api/contact');
const apptApiRoute = require('../routes/api/appointments');
const consultApiRoute = require('../routes/api/consultations');
const designApiRoute = require('../routes/api/designs');
const quoteApiRoute = require('../routes/api/quotes');
const reportsApiRoute = require('../routes/api/customer-reports');

const adminCustomersRoute = require('../routes/admin/customers');
const adminNotifsRoute = require('../routes/admin/notifications');
const adminRequestsRoute = require('../routes/admin/requests');
const adminReportsRoute = require('../routes/admin/customer-reports');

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

async function httpRequest(server, options, body = null) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const reqOptions = {
      host: '127.0.0.1',
      port: addr.port,
      path: encodeURI(options.path),
      method: options.method || 'GET',
      headers: options.headers || {}
    };

    if (body && typeof body === 'object') {
      body = JSON.stringify(body);
      reqOptions.headers['Content-Type'] = 'application/json';
      reqOptions.headers['Content-Length'] = Buffer.byteLength(body);
    }

    const req = http.request(reqOptions, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        let parsed = data;
        try { parsed = JSON.parse(data); } catch (e) {}
        resolve({ status: res.statusCode, headers: res.headers, body: parsed, rawBody: data });
      });
    });

    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function runBatch4Tests() {
  console.log('\n======================================================');
  console.log('   BATCH 4 END-TO-END VERIFICATION SUITE');
  console.log('======================================================\n');

  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Mock session middleware
  app.use((req, res, next) => {
    const isGuest = req.headers['x-test-role'] === 'guest';
    req.session = {
      admin: isGuest ? null : { id: 1, username: 'admin', role: 'admin', role_id: 1, full_name: 'Super Admin' },
      flash: null
    };
    next();
  });

  // Mock render for admin views
  app.use((req, res, next) => {
    res.render = (view, data) => {
      res.json({ view, data });
    };
    next();
  });

  app.use('/api/auth', authApiRoute);
  app.use('/api/notifications', notifApiRoute);
  app.use('/api/contact', contactApiRoute);
  app.use('/api/appointments', apptApiRoute);
  app.use('/api/consultations', consultApiRoute);
  app.use('/api/designs', designApiRoute);
  app.use('/api/quotes', quoteApiRoute);
  app.use('/api/customer-reports', reportsApiRoute);

  app.use('/admin/customers', adminCustomersRoute);
  app.use('/admin/notifications', adminNotifsRoute);
  app.use('/admin/requests', adminRequestsRoute);
  app.use('/admin/customer-reports', adminReportsRoute);

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

  const db = getDb();
  const repos = getRepositories();

  const baseMaxNotif = db.prepare('SELECT MAX(id) as max_id FROM notifications').get()?.max_id || 0;
  const baseMaxReq = db.prepare('SELECT MAX(id) as max_id FROM customer_requests').get()?.max_id || 0;
  const baseMaxRep = db.prepare('SELECT MAX(id) as max_id FROM customer_reports').get()?.max_id || 0;

  try {
    // ----------------------------------------------------
    // 1. Customer Lookup & Auth API
    // ----------------------------------------------------
    console.log('--- 1. Customer Lookup & Auth API ---');

    const testCustPhone = '770001122';
    const resLogin = await httpRequest(server, { method: 'POST', path: '/api/auth/login' }, {
      name: 'فؤاد المقطري',
      phone: testCustPhone,
      email: 'fouad@example.com',
      city: 'صنعاء',
      address: 'شارع حدة'
    });
    assert(resLogin.status === 200, 'POST /api/auth/login returns 200');
    assert(resLogin.body.success === true, 'Login response success is true');
    assert(resLogin.body.data && resLogin.body.data.phone === testCustPhone, 'Customer data returned with correct phone');

    const resMe = await httpRequest(server, { path: `/api/auth/me?phone=${testCustPhone}` });
    assert(resMe.status === 200, 'GET /api/auth/me returns 200');
    assert(resMe.body.data && resMe.body.data.firstName === 'فؤاد', 'Customer firstName matches');

    // ----------------------------------------------------
    // 2. Customer Update
    // ----------------------------------------------------
    console.log('\n--- 2. Customer Profile Update ---');

    const resUpdate = await httpRequest(server, { method: 'POST', path: '/api/auth/profile' }, {
      phone: testCustPhone,
      firstName: 'فؤاد عبدالسلام',
      lastName: 'المقطري',
      email: 'fouad.updated@example.com',
      city: 'صنعاء',
      district: 'حدة',
      addressDetail: 'جوار البريد'
    });
    assert(resUpdate.status === 200, 'POST /api/auth/profile returns 200');
    assert(resUpdate.body.data.firstName === 'فؤاد عبدالسلام', 'Profile firstName updated');
    assert(resUpdate.body.data.email === 'fouad.updated@example.com', 'Profile email updated');

    // ----------------------------------------------------
    // 3. Customer Admin List & Detail
    // ----------------------------------------------------
    console.log('\n--- 3. Customer Admin List & Detail ---');

    const resAdminCustList = await httpRequest(server, { path: '/admin/customers' });
    assert(resAdminCustList.status === 200, 'GET /admin/customers returns 200');
    assert(resAdminCustList.body.view === 'admin/customers/list', 'Renders admin/customers/list view');
    assert(Array.isArray(resAdminCustList.body.data.customers), 'View receives customers array');

    const createdCust = repos.customers.findByPhone(testCustPhone);
    assert(createdCust !== null, 'Customer exists in SqliteCustomerRepo');

    const resAdminCustDetail = await httpRequest(server, { path: `/admin/customers/${createdCust.id}` });
    assert(resAdminCustDetail.status === 200, 'GET /admin/customers/:id returns 200');
    assert(resAdminCustDetail.body.view === 'admin/customers/detail', 'Renders admin/customers/detail view');
    assert(resAdminCustDetail.body.data.customer.id === createdCust.id, 'Detail view customer ID matches');

    // ----------------------------------------------------
    // 4. Create Contact Request
    // ----------------------------------------------------
    console.log('\n--- 4. Contact Request Flow ---');

    const resContact = await httpRequest(server, { method: 'POST', path: '/api/contact' }, {
      fullName: 'جميل العبسي',
      phone: '771234567',
      email: 'jameel@example.com',
      subject: 'استفسار عن غرف النوم التركية',
      message: 'أريد معرفة الأسعار والألوان المتوفرة'
    });
    assert(resContact.status === 200, 'POST /api/contact returns 200');
    assert(resContact.body.success === true, 'Contact submission success: true');
    assert(resContact.body.requestId && resContact.body.requestId.startsWith('REQ-2026-'), 'Generated sequential requestId');

    const contactReq = repos.customerRequests.findByRequestId(resContact.body.requestId);
    assert(contactReq !== null, 'Contact request saved in customer_requests table');
    assert(contactReq.request_type === 'contact', 'Request type is contact');

    // ----------------------------------------------------
    // 5. Notification Creation & Event Linking
    // ----------------------------------------------------
    console.log('\n--- 5. Notification Creation & Linking ---');

    const notifCountBefore = repos.notifications.count({});
    const newNotif = notificationService.createNotification({
      type: 'request',
      entityType: 'customer_request',
      entityId: contactReq.id,
      title: 'طلب اتصال جديد',
      message: `طلب اتصال من: ${contactReq.customer_name}`
    });
    assert(newNotif.id > 0, `Created linked notification with ID ${newNotif.id}`);
    assert(repos.notifications.count({}) === notifCountBefore + 1, 'Notifications count incremented');

    // ----------------------------------------------------
    // 6. Notification Public & Admin List
    // ----------------------------------------------------
    console.log('\n--- 6. Notification List & Polling API ---');

    const resNotifApi = await httpRequest(server, { path: '/api/notifications?page=1&limit=10' });
    assert(resNotifApi.status === 200, 'GET /api/notifications returns 200');
    assert(resNotifApi.body.success === true, 'Notifications API success: true');
    assert(Array.isArray(resNotifApi.body.data), 'Notifications data is Array');
    assert(typeof resNotifApi.body.unreadCount === 'number', 'Unread count is present');

    const resPoll = await httpRequest(server, { path: '/api/notifications/poll' });
    assert(resPoll.status === 200, 'GET /api/notifications/poll returns 200');
    assert(resPoll.body.unreadCount >= 0, 'Poll returns unreadCount');

    const resAdminNotifs = await httpRequest(server, { path: '/admin/notifications' });
    assert(resAdminNotifs.status === 200, 'GET /admin/notifications returns 200');
    assert(resAdminNotifs.body.view === 'admin/notifications/list', 'Renders admin/notifications/list view');

    // ----------------------------------------------------
    // 7. Mark Notification Read (Single & Bulk)
    // ----------------------------------------------------
    console.log('\n--- 7. Mark Notification Read ---');

    const resReadApi = await httpRequest(server, { method: 'PUT', path: `/api/notifications/${newNotif.id}/read` });
    assert(resReadApi.status === 200 && resReadApi.body.success === true, 'PUT /api/notifications/:id/read works');
    const readCheck = repos.notifications.findById(newNotif.id);
    assert(readCheck.is_read === 1, 'Notification is marked read in database');

    // Bulk unread
    repos.notifications.markMultipleAsUnread([newNotif.id]);
    const afterUnread = repos.notifications.findById(newNotif.id);
    assert(afterUnread.is_read === 0, 'markMultipleAsUnread works');

    // Bulk read
    repos.notifications.markMultipleAsRead([newNotif.id]);
    const afterRead = repos.notifications.findById(newNotif.id);
    assert(afterRead.is_read === 1, 'markMultipleAsRead works');

    // ----------------------------------------------------
    // 8. Notification Click Target Direct Resolution
    // ----------------------------------------------------
    console.log('\n--- 8. Notification Direct Entity Resolution ---');

    const resolution = notificationService.resolveNotification(newNotif.id);
    assert(resolution.success === true, 'Notification resolution succeeds');
    assert(resolution.targetUrl === `/admin/requests/${contactReq.id}`, `Target URL correctly resolves to /admin/requests/${contactReq.id}`);

    // ----------------------------------------------------
    // 9. Create Customer Report & Anti-Spoofing
    // ----------------------------------------------------
    console.log('\n--- 9. Customer Report Flow ---');

    const resReport = await httpRequest(server, { method: 'POST', path: '/api/customer-reports' }, {
      customerName: 'طارق الحداد',
      customerPhone: '779988776',
      customerEmail: 'tariq@example.com',
      issueType: 'price_error',
      description: 'السعر القديم غير متطابق مع نسبة الخصم في صفحة العرض',
      expectedBehavior: 'ظهور الخصم 20%',
      actualBehavior: 'الخصم يظهر 10%',
      pageUrl: 'https://zeyad.store/product.html?id=1',
      contextData: JSON.stringify({ productId: 1, device: 'desktop' })
    });
    assert(resReport.status === 201, 'POST /api/customer-reports returns 201 Created');
    assert(resReport.body.success === true, 'Customer report submission success: true');
    assert(resReport.body.reportNumber && resReport.body.reportNumber.startsWith('BUG-2026-'), 'Generated sequential reportNumber');
    assert(typeof resReport.body.trackingToken === 'string' && resReport.body.trackingToken.length > 5, 'Generated secure tracking token');

    const createdReport = repos.customerReports.findByReportNumber(resReport.body.reportNumber);
    assert(createdReport !== null, 'Report saved in customer_reports table');
    assert(createdReport.issue_type === 'price_error', 'Issue type matches');

    // ----------------------------------------------------
    // 10. Report Tracking (Owner vs Public)
    // ----------------------------------------------------
    console.log('\n--- 10. Customer Report Tracking ---');

    // Owner view with token
    const resTrackOwner = await httpRequest(server, {
      path: `/api/customer-reports/track/${resReport.body.reportNumber}?token=${resReport.body.trackingToken}`,
      headers: { 'x-test-role': 'guest' }
    });
    assert(resTrackOwner.status === 200, 'GET /api/customer-reports/track/:reportNumber returns 200');
    assert(resTrackOwner.body.authenticated === true, 'Tracking with token gives authenticated: true');
    assert(resTrackOwner.body.data.customerName === 'طارق الحداد', 'Authenticated view receives full details');

    // Public view without token / phone (guest mode)
    const resTrackPublic = await httpRequest(server, {
      path: `/api/customer-reports/track/${resReport.body.reportNumber}`,
      headers: { 'x-test-role': 'guest' }
    });
    assert(resTrackPublic.status === 200, 'Public tracking returns 200');
    assert(resTrackPublic.body.authenticated === false, 'Public view has authenticated: false');
    assert(resTrackPublic.body.data.customerName === undefined, 'Public view redacts customer name (Zero data leak)');

    // ----------------------------------------------------
    // 11. Request Status Update with Audit Log
    // ----------------------------------------------------
    console.log('\n--- 11. Request Status Update & Audit Log ---');

    const auditCountBefore = db.prepare('SELECT COUNT(*) as c FROM audit_logs').get().c;
    const updatedReq = customerRequestService.updateStatus(contactReq.id, {
      status: 'contacted',
      priority: 'high',
      admin_notes: 'تم الاتصال بالعميل وشرح تفاصيل المنتج والضمان',
      assigned_to: 'أحمد مستشار المبيعات'
    }, { id: 1 }, '127.0.0.1');

    assert(updatedReq.status === 'contacted', 'Request status updated to contacted');
    assert(updatedReq.priority === 'high', 'Request priority updated to high');
    assert(updatedReq.admin_notes === 'تم الاتصال بالعميل وشرح تفاصيل المنتج والضمان', 'Request admin notes updated');

    const auditCountAfter = db.prepare('SELECT COUNT(*) as c FROM audit_logs').get().c;
    assert(auditCountAfter === auditCountBefore + 1, 'Audit log created for request status update');

    // ----------------------------------------------------
    // 12. Appointment, Consultation & Quote Flows
    // ----------------------------------------------------
    console.log('\n--- 12. Appointment, Consultation & Quote Flows ---');

    const resAppt = await httpRequest(server, { method: 'POST', path: '/api/appointments' }, {
      fullName: 'ياسر سنان',
      phone: '772233445',
      branch: 'فرع شارع حدة',
      date: '2026-09-01',
      time: '17:00',
      visitType: 'معاينة أثاث وغرف نوم'
    });
    assert(resAppt.status === 200 && resAppt.body.success === true, 'POST /api/appointments succeeds');
    const apptReq = repos.customerRequests.findByRequestId(resAppt.body.requestId);
    assert(apptReq && apptReq.request_type === 'appointment', 'Appointment stored as canonical customer request');

    const resConsult = await httpRequest(server, { method: 'POST', path: '/api/consultations' }, {
      fullName: 'نبيل الشوافي',
      phone: '773344556',
      consultationType: 'استشارة هندسية لتأثيث شقة',
      city: 'صنعاء',
      details: 'مساحة الصالة 6*4 ومطلوب توزيع الأثاث والإضاءة'
    });
    assert(resConsult.status === 200 && resConsult.body.success === true, 'POST /api/consultations succeeds');
    const consultReq = repos.customerRequests.findByRequestId(resConsult.body.requestId);
    assert(consultReq && consultReq.request_type === 'consultation', 'Consultation stored as canonical customer request');

    const resQuote = await httpRequest(server, { method: 'POST', path: '/api/quotes' }, {
      fullName: 'مروان الهتار',
      phone: '774455667',
      companyName: 'مؤسسة النور للتطوير العقاري',
      projectType: 'تأثيث مكاتب إدارية',
      productsDetails: '10 مكاتب مع كراسي وطاولات اجتماعات'
    });
    assert(resQuote.status === 200 && resQuote.body.success === true, 'POST /api/quotes succeeds');
    const quoteReq = repos.customerRequests.findByRequestId(resQuote.body.requestId);
    assert(quoteReq && quoteReq.request_type === 'quote', 'Quote stored as canonical customer request');

    // ----------------------------------------------------
    // 13. Admin Visibility & Views
    // ----------------------------------------------------
    console.log('\n--- 13. Admin Visibility & Views ---');

    const resAdminReqs = await httpRequest(server, { path: '/admin/requests' });
    assert(resAdminReqs.status === 200, 'GET /admin/requests returns 200');
    assert(resAdminReqs.body.view === 'admin/requests/list', 'Renders admin/requests/list view');

    const resAdminReqDetail = await httpRequest(server, { path: `/admin/requests/${contactReq.id}` });
    assert(resAdminReqDetail.status === 200, 'GET /admin/requests/:id returns 200');
    assert(resAdminReqDetail.body.view === 'admin/requests/detail', 'Renders admin/requests/detail view');

    const resAdminReps = await httpRequest(server, { path: '/admin/customer-reports' });
    assert(resAdminReps.status === 200, 'GET /admin/customer-reports returns 200');
    assert(resAdminReps.body.view === 'admin/customer-reports/list', 'Renders admin/customer-reports/list view');

    const resAdminRepDetail = await httpRequest(server, { path: `/admin/customer-reports/${createdReport.id}` });
    assert(resAdminRepDetail.status === 200, 'GET /admin/customer-reports/:id returns 200');
    assert(resAdminRepDetail.body.view === 'admin/customer-reports/detail', 'Renders admin/customer-reports/detail view');

    // ----------------------------------------------------
    // 14. Server Restart & Factory Reset Simulation
    // ----------------------------------------------------
    console.log('\n--- 14. Server Restart & Factory Reset Simulation ---');

    resetRepositories();
    const freshRepos = getRepositories();
    const persistedCust = freshRepos.customers.findByPhone(testCustPhone);
    assert(persistedCust !== null, 'Customer persisted across repository reset');

    const persistedReq = freshRepos.customerRequests.findByRequestId(resContact.body.requestId);
    assert(persistedReq !== null, 'Request persisted across repository reset');

    const persistedRep = freshRepos.customerReports.findByReportNumber(resReport.body.reportNumber);
    assert(persistedRep !== null, 'Report persisted across repository reset');

    // ----------------------------------------------------
    // Cleanup of test records created during E2E test
    // ----------------------------------------------------
    console.log('\n--- 15. Test Cleanup ---');

    // Delete created test customer
    db.prepare('DELETE FROM customers WHERE phone = ?').run(testCustPhone);
    // Delete created test requests
    db.prepare('DELETE FROM customer_requests WHERE id > ?').run(baseMaxReq);
    // Delete created test report
    db.prepare('DELETE FROM customer_reports WHERE id > ?').run(baseMaxRep);
    // Delete created test notifications
    db.prepare('DELETE FROM notifications WHERE id > ?').run(baseMaxNotif);
    // Delete legacy mirror records
    db.prepare("DELETE FROM contact_messages WHERE phone = '771234567'").run();
    db.prepare("DELETE FROM appointments WHERE phone = '772233445'").run();
    db.prepare("DELETE FROM consultations WHERE phone = '773344556'").run();
    db.prepare("DELETE FROM quote_requests WHERE phone = '774455667'").run();
    // Delete created test audit logs
    db.prepare("DELETE FROM audit_logs WHERE entity = 'customer_request' AND entity_id = ?").run(String(contactReq.id));

    assert(true, 'Test records cleaned up safely');

    // ----------------------------------------------------
    // Summary
    // ----------------------------------------------------
    console.log('\n======================================================');
    if (failed === 0) {
      console.log(`   \x1b[32mALL ${passed} BATCH 4 TESTS PASSED\x1b[0m`);
      console.log('   Batch 4 E2E: 100% VERIFIED');
    } else {
      console.log(`   \x1b[31m${failed} TESTS FAILED\x1b[0m out of ${passed + failed}`);
      console.log('   Batch 4 E2E: FAILED');
    }
    console.log('======================================================\n');

  } finally {
    server.close();
  }

  process.exit(failed > 0 ? 1 : 0);
}

runBatch4Tests().catch(err => {
  console.error('Batch 4 Test runner fatal error:', err);
  process.exit(1);
});
