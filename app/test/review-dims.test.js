/* review-dims.test.js — تغطية المحاور لكل عميل (analyzeClient).
   بيثبت عيب: مقارنة المحور بتقارن بادئة «q_process_» و«q_problem_»، وأسئلة المكتبة اسمها q_proc_ وq_prob_،
   فمحورين من ستة بيفضلوا دايمًا «صفر سؤال» وحالتهم «مش مقاس» مهما اتجاوبوا. */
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
const E = ctx.RakzaEngine;

const tpl = { sections: [{ id: 'a', questions: [
  { id: 'q_offer_price_vs', type: 'choice', required: true, q: 'السعر' },
  { id: 'q_team_who', type: 'choice', required: true, q: 'مين بيبيع' },
  { id: 'q_proc_win', type: 'choice', required: true, q: 'نسبة الفوز' },
  { id: 'q_prob_shape', type: 'choice', required: true, q: 'شكل المشكلة' },
  { id: 'q_money_target', type: 'choice', required: true, q: 'الهدف' },
  { id: 'q_buyer_who', type: 'choice', required: true, q: 'القرار' }
] }] };
const rec = { answers: { q_offer_price_vs: 'أغلى', q_team_who: 'أنا لوحدي', q_proc_win: '١ – ٢', q_prob_shape: 'مفيش عملاء جدد', q_money_target: 'مش محدد', q_buyer_who: 'مش واضح' } };
const a = E.analyzeClient(rec, tpl);
const zero = Object.keys(a.dimensions).filter(function (d) { return !a.dimensions[d].total; });
ok(zero.length === 0, 'محاور بتتسأل وبتتجاوب وبتطلع «صفر سؤال» (مش مقاس): ' + zero.join('، ') + ' — ' + JSON.stringify(zero.map(function (d) { return a.dimensions[d]; })));
ok(a.dimensions.process && a.dimensions.process.answered === 1, 'محور طريقة البيع مش شايف إجابة q_proc_win');
ok(a.dimensions.problem && a.dimensions.problem.answered === 1, 'محور المشكلة مش شايف إجابة q_prob_shape');

if (fail) { console.log('review-dims.test.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }
console.log('review-dims.test.js: ' + pass + ' تحقق');
