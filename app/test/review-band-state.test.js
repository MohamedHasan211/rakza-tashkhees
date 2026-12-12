/* review-band-state.test.js — الحكم على عميل محفوظ لازم يبقى واحد، مهما كان آخر فورم اتصمم في الجلسة.
   بيثبت عيب: محرك القواعد بيقرا حدود المدى من ذاكرة الجلسة (BAND_REGISTRY)، وبتتكتب كل مرة فورم بيتصمم.
   يعني نفس الملف المحفوظ بيطلع له حكم مختلف بعد ما تفتح عميل تاني من نوع تاني، أو بعد إعادة تشغيل البرنامج. */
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

/* عميل «صاحب مشروع» محفوظ: إيراده في أول مدى لمدى صاحب المشروع */
const saved = { q_money_revenue: 'أقل من ١٠٠ ألف جنيه', q_money_cac: 'لأ' };
const MODS = ['library.js', 'purpose.js', 'definition.js', 'signals.js', 'engine.js', 'rules.js'];
function firedIds(R, answers) { return R.analyze(answers, { at: 'x' }).fired.map(function (f) { return f.id; }).sort(); }

/* (أ) البرنامج لسه مفتوح، والفورم اللي اتصمم كان لصاحب مشروع */
const a = fresh(MODS);
a.RakzaEngine.registerBands('q_money_revenue', a.RakzaEngine.bandsFor('revenue', 'owner'));
const ownerSession = firedIds(a.RakzaRules, saved);

/* (ب) نفس العميل بعد ما تصمم فورم لشركة صغيرة */
const b = fresh(MODS);
b.RakzaEngine.registerBands('q_money_revenue', b.RakzaEngine.bandsFor('revenue', 'small'));
const smallSession = firedIds(b.RakzaRules, saved);

/* (ج) نفس العميل بعد إعادة تشغيل البرنامج (مفيش ولا فورم اتصمم) */
const c = fresh(MODS);
const coldSession = firedIds(c.RakzaRules, saved);

ok(ownerSession.join('|') === smallSession.join('|'),
  'نفس العميل المحفوظ بيطلع له حكم مختلف حسب آخر نوع عميل اتصمم له فورم: ' + ownerSession.join('، ') + ' مقابل ' + smallSession.join('، '));
ok(ownerSession.join('|') === coldSession.join('|'),
  'نفس العميل المحفوظ بيطلع له حكم مختلف بعد إعادة تشغيل البرنامج: ' + ownerSession.join('، ') + ' مقابل ' + coldSession.join('، '));

/* تعارض «تناقض ٥» بيظهر ويختفي لنفس السجل حسب آخر نوع اتصمم */
const big = { q_money_revenue: 'أكثر من ٥٠٠ مليون', q_money_cac: 'لأ' };
const d = fresh(MODS);
d.RakzaEngine.registerBands('q_money_revenue', d.RakzaEngine.bandsFor('revenue', 'large'));
const withLarge = d.RakzaRules.analyze(big, { at: 'x' }).conflicts.map(function (x) { return x.id; });
d.RakzaEngine.registerBands('q_money_revenue', d.RakzaEngine.bandsFor('revenue', 'owner'));
const withOwner = d.RakzaRules.analyze(big, { at: 'x' }).conflicts.map(function (x) { return x.id; });
ok(withLarge.join('|') === withOwner.join('|'),
  'تعارض «تناقض ٥» بيظهر ويختفي لنفس السجل حسب آخر نوع اتصمم: ' + (withLarge.join('، ') || 'مفيش') + ' مقابل ' + (withOwner.join('، ') || 'مفيش'));

/* حدود المدى لازم تيجي من السجل نفسه، مش من ذاكرة الجلسة */
ok(typeof a.RakzaEngine.bandsFromRecord === 'function', 'مفيش دالة بتقرا حدود المدى من سجل العميل نفسه (bandsFromRecord)');

if (fail) { console.log('review-band-state.test.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }
console.log('review-band-state.test.js: ' + pass + ' تحقق');
