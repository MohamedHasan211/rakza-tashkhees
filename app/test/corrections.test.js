/* اختبار عدّاد تصحيحات محمّد */
const P = require('./_paths');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ctx = { window: {}, console: console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(P.uiDir, 'corrections.js'), 'utf8'), ctx);
const C = ctx.window.RakzaCorrections;

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }
function eq(a, b, m) { ok(a === b, m + ' (got ' + JSON.stringify(a) + ')'); }

const rec = {};
eq(C.count(rec), 0, 'عميل جديد = صفر تصحيح');
eq(C.summary(rec).line, 'مفيش تصحيحات من محمّد على العميل ده', 'الملخص بيقول مفيش تصحيحات');

eq(C.bump(rec, 'answer', { at: '2026-12-10', field: 'c_hours_week' }).ok, true, 'تصحيح إجابة بيتسجل');
eq(C.bump(rec, 'price', { at: '2026-12-10' }).ok, true, 'تصحيح سعر بيتسجل');
eq(C.bump(rec, 'weird').ok, false, 'نوع غير معروف بيترفض');
eq(C.count(rec), 2, 'العدّاد ٢');

const k = C.byKind(rec);
eq(k.answer, 1, 'إجابة واحدة');
eq(k.price, 1, 'سعر واحد');

ok(C.summary(rec).line.indexOf('٢ تصحيح') >= 0, 'الملخص بيعد');
ok(C.summary(rec).line.indexOf('إجابة ١') > 0, 'الملخص بيفصّل الأنواع');

eq(C.trend(rec).ok, true, 'فيه اتجاه لما يبقى فيه تصحيحين');
eq(C.trend({}).ok, false, 'مفيش اتجاه من غير تصحيحات');

/* التاريخ مابيتحذفش */
C.bump(rec, 'text', { at: '2026-12-11' });
eq(C.count(rec), 3, 'التاريخ محفوظ');

console.log(pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
