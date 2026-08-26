const fs = require('fs');
const path = require('path');
const rootDir = 'D:\\played\\Zeyad For Business';

console.log('=== FIXING products_db.json, offers.html, majalis.html, majalis-catalog.html ===\n');

// 1. products_db.json
const jsonPath = path.join(rootDir, 'products_db.json');
if (fs.existsSync(jsonPath)) {
  let content = fs.readFileSync(jsonPath, 'utf8');
  content = content.replace(/"a":\s*"نعم،\s*التركيب\s*مجاني\s*للطلبات\s*التي\s*تحتاج\s*فني\s*تركيب\."/g, 
    '"a": "تتوفر خدمة التركيب المتخصصة بأسعار رمزية ويتم التنسيق مع خدمة العملاء حسب نوع المنتج."');
  content = content.replace(/"shipping":\s*"مجاني\s*للمدن\s*الرئيسية"/g, 
    '"shipping": "توصيل بأسعار رمزية"');
  content = content.replace(/"shipping":\s*"توصيل\s*مجاني"/g, 
    '"shipping": "توصيل بأسعار رمزية"');
  content = content.replace(/توصيل\s*وتركيب\s*مجاني\s*داخل\s*المدن\s*الرئيسية/g, 
    'توصيل بأسعار رمزية وخدمة تركيب حسب المنتج');
  content = content.replace(/توصيل\s*مجاني\s*داخل\s*المدن\s*الرئيسية/g, 
    'توصيل بأسعار رمزية داخل المدن الرئيسية');
  fs.writeFileSync(jsonPath, content, 'utf8');
  console.log('Updated products_db.json');
}

// 2. offers.html
const offersPath = path.join(rootDir, 'offers.html');
if (fs.existsSync(offersPath)) {
  let content = fs.readFileSync(offersPath, 'utf8');
  content = content.replace(/خصومات تصل إلى ٥٠٪ مع توصيل وتركيب مجاني\./g, 
    'خصومات تصل إلى ٥٠٪ مع توصيل بأسعار رمزية وخدمة تركيب متخصصة.');
  content = content.replace(/<span>توصيل مجاني<\/span>/g, 
    '<span>توصيل رمزي</span>');
  content = content.replace(/<h3>الشحن والتركيب<br>مجاني<\/h3>/g, 
    '<h3>الشحن والتركيب<br>الاحترافي</h3>');
  content = content.replace(/<strong>توصيل وتركيب مجاني<\/strong>/g, 
    '<strong>توصيل بأسعار رمزية</strong>');
  fs.writeFileSync(offersPath, content, 'utf8');
  console.log('Updated offers.html');
}

// 3. majalis.html & majalis-catalog.html
['majalis.html', 'majalis-catalog.html'].forEach(f => {
  const p = path.join(rootDir, f);
  if (fs.existsSync(p)) {
    let content = fs.readFileSync(p, 'utf8');
    content = content.replace(/<span>توصيل مجاني<\/span>/g, '<span>توصيل رمزي</span>');
    fs.writeFileSync(p, content, 'utf8');
    console.log(`Updated ${f}`);
  }
});
