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

/* ---------- ٤ب) السقف من ملف الدور، بيتقرا وقت السؤال ----------
   محمد بيغيّر الساعات من الشاشة، والرقم بيتكتب في role.json. العامل لازم يقراه من
   جديد، وإلا التغيير كان محتاج إعادة تشغيل (ومعاها موت شغلانة شغالة). */
{
  const dir = tmp();
  const rp = path.join(dir, 'role.json');
  fs.writeFileSync(rp, JSON.stringify({ name: 'rakza', storage: '../marsad-data/rakza', browserProfile: '../marsad-browser/rakza' }));
  ok(res.capMinutesFromRole(rp, undefined) === 1080, 'ملف دور من غير الرقم = الافتراضي ١٨ ساعة');
  fs.writeFileSync(rp, JSON.stringify({ name: 'rakza', dailyCapMinutes: 300 }));
  ok(res.capMinutesFromRole(rp, 1080) === 300, 'الرقم اللي في الملف بيتحترم (٣٠٠)');
  fs.writeFileSync(rp, JSON.stringify({ name: 'rakza', dailyCapMinutes: 0 }));
  ok(res.capMinutesFromRole(rp, 1080) === 1080, 'صفر مش سقف — الافتراضي');
  fs.writeFileSync(rp, JSON.stringify({ name: 'rakza', dailyCapMinutes: 'كلام' }));
  ok(res.capMinutesFromRole(rp, 1080) === 1080, 'رقم مش صالح = الافتراضي، مش انفجار');
  fs.writeFileSync(rp, '{مقطوع');
  ok(res.capMinutesFromRole(rp, 1080) === 1080, 'ملف مقطوع = الافتراضي، مش انفجار');
  ok(res.capMinutesFromRole(path.join(dir, 'مش-موجود.json'), 1080) === 1080, 'ملف مش موجود = الافتراضي');
  ok(res.capMinutesFromRole(null, 900) === 900, 'من غير ملف دور: اللي اتبعت في الوسيط');
}

/* ---------- ٥) مفيش رقم تاني في الكود ---------- */
{
  const worker = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
  ok(!/\|\|\s*180/.test(worker), 'worker.js فيه رقم سقف مكتوب بإيده (|| 180) — لازم ياخده من resources.js');
  const uses = (worker.match(/res\.capMinutes(Of|FromRole)\(/g) || []).length;
  ok(uses === 2, 'worker.js لازم ياخد السقف من resources.js في المكانين — لقيت ' + uses);
  ok(/res\.capText\(/.test(worker), 'سبب التوقف لازم يتكتب بالكلام (ساعات) مش «1080 دقيقة»');
  ok((worker.match(/res\.capMinutesFromRole\(/g) || []).length === 2,
    'العامل لازم يقرا السقف من ملف الدور وقت السؤال في المكانين');
  const resSrc = fs.readFileSync(path.join(PATHS.marsadDir, 'resources.js'), 'utf8');
  ok(!/capMinutes\s*\|\|\s*180/.test(resSrc), 'resources.js لسه فيه 180 قديم');
}

/* ---------- ٦) الخانة في الشاشة: بتعرض المخزَّن وبتكتب في ملف الدور ---------- */
{
  const main = fs.readFileSync(path.join(PATHS.appDir, 'main.js'), 'utf8');
  ok(/function capNow\(/.test(main) && /function capSetHours\(/.test(main), 'مفيش قراءة/كتابة للسقف في main');
  ok(/dailyCapMinutes = minutes/.test(main), 'الكتابة مش بتحط dailyCapMinutes في ملف الدور');
  ok(/capHours: cap\.hours/.test(main), 'حالة الخلفية مش بترجّع الساعات للشاشة');
  ok(/h < 1 \|\| h > 24/.test(main), 'مفيش حد للساعات (١..٢٤)');
  const preload = fs.readFileSync(path.join(PATHS.appDir, 'preload.js'), 'utf8');
  ok(/marsad:\s*bg|bg:\s*function|\.bg\b/.test(preload), 'الواجهة مابتوصلش للكتابة');

  const ui = fs.readdirSync(path.join(PATHS.appDir, 'ui', '_parts')).filter(function (f) { return /^ui\.\d+\.txt$/.test(f); })
    .map(function (f) { return fs.readFileSync(path.join(PATHS.appDir, 'ui', '_parts', f), 'utf8'); }).join('\n');
  ok(/capHours/.test(ui), 'خانة الساعات مش في الشاشة');
  ok(/ساعة في اليوم/.test(ui), 'الشاشة مابتقولش الساعات المحفوظة');
  ok(/الافتراضي/.test(ui), 'الشاشة مابتفرّقش بين المحفوظ والافتراضي');
}

console.log('marsad-cap.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);
