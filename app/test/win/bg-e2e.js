/* bg-e2e.js — الدليل على إن مرصد بيكمّل والبرنامج مقفول.

   القصة اللي بنختبرها (نفس اللي محمد طلبه بالحرف):
     ١) البرنامج فاتح، فيه شغلانة بتشتغل.
     ٢) النافذة اتقفلت في نص الشغلانة (العملية اللي بتمثل البرنامج اتقتلت).
     ٣) الشغلانة كمّلت وخلصت، والعامل هو هو (نفس الـPID) والقفل معاه.
     ٤) البرنامج فتح تاني → اتصل بالعامل الشغال، ماشغّلش واحد تاني.
     ٥) بعد ما العامل يموت، القفل الميت بيتشال في المرة الجاية.

   الشغلانة حقيقية: كتاب EPUB بيتقدّم من سيرفر محلي، والعامل بينزّله ويقراه ويحكم
   عليه بالبوابة. مفيش أدوات خارجية في المسار ده (لا ffmpeg ولا pdftotext)، عشان
   الاختبار مايفشلش على رانر ناقص الأدوات — وده مش موضوعه.

   الاستخدام: node app/test/win/bg-e2e.js [--books N] [--delay MS]
   بيطبع PASS/FAIL لكل تحقق، وبيرجع 1 لو فيه فشل. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const APP_DIR = path.resolve(__dirname, '..', '..');
const FIXTURE = path.join(APP_DIR, 'test', 'fixtures', 'review', 'ar-book.epub');
const { Store } = require(path.join(APP_DIR, 'marsad', 'store.js'));

let n = 0, fail = 0;
function ok(c, m) { if (c) { n++; console.log('PASS  ' + m); } else { fail++; console.log('FAIL  ' + m); } }
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

function argOf(name, dflt) {
  const i = process.argv.indexOf('--' + name);
  return i > 0 ? process.argv[i + 1] : dflt;
}
const BOOKS = Math.max(1, Number(argOf('books', 3)));
const DELAY = Math.max(0, Number(argOf('delay', 1200)));

function alive(pid) {
  if (!pid) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e && e.code === 'EPERM'; }
}
function readJson(p, dflt) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return dflt; } }

async function waitFor(label, fn, timeoutMs) {
  const t0 = Date.now();
  while (Date.now() - t0 < (timeoutMs || 60000)) {
    let v = null;
    try { v = fn(); } catch (e) { v = null; }
    if (v) return v;
    await sleep(250);
  }
  throw new Error('استنيت كتير من غير نتيجة: ' + label);
}

(async function main() {
  if (!fs.existsSync(FIXTURE)) { console.log('FAIL  مفيش ملف الاختبار ' + FIXTURE); process.exit(1); }
  const epub = fs.readFileSync(FIXTURE);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-bg-e2e-'));
  const userDir = path.join(tmp, 'user');
  const dataRoot = path.join(userDir, 'marsad-data', 'rakza');
  fs.mkdirSync(path.join(userDir, 'marsad'), { recursive: true });
  fs.mkdirSync(dataRoot, { recursive: true });
  fs.writeFileSync(path.join(userDir, 'settings.json'), JSON.stringify({
    marsadBackground: true, marsadStartWithWindows: false, marsadWanted: true
  }, null, 2));

  /* سيرفر محلي: الكتاب بيتقدّم ببطء متعمّد عشان الشغلانة تبقى شغالة لما نقتل النافذة */
  const served = { count: 0 };
  const server = http.createServer(function (req, res) {
    served.count++;
    setTimeout(function () {
      res.writeHead(200, { 'content-type': 'application/epub+zip', 'content-length': String(epub.length) });
      res.end(epub);
    }, DELAY);
  });
  await new Promise(function (r) { server.listen(0, '127.0.0.1', r); });
  const port = server.address().port;

  const store = new Store(dataRoot);
  const jobs = [];
  for (let i = 1; i <= BOOKS; i++) {
    const j = store.addJob({ kind: 'book', sourceUrl: 'http://127.0.0.1:' + port + '/book' + i + '.epub' });
    jobs.push(j.id);
  }
  ok(jobs.length === BOOKS, 'الطابور فيه ' + BOOKS + ' شغلانة حقيقية قبل أي تشغيل');

  const windowScript = path.join(__dirname, 'bg-window.js');
  function openWindow(extra) {
    const child = spawn(process.execPath, [windowScript, userDir, APP_DIR].concat(extra || []), { stdio: ['ignore', 'pipe', 'pipe'] });
    const state = { child: child, out: '', err: '', start: null };
    child.stdout.on('data', function (d) {
      state.out += String(d);
      const m = /WINDOW_START (\{.*\})/.exec(state.out);
      if (m && !state.start) { try { state.start = JSON.parse(m[1]); } catch (e) {} }
    });
    child.stderr.on('data', function (d) { state.err += String(d); });
    return state;
  }

  /* ---------- ١) البرنامج فاتح والشغل شغال ---------- */
  const w1 = openWindow();
  await waitFor('النافذة الأولى تبدأ', function () { return w1.start; }, 60000);
  ok(w1.start.state === 'running' || w1.start.state === 'idle' || w1.start.state === 'stopped',
    'النافذة الأولى بدأت (state=' + w1.start.state + ')');

  const lockPath = path.join(dataRoot, 'worker.lock');
  const lock = await waitFor('العامل ياخد القفل', function () {
    const d = readJson(null, null) || null;
    try { return fs.readFileSync(lockPath, 'utf8').trim(); } catch (e) { return null; }
  }, 60000);
  const workerPid = Number(String(lock).split(':')[0]);
  ok(workerPid > 0 && alive(workerPid), 'العامل شغال فعلاً وله PID (' + workerPid + ') وماسك القفل');

  const running = await waitFor('شغلانة تبقى شغالة', function () {
    const q = store.queue().jobs || [];
    return q.filter(function (j) { return j.state === 'running'; })[0] || null;
  }, 60000);
  ok(!!running, 'شغلانة بقت في حالة «شغالة»: ' + running.id);

  const beat = await waitFor('نبضة', function () {
    const h = readJson(path.join(dataRoot, 'heartbeat.json'), null);
    return h && h.state ? h : null;
  }, 30000);
  ok(!!beat, 'العامل بيسجل نبضة (' + beat.state + ')');

  /* ---------- ٢) النافذة تتقفل في نص الشغلانة ---------- */
  w1.child.kill('SIGKILL');
  await sleep(1500);
  ok(!alive(w1.child.pid), 'النافذة اتقفلت (العملية ' + w1.child.pid + ' خلصت)');
  ok(alive(workerPid), 'العامل عاش بعد ما النافذة قفلت — ده أصل المطلوب');
  const lockAfter = (function () { try { return fs.readFileSync(lockPath, 'utf8').trim(); } catch (e) { return ''; } })();
  ok(Number(String(lockAfter).split(':')[0]) === workerPid, 'القفل لسه مع نفس العامل بعد موت النافذة');

  /* ---------- ٣) الشغلانة تكمّل وتخلص ---------- */
  const done = await waitFor('كل الشغلانات تخلص', function () {
    const q = store.queue().jobs || [];
    const finished = q.filter(function (j) { return j.state === 'done' || j.state === 'awaiting_review'; });
    return finished.length >= BOOKS ? q : null;
  }, 180000);
  ok(true, 'كل ' + BOOKS + ' شغلانة خلصت بعد ما النافذة كانت مقفولة');
  const finishedStates = done.map(function (j) { return j.id + '=' + j.state; }).join(' · ');
  console.log('      الحالات: ' + finishedStates);
  ok(alive(workerPid), 'العامل لسه هو هو (' + workerPid + ') بعد ما خلّص الشغل');
  const bookArtifacts = done.filter(function (j) { return j.artifacts && j.artifacts.gate; });
  ok(bookArtifacts.length === BOOKS, 'كل شغلانة سابت أثر حقيقي (بوابة): ' + bookArtifacts.length + '/' + BOOKS);
  ok(served.count >= BOOKS, 'الكتب اتقدّمت من السيرفر المحلي (' + served.count + ' طلب)');

  /* ---------- ٤) البرنامج يفتح تاني ويتصل ---------- */
  const w2 = openWindow();
  await waitFor('النافذة التانية تبدأ', function () { return w2.start; }, 60000);
  ok(w2.start.attached === true, 'النافذة التانية اتصلت بعامل شغال (attached=true)');
  ok(Number(w2.start.pid) === workerPid, 'نفس العامل بالظبط: ' + w2.start.pid + ' = ' + workerPid);
  const logText = (function () { try { return fs.readFileSync(path.join(dataRoot, 'worker.log'), 'utf8'); } catch (e) { return ''; } })();
  const lockEvents = (logText.match(/worker-lock/g) || []).length;
  ok(lockEvents === 1, 'عامل واحد اتشغّل مرة واحدة بس (worker-lock × ' + lockEvents + ')');
  ok(!/worker-already-running/.test(logText), 'مفيش عامل تاني حاول ياخد القفل وخرج');
  ok(logText.length > 0, 'سجل العامل مكتوب على القرص (worker.log · ' + logText.length + ' حرف)');

  /* ---------- ٥) «اقفل مرصد»: العامل يوقف والقفل يتفك، وبعدها تشغيل جديد ----------
     مسار الإيقاف الحقيقي (SIGTERM → العامل يشيل القفل ويخرج). سيناريو القفل الميت
     (موت مفاجئ) متغطي في marsad-worker-lock.test.js بعمليات حقيقية، ومكانه هناك:
     هنا بنختبر اللي محمد بيعمله بإيده. */
  w2.child.kill('SIGKILL');
  await sleep(500);
  const stopper = spawn(process.execPath, [windowScript, userDir, APP_DIR, '--stop'], { stdio: ['ignore', 'pipe', 'pipe'] });
  const stopRes = await new Promise(function (resolve) {
    let out = '', err = '';
    stopper.stdout.on('data', function (d) { out += String(d); });
    stopper.stderr.on('data', function (d) { err += String(d); });
    stopper.on('exit', function () { resolve({ out: out, err: err }); });
    setTimeout(function () { try { stopper.kill('SIGKILL'); } catch (e) {} resolve({ out: out, err: err }); }, 30000);
  });
  const stopOut = stopRes.out, stopErr = stopRes.err;
  ok(/WINDOW_STOP/.test(stopOut), 'الإيقاف اتنفّذ (' + String(stopOut).trim().slice(0, 80) + ')');
  await sleep(1500);
  /* مش بنسأل «الـPID عايش؟»: على لينكس العملية ممكن تفضل زومبي (الوالد اتقتل قبلها)
     وkill(pid,0) بيقول عليها عايشة. الدليل الحقيقي على إن العامل خرج هو اللي هو
     بيعمله بنفسه: بيسجل stop-requested، بيكتب نبضة stopped، وبيفك القفل. */
  const logAfterStop = (function () { try { return fs.readFileSync(path.join(dataRoot, 'worker.log'), 'utf8'); } catch (e) { return ''; } })();
  /* الإيقاف بيتنفّذ بآلية مختلفة على كل منصة، والنتيجة واحدة: العامل مشي والقفل مشي.
     على لينكس العامل بيستقبل إشارة ويسجّل إنه اتطلب منه يقف. على ويندوز مفيش إشارة
     حقيقية — node بيقتل العملية — فاللي وقّف هو اللي بينضّف ويسجّل. */
  if (process.platform === 'win32') {
    ok(/heartbeat marked stopped|القفل اتشال بيد اللي وقّف/.test(stopErr), 'الإيقاف على ويندوز اتنفّذ بيد اللي وقّف (مفيش إشارة تتبعت للعامل)');
  } else {
    ok(/stop-requested/.test(logAfterStop), 'العامل سجّل إنه اتطلب منه يقف');
  }
  const hbAfter = readJson(path.join(dataRoot, 'heartbeat.json'), {}) || {};
  ok(hbAfter.state === 'stopped', 'النبضة الأخيرة بتقول «واقف» مش «شغال» (' + hbAfter.state + ')');
  const lockGone = (function () { try { return fs.readFileSync(lockPath, 'utf8').trim(); } catch (e) { return ''; } })();
  ok(lockGone === '', 'القفل اتفك بعد الإيقاف — مش محتاج حد يصلّحه بإيده');

  const w3 = openWindow();
  const st3 = await waitFor('النافذة التالتة تبدأ', function () { return w3.start; }, 60000);
  ok(st3.attached !== true, 'النافذة التالتة ماشتغلتش على عامل ميت (attached=' + st3.attached + ')');
  const newPid = await waitFor('عامل جديد ياخد القفل', function () {
    let d = '';
    try { d = fs.readFileSync(lockPath, 'utf8').trim(); } catch (e) { return null; }
    const p = Number(String(d).split(':')[0]);
    return (p && p !== workerPid && alive(p)) ? p : null;
  }, 60000);
  ok(newPid !== workerPid, 'تشغيل جديد = عامل جديد (' + newPid + ') بعد الإيقاف');
  const stillDone = (store.queue().jobs || []).filter(function (j) { return j.state === 'done' || j.state === 'awaiting_review'; }).length;
  ok(stillDone >= BOOKS, 'الشغل اللي خلص فضل مخلص بعد الإيقاف والتشغيل (' + stillDone + '/' + BOOKS + ')');

  /* ---------- تنضيف ---------- */
  w3.child.kill('SIGKILL');
  const stopper2 = spawn(process.execPath, [windowScript, userDir, APP_DIR, '--stop'], { stdio: 'ignore' });
  await new Promise(function (r) { stopper2.on('exit', r); setTimeout(r, 8000); });
  try { process.kill(newPid, 'SIGKILL'); } catch (e) {}
  server.close();

  /* نسخة من الأدلة في مكان معروف عشان الوركفلو يرفعها كأرتيفاكت */
  const outDir = argOf('out', '');
  if (outDir) {
    try {
      fs.mkdirSync(outDir, { recursive: true });
      ['worker.log', 'heartbeat.json', 'queue.json', 'readings.json', 'worker.lock'].forEach(function (f) {
        try { fs.copyFileSync(path.join(dataRoot, f), path.join(outDir, f)); } catch (e) {}
      });
      fs.writeFileSync(path.join(outDir, 'summary.txt'),
        'checks=' + n + ' failed=' + fail + '\n' + 'finished=' + finishedStates + '\n' + 'workerPid=' + workerPid + '\n');
      console.log('      الأدلة اتحفظت في ' + outDir);
    } catch (e) { console.log('      ماقدرتش أحفظ الأدلة: ' + String(e && e.message || e)); }
  }

  console.log('');
  console.log('bg-e2e: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : '') + ' · بيانات الاختبار: ' + tmp);
  process.exit(fail ? 1 : 0);
})().catch(function (e) {
  console.log('FAIL  انفجار: ' + String(e && e.message || e));
  console.log('bg-e2e: ' + n + ' تحقق · فشل ' + (fail + 1));
  process.exit(1);
});
