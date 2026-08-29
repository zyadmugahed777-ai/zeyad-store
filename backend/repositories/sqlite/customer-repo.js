/**
 * SQLite Customer Repository
 * Encapsulates all database queries for customers table and customer order relations.
 * Methods are synchronous (better-sqlite3). No business logic.
 */
const BaseRepository = require('../base-repository');
const { phoneVariants } = require('../../utils/helpers');

/**
 * Columns that may be handed to a customer over the API. password_hash is
 * absent on purpose -- a query that never reads the hash cannot leak it.
 */
const PUBLIC_COLUMNS = [
  'id', 'first_name', 'last_name', 'phone', 'email', 'city', 'district',
  'address_detail', 'total_orders', 'total_spent', 'created_at', 'updated_at',
  'last_login_at'
].join(', ');

/**
 * Drop the password hash from a row on its way out of the repository.
 * Mirrors the PostgreSQL adapter -- see its withoutSecret() for why the
 * general reads keep `SELECT *` and strip one key rather than narrowing to an
 * explicit column list. findAuthByPhone() is the deliberate exception.
 */
function withoutSecret(row) {
  if (!row) return row;
  if ('password_hash' in row) delete row.password_hash;
  return row;
}

class SqliteCustomerRepo extends BaseRepository {
  /**
   * Find customer by ID
   * @param {number|string} id
   * @returns {Object|null}
   */
  findById(id) {
    return withoutSecret(this.db.prepare('SELECT * FROM customers WHERE id = ?').get(id)) || null;
  }

  /**
   * Find customer by phone number, in any spelling it may be stored under.
   * Mirrors the PostgreSQL adapter -- see its findByPhone for why matching a
   * single canonical string is not enough against pre-normalization rows.
   * @param {string} phone
   * @returns {Object|null}
   */
  findByPhone(phone) {
    if (!phone) return null;
    const variants = phoneVariants(phone);
    if (variants.length === 0) return null;

    const placeholders = variants.map(() => '?').join(', ');
    return withoutSecret(this.db.prepare(`
      SELECT * FROM customers
       WHERE phone IN (${placeholders})
       ORDER BY (phone = ?) DESC, id ASC
       LIMIT 1
    `).get(...variants, variants[0])) || null;
  }

  /**
   * Find every row a phone number may resolve to.
   * @param {string} phone
   * @returns {Array<Object>}
   */
  findAllByPhone(phone) {
    if (!phone) return [];
    const variants = phoneVariants(phone);
    if (variants.length === 0) return [];

    const placeholders = variants.map(() => '?').join(', ');
    return this.db.prepare(`
      SELECT * FROM customers
       WHERE phone IN (${placeholders})
       ORDER BY (phone = ?) DESC, id ASC
    `).all(...variants, variants[0]).map(withoutSecret);
  }

  /**
   * The one query allowed to read password_hash -- kept separate so the hash
   * is loaded only where a password is about to be verified.
   * @param {string} phone
   * @returns {{id: number, phone: string, password_hash: string|null}|null}
   */
  findAuthByPhone(phone) {
    if (!phone) return null;
    const variants = phoneVariants(phone);
    if (variants.length === 0) return null;

    const placeholders = variants.map(() => '?').join(', ');
    return this.db.prepare(`
      SELECT id, phone, password_hash FROM customers
       WHERE phone IN (${placeholders})
       ORDER BY (password_hash IS NOT NULL) DESC, (phone = ?) DESC, id ASC
       LIMIT 1
    `).get(...variants, variants[0]) || null;
  }

  /**
   * Attach a password hash to a customer. Not reachable through update():
   * password_hash is absent from that method's allow-list.
   * @param {number|string} id
   * @param {string} passwordHash bcrypt hash, never plaintext
   * @returns {boolean}
   */
  setPasswordHash(id, passwordHash) {
    if (!id || !passwordHash) return false;
    const result = this.db.prepare(`
      UPDATE customers
         SET password_hash = ?, password_updated_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?
    `).run(passwordHash, id);
    return result.changes > 0;
  }

  /**
   * Claim a passwordless checkout contact record as a real account. The
   * `password_hash IS NULL` predicate makes the database, not the caller,
   * decide who wins a race between two simultaneous registrations of the same
   * number -- see the PostgreSQL adapter for the full reasoning.
   * @param {number|string} id
   * @param {string} passwordHash
   * @returns {boolean} true only for the caller that won the claim
   */
  claimPasswordlessAccount(id, passwordHash) {
    if (!id || !passwordHash) return false;
    const result = this.db.prepare(`
      UPDATE customers
         SET password_hash = ?, password_updated_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ? AND password_hash IS NULL
    `).run(passwordHash, id);
    return result.changes > 0;
  }

  /**
   * Record a successful login.
   * @param {number|string} id
   */
  touchLastLogin(id) {
    if (!id) return false;
    const result = this.db.prepare(
      "UPDATE customers SET last_login_at = datetime('now') WHERE id = ?"
    ).run(id);
    return result.changes > 0;
  }

  /**
   * Create a customer that owns a password from the moment it exists, so no
   * concurrent login can ever observe a passwordless half-registered row.
   * @param {Object} data
   * @returns {number} inserted customer id
   */
  createWithPassword(data) {
    const result = this.db.prepare(`
      INSERT INTO customers (
        first_name, last_name, phone, email, city, district, address_detail,
        password_hash, password_updated_at, total_orders, total_spent, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), 0, 0, datetime('now'), datetime('now'))
    `).run(
      data.first_name || '',
      data.last_name || '',
      data.phone,
      data.email || '',
      data.city || '',
      data.district || '',
      data.address_detail || '',
      data.password_hash
    );

    return result.lastInsertRowid;
  }

  /**
   * Read a customer by id without ever loading the password hash.
   * @param {number|string} id
   * @returns {Object|null}
   */
  findPublicById(id) {
    if (!id) return null;
    return this.db.prepare(
      `SELECT ${PUBLIC_COLUMNS} FROM customers WHERE id = ?`
    ).get(id) || null;
  }

  /**
   * Find customer by email
   * @param {string} email
   * @returns {Object|null}
   */
  findByEmail(email) {
    if (!email) return null;
    return withoutSecret(this.db.prepare('SELECT * FROM customers WHERE email = ?').get(email)) || null;
  }

  /**
   * Find all customers matching optional filters and pagination
   * @param {Object} filters
   * @param {number} limit
   * @param {number} offset
   * @returns {Array<Object>}
   */
  findAll(filters = {}, limit = 20, offset = 0) {
    let sql = 'SELECT * FROM customers WHERE 1=1';
    const params = [];

    if (filters.search) {
      sql += ' AND (first_name LIKE ? OR last_name LIKE ? OR phone LIKE ? OR email LIKE ?)';
      params.push(`%${filters.search}%`, `%${filters.search}%`, `%${filters.search}%`, `%${filters.search}%`);
    }

    sql += ' ORDER BY id DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    return this.db.prepare(sql).all(...params).map(withoutSecret);
  }

  /**
   * Count customers matching optional filters
   * @param {Object} filters
   * @returns {number}
   */
  count(filters = {}) {
    let sql = 'SELECT COUNT(*) as count FROM customers WHERE 1=1';
    const params = [];

    if (filters.search) {
      sql += ' AND (first_name LIKE ? OR last_name LIKE ? OR phone LIKE ? OR email LIKE ?)';
      params.push(`%${filters.search}%`, `%${filters.search}%`, `%${filters.search}%`, `%${filters.search}%`);
    }

    return this.db.prepare(sql).get(...params)?.count || 0;
  }

  /**
   * Create a new customer record
   * @param {Object} data
   * @returns {number} Inserted customer ID
   */
  create(data) {
    const stmt = this.db.prepare(`
      INSERT INTO customers (
        first_name, last_name, phone, email, city, district, address_detail, notes,
        total_orders, total_spent, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
    `);

    const result = stmt.run(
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
  update(id, data) {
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

    fields.push("updated_at = datetime('now')");
    params.push(id);

    const sql = `UPDATE customers SET ${fields.join(', ')} WHERE id = ?`;
    const result = this.db.prepare(sql).run(...params);
    return result.changes > 0;
  }

  /**
   * Update customer by phone
   * @param {string} phone
   * @param {Object} data
   * @returns {boolean}
   */
  updateByPhone(phone, data) {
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

    fields.push("updated_at = datetime('now')");
    params.push(phone);

    const sql = `UPDATE customers SET ${fields.join(', ')} WHERE phone = ?`;
    const result = this.db.prepare(sql).run(...params);
    return result.changes > 0;
  }

  /**
   * Find orders belonging to a customer
   * @param {number|string} customerId
   * @returns {Array<Object>}
   */
  findCustomerOrders(customerId) {
    return this.db.prepare(`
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
  updateOrderStats(id, totalOrders, totalSpent) {
    const result = this.db.prepare(`
      UPDATE customers 
      SET total_orders = ?, total_spent = ?, updated_at = datetime('now')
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
  incrementOrderStats(id, amountSpent = 0) {
    const result = this.db.prepare(`
      UPDATE customers 
      SET total_orders = total_orders + 1,
          total_spent = total_spent + ?,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(amountSpent, id);
    return result.changes > 0;
  }
}

module.exports = SqliteCustomerRepo;
