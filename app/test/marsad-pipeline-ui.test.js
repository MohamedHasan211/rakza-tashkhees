/* marsad-pipeline-ui.test.js — واجهة خط التعديل:
   ١) الكارت مقفول افتراضياً، والفتح بيحتاج ضغطة من محمد.
   ٢) مفتاح الإيقاف موجود في الشاشة وبيروح لقناة الإيقاف.
   ٣) كل قناة تعديل في main.js ليها دالة في preload، والشاشة مابتكلّمش قناة مش موجودة.
   ٤) مفيش رقم مخترع: اللي مش معروف بيتكتب «مش متشغّلة لسه» مش صفر.
   ٥) المرجع: أي وجهة «مقاسة/تقدير» لازم تكون published:false. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const path = require('path');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const main = fs.readFileSync(PATHS.mainFile, 'utf8');
const pre = fs.readFileSync(path.join(PATHS.appDir, 'preload.js'), 'utf8');
const ui = fs.readFileSync(path.join(PATHS.uiDir, 'ui.js'), 'utf8');

/* ١) القنوات والدوال */
const chans = [];
main.replace(/ipcMain\.handle\('(marsad:mod-[a-z-]+)'/g, function (_, c) { chans.push(c); return _; });
['marsad:mod-state', 'marsad:mod-list', 'marsad:mod-enable', 'marsad:mod-propose', 'marsad:mod-apply', 'marsad:mod-rollback', 'marsad:mod-kill'].forEach(function (c) {
  ok(chans.indexOf(c) >= 0, 'قناة ناقصة: ' + c);
  ok(pre.indexOf("invoke('" + c + "'") >= 0, 'preload مابيستدعيش: ' + c);
});
const used = (ui.match(/api\.marsad\.(mod[A-Za-z]+)/g) || []).map(function (x) { return x.split('.')[2]; });
ok(used.length > 0, 'الشاشة مابتكلّمش التعديل');
Array.from(new Set(used)).forEach(function (m) {
  ok(new RegExp('\\b' + m + '\\s*:').test(pre), 'الشاشة بتنادي دالة مش موجودة: ' + m);
});

/* ٢) مقفول افتراضياً */
ok(/s\.modsEnabled !== true\) s\.modsEnabled = false/.test(main), 'الإعداد مش مفروض مقفول افتراضياً');
ok(/modsEnabled: function \(\) \{ return settings\(\)\.modsEnabled === true; \}|enabled: function \(\) \{ return settings\(\)\.modsEnabled === true; \}/.test(main),
  'خط التعديل مابياخدش حالة الفتح من الإعدادات');
const uiBlock = ui.slice(ui.indexOf("el('h2', { text: 'التعديل' })"), ui.indexOf('/* التايم لاين'));
ok(/التعديل مقفول/.test(uiBlock), 'الشاشة مابتقولش إن التعديل مقفول');
ok(/افتح التعديل/.test(uiBlock), 'مفيش زرار فتح');
ok(/api\.marsad\.modEnable\(true\)/.test(uiBlock), 'زرار الفتح مابيروحش لقناة الفتح');
ok(!/modApply/.test(uiBlock.split('افتح التعديل')[0]), 'الشاشة بتعرض تنفيذ قبل الفتح');

/* ٣) مفتاح الإيقاف */
ok(/إيقاف فوري/.test(uiBlock), 'مفيش مفتاح إيقاف في الشاشة');
ok(/api\.marsad\.modKill\(/.test(uiBlock), 'مفتاح الإيقاف مابيروحش لقناة الإيقاف');
ok(/btn-danger/.test(uiBlock), 'مفتاح الإيقاف مش باين كلون تحذير');

/* ٣ب) مفيش حلقة رسم: الجلب مايعملش render، والشاشة بتجيب مرة واحدة */
{
  const g0 = ui.indexOf('function marsadModFetch');
  const grab = ui.slice(g0, ui.indexOf('function marsadModRefresh', g0));
  ok(grab.indexOf('render()') < 0, 'marsadModFetch بيعمل render — ده بيعمل حلقة لا نهائية');
  ok(/if \(!marsadView\.loaded\) marsadRefresh\(\)/.test(ui), 'الشاشة بتجيب في كل رسم من غير حارس');
  ok(/if \(marsadView\.loaded && !force\) return Promise\.resolve\(\)/.test(ui), 'مفيش حارس ضد الجلب المتكرر');
  ok(/marsadRefresh\(true\)/.test(ui), 'زرار التحديث مابيجبرش الجلب');
}

/* ٣ج) زرار «نفّذ» مايبانش وهو ممنوع: الحالة المتوقفة بتقول السبب بدل الزرار */
{
  const blk = ui.slice(ui.indexOf('var applyBlocked'), ui.indexOf('items.forEach', ui.indexOf('var applyBlocked')));
  ok(/applyBlocked/.test(blk) && /mst\.killed/.test(blk), 'حالة الإيقاف مابتتحسبش في زرار التنفيذ');
  const btnBlock = ui.slice(ui.indexOf("if (it.state === 'proposed')"), ui.indexOf('if (it.before)'));
  ok(/if \(applyBlocked\)/.test(btnBlock), 'الزرار مابيتشيّكش على الحالة قبل ما يبان');
  ok(/التنفيذ مش متاح دلوقتي/.test(btnBlock), 'مفيش جملة بتقول ليه التنفيذ مش متاح');
  ok(btnBlock.indexOf('نفّذ') > btnBlock.indexOf('applyBlocked'), 'الزرار لسه بيبان قبل فحص الحالة');
}

/* ٤) مفيش رقم مخترع */
ok(/الاختبارات: مش متشغّلة لسه/.test(uiBlock), 'الحالة قبل الاختبارات مابتقولش إنها مش متشغّلة');
ok(!/الاختبارات: ٠|0 اختبار/.test(uiBlock), 'فيه صفر مخترع للاختبارات');

/* ٥) المرجع: المقاس مش منشور */
{
  const R = require(path.join(PATHS.marsadDir, 'reference.js'));
  Object.keys(R.DESTINATIONS).forEach(function (k) {
    const d = R.DESTINATIONS[k];
    const estimate = /محدش نشر|تقدير|ممارسة/.test(d.whoSays);
    if (estimate) ok(d.published === false, 'وجهة مصدرها تقدير ومتعلّمة كأنها منشورة: ' + k);
    if (d.published === true) ok(!estimate, 'وجهة متعلّمة منشورة ومصدرها تقدير: ' + k);
  });
  ok(R.get('social').published === false, 'السوشيال متعلّم كمنشور وهو تقدير لميتا وتيك توك');
}

if (fail) { console.log('marsad-pipeline-ui.test.js: ' + fail + ' فشل من ' + (n + fail)); process.exit(1); }
console.log('marsad-pipeline-ui.test.js: ' + n + ' تحقق');
