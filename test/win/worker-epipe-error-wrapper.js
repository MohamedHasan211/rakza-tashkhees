/* worker-epipe-error-wrapper.js — غلاف للاختبار فقط، برّه app/.
   بيرمي عطل حقيقي في نص الشغل، وكوده EPIPE — الشكل اللي كان بيتبلع قبل كده
   (المراجع ١٧ ديسمبر: عطل بكود EPIPE اتلغى والعامل عاش، والشغلانة اتسابت
   «بتشتغل» للأبد). الغلاف بيحمّل العامل الحقيقي بنفس وسائط سطر الأوامر.
   الاستخدام: node test/win/worker-epipe-error-wrapper.js <role.json> */
'use strict';
require('../../app/marsad/worker.js');
setTimeout(function () {
  const e = new Error('عطل حقيقي في الشغل بكود EPIPE — الاختبار بس');
  e.code = 'EPIPE';
  throw e;
}, 400);
