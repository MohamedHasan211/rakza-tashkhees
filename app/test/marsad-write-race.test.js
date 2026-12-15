/* marsad-write-race.test.js — عمليتين بيكتبوا نفس ملفات الحالة في نفس اللحظة.
   ده مش سيناريو نظري: البرنامج بيضيف شغلانة (queue.json) والعامل بيكتب تحديث في نفس الوقت،
   وكذلك books.json وchannels.json وdiscovery.json.

   الاختبار بيفشل لو:
   ١) شغلانة ضاعت (الطابور أقل من اللي اتضاف).
   ٢) عملية وقعت من غير ما تقول ليه.
   ٣) فيه ملفات .tmp مخلّفة (يعني اسم مؤقت واحد بيتنازع عليه اتنين).
   ٤) قفل عالق بيمنع الشغل للأبد.

   قاعدة الاتنين اللي اتعلمناها بالعافية (١٥ ديسمبر ٢٠٢٦، مرتين): العملية الابنة
   ممنوع "تموت" من غير ما تقول السبب. كل ابن بيكتب ملف تقرير بنفسه —
   done-<who>.json أو fail-<who>.json فيه الخطوة اللي وقف عندها والخطأ وكوده —
   والأب بيقرا التقرير ده بدل ما يستنتج من كود الخروج. كود الخروج لوحده كان
   بيطلع «كود 0/1» ومحدش يعرف إذا كانت العملية خلصت ولا وقعت ولا ليه. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const MAR = PATHS.marsadDir;

/* ---------- تشغيل عمليتين وجمع تقريرهما ---------- */
function runPair(script, root, argsA, argsB, waitMs) {
  const kids = {};
  function start(who, args) {
    const errs = [];
    const p = spawn(process.execPath, [script].concat(args), { stdio: ['ignore', 'ignore', 'pipe'] });
    p.stderr.on('data', function (d) { if (errs.length < 60) errs.push(String(d)); });
    p.on('error', function (e) { errs.push('spawn error: ' + String(e && e.message || e)); });
    kids[who] = { proc: p, code: null, signal: null, stderr: errs };
    p.on('exit', function (c, s) { kids[who].code = c; kids[who].signal = s; });
  }
  start('a', argsA);
  start('b', argsB);
  return new Promise(function (resolve) {
    const t0 = Date.now();
    (function wait() {
      if (kids.a.code !== null && kids.b.code !== null) return resolve({ a: kids.a, b: kids.b, timeout: false });
      if (Date.now() - t0 > waitMs) return resolve({ a: kids.a, b: kids.b, timeout: true });
      setTimeout(wait, 20);
    })();
  });
}

function runOne(script, args, waitMs) {
  const errs = [];
  const p = spawn(process.execPath, [script].concat(args), { stdio: ['ignore', 'ignore', 'pipe'] });
  p.stderr.on('data', function (d) { if (errs.length < 60) errs.push(String(d)); });
  const kid = { proc: p, code: null, signal: null, stderr: errs };
  p.on('exit', function (c, s) { kid.code = c; kid.signal = s; });
  return new Promise(function (resolve) {
    const t0 = Date.now();
    (function wait() {
      if (kid.code !== null) return resolve(kid);
      if (Date.now() - t0 > waitMs) return resolve(kid);
      setTimeout(wait, 20);
    })();
  });
}

/* تقرير الابن: اللي كتبه بنفسه، مش استنتاج من كود الخروج */
function readReport(root, who) {
  const out = { done: null, fail: null };
  try { out.done = JSON.parse(fs.readFileSync(path.join(root, 'done-' + who + '.json'), 'utf8')); } catch (e) {}
  try { out.fail = JSON.parse(fs.readFileSync(path.join(root, 'fail-' + who + '.json'), 'utf8')); } catch (e) {}
  return out;
}

function tail(list, lines) {
  const s = (list || []).join('').trim();
  if (!s) return '';
  return s.split('\n').slice(-(lines || 3)).join(' | ').slice(0, 600);
}

/* سطر واحد يوصف الابن: كوده، وتقريره، وآخر سطور stderr. ده اللي بيتطبع في الفشل
   بدل «كود 0/1» اللي ماحدش يقدر يقراه. */
function describe(root, who, kid) {
  const rep = readReport(root, who);
  let s = who + ': كود ' + String(kid.code);
  if (kid.signal) s += ' (إشارة ' + kid.signal + ')';
  if (rep.done) s += ' · خلص ' + rep.done.iterations + ' خطوة';
  if (rep.fail) {
    s += ' · فشل في ' + String(rep.fail.where || '?');
    if (typeof rep.fail.at_i === 'number') s += ' عند الخطوة ' + rep.fail.at_i;
    if (rep.fail.code) s += ' [' + rep.fail.code + ']';
    if (rep.fail.error) s += ': ' + String(rep.fail.error).slice(0, 300);
  }
  if (!rep.done && !rep.fail) s += ' · مكتبش تقرير (وقع قبل ما يكتب حاجة)';
  const e = tail(kid.stderr, 3);
  if (e) s += ' · stderr: ' + e;
  return s;
}

/* السكربت اللي بيتشغّل كعملية ابنة: بيكتب تقريره بنفسه في كل نهاية. */
function childSource(storePath) {
  return [
    "'use strict';",
    "const fs = require('fs'), path = require('path');",
    "const { Store } = require(" + JSON.stringify(storePath) + ");",
    "const ROOT = process.argv[2], WHO = process.argv[3], N = Number(process.argv[4] || 200);",
    "function report(kind, extra) {",
    "  const rec = Object.assign({ who: WHO, pid: process.pid, at: new Date().toISOString() }, extra || {});",
    "  try { fs.writeFileSync(path.join(ROOT, kind + '-' + WHO + '.json'), JSON.stringify(rec) + '\\n'); } catch (e) {}",
    "}",
    "process.on('uncaughtException', function (e) { report('fail', { where: 'uncaught', error: String(e && e.message || e), code: String(e && e.code || '') }); process.exit(3); });",
    "process.on('unhandledRejection', function (e) { report('fail', { where: 'rejection', error: String(e && e.message || e), code: String(e && e.code || '') }); process.exit(3); });",
    "let i = 0;",
    "try {",
    "  const s = new Store(ROOT);",
    "  for (; i < N; i++) {",
    "    if (WHO === 'adder') s.addJob({ kind: 'local-video', source: '/x/' + i + '.mp4' });",
    "    else { const q = s.queue(); const j = q.jobs[q.jobs.length - 1]; if (j) s.updateJob(j.id, { stage: 'ocr-' + i }); }",
    "  }",
    "} catch (e) {",
    "  report('fail', { where: 'loop', at_i: i, error: String(e && e.message || e), code: String(e && e.code || '') });",
    "  process.exit(3);",
    "}",
    "report('done', { iterations: i });",
    "process.exit(0);",
    ''
  ].join('\n');
}

/* ١) الطابور: كاتب بيضيف وكاتب بيحدّث في نفس الوقت — نفس سكربت المراجع */
function raceOnce(jobs) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'race-'));
  const script = path.join(root, 'race.js');
  fs.writeFileSync(script, childSource(path.join(MAR, 'store.js')));
  /* الانتظار على خروج العمليتين نفسه (حقيقة)، والمهلة حارس للتعليق بس — مش حكم على السرعة.
     الحارس واسع وقابل للضبط: رَنر بطيء بياخد وقت أطول، مش بياخد حكم غلط. */
  const WAIT_MS = Number(process.env.MARSAD_RACE_WAIT_MS || 180000);
  return runPair(script, root, [root, 'adder', String(jobs)], [root, 'worker', String(jobs)], WAIT_MS)
    .then(function (r) { r.root = root; return r; });
}

/* ٠) ويندوز: rename/unlink بيفشلوا بـEPERM لو حد فاتح الملف في اللحظة دي (Defender أو قارئ).
   ده الاختبار الحتمي: بيفشل لو الكتابة مارجعتش تحاول، من غير أي توقيت. */
{
  const atomic = require(path.join(MAR, 'atomic.js'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eperm-'));
  const file = path.join(dir, 'queue.json');
  const realRename = fs.renameSync;
  let failures = 2;
  fs.renameSync = function (a, b) {
    if (failures > 0) { failures--; const e = new Error('EPERM: operation not permitted, rename'); e.code = 'EPERM'; throw e; }
    return realRename(a, b);
  };
  try { atomic.writeJson(file, { jobs: [{ id: 'a' }] }); } finally { fs.renameSync = realRename; }
  ok(JSON.parse(fs.readFileSync(file, 'utf8')).jobs.length === 1, 'كتابة على ويندوز ضاعت لما الـrename رجّع EPERM');
  ok(fs.readdirSync(dir).filter(function (f) { return /\.tmp$/.test(f); }).length === 0, 'ملف مؤقت اتساب بعد إعادة المحاولة');
}

/* ٠-ب) التقارير نفسها لازم تشتغل. لو الابن وقع ومكتبش تقريره، الاختبار بيرجع
   للحالة القديمة: «كود 0/1» ومحدش عارف ليه. بنسمّم الجذر (queue.json مجلد، فأي
   كتابة بترمي) ونتأكد إن الابن كتب fail-*.json فيه الخطأ وكوده. */
(async function () {
  const poison = fs.mkdtempSync(path.join(os.tmpdir(), 'race-poison-'));
  fs.mkdirSync(path.join(poison, 'queue.json'));
  const script = path.join(poison, 'race.js');
  fs.writeFileSync(script, childSource(path.join(MAR, 'store.js')));
  const kid = await runOne(script, [poison, 'adder', '3'], 60000);
  const rep = readReport(poison, 'adder');
  ok(!!rep.fail, 'الابن اللي وقع مكتبش تقرير فشل — ساعتها الفشل الحقيقي هيفضل مجهول السبب');
  ok(!!(rep.fail && rep.fail.error), 'تقرير الفشل لازم فيه نص الخطأ (طلع: ' + JSON.stringify(rep.fail && rep.fail.error || null) + ')');
  ok(kid.code === 3, 'الابن اللي بلّغ عن فشله لازم يخرج بكود 3 (طلع ' + kid.code + ')');
  const line = describe(poison, 'adder', kid);
  ok(/فشل في/.test(line) && line.indexOf('كود 3') >= 0, 'وصف الفشل لازم يقول الكود والسبب مع بعض — «' + line.slice(0, 200) + '»');

  /* الحجم من البيئة، ومطبوع في أول سطر عشان أي حد يشوف إن القيمة اتقرت فعلاً */
  const JOBS = Number(process.env.MARSAD_RACE_JOBS || 250);
  const ROUNDS = Number(process.env.MARSAD_RACE_ROUNDS || 3);
  console.log('marsad-write-race: ' + ROUNDS + ' دورة × ' + JOBS + ' شغلانة');
  for (let round = 1; round <= ROUNDS; round++) {
    const r = await raceOnce(JOBS);
    ok(!r.timeout, 'دورة ' + round + ': العملية علّقت (قفل عالق) — ' + describe(r.root, 'adder', r.a) + ' || ' + describe(r.root, 'worker', r.b));
    /* الحكم على تقرير الابن، مش على كود الخروج لوحده: الابن بيقول هو خلص كام خطوة. */
    const ra = readReport(r.root, 'adder'), rb = readReport(r.root, 'worker');
    const bothDone = !!(ra.done && rb.done);
    ok(bothDone && r.a.code === 0 && r.b.code === 0,
      'دورة ' + round + ': عملية وقعت — ' + describe(r.root, 'adder', r.a) + ' || ' + describe(r.root, 'worker', r.b));
    if (bothDone) {
      ok(ra.done.iterations === JOBS && rb.done.iterations === JOBS,
        'دورة ' + round + ': العملية خلصت أقل من المطلوب — ' + ra.done.iterations + '/' + rb.done.iterations + ' من ' + JOBS);
    }
    const q = JSON.parse(fs.readFileSync(path.join(r.root, 'queue.json'), 'utf8'));
    ok(q.jobs.length === JOBS, 'دورة ' + round + ': الطابور فيه ' + q.jobs.length + ' من ' + JOBS + ' — شغلانة ضاعت');
    const leftovers = fs.readdirSync(r.root).filter(function (f) { return /\.tmp$/.test(f); });
    ok(leftovers.length === 0, 'دورة ' + round + ': ملفات مؤقتة مخلّفة: ' + leftovers.join(', '));
    const locks = fs.readdirSync(r.root).filter(function (f) { return /\.lock$/.test(f); });
    ok(locks.length === 0, 'دورة ' + round + ': قفل اتساب: ' + locks.join(', '));
  }

  /* ٢) نفس الحكاية على كتب وقنوات واكتشاف: الكتاب اللي بيتضاف مابيضيعش وسط حالة بتتكتب */
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'race2-'));
  const script2 = path.join(root, 'w.js');
  fs.writeFileSync(script2, [
    "'use strict';",
    "const fs = require('fs'), path = require('path');",
    "const books = require(" + JSON.stringify(path.join(MAR, 'books.js')) + ");",
    "const ch = require(" + JSON.stringify(path.join(MAR, 'channel.js')) + ");",
    "const disc = require(" + JSON.stringify(path.join(MAR, 'discover.js')) + ");",
    "const atomic = require(" + JSON.stringify(path.join(MAR, 'atomic.js')) + ");",
    "const ROOT = process.argv[2], WHO = process.argv[3], N = Number(process.argv[4]);",
    "function report(kind, extra) {",
    "  const rec = Object.assign({ who: WHO, pid: process.pid, at: new Date().toISOString() }, extra || {});",
    "  try { fs.writeFileSync(path.join(ROOT, kind + '-' + WHO + '.json'), JSON.stringify(rec) + '\\n'); } catch (e) {}",
    "}",
    "process.on('uncaughtException', function (e) { report('fail', { where: 'uncaught', error: String(e && e.message || e), code: String(e && e.code || '') }); process.exit(3); });",
    "process.on('unhandledRejection', function (e) { report('fail', { where: 'rejection', error: String(e && e.message || e), code: String(e && e.code || '') }); process.exit(3); });",
    "let i = 0;",
    "try {",
    "  const b = books.createBooks({ root: ROOT });",
    "  const c = ch.createChannels({ root: ROOT });",
    "  const d = disc.createDiscover({ root: ROOT });",
    "  for (; i < N; i++) {",
    "    if (WHO === 'a') {",
    "      b.register({ url: 'https://lib.example/c', books: [{ url: 'https://lib.example/b' + i + '.pdf', format: 'pdf' }] });",
    "      c.register({ url: 'https://youtube.com/@c', videos: [{ id: 'vid' + i, title: 't' + i, state: 'waiting' }] });",
    "    } else {",
    "      b.markBook('https://lib.example/b' + i + '.pdf', { state: 'done' });",
    "      c.markVideo('vid' + i, { state: 'done' });",
    "      atomic.updateJson(path.join(ROOT, 'discovery.json'), { runs: [] }, function (doc) { if (!doc.runs) doc.runs = []; doc.runs.push({ at: 'x', chosen: [] }); });",
    "    }",
    "  }",
    "} catch (e) {",
    "  report('fail', { where: 'loop', at_i: i, error: String(e && e.message || e), code: String(e && e.code || '') });",
    "  process.exit(3);",
    "}",
    "report('done', { iterations: i });",
    "process.exit(0);",
    ''
  ].join('\n'));
  const N2 = Number(process.env.MARSAD_RACE_BOOK_JOBS || 60);
  const p = await runPair(script2, root, [root, 'a', String(N2)], [root, 'b', String(N2)], 120000);
  const qa = readReport(root, 'a'), qb = readReport(root, 'b');
  ok(!p.timeout && qa.done && qb.done && p.a.code === 0 && p.b.code === 0,
    'كتب/قنوات: عملية وقعت — ' + describe(root, 'a', p.a) + ' || ' + describe(root, 'b', p.b));
  const booksDoc = JSON.parse(fs.readFileSync(path.join(root, 'books.json'), 'utf8'));
  const cat = booksDoc.catalogues[0];
  ok(cat.books.length === 60, 'كتب: ' + cat.books.length + ' من ٦٠ — كتاب ضاع');
  const chDoc = JSON.parse(fs.readFileSync(path.join(root, 'channels.json'), 'utf8'));
  ok(chDoc.channels[0].videos.length === 60, 'قنوات: ' + chDoc.channels[0].videos.length + ' من ٦٠ — فيديو ضاع');
  const discDoc = JSON.parse(fs.readFileSync(path.join(root, 'discovery.json'), 'utf8'));
  ok(discDoc.runs.length === 60, 'اكتشاف: ' + discDoc.runs.length + ' من ٦٠ — دورة ضاعت');

  /* ٣) القفل بيحمي الكتابة: قفل قائم بيمنع التاني لحد ما يتشال */
  const lockRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lock-'));
  const file = path.join(lockRoot, 'x.json');
  const atomic = require(path.join(MAR, 'atomic.js'));
  atomic.writeJson(file, { v: 1 });
  const lockPath = file + '.lock';
  fs.writeFileSync(lockPath, 'test');
  const t0 = Date.now();
  const late = setTimeout(function () { fs.unlinkSync(lockPath); }, 300);
  atomic.updateJson(file, { v: 0 }, function (doc) { doc.v = 2; });
  clearTimeout(late);
  ok(Date.now() - t0 >= 250, 'التحديث ماحترمش القفل');
  ok(JSON.parse(fs.readFileSync(file, 'utf8')).v === 2, 'التحديث ماحصلش بعد القفل');
  ok(!fs.existsSync(lockPath), 'القفل مابتشالش');

  /* ٤) اسم مؤقت فريد لكل كتابة (مفيش تنازع على نفس الاسم) */
  const a1 = atomic.tmpName(file), a2 = atomic.tmpName(file);
  ok(a1 !== a2, 'اسمين مؤقتين متطابقين: ' + a1);
  ok(a1.indexOf(String(process.pid)) >= 0, 'الاسم المؤقت مش فيه PID');

  console.log('marsad-write-race.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
  if (fail) process.exit(1);
})();
