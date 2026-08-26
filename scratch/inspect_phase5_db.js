const fs = require('fs');
const path = require('path');
const rootDir = 'D:\\played\\Zeyad For Business';
const { getDb, initDatabase } = require(path.join(rootDir, 'backend', 'config', 'database'));

initDatabase();
const db = getDb();

console.log('=== PHASE 5 CODEBASE INSPECTION ===\n');

// 1. Inspect tables related to addresses, customers, orders, delivery, installation
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
console.log('Tables:', tables.map(t => t.name).join(', '));

['orders', 'order_items', 'delivery_policies', 'delivery_provinces', 'products', 'users', 'customers', 'addresses'].forEach(tbl => {
  if (tables.some(t => t.name === tbl)) {
    const cols = db.prepare(`PRAGMA table_info(${tbl})`).all();
    console.log(`\nTable [${tbl}] columns:`);
    console.log(`  ${cols.map(c => `${c.name} (${c.type})`).join(', ')}`);
  } else {
    console.log(`\nTable [${tbl}] DOES NOT EXIST`);
  }
});
