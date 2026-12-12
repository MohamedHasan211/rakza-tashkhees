/* marsad-model-pick.test.js — بيختار أكبر موديل موجود، والكارت بيسمّي الملف اللي اشتغل. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
const B = require(path.join(PATHS.marsadDir, 'binaries.js'));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'models-'));
fs.writeFileSync(path.join(dir, 'ggml-base.bin'), Buffer.alloc(1000));
fs.writeFileSync(path.join(dir, 'ggml-medium.bin'), Buffer.alloc(5000));
const r = B.resolve({ appDir: dir, userDir: dir, env: { PATH: '/nonexistent', RAKZA_MODELS_DIR: dir } });
ok(/ggml-medium\.bin$/.test(r.whisperModel || ''), 'ماختارش medium وهو موجود: ' + r.whisperModel);

fs.writeFileSync(path.join(dir, 'ggml-small.bin'), Buffer.alloc(3000));
const r2 = B.resolve({ appDir: dir, userDir: dir, env: { PATH: '/nonexistent', RAKZA_MODELS_DIR: dir } });
ok(/ggml-medium\.bin$/.test(r2.whisperModel || ''), 'small غلب medium: ' + r2.whisperModel);

/* لو البرنامج عنده موديل محدّد، ده اللي يمشي */
const r3 = B.resolve({ appDir: dir, userDir: dir, env: { PATH: '/nonexistent', RAKZA_MODELS_DIR: dir }, whisperModel: path.join(dir, 'ggml-base.bin') });
ok(/ggml-base\.bin$/.test(r3.whisperModel || ''), 'اختيار البرنامج اتلغى: ' + r3.whisperModel);

/* اسم الموديل بيوصل للشاشة */
const w = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
ok(/tl\.asr[\s\S]{0,200}basename[\s\S]{0,80}WHISPER_MODEL/.test(w), 'اسم الموديل مش متسجل للشاشة');

console.log('marsad-model-pick.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);
