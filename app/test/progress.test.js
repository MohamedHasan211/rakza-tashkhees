/* سجل تقدم المتدرب: الدليل إجباري، و«التزم» بيتثبت بعدد بنود موثقة. */
const PATHS = require('./_paths');
const path = require('path');
global.window = global.window || {};
require(path.join(PATHS.uiDir, 'progress.js'));
var P = window.RakzaProgress;
var fails = 0;
function ok(c, n) { if (c) console.log('ok  ' + n); else { console.log('FAIL ' + n); fails++; } }
function eq(a, b, n) { ok(a === b, n + ' (got ' + a + ', want ' + b + ')'); }

var rec = { id: 'c1', progress: [] };
var r1 = P.add(rec, { at: '2026-12-10', session: 'جلسة ١', did: 'كتب جملة قيمته', evidence: 'تسجيل مكالمة', verdict: 'up' });
ok(r1.ok, 'بند كامل بيتقبل');
var r2 = P.add(rec, { at: '2026-12-17', session: 'جلسة ٢', did: 'مشى صفقة بخطوات', evidence: '', verdict: 'up' });
ok(!r2.ok && r2.why.join('|').indexOf('مفيش دليل') >= 0, 'بند من غير دليل بيترفض');
var r3 = P.add(rec, { at: '2026-12-17', session: 'جلسة ٢', did: 'مشى صفقة بخطوات', evidence: 'ملف الصفقة', verdict: 'flat' });
ok(r3.ok, 'بند تاني بيتقبل');
eq(P.summary(rec).count, 2, 'العدد ٢');
eq(P.summary(rec).committed, false, '«التزم» لسه مش مثبت بـ٢ بنود');
var r4 = P.add(rec, { at: '2026-12-24', session: 'جلسة ٣', did: 'جاب ٣ مكالمات', evidence: '٣ تسجيلات', verdict: 'up' });
ok(r4.ok, 'بند تالت بيتقبل');
eq(P.summary(rec).committed, true, '«التزم» بيتثبت بـ٣ بنود موثقة');
eq(P.summary(rec).up, 2, 'في تطور ٢');
ok(P.text(rec).indexOf('سجل التقدم (٣ بند)') >= 0, 'النص الداخلي فيه السجل');
ok(P.summary({}).line.indexOf('مش مثبت') >= 0, 'عميل من غير سجل: التزامه مش مثبت');
ok(P.add(null, { at: 'x', session: 's', did: 'd', evidence: 'e', verdict: 'up' }).ok === false, 'من غير عميل بيترفض');
console.log(fails ? fails + ' failed' : 'كل الاختبارات عدّت');
process.exit(fails ? 1 : 0);
