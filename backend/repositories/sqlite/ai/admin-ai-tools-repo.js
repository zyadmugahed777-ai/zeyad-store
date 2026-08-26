/**
 * SQLite Admin AI Tools & Operational Tasks Repository
 * Handles ai_tool_runs and ai_tasks tables and encapsulates all database queries for AI tool handlers.
 */

const PERIOD_SQL = {
  today: "date(created_at) = date('now')",
  yesterday: "date(created_at) = date('now', '-1 day')",
  '7d': "created_at >= datetime('now', '-7 days')",
  '30d': "created_at >= datetime('now', '-30 days')",
  '90d': "created_at >= datetime('now', '-90 days')"
};

function safePeriod(period) {
  return PERIOD_SQL[period] ? period : '30d';
}

function periodWhere(period, alias = '') {
  const prefix = alias ? `${alias}.` : '';
  return PERIOD_SQL[safePeriod(period)].replaceAll('created_at', `${prefix}created_at`);
}

function tableExists(db, table) {
  return Boolean(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name = ?").get(table));
}

function countRows(db, table, where = '1=1') {
  if (!tableExists(db, table)) return 0;
  return db.prepare(`SELECT COUNT(*) as count FROM ${table} WHERE ${where}`).get().count || 0;
}

class AdminAiToolsRepo {
  constructor(db) {
    this.db = db;
  }

  logToolRun({ conversationId = null, userId = null, toolName, operationType, arguments: args, resultSummary, status = 'success' }) {
    let safeArgs = '';
    try {
      const parsed = typeof args === 'string' ? JSON.parse(args) : (args || {});
      if (parsed.apiToken) parsed.apiToken = '[REDACTED_SECRET]';
      if (parsed.password) parsed.password = '[REDACTED_SECRET]';
      if (parsed.secret) parsed.secret = '[REDACTED_SECRET]';
      safeArgs = JSON.stringify(parsed);
    } catch (_) {
      safeArgs = String(args || '{}');
    }

    return this.db.prepare(`
      INSERT INTO ai_tool_runs (conversation_id, user_id, tool_name, operation_type, arguments, result_summary, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      conversationId || null,
      userId || null,
      toolName,
      operationType,
      safeArgs,
      typeof resultSummary === 'string' ? resultSummary.slice(0, 1500) : JSON.stringify(resultSummary || {}).slice(0, 1500),
      status
    );
  }

  getToolRuns(limit = 100) {
    return this.db.prepare(`
      SELECT * FROM ai_tool_runs
      ORDER BY id DESC
      LIMIT ?
    `).all(limit);
  }

  createTasks(tasks) {
    const insert = this.db.prepare(`
      INSERT INTO ai_tasks (priority, title, description, source_tool, related_type, status)
      SELECT ?, ?, ?, ?, ?, 'open'
      WHERE NOT EXISTS (SELECT 1 FROM ai_tasks WHERE title = ? AND status = 'open')
    `);
    for (const task of tasks) {
      insert.run(task.priority, task.title, task.description, task.source_tool, task.related_type, task.title);
    }
  }

  getTasks() {
    return this.db.prepare(`
      SELECT * FROM ai_tasks
      ORDER BY
        CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
        created_at DESC
    `).all();
  }

  updateTaskStatus(taskId, status) {
    const nextStatus = ['open', 'complete', 'ignored'].includes(status) ? status : 'open';
    return this.db.prepare("UPDATE ai_tasks SET status = ?, updated_at = datetime('now') WHERE id = ?").run(nextStatus, taskId);
  }

  getStoreOverview() {
    const productsWithoutImages = this.db.prepare(`
      SELECT COUNT(*) as count
      FROM products p
      LEFT JOIN product_images pi ON pi.product_id = p.id
      WHERE pi.id IS NULL
    `).get().count || 0;

    return {
      products: countRows(this.db, 'products'),
      activeProducts: countRows(this.db, 'products', 'is_active = 1'),
      categories: countRows(this.db, 'categories'),
      orders: countRows(this.db, 'orders'),
      pendingOrders: countRows(this.db, 'orders', "status = 'pending'"),
      customers: countRows(this.db, 'customers'),
      totalRevenue: this.db.prepare("SELECT COALESCE(SUM(total), 0) as total FROM orders WHERE status != 'cancelled'").get().total || 0,
      todayRevenue: this.db.prepare("SELECT COALESCE(SUM(total), 0) as total FROM orders WHERE status != 'cancelled' AND date(created_at) = date('now')").get().total || 0,
      todayOrders: countRows(this.db, 'orders', "date(created_at) = date('now')"),
      lowStockProducts: countRows(this.db, 'products', "stock_status IN ('limited', 'low_stock', 'limited_stock')"),
      productsWithoutImages,
      productsWithoutPrices: countRows(this.db, 'products', 'price IS NULL OR price <= 0'),
      unreadMessages: countRows(this.db, 'contact_messages', 'is_read = 0')
    };
  }

  getSalesSummary({ period = '30d' } = {}) {
    const where = periodWhere(period, 'o');
    const summary = this.db.prepare(`
      SELECT COUNT(*) as orders_count, COALESCE(SUM(o.total), 0) as revenue, COALESCE(AVG(o.total), 0) as average_order
      FROM orders o
      WHERE o.status != 'cancelled' AND ${where}
    `).get();
    const daily = this.db.prepare(`
      SELECT date(o.created_at) as label, COALESCE(SUM(o.total), 0) as value, COUNT(*) as orders
      FROM orders o
      WHERE o.status != 'cancelled' AND ${where}
      GROUP BY date(o.created_at)
      ORDER BY label ASC
    `).all();
    return { period: safePeriod(period), ...summary, daily };
  }

  getTopProducts({ period = '30d', limit = 10 } = {}) {
    const where = periodWhere(period, 'o');
    return this.db.prepare(`
      SELECT
        oi.product_id,
        oi.product_title,
        SUM(oi.quantity) as quantity_sold,
        COALESCE(SUM(oi.total), 0) as revenue
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      WHERE o.status != 'cancelled' AND ${where}
      GROUP BY oi.product_id, oi.product_title
      ORDER BY quantity_sold DESC, revenue DESC
      LIMIT ?
    `).all(Math.min(Number(limit) || 10, 50));
  }

  getProductDetails(productId) {
    const product = this.db.prepare(`
      SELECT p.*, c.name_ar as category_name
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.id = ? OR p.product_id = ?
    `).get(productId, String(productId || ''));
    if (!product) return null;
    return {
      ...product,
      images: this.db.prepare('SELECT image_path, is_primary, sort_order FROM product_images WHERE product_id = ? ORDER BY sort_order').all(product.id),
      specs: this.db.prepare('SELECT label, value FROM product_specs WHERE product_id = ? ORDER BY sort_order').all(product.id)
    };
  }

  searchProducts({ query = '', limit = 20 } = {}) {
    const like = `%${String(query).trim()}%`;
    return this.db.prepare(`
      SELECT p.id, p.product_id, p.title, p.price, p.old_price, p.stock_status, p.is_active, c.name_ar as category_name
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.title LIKE ? OR p.product_id LIKE ? OR p.sku LIKE ? OR p.brand LIKE ?
      ORDER BY p.is_active DESC, p.updated_at DESC
      LIMIT ?
    `).all(like, like, like, like, Math.min(Number(limit) || 20, 50));
  }

  getLowStockProducts({ limit = 50 } = {}) {
    return this.db.prepare(`
      SELECT id, product_id, title, price, stock_status, updated_at
      FROM products
      WHERE stock_status IN ('limited', 'low_stock', 'limited_stock')
      ORDER BY updated_at DESC
      LIMIT ?
    `).all(Math.min(Number(limit) || 50, 100));
  }

  getProductsWithoutImages({ limit = 100 } = {}) {
    return this.db.prepare(`
      SELECT p.id, p.product_id, p.title, p.price, p.is_active
      FROM products p
      LEFT JOIN product_images pi ON pi.product_id = p.id
      WHERE pi.id IS NULL
      ORDER BY p.updated_at DESC
      LIMIT ?
    `).all(Math.min(Number(limit) || 100, 200));
  }

  getProductsWithoutPrices({ limit = 100 } = {}) {
    return this.db.prepare(`
      SELECT id, product_id, title, stock_status, is_active
      FROM products
      WHERE price IS NULL OR price <= 0
      ORDER BY updated_at DESC
      LIMIT ?
    `).all(Math.min(Number(limit) || 100, 200));
  }

  getOrders({ status = '', period = '30d', limit = 30 } = {}) {
    const params = [];
    let where = `WHERE ${periodWhere(period, 'o')}`;
    if (status) {
      where += ' AND o.status = ?';
      params.push(status);
    }
    params.push(Math.min(Number(limit) || 30, 100));
    return this.db.prepare(`
      SELECT o.id, o.order_id, o.status, o.total, o.currency, o.payment_method_label, o.city, o.created_at,
             c.first_name, c.last_name
      FROM orders o
      LEFT JOIN customers c ON c.id = o.customer_id
      ${where}
      ORDER BY o.created_at DESC
      LIMIT ?
    `).all(...params);
  }

  getOrderDetails(orderId) {
    const order = this.db.prepare(`
      SELECT o.*, c.first_name, c.last_name, c.city as customer_city, c.total_orders
      FROM orders o
      LEFT JOIN customers c ON c.id = o.customer_id
      WHERE o.id = ? OR o.order_id = ?
    `).get(orderId, String(orderId || ''));
    if (!order) return null;
    return {
      ...order,
      items: this.db.prepare('SELECT product_id, product_title, quantity, price, total FROM order_items WHERE order_id = ?').all(order.id)
    };
  }

  getCustomerDetails(customerId) {
    const row = this.db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId);
    if (!row) return null;
    return {
      id: row.id,
      first_name: row.first_name,
      last_name: row.last_name,
      city: row.city,
      district: row.district,
      total_orders: row.total_orders,
      total_spent: row.total_spent,
      created_at: row.created_at,
      orders: this.db.prepare(`
        SELECT id, order_id, status, total, created_at
        FROM orders
        WHERE customer_id = ?
        ORDER BY created_at DESC
        LIMIT 20
      `).all(customerId)
    };
  }

  getCategoryDetails(categoryId) {
    const category = this.db.prepare('SELECT * FROM categories WHERE id = ? OR slug = ?').get(categoryId, String(categoryId || ''));
    if (!category) return null;
    const productCount = this.db.prepare('SELECT COUNT(*) as count FROM products WHERE category_id = ?').get(category.id).count || 0;
    return { ...category, productCount };
  }

  getInventorySummary() {
    const byStatus = this.db.prepare(`
      SELECT stock_status, COUNT(*) as count
      FROM products
      GROUP BY stock_status
      ORDER BY count DESC
    `).all();
    return {
      totalProducts: countRows(this.db, 'products'),
      activeProducts: countRows(this.db, 'products', 'is_active = 1'),
      inactiveProducts: countRows(this.db, 'products', 'is_active = 0'),
      withoutImages: this.getProductsWithoutImages({ limit: 5 }),
      withoutPrices: this.getProductsWithoutPrices({ limit: 5 }),
      byStatus
    };
  }

  getWebsiteStatistics() {
    return {
      pages: tableExists(this.db, 'pages') ? countRows(this.db, 'pages') : 0,
      mediaItems: countRows(this.db, 'media'),
      banners: countRows(this.db, 'banners'),
      offers: countRows(this.db, 'offers'),
      activeOffers: countRows(this.db, 'offers', 'is_active = 1'),
      unreadContactMessages: countRows(this.db, 'contact_messages', 'is_read = 0'),
      availableMetrics: ['database_counts', 'content_counts'],
      unavailableMetrics: ['browser_javascript_errors', 'real_user_performance', 'failed_frontend_api_requests']
    };
  }

  getSearchStatistics() {
    return {
      available: tableExists(this.db, 'search_logs'),
      message: tableExists(this.db, 'search_logs') ? 'Search logs are available.' : 'لا توجد سجلات بحث مخزنة في قاعدة البيانات حتى الآن.',
      popularSearches: tableExists(this.db, 'search_logs') ? this.db.prepare('SELECT query, COUNT(*) as count FROM search_logs GROUP BY query ORDER BY count DESC LIMIT 20').all() : []
    };
  }

  getSeoStatus() {
    return {
      productsWithoutDescriptions: this.db.prepare(`SELECT COUNT(*) as count FROM products WHERE description IS NULL OR TRIM(description) = ''`).get().count || 0,
      productsWithoutImages: this.getProductsWithoutImages({ limit: 10 }),
      settings: this.db.prepare("SELECT key, value FROM settings WHERE group_name = 'seo'").all(),
      note: 'تحليل SEO يعتمد على الحقول الموجودة حاليًا فقط.'
    };
  }

  getRecentActivity({ limit = 30 } = {}) {
    const activity = [];
    if (tableExists(this.db, 'audit_logs')) {
      activity.push(...this.db.prepare(`
        SELECT created_at, 'admin' as source, action, entity, entity_id
        FROM audit_logs
        ORDER BY created_at DESC
        LIMIT ?
      `).all(Math.min(Number(limit) || 30, 100)));
    }
    activity.push(...this.db.prepare(`
      SELECT created_at, 'order' as source, status as action, 'orders' as entity, order_id as entity_id
      FROM orders
      ORDER BY created_at DESC
      LIMIT ?
    `).all(Math.min(Number(limit) || 30, 100)));
    return activity.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, Math.min(Number(limit) || 30, 100));
  }

  pingDatabase() {
    try {
      this.db.prepare('SELECT 1').get();
      return true;
    } catch (_) {
      return false;
    }
  }

  updateProductPriceDirect(productId, price) {
    return this.db.prepare("UPDATE products SET price = ?, updated_at = datetime('now') WHERE id = ?").run(price, productId);
  }

  updateProductStockDirect(productId, stockStatus) {
    return this.db.prepare("UPDATE products SET stock_status = ?, updated_at = datetime('now') WHERE id = ?").run(stockStatus, productId);
  }

  updateProductDescriptionDirect(productId, description) {
    return this.db.prepare("UPDATE products SET description = ?, updated_at = datetime('now') WHERE id = ?").run(description, productId);
  }

  updateCategoryDirect(categoryId, nameAr, descriptionAr, isActive) {
    return this.db.prepare(`
      UPDATE categories SET name_ar = ?, description_ar = ?, is_active = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(nameAr, descriptionAr, isActive, categoryId);
  }

  createDiscountDirect(offer) {
    return this.db.prepare(`
      INSERT INTO offers (
        title_ar, title_en, description, discount_type, discount_value, min_order,
        start_date, end_date, applicable_categories, applicable_products, is_active
      ) VALUES (
        @title_ar, @title_en, @description, @discount_type, @discount_value, @min_order,
        @start_date, @end_date, @applicable_categories, @applicable_products, @is_active
      )
    `).run(offer);
  }

  updateDiscountDirect(offerId, titleAr, description, discountValue, isActive) {
    return this.db.prepare(`
      UPDATE offers SET title_ar = ?, description = ?, discount_value = ?, is_active = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(titleAr, description, discountValue, isActive, offerId);
  }

  createProductDirect(product) {
    return this.db.prepare(`
      INSERT INTO products (
        product_id, category_id, title, description, price, old_price, sku, brand,
        origin, warranty, shipping, delivery_time, stock_status, is_active
      ) VALUES (
        @product_id, @category_id, @title, @description, @price, @old_price, @sku, @brand,
        @origin, @warranty, @shipping, @delivery_time, @stock_status, @is_active
      )
    `).run(product);
  }

  deleteProductDirect(productId) {
    return this.db.prepare('DELETE FROM products WHERE id = ?').run(productId);
  }

  publishContentDirect(pageId) {
    return this.db.prepare("UPDATE cms_pages SET is_active = 1, updated_at = datetime('now') WHERE id = ?").run(pageId);
  }

  updateOrderStatusDirect(orderId, status) {
    return this.db.prepare("UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, orderId);
  }
}

module.exports = AdminAiToolsRepo;
