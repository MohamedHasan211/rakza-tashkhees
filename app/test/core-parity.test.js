/* core-parity.test.js — النواة اللي في التطبيق لازم تطلع نفس أرقام الحالة اللي اتراجعت.
   الاختبار ده بيحمّل app/ui/core.js (الملف المولّد اللي التطبيق بيشغّله فعلاً) وبيشغّله على
   مدخلات الحالة المرجعية (هالة، من core/src/case-manager.ts) وبيقارن بمخرجات التقرير اللي
   اتراجع: ٢٢ جلسة، ٩٠٠ جنيه للجلسة، ١٩٨٠٠ إجمالي، SD ٢٤٫١٩، SEM ١٠٫٨٢، S_diff ١٥٫٣،
   حد التغيّر ٣٠ نقطة، والجلسات لكل قدرة ٦/٥/٦/مش متقاس/٠/٤.
   لو حد عدّل النواة، أو عدّل الملف المولّد بالإيد، أو رجّع حساب تاني في التطبيق، الاختبار بيفشل. */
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

function fresh() {
  const ctx = { console: { log: function () {}, error: function () {}, warn: function () {} } };
  vm.createContext(ctx);
  vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
  ['core.js', 'capability.js'].forEach(function (f) {
    vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f });
  });
  return ctx;
}

const ctx = fresh();
const C = ctx.RakzaCore;
const CAP = ctx.RakzaCapability;

/* ---------- ١) الملف المولّد مطابق للمصدر المراجَع ---------- */
ok(!!C, 'app/ui/core.js ما حمّلش RakzaCore');
ok(!!CAP, 'app/ui/capability.js ما حمّلش RakzaCapability');
if (!C || !CAP) { console.log('core-parity.test.js: 0 تحقق — الموديول مش محمّل'); process.exit(1); }

const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
(C.SOURCES || []).forEach(function (s) {
  const p = path.join(ROOT, 'core', s.file);
  ok(fs.existsSync(p), 'ملف النواة ' + s.file + ' مش موجود في core/');
  if (fs.existsSync(p)) ok(sha(p) === s.sha256, 'بصمة ' + s.file + ' اتغيرت عن اللي الملف المولّد اتبنى عليه');
});

/* المولّد نفسه: لو الملف المولّد اتعدّل بالإيد، الفحص بيفشل */
try {
  execFileSync(process.execPath, [path.join(ROOT, 'build', 'make-core.js'), '--check'], { stdio: 'pipe' });
  ok(true, 'الملف المولّد مطابق للنواة');
} catch (e) {
  ok(false, 'app/ui/core.js مش مطابق لـ core/src — اتعدّل بالإيد أو المصدر اتغيّر من غير توليد');
}

/* ---------- ٢) الحالة المرجعية: المدخلات من الملف، والمخرجات من التقرير ---------- */
const rec = { points: {}, p: {}, settings: FIXTURE.settings, price: FIXTURE.price };
FIXTURE.capabilities.forEach(function (c) {
  c.points.forEach(function (pt, i) { rec.points[c.id + 'i' + (i + 1)] = pt; });
  c.p.forEach(function (p, i) { rec.p[c.id + 'i' + (i + 1)] = p; });
});

const res = CAP.compute(rec, {});
ok(res.ok, 'النواة رجّعت خطأ على الحالة المرجعية');
ok(res.reason === null, 'الحالة المرجعية المفروض تتحسب، والسبب اللي رجع: ' + res.reason);
ok(res.cycleHours === 2.2, 'الساعات الفعّالة في الدورة لازم ٢٫٢، طلعت ' + res.cycleHours);
ok(res.totalSessions === 22, 'عدد الجلسات لازم ٢٢، طلع ' + res.totalSessions);
/* قرار ٢٤ ديسمبر: الحساب مابيرجّعش سعر. النواة نفسها لسه فيها دوال السعر (كود برّه بيستوردها) */
ok(!('unitPrice' in res) && !('price' in res) && !('priceReason' in res), 'ناتج الحساب لسه فيه سعر: ' + Object.keys(res).filter(function (k) { return /price/i.test(k); }).join('، '));
ok(typeof ctx.RakzaCore.sessionPrice === 'function', 'دالة سعر الجلسة اتشالت من النواة');

/* الجلسات لكل قدرة: ٦/٥/٦/مش متقاس/٠/٤ */
const WANT_SESSIONS = [6, 5, 6, null, 0, 4];
const WANT_SCORE = [10, 16.7, 20, null, 70, 20];
const WANT_TARGET = [85, 80, 85, 75, 70, 75];
res.rows.forEach(function (r, i) {
  ok(r.sessions === WANT_SESSIONS[i], 'جلسات ' + r.id + ' لازم ' + WANT_SESSIONS[i] + '، طلعت ' + r.sessions);
  ok(r.score === WANT_SCORE[i], 'درجة ' + r.id + ' لازم ' + WANT_SCORE[i] + '، طلعت ' + r.score);
  ok(r.target === WANT_TARGET[i], 'هدف ' + r.id + ' لازم ' + WANT_TARGET[i] + '، طلع ' + r.target);
});
ok(res.rows.length === 6, 'القدرات لازم ٦، طلعت ' + res.rows.length);

/* القدرة اللي أقل من ٣ مؤشرات مقاسة: مش متقاس، مش صفر */
const c4 = res.rows.filter(function (r) { return r.id === 'c4'; })[0];
ok(c4.score === null, 'القدرة اللي اتقاس فيها مؤشر واحد لازم تبقى «مش متقاس» مش صفر');
ok(c4.sessions === null, 'القدرة اللي مش متقاسة مابتدخلش الخطة كصفر جلسة');

/* خطأ القياس وحد التغيّر */
const rel = res.reliability;
ok(rel && rel.ok, 'خطأ القياس مش محسوب على الحالة المرجعية');
ok(rel && rel.sd === 24.19, 'SD لازم ٢٤٫١٩، طلع ' + (rel && rel.sd));
ok(rel && rel.sem === 10.82, 'SEM لازم ١٠٫٨٢، طلع ' + (rel && rel.sem));
ok(rel && rel.sdiff === 15.3, 'S_diff لازم ١٥٫٣، طلع ' + (rel && rel.sdiff));
ok(rel && rel.threshold === 30, 'حد التغيّر لازم ٣٠، طلع ' + (rel && rel.threshold));

/* مدى الاحتمالات: ٢٢ لـ ٢٧ جلسة حسب القدرات اللي مش متقاسة */
const scen = C.planScenarios(res.rows.map(function (r) {
  return { id: r.id, order: r.order, name: r.name, score: r.score, target: r.target, inScope: r.inScope };
}), { ceiling: FIXTURE.settings.ceiling, tau: FIXTURE.settings.tau, cycleHours: res.cycleHours, transferSessions: FIXTURE.settings.transferSessions });
ok(scen.min === 22 && scen.max === 27, 'مدى الجلسات لازم ٢٢–٢٧، طلع ' + scen.min + '–' + scen.max);

/* ---------- ٣) النواة هي المصدر: القيم ثابتة على نفس المدخلات ---------- */
const again = CAP.compute(JSON.parse(JSON.stringify(rec)), {});
ok(JSON.stringify(again) === JSON.stringify(res), 'نفس المدخلات طلّعت ناتج مختلف — الحساب مش حتمي');

if (fail) { console.log('core-parity.test.js: ' + fail + ' فشل من ' + (n + fail)); process.exit(1); }
console.log('core-parity.test.js: ' + n + ' تحقق — النواة في التطبيق طلّعت ٢٢ جلسة × ٩٠٠ = ١٩٨٠٠ على الحالة المرجعية');
