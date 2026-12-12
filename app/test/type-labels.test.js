/* type-labels.test.js — اسم نوع العميل مايطلعش رمز داخلي أبدًا.
   العيب اللي حصل: طبعة الفورم طلّعت «owner» كاختيار وحيد في سؤال «نوع العميل»
   لما مكتبة الأنواع مكانتش محمّلة. ورقة بتوصل لعميل ومكتوب فيها رمز = تطبيق مكسور.
   الاختبار بيمسك حاجتين: الاحتياطي عربي دايمًا، وإنه مطابق للمكتبة (مفيش انحراف). */
const P = require('./_paths');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

function fresh(mods) {
  const ctx = { console: { log() {}, error() {}, warn() {} } };
  vm.createContext(ctx);
  vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
  mods.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(P.uiDir, f), 'utf8'), ctx, { filename: f }); });
  return ctx;
}
const DEF = { field: 'ببيع مضخات', experience: '٥ سنين', daily: 'بزور عملاء', size: '٣ عملاء', buyer: 'صاحب المصنع', evidence: {} };
const TXT = 'أنا ببيع مضخات للشركات الصغيرة وأنا لوحدي في الشغل. المشكلة إن المندوب بيسيب العميل بعد عرض السعر ومفيش متابعة.';
const BARE = /^[a-z][a-z0-9_.-]*$/;

/* من غير مكتبة: لازم يطلع عربي */
const noLib = fresh(['engine.js', 'rules.js']);
['owner', 'freelance', 'prelaunch', 'small', 'large'].forEach(function (t) {
  const out = noLib.RakzaEngine.designForm(TXT, { definition: DEF, library: null, clientType: t, perDimension: 2 });
  ok(!out.refused, 'فورم بلا مكتبة اترفض لنوع ' + t + ': ' + (out.reason || ''));
  const q = (out.template.sections.reduce(function (a, s) { return a.concat(s.questions); }, [])).filter(function (x) { return x.id === 'client_type'; })[0];
  ok(!!q, 'مفيش سؤال نوع العميل في الفورم (' + t + ')');
  const label = q.options && q.options[0];
  ok(!!label && !BARE.test(String(label)), 'نوع العميل طلع برمز داخلي «' + label + '» للنوع ' + t);
  ok(/[\u0600-\u06FF]/.test(String(label)), 'اسم نوع العميل مش عربي: ' + label);
});

/* ومع المكتبة: نفس الأسماء بالحرف (مفيش نسختين مختلفتين من الاسم) */
const withLib = fresh(['library.js', 'engine.js', 'rules.js']);
const LIB = withLib.RakzaLib.TYPE_BY_ID;
Object.keys(LIB).forEach(function (id) {
  const out = withLib.RakzaEngine.designForm(TXT, { definition: DEF, library: null, clientType: id, perDimension: 2 });
  const q = (out.template.sections.reduce(function (a, s) { return a.concat(s.questions); }, [])).filter(function (x) { return x.id === 'client_type'; })[0];
  ok(q && q.options[0] === LIB[id].name, 'اسم النوع «' + id + '» مختلف بين المكتبة والاحتياطي: ' + (q && q.options[0]) + ' ≠ ' + LIB[id].name);
});

console.log('type-labels.test.js: ' + n + ' تحقق');
if (fail) process.exit(1);
