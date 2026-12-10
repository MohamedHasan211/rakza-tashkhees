/* determinism.test.js — نفس الفويس نوت = نفس الأسئلة، حرف بحرف.
   خط التشخيص كامل بيتشغّل مرتين على نفس المدخل، والتالت على نفس المدخل بترتيب أسئلة مختلف.
   المقارنة عميقة على الناتج كله من غير أي تطبيع. لو اختلف أي حقل، الاختبار بيفشل ويسمّي الحقل.
   الحقلين الوحيدين اللي بيعتمدوا على الساعة هما معرّف الاختبار ووقت إنشائه، وبيتبعتوا ثابتين من هنا. */
const P = require('./_paths');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const UI = P.uiDir;
const MODS = ['library.js', 'purpose.js', 'definition.js', 'signals.js', 'engine.js', 'rules.js',
  'training.js', 'design.js', 'planfile.js', 'bench.js', 'followq.js', 'synthesis.js', 'roast.js',
  'reports.js', 'test.js', 'posts.js', 'qlog.js', 'progress.js', 'history.js'];
const AT = '2026-12-10T00:00:00.000Z';
const TXT = 'أنا ببيع مضخات للشركات الصغيرة وأنا لوحدي في الشغل. المشكلة إن المندوب بيسيب العميل بعد عرض السعر ومفيش متابعة. السعر أغلى من المنافس ومفيش فرق واضح. عندي ٣ عملاء وصفقة واحدة في الشهر.';
const DEF = { field: 'ببيع مضخات', experience: '٥ سنين', daily: 'بزور عملاء', size: '٣ عملاء', buyer: 'صاحب المصنع', evidence: {} };

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

function fresh() {
  const ctx = { console: { log: function () {}, error: function () {}, warn: function () {} } };
  vm.createContext(ctx);
  vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
  MODS.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f }); });
  return ctx;
}

function run(ctx, reverseOrder) {
  const E = ctx.RakzaEngine, R = ctx.RakzaRules, PF = ctx.RakzaPlanFile, RP = ctx.RakzaReports;
  const out = {};
  const form = E.designForm(TXT, { definition: DEF, library: null, clientType: 'owner', perDimension: 2 });
  const tpl = form.template;
  out.qids = tpl.sections.reduce(function (a, s) { return a.concat(s.questions.map(function (q) { return q.id; })); }, []);
  out.picked = tpl.sections.reduce(function (a, s) { return a.concat(s.questions.map(function (q) { return [q.id, q.pickedBy || null, q.pickedScore || 0]; })); }, []);
  let list = [];
  tpl.sections.forEach(function (s) { s.questions.forEach(function (q) { list.push(q); }); });
  if (reverseOrder) list = list.slice().reverse();
  const answers = {};
  list.forEach(function (q) { answers[q.id] = (q.options && q.options.length) ? q.options[0] : 'نص'; });
  const rec = { id: 'c1', name: 'عميل', type: 'owner', answers: answers };
  const an = R.analyze(answers, { at: AT });
  out.verdicts = (an.verdicts || []).map(function (v) { return [v.dim, v.headline, v.confidence]; });
  out.conflicts = an.conflicts;
  out.flags = E.analyzeClient(rec, tpl).flags.map(function (f) { return f.code; });
  out.stage2 = (E.designStage2(rec, tpl) || []).map(function (x) { return x.question; });
  const plan = PF.build(an, answers, { settings: { planMoney: { traineeHour: 500, trainerCap: 200, mode: 'fixed' } }, at: AT });
  out.plan = (plan.tracks || []).map(function (t) { return [t.id, t.days, t.totalHours, t.price, t.margin]; });
  const planR = ctx.RakzaTraining.buildPlan(an, answers, {});
  out.client = RP.buildClient(rec, an, planR, { at: AT });
  out.internal = RP.buildInternal(rec, an, planR, {});
  out.test = ctx.RakzaTest.build(an, { id: 't-fixed', at: AT });
  out.followq = (ctx.RakzaFollowQ.build({ verdicts: an.verdicts }) || []).map(function (x) { return x.text; });
  out.posts = ctx.RakzaPosts.build({ analyses: [{ rec: rec, analysis: an }] });
  out.roast = ctx.RakzaRoast.items({ analysis: an });
  out.synthesis = ctx.RakzaSynthesis.build(an);
  return out;
}

/* مقارنة عميقة من غير تطبيع، وبترجّع مسار أول اختلاف */
function diff(a, b, at) {
  at = at || '';
  if (typeof a !== typeof b) return at + ' (نوع مختلف: ' + typeof a + ' ≠ ' + typeof b + ')';
  if (a && typeof a === 'object') {
    const ka = Object.keys(a), kb = Object.keys(b || {});
    if (ka.join('|') !== kb.join('|')) return at + ' (مفاتيح مختلفة: ' + ka.join(',') + ' ≠ ' + kb.join(',') + ')';
    for (let i = 0; i < ka.length; i++) {
      const d = diff(a[ka[i]], b[ka[i]], at + '.' + ka[i]);
      if (d) return d;
    }
    return null;
  }
  return a === b ? null : (at + ': ' + JSON.stringify(a) + ' ≠ ' + JSON.stringify(b));
}

const A = run(fresh(), false);
const B = run(fresh(), false);
const C = run(fresh(), true);

ok(A.qids.length > 0, 'خط التشخيص ماولّدش أسئلة أصلًا');
const d1 = diff(A, B);
ok(!d1, 'نفس المدخل مرتين طلّع ناتج مختلف عند: ' + d1);
const d2 = diff(A, C);
ok(!d2, 'نفس المدخل بترتيب أسئلة مختلف طلّع ناتج مختلف عند: ' + d2);
ok(JSON.stringify(A.qids) === JSON.stringify(C.qids), 'ترتيب الأسئلة المختارة اتغيّر مع ترتيب الإدخال');
ok(JSON.stringify(A.test.items) === JSON.stringify(C.test.items), 'أسئلة الاختبار اتغيّرت مع ترتيب الإدخال');

if (fail) { console.log('determinism.test.js: ' + fail + ' فشل من ' + (n + fail)); process.exit(1); }
console.log('determinism.test.js: ' + n + ' تحقق — ناتج متطابق في التلات تشغيلات (' + A.qids.length + ' سؤال)');
