/* followq.test.js — كل سؤال متابعة مبني على إجابة العميل ومقتبس منها، وبيسأل حاجة واحدة، و٣ بالكتير. */
const P = require('./_paths');
const path = require('path');
'use strict';
const assert = require('assert');
global.window = {};
require(path.join(P.uiDir, 'followq.js'));
const Q = window.RakzaFollowQ;
let n = 0;
function ok(c, m) { assert.ok(c, m); n++; }

const verdicts = [
  { dim: 'process', evidence: [{ q: 'q_proc_channels', value: 'واتساب' }] },
  { dim: 'offer', evidence: [{ q: 'q_offer_price_vs', value: 'أغلى' }] },
  { dim: 'team', evidence: [{ q: 'q_team_who', value: 'أنا لوحدي' }] },
  { dim: 'money', evidence: [{ q: 'q_money_deals', value: '٥ صفقات في الشهر' }] },
  { dim: 'buyer', evidence: [{ q: 'q_buyer_who', value: 'صاحب الشركة' }] },
  { dim: 'problem', evidence: [{ q: 'q_prob_shape', value: 'مفيش متابعة' }] }
];
const r = Q.build({ verdicts });
ok(r.length === Q.MAX, 'عدد الأسئلة ' + r.length + ' مش ٣');
r.forEach(q => {
  ok(q.text.indexOf('«' + q.quoted + '»') >= 0, 'السؤال مش مقتبس من إجابة العميل: ' + q.text);
  ok(q.text.indexOf('آخر ٣ مرات') < 0, 'لسه فيه القالب القديم');
});
ok(r[0].dim === 'process' && r[0].text.indexOf('واتساب') >= 0, 'أول سؤال مش مبني على إجابة طريقة البيع');
ok(new Set(r.map(q => q.dim)).size === 3, 'الأسئلة مش من محاور مختلفة');

/* نص السؤال نفسه بيتعرض بدل مفتاح إنجليزي */
const labeled = Q.build({ verdicts: [{ dim: 'process', evidence: [{ q: 'q_proc_channels', value: 'واتساب', label: 'بتوصل للعميل عن طريق إيه؟' }] }] });
ok(labeled[0].text.indexOf('بتوصل للعميل عن طريق إيه؟') >= 0, 'نص السؤال مش ظاهر في السؤال الجديد');
ok(labeled[0].text.indexOf('q_proc_channels') < 0, 'مفتاح إنجليزي ظهر في نص السؤال');

/* مفيش قالب واحد بيتلزق على كل الإجابات */
const shapes = r.map(q => q.ask);
ok(new Set(shapes).size === shapes.length, 'سؤالين بنفس الطلب');

/* الحالات الفاضية: مفيش كلام من العميل = مفيش سؤال متابعة (السؤال العام الافتراضي اتشال) */
const empty = Q.build({});
ok(empty.length === 0, 'الحالة الفاضية طلّعت سؤال من غير كلام العميل: ' + JSON.stringify(empty.map(q => q.text)));
ok(Q.build(null).length === 0, 'build(null) طلّع سؤال');
const noValue = Q.build({ verdicts: [{ dim: 'process', evidence: [] }, { dim: 'offer' }] });
ok(noValue.length === 0, 'إشارة من غير إجابة العميل طلّعت سؤال من غير اقتباس');

/* التكرار: محور واحد مرتين = سؤال واحد */
const dup = Q.build({ verdicts: [{ dim: 'money', evidence: [{ value: '١٠' }] }, { dim: 'money', evidence: [{ value: '٢٠' }] }] });
ok(dup.length === 1 && dup[0].quoted === '١٠', 'التكرار مش متشال');

/* الأرقام العربية والعربي في الإجابة بيفضلوا زي ما هم */
const ar = Q.build({ verdicts: [{ dim: 'money', evidence: [{ value: '٥ صفقات' }] }] });
ok(ar[0].text.indexOf('٥ صفقات') >= 0, 'الاقتباس اتغيّر');

console.log('followq.test.js: ' + n + ' تحقق');
