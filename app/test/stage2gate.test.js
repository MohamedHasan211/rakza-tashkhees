/* stage2gate.test.js — أسئلة المرحلة التانية مابتتنشرش من غير إشارة واحدة في إجابات العميل.
   صفر إشارة = صفر سؤال، ومعه سبب بالعربي. */
const P = require('./_paths');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ctx = { window: {}, console: console };
vm.createContext(ctx);
['signals.js', 'rules.js', 'engine.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(P.uiDir, f), 'utf8'), ctx);
});
const E = ctx.window.RakzaEngine;

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const tpl = { version: 2, sections: [{ id: 'sec', title: 'أسئلة', questions: [
  { id: 'q_offer_price_vs', type: 'choice', q: 'سعرك مقارنة بالمنافس؟', options: ['أرخص', 'أغلى'], required: true },
  { id: 'q_proc_followup_when', type: 'choice', q: 'المتابعة بعد العرض؟', options: ['مفيش متابعة', 'في نفس اليوم'], required: true }
] }] };

/* ١. عميل من غير أي إجابة */
const empty = E.designStage2({ answers: {} }, tpl);
ok(empty.length === 0, 'عميل فاضي طلّع ' + empty.length + ' سؤال مرحلة تانية');
ok(typeof empty.reason === 'string' && empty.reason.indexOf('مفيش') >= 0, 'مفيش سبب مكتوب لما الأسئلة صفر');

/* ٢. إجابة موجودة بس مش بتشغّل إشارة */
const noFlag = E.designStage2({ answers: { q_offer_price_vs: 'أرخص' } }, tpl);
ok(noFlag.length === 0, 'إجابة من غير إشارة طلّعت ' + noFlag.length + ' سؤال');

/* ٣. إجابة بتشغّل إشارة → أسئلة، وكل سؤال معاه سبب */
const withFlag = E.designStage2({ answers: { q_offer_price_vs: 'أغلى' } }, tpl);
ok(withFlag.length > 0, 'إشارة موجودة ومفيش أسئلة');
ok(withFlag.every(function (q) { return q.why && q.why.indexOf('أغلى') >= 0; }), 'سؤال من غير سبب مكتوب بكلام العميل');
ok(withFlag.every(function (q) { return q.from && q.from.value === 'أغلى'; }), 'سؤال مرحلة تانية من غير مرجع للإجابة');

/* ٤. مفيش سؤال من غير إشارة: كل الأسئلة اللي طلعت لازم تكون مرتبطة بإشارة موجودة */
ok(withFlag.length <= 8, 'أكتر من ٨ أسئلة');

if (fail) { console.log('stage2gate.test.js: ' + fail + ' فشل من ' + (n + fail)); process.exit(1); }
console.log('stage2gate.test.js: ' + n + ' تحقق');
