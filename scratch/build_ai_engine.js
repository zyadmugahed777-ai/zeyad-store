const fs = require('fs');
const path = require('path');

// Ensure directories exist
['backend/services/ai', 'backend/uploads/ai/temp'].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// =========================================================================
// 1. AUDIT SERVICE
// =========================================================================
const auditServiceContent = const { getDb } = require('../../config/database');

function logActionAudit({
  sessionId = null,
  userId = null,
  action,
  targetType = null,
  targetId = null,
  payload = {},
  result = 'success',
  provider = null,
  model = null,
  ipAddress = null
}) {
  try {
    const db = getDb();
    db.prepare(\
      INSERT INTO ai_action_audits (
        session_id, user_id, action, target_type, target_id,
        payload, result, provider, model, ip_address, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    \).run(
      sessionId,
      userId,
      String(action || 'unknown'),
      targetType,
      targetId ? String(targetId) : null,
      typeof payload === 'string' ? payload : JSON.stringify(payload || {}),
      String(result || 'success'),
      provider,
      model,
      ipAddress
    );
  } catch (err) {
    console.error('Failed to log action audit:', err.message);
  }
}

function getRecentAudits(limit = 100, action = null) {
  const db = getDb();
  let sql = 'SELECT * FROM ai_action_audits';
  const params = [];
  if (action) {
    sql += ' WHERE action = ?';
    params.push(action);
  }
  sql += ' ORDER BY id DESC LIMIT ?';
  params.push(limit);
  return db.prepare(sql).all(...params);
}

module.exports = { logActionAudit, getRecentAudits };
;
fs.writeFileSync('backend/services/ai/audit-service.js', auditServiceContent, 'utf8');
console.log('✓ audit-service.js written');

// =========================================================================
// 2. CUSTOMER REQUESTS (HUMAN HANDOFF)
// =========================================================================
const customerRequestsContent = const { getDb } = require('../../config/database');
const { logActionAudit } = require('./audit-service');

function generateRequestId() {
  const now = new Date();
  const y = now.getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return \REQ-\-\\;
}

function createCustomerRequest({
  sessionId = null,
  conversationId = null,
  customerName,
  phone,
  orderId = null,
  category = 'general',
  requestText,
  ipAddress = null
}) {
  const db = getDb();
  const requestId = generateRequestId();
  const res = db.prepare(\
    INSERT INTO ai_customer_requests (
      request_id, conversation_id, customer_name, phone,
      order_id, category, request_text, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', datetime('now'), datetime('now'))
  \).run(
    requestId,
    conversationId,
    String(customerName || 'عميل').trim(),
    String(phone || '').trim(),
    orderId ? String(orderId).trim() : null,
    String(category || 'general'),
    String(requestText || '').trim()
  );

  logActionAudit({
    sessionId,
    action: 'create_customer_request',
    targetType: 'customer_request',
    targetId: requestId,
    payload: { customerName, phone, orderId, category, requestText },
    result: 'success',
    ipAddress
  });

  return {
    success: true,
    id: res.lastInsertRowid,
    requestId,
    status: 'pending',
    message: 'سجلت طلبك برقم معتمد وسيتم التواصل معك من فريق خدمة العملاء فوراً.'
  };
}

function listCustomerRequests({ status = null, limit = 50, offset = 0 } = {}) {
  const db = getDb();
  let sql = 'SELECT * FROM ai_customer_requests';
  const params = [];
  if (status && status !== 'all') {
    sql += ' WHERE status = ?';
    params.push(status);
  }
  sql += ' ORDER BY id DESC LIMIT ? OFFSET ?';
  params.push(limit, offset);
  return db.prepare(sql).all(...params);
}

function updateCustomerRequestStatus(id, status, adminNotes = '', adminId = null) {
  const db = getDb();
  const allowed = ['pending', 'in_progress', 'resolved', 'cancelled'];
  if (!allowed.includes(status)) throw new Error('حالة الطلب غير صالحة');
  db.prepare(\
    UPDATE ai_customer_requests SET
      status = ?,
      admin_notes = COALESCE(?, admin_notes),
      updated_at = datetime('now')
    WHERE id = ? OR request_id = ?
  \).run(status, adminNotes, id, String(id));
  return db.prepare('SELECT * FROM ai_customer_requests WHERE id = ? OR request_id = ?').get(id, String(id));
}

module.exports = { createCustomerRequest, listCustomerRequests, updateCustomerRequestStatus, generateRequestId };
;
fs.writeFileSync('backend/services/ai/customer-requests.js', customerRequestsContent, 'utf8');
console.log('✓ customer-requests.js written');

// =========================================================================
// 3. HYBRID SEARCH ENGINE
// =========================================================================
const hybridSearchContent = const { getDb } = require('../../config/database');

const ARABIC_STOP_WORDS = new Set([
  'في', 'من', 'على', 'إلى', 'عن', 'مع', 'هذا', 'هذه', 'تم', 'كان', 'ما', 'هو',
  'هي', 'هل', 'أريد', 'اريد', 'ابحث', 'أبحث', 'عن', 'لو', 'سمحت', 'ممكن',
  'أفضل', 'افضل', 'أحسن', 'احسن', 'لي', 'لنا', 'عندكم', 'بدي', 'ابي', 'ابغى'
]);

const SYNONYMS_MAP = {
  مجلس: ['كنب', 'جلسة', 'ديوان', 'مجالس', 'صالون', 'ضيافة'],
  كنب: ['مجلس', 'جلسة', 'أريكة', 'كنبة', 'صالون'],
  غرفة: ['سرير', 'دولاب', 'مرتبة', 'تسريحة', 'كومدينة', 'نوم'],
  نوم: ['غرفة', 'سرير', 'مرتبة', 'مفرش', 'دولاب'],
  مطبخ: ['مطابخ', 'خزائن', 'أواني', 'طقم', 'طباخة', 'فرن', 'مغسلة'],
  غسالة: ['غسالات', 'أوتوماتيك', 'حوضين', 'غسيل'],
  ثلاجة: ['ثلاجات', 'فريزر', 'تبريد', 'تجميد'],
  طاقة: ['شمسية', 'الواح', 'إنفرتر', 'انفرتر', 'محول', 'بطارية', 'بطاريات'],
  شمسية: ['طاقة', 'الواح', 'بطاريات', 'انفرتر', 'عواكس']
};

const CATEGORY_SLUG_MAP = {
  مجالس: 'majalis',
  كنب: 'majalis',
  'غرف نوم': 'bedrooms',
  نوم: 'bedrooms',
  مطابخ: 'kitchens',
  مطبخ: 'kitchens',
  أجهزة: 'appliances',
  اجهزة: 'appliances',
  غسالة: 'appliances',
  ثلاجة: 'appliances',
  'طاقة شمسية': 'solar',
  طاقة: 'solar',
  شمسية: 'solar',
  أثاث: 'furniture',
  اثاث: 'furniture'
};

function normalizeArabicText(text) {
  if (!text) return '';
  return String(text)
    .replace(/[أإآ]/g, 'ا')
    .replace(/[ة]/g, 'ه')
    .replace(/[ى]/g, 'ي')
    .replace(/[ؤ]/g, 'و')
    .replace(/[ئ]/g, 'ي')
    .replace(/[ًٌٍَُِّْ]/g, '')
    .replace(/[^\\w\\s\\u0600-\\u06FF]/gi, ' ')
    .toLowerCase()
    .trim();
}

function extractEntitiesAndIntent(query) {
  const normalized = normalizeArabicText(query);
  const words = normalized.split(/\\s+/).filter(Boolean);

  let maxPrice = null;
  let minPrice = null;
  let detectedCategory = null;

  const priceMatch = query.match(/(?:ميزانية|سعر|بحدود|اقل من|أقل من|حتى|تحت)\\s*(\\d+[\\d,]*)\\s*(?:الف|ألف|ريال|ر\\.ي|ر\\.س)?/i);
  if (priceMatch) {
    let rawNum = priceMatch[1].replace(/,/g, '');
    let val = parseFloat(rawNum);
    if (/الف|ألف/.test(priceMatch[0]) && val < 1000) {
      val = val * 1000;
    }
    maxPrice = val;
  }

  const standaloneNumbers = query.match(/\\b\\d{4,7}\\b/g);
  if (standaloneNumbers && !maxPrice) {
    maxPrice = parseFloat(standaloneNumbers[0]);
  }

  for (const [key, slug] of Object.entries(CATEGORY_SLUG_MAP)) {
    if (normalized.includes(key)) {
      detectedCategory = slug;
      break;
    }
  }

  const keywords = words.filter((w) => !ARABIC_STOP_WORDS.has(w) && w.length >= 2);
  const expandedKeywords = new Set(keywords);
  keywords.forEach((w) => {
    if (SYNONYMS_MAP[w]) {
      SYNONYMS_MAP[w].forEach((syn) => expandedKeywords.add(normalizeArabicText(syn)));
    }
  });

  return {
    normalized,
    keywords: Array.from(expandedKeywords),
    rawKeywords: keywords,
    maxPrice,
    minPrice,
    detectedCategory
  };
}

function searchProductsHybrid({
  query = '',
  categorySlug = null,
  maxPrice = null,
  minPrice = null,
  limit = 12,
  offset = 0
} = {}) {
  const db = getDb();
  const parsed = extractEntitiesAndIntent(query);

  const finalCategory = categorySlug || parsed.detectedCategory;
  const finalMaxPrice = maxPrice || parsed.maxPrice;
  const finalMinPrice = minPrice || parsed.minPrice;

  let sql = \
    SELECT
      p.id,
      p.product_id,
      p.title,
      p.description,
      p.price,
      p.old_price,
      p.sku,
      p.brand,
      p.warranty,
      p.shipping,
      p.delivery_time,
      p.stock_status,
      p.rating,
      p.reviews_count,
      p.is_best_seller,
      p.is_new,
      c.name_ar as category_name,
      c.slug as category_slug,
      (SELECT image_path FROM product_images WHERE product_id = p.id ORDER BY is_primary DESC, sort_order ASC LIMIT 1) as main_image
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
    WHERE p.is_active = 1
  \;

  const params = [];

  if (finalCategory) {
    sql += \ AND (c.slug LIKE ? OR c.name_ar LIKE ?)\;
    params.push(\%\%\, \%\%\);
  }

  if (finalMaxPrice && finalMaxPrice > 0) {
    sql += \ AND p.price <= ?\;
    params.push(finalMaxPrice);
  }

  if (finalMinPrice && finalMinPrice > 0) {
    sql += \ AND p.price >= ?\;
    params.push(finalMinPrice);
  }

  sql += \ ORDER BY p.is_best_seller DESC, p.reviews_count DESC, p.id DESC LIMIT 200\;

  let rows = [];
  try {
    rows = db.prepare(sql).all(...params);
  } catch (err) {
    console.error('SQL Search error:', err);
    return [];
  }

  if (!rows || rows.length === 0) {
    if (finalCategory) {
      return searchProductsHybrid({ query, limit, offset });
    }
    return [];
  }

  const searchTerms = parsed.keywords.length > 0 ? parsed.keywords : [normalizeArabicText(query)];

  const scoredProducts = rows.map((p) => {
    const titleNorm = normalizeArabicText(p.title);
    const descNorm = normalizeArabicText(p.description || '');
    const brandNorm = normalizeArabicText(p.brand || '');
    const catNorm = normalizeArabicText(p.category_name || '');
    const haystack = \\ \ \ \\;

    let matchCount = 0;
    let titleMatch = 0;

    searchTerms.forEach((term) => {
      if (titleNorm.includes(term)) {
        titleMatch += 3;
        matchCount += 3;
      } else if (haystack.includes(term)) {
        matchCount += 1;
      }
    });

    const isAvailable = p.stock_status === 'in-stock' || p.stock_status === 'متوفر' ? 1 : 0.4;
    const ratingScore = Math.min((p.rating || 4.5) / 5, 1);
    const bestSellerBonus = p.is_best_seller ? 1.5 : 1.0;
    const discountBonus = p.old_price && p.old_price > p.price ? 1.2 : 1.0;

    let budgetScore = 1.0;
    if (finalMaxPrice && finalMaxPrice > 0) {
      const diffRatio = p.price / finalMaxPrice;
      if (diffRatio <= 1.0) {
        budgetScore = 1.0 + (1.0 - diffRatio) * 0.5;
      } else {
        budgetScore = 0.2;
      }
    }

    const totalScore = (matchCount * 2.0 + titleMatch * 1.5) * isAvailable * ratingScore * bestSellerBonus * discountBonus * budgetScore;

    return {
      ...p,
      priceFormatted: \\ ر.ي\,
      oldPriceFormatted: p.old_price ? \\ ر.ي\ : null,
      discountPercent: p.old_price && p.old_price > p.price ? Math.round(((p.old_price - p.price) / p.old_price) * 100) : null,
      score: totalScore
    };
  });

  if (searchTerms.length > 0 && searchTerms[0] !== '') {
    scoredProducts.sort((a, b) => b.score - a.score || (b.reviews_count || 0) - (a.reviews_count || 0));
  }

  return scoredProducts.slice(offset, offset + limit);
}

function getFeaturedRecommendations(limit = 8) {
  const db = getDb();
  const rows = db.prepare(\
    SELECT
      p.id,
      p.product_id,
      p.title,
      p.description,
      p.price,
      p.old_price,
      p.stock_status,
      p.rating,
      p.reviews_count,
      p.is_best_seller,
      c.name_ar as category_name,
      c.slug as category_slug,
      (SELECT image_path FROM product_images WHERE product_id = p.id ORDER BY is_primary DESC, sort_order ASC LIMIT 1) as main_image
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
    WHERE p.is_active = 1
    ORDER BY p.is_best_seller DESC, p.reviews_count DESC, p.rating DESC, p.id DESC
    LIMIT ?
  \).all(limit);

  return rows.map((p) => ({
    ...p,
    priceFormatted: \\ ر.ي\,
    oldPriceFormatted: p.old_price ? \\ ر.ي\ : null,
    discountPercent: p.old_price && p.old_price > p.price ? Math.round(((p.old_price - p.price) / p.old_price) * 100) : null
  }));
}

function getComplementaryRecommendations(productId, categorySlug, limit = 4) {
  const db = getDb();
  let sql = \
    SELECT
      p.id, p.product_id, p.title, p.price, p.old_price, p.stock_status, p.rating, p.reviews_count,
      c.name_ar as category_name,
      (SELECT image_path FROM product_images WHERE product_id = p.id ORDER BY is_primary DESC, sort_order ASC LIMIT 1) as main_image
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
    WHERE p.is_active = 1 AND p.product_id != ?
  \;
  const params = [String(productId || '')];

  if (categorySlug) {
    sql += \ AND c.slug = ?\;
    params.push(categorySlug);
  }

  sql += \ ORDER BY p.is_best_seller DESC, p.reviews_count DESC LIMIT ?\;
  params.push(limit);

  return db.prepare(sql).all(...params).map((p) => ({
    ...p,
    priceFormatted: \\ ر.ي\,
    oldPriceFormatted: p.old_price ? \\ ر.ي\ : null
  }));
}

module.exports = {
  normalizeArabicText,
  extractEntitiesAndIntent,
  searchProductsHybrid,
  getFeaturedRecommendations,
  getComplementaryRecommendations
};
;
fs.writeFileSync('backend/services/ai/hybrid-search.js', hybridSearchContent, 'utf8');
console.log('✓ hybrid-search.js written');

console.log('Backend AI Core files written successfully.');