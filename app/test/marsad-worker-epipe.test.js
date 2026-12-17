/* marsad-worker-epipe.test.js — العامل مايموتش من كتابة على ماسورة مقفولة.

   من سجل محمد (١٧ ديسمبر، rakza-log-c2d12418.txt): كل بداية للعامل بتقع بـ
   worker-boot-crash / uncaughtException / "EPIPE: broken pipe, write"، والـstack
   بيشاور على worker.js:64 (process.stdout.write جوه log) وقت التحميل. يعني
   العامل بيموت قبل ما ياخد القفل وقبل ما يعمل أي حاجة، والمشرف بيعيد المحاولة
   تلات مرات ويستسلم — فالتربيز يقول «وقعت» والمصادر والطابور مايقولوش حاجة.

   السبب إن الكتابة على ماسورة قفلها اللي شغّل العملية مابتطلعش استثناء متزامن
   (الـtry/catch حوالينها مش بيشوفها)، بتطلع حدث 'error' على الـstream، وNode
   بيرميه uncaughtException ويقتل العملية.

   الاختبار بيشغّل العامل الحقيقي بماسورة stdout مقفولة، وبيتأكد إنه بيكمّل ويكتب
   سجله على الملف. على الكود اللي قبل الإصلاح بيفشل: خروج بكود 1، وسجل البيانات
   مافيهوش worker-exited، وسجل التحميل فيه worker-boot-crash/EPIPE. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const PATHS = require('./_paths');

const WORKER = path.join(PATHS.marsadDir, 'worker.js');
const APP_ROOT = path.join(PATHS.appDir, '..');
const EPIPE_WRAPPER = path.join(APP_ROOT, 'test', 'win', 'worker-epipe-error-wrapper.js');
const CRASH_WRAPPER = path.join(APP_ROOT, 'test', 'win', 'worker-crash-wrapper.js');
const view = require(path.join(PATHS.marsadDir, 'view.js'));
const tray = require(path.join(PATHS.marsadDir, 'tray.js'));

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

function fixture() {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-epipe-'));
  fs.mkdirSync(path.join(t, 'marsad'), { recursive: true });
  fs.mkdirSync(path.join(t, 'marsad-data', 'rakza'), { recursive: true });
  fs.writeFileSync(path.join(t, 'marsad', 'role.json'), JSON.stringify({
    name: 'rakza', storage: '../marsad-data/rakza', browserProfile: '../marsad-browser/rakza',
    collectors: [], measures: []
  }, null, 2));
  return { t: t, root: path.join(t, 'marsad-data', 'rakza'), role: path.join(t, 'marsad', 'role.json'), boot: path.join(t, 'marsad', 'worker.log') };
}
/* العامل في الوضع الدائم (مش once) عشان يفضل عايش لما الغلاف يرمي بعد ٤٠٠ مللي */
function runWrapper(f, wrapper) {
  return new Promise(function (resolve) {
    const c = spawn(process.execPath, [wrapper, f.role], {
      env: Object.assign({}, process.env, { MARSAD_FETCH: '0', MARSAD_BACKOFF_SEC: '0' }),
      stdio: ['ignore', 'ignore', 'ignore']
    });
    const kill = setTimeout(function () { try { c.kill('SIGKILL'); } catch (e) {} }, 8000);
    c.on('exit', function (code, signal) { clearTimeout(kill); resolve({ code: code, signal: signal }); });
  });
}
function events(file) {
  try {
    return fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map(function (l) {
      try { return JSON.parse(l); } catch (e) { return { event: 'unparsed' }; }
    });
  } catch (e) { return []; }
}

/* العامل بماسورة stdout/stderr مقفولة — نفس اللي بيحصل لما اللي شغّله يقفل الطرف التاني */
function runWithClosedStdout(f) {
  return new Promise(function (resolve) {
    const c = spawn(process.execPath, [WORKER, f.role, 'once'], {
      env: Object.assign({}, process.env, { MARSAD_FETCH: '0', MARSAD_BACKOFF_SEC: '0' }),
      stdio: ['ignore', 'pipe', 'pipe']
    });
    /* الطرف اللي بيقرا بيتقفل فورًا: أي كتابة بعد كده = EPIPE */
    try { c.stdout.destroy(); } catch (e) {}
    try { c.stderr.destroy(); } catch (e) {}
    let err = '';
    c.on('error', function (e) { err += String(e && e.message || e); });
    const kill = setTimeout(function () { try { c.kill('SIGKILL'); } catch (e) {} }, 60000);
    c.on('exit', function (code, signal) { clearTimeout(kill); resolve({ code: code, signal: signal, err: err }); });
  });
}

(async function () {
  /* ---------- ١) العامل بيكمّل بماسورة مقفولة ---------- */
  {
    const f = fixture();
    const r = await runWithClosedStdout(f);
    const dataEvents = events(path.join(f.root, 'worker.log')).map(function (o) { return o.event; });
    ok(r.code === 0, 'العامل مات (خروج ' + r.code + (r.signal ? '/' + r.signal : '') + ') لما مخرج العملية اتقفل — ده نفس عيب سجل محمد');
    ok(dataEvents.indexOf('worker-started') >= 0, 'العامل مابدأش: ' + dataEvents.join(','));
    ok(dataEvents.indexOf('worker-exited') >= 0, 'العامل ماخرجش بنظافة — السجل وقف عند: ' + dataEvents.slice(-3).join(','));
    const boot = events(f.boot);
    ok(!boot.some(function (o) { return o.event === 'worker-boot-crash'; }),
      'لسه فيه انفجار تحميل: ' + JSON.stringify(boot.map(function (o) { return o.event + '/' + (o.error || ''); })));
    /* والنبضة النهائية اتكتبت: العملية عاشت لحد الآخر */
    const hb = JSON.parse(fs.readFileSync(path.join(f.root, 'heartbeat.json'), 'utf8'));
    ok(hb.state === 'stopped', 'النبضة النهائية مش «واقف»: ' + hb.state);
    /* والقفل اتشال، يعني العملية خرجت بنفسها مش اتقتلت */
    ok(!fs.existsSync(path.join(f.root, 'worker.lock')), 'القفل اتساب ورا العامل');
  }

  /* ---------- ١ب) عطل حقيقي بكود EPIPE في نص الشغل: ممنوع يتبلع ----------
     المراجع (١٧ ديسمبر) رمى عطل بكود EPIPE بعد ٤٠٠ مللي في عامل شغال، فاتبلع،
     والعامل عاش، والسجل كتب stream-write-failed، والشغلانة فضلت «بتشتغل» للأبد.
     ده بالظبط السكوت اللي الإصلاح ده موجود عشان يمنعه. */
  {
    const f = fixture();
    const r = await runWrapper(f, EPIPE_WRAPPER);
    const dataEvents = events(path.join(f.root, 'worker.log'));
    ok(r.code !== 0 && r.code !== null, 'عطل حقيقي بكود EPIPE اتلغى والعامل عاش (خروج ' + r.code + ')');
    const crash = dataEvents.filter(function (o) { return o.event === 'worker-crash'; })[0];
    ok(!!crash, 'العطل الحقيقي ماتسجلش worker-crash في سجل البيانات: ' + dataEvents.map(function (o) { return o.event; }).join(','));
    ok(crash && /عطل حقيقي/.test(String(crash.error || '')), 'سبب العطل مش مكتوب: ' + (crash && crash.error));
    const boot = events(f.boot);
    ok(!boot.some(function (o) { return o.event === 'worker-boot-crash'; }),
      'عطل في نص الشغل اتكتب «وقع قبل ما يبدأ»: ' + boot.map(function (o) { return o.event; }).join(','));
  }

  /* ---------- ١ج) وعطل عادي في نص الشغل: worker-crash مش worker-boot-crash ---------- */
  {
    const f = fixture();
    const r = await runWrapper(f, CRASH_WRAPPER);
    const dataEvents = events(path.join(f.root, 'worker.log')).map(function (o) { return o.event; });
    ok(dataEvents.indexOf('worker-crash') >= 0, 'عطل الشغل مش في سجل البيانات: ' + dataEvents.join(','));
    const boot = events(f.boot).map(function (o) { return o.event; });
    ok(boot.indexOf('worker-boot-crash') < 0, 'عطل بعد البداية لسه بيتكتب انفجار تحميل: ' + boot.join(','));
    ok(r.code !== 0, 'عامل وقع ورجع بكود صفر');
  }

  /* ---------- ٢) انفجار التحميل بيتقرا من السجل اللي جنب role.json ---------- */
  {
    const f = fixture();
    fs.writeFileSync(f.boot, JSON.stringify({
      ts: new Date().toISOString(), pid: 4242, event: 'worker-boot-crash', kind: 'uncaughtException',
      error: 'EPIPE: broken pipe, write', stack: 'Error: EPIPE: broken pipe, write\n    at log (worker.js:64:24)'
    }) + '\n');
    const w = view.workerState(f.root, { state: 'failed', lastError: '' });
    ok(w.lastEvent === 'worker-boot-crash', 'الشاشة مابتقراش سجل التحميل: ' + w.lastEvent);
    ok(/EPIPE/.test(w.lastCrash), 'سبب الانفجار مش واصل للشاشة: ' + w.lastCrash);
    ok(w.bootLogPath === f.boot, 'مسار سجل التحميل مش اللي الشاشة بتقراه: ' + w.bootLogPath);
    /* والتربيز بيقول السبب مع «وقعت»، مش «وقعت» وبس */
    const t = tray.title({ state: 'failed', reason: 'العامل وقع قبل ما يبدأ: EPIPE: broken pipe, write' });
    ok(/وقعت/.test(t), 'التربيز مابقاش يقول وقعت: ' + t);
    ok(/EPIPE/.test(t), 'الرمز التشخيصي مش في التولتيب: ' + t);
    /* القطع بعلامة «…» مش في نص كلمة، والسبب مابيعيدش كلمة الحالة */
    const long = tray.title({ state: 'failed', reason: 'العامل وقع قبل ما يبدأ: ' + 'x'.repeat(120) });
    ok(/…$/.test(long), 'القطع مش بعلامة «…»: ' + long.slice(-12));
    ok((long.match(/وقعت/g) || []).length === 1, 'كلمة الحالة مكررة جوه السبب: ' + long);
    ok(/السبب/.test(tray.detail({ state: 'failed', reason: 'العامل وقع قبل ما يبدأ: EPIPE' })), 'سطر التفاصيل مافيهوش السبب');
  }

  /* ---------- ٢ب) أكواد الكتابة اللي ليها اسم (قرص مليان/اتصال اتقطع) ---------- */
  {
    const w = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
    ['EPIPE', 'EBADF', 'ECONNRESET', 'ENOSPC', 'EIO'].forEach(function (code) {
      ok(new RegExp(code + ':').test(w), 'الكود ' + code + ' مش معروف في جدول أخطاء الكتابة');
    });
    ok(/stream-write-failed/.test(w), 'فشل الكتابة مش بيتسجل في السجل');
  }

  /* ---------- ٣) المشرف بيقرا السبب من الملفين، مش من ملف واحد ---------- */
  {
    const sup = fs.readFileSync(path.join(PATHS.appDir, 'marsad-supervisor.js'), 'utf8');
    ok(/path\.join\(userDir, 'marsad', 'worker\.log'\)/.test(sup), 'المشرف مابيقراش سجل التحميل (مجلد الدور)');
    ok(/function deathReason\(\)/.test(sup) && /deathReason\(\)/.test(sup.replace('function deathReason()', '')),
      'المشرف مابيستعملش سبب الموت');
    ok(/worker-boot-crash/.test(sup) && /worker-crash/.test(sup), 'أنواع الانفجار مش معروفة للمشرف');
  }

  console.log('marsad-worker-epipe.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
  if (fail) process.exit(1);
})().catch(function (e) { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
