/* اختبار نقطة العبور: النص اللي بيروح للعميل ما يعديش لو فيه فلوس أو كلام داخلي */
const P = require('./_paths');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ctx = { window: {}, console: console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(P.uiDir, 'crossing.js'), 'utf8'), ctx);
const C = ctx.window.RakzaCrossing;

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }
function eq(a, b, m) { ok(a === b, m + ' (got ' + JSON.stringify(a) + ')'); }

/* نضيف: النص النضيف بيعدي */
const clean = 'الحالة النهائية: يمشي صفقة بخطوات\nالشكل: ٣ أيام مكثفة × ساعتين ونص\nالمتابعة: ٤ أسابيع';
eq(C.cross('training', clean).ok, true, 'نص نضيف بيعدي');

/* فلوس */
eq(C.cross('training', clean + '\nالسعر: ١٠٣٥٠ جنيه').ok, false, 'سطر سعر بيرفض');
ok(C.cross('training', 'هامش إجمالي ٣٤٥٠').why.indexOf('فيه هامش') >= 0, 'الهامش بيرفض بسبب واضح');
eq(C.cross('training', 'تكلفة ٦٠٠ جنيه للساعة').ok, false, 'أي مبلغ بالجنيه بيرفض');

/* وعود */
eq(C.cross('training', 'لو ما نفّذش بنرد الفلوس').ok, false, 'وعد استرداد بيرفض');

/* الاسترداد والتعويض: وعد مقابل نفي مقابل ذكر فلوس عادي */
eq(C.cross('client-report-text', 'الهدف اللي كتبته: عايز أظبط الفلوس').ok, true, 'ذكر الفلوس العادي بيعدي');
eq(C.cross('client-report-text', 'الفلوس بتتأخر في التحصيل').ok, true, 'كلام عن تأخر الفلوس بيعدي');
eq(C.cross('client-report-text', 'مفيش تعويض').ok, true, 'النفي مابيتحسبش وعد');
eq(C.cross('client-report-text', 'بدون أي تعويض').ok, true, 'بدون + أي مابيتحسبش وعد');
eq(C.cross('client-report-text', 'مش استرجاع ولا تعويض').ok, true, 'مش + ولا مابيتحسبوش وعد');
eq(C.cross('client-report-text', 'فيه تعويض').ok, false, 'التعويض من غير نفي بيرفض');
ok(C.cross('client-report-text', 'فيه تعويض').why.indexOf('فيه كلام عن استرداد أو تعويض') >= 0, 'سبب الرفض بقى اسمه صح');
eq(C.cross('client-report-text', 'بندفع ٥٠٠ جنيه في الشهر').ok, false, 'المبلغ بيرفض بقاعدة الفلوس');
eq(C.cross('client-report-text', 'لو ما نفّذش بنرد الفلوس').ok, false, 'رد الفلوس لسه بيرفض');

/* كلام داخلي */
eq(C.cross('report', 'المصدر: Rackham 1988').ok, false, 'اسم مصدر بيرفض');
eq(C.cross('report', 'القواعد اللي اشتغلت: q_offer_diff').ok, false, 'أسماء قواعد داخلية بترفض');
eq(C.cross('training', 'قيمة مبدئية — التسعير النهائي محمّد هيقرره').ok, false, 'كلام التسعير الداخلي بيرفض');

/* الرسالة عربية وواضحة */
const bad = C.cross('training', 'السعر: ٩٠٠ جنيه');
ok(bad.line.indexOf('مش بيتسلّم') === 0, 'رسالة الرفض عربية وواضحة');
eq(bad.hits.length >= 1, true, 'فيه سبب واحد على الأقل');

/* assert بيرمي */
let threw = false;
try { C.assert('training', 'السعر: ٩٠٠ جنيه'); } catch (e) { threw = !!e.crossing; }
eq(threw, true, 'assert بيرمي خطأ فيه تفاصيل العبور');

console.log(pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
