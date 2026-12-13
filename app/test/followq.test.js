/* followq.test.js — أسئلة المتابعة بتتولّد من جملة العميل نفسه، مش من محور.
   المواصفة اللي محمد اعتمدها: العميل كتب «المصاريف كانت ٨٠٪ من الدخل بسبب عدم تنظيمي للمرتب»،
   والسؤال الصح «الـ٨٠٪ دي شاملة الإيجار؟». اللي كان بيطلع قبل كده «الرقم ده جبته منين بالظبط؟»
   وده كان سؤال محفوظ لكل محور، مابيقراش الجملة.
   كل تحقق هنا مربوط بشرط من المواصفة، ولو الكود رجع للسؤال المحفوظ الاختبار بيفشل. */
const P = require('./_paths');
const path = require('path');
const fs = require('fs');
'use strict';
const assert = require('assert');
global.window = {};
require(path.join(P.uiDir, 'followq.js'));
const Q = window.RakzaFollowQ;
let n = 0;
function ok(c, m) { assert.ok(c, m); n++; }

/* الحالة الحقيقية: كلام العميل اللي محمد جرّب بيه */
const CASE = 'دخلي كان أقل من تلات شهور. آخر رقم ده جبته من شغلي كمدرسة، بس المصاريف اللي كنت بصرفها كانت أكتر، يعني حوالي ٨٠٪ من الدخل بتاعي، بسبب عدم تنظيمي للمرتب.';
const r = Q.build({ texts: [CASE] });

/* ١) السؤال المعتمد نفسه */
ok(r.length > 0, 'مفيش ولا سؤال من كلام العميل');
ok(r[0].question === 'الـ٨٠٪ دي شاملة الإيجار؟', 'أول سؤال مش السؤال المعتمد: ' + r[0].question);

/* ٢) السؤال المحفوظ القديم اتشال خالص: مفيش طلب رقم مجرّد، ومفيش قالب لكل محور */
ok(!/جبته منين بالظبط/.test(r.map(x => x.question).join(' ')), 'لسه فيه سؤال «الرقم ده جبته منين»');
ok(!Q.ASKS, 'لسه فيه جدول أسئلة محفوظة لكل محور (ASKS)');
ok(r.every(x => x.question.indexOf('«') >= 0 || x.figure), 'فيه سؤال مش بيشاور على كلام العميل');

/* ٣) كل سؤال: أقصر من الجملة اللي بيرد عليها، وبيسأل عن حاجة واحدة */
r.forEach(q => {
  ok(q.sentence && q.question.length < q.sentence.length,
    'السؤال مش أقصر من جملة العميل: «' + q.question + '» (' + q.question.length + ') مقابل «' + q.sentence + '» (' + (q.sentence || '').length + ')');
  ok((q.question.match(/[؟?]/g) || []).length === 1, 'السؤال فيه أكتر من علامة استفهام: ' + q.question);
  ok(!!q.quote, 'السؤال من غير الاقتباس اللي جاي منه');
});

/* ٤) المحور سياق مش مصدر: السؤال مابيبدأش باسم محور، ومابيتكررش نفس المحور كنص */
['المنتج والسعر', 'الفريق', 'طريقة البيع', 'المشكلة', 'الأرقام', 'العميل وقراره'].forEach(function (name) {
  ok(r.every(x => x.question.indexOf(name) < 0), 'اسم المحور «' + name + '» دخل في نص السؤال');
});
ok(r.every(x => x.dim === 'money'), 'المحور مظبوطش كسياق على كلامه عن الفلوس: ' + JSON.stringify(r.map(x => x.dim)));

/* ٥) نفس الكلام = نفس الأسئلة (مفيش عشوائية) */
ok(JSON.stringify(Q.build({ texts: [CASE] })) === JSON.stringify(r), 'نفس الكلام طلّع أسئلة مختلفة');

/* ٦) الحالات الفاضية */
ok(Q.build({}).length === 0, 'build({}) طلّع سؤال');
ok(Q.build(null).length === 0, 'build(null) طلّع سؤال');
ok(Q.build({ texts: [''] }).length === 0, 'نص فاضي طلّع سؤال');
ok(Q.build({ verdicts: [{ dim: 'money', evidence: [{ q: 't_pre_runway', value: 'أقل من ٣ شهور' }] }] }).length === 0,
  'الأسئلة لسه بتتولد من التحليل مش من كلام العميل');

/* ٧) أقصى عدد ٣، ونوع واحد لكل سؤال */
const LONG = CASE + ' مفيش متابعة بعد عرض السعر. السعر أغلى من المنافس ومفيش فرق واضح. آخر رقم ده جبته من شغلي كمدرسة.';
const many = Q.build({ texts: [LONG] });
ok(many.length <= Q.MAX, 'أكتر من ' + Q.MAX + ' أسئلة');
ok(new Set(many.map(x => x.type)).size === many.length, 'سؤالين من نفس النوع');

/* ٨) السؤال اللي اتسأل قبل كده مابيتكررش */
const again = Q.build({ texts: [CASE], asked: [r[0].question] });
ok(again.every(x => x.question !== r[0].question), 'السؤال اللي اتسأل رجع تاني');

/* ٩) نفي الروتين: «مفيش متابعة» → سؤال بيفرّق بين «خالص» و«أحيانًا» */
const neg = Q.build({ texts: ['المندوب بيسيب العميل بعد عرض السعر ومفيش متابعة.'] });
ok(neg.length === 1 && /مفيش متابعة/.test(neg[0].question) && /مفيش خالص/.test(neg[0].question),
  'سؤال النفي مش مبني على جمله: ' + JSON.stringify(neg.map(x => x.question)));

/* ١٠) شرط القبول لأي سؤال جاي من بره (موديل مثلاً) */
ok(Q.accepts('«المصاريف كانت أكتر» أكتر من إيه؟', 'بس المصاريف اللي كنت بصرفها كانت أكتر، يعني حوالي ٨٠٪ من الدخل بتاعي'), 'سؤال سليم اترفض');
ok(!Q.accepts('إيه رأيك في الشغل؟', 'بس المصاريف اللي كنت بصرفها كانت أكتر'), 'سؤال من غير اقتباس اتحسب مقبول');
ok(!Q.accepts('«المصاريف» — قول لي بالظبط إيه اللي حصل في الشغل في السنتين اللي فاتوا كلهم؟', 'المصاريف كانت أكتر'), 'سؤال أطول من الجملة اتحسب مقبول');

/* ١١) الشاشة بتغذي المولّد بكلام العميل من الفويس نوت */
const ui = fs.readFileSync(path.join(P.uiDir, 'ui.js'), 'utf8');
ok(/function clientSentencesOf\(rec\)/.test(ui), 'مفيش دالة بتجمع كلام العميل');
ok(/FQ\.build\(\{ texts: clientSentencesOf\(rec\)/.test(ui), 'المولّد مابياخدش كلام العميل');
ok(/rec\.voice\.note\.text/.test(ui) || /v\.note && v\.note\.text/.test(ui), 'الفويس نوت مش داخل في كلام العميل');

console.log('followq.test.js: ' + n + ' تحقق');
