/* marsad-fontmap.test.js — فحص طبقة النص من جوه الخط، مش من الكلمات.
   الاختبار بيفشل لو:
   ١) ملف بيقلب لا-ألف (شكل واحد مسجّل حرفين) عدّى كأنه سليم.
   ٢) ملف سليم (wkhtmltopdf) اتقال عليه مش موثوق.
   ٣) الحروف اللي مالهاش مقابل في خريطة النص بقت سبب رفض — ملفات سليمة كتير فيها نسبة منها.
   ٤) الفحص بيرمي استثناء على ملف مش PDF أو على ملف مش موجود. */
'use strict';
const PATHS = require('./_paths');
const path = require('path');
const fs = require('fs');
const FIX = path.join(PATHS.appDir, 'test', 'fixtures');
const fontmap = require(path.join(PATHS.appDir, 'marsad', 'fontmap.js'));
const pdf = require(path.join(PATHS.appDir, 'marsad', 'pdf.js'));

let pass = 0;
const ok = function (cond, msg) {
  if (!cond) { console.error('FAIL: ' + msg); process.exit(1); }
  pass++;
};

/* ١) LibreOffice: الخط بيرسم «لا» كشكل واحد مسجّل «لا» حرفين، والقارئ بيقلب السطر حرف-بحرف. */
const lo = fontmap.check(path.join(FIX, 'lo-ar1.pdf'));
ok(lo.parsed === true, 'الفحص ماقراش ملف LibreOffice خالص');
ok(lo.unreliable === true, 'ملف فيه لا-ألف مسجّل حرفين عدّى كأنه موثوق');
const loLig = lo.fonts.filter(function (f) { return f.ligature > 0; })[0];
ok(!!loLig, 'الشكل المشترك مش متسجل في نتيجة الفحص: ' + JSON.stringify(lo.fonts));
ok(lo.why.indexOf('لا') >= 0 && lo.why.indexOf(loLig.name) >= 0, 'السبب مش بيقول الخط ولا المشكلة: ' + lo.why);

/* ٢) سليم: wkhtmltopdf بيرسم الحروف بأشكالها النهائية من غير شكل مشترك مسجّل حرفين. */
const wk = fontmap.check(path.join(FIX, 'wk-ar1.pdf'));
ok(wk.parsed === true, 'الفحص ماقراش ملف wkhtmltopdf');
ok(wk.unreliable === false, 'ملف سليم اتقال عليه مش موثوق: ' + wk.why);
ok(wk.fonts.length > 0 && wk.fonts.every(function (f) { return f.ligature === 0; }),
  'فيه شكل مشترك في ملف سليم: ' + JSON.stringify(wk.fonts));

/* ٣) كروم: فيه حروف من غير مقابل في الخريطة، وده لوحده مش سبب رفض —
      ملفات سليمة كتير (ويكيبيديا مثلاً) فيها ٢٥٪ منها وبتتقرا صح. */
const chrome = fontmap.check(path.join(FIX, 'chrome-2col.pdf'));
ok(chrome.unreliable === false, 'ملف كروم اترفض بسبب الحروف اللي مالهاش مقابل: ' + chrome.why);
ok(chrome.fonts.some(function (f) { return f.unmapped > 0; }),
  'الفحص مش شايف الحروف اللي مالهاش مقابل في ملف كروم: ' + JSON.stringify(chrome.fonts));

/* ٤) بصمة النص: «اا» ورا بعض جوه كلمة = «لا» اتقلبت «ال». كشف بس، مفيش تصحيح. */
const dupHit = fontmap.doubledAlef('كان السوق في بداية االمر صغيرا وكان الناس');
ok(dupHit.count === 1, 'البصمة ماشافتش «االمر»: ' + JSON.stringify(dupHit));
ok(dupHit.samples[0] === 'االمر', 'البصمة مارجعتش الكلمة نفسها: ' + JSON.stringify(dupHit.samples));
const dupNone = fontmap.doubledAlef('التدريب لازم يبني القيمة قبل ما السعر يتكلم');
ok(dupNone.count === 0, 'البصمة طلعت على كلام سليم: ' + JSON.stringify(dupNone));

/* ٤ب) نفس الفحص من خلال القراءة: ملف لا-ألف بيترفض بسببه، والسليم بيعدّي. */
const colRead = pdf.extract(path.join(FIX, 'chrome-2col.pdf'));
ok(colRead.quality.usable === false, 'ملف كروم فيه «االمر» عدّى كمقروء');
ok(/ألفين/.test(colRead.quality.why), 'سبب رفض ملف كروم مش بيقول البصمة: ' + colRead.quality.why);
const loRead = pdf.extract(path.join(FIX, 'lo-ar1.pdf'));
ok(loRead.quality.usable === false, 'القراءة عدّت ملف لا-ألف');
ok(loRead.quality.why.indexOf('لا') >= 0, 'سبب الرفض في القراءة مش بيقول المشكلة: ' + loRead.quality.why);
const wkRead = pdf.extract(path.join(FIX, 'wk-ar1.pdf'));
ok(wkRead.quality.usable === true, 'القراءة رفضت ملف سليم: ' + wkRead.quality.why);

/* ٥) مدخلات غريبة: مش PDF، وملف مش موجود — مابيرموش استثناء ومابيرفضوش حاجة. */
const junk = path.join(require('os').tmpdir(), 'marsad-junk-' + process.pid + '.pdf');
fs.writeFileSync(junk, 'not a pdf at all');
const j = fontmap.check(junk);
ok(j.parsed === false && j.unreliable === false, 'ملف مش PDF طلع منه حكم: ' + JSON.stringify(j));
fs.unlinkSync(junk);
const missing = fontmap.check(path.join(FIX, 'مش-موجود.pdf'));
ok(missing.parsed === false && missing.unreliable === false, 'ملف مش موجود طلع منه حكم');

console.log('marsad-fontmap.test.js: ' + pass + ' تحقق');
