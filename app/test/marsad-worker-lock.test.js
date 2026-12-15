/* marsad-worker-lock.test.js — عامل واحد بس على نفس مجلد البيانات.

   السبب: العامل بقى (في 1.2.53) عملية مستقلة عن نافذة البرنامج، فبقى ممكن
   يتشغّل مرتين: البرنامج بيفتحه عند الدخول، ومحمد بيدوس «شغّل»، ونسخة قديمة
   لسه عايشة. عاملين على طابور واحد = كتابة فوق كتابة وشغل بيضيع.

   الاختبار بيفشل لو: قفل صاحبه حي اتكسر، أو قفل صاحبه مات مابتشالش، أو
   العامل التاني خرج بكود غير 2، أو القفل فضل بعد خروج العامل. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
const MAR = PATHS.marsadDir;
const WL = require(path.join(MAR, 'workerlock.js'));

function deadPid() {
  const r = spawn.sync ? null : require('child_process').spawnSync(process.execPath, ['-e', '0'], { stdio: 'ignore' });
  return (r && r.pid) || 999999;
}

/* ١) قفل حي مايتكسرش */
{
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wl-live-'));
  const a = WL.take(root, { pid: process.pid, role: 'first' });
  ok(a.ok === true, 'العامل الأول لازم ياخد القفل (طلع ' + (a.code || 'ok') + ')');
  const b = WL.take(root, { pid: process.pid + 100000 });
  ok(b.ok === false && b.code === 'ALREADY_RUNNING', 'قفل صاحبه حي ممنوع يتاخد (طلع ' + b.code + ')');
  ok(b.holder && b.holder.pid === process.pid, 'الرفض لازم يقول مين ماسك القفل (طلع ' + (b.holder && b.holder.pid) + ')');
  ok(WL.running(root).running === true, 'running() لازم تقول فيه عامل حي');
  ok(WL.release(root, process.pid + 100000) === false, 'عامل تاني ممنوع يشيل قفل مش بتاعه');
  ok(WL.running(root).running === true, 'القفل لسه مكانه بعد محاولة شيل غلط');
  ok(WL.release(root, process.pid) === true, 'صاحبه بيشيله');
  ok(WL.running(root).running === false, 'بعد الشيل مفيش عامل');
}

/* ٢) قفل صاحبه مات بيتشال ويتاخد مكانه */
{
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wl-stale-'));
  const dead = deadPid();
  fs.writeFileSync(WL.lockPath(root), dead + ':' + Date.now() + ':gone');
  ok(WL.running(root).running === false, 'قفل صاحبه مات مابيتحسبش عامل حي');
  const got = WL.take(root, { pid: process.pid, role: 'second' });
  ok(got.ok === true, 'قفل صاحبه مات لازم يتاخد (طلع ' + (got.code || 'ok') + ')');
  ok(WL.readLock(root).pid === process.pid, 'الملف بقى فيه PID العامل الجديد');
}

/* ٣) عاملين حقيقيين: التاني بيخرج بكود 2 وبيسيب الأول شغال */
(async function () {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wl-proc-'));
  const worker = path.join(MAR, 'worker.js');
  const env = Object.assign({}, process.env, { MARSAD_FETCH: '0', MARSAD_COLLECT_EVERY_MS: '600000' });

  const first = spawn(process.execPath, [worker, root], { stdio: ['ignore', 'pipe', 'pipe'], env: env });
  const firstOut = [];
  first.stdout.on('data', function (d) { if (firstOut.length < 200) firstOut.push(String(d)); });

  /* بنستنى القفل يظهر — ده الدليل إن العامل الأول بدأ فعلاً */
  const until = Date.now() + 20000;
  while (Date.now() < until && !WL.running(root).running) {
    await new Promise(function (r) { setTimeout(r, 100); });
  }
  ok(WL.running(root).running === true, 'العامل الأول أخد القفل');
  const holderPid = WL.readLock(root) ? WL.readLock(root).pid : 0;
  ok(holderPid === first.pid, 'القفل فيه PID العامل الأول (طلع ' + holderPid + ' والمتوقع ' + first.pid + ')');

  const second = spawn(process.execPath, [worker, root, 'once'], { stdio: ['ignore', 'pipe', 'pipe'], env: env });
  const secondOut = [];
  second.stdout.on('data', function (d) { if (secondOut.length < 200) secondOut.push(String(d)); });
  const secondCode = await new Promise(function (resolve) {
    let done = null;
    const guard = setTimeout(function () { if (done === null) { done = 'timeout'; try { second.kill('SIGKILL'); } catch (e) {} resolve('timeout'); } }, 30000);
    second.on('exit', function (c) { if (done === null) { done = c; clearTimeout(guard); resolve(c); } });
  });
  ok(secondCode === 2, 'العامل التاني لازم يخرج بكود 2 (طلع ' + secondCode + ')');
  ok(/worker-already-running/.test(secondOut.join('')), 'العامل التاني لازم يقول في السجل إن فيه عامل شغال');
  ok(WL.readLock(root) && WL.readLock(root).pid === first.pid, 'القفل فضل مع العامل الأول — التاني مالمسوش');
  ok(first.exitCode === null, 'العامل الأول لسه شغال بعد محاولة التانية');

  /* إيقاف نظيف: القفل بيتشال، ومفيش قفل بيفضل ورا عملية خرجت */
  first.kill('SIGTERM');
  const firstCode = await new Promise(function (resolve) {
    let done = null;
    const guard = setTimeout(function () { if (done === null) { done = 'timeout'; try { first.kill('SIGKILL'); } catch (e) {} resolve('timeout'); } }, 15000);
    first.on('exit', function (c) { if (done === null) { done = c; clearTimeout(guard); resolve(c); } });
  });
  /* على لينكس العامل بيستقبل SIGTERM وبيشيل قفله بنفسه. على ويندوز مفيش SIGTERM
     حقيقي: node بيحوّله TerminateProcess، فالعامل بيموت قبل ما أي معالج يشتغل —
     يعني الطلب ده مستحيل على ويندوز، ومش عيب في العامل. الاختبار بيسأل السؤال
     الصح للمنصة اللي شغال عليها: القفل مش بيمنع التشغيل اللي بعده. */
  if (process.platform === 'win32') {
    console.log('      (ويندوز: مفيش SIGTERM حقيقي — العامل مابينضّفش بنفسه، وده متوقع)');
    ok(WL.running(root).running === false, 'القفل مش محسوب على عامل حي بعد الموت (ويندوز)');
    const taken = WL.take(root, { role: 'test' });
    ok(taken.ok === true, 'عامل جديد بياخد القفل مكان الميت من غير ما يتعلّق');
    WL.release(root, process.pid);
  } else {
    ok(firstCode === 0, 'العامل الأول خرج بنظافة على SIGTERM (طلع ' + firstCode + ')');
    ok(!fs.existsSync(WL.lockPath(root)), 'القفل اتشال بعد خروج العامل');
  }

  /* ٣ب) الإيقاف من البرنامج: اللي بيوقف هو اللي بيضمن إن القفل مشي — على أي منصة.
     ده المسار الحقيقي (اقفل مرصد / اقفل راكزا)، وهو اللي لازم يشتغل على ويندوز. */
  {
    const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wl-stop-'));
    const dataRoot = path.join(userDir, 'marsad-data', 'rakza');
    fs.mkdirSync(path.join(userDir, 'marsad'), { recursive: true });
    fs.mkdirSync(dataRoot, { recursive: true });
    fs.writeFileSync(path.join(userDir, 'settings.json'), JSON.stringify({ marsad: true }));
    const sup = require(path.join(PATHS.appDir, 'marsad-supervisor.js')).createSupervisor({
      app: {}, userDir: userDir, appDir: PATHS.appDir, log: function () {}, fetchEnabled: function () { return false; }
    });
    sup.start();
    await new Promise(function (r) { setTimeout(r, 1200); });
    const held = WL.readLock(dataRoot);
    ok(held && WL.alive(held.pid), 'المشرف شغّل عامل والقفل معاه (' + (held && held.pid) + ')');
    await sup.stopAsync();
    ok(!fs.existsSync(WL.lockPath(dataRoot)), 'بعد الإيقاف مفيش قفل — اللي وقّف نضّف لو العامل ماقدرش');
    ok(WL.running(dataRoot).running === false, 'ومفيش عامل حي محسوب');
    const again = WL.take(dataRoot, { role: 'test' });
    ok(again.ok === true, 'التشغيل اللي بعد الإيقاف مابيتعلّقش على قفل قديم');
    WL.release(dataRoot, process.pid);
    /* النبضة اللي بيكتبها اللي وقّف: لازم تكون JSON سليم بيقول «واقف»، ومكتوبة ذرّياً
       زي كل كاتب تاني — التربيز بيقرا الملف ده كل ٣ ثواني، ونصف ملف = حالة مالهاش معنى. */
    const hbRaw = (function () { try { return fs.readFileSync(path.join(dataRoot, 'heartbeat.json'), 'utf8'); } catch (e) { return ''; } })();
    let hb = null;
    try { hb = JSON.parse(hbRaw); } catch (e) { hb = null; }
    ok(hb && hb.state === 'stopped', 'النبضة النهائية JSON سليم وبيقول واقف (' + String(hbRaw).slice(0, 60) + ')');
    const supSrc = fs.readFileSync(path.join(PATHS.appDir, 'marsad-supervisor.js'), 'utf8');
    ok(/atomic\.writeJson\(heartbeatPath/.test(supSrc), 'النبضة النهائية بتتكتب ذرّياً زي باقي الكتابات');
    ok(!/fs\.writeFileSync\(heartbeatPath/.test(supSrc), 'فيه كاتب للنبضة بيستخدم كتابة على الهوا');
  }

  /* ٣ج) القفل مابيتشالش بإيد حد تاني */
  {
    const root3 = fs.mkdtempSync(path.join(os.tmpdir(), 'wl-foreign-'));
    fs.writeFileSync(WL.lockPath(root3), process.pid + ':' + Date.now() + ':rakza');
    const foreign = WL.release(root3, process.pid + 99999);
    ok(foreign === false, 'حد غريب ماقدرش يشيل القفل');
    ok(WL.readLock(root3) !== null, 'والقفل فضل مكانه');
  }

  /* ٤) النافذة بتتصل بالعامل الشغال ومابتشغّلش واحد تاني */
  {
    const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wl-attach-'));
    const dataRoot = path.join(userDir, 'marsad-data', 'rakza');
    fs.mkdirSync(dataRoot, { recursive: true });
    fs.writeFileSync(path.join(userDir, 'settings.json'), JSON.stringify({ marsad: true }));
    /* عامل «شغال»: قفل بصاحب حي + نبضة جديدة */
    fs.writeFileSync(WL.lockPath(dataRoot), process.pid + ':' + Date.now() + ':rakza');
    fs.writeFileSync(path.join(dataRoot, 'heartbeat.json'), JSON.stringify({ pid: process.pid, state: 'working', job: 'job-x', ts: new Date().toISOString() }));
    const sup = require(path.join(PATHS.appDir, 'marsad-supervisor.js')).createSupervisor({
      app: {}, userDir: userDir, appDir: PATHS.appDir, log: function () {}, fetchEnabled: function () { return false; }
    });
    const st = sup.start();
    ok(st.attached === true, 'النافذة لازم تتصل بالعامل الشغال (attached طلعت ' + st.attached + ')');
    ok(st.pid === process.pid, 'الحالة لازم تعرض PID العامل الشغال (طلعت ' + st.pid + ')');
    ok(st.state === 'running', 'الحالة running مش stopped (طلعت ' + st.state + ')');
    const hb = st.heartbeat || {};
    ok(hb.state === 'working' && hb.job === 'job-x', 'الحالة لازم تعرض الشغلانة الشغالة من النبضة (طلعت ' + hb.job + ')');

    /* قفل صاحبه مات + نبضة قديمة: مفيش اتصال، والشغل بيتشغّل من جديد */
    fs.writeFileSync(WL.lockPath(dataRoot), deadPid() + ':' + Date.now() + ':rakza');
    fs.writeFileSync(path.join(dataRoot, 'heartbeat.json'), JSON.stringify({ pid: deadPid(), state: 'idle', job: null, ts: new Date(Date.now() - 3600000).toISOString() }));
    const sup2 = require(path.join(PATHS.appDir, 'marsad-supervisor.js')).createSupervisor({
      app: {}, userDir: userDir, appDir: PATHS.appDir, log: function () {}, fetchEnabled: function () { return false; }
    });
    const before = sup2.status();
    ok(before.attached !== true, 'قفل صاحبه مات مايتحسبش اتصال (طلعت ' + before.attached + ')');
    const st2 = sup2.start();
    ok(st2.attached !== true, 'قفل صاحبه مات: لازم يشغّل عامل جديد مش يتصل بواحد ميت');
    /* العامل الجديد عملية مستقلة، فالقفل بيظهر بعد لحظة. بنستنى القفل بدل ما
       نفترض إن الـPID جاهز في نفس اللحظة. */
    const until2 = Date.now() + 20000;
    while (Date.now() < until2 && !WL.running(dataRoot).running) {
      await new Promise(function (r) { setTimeout(r, 100); });
    }
    const fresh = WL.readLock(dataRoot);
    ok(fresh && fresh.pid && fresh.pid !== process.pid, 'العامل الجديد أخد القفل بـPID مختلف (طلع ' + (fresh && fresh.pid) + ')');
    ok(sup2.status().pid === (fresh && fresh.pid), 'الحالة بتعرض PID العامل من القفل (طلعت ' + sup2.status().pid + ')');
    sup2.stop();
  }

  /* ٥) مفيش تكرار: القفل بيتشال مرة واحدة في نهاية الحلقة */
{
  const worker = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
  const dupes = worker.match(/dropLock\(\);\s*\n\s*dropLock\(\);/g) || [];
  ok(dupes.length === 0, 'فيه dropLock متكرر ورا بعضه (' + dupes.length + ') — دمج يدوي، بيتشال');
  const calls = (worker.match(/^\s*dropLock\(\);/gm) || []).length;
  ok(calls >= 1, 'مفيش dropLock خالص في العامل');
}

console.log('marsad-worker-lock.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
  if (fail) process.exit(1);
})();
