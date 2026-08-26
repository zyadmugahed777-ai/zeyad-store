/**
 * SQLite Admin AI Memory Repository
 * Handles ai_memory table (store knowledge and business rules).
 */
class AdminAiMemoryRepo {
  constructor(db) {
    this.db = db;
  }

  getKnowledge() {
    return this.db.prepare(`
      SELECT id, title, content, updated_at
      FROM ai_memory
      WHERE memory_type = 'store_knowledge' AND is_active = 1
      ORDER BY updated_at DESC, id DESC
    `).all();
  }

  deactivateKnowledge() {
    return this.db.prepare("UPDATE ai_memory SET is_active = 0, updated_at = datetime('now') WHERE memory_type = 'store_knowledge'").run();
  }

  insertKnowledge(title, content, updatedBy) {
    return this.db.prepare(`
      INSERT INTO ai_memory (memory_type, title, content, updated_by)
      VALUES ('store_knowledge', ?, ?, ?)
    `).run(title, content, updatedBy || null);
  }

  getMemory(limit = 100) {
    return this.db.prepare(`
      SELECT id, memory_type, title, content, updated_at
      FROM ai_memory
      WHERE memory_type != 'store_knowledge' AND is_active = 1
      ORDER BY updated_at DESC, id DESC
      LIMIT ?
    `).all(limit);
  }

  insertMemoryItem(memoryType, title, content, updatedBy) {
    return this.db.prepare(`
      INSERT INTO ai_memory (memory_type, title, content, updated_by)
      VALUES (?, ?, ?, ?)
    `).run(memoryType || 'business_rule', title || '', content || '', updatedBy || null);
  }

  updateMemoryItem(id, memoryType, title, content, updatedBy) {
    return this.db.prepare(`
      UPDATE ai_memory SET memory_type = ?, title = ?, content = ?, updated_by = ?, updated_at = datetime('now')
      WHERE id = ? AND memory_type != 'store_knowledge'
    `).run(memoryType || 'business_rule', title || '', content || '', updatedBy || null, id);
  }

  deleteMemory(id) {
    return this.db.prepare("UPDATE ai_memory SET is_active = 0, updated_at = datetime('now') WHERE id = ?").run(id);
  }

  clearMemory() {
    return this.db.prepare("UPDATE ai_memory SET is_active = 0, updated_at = datetime('now')").run();
  }
}

module.exports = AdminAiMemoryRepo;
