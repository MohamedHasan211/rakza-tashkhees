/* marsad-ocr-real.test.js — المحور بيتقاس فعلاً لما المحرك وبيانات اللغة موجودين.
   الاختبار بيقرا صورة حقيقية فيها نص عربي مرسوم بمتصفح (test/fixtures/arabic-screen.png).
   لو مفيش tesseract أو مفيش ara.traineddata، الاختبار بيقول كده ويتخطى — مش بيدّعي نجاح. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const img = path.join(__dirname, 'fixtures', 'arabic-screen.png');
ok(fs.existsSync(img), 'صورة الاختبار مش موجودة');

/* المحرك وبيانات اللغة */
function findTess() {
  if (process.env.MARSAD_TESSERACT && fs.existsSync(process.env.MARSAD_TESSERACT)) return process.env.MARSAD_TESSERACT;
  const dirs = String(process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const d of dirs) {
    const p = path.join(d, process.platform === 'win32' ? 'tesseract.exe' : 'tesseract');
    if (fs.existsSync(p)) return p;
  }
  return '';
}
const tess = findTess();
const dataDir = process.env.TESSDATA_PREFIX || '';
function hasLang(dir, lang) {
  const cands = [dir ? path.join(dir, lang + '.traineddata') : ''].filter(Boolean);
  return cands.some(function (p) { try { return fs.statSync(p).size > 1000; } catch (e) { return false; } });
}
const araOk = hasLang(dataDir, 'ara');

if (!tess || !araOk) {
  console.log('marsad-ocr-real.test.js: متخطّى — ' + (!tess ? 'مفيش tesseract' : 'مفيش ara.traineddata في ' + (dataDir || 'المكان الافتراضي')));
} else {
  /* نفس المسار اللي البرنامج بيستخدمه: ingest.ocr بمتغيّرات البيئة */
  process.env.MARSAD_TESSERACT = tess;
  process.env.TESSDATA_PREFIX = dataDir;
  const ing = require(path.join(PATHS.marsadDir, 'ingest.js'));
  ing.ocr(img).then(function (txt) {
    ok(txt.length > 8, 'النص اللي رجع قصير: ' + txt);
    ok(/[\u0600-\u06FF]/.test(txt), 'النص مش عربي: ' + txt);
    const words = txt.split(/\s+/).filter(function (w) { return /[\u0600-\u06FF]/.test(w); });
    ok(words.length >= 3, 'كلمات عربية قليلة: ' + txt);
    console.log('OCR:', txt.slice(0, 120));
    console.log('marsad-ocr-real.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
    if (fail) process.exit(1);
  }, function (e) {
    console.log('FAIL: OCR رمى: ' + (e && e.message));
    process.exit(1);
  });
}
