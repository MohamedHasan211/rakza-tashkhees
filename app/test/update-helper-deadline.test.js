/* update-helper-deadline.test.js — حارس السقف الزمني والرجوع في مساعد التحديث.
   العيب اللي الملف ده بيحميه: مساعد 1.2.43–1.2.46 (update.bat) كان بيستنى
   Rakza.exe بالاسم جوه حلقة من غير أي سقف زمني. لو البرنامج اتفتح تاني أو
   عملية Rakza.exe فضلت شغالة، الحلقة كانت تلف للأبد: نافذة سودا، مفيش ملف
   حالة، والشاشة زي ما هي. ده اللي حصل ليلة 13–14 ديسمبر: أربع محاولات،
   12 ساعة، ولا حاجة اتركبت.

   الاختبار بيفشل لو: السقف الزمني اتشال، أو الاستنى بقى بالاسم من غير سقف،
   أو الرجوع لـ app_prev اتشال، أو التقدّم (الخطوة والوقت) مابقاش يتكتب. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('./_paths');
const U = require('../updater');

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

/* اللي لازم يبقى في سكربت المساعد، وكل واحد منهم عيب لو راح. */
const NEED = [
  ['deadline', /\$script:deadline = \$script:t0\.AddSeconds\(\$DeadlineSec\)/],
  ['deadline-param', /\[int\]\$DeadlineSec/],
  ['deadline-used', /\(Left\) -le 0/],
  ['wait-by-pid', /Get-Process -Id \$AppPid/],
  ['progress-file', /OutJson \$Progress/],
  ['progress-steps', /function Step\(/],
  ['rollback', /function Rollback\(/],
  ['rollback-restore', /Move-Item -LiteralPath \$appPrev -Destination \$appLive/],
  ['rollback-status', /WriteStatus "rollback"/],
  ['relaunch', /StartApp/],
  ['recover-bat', /Rakza-Recover\.bat/]
];
function missing(script) {
  return NEED.filter(function (n) { return !n[1].test(String(script || '')); }).map(function (n) { return n[0]; });
}

const ps = U.helperScript();

/* ١ — السكربت الحالي فيه كل حاجة */
const miss = missing(ps);
ok(miss.length === 0, 'المساعد ناقصه: ' + miss.join(', '));
ok(U.SWAP_DEADLINE_S >= 60 && U.SWAP_DEADLINE_S <= 900, 'السقف الزمني لازم يبقى بين دقيقة وربع ساعة (طلع ' + U.SWAP_DEADLINE_S + ')');
ok(U.APP_EXIT_WAIT_S < U.SWAP_DEADLINE_S, 'الاستنى بتاع قفل البرنامج لازم يبقى جزء من السقف الكلي');

/* ١.٥ — سكربت PowerShell مافيهوش تعليقات JS: سطر يبدأ بـ /* أو // بيتنفذ
   كأمر في PowerShell، وده بيوقع المساعد في نص التحديث (حصل مرة). */
const jsComments = ps.split('\n').filter(function (l) { return /^\s*(\/\*|\*\/|\/\/)/.test(l); });
ok(jsComments.length === 0, 'ممنوع تعليقات JS جوه سكربت PowerShell: ' + jsComments.join(' | '));
const rsComments = U.restoreScript().split('\n').filter(function (l) { return /^\s*(\/\*|\*\/|\/\/)/.test(l); });
ok(rsComments.length === 0, 'ممنوع تعليقات JS جوه سكربت الرجوع: ' + rsComments.join(' | '));

/* ٢ — السقف الزمني بيحكم الاستنى فعلاً: الحلقة محدودة بالـPID وبالمدة */
ok(/while \(\(Get-Date\) -lt \$waitUntil\)[\s\S]{0,500}\(Left\) -le 0/.test(ps),
  'حلقة الاستنى لازم تكون محدودة بالسقف الزمني كمان، مش بس بالوقت المسموح للبرنامج');
const badLoops = ps.split('\n').filter(function (l) {
  return /while/.test(l) && /Get-Process/.test(l) && !/(\$grace|Left)/.test(l);
});
ok(badLoops.length === 0, 'ممنوع حلقة استنى على Get-Process من غير سقف زمني — دي الحلقة اللي لفّت 12 ساعة: ' + badLoops.join(' | '));
ok((ps.match(/\(Left\) -le 0/g) || []).length >= 4,
  'السقف الزمني لازم يتشيّك قبل كل خطوة تقيلة (الاستنى، النسخ الاحتياطي، التبديل، التحقق)');

/* ٣ — الاختبار بيفشل لو السقف اتشال */
const noDeadline = ps.replace(/\$script:deadline = \$script:t0\.AddSeconds\(\$DeadlineSec\)\n/, '');
ok(missing(noDeadline).indexOf('deadline') >= 0, 'لو السقف الزمني اتشال، الاختبار لازم يفشل');
const noDeadlineCheck = ps.split('\n').filter(function (l) { return l.indexOf('(Left) -le 0') < 0; }).join('\n');
ok(missing(noDeadlineCheck).indexOf('deadline-used') >= 0, 'لو الشيك على السقف اتشال، الاختبار لازم يفشل');
const noPid = ps.replace(/Get-Process -Id \$AppPid/g, 'Get-Process -Name \'Rakza\'');
ok(missing(noPid).indexOf('wait-by-pid') >= 0, 'لو الاستنى رجع بالاسم بدل الـPID، الاختبار لازم يفشل');

/* ٣.٥ — مكان البرنامج الشغال: resources/app مش app جنب resources.
   مساعد 1.2.47 و 1.2.48 كان بيعمل Push-Location على فولدر التثبيت وينقل 'app'
   اللي هناك — وهو مش موجود — فكل تحديث كان بيقف على MOVE_APP_FAILED والبرنامج
   مايتغيّرش. التحقق ده بيمنع رجوع العيب. */
ok(/Push-Location -LiteralPath \$Res/.test(ps), 'التبديل لازم يشتغل جوه resources (فولدر البرنامج الشغال)');
ok(!/Push-Location -LiteralPath \$parent/.test(ps), 'ممنوع التبديل من فولدر التثبيت — app هناك مش موجود');
ok(/\$appPrev = Join-Path \$Res 'app_prev'/.test(ps), 'app_prev لازم يبقى جنب app جوه resources');
ok(/Verify \(Join-Path \$Res 'app'\)/.test(ps), 'التحقق بعد التبديل لازم يقرا resources/app');
ok(/Join-Path \$parent 'rakza-update-status.json'/.test(ps), 'ملف الحالة لازم يفضل جنب Rakza.exe — التطبيق بيقراه من هناك');

/* ٤ — الاختبار بيفشل لو الرجوع اتشال */
const noRollback = ps.replace(/function Rollback\([\s\S]*?\n}\n/, '');
ok(missing(noRollback).indexOf('rollback') >= 0, 'لو دالة الرجوع اتشالت، الاختبار لازم يفشل');
const noRestore = ps.replace(/Move-Item -LiteralPath \$appPrev -Destination \$appLive/g, '');
ok(missing(noRestore).indexOf('rollback-restore') >= 0, 'لو نقل app_prev مكان app اتشال، الاختبار لازم يفشل');
ok(ps.indexOf('MOVE_STAGED_FAILED') > 0 && ps.indexOf('VERIFY_FAILED') > 0 && ps.indexOf('TIMEOUT') > 0,
  'كل مسار فشل لازم يبقى له كود (MOVE_STAGED_FAILED · VERIFY_FAILED · TIMEOUT)');
/* الرجوع بيستخدم نفس القاعدة اللي في JS، ومكتوبة مرة واحدة */
const planPrev = U.rollbackPlan({ appPrevExists: true, appExists: true });
ok(planPrev.restores === true && planPrev.actions.join(',') === 'remove_app,restore_app_prev',
  'لو app_prev موجود لازم نشيل app ونرجّع app_prev');
const planNone = U.rollbackPlan({ appPrevExists: false, appExists: true });
ok(planNone.restores === false && planNone.actions.length === 0, 'لو مفيش app_prev مفيش حاجة تترجّع');

/* ٥ — الاختبار بيفشل لو التقدّم اتشال */
const noProgress = ps.split('\n').filter(function (l) { return l.indexOf('OutJson $Progress') < 0; }).join('\n');
ok(missing(noProgress).indexOf('progress-file') >= 0, 'لو كتابة التقدّم اتشالت، الاختبار لازم يفشل');
ok(ps.indexOf('step_started_at') > 0 && ps.indexOf('deadline_s') > 0, 'التقدّم لازم يقول الخطوة بدأت إمتى والسقف كام');

/* ٦ — ملف التقدّم: بيتكتب، بيتقري، وبيدل على الوقفة */
const res = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-prog-')), 'resources');
fs.mkdirSync(res, { recursive: true });
const now = Date.now();
ok(U.beginProgress(res, { from: '1.2.44', to: '1.2.48', appPid: 1234, log: 'x/update.log' }) === true,
  'أول سطر تقدّم لازم يتكتب قبل ما المساعد يشتغل');
let pr = U.readProgress(res);
ok(pr && pr.step === 'prepare' && pr.label && pr.from === '1.2.44' && pr.to === '1.2.48' && pr.app_pid === 1234,
  'التقدّم لازم يتقري بالخطوة والإصدارين والـPID');
let view = U.progressView(pr, now);
ok(view.running === true && view.stalled === false, 'نبضة جديدة = التحديث شغال، مش واقف');

const fresh = { step: 'swap', label: 'بحط النسخة الجديدة مكانها', at: new Date(now).toISOString(), step_started_at: new Date(now - 42000).toISOString(), result: '', deadline_s: 240 };
view = U.progressView(fresh, now);
ok(view.running === true && view.stalled === false && view.stepS === 42, 'الوقت اللي عدّى على الخطوة لازم يطلع بالمظبوط (طلع ' + view.stepS + ')');
ok(U.progressView(fresh, now + 300000).overtime === true, 'خطوة عدّت السقف الزمني لازم تتعلم overtime');
const stale = { step: 'swap', label: 'بحط النسخة الجديدة مكانها', at: new Date(now - (U.PROGRESS_STALE_MS + 1000)).toISOString(), step_started_at: new Date(now - 60000).toISOString(), result: '' };
ok(U.progressView(stale, now).stalled === true, 'نبضة وقفت أكتر من العتبة (' + Math.round(U.PROGRESS_STALE_MS / 1000) + ' ثانية) = المساعد مش شغال، والشاشة لازم تقول وقف');
/* العتبة لازم تبقى أطول من أطول عملية واحدة في المساعد: بصمة ملف ٨ ميجا.
   ٢٠ ثانية كانت أقل من كده، فتحديث شغال كان بيبان ميت — ده اللي محمد شافه. */
ok(U.PROGRESS_STALE_MS >= 60000, 'عتبة "ساكت" لازم تبقى دقيقة على الأقل عشان التحقق من ملف كبير مايبانش موت (طلعت ' + U.PROGRESS_STALE_MS + ' مللي)');
ok(U.HELPER_BEAT_S > 0 && U.PROGRESS_STALE_MS >= 10 * U.HELPER_BEAT_S * 1000, 'عتبة السكوت لازم تبقى أطول من ١٠ نبضات على الأقل (' + U.HELPER_BEAT_S + ' ثانية للنبية)');
const done = { step: 'done', label: 'خلص', at: new Date(now).toISOString(), result: 'ok' };
ok(U.progressView(done, now).running === false && U.progressView(done, now).stalled === false, 'تحديث خلص مابقاش شغال ولا واقف');
const rolled = { step: 'rollback', label: 'برجّع النسخة القديمة', at: new Date(now).toISOString(), step_started_at: new Date(now).toISOString(), result: 'rollback', failed_step: 'verify_live' };
const rv = U.progressView(rolled, now);
ok(rv.running === false && rv.failedLabel === U.stepLabel('verify_live'),
  'الشاشة لازم تقول الخطوة اللي وقفت (تحقق بعد التبديل) مش خطوة الرجوع اللي بعدها');
ok(/failed_label/.test(ps), 'المساعد لازم يسجّل الخطوة اللي وقف عندها قبل ما يرجّع');
fs.writeFileSync(U.progressFile(res), 'not json at all');
ok(U.readProgress(res) === null, 'ملف تقدّم تالف مايكسرش الشاشة');

/* ٧ — مفيش تحديث تاني فوق تحديث شغال (ده اللي عمل أربع مساعدين في ليلة) */
const res2 = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-busy-')), 'resources');
fs.mkdirSync(path.join(res2, 'app'), { recursive: true });
fs.writeFileSync(path.join(res2, 'app', 'package.json'), '{"version":"1.2.44"}\n');
/* القفل هو اللي بيمنع (مش النبضة): تفاصيله في update-lock-recovery.test.js */
const held = U.acquireLock(res2, { appPid: process.pid, from: '1.2.44', to: '1.2.48' });
ok(held.ok === true, 'القفل بيتاخد على مجلد تثبيت فيه app');
const busy = U.apply({ resourcesDir: res2, exePath: '/nope/Rakza.exe', newAppDir: path.join(os.tmpdir(), 'nope-app'), fromVersion: '1.2.44', toVersion: '1.2.48' });
ok(busy && busy.ok === false && busy.code === 'UPDATE_IN_PROGRESS', 'تحديث شغال = مفيش محاولة تانية تبدأ (طلع ' + (busy && busy.code) + ')');
U.releaseLock(res2);
ok(/UPDATE_IN_PROGRESS/.test(fs.readFileSync(path.join(P.root, 'app', 'updater.js'), 'utf8')), 'الحارس لازم يبقى في updater.js');
const srcMain = fs.readFileSync(P.mainFile, 'utf8');
ok(/appPid: process\.pid/.test(srcMain), 'التطبيق لازم يقول للمساعد الـPID بتاعه، مش سيب المساعد يدوّر بالاسم');
ok(/progress: updater\.readProgress/.test(srcMain), 'update:status لازم يرجّع التقدّم للشاشة');

/* ٨ — ملف الرجوع اليدوي: بيرجّع app_prev وبيفتح البرنامج */
const rec = U.recoveryScript();
ok(rec.indexOf('app_prev') > 0 && rec.indexOf('%~dp0resources') > 0, 'ملف الرجوع لازم يشتغل من مكان التثبيت');
ok(/move "%RES%\\\\app_prev" "%RES%\\\\app"/i.test(rec.replace(/\\\\/g, '\\')) || rec.indexOf('move "%RES%\\app_prev" "%RES%\\app"') > 0,
  'ملف الرجوع لازم ينقل app_prev مكان app');
ok(rec.indexOf('Rakza.exe') > 0, 'ملف الرجوع لازم يفتح البرنامج بعد ما يرجّعه');
const wroteRec = U.installRecovery(res2);
ok(wroteRec && fs.existsSync(wroteRec) && path.basename(wroteRec) === 'Rakza-Recover.bat', 'ملف الرجوع لازم يتكتب جنب Rakza.exe قبل أي تبديل');

if (fail) { console.log('update-helper-deadline.test.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }
console.log('update-helper-deadline.test.js: ' + pass + ' تحقق');
