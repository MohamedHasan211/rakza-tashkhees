/* مقارنة تشخيصين لنفس العميل عبر الزمن */
const P = require('./_paths');
const path = require('path');
global.window = global.window || {};
require(path.join(P.uiDir, 'history.js'));
var H = window.RakzaHistory;
var fails = 0;
function ok(c, n) { if (c) console.log('ok  ' + n); else { console.log('FAIL ' + n); fails++; } }
function eq(a, b, n) { ok(a === b, n + ' (got ' + a + ', want ' + b + ')'); }

var s1 = { at: '2026-12-10', scorePct: 40, R: { verdicts: [{ dim: 'offer' }, { dim: 'process' }, { dim: 'team' }], dims: [{ id: 'offer', count: 3 }, { id: 'process', count: 2 }, { id: 'team', count: 1 }] } };
var s2 = { at: '2027-03-10', scorePct: 70, R: { verdicts: [{ dim: 'offer' }], dims: [{ id: 'offer', count: 1 }, { id: 'process', count: 0 }, { id: 'team', count: 1 }] } };
var cmp = H.compare([s2, s1]);
ok(cmp.ok, 'مقارنة بين تشخيصين بتشتغل');
eq(cmp.from, '2026-12-10', 'الترتيب بالتاريخ: الأول');
eq(cmp.to, '2027-03-10', 'الترتيب بالتاريخ: الآخر');
var score = cmp.rows.filter(function (r) { return r.key === 'score'; })[0];
eq(score.trend, 'better', 'النتيجة اتحسنت');
var offer = cmp.rows.filter(function (r) { return r.key === 'dim:offer'; })[0];
eq(offer.before, 3, 'إشارات المنتج كانت ٣');
eq(offer.after, 1, 'إشارات المنتج بقت ١');
eq(offer.trend, 'better', 'إشارات أقل = أحسن');
var proc = cmp.rows.filter(function (r) { return r.key === 'dim:process'; })[0];
eq(proc.trend, 'better', 'طريقة البيع اتحسنت');
var team = cmp.rows.filter(function (r) { return r.key === 'dim:team'; })[0];
eq(team.trend, 'flat', 'الفريق وقف زي ما هو');
eq(cmp.better, 4, '٤ بنود اتحسنت (النتيجة + المنتج + طريقة البيع + عدد الفجوات)');
eq(cmp.flat, 1, 'بند واحد وقف');
ok(H.text(cmp).indexOf('كان') >= 0 && H.text(cmp).indexOf('بقى') >= 0, 'النص فيه كان/بقى');
ok(!H.compare([s1]).ok, 'تشخيص واحد مش كفاية');
ok(H.compare([]).rows.length === 0, 'مفيش بيانات = مفيش صفوف');
console.log(fails ? fails + ' failed' : 'كل الاختبارات عدّت');
process.exit(fails ? 1 : 0);
