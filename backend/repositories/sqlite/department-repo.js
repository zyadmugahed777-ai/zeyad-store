/**
 * SQLite Department Repository
 * 
 * Encapsulates all database queries for the departments table.
 * Methods are synchronous (better-sqlite3).
 * No business logic — only data access.
 */

const BaseRepository = require('../base-repository');

class SqliteDepartmentRepo extends BaseRepository {
  /**
   * Find departments with optional filters and counts.
   * @param {object} [filters={}]
   * @param {string} [filters.search]
   * @param {string|number} [filters.status]
   * @param {number|boolean} [filters.is_active]
   * @param {number} [filters.limit]
   * @param {number} [filters.offset]
   * @returns {Array}
   */
  findAll(filters = {}) {
    let where = 'WHERE 1=1';
    const params = [];

    if (filters.search) {
      where += ' AND (d.name_ar LIKE ? OR d.name_en LIKE ? OR d.slug LIKE ?)';
      params.push(`%${filters.search}%`, `%${filters.search}%`, `%${filters.search}%`);
    }

    if (filters.status !== undefined && filters.status !== '') {
      where += ' AND d.is_active = ?';
      params.push(Number(filters.status));
    }

    if (filters.is_active !== undefined && filters.is_active !== '') {
      where += ' AND d.is_active = ?';
      params.push(filters.is_active ? 1 : 0);
    }

    let sql = `
      SELECT d.*, 
             (SELECT COUNT(*) FROM subcategories s WHERE s.department_id = d.id) as subcats_count,
             (SELECT COUNT(*) FROM products p WHERE p.department_id = d.id) as products_count
      FROM departments d 
      ${where} 
      ORDER BY d.sort_order ASC, d.id ASC
    `;

    if (filters.limit !== undefined) {
      sql += ' LIMIT ?';
      params.push(Number(filters.limit));
      if (filters.offset !== undefined) {
        sql += ' OFFSET ?';
        params.push(Number(filters.offset));
      }
    }

    return this.db.prepare(sql).all(...params);
  }

  /**
   * Count departments matching filters.
   * @param {object} [filters={}]
   * @returns {number}
   */
  count(filters = {}) {
    let where = 'WHERE 1=1';
    const params = [];

    if (filters.search) {
      where += ' AND (name_ar LIKE ? OR name_en LIKE ? OR slug LIKE ?)';
      params.push(`%${filters.search}%`, `%${filters.search}%`, `%${filters.search}%`);
    }

    if (filters.status !== undefined && filters.status !== '') {
      where += ' AND is_active = ?';
      params.push(Number(filters.status));
    }

    if (filters.is_active !== undefined && filters.is_active !== '') {
      where += ' AND is_active = ?';
      params.push(filters.is_active ? 1 : 0);
    }

    const sql = `SELECT COUNT(*) as count FROM departments ${where}`;
    return this.db.prepare(sql).get(...params).count;
  }

  /**
   * Simple list of active/all departments for dropdowns.
   * @returns {Array<{id: number, name_ar: string}>}
   */
  listSimple() {
    return this.db.prepare('SELECT id, name_ar FROM departments ORDER BY sort_order ASC').all();
  }

  /**
   * Find a department by ID.
   * @param {number|string} id
   * @returns {object|undefined}
   */
  findById(id) {
    return this.db.prepare('SELECT * FROM departments WHERE id = ?').get(id);
  }

  /**
   * Find a department by slug.
   * @param {string} slug
   * @returns {object|undefined}
   */
  findBySlug(slug) {
    return this.db.prepare('SELECT * FROM departments WHERE slug = ?').get(slug);
  }

  /**
   * Count subcategories linked to a department.
   * @param {number|string} departmentId
   * @returns {number}
   */
  countSubcategories(departmentId) {
    return this.db.prepare('SELECT COUNT(*) as count FROM subcategories WHERE department_id = ?').get(departmentId).count;
  }

  /**
   * Count products linked to a department.
   * @param {number|string} departmentId
   * @returns {number}
   */
  countProducts(departmentId) {
    return this.db.prepare('SELECT COUNT(*) as count FROM products WHERE department_id = ?').get(departmentId).count;
  }

  /**
   * Create a new department.
   * @param {object} data
   * @returns {import('better-sqlite3').RunResult}
   */
  create(data) {
    return this.db.prepare(`
      INSERT INTO departments (slug, name_ar, name_en, icon, image, description_ar, description_en, sort_order, is_active)
      VALUES (@slug, @name_ar, @name_en, @icon, @image, @description_ar, @description_en, @sort_order, @is_active)
    `).run({
      slug: data.slug,
      name_ar: data.name_ar,
      name_en: data.name_en || null,
      icon: data.icon || null,
      image: data.image || null,
      description_ar: data.description_ar || null,
      description_en: data.description_en || null,
      sort_order: data.sort_order || 0,
      is_active: data.is_active ? 1 : 0
    });
  }

  /**
   * Update an existing department.
   * @param {number|string} id
   * @param {object} data
   * @returns {import('better-sqlite3').RunResult}
   */
  update(id, data) {
    return this.db.prepare(`
      UPDATE departments 
      SET slug = @slug, name_ar = @name_ar, name_en = @name_en, icon = @icon, image = @image,
          description_ar = @description_ar, description_en = @description_en, sort_order = @sort_order, 
          is_active = @is_active, updated_at = datetime('now')
      WHERE id = @id
    `).run({
      id,
      slug: data.slug,
      name_ar: data.name_ar,
      name_en: data.name_en || null,
      icon: data.icon || null,
      image: data.image || null,
      description_ar: data.description_ar || null,
      description_en: data.description_en || null,
      sort_order: data.sort_order || 0,
      is_active: data.is_active ? 1 : 0
    });
  }

  /**
   * Delete a department by ID.
   * @param {number|string} id
   * @returns {import('better-sqlite3').RunResult}
   */
  delete(id) {
    return this.db.prepare('DELETE FROM departments WHERE id = ?').run(id);
  }
}

module.exports = SqliteDepartmentRepo;
