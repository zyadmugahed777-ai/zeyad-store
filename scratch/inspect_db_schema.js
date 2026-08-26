const { getDb, initDatabase } = require('../backend/config/database');

initDatabase();
const db = getDb();

const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
console.log('Tables in zeyad.db:');
tables.forEach(t => {
  const cols = db.prepare(`PRAGMA table_info(${t.name})`).all();
  console.log(`\nTable: ${t.name}`);
  console.log(`  Columns: ${cols.map(c => c.name).join(', ')}`);
});
