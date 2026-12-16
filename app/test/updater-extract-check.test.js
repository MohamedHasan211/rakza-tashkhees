/* updater-extract-check.test.js — الفك مابيصدّقش كود الخروج.

   من رانر ويندوز حقيقي: Expand-Archive فشل بخطأ overload في .NET ورجّع كود ٠،
   وساب فولدر فاضي، والبرنامج قال «نجح» وبعدها مالقاش app. الاختبار بيثبت إن
   النتيجة بتتحقق من الفولدر نفسه: فاضي = فشل مسمّى، وناقص app/package.json = فشل
   مسمّى، والكامل = نجاح. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const PATHS = require('./_paths');
const U = require(path.join(PATHS.appDir, 'updater.js'));

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

{
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-x-'));
  const r1 = U.checkExtracted(empty);
  ok(r1.ok === false && /فاضي/.test(r1.why), 'فولدر فاضي اتحسب نجاح: ' + JSON.stringify(r1));

  const partial = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-x-'));
  fs.mkdirSync(path.join(partial, 'app'));
  const r2 = U.checkExtracted(partial);
  ok(r2.ok === false && /package\.json/.test(r2.why), 'فولدر ناقص اتحسب نجاح: ' + JSON.stringify(r2));

  const full = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-x-'));
  fs.mkdirSync(path.join(full, 'app'));
  fs.writeFileSync(path.join(full, 'app', 'package.json'), '{"name":"rakza"}');
  const r3 = U.checkExtracted(full);
  ok(r3.ok === true, 'فولدر كامل اترفض: ' + JSON.stringify(r3));

  /* نفس قاعدة findAppDir: package.json في الجذر مقبول كمان — قاعدة أضيق من
     اللي البرنامج بيشتغل بيها كانت هترفض فك سليم. */
  const flat = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-x-'));
  fs.writeFileSync(path.join(flat, 'package.json'), '{"name":"rakza"}');
  const r4 = U.checkExtracted(flat);
  ok(r4.ok === true, 'فولدر package.json في جذره اترفض: ' + JSON.stringify(r4));
  ok(U.findAppDir(flat) === flat, 'findAppDir وcheckExtracted مش على نفس القاعدة');

  /* الفك الحقيقي على زيبر حقيقي: نجاح لازم يرجّع how، وفشل لازم يرجّع سبب مسمّى */
  const src = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-z-'));
  fs.mkdirSync(path.join(src, 'app'));
  fs.writeFileSync(path.join(src, 'app', 'package.json'), '{"name":"rakza"}');
  const zip = path.join(os.tmpdir(), 'rakza-test-' + Date.now() + '.zip');
  const mk = require('child_process').spawnSync('python3', ['-c',
    'import zipfile,sys,os\nz=zipfile.ZipFile(sys.argv[1],"w")\nz.write(os.path.join(sys.argv[2],"app","package.json"),"app/package.json")\nz.close()', zip, src], { encoding: 'utf8' });
  ok(mk.status === 0, 'مفيش زيبر للاختبار: ' + (mk.stderr || ''));
  U.extract(zip).then(function (r) {
    ok(r.ok === true && !!r.how, 'الفك الحقيقي مارجّعش نجاح بطريقة مسمّاة: ' + JSON.stringify(r));
    ok(fs.existsSync(path.join(r.dir, 'app', 'package.json')), 'الفك الحقيقي ماحطّش الملف');
    const bad = path.join(os.tmpdir(), 'rakza-bad-' + Date.now() + '.zip');
    fs.writeFileSync(bad, 'not a zip at all');
    return U.extract(bad).then(function (r2) {
      ok(r2.ok === false, 'زيبر تالف اتحسب نجاح');
      ok(/فك الضغط فشل/.test(String(r2.error)), 'سبب فشل الفك مش مسمّى: ' + r2.error);
      const srcTxt = fs.readFileSync(path.join(PATHS.appDir, 'updater.js'), 'utf8');
      ok(/tar\.exe/.test(srcTxt), 'tar.exe مش مستخدم على ويندوز');
      ok(srcTxt.indexOf('tar.exe') < srcTxt.indexOf('Expand-Archive'), 'tar.exe مش الأول');
      console.log('updater-extract-check.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
      if (fail) process.exit(1);
    });
  }).catch(function (e) { console.log('FAIL: ' + (e && e.message)); process.exit(1); });
}
