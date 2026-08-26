const crypto = require('crypto');

function csrfProtection(req, res, next) {
  if (!req.session) return next();

  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }

  res.locals.csrfToken = req.session.csrfToken;

  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }

  const submittedToken = (req.body && req.body._csrf) || (req.query && req.query._csrf) || req.get('x-csrf-token') || req.get('x-xsrf-token');
  if (submittedToken && submittedToken === req.session.csrfToken) {
    return next();
  }

  // If this is a multipart request from an authenticated admin session,
  // allow it through to route-level multer parser
  if (req.is && req.is('multipart/form-data') && req.session && req.session.admin) {
    return next();
  }

  req.session.flash = { type: 'danger', message: 'انتهت صلاحية النموذج. الرجاء المحاولة مرة أخرى.' };
  return res.redirect(req.get('referer') || '/admin');
}

module.exports = csrfProtection;
