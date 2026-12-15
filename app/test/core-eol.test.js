/* core-eol.test.js — ملفات core/ لازم توصل من جيت بايت-بايت، من غير أي تحويل لنهايات السطور.

   المولّد (build/make-core.js) بيبصم كل ملف في core/ بالـsha256 وبيحط البصمة جوه
   app/ui/core.js، والتطبيق بيقارنها. لو جيت حوّل نهايات السطور على ويندوز (CRLF)،
   البصمة بتختلف، وكل اللي بيبان للمستخدم رسالة «بصمة المصدر اتغيرت» وهي مش المشكلة.

   القاعدة في .gitattributes هي الإصلاح. الاختبار ده هو اللي بيقولنا لو القاعدة بطلت
   تشتغل، بدل ما الفشل يظهر بعد كام شهر كخطأ تكافؤ مش مفهوم. */
'use strict';
const P = require('./_paths');
const fs = require('fs');
const path = require('path');

const ROOT = P.root;
const CORE = path.join(ROOT, 'core');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

function walk(dir) {
  const out = [];
  fs.readdirSync(dir, { withFileTypes: true }).forEach(function (e) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push.apply(out, walk(p));
    else if (e.isFile()) out.push(p);
  });
  return out;
}

/* ١) القاعدة اللي بتمنع التحويل مكتوبة في .gitattributes */
const attrFile = path.join(ROOT, '.gitattributes');
const attr = fs.existsSync(attrFile) ? fs.readFileSync(attrFile, 'utf8') : '';
const rule = attr.split(/\r?\n/).map(function (l) { return l.trim(); })
  .find(function (l) { return /^core\/\*\*\s+(-text|text\s+eol=lf)$/.test(l); });
ok(!!rule, '.gitattributes مفيهوش قاعدة بتمنع تحويل نهايات السطور في core/ (المطلوب: core/** -text)');

/* ٢) ولا ملف في core/ جواه CR — يعني مفيش تحويل حصل على القرص */
ok(fs.existsSync(CORE), 'مجلد core/ مش موجود');
const files = fs.existsSync(CORE) ? walk(CORE) : [];
ok(files.length > 0, 'مفيش أي ملف في core/ — يعني الفحص مش بيفحص حاجة');
const withCR = [];
files.forEach(function (f) {
  const buf = fs.readFileSync(f);
  if (buf.indexOf(0x0d) !== -1) withCR.push(path.relative(ROOT, f));
});
ok(withCR.length === 0, 'ملفات في core/ فيها CR (يعني جيت حوّل نهايات السطور): ' + withCR.join(', '));

if (fail) {
  console.log('core-eol.test.js: ' + fail + ' فشل من ' + (fail + n));
  process.exit(1);
}
console.log('core-eol.test.js: ' + n + ' تحقق — ' + files.length + ' ملف في core/ بايت-بايت زي ما في المستودع');
