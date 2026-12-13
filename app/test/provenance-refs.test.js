/* provenance-refs.test.js — كل سطر حكم بيتعرض لازم يكون معاه مرجع للإجابة اللي جابته.
   بيعدّ السطور كلها (أحكام، إشارات، أسئلة مرحلة تانية، أسئلة متابعة، بنود اختبار، بنود روست، تعارضات، تأكيدات)
   ويفشل لو سطر واحد طلع من غير مرجع، وبيسمّي السطر. */
'use strict';
const P = require('./_paths');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const UI = P.uiDir;
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

function fresh() {
  const ctx = { console: { log() {}, error() {}, warn() {} } };
  vm.createContext(ctx);
  vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
  ['library.js', 'purpose.js', 'definition.js', 'signals.js', 'engine.js', 'rules.js', 'training.js',
    'design.js', 'followq.js', 'synthesis.js', 'roast.js', 'test.js', 'gates.js'].forEach(function (f) {
      vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f });
    });
  return ctx;
}
const ctx = fresh();
const E = ctx.RakzaEngine, R = ctx.RakzaRules, T = ctx.RakzaTest, FQ = ctx.RakzaFollowQ, RO = ctx.RakzaRoast;

const CLIENTS = [
  { name: 'أ', answers: { q_offer_price_vs: 'أغلى', q_proc_followup_when: 'مفيش متابعة', q_proc_followup_who: 'مفيش حد', q_team_who: 'أنا لوحدي', q_prob_shape: 'مفيش عملاء جدد', q_money_target: 'مش محدد', q_buyer_concentration: 'عندي عميل واحد بس' } },
  { name: 'ب', answers: { q_offer_price_vs: 'أرخص', q_offer_objection: 'بقلل السعر', q_team_level: 'محترفين', q_team_turnover: 'أكثر من ٥', q_prob_shape: 'مفيش نظام خالص', q_buyer_who: 'مش واضح', q_money_margin: 'مش عارف', q_proc_win: '١ – ٢', learn_motivation_source: 'مديري', learn_obstacles: 'مفيش وقت' } }
];

function hasRef(x) { return !!(x && x.q && x.value !== undefined && x.value !== null && String(x.value).trim()); }

let lines = 0, missing = 0;
function count(okFlag, label) { lines++; if (!okFlag) { missing++; console.log('FAIL: سطر من غير مرجع: ' + label); } }

CLIENTS.forEach(function (C) {
  const answers = C.answers;
  const an = R.analyze(answers, { at: '2026-12-10T00:00:00.000Z' });
  const tpl = { version: 2, sections: [{ id: 's', title: 'أسئلة', questions: Object.keys(answers).map(function (k) {
    return { id: k, type: 'choice', q: 'سؤال ' + k, options: [answers[k], 'حاجة تانية'], required: true };
  }) }] };

  /* ١) الأحكام: كل حكم معاه إجابة مسجلة */
  (an.verdicts || []).forEach(function (v) {
    const ev = (v.evidence || []).filter(hasRef);
    count(ev.length > 0, 'حكم «' + v.dim + '» — ' + String(v.why).slice(0, 40));
    ev.forEach(function (e) {
      count(String(answers[e.q]) === String(e.value), 'حكم «' + v.dim + '» بيقتبس إجابة مش من إجابات العميل: ' + e.q + '=' + e.value);
    });
  });

  /* ٢) التعارضات والتأكيدات */
  (an.conflicts || []).forEach(function (c) {
    count((c.evidence || []).filter(hasRef).length >= 2, 'تعارض «' + c.id + '» من غير الإجابتين');
  });
  (an.confirms || []).forEach(function (c) {
    count((c.evidence || []).filter(hasRef).length >= 2, 'تأكيد «' + c.id + '» من غير الإجابتين');
  });

  /* ٣) الإشارات: كل إشارة معاها الإجابة اللي طلّعتها */
  const cl = E.analyzeClient({ answers: answers }, tpl);
  (cl.flags || []).forEach(function (f) {
    count(hasRef(f.from), 'إشارة «' + f.code + '» من غير إجابة');
    if (hasRef(f.from)) count(String(answers[f.from.q]) === String(f.from.value), 'إشارة «' + f.code + '» بتحيل لإجابة مش موجودة');
  });

  /* ٤) أسئلة المرحلة التانية: النص نفسه فيه اقتباس الإجابة */
  (E.designStage2({ answers: answers }, tpl) || []).forEach(function (q) {
    count(hasRef(q.from), 'سؤال مرحلة تانية «' + String(q.asks).slice(0, 40) + '» من غير مرجع');
    if (hasRef(q.from)) {
      count(String(q.question).indexOf('«' + q.from.value + '»') >= 0, 'سؤال مرحلة تانية من غير اقتباس في نصه');
      count(String(q.why).indexOf(String(q.from.value)) >= 0, 'سبب سؤال المرحلة التانية مش فيه الإجابة');
    }
  });

  /* ٥) أسئلة المتابعة: كل سؤال من جملة العميل، ومشاور عليها، وأقصر منها */
  const CLIENT_TEXT = 'المصاريف كانت حوالي ٨٠٪ من الدخل، بسبب عدم تنظيمي للمرتب. مفيش متابعة بعد عرض السعر.';
  (FQ.build({ texts: [CLIENT_TEXT] }) || []).forEach(function (q) {
    count(!!q.quote, 'سؤال متابعة «' + String(q.text).slice(0, 40) + '» من غير اقتباس');
    if (q.quote) count(String(q.text).indexOf('«' + q.quote + '»') >= 0 || (q.figure && String(q.text).indexOf(q.figure) >= 0),
      'سؤال متابعة مش بيشاور على كلام العميل');
    count(String(q.text).length < String(q.sentence).length, 'سؤال متابعة مش أقصر من جملة العميل');
  });

  /* ٦) بنود الاختبار */
  const ti = T.build(an);
  (ti.items || []).forEach(function (it) {
    count(hasRef(it.from), 'بند اختبار «' + String(it.q).slice(0, 40) + '» من غير مرجع');
    if (hasRef(it.from)) count(String(answers[it.from.q]) === String(it.from.value), 'بند اختبار بيحيل لإجابة مش موجودة');
  });

  /* ٧) بنود الروست */
  (RO.items({ analysis: an, synthesis: ctx.RakzaSynthesis.build(an), answers: answers }) || []).forEach(function (it) {
    count(hasRef(it.from), 'بند روست «' + it.kind + '» من غير مرجع');
    if (hasRef(it.from)) count(String(it.where).indexOf('«' + it.from.value + '»') >= 0, 'بند روست «' + it.kind + '» مكانه مش فيه اقتباس');
  });
});

ok(lines > 40, 'الاختبار شاف ' + lines + ' سطر بس — العدد قليل لدرجة إن الاختبار مش بيغطي الشاشات');
ok(missing === 0, missing + ' سطر حكم من غير مرجع للإجابة (من ' + lines + ')');

/* ٨) الواجهة نفسها بتطبع المرجع: مفيش سطر حكم بيتعرض من غير «من إجابتك» */
const uiSrc = fs.readFileSync(path.join(UI, 'ui.js'), 'utf8');
ok(uiSrc.indexOf('من إجابتك') >= 0, 'الواجهة مش بتطبع «من إجابتك» خالص');
ok((uiSrc.match(/من إجابتك/g) || []).length >= 3, 'الواجهة بتطبع المرجع في مكان واحد بس — الشاشات التانية من غير مرجع');

if (fail) { console.log('provenance-refs.test.js: ' + fail + ' فشل من ' + (n + fail)); process.exit(1); }
console.log('provenance-refs.test.js: ' + n + ' تحقق — ' + lines + ' سطر حكم، كلهم بمرجع');
