/* مرصد — الأخطاء التقنية بالعربي على الشاشة.
   الخطأ الإنجليزي بيتسجل في السجل للمطور، لكن محمد بيقرا عربي بس. */
'use strict';

function arabicWhy(err) {
  /* الكود جزء من الرسالة: خطأ زي Error('boom') مع code=ECONNRESET كان بيتحوّل
     «خطأ تقني» لأن المطابقة كانت على النص بس. */
  const code0 = String((err && (err.code || err.cause_code)) || '');
  const m = (code0 ? code0 + ' ' : '') + String((err && err.message) || err || '');
  if (/traineddata|tessdata/i.test(m)) return m; /* الرسالة نفسها بتقول الملف الناقص */
  if (/ENOENT|not found|no such file/i.test(m)) return 'الأداة مش موجودة على الجهاز';
  /* بحث مجاني بيرد بصفحة تحقق (202 أو صفحة «مش بوت») — ده رفض للطلب مش عطل في البرنامج */
  if (/\b202\b|bot|captcha|unusual traffic|anomaly|رفض الطلب|صفحة تحقق/i.test(m)) return 'البحث المجاني رفض الطلب (تحقق إنك مش بوت) — مش عطل في البرنامج، والمصادر مش جاية من هنا';
  if (/Brave.*\b(401|403)\b/i.test(m)) return 'مفتاح البحث المدفوع مرفوض — اتأكد إنه صح وإن الحساب شغال';
  if (/ECONNREFUSED/i.test(m)) return 'الموقع مش رادّ (الاتصال اترفض)';
  if (/ENOTFOUND|getaddrinfo|EAI_AGAIN/i.test(m)) return 'مش لاقي عنوان الموقع (النت أو الاسم)';
  if (/ETIMEDOUT|EDEADLINE|timed? ?out/i.test(m)) return 'الموقع اتأخر وماردّش';
  /* الرسايل العربي اللي الكود نفسه بيكتبها (مهلة السوكيت، المهلة الكاملة) —
     قبل كده مكانتش معروفة، فكانت بتطلع «حصل خطأ تقني — التفاصيل في السجل». */
  if (/وقت أطول|المهلة الكاملة/.test(m)) return 'الموقع اتأخر وماردّش';
  if (/أكبر من السقف|ETOOBIG/.test(m)) return 'المحتوى أكبر من الحد المسموح';
  if (/رابط مش صالح|EBADURL/.test(m)) return 'رابط الموقع مش صالح';
  if (/ECONNRESET|socket hang up/i.test(m)) return 'الاتصال اتقطع في النص';
  if (/certificate|TLS|SSL/i.test(m)) return 'شهادة الموقع مش مقبولة';
  if (/HTTP Error (\d{3})/i.test(m)) return 'الموقع رجّع ' + m.match(/HTTP Error (\d{3})/i)[1];
  if (/too many redirects/i.test(m)) return 'الموقع بيلف في تحويلات كتير';
  if (/maxBytes|too big|large/i.test(m)) return 'الملف أكبر من الحد المسموح';
  if (/Parse Error|Expected HTTP|invalid response|HPE_INVALID/i.test(m)) return 'رد الموقع مش مفهوم (مش صفحة ولا فيد)';
  if (/aborted|premature close|ECONNABORTED/i.test(m)) return 'الاتصال اتقطع قبل ما يخلص';
  /* خطأ مش معروف: بنسمّي الكود اللي جاي من النظام بدل «خطأ تقني» الفاضي، عشان
     محمد يشوف نوع المشكلة من غير ما يفتح السجل. الكود مش شرح، لكنه اسم. */
  const code = String((err && err.code) || '').trim() || (m.match(/\b(E[A-Z]{2,}|ERR_[A-Z_]+)\b/) || [])[1] || '';
  return code ? ('حصل خطأ تقني (' + code + ') — التفاصيل في السجل') : 'حصل خطأ تقني — التفاصيل في السجل';
}

module.exports = { arabicWhy: arabicWhy };
