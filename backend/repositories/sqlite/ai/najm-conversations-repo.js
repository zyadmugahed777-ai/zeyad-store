/**
 * SQLite Najm Customer Conversations & Messages Repository
 * Handles ai_customer_conversations and ai_customer_messages tables.
 */
class NajmConversationsRepo {
  constructor(db) {
    this.db = db;
  }

  getOrCreateConversation(sessionId, guestId = null, userId = null) {
    let conv = this.db.prepare('SELECT * FROM ai_customer_conversations WHERE session_id = ?').get(sessionId);
    if (!conv) {
      const res = this.db.prepare(`
        INSERT INTO ai_customer_conversations (session_id, guest_id, user_id, title, message_count, created_at, updated_at)
        VALUES (?, ?, ?, 'محادثة جديدة مع نجم', 0, datetime('now'), datetime('now'))
      `).run(sessionId, guestId || null, userId || null);
      conv = { id: res.lastInsertRowid, session_id: sessionId, guest_id: guestId, user_id: userId, title: 'محادثة جديدة مع نجم', message_count: 0 };
    }
    return conv;
  }

  getConversationById(id) {
    return this.db.prepare('SELECT * FROM ai_customer_conversations WHERE id = ?').get(id);
  }

  listConversations(limit = 50) {
    return this.db.prepare('SELECT * FROM ai_customer_conversations ORDER BY updated_at DESC LIMIT ?').all(limit);
  }

  getMessages(conversationId, limit = 50) {
    return this.db.prepare(`
      SELECT * FROM ai_customer_messages
      WHERE conversation_id = ?
      ORDER BY id ASC
      LIMIT ?
    `).all(conversationId, limit);
  }

  getRecentContextMessages(conversationId, limit = 6) {
    return this.db.prepare(`
      SELECT sender as role, content FROM ai_customer_messages
      WHERE conversation_id = ?
      ORDER BY id DESC LIMIT ?
    `).all(conversationId, limit).reverse();
  }

  addMessage(conversationId, sender, content, imageUrl = null, payload = null) {
    const payloadStr = payload ? (typeof payload === 'string' ? payload : JSON.stringify(payload)) : null;
    return this.db.prepare(`
      INSERT INTO ai_customer_messages (conversation_id, sender, content, image_url, payload, created_at)
      VALUES (?, ?, ?, ?, ?, datetime('now'))
    `).run(conversationId, sender, String(content || ''), imageUrl || null, payloadStr);
  }

  updateState(conversationId, title, state = {}, incrementCount = 2) {
    return this.db.prepare(`
      UPDATE ai_customer_conversations SET
        message_count = message_count + ?,
        title = CASE WHEN message_count = 0 THEN ? ELSE title END,
        state = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(
      incrementCount,
      String(title || 'محادثة مع نجم').slice(0, 40),
      typeof state === 'string' ? state : JSON.stringify(state || {}),
      conversationId
    );
  }

  countTotal() {
    return this.db.prepare('SELECT COUNT(*) as count FROM ai_customer_conversations').get()?.count || 0;
  }

  countTotalMessages() {
    return this.db.prepare('SELECT COUNT(*) as count FROM ai_customer_messages').get()?.count || 0;
  }
}

module.exports = NajmConversationsRepo;
