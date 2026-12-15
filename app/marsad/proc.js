/* proc.js — تشغيل أداة خارجية بذاكرة ثابتة.

   السبب: ffmpeg بيطبع سطر لكل إطار في الفيديو (metadata=print). حلقة مدتها ٤٥ دقيقة
   بتطلع عشرات الميجا من النص، وexecFile بيراكمها كلها في الذاكرة لحد maxBuffer وبعدها
   بيرمي «stdout maxBuffer length exceeded» — الشغلانة تفشل بعد ما اشتغلت دقايق،
   والرسالة مالهاش علاقة بالسبب الحقيقي. تكبير الرقم بيأجّل السقوط مش بيشيله.

   الحل: spawn، والنص بيتقرا سطر سطر وهو جاي، والسطر بيروح لدالة تحليله وبعدها بيتنسى.
   الذاكرة اللي بنحتفظ بيها: آخر ٢ كيلو من stderr (عشان رسالة الخطأ)، وآخر جزء من سطر
   لسه ماتكمّلش (بحد أقصى ٦٤ كيلو — سطر أطول من كده مش سطر، بيترمي).

   ملاحظة: بيرجّع { code, stderrTail, lines } — مفيش stdout كامل، لأن ده بالظبط اللي
   كنا بنقع بسببه. اللي محتاج الناتج كله (JSON صغير، صورة) بيستخدم runCollect. */
'use strict';
const { spawn } = require('child_process');

const TAIL = 2000;
const MAX_LINE = 64 * 1024;

function runLines(cmd, args, opts) {
  const o = opts || {};
  const onLine = typeof o.onLine === 'function' ? o.onLine : function () {};
  const stream = o.stream === 'stderr' ? 'stderr' : 'stdout';
  const timeoutMs = Number(o.timeout || 0);
  return new Promise(function (resolve, reject) {
    let child;
    try {
      child = spawn(cmd, args || [], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) { return reject(e); }
    let tail = '';
    let buf = '';
    let lines = 0;
    let dropped = 0;
    let done = false;
    let timer = null;

    function feed(chunk) {
      buf += chunk;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 1);
        lines++;
        if (line.length > MAX_LINE) { dropped++; continue; }
        try { onLine(line); } catch (e) { /* تحليل سطر مايوقعش العملية */ }
      }
      if (buf.length > MAX_LINE) { buf = ''; dropped++; }
    }

    function finish(err) {
      if (done) return;
      done = true;
      if (timer) { clearTimeout(timer); timer = null; }
      if (err) reject(err); else resolve({ code: 0, stderrTail: tail, lines: lines, droppedLines: dropped });
    }

    if (stream === 'stdout') {
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', feed);
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', function (d) { tail = (tail + d).slice(-TAIL); });
    } else {
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', function (d) { tail = (tail + d).slice(-TAIL); feed(d); });
      child.stdout.on('data', function () {});
    }

    child.on('error', function (e) { finish(e); });
    child.on('close', function (code, signal) {
      if (buf && !done) { lines++; try { onLine(buf); } catch (e) {} buf = ''; }
      if (code === 0) return finish(null);
      const err = new Error(cmd + ' failed: ' + String(tail || ('exit ' + code + (signal ? ' (' + signal + ')' : ''))).slice(-400));
      err.code = code;
      err.signal = signal || null;
      err.stderrTail = tail;
      finish(err);
    });

    if (timeoutMs > 0) {
      timer = setTimeout(function () {
        try { child.kill('SIGKILL'); } catch (e) {}
        const err = new Error(cmd + ' timeout after ' + timeoutMs + 'ms');
        err.code = 'ETIMEDOUT';
        finish(err);
      }, timeoutMs);
      if (timer.unref) timer.unref();
    }
  });
}

/* الحالة اللي محتاجة الناتج كله: JSON صغير أو بايتات صورة. السقف هنا مقصود
   ومكتوب: اللي بيستخدمها لازم يعرف إن ناتجه صغير بطبيعته. */
function runCollect(cmd, args, opts) {
  const o = opts || {};
  const cap = Number(o.capBytes || 8 * 1024 * 1024);
  return new Promise(function (resolve, reject) {
    let child;
    try {
      child = spawn(cmd, args || [], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) { return reject(e); }
    const out = [];
    let size = 0;
    let tail = '';
    let done = false;
    function finish(err, val) { if (done) return; done = true; if (err) reject(err); else resolve(val); }
    child.stdout.on('data', function (d) {
      size += d.length;
      if (size > cap) {
        try { child.kill('SIGKILL'); } catch (e) {}
        const err = new Error(cmd + ': الناتج عدّى ' + Math.round(cap / 1048576) + ' ميجا — الأمر ده المفروض مايطبعش بالحجم ده (استخدم runLines)');
        err.code = 'EOVERFLOW';
        return finish(err);
      }
      out.push(d);
    });
    child.stderr.on('data', function (d) { tail = (tail + d).slice(-TAIL); });
    child.on('error', function (e) { finish(e); });
    child.on('close', function (code) {
      if (code === 0) return finish(null, Buffer.concat(out));
      const err = new Error(cmd + ' failed: ' + String(tail || ('exit ' + code)).slice(-400));
      err.code = code;
      finish(err);
    });
  });
}

module.exports = { runLines, runCollect };
