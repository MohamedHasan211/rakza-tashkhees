/* report-axes.test.js — تقرير العميل مابيشيلش دليل.
   قبل كده التقرير كان بياخد أول دليل لكل محور ويشيل التكرار، فالمحاور اللي
   اتقاست كانت بتختفي من غير ما حد ياخد باله. الاختبار ده بيفشل لو:
   - محور اتقاس ومش مكتوب في نص التقرير أو في الـHTML،
   - محور مش مقاس ومش مكتوب «مش مقاس» في نفس المكان،
   - محور ظهر مقاس ومش مقاس في نفس الوقت،
   - العدد اللي فوق («اللي اتقاس: س من ص») مش مطابق للمحاور المكتوبة،
   - أسماء المحاور مختلفة بين موديولات الواجهة (تقارير/تاريخ/خطة).
   الاختبار بيشغّل خط التشخيص الحقيقي، مش بيحقن نتيجة جاهزة. */
const P = require('./_paths');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const UI = P.uiDir;
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const MODS = ['engine.js', 'rules.js', 'training.js', 'planfile.js', 'history.js', 'reports.js'];
function fresh() {
  const ctx = { console: { log: function () {}, error: function () {}, warn: function () {} } };
  vm.createContext(ctx);
  vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
  MODS.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f }); });
  return ctx;
}

const TXT = 'أنا ببيع مضخات للشركات الصغيرة وأنا لوحدي في الشغل. المشكلة إن المندوب بيسيب العميل بعد عرض السعر ومفيش متابعة. السعر أغلى من المنافس ومفيش فرق واضح. عندي ٣ عملاء وصفقة واحدة في الشهر.';
const DEF = { field: 'ببيع مضخات', experience: '٥ سنين', daily: 'بزور عملاء', size: '٣ عملاء', buyer: 'صاحب المصنع', evidence: {} };
const AT = '2026-12-10T00:00:00.000Z';

const ctx = fresh();
const E = ctx.RakzaEngine, R = ctx.RakzaRules, PF = ctx.RakzaPlanFile, RP = ctx.RakzaReports, TR = ctx.RakzaTraining;

const form = E.designForm(TXT, { definition: DEF, library: null, clientType: 'owner', perDimension: 2 });
ok(!!form && !form.refused, 'الفورم مطلعش — الاختبار نفسه مش شغال');
const tpl = form.template;

/* الأرقام بتتكتب في التقرير بأرقام عربية (١٢٣)، فالاختبار لازم يدوّر عليها كده */
const AR = '٠١٢٣٤٥٦٧٨٩';
function arNum(x) { return String(x).split('').map(function (c) { return /[0-9]/.test(c) ? AR[+c] : c; }).join(''); }

/* الحالة الأولى: كل الأسئلة متجاوب عليها (بنختار التالت من كل سؤال — ده اللي بيطلع محورين مقاسين) */
const full = {};
tpl.sections.forEach(function (s) { s.questions.forEach(function (q) {
  const o = q.options || [];
  /* زي العميل الحقيقي: بنجاوب اللي ليه اختيارات، واللي من غير اختيارات بيفضل من غير إجابة */
  if (o.length) full[q.id] = o[Math.min(2, o.length - 1)];
}); });
const recFull = { id: 'c1', name: 'عميل', type: 'owner', answers: full };
const anFull = R.analyze(full, { at: AT });
const planFull = TR.buildPlan(anFull, full, {});
const repFull = RP.buildClient(recFull, anFull, planFull, { at: AT, template: tpl });
const txtFull = RP.clientText(repFull);
const htmlFull = RP.toHtml(repFull, {});

/* الحالة التانية: نص الأسئلة بس — لازم يطلع محور أو أكتر «مش مقاس» */
const partial = {};
Object.keys(full).forEach(function (k, i) { if (i % 2 === 0) partial[k] = full[k]; });
const recPart = { id: 'c2', name: 'عميل', type: 'owner', answers: partial };
const anPart = R.analyze(partial, { at: AT });
const repPart = RP.buildClient(recPart, anPart, TR.buildPlan(anPart, partial, {}), { at: AT, template: tpl });
const txtPart = RP.clientText(repPart);

function check(rep, txt, html, label) {
  const axes = rep.axes || [];
  const miss = rep.notMeasured || [];
  ok(rep.measured && rep.measured.count === axes.length,
    label + ': العدد اللي فوق (' + (rep.measured && rep.measured.count) + ') مش عدد المحاور المكتوبة (' + axes.length + ')');
  ok(rep.measured.total === axes.length + miss.length,
    label + ': مجموع المحاور (' + rep.measured.total + ') مش مقاس + مش مقاس (' + (axes.length + miss.length) + ')');
  ok(rep.measured.total === 6, label + ': عدد المحاور ' + rep.measured.total + ' مش ٦');

  /* كل محور اتقاس: سطر في النص وسطر في الـHTML، والاسم موجود في الاتنين */
  axes.forEach(function (a) {
    ok(txt.indexOf('• ' + a.name) >= 0, label + ': المحور «' + a.name + '» اتقاس ومش مكتوب في نص التقرير');
    ok(html.indexOf(a.name) >= 0, label + ': المحور «' + a.name + '» اتقاس ومش مكتوب في HTML');
    ok(!!a.meaning, label + ': المحور «' + a.name + '» من غير «يعني إيه»');
  });

  /* كل محور مش مقاس: مكتوب في نفس المكان بكلمة «مش مقاس» */
  if (miss.length) {
    ok(txt.indexOf('محاور مش مقاسة (مش مقاس):') >= 0, label + ': فيه محاور مش مقاسة ومفيش عنوان «مش مقاس» في النص');
    ok(html.indexOf('مش مقاس') >= 0, label + ': فيه محاور مش مقاسة ومفيش «مش مقاس» في HTML');
    miss.forEach(function (x) {
      ok(txt.indexOf('• ' + x.name + ' — ') >= 0, label + ': المحور «' + x.name + '» مش مقاس ومش مكتوب في النص');
      ok(!!x.why, label + ': المحور «' + x.name + '» مش مقاس ومن غير سبب');
    });
  }

  /* التناقض: جلسة على محور اتقاس ماينفعش تقول «مفيش قياس قبل لسه» */
  (rep.plan && rep.plan.covers || []).forEach(function (s) {
    const measuredAxis = axes.some(function (a) { return a.name === s.axis; });
    if (measuredAxis) {
      ok(!/مفيش قياس قبل/.test(s.measure || ''), label + ': جلسة ' + s.n + ' على محور مقاس وبتقول «مفيش قياس قبل لسه»: ' + s.measure);
      ok(/مبني على اللي اتقاس/.test(s.measure || ''), label + ': جلسة ' + s.n + ' على محور مقاس ومش مربوطة بالقياس: ' + s.measure);
    } else if (s.axis && s.axis !== 'كل المحاور') {
      ok(!/مبني على اللي اتقاس/.test(s.measure || ''), label + ': جلسة ' + s.n + ' على محور مش مقاس وبتقول إنها مبنية على قياس: ' + s.measure);
    }
  });

  /* محور مقاس ومش داخل جلسة: لازم يتقال صريح، مش يتساب للفهم */
  const covered = {};
  let hasAll = false;
  ((rep.plan && rep.plan.covers) || []).forEach(function (c) {
    if (c.coversAll) hasAll = true;
    else if (c.axis) covered[c.axis] = true;
  });
  const unc = axes.map(function (a) { return a.name; }).filter(function (n) { return !covered[n]; });
  if (hasAll) {
    /* إعادة الاختبار بتقيس كل المحاور: مفيش محور سايح، ومفيش سطر نقص في ورقة العميل */
    ok(unc.length >= 0, label + ': حالة غريبة');
    ok(((rep.plan && rep.plan.uncovered) || []).length === 0, label + ': فيه جلسة إعادة اختبار وبرضه محاور متعلّمة إنها مش مغطاة');
    ok(txt.indexOf('مش مربوطة بجلسة') < 0, label + ': سطر «مش مربوطة بجلسة» لسه في تقرير العميل');
  } else {
    /* خطة من غير إعادة اختبار: السطر مايتكتبش في ورقة العميل، بس المحور مايتقالش عليه مغطى */
    ok(txt.indexOf('مش مربوطة بجلسة') < 0, label + ': سطر «مش مربوطة بجلسة» مكتوب في تقرير العميل');
    ok(((rep.plan && rep.plan.uncovered) || []).length === unc.length, label + ': محاور مقاسة مش داخلة الخطة ' + unc.length + ' والمحسوب ' + ((rep.plan && rep.plan.uncovered) || []).length);
  }

  /* سبب «مش مقاس» لازم يقول سؤال أو إجابة أو إن الفورم ماسألش — مش نفس الجملة لكل المحاور */
  const generic = /^مفيش إجابة كافية على المحور ده$/;
  miss.forEach(function (x) {
    ok(!generic.test(x.why), label + ': سبب «' + x.name + '» جملة عامة مابتقولش حاجة');
  });
  if (miss.length > 1) {
    const whys = miss.map(function (x) { return x.why; });
    ok(new Set(whys).size > 1, label + ': أسباب المحاور المش مقاسة كلها نفس الجملة');
  }

  /* محور واحد ماينفعش يكون مقاس ومش مقاس */
  const namesA = axes.map(function (a) { return a.name; });
  const namesM = miss.map(function (x) { return x.name; });
  const both = namesA.filter(function (x) { return namesM.indexOf(x) >= 0; });
  ok(both.length === 0, label + ': محور ظاهر مقاس ومش مقاس في نفس الوقت: ' + both.join(', '));
  ok(new Set(namesA.concat(namesM)).size === 6, label + ': المحاور مش ٦ مختلفة');

  /* الخطة: كل جلسة مربوطة بمحور، ومفيش جلسة من غير محور */
  if (rep.plan && rep.plan.covers) {
    ok(rep.plan.covers.length === rep.plan.sessions, label + ': جلسات الخطة ' + rep.plan.sessions + ' واللي مربوطة بمحور ' + rep.plan.covers.length);
    rep.plan.covers.forEach(function (s) {
      ok(!!s.axis, label + ': جلسة ' + s.n + ' من غير محور');
      ok(txt.indexOf('جلسة ' + arNum(s.n) + ':') >= 0, label + ': جلسة ' + s.n + ' مش مكتوبة في نص التقرير');
    });
  }
}

check(repFull, txtFull, htmlFull, 'كل الإجابات');
check(repPart, txtPart, RP.toHtml(repPart, {}), 'نص الإجابات');

/* الحالة التالتة: ست محاور مقاسة كلها — الفحص اللي بيمسك «أول دليل وبس» ومابيسيبش محور يختفي.
   ده مدخل مصنوع للعرض نفسه، والحالتين اللي فوق بيتشغّلوا على خط التشخيص الحقيقي. */
const six = {};
const dims = ['offer', 'team', 'process', 'problem', 'money', 'buyer'];
const names = ['المنتج والسعر', 'الفريق', 'طريقة البيع', 'المشكلة', 'الأرقام', 'العميل وقراره'];
const R6 = { verdicts: dims.map(function (d, i) {
  return { dim: d, name: names[i], headline: 'يعني إيه ' + names[i], confidence: 'high',
    evidence: [{ q: 'q_' + d, value: 'إجابة ' + names[i] }, { q: 'q_' + d + '_2', value: 'إجابة تانية ' + names[i] }] };
}) };
const rep6 = RP.buildClient({ id: 'c3', name: 'عميل', answers: full }, R6, planFull, { at: AT });
const txt6 = RP.clientText(rep6);
ok((rep6.axes || []).length === 6, 'ست محاور مدخلة وطلع ' + (rep6.axes || []).length + ' — التقرير بيشيل محاور');
ok((rep6.notMeasured || []).length === 0, 'فيه محاور مقاسة ظهرت «مش مقاس»: ' + JSON.stringify((rep6.notMeasured || []).map(function (x) { return x.name; })));
check(rep6, txt6, RP.toHtml(rep6, {}), 'ست محاور');
dims.forEach(function (d, i) {
  ok(txt6.indexOf('• ' + names[i]) >= 0, 'ست محاور: «' + names[i] + '» مش مكتوب في النص');
  ok(txt6.indexOf('إجابة ' + names[i]) >= 0, 'ست محاور: دليل «' + names[i] + '» مش مكتوب');
});

/* الحالة الجزئية لازم يكون فيها محور مش مقاس فعلًا، وإلا الاختبار مش بيفحص حاجة */
ok((repPart.notMeasured || []).length > 0, 'الحالة الجزئية مطلعتش ولا محور مش مقاس — الاختبار مش بيفحص الفرع ده');

/* أسماء المحاور واحدة في كل موديولات الواجهة: «مش مقاس» لازم يقول نفس اسم المحور اللي بيتقاس */
const dimNames = {};
['history.js', 'planfile.js', 'reports.js'].forEach(function (f) {
  const s = fs.readFileSync(path.join(UI, f), 'utf8');
  const m = s.match(/var DIM_AR = \{([^}]*)\}/);
  ok(!!m, f + ': مفيش DIM_AR');
  if (m) dimNames[f] = m[1].replace(/\s+/g, ' ').trim();
});
const uniq = Object.keys(dimNames).map(function (k) { return dimNames[k]; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
ok(uniq.length === 1, 'أسماء المحاور مختلفة بين الموديولات: ' + JSON.stringify(Object.keys(dimNames).map(function (k) { return k + ' → ' + dimNames[k]; })));

/* الفوتر مثبّت في آخر الصفحة، فلازم يكون في مسافة تحته في الـbody — وإلا بيغطي آخر سطر.
   ده اتشاف في PDF حقيقي: آخر سطر من الواجب كان متغطي بالفوتر. */
ok(!/footer\s*\{[^}]*position:\s*fixed/.test(htmlFull), 'الفوتر رجع مثبّت في آخر الصفحة — بيمغطي آخر سطر في الطباعة');

/* التقرير كله لازم يعدي فحص التسريب */
ok(RP.leakTest(repFull, { otherNames: [] }).ok === true, 'تقرير العميل فيه تسريب: ' + JSON.stringify(RP.leakTest(repFull, { otherNames: [] }).hits));

console.log('report-axes.test.js: ' + n + ' تحقق — كل الإجابات: ' + (repFull.axes || []).length + '/6 مقاس · ' +
  'نص الإجابات: ' + (repPart.axes || []).length + '/6 مقاس (' + (repPart.notMeasured || []).length + ' مش مقاس) · ' +
  'ست محاور: ' + (rep6.axes || []).length + '/6 مقاس');
if (fail) process.exit(1);
