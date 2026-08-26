const fs = require('fs');
const path = require('path');
const rootDir = 'D:\\played\\Zeyad For Business';

const patterns = [
  /توصيل\s*(?:وتركيب)?\s*مجان[يياً]/gi,
  /تركيب\s*(?:وتوصيل)?\s*مجان[يياً]/gi,
  /شحن\s*مجان[يياً]/gi,
  /Free\s+Delivery/gi,
  /Free\s+Shipping/gi,
  /Free\s+Installation/gi
];

function scanDirectory(dir, fileList = []) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    if (file === 'node_modules' || file === '.git' || file === 'backups' || file === 'archive' || file === '.system_generated') continue;
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      scanDirectory(fullPath, fileList);
    } else if (/\.(html|ejs|js|json|css|md)$/i.test(file)) {
      fileList.push(fullPath);
    }
  }
  return fileList;
}

const allFiles = scanDirectory(rootDir);
console.log(`--- SCANNING ${allFiles.length} ACTIVE PROJECT FILES ---`);

const matchesByFile = {};

allFiles.forEach(filePath => {
  const content = fs.readFileSync(filePath, 'utf8');
  const relPath = path.relative(rootDir, filePath);
  
  const fileMatches = [];
  const lines = content.split('\n');
  lines.forEach((line, idx) => {
    patterns.forEach(pat => {
      if (pat.test(line)) {
        fileMatches.push({ lineNum: idx + 1, text: line.trim() });
      }
    });
  });

  if (fileMatches.length > 0) {
    matchesByFile[relPath] = fileMatches;
  }
});

console.log(`\nFound matches in ${Object.keys(matchesByFile).length} files:\n`);
for (const [relFile, matches] of Object.entries(matchesByFile)) {
  console.log(`File: ${relFile} (${matches.length} occurrences)`);
  matches.forEach(m => console.log(`  Line ${m.lineNum}: ${m.text.substring(0, 140)}`));
  console.log('');
}
