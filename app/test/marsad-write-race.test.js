/* marsad-write-race.test.js — عمليتين بيكتبوا نفس ملفات الحالة في نفس اللحظة.
   ده مش سيناريو نظري: البرنامج بيضيف شغلانة (queue.json) والعامل بيكتب تحديث في نفس الوقت،
   وكذلك books.json وchannels.json وdiscovery.json.
   الاختبار بيفشل لو:
   ١) شغلانة ضاعت (الطابور أقل من اللي اتضاف).
   ٢) عملية وقعت على ENOENT وقت الـrename.
   ٣) فيه ملفات .tmp مخلّفة (يعني اسم مؤقت واحد بيتنازع عليه اتنين).
   ٤) قفل عالق بيمنع الشغل للأبد. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawn } = require('child_process');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const MAR = PATHS.marsadDir;

/* ١) الطابور: كاتب بيضيف وكاتب بيحدّث في نفس الوقت — نفس سكربت المراجع */
function raceOnce(rounds, jobs) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'race-'));
  const script = path.join(root, 'race.js');
  fs.writeFileSync(script, [
    "'use strict';",
    "const { Store } = require(" + JSON.stringify(path.join(MAR, 'store.js')) + ");",
    "const ROOT = process.argv[2], WHO = process.argv[3], N = Number(process.argv[4] || 200);",
    "const s = new Store(ROOT);",
    "for (let i = 0; i < N; i++) {",
    "  if (WHO === 'adder') s.addJob({ kind: 'local-video', source: '/x/' + i + '.mp4' });",
    "  else { const q = s.queue(); const j = q.jobs[q.jobs.length - 1]; if (j) s.updateJob(j.id, { stage: 'ocr-' + i }); }",
    "}"
  ].join('\n'));
  const a = spawn(process.execPath, [script, root, 'adder', String(jobs)], { stdio: 'ignore' });
  const b = spawn(process.execPath, [script, root, 'worker', String(jobs)], { stdio: 'ignore' });
  let codeA = null, codeB = null;
  a.on('exit', function (c) { codeA = c; });
  b.on('exit', function (c) { codeB = c; });
  /* الانتظار على خروج العمليتين نفسه (حقيقة)، والمهلة حارس للتعليق بس — مش حكم على السرعة.
     الحارس واسع وقابل للضبط: رَنر بطيء بياخد وقت أطول، مش بياخد حكم غلط. */
  const WAIT_MS = Number(process.env.MARSAD_RACE_WAIT_MS || 180000);
  return new Promise(function (resolve) {
    const t0 = Date.now();
    (function wait() {
      if (codeA !== null && codeB !== null) return resolve({ root: root, codeA: codeA, codeB: codeB });
      if (Date.now() - t0 > WAIT_MS) return resolve({ root: root, codeA: codeA, codeB: codeB, timeout: true });
      setTimeout(wait, 20);
    })();
  });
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

(async function () {
  /* الحجم من البيئة، ومطبوع في أول سطر عشان أي حد يشوف إن القيمة اتقرت فعلاً */
  const JOBS = Number(process.env.MARSAD_RACE_JOBS || 250);
  const ROUNDS = Number(process.env.MARSAD_RACE_ROUNDS || 3);
  console.log('marsad-write-race: ' + ROUNDS + ' دورة × ' + JOBS + ' شغلانة');
  for (let round = 1; round <= ROUNDS; round++) {
    const r = await raceOnce(round, JOBS);
    ok(!r.timeout, 'دورة ' + round + ': العملية علّقت (قفل عالق)');
    ok(r.codeA === 0 && r.codeB === 0, 'دورة ' + round + ': عملية وقعت (كود ' + r.codeA + '/' + r.codeB + ')');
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
    "const books = require(" + JSON.stringify(path.join(MAR, 'books.js')) + ");",
    "const ch = require(" + JSON.stringify(path.join(MAR, 'channel.js')) + ");",
    "const disc = require(" + JSON.stringify(path.join(MAR, 'discover.js')) + ");",
    "const atomic = require(" + JSON.stringify(path.join(MAR, 'atomic.js')) + ");",
    "const ROOT = process.argv[2], WHO = process.argv[3], N = Number(process.argv[4]);",
    "const b = books.createBooks({ root: ROOT });",
    "const c = ch.createChannels({ root: ROOT });",
    "const d = disc.createDiscover({ root: ROOT });",
    "for (let i = 0; i < N; i++) {",
    "  if (WHO === 'a') {",
    "    b.register({ url: 'https://lib.example/c', books: [{ url: 'https://lib.example/b' + i + '.pdf', format: 'pdf' }] });",
    "    c.register({ url: 'https://youtube.com/@c', videos: [{ id: 'vid' + i, title: 't' + i, state: 'waiting' }] });",
    "  } else {",
    "    b.markBook('https://lib.example/b' + i + '.pdf', { state: 'done' });",
    "    c.markVideo('vid' + i, { state: 'done' });",
    "    atomic.updateJson(require('path').join(ROOT, 'discovery.json'), { runs: [] }, function (doc) { if (!doc.runs) doc.runs = []; doc.runs.push({ at: 'x', chosen: [] }); });",
    "  }",
    "}"
  ].join('\n'));
  const N2 = Number(process.env.MARSAD_RACE_BOOK_JOBS || 60);
  const p1 = spawn(process.execPath, [script2, root, 'a', String(N2)], { stdio: 'ignore' });
  const p2 = spawn(process.execPath, [script2, root, 'b', String(N2)], { stdio: 'ignore' });
  const codes = await new Promise(function (resolve) {
    let c1 = null, c2 = null;
    p1.on('exit', function (c) { c1 = c; });
    p2.on('exit', function (c) { c2 = c; });
    const t0 = Date.now();
    (function wait() {
      if (c1 !== null && c2 !== null) return resolve([c1, c2]);
      if (Date.now() - t0 > 30000) return resolve([c1, c2]);
      setTimeout(wait, 20);
    })();
  });
  ok(codes[0] === 0 && codes[1] === 0, 'كتب/قنوات: عملية وقعت (' + codes.join('/') + ')');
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
