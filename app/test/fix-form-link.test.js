/* fix-form-link.test.js — لينك الفورم لازم يبقى عنصر ظاهر في الشاشة، مش نص رمادي باهت.
   العيب اللي محمد لقاه بنفسه: على مرحلة الاختبار اللينك كان div بكلاس mono تحت الزراير التلاتة،
   فماشافهوش ومابعتهوش للعميل. التحقق هنا بيمنع رجوعه: اللينك لازم يترسم بـ formLinkBox،
   والخانة قابلة للتحديد، وجنبها زرار نسخ بينسخ اللينك نفسه، وفي CSS ليه شكل ظاهر. */
'use strict';
const P = require('./_paths');
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

const ui = fs.readFileSync(path.join(P.uiDir, 'ui.js'), 'utf8');
const css = fs.readFileSync(path.join(P.uiDir, 'ui.css'), 'utf8');
const parts = ['ui.1.txt', 'ui.2.txt', 'ui.3.txt', 'ui.4.txt']
  .map(f => fs.readFileSync(path.join(P.uiDir, '_parts', f), 'utf8')).join('');

/* ١) مفيش لينك فورم بيرسم كنص ميت */
ok(ui.indexOf("class: 'mono', text: tg.responderUrl") < 0, 'لينك الاختبار لسه div.mono (نص باهت)');
ok(ui.indexOf("class: 'mono', text: rec.google.responderUrl") < 0, 'لينك فورم العميل لسه div.mono (نص باهت)');
ok(ui.indexOf("formLinkBox(tg.responderUrl") >= 0, 'مرحلة الاختبار مابتستخدمش formLinkBox');
ok(ui.indexOf("formLinkBox(rec.google.responderUrl") >= 0, 'مرحلة الفورم مابتستخدمش formLinkBox');

/* ٢) الصندوق نفسه: خانة قراءة بس، والرابط جواها، والزرار بينسخ الرابط مش أي نص تاني */
const fn = ui.slice(ui.indexOf('function formLinkBox('), ui.indexOf('function isEmpty('));
ok(fn.length > 200, 'دالة formLinkBox مش موجودة');
ok(/class: 'formlink-url'/.test(fn) && /readonly: true/.test(fn), 'الرابط مش في خانة قابلة للتحديد');
ok(/value: url \|\| ''/.test(fn), 'الخانة مش بتاخد اللينك نفسه');
ok(/clipboard\.writeText\(v\)/.test(fn), 'زرار النسخ مش بينسخ اللينك');
ok(/inp\.select\(\)/.test(fn), 'مفيش بديل لو النسخ التلقائي فشل (تحديد الخانة)');
ok(/انسخ اللينك/.test(fn), 'الزرار مش مكتوب عليه إنه بينسخ اللينك');

/* ٣) الشكل: اللينك له لون وخط ولون خلفية بيخليه يبان، والاتجاه من الشمال لليمين */
ok(/\.formlink-url\{[^}]*direction:ltr/.test(css), 'خانة اللينك مش اتجاهها ltr');
ok(/\.formlink-url\{[^}]*background:var\(--card\)/.test(css), 'خانة اللينك مش بخلفية ظاهرة');
ok(/\.formlink-url\{[^}]*color:var\(--ink\)/.test(css), 'خانة اللينك مش بلون النص الأساسي');
ok(/\.formlink-label\{[^}]*font-weight:600/.test(css), 'عنوان اللينك مش بارز');

/* ٤) الحارس بيقرا الأجزاء كمان، مش الملف المتجمّع بس */
ok(parts.indexOf('formLinkBox') >= 0, 'الأجزاء نفسها مافيهاش formLinkBox');

if (fail) { console.log('fix-form-link.test.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }
console.log('fix-form-link.test.js: ' + pass + ' تحقق');
