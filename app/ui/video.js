/* video.js — منطق تقطيع الفيديو: حساب الوقت وأوامر ffmpeg.
   الكود هنا نضيف وبيسشتغل في البرنامج وفي الاختبارات، وffmpeg نفسه بيتنادى من العملية الرئيسية. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RakzaVideo = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var VERSION = '1.0.0';

  function arN(n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }

  /* "1:02:03" أو "02:03" أو "75" → ثواني. بيرجع null لو مش مفهوم */
  function parseTime(v) {
    var s = String(v == null ? '' : v).trim().replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); });
    if (!s) return null;
    var parts = s.split(':');
    if (parts.length > 3) return null;
    var nums = [];
    for (var i = 0; i < parts.length; i++) {
      if (!/^\d+(\.\d+)?$/.test(parts[i])) return null;
      nums.push(Number(parts[i]));
    }
    var sec = 0;
    if (nums.length === 1) sec = nums[0];
    else if (nums.length === 2) sec = nums[0] * 60 + nums[1];
    else sec = nums[0] * 3600 + nums[1] * 60 + nums[2];
    return isFinite(sec) ? sec : null;
  }

  /* ثواني → "1:02:03" أو "2:03" */
  function fmtTime(sec) {
    var t = Math.max(0, Math.round(Number(sec) || 0));
    var h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return h ? (h + ':' + pad(m) + ':' + pad(s)) : (m + ':' + pad(s));
  }

  /* فحص المدى: البداية قبل النهاية، والاتنين جوه المدة */
  function checkRange(o) {
    var opts = o || {};
    var start = parseTime(opts.start);
    var end = parseTime(opts.end);
    var dur = Number(opts.duration) || 0;
    if (start === null) return { ok: false, why: 'وقت البداية مش مفهوم' };
    if (end === null) return { ok: false, why: 'وقت النهاية مش مفهوم' };
    if (end <= start) return { ok: false, why: 'النهاية لازم تكون بعد البداية' };
    if (dur > 0 && start >= dur) return { ok: false, why: 'البداية بعد آخر الفيديو' };
    if (dur > 0 && end > dur + 0.5) return { ok: false, why: 'النهاية بعد آخر الفيديو (' + fmtTime(dur) + ')' };
    return { ok: true, start: start, end: end, length: end - start };
  }

  /* أوامر ffmpeg: نسخ بدون إعادة ترميز (سريع ومش بيقلل الجودة) */
  function cutArgs(o) {
    var opts = o || {};
    var r = checkRange(opts);
    if (!r.ok) return { ok: false, why: r.why };
    return {
      ok: true,
      args: [
        '-hide_banner', '-loglevel', 'error',
        '-ss', String(r.start), '-to', String(r.end),
        '-i', String(opts.input || ''),
        '-c', 'copy', '-avoid_negative_ts', 'make_zero',
        '-y', String(opts.output || '')
      ],
      length: r.length
    };
  }

  /* ملخص فحص ffprobe */
  function probeSummary(json) {
    var j = json || {};
    var f = (j.format || {});
    var streams = Array.isArray(j.streams) ? j.streams : [];
    var v = streams.filter(function (s) { return s.codec_type === 'video'; })[0] || null;
    var a = streams.filter(function (s) { return s.codec_type === 'audio'; })[0] || null;
    return {
      ok: true,
      duration: Number(f.duration) || 0,
      durationText: fmtTime(Number(f.duration) || 0),
      size: Number(f.size) || 0,
      video: v ? (v.codec_name || '') : null,
      audio: a ? (a.codec_name || '') : null,
      width: v ? Number(v.width) || 0 : 0,
      height: v ? Number(v.height) || 0 : 0
    };
  }

  /* اسم ملف المقطع: نفس الاسم + وقت البداية */
  function outName(inputPath, start) {
    var p = String(inputPath || '');
    var cut = p.lastIndexOf('.');
    var base = cut > 0 ? p.slice(0, cut) : p;
    var ext = cut > 0 ? p.slice(cut) : '.mp4';
    return base + ' — مقطع ' + fmtTime(parseTime(start) || 0).replace(/:/g, '-') + ext;
  }

  return { VERSION: VERSION, parseTime: parseTime, fmtTime: fmtTime, checkRange: checkRange,
    cutArgs: cutArgs, probeSummary: probeSummary, outName: outName, arN: arN };
});
