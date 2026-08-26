const path = require('path');
const rootDir = 'D:\\played\\Zeyad For Business';
const { getDb, initDatabase } = require(path.join(rootDir, 'backend', 'config', 'database'));

initDatabase();
const db = getDb();

console.log('=== VERIFYING DATABASE TABLES ===\n');

// Check products table
const prodMatches = db.prepare(`
  SELECT id, title, shipping, description 
  FROM products 
  WHERE shipping LIKE '%مجاني%' OR description LIKE '%توصيل مجاني%' OR description LIKE '%تركيب مجاني%'
`).all();

console.log(`Remaining matching products in DB: ${prodMatches.length}`);
prodMatches.forEach(p => console.log(`  Product ${p.id} (${p.title}): shipping=${p.shipping}`));

// Check settings
const settingsMatches = db.prepare(`
  SELECT * FROM settings 
  WHERE value LIKE '%توصيل مجاني%' OR value LIKE '%تركيب مجاني%'
`).all();
console.log(`Remaining matching settings in DB: ${settingsMatches.length}`);

// Check ai_najm_instructions
const najmMatches = db.prepare(`
  SELECT * FROM ai_najm_instructions 
  WHERE sales_policy LIKE '%توصيل مجاني%' 
     OR pricing_policy LIKE '%توصيل مجاني%' 
     OR full_prompt LIKE '%توصيل مجاني%'
`).all();
console.log(`Remaining matching Najm instructions in DB: ${najmMatches.length}`);
