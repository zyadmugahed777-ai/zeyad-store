/**
 * Common helpers for Zeyad For Business Backend
 */

/**
 * Format price with mathematical conversion according to currency.
 * Base price in database is in Saudi Riyal (SAR).
 * Exchange Rates:
 * 1 SAR = 140 YER (ريال يمني)
 * 1 USD = 3.75 SAR (دولار أمريكي)
 */
function formatPrice(amount, currency = 'SAR', exchangeRateSarToYer = 140) {
  if (amount == null || isNaN(amount)) {
    const c = (currency || 'SAR').toUpperCase();
    return c === 'USD' ? '$0' : (c === 'YER' || c === 'ر.ي' ? '0 ر.ي' : '0 ر.س');
  }
  
  const num = Number(amount);
  const cur = (currency || 'SAR').toUpperCase();
  const yerRate = Number(exchangeRateSarToYer) || 140;

  if (cur === 'YER' || cur === 'ر.ي') {
    const converted = Math.round(num * yerRate);
    return new Intl.NumberFormat('ar-SA').format(converted) + ' ر.ي';
  } else if (cur === 'USD' || cur === '$') {
    const converted = (num / 3.75);
    return '$' + new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(converted);
  } else {
    // Default SAR (ريال سعودي)
    return new Intl.NumberFormat('ar-SA').format(num) + ' ر.س';
  }
}

/**
 * Format date for display (Arabic-friendly)
 */
/**
 * Render a date for an <input type="date"> (YYYY-MM-DD).
 *
 * The admin forms used to do `row.start_date.split('T')[0]` and
 * `row.start_date.replace(' ', 'T')` directly in the template. That worked
 * on SQLite, which hands back date columns as strings. PostgreSQL hands back
 * a real Date object, which has neither .split nor .replace -- so opening any
 * coupon, banner or offer that had a date set died with
 * "coupon.start_date.split is not a function" and rendered a 500 page.
 *
 * Accepts a Date, an ISO string, a "YYYY-MM-DD HH:mm:ss" string, or null.
 * Returns '' for anything unusable so the input simply renders empty.
 *
 * Uses local calendar fields, not toISOString(), so a date does not shift a
 * day backwards for anyone east of UTC (Yemen is UTC+3).
 */
function toDateInput(value) {
  const d = toDateOrNull(value);
  if (!d) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Render a date for an <input type="datetime-local"> (YYYY-MM-DDTHH:mm).
 * Same reasoning as toDateInput above.
 */
function toDateTimeInput(value) {
  const d = toDateOrNull(value);
  if (!d) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toDateOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  // "2026-08-27 10:30:00" is not valid ISO-8601; normalise before parsing.
  const d = new Date(typeof value === 'string' ? value.replace(' ', 'T') : value);
  return isNaN(d.getTime()) ? null : d;
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleDateString('ar-YE', {
    year: 'numeric', month: 'long', day: 'numeric'
  });
}

/**
 * Format date-time for display
 */
function formatDateTime(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleDateString('ar-YE', {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

/**
 * Validate Yemeni phone number
 */
function isValidYemeniPhone(phone) {
  if (!phone) return false;
  const cleaned = phone.replace(/[\s\-\(\)]/g, '');
  return /^(00967|\+967|7)\d{8,9}$/.test(cleaned);
}

/**
 * Normalize phone number to standard format
 */
function normalizePhone(phone) {
  if (!phone) return '';
  let cleaned = phone.replace(/[\s\-\(\)]/g, '');
  if (cleaned.startsWith('00967')) cleaned = cleaned.substring(5);
  else if (cleaned.startsWith('+967')) cleaned = cleaned.substring(4);
  else if (cleaned.startsWith('967')) cleaned = cleaned.substring(3);
  return cleaned;
}

/**
 * Parse pagination params from query string
 */
function parsePagination(query, defaultLimit = 20) {
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit) || defaultLimit));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

/**
 * Build pagination info object
 */
function paginationInfo(page, limit, totalItems) {
  const totalPages = Math.ceil(totalItems / limit);
  return {
    page,
    limit,
    totalItems,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1
  };
}

/**
 * Sanitize string input
 */
function sanitize(str) {
  if (!str) return '';
  return String(str).trim();
}

/**
 * Get status badge color
 */
function statusColor(status) {
  const colors = {
    'pending': '#f59e0b',
    'confirmed': '#3b82f6',
    'processing': '#8b5cf6',
    'shipped': '#06b6d4',
    'delivered': '#10b981',
    'cancelled': '#ef4444',
    'read': '#6b7280'
  };
  return colors[status] || '#6b7280';
}

/**
 * Get status label in Arabic
 */
function statusLabel(status) {
  const labels = {
    'pending': 'في الانتظار',
    'confirmed': 'تم التأكيد',
    'processing': 'قيد التجهيز',
    'shipped': 'تم الشحن',
    'delivered': 'تم التوصيل',
    'cancelled': 'ملغي'
  };
  return labels[status] || status;
}

/**
 * Payment method label in Arabic
 */
function paymentLabel(method) {
  const labels = {
    'kuraimi': 'كريمي',
    'jaib': 'جيب',
    'jawali': 'جوالي',
    'floosk': 'فلوسك',
    'one-cash': 'ون كاش',
    'bank-transfer': 'حوالة بنكية',
    'money-transfer': 'حوالة مالية',
    'cash-on-delivery': 'الدفع عند الاستلام',
    'gold': 'ذهب',
    'direct-transfer': 'تحويل مباشر'
  };
  return labels[method] || method;
}

/**
 * Visual Editor Helper
 * Outputs HTML wrapped in a data-editor span if editMode is active.
 * Otherwise outputs the plain value.
 */
function visual(locals, key, type, defaultValue) {
  const contentMap = locals.themeContent || {};
  const isEditMode = locals.editMode === true;
  
  let val = contentMap[key] !== undefined ? contentMap[key] : defaultValue;
  
  if (isEditMode) {
    // If it's an image, we don't wrap it in span, we add data attributes to the img tag?
    // Actually, returning a wrapper is easier for text/html. For images, we might need a different helper or apply attributes directly.
    if (type === 'image') {
      return `src="${val}" data-visual-key="${key}" data-visual-type="image" class="visual-editable-img"`;
    }
    if (type === 'bg-image') {
      return `style="background-image: url('${val}')" data-visual-key="${key}" data-visual-type="bg-image" class="visual-editable-bg"`;
    }
    if (type === 'link') {
      return `href="${val}" data-visual-key="${key}" data-visual-type="link" class="visual-editable-link"`;
    }
    return `<span data-visual-key="${key}" data-visual-type="${type}" class="visual-editable">${val}</span>`;
  }
  
  if (type === 'image') return `src="${val}"`;
  if (type === 'bg-image') return `style="background-image: url('${val}')"`;
  if (type === 'link') return `href="${val}"`;
  return val;
}

module.exports = {
  formatPrice,
  formatDate,
  formatDateTime,
  toDateInput,
  toDateTimeInput,
  isValidYemeniPhone,
  normalizePhone,
  parsePagination,
  paginationInfo,
  sanitize,
  statusColor,
  statusLabel,
  paymentLabel,
  visual
};
