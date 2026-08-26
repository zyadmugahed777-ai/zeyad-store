/**
 * SQLite AI Repository Facade
 * 
 * Coordinates domain-specific AI sub-repositories:
 * - Admin AI:
 *   • provider: AdminAiProviderRepo (ai_provider_settings, ai_system_instructions)
 *   • memory: AdminAiMemoryRepo (ai_memory)
 *   • permissions: AdminAiPermissionsRepo (ai_permissions)
 *   • conversations: AdminAiConversationsRepo (ai_conversations, ai_messages)
 *   • tools: AdminAiToolsRepo (ai_tool_runs, ai_tasks)
 *   • confirmations: AdminAiConfirmationsRepo (ai_action_confirmations)
 * - Najm Customer AI:
 *   • najmSettings: NajmSettingsRepo (ai_najm_settings, ai_najm_instructions)
 *   • najmConversations: NajmConversationsRepo (ai_customer_conversations, ai_customer_messages)
 *   • najmRequests: NajmRequestsRepo (ai_customer_requests)
 *   • najmDrafts: NajmOrderDraftsRepo (ai_order_drafts)
 * - Shared AI:
 *   • audit: AiAuditRepo (ai_action_audits, ai_activity_logs)
 *   • analytics: AiAnalyticsRepo (ai_analytics_events)
 * 
 * Methods are synchronous (better-sqlite3).
 */
const BaseRepository = require('../base-repository');
const AdminAiProviderRepo = require('./ai/admin-ai-provider-repo');
const AdminAiMemoryRepo = require('./ai/admin-ai-memory-repo');
const AdminAiPermissionsRepo = require('./ai/admin-ai-permissions-repo');
const AdminAiConversationsRepo = require('./ai/admin-ai-conversations-repo');
const AdminAiToolsRepo = require('./ai/admin-ai-tools-repo');
const AdminAiConfirmationsRepo = require('./ai/admin-ai-confirmations-repo');
const NajmSettingsRepo = require('./ai/najm-settings-repo');
const NajmConversationsRepo = require('./ai/najm-conversations-repo');
const NajmRequestsRepo = require('./ai/najm-requests-repo');
const NajmOrderDraftsRepo = require('./ai/najm-order-drafts-repo');
const AiAuditRepo = require('./ai/ai-audit-repo');
const AiAnalyticsRepo = require('./ai/ai-analytics-repo');

class SqliteAiRepo extends BaseRepository {
  constructor(db) {
    super(db);

    // Sub-repositories grouped by domain
    this.provider = new AdminAiProviderRepo(db);
    this.memory = new AdminAiMemoryRepo(db);
    this.permissions = new AdminAiPermissionsRepo(db);
    this.conversations = new AdminAiConversationsRepo(db);
    this.tools = new AdminAiToolsRepo(db);
    this.confirmations = new AdminAiConfirmationsRepo(db);

    this.najmSettings = new NajmSettingsRepo(db);
    this.najmConversations = new NajmConversationsRepo(db);
    this.najmRequests = new NajmRequestsRepo(db);
    this.najmDrafts = new NajmOrderDraftsRepo(db);

    this.audit = new AiAuditRepo(db);
    this.analytics = new AiAnalyticsRepo(db);
  }

  // ----------------------------------------------------
  // Admin AI Provider Settings & Instructions
  // ----------------------------------------------------
  getProviderSettings() {
    return this.provider.getProviderSettings();
  }

  updateProviderSettings(data) {
    return this.provider.updateProviderSettings(data);
  }

  getActiveSystemInstructions() {
    return this.provider.getActiveSystemInstructions();
  }

  getInstructionHistory(limit = 20) {
    return this.provider.getInstructionHistory(limit);
  }

  getMaxInstructionVersion() {
    return this.provider.getMaxInstructionVersion();
  }

  deactivateAllInstructions() {
    return this.provider.deactivateAllInstructions();
  }

  insertSystemInstruction(body, version, updatedBy) {
    return this.provider.insertSystemInstruction(body, version, updatedBy);
  }

  // ----------------------------------------------------
  // Admin AI Memory
  // ----------------------------------------------------
  getKnowledge() {
    return this.memory.getKnowledge();
  }

  deactivateKnowledge() {
    return this.memory.deactivateKnowledge();
  }

  insertKnowledge(title, content, updatedBy) {
    return this.memory.insertKnowledge(title, content, updatedBy);
  }

  getMemory(limit = 100) {
    return this.memory.getMemory(limit);
  }

  insertMemoryItem(memoryType, title, content, updatedBy) {
    return this.memory.insertMemoryItem(memoryType, title, content, updatedBy);
  }

  updateMemoryItem(id, memoryType, title, content, updatedBy) {
    return this.memory.updateMemoryItem(id, memoryType, title, content, updatedBy);
  }

  deleteMemory(id) {
    return this.memory.deleteMemory(id);
  }

  clearMemory() {
    return this.memory.clearMemory();
  }

  // ----------------------------------------------------
  // Admin AI Permissions
  // ----------------------------------------------------
  getAiPermissions() {
    return this.permissions.getPermissions();
  }

  hasAiPermission(permissionKey) {
    return this.permissions.hasPermission(permissionKey);
  }

  updateAiPermission(permissionKey, isEnabled) {
    return this.permissions.updatePermission(permissionKey, isEnabled);
  }

  // ----------------------------------------------------
  // Admin AI Conversations & Messages
  // ----------------------------------------------------
  listConversations(userId, search = '', limit = 60) {
    return this.conversations.listConversations(userId, search, limit);
  }

  createConversation(title, userId) {
    return this.conversations.createConversation(title, userId);
  }

  getConversationById(id) {
    return this.conversations.getConversationById(id);
  }

  getConversationMessages(conversationId) {
    return this.conversations.getMessages(conversationId);
  }

  renameConversation(id, title, userId) {
    return this.conversations.renameConversation(id, title, userId);
  }

  deleteConversation(id, userId) {
    return this.conversations.deleteConversation(id, userId);
  }

  clearConversationMessages(id) {
    return this.conversations.clearMessages(id);
  }

  addMessage(conversationId, role, content, metadata = null) {
    return this.conversations.addMessage(conversationId, role, content, metadata);
  }

  touchConversation(id) {
    return this.conversations.touch(id);
  }

  // ----------------------------------------------------
  // Admin AI Tools, Confirmations & Tasks
  // ----------------------------------------------------
  logToolRun(data) {
    return this.tools.logToolRun(data);
  }

  getToolRuns(limit = 100) {
    return this.tools.getToolRuns(limit);
  }

  createOperationalTasks(tasks) {
    return this.tools.createTasks(tasks);
  }

  getTasks() {
    return this.tools.getTasks();
  }

  updateTaskStatus(taskId, status) {
    return this.tools.updateTaskStatus(taskId, status);
  }

  createConfirmation(conversationId, userId, toolName, payload) {
    return this.confirmations.createConfirmation(conversationId, userId, toolName, payload);
  }

  getPendingConfirmation(confirmationId) {
    return this.confirmations.getPendingConfirmation(confirmationId);
  }

  getConfirmationById(confirmationId) {
    return this.confirmations.getConfirmationById(confirmationId);
  }

  confirmAction(confirmationId) {
    return this.confirmations.confirmAction(confirmationId);
  }

  rejectConfirmation(confirmationId) {
    return this.confirmations.rejectConfirmation(confirmationId);
  }

  // ----------------------------------------------------
  // Najm Customer AI Settings & Instructions
  // ----------------------------------------------------
  getNajmSettings() {
    return this.najmSettings.getSettings();
  }

  saveNajmSettings(data) {
    return this.najmSettings.saveSettings(data);
  }

  getActiveNajmInstructions() {
    return this.najmSettings.getActiveInstructions();
  }

  getMaxNajmInstructionVersion() {
    return this.najmSettings.getMaxInstructionVersion();
  }

  deactivateAllNajmInstructions() {
    return this.najmSettings.deactivateAllInstructions();
  }

  insertNajmInstructions(sections, fullPrompt, version, adminId) {
    return this.najmSettings.insertInstructions(sections, fullPrompt, version, adminId);
  }

  // ----------------------------------------------------
  // Najm Customer Conversations & Messages
  // ----------------------------------------------------
  getOrCreateCustomerConversation(sessionId, guestId = null, userId = null) {
    return this.najmConversations.getOrCreateConversation(sessionId, guestId, userId);
  }

  getCustomerConversationById(id) {
    return this.najmConversations.getConversationById(id);
  }

  listCustomerConversations(limit = 50) {
    return this.najmConversations.listConversations(limit);
  }

  getCustomerConversationMessages(conversationId, limit = 50) {
    return this.najmConversations.getMessages(conversationId, limit);
  }

  getRecentCustomerContext(conversationId, limit = 6) {
    return this.najmConversations.getRecentContextMessages(conversationId, limit);
  }

  addCustomerMessage(conversationId, sender, content, imageUrl = null, payload = null) {
    return this.najmConversations.addMessage(conversationId, sender, content, imageUrl, payload);
  }

  updateCustomerConversationState(conversationId, title, state = {}, incrementCount = 2) {
    return this.najmConversations.updateState(conversationId, title, state, incrementCount);
  }

  // ----------------------------------------------------
  // Najm Customer Requests & Order Drafts
  // ----------------------------------------------------
  createAiCustomerRequest(data) {
    return this.najmRequests.createRequest(data);
  }

  listAiCustomerRequests(filter) {
    return this.najmRequests.listRequests(filter);
  }

  getAiCustomerRequestById(idOrRequestId) {
    return this.najmRequests.getRequestById(idOrRequestId);
  }

  updateAiCustomerRequestStatus(idOrRequestId, status, adminNotes = null) {
    return this.najmRequests.updateStatus(idOrRequestId, status, adminNotes);
  }

  createOrderDraft(data) {
    return this.najmDrafts.createDraft(data);
  }

  getOrderDraftByToken(draftToken) {
    return this.najmDrafts.getDraftByToken(draftToken);
  }

  getUnconfirmedOrderDraftByToken(draftToken) {
    return this.najmDrafts.getUnconfirmedDraftByToken(draftToken);
  }

  confirmOrderDraft(draftId) {
    return this.najmDrafts.confirmDraft(draftId);
  }

  // ----------------------------------------------------
  // Shared AI Audits & Analytics
  // ----------------------------------------------------
  logActionAudit(data) {
    return this.audit.logActionAudit(data);
  }

  getRecentAudits(limit = 100, action = null) {
    return this.audit.getRecentAudits(limit, action);
  }

  logAiActivity(data) {
    return this.audit.logActivity(data);
  }

  getAiActivity(limit = 100) {
    return this.audit.getActivity(limit);
  }

  logAnalyticsEvent(eventType, sessionId = null, metadata = null) {
    return this.analytics.logEvent(eventType, sessionId, metadata);
  }

  getAnalyticsEventStats(period = '30d') {
    return this.analytics.getEventStats(period);
  }
}

module.exports = SqliteAiRepo;
