/* no-pricing.test.js — قرار ٢٤ ديسمبر: مفيش سعر في الأداة ولا في التقرير.
   اللي الاختبار بيحرسه:
   ١. ناتج الحساب مافيهوش سعر ولا سعر جلسة ولا سعر ساعة ولا سبب سعر.
   ٢. الخطة مافيهاش سعر.
   ٣. التقرير المرسوم والنص المصدَّر مافيهمش سطر سعر ولا كلمة جنيه.
   ٤. الحساب نفسه شغال: عدد الجلسات بيتحسب زي ما هو. */
'use strict';
const P = require('./_paths');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

const UI = P.uiDir;
const ctx = { console: { log() {}, error() {}, warn() {} } };
vm.createContext(ctx);
vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
['engine.js', 'rules.js', 'core.js', 'capability.js', 'training.js', 'planfile.js', 'history.js', 'claim.js', 'citations.js', 'reports.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f });
});
const C = ctx.RakzaCore, CAP = ctx.RakzaCapability, R = ctx.RakzaRules, TR = ctx.RakzaTraining, E = ctx.RakzaEngine, RP = ctx.RakzaReports;

/* مدخلات كاملة: كل مؤشر متقاس وله هدف، فالحساب بيمشي لآخره */
const ALL = [];
Object.keys(C.INDICATORS).forEach(function (cap) { (C.INDICATORS[cap] || []).forEach(function (ind) { ALL.push(ind.id); }); });
const points = {}, p = {};
ALL.forEach(function (id) { points[id] = 1; p[id] = 0.8; });
const rec = { points: points, p: p, settings: { sessionMinutes: 60, weeklyHours: 3 } };

/* ---------- ١) ناتج الحساب ---------- */
const out = CAP.compute(rec, {});
ok(out.ok === true, 'الحساب مامشيش على مدخلات كاملة: ' + out.reason);
ok(typeof out.totalSessions === 'number' && out.totalSessions > 0, 'عدد الجلسات اتأثر: ' + out.totalSessions);
['price', 'priceReason', 'unitPrice'].forEach(function (k) {
  ok(!(k in out), 'ناتج الحساب لسه فيه «' + k + '»: ' + JSON.stringify(out[k]));
});
const keys = Object.keys(out).join(',');
ok(!/price/i.test(keys), 'مفاتيح ناتج الحساب لسه فيها سعر: ' + keys);

/* ---------- ٢) الخطة ---------- */
const TXT = 'أنا ببيع مضخات للشركات الصغيرة وأنا لوحدي في الشغل. المشكلة إن المندوب بيسيب العميل بعد عرض السعر ومفيش متابعة. السعر أغلى من المنافس ومفيش فرق واضح. عندي ٣ عملاء وصفقة واحدة في الشهر.';
const form = E.designForm(TXT, { definition: { field: 'ببيع مضخات', experience: '٥ سنين', daily: 'بزور عملاء', size: '٣ عملاء', buyer: 'صاحب المصنع', evidence: {} }, library: null, clientType: 'owner', perDimension: 2 });
const tpl = form.template;
const answers = {};
tpl.sections.forEach(function (s) { (s.questions || []).forEach(function (q) { const o = q.options || []; if (o.length) answers[q.id] = o[Math.min(2, o.length - 1)]; }); });
const an = R.analyze(answers, { at: '2026-12-24T20:00:00.000Z' });
const plan = TR.buildPlan(an, answers, {});
['price', 'unitPrice', 'priceReason'].forEach(function (k) {
  ok(!(k in plan), 'الخطة لسه فيها «' + k + '»: ' + JSON.stringify(plan[k]));
});

/* ---------- ٣) التقرير: مفيش سطر سعر ---------- */
const recC = { id: 'c1', name: 'عميل', type: 'owner', answers: answers };
const cli = RP.buildClient(recC, an, plan, { at: '2026-12-24T20:00:00.000Z', template: tpl });
const html = RP.toHtml(cli, {});
const txtOut = RP.clientText(cli);
const internal = RP.toHtml(RP.buildInternal(recC, an, plan, { at: '2026-12-24T20:00:00.000Z' }), {});
const internalTxt = RP.internalText(RP.buildInternal(recC, an, plan, { at: '2026-12-24T20:00:00.000Z' }));
[['صفحة العميل', html], ['نص العميل', txtOut], ['التقرير الداخلي', internal], ['نص التقرير الداخلي', internalTxt]].forEach(function (pair) {
  const s = String(pair[1] || '');
  ok(s.length > 0, pair[0] + ' فاضي — الاختبار مش شغال');
  ok(s.indexOf('جنيه') < 0, pair[0] + ' لسه فيه «جنيه»');
  ok(s.indexOf('السعر مش محسوب') < 0, pair[0] + ' لسه فيه «السعر مش محسوب»');
  ok(s.indexOf('سعر الساعة') < 0, pair[0] + ' لسه فيه «سعر الساعة»');
  ok(!/^\s*السعر\s*:/m.test(s), pair[0] + ' لسه فيه سطر «السعر:»');
});
ok(!/price/i.test(Object.keys(cli.plan || {}).join(',')), 'خطة تقرير العميل لسه فيها سعر');

/* ---------- ٤) الدوال نفسها ماتشالتش: اللي بيستوردها مايتكسرش ---------- */
ok(typeof C.sessionPrice === 'function' && typeof C.planPrice === 'function', 'دوال السعر اتشالت من النواة (استيراد برّه هيتكسر)');
ok(!/price/i.test(CAP.compute.toString()), 'دالة الحساب نفسها لسه بتلمس السعر');
ok(!/price/i.test(CAP.rowsOf.toString()), 'بناء الصفوف لسه بيلمس السعر');

console.log((pass + fail) + ' فحص: ' + pass + ' عدّى، ' + fail + ' فشل');
if (fail) process.exit(1);
