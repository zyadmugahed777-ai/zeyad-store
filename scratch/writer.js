const fs = require('fs');
const pathModule = require('path');
const target = process.argv[2];
const dir = pathModule.dirname(target);
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
const data = Buffer.from(process.argv[3], 'base64').toString('utf8');
fs.writeFileSync(target, data, 'utf8');
console.log('Wrote: ' + target);