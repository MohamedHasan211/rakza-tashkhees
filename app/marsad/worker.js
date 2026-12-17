/* مرصد — العملية اللي بتشتغل في الباك جراوند.
   بتشتغل لوحدها، بتسجل نبضة، وبتسجل كل مرحلة خلصت. لو اتقفلت أو وقعت، الشغل يكمل من آخر مرحلة.
   التشغيل: node worker.js <مجلد البيانات> [مرة واحدة|دائم] */
'use strict';
/* حارس التحميل: أي انفجار قبل ما نعرف مجلد البيانات (ملف دور ناقص، موديول مش
   موجود) كان بيموت من غير أي سطر — بالظبط اللي محمد شافه: بدايات من غير سبب.
   السجل هنا بيتكتب بأقل حاجة ممكنة، قبل أي require تاني. */
const fsB = require('fs');
const pathB = require('path');
const ARG_B = process.argv[2] || '';

/* ---------- الماسورة المقفولة مش سبب لموت العامل ----------
   على ويندوز العامل بيتشغّل من WMI/PowerShell، وstdout بتاعه ممكن يكون ماسورة
   قفلها اللي شغّله (أو مقبض مش صالح). الكتابة على ماسورة مقفولة مابتطلعش
   استثناء متزامن: بتطلع حدث 'error' على الـstream، وNode بيرميه
   uncaughtException ويقتل العملية. ده بالظبط اللي في سجل محمد: EPIPE عند
   worker.js:64 قبل أول سطر شغل، ثمان مرات في يومين، والمشرف استسلم بعد تلات
   محاولات — والمصادر والطابور قعدوا ساكتين لأن العامل ماعاش لحد ما يكتب حاجة.
   الحل: نسمع الحدث ونبلعه، والكتابة تبقى محروسة، والسجل على الملف هو الأصل. */
/* الأكواد اللي بتطلع من الكتابة على ماسورة/مقبض، وليها اسم بالعربي في السجل.
   ECONNRESET و ENOSPC/EIO كمان: المشغّل بيحوّل المخرج لملف، فقرص مليان بيدي
   ENOSPC — والموتة دي لازم تتسمّى مش تختفي. */
const STREAM_CODES = { EPIPE: 'الماسورة اتقفلت', EBADF: 'مقبض غير صالح', ECONNRESET: 'الاتصال اتقطع',
  ENOSPC: 'القرص مليان', EIO: 'خطأ قراءة/كتابة على القرص', ERR_STREAM_DESTROYED: 'الماسورة اتقفلت',
  ERR_STREAM_WRITE_AFTER_END: 'الكتابة بعد قفل الماسورة' };
function streamErrorText(e) {
  const code = String((e && (e.code || e.cause_code)) || '');
  const why = STREAM_CODES[code] || 'خطأ كتابة على المخرج';
  return why + (code ? ' (' + code + ')' : '') + ': ' + String((e && e.message) || '').slice(0, 120);
}
/* المستمع ده بيبلع حدث الخطأ على الـstream (من غيره Node بيرميه uncaughtException
   ويقتل العملية)، وبيسجّله على الملف بكوده. مش بيلمس أي استثناء تاني: أي عطل
   حقيقي في الشغل بيروح للمعالجات تحت وبيتكتب worker-crash. */
let streamErrSeen = 0;
function watchStreamErrors(stream, name) {
  if (!stream || typeof stream.on !== 'function') return;
  try {
    stream.on('error', function (e) {
      if (streamErrSeen >= 5) return;
      streamErrSeen++;
      bootLog({ event: 'stream-write-failed', stream: name, code: String((e && (e.code || e.cause_code)) || ''), error: streamErrorText(e) });
    });
  } catch (e) {}
}
watchStreamErrors(process.stdout, 'stdout');
watchStreamErrors(process.stderr, 'stderr');
/* booted = التحميل خلص والبرنامج بدأ. قبل كده أي انفجار هو انفجار تحميل
   (بيتكتب جنب role.json)، وبعده هو انفجار شغل (بيتكتب في مجلد البيانات).
   من غير الفرق ده، عطل في نص الشغل كان بيتكتب «وقع قبل ما يبدأ». */
let booted = false;
function writeSafe(stream, text) {
  if (!stream || stream.destroyed || stream.writableEnded) return false;
  try { stream.write(text); return true; } catch (e) { return false; }
}
function bootLog(obj) {
  try {
    const dir = (ARG_B && /\.json$/.test(ARG_B)) ? pathB.dirname(ARG_B) : (ARG_B || process.cwd());
    fsB.appendFileSync(pathB.join(dir, 'worker.log'),
      JSON.stringify(Object.assign({ ts: new Date().toISOString(), pid: process.pid }, obj)) + '\n');
  } catch (e) {}
}
process.on('uncaughtException', function (e) {
  /* بعد ما البرنامج بدأ، المعالج التاني (اللي بيعرف يكتب في مجلد البيانات) هو
     اللي بيسجل worker-crash. هنا بنرجع بس — ممنوع نكتب «وقع قبل ما يبدأ» على
     عطل حصل في نص الشغل. */
  if (booted) return;
  bootLog({ event: 'worker-boot-crash', kind: 'uncaughtException', error: String((e && e.message) || e).slice(0, 300), stack: String((e && e.stack) || '').slice(0, 1200) });
  process.exit(1);
});
process.on('unhandledRejection', function (e) {
  bootLog({ event: 'worker-boot-crash', kind: 'unhandledRejection', error: String((e && e.message) || e).slice(0, 300), stack: String((e && e.stack) || '').slice(0, 1200) });
  process.exit(1);
});

const path = require('path');
const { arabicWhy } = require('./why');
const fs = require('fs');
const { Store } = require('./store');
const ing = require('./ingest');
const res = require('./resources');
const collector = require('./collector');
const atomic = require('./atomic');
const booksMod = require('./books');
const channelMod = require('./channel');

const ARG = process.argv[2] || path.join(process.cwd(), 'marsad-data');
const ONCE = (process.argv[3] || '') === 'once';
const roleMod = require('./role');
const ROLE = /\.json$/.test(ARG) ? roleMod.ensureRoleDirs(roleMod.loadRole(ARG)) : null;
/* مسار ملف الدور: بنعيد قراءته عند كل فحص للسقف عشان تغيير الساعات من الشاشة يسري
   من غير إعادة تشغيل (وإعادة التشغيل معناها موت شغلانة شغالة). */
const ROLE_PATH = /\.json$/.test(ARG) ? ARG : null;
const ROOT = ROLE ? ROLE.root : ARG;
const roleCfg = ROLE || {};
const store = new Store(ROLE || ROLE === null && ARG);
const LIBRARY = ROLE ? ROLE.libraryFile : path.join(ROOT, 'items.json');

let stopping = false;
let currentId = null;

/* قفل العامل: عامل واحد بس على نفس مجلد البيانات. البرنامج بيسأل عنه قبل ما
   يشغّل واحد جديد، والعامل نفسه بيتأكد — من الطرفين، لأن الشغل الضايع مابيرجعش. */
const workerLock = require('./workerlock');
let lockHeld = false;

/* العامل بيكتب سجله بنفسه، مش بيسيب اللي شغّله يجمع الـstdout: على ويندوز التشغيل
   بيمشي بـPowerShell (`*>> $log`) وده بيخزّن مخرجات الابن لحد ما يخلص، فالسجل
   بيبان فاضي بالظبط وقت الحاجة له. الملف ده هو اللي بيتقال لمحمد يقراه. */
const LOG_FILE = path.join(ROOT, 'worker.log');
function log(obj) {
  const line = JSON.stringify(Object.assign({ ts: new Date().toISOString(), pid: process.pid }, obj)) + '\n';
  /* stdout ممكن يكون ماسورة مقفولة (شوف أول الملف). الكتابة محروسة، واللي
     بيفشل فيها مابيوقفش السجل على الملف ولا الشغل. */
  writeSafe(process.stdout, line);
  try {
    try {
      if (fs.statSync(LOG_FILE).size > 2 * 1024 * 1024) fs.renameSync(LOG_FILE, LOG_FILE + '.1');
    } catch (e) {}
    fs.appendFileSync(LOG_FILE, line);
  } catch (e) {}
}

function dropLock() {
  if (!lockHeld) return;
  lockHeld = false;
  try { workerLock.release(ROOT); } catch (e) {}
}
process.on('exit', dropLock);

process.on('SIGTERM', function () {
  stopping = true;
  log({ event: 'stop-requested', job: currentId });
  ing.killAll();
  try { store.heartbeat({ state: 'stopped', job: currentId }); } catch (e) {}
  dropLock();
  process.exit(0);
});
process.on('SIGINT', function () { process.emit('SIGTERM'); });

/* النبضة والقلب: الكتابة لو فشلت (ملف مقفول، قرص مليان) ممنوع تقتل العامل.
   العامل اللي بيموت عشان ملف اتقفل لحظة بيسيب الطابور كله وراه. */
function safeBeat(state, job) {
  try { store.heartbeat({ state: state, job: job }); return true; }
  catch (e) {
    log({ event: 'heartbeat-failed', code: String((e && (e.cause_code || e.code)) || ''), error: String((e && e.message) || e).slice(0, 200) });
    return false;
  }
}
/* الحارس: أي انفجار (استثناء مش متلقّط أو promise اترفض) بيتكتب في السجل قبل
   الخروج. قبله كان العامل بيموت ويسيب سطر «بدأ» وبس، ومحمد يشوف ٨ بدايات في
   ثانية من غير سبب واحد — لأن stderr مش متجمّع على كل مسارات التشغيل. */
function crashLog(kind, e) {
  try {
    log({
      event: 'worker-crash', kind: kind,
      error: String((e && e.message) || e).slice(0, 300),
      code: String((e && (e.code || e.cause_code)) || ''),
      stack: String((e && e.stack) || '').slice(0, 1200)
    });
  } catch (e2) {}
}
process.on('uncaughtException', function (e) { crashLog('uncaughtException', e); dropLock(); process.exit(1); });
process.on('unhandledRejection', function (e) { crashLog('unhandledRejection', e); dropLock(); process.exit(1); });

const lockTry = workerLock.take(ROOT, { role: ARG });
if (!lockTry.ok) {
  /* فيه عامل حي بالفعل: بنطلع بكود 2 وبنقول مين هو، ومابنلمسش الطابور ولا النبضة. */
  log({ event: 'worker-already-running', code: lockTry.code, holder: lockTry.holder ? lockTry.holder.pid : 0 });
  process.exit(2);
}
lockHeld = true;
log({ event: 'worker-lock', pid: process.pid, file: lockTry.file });

const beat = setInterval(function () {
  if (!stopping) safeBeat(currentId ? 'working' : 'idle', currentId);
}, 5000);
safeBeat('idle', null);

/* قبل أي مرحلة تقيلة: لو الجهاز مشغول، بنستنى ونبطّأ — ومابنفشلش الشغلانة أبدًا.
   بعد ٦ محاولات بنكمّل بالراحة (عشان الشغل مايتجمدش للأبد) ونسجل إننا كمّلنا تحت حمل. */
async function waitForRoom(label, jobId) {
  const CAP = res.capMinutesFromRole(ROLE_PATH, roleCfg && roleCfg.dailyCapMinutes);
  const capState = res.capped(ROOT, CAP);
  if (capState.capped) {
    store.updateJob(jobId, { state: 'capped', reason: 'وصل السقف اليومي ' + capState.capMinutes + ' دقيقة' });
    log({ event: 'capped', job: jobId, usedMinutes: capState.usedMinutes, capMinutes: capState.capMinutes });
    return false;
  }
  for (let i = 0; i < 6; i++) {
    const b = res.busy((roleCfg && roleCfg.loadThreshold) || 0.7);
    if (!b.busy) return true;
    const WAIT = parseInt(process.env.MARSAD_BACKOFF_SEC || '15', 10) * 1000;
    log({ event: 'backoff', job: jobId, stage: label, load1: b.load1, cores: b.cores, ratio: b.ratio, waitSec: WAIT / 1000, attempt: i + 1 });
    store.heartbeat({ state: 'waiting-load', job: jobId, ratio: b.ratio });
    await new Promise(function (r) { setTimeout(r, WAIT); });
  }
  log({ event: 'proceed-under-load', job: jobId, stage: label });
  return true;
}

/* بتقرا الشغلانة من المخزن الأول: الشغلانة اللي في الإيد ممكن تكون قديمة،
   ولو كتبنا عليها هنمسح مراحل خلصت (ده اللي ضيّع «timeline» من الشغلانة الحقيقية). */
function stageDone(job, name, artifacts) {
  const cur = (store.getJob && store.getJob(job.id)) || job;
  const done = Object.assign({}, cur.done || {});
  done[name] = new Date().toISOString();
  const arts = Object.assign({}, cur.artifacts || {}, artifacts || {});
  store.updateJob(job.id, { done: done, artifacts: arts, stage: name });
  return store.getJob ? store.getJob(job.id) : job;
}

/* قبل أي شغلانة: الأدوات موجودة؟ لو لأ، الشغلانة بتفشل برسالة عربي واضحة،
   مش بتعدّي وتطلّع ناتج فاضي. */
function missingTools(job) {
  const out = [];
  if (!ing.config.FFMPEG || !ing.config.FFPROBE) out.push('ffmpeg/ffprobe');
  if (!job.captions && !(job.source && ing.findCaptionsFor(job.source))) {
    if (!ing.config.WHISPER_BIN) out.push('whisper (محرك التفريغ)');
    else if (!ing.config.WHISPER_MODEL) out.push('موديل التفريغ');
  }
  if (!ing.config.TESSERACT) out.push('tesseract (قراءة النص من الشاشة)');
  return out;
}

function toolsMessage(list, job) {
  const bins = job.bins || {};
  const dir = bins.fixDir || process.env.MARSAD_BIN_DIR || '';
  const where = (dir ? 'حطّهم في: ' + dir : 'حطّهم في مجلد bin بتاع مرصد');
  return 'ناقص أدوات: ' + list.join(' · ') + '. ' + where;
}

async function processJob(job) {
  currentId = job.id;
  const jobT0 = Date.now();          // الوقت الحقيقي للشغلانة — السقف اليومي بيتحسب منه
  /* الكتب والقنوات مالهاش علاقة بأدوات الفيديو: مسار لوحده من الأول */
  if (job.kind === 'book') return processBook(job);
  if (job.kind === 'channel') return processChannel(job);
  if (job.kind === 'catalogue') return processCatalogue(job);
  const miss = missingTools(job);
  if (miss.length) {
    /* الأدوات الناقصة محاولة كمان: بتتعد وتتوقّت، عشان الصف مايفضلش «فشل» من
       غير رقم محاولة ولا وقت. */
    store.updateJob(job.id, { state: 'failed', reason: toolsMessage(miss, job), stage: 'tools', attempts: (job.attempts || 0) + 1, attemptAt: new Date().toISOString() });
    log({ event: 'job-failed', job: job.id, reason: 'missing-tools', tools: miss });
    currentId = null;
    return;
  }
  store.updateJob(job.id, { state: 'running', stage: job.stage || 'probe', attempts: (job.attempts || 0) + 1, attemptAt: new Date().toISOString() });
  let src = job.source;
  if (job.kind === 'url' && !src) {
    if (!collector.available()) {
      store.updateJob(job.id, { state: 'failed', stage: 'fetch', reason: collector.missingMessage(), attempts: (job.attempts || 0) + 1, attemptAt: new Date().toISOString() });
      log({ event: 'job-failed', job: job.id, reason: 'no-ytdlp' });
      currentId = null;
      return;
    }
    store.updateJob(job.id, { state: 'running', stage: 'fetch' });
    try {
      const got = await collector.collect(job.sourceUrl, { destDir: path.join(ROOT, 'media') });
      store.updateJob(job.id, {
        source: got.file,
        collected: { file: got.file, bytes: got.bytes, ms: got.ms, at: new Date().toISOString() },
        /* كابشنز موجودة = مفيش تفريغ بموديل. النوع بيتسجل عشان يبان من فين جه النص. */
        captions: (got.subs && got.subs.file) || null,
        captionsKind: (got.subs && got.subs.kind) || null
      });
      job = store.getJob(job.id);
      src = job.source;
      stageDone(job, 'fetch', {});
      job = store.getJob(job.id);
      log({ event: 'collected', job: job.id, bytes: got.bytes, ms: got.ms, file: path.basename(got.file), captions: (got.subs && got.subs.kind) || 'none' });
      /* مصدر الفيديو اللي اتحلّل بيدخل قايمة المصادر بنفسه: ده اللي بيخلّي القايمة تكبر
         من شغل حقيقي، مش من قايمة إحنا مختارينها. */
      try {
        const { createSources } = require('./sources');
        createSources({ root: ROOT, log: log }).add({ url: job.sourceUrl, kind: 'page', addedBy: 'مرصد (فيديو اتحلّل)' });
      } catch (e) { log({ event: 'source-add-failed', url: job.sourceUrl, error: String(e && e.message || e).slice(0, 120) }); }
    } catch (e) {
      store.updateJob(job.id, { state: 'failed', stage: 'fetch', reason: String(e && e.message || e).slice(0, 300) });
      log({ event: 'job-failed', job: job.id, reason: 'collect', error: String(e && e.message || e).slice(0, 200) });
      currentId = null;
      return;
    }
  }
  const textDir = path.join(ROOT, 'text', job.id);
  fs.mkdirSync(textDir, { recursive: true });
  const frameDir = path.join(ROOT, 'frames', job.id);
  fs.mkdirSync(frameDir, { recursive: true });
  const wav = path.join(ROOT, 'media', job.id + '.wav');

  let meta = job.meta;
  if (!job.done.probe) {
    meta = await ing.probe(src);
    meta.source = src;
    store.updateJob(job.id, { meta: meta });
    stageDone(job, 'probe', {});
    job = store.getJob(job.id);
    log({ event: 'stage', job: job.id, stage: 'probe', duration: meta.duration, size: meta.width + 'x' + meta.height, audio: meta.hasAudio });
  }

  if (!(await waitForRoom('probe', job.id))) { currentId = null; return; }
  let segs = [];
  const capFile = job.captions || ing.findCaptionsFor(src);
  /* من فين جه النص: كابشنز نزلت مع الفيديو، ولا ملف جنب الفيديو، ولا موديل التفريغ.
     الجودة مش واحدة، فلازم تتقال. */
  const transcriptVia = capFile ? (job.captionsKind || 'captions-file') : 'whisper';
  if (capFile) {
    if (!job.done.captions) {
      segs = ing.parseCaptions(capFile);
      fs.writeFileSync(path.join(textDir, 'segments.json'), JSON.stringify(segs, null, 2));
      stageDone(job, 'captions', { captions: capFile, segments: path.join(textDir, 'segments.json') });
      job = store.getJob(job.id);
      log({ event: 'stage', job: job.id, stage: 'captions', file: path.basename(capFile), segments: segs.length, model: 'none', via: transcriptVia });
      store.updateJob(job.id, { transcriptVia: transcriptVia });
    } else {
      segs = JSON.parse(fs.readFileSync(path.join(textDir, 'segments.json'), 'utf8'));
    }
  } else if (meta.hasAudio && ing.config.WHISPER_BIN) {
    if (!job.done.audio) {
      await ing.extractAudio(src, wav);
      stageDone(job, 'audio', { wav: wav });
      job = store.getJob(job.id);
      log({ event: 'stage', job: job.id, stage: 'audio' });
    }
    if (!job.done.transcribe) {
      const t0 = Date.now();
      /* المرحلة بتتكتب قبل الشغل الطويل، مش بعده: التفريغ بياخد دقيقة وزيادة،
         والكارت مايصحّش يقول «المرحلة: audio» وهو بيفرّغ */
      store.updateJob(job.id, { stage: 'transcribe' });
      job = store.getJob(job.id);
      segs = await ing.transcribe(wav, path.join(textDir, 'transcript'), job.lang || 'ar');
      fs.writeFileSync(path.join(textDir, 'segments.json'), JSON.stringify(segs, null, 2));
      stageDone(job, 'transcribe', { segments: path.join(textDir, 'segments.json') });
      job = store.getJob(job.id);
      log({ event: 'stage', job: job.id, stage: 'transcribe', segments: segs.length, ms: Date.now() - t0, via: transcriptVia });
      store.updateJob(job.id, { transcriptVia: transcriptVia });
    } else {
      segs = JSON.parse(fs.readFileSync(path.join(textDir, 'segments.json'), 'utf8'));
    }
  }

  if (!(await waitForRoom('scenes', job.id))) { currentId = null; return; }
  if (!job.done.scenes) {
    const sc = await ing.scenes(src, meta.duration);
    fs.writeFileSync(path.join(textDir, 'scenes.json'), JSON.stringify(sc, null, 2));
    stageDone(job, 'scenes', { scenes: path.join(textDir, 'scenes.json') });
    job = store.getJob(job.id);
    log({ event: 'stage', job: job.id, stage: 'scenes', count: sc.length });
  }
  const sceneList = JSON.parse(fs.readFileSync(path.join(textDir, 'scenes.json'), 'utf8'));

  const MEASURES = (ROLE && ROLE.measures && ROLE.measures.length) ? ROLE.measures : ['captions','transcript','scenes','ocr','motion'];
  const wants = function (m) { return MEASURES.indexOf(m) >= 0; };
  let motions = [];
  if (wants('motion') && !job.done.motion) {
    if (!(await waitForRoom('motion', job.id))) { currentId = null; return; }
    motions = await ing.motion(src);
    fs.writeFileSync(path.join(textDir, 'motion.json'), JSON.stringify(motions));
    stageDone(job, 'motion', { motion: path.join(textDir, 'motion.json') });
    job = store.getJob(job.id);
    log({ event: 'stage', job: job.id, stage: 'motion', points: motions.length });
  } else if (wants('motion')) {
    motions = JSON.parse(fs.readFileSync(path.join(textDir, 'motion.json'), 'utf8'));
  }

  const ocrPath = path.join(textDir, 'ocr.json');
  if (!wants('ocr')) { fs.writeFileSync(ocrPath, '{}'); }
  else if (!job.done.ocr) {
    const ocrByScene = {};
    const ocrErrors = [];
    const limit = Math.min(sceneList.length, ing.config.OCR_MAX_FRAMES);
    for (let i = 0; i < limit; i++) {
      if (stopping) break;
      const s = sceneList[i];
      const png = path.join(frameDir, 'scene-' + String(i).padStart(4, '0') + '.png');
      await ing.grabFrame(src, s.start + 0.1, png);
      try {
        ocrByScene[s.id] = await ing.ocr(png);
      } catch (e) {
        ocrByScene[s.id] = '';
        ocrErrors.push({ scene: s.id, why: String(e && e.message || e).slice(0, 200) });
      }
      store.heartbeat({ state: 'working', job: job.id, ocr: i + 1 + '/' + limit });
    }
    fs.writeFileSync(ocrPath, JSON.stringify(ocrByScene, null, 2));
    fs.writeFileSync(path.join(textDir, 'ocr-errors.json'), JSON.stringify({ tried: limit, errors: ocrErrors }, null, 2));
    stageDone(job, 'ocr', { ocr: ocrPath, frames: frameDir });
    job = store.getJob(job.id);
    log({ event: 'stage', job: job.id, stage: 'ocr', frames: limit, errors: ocrErrors.length });
    if (ocrErrors.length) {
      /* مشهد من غير نص مقروء = البند بيعدّي بالنص الصوتي بس، والسبب مكتوب في الطابور */
      /* السبب اللي الأداة قالته بيتقال زي ما هو لو عربي: عربي مكتوب بيتحوّلش لـ«خطأ تقني» */
      const rawWhy = String(ocrErrors[0].why || '');
      const said = /[\u0600-\u06FF]/.test(rawWhy) ? rawWhy : arabicWhy(rawWhy);
      store.updateJob(job.id, { note: 'OCR فشل في ' + ocrErrors.length + ' مشهد من ' + limit + ': ' + said });
      job = store.getJob(job.id);
    }
  }
  const ocrByScene = wants('ocr') ? JSON.parse(fs.readFileSync(ocrPath, 'utf8')) : {};
  let ocrMeta = { tried: 0, errors: [] };
  try { ocrMeta = JSON.parse(fs.readFileSync(path.join(textDir, 'ocr-errors.json'), 'utf8')); } catch (e) { ocrMeta = { tried: Object.keys(ocrByScene).length, errors: [] }; }

  if (!job.done.timeline) {
    const tl = ing.buildTimeline(meta, sceneList, segs, motions, ocrByScene);
    /* مين عمل التفريغ: الموديل أو الكابشن. الشاشة بتقول ده جنب النص
       عشان محدش ياخد نص موديل صغير على إنه شهادة. */
    tl.asr = {
      by: segs && segs.length ? (job.captions ? 'captions' : 'whisper') : 'none',
      model: job.captions ? '' : path.basename(String(ing.config.WHISPER_MODEL || '')),
      segments: (segs || []).length
    };
    const tlPath = path.join(textDir, 'timeline.json');
    fs.writeFileSync(tlPath, JSON.stringify(tl, null, 2));
    job = stageDone(job, 'timeline', { timeline: tlPath });
    log({ event: 'stage', job: job.id, stage: 'timeline', scenes: tl.scenes.length, coverageGap: tl.coverageGap });
  }

  const tl = JSON.parse(fs.readFileSync(path.join(textDir, 'timeline.json'), 'utf8'));

  /* المحاور الخمسة + الشواذ جوه الفيديو: بتتحسب مرة وتتحفظ جنب باقي النواتج،
     عشان الصفحة تقرا أرقام حقيقية بدل ما تعيد القياس كل مرة. */
  if (!job.done.axes) {
    try {
      const analyze = require('./analyze');
      const outliers = require('./outliers');
      const axesDoc = await analyze.analyse(src, {
        scenes: (tl.scenes || []).map(function (s) { return { id: s.id, start: s.start, end: s.end }; }),
        segments: segs, coverageGap: tl.coverageGap,
        ocr: ocrByScene, tesseract: ing.config.TESSERACT,
        ocrErrors: (ocrMeta.errors || []).length, ocrTried: ocrMeta.tried || Object.keys(ocrByScene).length
      });
      const axesPath = path.join(textDir, 'axes.json');
      fs.writeFileSync(axesPath, JSON.stringify(axesDoc, null, 2));
      const outDoc = outliers.findOutliers(axesDoc, { timelineScenes: tl.scenes || [], coverageGap: tl.coverageGap });
      const outPath = path.join(textDir, 'outliers.json');
      fs.writeFileSync(outPath, JSON.stringify(outDoc, null, 2));
      stageDone(job, 'axes', { axes: axesPath, outliers: outPath });
      job = store.getJob(job.id);
      log({ event: 'stage', job: job.id, stage: 'axes', outliers: outDoc.count, notMeasured: outDoc.notMeasured.length });

      /* مرصد يقترح على نفسه من اللي لقاه في الفيديو. الاقتراح مابيلمسش أي ملف،
         وبيتنفّذ بس لما محمد يفتح التعديل ويضغط «نفّذ». */
      try {
        const { createPipeline } = require('./pipeline');
        const appDir = process.env.MARSAD_APP_DIR || path.resolve(__dirname, '..');
        const pipe = createPipeline({ dataRoot: ROOT, projectRoot: appDir, enabled: function () { return false; } });
        const sp = require('./selfpropose').proposeFromAnalysis({ pipeline: pipe, axes: axesDoc, outliers: outDoc, jobId: job.id });
        log({ event: 'self-proposals', job: job.id, created: sp.created.length, skipped: sp.skipped });
      } catch (e) {
        log({ event: 'self-proposals-failed', job: job.id, error: String(e && e.message || e).slice(0, 200) });
      }
    } catch (e) {
      /* القياس مش بيمنع التحليل كله: بنسجّل الفشل في الشغلانة بدل ما نطلّع صفحة فاضية */
      store.updateJob(job.id, { note: 'قياس المحاور فشل: ' + String(e && e.message || e).slice(0, 200) });
      log({ event: 'axes-failed', job: job.id, error: String(e && e.message || e).slice(0, 200) });
      job = store.getJob(job.id);
    }
  }

  // بوابة القبول: البند يدخل لو مصدره موجود + مش متعارض + مصدرين مستقلين. غير كده مرفوض أو بركة انتظار.
  const gate = require('./gate');
  const sourcesPath = path.join(ROOT, 'sources.json');
  let registry = [];
  {
    const r = atomic.readJsonBackup(sourcesPath, []);
    registry = Array.isArray(r.doc) ? r.doc : [];
    if (r.corrupt) log({ event: 'sources-corrupt', backup: r.backup || '', bytes: r.bytes || 0 });
  }
  const decisionLog = [];
  const seen = {};
  // نسخة منسوخة على مستوى المصدر: لو نص الفيديو كله شبه نص مصدر موجود، المصدر ده مابيأكدش حاجة.
  const jobText = segs.map(function (s) { return s.text; }).join(' ');
  const docsByUrl = {};
  registry.forEach(function (r) { docsByUrl[r.url] = (docsByUrl[r.url] || '') + ' ' + r.text; });
  const blockedUrls = [];
  Object.keys(docsByUrl).forEach(function (u) {
    const j = gate.jaccard(jobText, docsByUrl[u]);
    if (j >= 0.85) blockedUrls.push(u);
  });
  if (blockedUrls.length) log({ event: 'syndicated-copy', job: job.id, of: blockedUrls, jobTextLen: jobText.length });
  tl.scenes.forEach(function (s) {
    const text = (s.transcript || s.ocr || '').trim();
    if (!text) return;
    const url = job.sourceUrl || src;
    const cand = { id: job.id + '#' + s.id, url: url, author: job.author || '', text: text };
    if (seen[cand.id]) return;
    seen[cand.id] = true;
    const res = gate.gate(cand, registry, { blockedUrls: blockedUrls });
    if (blockedUrls.length && res.state !== 'escalate') {
      res.state = 'rejected';
      res.reasons = ['نسخة منسوخة من مصدر موجود (' + blockedUrls[0] + ') — مصدر واحد مش اتنين'];
    }
    decisionLog.push({ scene: s.id, start: s.start, end: s.end, text: text.slice(0, 200), state: res.state, reasons: res.reasons, independence: res.independence });
    /* مكتبة مرصد اتشالت: مفيش حد في التطبيق بيقراها، فكتابتها كانت ديكور.
       القرار نفسه محفوظ في gate.json (decisionLog) وسجل المصادر. */
    registry.push({ id: cand.id, url: url, author: cand.author, text: text, jobId: job.id, sceneId: s.id, state: res.state });
    if (res.state === 'rejected' && blockedUrls.length) registry.pop();   // النسخة المنسوخة مش بتضيف حاجة للمصادر
  });
  atomic.writeJson(sourcesPath, registry);
  /* كتاب إلكتروني: المقاطع اللي اتشالت بتتعد وتتسمّى، زي صفحات الـPDF بالظبط —
     العدد من كام، والسبب. الكتاب بيفضل مقتبس من الباقي. */
  if (doc.format === 'epub') {
    const dd = doc.dropped || { count: 0, of: 0, reasons: [] };
    const reasons = (dd.reasons || []).map(function (r) { return { why: r.why, count: r.count }; });
    if (shortSegs) reasons.push({ why: 'مقطع أقصر من ٢٠ حرف', count: shortSegs });
    const total = reasons.reduce(function (n, r) { return n + r.count; }, 0);
    if (total) {
      const of = (dd.of || 0) + shortSegs;
      const line = 'اتشال ' + total + ' مقطع من ' + of + ' من الاقتباس: ' +
        reasons.map(function (r) { return r.why + ' (' + r.count + ')'; }).join(' · ');
      const payload = { count: total, of: of, reasons: reasons };
      try { store.updateJob(job.id, { note: line, quotesDropped: payload }); } catch (e) {}
      try { bk.markBook(bookUrl, { quotesDropped: payload }); } catch (e) {}
      log({ event: 'book-quotes-dropped', job: job.id, count: total, of: of });
      job = store.getJob(job.id);
    }
  }
  const gatePath = path.join(textDir, 'gate.json');
  fs.writeFileSync(gatePath, JSON.stringify(decisionLog, null, 2));
  /* مسار البوابة لازم يتسجل في الشغلانة نفسها، وإلا شاشة المراجعة مابتلاقيش بنود
     (كانت بتقرا job.artifacts.gate ومحدش بيكتبه، فالشاشة كانت هتفضل فاضية على شغل حقيقي). */
  store.updateJob(job.id, { artifacts: Object.assign({}, job.artifacts, { gate: gatePath }) });
  job = store.getJob(job.id);
  const used = res.noteHeavy(ROOT, (Date.now() - jobT0) / 1000);
  const counts = decisionLog.reduce(function (a, d) { a[d.state] = (a[d.state] || 0) + 1; return a; }, {});
  log({ event: 'gate', job: job.id, counts: counts });
  const needsHim = (counts.escalate || 0) > 0;
  store.updateJob(job.id, { state: needsHim ? 'awaiting_review' : 'done', stage: 'done', reason: '', gate: counts });
  log({ event: 'job-finished', job: job.id, state: needsHim ? 'awaiting_review' : 'done' });
  currentId = null;
}

/* ---------- الكتب والقنوات: مسارات منفصلة، بنفس الطابور وبنفس البوابة ---------- */

/* تسجيل مصدر في سجل البوابة زي ما الفيديو بيعمل، عشان البند يبقى له مصدر معروف */
function sourceRecord(url, text, extra) {
  const sourcesPath = path.join(ROOT, 'sources.json');
  let registry = [];
  {
    const r = atomic.readJsonBackup(sourcesPath, []);
    registry = Array.isArray(r.doc) ? r.doc : [];
    if (r.corrupt) log({ event: 'sources-corrupt', backup: r.backup || '', bytes: r.bytes || 0 });
  }
  registry.push(Object.assign({ url: url, author: '', text: text }, extra || {}));
  atomic.writeJson(sourcesPath, registry);
  return registry;
}

/* كتاب: تنزيل → قراءة → مقاطع بمصادرها → بوابة → مراجعة.
   الكتاب اللي طبقة نصه بايظة بيتسجل «مش مقروء» بسببه، ومابيدخلش التحليل بنص ملخبط. */
async function processBook(job) {
  const bookT0 = Date.now();
  /* قراءة PDF محتاجة pdftotext. من غيرها بنقول كده للكتاب ده — مش بنطلّع نص مخترع. */
  const pdfTools = require('./pdf');
  const fmtGuess = String(job.format || (job.collected && job.collected.format) || '').toLowerCase() ||
    (/\.[^./]+\.?$/ && /\.pdf(\?|$)/i.test(String(job.sourceUrl || job.source || '')) ? 'pdf' : '');
  if (fmtGuess === 'pdf' && !pdfTools.findPdfToText(process.env)) {
    store.updateJob(job.id, { state: 'failed', stage: 'tools', reason: pdfTools.missingMessage() });
    log({ event: 'book-failed', job: job.id, reason: 'missing-pdftotext' });
    currentId = null;
    return;
  }
  const bk = booksMod.createBooks({ root: ROOT, log: log });
  /* السقف اليومي والسقف على القرص بيتحسبوا للكتب زي الفيديو بالظبط */
  const capState = res.capped(ROOT, res.capMinutesFromRole(ROLE_PATH, roleCfg && roleCfg.dailyCapMinutes));
  if (capState.capped) {
    store.updateJob(job.id, { state: 'capped', reason: 'وصل السقف اليومي ' + res.capText(capState.capMinutes) });
    log({ event: 'capped', job: job.id, usedMinutes: capState.usedMinutes, capMinutes: capState.capMinutes });
    currentId = null;
    return;
  }
  const disk = bk.capCheck();
  if (!disk.ok) {
    store.updateJob(job.id, { state: 'capped', stage: 'fetch', reason: disk.why });
    try { bk.markBook(job.sourceUrl || job.source || '', { state: 'waiting', reason: disk.why }); } catch (e) {}
    log({ event: 'book-capped', job: job.id, usedMb: disk.usedMb, maxMb: disk.maxMb });
    currentId = null;
    return;
  }
  const textDir = path.join(ROOT, 'text', job.id);
  fs.mkdirSync(textDir, { recursive: true });
  const bookUrl = job.sourceUrl || job.source || '';
  store.updateJob(job.id, { state: 'running', stage: 'fetch', attempts: (job.attempts || 0) + 1, attemptAt: new Date().toISOString() });
  let got = job.collected;
  try {
    if (!got || !got.file || !fs.existsSync(got.file)) {
      got = await bk.fetchBook(bookUrl, path.join(ROOT, 'media', 'books'));
      store.updateJob(job.id, { collected: got, source: got.file });
      job = store.getJob(job.id);
      stageDone(job, 'fetch', { bookFile: got.file });
      job = store.getJob(job.id);
      log({ event: 'book-fetched', job: job.id, bytes: got.bytes, format: got.format });
    }
  } catch (e) {
    store.updateJob(job.id, { state: 'failed', stage: 'fetch', reason: 'تنزيل الكتاب فشل: ' + String(e && e.message || e).slice(0, 240) });
    try { bk.markBook(bookUrl, { state: 'failed', reason: String(e && e.message || e).slice(0, 200) }); } catch (e2) {}
    res.noteHeavy(ROOT, (Date.now() - bookT0) / 1000);
    currentId = null;
    return;
  }

  let doc = null;
  try {
    store.updateJob(job.id, { stage: 'extract' });
    doc = bk.readFile(got.file, got.format);
    fs.writeFileSync(path.join(textDir, 'book.json'), JSON.stringify({
      format: doc.format, title: doc.title, quality: doc.quality, locator: doc.locator,
      refusedPages: doc.refusedPages || [], dropped: doc.dropped || null, refused: doc.refused || null
    }, null, 2));
    stageDone(job, 'extract', { book: path.join(textDir, 'book.json') });
    job = store.getJob(job.id);
    log({ event: 'book-extracted', job: job.id, format: doc.format, segments: doc.segments.length, usable: doc.quality.usable });
  } catch (e) {
    store.updateJob(job.id, { state: 'failed', stage: 'extract', reason: 'قراءة الكتاب فشلت: ' + String(e && e.message || e).slice(0, 240) });
    try { bk.markBook(bookUrl, { state: 'failed', reason: 'قراءة الملف فشلت' }); } catch (e2) {}
    currentId = null;
    return;
  }

  /* الأداة نفسها مش موجودة = مش عيب في الكتاب. الشغلانة بتفشل برسالة تقول الأداة الناقصة. */
  if (doc.quality && doc.quality.missing) {
    store.updateJob(job.id, { state: 'failed', stage: 'tools', reason: doc.quality.why });
    log({ event: 'book-failed', job: job.id, reason: 'missing-tool' });
    currentId = null;
    return;
  }

  /* كتاب مش مقروء = حقيقة بتتقال. الطابور بيقول السبب، والمكتبة بتسجله، والتحليل مابيشوفش منه حاجة. */
  if (!doc.quality.usable) {
    const why = doc.quality.why || 'الطبقة النصية مش قابلة للقراءة';
    store.updateJob(job.id, {
      state: 'done', stage: 'unreadable', readable: false,
      note: 'الكتاب مش مقروء: ' + why, reason: '',
      bookQuality: doc.quality
    });
    try { bk.markBook(bookUrl, { state: 'unreadable', reason: why }); } catch (e) {}
    log({ event: 'book-unreadable', job: job.id, why: why, glyphs: doc.quality.glyphs, unmapped: doc.quality.unmappedRatio });
    currentId = null;
    return;
  }

  const maxSeg = Number(process.env.MARSAD_BOOK_SEGMENTS || 300);
  /* صفحات مرفوضة والباقي مقروء: الكتاب بيفضل مقتبس، والمستخدم بيشوف الصفحات اللي اتشالت.
     الحل اللي يقدر يعمله إنسان: يقتبس من الباقي، مش يعيد تصدير كتاب نزّله. */
  const refusedPages = (doc.refusedPages || []).map(function (r) { return r.page; });
  const segs = doc.segments.slice(0, maxSeg);
  const timeline = {
    schema: 'rakza-book/1', kind: doc.format, url: bookUrl, file: got.file,
    title: doc.title || job.title || '', quality: doc.quality, locator: doc.locator,
    segments: segs, totalSegments: doc.segments.length, capped: doc.segments.length > segs.length,
    refusedPages: refusedPages, dropped: doc.dropped || null,
    builtAt: new Date().toISOString()
  };
  const tlPath = path.join(textDir, 'timeline.json');
  fs.writeFileSync(tlPath, JSON.stringify(timeline, null, 2));
  stageDone(job, 'timeline', { timeline: tlPath });
  if (refusedPages.length) {
    /* الحقيقة مكتوبة في الطابور: الصفحات دي اتشالت وليه */
    const why = 'صفحة ' + refusedPages.slice(0, 12).join('، ') + (refusedPages.length > 12 ? ' وغيرها' : '') +
      ' اتشالت من الاقتباس (' + refusedPages.length + ' من ' + (doc.pages || 0) + '): ' +
      ((doc.refusedPages[0] && doc.refusedPages[0].why) || '');
    try {
      store.updateJob(job.id, {
        note: why,
        pagesRefused: { count: refusedPages.length, of: doc.pages || 0, pages: refusedPages.slice(0, 200) }
      });
    } catch (e) {}
    try { bk.markBook(bookUrl, { pagesRefused: { count: refusedPages.length, of: doc.pages || 0, pages: refusedPages.slice(0, 200) } }); } catch (e) {}
    log({ event: 'book-pages-refused', job: job.id, pages: refusedPages.length, of: doc.pages || 0 });
  }
  job = store.getJob(job.id);

  const gate = require('./gate');
  const sourcesPath = path.join(ROOT, 'sources.json');
  let registry = [];
  {
    const r = atomic.readJsonBackup(sourcesPath, []);
    registry = Array.isArray(r.doc) ? r.doc : [];
    if (r.corrupt) log({ event: 'sources-corrupt', backup: r.backup || '', bytes: r.bytes || 0 });
  }
  const decisionLog = [];
  const seen = {};
  let shortSegs = 0;
  segs.forEach(function (sg) {
    const text = String(sg.text || '').trim();
    if (!text || text.length < 20) { shortSegs++; return; }
    const id = job.id + '#' + sg.id;
    if (seen[id]) return;
    seen[id] = true;
    const cand = { id: id, url: bookUrl, author: job.author || '', text: text };
    const res = gate.gate(cand, registry, {});
    const rec = { scene: sg.id, page: sg.page === undefined ? null : sg.page, chapter: sg.chapter === undefined ? null : sg.chapter,
      paragraph: sg.paragraph === undefined ? null : sg.paragraph, chapterTitle: sg.chapterTitle || '',
      text: text.slice(0, 400), state: res.state, reasons: res.reasons };
    decisionLog.push(rec);
    if (res.state !== 'rejected') registry.push({ id: cand.id, url: bookUrl, author: '', text: text, jobId: job.id, sceneId: sg.id, state: res.state, page: rec.page });
  });
  atomic.writeJson(sourcesPath, registry);
  const gatePath = path.join(textDir, 'gate.json');
  fs.writeFileSync(gatePath, JSON.stringify(decisionLog, null, 2));
  store.updateJob(job.id, { artifacts: Object.assign({}, job.artifacts, { gate: gatePath }) });
  job = store.getJob(job.id);
  const counts = decisionLog.reduce(function (a, d) { a[d.state] = (a[d.state] || 0) + 1; return a; }, {});
  const needsHim = (counts.escalate || 0) > 0;
  store.updateJob(job.id, { state: needsHim ? 'awaiting_review' : 'done', stage: 'done', reason: '', gate: counts, readable: true });
  try { bk.markBook(bookUrl, { state: 'done', reason: '', jobId: job.id }); } catch (e) {}
  log({ event: 'book-finished', job: job.id, segments: segs.length, gate: counts, seconds: Math.round((Date.now() - bookT0) / 1000) });
  res.noteHeavy(ROOT, (Date.now() - bookT0) / 1000);
  currentId = null;
}

/* قناة: سحب قايمة الفيديوهات مرة واحدة، وبعدها الطابور هو اللي بيمشي واحد ورا التاني */
/* الأداة اللي الجامع لاقاها بنفسه: بندّي المسار للقنوات صريح، عشان ماتعتمدش على
   حد تاني يوصّله. لو الأداة مش موجودة بيرجع فاضي والقناة بتقول السبب بنفسها. */
function ytdlpResolved() {
  try { return require('./collector').path(); } catch (e) { return ''; }
}

async function processChannel(job) {
  const ch = channelMod.createChannels({ root: ROOT, log: log, ytdlpPath: ytdlpResolved() });
  store.updateJob(job.id, { state: 'running', stage: 'enumerate', attempts: (job.attempts || 0) + 1, attemptAt: new Date().toISOString() });
  try {
    const got = await ch.enumerate(job.sourceUrl || job.source || '');
    if (!got.videos.length) throw new Error('القناة رجّعت صفر فيديو (رابط غلط أو الأداة محتاجة تحديث)');
    ch.register(got);
    store.updateJob(job.id, { state: 'done', stage: 'done', reason: '', channelVideos: got.videos.length, note: 'اتلاقى ' + got.videos.length + ' فيديو في القناة، وبيدخلوا الطابور واحد ورا التاني' });
    log({ event: 'channel-enumerated', job: job.id, videos: got.videos.length });
  } catch (e) {
    store.updateJob(job.id, { state: 'failed', stage: 'enumerate', reason: String(e && e.message || e).slice(0, 300) });
    log({ event: 'channel-failed', job: job.id, error: String(e && e.message || e).slice(0, 200) });
  }
  currentId = null;
}

/* مكتبة كتب: اكتشاف محدود، وبعدها كل كتاب بيدخل الطابور لوحده */
async function processCatalogue(job) {
  const bk = booksMod.createBooks({ root: ROOT, log: log });
  store.updateJob(job.id, { state: 'running', stage: 'discover', attempts: (job.attempts || 0) + 1, attemptAt: new Date().toISOString() });
  try {
    const found = await bk.discover(job.sourceUrl || job.source || '');
    bk.register(found);
    /* «مفيش كتب» و«الموقع رفضنا» مش نفس النتيجة: التانية شغلانة فاشلة بسبب
       المصدر، ولو قلنا عليها «خلص» يبقى إحنا بنكدب على محمد. */
    const outcome = booksMod.catalogueOutcome(found);
    store.updateJob(job.id, {
      state: outcome.state,
      stage: outcome.state === 'failed' ? (outcome.stage || 'discover') : 'done',
      reason: outcome.ok ? '' : outcome.reason,
      note: outcome.note,
      catalogueBooks: outcome.count
    });
    log({ event: outcome.ok ? 'catalogue-done' : 'catalogue-unreachable', job: job.id, books: outcome.count, why: outcome.ok ? '' : outcome.reason });
  } catch (e) {
    store.updateJob(job.id, { state: 'failed', stage: 'discover', reason: String(e && e.message || e).slice(0, 300) });
  }
  currentId = null;
}

/* ضخّ الشغل: بعد كل شغلانة، القنوات والمكتبات بتاخد دورها بسقف صغير.
   السقف ده هو اللي بيمنع قناة فيها مئات الفيديوهات إنها تملا القرص في مرة. */
function pump() {
  try {
    const ch = channelMod.createChannels({ root: ROOT, log: log, ytdlpPath: ytdlpResolved() });
    ch.syncFromJobs(store);
    const r = ch.enqueueNext(store, {});
    if (r.added) log({ event: 'pumped-channel', added: r.added });
    if (r.reason) log({ event: 'pump-stopped', why: r.reason });
  } catch (e) { log({ event: 'pump-channel-failed', error: String(e && e.message || e).slice(0, 160) }); }
  try {
    const bk = booksMod.createBooks({ root: ROOT, log: log });
    const r = bk.enqueueWaiting(store, {});
    if (r.capped) log({ event: 'pump-capped', why: r.reason, usedMb: r.usedMb });
    else if (r.added) log({ event: 'pumped-books', count: r.added, jobs: r.jobs });
  } catch (e) { log({ event: 'pump-books-failed', error: String(e && e.message || e).slice(0, 160) }); }
}

/* ---------- الجامع: مرصد بيجيب الفيديوهات والمصادر بنفسه ----------
   دورة كل COLLECT_EVERY_MS، وأي ملف اتجمع بيدخل الطابور كشغلانة ملف جاهزة.
   محمد مالوش دور هنا: مفيش إدخال، ومفيش زرار. */
const COLLECT_EVERY_MS = parseInt(process.env.MARSAD_COLLECT_EVERY_MS || String(10 * 60 * 1000), 10);
/* السحب الذاتي من النت: لو الإعداد قافله، مفيش خلاصات ولا دورات جمع ولا إعادة بذر.
   الشغلانة اللي محمد بيضيفها بنفسه (فيديو/قناة/كتاب) لسه بتشتغل — دي طلبه هو، مش سحب ذاتي. */
const FETCH_ON = process.env.MARSAD_FETCH !== '0';

/* خطوة حقيقية بتتكتب وقت حصولها. الشاشة بتقرا الملف ده وبتقول اسم الخطوة
   والمصدر ووقت بدايتها — مفيش مؤشر بيلف ولا نسبة من الساعة. */
const PROGRESS_FILE = path.join(ROOT, 'progress.json');
function writeProgress(p) {
  try {
    atomic.writeJson(PROGRESS_FILE, Object.assign({ at: new Date().toISOString(), pid: process.pid }, p || {}));
  } catch (e) { /* كتابة الخطوة ممنوع توقف الدورة */ }
}
let lastCollectAt = 0;
async function collectOnce(force) {
  if (!FETCH_ON) { log({ event: 'collect-off', why: 'السحب من النت مقفول من الإعدادات' }); return null; }
  const now = Date.now();
  if (!force && now - lastCollectAt < COLLECT_EVERY_MS) return null;
  lastCollectAt = now;
  try {
    const { createSources } = require('./sources');
    const src = createSources({ root: ROOT, log: log, progress: writeProgress });
    src.seedIfEmpty();
    const sum = await src.cycle({});
    /* الأسباب المجمّعة بتوصل السجل مع نفس سطر الدورة: «فشل 3 (سيرفر: 2 · مهلة: 1)»
       بدل رقم من غير تفسير، ومحمد مايفتحش السجل عشان يعرف نوع العطل. */
    log({ event: 'collect-done', sources: sum.sources || 0, looked: sum.looked || 0, items: sum.items || 0, failed: sum.failed || 0, refused: (sum.refused || []).length, skipped: (sum.skipped || []).length, why: sum.groupWhy || {}, whyText: sum.whyText || '' });
    const queueNow = store.queue();
    sum.collected.forEach(function (c) {
      /* نفس الملف مابيدخلش مرتين: لو فيه شغلانة بنفس الملف أو بنفس الرابط، بنعديها.
         قبل كده كان نفس الميديا بتتحلّل كل دورة كأنها جديدة. */
      const dup = (queueNow.jobs || []).filter(function (j) {
        return (j.source && c.file && path.resolve(j.source) === path.resolve(c.file)) || (c.url && j.sourceUrl === c.url);
      })[0];
      if (dup) { log({ event: 'collected-skip-dup', url: c.url, file: path.basename(c.file), job: dup.id }); return; }
      const j = store.addJob({ kind: 'local-video', source: c.file, collectedFrom: c.url, sourceUrl: c.url });
      log({ event: 'collected-enqueued', job: j.id, file: c.file, bytes: c.bytes });
    });
    /* مستني إمتى: ده رقم محسوب من الفاصل مش من الساعة */
    writeProgress({ phase: 'idle', nextCycleAt: new Date(lastCollectAt + COLLECT_EVERY_MS).toISOString() });
    return sum;
  } catch (e) {
    log({ event: 'collect-failed', error: String(e && e.message || e).slice(0, 200) });
    return null;
  }
}

(async function main() {
  booted = true;                     // من هنا بقى «شغل»، مش «تحميل»
  log({ event: 'worker-started', root: ROOT, once: ONCE, fetch: FETCH_ON });
  pump();
  log({ event: 'worker-loop', phase: 'first' });
  await collectOnce(true);
  for (;;) {
    if (stopping) break;
    /* قراءة الطابور: لو فشلت (قفل/ملف مقفول) بنستنى ونحاول تاني — مش بنموت.
       الشغل اللي في الطابور مش بتاع اللحظة دي، ومش بيتشال مع عملية وقعت. */
    let job = null;
    try {
      job = store.nextJob();
    } catch (e) {
      log({ event: 'queue-read-failed', code: String((e && (e.cause_code || e.code)) || ''), error: String((e && e.message) || e).slice(0, 200) });
      if (ONCE) break;
      await new Promise(function (r) { setTimeout(r, 500); });
      continue;
    }
    if (!job) {
      if (ONCE) break;
      await collectOnce(false);
      await new Promise(function (r) { setTimeout(r, 2000); });
      continue;
    }
    try {
      await processJob(job);
      pump();
    } catch (e) {
      /* تسجيل الفشل نفسه ممكن يفشل (نفس سبب فشل الشغلانة). لازم يبان في السجل
         بكوده ومحاولاته، وممنوع يقتل العملية: الطابور فيه شغل تاني. */
      const code = String((e && (e.cause_code || e.code)) || '');
      const attempts = Number((e && e.attempts) || 0);
      const patch = {
        state: 'failed',
        reason: String((e && e.message) || e).slice(0, 400),
        code: code || undefined,
        attempts: attempts || undefined,
        /* وقت المحاولة بيتكتب مع النتيجة: من غيره الصف بيعرف «فشلت» بس مش
           «امتى»، وده اللي كان بيخلي الشغلانة تبان واقفة من غير وقت. */
        attemptAt: new Date().toISOString()
      };
      let recorded = false;
      try { store.updateJob(job.id, patch); recorded = true; }
      catch (e2) {
        log({
          event: 'job-failed-unrecorded', job: job.id,
          code: String((e2 && (e2.cause_code || e2.code)) || ''),
          error: String((e2 && e2.message) || e2).slice(0, 200),
          why: String((e && e.message) || e).slice(0, 200)
        });
      }
      log({ event: 'job-failed', job: job.id, recorded: recorded, code: code, attempts: attempts, reason: String((e && e.message) || e).slice(0, 300) });
      currentId = null;
      if (ONCE) break;
    }
    if (ONCE) break;
  }
  clearInterval(beat);
  safeBeat('stopped', null);
  dropLock();
  log({ event: 'worker-exited' });
})().catch(function (e) {
  /* نفس الحارس، للـpromise الرئيسي: مفيش موت صامت. */
  crashLog('main', e);
  dropLock();
  process.exit(1);
});
