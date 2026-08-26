const http = require('http');
const express = require('express');
const { getDb } = require('./config/database');

const authApiRoute = require('./routes/api/auth');
const notifApiRoute = require('./routes/api/notifications');
const adminCustRoute = require('./routes/admin/customers');
const adminNotifRoute = require('./routes/admin/notifications');
const adminReqRoute = require('./routes/admin/requests');
const adminRepRoute = require('./routes/admin/customer-reports');

async function benchmark() {
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Mock admin session
  app.use((req, res, next) => {
    req.session = {
      admin: { id: 1, username: 'admin', role: 'admin', role_id: 1 },
      customer: { id: 1, phone: '775010726' },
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
  app.use('/admin/customers', adminCustRoute);
  app.use('/admin/notifications', adminNotifRoute);
  app.use('/admin/requests', adminReqRoute);
  app.use('/admin/customer-reports', adminRepRoute);

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  async function request(path) {
    const start = performance.now();
    await new Promise((resolve, reject) => {
      http.get(`http://127.0.0.1:${port}${path}`, (res) => {
        let data = '';
        res.on('data', c => { data += c; });
        res.on('end', resolve);
      }).on('error', reject);
    });
    return performance.now() - start;
  }

  // Warm up
  for (let i = 0; i < 5; i++) {
    await request('/api/auth/me?phone=775010726');
    await request('/api/notifications');
    await request('/admin/requests');
    await request('/admin/customer-reports');
  }

  const samples = 30;
  const metrics = {
    customerLookup: [],
    notificationList: [],
    requestsList: [],
    reportsList: []
  };

  for (let i = 0; i < samples; i++) {
    metrics.customerLookup.push(await request('/api/auth/me?phone=775010726'));
    metrics.notificationList.push(await request('/api/notifications?page=1&limit=20'));
    metrics.requestsList.push(await request('/admin/requests?page=1&limit=20'));
    metrics.reportsList.push(await request('/admin/customer-reports?page=1&limit=20'));
  }

  server.close();

  const avg = arr => parseFloat((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2));

  const result = {
    customerLookupAvgMs: avg(metrics.customerLookup),
    notificationListAvgMs: avg(metrics.notificationList),
    requestsListAvgMs: avg(metrics.requestsList),
    reportsListAvgMs: avg(metrics.reportsList)
  };

  console.log(JSON.stringify(result, null, 2));
}

benchmark().catch(err => {
  console.error('Benchmark error:', err);
  process.exit(1);
});
