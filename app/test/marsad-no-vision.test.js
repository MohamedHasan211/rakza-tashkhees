/* marsad-no-vision.test.js — شغل الرؤية مابيدخلش بناء راكزا.
   محمد قال «مش هحط فيديوهات في راكزا»، فمفيش إطار يتوصف ولا يتليبل جوه التطبيق. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const path = require('path');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

['main.js', 'preload.js'].forEach(function (f) {
  const src = fs.readFileSync(path.join(PATHS.appDir, f), 'utf8');
  ok(!/marsad\/describe|marsad:describe|marsad:frames/.test(src), f + ' لسه بيستخدم وصف الإطار');
});
const ui = fs.readFileSync(path.join(PATHS.uiDir, 'ui.js'), 'utf8');
ok(!/وصف الإطار|marsad\.describe|marsad\.frames/.test(ui), 'الشاشة لسه فيها وصف الإطار');
const worker = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
ok(!/describe/.test(worker), 'العامل لسه بيستخدم الرؤية');

/* الشغل محفوظ بره البناء */
ok(fs.existsSync(path.join(PATHS.appDir, 'vision-lab', 'describe.js')), 'الشغل اتشال وماتحفظش');
ok(fs.existsSync(path.join(PATHS.appDir, 'vision-lab', 'bench', 'expectations.json')), 'قياسات الرؤية ضاعت');

console.log('marsad-no-vision.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);
