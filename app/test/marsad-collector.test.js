/* marsad-collector.test.js — الجامع (رابط → ملف) بشرطين من محمد:
   ١) yt-dlp اختياري: الملف المحلي بيشتغل بالأدوات التلاتة الأساسية بس، وغياب yt-dlp بيوقف الروابط لوحدها.
   ٢) مفيش سكوت: أي فشل في التنزيل بيرجع رسالة عربي فيها السبب، مش ملف فاضي ولا شغلانة مستنية.
   وبيتأكد كمان إن الأداة نسخة مستقلة (مش باكيدج بايثون) وإن مسارها بيتحط في بيئة العامل. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
function arabic(t) { return typeof t === 'string' && /[\u0600-\u06FF]/.test(t); }
/* نفس اللي binaries.js بيعمله: على ويندوز الملف اسمه yt-dlp.exe */
function exe(name) { return name + (process.platform === 'win32' ? '.exe' : ''); }
const WIN = process.platform === 'win32';

const B = require(path.join(PATHS.marsadDir, 'binaries.js'));

/* ١) أدوات تلاتة كاملة، ومفيش yt-dlp: الشغل شغال والروابط بس اللي بتقف */
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bins3-'));
  const dir = path.join(tmp, 'vendor', 'ffmpeg');
  fs.mkdirSync(dir, { recursive: true });
  ['ffmpeg', 'ffprobe', 'tesseract'].forEach(function (t) {
    fs.writeFileSync(path.join(dir, t + (process.platform === 'win32' ? '.exe' : '')), '#!/bin/sh\n');
  });
  const wdir = path.join(tmp, 'vendor', 'whisper');
  fs.mkdirSync(wdir, { recursive: true });
  fs.writeFileSync(path.join(wdir, 'whisper-cli' + (process.platform === 'win32' ? '.exe' : '')), '#!/bin/sh\n');
  const model = path.join(tmp, 'ggml-base.bin');
  fs.writeFileSync(model, 'x');

  const r = B.resolve({ appDir: tmp, userDir: tmp, env: { PATH: '/nonexistent' }, whisperModel: model });
  ok(r.missing.length === 0, 'أدوات ناقصة مع إن كل حاجة موجودة: ' + r.missing.map(function (m) { return m.tool; }).join(','));
  ok(r.canRun === true, 'canRun قال false مع إن ffmpeg وffprobe موجودين');
  ok(r.ytdlp === null, 'قال yt-dlp موجود وهو مش موجود');
  const ytdlpOpt = r.optionalMissing.filter(function (m) { return m.tool === 'yt-dlp'; })[0];
  ok(!!ytdlpOpt, 'yt-dlp مش متسجل كاختياري ناقص');
  ok(ytdlpOpt && ytdlpOpt.optional === true, 'yt-dlp مش متعلّم كاختياري');
  ok(r.missing.every(function (m) { return m.tool !== 'yt-dlp'; }), 'yt-dlp دخل في الأدوات المطلوبة — كده بيمنع الملفات المحلية');
  ok(ytdlpOpt && arabic(ytdlpOpt.why), 'سبب غياب yt-dlp مش عربي');
  ok(ytdlpOpt && arabic(ytdlpOpt.fix) && ytdlpOpt.fix.indexOf(tmp) >= 0, 'مكان yt-dlp مش مكتوب');
}

/* ٢) yt-dlp موجود: بيتلاقى وبيتحط في بيئة العامل */
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'binsY-'));
  const dir = path.join(tmp, 'marsad', 'vendor');
  fs.mkdirSync(dir, { recursive: true });
  const y = path.join(dir, 'yt-dlp' + (process.platform === 'win32' ? '.exe' : ''));
  fs.writeFileSync(y, '#!/bin/sh\n');
  const r = B.resolve({ appDir: tmp, userDir: tmp, env: { PATH: '/nonexistent' } });
  ok(r.ytdlp === y, 'yt-dlp مش متلاقي في مجلد المرصد');
  ok(r.optionalMissing.every(function (m) { return m.tool !== 'yt-dlp'; }), 'لسه بيقول yt-dlp ناقص وهو موجود');
  ok(B.envFor(r).MARSAD_YTDLP === y, 'yt-dlp مش داخل بيئة العامل');
}

/* ٣) الجامع نفسه: الرسائل والأخطاء */
function runCollector(env, url, destDir) {
  const code = "const c=require(" + JSON.stringify(path.join(PATHS.marsadDir, 'collector.js')) + ");" +
    "c.collect(" + JSON.stringify(url) + ",{destDir:" + JSON.stringify(destDir) + "}).then(function(r){console.log(JSON.stringify({ok:true,file:r.file,bytes:r.bytes}));},function(e){console.log(JSON.stringify({ok:false,msg:String(e.message)}));});";
  const r = require('child_process').spawnSync(process.execPath, ['-e', code], { env: Object.assign({}, process.env, env), encoding: 'utf8', timeout: 60000 });
  try { return JSON.parse((r.stdout || '').trim().split('\n').pop()); } catch (e) { return { ok: false, msg: 'مفيش ناتج: ' + (r.stdout || '') + (r.stderr || '') }; }
}

{
  const dest = fs.mkdtempSync(path.join(os.tmpdir(), 'col-'));
  /* PATH فاضي ومفيش مجلد باكدج: عشان الأداة تبقى غايبة فعلاً على أي جهاز */
  const noYtdlp = runCollector({ MARSAD_YTDLP: '', MARSAD_BIN_DIR: '/data/marsad/bin', PATH: '/nonexistent', RAKZA_RESOURCES: '/nonexistent' }, 'https://example.com/v', dest);
  ok(noYtdlp.ok === false, 'الجامع نجح من غير yt-dlp');
  ok(/yt-dlp/.test(noYtdlp.msg), 'رسالة غياب yt-dlp مابتسمّيهاش: ' + noYtdlp.msg);
  ok(arabic(noYtdlp.msg), 'رسالة غياب yt-dlp مش عربي');
  ok(noYtdlp.msg.indexOf('/data/marsad/bin') >= 0, 'رسالة غياب yt-dlp مابتقولش مكان الحط');
  ok(/مابتتأثرش|الفيديوهات من جهازك/.test(noYtdlp.msg), 'الرسالة مابتطمّنش إن الملفات المحلية شغالة');
}

/* ٤) yt-dlp مزيّف: بيطبع مسار ملف حقيقي → الجامع بيرجّعه بالحجم
   السكربتات دي شِل بوزيكس: على ويندوز مفيش شِل، فالاختبار بيتخطاها هناك ويقول كده
   (الحكم النهائي لمثل ده هو تشغيل ويندوز في الريبو). */
if (!WIN) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fakeY-'));
  const fake = path.join(tmp, exe('yt-dlp'));
  const out = path.join(tmp, 'got.mp4');
  fs.writeFileSync(out, '1234567890');
  fs.writeFileSync(fake, '#!/bin/sh\nfor a in "$@"; do last="$a"; done\necho "noise line"\necho ' + out + '\n');
  fs.chmodSync(fake, 0o755);
  const dest = path.join(tmp, 'dest');
  const good = runCollector({ MARSAD_YTDLP: fake }, 'https://example.com/v', dest);
  ok(good.ok === true, 'الجامع فشل مع أداة شغالة: ' + good.msg);
  ok(good.file === out, 'الجامع رجّع مسار غلط: ' + good.file);
  ok(good.bytes === 10, 'حجم الملف اللي رجع غلط: ' + good.bytes);
}

/* ٥) أدوات بتكذب: مسار مش موجود / مفيش ناتج / خروج بخطأ → رسالة عربي، مفيش ملف وهمي */
if (!WIN) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lieY-'));
  const ghost = path.join(tmp, exe('ghost-ytdlp'));
  fs.writeFileSync(ghost, '#!/bin/sh\necho ' + path.join(tmp, 'not-here.mp4') + '\n');
  fs.chmodSync(ghost, 0o755);
  const r1 = runCollector({ MARSAD_YTDLP: ghost }, 'https://example.com/v', path.join(tmp, 'd1'));
  ok(r1.ok === false, 'الجامع قبل ملف مش موجود');
  ok(arabic(r1.msg) && /مش موجود|فاضي/.test(r1.msg), 'رسالة الملف الوهمي مش واضحة: ' + r1.msg);

  const silent = path.join(tmp, exe('silent-ytdlp'));
  fs.writeFileSync(silent, '#!/bin/sh\nexit 0\n');
  fs.chmodSync(silent, 0o755);
  const r2 = runCollector({ MARSAD_YTDLP: silent }, 'https://example.com/v', path.join(tmp, 'd2'));
  ok(r2.ok === false && arabic(r2.msg), 'الجامع سكت على أداة مارجّعتش حاجة: ' + r2.msg);

  const bad = path.join(tmp, exe('bad-ytdlp'));
  fs.writeFileSync(bad, '#!/bin/sh\necho "ERROR: video unavailable" >&2\nexit 1\n');
  fs.chmodSync(bad, 0o755);
  const r3 = runCollector({ MARSAD_YTDLP: bad }, 'https://example.com/v', path.join(tmp, 'd3'));
  ok(r3.ok === false, 'الجامع نجح مع خروج بخطأ');
  ok(arabic(r3.msg) && /video unavailable/.test(r3.msg), 'رسالة الفشل مابتقولش سبب الأداة: ' + r3.msg);

  const r4 = runCollector({ MARSAD_YTDLP: bad }, 'ftp://example.com/v', path.join(tmp, 'd4'));
  ok(r4.ok === false && arabic(r4.msg) && /http/.test(r4.msg), 'الجامع قبل رابط مش http');
}

/* ٦) العامل: شغلانة رابط من غير yt-dlp بتفشل باسم الأداة، مش بتفضل مستنية */
{
  const w = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
  ok(/require\('\.\/collector'\)/.test(w), 'العامل مش بيستخدم الجامع');
  ok(/collector\.missingMessage\(\)/.test(w), 'العامل مابيبلغش برسالة الجامع الناقص');
  ok(/stage: 'fetch'/.test(w), 'فشل التنزيل مش متعلّم بمرحلته');
  ok(/state: 'failed'/.test(w), 'شغلانة الرابط مابتفشلش');
  const gate = w.slice(w.indexOf('function missingTools'), w.indexOf('function toolsMessage'));
  ok(gate.indexOf('yt-dlp') < 0 && gate.indexOf('YTDLP') < 0, 'yt-dlp دخل في فحص الأدوات المطلوبة — كان هيمنع الملفات المحلية');
  ok(/MARSAD_BIN_DIR/.test(w), 'رسالة الأدوات الناقصة مابتقولش مكان الحط الحقيقي');
  /* مسار البوابة لازم يتسجل في artifacts، وإلا المراجعة مابتلاقيش بنود على شغل حقيقي */
  ok(/artifacts: Object\.assign\(\{\}, job\.artifacts, \{ gate: gatePath \}\)/.test(w), 'مسار gate.json مش بيتسجل في الشغلانة — شاشة المراجعة هتفضل فاضية');
}

/* ٦ب) العامل فعلاً: أدوات كاملة ومفيش yt-dlp → شغلانة الرابط بتفشل بالرسالة الصح
   وشغلانة من غير مصدر مابتوقعش العامل (كانت بتضرب على replace لملف مش موجود) */
function runWorker(roleDir, env) {
  return require('child_process').spawnSync(process.execPath, [path.join(PATHS.marsadDir, 'worker.js'), roleDir, 'once'],
    { env: Object.assign({}, process.env, env), encoding: 'utf8', timeout: 60000 });
}
if (!WIN) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wk-'));
  const fake = path.join(tmp, 'ffmpeg');
  fs.writeFileSync(fake, '#!/bin/sh\n');
  fs.chmodSync(fake, 0o755);
  ['ffprobe', 'tesseract', 'whisper-cli'].forEach(function (t) {
    const f = path.join(tmp, t);
    fs.writeFileSync(f, '#!/bin/sh\n');
    fs.chmodSync(f, 0o755);
  });
  const model = path.join(tmp, 'ggml-base.bin');
  fs.writeFileSync(model, 'x');
  const { Store } = require(path.join(PATHS.marsadDir, 'store.js'));

  const role = path.join(tmp, 'role');
  const s1 = new Store(role);
  s1.addJob({ kind: 'url', sourceUrl: 'https://example.com/v' });
  runWorker(role, {
    PATH: '/nonexistent', MARSAD_FFMPEG: fake, MARSAD_FFPROBE: path.join(tmp, 'ffprobe'),
    MARSAD_TESSERACT: path.join(tmp, 'tesseract'), MARSAD_WHISPER_BIN: path.join(tmp, 'whisper-cli'),
    MARSAD_WHISPER_MODEL: model, MARSAD_YTDLP: '', MARSAD_BIN_DIR: '/data/marsad/bin'
  });
  const j1 = new Store(role).queue().jobs[0];
  ok(j1.state === 'failed', 'شغلانة الرابط مافشلتش من غير yt-dlp: ' + j1.state);
  ok(j1.stage === 'fetch', 'فشل التنزيل مش متعلّم بمرحلته: ' + j1.stage);
  ok(/yt-dlp/.test(j1.reason || ''), 'رسالة العامل مابتسمّيش yt-dlp: ' + j1.reason);
  ok(arabic(j1.reason) && j1.reason.indexOf('/data/marsad/bin') >= 0, 'رسالة العامل مابتقولش مكان الحط: ' + j1.reason);

  const role2 = path.join(tmp, 'role2');
  const s2 = new Store(role2);
  s2.addJob({ kind: 'url', sourceUrl: 'https://example.com/v' });   // من غير source خالص
  runWorker(role2, { PATH: '/nonexistent', MARSAD_FFMPEG: '', MARSAD_FFPROBE: '', MARSAD_TESSERACT: '', MARSAD_YTDLP: '' });
  const j2 = new Store(role2).queue().jobs[0];
  ok(j2.state === 'failed', 'العامل مافشلش الشغلانة: ' + j2.state);
  ok(!/replace/.test(j2.reason || ''), 'العامل وقع بخطأ برمجي بدل رسالة أدوات: ' + j2.reason);
  ok(/ناقص أدوات/.test(j2.reason || ''), 'رسالة الأدوات الناقصة مش موجودة: ' + j2.reason);
}

/* ٧) الأداة نسخة مستقلة: صيغة تنزيل بتتنفّذ كملف، مش باكيدج بايثون */
{
  const c = fs.readFileSync(path.join(PATHS.marsadDir, 'collector.js'), 'utf8');
  ok(/--no-playlist/.test(c), 'الجامع ممكن يسحب قايمة تشغيل كاملة');
  ok(/after_move:filepath/.test(c), 'الجامع بيخمّن اسم الملف بدل ما يسأل الأداة');
  ok(/--ffmpeg-location/.test(c), 'الجامع مابيقولش لـyt-dlp فين ffmpeg');
  ok(!/python|pip/i.test(c), 'الجامع بيرجع لباكيدج بايثون');
  ok(/maxBuffer|timeout/.test(c), 'الجامع من غير سقف وقت');
}

if (fail) { console.log('marsad-collector.test.js: ' + fail + ' فشل من ' + (n + fail)); process.exit(1); }
console.log('marsad-collector.test.js: ' + n + ' تحقق' + (WIN ? ' (سكربتات الشِل متخطّاة على ويندوز)' : ''));
