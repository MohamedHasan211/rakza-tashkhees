/* update-card-record.test.js — سطر «آخر تحديث» لازم يقرا السجل اللي بيتكتب فعلاً.

   العيب (من جهاز محمد، ١٥ ديسمبر ٩:٤٠ م): التحديث لـ1.2.53 نجح، والكارت كتب
   «آخر تحديث: فشل — السبب مش معروف» وتحته «إنت على آخر نسخة». السبب في الكود:
   سطر الحالة بيقرا last.status، والسجل اللي بيكتبه المساعد فيه result مش status —
   فالقيمة كانت undefined، فالكارت وقع على فرع «فشل»، وupdWhy من غير كود كتب
   «السبب مش معروف».

   الاختبار بيفشل لو: الكارت رجع يقرا حقل واحد بس، أو الفشل من غير كود رجع يقول
   «السبب مش معروف» وهو عنده خطوة، أو السجل الناجح اتقري فشل تاني. */
'use strict';
const fs = require('fs');
const path = require('path');
const PATHS = require('./_paths');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const partsDir = path.join(PATHS.appDir, 'ui', '_parts');
const ui = fs.readdirSync(partsDir).filter(function (f) { return /^ui\.\d+\.txt$/.test(f); })
  .map(function (f) { return fs.readFileSync(path.join(partsDir, f), 'utf8'); }).join('\n');

/* ١) الحقل اللي بيتقرا هو اللي بيتكتب */
ok(/last\.result \|\| last\.status/.test(ui), 'الكارت لسه بيقرا حقل واحد — السجل فيه result');
ok(/updRes === 'ok'/.test(ui), 'حالة النجاح مالهاش فرع بالاسم الصح');
ok(/updRes === 'rollback'/.test(ui), 'حالة الرجوع مالهاش فرع بالاسم الصح');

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

console.log('update-card-record.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);
