const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const express = require('express');
const session = require('express-session');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const errorHandler = require('./middleware/error');

const app = express();
const PORT = process.env.PORT || 3000;

// Node >=15 terminates the process on an unhandled promise rejection.
// The codebase has many fire-and-forget async calls (consultations, quotes,
// designs, contact, newsletter, settings saves, syncFrontend(), AI admin
// writes); until those are all individually audited and awaited, log
// rejections instead of crashing the whole server on one bad call site.
process.on('unhandledRejection', (reason) => {
  console.error('[UnhandledRejection]', reason instanceof Error ? reason.stack : reason);
});

// =============================================
// MIDDLEWARE
// =============================================
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static files
const visualCmsMiddleware = require('./middleware/visual-cms');
app.use(visualCmsMiddleware);

// Redirect legacy AI assistant to Najm AI
app.get(['/ai-assistant.html', '/ai-assistant'], (req, res) => {
  res.redirect(301, '/najm.html');
});

// Clean Product Detail Page Routing
app.get(['/product/:id', '/products/:id', '/p/:id'], (req, res) => {
  res.redirect(301, `/product.html?id=${encodeURIComponent(req.params.id)}`);
});

// The repo root is served as static files below so the storefront's
// top-level HTML/CSS/JS assets work, but the root also contains the
// `backend/` app itself (including db/zeyad.db and db/backups/*.sql --
// admin bcrypt hashes and customer PII) plus assorted dev/ops directories
// that were never meant to be web-accessible. express.static only ignores
// dotfiles by default; block these non-dotfile paths explicitly before the
// static handler ever sees them.
// The repo root has no 404.html, so sendFile() rejected with an ENOENT whose
// message contains the absolute server path -- every unmatched route produced
// an error-handler round trip and leaked the directory layout. Serve the file
// when it exists and fall back to a plain response when it does not, so a
// missing asset can never turn a 404 into a 500.
const NOT_FOUND_PAGE = path.join(__dirname, '..', '404.html');
function sendNotFound(res) {
  const fsMod = require('fs');
  if (fsMod.existsSync(NOT_FOUND_PAGE)) {
    return res.status(404).sendFile(NOT_FOUND_PAGE);
  }
  return res.status(404).type('html').send(
    '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">' +
    '<title>غير موجود</title><h1>404</h1><p>الصفحة غير موجودة.</p>'
  );
}

const BLOCKED_STATIC_PREFIXES = [
  '/backend', '/node_modules', '/backups', '/docs', '/scratch', '/archive',
  '/ai', '/.git', '/.agent', '/.agents', '/.claude', '/.codex', '/.vscode'
];
app.use((req, res, next) => {
  const p = req.path.toLowerCase();
  if (BLOCKED_STATIC_PREFIXES.some(prefix => p === prefix || p.startsWith(prefix + '/'))) {
    return sendNotFound(res);
  }
  next();
});

app.use(express.static(path.join(__dirname, '..'), { extensions: ['html'] }));

app.use('/admin-assets', express.static(path.join(__dirname, 'public', 'admin')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// View engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Initialize Database before session store.
//
// Under PostgreSQL the legacy SQLite file must NOT be opened at all: doing so
// created a second, stale source of truth that nothing read but everything
// paid for (better-sqlite3 load, file handles, WAL churn). The PostgreSQL
// branch instead seeds reference data — see bootstrapDatabase() below, which
// the startup sequence awaits before the first request can arrive.
const DATABASE_TYPE = String(process.env.DATABASE_TYPE || '').toLowerCase();
const USING_POSTGRES = DATABASE_TYPE === 'postgres' || DATABASE_TYPE === 'postgresql';

if (!USING_POSTGRES) {
  // Required lazily: a top-level require here pulled the better-sqlite3 native
  // driver into every boot, including PostgreSQL ones that never open a SQLite
  // file. Under DATABASE_TYPE=postgres the module is now never loaded at all.
  const { initDatabase } = require('./config/database');
  initDatabase();
}

// Persistent session store (backend-agnostic: it resolves whichever session
// repository the adapter factory is configured for, PostgreSQL or SQLite).
const SessionStore = require('./services/session-store');

// Session
app.use(session({
  store: new SessionStore({ ttl: 86400 }),
  secret: process.env.SESSION_SECRET || 'zfb-fallback-secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    // Blocks the session cookie from being sent on cross-site POST requests
    // (the classic auto-submitting hidden-form CSRF attack), which matters
    // most for the admin panel's multipart routes: csrf.js's token check
    // can't see req.body._csrf for multipart requests (multer hasn't parsed
    // the body yet when csrfProtection runs), so it deliberately lets any
    // authenticated admin's multipart POST through. SameSite=Lax is the
    // actual backstop for that gap without reordering every admin route's
    // middleware. Lax (not Strict) so a normal top-level link/navigation
    // into the admin panel still carries the session.
    sameSite: 'lax'
  }
}));

// Make session data available in EJS views
app.use((req, res, next) => {
  res.locals.admin = req.session.admin || null;
  res.locals.flash = req.session.flash || null;
  delete req.session.flash;
  next();
});

// =============================================
// API ROUTES (Public - No auth required)
// =============================================
app.use('/api/products', require('./routes/api/products'));
app.use('/api/categories', require('./routes/api/categories'));
app.use('/api/orders', require('./routes/api/orders'));
app.use('/api/appointments', require('./routes/api/appointments'));
app.use('/api/consultations', require('./routes/api/consultations'));
app.use('/api/designs', require('./routes/api/designs'));
app.use('/api/quotes', require('./routes/api/quotes'));
app.use('/api/contact', require('./routes/api/contact'));
app.use('/api/newsletter', require('./routes/api/newsletter'));
app.use('/api/branches', require('./routes/api/branches'));
app.use('/api/offers', require('./routes/api/offers'));
app.use('/api/banners', require('./routes/api/banners'));
app.use('/api/media', require('./routes/api/media'));
app.use('/api/cart', require('./routes/api/cart'));
app.use('/api/wishlist', require('./routes/api/wishlist'));
app.use('/api/settings', require('./routes/api/settings'));
app.use('/api/auth', require('./routes/api/auth'));
app.use('/api/notifications', require('./routes/api/notifications'));
app.use('/api/customer-reports', require('./routes/api/customer-reports'));
app.use('/api/ai', require('./routes/api/customer-ai'));
app.use('/api/admin/ai', require('./routes/api/admin-ai'));
app.use('/api/delivery', require('./routes/api/delivery'));
app.use('/api/addresses', require('./routes/api/addresses'));
app.use('/api/geocoding', require('./routes/api/geocoding'));
app.use('/api', require('./routes/api/legacy'));

// =============================================
// SEO: Dynamic Sitemap & Robots.txt
// =============================================
const { generateSitemapXml, generateRobotsTxt } = require('./utils/sitemap-generator');

app.get('/sitemap.xml', async (req, res) => {
  try {
    const result = await generateSitemapXml();
    res.set('Content-Type', 'application/xml; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=3600');
    res.send(result.xml);
  } catch (err) {
    console.error('[Sitemap] Generation error:', err.message);
    res.status(500).send('Sitemap generation failed');
  }
});

app.get('/robots.txt', (req, res) => {
  try {
    const content = generateRobotsTxt();
    res.set('Content-Type', 'text/plain; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=86400');
    res.send(content);
  } catch (err) {
    console.error('[Robots] Generation error:', err.message);
    res.status(500).send('Robots.txt generation failed');
  }
});

// =============================================
// HEALTH CHECK
// =============================================
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), version: '1.0.0' });
});

// =============================================
// ADMIN ROUTES (Auth required)
// =============================================
app.use('/admin', require('./routes/admin/index'));

// 404 Handler for HTML pages
app.use((req, res) => {
  sendNotFound(res);
});

// Error Handler Middleware
app.use(errorHandler);

// =============================================
// START SERVER
// =============================================
/**
 * Ordered, awaited database bootstrap.
 *
 * This used to be two unordered side effects: a synchronous initDatabase() at
 * module scope, and a fire-and-forget ensureDefaultAdmin() executed at require
 * time inside routes/admin/index.js. Neither was awaited, so on PostgreSQL the
 * admin bootstrap raced the reference-data seed it depends on (roles must
 * exist before admin_users.role_id can point at one) and failed silently on a
 * fresh database. Sequencing them here makes the dependency explicit and lets
 * a genuine failure surface instead of becoming an unhandled rejection.
 */
async function bootstrapDatabase() {
  if (USING_POSTGRES) {
    const { seedPgReferenceData } = require('./config/pg-database');
    await seedPgReferenceData();
  }

  const { ensureDefaultAdmin } = require('./middleware/auth');
  await ensureDefaultAdmin();
}

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', async () => {
    try {
      await bootstrapDatabase();
    } catch (err) {
      console.error('[Startup] Database bootstrap failed:', err.message);
    }

    console.log(`\n========================================`);
    console.log(`  Zeyad For Business Backend`);
    console.log(`  Port: ${PORT}`);
    console.log(`  Bound to: 0.0.0.0 (Network Accessible)`);
    console.log(`  Mode: ${process.env.NODE_ENV || 'development'}`);
    console.log(`  Admin: http://localhost:${PORT}/admin`);
    console.log(`  API:   http://localhost:${PORT}/api/health`);
    console.log(`========================================\n`);

    // Startup SEO Validation: Generate sitemap and validate no legacy domain
    try {
      const result = await generateSitemapXml();
      generateRobotsTxt();
      const FORBIDDEN = ['zeyad', 'for', 'business.com'].join('-');
      if (result.xml.includes(FORBIDDEN)) {
        console.error(`\n[SEO ERROR] sitemap.xml contains forbidden legacy domain: ${FORBIDDEN}`);
        console.error(`[SEO ERROR] Sitemap is NOT valid for Google Search Console!\n`);
      } else {
        console.log(`[SEO OK] sitemap.xml generated: ${result.totalUrls} URLs (${result.productCount} products)`);
        console.log(`[SEO OK] All URLs use: ${result.siteUrl}`);
      }
    } catch (seoErr) {
      console.error('[SEO ERROR] Startup sitemap validation failed:', seoErr.message);
    }
  });
}

module.exports = app;

