/* مرصد — العملية اللي بتشتغل في الباك جراوند.
   بتشتغل لوحدها، بتسجل نبضة، وبتسجل كل مرحلة خلصت. لو اتقفلت أو وقعت، الشغل يكمل من آخر مرحلة.
   التشغيل: node worker.js <مجلد البيانات> [مرة واحدة|دائم] */
'use strict';
const path = require('path');
const { arabicWhy } = require('./why');
const fs = require('fs');
const { Store } = require('./store');
const ing = require('./ingest');
const res = require('./resources');
const collector = require('./collector');

const ARG = process.argv[2] || path.join(process.cwd(), 'marsad-data');
const ONCE = (process.argv[3] || '') === 'once';
const roleMod = require('./role');
const ROLE = /\.json$/.test(ARG) ? roleMod.ensureRoleDirs(roleMod.loadRole(ARG)) : null;
const ROOT = ROLE ? ROLE.root : ARG;
const roleCfg = ROLE || {};
const store = new Store(ROLE || ROLE === null && ARG);
const LIBRARY = ROLE ? ROLE.libraryFile : path.join(ROOT, 'items.json');

let stopping = false;
let currentId = null;

function log(obj) {
  process.stdout.write(JSON.stringify(Object.assign({ ts: new Date().toISOString(), pid: process.pid }, obj)) + '\n');
}

process.on('SIGTERM', function () {
  stopping = true;
  log({ event: 'stop-requested', job: currentId });
  ing.killAll();
  store.heartbeat({ state: 'stopped', job: currentId });
  process.exit(0);
});
process.on('SIGINT', function () { process.emit('SIGTERM'); });

const beat = setInterval(function () {
  if (!stopping) store.heartbeat({ state: currentId ? 'working' : 'idle', job: currentId });
}, 5000);
store.heartbeat({ state: 'idle', job: null });

/* قبل أي مرحلة تقيلة: لو الجهاز مشغول، بنستنى ونبطّأ — ومابنفشلش الشغلانة أبدًا.
   بعد ٦ محاولات بنكمّل بالراحة (عشان الشغل مايتجمدش للأبد) ونسجل إننا كمّلنا تحت حمل. */
async function waitForRoom(label, jobId) {
  const CAP = (roleCfg && roleCfg.dailyCapMinutes) || 180;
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
  const miss = missingTools(job);
  if (miss.length) {
    store.updateJob(job.id, { state: 'failed', reason: toolsMessage(miss, job), stage: 'tools' });
    log({ event: 'job-failed', job: job.id, reason: 'missing-tools', tools: miss });
    currentId = null;
    return;
  }
  store.updateJob(job.id, { state: 'running', stage: job.stage || 'probe', attempts: (job.attempts || 0) + 1 });
  let src = job.source;
  if (job.kind === 'url' && !src) {
    if (!collector.available()) {
      store.updateJob(job.id, { state: 'failed', stage: 'fetch', reason: collector.missingMessage() });
      log({ event: 'job-failed', job: job.id, reason: 'no-ytdlp' });
      currentId = null;
      return;
    }
    store.updateJob(job.id, { state: 'running', stage: 'fetch' });
    try {
      const got = await collector.collect(job.sourceUrl, { destDir: path.join(ROOT, 'media') });
      store.updateJob(job.id, { source: got.file, collected: { file: got.file, bytes: got.bytes, ms: got.ms, at: new Date().toISOString() } });
      job = store.getJob(job.id);
      src = job.source;
      stageDone(job, 'fetch', {});
      job = store.getJob(job.id);
      log({ event: 'collected', job: job.id, bytes: got.bytes, ms: got.ms, file: path.basename(got.file) });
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
  if (capFile) {
    if (!job.done.captions) {
      segs = ing.parseCaptions(capFile);
      fs.writeFileSync(path.join(textDir, 'segments.json'), JSON.stringify(segs, null, 2));
      stageDone(job, 'captions', { captions: capFile, segments: path.join(textDir, 'segments.json') });
      job = store.getJob(job.id);
      log({ event: 'stage', job: job.id, stage: 'captions', file: path.basename(capFile), segments: segs.length, model: 'none' });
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
      log({ event: 'stage', job: job.id, stage: 'transcribe', segments: segs.length, ms: Date.now() - t0 });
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
      store.updateJob(job.id, { note: 'OCR فشل في ' + ocrErrors.length + ' مشهد من ' + limit + ': ' + arabicWhy(ocrErrors[0].why) });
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
  try { registry = JSON.parse(fs.readFileSync(sourcesPath, 'utf8')); } catch (e) { registry = []; }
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
  fs.writeFileSync(sourcesPath, JSON.stringify(registry, null, 2));
  const gatePath = path.join(textDir, 'gate.json');
  fs.writeFileSync(gatePath, JSON.stringify(decisionLog, null, 2));
  /* مسار البوابة لازم يتسجل في الشغلانة نفسها، وإلا شاشة المراجعة مابتلاقيش بنود
     (كانت بتقرا job.artifacts.gate ومحدش بيكتبه، فالشاشة كانت هتفضل فاضية على شغل حقيقي). */
  store.updateJob(job.id, { artifacts: Object.assign({}, job.artifacts, { gate: gatePath }) });
  job = store.getJob(job.id);
  const used = res.noteHeavy(ROOT, (Date.now() - (job.__t0 || Date.now())) / 1000);
  const counts = decisionLog.reduce(function (a, d) { a[d.state] = (a[d.state] || 0) + 1; return a; }, {});
  log({ event: 'gate', job: job.id, counts: counts });
  const needsHim = (counts.escalate || 0) > 0;
  store.updateJob(job.id, { state: needsHim ? 'awaiting_review' : 'done', stage: 'done', reason: '', gate: counts });
  log({ event: 'job-finished', job: job.id, state: needsHim ? 'awaiting_review' : 'done' });
  currentId = null;
}

/* ---------- الجامع: مرصد بيجيب الفيديوهات والمصادر بنفسه ----------
   دورة كل COLLECT_EVERY_MS، وأي ملف اتجمع بيدخل الطابور كشغلانة ملف جاهزة.
   محمد مالوش دور هنا: مفيش إدخال، ومفيش زرار. */
const COLLECT_EVERY_MS = parseInt(process.env.MARSAD_COLLECT_EVERY_MS || String(10 * 60 * 1000), 10);
let lastCollectAt = 0;
async function collectOnce(force) {
  const now = Date.now();
  if (!force && now - lastCollectAt < COLLECT_EVERY_MS) return null;
  lastCollectAt = now;
  try {
    const { createSources } = require('./sources');
    const src = createSources({ root: ROOT, log: log });
    src.seedIfEmpty();
    const sum = await src.cycle({});
    sum.collected.forEach(function (c) {
      const j = store.addJob({ kind: 'local-video', source: c.file, collectedFrom: c.url, sourceUrl: c.url });
      log({ event: 'collected-enqueued', job: j.id, file: c.file, bytes: c.bytes });
    });
    return sum;
  } catch (e) {
    log({ event: 'collect-failed', error: String(e && e.message || e).slice(0, 200) });
    return null;
  }
}

(async function main() {
  log({ event: 'worker-started', root: ROOT, once: ONCE });
  await collectOnce(true);
  for (;;) {
    if (stopping) break;
    const job = store.nextJob();
    if (!job) {
      if (ONCE) break;
      await collectOnce(false);
      await new Promise(function (r) { setTimeout(r, 2000); });
      continue;
    }
    try {
      await processJob(job);
    } catch (e) {
      store.updateJob(job.id, { state: 'failed', reason: String(e && e.message || e).slice(0, 400) });
      log({ event: 'job-failed', job: job.id, reason: String(e && e.message || e).slice(0, 300) });
      currentId = null;
      if (ONCE) break;
    }
    if (ONCE) break;
  }
  clearInterval(beat);
  store.heartbeat({ state: 'stopped', job: null });
  log({ event: 'worker-exited' });
})();
