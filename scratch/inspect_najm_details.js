const { getDb, initDatabase } = require('../backend/config/database');

initDatabase();
const db = getDb();

const najmRows = db.prepare("SELECT * FROM ai_najm_instructions").all();
console.log(`Najm instructions count: ${najmRows.length}`);
najmRows.forEach((r, idx) => {
  console.log(`\n--- ROW ${idx + 1} (ID: ${r.id}, is_active: ${r.is_active}) ---`);
  console.log('sales_policy:', r.sales_policy);
  console.log('pricing_policy:', r.pricing_policy);
  console.log('orders_and_reservation_policy:', r.orders_and_reservation_policy);
});
