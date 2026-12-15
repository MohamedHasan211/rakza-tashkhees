/* مرصد — سحب ملف محلي كامل: صوت → تفريغ → مشاهد → إطارات → OCR → حركة → جدول زمني.
   كل مرحلة بتتنادى لوحدها وبتتسجل في الطابور، فلو العملية وقعت يكمل من اللي خلص. */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { runLines } = require('./proc');

const FFMPEG = process.env.MARSAD_FFMPEG || 'ffmpeg';
const FFPROBE = process.env.MARSAD_FFPROBE || 'ffprobe';
const WHISPER_BIN = process.env.MARSAD_WHISPER_BIN || '';
const WHISPER_MODEL = process.env.MARSAD_WHISPER_MODEL || '';
const TESSERACT = process.env.MARSAD_TESSERACT || 'tesseract';
const SCENE_THRESHOLD = process.env.MARSAD_SCENE_THRESHOLD || '0.4';
const OCR_MAX_FRAMES = parseInt(process.env.MARSAD_OCR_MAX || '40', 10);

const children = new Set();
function killAll() {
  children.forEach(function (c) { try { c.kill('SIGKILL'); } catch (e) {} });
  children.clear();
}

function run(cmd, args, opts) {
  return new Promise(function (resolve, reject) {
    const child = execFile(cmd, args, Object.assign({ maxBuffer: 1 << 26 }, opts || {}), function (err, stdout, stderr) {
      children.delete(child);
      if (err) { err.message = cmd + ' failed: ' + (stderr || err.message).toString().slice(-400); return reject(err); }
      resolve({ stdout: stdout.toString(), stderr: stderr.toString() });
    });
    children.add(child);
  });
}

async function probe(file) {
  const r = await run(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height', '-of', 'json', file]);
  const j = JSON.parse(r.stdout);
  const streams = j.streams || [];
  const v = streams.find(function (s) { return s.codec_type === 'video'; });
  const a = streams.find(function (s) { return s.codec_type === 'audio'; });
  return {
    duration: parseFloat((j.format && j.format.duration) || 0),
    width: v ? v.width : 0,
    height: v ? v.height : 0,
    hasVideo: !!v,
    hasAudio: !!a
  };
}

async function extractAudio(file, outWav) {
  await run(FFMPEG, ['-y', '-loglevel', 'error', '-i', file, '-vn', '-ac', '1', '-ar', '16000', outWav]);
  return outWav;
}

/* تفريغ كامل بمحرك whisper. بيرجع مقاطع بوقت بداية ونهاية بالثواني. */
async function transcribe(wav, outBase, lang) {
  if (!WHISPER_BIN || !WHISPER_MODEL) throw new Error('مفيش محرك تفريغ مضبوط (MARSAD_WHISPER_BIN/MARSAD_WHISPER_MODEL)');
  /* -oj لازم: من غيره المحرك مابيكتبش ملف JSON خالص، والقراءة بعدها بتفشل */
  await run(WHISPER_BIN, ['-m', WHISPER_MODEL, '-f', wav, '-l', lang || 'ar', '-oj', '-osrt', '-otxt', '-of', outBase], { timeout: 3600 * 1000 });
  const j = JSON.parse(fs.readFileSync(outBase + '.json', 'utf8'));
  const raw = j.transcription || j.segments || [];
  /* whisper-cli بيكتب الأوقات في مكانين: offsets (ملّي ثانية) وtimestamps (نص "HH:MM:SS,mmm").
     الأول أرقام فبنتعامل معاه الأول؛ التاني بنفكّه. أي وقت مش رقم = صفر، مش NaN. */
  function sec(v) {
    if (typeof v === 'number' && isFinite(v)) return v;
    const m = String(v || '').match(/(\d+):(\d{1,2}):(\d{1,2})[.,](\d{1,3})/);
    if (m) return (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4]) / 1000;
    return 0;
  }
  return raw.map(function (s, i) {
    let from = 0, to = 0;
    if (s.offsets && typeof s.offsets.from === 'number') { from = s.offsets.from / 1000; to = s.offsets.to / 1000; }
    else if (s.timestamps) { from = sec(s.timestamps.from); to = sec(s.timestamps.to); }
    else if (s.start !== undefined) { from = sec(s.start); to = sec(s.end); }
    if (!isFinite(from) || from < 0) from = 0;
    if (!isFinite(to) || to < from) to = from;
    return { i, start: from, end: to, text: (s.text || '').trim() };
  }).filter(function (s) { return s.text; });
}

/* تقطيع المشاهد: كل تغيير مشهد بيفتح مشهد جديد. المشاهد بتغطي المدة كلها. */
async function scenes(file, duration) {
  /* سطر لكل إطار على stdout: بيتقرا وهو جاي، ومايتخزنش. قبل كده كان execFile
     بيراكم عشرات الميجا ويقع بـmaxBuffer في نص حلقة طويلة. */
  const times = [];
  await runLines(FFMPEG, ['-loglevel', 'error', '-i', file, '-vf', "select='gt(scene," + SCENE_THRESHOLD + ")',metadata=print:file=-", '-an', '-f', 'null', '-'], {
    onLine: function (line) {
      const m = line.match(/pts_time:([0-9.]+)/);
      if (m) times.push(parseFloat(m[1]));
    }
  });
  const starts = [0].concat(times.filter(function (t) { return t > 0.2 && t < duration - 0.2; }));
  starts.sort(function (a, b) { return a - b; });
  const out = [];
  for (let i = 0; i < starts.length; i++) {
    const start = starts[i];
    const end = (i + 1 < starts.length) ? starts[i + 1] : duration;
    out.push({ id: i, start: +start.toFixed(3), end: +end.toFixed(3), dur: +(end - start).toFixed(3) });
  }
  return out;
}

/* حركة: فرق الإطارات لكل ثانية. رقم لكل لحظة، مش وصف. */
async function motion(file) {
  /* نفس الحكاية: كل إطار بيسطر، والناتج بيتبني في الذاكرة كنقاط بس. */
  const pts = [];
  let cur = null;
  await runLines(FFMPEG, ['-loglevel', 'error', '-i', file, '-vf', 'scale=160:-2,tblend=all_mode=difference,signalstats,metadata=print:file=-', '-an', '-f', 'null', '-'], {
    onLine: function (line) {
      const t = line.match(/pts_time:([0-9.]+)/);
      if (t) cur = parseFloat(t[1]);
      const y = line.match(/lavfi\.signalstats\.YAVG=([0-9.]+)/);
      if (y && cur !== null) pts.push({ t: cur, motion: parseFloat(y[1]) });
    }
  });
  return pts;
}

async function grabFrame(file, at, outPng) {
  await run(FFMPEG, ['-y', '-loglevel', 'error', '-ss', String(at), '-i', file, '-frames:v', '1', outPng]);
  return outPng;
}

/* OCR بيرمي لو فشل. رجوع نص فاضي كان بيدّي إحساس إن «مفيش نص على الشاشة»
   وهو في الحقيقة «الأداة مش موجودة». الفشل بيتقال، مش بيتخبّى. */
/* بيانات اللغة العربية: من غير ara.traineddata tesseract بيعدّي ويكتب نص فاضي،
   وده بيبان «نجاح» وهو صفر. بنقولها بالاسم قبل ما نشغّل حاجة. */
function tessdataDir() {
  const env = process.env.TESSDATA_PREFIX || '';
  if (env) return env;
  const res = process.env.RAKZA_RESOURCES || (typeof process.resourcesPath === 'string' ? process.resourcesPath : '');
  const cands = [];
  if (res) cands.push(path.join(res, 'app', 'vendor', 'tesseract', 'tessdata'));
  cands.push(path.join(__dirname, 'vendor', 'tesseract', 'tessdata'));
  for (let i = 0; i < cands.length; i++) {
    try { if (fs.statSync(cands[i]).isDirectory()) return cands[i]; } catch (e) {}
  }
  return '';
}

async function ocr(png) {
  /* بيانات اللغة: لو جنب المحرك فيه tessdata بنقول له عليها بالنص.
     من غيرها tesseract بيدوّر في مكانه الافتراضي، ولو ملقاهاش بيقرا بالنجليزي بس. */
  const dir = tessdataDir();
  if (dir) {
    let hasAra = false;
    try { hasAra = fs.statSync(path.join(dir, 'ara.traineddata')).size > 0; } catch (e) { hasAra = false; }
    if (!hasAra) throw new Error('بيانات اللغة العربية لـtesseract مش موجودة (ara.traineddata) في ' + dir + ' — القراءة العربية مش هتشتغل');
  }
  const args = [png, '-', '-l', 'ara+eng'];
  const dataDir = dir;
  if (dataDir) args.push('--tessdata-dir', dataDir);
  const r = await run(TESSERACT, args, { timeout: 120000 });
  return r.stdout.replace(/\s+/g, ' ').trim();
}

function overlap(seg, scene) { return Math.max(0, Math.min(seg.end, scene.end) - Math.max(seg.start, scene.start)); }

function buildTimeline(meta, sceneList, segs, motions, ocrByScene) {
  const covered = sceneList.reduce(function (a, s) { return a + s.dur; }, 0);
  const gaps = [];
  for (let i = 1; i < sceneList.length; i++) {
    const d = +(sceneList[i].start - sceneList[i - 1].end).toFixed(3);
    if (Math.abs(d) > 0.001) gaps.push({ at: sceneList[i].start, gap: d });
  }
  return {
    schema: 'rakza-timeline/1',
    source: meta.source,
    duration: meta.duration,
    width: meta.width,
    height: meta.height,
    scenes: sceneList.map(function (s) {
      const inside = segs.filter(function (g) { return overlap(g, s) > 0; });
      const mo = motions.filter(function (m) { return m.t >= s.start && m.t < s.end; }).map(function (m) { return m.motion; });
      return {
        id: s.id, start: s.start, end: s.end, dur: s.dur,
        transcript: inside.map(function (g) { return g.text; }).join(' ').trim(),
        ocr: ocrByScene[s.id] || '',
        motionAvg: mo.length ? +(mo.reduce(function (a, b) { return a + b; }, 0) / mo.length).toFixed(2) : null,
        motionMax: mo.length ? +Math.max.apply(null, mo).toFixed(2) : null
      };
    }),
    transcriptSegments: segs.length,
    coveredSeconds: +covered.toFixed(3),
    coverageGap: +(meta.duration - covered).toFixed(3),
    gaps,
    builtAt: new Date().toISOString()
  };
}

/* كابشن الفيديو: لو الفيديو معاه ملف ترجمة (srt/vtt)، بنقراه ونستغنى عن موديل التفريغ خالص. */
function parseCaptions(file) {
  const raw = fs.readFileSync(file, 'utf8').replace(/\r/g, '');
  const blocks = raw.split(/\n\n+/);
  const out = [];
  function toSec(s) {
    const m = s.trim().match(/(?:(\d+):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})/);
    if (!m) return null;
    return (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4]) / 1000;
  }
  blocks.forEach(function (b) {
    const lines = b.split('\n').filter(function (l) { return l.trim(); });
    const idx = lines.findIndex(function (l) { return l.indexOf('-->') >= 0; });
    if (idx < 0) return;
    const parts = lines[idx].split('-->');
    const start = toSec(parts[0]);
    const end = toSec(parts[1] || '');
    const text = lines.slice(idx + 1).join(' ').replace(/<[^>]+>/g, '').trim();
    if (start === null || !text) return;
    out.push({ i: out.length, start: start, end: end === null ? start : end, text: text });
  });
  return out;
}

function findCaptionsFor(videoPath) {
  if (!videoPath) return null;
  const base = String(videoPath).replace(/\.[^.]+$/, '');
  const cands = [base + '.ar.srt', base + '.srt', base + '.ar.vtt', base + '.vtt'];
  for (let i = 0; i < cands.length; i++) {
    try { if (fs.statSync(cands[i]).isFile()) return cands[i]; } catch (e) {}
  }
  return null;
}

module.exports = {
  probe, extractAudio, transcribe, scenes, motion, grabFrame, ocr, buildTimeline,
  parseCaptions, findCaptionsFor, tessdataDir,
  killAll,
  config: { FFMPEG, FFPROBE, WHISPER_BIN, WHISPER_MODEL, TESSERACT, SCENE_THRESHOLD, OCR_MAX_FRAMES }
};
