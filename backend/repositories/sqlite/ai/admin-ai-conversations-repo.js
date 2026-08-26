/**
 * SQLite Admin AI Conversations & Messages Repository
 * Handles ai_conversations and ai_messages tables.
 */
class AdminAiConversationsRepo {
  constructor(db) {
    this.db = db;
  }

  listConversations(userId, search = '', limit = 60) {
    const like = `%${String(search || '').trim()}%`;
    return this.db.prepare(`
      SELECT id, title, created_at, updated_at
      FROM ai_conversations
      WHERE deleted_at IS NULL AND created_by = ? AND title LIKE ?
      ORDER BY updated_at DESC
      LIMIT ?
    `).all(userId, like, limit);
  }

  createConversation(title, userId) {
    const result = this.db.prepare(`
      INSERT INTO ai_conversations (title, created_by)
      VALUES (?, ?)
    `).run(title, userId || null);
    return this.getConversationById(result.lastInsertRowid);
  }

  getConversationById(id) {
    return this.db.prepare(`
      SELECT id, title, created_at, updated_at
      FROM ai_conversations
      WHERE id = ? AND deleted_at IS NULL
    `).get(id);
  }

  getMessages(conversationId) {
    return this.db.prepare(`
      SELECT id, role, content, metadata, created_at
      FROM ai_messages
      WHERE conversation_id = ?
      ORDER BY created_at ASC, id ASC
    `).all(conversationId).map((message) => ({
      ...message,
      metadata: message.metadata ? JSON.parse(message.metadata) : null
    }));
  }

  renameConversation(id, title, userId) {
    return this.db.prepare(`
      UPDATE ai_conversations
      SET title = ?, updated_at = datetime('now')
      WHERE id = ? AND created_by = ?
    `).run(String(title || 'محادثة'), id, userId);
  }

  deleteConversation(id, userId) {
    return this.db.prepare(`
      UPDATE ai_conversations
      SET deleted_at = datetime('now')
      WHERE id = ? AND created_by = ?
    `).run(id, userId);
  }

  clearMessages(id) {
    return this.db.prepare('DELETE FROM ai_messages WHERE conversation_id = ?').run(id);
  }

  addMessage(conversationId, role, content, metadata = null) {
    const result = this.db.prepare(`
      INSERT INTO ai_messages (conversation_id, role, content, metadata)
      VALUES (?, ?, ?, ?)
    `).run(conversationId, role, String(content || ''), metadata ? JSON.stringify(metadata) : null);
    this.touch(conversationId);
    return result.lastInsertRowid;
  }

  touch(conversationId) {
    return this.db.prepare("UPDATE ai_conversations SET updated_at = datetime('now') WHERE id = ?").run(conversationId);
  }
}

module.exports = AdminAiConversationsRepo;
