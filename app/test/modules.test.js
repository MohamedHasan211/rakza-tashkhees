/* modules.test.js — كل موديول ليه دور: بيتحمّل، وبيتعمل عليه نداء من ملف تاني، وبيغيّر ناتج فعلاً.
   لو موديول اتشال من المشروع، الاختبار ده بيفشل (التحميل أو النداء أو السلوك). */
const P = require('./_paths');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const UI = P.uiDir;
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

function load(names) {
  const ctx = { window: {}, console: console };
  vm.createContext(ctx);
  names.forEach(function (f) {
    vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx);
  });
  return ctx.window;
}

const indexHtml = fs.readFileSync(path.join(UI, 'index.html'), 'utf8');
const uiSrc = fs.readFileSync(path.join(UI, 'ui.js'), 'utf8');
const allUi = fs.readdirSync(UI).filter(function (f) { return f.endsWith('.js'); })
  .map(function (f) { return fs.readFileSync(path.join(UI, f), 'utf8'); }).join('\n');

/* بيتأكد إن الموديول متحمّل في index.html ومنداء من مكان تاني */
function wired(file, globalName) {
  ok(indexHtml.indexOf('<script src="' + file + '"></script>') >= 0, file + ' مش متحمّل في index.html');
  const others = fs.readdirSync(UI).filter(function (f) { return f.endsWith('.js') && f !== file; })
    .map(function (f) { return fs.readFileSync(path.join(UI, f), 'utf8'); }).join('\n');
  ok(new RegExp('\\b' + globalName + '\\b').test(others), globalName + ' مش منداء من أي ملف تاني');
}

/* ١. definition — بوّابة الفورم: مفيش فورم قبل ما الحالة تتعرّف */
{
  const W = load(['definition.js']);
  const D = W.RakzaDef;
  wired('definition.js', 'RakzaDef');
  ok(D && typeof D.status === 'function', 'RakzaDef.status مش موجود');
  const empty = D.status({});
  ok(empty.ok === false, 'حالة فاضية عدّت كإنها معرّفة');
  ok((empty.missing || []).length === D.FIELDS.length, 'عدد الناقص مش كل الحقول');
  const full = {};
  D.FIELDS.forEach(function (f) { full[f.id] = 'قيمة'; });
  ok(D.status(full).ok === true, 'حالة كاملة ماعدّتش');
}

/* ٢. gender — إعدادين للجنس، والنص بيتحول قبل ما يتخزن */
{
  const W = load(['gender.js']);
  const G = W.RakzaGender;
  wired('gender.js', 'RakzaGender');
  const tpl = { sections: [{ id: 's', title: 'سؤالك', hint: 'انت بتشتغل فين؟', questions: [{ id: 'q', q: 'انت بتشتغل فين؟' }] }] };
  const asM = G.applyTemplate(tpl, 'm');
  ok(asM.template.sections[0].title === 'سؤالك', 'النص اتغيّر مع جنس مذكر');
  const asF = G.applyTemplate(tpl, 'f');
  ok(typeof asF.line === 'string' && asF.line.indexOf('اتصلحت') >= 0, 'مفيش سطر يشرح اللي اتصلح');
  ok(asF.scanned > 0, 'مفيش عدّ للنصوص اللي اتفحصت');
}

/* ٣. harvest — الحاصد: الاقتباس لازم يكون حرفي من المصدر */
{
  const W = load(['harvest.js']);
  const H = W.RakzaHarvest;
  wired('harvest.js', 'RakzaHarvest');
  const q1 = 'العميل بيسيب بعد عرض السعر ومابيرجعش تاني لو ماتابعتوش في نفس اليوم';
  const src = 'كلام المصدر: ' + q1 + ' وده اللي بيكرر مع كل عميل جديد.';
  ok(H.quoteIsVerbatim({ quote: q1, sourceText: src }) === true, 'اقتباس حرفي اترفض');
  ok(H.quoteIsVerbatim({ quote: 'العميل بيسيب بعد عرض السعر وبيشتري من حد تاني خالص وبيسيب كل حاجة كده', sourceText: src }) === false, 'اقتباس مش حرفي عدّى');
}

/* ٤. library — تصنيف العميل ومصادر الأسئلة */
{
  const W = load(['library.js']);
  const L = W.RakzaLib;
  wired('library.js', 'RakzaLib');
  const c = L.classifyClient('أنا ببيع مضخات للشركات وأنا لوحدي في الشغل', null);
  ok(c && c.type && L.TYPE_BY_ID[c.type], 'التصنيف رجّع نوع مش معروف');
  ok(typeof L.src('rackham1988') === 'string' && L.src('rackham1988').length > 3, 'مصدر معروف رجع فاضي');
}

/* ٥. purpose — أي سؤال مالوش غرض مسجل بيتشال */
{
  const W = load(['purpose.js']);
  const P = W.RakzaPurpose;
  wired('purpose.js', 'RakzaPurpose');
  const g = P.guard([{ id: 'x1', q: 'سؤال مخترع مش مسجل في سجل الغرض' }]);
  ok(g.kept.length === 0, 'سؤال من غير غرض فضل في الفورم');
  ok(g.dropped.length === 1, 'السؤال المرفوض مش متسجل');
}

/* ٦. roast — كل بند معاه مكانه بالظبط */
{
  const W = load(['roast.js']);
  const R = W.RakzaRoast;
  wired('roast.js', 'RakzaRoast');
  const R2 = { conflicts: [{ id: 'تناقض ١', text: 'تعارض', evidence: [{ q: 'q_offer_price_vs', value: 'أرخص' }] }], verdicts: [] };
  const list = R.items({ analysis: R2 });
  ok(list.length > 0, 'تعارض موجود ومفيش بند نقد');
  ok(list.every(function (it) { return it.where || it.at || it.location; }), 'بند نقد من غير مكان');
}

/* ٧. synthesis — تجميع المنهجيات من الأحكام */
{
  const W = load(['synthesis.js']);
  const S = W.RakzaSynthesis;
  wired('synthesis.js', 'RakzaSynthesis');
  const out = S.build({ verdicts: [{ dim: 'offer', name: 'المنتج والسعر', signals: [
    { id: 'r1', method: 'SPIN', signal: 'س' }, { id: 'r2', method: 'BAT', signal: 'ص' }] }] });
  ok(out && Array.isArray(out.dims), 'بناء المنهجيات رجّع شكل غلط');
  ok(out.dims.length === 1 && out.dims[0].methods.length === 2, 'تجميع المنهجيات على المحور مش مظبوط');
  ok(out.agreement.length === 1, 'اتفاق منهجيتين مش محسوب');
}

/* ٨. test — أسئلة الاختبار من محاور الأحكام + التصحيح */
{
  const W = load(['test.js']);
  const T = W.RakzaTest;
  wired('test.js', 'RakzaTest');
  const t = T.build({ verdicts: [{ dim: 'offer', evidence: [{ q: 'q_offer_price_vs', value: 'أغلى' }] }], dims: [] });
  ok(t.items.length > 0, 'اختبار من غير أسئلة');
  ok(t.items.every(function (it) { return it.dim === 'offer'; }), 'الاختبار جاب محور مش من الأحكام');
  ok(t.items.every(function (it) { return it.from && it.from.value === 'أغلى'; }), 'سؤال اختبار من غير الإجابة اللي جابه');
  ok(T.build({ verdicts: [{ dim: 'offer' }], dims: [] }).items.length === 0, 'حكم من غير دليل طلّع أسئلة اختبار');
  ok(T.BANK.offer && T.BANK.offer.length >= 2, 'بنك أسئلة المحور فاضي');
}

/* ٩. training — محتوى كتابه اللي الخطة بتقرا منه */
{
  const W = load(['training.js']);
  const T = W.RakzaTraining;
  wired('training.js', 'RakzaTraining');
  ok(T.COMP && Object.keys(T.COMP).length > 0, 'مفيش كفايات مسجلة');
  ok(typeof T.bookLabel('x') === 'string', 'bookLabel مش راجع نص');
}

/* ١٠. ui-part2 — كروت التقرير: بتشتغل بأدوات الواجهة اللي بتتبعت لها */
{
  const W = load(['ui-part2.js']);
  wired('ui-part2.js', 'RakzaUICards');
  ok(typeof W.RakzaUICards === 'function', 'RakzaUICards مش دالة');
  const stub = { el: function (t) { return { t: t, kids: [] }; }, api: {}, toast: function () {}, ar: function (n) { return String(n); }, fmtDate: function () { return ''; }, nowISO: function () { return ''; }, saveNow: function () {}, render: function () {}, state: {} };
  const cards = W.RakzaUICards(stub);
  ok(cards && typeof cards.correctionsCard === 'function', 'كارت التصحيحات مش موجود');
  ok(uiSrc.indexOf('RakzaUICards') >= 0, 'ui.js مش بيربط كروت ui-part2');
}

if (fail) { console.log('modules.test.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }
console.log('modules.test.js: ' + pass + ' تحقق');
