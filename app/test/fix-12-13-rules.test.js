/* fix-12-13-rules.test.js — تلاتة من عيوب المراجعة المستقلة على 1.2.41:
   #١٢: «فيه واقعة محددة» و«فريق محترف» و«المدى الرقمي محتاج يتبع نوع العميل» كانوا بيطلعوا عنوان حكم
        على عميل سليم، مع إنهم مش مشاكل.
   #١٣: اختيارين من خمسة في سؤال المشكلة («بنجيب ومانقفلش» و«بنخسر العملاء القدام») مالهمش قاعدة،
        فالعميل اللي بيقول واحد منهم بيطلع من غير حكم في محور المشكلة. */
'use strict';
const P = require('./_paths');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const UI = P.uiDir;
function fresh(mods) {
  const ctx = { console: { log: function () {}, error: function () {}, warn: function () {} } };
  vm.createContext(ctx);
  vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
  mods.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f }); });
  return ctx;
}
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

const c = fresh(['library.js', 'purpose.js', 'definition.js', 'signals.js', 'engine.js', 'rules.js']);
const R = c.RakzaRules, E = c.RakzaEngine;

/* ---------- #١٢ ---------- */
const POSITIVE_SIGNALS = ['فيه واقعة محددة', 'فريق محترف', 'المدى الرقمي محتاج يتبع نوع العميل'];
const clean = R.analyze({ q_prob_stage: 'آخر صفقة خسرتها', q_team_level: 'محترفين', q_money_revenue: 'أقل من ١٠٠ ألف جنيه' }, { at: 'x' });
const headlines = (clean.verdicts || []).map(function (v) { return v.headline; });
POSITIVE_SIGNALS.forEach(function (sig) {
  ok(headlines.indexOf(sig) < 0, '#١٢: «' + sig + '» طالع عنوان حكم على عميل سليم. الأحكام: ' + (headlines.join('، ') || 'مفيش'));
});
/* الإشارة نفسها لازم تفضل متسجلة كدليل — بس مش كحكم */
const firedIds = (clean.fired || []).map(function (f) { return f.id; });
['مشكلة ٣', 'فريق ٣', 'أرقام ٦'].forEach(function (id) {
  ok(firedIds.indexOf(id) >= 0, '#١٢: الإشارة ' + id + ' اختفت من الأدلة بدل ما تتحول لملاحظة: ' + firedIds.join('، '));
});
ok((clean.fired || []).filter(function (f) { return POSITIVE_SIGNALS.indexOf(f.signal) >= 0; }).every(function (f) { return f.positive === true; }),
  '#١٢: العلم الإيجابي مش واصل مع الإشارة، ففلتر الحكم مش شايفه');
/* الحكم الحقيقي لازم يفضل يطلع */
const bad = R.analyze({ q_prob_shape: 'مفيش عملاء جدد' }, { at: 'x' });
ok((bad.verdicts || []).length > 0, '#١٢: عميل عنده مشكلة حقيقية طلع من غير حكم');

/* ---------- #١٣ ---------- */
const form = E.designForm('أنا ببيع مضخات للشركات الصغيرة وأنا لوحدي في الشغل. المشكلة إن المندوب بيسيب العميل بعد عرض السعر ومفيش متابعة. السعر أغلى من المنافس ومفيش فرق واضح. عندي ٣ عملاء وصفقة واحدة في الشهر.', { definition: { field: 'ببيع مضخات', experience: '٥ سنين', daily: 'بزور عملاء', size: '٣ عملاء', buyer: 'صاحب المصنع', evidence: {} }, library: null, clientType: 'owner', perDimension: 2 });
ok(form && form.template, '#١٣: الفورم ماتعملش أصلاً');
const probQ = ((form.template.sections || []).reduce(function (a, s) { return a.concat(s.questions || []); }, []).filter(function (q) { return q.id === 'q_prob_shape'; })[0]) || null;
ok(!!probQ, '#١٣: سؤال المشكلة مش في الفورم');
(probQ ? probQ.options : []).forEach(function (opt) {
  const a = R.analyze({ q_prob_shape: opt }, { at: 'x' });
  const mine = (a.fired || []).filter(function (f) { return f.dim === 'problem'; });
  ok(mine.length > 0, '#١٣: اختيار «' + opt + '» في سؤال المشكلة مالوش أي قاعدة — العميل بيطلع من غير حكم في محور المشكلة');
});

if (fail) { console.log('fix-12-13-rules.test.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }
console.log('fix-12-13-rules.test.js: ' + pass + ' تحقق');
