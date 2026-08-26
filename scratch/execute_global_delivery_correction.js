const fs = require('fs');
const path = require('path');
const rootDir = 'D:\\played\\Zeyad For Business';
const { getDb, initDatabase } = require(path.join(rootDir, 'backend', 'config', 'database'));

console.log('=== EXECUTING GLOBAL AUDIT & CORRECTION OF DELIVERY MESSAGING ===\n');

let totalChanges = 0;
const auditLog = [];

function recordChange(fileOrTable, description, before, after) {
  totalChanges++;
  auditLog.push({ source: fileOrTable, description, before, after });
  console.log(`[${fileOrTable}] ${description}`);
}

// =========================================================================
// 1. DATABASE UPDATES (zeyad.db)
// =========================================================================
console.log('\n--- 1. DATABASE UPDATES ---');
try {
  initDatabase();
  const db = getDb();

  // Update products table: shipping field
  const updateShipping = db.prepare(`
    UPDATE products 
    SET shipping = 'توصيل بأسعار رمزية' 
    WHERE shipping LIKE '%مجاني%' OR shipping LIKE '%مجان%'
  `).run();
  if (updateShipping.changes > 0) {
    recordChange('DB:products', `Updated shipping column in ${updateShipping.changes} products`, 'مجاني للمدن الرئيسية', 'توصيل بأسعار رمزية');
  }

  // Update products table: delivery_policy if generic
  const updatePolicy = db.prepare(`
    UPDATE products 
    SET delivery_policy = 'standard_nominal' 
    WHERE delivery_policy = 'free' OR delivery_policy = 'free_delivery'
  `).run();
  if (updatePolicy.changes > 0) {
    recordChange('DB:products', `Updated delivery_policy column in ${updatePolicy.changes} products`, 'free', 'standard_nominal');
  }

  // Update any settings
  const settingsRows = db.prepare("SELECT * FROM settings").all();
  settingsRows.forEach(s => {
    if (typeof s.value === 'string' && (s.value.includes('توصيل مجاني') || s.value.includes('تركيب مجاني'))) {
      const newVal = s.value
        .replace(/توصيل\s*(?:وتركيب)?\s*مجان[يياً]/g, 'توصيل بأسعار رمزية')
        .replace(/تركيب\s*مجان[يياً]/g, 'خدمة تركيب حسب الطلب');
      db.prepare("UPDATE settings SET value = ? WHERE id = ?").run(newVal, s.id);
      recordChange('DB:settings', `Updated setting ${s.key}`, s.value, newVal);
    }
  });

  // Update ai_najm_instructions table
  const najmRows = db.prepare("SELECT * FROM ai_najm_instructions").all();
  najmRows.forEach(n => {
    let changed = false;
    let newSales = n.sales_policy;
    let newPricing = n.pricing_policy;
    let newOrders = n.orders_and_reservation_policy;
    let newPrompt = n.full_prompt;

    ['sales_policy', 'pricing_policy', 'orders_and_reservation_policy', 'full_prompt'].forEach(k => {
      if (n[k] && (n[k].includes('توصيل مجاني') || n[k].includes('تركيب مجاني') || n[k].includes('شحن مجاني'))) {
        changed = true;
      }
    });

    if (changed) {
      const cleanText = (txt) => (txt || '')
        .replace(/توصيل\s*(?:وتركيب)?\s*مجان[يياً]/g, 'توصيل بأسعار رمزية')
        .replace(/تركيب\s*مجان[يياً]/g, 'خدمة تركيب حسب الطلب')
        .replace(/شحن\s*مجان[يياً]/g, 'شحن بأسعار رمزية');

      db.prepare(`
        UPDATE ai_najm_instructions 
        SET sales_policy = ?, pricing_policy = ?, orders_and_reservation_policy = ?, full_prompt = ?
        WHERE id = ?
      `).run(cleanText(newSales), cleanText(newPricing), cleanText(newOrders), cleanText(newPrompt), n.id);
      recordChange('DB:ai_najm_instructions', `Updated Najm instructions row ${n.id}`, '', '');
    }
  });

} catch (err) {
  console.error('Database update error:', err.message);
}

// =========================================================================
// 2. JS / CODEBASE DATA FILES (products_db.js, product-engine.js, etc.)
// =========================================================================
console.log('\n--- 2. JS DATA FILES UPDATES ---');

// A. products_db.js
const productsDbPath = path.join(rootDir, 'products_db.js');
if (fs.existsSync(productsDbPath)) {
  let content = fs.readFileSync(productsDbPath, 'utf8');
  let beforeLen = content.length;
  
  // Replace generic free installation answer in FAQs
  content = content.replace(/"a":\s*"نعم،\s*التركيب\s*مجاني\s*للطلبات\s*التي\s*تحتاج\s*فني\s*تركيب\."/g, 
    '"a": "تتوفر خدمة التركيب المتخصصة بأسعار رمزية ويتم التنسيق مع خدمة العملاء حسب نوع المنتج."');
  
  // Replace generic free shipping
  content = content.replace(/"shipping":\s*"مجاني\s*للمدن\s*الرئيسية"/g, 
    '"shipping": "توصيل بأسعار رمزية"');
  content = content.replace(/"shipping":\s*"توصيل\s*مجاني"/g, 
    '"shipping": "توصيل بأسعار رمزية"');

  // Replace any generic "توصيل وتركيب مجاني" in descriptions/highlights
  content = content.replace(/توصيل\s*وتركيب\s*مجاني\s*داخل\s*المدن\s*الرئيسية/g, 
    'توصيل بأسعار رمزية وخدمة تركيب حسب المنتج');
  content = content.replace(/توصيل\s*مجاني\s*داخل\s*المدن\s*الرئيسية/g, 
    'توصيل بأسعار رمزية داخل المدن الرئيسية');

  fs.writeFileSync(productsDbPath, content, 'utf8');
  recordChange('products_db.js', 'Cleaned generic free installation answers and shipping labels across all products', '395 occurrences', 'توصيل بأسعار رمزية / خدمة تركيب متخصصة');
}

// B. product-engine.js
const productEnginePath = path.join(rootDir, 'product-engine.js');
if (fs.existsSync(productEnginePath)) {
  let content = fs.readFileSync(productEnginePath, 'utf8');
  content = content.replace(/product\.shipping\s*\|\|\s*"توصيل\s*وتركيب\s*مجاني"/g, 'product.shipping || "توصيل بأسعار رمزية"');
  content = content.replace(/التوصيل\s*والتركيب\s*مجاني\s*داخل\s*المدن\s*الرئيسية\s*خلال\s*24\s*إلى\s*48\s*ساعة/g, 
    'نوفر التوصيل بأسعار رمزية داخل المدن الرئيسية والمحافظات خلال 24 إلى 48 ساعة مع خدمة تركيب حسب المنتج');
  fs.writeFileSync(productEnginePath, content, 'utf8');
  recordChange('product-engine.js', 'Updated default shipping fallback and FAQ answer in product engine', 'توصيل وتركيب مجاني', 'توصيل بأسعار رمزية');
}

// C. translations.js
const transPath = path.join(rootDir, 'assets', 'js', 'core', 'translations.js');
if (fs.existsSync(transPath)) {
  let content = fs.readFileSync(transPath, 'utf8');
  content = content.replace(/"يشمل التركيب المجاني":\s*"Includes Free Installation"/g, '"يشمل خدمة التركيب": "Includes Installation Service"');
  fs.writeFileSync(transPath, content, 'utf8');
  recordChange('assets/js/core/translations.js', 'Updated translation mapping', 'يشمل التركيب المجاني', 'يشمل خدمة التركيب');
}

// D. delivery-service.js (prompt generator / FAQ responses)
const deliveryServicePath = path.join(rootDir, 'backend', 'services', 'delivery-service.js');
if (fs.existsSync(deliveryServicePath)) {
  let content = fs.readFileSync(deliveryServicePath, 'utf8');
  content = content.replace(/كما تتوفر عروض بـ \(توصيل مجاني\) لبعض المنتجات المختارة!/g, 
    'كما نوفر التوصيل بأسعار رمزية مع إمكانية استخدام كوبونات الخصم والشحن المجاني عند توفرها!');
  fs.writeFileSync(deliveryServicePath, content, 'utf8');
  recordChange('backend/services/delivery-service.js', 'Cleaned generic free delivery claim in AI prompt response', '', '');
}

// E. customer-assistant.js
const custAssistantPath = path.join(rootDir, 'backend', 'services', 'ai', 'customer-assistant.js');
if (fs.existsSync(custAssistantPath)) {
  let content = fs.readFileSync(custAssistantPath, 'utf8');
  if (!content.includes('التوصيل متاح بأسعار رمزية')) {
    content = content.replace(
      "'استخدم بيانات المتجر المرفقة فقط. لا تخترع أسعارًا أو منتجات أو ضمانات أو مواعيد توصيل.',",
      "'استخدم بيانات المتجر المرفقة فقط. لا تخترع أسعارًا أو منتجات أو ضمانات أو مواعيد توصيل.',\n    'التوصيل متاح بأسعار رمزية ويتم تحديدها حسب المنطقة والمنتج، وتتوفر خدمة التركيب حسب نوع المنتج والطلب. لا تدّعي أن التوصيل أو التركيب مجاني كسياسة عامة للمتجر.',"
    );
    fs.writeFileSync(custAssistantPath, content, 'utf8');
    recordChange('backend/services/ai/customer-assistant.js', 'Added strict delivery pricing instruction to AI assistant system prompt', '', '');
  }
}

// =========================================================================
// 3. HTML PAGES UPDATES
// =========================================================================
console.log('\n--- 3. HTML PAGES UPDATES ---');

const htmlReplacements = [
  // Top note announcement bars
  {
    regex: /<span>توصيل\s*وتركيب\s*مجاني\s*داخل\s*المدن\s*الرئيسية<\/span>/gi,
    replacement: '<span>توصيل بأسعار رمزية داخل المدن الرئيسية</span>'
  },
  {
    regex: /<span>توصيل\s*مجاني\s*داخل\s*المدن\s*الرئيسية<\/span>/gi,
    replacement: '<span>توصيل بأسعار رمزية داخل المدن الرئيسية</span>'
  },
  {
    regex: /<span>توصيل\s*مجاني\s*للطلبات\s*فوق\s*500,000\s*ريال<\/span>/gi,
    replacement: '<span>توصيل بأسعار رمزية لجميع المدن والمحافظات</span>'
  },
  // Trust items & why items
  {
    regex: /<strong>توصيل\s*مجاني<\/strong>/gi,
    replacement: '<strong>توصيل رمزي</strong>'
  },
  {
    regex: /<span>خدمة\s*توصيل\s*مجاني<\/span>/gi,
    replacement: '<span>توصيل بأسعار رمزية</span>'
  },
  {
    regex: /<span>تركيب\s*مجاني<\/span>/gi,
    replacement: '<span>خدمة تركيب حسب الطلب</span>'
  },
  {
    regex: /<span>تركيب\s*مجاني\s*داخل\s*المدن\s*الرئيسية<\/span>/gi,
    replacement: '<span>خدمة تركيب حسب نوع المنتج والطلب</span>'
  },
  {
    regex: /<div class="shipping-banner">توصيل\s*وتركيب\s*مجاني<br>في جميع المدن الرئيسية<\/div>/gi,
    replacement: '<div class="shipping-banner">توصيل بأسعار رمزية<br>في جميع المدن الرئيسية</div>'
  },
  // Product trust shipping
  {
    regex: /<span id="trust-shipping">توصيل\s*مجاني<br><small>2-5 أيام عمل<\/small><\/span>/gi,
    replacement: '<span id="trust-shipping">توصيل بأسعار رمزية<br><small>2-5 أيام عمل</small></span>'
  },
  // FAQ questions & answers in HTML
  {
    regex: /نوفر التوصيل والتركيب المجاني داخل المدن الرئيسية على مختارات كبيرة من الأجهزة والباقات\./gi,
    replacement: 'نوفر التوصيل بأسعار رمزية داخل المدن الرئيسية والمحافظات مع توفير خدمة التركيب حسب نوع المنتج.'
  },
  {
    regex: /نعم، للطلبات التي تتجاوز قيمتها ٥٠٠٠ ر\.س داخل المدن الرئيسية\. للطلبات الأقل من ذلك تطبق رسوم رمزية يتم توضيحها لك قبل تأكيد الدفع\./gi,
    replacement: 'نوفر التوصيل بأسعار رمزية مدروسة تعتمد على المنطقة ونوع المنتج، مع خدمة تركيب متخصصة للأثاث والأجهزة الكبيرة، ويتم تأكيد السعر الدقيق معك قبل إرسال الشحنة.'
  },
  // Meta description & open graph
  {
    regex: /توصيل\s*وتركيب\s*مجاني\s*داخل\s*المدن\s*الرئيسية/gi,
    replacement: 'توصيل بأسعار رمزية داخل المدن الرئيسية'
  },
  // najm.html trust pill
  {
    regex: /<strong>شحن\s*مجاني<\/strong>\s*<span>للطلبات\s*المؤهلة<\/span>/gi,
    replacement: '<strong>توصيل رمزي</strong>\n        <span>حسب المنطقة</span>'
  }
];

function processHtmlDirectory(dir) {
  const items = fs.readdirSync(dir);
  for (const item of items) {
    if (item === 'node_modules' || item === '.git' || item === 'backups' || item === 'archive' || item === '.system_generated') continue;
    const fullPath = path.join(dir, item);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      processHtmlDirectory(fullPath);
    } else if (/\.(html|ejs)$/i.test(item)) {
      let content = fs.readFileSync(fullPath, 'utf8');
      let fileModified = false;
      const relPath = path.relative(rootDir, fullPath);

      htmlReplacements.forEach(({ regex, replacement }) => {
        if (regex.test(content)) {
          content = content.replace(regex, replacement);
          fileModified = true;
        }
      });

      // Specific fine-tuning for reservation-policy.html
      if (item === 'reservation-policy.html' && content.includes('التوصيل والتركيب مجاني داخل المدن الرئيسية')) {
        content = content.replace(
          '<li><strong>الطلبات فوق ٥٠٠٠ ر.س:</strong> التوصيل والتركيب مجاني داخل المدن الرئيسية.</li>',
          '<li><strong>خدمة التوصيل والتركيب:</strong> نوفر التوصيل بأسعار رمزية داخل المدن والمحافظات مع خدمة التركيب المتخصصة.</li>'
        );
        fileModified = true;
      }

      if (fileModified) {
        fs.writeFileSync(fullPath, content, 'utf8');
        recordChange(relPath, 'Cleaned generic free delivery/installation text', '', '');
      }
    }
  }
}

processHtmlDirectory(rootDir);

console.log(`\n================================================================`);
console.log(`   GLOBAL AUDIT COMPLETED: ${totalChanges} ACTIONS EXECUTED`);
console.log(`================================================================\n`);
