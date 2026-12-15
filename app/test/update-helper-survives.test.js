/* update-helper-survives.test.js — ثلاثة عيوب حقيقية من ليلة ١٥ ديسمبر ٢٠٢٦:
   ١) المساعد كان بيتقتل مع البرنامج: البرنامج بيقفل ٤٠٠ مللي بعد ما يشغّله،
      والـspawn ما كانش detached، فالنسبة وقفت في نفس اللحظة والشاشة فضلت تقول
      «بستنى البرنامج يقفل» ٤٣٣ ثانية والنسخة فضلت 1.2.50.
   ٢) التحقق كان بينبض كل ١٠ ملفات، وعتبة الشاشة ٢٠ ثانية: ملف واحد كبير كان
      بيخلي تحديث شغال يبان ميت.
   ٣) مفيش حاجة كانت بتراقب المساعد: لو مات، الشاشة تقعد تقول «مابقاش يبعت نبضة»
      للأبد ومحمد مايعرفش إذا كان شغال ولا ميت، والطريق الوحيد Rakza-Recover.bat.

   الاختبار بيفشل لو أي واحدة رجعت: لو الـspawn رجع من غير detached، أو النبضة
   رجعت بالعدد بدل الوقت، أو الحارس اتشال، أو عتبة الشاشة مابقيتش مطابقة. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const P = require('./_paths');
const U = require('../updater');

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }
function tmp(name) { return fs.mkdtempSync(path.join(os.tmpdir(), name)); }
function sha(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }

/* ---------- ١. المساعد مستقل عن حياة البرنامج ---------- */
const opts = U.helperSpawnOptions({ cwd: 'C:\\x' });
ok(opts.detached === true, 'المساعد لازم يتشغّل detached — الـunref لوحده ما بيفصلش العملية الابنة عن الأب');
ok(opts.stdio === 'ignore', 'المساعد لازم يتشغّل من غير مقابض موروثة (stdio: ignore)');
ok(opts.windowsHide === true, 'المساعد لازم يشتغل من غير نافذة');
ok(opts.cwd === 'C:\\x', 'خيارات إضافية (cwd) لازم تعدّي زي ما هي');

/* apply() لازم يمرّر الخيارات دي للـspawn فعلاً، مش يعرّفها ويسيبها */
function makeInstall(version) {
  const root = tmp('rakza-inst-');
  const res = path.join(root, 'resources');
  const app = path.join(res, 'app');
  fs.mkdirSync(app, { recursive: true });
  const file = 'ui/index.html';
  fs.mkdirSync(path.join(app, 'ui'), { recursive: true });
  const body = Buffer.from('<html>' + version + '</html>\n', 'utf8');
  fs.writeFileSync(path.join(app, file), body);
  fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({ name: 'rakza', version: version }) + '\n');
  const man = { version: version, files: {} };
  man.files[file] = { size: body.length, sha256: sha(body) };
  man.files['package.json'] = { size: fs.statSync(path.join(app, 'package.json')).size, sha256: sha(fs.readFileSync(path.join(app, 'package.json'))) };
  fs.writeFileSync(path.join(app, 'ui-manifest.json'), JSON.stringify(man) + '\n');
  return { root: root, res: res, app: app };
}
function makeStaged(version) {
  const dir = tmp('rakza-staged-');
  const body = Buffer.from('<html>' + version + '</html>\n', 'utf8');
  fs.mkdirSync(path.join(dir, 'ui'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'ui', 'index.html'), body);
  const pkg = Buffer.from(JSON.stringify({ name: 'rakza', version: version }) + '\n', 'utf8');
  fs.writeFileSync(path.join(dir, 'package.json'), pkg);
  const man = { version: version, files: {} };
  man.files['ui/index.html'] = { size: body.length, sha256: sha(body) };
  man.files['package.json'] = { size: pkg.length, sha256: sha(pkg) };
  fs.writeFileSync(path.join(dir, 'ui-manifest.json'), JSON.stringify(man) + '\n');
  return dir;
}

const inst = makeInstall('1.2.51');
const staged = makeStaged('1.2.52');
const calls = [];
function fakeLaunch(workDir, args, o) { calls.push({ workDir: workDir, args: args, opts: o }); return { ok: true, how: 'test', pid: 4242 }; }
const applied = U.apply({
  resourcesDir: inst.res, exePath: path.join(inst.root, 'Rakza.exe'),
  newAppDir: staged, fromVersion: '1.2.51', toVersion: '1.2.52',
  appPid: process.pid, launch: fakeLaunch
});
ok(applied && applied.ok === true, 'apply لازم ينجح على تثبيت سليم (طلع: ' + JSON.stringify((applied && applied.error) || '') + ')');
ok(calls.length === 1, 'apply لازم يشغّل مساعد واحد (طلع ' + calls.length + ')');
if (calls.length) {
  const line = calls[0].args.join(' ');
  ok(/-ExitWaitSec/.test(line), 'apply لازم يمرّر مدة استنى قفل البرنامج للمساعد');
  ok(/-DeadlineSec/.test(line), 'apply لازم يمرّر السقف الزمني للمساعد');
  ok(/-Progress/.test(line) && /-Lock/.test(line), 'apply لازم يمرّر ملف التقدّم والقفل');
}
ok(applied.how === 'test' && applied.helper_pid === 4242, 'apply لازم يقول إزاي شغّل المساعد وبأي PID (عشان السجل يقول الحقيقة)');

/* الـfallback: لو WMI فشل، لازم spawn detached — بنحقن فشل WMI نفسه، مش
   بنستنتجه من اسم المنصة. على ويندوز الحقيقي WMI بيشتغل، فأي اختبار بيفترض
   إن platform:'win32' معناها WMI مش متاح بيفشل على ويندوز وبينجح على لينكس —
   اختبار بيكدب، مش اختبار بيمسك عيب. */
const sp = [];
const fb = U.launchHelper(os.tmpdir(), ['-NoProfile', '-File', 'x.ps1'], {
  platform: 'win32',
  wmi: function () { throw new Error('WMI blocked'); },
  spawn: function (c, a, o) { sp.push({ c: c, a: a, o: o }); return { on: function () {}, unref: function () {} }; }
});
ok(fb && fb.ok === true && fb.how === 'spawn', 'لو WMI فشل، لازم يرجع لـspawn (طلع ' + (fb && fb.how) + ')');
ok(sp.length === 1 && sp[0].o.detached === true && sp[0].o.stdio === 'ignore', 'الـfallback لازم يبقى detached ومن غير مقابض موروثة');

/* لو WMI نجح، ممنوع spawn كمان: مساعدين على نفس التثبيت أسوأ من واحد فشل */
const sp2 = [];
const wmiOk = U.launchHelper(os.tmpdir(), ['-NoProfile', '-File', 'x.ps1'], {
  platform: 'win32',
  wmi: function () { return { ok: true, pid: 4242 }; },
  spawn: function (c, a, o) { sp2.push(o); return { on: function () {}, unref: function () {} }; }
});
ok(wmiOk && wmiOk.ok === true && wmiOk.how === 'wmi' && wmiOk.pid === 4242, 'لو WMI نجح، النتيجة لازم تقول wmi وبالـPID (طلعت ' + (wmiOk && wmiOk.how) + '/' + (wmiOk && wmiOk.pid) + ')');
ok(sp2.length === 0, 'لو WMI نجح، ممنوع يتشغّل مساعد تاني بـspawn (طلع ' + sp2.length + ' مرة)');

/* منصة مش ويندوز: spawn على طول، ومن غير ما يحاول WMI أصلاً */
let wmiTried = 0;
const sp3 = [];
const linuxLike = U.launchHelper(os.tmpdir(), ['-NoProfile', '-File', 'x.ps1'], {
  platform: 'linux',
  wmi: function () { wmiTried++; return { ok: true, pid: 1 }; },
  spawn: function (c, a, o) { sp3.push(o); return { on: function () {}, unref: function () {} }; }
});
ok(linuxLike && linuxLike.ok === true && linuxLike.how === 'spawn', 'على منصة مش ويندوز: spawn مباشرة (طلع ' + (linuxLike && linuxLike.how) + ')');
ok(wmiTried === 0 && sp3.length === 1, 'على منصة مش ويندوز ممنوع يحاول WMI (طلع ' + wmiTried + ' محاولة)');

/* ولو WMI نفسه رفض جوه launchViaWmi (مش من حقن الدالة)، لازم يرجع لـspawn */
const sp4 = [];
const viaFail = U.launchHelper(os.tmpdir(), ['-NoProfile', '-File', 'x.ps1'], {
  platform: 'win32',
  wmi: function (w, a) { return U.launchViaWmi(w, a, { exec: function () { throw new Error('denied'); } }); },
  spawn: function (c, a, o) { sp4.push(o); return { on: function () {}, unref: function () {} }; }
});
ok(viaFail && viaFail.ok === true && viaFail.how === 'spawn' && sp4.length === 1, 'WMI اللي بيرفض جوه launchViaWmi كمان لازم يودّي للـfallback (طلع ' + (viaFail && viaFail.how) + ')');
ok(sp4.length === 1 && sp4[0].detached === true, 'الـfallback في الحالة دي كمان لازم يبقى detached');

/* سكربت التشغيل نفسه: Win32_Process.Create من خدمة WMI، ويسجّل الـPID */
const ls = U.launchScript();
ok(/Win32_Process/.test(ls) && /MethodName Create/.test(ls), 'التشغيل لازم يبقى عبر Win32_Process.Create (بره شجرة عمليات البرنامج)');
ok(/\$PidFile/.test(ls), 'سكربت التشغيل لازم يرجّع PID العملية عشان السجل يقول إيه اللي حصل');
ok(/throw/.test(ls), 'لو WMI فشل، سكربت التشغيل لازم يفشل بصوت عالي — عشان الـfallback يشتغل');

/* تهيئة سطر الأوامر: مسارات فيها مسافات وعربي لازم تعدّي صح */
ok(U.quoteWinArg('-NoProfile') === '-NoProfile', 'وسيط بسيط مايتلفّش');
ok(U.quoteWinArg('C:\\Users\\Moh\\AppData\\Local\\Rakza\\updates\\swap-1\\update.ps1') === 'C:\\Users\\Moh\\AppData\\Local\\Rakza\\updates\\swap-1\\update.ps1', 'مسار من غير مسافات بيمرق زي ما هو (ويندوز مش محتاج تنصيص)');
ok(U.quoteWinArg('C:\\Program Files\\Rakza\\update.ps1') === '"C:\\Program Files\\Rakza\\update.ps1"', 'مسار فيه مسافة بيتلف في علامات تنصيص');
ok(U.quoteWinArg('C:\\مجلد راكزا\\update.ps1') === '"C:\\مجلد راكزا\\update.ps1"', 'مسار عربي فيه مسافة بيتلف كوحدة واحدة');

/* نفس الحاجة في الرجوع اليدوي: مساعد الرجوع كمان لازم يعيش بعد البرنامج */
const inst2 = makeInstall('1.2.51');
const calls2 = [];
const rest = U.restorePrevious(inst2.res, path.join(inst2.root, 'Rakza.exe'), {
  appPid: process.pid, launch: function (w, args, o) { calls2.push({ args: args, o: o }); return { ok: true, how: 'test' }; }
});
ok(rest && rest.ok === true, 'restorePrevious لازم ينجح');
ok(calls2.length === 1 && /-WaitSec/.test(calls2[0].args.join(' ')), 'مساعد الرجوع لازم يتشغّل بنفس الطريق ويمرّر مدة استنى');

/* ---------- ٢. النبضة أثناء التحقق بالوقت، مش بالعدد ---------- */
const ps = U.helperScript();
ok(/function BeatIfDue/.test(ps), 'المساعد لازم يكون فيه نبضة بالوقت (BeatIfDue)');
ok(!/\(\$n % 10\)/.test(ps), 'نبضة «كل ١٠ ملفات» لازم تختفي — ملف واحد كبير كان بيخلي الشاشة تقول المساعد مات');
const verifyBody = (ps.match(/function Verify\([\s\S]*?\n  return ''\n\}/) || [''])[0];
ok(/BeatIfDue/.test(verifyBody), 'التحقق نفسه لازم ينبض — مش الخطوات اللي حواليه بس');
ok(/\$script:beatEvery = 3/.test(ps), 'مدة النبضة لازم تبقى من الثابت HELPER_BEAT_S (٣ ثواني)');
ok(U.PROGRESS_STALE_MS >= 60000, 'عتبة «ساكت» لازم تبقى دقيقة على الأقل (طلعت ' + U.PROGRESS_STALE_MS + ' مللي)');

/* ---------- ٣. الحارس: المساعد اللي مات ---------- */
function deadPid() {
  /* PID مستحيل الوجود: بنشغّل عملية وبنستنى تخلص، فمفيش عملية بالرقم ده */
  const { spawnSync } = require('child_process');
  const r = spawnSync(process.execPath, ['-e', '0'], { stdio: 'ignore' });
  return r.pid || 999999;
}
const inst3 = makeInstall('1.2.51');
const logFile = path.join(inst3.root, 'swap-abc', 'update.log');
const progress = {
  step: 'wait_exit', label: 'بستنى البرنامج يقفل',
  at: new Date(Date.now() - 300000).toISOString(),
  step_started_at: new Date(Date.now() - 433000).toISOString(),
  started_at: new Date(Date.now() - 434000).toISOString(),
  from: '1.2.50', to: '1.2.51', app_pid: deadPid(), deadline_s: 240,
  result: '', code: '', detail: '', log: logFile, helper: path.dirname(logFile)
};
U.writeProgress(inst3.res, progress);
fs.writeFileSync(U.lockFile(inst3.res), JSON.stringify({ app_pid: deadPid(), helper_pid: deadPid(), at: new Date().toISOString() }) + '\n');

/* مساعد حي وساكت: ممنوع نقول عليه ميت */
fs.writeFileSync(U.lockFile(inst3.res), JSON.stringify({ app_pid: deadPid(), helper_pid: process.pid, at: new Date().toISOString() }) + '\n');
ok(U.helperGone(inst3.res) === null, 'مساعد عايش وساكت مايتقالش عليه ميت — الشاشة تقول الحقيقة');

/* نبضة جديدة: مفيش حارس */
fs.writeFileSync(U.lockFile(inst3.res), JSON.stringify({ app_pid: deadPid(), helper_pid: deadPid(), at: new Date().toISOString() }) + '\n');
const freshProg = Object.assign({}, progress, { at: new Date().toISOString() });
U.writeProgress(inst3.res, freshProg);
ok(U.helperGone(inst3.res) === null, 'نبضة جديدة = مفيش حارس');

/* نبضة قديمة + مساعد ميت + مفيش حالة = الحارس بيشتغل */
U.writeProgress(inst3.res, progress);
const gone = U.helperGone(inst3.res);
ok(gone && gone.code === 'HELPER_GONE', 'نبضة قديمة + مساعد ميت + مفيش حالة = HELPER_GONE (طلع ' + JSON.stringify(gone && gone.code || null) + ')');
ok(gone && gone.silent_s >= 290 && gone.silent_s <= 310, 'الحارس لازم يقول بقاله قد إيه ساكت (طلع ' + (gone && gone.silent_s) + ')');
ok(gone && gone.log === logFile, 'الحارس لازم يعرف مكان السجل عشان يقوله للمستخدم');

const rec = U.markHelperGone(inst3.res);
ok(rec && rec.result === 'fail' && rec.code === 'HELPER_GONE', 'الحارس لازم يكتب ملف حالة نهائي');
const written = U.readStatusDetail(inst3.res);
ok(written && written.code === 'HELPER_GONE', 'الحالة المكتوبة لازم تتقري بالكود الصح');
ok(written && written.detail.indexOf(logFile) >= 0, 'الحالة لازم تنصّ على مكان السجل — «(' + (written && written.detail) + ')»');
ok(U.readStatus(inst3.res) === 'fail', 'الكارت بيقرا النتيجة من readStatus: لازم fail');
ok(fs.existsSync(U.lockFile(inst3.res)) === false, 'قفل مساعد ميت لازم يتشال عشان زرار التحديث يشتغل تاني');
ok(U.markHelperGone(inst3.res) === null, 'بعد ما الحالة اتكتبت، الحارس مايكتبش تاني');

/* ---------- ٤. الشاشة: نفس العتبة ونفس الكلام ---------- */
const uiParts = fs.readdirSync(path.join(P.root, 'app', 'ui', '_parts')).filter(function (f) { return /^ui\.\d+\.txt$/.test(f); });
const uiText = uiParts.map(function (f) { return fs.readFileSync(path.join(P.root, 'app', 'ui', '_parts', f), 'utf8'); }).join('\n');
const m = uiText.match(/var UPD_STALE_MS = (\d+);/);
ok(!!m, 'الشاشة لازم يكون فيها ثابت واحد لعتبة السكوت (UPD_STALE_MS)');
ok(m && Number(m[1]) === U.PROGRESS_STALE_MS, 'عتبة الشاشة لازم تطابق عتبة المساعد (' + (m && m[1]) + ' ≠ ' + U.PROGRESS_STALE_MS + ')');
ok(/HELPER_GONE:/.test(uiText), 'الشاشة لازم تعرف كود HELPER_GONE بكلام عادي');
ok(/دوس "حدّث دلوقتي" تاني/.test(uiText), 'لما المساعد يموت، الكلام لازم يقول الخطوة الجاية — مش بس إن حاجة فشلت');

console.log('update-helper-survives.test.js: ' + pass + ' عدّى، ' + fail + ' فشل');
if (fail) process.exit(1);
