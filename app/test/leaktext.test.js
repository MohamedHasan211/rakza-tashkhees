/* leaktext.test.js — فحص التسريب نفسه مابيعرضش إنجليزي.
   الواجهة بتعرض «why — at» لكل ملاحظة. المسار الداخلي للحقل بالإنجليزي كان بيوصل
   للشاشة زي ما هو (clientName.). الاختبار ده بيفشل لو أي حرف لاتيني رجع يظهر
   في why أو at لأي ملاحظة، ولا لو حقل مش مسموح طلع من غير وصف عربي. */
const P = require('./_paths');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const UI = P.uiDir;
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const ctx = { console: { log: function () {}, error: function () {}, warn: function () {} } };
vm.createContext(ctx);
vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
vm.runInContext(fs.readFileSync(path.join(UI, 'reports.js'), 'utf8'), ctx, { filename: 'reports.js' });
const R = ctx.RakzaReports;

const LATIN = /[A-Za-z]/;

/* تقرير عميل سليم: مفيش أي ملاحظة، ومفيش إنجليزي في الناتج */
const clean = { kind: 'client', version: '1', brand: 'ركّاز', clientName: 'أحمد', date: '2026-12-10',
  goal: 'زيادة المبيعات', competencies: [{ name: 'الإغلاق', level: 2, quote: 'بقول السعر وبستنى', question: 'بعد السعر بتعمل إيه؟' }],
  plan: { sessions: 4, minutes: 45, weeks: 2, startNote: 'المواعيد بتتحدد معاك', practiceShare: 60 },
  homework: [{ competency: 'الإغلاق', task: 'سجل ٣ مكالمات', from: '' }], signature: '' };
const cleanLeak = R.leakTest(clean, { otherNames: [] });
ok(cleanLeak.ok === true, 'تقرير سليم اتعلّم عليه إن فيه تسريب: ' + JSON.stringify(cleanLeak.hits));

/* تقرير فيه كلمة داخلية وحقل مش مسموح: كل الملاحظات لازم تطلع عربي بالكامل */
const dirty = JSON.parse(JSON.stringify(clean));
dirty.goal = 'الهدف: القاعدة بتقول إشارة';
dirty.secretField = 'حاجة';
const dirtyLeak = R.leakTest(dirty, { otherNames: [] });
ok(dirtyLeak.ok === false, 'تقرير فيه كلمة داخلية عدّى الفحص');
ok(dirtyLeak.hits.length >= 2, 'الملاحظات أقل من المتوقع: ' + dirtyLeak.hits.length);
const latin = dirtyLeak.hits.filter(function (h) { return LATIN.test(h.why) || LATIN.test(h.at); });
ok(latin.length === 0, 'ملاحظات فيها حروف إنجليزي: ' + JSON.stringify(latin));
const emptyWhere = dirtyLeak.hits.filter(function (h) { return !h.at || !h.at.length; });
ok(emptyWhere.length === 0, 'ملاحظة من غير مكان مكتوب');
const whereAr = dirtyLeak.hits.every(function (h) { return /[\u0600-\u06FF]/.test(h.at); });
ok(whereAr, 'مكان الملاحظة مش عربي: ' + JSON.stringify(dirtyLeak.hits.map(function (h) { return h.at; })));
const whyAr = dirtyLeak.hits.every(function (h) { return /[\u0600-\u06FF]/.test(h.why); });
ok(whyAr, 'سبب الملاحظة مش عربي');

console.log('leaktext.test.js: ' + n + ' تحقق');
if (fail) process.exit(1);
