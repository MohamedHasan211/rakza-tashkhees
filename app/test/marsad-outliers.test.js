/* marsad-outliers.test.js — طبقة ٢: الشواذ داخل الفيديو، كحقائق وبأرقام.
   القواعد: كل بند بيقول الرقم والوسيط والفرق · مفيش «مشكلة» ولا «ميزة» في النص ·
   اللي مش مقاس بيتكتب «مش مقاس» بالسبب · مفيش اختراع لو مفيش بيانات. */
'use strict';
const PATHS = require('./_paths');
const path = require('path');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
const O = require(path.join(PATHS.marsadDir, 'outliers.js'));

function axes(scenes, extra) {
  return Object.assign({
    schema: 'rakza-axes/1', source: 'x.mp4', duration: 60,
    scenes: scenes.map(function (s, i) {
      return Object.assign({ id: i, start: i * 10, end: i * 10 + 10, dur: 10, axes: {} }, s);
    }),
    axes: { transitions: { measured: true, cuts: 3 } }
  }, extra || {});
}

/* ١) حركة ٣× الوسيط */
{
  const a = axes([
    { axes: { motionAvg: 1 } }, { axes: { motionAvg: 1 } }, { axes: { motionAvg: 1 } }, { axes: { motionAvg: 4 } }
  ]);
  const r = O.findOutliers(a);
  const hit = r.items.filter(function (i) { return i.kind === 'high-motion'; });
  ok(hit.length === 1, 'مش لاقي المشهد السريع: ' + hit.length);
  ok(hit[0].scene === 3, 'المشهد الغلط: ' + hit[0].scene);
  ok(hit[0].ratio === 4, 'النسبة غلط: ' + hit[0].ratio);
  ok(/٤/.test(hit[0].fact) && /وسيط/.test(hit[0].fact), 'البند مابيقولش الرقم والوسيط: ' + hit[0].fact);
  ok(r.medians.motion === 1, 'الوسيط غلط: ' + r.medians.motion);
}

/* ٢) مشهد من غير كلام ومن غير نص */
{
  const a = axes([{ axes: { motionAvg: 1 } }, { axes: { motionAvg: 1 } }]);
  const tl = [{ id: 0, transcript: 'كلام عادي هنا في المشهد الأول', ocr: '' }, { id: 1, transcript: '', ocr: '' }];
  const r = O.findOutliers(a, { timelineScenes: tl });
  const hit = r.items.filter(function (i) { return i.kind === 'empty-scene'; });
  ok(hit.length === 1 && hit[0].scene === 1, 'مشهد فاضي مش متلاقي');
  ok(/من غير كلام/.test(hit[0].fact), 'البند مش بيوصف الحقيقة: ' + hit[0].fact);
}

/* ٣) مفيش تفريغ خالص: مفيش حكم على «مشهد فاضي» */
{
  const a = axes([{ axes: { motionAvg: 1 } }]);
  const r = O.findOutliers(a, {});
  ok(r.items.filter(function (i) { return i.kind === 'empty-scene'; }).length === 0, 'حكم على مشهد فاضي من غير بيانات نص');
  ok(r.notMeasured.some(function (x) { return /الكلام والنص/.test(x.what); }), 'مفيش «مش مقاس» للكلام');
}

/* ٤) جملة متكررة */
{
  const a = axes([{ axes: {} }, { axes: {} }, { axes: {} }]);
  const tl = [
    { id: 0, transcript: 'احنا بنشتغل على التصميم كل يوم الصبح', ocr: '' },
    { id: 1, transcript: 'كلام مختلف تماماً عن اللي قبله هنا', ocr: '' },
    { id: 2, transcript: 'احنا بنشتغل على التصميم كل يوم الصبح', ocr: '' }
  ];
  const r = O.findOutliers(a, { timelineScenes: tl });
  const hit = r.items.filter(function (i) { return i.kind === 'repeated-sentence'; });
  ok(hit.length === 1, 'التكرار مش متلاقي: ' + hit.length);
  ok(hit[0].scenes.join(',') === '0,2', 'المشاهد المتكررة غلط: ' + hit[0].scenes);
}

/* ٥) فجوة تغطية */
{
  const a = axes([{ axes: {} }]);
  const r = O.findOutliers(a, { coverageGap: -0.4 });
  ok(r.items.some(function (i) { return i.kind === 'coverage-gap'; }), 'الفجوة مش متلاقية');
}

/* ٦) إضاءة وحِدّة وتشبّع خارج النطاق */
{
  const a = axes([
    { axes: { image: { brightness: 100, sharpnessEdge: 10 }, colour: { saturationPct: 10 } } },
    { axes: { image: { brightness: 100, sharpnessEdge: 10 }, colour: { saturationPct: 10 } } },
    { axes: { image: { brightness: 20, sharpnessEdge: 2 }, colour: { saturationPct: 1 } } }
  ]);
  const r = O.findOutliers(a);
  const kinds = r.items.map(function (i) { return i.kind; });
  ok(kinds.indexOf('dark-scene') >= 0, 'المشهد الغامق مش متلاقي: ' + kinds.join(','));
  ok(kinds.indexOf('soft-scene') >= 0, 'المشهد الناعم مش متلاقي');
  ok(kinds.indexOf('flat-colour') >= 0, 'المشهد الباهت مش متلاقي');
}

/* ٧) مفيش «مشكلة» ولا «ميزة» ولا حكم فني في أي نص */
{
  const a = axes([{ axes: { motionAvg: 1 } }, { axes: { motionAvg: 9, image: { brightness: 10 } } }]);
  const r = O.findOutliers(a, { timelineScenes: [{ id: 0, transcript: '', ocr: '' }] });
  const all = JSON.stringify(r);
  ok(!/مشكلة|ميزة|سيء|حلو|ممتاز|فاشل/.test(all), 'فيه حكم فني في المخرجات: ' + all.slice(0, 200));
  ok(r.schema === 'rakza-outliers/1', 'السكيما مش موجودة');
  ok(r.items.every(function (i) { return i.fact && i.fact.length > 8; }), 'بند من غير وصف');
}

/* ٨) تعارض النص مع الكلام: «مش مقاس» مش تخمين */
{
  const a = axes([{ axes: {} }]);
  const r = O.findOutliers(a, { timelineScenes: [{ id: 0, transcript: 'كلام', ocr: 'نص' }] });
  ok(r.notMeasured.some(function (x) { return /تعارض/.test(x.what); }), 'التعارض مش متعلّم إنه مش مقاس');
}

if (fail) { console.log('marsad-outliers.test.js: ' + fail + ' فشل من ' + (n + fail)); process.exit(1); }
console.log('marsad-outliers.test.js: ' + n + ' تحقق');
