const http = require('http');

const pages = [
  '/',
  '/index.html',
  '/offers.html',
  '/delivery.html',
  '/faq.html',
  '/cart.html',
  '/checkout.html',
  '/appliances.html',
  '/bedrooms.html',
  '/kitchens.html',
  '/majalis.html',
  '/product.html?id=fur-0001',
  '/api/cart?currency=SAR',
  '/api/delivery/policies'
];

async function checkPage(path) {
  return new Promise((resolve) => {
    http.get(`http://localhost:3000${path}`, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        const hasGenericFree = /توصيل وتركيب مجاني|التوصيل والتركيب مجاني|توصيل مجاني للطلبات فوق/i.test(data);
        resolve({
          path,
          statusCode: res.statusCode,
          hasGenericFree,
          length: data.length
        });
      });
    }).on('error', err => {
      resolve({ path, error: err.message });
    });
  });
}

(async () => {
  console.log('=== HTTP INTEGRITY & DELIVERY MESSAGING VERIFICATION ===\n');
  for (const p of pages) {
    const res = await checkPage(p);
    console.log(`  [${res.statusCode}] ${res.path} -> len: ${res.length}, genericFreeClaim: ${res.hasGenericFree}`);
  }
})();
