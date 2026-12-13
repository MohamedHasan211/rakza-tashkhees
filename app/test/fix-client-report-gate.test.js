/* fix-client-report-gate.test.js — سطر السعر بيتشال من نسخة العميل، مش بيوقف التقرير.
   قرار محمد (١٣ ديسمبر ٢٠٢٦): سطر السعر يتشال من اللي بيشوفه العميل زي إجابة المبيعات،
   وباقي التقرير يمشي. القاعدة نفسها في البوابة زي ما هي، والنص الداخلي مش من هنا. */
'use strict';
const P = require('./_paths');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const UI = P.uiDir;
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

const ctx = { console: { log: function () {}, error: function () {}, warn: function () {} } };
vm.createContext(ctx);
vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
['engine.js', 'rules.js', 'training.js', 'planfile.js', 'reports.js', 'crossing.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f });
});
const E = ctx.RakzaEngine, R = ctx.RakzaRules, TR = ctx.RakzaTraining, RP = ctx.RakzaReports, C = ctx.RakzaCrossing;

const TXT = 'أنا ببيع مضخات للشركات الصغيرة وأنا لوحدي في الشغل. المشكلة إن المندوب بيسيب العميل بعد عرض السعر ومفيش متابعة. السعر أغلى من المنافس ومفيش فرق واضح. عندي ٣ عملاء وصفقة واحدة في الشهر.';
const DEF = { field: 'ببيع مضخات', experience: '٥ سنين', daily: 'بزور عملاء', size: '٣ عملاء', buyer: 'صاحب المصنع', evidence: {} };
const AT = '2026-12-12T10:00:00.000Z';
const tpl = E.designForm(TXT, { definition: DEF, library: null, clientType: 'owner', perDimension: 2 }).template;

const BASE = {
  rank_ten: '١ — الأقل فيهم', client_type: 'owner', c_hours_week: 'أقل من ساعتين', c_session_len: '٦٠ دقيقة',
  c_time_of_day: 'صباح', c_deadline: 'أسبوعين', c_trainer_temper: 'صبور', c_trainer_style: 'أمثلة من شغلي',
  c_trainer_gender: 'راجل', t_owner_repeat: 'أقل من ١٠٪', t_owner_source: 'ترشيح',
  q_proc_followup_who: 'أنا', q_proc_followup_when: 'لما العميل يرد', q_offer_price_vs: 'أرخص',
  q_offer_sentence: 'أيوه في جملة', q_team_measure: 1, q_buyer_concentration: 'أكثر من ٥٠٪',
  q_prob_shape: 'مفيش عملاء جدد', q_prob_stage: 'السعر'
};

function build(extra) {
  const answers = Object.assign({}, BASE, extra || {});
  const rec = { id: 'c1', name: 'شركة النور', type: 'owner', answers: answers, definition: DEF };
  const an = R.analyze(answers, { at: AT, bands: tpl.bands || {} });
  const plan = TR.buildPlan(an, answers, {});
  return { cli: RP.buildClient(rec, an, plan, { at: AT, template: tpl }), int: RP.buildInternal(rec, an, plan, { at: AT, template: tpl }) };
}

/* سطر السعر بيتشال، والتقرير بيمشي — مش بيوقف التسليم */
const b = build({ q_goal: 'السعر: يتحدد بعد الجلسة' });
ok(RP.clientText(b.cli) !== '', 'سطر السعر: التقرير اتوقف بدل ما السطر يتشال');
ok(RP.clientText(b.cli).indexOf('السعر:') < 0, 'سطر السعر لسه في نص تقرير العميل');
ok(RP.toHtml(b.cli).indexOf('السعر:') < 0, 'سطر السعر لسه في HTML الـPDF');
ok(RP.clientText(b.cli).length > 500, 'سطر السعر: باقي التقرير اتشال معاه');
ok(C.cross('client-report', RP.toHtml(b.cli)).ok === true, 'سطر السعر: الـHTML لسه بيتوقف');

/* جملة فيها كلمة سعر ومش سطر سعر: بتفضل زي ما هي */
const b2 = build({ q_goal: 'العميل بيقول إن السعر عالي ومفيش فرق واضح' });
ok(RP.clientText(b2.cli).indexOf('السعر عالي') >= 0, 'جملة فيها كلمة سعر اتشالت بالغلط');

/* الداخلي بيفضل فيه سطر السعر زي ما هو — التشييل على نسخة العميل بس */
ok(b.int.goal === 'السعر: يتحدد بعد الجلسة', 'سطر السعر اتشال من كائن التقرير الداخلي كمان: ' + JSON.stringify(b.int.goal));

/* مصطلح داخلي في عنوان حكم (هامش): السطر بيتشال من نسخة العميل، والتقرير بيكمّل */
const b4 = build({ q_money_margin: 'مش عارف' });
ok(RP.clientText(b4.cli) !== '', 'عنوان فيه «هامش» وقّف التقرير كله بدل ما السطر يتشال');
ok(RP.clientText(b4.cli).indexOf('هامش') < 0, 'المصطلح الداخلي لسه في نص العميل');
ok(RP.toHtml(b4.cli).indexOf('هامش') < 0, 'المصطلح الداخلي لسه في HTML العميل');
ok(C.cross('client-report', RP.toHtml(b4.cli)).ok === true, 'HTML العميل لسه بيتوقف بعد شيل المصطلح');
ok(RP.internalText(b4.int).indexOf('هامش') >= 0, 'المصطلح الداخلي اتشال من التقرير الداخلي كمان');

if (fail) { console.log('fix-client-report-gate.test.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }
console.log('fix-client-report-gate.test.js: ' + pass + ' تحقق');
