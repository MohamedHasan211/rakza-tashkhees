/* update-card-record.test.js — سطر «آخر تحديث» لازم يقرا السجل اللي بيتكتب فعلاً.

   العيب (من جهاز محمد، ١٥ ديسمبر ٩:٤٠ م): التحديث لـ1.2.53 نجح، والكارت كتب
   «آخر تحديث: فشل — السبب مش معروف» وتحته «إنت على آخر نسخة». السبب في الكود:
   سطر الحالة بيقرا last.status، والسجل اللي بيكتبه المساعد فيه result مش status —
   فالقيمة كانت undefined، فالكارت وقع على فرع «فشل»، وupdWhy من غير كود كتب
   «السبب مش معروف».

   الجزء التاني (١٧ ديسمبر): readStatusDetail كان بيرجّع result وcode وdetail
   وat وfrom وto وبس، والمساعد بيكتب step وstep_label كمان. يعني فرع «وقف عند
   خطوة» في الكارت ماكانش بيشتغل أبداً: فشل من غير كود كان بيقول «السبب مش معروف»
   والسجل فيه الخطوة اللي وقف عندها. الاختبار القديم كان بيتأكد إن سطور الفرع
   موجودة في المصدر — وده كان بيعدّي والعيب موجود.

   الاختبار بيفشل لو: الكارت رجع يقرا حقل واحد بس، أو الفشل من غير كود رجع يقول
   «السبب مش معروف» وهو عنده خطوة، أو الخطوة مابقتش توصل من السجل للكارت، أو
   السجل الناجح اتقري فشل تاني. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const PATHS = require('./_paths');
const U = require(path.join(PATHS.appDir, 'updater.js'));

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const partsDir = path.join(PATHS.appDir, 'ui', '_parts');
const ui = fs.readdirSync(partsDir).filter(function (f) { return /^ui\.\d+\.txt$/.test(f); })
  .map(function (f) { return fs.readFileSync(path.join(partsDir, f), 'utf8'); }).join('\n');

/* ١) الحقل اللي بيتقرا هو اللي بيتكتب */
ok(/last\.result \|\| last\.status/.test(ui), 'الكارت لسه بيقرا حقل واحد — السجل فيه result');
ok(/updRes === 'ok'/.test(ui), 'حالة النجاح مالهاش فرع بالاسم الصح');
ok(/updRes === 'rollback'/.test(ui), 'حالة الرجوع مالهاش فرع بالاسم الصح');
ok(/updWhy\(last\)/.test(ui), 'سطر آخر تحديث مابقاش بيسأل updWhy');

/* ٢) السبب: الخطوة بتتقال لو مفيش كود */
ok(/وقف عند خطوة:/.test(ui), 'الفشل من غير كود لسه مابيقولش الخطوة');
ok(!/UPD_WHY\[code\] \|\| \(code \? code : 'السبب مش معروف'\)/.test(ui),
  'لسه بيرجع «السبب مش معروف» على طول من غير ما يبص على الخطوة');

/* ٣) التناقض: محاولة فاشلة لنسخة هي نفسها اللي شغالة */
ok(/نفس النسخة اللي شغالة عندك دلوقتي/.test(ui), 'مفيش تفسير لما المحاولة كانت لنفس النسخة الشغالة');

/* ٤) المسار الحقيقي: readStatusDetail بيرجّع result، وmain.js بيبعته زي ما هو */
const mainSrc = fs.readFileSync(path.join(PATHS.appDir, 'main.js'), 'utf8');
ok(/detail: updater\.readStatusDetail/.test(mainSrc), 'main.js مابيبعتش تفاصيل الحالة للواجهة');
const updaterSrc = fs.readFileSync(path.join(PATHS.appDir, 'updater.js'), 'utf8');
ok(/return \{ result: result, code: String\(j\.code \|\| ''\)/.test(updaterSrc),
  'readStatusDetail غيّر شكل السجل — راجع الكارت');
const uiInit = /updateState\.last = ust\.detail \|\| \{ result: ust\.status \}/.test(ui);
ok(uiInit, 'الواجهة بتبني last بطريقة تانية — لازم تتطابق مع السجل');

/* ---------- ٥) من ملف الحالة لحد سطر الكارت ----------
   السطور اللي فوق بتتأكد إن الكود موجود. الجزء ده بيشغّل المسار كله: بيكتب ملف
   حالة زي اللي المساعد بيكتبه بالحرف، بيقراه بـreadStatusDetail، وبيدّي الناتج
   لدالة الكارت نفسها (updWhy من أجزاء الواجهة) — فلو الخطوة اتشالت في أي نقطة
   في السكة، السطر اللي بيتولد مش هيبقى فيه الخطوة والاختبار بيفشل. */

/* بياخد نص من أول قوس لآخره، ومابيتلخبطش في الأقواس اللي جوّه النصوص. */
function blockAt(text, from) {
  const open = text.indexOf('{', from);
  if (open < 0) return -1;
  let depth = 0, quote = '';
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === '\\') { i++; continue; }
      if (c === quote) quote = '';
      continue;
    }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (!depth) return i; }
  }
  return -1;
}

/* updWhy + قاموس الأسباب من أجزاء الواجهة، من غير DOM ولا باقي الواجهة. */
function cardWhy() {
  const start = ui.indexOf('var UPD_WHY = {');
  const fn = ui.indexOf('function updWhy(d) {');
  if (start < 0 || fn < 0 || fn < start) throw new Error('مفيش UPD_WHY/updWhy في أجزاء الواجهة');
  const end = blockAt(ui, fn);
  if (end < 0) throw new Error('مش لاقي نهاية updWhy في أجزاء الواجهة');
  return new Function(ui.slice(start, end + 1) + '\nreturn updWhy;')();
}
const whyOf = cardWhy();

/* بيكتب ملف حالة في مجلد مؤقت زي اللي المساعد بيكتبه، ويقراه بالمسار الحقيقي. */
function cardLine(rec) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-card-'));
  const res = path.join(dir, 'resources');
  fs.mkdirSync(res, { recursive: true });
  fs.writeFileSync(path.join(dir, 'rakza-update-status.json'), JSON.stringify(rec) + '\n', 'utf8');
  const det = U.readStatusDetail(res);
  const why = det ? whyOf(det) : '';
  /* نفس اللي الكارت بيكتبه في سطر «آخر تحديث» للفشل */
  return { det: det, why: why, line: 'آخر تحديث: فشل — ' + why };
}

/* أ) فشل من غير كود، والخطوة بالليبل: الكارت لازم يقول الخطوة */
const a = cardLine({ result: 'fail', code: '', detail: '', at: '2026-12-16T21:40:00Z', from: '1.2.56', to: '1.2.57', step: 'swap', step_label: 'بحط النسخة الجديدة مكانها' });
ok(a.det && a.det.step === 'swap', 'readStatusDetail لسه بيشيل step من السجل (طلع ' + JSON.stringify(a.det && a.det.step) + ')');
ok(a.det && a.det.step_label === 'بحط النسخة الجديدة مكانها', 'readStatusDetail لسه بيشيل step_label من السجل');
ok(a.why.indexOf('وقف عند خطوة: بحط النسخة الجديدة مكانها') >= 0, 'سطر الكارت مابقاش يقول الخطوة اللي وقف عندها: «' + a.why + '»');
ok(a.why.indexOf('السبب مش معروف') < 0, 'سطر الكارت لسه بيقول السبب مش معروف والسجل فيه الخطوة: «' + a.why + '»');

/* ب) فشل من غير كود ومن غير step_label: الكارت بيقول الخطوة بالعربي، مش بمعرّفها */
const b = cardLine({ result: 'fail', code: '', from: '1.2.56', to: '1.2.57', step: 'verify_live' });
ok(b.det && b.det.step_label === 'بتأكد من النسخة الجديدة بعد التبديل', 'الليبل مش متترجم من STEPS: «' + (b.det && b.det.step_label) + '»');
ok(b.why.indexOf('وقف عند خطوة: بتأكد من النسخة الجديدة بعد التبديل') >= 0, 'الكارت مابيقولش الخطوة لما الليبل ناقص: «' + b.why + '»');
ok(b.why.indexOf('verify_live') < 0, 'الكارت بيعرض معرّف الخطوة الإنجليزي: «' + b.why + '»');
ok(b.why.indexOf('السبب مش معروف') < 0, 'الكارت لسه بيقول السبب مش معروف: «' + b.why + '»');

/* ج) كود معروف: قاموس الأسباب لسه بيحكم، ومابقاش بيتغيّر */
const c = cardLine({ result: 'fail', code: 'DISK_SPACE', step: 'disk', step_label: 'بتأكد من مساحة القرص' });
ok(c.why.indexOf('مساحة القرص مش كفاية') >= 0, 'قاموس الأسباب مابقاش بيشتغل: «' + c.why + '»');

/* د) نجاح: لسه نجاح، والخطوة بتوصل معاه كمان */
const d = cardLine({ result: 'ok', code: '', at: '2026-12-16T21:40:00Z', step: 'done', step_label: 'خلص', to: '1.2.57' });
ok(d.det && d.det.result === 'ok' && d.det.step === 'done', 'السجل الناجح اتقري غلط أو الخطوة اتشالت');

/* هـ) من غير كود ولا خطوة: لسه «مش معروف»، ومابيخترعش خطوة */
const e = cardLine({ result: 'fail', code: '' });
ok(e.why.indexOf('السبب مش معروف') >= 0, 'من غير كود ولا خطوة لازم يقول إن السبب مش معروف: «' + e.why + '»');
ok(e.why.indexOf('وقف عند خطوة') < 0, 'الكارت اخترع خطوة وهي مش في السجل: «' + e.why + '»');

/* و) السجل النصي القديم: بيتقري زي الأول، بخطوة فاضية، ومايكسرش الكارت */
const legacyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-card-'));
const legacyRes = path.join(legacyDir, 'resources');
fs.mkdirSync(legacyRes, { recursive: true });
fs.writeFileSync(path.join(legacyDir, 'rakza-update-status.txt'), 'fail\n', 'utf8');
const legacy = U.readStatusDetail(legacyRes);
ok(legacy && legacy.result === 'fail' && legacy.step === '', 'السجل النصي القديم لازم يتقري بخطوة فاضية');
ok(legacy && whyOf(legacy).indexOf('السبب مش معروف') >= 0, 'السجل النصي القديم لازم يفضل «السبب مش معروف»');

/* ز) خطوة ليبلها في السجل مش زي اللي STEPS هتقوله: السجل هو اللي بيتقال.
      الخطوة restore مش موجودة في STEPS أصلاً، فلو الكارت ترجم المعرّف بدل ما
      يقرا ليبل السجل هيطلع «restore» إنجليزي. */
const z = cardLine({ result: 'fail', code: '', step: 'restore', step_label: 'رجّعنا النسخة القديمة' });
ok(z.why.indexOf('وقف عند خطوة: رجّعنا النسخة القديمة') >= 0, 'الكارت مابقاش يقرا ليبل السجل: «' + z.why + '»');
ok(z.why.indexOf('restore') < 0, 'الكارت ترجم معرّف الخطوة بدل ليبل السجل: «' + z.why + '»');

/* ح) طريق الرجوع: الحالة وقفت على rollback، واللي فشل فعلاً مكتوب في failed_step.
      القصد إن السطر يقول الخطوة اللي فشلت، مش خطوة الرجوع اللي بعدها. */
const h = cardLine({ result: 'fail', code: '', step: 'rollback', step_label: 'برجّع النسخة القديمة', failed_step: 'verify_live', failed_label: 'بتأكد من النسخة الجديدة بعد التبديل' });
ok(h.det && h.det.failed_step === 'verify_live', 'readStatusDetail لسه بيشيل failed_step من السجل');
ok(h.why.indexOf('وقف عند خطوة: بتأكد من النسخة الجديدة بعد التبديل') >= 0, 'الكارت بيقول خطوة الرجوع مش اللي فشلت: «' + h.why + '»');
ok(h.why.indexOf('برجّع النسخة القديمة') < 0, 'السطر لسه بيسمّي خطوة الرجوع: «' + h.why + '»');
ok(h.why.indexOf('السبب مش معروف') < 0, 'السطر رجع يقول السبب مش معروف: «' + h.why + '»');

/* ط) نفس الحالة من غير failed_label: الليبل بيتترجم من STEPS، مابيتسيبش معرّف */
const t = cardLine({ result: 'fail', code: '', step: 'rollback', step_label: 'برجّع النسخة القديمة', failed_step: 'swap' });
ok(t.why.indexOf('وقف عند خطوة: بحط النسخة الجديدة مكانها') >= 0, 'failed_step من غير ليبل مابقاش بيتترجم: «' + t.why + '»');

/* ---------- ٦) أكواد كان ليها قاموس ناقص ----------
   المساعد (استرجاع يدوي) والبرنامج بيكتبوا الأربعة دول فعلاً، والقاموس ماكانش
   فيهم كلمة عربية، فالسطر كان يطلع بإنجليزي خام: «آخر تحديث: فشل — NO_PREV». */
const rawCodes = [
  ['MANUAL_RESTORE', 'رجّعنا النسخة القديمة باسترجاع يدوي'],
  ['NO_PREV', 'مفيش نسخة قديمة محفوظة أرجّع لها'],
  ['RESTORE_FAILED', 'الرجوع للنسخة القديمة فشل'],
  ['SPAWN_FAILED', 'مساعد التحديث ماشتغلش']
];
rawCodes.forEach(function (c) {
  const r = cardLine({ result: 'fail', code: c[0], step: 'prepare', step_label: 'بجهّز مساعد التحديث' });
  ok(r.why.indexOf(c[1]) >= 0, 'الكود ' + c[0] + ' لسه من غير عربي: «' + r.why + '»');
  ok(r.why.indexOf(c[0]) < 0, 'الكود ' + c[0] + ' لسه بيطلع خام على الشاشة: «' + r.why + '»');
  ok(/[\u0600-\u06FF]/.test(r.why), 'سطر ' + c[0] + ' مفيش فيه عربي: «' + r.why + '»');
});

console.log('update-card-record.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);
