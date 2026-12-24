/* capability-fail-closed.test.js — الحساب بيقف عند المدخل الناقص، ومابيديش صفر بدل ما يقول السبب.
   اللي الاختبار بيحرسه:
   ١. قدرة متقاسة من غير هدف أنجوف = مفيش عدد ومفيش سعر، والسبب هو الهدف الناقص (مش سعر الساعة).
   ٢. المؤشر مابياخدش نقطة من حكم المحور: نقطته من قياسه هو، واللي جاي من المحور بيتسجل «موروث» ومايتحسبش.
   ٣. الطريق السليم ماتغيّرش: مدخلات كاملة بتطلع عدد جلسات. */
'use strict';
const P = require('./_paths');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

const UI = P.uiDir;
const ctx = { console: { log() {}, error() {}, warn() {} } };
vm.createContext(ctx);
vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
['engine.js', 'rules.js', 'core.js', 'capability.js', 'training.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f });
});
const CAP = ctx.RakzaCapability;
const C = ctx.RakzaCore;
ok(!!C, 'النواة مش محمّلة — الاختبار مش شغال');

/* كل مؤشرات القدرات الستة، من النواة نفسها */
const ALL = [];
Object.keys(C.INDICATORS).forEach(function (cap) { (C.INDICATORS[cap] || []).forEach(function (ind) { ALL.push(ind.id); }); });
ok(ALL.length === 30, 'عدد المؤشرات ' + ALL.length + ' مش ٣٠');

/* ---------- ١) متقاس من غير هدف: وقوف بسبب حقيقي ---------- */
const points = {}, pFull = {};
ALL.forEach(function (id) { points[id] = 2; pFull[id] = 0.8; });
const noTarget = { points: points, p: {}, settings: { sessionMinutes: 60, weeklyHours: 3 } };
const out = CAP.compute(noTarget, {});
ok(out.ok === false, 'حساب من غير هدف أنجوف رجع ok:true');
ok(out.reason === 'no_angoff', 'السبب مش no_angoff: ' + out.reason);
ok(out.totalSessions === null, 'عدد الجلسات ' + out.totalSessions + ' مش null');
/* السعر خارج الأداة بقرار ٢٤ ديسمبر: مفيش حقول سعر أصلًا */
ok(!('price' in out) && !('priceReason' in out) && !('unitPrice' in out), 'حساب واقف لسه بيرجّع حقول سعر');
ok(Array.isArray(out.blockedBy) && out.blockedBy.length > 0, 'مفيش أسماء القدرات الواقفة');
const why = CAP.why(out.reason);
ok(/أنجوف/.test(why) && /هدف/.test(why), 'السبب مش بيقول إن الهدف الناقص: ' + why);
ok(!/سعر الساعة/.test(why), 'السبب لسه بيقول سعر الساعة: ' + why);

/* ---------- ٢) الطريق السليم ماتغيّرش ---------- */
/* نقطة ١ = نص الطريق، ففيه فجوة وعدد جلسات فعلي. نقطة ٢ معناها واصل، و٠ جلسة صح */
const mid = {};
ALL.forEach(function (id) { mid[id] = 1; });
const full = { points: mid, p: pFull, settings: { sessionMinutes: 60, weeklyHours: 3 } };
const okOut = CAP.compute(full, {});
ok(okOut.ok === true, 'مدخلات كاملة مارجعتش ok:true: ' + okOut.reason);
ok(typeof okOut.totalSessions === 'number' && okOut.totalSessions > 0, 'عدد الجلسات في المدخلات الكاملة: ' + okOut.totalSessions);

/* هدف ناقص في قدرة واحدة بس: بيوقف، والاسم بيبان */
const partP = {};
Object.keys(pFull).forEach(function (id) { if (id.indexOf('c3') !== 0) partP[id] = pFull[id]; });
const part = CAP.compute({ points: mid, p: partP, settings: { sessionMinutes: 60, weeklyHours: 3 } }, {});
ok(part.ok === false && part.reason === 'no_angoff', 'نقص هدف في قدرة واحدة ماأوقفش الحساب');
ok((part.blockedBy || []).indexOf('c3') >= 0, 'القدرة الناقصة مش مذكورة: ' + JSON.stringify(part.blockedBy));

/* ---------- ٣) سعر الساعة لسه بيقول سببه هو، لما الهدف موجود ---------- */
const noHour = CAP.compute({ points: mid, p: pFull, settings: { sessionMinutes: 60, weeklyHours: 3 }, price: {} }, {});
ok(noHour.ok === true, 'حساب كامل من غير سعر ساعة ماأكملش');
ok(!('priceReason' in noHour) && !('price' in noHour), 'حساب كامل من غير سعر ساعة لسه بيرجّع حقول سعر');

/* ---------- ٤) المؤشر مابيورثش نقطة من حكم المحور ---------- */
const verdicts = [{ dim: 'offer', name: 'المنتج والسعر', headline: 'السعر مش القيمة', confidence: 2,
  evidence: [{ q: 'q_offer_price_vs', value: 'أغلى' }] }];
const rec = CAP.fromDiagnosis(verdicts, null, { available: 0, items: [] });
ok(rec && rec.points, 'fromDiagnosis مارجّعش سجل');
const inheritedPts = Object.keys(rec.points).filter(function (k) { return rec.points[k] !== null; });
ok(inheritedPts.length === 0, 'مؤشرات واخدة نقطة من حكم المحور: ' + inheritedPts.slice(0, 5).join('، '));
ok(!!rec.inherited && typeof rec.inherited === 'object', 'الإشارة الموروثة ضاعت بدل ما تتسجل');
ok(!!rec.inherited && rec.inherited.c1i1 !== undefined && rec.inherited.c1i1 !== null, 'الإشارة الموروثة مش مسجلة على المؤشر');
ok(rec.provenance.c1i1 === 'inherited' || rec.provenance.c1i1 === 'none',
  'مصدر المؤشر بيقول مقاس وهو مش مقاس: ' + rec.provenance.c1i1);
/* سجل من التشخيص بقى كله من غير قياس مؤشر: «مفيش قياس» هي الحالة الصحيحة، ومفيش عدد */
const outDiag = CAP.compute(rec, {});
ok(outDiag.reason === 'no_measurement', 'سجل من غير قياس مؤشر قال سبب تاني: ' + outDiag.reason);
ok(outDiag.totalSessions === null, 'سجل من غير قياس مؤشر طلع عدد جلسات: ' + outDiag.totalSessions);

/* ---------- ٥) المؤشرات: الدالة بتشتغل ومابتقعش ---------- */
let list = null, threw = null;
try { list = CAP.indicators(); } catch (e) { threw = String(e && e.message || e); }
ok(!threw, 'indicators() بتقع: ' + threw);
ok(Array.isArray(list) && list.length === 30, 'indicators() مارجعتش ٣٠ مؤشر: ' + (list && list.length));
ok(list && list.every(function (x) { return x.capId && x.id && x.text; }), 'صف المؤشر ناقص الحقول');

console.log((pass + fail) + ' فحص: ' + pass + ' عدّى، ' + fail + ' فشل');
if (fail) process.exit(1);
