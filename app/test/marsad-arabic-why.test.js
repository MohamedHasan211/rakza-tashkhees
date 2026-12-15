/* marsad-arabic-why.test.js — مفيش خطأ إنجليزي خام على الشاشة. */
'use strict';
const PATHS = require('./_paths');
const path = require('path');
const fs = require('fs');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
const { arabicWhy } = require(path.join(PATHS.marsadDir, 'why.js'));

const cases = [
  ['spawn tesseract ENOENT', /مش موجودة/],
  ['connect ECONNREFUSED 127.0.0.1:8791', /اتصال اترفض|مش رادّ/],
  ['getaddrinfo ENOTFOUND example.invalid', /مش لاقي عنوان/],
  ['ETIMEDOUT', /اتأخر/],
  ['HTTP Error 404', /404/],
  ['something weird happened', /خطأ تقني/]
];
cases.forEach(function (c) {
  const out = arabicWhy(c[0]);
  ok(/[\u0600-\u06FF]/.test(out), 'السبب مش عربي: ' + out);
  ok(c[1].test(out), 'السبب مش مفهوم: ' + c[0] + ' → ' + out);
});

const w = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
/* سبب OCR: لو الأداة قالته بالعربي بيتقال زي ما هو، ولو إنجليزي بيتحوّل */
ok(w.indexOf('arabicWhy(rawWhy)') >= 0 && w.indexOf('u0600') >= 0, 'سبب OCR مش بيفرّق بين العربي والخام');
const s = fs.readFileSync(path.join(PATHS.marsadDir, 'sources.js'), 'utf8');
ok(/arabicWhy\(e\)/.test(s), 'سبب فشل الطلب لسه إنجليزي خام');
/* الـrequire لازم يكون على مستوى الملف: مرة حطيته جوّه try فوقع «arabicWhy is not defined» في شغل حقيقي */
ok(/^const \{ arabicWhy \} = require\('\.\/why'\);/m.test(w), 'arabicWhy متطلَّب في نطاق غلط');

console.log('marsad-arabic-why.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);
