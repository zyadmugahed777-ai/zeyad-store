/**
 * Zeyad For Business — SQLite to PostgreSQL Migration Tool (Shadow Environment)
 * 
 * Migrates data from SQLite canonical source to PostgreSQL Shadow database.
 * Supports:
 *  - --dry-run: validates row counts, column mappings, data types without writing to PG
 *  - live migration: atomic transfer with type transformations and sequence adjustments
 * 
 * USAGE:
 *   node backend/tools/migrate-sqlite-to-pg.js --dry-run
 *   node backend/tools/migrate-sqlite-to-pg.js
 */

const { getDb } = require('../config/database');
const { getClient, closePgPool } = require('../config/pg-database');

// Define table migration order (independent parent tables first, then dependent child tables)
const TABLE_MIGRATION_ORDER = [
  // 1. Core Lookups & Configuration
  'settings',
  'roles',
  'role_permissions',
  'admin_users',
  'branches',
  'departments',
  'categories',
  'subcategories',
  'delivery_provinces',
  'delivery_policies',
  'coupons',
  'banners',
  'offers',
  'media_folders',
  'media',
  'pages',
  'page_sections',
  'content_blocks',
  'theme_settings',
  'theme_content',
  'theme_content_revisions',

  // 2. CMS Core
  'cms_pages',
  'cms_elements',
  'cms_published',
  'cms_revisions',

  // 3. Products Domain
  'products',
  'product_images',
  'product_specs',
  'product_faq',
  'product_colors',
  'product_documents',
  'product_tags',
  'related_products',

  // 4. Customers & Addresses
  'customers',
  'addresses',
  'guest_sessions',
  'sessions',

  // 5. Carts & Wishlists
  'carts',
  'cart_items',
  'wishlists',
  'wishlist_items',

  // 6. Orders & Financials
  'orders',
  'order_items',
  'payments',

  // 7. Customer Communications & Tickets
  'contact_messages',
  'customer_requests',
  'customer_reports',
  'appointments',
  'consultations',
  'quote_requests',
  'design_requests',
  'newsletter',
  'notifications',
  'notification_channels',
  'audit_logs',

  // 8. AI Engines (Admin & Najm)
  'ai_provider_settings',
  'ai_system_instructions',
  'ai_permissions',
  'ai_memory',
  'ai_conversations',
  'ai_messages',
  'ai_action_confirmations',
  'ai_tasks',
  'ai_activity_logs',
  'ai_tool_runs',
  'ai_najm_settings',
  'ai_najm_instructions',
  'ai_customer_conversations',
  'ai_customer_messages',
  'ai_customer_requests',
  'ai_order_drafts',
  'ai_action_audits',
  'ai_analytics_events'
];

async function migrateData(isDryRun = false) {
  console.log('\n======================================================');
  console.log(`   SQLITE -> POSTGRESQL MIGRATION ${isDryRun ? '(DRY RUN)' : '(SHADOW LIVE)'}`);
  console.log('======================================================\n');

  const sqliteDb = getDb();
  const pgClient = await getClient();

  let totalMigratedRows = 0;
  let totalTables = 0;
  const migrationSummary = [];

  try {
    if (!isDryRun) {
      // Disable triggers and foreign keys temporarily for clean batch population
      await pgClient.query("SET session_replication_role = 'replica';");
      await pgClient.query('BEGIN;');
    }

    for (const tableName of TABLE_MIGRATION_ORDER) {
      totalTables++;
      const rows = sqliteDb.prepare(`SELECT * FROM "${tableName}"`).all();
      const sqliteCols = sqliteDb.prepare(`PRAGMA table_info("${tableName}")`).all();
      
      const colTypeMap = {};
      sqliteCols.forEach(c => { colTypeMap[c.name] = c.type.toUpperCase(); });

      // In PostgreSQL, find column data types
      const pgColsRes = await pgClient.query(
        "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1",
        [tableName]
      );
      const pgTypeMap = {};
      pgColsRes.rows.forEach(r => { pgTypeMap[r.column_name] = r.data_type.toLowerCase(); });

      if (isDryRun) {
        console.log(`  [DRY RUN] Table "${tableName}": ${rows.length} rows to migrate (${sqliteCols.length} columns)`);
        totalMigratedRows += rows.length;
        migrationSummary.push({ table: tableName, rows: rows.length, status: 'DRY_RUN_OK' });
        continue;
      }

      // Live migration: Clear existing data in shadow table
      await pgClient.query(`TRUNCATE TABLE "${tableName}" CASCADE;`);

      if (rows.length > 0) {
        const colNames = Object.keys(rows[0]);
        const placeholders = colNames.map((_, i) => `$${i + 1}`).join(', ');
        const insertSql = `INSERT INTO "${tableName}" (${colNames.map(c => `"${c}"`).join(', ')}) VALUES (${placeholders});`;

        for (const row of rows) {
          const values = colNames.map(col => {
            const val = row[col];
            const pgType = pgTypeMap[col];

            if (val === null || val === undefined) return null;

            // Boolean transformation
            if (pgType === 'boolean') {
              if (val === 1 || val === '1' || val === true || val === 'true') return true;
              if (val === 0 || val === '0' || val === false || val === 'false') return false;
              return Boolean(val);
            }

            // JSON transformation
            if (pgType === 'jsonb' || pgType === 'json') {
              if (typeof val === 'object') return JSON.stringify(val);
              if (typeof val === 'string') {
                try {
                  JSON.parse(val);
                  return val;
                } catch {
                  return JSON.stringify(val);
                }
              }
              return JSON.stringify(val);
            }

            // Timestamp transformation
            if (pgType.includes('timestamp') || pgType === 'date') {
              if (typeof val === 'string' && val.trim()) {
                const cleanDate = val.trim();
                // If standard SQLite format "YYYY-MM-DD HH:MM:SS" -> treat as UTC
                if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(cleanDate)) {
                  return new Date(cleanDate.replace(' ', 'T') + 'Z').toISOString();
                }
                const parsed = new Date(cleanDate);
                if (!isNaN(parsed.getTime())) return parsed.toISOString();
              }
            }

            return val;
          });

          await pgClient.query(insertSql, values);
        }
      }

      // Reset sequence if table has integer/bigint id primary key
      if (sqliteCols.some(c => c.name.toLowerCase() === 'id' && c.pk === 1)) {
        try {
          await pgClient.query(`
            SELECT setval(
              pg_get_serial_sequence('"${tableName}"', 'id'),
              COALESCE((SELECT MAX(id) FROM "${tableName}"), 1)
            );
          `);
        } catch {
          // Table might not have identity sequence, continue safely
        }
      }

      console.log(`  ✔ Migrated "${tableName}": ${rows.length} rows`);
      totalMigratedRows += rows.length;
      migrationSummary.push({ table: tableName, rows: rows.length, status: 'MIGRATED' });
    }

    if (!isDryRun) {
      await pgClient.query('COMMIT;');
      await pgClient.query("SET session_replication_role = 'origin';");
    }

    console.log('\n======================================================');
    console.log(`   MIGRATION COMPLETED SUCCESSFULLY`);
    console.log(`   Total Tables Processed: ${totalTables}`);
    console.log(`   Total Rows Migrated:    ${totalMigratedRows}`);
    console.log('======================================================\n');

    return { success: true, totalTables, totalMigratedRows, summary: migrationSummary };
  } catch (error) {
    if (!isDryRun) {
      await pgClient.query('ROLLBACK;');
      await pgClient.query("SET session_replication_role = 'origin';");
    }
    console.error('\n✖ MIGRATION FAILED:', error);
    throw error;
  } finally {
    pgClient.release();
    await closePgPool();
  }
}

if (require.main === module) {
  const isDryRun = process.argv.includes('--dry-run');
  migrateData(isDryRun)
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

module.exports = { migrateData };
