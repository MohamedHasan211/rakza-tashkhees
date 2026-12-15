/* marsad-ffmpeg-stream.test.js — الأداة الخارجية بتطبع سطر لكل إطار، وإحنا بنقراه وهو جاي.

   العيب اللي الاختبار ده بيمنعه (من جهاز محمد، ١٥ ديسمبر): حلقة Succession ٧٢٠p
   فشلت عند تقطيع المشاهد بـ«ffmpeg.exe failed: stdout maxBuffer length exceeded».
   السبب مش الرقم: execFile بيراكم كل المخرجات في الذاكرة. التكبير بيأجّل السقوط.

   الاختبار بيفشل لو: النص رجع يتجمع كله في الذاكرة، أو السطور مابقتش تتقري كاملة،
   أو الخطأ مابقاش يقول آخر السطور، أو فيه مكان بيرجع يستخدم execFile للمخرجات
   اللي بتزيد مع طول الفيديو. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const PATHS = require('./_paths');
const { runLines, runCollect, runCapture } = require(path.join(PATHS.marsadDir, 'proc.js'));

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
const tmp = function () { return fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-proc-')); };

(async function () {
  /* ---------- ١) عشرين ميجا من السطور: بتتقرا كلها، ومفيش maxBuffer ---------- */
  {
    const dir = tmp();
    const gen = path.join(dir, 'gen.js');
    fs.writeFileSync(gen, [
      "let i = 0;",
      "const N = 200000;",
      "function pump(){",
      "  while (i < N) {",
      "    const ok = process.stdout.write('frame:' + i + ' pts_time:' + (i / 25).toFixed(3) + ' lavfi.scene_score=0.123456\\n');",
      "    i++;",
      "    if (!ok) { process.stdout.once('drain', pump); return; }",
      "  }",
      "}",
      "pump();"
    ].join('\n'));
    let lines = 0, times = 0, bytes = 0;
    const r = await runLines(process.execPath, [gen], {
      onLine: function (line) {
        lines++;
        bytes += line.length;
        if (/pts_time:/.test(line)) times++;
      }
    });
    ok(r.code === 0, 'الأمر خلص بنجاح');
    ok(lines === 200000, 'كل السطور اتقريت (٢٠٠٬٠٠٠) — لقيت ' + lines);
    ok(times === 200000, 'والتحليل شاف كل واحد منهم');
    ok(bytes > 8 * 1024 * 1024, 'حجم النص اللي عدّى فعلاً أكبر من ٨ ميجا في عملية واحدة (' + Math.round(bytes / 1048576) + ' ميجا)');
  }

  /* ---------- ٢) أمر بيفشل: رسالة فيها آخر السطور ---------- */
  {
    const dir = tmp();
    const bad = path.join(dir, 'bad.js');
    fs.writeFileSync(bad, "process.stderr.write('أول سطر\\n');process.stderr.write('السبب الحقيقي: الملف مقطوع\\n');process.exit(3);");
    let err = null;
    try { await runLines(process.execPath, [bad], {}); } catch (e) { err = e; }
    ok(!!err, 'الأمر الفاشل بيرمي');
    ok(err && err.code === 3, 'كود الخروج محفوظ (' + (err && err.code) + ')');
    ok(err && /السبب الحقيقي/.test(String(err.message)), 'رسالة الخطأ فيها آخر السطور: ' + String(err && err.message).slice(0, 90));
  }

  /* ---------- ٣) أمر بيعلّق: بيقتل نفسه وبيرجع خطأ ---------- */
  {
    const dir = tmp();
    const hang = path.join(dir, 'hang.js');
    fs.writeFileSync(hang, "setInterval(function(){}, 1000);");
    const t0 = Date.now();
    let err = null;
    try { await runLines(process.execPath, [hang], { timeout: 800 }); } catch (e) { err = e; }
    ok(!!err && err.code === 'ETIMEDOUT', 'الأمر المعلّق بيتقتل بعد المهلة (' + (Date.now() - t0) + 'ms)');
  }

  /* ---------- ٤) اللي محتاج الناتج كله: سقف مكتوب، والعديان بيقول السبب ---------- */
  {
    const dir = tmp();
    const big = path.join(dir, 'big.js');
    fs.writeFileSync(big, "process.stdout.write('x'.repeat(300000));");
    const b = await runCollect(process.execPath, [big], { capBytes: 1 << 20 });
    ok(b.length === 300000, 'الناتج الصغير رجع كامل (' + b.length + ' بايت)');
    let err = null;
    try { await runCollect(process.execPath, [big], { capBytes: 1000 }); } catch (e) { err = e; }
    ok(!!err && err.code === 'EOVERFLOW', 'العديان بيرجع خطأ واضح مش انفجار (' + (err && err.code) + ')');
  }

  /* ---------- ٤ب) runCapture: مفيش maxBuffer بتاع node في أي مكان ----------
     العيب اللي محمد شافه في السجل (٢٣:١٦) كان رسالة node نفسها:
     «stdout maxBuffer length exceeded» — يعني الأمر عدّى على execFile. دلوقتي
     المسار ده مقفول: الأداة بتتشغّل بـspawn، والسقف بتاعنا ورسالته بتقول الأمر. */
  {
    const dir = tmp();
    const big = path.join(dir, 'big.js');
    fs.writeFileSync(big, "process.stdout.write('x'.repeat(400000));");
    const okSmall = await runCapture(process.execPath, [big], { capBytes: 1 << 20 });
    ok(okSmall.stdout.length === 400000, 'runCapture بيرجّع الناتج الصغير كامل (' + okSmall.stdout.length + ')');
    let err = null;
    try { await runCapture(process.execPath, [big], { capBytes: 1000 }); } catch (e) { err = e; }
    ok(!!err && err.code === 'EOVERFLOW', 'العديان بيرجع كود واضح (' + (err && err.code) + ')');
    ok(err && /big\.js/.test(String(err.message)), 'الرسالة بتقول الأمر: ' + String(err && err.message).slice(0, 80));
    ok(err && !/maxBuffer/.test(String(err.message)), 'الرسالة لسه بتقول maxBuffer — يعني لسه على execFile');
  }

  /* ---------- ٥) مفيش مكان بيرجع لـexecFile للمخرجات اللي بتكبر ---------- */
  {
    const ing = fs.readFileSync(path.join(PATHS.marsadDir, 'ingest.js'), 'utf8');
    const ana = fs.readFileSync(path.join(PATHS.marsadDir, 'analyze.js'), 'utf8');
    ok(!/run\(FFMPEG, \[[^\]]*metadata=print/.test(ing), 'ingest.js لسه بيجمع مخرجات metadata في الذاكرة');
    ok((ing.match(/runLines\(FFMPEG/g) || []).length >= 2, 'scenes وmotion مش على runLines');
    ok(!/run\(FFMPEG, \[[^\]]*metadata=mode=print/.test(ana), 'analyze.js لسه بيجمع مخرجات metadata في الذاكرة');
    ok((ana.match(/runLines\(FFMPEG/g) || []).length >= 4, 'cuts/luma/sharpness/motion مش كلهم على runLines');
    /* الرقم نفسه: ممنوع حد يرفع السقف بدل ما يصلّح */
    ok(!/maxBuffer:\s*1\s*<<\s*2[7-9]/.test(ing + ana), 'حد رفع maxBuffer بدل ما يصلّح');
    /* الحارس بيبص على الاستخدام نفسه مش على الكلام في التعليقات */
    ok(!/maxBuffer\s*:/.test(ing), 'ingest.js لسه بيستخدم maxBuffer — المسار لازم يكون runCapture/runLines');
    ok(!/maxBuffer\s*:/.test(ana), 'analyze.js لسه بيستخدم maxBuffer — المسار لازم يكون runCapture/runLines');
    ok(!/execFile\s*\(/.test(ing) && !/execFile\s*\(/.test(ana), 'لسه فيه execFile بيتنادى في مسار الأدوات');
  }

  /* ---------- ٦) ffmpeg حقيقي لو موجود: التقطيع لسه بيلاقي القطع ---------- */
  {
    const { execFileSync } = require('child_process');
    let ffmpegOk = false;
    try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); ffmpegOk = true; } catch (e) { ffmpegOk = false; }
    if (!ffmpegOk) {
      console.log('      (ffmpeg مش موجود هنا — اختبار الفيديو الحقيقي بيتخطى، والرانر بيشغّله)');
    } else {
      const dir = tmp();
      const clip = path.join(dir, 'cuts.mp4');
      /* ٢٤ ثانية، لون بيتغير كل ٣ ثواني = ٨ قطع واضحة */
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi',
        '-i', 'color=c=red:s=320x240:r=25:d=3,format=yuv420p', '-f', 'lavfi',
        '-i', 'color=c=blue:s=320x240:r=25:d=3,format=yuv420p', '-f', 'lavfi',
        '-i', 'color=c=green:s=320x240:r=25:d=3,format=yuv420p', '-f', 'lavfi',
        '-i', 'color=c=white:s=320x240:r=25:d=3,format=yuv420p',
        '-filter_complex', '[0][1][2][3]concat=n=4:v=1:a=0[v]', '-map', '[v]', clip], { stdio: 'ignore' });
      process.env.MARSAD_FFMPEG = 'ffmpeg';
      const ing = require(path.join(PATHS.marsadDir, 'ingest.js'));
      const sc = await ing.scenes(clip, 12);
      ok(sc.length >= 3, 'التقطيع لقى مشاهد (' + sc.length + ') في فيديو فيه ٤ ألوان');
      ok(sc[0].start === 0, 'أول مشهد بيبدأ من الصفر');
      ok(sc.every(function (s) { return s.end > s.start && s.start >= 0 && s.end <= 12.5; }), 'كل مشهد له بداية ونهاية معقولة');
      const mo = await ing.motion(clip);
      ok(mo.length > 0, 'الحركة اتحسبت (' + mo.length + ' نقطة) والمسار الجديد شغال');
    }
  }

  console.log('marsad-ffmpeg-stream.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
  if (fail) process.exit(1);
})().catch(function (e) {
  console.log('FAIL: انفجار — ' + String(e && e.stack || e).slice(0, 400));
  process.exit(1);
});
