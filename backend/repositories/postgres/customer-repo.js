/**
 * SQLite Customer Repository
 * Encapsulates all database queries for customers table and customer order relations.
 * Methods are synchronous (better-sqlite3). No business logic.
 */
const PostgresBaseRepository = require('./postgres-base-repository');

class PostgresCustomerRepo extends PostgresBaseRepository {
  /**
   * Find customer by ID
   * @param {number|string} id
   * @returns {Object|null}
   */
  async findById(id) {
    return await this.db.prepare('SELECT * FROM customers WHERE id = ?').get(id) || null;
  }

  /**
   * Find customer by normalized phone number
   * @param {string} phone
   * @returns {Object|null}
   */
  async findByPhone(phone) {
    if (!phone) return null;
    return await this.db.prepare('SELECT * FROM customers WHERE phone = ?').get(phone) || null;
  }

  /**
   * Find customer by email
   * @param {string} email
   * @returns {Object|null}
   */
  async findByEmail(email) {
    if (!email) return null;
    return await this.db.prepare('SELECT * FROM customers WHERE email = ?').get(email) || null;
  }

  /**
   * Find all customers matching optional filters and pagination
   * @param {Object} filters
   * @param {number} limit
   * @param {number} offset
   * @returns {Array<Object>}
   */
  async findAll(filters = {}, limit = 20, offset = 0) {
    let sql = 'SELECT * FROM customers WHERE 1=1';
    const params = [];

    if (filters.search) {
      sql += ' AND (first_name ILIKE ? OR last_name ILIKE ? OR phone ILIKE ? OR email ILIKE ?)';
      params.push(`%${filters.search}%`, `%${filters.search}%`, `%${filters.search}%`, `%${filters.search}%`);
    }

    sql += ' ORDER BY id DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    return await this.db.prepare(sql).all(...params);
  }

  /**
   * Count customers matching optional filters
   * @param {Object} filters
   * @returns {number}
   */
  async count(filters = {}) {
    let sql = 'SELECT COUNT(*) as count FROM customers WHERE 1=1';
    const params = [];

    if (filters.search) {
      sql += ' AND (first_name ILIKE ? OR last_name ILIKE ? OR phone ILIKE ? OR email ILIKE ?)';
      params.push(`%${filters.search}%`, `%${filters.search}%`, `%${filters.search}%`, `%${filters.search}%`);
    }

    return (await this.db.prepare(sql).get(...params))?.count || 0;
  }

  /**
   * Create a new customer record
   * @param {Object} data
   * @returns {number} Inserted customer ID
   */
  async create(data) {
    const stmt = this.db.prepare(`
      INSERT INTO customers (
        first_name, last_name, phone, email, city, district, address_detail, notes,
        total_orders, total_spent, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
    `);

    const result = await stmt.run(
      data.first_name || '',
      data.last_name || '',
      data.phone,
      data.email || '',
      data.city || '',
      data.district || '',
      data.address_detail || '',
      data.notes || null,
      data.total_orders || 0,
      data.total_spent || 0
    );

    return result.lastInsertRowid;
  }

  /**
   * Update customer by ID
   * @param {number|string} id
   * @param {Object} data
   * @returns {boolean}
   */
  async update(id, data) {
    const fields = [];
    const params = [];

    const allowed = [
      'first_name', 'last_name', 'phone', 'email', 'city', 'district',
      'address_detail', 'notes', 'total_orders', 'total_spent'
    ];

    for (const key of allowed) {
      if (data[key] !== undefined) {
        fields.push(`${key} = ?`);
        params.push(data[key]);
      }
    }

    if (fields.length === 0) return false;

    fields.push("updated_at = NOW()");
    params.push(id);

    const sql = `UPDATE customers SET ${fields.join(', ')} WHERE id = ?`;
    const result = await this.db.prepare(sql).run(...params);
    return result.changes > 0;
  }

  /**
   * Update customer by phone
   * @param {string} phone
   * @param {Object} data
   * @returns {boolean}
   */
  async updateByPhone(phone, data) {
    const fields = [];
    const params = [];

    const allowed = [
      'first_name', 'last_name', 'email', 'city', 'district',
      'address_detail', 'notes', 'total_orders', 'total_spent'
    ];

    for (const key of allowed) {
      if (data[key] !== undefined) {
        fields.push(`${key} = ?`);
        params.push(data[key]);
      }
    }

    if (fields.length === 0) return false;

    fields.push("updated_at = NOW()");
    params.push(phone);

    const sql = `UPDATE customers SET ${fields.join(', ')} WHERE phone = ?`;
    const result = await this.db.prepare(sql).run(...params);
    return result.changes > 0;
  }

  /**
   * Find orders belonging to a customer
   * @param {number|string} customerId
   * @returns {Array<Object>}
   */
  async findCustomerOrders(customerId) {
    return await this.db.prepare(`
      SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC
    `).all(customerId);
  }

  /**
   * Update order statistics for a customer
   * @param {number|string} id
   * @param {number} totalOrders
   * @param {number} totalSpent
   * @returns {boolean}
   */
  async updateOrderStats(id, totalOrders, totalSpent) {
    const result = await this.db.prepare(`
      UPDATE customers 
      SET total_orders = ?, total_spent = ?, updated_at = NOW()
      WHERE id = ?
    `).run(totalOrders, totalSpent, id);
    return result.changes > 0;
  }

  /**
   * Increment order count and lifetime spent for a customer
   * @param {number|string} id
   * @param {number} amountSpent
   * @returns {boolean}
   */
  async incrementOrderStats(id, amountSpent = 0) {
    const result = await this.db.prepare(`
      UPDATE customers 
      SET total_orders = total_orders + 1,
          total_spent = total_spent + ?,
          updated_at = NOW()
      WHERE id = ?
    `).run(amountSpent, id);
    return result.changes > 0;
  }
}

module.exports = PostgresCustomerRepo;
