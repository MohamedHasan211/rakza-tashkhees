/* marsad-asr-caveat.test.js — التفريغ بيتقال مين عمله، والتحذير بيبان مع النص. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const path = require('path');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const w = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
ok(/tl\.asr\s*=/.test(w), 'العامل مابيسجّلش مين عمل التفريغ');
ok(/WHISPER_MODEL/.test(w) && /basename/.test(w), 'اسم الموديل مش متسجل');

const ui = fs.readFileSync(path.join(PATHS.uiDir, 'ui.js'), 'utf8');
ok(/الأسماء والأرقام فيه بتغلط/.test(ui), 'التحذير مش على الشاشة');
ok(/t\.asr && t\.asr\.by === 'whisper'/.test(ui), 'التحذير مش مربوط بالتفريغ بموديل');

console.log('marsad-asr-caveat.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);
