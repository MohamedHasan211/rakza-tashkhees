/* اختبار عدّاد تبديل المدرب */
const P = require('./_paths');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ctx = { window: {}, console: console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(P.uiDir, 'trainers.js'), 'utf8'), ctx);
const T = ctx.window.RakzaTrainers;

let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) { pass++; } else { fail++; console.log('FAIL: ' + msg); } }
function eq(a, b, msg) { ok(a === b, msg + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }

const state = { trainers: [] };

/* ١) إضافة مدرب: لازم اسم */
eq(T.add(state, {}).ok, false, 'مدرب من غير اسم بيترفض');
eq(T.add(state, { name: 'حسن', specialties: ['offer'] }).ok, true, 'مدرب باسم بيتضاف');
const id = state.trainers[0].id;

/* ٢) تبديل من غير سبب بيترفض */
eq(T.recordSwitch(state, id, { at: '2026-12-10' }).ok, false, 'تبديل من غير سبب بيترفض');
eq(state.trainers[0].switches.length, 0, 'مفيش تبديل اتسجل');

/* ٣) تبديل بسبب بيتسجل */
eq(T.recordSwitch(state, id, { at: '2026-12-10', reason: 'العميل حس إنه مش فاهم عليه' }).ok, true, 'تبديل بسبب بيتسجل');
eq(state.trainers[0].switches.length, 1, 'تبديل واحد مسجل');
eq(T.isExcluded(state.trainers[0]), false, 'بعد تبديل واحد لسه بيترشح');

/* ٤) تبديل تاني: المدرب بيخرج من الترشيح */
T.recordSwitch(state, id, { at: '2026-12-12', reason: 'ماعرفش يمسك التعارض' });
eq(T.isExcluded(state.trainers[0]), true, 'بعد تبديلين المدرب مش بيترشح');
eq(T.candidates(state).length, 0, 'قايمة الترشيح فاضية');
eq(state.trainers[0].switches.length, 2, 'التاريخ محفوظ — مفيش حذف');

/* ٥) الترشيح حسب التخصص */
T.add(state, { name: 'سارة', specialties: ['process'] });
eq(T.candidates(state, 'process').length, 1, 'سارة بترشح لمبيعات المسار');
eq(T.candidates(state, 'team').length, 0, 'مفيش حد لتصميم التشغيل');

/* ٦) الملخص */
const sum = T.summary(state);
eq(sum.count, 2, 'مدربين اتنين');
eq(sum.excludedCount, 1, 'واحد مش بيترشح');
ok(sum.line.indexOf('مش بيترشح') >= 0, 'الملخص بيقول مين مش بيترشح');

/* ٧) الحالة بتقول السبب الأخير */
const st = T.status(state.trainers[0]);
eq(st.lastReason, 'ماعرفش يمسك التعارض', 'آخر سبب مكتوب');

console.log(pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
