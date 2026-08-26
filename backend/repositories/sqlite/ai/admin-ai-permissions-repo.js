/**
 * SQLite Admin AI Permissions Repository
 * Handles ai_permissions table.
 */
class AdminAiPermissionsRepo {
  constructor(db) {
    this.db = db;
  }

  getPermissions() {
    return this.db.prepare(`
      SELECT permission_key, label_ar, group_name, operation_type, is_enabled, updated_at
      FROM ai_permissions
      ORDER BY group_name, operation_type, permission_key
    `).all();
  }

  hasPermission(permissionKey) {
    const row = this.db.prepare('SELECT is_enabled FROM ai_permissions WHERE permission_key = ?').get(permissionKey);
    return Boolean(row && row.is_enabled);
  }

  updatePermission(permissionKey, isEnabled) {
    return this.db.prepare(`
      UPDATE ai_permissions
      SET is_enabled = ?, updated_at = datetime('now')
      WHERE permission_key = ?
    `).run(isEnabled ? 1 : 0, permissionKey);
  }
}

module.exports = AdminAiPermissionsRepo;
