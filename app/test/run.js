/* بيشغّل كل اختبارات الريبو. لو أي واحد فشل، الأمر بيرجع بكود غير صفر. */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const dir = __dirname;
const files = fs.readdirSync(dir).filter(f => f.endsWith('.test.js')).sort();
let failed = [];
files.forEach(f => {
  process.stdout.write('\n== ' + f + '\n');
  try { execFileSync(process.execPath, [path.join(dir, f)], { stdio: 'inherit' }); }
  catch (e) { failed.push(f); }
});
console.log('\n' + (files.length - failed.length) + '/' + files.length + ' ملف اختبار عدّى');
if (failed.length) { console.log('فشل: ' + failed.join(', ')); process.exit(1); }
