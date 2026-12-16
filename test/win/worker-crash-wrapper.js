/* worker-crash-wrapper.js — غلاف للاختبار فقط، وبرّه مجلد التطبيق (app/) عشان
   مايتشحنش مع البرنامج. بيحمّل العامل الحقيقي بنفس وسائط سطر الأوامر، وبعد ما
   العامل يبدأ بيرمي استثناء من غير ما يتلقّط — عشان يتأكد إن حارس العامل بيسجل
   الموت بالـstack في السجل بدل ما يختفي.

   الاستخدام (من الاختبار): node test/win/worker-crash-wrapper.js <role.json> once */
'use strict';
require('../../app/marsad/worker.js');
setTimeout(function () { throw new Error('عطل من الغلاف — الاختبار بس'); }, 400);
