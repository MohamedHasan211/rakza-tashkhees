/* اختبار إشارات العميل: كل إشارة بجملة حرفية من كلامه */
const P = require('./_paths');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ctx = { window: {}, console: console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(P.uiDir, 'signals.js'), 'utf8'), ctx);
const S = ctx.window.RakzaSignals;

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }
function eq(a, b, m) { ok(a === b, m + ' (got ' + JSON.stringify(a) + ')'); }

const t = 'أنا ببيع مضخات. المشكلة إن المندوب بيسيب العميل بعد عرض السعر. أنا لوحدي في الشغل.';
const list = S.extract(t);

ok(list.length > 0, 'فيه إشارات');
ok(list.every(x => t.indexOf(x.quote) >= 0), 'كل جملة موجودة بالحرف في النص');
ok(list.every(x => x.dim && x.keyword), 'كل إشارة ليها بُعد وكلمة');
ok(list.some(x => x.dim === 'process'), 'فيه إشارة على طريقة البيع');
ok(list.some(x => x.dim === 'team'), 'فيه إشارة على الفريق');

/* مفيش نص = مفيش إشارة */
eq(S.extract('').length, 0, 'نص فاضي = صفر إشارة');
eq(S.extract('   ').length, 0, 'مسافات = صفر إشارة');

/* جملة عامة من غير كلمات مفتاحية = مفيش إشارة */
eq(S.extract('مساء الخير يا فندم').length, 0, 'جملة من غير مؤشر = مفيش إشارة');

/* حد أقصى ٣ في البُعد الواحد */
const many = 'السعر عالي. السعر مش مناسب. السعر غالي جدا. العرض ضعيف. القيمة مش واضحة.';
const l2 = S.extract(many);
eq(l2.filter(x => x.dim === 'offer').length <= 3, true, 'مش أكتر من ٣ إشارات في البُعد');

/* مفيش تكرار لنفس الجملة في نفس البُعد */
const dup = 'المشكلة إن المندوب بيسيب العميل.';
const l3 = S.extract(dup + ' ' + dup);
const keys = l3.map(x => x.dim + '|' + x.quote);
eq(keys.length, new Set(keys).size, 'مفيش تكرار');

/* الملخص والنص */
const sum = S.summary(t);
ok(sum.line.indexOf('إشار') >= 0, 'الملخص بيتكلم عن الإشارات');
/* التجميع بالجملة: الجملة مرة واحدة، والأبعاد في سطر واحد */
eq(sum.count, sum.groups.length, 'الرقم = عدد الجمل المختلفة');
const quotes = sum.groups.map(g => g.quote);
eq(quotes.length, new Set(quotes).size, 'مفيش جملة مكررة في العرض');
ok(sum.groups.every(g => Array.isArray(g.dims) && g.dims.length >= 1), 'كل جملة ليها بُعد واحد على الأقل');
const oneLine = 'المشكلة إن المندوب بيسيب العميل بعد عرض السعر.';
const s1 = S.summary(oneLine);
eq(s1.count, 1, 'جملة واحدة = رقم ١ مش ٦');
ok(s1.line.indexOf('١ جملة') >= 0, 'الملخص بيقول جملة واحدة');
const g1 = S.groups(oneLine)[0];
ok(g1.dims.length >= 2, 'الجملة الواحدة بتاخد أكتر من بُعد في سطر واحد');
ok(S.text(t).indexOf('مش أحكام') >= 0, 'النص بيوضّح إنها إشارات مش أحكام');
eq(S.summary('').line, 'مفيش إشارة من كلام العميل', 'ملخص النص الفاضي');

console.log(pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
