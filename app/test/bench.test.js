/* الجدول المرجعي: مفيش رقم من غير مصدر أو تعليم «مبدئي»، والمقارنة بتقول الحق في وش القارئ. */
const P = require('./_paths');
const path = require('path');
global.window = global.window || {};
require(path.join(P.uiDir, 'bench.js'));
var B = window.RakzaBench;
var fails = 0;
function ok(c, n) { if (c) console.log('ok  ' + n); else { console.log('FAIL ' + n); fails++; } }
function eq(a, b, n) { ok(a === b, n + ' (got ' + a + ', want ' + b + ')'); }

var t = [];
eq(B.summary(t).count, 0, 'الجدول بيبدأ فاضي');
ok(B.summary(t).line.indexOf('مفيش مدى مسجل') >= 0, 'الفاضي بيقول إن مفيش مدى، مش بيخترع رقم');

var noSource = B.add(t, { type: 'مطعم', size: 'small', dim: 'deals', min: 3, max: 8 });
ok(!noSource.ok, 'مدى من غير مصدر ومش مبدئي بيترفض');
ok(noSource.why.join('|').indexOf('مفيش رقم من غير مصدر') >= 0, 'سبب الرفض بيقول القاعدة');
eq(t.length, 0, 'الرفض مابيضيفش حاجة للجدول');

var prov = B.add(t, { type: 'مطعم', size: 'small', dim: 'deals', min: 3, max: 8, provisional: true });
ok(prov.ok && prov.row.provisional === true, 'مدى معلّم مبدئي بيتقبل وبيتحفظ معلّم');
var src = B.add(t, { type: 'مطعم', size: 'small', dim: 'close', min: 15, max: 40, source: 'كلام محمد عن ١٢ عميل' });
ok(src.ok && src.row.provisional === false, 'مدى بمصدر بيتقبل ومش مبدئي');

ok(!B.add(t, { type: 'مطعم', size: 'small', dim: 'cycle', min: 90, max: 30, provisional: true }).ok, 'أقل أكبر من أعلى بيترفض');
ok(!B.add(t, { type: 'مطعم', size: 'small', dim: 'close', min: 10, max: 140, provisional: true }).ok, 'نسبة إغلاق فوق ١٠٠ بترفض');
ok(!B.add(t, { type: 'مطعم', size: 'huge', dim: 'deals', min: 1, max: 2, provisional: true }).ok, 'حجم مش معروف بيترفض');
ok(!B.add(t, { type: '  ', size: 'small', dim: 'deals', min: 1, max: 2, provisional: true }).ok, 'نوع فاضي بيترفض');
ok(!B.add(t, { type: 'مطعم', size: 'small', dim: 'deals', min: '3', max: '8', provisional: true }).ok, 'قيم نصية بترفض');

eq(t.length, 2, 'الجدول فيه ٢ بعد كل الرفض');

var cmp = B.compare(t, { type: 'مطعم', size: 'small' }, { deals: 5, close: 10, cycle: 45 });
eq(cmp[0].verdict, 'in', '٥ صفقات جوه ٣–٨');
eq(cmp[1].verdict, 'below', 'إغلاق ١٠ أقل من ١٥');
eq(cmp[2].verdict, 'none', 'مدة الدورة مفيش لها مدى');
ok(cmp[0].rangeLabel.indexOf('مبدئي') >= 0, 'المدى المبدئي بيتقال في المقارنة');
ok(cmp[0].label === 'جوه المدى' && cmp[2].label === 'مفيش مدى متسجل', 'الأحكام عربية');
eq(B.compare(t, { type: 'مطعم', size: 'small' }, { deals: 9, close: 50, cycle: 30 })[0].verdict, 'above', '٩ صفقات أعلى من المدى');
eq(B.compare(t, { type: 'مطعم', size: 'small' }, { close: 20 })[0].verdict, 'missing', 'من غير رقم: مفيش رقم مش «أقل من المدى»');

var txt = B.text(t, { type: 'مطعم', size: 'small' }, { deals: 5, close: 10, cycle: 45 });
ok(txt.indexOf('مبدئي، مش مبني على مصدر مسجل') >= 0, 'التقرير بيعلّم المدى المبدئي');
ok(txt.indexOf('كلام محمد عن ١٢ عميل') >= 0, 'التقرير بيذكر المصدر المسجل');
ok(txt.indexOf('٥ صفقة/شهر') >= 0 && txt.indexOf('٥') >= 0, 'أرقام عربية في التقرير');
ok(!/[0-9]/.test(txt.replace(/[٠-٩]/g, '')), 'مفيش رقم لاتيني في التقرير');

var rep = B.add(t, { type: 'مطعم', size: 'small', dim: 'deals', min: 4, max: 9, provisional: true });
ok(rep.ok && rep.replaced === true && t.length === 2, 'نفس البُعد بيتعدّل مكانه مش بيتكرر');
eq(B.get(t, 'مطعم', 'small', 'deals').min, 4, 'التعديل مسك');

if (fails) { console.log(fails + ' فشل'); process.exit(1); }
console.log('كل تأكيدات الجدول المرجعي عدّت');
