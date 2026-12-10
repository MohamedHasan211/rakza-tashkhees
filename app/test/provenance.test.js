/* provenance.test.js — مفيش بند من غير أصل.
   ١) كل سؤال فورم متولّد لازم يكون معاه الحقل «pickedBy»: كلمات العميل اللي جابته، ووزنه > ٠.
   ٢) كلام مافيهوش ولا كلمة من المكتبة → مفيش فورم خالص (رفض بسبب مكتوب).
   ٣) مفيش حكم → مفيش سؤال اختبار.
   ٤) مرصد مابيكتبش مكتبة (اتشالت) — مفيش addItem في العامل، والدور مش بيطلب مكتبة. */
const P = require('./_paths');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const UI = P.uiDir;
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

function fresh(mods) {
  const ctx = { console: { log: function () {}, error: function () {}, warn: function () {} } };
  vm.createContext(ctx);
  vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
  mods.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f }); });
  return ctx;
}

const DEF = { field: 'ببيع مضخات', experience: '٥ سنين', daily: 'بزور عملاء', size: '٣ عملاء', buyer: 'صاحب المصنع', evidence: {} };

/* ---------- ١ و٢: الفورم ---------- */
{
  const ctx = fresh(['library.js', 'purpose.js', 'definition.js', 'signals.js', 'engine.js', 'rules.js', 'training.js', 'design.js']);
  const E = ctx.RakzaEngine;

  const txt = 'أنا ببيع مضخات للشركات الصغيرة وأنا لوحدي في الشغل. المشكلة إن المندوب بيسيب العميل بعد عرض السعر ومفيش متابعة. السعر أغلى من المنافس ومفيش فرق واضح.';
  const out = E.designForm(txt, { definition: DEF, library: null, clientType: 'owner', perDimension: 2 });
  ok(!out.refused, 'فورم بكلام فيه كلمات المكتبة اترفض: ' + (out.reason || ''));
  const qs = out.template.sections.reduce(function (a, s) { return a.concat(s.questions); }, []);
  const scored = qs.filter(function (q) { return q.id.indexOf('q_') === 0; });
  ok(scored.length > 0, 'مفيش أسئلة محاور في الفورم');
  const noLink = scored.filter(function (q) { return !Array.isArray(q.pickedBy) || !q.pickedBy.length || !(q.pickedScore > 0); });
  ok(noLink.length === 0, 'أسئلة من غير رابط لكلام العميل: ' + noLink.map(function (q) { return q.id; }).join('، '));

  const empty = E.designForm('كلام عشوائي تماماً عن الطقس والمواصلات والدنيا', { definition: DEF, library: null, clientType: 'owner', perDimension: 2 });
  ok(empty.refused === true, 'كلام من غير كلمات المكتبة طلّع فورم');
  ok(typeof empty.reason === 'string' && empty.reason.indexOf('كلام العميل') >= 0, 'الرفض من غير سبب مكتوب');
}

/* ---------- ٣: الاختبار ---------- */
{
  const ctx = fresh(['test.js']);
  const T = ctx.RakzaTest;
  const none = T.build({ verdicts: [], dims: [] });
  ok(none.items.length === 0, 'اختبار من غير أحكام طلّع ' + none.items.length + ' سؤال');
  ok(typeof none.reason === 'string' && none.reason.indexOf('مفيش حكم') >= 0, 'مفيش سبب مكتوب للاختبار الفاضي');
  const some = T.build({ verdicts: [{ dim: 'offer', evidence: [{ q: 'q_offer_price_vs', value: 'أغلى' }] }], dims: [] });
  ok(some.items.length > 0, 'اختبار بحكم واحد مفيش فيه أسئلة');
  ok(some.items.every(function (it) { return it.from && it.from.q && it.from.value; }), 'سؤال اختبار من غير مرجع للإجابة');
  ok(T.build({ verdicts: [{ dim: 'offer' }], dims: [] }).items.length === 0, 'حكم من غير دليل طلّع أسئلة اختبار');
}

/* ---------- ٤: مرصد ---------- */
{
  const worker = fs.readFileSync(path.join(P.marsadDir, 'worker.js'), 'utf8');
  ok(worker.indexOf('addItem(') < 0, 'عامل مرصد لسه بيكتب مكتبة (addItem)');
  const role = fs.readFileSync(path.join(P.marsadDir, 'role.js'), 'utf8');
  ok(role.indexOf("REQUIRED = ['name', 'storage', 'browserProfile']") >= 0, 'ملف الدور لسه بيطلب مكتبة');
}

if (fail) { console.log('provenance.test.js: ' + fail + ' فشل من ' + (n + fail)); process.exit(1); }
console.log('provenance.test.js: ' + n + ' تحقق');
