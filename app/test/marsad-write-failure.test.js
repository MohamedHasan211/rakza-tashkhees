/* marsad-write-failure.test.js — الكتابة اللي مابتلاقيش مكان: شغلانة تفشل، مش عملية تموت.
   الخلفية (١٥ ديسمبر ٢٠٢٦): على رانر ويندوز، عملية ابنة في اختبار التنازع وقعت مرتين
   بنفس الأعراض، ومحدش عرف السبب لأن الابن ماكانش بيمسك أي خطأ وstdio كان متبلّع.
   الفرضية من الكود: rename على ويندوز بيفشل بـEPERM/EACCES لما Defender أو قارئ
   يمسك الملف، وميزانية إعادة المحاولة كانت حوالي ١.٢ ثانية، وstore.safeWrite
   مابتمسكش غير رسالة القفل — فأي EPERM كان بيطلع خام ويقتل العملية ومعاها الطابور.

   الاختبار بيفشل لو:
   ١) ميزانية إعادة المحاولة رجعت صغيرة (أقل من ٤ ثواني) أو الخطأ مابقاش يقول
      الملف والكود وعدد المحاولات.
   ٢) فشل الكتابة رجع يطلع بكود خام بدل نوع معروف (EWRITE) وبكود الأصل محفوظ.
   ٣) العامل (worker.js) مات لما كل كتابة فشلت — لازم يفضل عايش ويقول في السجل
      إن الشغلانة فشلت وإن التسجيل نفسه فشل، بكود وسبب. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
const MAR = PATHS.marsadDir;
const atomic = require(path.join(MAR, 'atomic.js'));
const { Store } = require(path.join(MAR, 'store.js'));

/* ---------- ١) ميزانية إعادة المحاولة على ويندوز ---------- */
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wr-budget-'));
  const file = path.join(dir, 'queue.json');
  const realRename = fs.renameSync;
  fs.renameSync = function () { const e = new Error('EPERM: operation not permitted, rename'); e.code = 'EPERM'; throw e; };
  const t0 = Date.now();
  let err = null;
  try { atomic.writeJson(file, { jobs: [] }); } catch (e) { err = e; }
  const ms = Date.now() - t0;
  fs.renameSync = realRename;
  ok(!!err, 'الكتابة اللي مالقيتش مكان لازم ترمي، مش تنجح بالسكوت');
  ok(err && err.code === 'EPERM', 'الكود الأصلي (EPERM) لازم يوصل لللي فوق (طلع ' + (err && err.code) + ')');
  ok(err && Number(err.attempts) === atomic.RENAME_TRIES, 'الخطأ لازم يقول بعد كام محاولة استسلم (طلع ' + (err && err.attempts) + ' من ' + atomic.RENAME_TRIES + ')');
  ok(err && String(err.file || '').indexOf('queue.json') >= 0, 'الخطأ لازم يقول أنهي ملف (طلع ' + (err && err.file) + ')');
  ok(ms >= 3000, 'الميزانية لازم تبقى ثواني مش ثانية (طلعت ' + ms + ' مللي)');
  ok(ms <= 20000, 'ومش دقايق — ده ملف اتقفل لحظة مش قرص وقع (طلعت ' + ms + ' مللي)');
}

/* ---------- ٢) فشل الكتابة بيطلع بنوع معروف، وبكود الأصل ---------- */
function poisonDir() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wr-type-'));
  /* مكان الملف بقى ملف عادي: أي كتابة جواه بتفشل بـENOTDIR على أي نظام */
  fs.writeFileSync(path.join(root, 'sub'), 'x');
  return root;
}
{
  const root = poisonDir();
  const s = new Store(root);
  let err = null;
  try { s.writeJson(path.join(root, 'sub', 'queue.json'), { jobs: [] }); } catch (e) { err = e; }
  ok(!!err, 'الكتابة في مسار مستحيل لازم تفشل');
  ok(err && err.code === 'EWRITE', 'نوع الخطأ لازم يبقى EWRITE مش كود خام (طلع ' + (err && err.code) + ')');
  ok(err && err.cause_code, 'كود الأصل (ENOTDIR/EACCES/EPERM) لازم يبقى محفوظ (طلع ' + (err && err.cause_code) + ')');
  ok(err && /queue\.json/.test(String(err.message)), 'رسالة الخطأ لازم تقول أنهي ملف — «' + String(err && err.message).slice(0, 120) + '»');

  /* نفس الحكاية في مسار التحديث (اللي بيستخدمه العامل والبرنامج) */
  const s2 = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'wr-type2-')));
  s2.queuePath = path.join(root, 'sub', 'queue.json');
  let err2 = null;
  try { s2.updateJob('nope', { stage: 'x' }); } catch (e) { err2 = e; }
  ok(err2 && err2.code === 'EWRITE' && err2.cause_code, 'نفس الحكاية في مسار التحديث (طلع ' + (err2 && err2.code) + '/' + (err2 && err2.cause_code) + ')');
}

/* ---------- ٢-ب) فتح القفل نفسه: EPERM مؤقت على الفتح ---------- */
/* اللي حصل على الرانر: `open 'queue.json.lock' wx` رجع EPERM لأن Defender كان
   فاتح الملف في اللحظة دي، والفتح ماكانش بيعيد المحاولة أصلاً — فميزانية الـrename
   عمرها ما اشتغلت. القفل هو أكتر ملف بيتعمل ويتشال، فهو أول اللي الفاحص بيلمسه. */
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wr-lock-'));
  const file = path.join(dir, 'queue.json');
  const lock = file + '.lock';
  const realOpen = fs.openSync;
  let opens = 0;
  fs.openSync = function (p, flags) {
    if (String(p) === lock && flags === 'wx') {
      opens++;
      if (opens <= 2) { const e = new Error("EPERM: operation not permitted, open '" + p + "'"); e.code = 'EPERM'; throw e; }
    }
    return realOpen.apply(fs, arguments);
  };
  let threw = null;
  try { atomic.writeJson(file, { jobs: [] }); } catch (e) { threw = e; }
  fs.openSync = realOpen;
  ok(!threw, 'EPERM مرتين على فتح القفل لازم يتعدى — الكتابة كانت هتفشل على ويندوز (طلع: ' + (threw && threw.message) + ')');
  ok(opens >= 3, 'الفتح لازم يتعاد بعد الفشلين (طلع ' + opens + ' محاولة)');
  /* لو الكتابة فشلت، مفيش ملف نقراه — بنقول الفشل بدل ما الاختبار يقع بستاكtrace */
  if (!threw) {
    ok(JSON.parse(fs.readFileSync(file, 'utf8')).jobs.length === 0, 'الكتابة اللي نجحت بعد المحاولات لازم تكون وصلت فعلاً');
    ok(fs.readdirSync(dir).filter(function (f) { return /\.tmp$/.test(f); }).length === 0, 'ملف مؤقت اتساب بعد إعادة محاولة الفتح');
    ok(!fs.existsSync(lock), 'قفل اتساب بعد إعادة محاولة الفتح');
  } else {
    ok(false, 'الكتابة ماحصلتش خالص فمفيش ملفات تتفحص — الفتح مابيعيدش المحاولة');
  }
}
{
  /* فشل دائم: لازم يقول الكود والملف والمحاولات، وميسيبش قفل ولا tmp */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wr-lock2-'));
  const file = path.join(dir, 'queue.json');
  const lock = file + '.lock';
  const realOpen = fs.openSync;
  fs.openSync = function (p, flags) {
    if (String(p) === lock) { const e = new Error("EPERM: operation not permitted, open '" + p + "'"); e.code = 'EPERM'; throw e; }
    return realOpen.apply(fs, arguments);
  };
  let err = null;
  try { atomic.writeJson(file, { jobs: [] }); } catch (e) { err = e; }
  fs.openSync = realOpen;
  ok(!!err, 'قفل مابيتفتحش خالص لازم يفشل، مش ينجح بالسكوت');
  ok(err && err.code === 'EPERM', 'الكود الأصلي (EPERM) لازم يوصل (طلع ' + (err && err.code) + ')');
  ok(err && Number(err.attempts) === atomic.RENAME_TRIES, 'الخطأ لازم يقول بعد كام محاولة (طلع ' + (err && err.attempts) + ')');
  ok(err && String(err.file || '').indexOf('.lock') >= 0, 'الخطأ لازم يقول إن الفشل في القفل نفسه (طلع ' + (err && err.file) + ')');
  ok(!fs.existsSync(lock), 'قفل اتعمل بالغلط اتساب');
}
{
  /* EEXIST مش بتتعاد: دي معناها حد تاني ماسك القفل، والاستنى بيحصل فوق */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wr-lock3-'));
  const lock = path.join(dir, 'x.json.lock');
  const realOpen = fs.openSync;
  let calls = 0;
  fs.openSync = function () { calls++; const e = new Error('EEXIST: file already exists'); e.code = 'EEXIST'; throw e; };
  let err = null;
  try { atomic.openLockSync(lock); } catch (e) { err = e; }
  fs.openSync = realOpen;
  ok(err && err.code === 'EEXIST', 'EEXIST لازم تطلع زي ما هي (طلع ' + (err && err.code) + ')');
  ok(calls === 1, 'EEXIST ممنوع تتعاد عليها — ده قفل حد تاني مش فشل مؤقت (طلع ' + calls + ' محاولة)');
}

/* ---------- ٣) العامل بيفضل عايش لما كل كتابة تفشل ---------- */
(async function () {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wr-worker-'));
  fs.writeFileSync(path.join(root, 'queue.json'), JSON.stringify({
    jobs: [{ id: 'j1', kind: 'local-video', source: path.join(root, 'nope.mp4'), state: 'queued', stage: null, attempts: 0, done: {}, artifacts: {} }]
  }) + '\n');
  const poison = path.join(root, 'poison.js');
  fs.writeFileSync(poison, [
    "'use strict';",
    "const fs = require('fs');",
    "const real = fs.writeFileSync;",
    "fs.writeFileSync = function (p, a, b) {",
    "  if (String(p).slice(-4) === '.tmp') { const e = new Error('EACCES: poisoned write'); e.code = 'EACCES'; throw e; }",
    "  return real.call(fs, p, a, b);",
    "};",
    ''
  ].join('\n'));

  const out = [];
  const errs = [];
  const p = spawn(process.execPath, [path.join(MAR, 'worker.js'), root, 'once'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: Object.assign({}, process.env, { NODE_OPTIONS: '--require ' + poison, MARSAD_FETCH: '0' })
  });
  p.stdout.on('data', function (d) { if (out.length < 400) out.push(String(d)); });
  p.stderr.on('data', function (d) { if (errs.length < 100) errs.push(String(d)); });
  const code = await new Promise(function (resolve) {
    let done = null;
    /* المهلة حارس للتعليق بس، وبتتشال أول ما العملية تخرج — من غير كده التايمر
       بيمسك حلقة الأحداث ويخلي الاختبار يستنى التسعين ثانية على الفاضي. */
    const guard = setTimeout(function () {
      if (done === null) { done = 'timeout'; try { p.kill('SIGKILL'); } catch (e) {} resolve('timeout'); }
    }, 90000);
    p.on('exit', function (c) { if (done === null) { done = c; clearTimeout(guard); resolve(c); } });
  });

  const text = out.join('');
  ok(code === 0, 'العامل لازم يخرج 0 لما كل كتابة تفشل — مش يقع (طلع ' + code + (errs.length ? ' · stderr: ' + errs.join('').split('\n').slice(-3).join(' | ').slice(0, 400) : '') + ')');
  ok(/heartbeat-failed/.test(text), 'فشل النبضة لازم يتسجل وميقتلش العامل');
  ok(/job-failed/.test(text) || /job-failed-unrecorded/.test(text), 'فشل الشغلانة لازم يبان في السجل');
  const lines = text.split('\n').filter(function (l) { return l.indexOf('"event"') >= 0; });
  const anyCode = lines.some(function (l) {
    try { const j = JSON.parse(l); return !!(j.code && /EACCES|EPERM|EBUSY|ENOTDIR|EWRITE/.test(String(j.code))); } catch (e) { return false; }
  });
  ok(anyCode, 'السجل لازم يحمل كود السبب (EACCES/EPERM/…) — مش «حاجة فشلت» بس');
  ok(errs.join('').indexOf('Uncaught') < 0 && errs.join('').indexOf('uncaughtException') < 0, 'ممنوع يطلع خطأ غير ممسوك في stderr');

  console.log('marsad-write-failure.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
  if (fail) process.exit(1);
})();
