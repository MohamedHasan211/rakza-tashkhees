/* marsad-reference.test.js — المرجع حسب الوجهة:
   ١) السوشيال هو الافتراضي، والتلفزيون متاح.
   ٢) كل رقم منشور متعلّم إنه منشور، وكل رقم مقاس متعلّم إنه مقاس ومش مواصفة.
   ٣) الفرق بيتحسب بالاتجاه الصح، والجملة بتقول الفرق.
   ٤) مفيش رقم من غير مصدر. */
'use strict';
const PATHS = require('./_paths');
const path = require('path');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
const R = require(path.join(PATHS.marsadDir, 'reference.js'));

/* ١) الافتراضي سوشيال */
ok(R.DEFAULT_DESTINATION === 'social', 'الافتراضي مش سوشيال: ' + R.DEFAULT_DESTINATION);
ok(R.get().id === 'social', 'get() بيرجّع مش سوشيال');
ok(R.get('broadcastEu').lufs === -23, 'مرجع البث الأوروبي غلط');
ok(R.get('broadcastUs').lufs === -24, 'مرجع ATSC غلط');
ok(R.get('netflix').lufs === -27, 'مرجع نتفليكس غلط');
ok(R.get('حاجة-مش-موجودة').id === 'social', 'وجهة مجهولة مابترجعش للافتراضي');

/* ٢) المنشور والمقاس متفرّقين */
ok(R.get('social').published === false, 'السوشيال متعلّم كأن منصة نشرته');
ok(/محدش نشر/.test(R.get('social').whoSays), 'السوشيال مابيقولش إن مفيش جهة نشرت رقم');
ok(R.get('broadcastEu').published === true, 'EBU مش متعلّم كمنشور');
ok(/R128/.test(R.get('broadcastEu').whoSays), 'EBU من غير مرجع للتوثيق');

/* ٣) الفرق والجملة */
const a = R.compareLoudness(-27.3, 'social');
ok(a.gapLu === -13.3, 'الفرق غلط: ' + a.gapLu);
ok(a.direction === 'أهدى', 'الاتجاه غلط: ' + a.direction);
ok(/أهدى/.test(a.sentence) && /الترتيب/.test(a.sentence), 'الجملة مابتقولش الأثر: ' + a.sentence);
ok(!/[0-9]/.test(a.sentence), 'أرقام لاتينية في الجملة: ' + a.sentence);
const b = R.compareLoudness(-20.9, 'broadcastEu');
ok(b.gapLu === 2.1 && b.direction === 'أعلى', 'مقارنة البث غلط: ' + JSON.stringify({ g: b.gapLu, d: b.direction }));
const c = R.compareLoudness(-14, 'social');
ok(c.gapLu === 0 && /مطابقة/.test(c.sentence), 'المطابقة مش متقولة: ' + c.sentence);
const d = R.compareLoudness(null, 'social');
ok(d.gapLu === null && /مش مقاسة/.test(d.sentence), 'غياب القياس مش متقوّل: ' + d.sentence);

/* ٤) القمة الحقيقية */
const e = R.compareLoudness(-27.3, 'social', -10.7);
ok(e.peak && e.peak.referenceDb === -1, 'مرجع القمة مش موجود');
ok(e.peak.over === -9.7, 'فرق القمة غلط: ' + (e.peak && e.peak.over));

/* ٥) مفيش رقم من غير مصدر */
Object.keys(R.DESTINATIONS).forEach(function (k) {
  const d = R.DESTINATIONS[k];
  ok(typeof d.lufs === 'number' && isFinite(d.lufs), 'وجهة من غير رقم: ' + k);
  ok(typeof d.truePeakDb === 'number', 'وجهة من غير مرجع قمة: ' + k);
  ok(d.source && /^https?:\/\//.test(d.source), 'وجهة من غير مصدر: ' + k);
  ok(typeof d.published === 'boolean', 'وجهة من غير توضيح منشور/مقاس: ' + k);
  ok(d.whoSays && d.whoSays.length > 10, 'وجهة من غير «مين قال»: ' + k);
});

if (fail) { console.log('marsad-reference.test.js: ' + fail + ' فشل من ' + (n + fail)); process.exit(1); }
console.log('marsad-reference.test.js: ' + n + ' تحقق');
