/* update-manifest.test.js — حراسة التحديث الذاتي: القايمة الكاملة للملفات،
   والتحقق قبل التبديل وبعده، وملف الحالة اللي بيفضل مكانه.
   كل تحقق هنا مربوط بعيب اتشاف في تحديث 1.2.43 على جهاز محمد:
   الشاشة المكسورة جت من إن التحقق كان على ٣ ملفات من ١٤٣، وملف الحالة
   كان بيتمسح أول قراية فمافيش حد عرف إن التحديث فشل. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('./_paths');
const U = require('../updater');
const M = require(path.join(P.root, 'build', 'make-manifest.js'));

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

function mkTree(version) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-man-'));
  const app = path.join(dir, 'app');
  fs.mkdirSync(path.join(app, 'ui'), { recursive: true });
  fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({ name: 'rakza', version: version || '9.9.9', main: 'main.js' }) + '\n');
  fs.writeFileSync(path.join(app, 'main.js'), '// main\n');
  fs.writeFileSync(path.join(app, 'ui', 'index.html'), '<link rel="stylesheet" href="ui.css">\n');
  fs.writeFileSync(path.join(app, 'ui', 'ui.js'), '// ui\n');
  fs.writeFileSync(path.join(app, 'ui', 'ui.css'), 'body{color:#000}\n');
  fs.writeFileSync(path.join(app, 'ui', 'theme.css'), ':root{--bg:#fff}\n');
  fs.writeFileSync(path.join(app, 'ui', 'pack.json'), '{"v":1}\n');
  fs.writeFileSync(path.join(app, 'big.bin'), 'B'.repeat(4096));
  const man = M.buildManifest(app);
  fs.writeFileSync(path.join(app, 'ui-manifest.json'), JSON.stringify(man, null, 2) + '\n');
  return { dir: dir, app: app, man: man };
}

/* ١ — القايمة بتغطي كل ملف في الشجرة، ومافيهاش نفسها */
const t = mkTree('9.9.9');
const names = Object.keys(t.man.files);
ok(names.length === 8, 'القايمة لازم تغطي ٨ ملفات (لقيت ' + names.length + ')');
ok(names.indexOf('ui-manifest.json') < 0, 'القايمة مالهاش نفسها جواها');
ok(names.indexOf('ui/ui.css') >= 0 && names.indexOf('ui/theme.css') >= 0, 'القايمة لازم فيها ui.css و theme.css — دي اللي كانت بتسيب الشاشة من غير ستايل');
ok(t.man.files['ui/ui.css'].sha256 && t.man.files['ui/ui.css'].size === 17, 'كل ملف صغير لازم يبقى له حجم وبصمة');
ok(t.man.version === '9.9.9', 'إصدار القايمة لازم يبقى إصدار package.json');
ok(JSON.stringify(M.buildManifest(t.app)) === JSON.stringify(t.man), 'القايمة لازم تطلع نفس البايتات في كل مرة');

/* ٢ — التحقق بيمشي على الشجرة السليمة */
let v = U.verifyTree(t.app, '9.9.9');
ok(v.ok === true && v.files === 8, 'الشجرة السليمة لازم تعدّي التحقق');
ok(v.hashed >= 7, 'البصمة لازم تتحسب لكل الملفات الصغيرة (اتحسب ' + v.hashed + ')');

/* ٣ — ملف ناقص بيتسمى بالاسم */
const t2 = mkTree('9.9.9');
fs.unlinkSync(path.join(t2.app, 'ui', 'ui.css'));
v = U.verifyTree(t2.app, '9.9.9');
ok(v.ok === false && v.code === 'MISSING_FILE' && v.file === 'ui/ui.css', 'ملف ناقص لازم يوقف التحقق ويقول اسمه (طلع ' + v.code + ' ' + (v.file || '') + ')');

/* ٤ — ملف اتغيّر فيه بايت بيتكشف بالبصمة */
const t3 = mkTree('9.9.9');
fs.writeFileSync(path.join(t3.app, 'ui', 'ui.js'), '// uj\n');
v = U.verifyTree(t3.app, '9.9.9');
ok(v.ok === false && v.code === 'HASH_MISMATCH' && v.file === 'ui/ui.js', 'ملف اتغيّر لازم يتكشف بالبصمة (طلع ' + v.code + ')');

/* ٥ — الملف الكبير: الحجم بالظبط، والبصمة اختيارية (السبب مكتوب في verifyTree) */
const t4 = mkTree('9.9.9');
fs.writeFileSync(path.join(t4.app, 'big.bin'), 'C'.repeat(4096));
v = U.verifyTree(t4.app, '9.9.9', { hashLimit: 1024 });
ok(v.ok === true, 'ملف كبير بنفس الحجم مش بيتحسب بالبصمة — وده مقصود ومكتوب');
fs.writeFileSync(path.join(t4.app, 'big.bin'), 'C'.repeat(4000));
v = U.verifyTree(t4.app, '9.9.9', { hashLimit: 1024 });
ok(v.ok === false && v.code === 'SIZE_MISMATCH' && v.file === 'big.bin', 'ملف كبير اختلف حجمه لازم يوقف التحقق (طلع ' + v.code + ')');

/* ٦ — الإصدار والقايمة الناقصة */
const t5 = mkTree('9.9.9');
v = U.verifyTree(t5.app, '9.9.8');
ok(v.ok === false && v.code === 'VERSION_MISMATCH', 'إصدار مختلف عن المطلوب لازم يترفض');
fs.unlinkSync(path.join(t5.app, 'ui-manifest.json'));
v = U.verifyTree(t5.app, '9.9.9');
ok(v.ok === false && v.code === 'NO_MANIFEST', 'من غير قايمة ملفات مفيش تبديل (طلع ' + v.code + ')');
v = U.verifyTree(null, '9.9.9');
ok(v.ok === false && v.code === 'NO_APP_DIR', 'من غير فولدر app مفيش تبديل');

/* ٧ — المساعد: PowerShell، وبالترتيب الصح، وبيرجّع لو التحقق فشل */
const ps = U.helperScript();
ok(/^param\(/m.test(ps) && ps.indexOf('Move-Item') > 0, 'المساعد لازم يبقى PowerShell بباراميترات');
ok(ps.indexOf('@echo off') < 0 && ps.indexOf('cmd.exe') < 0, 'المساعد مابقاش batch');
ok(ps.indexOf('Get-PSDrive') > 0 && ps.indexOf('DISK_SPACE') > 0, 'المساعد لازم يقيس المساحة قبل التبديل');
/* الاستنى بقى على اسم الـexe نفسه (مش مكتوب Rakza.exe في الكود) وبسقف زمني */
const iWait = ps.indexOf('Get-Process -Name $exeName');
const iStageVerify = ps.indexOf('$bad = Verify $Staged');
const iMoveOld = ps.indexOf("Move-Item -LiteralPath 'app' -Destination 'app_prev'");
const iMoveNew = ps.indexOf("Move-Item -LiteralPath $Staged -Destination 'app'");
/* مكان البرنامج الشغال هو resources/app — التبديل والتحقق الاتنين من $Res */
const iPostVerify = ps.indexOf("$bad2 = Verify (Join-Path $Res 'app')");
const iOk = ps.indexOf("WriteStatus 'ok'");
ok(iWait >= 0 && iStageVerify > iWait, 'التحقق من النسخة الجديدة لازم يكون بعد ما البرنامج يقفل وقبل أي نقل');
ok(iMoveOld > iStageVerify && iMoveNew > iMoveOld, 'الترتيب: تحقق ← انقل القديم ← حط الجديد');
ok(iPostVerify > iMoveNew && iOk > iPostVerify, 'تحقق تاني بعد التبديل قبل ما نكتب ok');
ok(ps.indexOf('MOVE_APP_FAILED') > 0 && ps.indexOf('MOVE_STAGED_FAILED') > 0 && ps.indexOf('VERIFY_FAILED') > 0 && ps.indexOf('ROLLBACK_FAILED') > 0,
  'كل مسار فشل لازم يكتب كود السبب');
ok(ps.indexOf('rakza-update-status.json') > 0 && ps.indexOf('Get-FileHash') > 0, 'ملف الحالة والبصمة لازم يبقوا في المساعد');
const iPostBad = ps.indexOf('if ($bad2) {');
ok(iPostBad > 0 && ps.indexOf('Rollback', iPostBad) > iPostBad,
  'لو التحقق بعد التبديل فشل لازم الطريق يبقى الرجوع (Rollback) مش نسيب نص-نسخة');
/* الرجوع نفسه بينقل app_prev مكان app — مرة واحدة، وكل مسارات الفشل بتستخدمه */
const iRollback = ps.indexOf('function Rollback(');
ok(iRollback > 0 && ps.indexOf('Move-Item -LiteralPath $appPrev -Destination $appLive', iRollback) > iRollback,
  'دالة الرجوع لازم ترجّع app_prev مكان app (بمسار كامل، مش نسبي)');

/* ٨ — ملف الحالة: JSON، وبيفضل مكانه، وبيتقري تاني */
const res = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-res-')), 'resources');
fs.mkdirSync(res, { recursive: true });
fs.writeFileSync(path.join(path.dirname(res), 'rakza-update-status.json'),
  JSON.stringify({ result: 'fail', code: 'STAGED_VERIFY', detail: 'ui/ui.css', at: '2026-12-14T00:10:00Z', from: '1.2.43', to: '1.2.46' }));
ok(U.readStatus(res) === 'fail', 'الحالة لازم تتقري من JSON');
const det = U.readStatusDetail(res);
ok(det && det.code === 'STAGED_VERIFY' && det.detail === 'ui/ui.css' && det.to === '1.2.46', 'التفصيل لازم فيه الكود واسم الملف والإصدار');
ok(U.readStatus(res) === 'fail' && fs.existsSync(path.join(path.dirname(res), 'rakza-update-status.json')),
  'ملف الحالة مابيتمسحش بعد أول قراية');
fs.unlinkSync(path.join(path.dirname(res), 'rakza-update-status.json'));
fs.writeFileSync(path.join(path.dirname(res), 'rakza-update-status.txt'), 'rollback\n');
ok(U.readStatus(res) === 'rollback', 'الحالة القديمة (نص) لازم تتقري كمان');
fs.unlinkSync(path.join(path.dirname(res), 'rakza-update-status.txt'));
ok(U.readStatus(res) === null, 'من غير ملف حالة مفيش حالة');

/* ٩ — الحارس في main.js: ملفات ناقصة = صفحة فشل، مش index.html */
const main = fs.readFileSync(P.mainFile, 'utf8');
const iProb = main.indexOf("log('ui problems: '");
const iFail = main.indexOf('showFailurePage(', iProb);
const iLoad = main.indexOf('win.loadFile(', iProb);
ok(iProb > 0 && iFail > iProb, 'لازم showFailurePage تتنادى لما ملفات الواجهة ناقصة');
ok(iLoad < 0 || iLoad > iFail + 400 || main.slice(iFail, iLoad).indexOf('return;') >= 0,
  'ممنوع نحمّل index.html بعد ما نعرف إن الملفات ناقصة');

/* ١٠ — قناة الحالة بترجّع التفصيل للكارت */
ok(/detail: updater\.readStatusDetail/.test(main), 'update:status لازم يرجّع التفصيل مش الحالة بس');
ok(/fromVersion: app\.getVersion\(\)/.test(main) && /toVersion: pendingUpdate\.version/.test(main),
  'التطبيق لازم يقول للمساعد من إصدار لإصدار');

if (fail) { console.log('update-manifest.test.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }
console.log('update-manifest.test.js: ' + pass + ' تحقق');
