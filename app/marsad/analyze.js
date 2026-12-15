/* مرصد — قياس الفيديو على خمس محاور، لكل مشهد، بأرقام.
   القاعدة: كل رقم بيقول من فين جه (المشهد والتوقيت والأداة)، والمحور اللي مش مقاس بيتكتب
   «مش مقاس» مع السبب — مايتشالش ومايتخمّنش. مفيش حكم فني هنا: قياس بس. */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { runLines } = require('./proc');

const FFMPEG = process.env.MARSAD_FFMPEG || 'ffmpeg';
const FFPROBE = process.env.MARSAD_FFPROBE || 'ffprobe';

function run(cmd, args, opts) {
  return new Promise(function (resolve, reject) {
    execFile(cmd, args, Object.assign({ maxBuffer: 1 << 26 }, opts || {}), function (err, stdout, stderr) {
      if (err) return reject(new Error(cmd + ' فشل: ' + String(stderr || err.message).slice(-300)));
      resolve({ stdout: String(stdout), stderr: String(stderr) });
    });
  });
}
function runBuf(cmd, args) {
  return new Promise(function (resolve, reject) {
    execFile(cmd, args, { maxBuffer: 1 << 26, encoding: 'buffer' }, function (err, stdout, stderr) {
      if (err) return reject(new Error(cmd + ' فشل: ' + String(stderr || err.message).slice(-300)));
      resolve(stdout);
    });
  });
}
function num(x) { const v = parseFloat(x); return isFinite(v) ? v : null; }
function round(x, d) { return x === null || x === undefined ? null : Math.round(x * Math.pow(10, d || 2)) / Math.pow(10, d || 2); }
function median(a) {
  const v = a.filter(function (x) { return typeof x === 'number' && isFinite(x); }).slice().sort(function (x, y) { return x - y; });
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/* tesseract موجود على الجهاز ولا لأ — بنقول الحقيقة بدل ما نفترض */
function tesseractPath(env) {
  env = env || process.env;
  const exe = process.platform === 'win32' ? 'tesseract.exe' : 'tesseract';
  const direct = env.MARSAD_TESSERACT || env.TESSERACT;
  if (direct) { try { if (fs.statSync(direct).isFile()) return direct; } catch (e) {} }
  const dirs = String(env.PATH || '').split(path.delimiter).filter(Boolean);
  for (let i = 0; i < dirs.length; i++) {
    const p = path.join(dirs[i], exe);
    try { if (fs.statSync(p).isFile()) return p; } catch (e) {}
  }
  return null;
}

async function probe(file) {
  const r = await run(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height,r_frame_rate', '-of', 'json', file]);
  const j = JSON.parse(r.stdout);
  const v = (j.streams || []).find(function (s) { return s.codec_type === 'video'; }) || {};
  const a = (j.streams || []).find(function (s) { return s.codec_type === 'audio'; });
  return { duration: num(j.format && j.format.duration) || 0, width: v.width || null, height: v.height || null, hasAudio: !!a };
}

/* ---------- ٤) الانتقالات: مواضع القطع وأطوال اللقطات ---------- */
async function cuts(file, threshold) {
  /* mode=print بيكتب على stderr، وسطر لكل إطار: بيتقرا وهو جاي مش بيتجمع. */
  const times = [];
  await runLines(FFMPEG, ['-hide_banner', '-nostats', '-i', file, '-vf',
    "select='gt(scene," + (threshold || 0.3) + ")',metadata=mode=print", '-an', '-f', 'null', '-'], {
    stream: 'stderr',
    onLine: function (line) {
      const m = line.match(/pts_time:([0-9.]+)/);
      if (m) times.push(round(num(m[1]), 3));
    }
  });
  const uniq = times.filter(function (t, i) { return i === 0 || t !== times[i - 1]; });
  return uniq;
}

/* ---------- ١) الصوت: مستوى، قمم، ضجيج، صمت ---------- */
function parseAstats(text) {
  const get = function (re) { const m = String(text).match(re); return m ? num(m[1]) : null; };
  return {
    peakDb: get(/Peak level dB:\s*(-?[0-9.]+)/),
    rmsDb: get(/RMS level dB:\s*(-?[0-9.]+)/),
    noiseFloorDb: get(/Noise floor dB:\s*(-?[0-9.]+)/)
  };
}
async function loudness(file, start, dur) {
  let args = ['-hide_banner', '-nostats'];
  if (start !== undefined) args = args.concat(['-ss', String(start)]);
  if (dur !== undefined) args = args.concat(['-t', String(dur)]);
  args = args.concat(['-i', file, '-map', '0:a:0', '-af', 'astats=metadata=0:reset=0', '-f', 'null', '-']);
  const r = await run(FFMPEG, args);
  return parseAstats(r.stderr);
}
async function silences(file, noiseDb, minDur) {
  const r = await run(FFMPEG, ['-hide_banner', '-nostats', '-i', file, '-map', '0:a:0', '-af',
    'silencedetect=noise=' + (noiseDb || -35) + 'dB:d=' + (minDur || 0.4), '-f', 'null', '-']);
  const starts = [], ends = [];
  String(r.stderr).split('\n').forEach(function (l) {
    const s = l.match(/silence_start:\s*(-?[0-9.]+)/); if (s) starts.push(num(s[1]));
    const e = l.match(/silence_end:\s*([0-9.]+)/); if (e) ends.push(num(e[1]));
  });
  const spans = starts.map(function (s, i) { return { start: s, end: ends[i] === undefined ? null : ends[i] }; });
  return spans;
}

/* ---------- ٢) الصورة + ٥) اللون: إضاءة، تباين، حِدّة، لون متوسط ---------- */
async function lumaStats(file, start, dur) {
  const vals = { YAVG: [], YMIN: [], YMAX: [] };
  await runLines(FFMPEG, ['-hide_banner', '-nostats', '-ss', String(start), '-t', String(dur), '-i', file,
    '-vf', 'signalstats,metadata=mode=print', '-an', '-f', 'null', '-'], {
    stream: 'stderr',
    onLine: function (l) {
      const m = l.match(/signalstats\.(YAVG|YMIN|YMAX)=([0-9.]+)/);
      if (m) vals[m[1]].push(num(m[2]));
    }
  });
  return {
    brightness: round(median(vals.YAVG), 1),
    contrast: vals.YMAX.length && vals.YMIN.length ? round(median(vals.YMAX) - median(vals.YMIN), 1) : null,
    frames: vals.YAVG.length
  };
}
async function sharpness(file, start, dur) {
  /* حِدّة = متوسط طاقة الحدود بعد edgedetect (0-255). رقم نسبي للمقارنة بين مشاهد نفس الفيديو */
  const y = [];
  await runLines(FFMPEG, ['-hide_banner', '-nostats', '-ss', String(start), '-t', String(dur), '-i', file,
    '-vf', 'edgedetect,signalstats,metadata=mode=print', '-an', '-f', 'null', '-'], {
    stream: 'stderr',
    onLine: function (l) {
      const m = l.match(/signalstats\.YAVG=([0-9.]+)/);
      if (m) y.push(num(m[1]));
    }
  });
  return { edgeEnergy: round(median(y), 2), frames: y.length };
}
/* لون المشهد من إطار مصغّر ٣٢×٣٢: متوسط اللون + تشبّع حقيقي لكل بكسل + أكبر ٣ ألوان.
   متوسط ١×١ لوحده بيطلع رمادي على أي صورة ملوّنة (المتوسط بيلغي التشبّع)، فده مش رقم صادق. */
/* الحركة = متوسط درجة الاختلاف بين كل إطار واللي قبله (scene_score من ffmpeg).
   رقم نسبي جوه نفس الفيديو: بيقارن المشاهد ببعضها، مش بمعيار خارجي. */
async function motionScore(file, start, dur) {
  const sc = [];
  await runLines(FFMPEG, ['-hide_banner', '-nostats', '-ss', String(start), '-t', String(dur), '-i', file,
    '-vf', "select='gte(scene,0)',metadata=mode=print", '-an', '-f', 'null', '-'], {
    stream: 'stderr',
    onLine: function (l) {
      const m = l.match(/scene_score=([0-9.]+)/);
      if (m) sc.push(num(m[1]));
    }
  });
  return { avg: round(sc.length ? sc.reduce(function (a, b) { return a + b; }, 0) / sc.length : null, 4), max: round(sc.length ? Math.max.apply(null, sc) : null, 4), frames: sc.length };
}

async function colourSample(file, at) {
  const b = await runBuf(FFMPEG, ['-hide_banner', '-nostats', '-ss', String(at), '-i', file, '-frames:v', '1',
    '-vf', 'scale=32:32', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-']);
  if (!b || b.length < 32 * 32 * 3) return null;
  let sr = 0, sg = 0, sb = 0, satSum = 0, n = 0;
  const buckets = {};
  for (let i = 0; i + 2 < b.length; i += 3) {
    const R = b[i], G = b[i + 1], B = b[i + 2];
    sr += R; sg += G; sb += B;
    const mx = Math.max(R, G, B), mn = Math.min(R, G, B);
    satSum += mx ? (mx - mn) / mx : 0;
    const key = [Math.round(R / 32) * 32, Math.round(G / 32) * 32, Math.round(B / 32) * 32].join(',');
    buckets[key] = (buckets[key] || 0) + 1;
    n++;
  }
  const top = Object.keys(buckets).sort(function (a, b2) { return buckets[b2] - buckets[a]; }).slice(0, 3)
    .map(function (k) { return { rgb: k.split(',').map(Number), share: round(buckets[k] / n, 2) }; });
  return {
    r: Math.round(sr / n), g: Math.round(sg / n), b: Math.round(sb / n),
    saturationPct: round(satSum / n * 100, 1),
    top: top
  };
}

/* قرار محور «النص على الشاشة» في مكان واحد: مقاس ولا «مش مقاس» بسببه.
   القاعدة: صفر مشهد فيه نص = رقم حقيقي بس لو كل مشهد اتقرا فعلاً وطلع فاضي.
   لو مافيش tesseract، أو OCR فشل في كل المشاهد، فده «مش مقاس» مش صفر. */
/* tesseract: opts.tesseract ممكن ييجي اسم الأمر ('tesseract') مش مسار موجود —
   بنتأكد إنه ملف فعلاً قبل ما نقول إن الأداة موجودة. */
function resolveTesseract(opts) {
  opts = opts || {};
  const given = opts.tesseract || '';
  if (given) { try { if (fs.statSync(given).isFile()) return given; } catch (e) {} }
  return tesseractPath(opts.env);
}

function textOnScreenVerdict(ocrScenes, info) {
  info = info || {};
  const scenes = ocrScenes || [];
  const tried = info.tried || scenes.length;
  const errors = info.errors || 0;
  const allFailed = scenes.length > 0 && errors >= tried;
  const tess = info.tesseract;
  if (!tess || !scenes.length || allFailed) {
    const why = !tess
      ? 'tesseract مش موجود في النسخة دي، فالنص اللي على الشاشة مش مقاس. باقي المحاور اتقاست عادي.'
      : (allFailed
        ? 'OCR فشل في كل المشاهد (' + errors + ' من ' + tried + ')، فالنص اللي على الشاشة مش مقاس.'
        : 'tesseract موجود، بس OCR ماتشغّلش للفيديو ده، فالنص اللي على الشاشة مش مقاس.');
    return { measured: false, axis: { measured: false, why: why, tesseractFound: !!tess } };
  }
  const withText = scenes.filter(function (x) { return x.text; });
  return {
    measured: true,
    axis: {
      measured: true,
      scenes: scenes.length,
      scenesWithText: withText.length,
      chars: withText.reduce(function (a, x) { return a + x.text.length; }, 0),
      failedScenes: errors,
      by: 'tesseract على إطارات المشاهد'
    }
  };
}


async function analyse(file, opts) {
  opts = opts || {};
  const info = await probe(file);
  const out = {
    schema: 'rakza-axes/1',
    source: path.basename(file),
    duration: round(info.duration, 3),
    width: info.width, height: info.height,
    measuredAt: new Date().toISOString(),
    axes: {},
    scenes: [],
    notMeasured: []
  };

  /* المشاهد: من التايم لاين لو موجود، وإلا من قطع الصورة */
  let scenes = opts.scenes;
  if (!scenes || !scenes.length) {
    const c = await cuts(file, opts.cutThreshold);
    const bounds = [0].concat(c).concat([round(info.duration, 3)]);
    scenes = [];
    for (let i = 0; i < bounds.length - 1; i++) {
      if (bounds[i + 1] - bounds[i] < 0.2) continue;
      scenes.push({ id: scenes.length, start: bounds[i], end: bounds[i + 1] });
    }
  }
  const totalScenes = scenes.length;
  if (opts.maxScenes && scenes.length > opts.maxScenes) scenes = scenes.slice(0, opts.maxScenes);
  out.scenesTotal = totalScenes;
  out.scenesAnalysed = scenes.length;
  out.scenes = scenes.map(function (s) { return { id: s.id, start: round(s.start, 3), end: round(s.end, 3), dur: round(s.end - s.start, 3), axes: {} }; });

  /* ٤) الانتقالات */
  const cutTimes = await cuts(file, opts.cutThreshold);
  const shotLens = [];
  for (let i = 1; i < cutTimes.length; i++) shotLens.push(round(cutTimes[i] - cutTimes[i - 1], 3));
  out.axes.transitions = {
    measured: true, cuts: cutTimes.length, cutTimes: cutTimes,
    shots: cutTimes.length + 1,
    medianShotSec: median(shotLens),
    longestShotSec: shotLens.length ? Math.max.apply(null, shotLens) : round(info.duration, 3),
    by: 'ffmpeg scene>' + (opts.cutThreshold || 0.3)
  };

  /* ١) الصوت */
  if (info.hasAudio) {
    const g = await loudness(file);
    const sil = await silences(file, opts.noiseDb, opts.silenceMin);
    const silenceSec = sil.reduce(function (a, s) { return a + ((s.end === null ? info.duration : s.end) - s.start); }, 0);
    out.axes.sound = {
      measured: true,
      rmsDb: g.rmsDb, peakDb: g.peakDb, noiseFloorDb: g.noiseFloorDb,
      silenceSec: round(silenceSec, 2),
      silenceRatio: info.duration ? round(silenceSec / info.duration, 3) : null,
      silenceSpans: sil.map(function (s) { return { start: round(s.start, 2), end: s.end === null ? null : round(s.end, 2) }; }),
      by: 'ffmpeg astats + silencedetect'
    };
  } else {
    out.axes.sound = { measured: false, why: 'الفيديو مالوش صوت خالص' };
    out.notMeasured.push('sound');
  }

  /* لكل مشهد: صوت + إضاءة/تباين + حِدّة + لون */
  for (let i = 0; i < out.scenes.length; i++) {
    const s = out.scenes[i];
    const dur = s.dur;
    const mid = round(s.start + dur / 2, 3);
    if (info.hasAudio) {
      try { s.axes.sound = await loudness(file, s.start, dur); } catch (e) { s.axes.sound = { measured: false, why: String(e.message).slice(0, 120) }; }
    }
    try {
      const l = await lumaStats(file, s.start, dur);
      s.axes.image = { measured: true, brightness: l.brightness, contrast: l.contrast, frames: l.frames };
    } catch (e) { s.axes.image = { measured: false, why: String(e.message).slice(0, 120) }; }
    try {
      const sh = await sharpness(file, s.start, dur);
      s.axes.image.sharpnessEdge = sh.edgeEnergy;
    } catch (e) { s.axes.image.sharpnessEdge = null; }
    try {
      const mo = await motionScore(file, s.start, dur);
      s.axes.motion = { measured: mo.frames > 0, avg: mo.avg, max: mo.max, frames: mo.frames, by: 'ffmpeg scene_score' };
    } catch (e) { s.axes.motion = { measured: false, why: String(e.message).slice(0, 120) }; }
    try {
      /* ٣ عيّنات في المشهد (أوله، نصه، آخره) والمتوسط هو رقم المشهد */
      const ats = [s.start + Math.min(0.3, dur * 0.1), mid, Math.max(s.start, s.end - Math.min(0.3, dur * 0.1))];
      const samples = [];
      for (let k = 0; k < ats.length; k++) {
        try { const c = await colourSample(file, round(ats[k], 3)); if (c) samples.push(c); } catch (e) {}
      }
      if (samples.length) {
        const avg = function (f) { return round(samples.reduce(function (a, c) { return a + c[f]; }, 0) / samples.length, 1); };
        const rgb = { r: Math.round(avg('r')), g: Math.round(avg('g')), b: Math.round(avg('b')) };
        s.axes.colour = {
          measured: true, samples: samples.length, rgb: rgb,
          saturationPct: avg('saturationPct'),
          temperatureRB: rgb.r - rgb.b,
          luma: round(0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b, 1),
          palette: samples[0].top
        };
      } else { s.axes.colour = { measured: false, why: 'مفيش إطار اتقرا' }; }
    } catch (e) { s.axes.colour = { measured: false, why: String(e.message).slice(0, 120) }; }
  }

  /* ٢) الصورة (ملخص الفيديو) */
  const bri = out.scenes.map(function (s) { return s.axes.image && s.axes.image.brightness; });
  const con = out.scenes.map(function (s) { return s.axes.image && s.axes.image.contrast; });
  const sha = out.scenes.map(function (s) { return s.axes.image && s.axes.image.sharpnessEdge; });
  const mot = out.scenes.map(function (s) { return s.axes.motion && s.axes.motion.avg; });
  out.axes.image = {
    measured: true,
    brightnessMedian: median(bri), contrastMedian: median(con), sharpnessMedian: median(sha),
    motionMedian: median(mot),
    by: 'ffmpeg signalstats + edgedetect + scene_score (لكل مشهد)'
  };

  /* ٥) اللون (ملخص) */
  const sats = out.scenes.map(function (s) { return s.axes.colour && s.axes.colour.saturationPct; });
  const temps = out.scenes.map(function (s) { return s.axes.colour && s.axes.colour.temperatureRB; });
  const palette = out.scenes.map(function (s) { return s.axes.colour && s.axes.colour.rgb; }).filter(Boolean);
  const medSat = median(sats), medTemp = median(temps);
  out.axes.colour = {
    measured: true,
    saturationMedianPct: medSat,
    temperatureMedianRB: medTemp,
    temperatureLabel: medTemp === null ? null : (medTemp > 6 ? 'دافي' : medTemp < -6 ? 'بارد' : 'متوازن'),
    consistencyPct: sats.length ? round(100 - (Math.max.apply(null, sats) - Math.min.apply(null, sats)) / Math.max(1, medSat) * 100, 1) : null,
    palette: palette,
    by: 'متوسط اللون لكل مشهد (scale=1:1 rgb24)'
  };

  /* ٦) النص على الشاشة (OCR): مقاس لو فيه نص مقروء، وإلا «مش مقاس» بالسبب.
     لو tesseract مش موجود في النسخة، ده السبب — بنقوله بدل ما نطلّع صفر. */
  const ocrMap = opts.ocr || null;
  const tess = resolveTesseract(opts);
  const ocrScenes = ocrMap ? Object.keys(ocrMap).map(function (k) {
    return { id: Number(k), text: String(ocrMap[k] || '').trim() };
  }) : [];
  const ocrVerdict = textOnScreenVerdict(ocrScenes, { tesseract: tess, errors: opts.ocrErrors || 0, tried: opts.ocrTried || ocrScenes.length });
  if (ocrVerdict.measured) {
    out.axes.textOnScreen = ocrVerdict.axis;
    out.scenes.forEach(function (sc) {
      const hit = ocrScenes.filter(function (x) { return String(x.id) === String(sc.id); })[0];
      sc.axes.textOnScreen = hit ? { measured: true, text: hit.text, chars: hit.text.length } : { measured: false, why: 'مفيش قراءة نص للمشهد ده' };
    });
  } else {
    out.axes.textOnScreen = ocrVerdict.axis;
    out.notMeasured.push('textOnScreen');
  }

  /* ٣) الكلام: الحضور مقاس من الصوت؛ الكلمات في الدقيقة محتاجة تفريغ */
  if (opts.segments && opts.segments.length) {
    const words = opts.segments.map(function (g) { return String(g.text || '').trim().split(/\s+/).filter(Boolean).length; });
    const totalWords = words.reduce(function (a, b) { return a + b; }, 0);
    const speechSec = opts.segments.reduce(function (a, g) { return a + Math.max(0, (g.end || 0) - (g.start || 0)); }, 0);
    out.axes.speech = {
      measured: true,
      words: totalWords,
      wpm: info.duration ? round(totalWords / (info.duration / 60), 1) : null,
      speechSec: round(speechSec, 2),
      speechRatio: info.duration ? round(speechSec / info.duration, 3) : null,
      segments: opts.segments.length,
      by: 'تفريغ whisper الموجود في التايم لاين'
    };
  } else {
    out.axes.speech = {
      measured: false,
      why: 'مفيش تفريغ للفيديو ده في التايم لاين، فالكلمات في الدقيقة مش مقاسة. اللي مقاس: الصمت وحضور الصوت في محور الصوت.',
      partial: { speechRatioFromAudio: out.axes.sound.measured ? round(1 - out.axes.sound.silenceRatio, 3) : null }
    };
    out.notMeasured.push('speech.wpm');
  }
  return out;
}

module.exports = { analyse: analyse, textOnScreenVerdict: textOnScreenVerdict, resolveTesseract: resolveTesseract, tesseractPath: tesseractPath, probe: probe, cuts: cuts, loudness: loudness, silences: silences, lumaStats: lumaStats, sharpness: sharpness, motionScore: motionScore, colourSample: colourSample, median: median };
