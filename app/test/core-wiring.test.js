/* core-wiring.test.js — حراس التوصيل: الشاشة بتاخد أرقامها من النواة، مش من حساب تاني.
   كل حارس هنا بيفشل لو حد رجّع التوصيل لورا:
   - الخطة من غير قياس لازم تبقى «مش محسوبة»، مش عدد بديل.
   - عدد الجلسات لازم يتغيّر لما عدد النواة يتغيّر (يعني التطبيق بيقرا من النواة فعلًا).
   - سعر الجلسة لازم يتغيّر لما النواة تغيّره.
   - الحكم على فرق الاختبار من حد التغيّر بتاع النواة، مش من الفرق الخام.
   - السعر في التقرير الداخلي، ومش في تقرير العميل.
   - التطبيق بيحمّل النواة فعلاً (index.html) والأجزاء متجمّعة بالبصمة الصح. */
'use strict';
const P = require('./_paths');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const UI = P.uiDir;
const ROOT = P.root;
const FIXTURE = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'rakza-core-audited-case.json'), 'utf8'));

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const MODS = ['library.js', 'core.js', 'capability.js', 'training.js', 'test.js', 'reports.js'];
function fresh() {
  const ctx = { console: { log: function () {}, error: function () {}, warn: function () {} } };
  vm.createContext(ctx);
  vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
  MODS.forEach(function (f) {
    vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f });
  });
  return ctx;
}

function auditedRecord() {
  const rec = { points: {}, p: {}, settings: FIXTURE.settings, price: FIXTURE.price };
  FIXTURE.capabilities.forEach(function (c) {
    c.points.forEach(function (pt, i) { rec.points[c.id + 'i' + (i + 1)] = pt; });
    c.p.forEach(function (p, i) { rec.p[c.id + 'i' + (i + 1)] = p; });
  });
  return rec;
}
const ANALYSIS = { verdicts: [], dims: [] };

/* ---------- ١) بالقياس: الخطة أرقام النواة ---------- */
let ctx = fresh();
let plan = ctx.RakzaTraining.buildPlan(ANALYSIS, {}, { capability: auditedRecord() });
ok(plan.totalSessions === 22, 'مع القياس: عدد الجلسات لازم ٢٢، طلع ' + plan.totalSessions);
ok(plan.sessions.length === 22, 'مع القياس: لازم ٢٢ سطر جلسة، طلع ' + plan.sessions.length);
ok(plan.price && plan.price.unit === 900 && plan.price.total === 19800, 'مع القياس: السعر لازم ٩٠٠ × ٢٢ = ١٩٨٠٠');
ok(plan.core && plan.core.reliability && plan.core.reliability.threshold === 30, 'مع القياس: حد التغيّر لازم ٣٠');
ok(plan.totalMinutes === 22 * plan.split.minutes, 'مع القياس: الدقايق لازم عدد الجلسات × مدة الجلسة');

/* ---------- ٢) من غير قياس: مفيش عدد، مفيش رقم بديل ---------- */
ctx = fresh();
plan = ctx.RakzaTraining.buildPlan(ANALYSIS, {}, {});
ok(plan.totalSessions === null, 'من غير قياس: المفروض مفيش عدد، وطلع ' + plan.totalSessions);
ok(plan.sessions.length === 0, 'من غير قياس: المفروض مفيش جلسات، وطلع ' + plan.sessions.length);
ok(plan.price === null, 'من غير قياس: المفروض مفيش سعر');
ok((plan.notes || []).join(' ').indexOf('مش محسوبة') >= 0, 'من غير قياس: الخطة لازم تقول إنها مش محسوبة');

/* ---------- ٣) النواة مش محمّلة: مفيش حساب أصلًا ---------- */
ctx = fresh();
ctx.RakzaCore = undefined;
plan = ctx.RakzaTraining.buildPlan(ANALYSIS, {}, { capability: auditedRecord() });
ok(plan.totalSessions === null, 'من غير النواة: المفروض مفيش عدد، وطلع ' + plan.totalSessions);
ok(plan.sessions.length === 0, 'من غير النواة: المفروض مفيش جلسات، وطلع ' + plan.sessions.length);
ok(plan.core && plan.core.reason === 'no_core', 'من غير النواة: السبب لازم no_core، وطلع ' + (plan.core && plan.core.reason));

/* ---------- ٤) التطبيق بيقرا من النواة فعلًا: نغيّر النواة، يتغيّر الناتج ---------- */
ctx = fresh();
const realPlan = ctx.RakzaCore.computePlan;
ctx.RakzaCore.computePlan = function (o) {
  const p = realPlan(o);
  p.rows = p.rows.map(function (r) { return Object.assign({}, r, { sessions: 1 }); });
  p.total = 7;
  return p;
};
plan = ctx.RakzaTraining.buildPlan(ANALYSIS, {}, { capability: auditedRecord() });
ok(plan.totalSessions === 7, 'لما النواة قالت ٧، التطبيق لازم يقول ٧ — طلع ' + plan.totalSessions);
ok(plan.price && plan.price.total === 7 * 900, 'السعر لازم يتبع عدد النواة (٧ × ٩٠٠) — طلع ' + (plan.price && plan.price.total));
ctx.RakzaCore.computePlan = realPlan;

/* ---------- ٥) السعر من النواة: سعر الساعة بيدخلها، والسعر بيطلع منها ---------- */
ctx = fresh();
const dear = auditedRecord();
dear.price = { hourly: 800 };
plan = ctx.RakzaTraining.buildPlan(ANALYSIS, {}, { capability: dear });
ok(plan.price && plan.price.unit === 1800, 'سعر ساعة ٨٠٠ لازم يطلع ١٨٠٠ للجلسة (٨٠٠ × ١٫٥ × ١٫٢ × ١٫٢٥) — طلع ' + (plan.price && plan.price.unit));
ok(plan.price && plan.price.total === 22 * 1800, 'الإجمالي لازم يتبع سعر الساعة — طلع ' + (plan.price && plan.price.total));

/* التطبيق بيسأل النواة عن السعر، مش بيحسبه: نغيّر planPrice في النواة، يتغيّر الناتج */
ctx = fresh();
ctx.RakzaCore.planPrice = function () { return { unit: 111, sessions: 22, total: 2442 }; };
plan = ctx.RakzaTraining.buildPlan(ANALYSIS, {}, { capability: auditedRecord() });
ok(plan.price && plan.price.unit === 111, 'لما النواة قالت ١١١ للجلسة، التطبيق لازم يقول ١١١ — طلع ' + (plan.price && plan.price.unit));

/* ---------- ٦) من غير سعر ساعة: مفيش سعر، والعدد بيفضل ---------- */
ctx = fresh();
const noPrice = auditedRecord();
noPrice.price = { hourly: null };
plan = ctx.RakzaTraining.buildPlan(ANALYSIS, {}, { capability: noPrice });
ok(plan.totalSessions === 22, 'من غير سعر ساعة: العدد بيفضل ٢٢');
ok(plan.price === null, 'من غير سعر ساعة: مفيش سعر');
ok(plan.priceReason === 'no_hourly', 'من غير سعر ساعة: السبب لازم no_hourly، وطلع ' + plan.priceReason);

/* ---------- ٧) قدرة مش متقاسة: null مش صفر ---------- */
ctx = fresh();
const empty = ctx.RakzaCapability.empty();
const r0 = ctx.RakzaCapability.compute(empty, {});
ok(r0.totalSessions === null, 'قياس فاضي: مفيش عدد');
ok(r0.reason === 'no_measurement', 'قياس فاضي: السبب لازم no_measurement، وطلع ' + r0.reason);
ok(r0.rows.every(function (r) { return r.score === null; }), 'قياس فاضي: كل القدرات «مش متقاس»، مفيش صفر');

/* ---------- ٨) الحكم على الفرق: من حد التغيّر، مش من الفرق الخام ---------- */
ctx = fresh();
const T = ctx.RakzaTest;
const before = { pct: 20, byDim: [], at: '2026-12-01T00:00:00.000Z' };
const afterBig = { pct: 60, byDim: [], at: '2026-12-31T00:00:00.000Z' };
const afterSmall = { pct: 30, byDim: [], at: '2026-12-31T00:00:00.000Z' };
const cBig = T.compare(before, afterBig, { sdiff: 15.3 });
const cSmall = T.compare(before, afterSmall, { sdiff: 15.3 });
const cNone = T.compare(before, afterBig, {});
ok(cBig.change && cBig.change.changed === true, 'فرق ٤٠ نقطة على sdiff ١٥٫٣ لازم يبقى تغيير حقيقي');
ok(cSmall.change && cSmall.change.changed === false, 'فرق ١٠ نقطة على sdiff ١٥٫٣ لازم يبقى جوه الضجيج');
ok(cNone.change === null, 'من غير sdiff مفيش حكم، وطلع ' + (cNone.change && cNone.change.rc));
ok(cNone.verdict.indexOf('مفيش حد تغيّر') >= 0, 'من غير sdiff: لازم يقول إن الحكم مش ممكن، مش يطبع فرق كأنه نتيجة');
ok(cBig.verdict.indexOf('تغيير حقيقي') >= 0, 'الحكم لازم يبان في النص');

/* ---------- ٩) التقرير: السعر داخلي بس ---------- */
ctx = fresh();
const rec = { id: 'c1', name: 'هالة', type: 'owner', answers: {} };
plan = ctx.RakzaTraining.buildPlan(ANALYSIS, {}, { capability: auditedRecord() });
const internal = ctx.RakzaReports.internalText(ctx.RakzaReports.buildInternal(rec, ANALYSIS, plan, {}));
const clientRep = ctx.RakzaReports.buildClient(rec, ANALYSIS, plan, {});
const clientText = ctx.RakzaReports.clientText(clientRep);
ok(internal.indexOf('١٩٨٠٠') >= 0, 'التقرير الداخلي لازم يبان فيه إجمالي السعر ١٩٨٠٠');
ok(clientText.indexOf('جنيه') < 0, 'تقرير العميل مابيعرضش سعر');
ok(clientRep.plan && clientRep.plan.sessions === 22, 'تقرير العميل لازم يقول ٢٢ جلسة، طلع ' + (clientRep.plan && clientRep.plan.sessions));
ok(clientRep.plan.covers.length === clientRep.plan.sessions, 'كل جلسة مربوطة بمحور: ' + clientRep.plan.covers.length + ' ≠ ' + clientRep.plan.sessions);
const leak = ctx.RakzaReports.leakTest(clientRep, { otherNames: [] });
ok(leak.ok, 'تقرير العميل عدّى فحص التسريب: ' + (leak.hits || []).map(function (h) { return h.why; }).join(' | '));

/* ---------- ١٠) التطبيق بيحمّل النواة، والأجزاء متجمّعة بالبصمة الصح ---------- */
const html = fs.readFileSync(path.join(UI, 'index.html'), 'utf8');
const iCore = html.indexOf('src="core.js"');
const iCap = html.indexOf('src="capability.js"');
const iTrain = html.indexOf('src="training.js"');
ok(iCore > 0, 'index.html مابيحمّلش core.js — التطبيق هيفتح من غير نواة');
ok(iCap > 0, 'index.html مابيحمّلش capability.js');
ok(iCore < iTrain && iCap < iTrain, 'النواة لازم تتحمّل قبل training.js');

const partsDir = path.join(UI, '_parts');
const parts = fs.readdirSync(partsDir).filter(function (f) { return /^ui\.\d+\.txt$/.test(f); })
  .sort(function (a, b) { return Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]); });
const buf = Buffer.concat(parts.map(function (f) { return fs.readFileSync(path.join(partsDir, f)); }));
const want = fs.readFileSync(path.join(partsDir, 'ui.sha256'), 'utf8').trim();
ok(crypto.createHash('sha256').update(buf).digest('hex') === want, 'بصمة الأجزاء مابقتش مطابقة لـ ui.sha256');
try {
  execFileSync(process.execPath, [path.join(ROOT, 'build', 'assemble-ui.js'), '--check'], { stdio: 'pipe' });
  ok(true, 'ui.js متجمّع من الأجزاء');
} catch (e) {
  ok(false, 'ui.js مش متجمّع من الأجزاء الحالية — شغّل node build/assemble-ui.js');
}

if (fail) { console.log('core-wiring.test.js: ' + fail + ' فشل من ' + (n + fail)); process.exit(1); }
console.log('core-wiring.test.js: ' + n + ' تحقق — الخطة والسعر والحكم على الفرق كلهم من النواة');
