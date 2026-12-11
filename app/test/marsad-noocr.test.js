/* marsad-noocr.test.js — محور «النص على الشاشة» لما tesseract مش موجود:
   بيتقال «مش مقاس» بسببه. مش بيفشل، ومش بيطلّع صفر.
   الحالة دي هي اللي هتتشحن في v1.2.32، فلازم تتثبت باختبار مش بكلام. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
function arabic(t) { return typeof t === 'string' && /[\u0600-\u06FF]/.test(t); }

const A = require(path.join(PATHS.marsadDir, 'analyze.js'));

/* ١) tesseractPath: بيقول الحقيقة */
{
  const saved = { PATH: process.env.PATH, MARSAD_TESSERACT: process.env.MARSAD_TESSERACT, TESSERACT: process.env.TESSERACT };
  delete process.env.MARSAD_TESSERACT; delete process.env.TESSERACT;
  process.env.PATH = '/nonexistent-dir-xyz';
  ok(A.tesseractPath() === null, 'قال tesseract موجود وهو مش موجود');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'noocr-'));
  const fake = path.join(tmp, process.platform === 'win32' ? 'tesseract.exe' : 'tesseract');
  fs.writeFileSync(fake, '#!/bin/sh\n');
  fs.chmodSync(fake, 0o755);
  process.env.PATH = tmp;
  ok(A.tesseractPath() === fake, 'مالقاش tesseract في PATH');
  process.env.MARSAD_TESSERACT = fake;
  process.env.PATH = '/nonexistent-dir-xyz';
  ok(A.tesseractPath() === fake, 'مابياخدش المتغيّر MARSAD_TESSERACT');
  process.env.PATH = saved.PATH;
  if (saved.MARSAD_TESSERACT !== undefined) process.env.MARSAD_TESSERACT = saved.MARSAD_TESSERACT; else delete process.env.MARSAD_TESSERACT;
  if (saved.TESSERACT !== undefined) process.env.TESSERACT = saved.TESSERACT; else delete process.env.TESSERACT;
}

/* ٢) من غير tesseract ومن غير OCR: «مش مقاس» بسببه، من غير أي فشل ولا صفر */
(async function () {
  const haveFF = (function () { try { execFileSync(process.env.MARSAD_FFMPEG || 'ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch (e) { return false; } })();
  if (!haveFF) { console.log('marsad-noocr.test.js: ' + n + ' تحقق (مفيش ffmpeg — القياس ماتجربش هنا)'); return; }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'noocr2-'));
  const clip = path.join(dir, 'c.mp4');
  execFileSync(process.env.MARSAD_FFMPEG || 'ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=64x64:d=2', '-pix_fmt', 'yuv420p', clip]);

  /* البيئة من غير tesseract */
  const envNoTess = Object.assign({}, process.env, { PATH: '/nonexistent-dir-xyz' });
  delete envNoTess.MARSAD_TESSERACT; delete envNoTess.TESSERACT;
  const r1 = await A.analyse(clip, { env: envNoTess });
  const t1 = r1.axes.textOnScreen;
  ok(t1 && t1.measured === false, 'محور النص على الشاشة مش متعلّم إنه مش مقاس');
  ok(t1.tesseractFound === false, 'مابيقولش إن tesseract مش موجود');
  ok(arabic(t1.why) && /tesseract/.test(t1.why), 'السبب مش عربي أو مابيسمّيش الأداة: ' + t1.why);
  ok(/مش مقاس/.test(t1.why), 'السبب مابيقولش «مش مقاس»: ' + t1.why);
  ok(t1.chars === undefined && t1.scenesWithText === undefined, 'بيطلّع أرقام نص من غير قياس');
  ok(r1.notMeasured.indexOf('textOnScreen') >= 0, 'المحور مش في قايمة اللي مش مقاس');
  /* باقي المحاور اتقاست عادي — غياب أداة واحدة مابيوقفش التحليل */
  ok(r1.axes.image && r1.axes.image.measured === true, 'غياب tesseract وقّف محور الصورة');
  ok(r1.axes.colour && r1.axes.colour.measured === true, 'غياب tesseract وقّف محور اللون');
  ok(r1.axes.transitions && r1.axes.transitions.measured === true, 'غياب tesseract وقّف محور الانتقالات');

  /* tesseract موجود بس OCR ماتشغّلش: سبب مختلف، برضه مش مقاس */
  const fake = path.join(dir, process.platform === 'win32' ? 'tesseract.exe' : 'tesseract');
  fs.writeFileSync(fake, '#!/bin/sh\n'); fs.chmodSync(fake, 0o755);
  const r2 = await A.analyse(clip, { env: Object.assign({}, process.env, { MARSAD_TESSERACT: fake }) });
  ok(r2.axes.textOnScreen.measured === false, 'ادّعى قياس النص من غير OCR');
  ok(r2.axes.textOnScreen.tesseractFound === true, 'مابيقولش إن الأداة موجودة');
  ok(/OCR ماتشغّلش|ماتشغّلش/.test(r2.axes.textOnScreen.why), 'السبب مابيفرّقش بين «الأداة ناقصة» و«OCR ماتشغّلش»: ' + r2.axes.textOnScreen.why);

  /* فيه OCR: مقاس بأرقامه */
  const r3 = await A.analyse(clip, { ocr: { 0: 'نص على الشاشة' }, tesseract: fake });
  ok(r3.axes.textOnScreen.measured === true, 'OCR موجود ومابيقولش إنه مقاس');
  ok(r3.axes.textOnScreen.scenesWithText === 1 && r3.axes.textOnScreen.chars > 0, 'أرقام النص غلط: ' + JSON.stringify(r3.axes.textOnScreen));
  ok(r3.notMeasured.indexOf('textOnScreen') < 0, 'بيقول مش مقاس وهو مقاس');

  console.log('marsad-noocr.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
  if (fail) process.exit(1);
})();
