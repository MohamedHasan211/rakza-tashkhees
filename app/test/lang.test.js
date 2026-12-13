/* فحص لغة النص: لازم يرفض الكلام اللي مش عربي (زي الحادثة: ٤ ثواني عربي طلعت هندي). */
const P = require('./_paths');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(P.mainFile, 'utf8');
function grab(name) {
  const i = src.indexOf('function ' + name + '(');
  const j = src.indexOf('\n}\n', i) + 3;
  return src.slice(i, j);
}
const f = new Function(grab('scriptOf') + '\n' + grab('looksLike') + '\nreturn { scriptOf, looksLike };')();
let fails = 0;
function ok(c, n) { if (c) console.log('ok  ' + n); else { console.log('FAIL ' + n); fails++; } }

const arabic = 'أنا ببيع خدمة تسويق للشركات الصغيرة وعندي مشكلة في السعر';
ok(f.looksLike(arabic, 'ar').ok, 'نص عربي عادي بيتقبل');
const hindi = 'मैं छोटी कंपनियों को मार्केटिंग सेवा बेचता हूं';
ok(!f.looksLike(hindi, 'ar').ok, 'نص هندي بيترفض');
const english = 'I sell marketing services to small companies';
ok(!f.looksLike(english, 'ar').ok, 'نص إنجليزي بيترفض لو اللغة عربي');
ok(f.looksLike(english, 'en').ok, 'نفس النص بيتقبل لو اللغة إنجليزي');
ok(!f.looksLike('', 'ar').ok, 'نص فاضي بيترفض');
ok(!f.looksLike('؟ ؟', 'ar').ok, 'علامات استفهام بس بترفض');
ok(f.looksLike('٣ عملاء عندي وبدور على شغل أكتر', 'ar').ok, 'نص بأرقام عربية بيتقبل');
const mixed = 'عندي ٣ عملاء marketing وببيع خدمة';
ok(f.looksLike(mixed, 'ar').ok, 'نص مختلط بس أغلبه عربي بيتقبل');
/* إجابة قصيرة جدًا على سؤال واحد: «أه» و«مفيش» عربي سليم ولازم يتقبل،
   كان بيترفض لأن الحد الأدنى ٤ حروف وبيطلع بنفس رسالة «التسجيل مش واضح» */
ok(f.looksLike('أه', 'ar').ok, 'إجابة قصيرة عربي (أه) بتتقبل');
ok(f.looksLike('مفيش', 'ar').ok, 'إجابة قصيرة عربي (مفيش) بتتقبل');
ok(!f.looksLike('OK', 'ar').ok, 'حرفين لاتيني لسه بيترفضوا');
ok(!f.looksLike('hi', 'en').ok === false, 'إنجليزي قصير بيتقبل لما اللغة إنجليزي');
console.log(fails ? fails + ' failed' : 'كل الاختبارات عدّت');
process.exit(fails ? 1 : 0);
