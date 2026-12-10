/* متابعة الـ٣ شهور: الميعاد، التذكير قبل أسبوعين، وورقة مقارنة من غير سعر. */
const P = require('./_paths');
const path = require('path');
global.window = global.window || {};
require(path.join(P.uiDir, 'history.js'));
require(path.join(P.uiDir, 'followup.js'));
var F = window.RakzaFollowup;
var fails = 0;
function ok(c, n) { if (c) console.log('ok  ' + n); else { console.log('FAIL ' + n); fails++; } }
function eq(a, b, n) { ok(a === b, n + ' (got ' + a + ', want ' + b + ')'); }

eq(F.addMonths('2026-09-10', 3), '2026-12-10', '٣ شهور من ١٠ سبتمبر = ١٠ ديسمبر');
eq(F.addMonths('2026-01-31', 3), '2026-04-30', '٣١ يناير + ٣ شهور = ٣٠ أبريل مش ١ مايو');
eq(F.addMonths('2026-11-30', 3), '2027-02-28', '٣٠ نوفمبر + ٣ شهور = ٢٨ فبراير والسنة بتزيد');
eq(F.addMonths('2027-01-31', 1), '2027-02-28', '٣١ يناير + شهر = ٢٨ فبراير');
eq(F.addMonths('', 3), '', 'تاريخ فاضي بيرجع فاضي');
eq(F.daysBetween('2026-12-10', '2027-03-10'), 90, 'من ديسمبر لمارس = ٩٠ يوم');

var rec = { name: 'عميل', diagnoses: [{ at: '2026-09-01' }] };
var d = F.due(rec);
ok(d.ok && d.at === '2026-12-01', 'الميعاد = آخر تشخيص + ٣ شهور');
eq(F.due({ diagnoses: [] }).ok, false, 'من غير تشخيص مفيش ميعاد');

eq(F.status(rec, '2026-10-01').state, 'far', 'بعيد قبل الميعاد');
eq(F.status(rec, '2026-11-20').state, 'soon', 'قرب الميعاد قبل ١١ يوم');
eq(F.status(rec, '2026-11-17').state, 'soon', 'بالظبط ١٤ يوم = قرب الميعاد (أسبوعين)');
eq(F.status(rec, '2026-11-16').state, 'far', '١٥ يوم لسه بعيد');
eq(F.status(rec, '2026-12-01').state, 'due', 'يوم الميعاد');
eq(F.status(rec, '2026-12-11').state, 'late', 'بعد الميعاد = فات');
ok(F.status(rec, '2026-12-11').line.indexOf('فات الميعاد') >= 0, 'الجملة بتقول فات الميعاد');
ok(F.status({ diagnoses: [] }, '2026-12-11').line.indexOf('مفيش تشخيص') >= 0, 'من غير تشخيص بيقول السبب');

var clients = [
  { id: 'a', name: 'بعيد', diagnoses: [{ at: '2026-11-01' }] },
  { id: 'b', name: 'فات', diagnoses: [{ at: '2026-08-01' }] },
  { id: 'c', name: 'قرب', diagnoses: [{ at: '2026-09-05' }] },
  { id: 'd', name: 'مفيش', diagnoses: [] }
];
var rem = F.reminders(clients, '2026-12-10');
eq(rem.length, 2, 'المتأخر والقريب بس اللي بيطلعوا');
eq(rem[0].id, 'b', 'المتأخر الأول');
eq(rem[1].id, 'c', 'وبعده القريب');

var full = { name: 'عميل مقارنة', diagnoses: [
  { at: '2026-09-01', scorePct: 40, R: { dims: [{ id: 'offer', count: 3 }, { id: 'team', count: 2 }], verdicts: [{ id: 'v1' }, { id: 'v2' }] } },
  { at: '2026-12-01', scorePct: 70, R: { dims: [{ id: 'offer', count: 1 }, { id: 'team', count: 2 }], verdicts: [{ id: 'v1' }] } }
] };
var sheet = F.sheet({ rec: full });
ok(sheet.indexOf('ورقة متابعة الـ٣ شهور') >= 0, 'الورقة بعنوانها');
ok(sheet.indexOf('عميل مقارنة') >= 0, 'اسم العميل في الورقة');
ok(!/جنيه|ريال|دولار|هامش|(^|\n)\s*السعر\s*[:：]/.test(sheet), 'الورقة فيها صفر مبلغ أو هامش أو سطر سعر');
ok(sheet.indexOf('المنتج والسعر') >= 0, 'اسم البُعد «المنتج والسعر» مش سطر سعر — مابيتلخبطش');
ok(!/استرجاع|تعويض|ضمان/.test(sheet), 'مفيش وعد استرداد ولا ضمان في الورقة');
ok(sheet.indexOf('اتحسن') >= 0, 'فيها ملخص التحسن');
var bare = F.sheet({ rec: { name: 'x', diagnoses: [{ at: '2026-09-01' }] } });
ok(bare.indexOf('مفيش مقارنة جاهزة') >= 0, 'تشخيص واحد = مفيش مقارنة، والورقة بتقول السبب');

ok(F.fmtDateAr('2027-03-01') === '١ مارس ٢٠٢٧', 'التاريخ بالعربي: ١ مارس ٢٠٢٧');
ok(!/[0-9]/.test(F.status(rec, '2026-12-11').line), 'سطر الحالة من غير أرقام لاتينية');
ok(!/[0-9]/.test(F.sheet({ rec: full }).replace(/[٠-٩]/g, '')), 'الورقة من غير أرقام لاتينية');

if (fails) { console.log(fails + ' فشل'); process.exit(1); }
console.log('كل تأكيدات متابعة الـ٣ شهور عدّت');
