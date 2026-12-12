/* مرصد — الأخطاء التقنية بالعربي على الشاشة.
   الخطأ الإنجليزي بيتسجل في السجل للمطور، لكن محمد بيقرا عربي بس. */
'use strict';

function arabicWhy(err) {
  const m = String((err && err.message) || err || '');
  if (/ENOENT|not found|no such file/i.test(m)) return 'الأداة مش موجودة على الجهاز';
  if (/ECONNREFUSED/i.test(m)) return 'الموقع مش رادّ (الاتصال اترفض)';
  if (/ENOTFOUND|getaddrinfo|EAI_AGAIN/i.test(m)) return 'مش لاقي عنوان الموقع (النت أو الاسم)';
  if (/ETIMEDOUT|timed? ?out/i.test(m)) return 'الموقع اتأخر وماردّش';
  if (/ECONNRESET|socket hang up/i.test(m)) return 'الاتصال اتقطع في النص';
  if (/certificate|TLS|SSL/i.test(m)) return 'شهادة الموقع مش مقبولة';
  if (/HTTP Error (\d{3})/i.test(m)) return 'الموقع رجّع ' + m.match(/HTTP Error (\d{3})/i)[1];
  if (/too many redirects/i.test(m)) return 'الموقع بيلف في تحويلات كتير';
  if (/maxBytes|too big|large/i.test(m)) return 'الملف أكبر من الحد المسموح';
  return 'حصل خطأ تقني — التفاصيل في السجل';
}

module.exports = { arabicWhy: arabicWhy };
