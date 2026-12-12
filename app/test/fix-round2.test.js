/* fix-round2.test.js — سبع حاجات من حكم المراجع المستقل على الدفعة التانية:
   #٤ قواعد القياس كانت بتدور على نص اختيار مش موجود في كل فورم · #١٩ «مليون ونص» و«مليونين»
   · #٢٦ تحليل ٣ مش تحليل تالت · #٢٨ تعديل نص السؤال بيتمسح مع تغيير النوع · #٢٩ عميل بتليفون
   بيتكتب فوقه · N2 حدود المدى ناقصة في تلات أماكن · N3 تصميم محفوظ من غير signals بيوقع الشاشة. */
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
const E = c.RakzaEngine, R = c.RakzaRules;
const uiSrc = fs.readFileSync(path.join(UI, 'ui.js'), 'utf8');

/* كلام فيه محاور كلها — عشان كل سؤال في البنك يطلع في فورم نوعه */
const TXT = 'أنا ببيع مضخات وخدمات للشركات الصغيرة وأنا لوحدي في الشغل ومفيش فريق ومفيش مندوبين وعدد اللي بيبيعوا قليل. المشكلة إن المندوب بيسيب العميل بعد عرض السعر ومفيش متابعة ومفيش نظام خالص وبنخسر العملاء القدام. السعر أغلى من المنافس ومفيش فرق واضح والعميل بيقول غالي وبقلل السعر. عندي ٣ عملاء وصفقة واحدة في الشهر ونسبة الإغلاق قليلة والدورة طويلة والترشيح قليل والتحصيل بطيء. التدريب مرة واحدة ومفيش قياس. القرار مش واضح ومحتاج موافقة من فوق وفي تأخير في الإجراءات ومفيش ثقة. الإيراد والهامش والتكلفة والمصاريف والأرباح مش معروفة ومفيش هدف رقمي. الفريق مبتدئين ومحترفين وسايبين وبيتبدلوا كتير.';
const DEF = { field: 'ببيع مضخات', experience: '٥ سنين', daily: 'بزور عملاء', size: '٣ عملاء', buyer: 'صاحب المصنع', evidence: {} };
const TYPES = ['owner', 'freelance', 'prelaunch', 'small', 'large'];

/* ---------- #٤: كل قاعدة قياس بتشتغل من أول مدى حقيقي في الفورم بتاع نوعها ---------- */
const measure = R.RULES.filter(function (r) { return String(r.id).indexOf('قياس ') === 0; });
ok(measure.length >= 20, '#٤: قواعد القياس مش موجودة (' + measure.length + ')');
let firedAnywhere = 0;
const neverFires = [];
measure.forEach(function (r) {
  const qid = (r.when || [])[0] && r.when[0].q;
  let fired = false, seen = false;
  TYPES.forEach(function (t) {
    const f = E.designForm(TXT, { definition: DEF, library: null, clientType: t, perDimension: 50 });
    if (!f || !f.template) return;
    const bands = f.template.bands || {};
    let opts = [];
    (f.template.sections || []).forEach(function (sec) {
      (sec.questions || []).forEach(function (q) { if (q.id === qid && !opts.length) opts = q.options || []; });
    });
    if (!opts.length) return;
    seen = true;
    /* أول اختيار في السؤال = أسوأ إجابة (المدى مرتّب من الأقل للأعلى) */
    const ans = {}; ans[qid] = opts[0];
    const ids = R.analyze(ans, { at: 'x', bands: bands }).fired.map(function (x) { return x.id; });
    if (ids.indexOf(r.id) >= 0) fired = true;
  });
  if (fired) firedAnywhere++;
  else neverFires.push(r.id + (seen ? ' (السؤال موجود والقاعدة ماشتغلتش)' : ' (السؤال مش في أي فورم)'));
});
ok(neverFires.length === 0, '#٤: قواعد قياس مابتشتغلش من أول مدى حقيقي: ' + neverFires.join('، '));
ok(firedAnywhere === measure.length, '#٤: ' + (measure.length - firedAnywhere) + ' قاعدة قياس مش بتشتغل');

/* ---------- #١٩ ---------- */
[['مليون ونص', 1500000], ['مليونين', 2000000], ['نص مليون', 500000], ['ألفين', 2000], ['١.٥ مليون', 1500000], ['٣٠ ألف', 30000]].forEach(function (pair) {
  const got = E.spokenNumbers(pair[0]);
  ok(got.length === 1 && got[0] === pair[1], '#١٩: «' + pair[0] + '» طلعت ' + JSON.stringify(got) + ' بدل [' + pair[1] + ']');
});

/* ---------- N2: كل حساب حكم في الشاشة بياخد حدود مدى السجل ---------- */
const analyzeCalls = (uiSrc.match(/RakzaRules\.analyze\([^\n]*/g) || []);
const noBands = analyzeCalls.filter(function (x) { return x.indexOf('bands:') < 0; });
ok(analyzeCalls.length >= 4, 'N2: مش لاقي نداءات التحليل في الشاشة (' + analyzeCalls.length + ')');
ok(noBands.length === 0, 'N2: ' + noBands.length + ' نداء تحليل من غير حدود مدى: ' + noBands.join(' | ').slice(0, 300));

/* ---------- #٢٦: مفيش تحليل تالت في الكارت ---------- */
ok(!/\[A\.one, A\.two, A\.three\]/.test(uiSrc), '#٢٦: الكارت لسه بيعرض تلات تحليلات');
ok(/\[A\.one, A\.two\]\.forEach/.test(uiSrc), '#٢٦: الكارت مابيعرضش التحليلين اللي موجودين');
ok(!/sameAs/.test(uiSrc), '#٢٦: حقل sameAs لسه موجود ومش بيتقرا');

/* ---------- #٢٨: تعديل نص السؤال بيفضل ---------- */
ok(/q\.edited = true/.test(uiSrc), '#٢٨: مفيش علامة على السؤال اللي اتعدل بإيد');
ok(/editedText\[q\.id\] !== undefined/.test(uiSrc), '#٢٨: التصميم الجديد مابيرجّعش النص المعدّل');
ok(/if \(q && q\.edited && q\.q\) editedText\[q\.id\] = q\.q;/.test(uiSrc), '#٢٨: مفيش جمع لنصوص الأسئلة المعدّلة');

/* ---------- #٢٩: العميل اللي عنده تليفون مش «فاضي» ---------- */
ok(/!String\(c\.phone \|\| ''\)\.trim\(\)/.test(uiSrc), '#٢٩: فلتر العميل الفاضي لسه مابيبصش على التليفون');

/* ---------- N3: تصميم محفوظ من غير signals ---------- */
ok(!/d\.last\.signals\.keywords/.test(uiSrc), 'N3: الشاشة لسه بتقرا d.last.signals.keywords من غير حماية');

if (fail) { console.log('fix-round2.test.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }
console.log('fix-round2.test.js: ' + pass + ' تحقق');
