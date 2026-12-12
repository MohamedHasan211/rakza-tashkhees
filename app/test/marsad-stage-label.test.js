/* marsad-stage-label.test.js — الشغل الطويل بيكتب مرحلته قبل ما يبدأ، مش بعد ما يخلص. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const path = require('path');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
const w = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');

const iStage = w.indexOf("stage: 'transcribe'");
const iCall = w.indexOf("await ing.transcribe(");
ok(iStage >= 0, 'العامل مابيكتبش مرحلة التفريغ');
ok(iStage >= 0 && iCall > iStage, 'مرحلة التفريغ بتتكتب بعد ما التفريغ يخلص (أو مش موجودة)');
ok(/stage: 'scenes'/.test(w) || /stage: 'motion'/.test(w), 'مفيش كتابة مرحلة لباقي الخطوات الطويلة');

console.log('marsad-stage-label.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);
