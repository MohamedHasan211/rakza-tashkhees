/* review-confidence.test.js — درجة الثقة اللي بتتعرض للعميل.
   بيثبت عيوب:
   (١) أي تعارض في أي محور بينقص الثقة من كل المحاور، حتى المحاور اللي مالها علاقة.
   (٢) التأكيدات (CONFIRMS) محسوبة في متغير ومش مستخدمة — مالهاش أي أثر على الثقة.
   (٣) الثقة = خطورة أقوى إشارة، وده مش ثقة: قاعدة خطورتها ٣ بتطلع «٣ من ٣» حتى لو دليلها إجابة واحدة.
   (الملاحظة ٣ مسجّلة في التقرير كملاحظة تصميم، مش كاختبار فاشل.) */
const fs = require('fs'), vm = require('vm'), path = require('path');
const P = require('./_paths'); const UI = P.uiDir;
function fresh(mods) {
  const ctx = { console: { log: function () {}, error: function () {}, warn: function () {} } };
  const store = {};
  ctx.localStorage = { getItem: function (k) { return store[k] === undefined ? null : store[k]; }, setItem: function (k, v) { store[k] = String(v); }, removeItem: function (k) { delete store[k]; } };
  vm.createContext(ctx);
  vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
  mods.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f }); });
  return ctx;
}
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }
const ctx = fresh(['library.js', 'purpose.js', 'definition.js', 'signals.js', 'engine.js', 'rules.js']);
const R = ctx.RakzaRules;
function conf(answers) {
  const v = R.analyze(answers, { at: 'x' }).verdicts;
  const out = {};
  v.forEach(function (x) { out[x.dim] = x.confidence; });
  return out;
}
/* عميل مشكلته في المتابعة بس (محور طريقة البيع، قاعدة خطورتها ٣) */
const base = { q_proc_followup_when: 'مفيش متابعة' };
/* نفس العميل، وزوّدنا إجابتين في محورين تانيين بيعملوا «تناقض ٣» (هامش رقيق + خصم) */
const withConflict = { q_proc_followup_when: 'مفيش متابعة', q_money_margin: 'أقل من ١٠٪', q_offer_objection: 'بقلل السعر' };
const c1 = conf(base), c2 = conf(withConflict);
ok(c1.process !== undefined, 'مفيش حكم على محور طريقة البيع في الحالة الأساسية');
ok(c1.process === c2.process,
  'تعارض في محورين تانيين (الهامش والخصم) نقّص ثقة محور طريقة البيع من ' + c1.process + ' لـ ' + c2.process + ' — محور مالوش علاقة بالتعارض');

/* التأكيد لازم يفرق: نفس المحور، مرة بإشارة واحدة ومرة بإشارتين بيقولوا نفس الحاجة */
const oneSignal = conf({ q_prob_shape: 'بنقفل بسعر قليل' });
const withConfirm = conf({ q_prob_shape: 'بنقفل بسعر قليل', q_offer_price_vs: 'أرخص' });
ok(R.analyze({ q_prob_shape: 'بنقفل بسعر قليل', q_offer_price_vs: 'أرخص' }, { at: 'x' }).confirms.length > 0, 'تأكيد ١ مش بيشتغل أصلًا');
ok(withConfirm.problem > oneSignal.problem,
  'التأكيد مش بيفرق في الثقة: محور المشكلة ' + oneSignal.problem + ' بإشارة واحدة، و' + withConfirm.problem + ' بعد ما اتأكدت بإشارة تانية (CONFIRMS محسوبة ومش مستخدمة)');

if (fail) { console.log('review-confidence.test.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }
console.log('review-confidence.test.js: ' + pass + ' تحقق');
