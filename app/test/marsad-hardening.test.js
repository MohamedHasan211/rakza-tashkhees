/* marsad-hardening.test.js — الإصلاحات اللي المراجع التاني طلبها:
   ١) سقف القرص مايعملش حلقة (كل دورة بتعيد إضافة نفس الكتب).
   ٢) sources.json بيتكتب بقفل ونسخة احتياطية — التلف مايضيّعش سجل الأدلة في السكات.
   ٣) مفتاح السحب من النت بيتقرا وقت التشغيل، مش وقت إنشاء المشرف.
   ٤) القفل بيتشال بس لو لسه بتاع صاحبه.
   ٥) السقف اليومي: يوم محلي، وملف مقطوع مايتحولش لصفر في السكات. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const booksMod = require(path.join(PATHS.marsadDir, 'books.js'));
const atomic = require(path.join(PATHS.marsadDir, 'atomic.js'));
const res = require(path.join(PATHS.marsadDir, 'resources.js'));

/* ١) سقف القرص: مفيش حلقة */
{
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-'));
  fs.mkdirSync(path.join(root, 'media', 'books'), { recursive: true });
  fs.writeFileSync(path.join(root, 'media', 'books', 'big.pdf'), Buffer.alloc(2 * 1024 * 1024));
  const bk = booksMod.createBooks({ root: root, log: function () {} });
  bk.register({ url: 'https://lib.example/c', books: [1, 2, 3, 4, 5].map(function (i) { return { url: 'https://lib.example/b' + i + '.pdf', format: 'pdf' }; }) });
  const jobs = [];
  const store = { addJob: function (j) { jobs.push(j); return { id: 'j' + jobs.length }; }, queue: function () { return { jobs: jobs }; } };
  let capped = 0;
  for (let i = 0; i < 25; i++) { const r = bk.enqueueWaiting(store, { maxMb: 1 }); if (r.capped) capped++; }
  ok(jobs.length === 0, 'سقف القرص لسه بيضيف شغلانات: ' + jobs.length);
  ok(capped === 25, 'السقف مش بيتبلّغ: ' + capped);
  const st = bk.status()[0];
  ok(st.waiting === 0 && st.total === 5, 'الكتب لسه «مستنية» بعد السقف: ' + JSON.stringify({ w: st.waiting, t: st.total }));
  /* ولما المساحة ترجع، الشغل بيكمل من غير ما يضيع */
  fs.unlinkSync(path.join(root, 'media', 'books', 'big.pdf'));
  const after = bk.enqueueWaiting(store, { maxMb: 100 });
  ok(after.added === 2, 'الشغل مارجعش بعد ما المساحة فضيت: ' + after.added);
}

/* ٢) sources.json: تلف = نسخة محفوظة، مش استبدال صامت */
{
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'src-'));
  const file = path.join(root, 'sources.json');
  const torn = '[{"id":"a","url":"https://a.example","text":"دليل';
  fs.writeFileSync(file, torn);
  const r = atomic.readJsonBackup(file, []);
  ok(r.corrupt === true, 'الملف المقطوع ماتعرفش عليه');
  ok(r.backup && fs.existsSync(r.backup), 'مفيش نسخة احتياطية للملف المقطوع');
  ok(fs.readFileSync(r.backup, 'utf8') === torn, 'النسخة الاحتياطية مش زي الأصل');
  ok(Array.isArray(r.doc) && r.doc.length === 0, 'القراءة بعد التلف مش افتراضية');
  const worker = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
  ok(/readJsonBackup\(sourcesPath/.test(worker), 'العامل مابيقراش سجل المصادر بالنسخة الاحتياطية');
  ok(!/writeFileSync\(sourcesPath/.test(worker), 'سجل المصادر لسه بيتكتب بـwriteFileSync');
  ok(/atomic\.writeJson\(sourcesPath/.test(worker), 'سجل المصادر مش بيتكتب بقفل');
}

/* ٣) مفتاح السحب بيتقرا وقت التشغيل */
{
  const sup = require(path.join(PATHS.appDir, 'marsad-supervisor.js'));
  ok(typeof sup.workerEnvFor === 'function', 'مفيش دالة لبيئة العامل');
  ok(sup.workerEnvFor({}, {}, false).MARSAD_FETCH === '0', 'المفتاح المقفول مابيوصلش للعامل');
  ok(sup.workerEnvFor({}, {}, true).MARSAD_FETCH === '1', 'المفتاح المفتوح مابيوصلش للعامل');
  const src = fs.readFileSync(path.join(PATHS.appDir, 'marsad-supervisor.js'), 'utf8');
  ok(/function fetchOn\(\)/.test(src) && /typeof opts\.fetchEnabled === 'function'/.test(src), 'المشرف مابيقراش الإعداد وقت التشغيل');
  /* البيئة لازم تتقرا جوه start() نفسها — مش مرة واحدة وقت إنشاء المشرف،
     وإلا «شغّل» بعد ما السحب يتقفل بيفضل شغال بالسحب مفتوح. */
  const startBody = src.slice(src.indexOf('function start()'), src.indexOf('function stop()'));
  ok(/workerEnv\(binEnv\)/.test(startBody), 'البيئة مش بتتحسب عند كل تشغيل (لازم تكون جوه start)');
  const main = fs.readFileSync(PATHS.mainFile, 'utf8');
  ok(/fetchEnabled: function \(\) \{ return settings\(\)\.marsadFetch !== false; \}/.test(main), 'main مابيبعتش دالة للسحب');
  ok(/ipcMain\.handle\('marsad:start'/.test(main), 'زرار التشغيل مش موجود');
}

/* ٤) القفل بيتشال بس لو بتاعنا */
{
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'own-'));
  const file = path.join(root, 'q.json');
  atomic.writeJson(file, { v: 1 });
  let lockDuring = '';
  atomic.withLock(file, function () {
    lockDuring = file + '.lock';
    fs.writeFileSync(lockDuring, '999:someoneelse');     // حد تاني استولى على القفل
  });
  ok(fs.existsSync(lockDuring), 'القفل اتشال وهو مش بتاعنا');
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  ok(doc.v === 1, 'الكتابة نفسها ضاعت');
}

/* ٥) السقف اليومي */
{
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'use-'));
  const p = path.join(root, 'usage.json');
  fs.writeFileSync(p, '{"day":"2026-12-15","heavySec');
  const u = res.readUsage(root);
  ok(u.corrupt === true, 'الملف المقطوع اتحسب صفر من غير ما يتقال');
  ok(fs.readdirSync(root).some(function (f) { return /corrupt/.test(f); }), 'مفيش نسخة من ملف الاستهلاك المقطوع');
  res.noteHeavy(root, 120);
  const after = res.readUsage(root);
  ok(after.heavySeconds >= 120, 'الوقت ماحصلش بعد الملف المقطوع: ' + after.heavySeconds);
  const d = new Date();
  const pad = function (x) { return (x < 10 ? '0' : '') + x; };
  const localDay = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  ok(after.day === localDay, 'اليوم مش محلي: ' + after.day + ' مش ' + localDay);
  const worker = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
  ok(/res\.noteHeavy\(ROOT, \(Date\.now\(\) - jobT0\) \/ 1000\)/.test(worker), 'وقت الشغلانة مش بيتسجل');
  ok((worker.match(/noteHeavy\(ROOT/g) || []).length >= 2, 'مسار الكتاب مابيسجلش وقته');
}

console.log('marsad-hardening.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);
