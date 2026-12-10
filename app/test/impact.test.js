/* impact.test.js — اختبار الأثر: كل موديول منطق لازم يغيّر الناتج النهائي.
   بنشغّل نفس خط التشخيص كامل مرتين: مرة بالموديول، ومرة وهو مستبدل بستَب بيرجّع فاضي.
   لو الناتج طلع حرف بحرف زي ما هو، يبقى الموديول مالوش أثر → الاختبار بيفشل وباسم الموديول.
   الاختبار ده بيمنع إن حد يضيف مكتبة «ديكور»: مكتبة مش بتغيّر ناتج = بيلد أحمر. */
const P = require('./_paths');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const UI = P.uiDir;
const MODS = ['library.js', 'purpose.js', 'definition.js', 'signals.js', 'engine.js', 'rules.js',
  'training.js', 'design.js', 'planfile.js', 'bench.js', 'followq.js', 'synthesis.js', 'roast.js',
  'reports.js', 'test.js', 'posts.js', 'qlog.js', 'progress.js', 'history.js', 'video.js'];

/* الموديولات اللي لازم يكون ليها أثر، والاسم العام بتاعها */
const TARGETS = [
  ['engine', 'RakzaEngine'], ['rules', 'RakzaRules'], ['bench', 'RakzaBench'], ['posts', 'RakzaPosts'],
  ['video', 'RakzaVideo'], ['followq', 'RakzaFollowQ'], ['synthesis', 'RakzaSynthesis'], ['roast', 'RakzaRoast'],
  ['qlog', 'RakzaQlog'], ['reports', 'RakzaReports'], ['planfile', 'RakzaPlanFile'], ['design', 'RakzaDesign'],
  ['training', 'RakzaTraining'], ['library', 'RakzaLib'], ['definition', 'RakzaDef']
];

const TXT = 'أنا ببيع مضخات للشركات الصغيرة وأنا لوحدي في الشغل. المشكلة إن المندوب بيسيب العميل بعد عرض السعر ومفيش متابعة. السعر أغلى من المنافس ومفيش فرق واضح. عندي ٣ عملاء وصفقة واحدة في الشهر.';
const DEF = { field: 'ببيع مضخات', experience: '٥ سنين', daily: 'بزور عملاء', size: '٣ عملاء', buyer: 'صاحب المصنع', evidence: {} };
const AT = '2026-12-10T00:00:00.000Z';

function fresh() {
  const ctx = { console: { log: function () {}, error: function () {}, warn: function () {} } };
  vm.createContext(ctx);
  vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
  MODS.forEach(function (f) {
    vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f });
  });
  return ctx;
}

function pipeline(ctx) {
  const E = ctx.RakzaEngine, R = ctx.RakzaRules, PF = ctx.RakzaPlanFile, RP = ctx.RakzaReports;
  const out = {};
  out.defOk = ctx.RakzaDef.status(DEF).ok;
  const form = E.designForm(TXT, { definition: DEF, library: null, clientType: 'owner', perDimension: 2 });
  if (!form || form.refused) { out.form = 'refused'; return out; }
  const tpl = form.template;
  out.qids = tpl.sections.reduce(function (a, s) { return a.concat(s.questions.map(function (q) { return q.id; })); }, []);
  const answers = {};
  tpl.sections.forEach(function (s) { s.questions.forEach(function (q) { answers[q.id] = (q.options && q.options.length) ? q.options[0] : 'نص'; }); });
  const rec = { id: 'c1', name: 'عميل', type: 'owner', answers: answers };
  const an = R.analyze(answers, { at: AT });
  out.verdicts = (an.verdicts || []).map(function (v) { return [v.dim, v.headline, v.confidence]; });
  out.conflicts = (an.conflicts || []).length;
  out.fired = (an.fired || []).length;
  const cl = E.analyzeClient(rec, tpl);
  out.flags = cl.flags.map(function (f) { return f.code; });
  out.completion = cl.completion;
  out.stage2 = (E.designStage2(rec, tpl) || []).map(function (x) { return x.n; });
  const plan = PF.build(an, answers, { settings: { planMoney: { traineeHour: 500, trainerCap: 200, mode: 'fixed' } } });
  out.plan = (plan.tracks || []).map(function (t) { return [t.id, t.days, t.totalHours, t.price, t.margin]; });
  out.planWarn = (plan.warnings || []).length;
  const planR = ctx.RakzaTraining.buildPlan(an, answers, {});
  out.planR = [planR.sessions.length, planR.weeksNeeded, planR.split.minutes];
  out.client = RP.buildClient(rec, an, planR, { at: AT });
  out.internal = RP.buildInternal(rec, an, planR, {});
  out.posts = (ctx.RakzaPosts.build({ analyses: [{ rec: rec, analysis: an }] }) || []).length;
  out.test = (ctx.RakzaTest.build(an) || {}).items.length;
  out.fq = (ctx.RakzaFollowQ.build({ verdicts: an.verdicts }) || []).map(function (x) { return x.text; });
  out.roast = (ctx.RakzaRoast.items({ analysis: an, synthesis: ctx.RakzaSynthesis.build(an), answers: answers }) || []).length;
  out.synth = (ctx.RakzaSynthesis.build(an) || {}).agreement;
  out.design = (ctx.RakzaDesign.gate() || {}).accepted.length;
  out.bench = ctx.RakzaBench.compare({ rows: [{ type: 'owner', size: 'small', dim: 'deals', min: 1, max: 3, source: 'x' }] },
    { type: 'owner', size: 'small' }, { deals: 2 });
  out.video = ctx.RakzaVideo.cutArgs({ input: 'a.mp4', start: '00:10', end: '00:40' });
  out.qlog = ctx.RakzaQlog ? 'loaded' : 'missing';
  return out;
}

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }
/* الأرقام دي بتتكتب من الاختبارات نفسها، مش بإيد — ولو الاختبار فشل مش بتتكتب */
function writeHealth(part) {
  const p = path.join(UI, 'health.js');
  let cur = {};
  try {
    const s = fs.readFileSync(p, 'utf8');
    const m = s.match(/window\.RAKZA_HEALTH = (\{[\s\S]*\});/);
    if (m) cur = JSON.parse(m[1]);
  } catch (e) {}
  Object.assign(cur, part);
  cur.at = new Date().toISOString();
  fs.writeFileSync(p, '/* مولّد من الاختبارات — مفيش تعديل بإيد */\nwindow.RAKZA_HEALTH = ' + JSON.stringify(cur, null, 1) + ';\n');
}


const baseCtx = fresh();
const base = JSON.stringify(pipeline(baseCtx));
ok(base.length > 500, 'خط التشخيص طلع ناتج فاضي (' + base.length + ' حرف) — الاختبار نفسه مش شغال');

TARGETS.forEach(function (t) {
  const name = t[0], g = t[1];
  const ctx = fresh();
  const orig = ctx[g];
  ok(!!orig, 'الموديول ' + name + ' مش محمّل أصلًا');
  const stub = {};
  Object.keys(orig || {}).forEach(function (k) {
    stub[k] = (typeof orig[k] === 'function') ? function () { return []; } : orig[k];
  });
  ctx[g] = stub;
  let got;
  try { got = JSON.stringify(pipeline(ctx)); } catch (e) { got = 'THROW:' + e.message; }
  ok(got !== base, 'الموديول «' + name + '» مالوش أثر: الناتج زي ما هو بالظبط لما اتشال');
});

if (fail) { console.log('impact.test.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }
writeHealth({ impact: { live: TARGETS.length, total: TARGETS.length } });
console.log('impact.test.js: ' + pass + ' تحقق — ' + TARGETS.length + ' موديول كلهم بيغيّروا الناتج');
