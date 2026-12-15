/* مرصد جوه راكزا — مشرف العملية الخلفية.
   بيشغّل worker كعملية منفصلة، بيراقب نبضته، بيقومه لو وقع، وبيوقفه بنظافة لما البرنامج يقفل.
   لو مرصد مقفولة من الإعدادات، مفيش عملية أصلًا والبرنامج شغال عادي. */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const binsMod = require('./marsad/binaries');
const workerLock = require('./marsad/workerlock');

function createSupervisor(opts) {
  const app = opts.app;
  const userDir = opts.userDir;
  const log = opts.log || function () {};
  const rolePath = path.join(userDir, 'marsad', 'role.json');
  const dataRoot = path.join(userDir, 'marsad-data', 'rakza');
  const heartbeatPath = path.join(dataRoot, 'heartbeat.json');
  const workerScript = path.join(opts.appDir, 'marsad', 'worker.js');
  /* الأدوات الخارجية: بتتدوّر مرة واحدة، وبتتبعت للعامل في بيئته.
     من غير ده كان التفريغ بيسكت لأنه مش لاقي المحرك. */
  let bins = binsMod.resolve({ appDir: opts.appDir, userDir: userDir, env: process.env, whisperModel: opts.whisperModel });

  /* القيمة بتتقرا وقت التشغيل، مش وقت الإنشاء: زرار «شغّل» وإعادة التشغيل بعد الوقوع
     كانوا بياخدوا قيمة قديمة، فالمرصد يشتغل والسحب مقفول في الإعدادات. */
  function fetchOn() {
    try {
      if (typeof opts.fetchEnabled === 'function') return opts.fetchEnabled() !== false;
      return opts.fetchEnabled !== false;
    } catch (e) { return true; }
  }
  function workerEnv(binEnv) {
    return Object.assign({}, process.env, binEnv, { ELECTRON_RUN_AS_NODE: '1', MARSAD_FETCH: fetchOn() ? '1' : '0' });
  }

  let child = null;
  let attachedPid = 0;      /* عامل شغال مش ابننا: البرنامج فتح على عامل موجود */
  let state = 'stopped';
  let restarts = 0;
  let startedAt = null;
  let lastError = '';
  let stopping = false;

  /* ---------- سجل القراءات: المرصد بيسجّل قراءة حقيقية كل فترة، والقراءة بتتكتب على القرص ----------
     مش «حالة شغال» جوه الذاكرة: القراءة ليها وقت، والكارت بيحسب عمرها. لو العمر أكبر من
     ضعف الفترة، يبقى المرصد مش بيسجل — والكارت بيقول متوقف من إمتى. */
  const READING_INTERVAL_MS = 60 * 1000;      // قراءة كل دقيقة
  const READINGS_KEEP = 720;                  // آخر ١٢ ساعة (٧٢٠ قراءة)
  const readingsPath = path.join(dataRoot, 'readings.json');
  let readingTimer = null;
  let lastReadingAt = null;

  function readReadings() {
    try {
      const r = JSON.parse(fs.readFileSync(readingsPath, 'utf8'));
      return { intervalMs: r.intervalMs || READING_INTERVAL_MS, readings: Array.isArray(r.readings) ? r.readings : [], log: Array.isArray(r.log) ? r.log : [] };
    } catch (e) { return { intervalMs: READING_INTERVAL_MS, readings: [], log: [] }; }
  }

  function writeReadings(doc) {
    try {
      fs.mkdirSync(path.dirname(readingsPath), { recursive: true });
      const tmp = readingsPath + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(doc, null, 1));
      fs.renameSync(tmp, readingsPath);       // كتابة ذرّية
    } catch (e) { log('marsad: فشل تسجيل القراءة ' + String(e && e.message || e)); }
  }

  function record(kind, note) {
    const doc = readReadings();
    const hb = heartbeat();
    const at = new Date().toISOString();
    doc.intervalMs = READING_INTERVAL_MS;
    doc.readings.push({
      ts: at, kind: kind || 'tick', state: state, pid: child ? child.pid : null,
      restarts: restarts, heartbeatAgeMs: hb.ageMs, heartbeatState: hb.state || null,
      note: note || ''
    });
    if (doc.readings.length > READINGS_KEEP) doc.readings = doc.readings.slice(-READINGS_KEEP);
    doc.log.push({ ts: at, event: kind || 'tick', state: state, note: note || '' });
    if (doc.log.length > 200) doc.log = doc.log.slice(-200);
    writeReadings(doc);
    lastReadingAt = at;
    return at;
  }

  function startReadings() {
    if (readingTimer) return;
    record('app-start', 'البرنامج فتح');
    readingTimer = setInterval(function () { record('tick'); }, READING_INTERVAL_MS);
    if (readingTimer.unref) readingTimer.unref();
  }

  function stopReadings(note) {
    if (readingTimer) { clearInterval(readingTimer); readingTimer = null; }
    record('app-stop', note || 'البرنامج قفل');
  }

  function readingsSummary() {
    const doc = readReadings();
    const last = doc.readings.length ? doc.readings[doc.readings.length - 1] : null;
    const ageMs = last ? (Date.now() - new Date(last.ts).getTime()) : null;
    const interval = doc.intervalMs || READING_INTERVAL_MS;
    /* متوقف لو آخر قراءة أقدم من ضعف الفترة — يعني الفترة اللي فاتت ماسجلتش */
    const stalled = ageMs === null ? true : ageMs > interval * 2;
    return {
      intervalMs: interval,
      count: doc.readings.length,
      lastTs: last ? last.ts : null,
      ageMs: ageMs,
      stalled: stalled,
      sinceTs: last ? last.ts : null,
      lastKind: last ? last.kind : null,
      log: doc.log.slice(-10),
      path: readingsPath
    };
  }

  function ensureRole() {
    const dir = path.dirname(rolePath);
    fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(rolePath)) {
      fs.writeFileSync(rolePath, JSON.stringify({
        name: 'rakza',
        storage: '../marsad-data/rakza',
        browserProfile: '../marsad-browser/rakza',
        collectors: ['youtube', 'web', 'books'],
        measures: ['captions', 'transcript', 'scenes', 'ocr', 'motion']
      }, null, 2));
    }
    return rolePath;
  }

  function enabled() {
    try {
      const s = JSON.parse(fs.readFileSync(path.join(userDir, 'settings.json'), 'utf8'));
      return s.marsad !== false;                    // الافتراضي: شغالة. الإعدادات تقدر تقفلها
    } catch (e) { return true; }
  }

  function heartbeat() {
    try {
      const h = JSON.parse(fs.readFileSync(heartbeatPath, 'utf8'));
      const age = Date.now() - new Date(h.ts).getTime();
      return { state: h.state, job: h.job, ageMs: age, fresh: age < 30000 };
    } catch (e) { return { state: 'none', ageMs: null, fresh: false }; }
  }

  /* العامل اللي شغال مش لازم يكون ابننا: في 1.2.53 العامل عملية مستقلة، فالنافذة
     لما تفتح تاني بتلاقيه شغال وبتتصل بيه. ممنوع تشغّل واحد تاني — عاملين على
     طابور واحد بيضيعوا شغل، وده اللي حصل فعلاً في التنازل على الملفات. */
  function attached() {
    let r = { running: false, holder: null };
    try { r = workerLock.running(dataRoot); } catch (e) { r = { running: false, holder: null }; }
    const hb = heartbeat();
    return { running: !!(r && r.running), pid: (r && r.holder && r.holder.pid) || 0, heartbeat: hb, fresh: !!(hb && hb.fresh) };
  }

  function start() {
    startReadings();
    if (!enabled()) { state = 'off'; log('marsad: مقفولة من الإعدادات'); record('disabled', 'مقفولة من الإعدادات'); return status(); }
    if (!fs.existsSync(workerScript)) { state = 'failed'; lastError = 'worker.js مش موجود'; log('marsad: ' + lastError); return status(); }
    if (child) return status();
    const at = attached();
    if (at.running) {
      attachedPid = at.pid;
      state = 'running';
      lastError = '';
      log('marsad: attached to the running worker pid ' + at.pid + ' (heartbeat fresh=' + at.fresh + ')');
      record('attached', 'عامل شغال بالفعل');
      return status();
    }
    stopping = false;
    const role = ensureRole();
    try {
      bins = binsMod.resolve({ appDir: opts.appDir, userDir: userDir, env: process.env, whisperModel: opts.whisperModel });
      const binEnv = binsMod.envFor(bins);
      binEnv.MARSAD_BIN_DIR = path.join(userDir, 'marsad', 'bin');
      child = spawn(process.execPath, [workerScript, role], {
        cwd: path.dirname(workerScript),
        windowsHide: true,
        env: workerEnv(binEnv)
      });
      startedAt = new Date().toISOString();
      state = 'running';
      log('marsad: worker started pid ' + child.pid);
      child.stdout.on('data', function (b) { log('marsad-out: ' + String(b).trim().slice(0, 300)); });
      child.stderr.on('data', function (b) { log('marsad-err: ' + String(b).trim().slice(0, 300)); });
      child.on('exit', function (code, sig) {
        log('marsad: worker exited code=' + code + ' sig=' + sig);
        child = null;
        if (stopping) { state = 'stopped'; return; }
        if (restarts < 3) {
          restarts++;
          state = 'restarting';
          setTimeout(function () { if (!stopping) start(); }, 5000);
        } else {
          state = 'failed';
          lastError = 'وقعت ٣ مرات ورا بعض';
        }
      });
    } catch (e) {
      state = 'failed';
      lastError = String(e && e.message || e);
      log('marsad: فشل التشغيل ' + lastError);
    }
    return status();
  }

  function stop() {
    stopping = true;
    stopReadings('البرنامج قفل');
    /* العامل ممكن يكون مش ابننا (اتشغّل عند الدخول أو من نسخة سابقة). الإيقاف
       بإيد محمد لازم يوقفه هو كمان، وإلا «قفّل» مايقفّلش حاجة. */
    const pid = child ? child.pid : attachedPid;
    if (pid) {
      try { process.kill(pid, 'SIGTERM'); } catch (e) {}
      setTimeout(function () { try { process.kill(pid, 'SIGKILL'); } catch (e) {} }, 3000);
    }
    child = null;
    attachedPid = 0;
    state = 'stopped';
    return status();
  }

  function status() {
    const hb = heartbeat();
    return {
      enabled: enabled(),
      state: state,
      pid: child ? child.pid : (attachedPid || null),
      attached: !child && !!attachedPid,
      restarts: restarts,
      startedAt: startedAt,
      lastError: lastError,
      heartbeat: hb,
      dataRoot: dataRoot,
      tools: {
        ffmpeg: bins.ffmpeg, ffprobe: bins.ffprobe, tesseract: bins.tesseract, pdftotext: bins.pdftotext,
        whisper: bins.whisper, whisperModel: bins.whisperModel,
        ytdlp: bins.ytdlp,
        missing: bins.missing, optionalMissing: bins.optionalMissing || [], canRun: bins.canRun,
        binDir: path.join(userDir, 'marsad', 'bin')
      },
      readings: readingsSummary()
    };
  }

  return { start, stop, status, heartbeat, rolePath, dataRoot, readings: readingsSummary, record: record, READING_INTERVAL_MS: READING_INTERVAL_MS };
}

module.exports = { createSupervisor, workerEnvFor: function (base, binEnv, fetchEnabled) { return Object.assign({}, base, binEnv, { ELECTRON_RUN_AS_NODE: '1', MARSAD_FETCH: fetchEnabled === false ? '0' : '1' }); } };
