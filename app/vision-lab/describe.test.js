/* marsad-describe.test.js — وصف الإطار: زر يدوي، مش قياس، ومفيش حاجة بعده بتقراه. */
'use strict';
const PATHS = require('../test/_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
const D = require(path.join(__dirname, 'describe.js'));

/* ١) من غير محرك أو موديل: سبب عربي واضح، مفيش محاولة تشغيل */
{
  const why = D.missingReason({ PATH: '/nonexistent' }, fs.mkdtempSync(path.join(os.tmpdir(), 'dm-')));
  ok(/[\u0600-\u06FF]/.test(why), 'السبب مش عربي: ' + why);
  ok(/llama-mtmd-cli|موديل/.test(why), 'السبب مش بيسمّي الناقص: ' + why);
}
D.describeOne('/tmp/nope.png', { env: { PATH: '/nonexistent' } }).then(function () {
  fail++; console.log('FAIL: نجح من غير أدوات');
}, function (e) {
  ok(/[\u0600-\u06FF]/.test(e.message), 'رسالة الرفض مش عربي');
});

/* ٢) موديل موجود: المسارات بتتلقط (وزن + mmproj) */
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dm2-'));
  fs.writeFileSync(path.join(dir, 'MiniCPM-V-4_5-Q4_K_M.gguf'), 'x');
  fs.writeFileSync(path.join(dir, 'mmproj-model-f16.gguf'), 'y');
  const m = D.modelPaths({ PATH: '/nonexistent', MARSAD_VISION_DIR: dir }, '');
  ok(/MiniCPM/.test(m.model), 'ملف الوزن مش متلقط: ' + m.model);
  ok(/mmproj/.test(m.mmproj), 'ملف mmproj مش متلقط: ' + m.mmproj);
}

/* ٣) الموديول مستقل: مابيحتاجش التطبيق، ومابيغذيش أي قياس */
const here = fs.readFileSync(path.join(__dirname, 'describe.js'), 'utf8');
ok(/module\.exports/.test(here), 'الموديول مابيصدّرش حاجة');
['analyze.js', 'outliers.js', 'gate.js', 'worker.js'].forEach(function (f) {
  const src = fs.readFileSync(path.join(PATHS.marsadDir, f), 'utf8');
  ok(!/describe/.test(src), f + ' لسه بيستخدم الرؤية — المفروض تكون بره البناء');
});

console.log('marsad-describe.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);
