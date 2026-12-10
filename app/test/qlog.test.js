/* اختبار سجل الأسئلة والتقاعد التلقائي */
const P = require('./_paths');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ctx = { window: {}, console: console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(P.uiDir, 'qlog.js'), 'utf8'), ctx);
const Q = ctx.window.RakzaQlog;

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }
function eq(a, b, m) { ok(a === b, m + ' (got ' + JSON.stringify(a) + ')'); }

const st = {};

/* ١) سؤال جديد شغال */
eq(Q.isActive(st, 'q1'), true, 'سؤال جديد شغال');
eq(Q.status(st, 'q1').line, 'لسه ما اتسألش', 'الحالة بتقول لسه ما اتسألش');

/* ٢) فشل واحد أو اتنين مش كفاية */
Q.log(st, 'q1', 'unclear');
Q.log(st, 'q1', 'skipped');
eq(Q.isActive(st, 'q1'), true, 'فشلين لسه مش متقاعد');
eq(Q.status(st, 'q1').fails, 2, 'فشلين محسوبين');

/* ٣) تالت فشل = تقاعد */
const r = Q.log(st, 'q1', 'unclear');
eq(r.retired, true, 'تالت فشل بيتقاعد');
eq(Q.isActive(st, 'q1'), false, 'السؤال خرج من الأسئلة');
ok(Q.status(st, 'q1').reason.indexOf('فشل') >= 0, 'السبب مكتوب بالعربي');

/* ٤) الشكوى المباشرة = تقاعد فوري */
Q.log(st, 'q2', 'answered');
Q.log(st, 'q2', 'complaint');
eq(Q.isActive(st, 'q2'), false, 'شكوى مباشرة بتقاعد على طول');
eq(Q.status(st, 'q2').reason, 'شكوى مباشرة من العميل', 'سبب الشكوى مكتوب');

/* ٥) الفلترة بتشيل المتقاعد */
const list = [{ id: 'q1' }, { id: 'q2' }, { id: 'q3' }];
eq(Q.filter(st, list).length, 1, 'الفلترة سابت سؤال واحد بس');
eq(Q.filter(st, list)[0].id, 'q3', 'السؤال الشغال هو q3');

/* ٦) نافذة آخر ٥: فشل قديم بيطلع من الحساب */
const st2 = {};
Q.log(st2, 'q4', 'unclear'); Q.log(st2, 'q4', 'unclear');
Q.log(st2, 'q4', 'answered'); Q.log(st2, 'q4', 'answered'); Q.log(st2, 'q4', 'answered');
eq(Q.isActive(st2, 'q4'), true, 'فشلين ثم ٣ نجاح: السؤال لسه شغال');
Q.log(st2, 'q4', 'unclear');   /* آخر ٥ بقوا: unclear, answered, answered, answered, unclear → ٢ فشل */
eq(Q.isActive(st2, 'q4'), true, 'لسه ٢ فشل في النافذة');
Q.log(st2, 'q4', 'unclear');   /* [a,a,u,u] → ٢ فشل */
eq(Q.isActive(st2, 'q4'), true, 'لسه فشلين في النافذة');
Q.log(st2, 'q4', 'unclear');   /* [a,u,u,u] → ٣ فشل */
eq(Q.isActive(st2, 'q4'), false, 'تالت فشل في النافذة بيتقاعد');

/* ٧) الرجوع بإيد محمّد بيسيب التاريخ */
Q.revive(st, 'q1');
eq(Q.isActive(st, 'q1'), true, 'السؤال رجع شغال');
eq(Q.status(st, 'q1').asked, 3, 'التاريخ محفوظ بعد الرجوع');

/* ٨) الملخص */
const sum = Q.summary(st);
ok(sum.line.indexOf('متقاعد') >= 0, 'الملخص بيقول عدد المتقاعدين');

/* ٩) نتيجة غلط بترفض */
eq(Q.log(st, 'q5', 'weird').ok, false, 'نتيجة غير معروفة بترفض');

console.log(pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
