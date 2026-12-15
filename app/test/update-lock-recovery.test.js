/* update-lock-recovery.test.js — حراسة أربع حاجات اتشافت في مراجعة إصلاح التحديث:

   ١. قفل حقيقي بدل نافذة "نبضة حديثة": النبضة بتتأخر في نسخ الـ١٧٣ ميجا، ولحظة
      سكوت كانت بتسمح لمساعد تاني يبدأ وينقل نفس الملفات (app ↔ app_prev).
   ٢. بعد تحديث ناجح ممنوع يفضل كارت "التحديث واقف" على الشاشة: سجل التقدّم
      بيتشال، والنتيجة "نجح" مابترسمش كارت أصلًا.
   ٣. نسخة قديمة واحدة بس: app_prev-old باسم ثابت، والأسماء بالتاريخ بتتشال.
   ٤. البرنامج بيسأل عند الفتح لو فيه تحديث وقف في النص، ويقدر يرجّع app_prev
      من جوّه، مش لازم يلاقي Rakza-Recover.bat. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('./_paths');
const U = require('../updater');

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

function fakeInstall() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-lock-'));
  const res = path.join(root, 'resources');
  fs.mkdirSync(path.join(res, 'app'), { recursive: true });
  fs.writeFileSync(path.join(res, 'app', 'package.json'), '{"name":"rakza","version":"1.2.44"}\n');
  fs.writeFileSync(path.join(res, 'app', 'main.js'), '// main\n');
  return { root: root, res: res };
}
function mkPrev(t, version) {
  const prev = path.join(t.res, 'app_prev');
  fs.mkdirSync(prev, { recursive: true });
  fs.writeFileSync(path.join(prev, 'package.json'), JSON.stringify({ name: 'rakza', version: version || '1.2.43' }) + '\n');
  return prev;
}

/* ١ — القفل: بيتاخد، بيتمنع، وبيتشال */
const a = fakeInstall();
const l1 = U.acquireLock(a.res, { appPid: process.pid, from: '1.2.44', to: '1.2.48' });
ok(l1.ok === true && fs.existsSync(U.lockFile(a.res)), 'القفل لازم يتكتب على القرص');
ok(U.isPidAlive(process.pid) === true && U.isPidAlive(0) === false, 'معرفة العملية الحية لازم تشتغل');
const l2 = U.acquireLock(a.res, { appPid: process.pid });
ok(l2.ok === false && l2.code === 'UPDATE_IN_PROGRESS', 'تحديث شغال (عملية حية) = مفيش قفل تاني (طلع ' + l2.code + ')');
const busy = U.apply({ resourcesDir: a.res, exePath: '/nope/Rakza.exe', newAppDir: path.join(os.tmpdir(), 'nope'), fromVersion: '1.2.44', toVersion: '1.2.48' });
ok(busy && busy.ok === false && busy.code === 'UPDATE_IN_PROGRESS', 'apply() لازم يرفض وبرضه فيه قفل شغال');
ok(U.releaseLock(a.res) === true && !fs.existsSync(U.lockFile(a.res)), 'القفل لازم يتشال');
const l3 = U.acquireLock(a.res, { appPid: process.pid });
ok(l3.ok === true, 'بعد ما القفل يتشال، تحديث جديد يبدأ');
U.releaseLock(a.res);

/* قفل صاحبه مات (pids = 0) بيتاخد مكانه، والـapply بيكمّل بدل ما يرفض */
const b = fakeInstall();
fs.writeFileSync(U.lockFile(b.res), JSON.stringify({ app_pid: 0, helper_pid: 0, at: '2026-12-15T00:00:00Z' }) + '\n');
ok(U.lockIsLive(U.readLock(b.res)) === false, 'قفل عملياته ماتت = مش شغال');
const stale = U.apply({ resourcesDir: b.res, exePath: '/nope/Rakza.exe', newAppDir: path.join(os.tmpdir(), 'nope'), fromVersion: '1.2.44', toVersion: '1.2.48' });
ok(!stale || stale.code !== 'UPDATE_IN_PROGRESS', 'قفل ميت مايمنعش تحديث جديد (طلع ' + (stale && stale.code) + ')');
U.releaseLock(b.res);

/* القفل قبل النسخ، والمساعد بياخده باسم الـPID بتاعه، وكل نهاية بتشيله */
const src = fs.readFileSync(path.join(P.root, 'app', 'updater.js'), 'utf8');
const applyBody = src.slice(src.indexOf('function apply(opts) {'), src.indexOf('module.exports = {'));
ok(applyBody.indexOf('acquireLock(') > 0 && applyBody.indexOf('acquireLock(') < applyBody.indexOf('fs.cpSync('),
  'القفل لازم يتاخد قبل نسخ الملفات (قبل cpSync) — النبضة لوحدها بتتأخر في النسخ الطويل');
ok(/if \(!lock\.ok\) return lock;/.test(applyBody), 'لو القفل مفتوح، apply بيرجع فورًا مش بيكمّل');
ok((applyBody.match(/unlock\(\);/g) || []).length >= 4, 'كل مسار فشل في apply لازم يفك القفل');
const ps = U.helperScript();
ok(/helper_pid = \$PID/.test(ps), 'المساعد بيسجّل الـPID بتاعه في القفل، عشان يبان شغال بعد ما التطبيق يقفل');
ok(/if \(\$result\) \{ try \{ Remove-Item -LiteralPath \$Lock/.test(ps), 'كل نهاية (نجاح أو فشل) لازم تشيل القفل');

/* ٢ — النجاح بيشيل سجل التقدّم، والنتيجة "نجح" مابترسمش كارت */
const iOk = ps.indexOf("WriteStatus 'ok' '' ''");
ok(iOk > 0 && ps.indexOf('Remove-Item -LiteralPath $Progress', iOk) > iOk,
  'بعد النجاح لازم سجل التقدّم يتشال — وإلا الشاشة تقرا آخر نبضة وتقول التحديث واقف');
const doneView = U.progressView({ step: 'done', label: 'خلص', at: new Date(Date.now() - 3 * 3600 * 1000).toISOString(), result: 'ok' });
ok(doneView.done === true && doneView.running === false, 'سجل نتيجته "نجح" = خلص، مش شغال ولا واقف');
const ui1 = fs.readFileSync(path.join(P.root, 'app', 'ui', '_parts', 'ui.1.txt'), 'utf8');
ok(/if \(p\.result === 'ok'\) return null;/.test(ui1),
  'كارت التقدّم ممنوع يترسم لسجل نتيجته "نجح" (كان بيسيب "التحديث واقف عند خطوة: خلص" بعد كل تحديث)');
ok(/clearInterval\(updateState\.progTimer\)/.test(ui1), 'السؤال الدوري بيقف لما السجل يتشال');
const ui4 = fs.readFileSync(path.join(P.root, 'app', 'ui', '_parts', 'ui.4.txt'), 'utf8');
ok(/if \(ust && ust\.progress\) \{\s*\n\s*updateState\.progress = ust\.progress;\s*\n[\s\S]{0,200}updProgPoll\(\);/.test(ui4),
  'السؤال الدوري بيبدأ مع أي سجل تقدّم موجود، مش بس اللي لسه مخلصش');

/* ٣ — نسخة قديمة واحدة، باسم ثابت، والأسماء بالتاريخ بتتشال */
ok(ps.indexOf("'app_prev-old'") > 0, 'النسخة القديمة الزيادة باسم ثابت app_prev-old');
ok(!/'app_prev-old-' \+/.test(ps), 'ممنوع اسم بالتاريخ لكل تحديث — ده كان بيسيب ~١٧٠ ميجا كل مرة');
ok(/Get-ChildItem -LiteralPath \$Res -Directory -Filter 'app_prev-old\*'/.test(ps),
  'بعد النجاح لازم يتشال أي app_prev-old متبقي من محاولات قديمة');

/* ٤ — البرنامج بيسأل عند الفتح ويقدر يرجّع بنفسه */
const c = fakeInstall();
ok(U.startupRecovery(c.res).needs === false, 'من غير app_prev مفيش حاجة تترجّع');
mkPrev(c, '1.2.43');
ok(U.startupRecovery(c.res).needs === false, 'app_prev لوحده (تحديث نجح عادي) مش سبب للقلق');
fs.writeFileSync(U.lockFile(c.res), JSON.stringify({ app_pid: 0, helper_pid: 0, at: '2026-12-15T00:00:00Z' }) + '\n');
const half = U.startupRecovery(c.res);
ok(half.needs === true && half.hasPrev === true, 'app_prev + قفل صاحبه مات = تحديث وقف في النص، لازم نسأله');
U.writeProgress(c.res, { step: 'swap', label: 'بحط النسخة الجديدة مكانها', at: new Date().toISOString(), step_started_at: new Date().toISOString(), result: '' });
fs.unlinkSync(U.lockFile(c.res));
ok(U.startupRecovery(c.res).needs === true, 'app_prev + سجل تقدّم ما خلصش = نفس الحالة');
const live = U.acquireLock(c.res, { appPid: process.pid });
ok(live.ok === true && U.startupRecovery(c.res).needs === false, 'تحديث شغال دلوقتي = مفيش سؤال، التقدّم هو اللي بيشرح');
U.releaseLock(c.res);
U.writeProgress(c.res, { step: 'done', label: 'خلص', at: new Date().toISOString(), step_started_at: new Date().toISOString(), result: 'ok' });
ok(U.startupRecovery(c.res).needs === false, 'تحديث نجح = مفيش سؤال عند الفتح');

const rs = U.restoreScript();
ok(/Get-Process -Id \$AppPid/.test(rs), 'الرجوع لازم يستنى البرنامج يقفل بالـPID قبل ما ينقل');
ok(/Move-Item -LiteralPath \$prev -Destination \$app/.test(rs), 'الرجوع لازم يرجّع app_prev مكان app');
ok(/Remove-Item -LiteralPath \$Lock/.test(rs) && /Remove-Item -LiteralPath \$Progress/.test(rs),
  'الرجوع لازم يشيل القفل وسجل التقدّم');
ok(/Start-Process -FilePath \$Exe/.test(rs), 'الرجوع لازم يفتح البرنامج بعد ما يرجّعه');
const mainSrc = fs.readFileSync(P.mainFile, 'utf8');
ok(/updater\.startupRecovery\(/.test(mainSrc) && /updater\.restorePrevious\(/.test(mainSrc),
  'main.js لازم يسأل عند الفتح ويقدر يرجّع من جوّه');

if (fail) { console.log('update-lock-recovery.test.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }
console.log('update-lock-recovery.test.js: ' + pass + ' تحقق');
