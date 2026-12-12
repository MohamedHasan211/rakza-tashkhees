/* coverage-report.js — الأرقام اللي بتتقال عن تغطية القواعد، من سكربت واحد مكتوب.
   بيشتغل على فورم نوع العميل بنفس الإعدادات اللي البرنامج بيستخدمها (perDimension: 2)
   وبنفس نص العميل المستخدم في الاختبارات. مش بيتشغّل جوه test/run.js (مش *.test.js).
   الاستخدام: node test/coverage-report.js [owner|freelance|prelaunch|small|large] */
'use strict';
const P = require('./_paths');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const UI = P.uiDir;
const ctx = { console: { log: function () {}, error: function () {}, warn: function () {} } };
vm.createContext(ctx);
vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
['library.js', 'purpose.js', 'definition.js', 'signals.js', 'engine.js', 'rules.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f });
});
const E = ctx.RakzaEngine, R = ctx.RakzaRules;
const TXT = 'أنا ببيع مضخات للشركات الصغيرة وأنا لوحدي في الشغل. المشكلة إن المندوب بيسيب العميل بعد عرض السعر ومفيش متابعة. السعر أغلى من المنافس ومفيش فرق واضح. عندي ٣ عملاء وصفقة واحدة في الشهر.';
const DEF = { field: 'ببيع مضخات', experience: '٥ سنين', daily: 'بزور عملاء', size: '٣ عملاء', buyer: 'صاحب المصنع', evidence: {} };
const type = process.argv[2] || 'owner';
const f = E.designForm(TXT, { definition: DEF, library: null, clientType: type, perDimension: 2 });
const bands = f.template.bands || {};
const withRule = {};
R.RULES.forEach(function (r) { (r.when || []).forEach(function (c) { if (c.q) withRule[c.q] = true; }); });

let questions = 0, questionsWithRule = 0, options = 0, firingRule = 0, firingVerdict = 0;
const silent = [];
f.template.sections.forEach(function (s) {
  (s.questions || []).forEach(function (q) {
    questions++;
    if (withRule[q.id]) questionsWithRule++;
    (q.options || []).forEach(function (o) {
      options++;
      const a = {}; a[q.id] = o;
      const res = R.analyze(a, { at: 'x', bands: bands });
      /* «حكم» = اللي بيظهر في شاشة النتيجة. القواعد الإيجابية والملاحظات بتتشال بالفلتر،
         فعدد القواعد المشتعلة أكبر من عدد الأحكام — الرقم اللي بيتقال هو التاني. */
      if (res.fired.length) firingRule++;
      if ((res.verdicts || []).length) firingVerdict++;
      if (!(res.verdicts || []).length) silent.push(q.id + ': ' + o);
    });
  });
});
console.log(JSON.stringify({
  type: type,
  rules: R.RULES.length,
  questions: questions,
  questionsWithRule: questionsWithRule,
  options: options,
  optionsThatFireARule: firingRule,
  optionsThatProduceAVerdict: firingVerdict,
  optionsThatChangeNothing: silent.length
}, null, 1));
