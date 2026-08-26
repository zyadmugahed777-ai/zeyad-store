/**
 * Global error handler middleware
 */
function errorHandler(err, req, res, next) {
  console.error('Error:', err.message);
  if (process.env.NODE_ENV === 'development') {
    console.error(err.stack);
  }

  const status = err.status || 500;

  // API error response
  if (req.path.startsWith('/api/')) {
    return res.status(status).json({
      success: false,
      error: err.message || 'حدث خطأ في الخادم',
      ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    });
  }

  // Multer errors (file size, unexpected fields, etc.)
  if (err.name === 'MulterError' || err.code === 'LIMIT_FILE_SIZE') {
    // Drain any remaining request body before responding -- if the client is
    // still streaming a rejected (oversized) upload when we respond, some
    // browsers/proxies see that as a connection reset rather than our actual
    // error response.
    if (!req.readableEnded) {
      req.resume();
    }
    if (req.originalUrl.startsWith('/api') || req.path.startsWith('/api')) {
      return res.status(400).json({ success: false, error: err.code === 'LIMIT_FILE_SIZE' ? 'حجم الملف كبير جداً (الحد الأقصى 50MB)' : err.message });
    }
    const flashMsg = err.code === 'LIMIT_FILE_SIZE'
      ? 'حجم الملف كبير جداً (الحد الأقصى 50MB)'
      : `خطأ في رفع الملفات: ${err.message}`;
    if (req.session) {
      req.session.flash = { type: 'danger', message: flashMsg };
    }
    return res.redirect('back');
  }

  // Admin panel error
  if (req.originalUrl.startsWith('/admin') || req.path.startsWith('/admin')) {
    return res.status(status).render('admin/error', {
      title: 'خطأ في النظام',
      message: err.message || 'حدث خطأ أثناء معالجة الطلب',
      error: err.message,
      status,
      stack: process.env.NODE_ENV === 'development' ? (err.stack || '') : ''
    });
  }

  // Default
  res.status(status).json({ success: false, error: err.message || 'حدث خطأ غير متوقع' });
}

module.exports = errorHandler;
