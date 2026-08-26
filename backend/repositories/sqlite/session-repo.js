/**
 * SQLite Session Repository
 * 
 * Encapsulates all database queries for sessions and guest_sessions tables.
 * Used by SqliteSessionStore and guest session tracking.
 * Pure data access layer — 0 Express dependencies.
 */

const BaseRepository = require('../base-repository');

class SqliteSessionRepo extends BaseRepository {
  /**
   * Get active unexpired session by sid
   * @param {string} sid
   * @returns {Object|null}
   */
  get(sid) {
    if (!sid) return null;
    const row = this.db.prepare(`
      SELECT sess FROM sessions WHERE sid = ? AND expired > datetime('now')
    `).get(String(sid));

    if (!row || !row.sess) return null;
    try {
      return JSON.parse(row.sess);
    } catch (_) {
      return null;
    }
  }

  /**
   * Insert or update a session with TTL
   * @param {string} sid
   * @param {Object} sessData
   * @param {number} maxAgeSeconds
   * @returns {boolean}
   */
  set(sid, sessData, maxAgeSeconds = 86400) {
    if (!sid) return false;
    const modifier = `+${Math.max(1, Number(maxAgeSeconds) || 86400)} seconds`;
    const json = typeof sessData === 'string' ? sessData : JSON.stringify(sessData);

    const stmt = this.db.prepare(`
      INSERT INTO sessions (sid, sess, expired)
      VALUES (?, ?, datetime('now', ?))
      ON CONFLICT(sid) DO UPDATE SET
        sess = excluded.sess,
        expired = excluded.expired
    `);

    stmt.run(String(sid), json, modifier);
    return true;
  }

  /**
   * Destroy a session by sid
   * @param {string} sid
   * @returns {boolean}
   */
  destroy(sid) {
    if (!sid) return false;
    this.db.prepare('DELETE FROM sessions WHERE sid = ?').run(String(sid));
    return true;
  }

  /**
   * Touch (extend expiration of) an existing session
   * @param {string} sid
   * @param {number} maxAgeSeconds
   * @returns {boolean}
   */
  touch(sid, maxAgeSeconds = 86400) {
    if (!sid) return false;
    const modifier = `+${Math.max(1, Number(maxAgeSeconds) || 86400)} seconds`;
    this.db.prepare(`
      UPDATE sessions SET expired = datetime('now', ?) WHERE sid = ?
    `).run(modifier, String(sid));
    return true;
  }

  /**
   * Clear all sessions
   * @returns {boolean}
   */
  clear() {
    this.db.prepare('DELETE FROM sessions').run();
    return true;
  }

  /**
   * Get count of active unexpired sessions
   * @returns {number}
   */
  length() {
    const row = this.db.prepare(`
      SELECT COUNT(*) as count FROM sessions WHERE expired > datetime('now')
    `).get();
    return row ? row.count : 0;
  }

  /**
   * Delete all expired sessions (Garbage Collection)
   * @returns {number} number of deleted sessions
   */
  cleanupExpired() {
    const res = this.db.prepare(`
      DELETE FROM sessions WHERE expired <= datetime('now')
    `).run();
    return res.changes || 0;
  }

  /**
   * Ensure a guest session exists in guest_sessions table
   * @param {string} guestId
   * @returns {boolean}
   */
  ensureGuestSession(guestId) {
    if (!guestId) return false;
    this.db.prepare(`
      INSERT INTO guest_sessions (guest_id, created_at, last_active_at)
      VALUES (?, datetime('now'), datetime('now'))
      ON CONFLICT(guest_id) DO UPDATE SET
        last_active_at = datetime('now')
    `).run(String(guestId));
    return true;
  }

  /**
   * Get guest session details
   * @param {string} guestId
   * @returns {Object|null}
   */
  getGuestSession(guestId) {
    if (!guestId) return null;
    return this.db.prepare('SELECT * FROM guest_sessions WHERE guest_id = ?').get(String(guestId)) || null;
  }

  /**
   * Touch guest session last_active_at
   * @param {string} guestId
   * @returns {boolean}
   */
  touchGuestSession(guestId) {
    if (!guestId) return false;
    this.db.prepare(`
      UPDATE guest_sessions SET last_active_at = datetime('now') WHERE guest_id = ?
    `).run(String(guestId));
    return true;
  }

  /**
   * Delete guest session
   * @param {string} guestId
   * @returns {boolean}
   */
  deleteGuestSession(guestId) {
    if (!guestId) return false;
    this.db.prepare('DELETE FROM guest_sessions WHERE guest_id = ?').run(String(guestId));
    return true;
  }
}

module.exports = SqliteSessionRepo;
