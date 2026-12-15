/* marsad-live-wiring.test.js — الحاجات اللي الاختبارات القديمة كانت بتخبيها:
   اختبار كان بيحقن مسار yt-dlp بنفسه، فمابانش إن التطبيق نفسه ما بيوصّلش المسار خالص.
   الاختبارات دي بتدخل من نفس الباب اللي التطبيق بيدخل منه، ومابتحقنش الإجابة.
   بتفشل لو:
   ١) القنوات مالقيتش الأداة المتسطّبة من غير ما حد يحقنلها مسار.
   ٢) رسالة فشل التنزيل بقت آخر سطرين (تحذير بايثون) بدل سطر السبب ERROR:.
   ٣) رفض البحث المجاني (202/صفحة تحقق) رجع «حصل خطأ تقني» بدل السبب.
   ٤) البحث المدفوع بقى من غير مفتاح، أو مفيش خانة في الواجهة تحطه فيها، أو حالته مش ظاهرة.
   ٥) البحث المجاني اتشال أو بقى معتمد على المفتاح. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const channel = require(path.join(PATHS.marsadDir, 'channel.js'));
const collector = require(path.join(PATHS.marsadDir, 'collector.js'));
const discoverMod = require(path.join(PATHS.marsadDir, 'discover.js'));
const why = require(path.join(PATHS.marsadDir, 'why.js'));
const mainSrc = fs.readFileSync(PATHS.mainFile, 'utf8');
const uiSrc = fs.readFileSync(path.join(PATHS.uiDir, 'ui.js'), 'utf8');
const preloadSrc = fs.readFileSync(path.join(PATHS.appDir, 'preload.js'), 'utf8');

let n = 0;
const ar3 = function (x) { return String(x).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); };
function ok(c, m) { if (!c) { console.error('FAIL: ' + m); process.exitCode = 1; } else n++; }

(async function () {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'marsad-wire-'));

  /* أداة متسطّبة في مكان معروف، وأول حاجة على PATH — زي ما بتكون على جهاز المستخدم */
  const fakeDir = path.join(tmp, 'bin');
  fs.mkdirSync(fakeDir, { recursive: true });
  const fakeExe = path.join(fakeDir, process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
  fs.writeFileSync(fakeExe, '#!/bin/sh\necho \'{"id":"v1"}\'\n');
  fs.chmodSync(fakeExe, 0o755);
  const oldPath = process.env.PATH;
  process.env.PATH = fakeDir + path.delimiter + (oldPath || '');
  delete process.env.MARSAD_YTDLP;

  /* ١) نفس باب التطبيق: createChannels({root}) من غير مسار محقون */
  ok(collector.path() === fakeExe, 'الجامع مالقاش الأداة اللي على PATH: ' + collector.path());
  let usedExe = '';
  const ch = channel.createChannels({
    root: tmp,
    run: function (cmd) { usedExe = cmd; return Promise.resolve({ stdout: '{"id":"v1"}\n', stderr: '' }); }
  });
  try { await ch.enumerate('https://www.youtube.com/@someone'); } catch (e) { ok(false, 'السحب فشل رغم إن الأداة موجودة: ' + e.message); }
  ok(usedExe === fakeExe, 'القناة نادت على مسار تاني (أو فاضي) بدل الأداة المتسطّبة: ' + JSON.stringify(usedExe));

  /* ١ب) والعامل بيوصّل المسار بنفسه، مش سايب حد تاني يعمله */
  const workerSrc = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
  ok(/ytdlpPath:\s*ytdlpResolved\(\)/.test(workerSrc), 'العامل مابيوصّلش مسار الأداة للقنوات');
  ok(/function ytdlpResolved\(\)[\s\S]{0,200}collector[\s\S]{0,40}\.path\(\)/.test(workerSrc), 'مسار الأداة في العامل مش جاي من الجامع');
  ok(!/available\(\)\)\s*\?\s*\(o\.ytdlpPath \|\| null\)/.test(fs.readFileSync(path.join(PATHS.marsadDir, 'channel.js'), 'utf8')),
    'لفّة الـnull اللي كانت بتقتل الشغلانة لسه موجودة في channel.js');

  /* ٢) رسالة الفشل: سطر السبب مش آخر سطرين */
  const noisy = path.join(tmp, 'noisy-yt-dlp');
  fs.writeFileSync(noisy, '#!/bin/sh\n' +
    'echo "WARNING: Python 3.10 is deprecated" 1>&2\n' +
    'echo "ERROR: [youtube] abc: Sign in to confirm you\'re not a bot." 1>&2\n' +
    'echo "WARNING: something after" 1>&2\n' +
    'exit 1\n');
  fs.chmodSync(noisy, 0o755);
  process.env.MARSAD_YTDLP = noisy;
  let msg = '';
  try { await collector.collect('https://www.youtube.com/watch?v=abc', { destDir: path.join(tmp, 'dl') }); } catch (e) { msg = e.message; }
  ok(/not a bot/i.test(msg), 'رسالة الفشل مش بتقول السبب: ' + msg);
  ok(!/deprecated/i.test(msg), 'رسالة الفشل بقت تحذير بايثون: ' + msg);
  delete process.env.MARSAD_YTDLP;
  process.env.PATH = oldPath || '';

  /* ٣) رفض البحث المجاني: 202 وصفحة تحقق — السبب بالاسم، مش «خطأ تقني» */
  ok(why.arabicWhy(new Error('البحث المجاني رفض الطلب (202 bot check)')).indexOf('رفض الطلب') >= 0,
    '202 لسه بيرجع رسالة عامة');
  ok(why.arabicWhy(new Error('صفحة تحقق بدل نتايج')).indexOf('رفض الطلب') >= 0, 'صفحة التحقق مش معروفة');
  ok(why.arabicWhy(new Error('Brave رجّع 401 (مفتاح مرفوض)')).indexOf('مفتاح') >= 0, 'رفض المفتاح مش معروف');

  const botGet = function () { return Promise.resolve({ status: 202, body: Buffer.from('<html>are you a robot</html>') }); };
  const d1 = discoverMod.createDiscover({ root: tmp, get: botGet });
  const r1 = await d1.searchWeb('حاجة');
  ok(r1.provider === null && r1.results.length === 0, 'الرفض طلع نتايج من الهوا');
  ok(r1.errors.some(function (e) { return e.indexOf('رفض الطلب') >= 0; }), 'الرفض مش مسجل بسببه: ' + JSON.stringify(r1.errors));

  /* ٤) المدفوع: مفتاح مرفوض بيرجع السبب، والبحث المجاني بيكمّل بعده (مش بيموت) */
  const calls = [];
  const get2 = function (url, o) {
    calls.push(url);
    if (url.indexOf('api.search.brave.com') >= 0) return Promise.resolve({ status: 401, body: Buffer.from('{}') });
    return Promise.resolve({ status: 200, body: Buffer.from('<a class="result__a" href="https://example.com/x">حاجة</a>') });
  };
  const d2 = discoverMod.createDiscover({ root: tmp, get: get2, paidEnabled: true, braveKey: 'k' });
  const r2 = await d2.searchWeb('حاجة');
  ok(r2.provider === 'ddg-html' && r2.results.length === 1, 'المجاني مابيكمّلش بعد رفض المفتاح: ' + JSON.stringify(r2));
  ok(r2.errors.some(function (e) { return e.indexOf('مفتاح') >= 0; }), 'رفض المفتاح مش مسجل: ' + JSON.stringify(r2.errors));
  ok(calls.length === 2, 'السلسلة مش مدفوع-بعدين-مجاني: ' + JSON.stringify(calls));
  const t = await d2.braveTest('k');
  ok(t.ok === false && t.status === 401, 'تجربة المفتاح مابتقولش مرفوض: ' + JSON.stringify(t));

  /* ٥) الواجهة والإعداد: خانة للمفتاح، وحالة ظاهرة، والمفتاح بيتحفظ */
  ok(/marsad:paid/.test(mainSrc), 'مفيش معالج للإعداد المدفوع في main');
  ok(/paid:\s*\(arg\) => ipcRenderer\.invoke\('marsad:paid'/.test(preloadSrc), 'الواجهة مابتوصلش للإعداد المدفوع');
  ok(/data-fkey':\s*'marsad:brave'/.test(uiSrc), 'مفيش خانة للمفتاح في الواجهة');
  ok(uiSrc.indexOf('البحث المدفوع (Brave)') >= 0, 'مفيش كارت للبحث المدفوع');
  ok(/مفيش مفتاح محفوظ/.test(uiSrc) && /مرفوض/.test(uiSrc) && /شغال/.test(uiSrc), 'حالة المفتاح مش ظاهرة بثلاث حالات');
  ok(/مفتاح البحث المدفوع/.test(uiSrc), 'خانة المفتاح مش واضحة للمستخدم');

  /* ٦) الكابشنز: بتنزل مع الفيديو، والعربي بيتقدّم، والتفريغ بموديل آخر حل */
  const collSrc = fs.readFileSync(path.join(PATHS.marsadDir, 'collector.js'), 'utf8');
  ok(/--write-subs/.test(collSrc) && /--write-auto-subs/.test(collSrc), 'الكابشنز مابتتنزّلش مع الفيديو');
  ok(/--sub-langs', 'ar/.test(collSrc), 'ترتيب اللغات مش عربي الأول');
  const subsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'subs-'));
  fs.writeFileSync(path.join(subsDir, 'v.ar.vtt'), 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nمرحبا\n');
  fs.writeFileSync(path.join(subsDir, 'v.en.vtt'), 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nhi\n');
  const picked = collector.findSubs(path.join(subsDir, 'v.mp4'));
  ok(picked && picked.lang === 'ar' && picked.kind === 'captions-ar', 'اختيار ملف الترجمة غلط: ' + JSON.stringify(picked));
  const worker2 = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
  ok(/transcriptVia/.test(worker2), 'مفيش تسجيل لمصدر النص (كابشنز ولا موديل)');

  /* ٧) tesseract: بيانات عربية ناقصة = فشل بالاسم، مش نص فاضي */
  const ingest = require(path.join(PATHS.marsadDir, 'ingest.js'));
  const emptyTess = fs.mkdtempSync(path.join(os.tmpdir(), 'tess-'));
  const oldTess = process.env.TESSDATA_PREFIX;
  process.env.TESSDATA_PREFIX = emptyTess;
  let ocrMsg = '';
  try { await ingest.ocr(path.join(tmp, 'x.png')); } catch (e) { ocrMsg = e.message; }
  ok(/ara\.traineddata/.test(ocrMsg), 'غياب بيانات العربية مش بيتقال بالاسم: ' + ocrMsg);
  if (oldTess === undefined) delete process.env.TESSDATA_PREFIX; else process.env.TESSDATA_PREFIX = oldTess;

  /* ٨) RSS القناة كبديل للقايمة لما yt-dlp يترفض */
  const chSrc = fs.readFileSync(path.join(PATHS.marsadDir, 'channel.js'), 'utf8');
  ok(/feeds\/videos\.xml\?channel_id=/.test(chSrc), 'مفيش مسار RSS للقناة');
  ok(/channel-rss-fallback/.test(chSrc), 'RSS مش مربوط كبديل عند رفض yt-dlp');

  /* ٩) عاصفة إعادة المحاولة: ٣ فشل ورا بعض بيوقف القناة، والباقي بيفضل مستني */
  const chRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'chpause-'));
  const chFile = path.join(chRoot, 'channels.json');
  fs.writeFileSync(chFile, JSON.stringify({ channels: [{
    url: 'https://www.youtube.com/@x', title: 'قناة', capped: 30,
    videos: [
      { id: 'a', state: 'queued', jobId: 'j1' },
      { id: 'b', state: 'queued', jobId: 'j2' },
      { id: 'c', state: 'queued', jobId: 'j3' },
      { id: 'd', state: 'waiting', jobId: null },
      { id: 'e', state: 'waiting', jobId: null }
    ]
  }] }));
  const chMod = channel.createChannels({ root: chRoot });
  const fakeStore = {
    queue: function () {
      return { jobs: [
        { id: 'j1', state: 'failed', reason: 'ERROR: [youtube] a: Sign in to confirm you\'re not a bot' },
        { id: 'j2', state: 'failed', reason: 'ERROR: [youtube] b: Sign in to confirm you\'re not a bot' },
        { id: 'j3', state: 'failed', reason: 'ERROR: [youtube] c: Sign in to confirm you\'re not a bot' }
      ] };
    },
    addJob: function () { return { id: 'x' }; }
  };
  chMod.syncFromJobs(fakeStore);
  const st = chMod.status()[0];
  ok(st.paused === true, 'القناة ماقفتش بعد ٣ فشل ورا بعض');
  ok(/رفض التنزيل|وقفت/.test(st.pauseWhy || ''), 'سبب الوقفة مش مفهوم: ' + st.pauseWhy);
  ok(st.waiting === 2, 'الفيديوهات اللي ماتحاولناش فيها اتعلّمت فشل: ' + JSON.stringify({ waiting: st.waiting, failed: st.failed }));
  ok(st.failed === 3, 'عدد الفشل غلط: ' + st.failed);
  /* العدد في الرسالة هو اللي فشل فعلاً، مش ٣ ثابتة */
  ok(new RegExp(ar3(st.failed) + '|' + st.failed).test(st.pauseWhy) || st.pauseWhy.indexOf(String(st.failed)) >= 0,
    'العدد في رسالة الوقفة مش مطابق للفشل الفعلي: ' + st.pauseWhy + ' / فشل ' + st.failed);
  const resumed = chMod.resume('https://www.youtube.com/@x');
  ok(resumed && chMod.status()[0].paused === false, 'مفيش طريقة لتشغيل القناة تاني');
  /* اللي فشل بسبب الشبكة بيرجع «مستني» بعد التشغيل التاني، مش يفضل فاشل للأبد */
  const after = chMod.status()[0];
  ok(after.failed === 0 && after.waiting === 5, 'فيديوهات الشبكة مارجعتش مستنية بعد التشغيل التاني: ' + JSON.stringify({ failed: after.failed, waiting: after.waiting }));
  ok(/failureKind/.test(fs.readFileSync(path.join(PATHS.marsadDir, 'channel.js'), 'utf8')), 'مفيش تفريق بين «يوتيوب رفضنا» و«الفيديو بايظ»');
  ok(/marsad:resume-channel/.test(mainSrc) && /resumeChannel/.test(preloadSrc), 'زرار التشغيل التاني مش موصّل');
  ok(/شغّل القناة تاني/.test(uiSrc), 'مفيش زرار في الواجهة لتشغيل القناة');

  /* ١٠) سبب OCR بيتقال زي ما هو، مايتحوّلش لـ«خطأ تقني» */
  const wsrc = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
  ok(/بيانات اللغة العربية لـtesseract مش موجودة/.test(wsrc) || /said/.test(wsrc), 'سبب OCR لسه بيتحوّل لرسالة عامة');
  ok(why.arabicWhy(new Error('بيانات اللغة العربية لـtesseract مش موجودة (ara.traineddata) في /x')).indexOf('ara.traineddata') >= 0,
    'why.js بيضيّع رسالة tessdata');

  /* ١١) نفس الميديا مابتدخلش الطابور مرتين */
  ok(/collected-skip-dup/.test(wsrc), 'مفيش منع لتكرار نفس الميديا');

  console.log('marsad-live-wiring.test.js: ' + n + ' تحقق');
})();
