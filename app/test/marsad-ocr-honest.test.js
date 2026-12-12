/* marsad-ocr-honest.test.js — «مش مقاس» مش صفر: لو OCR ماشتغلش، المحور مابيقولش ٠. */
'use strict';
const PATHS = require('./_paths');
const path = require('path');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
const A = require(path.join(PATHS.marsadDir, 'analyze.js'));
const V = A.textOnScreenVerdict;

/* ١) مفيش tesseract خالص: مشهد واحد اتجرب وفشل → «مش مقاس» بالسبب، ومفيش أرقام */
{
  const r = V([{ id: 0, text: '' }], { tesseract: null, errors: 1, tried: 1 });
  ok(r.measured === false, 'طلّع رقم وtesseract مش موجود');
  ok(/tesseract مش موجود/.test(r.axis.why || ''), 'السبب مش بيقول إن tesseract مش موجود: ' + (r.axis.why || ''));
  ok(r.axis.scenesWithText === undefined && r.axis.chars === undefined, 'فيه أرقام في حالة «مش مقاس»');
}

/* ٢) tesseract موجود لكن OCR فشل في كل المشاهد → «مش مقاس» كمان */
{
  const r = V([{ id: 0, text: '' }, { id: 1, text: '' }], { tesseract: '/usr/bin/tesseract', errors: 2, tried: 2 });
  ok(r.measured === false, 'OCR فشل في الكل وطلّع رقم');
  ok(/OCR فشل/.test(r.axis.why || ''), 'السبب مش بيقول إن OCR فشل: ' + (r.axis.why || ''));
}

/* ٣) اتقرا فعلاً وطلع فاضي → صفر حقيقي، ومقاس */
{
  const r = V([{ id: 0, text: '' }], { tesseract: '/usr/bin/tesseract', errors: 0, tried: 1 });
  ok(r.measured === true, 'قراءة ناجحة فاضية ماتحسبتش مقاسة');
  ok(r.axis.scenesWithText === 0 && r.axis.chars === 0, 'الصفر مش صفر');
}

/* ٤) فيه نص → الأرقام الصح */
{
  const r = V([{ id: 0, text: 'كلام' }, { id: 1, text: '' }], { tesseract: '/usr/bin/tesseract', errors: 0, tried: 2 });
  ok(r.axis.scenesWithText === 1 && r.axis.chars === 4, 'الأرقام غلط: ' + JSON.stringify(r.axis));
}

/* ٥) بعض المشاهد فشلت: مقاس، والعدد الفاشل بيتقال */
{
  const r = V([{ id: 0, text: 'نص' }, { id: 1, text: '' }], { tesseract: '/usr/bin/tesseract', errors: 1, tried: 2 });
  ok(r.measured === true && r.axis.failedScenes === 1, 'الفشل الجزئي مش مسجل');
}

/* ٦) العامل بيسجّل عدد المشاهد اللي فشلت وبيبعته للتحليل */
const w = require('fs').readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
ok(/ocr-errors\.json/.test(w), 'العامل مابيسجّلش فشل OCR');
ok(/ocrErrors:/.test(w) && /ocrTried:/.test(w), 'العامل مابيبعتش أرقام OCR للتحليل');

/* ٧) الشاشة بتعرض السبب في حالة «مش مقاس» */
const ui = require('fs').readFileSync(path.join(PATHS.uiDir, 'ui.js'), 'utf8');
ok(/tx\.measured \?/.test(ui), 'الشاشة مابتفرّقش بين مقاس ومش مقاس');


/* ٨) اسم الأمر من غير ملف: 'tesseract' مش موجود على القرص → التحليل بيحسبه غايب */
{
  const found = A.resolveTesseract({ tesseract: 'tesseract', env: { PATH: '/tmp/nobin' } });
  ok(!found, 'حسب «tesseract» موجود وهو مش على القرص: ' + found);
  const r = V([{ id: 0, text: '' }], { tesseract: found, errors: 0, tried: 1 });
  ok(r.measured === false, 'من غير أداة طلّع رقم');
  ok(/tesseract مش موجود/.test(r.axis.why || ''), 'السبب مش بيقول إن tesseract مش موجود: ' + (r.axis.why || ''));
}

console.log('marsad-ocr-honest.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);
