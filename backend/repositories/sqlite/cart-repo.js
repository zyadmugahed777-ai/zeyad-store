/**
 * SQLite Cart Repository
 * Encapsulates all database queries and transactions for carts, cart_items, and guest_sessions.
 * Methods are synchronous (better-sqlite3). No business logic.
 */
const BaseRepository = require('../base-repository');

class SqliteCartRepo extends BaseRepository {
  /**
   * Ensure a guest session record exists (for foreign key satisfaction)
   * @param {string} guestId
   */
  ensureGuestSession(guestId) {
    if (!guestId) return;
    try {
      this.db.prepare(`
        INSERT OR IGNORE INTO guest_sessions (guest_id, created_at, last_active_at)
        VALUES (?, datetime('now'), datetime('now'))
      `).run(guestId);
    } catch (_) {}
  }

  /**
   * Find cart by user ID
   * @param {number|string} userId
   * @returns {Object|null}
   */
  findCartByUserId(userId) {
    if (!userId) return null;
    return this.db.prepare('SELECT * FROM carts WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(userId) || null;
  }

  /**
   * Find unclaimed cart by guest ID
   * @param {string} guestId
   * @returns {Object|null}
   */
  findCartByGuestId(guestId) {
    if (!guestId) return null;
    return this.db.prepare('SELECT * FROM carts WHERE guest_id = ? AND user_id IS NULL ORDER BY id DESC LIMIT 1').get(guestId) || null;
  }

  /**
   * Find any cart by guest ID (even if associated with a user)
   * @param {string} guestId
   * @param {number|string} excludeUserId
   * @returns {Object|null}
   */
  findGuestCartForMerge(guestId, excludeUserId) {
    if (!guestId) return null;
    return this.db.prepare('SELECT id, coupon_code FROM carts WHERE guest_id = ? AND (user_id IS NULL OR user_id != ?) ORDER BY id DESC LIMIT 1').get(guestId, excludeUserId) || null;
  }

  /**
   * Find cart by numeric ID
   * @param {number|string} id
   * @returns {Object|null}
   */
  findCartById(id) {
    if (!id) return null;
    return this.db.prepare('SELECT * FROM carts WHERE id = ?').get(id) || null;
  }

  /**
   * Create a new cart
   * @param {number|string|null} userId
   * @param {string|null} guestId
   * @returns {number} Inserted cart ID
   */
  createCart(userId = null, guestId = null) {
    const result = this.db.prepare(`
      INSERT INTO carts (user_id, guest_id, created_at, updated_at)
      VALUES (?, ?, datetime('now'), datetime('now'))
    `).run(userId || null, guestId || null);

    return result.lastInsertRowid;
  }

  /**
   * Assign a guest cart to a user
   * @param {number|string} cartId
   * @param {number|string} userId
   * @returns {boolean}
   */
  claimGuestCart(cartId, userId) {
    const result = this.db.prepare("UPDATE carts SET user_id = ?, updated_at = datetime('now') WHERE id = ?").run(userId, cartId);
    return result.changes > 0;
  }

  /**
   * Update cart timestamp
   * @param {number|string} cartId
   */
  touchCart(cartId) {
    try {
      this.db.prepare("UPDATE carts SET updated_at = datetime('now') WHERE id = ?").run(cartId);
    } catch (_) {}
  }

  /**
   * Get raw joined cart items with product specs and primary image
   * @param {number|string} cartId
   * @returns {Array<Object>}
   */
  findCartItems(cartId) {
    if (!cartId) return [];
    return this.db.prepare(`
      SELECT 
        ci.id as cart_item_id,
        ci.cart_id,
        ci.product_id as stored_product_id,
        ci.quantity,
        ci.selected_color,
        ci.image_url as ci_image_url,
        p.id as internal_id,
        p.product_id,
        p.title,
        p.price,
        p.old_price,
        p.stock_quantity,
        p.stock_status,
        p.is_active,
        p.warranty,
        p.shipping,
        p.delivery_time,
        p.installation,
        (SELECT image_path FROM product_images WHERE product_id = p.id ORDER BY is_primary DESC, sort_order ASC LIMIT 1) as main_image
      FROM cart_items ci
      JOIN products p ON (ci.product_id = p.product_id OR CAST(p.id AS TEXT) = ci.product_id OR p.sku = ci.product_id)
      WHERE ci.cart_id = ? AND (p.is_archived = 0 OR p.is_archived IS NULL)
      ORDER BY ci.id DESC
    `).all(cartId);
  }

  /**
   * Find single item in cart matching product identifiers and optional color
   * @param {number|string} cartId
   * @param {string} canonicalPid
   * @param {number|string} internalId
   * @param {string} rawPid
   * @param {string|null} colorVal
   * @returns {Object|null}
   */
  findItem(cartId, canonicalPid, internalId, rawPid, colorVal = null) {
    if (colorVal) {
      return this.db.prepare(`
        SELECT id, quantity FROM cart_items 
        WHERE cart_id = ? AND (product_id = ? OR product_id = ? OR product_id = ?) AND selected_color = ?
      `).get(cartId, canonicalPid, String(internalId), String(rawPid), colorVal) || null;
    }
    return this.db.prepare(`
      SELECT id, quantity FROM cart_items 
      WHERE cart_id = ? AND (product_id = ? OR product_id = ? OR product_id = ?) AND (selected_color IS NULL OR selected_color = '')
    `).get(cartId, canonicalPid, String(internalId), String(rawPid)) || null;
  }

  /**
   * Find item without color filter
   * @param {number|string} cartId
   * @param {string} canonicalPid
   * @param {number|string} internalId
   * @param {string} rawPid
   * @returns {Object|null}
   */
  findItemAnyColor(cartId, canonicalPid, internalId, rawPid) {
    return this.db.prepare(`
      SELECT id, quantity FROM cart_items 
      WHERE cart_id = ? AND (product_id = ? OR product_id = ? OR product_id = ?)
    `).get(cartId, canonicalPid, String(internalId), String(rawPid)) || null;
  }

  /**
   * Add item or update existing item quantity in cart atomically
   * @param {number|string} cartId
   * @param {string} canonicalPid
   * @param {number} internalId
   * @param {string} rawPid
   * @param {number} qty
   * @param {string|null} colorVal
   * @param {string|null} imgVal
   */
  addItem(cartId, canonicalPid, internalId, rawPid, qty, colorVal = null, imgVal = null) {
    const addItemTx = this.db.transaction(() => {
      const existing = this.findItem(cartId, canonicalPid, internalId, rawPid, colorVal);

      if (existing) {
        const newQty = existing.quantity + qty;
        this.db.prepare(`
          UPDATE cart_items 
          SET quantity = ?, product_id = ?, selected_color = COALESCE(selected_color, ?), image_url = COALESCE(image_url, ?), updated_at = datetime('now') 
          WHERE id = ?
        `).run(newQty, canonicalPid, colorVal, imgVal, existing.id);
      } else {
        this.db.prepare(`
          INSERT INTO cart_items (cart_id, product_id, quantity, selected_color, image_url, created_at, updated_at) 
          VALUES (?, ?, ?, ?, ?, datetime('now'), datetime('now'))
        `).run(cartId, canonicalPid, qty, colorVal, imgVal);
      }

      this.db.prepare("UPDATE carts SET updated_at = datetime('now') WHERE id = ?").run(cartId);
    });

    addItemTx();
  }

  /**
   * Update item quantity in cart atomically
   * @param {number|string} cartId
   * @param {string} canonicalPid
   * @param {number} internalId
   * @param {string} rawPid
   * @param {number} qty
   */
  updateItem(cartId, canonicalPid, internalId, rawPid, qty) {
    const updateTx = this.db.transaction(() => {
      if (isNaN(qty) || qty <= 0) {
        this.db.prepare('DELETE FROM cart_items WHERE cart_id = ? AND (product_id = ? OR product_id = ? OR product_id = ?)').run(cartId, canonicalPid, String(internalId), String(rawPid));
      } else {
        const existing = this.findItemAnyColor(cartId, canonicalPid, internalId, rawPid);

        if (existing) {
          this.db.prepare("UPDATE cart_items SET quantity = ?, updated_at = datetime('now') WHERE id = ?").run(qty, existing.id);
        } else {
          this.db.prepare("INSERT INTO cart_items (cart_id, product_id, quantity, created_at, updated_at) VALUES (?, ?, ?, datetime('now'), datetime('now'))").run(cartId, canonicalPid, qty);
        }
      }
      this.db.prepare("UPDATE carts SET updated_at = datetime('now') WHERE id = ?").run(cartId);
    });

    updateTx();
  }

  /**
   * Remove item from cart atomically
   * @param {number|string} cartId
   * @param {string} canonicalPid
   * @param {number} internalId
   * @param {string} rawPid
   */
  removeItem(cartId, canonicalPid, internalId, rawPid) {
    const removeTx = this.db.transaction(() => {
      this.db.prepare('DELETE FROM cart_items WHERE cart_id = ? AND (product_id = ? OR product_id = ? OR product_id = ?)').run(cartId, canonicalPid, String(internalId), String(rawPid));
      this.db.prepare("UPDATE carts SET updated_at = datetime('now') WHERE id = ?").run(cartId);
    });

    removeTx();
  }

  /**
   * Set coupon code on cart
   * @param {number|string} cartId
   * @param {string} couponCode
   * @returns {boolean}
   */
  setCoupon(cartId, couponCode) {
    const result = this.db.prepare("UPDATE carts SET coupon_code = ?, updated_at = datetime('now') WHERE id = ?").run(couponCode, cartId);
    return result.changes > 0;
  }

  /**
   * Remove coupon code from cart
   * @param {number|string} cartId
   * @returns {boolean}
   */
  removeCoupon(cartId) {
    const result = this.db.prepare("UPDATE carts SET coupon_code = NULL, updated_at = datetime('now') WHERE id = ?").run(cartId);
    return result.changes > 0;
  }

  /**
   * Clear all items and coupon from a cart
   * @param {number|string} cartId
   */
  clearCartById(cartId) {
    const clearTx = this.db.transaction(() => {
      this.db.prepare('DELETE FROM cart_items WHERE cart_id = ?').run(cartId);
      this.db.prepare("UPDATE carts SET coupon_code = NULL, updated_at = datetime('now') WHERE id = ?").run(cartId);
    });
    clearTx();
  }

  /**
   * Merge guest cart into user cart atomically
   * @param {number|string} guestCartId
   * @param {number|string} userCartId
   * @param {string|null} guestCouponCode
   * @param {string|null} userCouponCode
   */
  mergeGuestCart(guestCartId, userCartId, guestCouponCode = null, userCouponCode = null) {
    const mergeTx = this.db.transaction(() => {
      const guestItems = this.db.prepare('SELECT product_id, quantity, selected_color, image_url FROM cart_items WHERE cart_id = ?').all(guestCartId);

      for (const item of guestItems) {
        let existing = null;
        if (item.selected_color) {
          existing = this.db.prepare(`
            SELECT id, quantity FROM cart_items 
            WHERE cart_id = ? AND (product_id = ? OR CAST(product_id AS TEXT) = ?) AND selected_color = ?
          `).get(userCartId, item.product_id, String(item.product_id), item.selected_color);
        } else {
          existing = this.db.prepare(`
            SELECT id, quantity FROM cart_items 
            WHERE cart_id = ? AND (product_id = ? OR CAST(product_id AS TEXT) = ?) AND (selected_color IS NULL OR selected_color = '')
          `).get(userCartId, item.product_id, String(item.product_id));
        }

        if (existing) {
          this.db.prepare("UPDATE cart_items SET quantity = quantity + ?, updated_at = datetime('now') WHERE id = ?").run(item.quantity, existing.id);
        } else {
          this.db.prepare(`
            INSERT INTO cart_items (cart_id, product_id, quantity, selected_color, image_url, created_at, updated_at) 
            VALUES (?, ?, ?, ?, ?, datetime('now'), datetime('now'))
          `).run(userCartId, item.product_id, item.quantity, item.selected_color || null, item.image_url || null);
        }
      }

      if (guestCouponCode && !userCouponCode) {
        this.db.prepare("UPDATE carts SET coupon_code = ? WHERE id = ?").run(guestCouponCode, userCartId);
      }

      // Remove old guest cart
      this.db.prepare('DELETE FROM cart_items WHERE cart_id = ?').run(guestCartId);
      this.db.prepare('DELETE FROM carts WHERE id = ?').run(guestCartId);
    });

    mergeTx();
  }
}

module.exports = SqliteCartRepo;
