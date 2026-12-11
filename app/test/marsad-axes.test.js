/* marsad-axes.test.js — المحاور الخمسة: أرقام حقيقية من أداة حقيقية، واللي مش مقاس بيتكتب «مش مقاس».
   لو مفيش ffmpeg على الجهاز، الاختبار بيتأكد إن الموديول بيتحمّل وإن العقود موجودة — ومابيفشلش. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
const A = require(path.join(PATHS.marsadDir, 'analyze.js'));

ok(typeof A.analyse === 'function', 'مفيش دالة analyse');
ok(typeof A.probe === 'function' && typeof A.cuts === 'function', 'دوال القياس الناقصة');
ok(typeof A.colourSample === 'function', 'قياس اللون مش موجود');

function has(bin) { try { execFileSync(bin, ['-version'], { stdio: 'ignore' }); return true; } catch (e) { return false; } }
const FF = process.env.MARSAD_FFMPEG || 'ffmpeg';
const FP = process.env.MARSAD_FFPROBE || 'ffprobe';
const haveFF = has(FF) && has(FP);

(async function () {
  if (!haveFF) {
    console.log('marsad-axes.test.js: ' + n + ' تحقق (مفيش ffmpeg — القياس نفسه ماتجربش هنا)');
    return;
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ax-'));
  const withAudio = path.join(dir, 'a.mp4');
  /* ٣ مشاهد: أحمر → أخضر → أزرق، مع نغمة صوت */
  execFileSync(FF, ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=64x64:d=1', '-f', 'lavfi', '-i', 'color=c=green:s=64x64:d=1',
    '-f', 'lavfi', '-i', 'color=c=blue:s=64x64:d=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3',
    '-filter_complex', '[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]', '-map', '[v]', '-map', '3:a', '-shortest', '-pix_fmt', 'yuv420p', withAudio]);
  const silent = path.join(dir, 'b.mp4');
  execFileSync(FF, ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=64x64:d=2', '-pix_fmt', 'yuv420p', silent]);

  const r = await A.analyse(withAudio, { cutThreshold: 0.3 });
  ok(r.schema === 'rakza-axes/1', 'سكيما المحاور مش موجودة');
  ok(r.duration > 2.5 && r.duration < 3.6, 'المدة غلط: ' + r.duration);
  ok(r.axes.transitions && r.axes.transitions.measured === true, 'محور الانتقالات مش مقاس');
  ok(r.axes.transitions.cuts >= 1, 'مفيش أي قطع اتلقى في فيديو فيه ٣ ألوان: ' + r.axes.transitions.cuts);
  ok(r.axes.transitions.cutTimes.some(function (t) { return Math.abs(t - 1) < 0.35 || Math.abs(t - 2) < 0.35; }),
    'القطع اللي اتلقى مش عند حدود الألوان: ' + JSON.stringify(r.axes.transitions.cutTimes));
  ok(r.axes.sound && r.axes.sound.measured === true, 'محور الصوت مش مقاس');
  ok(typeof r.axes.sound.rmsDb === 'number', 'مستوى الصوت مش رقم');
  ok(r.axes.image && typeof r.axes.image.brightnessMedian === 'number', 'الإضاءة مش رقم');
  ok(r.axes.colour && typeof r.axes.colour.saturationMedianPct === 'number', 'التشبّع مش رقم');
  ok(r.axes.colour.saturationMedianPct > 20, 'التشبّع طلع قريب من الصفر على مشاهد ملوّنة: ' + r.axes.colour.saturationMedianPct);
  ok(r.scenes.length >= 2, 'المشاهد قليلة: ' + r.scenes.length);
  const s0 = r.scenes[0];
  ok(s0.axes.image && typeof s0.axes.image.brightness === 'number', 'مشهد من غير إضاءة');
  ok(s0.axes.colour && typeof s0.axes.colour.saturationPct === 'number', 'مشهد من غير تشبّع');
  ok(s0.axes.sound && typeof s0.axes.sound.rmsDb === 'number', 'مشهد من غير صوت');

  /* الكلام من غير تفريغ: «مش مقاس» + السبب، مش صفر مخترع */
  ok(r.axes.speech.measured === false, 'ادّعى إنه قاس الكلام من غير تفريغ');
  ok(r.notMeasured.indexOf('speech.wpm') >= 0, 'الكلام مش مكتوب في اللي مش مقاس');
  ok(typeof r.axes.speech.why === 'string' && r.axes.speech.why.length > 10, 'مفيش سبب مكتوب للكلام');

  /* فيديو من غير صوت: محور الصوت «مش مقاس» بالسبب */
  const r2 = await A.analyse(silent, { cutThreshold: 0.3 });
  ok(r2.axes.sound.measured === false, 'قال الصوت مقاس في فيديو مالوش صوت');
  ok(r2.notMeasured.indexOf('sound') >= 0, 'الصوت مش في قايمة اللي مش مقاس');
  ok(r2.axes.image.measured === true, 'الصورة مش مقاسة في فيديو ساكت');

  console.log('marsad-axes.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
  if (fail) process.exit(1);
})();
