/* marsad-selfpropose.test.js — مرصد بيقترح على نفسه من دليل في الفيديو:
   ١) مشهد طويل خد عيّنات لون قليلة → اقتراح على ملف حقيقي، بالنص القديم والجديد بالظبط.
   ٢) الاقتراح مابيلمسش أي ملف، وبيتنفّذ بس لما حد يفتح التعديل.
   ٣) مفيش دليل → مفيش اقتراح (مش اقتراح فاضي).
   ٤) النص القديم في الاقتراح موجود فعلاً في الملف — لو الملف اتغيّر، الاختبار بيفشل. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const { createPipeline } = require(path.join(PATHS.marsadDir, 'pipeline.js'));
const SP = require(path.join(PATHS.marsadDir, 'selfpropose.js'));
const APP = PATHS.appDir;

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
  const pipe = createPipeline({ dataRoot: root, projectRoot: APP, enabled: function () { return false; } });
  return { root: root, pipe: pipe };
}
function axesWith(scenes) {
  return { schema: 'rakza-axes/1', source: 'x.mp4', duration: 120, scenes: scenes };
}

/* ١) مشهد طويل بعيّنات قليلة → اقتراح حقيقي */
{
  const f = fixture();
  const axes = axesWith([
    { id: 0, start: 0, end: 85.9, dur: 85.9, axes: { colour: { measured: true, samples: 3, saturationPct: 7.9 } } },
    { id: 1, start: 85.9, end: 87.9, dur: 2, axes: { colour: { measured: true, samples: 3, saturationPct: 2 } } }
  ]);
  const before = fs.readFileSync(path.join(APP, 'marsad', 'analyze.js'), 'utf8');
  const r = SP.proposeFromAnalysis({ pipeline: f.pipe, axes: axes, outliers: { items: [] }, jobId: 'job-1' });
  ok(r.created.length === 1, 'مفيش اقتراح اتكتب: ' + JSON.stringify(r.skipped));
  const p = r.created[0];
  ok(p.state === 'proposed', 'الاقتراح مش في حالة proposed');
  ok(p.file === 'marsad/analyze.js', 'الاقتراح على ملف غلط: ' + p.file);
  ok(p.by.indexOf('مرصد') >= 0, 'الاقتراح مش منسوب لمرصد');
  ok(p.why.indexOf('٨٥.٩') >= 0 && /عيّنات/.test(p.why), 'السبب مابيقولش الرقم: ' + p.why);
  ok(!/[0-9]/.test(p.why), 'أرقام لاتينية في نص الاقتراح: ' + p.why);
  ok(p.evidence && p.evidence.scenes && p.evidence.scenes[0].id === 0, 'الدليل مش محفوظ');
  ok(p.evidence.scenes[0].samples === 3 && p.evidence.scenes[0].dur === 85.9, 'أرقام الدليل غلط');
  /* النص القديم موجود فعلاً في الملف، والجديد بيغيّره */
  const after = fs.readFileSync(path.join(APP, 'marsad', 'analyze.js'), 'utf8');
  ok(before === after, 'الاقتراح غيّر الملف — المفروض مايلمسوش');
  ok(after.split(p.find).length - 1 === 1, 'النص القديم مش موجود مرة واحدة في analyze.js');
  ok(p.replace.indexOf('0.7') >= 0 && p.replace !== p.find, 'النص الجديد مش تغيير حقيقي');
}

/* ٢) مفيش دليل → مفيش اقتراح */
{
  const f = fixture();
  const axes = axesWith([{ id: 0, start: 0, end: 5, dur: 5, axes: { colour: { measured: true, samples: 3, saturationPct: 3 } } }]);
  const r = SP.proposeFromAnalysis({ pipeline: f.pipe, axes: axes, outliers: { items: [] }, jobId: 'job-2' });
  ok(r.created.length === 0, 'اقترح من غير دليل');
  ok(r.skipped.length > 0 && /مفيش دليل/.test(r.skipped[0].why), 'مابيقولش ليه مفيش اقتراح');
}

/* ٣) الاقتراح بيتخزّن على القرص وبيظهر في القايمة */
{
  const f = fixture();
  const axes = axesWith([{ id: 0, start: 0, end: 40, dur: 40, axes: { colour: { measured: true, samples: 2, saturationPct: 1 } } }]);
  SP.proposeFromAnalysis({ pipeline: f.pipe, axes: axes, outliers: { items: [] }, jobId: 'job-3' });
  const list = f.pipe.list();
  ok(list.length === 1 && list[0].state === 'proposed', 'الاقتراح مش على القرص');
}

if (fail) { console.log('marsad-selfpropose.test.js: ' + fail + ' فشل من ' + (n + fail)); process.exit(1); }
console.log('marsad-selfpropose.test.js: ' + n + ' تحقق');
