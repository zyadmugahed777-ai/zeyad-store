const { getDb, initDatabase } = require('../backend/config/database');

initDatabase();
const db = getDb();

const prodCols = db.prepare(`PRAGMA table_info(products)`).all();
console.log('Products columns:', prodCols.map(c => c.name).join(', '));

const prods = db.prepare("SELECT * FROM products LIMIT 5").all();
console.log('Sample product:', prods[0]);

// Let's search all columns of all rows in products for 'مجاني'
const allProds = db.prepare("SELECT * FROM products").all();
console.log(`Total products in db: ${allProds.length}`);
let prodMatches = 0;
allProds.forEach(p => {
  const str = JSON.stringify(p);
  if (str.includes('مجاني') || str.includes('مجان') || str.toLowerCase().includes('free')) {
    prodMatches++;
    console.log(`  Product ${p.id} (${p.title || p.name || p.sku}):`);
    for (const [k, v] of Object.entries(p)) {
      if (typeof v === 'string' && (v.includes('مجاني') || v.includes('مجان') || v.toLowerCase().includes('free'))) {
        console.log(`    ${k}: ${v.substring(0, 100)}`);
      }
    }
  }
});
console.log(`Total products matching: ${prodMatches}`);

// Check all columns of all rows in ai_najm_instructions
const najmRows = db.prepare("SELECT * FROM ai_najm_instructions").all();
console.log(`\nNajm instructions rows: ${najmRows.length}`);
najmRows.forEach(n => {
  for (const [k, v] of Object.entries(n)) {
    if (typeof v === 'string' && (v.includes('مجاني') || v.includes('مجان') || v.toLowerCase().includes('free'))) {
      console.log(`  Najm ID ${n.id} [${k}]: ${v.substring(0, 150)}`);
    }
  }
});
