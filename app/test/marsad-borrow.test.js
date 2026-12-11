/* marsad-borrow.test.js — مرصد يستعير اللي البرنامج بيشيله، ومابيطلبش تنزيل تاني:
   ١) whisper من نفس مكان الباكدج (app/vendor/whisper).
   ٢) موديل التفريغ اللي الفويس نوت بيستخدمه، أو أي ggml-*.bin في نفس المجلد.
   ٣) tesseract من app/vendor/tesseract.
   ٤) المشرف بياخد الموديل من البرنامج، فـ status().tools مابيقولش ناقص وهو موجود.
   القاعدة اللي محمد حطها: مكان واحد لكل أداة، والبرنامج ومرصد مايختلفوش عليه. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const B = require(path.join(PATHS.marsadDir, 'binaries.js'));
const exe = function (name) { return name + (process.platform === 'win32' ? '.exe' : ''); };

/* بيئة باكدج حقيقية: vendor/whisper + vendor/ffmpeg + vendor/tesseract + مجلد موديلات */
function makeApp(opts) {
  opts = opts || {};
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'app-'));
  ['whisper', 'ffmpeg', 'tesseract'].forEach(function (d) {
    fs.mkdirSync(path.join(app, 'vendor', d), { recursive: true });
  });
  fs.writeFileSync(path.join(app, 'vendor', 'whisper', exe('whisper-cli')), '#!/bin/sh\n');
  fs.writeFileSync(path.join(app, 'vendor', 'ffmpeg', exe('ffmpeg')), '#!/bin/sh\n');
  fs.writeFileSync(path.join(app, 'vendor', 'ffmpeg', exe('ffprobe')), '#!/bin/sh\n');
  fs.writeFileSync(path.join(app, 'vendor', 'tesseract', exe('tesseract')), '#!/bin/sh\n');
  const models = path.join(app, 'models');
  fs.mkdirSync(models, { recursive: true });
  if (opts.model !== false) fs.writeFileSync(path.join(models, opts.model || 'ggml-medium.bin'), 'x');
  return { app: app, models: models, user: path.join(app, 'user') };
}

/* ١) الأدوات الأربعة كلها من الباكدج، والموديل من مجلد البرنامج */
{
  const a = makeApp();
  const r = B.resolve({ appDir: a.app, userDir: a.user, env: { PATH: '/nonexistent', RAKZA_MODELS_DIR: a.models } });
  ok(r.whisper === path.join(a.app, 'vendor', 'whisper', exe('whisper-cli')), 'whisper مش مستعار من الباكدج: ' + r.whisper);
  ok(r.tesseract === path.join(a.app, 'vendor', 'tesseract', exe('tesseract')), 'tesseract مش متلاقي في vendor/tesseract: ' + r.tesseract);
  ok(r.ffmpeg === path.join(a.app, 'vendor', 'ffmpeg', exe('ffmpeg')), 'ffmpeg مش من نفس مكان البرنامج: ' + r.ffmpeg);
  ok(r.whisperModel === path.join(a.models, 'ggml-medium.bin'), 'موديل التفريغ مش متلاقي في مجلد البرنامج: ' + r.whisperModel);
  ok(r.missing.length === 0, 'لسه بيقول ناقص وهو كله موجود: ' + r.missing.map(function (m) { return m.tool; }).join(','));
  ok(r.canRun === true, 'canRun false مع إن كل حاجة موجودة');
}

/* ٢) البرنامج باعت موديل معيّن: بيتمشي عليه هو الأول */
{
  const a = makeApp({ model: 'ggml-base.bin' });
  fs.writeFileSync(path.join(a.models, 'ggml-large-v3.bin'), 'y');
  const chosen = path.join(a.models, 'ggml-base.bin');
  const r = B.resolve({ appDir: a.app, userDir: a.user, env: { PATH: '/nonexistent' }, whisperModel: chosen });
  ok(r.whisperModel === chosen, 'مرصد مابياخدش الموديل المختار في البرنامج: ' + r.whisperModel);
}

/* ٣) البرنامج بعت موديل مش موجود (اتشال): بيرجع لأي ggml-*.bin موجود في نفس المجلد */
{
  const a = makeApp({ model: 'ggml-small.bin' });
  const gone = path.join(a.models, 'ggml-medium.bin');
  const r = B.resolve({ appDir: a.app, userDir: a.user, env: { PATH: '/nonexistent' }, whisperModel: gone });
  ok(r.whisperModel === path.join(a.models, 'ggml-small.bin'), 'مش بيرجع لموديل موجود في نفس المجلد: ' + r.whisperModel);
  ok(r.missing.every(function (m) { return m.tool !== 'whisper-model'; }), 'قال الموديل ناقص وهو موجود');
}

/* ٤) مفيش موديل خالص: لسه بيقول ناقص (مفيش كدب في الاتجاه التاني) */
{
  const a = makeApp({ model: false });
  const r = B.resolve({ appDir: a.app, userDir: a.user, env: { PATH: '/nonexistent' } });
  const miss = r.missing.map(function (m) { return m.tool; });
  ok(miss.indexOf('whisper-model') >= 0, 'مفيش موديل ومابيقولش إنه ناقص');
  ok(miss.indexOf('whisper') < 0, 'whisper موجود في الباكدج وبيقول ناقص');
}

/* ٥) المشرف: status().tools بيقول الحقيقة من غير تشغيل أي عملية */
{
  const a = makeApp();
  const sup = require(path.join(PATHS.root, 'marsad-supervisor.js')).createSupervisor({
    app: { getVersion: function () { return '1.2.15'; } }, userDir: a.user, appDir: a.app, log: function () {},
    whisperModel: path.join(a.models, 'ggml-medium.bin')
  });
  const st = sup.status();
  ok(st.tools.whisperModel === path.join(a.models, 'ggml-medium.bin'), 'المشرف مابيبعتش الموديل في حالته: ' + st.tools.whisperModel);
  ok(st.tools.missing.length === 0, 'حالة المشرف بتقول ناقص: ' + st.tools.missing.map(function (m) { return m.tool; }).join(','));
  ok(st.tools.whisper === path.join(a.app, 'vendor', 'whisper', exe('whisper-cli')), 'حالة المشرف مابتشوفش whisper بتاع البرنامج');
}

/* ٦) الوصلة في main.js: مرصد بياخد نفس موديل الفويس نوت */
{
  const m = fs.readFileSync(path.join(PATHS.root, 'main.js'), 'utf8');
  ok(/whisperModel:\s*marsadModel/.test(m), 'main.js مابيبعتش الموديل للمشرف');
  ok(/modelPath\(chosen\)/.test(m), 'main.js مابيستخدمش مسار الموديل المختار');
  ok(/function firstModelOnDisk/.test(m), 'مفيش رجوع لأول موديل موجود على القرص');
  ok(/firstModelOnDisk\(\)/.test(m), 'الرجوع لأول موديل مش مستخدم');
  const sup = fs.readFileSync(path.join(PATHS.root, 'marsad-supervisor.js'), 'utf8');
  ok(/whisperModel:\s*opts\.whisperModel/.test(sup), 'المشرف مابيوصّلش الموديل للفحص');
}

/* ٧) مكان واحد لكل أداة: مرصد مابيدوّرش في مكان تاني لـffmpeg/tesseract */
{
  const b = fs.readFileSync(path.join(PATHS.marsadDir, 'binaries.js'), 'utf8');
  ok(b.indexOf("path.join(appDir, 'vendor', 'ffmpeg')") >= 0, 'ffmpeg مش من نفس مجلد البرنامج');
  ok(b.indexOf("path.join(appDir, 'vendor', 'tesseract')") >= 0, 'tesseract مش من نفس مجلد البرنامج');
  const m = fs.readFileSync(path.join(PATHS.root, 'main.js'), 'utf8');
  ok(/path\.join\(__dirname, 'vendor', 'ffmpeg', exe\)/.test(m), 'البرنامج بيقفل مكان ffmpeg بتاعه — لازم يفضل نفسه');
  ok(!/vendor', 'marsad', 'ffmpeg/.test(b), 'مرصد بيدوّر في نسخة تانية من ffmpeg');
}

if (fail) { console.log('marsad-borrow.test.js: ' + fail + ' فشل من ' + (n + fail)); process.exit(1); }
console.log('marsad-borrow.test.js: ' + n + ' تحقق');
