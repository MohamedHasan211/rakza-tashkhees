/* noadvance.test.js — مفيش شاشة بتتقدم من غير مدخل.
   الشاشات: الإجابات ← التحليل ← المتابعة ← الاختبار. كل خطوة ليها بوابة، والبوابة دالة نقيّة في ui/gates.js.
   الاختبار بيغطي: عميل من غير أي إدخال، عميل بإجابات من غير حكم، وعميل بحكم من غير دليل. */
'use strict';
const P = require('./_paths');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const UI = P.uiDir;
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

function fresh(mods) {
  const ctx = { console: { log() {}, error() {}, warn() {} } };
  vm.createContext(ctx);
  vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
  mods.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f }); });
  return ctx;
}

const ctx = fresh(['library.js', 'purpose.js', 'definition.js', 'signals.js', 'engine.js', 'rules.js',
  'training.js', 'design.js', 'followq.js', 'synthesis.js', 'roast.js', 'test.js', 'gates.js']);
const G = ctx.RakzaGates, R = ctx.RakzaRules, T = ctx.RakzaTest, FQ = ctx.RakzaFollowQ;
ok(!!G, 'موديول البوابات مش محمّل');

/* ---------- ١) عميل جديد: ولا إدخال ---------- */
const blank = { id: 'c0', answers: {} };
['result', 'follow', 'test', 'gaps', 'report'].forEach(function (v) {
  const g = G.step(v, { rec: blank, progress: { req: 6, done: 0 }, analysis: null });
  ok(g.ok === false, 'شاشة «' + v + '» بتتقدم وعميل من غير أي إدخال');
  ok(typeof g.missing === 'string' && g.missing.length > 0, 'بوابة «' + v + '» مقفولة من غير سبب مكتوب');
});
ok(G.step('answers', { rec: blank, progress: { req: 0, done: 0 }, analysis: null }).ok === false,
  'شاشة الإجابات بتتقدم من غير فورم متولّد');
ok(G.step('answers', { rec: blank, progress: { req: 6, done: 0 }, analysis: null }).ok === true,
  'شاشة الإجابات مقفولة وفيه فورم متولّد');
ok(G.step('test', { rec: null, progress: null, analysis: null }).ok === false, 'بوابة الاختبار بتفتح من غير عميل');

/* شاشات التجهيز مش محتاجة إدخال */
['voice', 'design', 'settings', 'library', 'home', 'definition', 'script'].forEach(function (v) {
  ok(G.step(v, { rec: null }).ok === true, 'شاشة «' + v + '» اتقفلت وهي مش محتاجة إدخال');
});

/* ---------- ٢) إجابات من غير حكم ---------- */
const noRule = { id: 'c1', answers: { q_proc_channels: 'واتساب', q_team_measure: 'مفيش قياس' } };
const anNone = R.analyze(noRule.answers, { at: '2026-12-10T00:00:00.000Z' });
ok((anNone.verdicts || []).length === 0, 'الاختبار نفسه غلط: إجابات من غير قاعدة طلّعت حكم');
ok(G.step('result', { rec: noRule, progress: { req: 6, done: 2 }, analysis: anNone }).ok === true,
  'التحليل مقفول وفيه إجابات متسجلة');
ok(G.step('test', { rec: noRule, progress: { req: 6, done: 2 }, analysis: anNone }).ok === false,
  'الاختبار بيتقدم من غير حكم');
ok(G.step('follow', { rec: noRule, progress: { req: 6, done: 2 }, analysis: anNone }).ok === false,
  'المتابعة بتتقدم من غير حكم');

/* ---------- ٣) حكم من غير دليل: مايفتحش شاشة ---------- */
const fake = { verdicts: [{ dim: 'process', why: 'جملة ثابتة', evidence: [] }] };
ok(G.step('test', { rec: noRule, progress: { req: 6, done: 2 }, analysis: fake }).ok === false,
  'حكم من غير دليل فتح شاشة الاختبار');
ok(G.resultButton(fake).ok === false, 'زر «شوف التحليل» بيفتح على حكم من غير دليل');
ok(typeof G.resultButton(fake).reason === 'string', 'زر «شوف التحليل» مقفول من غير سبب');

/* ---------- ٤) عميل فيه حكم بدليل ---------- */
const A = { q_offer_price_vs: 'أغلى', q_proc_followup_when: 'مفيش متابعة', q_team_who: 'أنا لوحدي', q_money_target: 'مش محدد' };
const anA = R.analyze(A, { at: '2026-12-10T00:00:00.000Z' });
ok(anA.verdicts.length > 0, 'الاختبار نفسه غلط: إجابات بتشغّل قواعد ومفيش حكم');
const okA = { rec: { id: 'c2', answers: A }, progress: { req: 4, done: 4 }, analysis: anA };
ok(G.step('test', okA).ok === true, 'الاختبار مقفول وعميل عنده حكم بدليل');
ok(G.resultButton(anA).ok === true, 'زر «شوف التحليل» مقفول وعميل عنده حكم بدليل');

/* ---------- ٥) صفر إدخال = صفر سؤال اختبار وصفر سؤال متابعة ---------- */
const tEmpty = T.build(anNone);
ok((tEmpty.items || []).length === 0, 'صفر حكم طلّع ' + (tEmpty.items || []).length + ' سؤال اختبار');
ok(typeof tEmpty.reason === 'string' && tEmpty.reason.length > 0, 'اختبار فاضي من غير سبب مكتوب');
ok(FQ.build({ verdicts: [] }).length === 0, 'صفر حكم طلّع سؤال متابعة');
ok(FQ.build({}).length === 0, 'عميل فاضي طلّع سؤال متابعة');

/* ---------- ٦) الواجهة ماشية على نفس البوابة: مفيش شرط تاني متوازي في ui.js ---------- */
const uiSrc = fs.readFileSync(path.join(UI, 'ui.js'), 'utf8');
ok(uiSrc.indexOf('RakzaGates.step') >= 0, 'ui.js مش بيسأل موديول البوابات');
const html = fs.readFileSync(path.join(UI, 'index.html'), 'utf8');
ok(html.indexOf('gates.js') >= 0, 'index.html مش محمّل gates.js');
const mainSrc = fs.readFileSync(P.mainFile, 'utf8');
ok(mainSrc.indexOf('gates.js') >= 0, 'main.js مش بينسخ gates.js في البيلد');

if (fail) { console.log('noadvance.test.js: ' + fail + ' فشل من ' + (n + fail)); process.exit(1); }
console.log('noadvance.test.js: ' + n + ' تحقق');
