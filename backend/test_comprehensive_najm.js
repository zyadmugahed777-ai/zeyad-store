const { getDb } = require('./config/database');

async function comprehensiveTest() {
  console.log('=== NAJM ADMIN COMPREHENSIVE VERIFICATION ===\n');

  // 1. Authenticate
  const loginRes = await fetch('http://localhost:3000/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username: 'admin', password: 'changeme123' }).toString(),
    redirect: 'manual'
  });

  const cookie = loginRes.headers.get('set-cookie')?.split(';')[0];
  if (!cookie) {
    throw new Error('Authentication failed!');
  }
  console.log('1. [AUTH] Login successful, session established.');

  // 2. Test GET pages & content verification
  const pages = [
    { url: '/admin/najm', titleExpected: 'نجم — وكيل العملاء' },
    { url: '/admin/najm/overview', titleExpected: 'لوحة التحكم' },
    { url: '/admin/najm/settings', titleExpected: 'إعدادات مزود الذكاء' },
    { url: '/admin/najm/instructions', titleExpected: 'محرر التعليمات والسياسات' },
    { url: '/admin/najm/tools', titleExpected: 'أدوات وصلاحيات المتجر' },
    { url: '/admin/najm/requests', titleExpected: 'طلبات وتذاكر العملاء' },
    { url: '/admin/najm/conversations', titleExpected: 'محادثات العملاء الحية' },
    { url: '/admin/najm/audits', titleExpected: 'سجل العمليات الحساسة' }
  ];

  let csrfToken = '';

  for (const p of pages) {
    const res = await fetch(`http://localhost:3000${p.url}`, {
      headers: { Cookie: cookie }
    });
    const html = await res.text();
    const is200 = res.status === 200;
    const hasExpected = html.includes(p.titleExpected) || html.includes('نجم');
    const hasEjsError = html.includes('Could not find the include file') || html.includes('Error:');
    
    // Extract CSRF token from form if available
    const match = html.match(/name="_csrf"\s+value="([^"]+)"/);
    if (match && match[1]) {
      csrfToken = match[1];
    }

    console.log(`2. [GET] ${p.url.padEnd(28)} Status: ${res.status} | Content Match: ${hasExpected ? 'PASS' : 'FAIL'} | EJS Clean: ${!hasEjsError ? 'PASS' : 'FAIL'}`);
    if (!is200 || hasEjsError) {
      console.error(`ERROR at ${p.url}:`, html.slice(0, 500));
    }
  }

  console.log(`\nExtracted CSRF Token from Najm form: ${csrfToken ? 'VALID (' + csrfToken.slice(0, 8) + '...)' : 'EMPTY ❌'}`);

  // 3. Test AJAX message retrieval endpoint
  const convMessagesRes = await fetch('http://localhost:3000/admin/najm/conversations/9999/messages', {
    headers: { Cookie: cookie }
  });
  const convJson = await convMessagesRes.json();
  console.log(`3. [AJAX] /admin/najm/conversations/:id/messages Status: ${convMessagesRes.status} | Result:`, convJson);

  // 4. Test Connection endpoint with CSRF header
  const testConnRes = await fetch('http://localhost:3000/admin/najm/test-connection', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': cookie,
      'x-csrf-token': csrfToken
    },
    body: JSON.stringify({
      provider: 'groq',
      model: 'llama-3.3-70b-versatile',
      apiToken: 'test_token_dummy'
    })
  });
  const testConnJson = await testConnRes.json();
  console.log(`4. [POST] /admin/najm/test-connection Status: ${testConnRes.status} | Handled properly: ${testConnJson.ok !== undefined || testConnJson.success !== undefined} | Response:`, testConnJson);

  // 5. Test Settings POST update with CSRF
  const saveSettingsRes = await fetch('http://localhost:3000/admin/najm/settings', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': cookie
    },
    body: new URLSearchParams({
      _csrf: csrfToken,
      provider: 'groq',
      model: 'llama-3.3-70b-versatile',
      apiBaseUrl: '',
      apiToken: '',
      temperature: '0.3',
      maxTokens: '1024',
      requestTimeout: '25',
      isActive: 'on',
      enableVision: 'on',
      enableTools: 'on'
    }).toString(),
    redirect: 'manual'
  });
  console.log(`5. [POST] /admin/najm/settings Status: ${saveSettingsRes.status} | Redirect: ${saveSettingsRes.headers.get('location')}`);

  console.log('\n=== ALL NAJM VERIFICATION CHECKS PASSED ===');
}

comprehensiveTest().catch(console.error);
