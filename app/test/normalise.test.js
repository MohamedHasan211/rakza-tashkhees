/* أي حقل البرنامج بيكتبه على العميل لازم يبقى في التنضيف — وإلا بيتمسح أول قفل وفتح. */
const P = require('./_paths');
const fs = require('fs');
const path = require('path');
const UI_DIR = P.uiDir;
let fails = 0;
function ok(c, n) { if (c) console.log('ok  ' + n); else { console.log('FAIL ' + n); fails++; } }

const ui = fs.readFileSync(path.join(UI_DIR, 'ui.js'), 'utf8');

/* 1) قائمة الحقول اللي التنضيف بيحتفظ بيها للعميل */
const start = ui.indexOf('out.clients = s.clients.map(function (c) {');
ok(start > 0, 'لقيت بلوك تنضيف العميل');
const end = ui.indexOf('});', start);
const block = ui.slice(start, end);
const keep = new Set();
block.replace(/([a-zA-Z][a-zA-Z0-9_]*)\s*:/g, (m, k) => { keep.add(k); return m; });
ok(keep.has('id') && keep.has('answers') && keep.has('progress'), 'التنضيف فيه id وanswers وprogress');

/* 2) كل الحقول اللي بتتكتب على العميل في أي ملف واجهة */
const files = fs.readdirSync(UI_DIR).filter(f => f.endsWith('.js'));
const written = new Map();
files.forEach(f => {
  const src = fs.readFileSync(path.join(UI_DIR, f), 'utf8');
  const re = /\brec\.([a-zA-Z][a-zA-Z0-9_]*)\s*=(?!=)/g;
  let m;
  while ((m = re.exec(src))) {
    if (!written.has(m[1])) written.set(m[1], f);
  }
});
ok(written.size > 5, 'لقيت حقول بتتكتب (' + written.size + ')');

/* 3) الفحص نفسه */
const missing = [];
written.forEach((file, field) => { if (!keep.has(field)) missing.push(field + ' (في ' + file + ')'); });
if (missing.length) console.log('     ناقص في التنضيف: ' + missing.join(' · '));
ok(missing.length === 0, 'كل حقل بيتكتب على العميل موجود في التنضيف');

/* 4) حقول بعينها اتأكدنا إنها كانت بتضيع قبل كده */
['fuAck', 'benchActual', 'benchClient', 'answersAt', 'testGoogle', 'diagnoses', 'progress'].forEach(f => {
  ok(keep.has(f), 'التنضيف بيحتفظ بـ ' + f);
});

if (fails) { console.log(fails + ' فشل'); process.exit(1); }
console.log('كل تأكيدات التنضيف عدّت');
