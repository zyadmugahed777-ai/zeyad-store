-- AI Employee / AI Operations Assistant schema
-- Safe to run repeatedly.

CREATE TABLE IF NOT EXISTS ai_provider_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  provider TEXT NOT NULL DEFAULT 'bedrock',
  model TEXT NOT NULL DEFAULT 'anthropic.claude-3-5-sonnet-20240620-v1:0',
  api_base_url TEXT,
  encrypted_api_token TEXT,
  token_hint TEXT,
  region TEXT DEFAULT 'us-east-1',
  temperature REAL DEFAULT 0.2,
  max_tokens INTEGER DEFAULT 4096,
  request_timeout INTEGER DEFAULT 30,
  enable_streaming INTEGER DEFAULT 1,
  enable_tool_calling INTEGER DEFAULT 1,
  updated_by INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ai_system_instructions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  body TEXT NOT NULL,
  version INTEGER NOT NULL,
  is_active INTEGER DEFAULT 1,
  updated_by INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ai_conversations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  created_by INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS ai_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'tool', 'system')),
  content TEXT NOT NULL,
  metadata TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ai_memory (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  memory_type TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  is_active INTEGER DEFAULT 1,
  updated_by INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ai_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  priority TEXT NOT NULL DEFAULT 'medium',
  title TEXT NOT NULL,
  description TEXT,
  source_tool TEXT,
  related_type TEXT,
  related_id TEXT,
  status TEXT DEFAULT 'open',
  metadata TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ai_activity_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  actor TEXT NOT NULL DEFAULT 'AI Employee',
  action TEXT NOT NULL,
  tool_name TEXT,
  affected_type TEXT,
  affected_id TEXT,
  old_value TEXT,
  new_value TEXT,
  result TEXT,
  confirmation_status TEXT DEFAULT 'not_required',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ai_permissions (
  permission_key TEXT PRIMARY KEY,
  label_ar TEXT NOT NULL,
  group_name TEXT NOT NULL,
  operation_type TEXT NOT NULL CHECK (operation_type IN ('read', 'write')),
  is_enabled INTEGER DEFAULT 1,
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ai_tool_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER REFERENCES ai_conversations(id) ON DELETE SET NULL,
  user_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  tool_name TEXT NOT NULL,
  operation_type TEXT NOT NULL,
  arguments TEXT,
  result_summary TEXT,
  status TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ai_action_confirmations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER REFERENCES ai_conversations(id) ON DELETE SET NULL,
  user_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  tool_name TEXT NOT NULL,
  payload TEXT NOT NULL,
  status TEXT DEFAULT 'pending',
  created_at TEXT DEFAULT (datetime('now')),
  confirmed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_ai_messages_conversation ON ai_messages(conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ai_conversations_user ON ai_conversations(created_by, deleted_at);
CREATE INDEX IF NOT EXISTS idx_ai_activity_created ON ai_activity_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_ai_tasks_status ON ai_tasks(status, priority);
CREATE INDEX IF NOT EXISTS idx_ai_memory_type ON ai_memory(memory_type, is_active);

INSERT OR IGNORE INTO ai_provider_settings (id) VALUES (1);
