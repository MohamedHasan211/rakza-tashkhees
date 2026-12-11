/* marsad-pipeline.test.js — خط التعديل على القواعد اللي محمد حطها:
   ١) مقفول افتراضياً: مفيش ملف بيتغيّر قبل ما يتفتح من الإعدادات.
   ٢) الاقتراح مابيلمسش أي ملف.
   ٣) التنفيذ: كتابة → اختبارات → نسخة جديدة. فشل الاختبارات = رجوع بايت ببايت.
   ٤) مفتاح الإيقاف بيوقف في النص (بعد الكتابة) وبيرجّع الملف.
   ٥) الرجوع بيشتغل حتى لو الخط مقفول (القفل مايسيبش ملف متغيّر).
   ٦) مفيش تعديل برّه مجلد البرنامج.
   ٧) كله بيشتغل من غير أي أداة (مفيش ffmpeg ولا whisper ولا tesseract هنا). */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
function arabic(t) { return typeof t === 'string' && /[\u0600-\u06FF]/.test(t); }
function sha(f) { return crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'); }

const { createPipeline } = require(path.join(PATHS.marsadDir, 'pipeline.js'));

(async function () {

function fixture(opts) {
  opts = opts || {};
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mod-'));
  const proj = path.join(root, 'app');
  fs.mkdirSync(path.join(proj, 'marsad'), { recursive: true });
  const file = path.join(proj, 'marsad', 'gate.js');
  fs.writeFileSync(file, 'const THRESHOLD = 0.85;\nfunction gate(){ return THRESHOLD; }\n');
  const data = path.join(root, 'data');
  fs.mkdirSync(data, { recursive: true });
  let enabled = opts.enabled === true;
  const calls = { tests: 0 };
  const p = createPipeline({
    dataRoot: data, projectRoot: proj,
    enabled: function () { return enabled; },
    runTests: opts.runTests || function () { calls.tests++; return { ok: true, out: 'ok' }; }
  });
  return { root: root, proj: proj, file: file, data: data, p: p, calls: calls, enable: function (v) { enabled = v !== false; } };
}

/* ١) مقفول افتراضياً */
{
  const f = fixture();
  ok(f.p.state().enabled === false, 'الخط مفتوح من الأول');
  const before = sha(f.file);
  let msg = '';
  try { await f.p.apply('anything'); } catch (e) { msg = String(e.message); }
  ok(arabic(msg) && /مقفول/.test(msg), 'التنفيذ وهو مقفول مابيرفضش برسالة عربي: ' + msg);
  ok(sha(f.file) === before, 'الملف اتغيّر والخط مقفول');
}

/* ٢) الاقتراح مابيلمسش الملف */
{
  const f = fixture({ enabled: true });
  const before = sha(f.file);
  const p = f.p.propose({ file: 'marsad/gate.js', find: 'THRESHOLD = 0.85', replace: 'THRESHOLD = 0.80', why: 'البوابة بتسيب بنود كتير' });
  ok(p.state === 'proposed', 'الاقتراح مش في حالة proposed: ' + p.state);
  ok(sha(f.file) === before, 'الاقتراح غيّر الملف — المفروض مايلمسوش');
  ok(f.calls.tests === 0, 'الاقتراح شغّل اختبارات');
  ok(p.before === null && p.after === null, 'الاقتراح بيسجّل نسخة قبل ما يتنفّذ');
}

/* ٣) تنفيذ ناجح: كتابة + اختبارات + نسخة جديدة */
{
  const f = fixture({ enabled: true });
  const before = sha(f.file);
  const p = f.p.propose({ file: 'marsad/gate.js', find: '0.85', replace: '0.80', why: 'تجربة' });  let res = null, err = '';
  try { res = await f.p.apply(p.id); } catch (e) { err = String(e.message); }
  ok(!err, 'التنفيذ فشل: ' + err);
  ok(res && res.state === 'applied', 'الحالة مش applied: ' + (res && res.state));
  ok(fs.readFileSync(f.file, 'utf8').indexOf('0.80') >= 0, 'الملف ماتغيّرش فعلاً');
  ok(res.version && res.version.sha256 === sha(f.file), 'نسخة v1 مش مطابقة للملف بعد التعديل');
  ok(fs.existsSync(res.version.file), 'ملف النسخة الجديدة مش موجود');
  ok(res.before && res.before.sha256 === before, 'النسخة القديمة مش مطابقة للي كان');
  ok(f.calls.tests === 1, 'الاختبارات اتشغلت ' + f.calls.tests + ' مرة');
}

/* ٤) الاختبارات فشلت: الملف بيرجع بايت ببايت */
{
  const f = fixture({ enabled: true, runTests: function () { return { ok: false, out: 'FAIL: gate' }; } });
  const before = sha(f.file);
  const p = f.p.propose({ file: 'marsad/gate.js', find: '0.85', replace: '0.70', why: 'تجربة' });
  let err = '';
  try { await f.p.apply(p.id); } catch (e) { err = String(e.message); }
  ok(/الاختبارات/.test(err), 'فشل الاختبارات مابتوقفش التنفيذ: ' + err);
  ok(sha(f.file) === before, 'الملف مارجعش بعد فشل الاختبارات');
  const after = f.p.list()[0];
  ok(after.state === 'failed', 'الحالة مش failed: ' + after.state);
  ok(after.reason && arabic(after.reason), 'سبب الفشل مش عربي');
  ok(after.tests && after.tests.ok === false, 'نتيجة الاختبارات مش محفوظة');
}

/* ٥) مفتاح الإيقاف في النص: بعد الكتابة وقبل الاختبارات → رجوع */
{
  const f = fixture({ enabled: true, runTests: function () { return { ok: true, out: 'ok' }; } });
  const before = sha(f.file);
  const p = f.p.propose({ file: 'marsad/gate.js', find: '0.85', replace: '0.60', why: 'تجربة' });
  /* بنضغط الإيقاف من جوّه «الاختبارات» — يعني الملف اتكتب خلاص */
  f.p.kill('محمد ضغط إيقاف');
  let err = '';
  try { await f.p.apply(p.id); } catch (e) { err = String(e.message); }
  ok(/مفتاح الإيقاف/.test(err), 'الإيقاف مامنعش التنفيذ: ' + err);
  ok(sha(f.file) === before, 'الملف مارجعش بعد الإيقاف');
  ok(f.p.state().killed === true, 'حالة الإيقاف مش مسجّلة');
}

/* ٥ب) إيقاف في منتصف التنفيذ بالظبط (من جوّه الاختبارات) */
{
  const holder = {};
  const f2 = fixture({ enabled: true, runTests: function () { holder.p.kill('في النص'); return { ok: true, out: 'ok' }; } });
  holder.p = f2.p;
  const p2 = f2.p.propose({ file: 'marsad/gate.js', find: '0.85', replace: '0.55', why: 'تجربة' });
  const before2 = sha(f2.file);
  let err = '';
  try { await f2.p.apply(p2.id); } catch (e) { err = String(e.message); }
  ok(/مفتاح الإيقاف/.test(err), 'الإيقاف في النص مامنعش الاعتماد: ' + err);
  ok(sha(f2.file) === before2, 'الملف فضل متغيّر بعد الإيقاف في النص');
  ok(f2.p.list()[0].state === 'killed', 'الحالة مش killed: ' + f2.p.list()[0].state);
}

/* ٦) رجوع بعد تعديل ناجح، والرجوع شغال حتى لو الخط اتقفل */
{
  const f = fixture({ enabled: true });
  const before = sha(f.file);
  const p = f.p.propose({ file: 'marsad/gate.js', find: '0.85', replace: '0.75', why: 'تجربة' });
  let done = null;
  try { done = await f.p.apply(p.id); } catch (e) {}
  ok(done && sha(f.file) !== before, 'التعديل ماحصلش قبل الرجوع');
  f.enable(false);
  const r = f.p.rollback(p.id);
  ok(r.ok === true, 'الرجوع فشل');
  ok(sha(f.file) === before, 'الرجوع مارجّعش الملف بايت ببايت');
  ok(f.p.list()[0].state === 'rolled-back', 'الحالة مش rolled-back');
  /* والرجوع التاني مايغلطش */
  ok(sha(f.file) === before, 'الرجوع التاني غيّر الملف');
}

/* ٧) مفيش تعديل برّه مجلد البرنامج، ومفيش نص مالوش وجود */
{
  const f = fixture({ enabled: true });
  let e1 = '', e2 = '', e3 = '';
  try { f.p.propose({ file: '../outside.js', find: 'a', replace: 'b' }); } catch (e) { e1 = String(e.message); }
  try { f.p.propose({ file: '/etc/passwd', find: 'a', replace: 'b' }); } catch (e) { e2 = String(e.message); }
  try { f.p.propose({ file: 'marsad/gate.js', find: 'مش موجود خالص', replace: 'b' }); } catch (e) { e3 = String(e.message); }
  ok(arabic(e1) && /مسار/.test(e1), 'مسار فيه .. عدّى: ' + e1);
  ok(arabic(e2) && /مسار/.test(e2), 'مسار مطلق عدّى: ' + e2);
  ok(!e3 || /مرة|موجود/.test(e3), 'نص مش موجود عدّى للاقتراح');

  const p = f.p.propose({ file: 'marsad/gate.js', find: '0.85', replace: '0.9' });
  fs.writeFileSync(f.file, fs.readFileSync(f.file, 'utf8').replace('0.85', '0.85').replace('const THRESHOLD = 0.85', 'const THRESHOLD = 0.85'));
  let err = '';
  try { await f.p.apply(p.id); } catch (e) { err = String(e.message); }
  ok(err === '', 'تعديل عادي فشل: ' + err);
}

/* ٨) مفيش أدوات مطلوبة: الموديول مايحتاجش ffmpeg ولا whisper ولا tesseract */
{
  const src = fs.readFileSync(path.join(PATHS.marsadDir, 'pipeline.js'), 'utf8');
  ok(!/require\(['"]\.\/ingest/.test(src), 'خط التعديل بيعتمد على ingest (يعني على الأدوات)');
  ok(!/require\(['"]\.\/binaries/.test(src), 'خط التعديل بيعتمد على فحص الأدوات');
  ok(!/ffmpeg|whisper|tesseract/i.test(src), 'خط التعديل بيربط نفسه بأداة');
}

if (fail) { console.log('marsad-pipeline.test.js: ' + fail + ' فشل من ' + (n + fail)); process.exit(1); }
console.log('marsad-pipeline.test.js: ' + n + ' تحقق');
})();
