/* مرصد جوه راكزا — مشرف العملية الخلفية.
   بيشغّل worker كعملية منفصلة، بيراقب نبضته، بيقومه لو وقع، وبيوقفه بنظافة لما البرنامج يقفل.
   لو مرصد مقفولة من الإعدادات، مفيش عملية أصلًا والبرنامج شغال عادي. */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const binsMod = require('./marsad/binaries');
const workerLock = require('./marsad/workerlock');
const launchbg = require('./marsad/launchbg');
const atomic = require('./marsad/atomic');

/* ---------- سياسة إعادة التشغيل: بتحاول تاني، بس بسقف ----------
   قبل كده: ٣ محاولات في ١٠ دقايق وبعدها «وقفت» للأبد. عيب واحد عابر الساعة ٢
   صباحًا كان بيقفل الليلة كلها، ولحد ما حد يدوس «شغّل» مفيش حاجة بتحصل.
   بعد: فوارق متزايدة (١٠ ثواني ← ٣٠ دقيقة)، والسقف ١٢ محاولة في ٣ ساعات.
   السقف مقصود: الحاجة اللي بتحاول للأبد من غير ما تقول إنها بتفشل أسوأ من حاجة
   بتعترف. لما يوصل السقف بيقف ويقولها في سطر واحد، ومحمد بيشوفه في التربيز
   والكارت. ولو العامل عاش مستقر ١٠ دقايق، العدّاد بيترجع صفر.
   الدالة هنا خالصة عشان تتختبر من غير تشغيل عمليات. */
const RESTART_BASE_MS = 10 * 1000;
const RESTART_MAX_MS = 30 * 60 * 1000;
const RESTART_CEILING = 12;                  // ١٢ محاولة في النافذة
const RESTART_WINDOW_MS = 3 * 60 * 60 * 1000; // ٣ ساعات
const STABLE_MS = 10 * 60 * 1000;            // عاش بنبضة ١٠ دقايق = مستقر

function restartDelayMs(n) {
  const k = Math.max(1, Number(n) || 1);
  return Math.min(RESTART_MAX_MS, RESTART_BASE_MS * Math.pow(2, k - 1));
}

/* nextRestart({restarts, windowStart, now}) → {action, restarts, nextRestartAt, delayMs}
   action: 'restart' (ابدأ دلوقتي)، 'wait' (لسه في الفارق)، 'give-up' (السقف). */
function nextRestart(prev, now) {
  const p = prev || {};
  const t = Number(now) || Date.now();
  const windowStart = Number(p.windowStart) || t;
  const inWindow = (t - windowStart) < RESTART_WINDOW_MS;
  const restarts = inWindow ? (Number(p.restarts) || 0) : 0;
  const nextAt = Number(p.nextRestartAt) || 0;
  if (nextAt && t < nextAt) return { action: 'wait', restarts: restarts, nextRestartAt: nextAt, delayMs: nextAt - t, windowStart: inWindow ? windowStart : t };
  if (restarts >= RESTART_CEILING) {
    return { action: 'give-up', restarts: restarts, nextRestartAt: 0, delayMs: 0, windowStart: inWindow ? windowStart : t };
  }
  const n = restarts + 1;
  const delay = restartDelayMs(n);
  return { action: 'restart', restarts: n, nextRestartAt: t + delay, delayMs: delay, windowStart: inWindow ? windowStart : t };
}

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
  let lastStopCleanup = null;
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

  let lastLaunchAt = 0;
  function start() {
    startReadings();
    if (!enabled()) { state = 'off'; log('marsad: مقفولة من الإعدادات'); record('disabled', 'مقفولة من الإعدادات'); return status(); }
    if (!fs.existsSync(workerScript)) { state = 'failed'; lastError = 'worker.js مش موجود'; log('marsad: ' + lastError); return status(); }
    if (child) return status();
    /* حارس التشغيل المتكرر: start() كانت بتولّد عامل جديد كل ما تتنادى وهي مش
       متصلة — و`child` دايمًا null بعد التشغيل، فالحارس ده مكانش موجود. النتيجة
       اللي شفناها في سجله: ٨ عمليات في أقل من ثانية، كل واحدة بتاخد القفل وتقوم
       تموت، والسجل يتملى بدايات. أي نداء تاني خلال ٣ ثواني من تشغيل سابق بيتسجل
       ومابيولّدش عملية — أطول من أي نبضة، وأقصر من دورة الحارس (٥ ثواني). */
    if (Date.now() - lastLaunchAt < 3000) {
      state = 'starting';
      log('marsad: start اتنادى تاني بعد ' + Math.round((Date.now() - lastLaunchAt) / 1000) + ' ث — مفيش تشغيل جديد');
      return status();
    }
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
      const env = workerEnv(binEnv);
      /* العامل بيكتب worker.log بنفسه (وقت حقيقي). الملف ده لستّ الـstdout اللي
         بيلتقطه المشغّل — منفصل عشان السطور ماتتكررش في نفس الملف. */
      const logFile = path.join(dataRoot, 'worker.stdout.log');
      /* ويندوز: العملية بتتولد من WMI (بره شجرة عمليات البرنامج) عن طريق سكربت
         تشغيل بيكتب البيئة وبيحوّل المخرجات لملف سجل. على غير ويندوز (تطوير
         واختبارات): spawn detached مباشرة. مفيش pipes في الحالتين، لأن الـpipe
         بيربط حياة العامل بحياة البرنامج — وده اللي إحنا بنشيله. */
      let launched;
      if (process.platform === 'win32') {
        const runPs1 = path.join(dataRoot, 'run.ps1');
        fs.writeFileSync(runPs1, '\uFEFF' + launchbg.runnerScript({
          nodePath: process.execPath, workerScript: workerScript, role: role, logFile: logFile, env: env
        }), 'utf8');
        launched = launchbg.launchBackground(['powershell.exe', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', runPs1], { workDir: dataRoot, cwd: dataRoot });
      } else {
        launched = launchbg.launchBackground([process.execPath, workerScript, role], { workDir: dataRoot, cwd: path.dirname(workerScript), env: env, logFile: logFile });
      }
      if (!launched || !launched.ok) {
        state = 'failed';
        lastError = 'مش قادر أشغّل العامل: ' + ((launched && launched.error) || '');
        log('marsad: ' + lastError);
        return status();
      }
      startedAt = new Date().toISOString();
      lastLaunchAt = Date.now();
      state = 'running';
      child = null;
      log('marsad: worker launched how=' + launched.how + ' pid=' + (launched.pid || 0) + ' log=' + path.join(dataRoot, 'worker.log'));
      /* على ويندوز، «how=spawn» معناه إن WMI رفض فالعامل اتولد ابن للبرنامج —
         يعني هيموت معاه. لازم تتقال في السجل صريح، لأن العَرَض اللي محمد هيشوفه
         هو «مرصد مش موجود لما فتحت تاني»، والسبب لازم يبقى مكتوب قبل كده. */
      if (process.platform === 'win32' && launched.how === 'spawn') {
        log('marsad: WMI ماشتغلش — العامل اتولد جوه شجرة البرنامج وهيموت معاه. ده سبب «مرصد مش موجود» بعد القفل.');
      }
      watch();
    } catch (e) {
      state = 'failed';
      lastError = String(e && e.message || e);
      log('marsad: فشل التشغيل ' + lastError);
    }
    return status();
  }

  /* الحارس: العامل بقى عملية مستقلة، فمفيش حدث «exit» نسمعه. بنسأل القفل
     والقلب كل ٥ ثواني: موجود؟ تمام. مش موجود؟ نعيد تشغيله — بحد أقصى ٣ مرات في
     ١٠ دقايق، وبعدها نقف ونقول إننا وقفنا. حاجة في الخلفية بتقوم نفسها للأبد
     أسوأ من حاجة بتعترف إنها ماتت. */
  let watchTimer = null;
  let lastRestartAt = 0;
  let nextRestartAt = 0;        // إمتى المحاولة الجاية (بعد الفارق المتزايد)
  let restartWindowStart = 0;   // بداية نافذة السقف
  let stableSince = null;       // من إمتى العامل شغال بنبضة (لتصفير العدّاد)

  /* آخر سطر كتبه العامل. الغرض: إعادة التشغيل نفسها متغطيش سبب الموت.
     لما العامل يموت بعد «بدأ» ويفضل الحارس يعيد تشغيله كل ١٠ ثواني، السجل كان
     بيتملى بدايات وخلاص. السطر ده بيقول: المحاولة رقم كام، وآخر حاجة العامل
     قالها، وهل «بدأ ومقالش نتيجة» (وده بالظبط اللي محمد شافه). */
  /* آخر سطر كتبه العامل. الغرض: إعادة التشغيل نفسها متغطيش سبب الموت.
     بنقرا الملفين: سجل مجلد البيانات (كل حاجة بعد التحميل) وسجل مجلد الدور
     (انفجارات التحميل، اللي بتتكتب جنب role.json لأن العامل لسه مايعرفش مجلد
     البيانات). من غير التاني، «وقع قبل ما يبدأ» بيبان كإنه مافيش سبب. */
  function workerLogFiles() {
    return [path.join(dataRoot, 'worker.log'), path.join(userDir, 'marsad', 'worker.log')];
  }
  function lastWorkerLine() {
    let best = null;
    workerLogFiles().forEach(function (p) {
      try {
        const lines = fs.readFileSync(p, 'utf8').trim().split('\n');
        const o = JSON.parse(lines[lines.length - 1] || '{}');
        const ts = new Date(o.ts || 0).getTime();
        if (!o.event) return;
        if (!best || ts >= best.ts) best = { event: String(o.event || ''), pid: o.pid || 0, ts: o.ts || '', tsMs: ts, error: String(o.error || ''), file: p };
      } catch (e) { /* الملف مش موجود أو مقطوع: بيتعدى */ }
    });
    return best;
  }
  /* سبب الموت بكلام: من آخر سطر، لو السطر نفسه سبب. اللي مش سبب (زي
     worker-started) بيرجع فاضي — مفيش اختراع. */
  function deathReason() {
    const last = lastWorkerLine();
    if (!last) return '';
    if (last.event === 'worker-boot-crash') return 'العامل وقع قبل ما يبدأ: ' + String(last.error || '').slice(0, 140);
    if (last.event === 'worker-crash') return 'العامل وقع وهو شغال: ' + String(last.error || '').slice(0, 140);
    if (last.event === 'stream-write-failed') return 'الكتابة على مخرج العملية فشلت: ' + String(last.error || '').slice(0, 140);
    return '';
  }
  function noteRespawn(n, why) {
    const last = lastWorkerLine();
    const silent = !!(last && last.event === 'worker-started');
    try {
      fs.appendFileSync(path.join(dataRoot, 'worker.log'), JSON.stringify({
        ts: new Date().toISOString(), pid: process.pid, event: 'supervisor-respawn',
        attempt: n, why: why || '', prevEvent: last ? last.event : '', prevPid: last ? last.pid : 0, silent: silent
      }) + '\n');
    } catch (e) {}
    log('marsad: إعادة تشغيل ' + n + ' · آخر سطر من العامل: ' + (last ? last.event + (silent ? ' (بدأ ومقالش نتيجة)' : '') : 'مفيش'));
  }
  function watch() {
    if (watchTimer) return;
    watchTimer = setInterval(function () {
      try {
        if (stopping) return;
        if (state !== 'running' && state !== 'restarting') return;
        const at = attached();
        if (at.running) {
          attachedPid = at.pid;
          if (state === 'restarting') state = 'running';
          /* العامل مستقر؟ ١٠ دقايق بنبضة جديدة = عدّاد المحاولات يرجع صفر. */
          if (!stableSince) stableSince = Date.now();
          if (Date.now() - stableSince >= STABLE_MS && restarts) {
            restarts = 0; nextRestartAt = 0; restartWindowStart = 0;
            record('recovered', 'العامل عاش ' + Math.round(STABLE_MS / 60000) + ' دقيقة — عدّاد المحاولات رجع صفر');
          }
          return;
        }
        stableSince = null;
        const decision = nextRestart({ restarts: restarts, windowStart: restartWindowStart, nextRestartAt: nextRestartAt }, Date.now());
        restarts = decision.restarts;
        restartWindowStart = decision.windowStart;
        nextRestartAt = decision.nextRestartAt;
        if (decision.action === 'wait') {
          state = 'restarting';
          return;
        }
        if (decision.action === 'give-up') {
          state = 'failed';
          /* السقف بيتقال بسطر واحد فيه آخر سبب معروف، ومحمد بيشوفه في التربيز
             والكارت — مفيش إعادة محاولة في السكات. */
          const why = deathReason();
          lastError = 'وقفت بعد ' + RESTART_CEILING + ' محاولة في ' + Math.round(RESTART_WINDOW_MS / 3600000) + ' ساعات' + (why ? ' · ' + why : '');
          record('gave-up', lastError);
          log('marsad: ' + lastError);
          nextRestartAt = 0;
          return;
        }
        state = 'restarting';
        const rWhy = deathReason();
        if (rWhy) lastError = rWhy;
        record('restart', (rWhy || 'العامل مش موجود') + ' · المحاولة ' + restarts + '، الجاية بعد ' + Math.round(decision.delayMs / 1000) + ' ثانية');
        log('marsad: worker is gone, restart ' + restarts + ' of ' + RESTART_CEILING + ' after ' + Math.round(decision.delayMs / 1000) + 's' + (rWhy ? ' · ' + rWhy : ''));
        noteRespawn(restarts, 'watchdog');
        setTimeout(function () { if (!stopping) { state = 'stopped'; start(); } }, Math.min(3000, decision.delayMs));
      } catch (e) {}
    }, 5000);
    if (watchTimer.unref) watchTimer.unref();
  }

  /* العامل الميت مايقدرش يكتب آخر نبضة (ويندوز بيقتله من غير معالج). اللي وقّفه
     بيكتبها بدله — نبضة بتقول «واقف» أصدق من نبضة بتقول «شغال» من عملية مش موجودة. */
  function markStopped(pid) {
    try {
      /* كتابة ذرّية زي كل كاتب تاني للنبضة: التربيز بيقرا الملف ده كل ٣ ثواني،
         وكتابة على الهوا معناها احتمال يقرا نصف ملف. */
      atomic.writeJson(heartbeatPath, { pid: pid || 0, state: 'stopped', job: null, ts: new Date().toISOString() });
      log('marsad: heartbeat marked stopped after killing pid ' + (pid || 0));
    } catch (e) { log('marsad: فشل تسجيل النبضة النهائية ' + String(e && e.message || e)); }
  }

  function stop() {
    stopping = true;
    stopReadings('البرنامج قفل');
    /* العامل ممكن يكون مش ابننا (اتشغّل عند الدخول أو من نسخة سابقة). الإيقاف
       بإيد محمد لازم يوقفه هو كمان، وإلا «قفّل» مايقفّلش حاجة. */
    /* الـPID من القفل وقت الإيقاف كمان: «اقفل مرصد» من نافذة مافتتحتش العامل
       (أو فتحت على عامل من جلسة سابقة) لازم يوقف العامل الشغال فعلاً. */
    let lockPidNow = 0;
    try {
      const l = workerLock.readLock(dataRoot);
      if (l && workerLock.alive(l.pid)) lockPidNow = l.pid;
    } catch (e) { lockPidNow = 0; }
    const pid = child ? child.pid : (attachedPid || lockPidNow);
    let stopCleanup = null;
    if (pid) {
      /* القتل بيتسجل في سجل العامل نفسه. على ويندوز SIGTERM = TerminateProcess،
         فالعامل مابيكتبش ولا سطر — ومن غير السطر ده، «العامل مات» و«إحنا قتلناه»
         بيبانوا نفس الحاجة. */
      try {
        fs.appendFileSync(path.join(dataRoot, 'worker.log'), JSON.stringify({
          ts: new Date().toISOString(), pid: process.pid, event: 'supervisor-kill',
          targetPid: pid, signal: 'SIGTERM', why: 'stop من البرنامج'
        }) + '\n');
      } catch (e) {}
      try { process.kill(pid, 'SIGTERM'); } catch (e) {}
      /* ويندوز ماعندهوش SIGTERM حقيقي: node بيحوّله TerminateProcess، فالعامل بيموت
         من غير ما يشغّل أي معالج — يعني القفل بيفضل مكتوب باسم عملية ميتة. اللي
         بيوقف لازم ينضّف بنفسه، ومحدش تاني هيعملها. على لينكس العامل بينضّف نفسه
         والخطوة دي بتلاقي القفل اتشال خلاص. */
      const releasedNow = (function () {
        try { if (!workerLock.alive(pid)) return workerLock.release(dataRoot, pid); } catch (e) {}
        return false;
      })();
      if (releasedNow) { log('marsad: stop pid=' + pid + ' · القفل اتشال بيد اللي وقّف'); markStopped(pid); }
      else {
        stopCleanup = (async function () {
          const t0 = Date.now();
          while (Date.now() - t0 < 3000 && workerLock.alive(pid)) await new Promise(function (r) { setTimeout(r, 100); });
          let forced = false;
          if (workerLock.alive(pid)) {
            forced = true;
            try { process.kill(pid, 'SIGKILL'); } catch (e) {}
            const t1 = Date.now();
            while (Date.now() - t1 < 2000 && workerLock.alive(pid)) await new Promise(function (r) { setTimeout(r, 100); });
          }
          let removed = false;
          try { if (!workerLock.alive(pid)) removed = workerLock.release(dataRoot, pid); } catch (e) { removed = false; }
          const left = (function () { try { return workerLock.readLock(dataRoot); } catch (e) { return null; } })();
          log('marsad: stop pid=' + pid + (forced ? ' (forced)' : '') + ' · ' +
            (removed ? 'القفل اتشال بيد اللي وقّف' : (left ? 'القفل لسه موجود — هيتشال في أول تشغيل جديد' : 'القفل كان متشال خلاص')));
          if (!workerLock.alive(pid)) markStopped(pid);
        })();
      }
    }
    child = null;
    attachedPid = 0;
    state = 'stopped';
    if (watchTimer) { clearInterval(watchTimer); watchTimer = null; }
    lastStopCleanup = stopCleanup;
    return status();
  }

  function status() {
    const hb = heartbeat();
    /* الحالة لازم تقول الحقيقة، مش آخر حاجة عرفناها: الباراميتر بيتقرا من القفل
       وقت السؤال، لأن العامل عملية مستقلة وممكن يكون اتشغّل أو مات من غير ما
       نسمع حاجة. أيقونة التربيز هتتعرض للحالة دي، فلو كدبت مرة ماحدش هيثق فيها. */
    let lockNow = null;
    try { lockNow = workerLock.readLock(dataRoot); } catch (e) { lockNow = null; }
    const lockPid = (lockNow && workerLock.alive(lockNow.pid)) ? lockNow.pid : 0;
    const livePid = child ? child.pid : (lockPid || attachedPid || 0);
    return {
      enabled: enabled(),
      state: state,
      pid: livePid || null,
      attached: !child && !!livePid,
      restarts: restarts,
      startedAt: startedAt,
      lastError: lastError,
      /* السبب المختصر لوحده (من غير جملة «٣ مرات»): التربيز بيعرض ده، عشان
         الرمز التشخيصي (EPIPE مثلاً) يوصل بدل ما يتقطع في نص جملة طويلة. */
      reason: deathReason(),
      nextRestartAt: nextRestartAt || null,
      restartCeiling: RESTART_CEILING,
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

  /* stopAsync: نفس stop() بس بترجّع وعد بينتهي لما التنضيف يخلص (القفل يتشال أو
     يتأكد إنه مش بتاعنا). الاختبارات والـE2E بيستنوها بدل ما يناموا ويأمّلوا. */
  function stopAsync() {
    stop();
    return lastStopCleanup ? lastStopCleanup.then(function () { return status(); }) : Promise.resolve(status());
  }

  return { start, stop, stopAsync, status, heartbeat, rolePath, dataRoot, readings: readingsSummary, record: record, READING_INTERVAL_MS: READING_INTERVAL_MS };
}

module.exports = {
  createSupervisor,
  nextRestart: nextRestart,
  restartDelayMs: restartDelayMs,
  RESTART_CEILING: RESTART_CEILING,
  RESTART_WINDOW_MS: RESTART_WINDOW_MS,
  RESTART_MAX_MS: RESTART_MAX_MS,
  workerEnvFor: function (base, binEnv, fetchEnabled) { return Object.assign({}, base, binEnv, { ELECTRON_RUN_AS_NODE: '1', MARSAD_FETCH: fetchEnabled === false ? '0' : '1' }); } };
