/* marsad-cap.test.js — السقف اليومي للشغل التقيل.

   محمد قال «خليه 18 ساعه في اليوم» (١٥ ديسمبر ٢٠٢٦). السقف الافتراضي قبل كده كان
   ١٨٠ دقيقة (٣ ساعات). الرقم بقى مرة واحدة في resources.js، وworker.js بياخده من
   هناك، عشان مايبقاش فيه رقمين يتفرقوا.

   الاختبار بيفشل لو: الرقم رجع ١٨٠، أو حد كتب رقم تاني جوه worker.js، أو السقف
   مااشتغلش على الحقيقة (الشغل بيقف عند ١٨٠ تاني). */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const PATHS = require('./_paths');
const res = require(path.join(PATHS.marsadDir, 'resources.js'));

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-cap-')); }

/* ---------- ١) الرقم ---------- */
ok(res.DEFAULT_CAP_MINUTES === 1080, 'السقف الافتراضي لازم ١٠٨٠ دقيقة (١٨ ساعة) — طلع ' + res.DEFAULT_CAP_MINUTES);
ok(res.capMinutesOf(undefined) === 1080 && res.capMinutesOf(0) === 1080 && res.capMinutesOf(null) === 1080,
  'من غير رقم = الافتراضي ١٨ ساعة');
ok(res.capMinutesOf(300) === 300, 'لو حد حدد رقم في ملف الدور، يتحترم');

/* ---------- ٢) السقف بيشتغل على الحقيقة ---------- */
{
  const root = tmp();
  const fresh = res.capped(root);
  ok(fresh.capped === false && fresh.capMinutes === 1080, 'مجلد جديد: مش مقفول، والسقف ١٨ ساعة');

  /* ٤ ساعات شغل: بالسقف القديم (٣ ساعات) كان هيقفل — بالسقف الجديد بيكمّل.
     ده بالظبط اللي بيفشل لو حد رجّع ١٨٠. */
  res.noteHeavy(root, 4 * 3600);
  const after4 = res.capped(root);
  ok(after4.capped === false, '٤ ساعات شغل مش المفروض تقفل اليوم (السقف ١٨ ساعة) — used=' + after4.usedMinutes);
  ok(after4.usedMinutes === 240 && after4.capMinutes === 1080, 'الدقايق المحسوبة والسقف صح');

  /* ١٧ ساعة و٥٩ دقيقة: لسه بيكمّل */
  res.noteHeavy(root, (17 * 60 + 59) * 60 - 4 * 3600);
  ok(res.capped(root).capped === false, '١٧:٥٩ لسه تحت السقف');

  /* دقيقة زيادة: يقفل، والرسالة بتقول ١٨ ساعة */
  res.noteHeavy(root, 60);
  const at = res.capped(root);
  ok(at.capped === true, '١٨ ساعة بالظبط = وقف');
  ok(at.capMinutes === 1080, 'اللي اتقفل عليه ١٠٨٠');
  ok(res.capText(at.capMinutes) === '18 ساعة', 'سبب التوقف بالكلام: 18 ساعة — طلع «' + res.capText(at.capMinutes) + '»');
}

/* ---------- ٣) سقف الدور بيتحترم في الحساب ---------- */
{
  const root = tmp();
  res.noteHeavy(root, 200 * 60);
  ok(res.capped(root, 300).capped === false, 'سقف ٣٠٠ دقيقة: ٢٠٠ لسه تحت');
  ok(res.capped(root, 180).capped === true, 'لو حد حط ١٨٠ بنفسه: ٢٠٠ فوق السقف');
}

/* ---------- ٤) الكلام ---------- */
ok(res.capText(1080) === '18 ساعة', '1080 = 18 ساعة');
ok(res.capText(180) === '3 ساعات', '180 = 3 ساعات');
ok(res.capText(60) === 'ساعة' && res.capText(120) === 'ساعتين', 'ساعة/ساعتين');
ok(res.capText(90) === 'ساعة و30 دقيقة', 'ساعة ونص');
ok(res.capText(45) === '45 دقيقة', 'أقل من ساعة بالدقايق');

/* ---------- ٥) مفيش رقم تاني في الكود ---------- */
{
  const worker = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
  ok(!/\|\|\s*180/.test(worker), 'worker.js فيه رقم سقف مكتوب بإيده (|| 180) — لازم ياخده من resources.js');
  const uses = (worker.match(/res\.capMinutesOf\(/g) || []).length;
  ok(uses === 2, 'worker.js لازم ياخد السقف من resources.js في المكانين — لقيت ' + uses);
  ok(/res\.capText\(/.test(worker), 'سبب التوقف لازم يتكتب بالكلام (ساعات) مش «1080 دقيقة»');
  const resSrc = fs.readFileSync(path.join(PATHS.marsadDir, 'resources.js'), 'utf8');
  ok(!/capMinutes\s*\|\|\s*180/.test(resSrc), 'resources.js لسه فيه 180 قديم');
}

console.log('marsad-cap.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);
