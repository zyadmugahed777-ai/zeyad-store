const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_PATH = process.env.DB_PATH
  ? path.resolve(__dirname, '..', process.env.DB_PATH)
  : path.join(__dirname, '..', 'db', 'zeyad.db');

const SCHEMA_PATH = path.join(__dirname, '..', 'db', 'schema.sql');
const SEED_PATH = path.join(__dirname, '..', 'db', 'seed.sql');

let db;

/**
 * Get database instance (singleton)
 */
function getDb() {
  if (!db) {
    // Ensure db directory exists
    const dbDir = path.dirname(DB_PATH);
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }

    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
  }
  return db;
}

/**
 * Initialize database with schema and seed data
 */
function initDatabase() {
  const database = getDb();

  // Check if tables already exist
  const tableCheck = database.prepare(
    "SELECT COUNT(*) as count FROM sqlite_master WHERE type='table' AND name='products'"
  ).get();

  if (tableCheck.count === 0) {
    console.log('Initializing database...');

    // Run schema
    if (fs.existsSync(SCHEMA_PATH)) {
      const schema = fs.readFileSync(SCHEMA_PATH, 'utf8');
      database.exec(schema);
      console.log('  Schema applied.');
    }

    // Run seed
    if (fs.existsSync(SEED_PATH)) {
      const seed = fs.readFileSync(SEED_PATH, 'utf8');
      database.exec(seed);
      console.log('  Seed data inserted.');
    }

    console.log('Database initialized successfully.');
  } else {
    console.log('Database already initialized.');
  }

  applyAdminSchemaUpgrades(database);

  return database;
}

function hasColumn(database, table, column) {
  return database.prepare(`PRAGMA table_info(${table})`).all().some((item) => item.name === column);
}

function addColumn(database, table, definition) {
  const column = definition.split(/\s+/)[0];
  if (!hasColumn(database, table, column)) {
    database.exec(`ALTER TABLE ${table} ADD COLUMN ${definition}`);
  }
}

function seedSettings(database) {
  const settings = [
    ['site_name', 'Zeyad For Business', 'string', 'general'],
    ['site_logo', '', 'string', 'branding'],
    ['site_favicon', '', 'string', 'branding'],
    ['contact_phone', '', 'string', 'contact'],
    ['contact_whatsapp', '', 'string', 'contact'],
    ['contact_email', '', 'string', 'contact'],
    ['contact_address', '', 'string', 'contact'],
    ['google_maps_url', '', 'string', 'contact'],
    ['social_facebook', '', 'string', 'social'],
    ['social_instagram', '', 'string', 'social'],
    ['social_tiktok', '', 'string', 'social'],
    ['payment_methods', 'Cash,Bank Transfer,Electronic Wallets,Pickup', 'text', 'payment'],
    ['shipping_methods', "Sana'a Delivery,Governorates Shipping,Pickup", 'text', 'shipping'],
    ['default_currency', 'YER', 'string', 'commerce'],
    ['exchange_rate', '140', 'number', 'commerce'],
    ['exchange_rate_sar_yer', '140', 'number', 'commerce'],
    ['enabled_languages', 'ar,en', 'string', 'localization'],
    ['seo_title', '', 'string', 'seo'],
    ['seo_description', '', 'text', 'seo'],
    ['analytics_head', '', 'text', 'analytics'],
    ['ai_provider', '', 'string', 'ai'],
    ['ai_api_key', '', 'password', 'ai']
  ];

  const insert = database.prepare(`
    INSERT OR IGNORE INTO settings (key, value, type, group_name)
    VALUES (?, ?, ?, ?)
  `);
  settings.forEach((setting) => insert.run(...setting));

  database.prepare(`
    UPDATE settings SET value = '140' WHERE key IN ('exchange_rate', 'exchange_rate_sar_yer')
  `).run();
}

function applyAdminSchemaUpgrades(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      description TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS role_permissions (
      role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
      permission TEXT NOT NULL,
      PRIMARY KEY (role_id, permission)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      entity TEXT NOT NULL,
      entity_id TEXT,
      old_values TEXT,
      new_values TEXT,
      ip_address TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_id);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at);

    INSERT OR IGNORE INTO roles (id, name, description) VALUES
      (1, 'Super Admin', 'Full system access'),
      (2, 'Admin', 'Manage operations and content'),
      (3, 'Editor', 'Manage content and media'),
      (4, 'Sales', 'Manage orders, customers and offers'),
      (5, 'Support', 'Manage notifications and customer support');
  `);

  addColumn(database, 'admin_users', 'role_id INTEGER REFERENCES roles(id) DEFAULT 2');
  addColumn(database, 'admin_users', 'permissions TEXT');

  addColumn(database, 'offers', 'image TEXT');
  addColumn(database, 'offers', 'button_text TEXT');
  addColumn(database, 'offers', 'link TEXT');
  addColumn(database, 'offers', 'coupon_code TEXT');
  addColumn(database, 'offers', 'discount_amount REAL DEFAULT 0');
  addColumn(database, 'offers', 'department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL');
  addColumn(database, 'offers', 'category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL');
  addColumn(database, 'offers', 'product_id_ref INTEGER REFERENCES products(id) ON DELETE SET NULL');
  addColumn(database, 'offers', 'placement TEXT DEFAULT \'home\'');
  addColumn(database, 'offers', 'status TEXT DEFAULT \'draft\'');
  addColumn(database, 'offers', 'sort_order INTEGER DEFAULT 0');

  addColumn(database, 'banners', 'button_text TEXT');
  addColumn(database, 'banners', 'body TEXT');
  addColumn(database, 'banners', 'status TEXT DEFAULT \'draft\'');
  addColumn(database, 'banners', 'desktop_image TEXT');
  addColumn(database, 'banners', 'mobile_image TEXT');

  addColumn(database, 'media', 'folder TEXT DEFAULT \'general\'');
  addColumn(database, 'media', 'title TEXT');
  addColumn(database, 'media', 'description TEXT');
  addColumn(database, 'media', 'updated_at TEXT DEFAULT (datetime(\'now\'))');

  database.exec(`
    CREATE INDEX IF NOT EXISTS idx_offers_status ON offers(status);
    CREATE INDEX IF NOT EXISTS idx_offers_dates ON offers(start_date, end_date);
    CREATE INDEX IF NOT EXISTS idx_banners_status ON banners(status);
    CREATE INDEX IF NOT EXISTS idx_banners_dates ON banners(start_date, end_date);
    CREATE INDEX IF NOT EXISTS idx_media_folder ON media(folder);
    CREATE INDEX IF NOT EXISTS idx_media_mime ON media(mime_type);
  `);

  seedSettings(database);
  applyAiEmployeeSchema(database);

  const permissionMap = {
    1: ['*'],
    2: ['dashboard:view', 'orders:*', 'customers:*', 'branches:*', 'offers:*', 'banners:*', 'media:*', 'pages:*', 'notifications:*', 'settings:*', 'users:view', 'reports:view', 'ai:*'],
    3: ['dashboard:view', 'products:view', 'categories:view', 'offers:*', 'banners:*', 'media:*', 'pages:*', 'notifications:view'],
    4: ['dashboard:view', 'orders:*', 'customers:*', 'offers:view', 'notifications:*', 'reports:view'],
    5: ['dashboard:view', 'orders:view', 'customers:view', 'notifications:*']
  };
  const insertPermission = database.prepare('INSERT OR IGNORE INTO role_permissions (role_id, permission) VALUES (?, ?)');
  Object.entries(permissionMap).forEach(([roleId, permissions]) => {
    permissions.forEach((permission) => insertPermission.run(roleId, permission));
  });
}

function applyAiEmployeeSchema(database) {
  database.exec(`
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

    -- =============================================
    -- NAJM CUSTOMER AI TABLES
    -- =============================================
    CREATE TABLE IF NOT EXISTS ai_customer_conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT UNIQUE NOT NULL,
      guest_id TEXT,
      user_id INTEGER,
      title TEXT,
      message_count INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_customer_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER REFERENCES ai_customer_conversations(id) ON DELETE CASCADE,
      sender TEXT NOT NULL CHECK (sender IN ('user', 'assistant', 'system')),
      content TEXT NOT NULL,
      image_url TEXT,
      payload TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_customer_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id TEXT UNIQUE NOT NULL,
      conversation_id INTEGER,
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      order_id TEXT,
      category TEXT DEFAULT 'general',
      request_text TEXT NOT NULL,
      status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'resolved', 'cancelled')),
      admin_notes TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_analytics_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL,
      product_id TEXT,
      session_id TEXT,
      metadata TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_order_drafts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      draft_token TEXT UNIQUE NOT NULL,
      idempotency_key TEXT UNIQUE NOT NULL,
      session_id TEXT NOT NULL,
      customer_payload TEXT NOT NULL,
      items_payload TEXT NOT NULL,
      subtotal REAL NOT NULL,
      shipping_fee REAL DEFAULT 0,
      total REAL NOT NULL,
      is_confirmed INTEGER DEFAULT 0,
      expires_at TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_action_audits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT,
      user_id INTEGER,
      action TEXT NOT NULL,
      target_type TEXT,
      target_id TEXT,
      payload TEXT,
      result TEXT NOT NULL DEFAULT 'success',
      provider TEXT,
      model TEXT,
      ip_address TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_ai_messages_conversation ON ai_messages(conversation_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_ai_conversations_user ON ai_conversations(created_by, deleted_at);
    CREATE INDEX IF NOT EXISTS idx_ai_activity_created ON ai_activity_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_ai_tasks_status ON ai_tasks(status, priority);
    CREATE INDEX IF NOT EXISTS idx_ai_memory_type ON ai_memory(memory_type, is_active);

    CREATE INDEX IF NOT EXISTS idx_ai_cust_conv_session ON ai_customer_conversations(session_id);
    CREATE INDEX IF NOT EXISTS idx_ai_cust_msg_conv ON ai_customer_messages(conversation_id);
    CREATE INDEX IF NOT EXISTS idx_ai_cust_req_status ON ai_customer_requests(status, created_at);
    CREATE INDEX IF NOT EXISTS idx_ai_analytics_type ON ai_analytics_events(event_type, created_at);
    CREATE INDEX IF NOT EXISTS idx_ai_drafts_token ON ai_order_drafts(draft_token, is_confirmed);
    CREATE INDEX IF NOT EXISTS idx_ai_action_audits_action ON ai_action_audits(action, created_at);

    CREATE TABLE IF NOT EXISTS ai_najm_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      provider TEXT NOT NULL DEFAULT 'openrouter',
      model TEXT NOT NULL DEFAULT 'anthropic/claude-3.5-sonnet',
      api_base_url TEXT DEFAULT '',
      encrypted_api_token TEXT,
      token_hint TEXT,
      temperature REAL DEFAULT 0.3,
      max_tokens INTEGER DEFAULT 2048,
      request_timeout INTEGER DEFAULT 30,
      enable_vision INTEGER DEFAULT 1,
      enable_tools INTEGER DEFAULT 1,
      is_active INTEGER DEFAULT 1,
      updated_by INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_najm_instructions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agent_identity TEXT,
      core_instructions TEXT,
      tone_and_style TEXT,
      sales_policy TEXT,
      pricing_policy TEXT,
      orders_and_reservation_policy TEXT,
      human_handoff_policy TEXT,
      tool_rules TEXT,
      vision_rules TEXT,
      full_prompt TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER DEFAULT 1,
      updated_by INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  addColumn(database, 'ai_provider_settings', 'enable_vision INTEGER DEFAULT 1');
  addColumn(database, 'ai_provider_settings', 'system_prompt_override TEXT');

  addColumn(database, 'ai_customer_requests', 'requested_products TEXT');
  addColumn(database, 'ai_customer_requests', 'quantity INTEGER DEFAULT 1');
  addColumn(database, 'ai_customer_requests', 'budget REAL');
  addColumn(database, 'ai_customer_requests', 'najm_notes TEXT');
  addColumn(database, 'ai_customer_requests', 'priority TEXT DEFAULT "normal"');
  addColumn(database, 'ai_customer_conversations', 'state TEXT');

  database.prepare(`
    INSERT OR IGNORE INTO ai_provider_settings (id)
    VALUES (1)
  `).run();

  database.prepare(`
    INSERT OR IGNORE INTO ai_najm_settings (id)
    VALUES (1)
  `).run();

  const defaultInstructions = `You are the AI operations employee of Zeyad Store.
You help the administrator operate the store.
Always use real store data from approved tools.
Never invent sales, orders, prices, customers, inventory or statistics.
When information is unavailable, explicitly say so.
Never execute destructive actions without explicit administrator confirmation.
Never expose API keys, credentials, private customer information, stack traces, arbitrary SQL, shell commands, or server files.
Prioritize revenue, customer experience, inventory accuracy, website health, SEO, and operational reliability.
Respond in Arabic, right-to-left friendly style, with concise operational recommendations.`;

  database.prepare(`
    INSERT INTO ai_system_instructions (body, version, is_active)
    SELECT ?, 1, 1
    WHERE NOT EXISTS (SELECT 1 FROM ai_system_instructions WHERE is_active = 1)
  `).run(defaultInstructions);

  const permissions = [
    ['view_products', 'عرض المنتجات', 'products', 'read', 1],
    ['edit_products', 'تعديل المنتجات', 'products', 'write', 0],
    ['create_products', 'إنشاء منتجات', 'products', 'write', 0],
    ['delete_products', 'حذف المنتجات', 'products', 'write', 0],
    ['view_orders', 'عرض الطلبات', 'orders', 'read', 1],
    ['edit_orders', 'تعديل الطلبات', 'orders', 'write', 0],
    ['view_customers', 'عرض العملاء', 'customers', 'read', 1],
    ['edit_customers', 'تعديل العملاء', 'customers', 'write', 0],
    ['view_analytics', 'عرض التحليلات', 'analytics', 'read', 1],
    ['modify_store_settings', 'تعديل إعدادات المتجر', 'settings', 'write', 0],
    ['execute_ai_actions', 'تنفيذ إجراءات الذكاء الاصطناعي', 'actions', 'write', 0],
    ['view_system_health', 'عرض صحة النظام', 'system', 'read', 1],
    ['manage_ai_settings', 'إدارة إعدادات الذكاء الاصطناعي', 'ai', 'write', 1],
    ['manage_ai_memory', 'إدارة ذاكرة الذكاء الاصطناعي', 'ai', 'write', 1]
  ];

  const insertPermission = database.prepare(`
    INSERT OR IGNORE INTO ai_permissions (permission_key, label_ar, group_name, operation_type, is_enabled)
    VALUES (?, ?, ?, ?, ?)
  `);
  permissions.forEach((permission) => insertPermission.run(...permission));

  const insertRolePermission = database.prepare('INSERT OR IGNORE INTO role_permissions (role_id, permission) VALUES (?, ?)');
  insertRolePermission.run(1, 'ai:*');
  insertRolePermission.run(2, 'ai:*');

  // Customer Reports & Coupons System
  database.exec(`
    CREATE TABLE IF NOT EXISTS coupons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      discount_type TEXT DEFAULT 'percentage',
      discount_value REAL DEFAULT 0,
      min_order REAL DEFAULT 0,
      max_uses INTEGER DEFAULT 1,
      used_count INTEGER DEFAULT 0,
      start_date TEXT DEFAULT (datetime('now')),
      end_date TEXT,
      is_active INTEGER DEFAULT 1,
      customer_phone TEXT,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_coupons_code ON coupons(code);
    CREATE INDEX IF NOT EXISTS idx_coupons_active ON coupons(is_active);

    CREATE TABLE IF NOT EXISTS customer_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_number TEXT UNIQUE NOT NULL,
      tracking_token TEXT NOT NULL,
      customer_name TEXT,
      customer_phone TEXT NOT NULL,
      customer_email TEXT,
      issue_type TEXT NOT NULL,
      issue_type_ar TEXT NOT NULL,
      page_url TEXT,
      description TEXT NOT NULL,
      expected_behavior TEXT,
      actual_behavior TEXT,
      image_path TEXT,
      context_data TEXT,
      status TEXT DEFAULT 'new',
      priority TEXT DEFAULT 'medium',
      admin_notes TEXT,
      reward_type TEXT,
      reward_value REAL,
      reward_code TEXT,
      reward_status TEXT DEFAULT 'none',
      reward_notes TEXT,
      approved_by TEXT,
      approved_at DATETIME,
      rejected_at DATETIME,
      resolved_at DATETIME,
      rewarded_at DATETIME,
      last_customer_view_at DATETIME,
      last_admin_action_at DATETIME,
      ip_address TEXT,
      user_agent TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_reports_number ON customer_reports(report_number);
    CREATE INDEX IF NOT EXISTS idx_reports_token ON customer_reports(tracking_token);
    CREATE INDEX IF NOT EXISTS idx_reports_phone ON customer_reports(customer_phone);
    CREATE INDEX IF NOT EXISTS idx_reports_status ON customer_reports(status, created_at);
  `);

  addColumn(database, 'coupons', 'customer_phone TEXT');
  addColumn(database, 'coupons', 'notes TEXT');
  addColumn(database, 'products', 'colors TEXT');
  addColumn(database, 'order_items', 'selected_color TEXT');
  addColumn(database, 'order_items', 'image_url TEXT');
  addColumn(database, 'cart_items', 'selected_color TEXT');
  addColumn(database, 'cart_items', 'image_url TEXT');

  // Normalize product image paths to ensure valid web URLs (always starting with /)
  try {
    const unnormalized = database.prepare("SELECT id, image_path FROM product_images WHERE image_path NOT LIKE '/%' AND image_path NOT LIKE 'http%' AND image_path NOT LIKE 'data:%'").all();
    if (unnormalized.length > 0) {
      const fixStmt = database.prepare("UPDATE product_images SET image_path = ? WHERE id = ?");
      database.transaction(() => {
        unnormalized.forEach(row => {
          let p = (row.image_path || '').trim().replace(/\\/g, '/');
          if (!p) p = '/assets/placeholder.svg';
          else if (!p.startsWith('/')) p = '/' + p;
          fixStmt.run(p, row.id);
        });
      })();
    }
  } catch (err) {
    console.error('Error auto-normalizing product_images paths:', err.message);
  }
  // Apply Phase 1 Core Commerce upgrades (Sessions, Currency columns, Indexing)
  applyPhase1SchemaUpgrades(database);
  // Apply Phase 2B Visual CMS upgrades (Canonical Draft, Published, Revisions, Page Registry)
  applyPhase2bSchemaUpgrades(database);
  // Apply Phase 3 Customer Operations upgrades (Unified Requests, Notifications Linking)
  applyPhase3SchemaUpgrades(database);
  // Apply Phase 4 Coupons, Rewards & Free Shipping upgrades
  applyPhase4SchemaUpgrades(database);
  // Apply Phase 4.5 Delivery Policy & Pricing Foundation upgrades
  applyPhase4_5SchemaUpgrades(database);
  // Apply Phase 5 Address, Map, Delivery Zone & Installation upgrades
  applyPhase5SchemaUpgrades(database);
}

function applyPhase2bSchemaUpgrades(database) {
  // 1. Pages Registry Table
  database.exec(`
    CREATE TABLE IF NOT EXISTS cms_pages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      route TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      title_en TEXT,
      page_type TEXT DEFAULT 'static',
      editable INTEGER DEFAULT 1,
      is_active INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  addColumn(database, 'cms_pages', 'route TEXT');
  addColumn(database, 'cms_pages', 'editable INTEGER DEFAULT 1');
  addColumn(database, 'cms_pages', 'title_en TEXT');
  addColumn(database, 'cms_pages', 'page_type TEXT DEFAULT \'static\'');

  // 2. Draft Elements Table (cms_elements)
  database.exec(`
    CREATE TABLE IF NOT EXISTS cms_elements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      page_id INTEGER NOT NULL REFERENCES cms_pages(id) ON DELETE CASCADE,
      element_key TEXT NOT NULL,
      element_type TEXT NOT NULL DEFAULT 'text',
      content TEXT,
      styles_json TEXT,
      metadata TEXT,
      is_visible INTEGER DEFAULT 1,
      updated_at TEXT DEFAULT (datetime('now')),
      UNIQUE(page_id, element_key)
    );
    CREATE INDEX IF NOT EXISTS idx_cms_elements_page ON cms_elements(page_id);
    CREATE INDEX IF NOT EXISTS idx_cms_elements_key ON cms_elements(element_key);
  `);

  addColumn(database, 'cms_elements', 'styles_json TEXT');
  addColumn(database, 'cms_elements', 'metadata TEXT');
  addColumn(database, 'cms_elements', 'is_visible INTEGER DEFAULT 1');

  // 3. Published Elements Table (cms_published) - Single Canonical Source for Public Website
  database.exec(`
    CREATE TABLE IF NOT EXISTS cms_published (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      page_id INTEGER NOT NULL REFERENCES cms_pages(id) ON DELETE CASCADE,
      element_key TEXT NOT NULL,
      element_type TEXT NOT NULL DEFAULT 'text',
      content TEXT,
      styles_json TEXT,
      metadata TEXT,
      is_visible INTEGER DEFAULT 1,
      published_at TEXT DEFAULT (datetime('now')),
      published_by INTEGER,
      UNIQUE(page_id, element_key)
    );
    CREATE INDEX IF NOT EXISTS idx_cms_published_page ON cms_published(page_id);
    CREATE INDEX IF NOT EXISTS idx_cms_published_key ON cms_published(element_key);
  `);

  // 4. Revisions / History / Undo / Rollback Table
  database.exec(`
    CREATE TABLE IF NOT EXISTS cms_revisions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      page_id INTEGER NOT NULL REFERENCES cms_pages(id) ON DELETE CASCADE,
      element_key TEXT,
      revision_type TEXT NOT NULL DEFAULT 'draft_save',
      snapshot TEXT NOT NULL,
      user_id INTEGER,
      description TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_cms_revisions_page ON cms_revisions(page_id, created_at);
  `);

  addColumn(database, 'cms_revisions', 'element_key TEXT');
  addColumn(database, 'cms_revisions', "revision_type TEXT DEFAULT 'draft_save'");

  // 5. Seed / Update Page Registry
  const defaultPages = [
    { slug: 'index', route: '/', title_ar: 'الصفحة الرئيسية', title_en: 'Home Page', page_type: 'main', editable: 1, sort_order: 1 },
    { slug: 'appliances', route: '/appliances.html', title_ar: 'معرض الأجهزة المنزلية', title_en: 'Appliances Showroom', page_type: 'department', editable: 1, sort_order: 2 },
    { slug: 'appliances-catalog', route: '/appliances-catalog.html', title_ar: 'كتالوج الأجهزة', title_en: 'Appliances Catalog', page_type: 'catalog', editable: 1, sort_order: 3 },
    { slug: 'bedrooms', route: '/bedrooms.html', title_ar: 'معرض غرف النوم', title_en: 'Bedrooms Showroom', page_type: 'department', editable: 1, sort_order: 4 },
    { slug: 'bedrooms-catalog', route: '/bedrooms-catalog.html', title_ar: 'كتالوج غرف النوم', title_en: 'Bedrooms Catalog', page_type: 'catalog', editable: 1, sort_order: 5 },
    { slug: 'majalis', route: '/majalis.html', title_ar: 'معرض المجالس', title_en: 'Living Rooms Showroom', page_type: 'department', editable: 1, sort_order: 6 },
    { slug: 'majalis-catalog', route: '/majalis-catalog.html', title_ar: 'كتالوج المجالس', title_en: 'Living Rooms Catalog', page_type: 'catalog', editable: 1, sort_order: 7 },
    { slug: 'kitchens', route: '/kitchens.html', title_ar: 'معرض المطابخ', title_en: 'Kitchens Showroom', page_type: 'department', editable: 1, sort_order: 8 },
    { slug: 'kitchens-catalog', route: '/kitchens-catalog.html', title_ar: 'كتالوج المطابخ', title_en: 'Kitchens Catalog', page_type: 'catalog', editable: 1, sort_order: 9 },
    { slug: 'furniture', route: '/furniture.html', title_ar: 'معرض الأثاث', title_en: 'Furniture Showroom', page_type: 'department', editable: 1, sort_order: 10 },
    { slug: 'furniture-catalog', route: '/furniture-catalog.html', title_ar: 'كتالوج الأثاث', title_en: 'Furniture Catalog', page_type: 'catalog', editable: 1, sort_order: 11 },
    { slug: 'solar', route: '/solar.html', title_ar: 'معرض الطاقة الشمسية', title_en: 'Solar Energy Showroom', page_type: 'department', editable: 1, sort_order: 12 },
    { slug: 'solar-catalog', route: '/solar-catalog.html', title_ar: 'كتالوج الطاقة الشمسية', title_en: 'Solar Catalog', page_type: 'catalog', editable: 1, sort_order: 13 },
    { slug: 'offers', route: '/offers.html', title_ar: 'العروض والتخفيضات', title_en: 'Special Offers', page_type: 'static', editable: 1, sort_order: 14 },
    { slug: 'about', route: '/about.html', title_ar: 'من نحن', title_en: 'About Us', page_type: 'static', editable: 1, sort_order: 15 },
    { slug: 'contact', route: '/contact.html', title_ar: 'تواصل معنا', title_en: 'Contact Us', page_type: 'static', editable: 1, sort_order: 16 },
    { slug: 'faq', route: '/faq.html', title_ar: 'الأسئلة الشائعة', title_en: 'FAQ', page_type: 'static', editable: 1, sort_order: 17 },
    { slug: 'warranty', route: '/warranty.html', title_ar: 'سياسة الضمان', title_en: 'Warranty Policy', page_type: 'static', editable: 1, sort_order: 18 },
    { slug: 'delivery', route: '/delivery.html', title_ar: 'التوصيل والتركيب', title_en: 'Delivery & Installation', page_type: 'static', editable: 1, sort_order: 19 },
    { slug: 'terms', route: '/terms.html', title_ar: 'الشروط والأحكام', title_en: 'Terms & Conditions', page_type: 'static', editable: 1, sort_order: 20 },
    { slug: 'privacy', route: '/privacy.html', title_ar: 'سياسة الخصوصية', title_en: 'Privacy Policy', page_type: 'static', editable: 1, sort_order: 21 },
    { slug: 'returns', route: '/returns.html', title_ar: 'سياسة الإرجاع', title_en: 'Returns Policy', page_type: 'static', editable: 1, sort_order: 22 },
    { slug: 'branches', route: '/branches.html', title_ar: 'فروعنا ومعارضنا', title_en: 'Showroom Branches', page_type: 'static', editable: 1, sort_order: 23 },
    { slug: 'support', route: '/support.html', title_ar: 'مركز الدعم', title_en: 'Support Hub', page_type: 'static', editable: 1, sort_order: 24 },
    { slug: 'collections', route: '/collections.html', title_ar: 'المجموعات الحصرية', title_en: 'Collections', page_type: 'static', editable: 1, sort_order: 25 },
    { slug: 'best-sellers', route: '/best-sellers.html', title_ar: 'الأكثر مبيعاً', title_en: 'Best Sellers', page_type: 'static', editable: 1, sort_order: 26 },
    { slug: 'new-arrivals', route: '/new-arrivals.html', title_ar: 'وصل حديثاً', title_en: 'New Arrivals', page_type: 'static', editable: 1, sort_order: 27 },

    // Protected / Sensitive pages marked editable = 0
    { slug: 'cart', route: '/cart.html', title_ar: 'سلة التسوق', title_en: 'Cart', page_type: 'protected', editable: 0, sort_order: 100 },
    { slug: 'checkout', route: '/checkout.html', title_ar: 'إتمام الطلب', title_en: 'Checkout', page_type: 'protected', editable: 0, sort_order: 101 },
    { slug: 'account', route: '/account.html', title_ar: 'حساب العميل', title_en: 'Account Hub', page_type: 'protected', editable: 0, sort_order: 102 },
    { slug: 'account-profile', route: '/account-profile.html', title_ar: 'الملف الشخصي', title_en: 'Account Profile', page_type: 'protected', editable: 0, sort_order: 103 },
    { slug: 'account-reservations', route: '/account-reservations.html', title_ar: 'حجوزاتي', title_en: 'My Reservations', page_type: 'protected', editable: 0, sort_order: 104 },
    { slug: 'account-support', route: '/account-support.html', title_ar: 'تذاكر الدعم', title_en: 'Support Tickets', page_type: 'protected', editable: 0, sort_order: 105 },
    { slug: 'login', route: '/login.html', title_ar: 'تسجيل الدخول', title_en: 'Login', page_type: 'protected', editable: 0, sort_order: 106 },
    { slug: 'search', route: '/search.html', title_ar: 'البحث الذكي', title_en: 'Search', page_type: 'protected', editable: 0, sort_order: 107 },
    { slug: 'track-order', route: '/track-order.html', title_ar: 'تتبع الطلب', title_en: 'Track Order', page_type: 'protected', editable: 0, sort_order: 108 }
  ];

  const upsertPage = database.prepare(`
    INSERT INTO cms_pages (slug, route, title_ar, title_en, page_type, editable, sort_order)
    VALUES (@slug, @route, @title_ar, @title_en, @page_type, @editable, @sort_order)
    ON CONFLICT(slug) DO UPDATE SET
      route = excluded.route,
      title_ar = excluded.title_ar,
      title_en = excluded.title_en,
      page_type = excluded.page_type,
      editable = excluded.editable,
      sort_order = excluded.sort_order
  `);

  defaultPages.forEach(p => upsertPage.run(p));

  // 6. Safe Migration from legacy theme_content into cms_published & cms_elements
  try {
    const hasThemeContent = database.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='theme_content'").get();
    if (hasThemeContent) {
      const themeRows = database.prepare('SELECT key, type, value, updated_at FROM theme_content').all();
      const insertPub = database.prepare(`
        INSERT OR IGNORE INTO cms_published (page_id, element_key, element_type, content, published_at)
        VALUES (1, ?, ?, ?, COALESCE(?, datetime('now')))
      `);
      const insertDraft = database.prepare(`
        INSERT OR IGNORE INTO cms_elements (page_id, element_key, element_type, content, updated_at)
        VALUES (1, ?, ?, ?, COALESCE(?, datetime('now')))
      `);
      database.transaction(() => {
        themeRows.forEach(r => {
          insertPub.run(r.key, r.type || 'text', r.value, r.updated_at);
          insertDraft.run(r.key, r.type || 'text', r.value, r.updated_at);
        });
      })();
    }
  } catch (err) {
    console.error('Error migrating theme_content:', err.message);
  }
}

function applyPhase1SchemaUpgrades(database) {
  // 1. Persistent Sessions Table for express-session
  database.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      sid TEXT PRIMARY KEY,
      sess TEXT NOT NULL,
      expired TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_expired ON sessions(expired);
  `);

  // 2. Orders Table Currency and Base Normalized Columns
  addColumn(database, 'orders', 'exchange_rate REAL DEFAULT 1.0');
  addColumn(database, 'orders', 'subtotal_sar REAL DEFAULT 0');
  addColumn(database, 'orders', 'total_sar REAL DEFAULT 0');
  addColumn(database, 'orders', 'discount_sar REAL DEFAULT 0');
  addColumn(database, 'orders', 'shipping_fee_sar REAL DEFAULT 0');

  // 3. Performance and Integrity Indexes
  database.exec(`
    CREATE INDEX IF NOT EXISTS idx_cart_items_cart_product ON cart_items(cart_id, product_id);
    CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
    CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at);
    CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
  `);
}

function applyPhase3SchemaUpgrades(database) {
  // 1. Unified Customer Requests Table (Canonical Model)
  database.exec(`
    CREATE TABLE IF NOT EXISTS customer_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id TEXT UNIQUE NOT NULL,
      request_type TEXT NOT NULL,
      customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
      guest_id TEXT,
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT,
      city TEXT,
      status TEXT DEFAULT 'new',
      priority TEXT DEFAULT 'normal',
      source TEXT DEFAULT 'web',
      page_url TEXT,
      entity_type TEXT,
      entity_id TEXT,
      subject TEXT,
      message TEXT,
      attachments TEXT,
      context_data TEXT,
      admin_notes TEXT,
      assigned_to TEXT,
      contacted_at DATETIME,
      resolved_at DATETIME,
      created_at DATETIME DEFAULT (datetime('now')),
      updated_at DATETIME DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_cust_req_id ON customer_requests(request_id);
    CREATE INDEX IF NOT EXISTS idx_cust_req_phone ON customer_requests(phone);
    CREATE INDEX IF NOT EXISTS idx_cust_req_status ON customer_requests(status);
    CREATE INDEX IF NOT EXISTS idx_cust_req_type ON customer_requests(request_type);
    CREATE INDEX IF NOT EXISTS idx_cust_req_created ON customer_requests(created_at);
  `);

  // 2. Notifications Table Entity Columns
  addColumn(database, 'notifications', 'entity_type TEXT');
  addColumn(database, 'notifications', 'entity_id TEXT');
  addColumn(database, 'notifications', 'action_url TEXT');
  database.exec(`
    CREATE INDEX IF NOT EXISTS idx_notif_entity ON notifications(entity_type, entity_id);
  `);
}

function applyPhase4SchemaUpgrades(database) {
  // 1. Upgrade Coupons Table Columns
  addColumn(database, 'coupons', "source_type TEXT DEFAULT 'admin'");
  addColumn(database, 'coupons', 'source_id TEXT');
  addColumn(database, 'coupons', "scope TEXT DEFAULT 'public'");
  addColumn(database, 'coupons', 'customer_id INTEGER');
  addColumn(database, 'coupons', 'created_by TEXT');

  database.exec(`
    CREATE INDEX IF NOT EXISTS idx_coupons_code ON coupons(code);
    CREATE INDEX IF NOT EXISTS idx_coupons_active ON coupons(is_active);
    CREATE INDEX IF NOT EXISTS idx_coupons_source ON coupons(source_type, source_id);
    CREATE INDEX IF NOT EXISTS idx_coupons_phone ON coupons(customer_phone);
  `);

  // 2. Upgrade Carts Table for Persistent Coupon State
  addColumn(database, 'carts', 'coupon_code TEXT');

  // 3. Upgrade Orders Table for Snapshot Retention
  addColumn(database, 'orders', 'coupon_code TEXT');
  addColumn(database, 'orders', 'coupon_id INTEGER');
  addColumn(database, 'orders', 'free_shipping INTEGER DEFAULT 0');
}

function applyPhase4_5SchemaUpgrades(database) {
  // 1. Delivery Policies Table
  database.exec(`
    CREATE TABLE IF NOT EXISTS delivery_policies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name_ar TEXT NOT NULL,
      name_en TEXT,
      description TEXT,
      category_scope TEXT DEFAULT 'all',
      zone_scope TEXT DEFAULT 'all',
      service_type TEXT DEFAULT 'delivery',
      pricing_type TEXT NOT NULL DEFAULT 'range',
      min_price_yer REAL DEFAULT 0,
      max_price_yer REAL DEFAULT 0,
      min_price_sar REAL DEFAULT 0,
      max_price_sar REAL DEFAULT 0,
      fixed_price_yer REAL DEFAULT 0,
      fixed_price_sar REAL DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 0,
      notes TEXT,
      created_at DATETIME DEFAULT (datetime('now')),
      updated_at DATETIME DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_deliv_pol_code ON delivery_policies(code);
    CREATE INDEX IF NOT EXISTS idx_deliv_pol_active ON delivery_policies(is_active);
    CREATE INDEX IF NOT EXISTS idx_deliv_pol_zone ON delivery_policies(zone_scope);
  `);

  // 2. Delivery Provinces Table
  database.exec(`
    CREATE TABLE IF NOT EXISTS delivery_provinces (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name_ar TEXT UNIQUE NOT NULL,
      name_en TEXT,
      zone_type TEXT NOT NULL DEFAULT 'provinces',
      is_active INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 0,
      estimated_days TEXT DEFAULT '2-4 أيام',
      notes TEXT,
      created_at DATETIME DEFAULT (datetime('now')),
      updated_at DATETIME DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_deliv_prov_active ON delivery_provinces(is_active);
    CREATE INDEX IF NOT EXISTS idx_deliv_prov_zone ON delivery_provinces(zone_type);
  `);

  // 3. Upgrade Products Table with Delivery & Installation Policy Columns
  addColumn(database, 'products', "delivery_policy_type TEXT DEFAULT 'default'");
  addColumn(database, 'products', 'delivery_fixed_fee_sar REAL DEFAULT 0');
  addColumn(database, 'products', 'requires_installation INTEGER DEFAULT 0');
  addColumn(database, 'products', 'installation_fee_sar REAL DEFAULT 0');

  // 4. Upgrade Orders Table with Rich Delivery & Installation Snapshots
  addColumn(database, 'orders', 'delivery_pricing_type TEXT');
  addColumn(database, 'orders', 'delivery_estimate_text TEXT');
  addColumn(database, 'orders', 'delivery_zone TEXT');
  addColumn(database, 'orders', 'installation_fee_sar REAL DEFAULT 0');
  addColumn(database, 'orders', 'installation_fee REAL DEFAULT 0');
  addColumn(database, 'orders', "installation_status TEXT DEFAULT 'none'");

  // 5. Seed Initial Standard Policies if empty
  const countPolicies = database.prepare('SELECT COUNT(*) as count FROM delivery_policies').get()?.count || 0;
  if (countPolicies === 0) {
    const insertPolicy = database.prepare(`
      INSERT INTO delivery_policies (
        code, name_ar, name_en, description, category_scope, zone_scope, service_type,
        pricing_type, min_price_yer, max_price_yer, min_price_sar, max_price_sar,
        fixed_price_yer, fixed_price_sar, is_active, sort_order, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const standardPolicies = [
      ['household_sana_a', 'الأدوات والعروض المنزلية (داخل صنعاء)', 'Household Items (Sana\'a)', 'توصيل الأدوات والأجهزة المنزلية والعروض داخل أمانة العاصمة', 'household', 'sana_a', 'delivery', 'range', 1000, 2000, 7.14, 14.29, 0, 0, 1, 1, 'توصيل تقديري داخل صنعاء'],
      ['household_provinces', 'الأدوات والعروض المنزلية (المحافظات)', 'Household Items (Provinces)', 'شحن وتوصيل الأدوات والعروض المنزلية إلى جميع المحافظات اليمنية', 'household', 'provinces', 'delivery', 'range', 3000, 6000, 21.43, 42.86, 0, 0, 1, 2, 'شحن تقديري للمحافظات عبر المكاتب المعتمدة'],
      ['bedroom_sana_a', 'غرف النوم والأثاث والتركيب (داخل صنعاء)', 'Bedrooms & Furniture (Sana\'a)', 'توصيل وتركيب غرف النوم والأثاث المنزلي مع فنيين متخصصين داخل صنعاء', 'bedroom_furniture', 'sana_a', 'delivery_and_installation', 'range', 10000, 12000, 71.43, 85.71, 0, 0, 1, 3, 'شامل التوصيل والتركيب المنزلي داخل صنعاء'],
      ['bedroom_provinces', 'غرف النوم والأثاث والتركيب (المحافظات)', 'Bedrooms & Furniture (Provinces)', 'شحن وتوصيل وتركيب غرف النوم والأثاث إلى المحافظات', 'bedroom_furniture', 'provinces', 'delivery_and_installation', 'range', 20000, 30000, 142.86, 214.29, 0, 0, 1, 4, 'شامل الشحن والتوصيل والتركيب حسب المحافظة'],
      ['general_sana_a', 'التوصيل العام للمنتجات (داخل صنعاء)', 'General Delivery (Sana\'a)', 'سياسة التوصيل القياسية لجميع المنتجات العامة داخل صنعاء', 'all', 'sana_a', 'delivery', 'range', 1000, 2000, 7.14, 14.29, 0, 0, 1, 5, 'توصيل قياسي خلال 24-48 ساعة'],
      ['general_provinces', 'التوصيل العام للمنتجات (المحافظات)', 'General Delivery (Provinces)', 'سياسة الشحن والتوصيل لجميع المنتجات العامة للمحافظات', 'all', 'provinces', 'delivery', 'range', 3000, 6000, 21.43, 42.86, 0, 0, 1, 6, 'شحن آمن إلى المحافظات'],
      ['showroom_pickup', 'الاستلام المباشر من المعرض', 'Showroom Pickup', 'استلام العميل لطلبه مباشرة من المعرض الرئيسي مجاناً', 'all', 'all', 'showroom_pickup', 'free', 0, 0, 0, 0, 0, 0, 1, 7, 'استلام فوري مجاني من المعرض']
    ];

    for (const p of standardPolicies) {
      insertPolicy.run(...p);
    }
  }

  // 6. Seed Yemen Provinces if empty
  const countProvinces = database.prepare('SELECT COUNT(*) as count FROM delivery_provinces').get()?.count || 0;
  if (countProvinces === 0) {
    const insertProvince = database.prepare(`
      INSERT INTO delivery_provinces (name_ar, name_en, zone_type, is_active, sort_order, estimated_days, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const standardProvinces = [
      ['أمانة العاصمة (صنعاء)', 'Sana\'a City', 'sana_a', 1, 1, 'خلال 24 — 48 ساعة', 'المركز الرئيسي والتوصيل السريع متاح'],
      ['محافظة صنعاء', 'Sana\'a Rural', 'sana_a', 1, 2, 'خلال 24 — 48 ساعة', 'ضواحي صنعاء'],
      ['عدن', 'Aden', 'provinces', 1, 3, '2 — 3 أيام', 'توصيل لكافة المديريات'],
      ['تعز', 'Taiz', 'provinces', 1, 4, '2 — 3 أيام', 'توصيل عبر وكلاء معتمدين'],
      ['إب', 'Ibb', 'provinces', 1, 5, '2 — 3 أيام', 'توصيل لكافة المراكز'],
      ['الحديدة', 'Hodeidah', 'provinces', 1, 6, '2 — 4 أيام', 'شحن منتظم'],
      ['حضرموت (المكلا / سيئون)', 'Hadramout', 'provinces', 1, 7, '3 — 5 أيام', 'شحن بري وجوي متاح'],
      ['ذمار', 'Dhamar', 'provinces', 1, 8, '1 — 2 أيام', 'قريب من المركز'],
      ['مأرب', 'Marib', 'provinces', 1, 9, '2 — 4 أيام', 'شحن مباشر'],
      ['لحج', 'Lahj', 'provinces', 1, 10, '2 — 3 أيام', 'توصيل عبر فرع عدن'],
      ['أبين', 'Abyan', 'provinces', 1, 11, '2 — 4 أيام', 'شحن منتظم'],
      ['شبوة', 'Shabwah', 'provinces', 1, 12, '3 — 5 أيام', 'شحن عبر وكلاء'],
      ['المهرة', 'Al Mahrah', 'provinces', 1, 13, '4 — 6 أيام', 'أقصى الشرق'],
      ['صعدة', 'Saada', 'provinces', 1, 14, '2 — 4 أيام', 'شحن منتظم'],
      ['حجة', 'Hajjah', 'provinces', 1, 15, '2 — 4 أيام', 'شحن منتظم'],
      ['عمران', 'Amran', 'provinces', 1, 16, '1 — 2 أيام', 'قريب من صنعاء'],
      ['المحويت', 'Al Mahwit', 'provinces', 1, 17, '2 — 3 أيام', 'شحن منتظم'],
      ['البيضاء', 'Al Bayda', 'provinces', 1, 18, '2 — 4 أيام', 'شحن منتظم'],
      ['الضالع', 'Al Dhale\'e', 'provinces', 1, 19, '2 — 3 أيام', 'شحن منتظم'],
      ['ريمة', 'Raymah', 'provinces', 1, 20, '2 — 4 أيام', 'شحن منتظم'],
      ['الجوف', 'Al Jawf', 'provinces', 1, 21, '2 — 4 أيام', 'شحن منتظم'],
      ['سقطرى', 'Socotra', 'provinces', 1, 22, '5 — 7 أيام', 'شحن بحري وجوي']
    ];

    for (const prov of standardProvinces) {
      insertProvince.run(...prov);
    }
  }
}

/**
 * Phase 5 Schema Upgrades: Canonical Address Model, Map Geocoding & Order Snapshots
 */
function applyPhase5SchemaUpgrades(database) {
  // 1. Canonical Addresses Table
  database.exec(`
    CREATE TABLE IF NOT EXISTS addresses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER,
      guest_id TEXT,
      title TEXT DEFAULT 'عنوان التوصيل',
      country TEXT DEFAULT 'اليمن',
      province TEXT NOT NULL,
      city TEXT NOT NULL,
      district TEXT,
      street TEXT,
      address_line TEXT,
      formatted_address TEXT,
      building_info TEXT,
      latitude REAL,
      longitude REAL,
      is_default INTEGER DEFAULT 0,
      notes TEXT,
      created_at DATETIME DEFAULT (datetime('now')),
      updated_at DATETIME DEFAULT (datetime('now')),
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_addresses_customer ON addresses(customer_id);
    CREATE INDEX IF NOT EXISTS idx_addresses_guest ON addresses(guest_id);
  `);

  // Ensure columns in addresses
  addColumn(database, 'addresses', 'title TEXT DEFAULT \'عنوان التوصيل\'');
  addColumn(database, 'addresses', 'country TEXT DEFAULT \'اليمن\'');
  addColumn(database, 'addresses', 'province TEXT');
  addColumn(database, 'addresses', 'city TEXT');
  addColumn(database, 'addresses', 'district TEXT');
  addColumn(database, 'addresses', 'street TEXT');
  addColumn(database, 'addresses', 'address_line TEXT');
  addColumn(database, 'addresses', 'formatted_address TEXT');
  addColumn(database, 'addresses', 'building_info TEXT');
  addColumn(database, 'addresses', 'latitude REAL');
  addColumn(database, 'addresses', 'longitude REAL');
  addColumn(database, 'addresses', 'is_default INTEGER DEFAULT 0');
  addColumn(database, 'addresses', 'notes TEXT');

  // 2. Ensure Order Snapshot columns in orders table
  addColumn(database, 'orders', 'address_id INTEGER');
  addColumn(database, 'orders', 'formatted_address TEXT');
  addColumn(database, 'orders', 'province TEXT');
  addColumn(database, 'orders', 'latitude REAL');
  addColumn(database, 'orders', 'longitude REAL');
  addColumn(database, 'orders', 'delivery_pricing_type TEXT');
  addColumn(database, 'orders', 'delivery_estimate_text TEXT');
  addColumn(database, 'orders', 'delivery_zone TEXT');
  addColumn(database, 'orders', 'installation_fee_sar REAL DEFAULT 0');
  addColumn(database, 'orders', 'installation_fee REAL DEFAULT 0');
  addColumn(database, 'orders', 'installation_status TEXT');
}

/**
 * Close database connection
 */
function closeDb() {
  if (db) {
    db.close();
    db = null;
  }
}

module.exports = { getDb, initDatabase, closeDb };



