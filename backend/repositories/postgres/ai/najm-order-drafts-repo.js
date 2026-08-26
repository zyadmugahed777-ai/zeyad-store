/**
 * SQLite Najm Conversational Order Drafts Repository
 * Handles ai_order_drafts table (temporary conversational checkout snapshots).
 */
class NajmOrderDraftsRepo {
  constructor(db) {
    this.db = db;
  }

  async createDraft({
    draftToken,
    idempotencyKey,
    sessionId,
    customerPayload,
    itemsPayload,
    subtotal,
    shippingFee = 0,
    total,
    expiresAt
  }) {
    const res = await this.db.prepare(`
      INSERT INTO ai_order_drafts (
        draft_token, idempotency_key, session_id,
        customer_payload, items_payload, subtotal,
        shipping_fee, total, is_confirmed, expires_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, NOW())
    `).run(
      draftToken,
      idempotencyKey,
      sessionId,
      typeof customerPayload === 'string' ? customerPayload : JSON.stringify(customerPayload || {}),
      typeof itemsPayload === 'string' ? itemsPayload : JSON.stringify(itemsPayload || []),
      subtotal,
      shippingFee,
      total,
      expiresAt
    );
    return res.lastInsertRowid;
  }

  async getDraftByToken(draftToken) {
    return await this.db.prepare('SELECT * FROM ai_order_drafts WHERE draft_token = ?').get(draftToken);
  }

  async getUnconfirmedDraftByToken(draftToken) {
    return await this.db.prepare('SELECT * FROM ai_order_drafts WHERE draft_token = ? AND is_confirmed = 0').get(draftToken);
  }

  async confirmDraft(draftId) {
    return await this.db.prepare('UPDATE ai_order_drafts SET is_confirmed = 1 WHERE id = ?').run(draftId);
  }
}

module.exports = NajmOrderDraftsRepo;
