/* citations.test.js — كل حكم يقول مصدره أو يقول إنه من غير مصدر.
   القاعدة اللي الاختبار بيحرسها: مفيش إسناد بالتقريب — الحكم بياخد مصادير
   من إشارات نفس محوره بس، واللي مفيش له مطابقة بيفضل «من غير مصدر». */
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
['engine.js', 'rules.js', 'claim.js', 'citations.js', 'reports.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f });
});
const E = ctx.RakzaEngine, CITE = ctx.RakzaCitations, RP = ctx.RakzaReports, CLAIM = ctx.RakzaClaim;

const A = { q_prob_shape: 'مفيش عملاء جدد', q_prob_stage: 'السعر', q_offer_price_vs: 'أغلى',
  q_proc_followup_when: 'لما العميل يرد', q_buyer_concentration: 'أكثر من ٥٠٪', q_team_measure: 1,
  t_owner_repeat: 'أقل من ١٠٪', t_owner_source: 'ترشيح', rank_ten: '١ — الأقل فيهم', client_type: 'owner' };
const TXT = 'أنا ببيع مضخات للشركات الصغيرة وأنا لوحدي في الشغل. المشكلة إن المندوب بيسيب العميل بعد عرض السعر ومفيش متابعة. السعر أغلى من المنافس ومفيش فرق واضح. عندي ٣ عملاء وصفقة واحدة في الشهر.';
const DEF = { field: 'ببيع مضخات', experience: '٥ سنين', daily: 'بزور عملاء', size: '٣ عملاء', buyer: 'صاحب المصنع', evidence: {} };
const form = E.designForm(TXT, { definition: DEF, library: null, clientType: 'owner', perDimension: 2 });
const tpl = form.template;

/* مادة مرصد: جملة بتقول نفس كلام إشارة «السعر» بالحرف */
const EV = [{ id: 'job-1#3', ref: 'الدقيقة ٤:١٢', source: { type: 'video', url: 'https://ex.example/v', locator: { type: 'time', start: 252 } },
  text: 'سعرك أغلى من المنافس والتدريب لازم يبني القيمة' }];

const an = E.analyzeClient({ id: 'c', name: 'ن', answers: A }, tpl, EV);
ok(an.marsad && an.marsad.available === 1, 'مفيش مادة في التحليل: ' + JSON.stringify(an.marsad));
const sourced = (an.flags || []).filter(function (f) { return (f.sources || []).length; });
ok(sourced.length >= 1, 'مفيش ولا إشارة اتعلّق بها مصدر من المادة');

const idx = CITE.index(an);
ok(idx['job-1#3'] && idx['job-1#3'].url === 'https://ex.example/v', 'فهرس المصادر مابيرجّعش الرابط: ' + JSON.stringify(idx));
ok(idx['job-1#3'].ref === 'الدقيقة ٤:١٢', 'فهرس المصادر مابيرجّعش الموضع');

/* حكم على نفس محور الإشارة: بياخد المصدر */
const V = [
  { dim: 'offer', name: 'المنتج والسعر', headline: 'h', why: 'w', source: 'rackham1988', confidence: 2, evidence: [] },
  { dim: 'team', name: 'الفريق', headline: 'h2', why: 'w2', source: 'jordan2012', confidence: 2, evidence: [] }
];
const withCites = CITE.attach(V, an);
const offer = withCites.filter(function (v) { return v.dim === 'offer'; })[0];
const team = withCites.filter(function (v) { return v.dim === 'team'; })[0];
ok(offer.citations.length >= 1, 'الحكم على محور الإشارة ماخدش مصدر');
ok(offer.unsourced === false, 'حكم معاه مصدر متعلم إنه من غير مصدر');
ok(team.citations.length === 0 && team.unsourced === true, 'حكم على محور تاني خد مصدر مش بتاعه (إسناد بالتقريب)');

/* النص الداخلي: سطر المصدر + فهرس، واللي من غير مصدر بيتقال صريح */
const rep = RP.buildInternal({ id: 'c', name: 'عميل', answers: A }, { verdicts: V, conflicts: [], confirms: [], gaps: {}, fired: [], rulesTotal: 1, version: 'x', packDate: 'd' }, null, { at: '2026-12-17T00:00:00Z', analysis: an });
const txt = RP.internalText(rep);
ok(/المصادر من مرصد: ١/.test(txt), 'التقرير مابيقولش عدد مصادر الحكم: ' + txt.split('\n').filter(function (l) { return /مصدر/.test(l); }).join(' | ').slice(0, 300));
ok(txt.indexOf('[job-1#3]') >= 0, 'التقرير مابيعرضش id المصدر');
ok(txt.indexOf('https://ex.example/v') >= 0, 'التقرير مابيعرضش رابط المصدر');
ok(/من غير مصدر في مرصد/.test(txt), 'الحكم اللي من غير مصدر مابيتقالش صريح');
ok(/فهرس المصادر/.test(txt), 'مفيش فهرس مصادر في التقرير');

/* مفيش مادة خالص: كل حكم من غير مصدر، ومفيش فهرس */
const an0 = E.analyzeClient({ id: 'c', name: 'ن', answers: A }, tpl, []);
const rep0 = RP.buildInternal({ id: 'c', name: 'عميل', answers: A }, { verdicts: V, conflicts: [], confirms: [], gaps: {}, fired: [], rulesTotal: 1, version: 'x', packDate: 'd' }, null, { at: '2026-12-17T00:00:00Z', analysis: an0 });
const txt0 = RP.internalText(rep0);
ok((txt0.match(/من غير مصدر في مرصد/g) || []).length === 2, 'من غير مادة: مش كل حكم اتقال إنه من غير مصدر');
ok(txt0.indexOf('فهرس المصادر') < 0, 'من غير مادة: فيه فهرس مصادر');
ok(an0.marsad && an0.marsad.available === 0, 'من غير مادة: available مش ٠');

/* المادة المرفوضة عمرها ما بتبقى مصدر */
const rej = [{ id: 'job-9#1', ref: 'صفحة ٩', source: { type: 'book', url: 'https://ex.example/b' }, text: 'سعرك أغلى من المنافس والتدريب لازم يبني القيمة', rejected: true }];
const anR = E.analyzeClient({ id: 'c', name: 'ن', answers: A }, tpl, rej);
const idxR = CITE.index(anR);
ok(Object.keys(idxR).length === 0 || !idxR['job-9#1'], 'مادة مرفوضة اتحسبت مصدر');

/* الشاشة: التقرير الداخلي بياخد التحليل، والتحليل بيتسجل بعد الربط */
const ui = fs.readFileSync(path.join(UI, 'ui.js'), 'utf8');
ok(ui.indexOf('window.__lastAnalysis = a;') >= 0, 'التحليل مابيتسجلش للشاشة');
ok(ui.indexOf('analysis: window.__lastAnalysis || null') >= 0, 'التقرير الداخلي مابياخدش التحليل');
ok(fs.readFileSync(path.join(UI, 'index.html'), 'utf8').indexOf('citations.js') >= 0, 'citations.js مش محمّل في الصفحة');
/* ضغطة واحدة: كارت «مصادر الأرقام» بيعرض id المصدر وبيفتحه */
ok(ui.indexOf("data-cite-id") >= 0 && ui.indexOf("data-cite-open") >= 0, 'مفيش كارت مصادر بضغطة واحدة');
ok(ui.indexOf('افتح المصدر') >= 0, 'مفيش زرار يفتح المصدر');
ok(ui.indexOf('أحكام من غير مصدر في مرصد') >= 0, 'الأحكام اللي من غير مصدر مابتتقالش في الشاشة');

if (fail) { console.log('citations.test.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }
console.log('citations.test.js: ' + pass + ' تحقق');
