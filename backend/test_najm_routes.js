const http = require('http');
const { getDb } = require('./config/database');
const bcrypt = require('bcryptjs');

// Test running against localhost:3000
async function test() {
  console.log('--- Starting Admin Najm Routing Test ---');

  // Step 1: Check admin credentials
  const db = getDb();
  let admin = db.prepare("SELECT * FROM admin_users WHERE username = 'admin'").get();
  console.log('Admin user found:', admin ? { id: admin.id, username: admin.username, role_id: admin.role_id } : 'NO');

  // Step 2: Test login via POST /admin/login
  const loginPayload = new URLSearchParams({
    username: process.env.ADMIN_USERNAME || 'admin',
    password: process.env.ADMIN_PASSWORD || 'changeme123'
  }).toString();

  const loginRes = await fetch('http://localhost:3000/admin/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: loginPayload,
    redirect: 'manual'
  });

  console.log('Login response status:', loginRes.status);
  const cookieHeader = loginRes.headers.get('set-cookie');
  console.log('Set-Cookie received:', !!cookieHeader);

  if (!cookieHeader) {
    console.error('Failed to get session cookie! Headers:', Object.fromEntries(loginRes.headers.entries()));
    return;
  }

  const cookie = cookieHeader.split(';')[0];
  console.log('Session Cookie:', cookie);

  // Step 3: Test all Najm endpoints
  const endpoints = [
    '/admin/najm',
    '/admin/najm/overview',
    '/admin/najm/settings',
    '/admin/najm/instructions',
    '/admin/najm/tools',
    '/admin/najm/requests',
    '/admin/najm/conversations',
    '/admin/najm/audits',
    '/admin/ai-employee',
    '/admin/dashboard'
  ];

  for (const ep of endpoints) {
    try {
      const res = await fetch(`http://localhost:3000${ep}`, {
        headers: {
          'Cookie': cookie
        },
        redirect: 'manual'
      });

      const body = await res.text();
      const hasError = body.includes('Cannot GET') || body.includes('Error:') || res.status >= 400;
      console.log(`Endpoint: ${ep.padEnd(30)} | Status: ${res.status} | Location: ${res.headers.get('location') || '-'} | Success: ${!hasError && res.status === 200 ? '✅ YES' : '❌ NO'}`);
      if (hasError || res.status !== 200) {
        console.log('Snippet of body:', body.slice(0, 300));
      }
    } catch (err) {
      console.error(`Endpoint ${ep} error:`, err.message);
    }
  }
}

test();
