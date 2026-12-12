/* marsad-tessdata-wire.test.js — بيانات اللغة لازم توصل للمحرك، مش بس الملف يكون موجود. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
const B = require(path.join(PATHS.marsadDir, 'binaries.js'));

/* محرك + tessdata جنبه → المسار يتلقط ويتحط في بيئة العامل */
const app = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-'));
const tdir = path.join(app, 'vendor', 'tesseract');
fs.mkdirSync(path.join(tdir, 'tessdata'), { recursive: true });
fs.writeFileSync(path.join(tdir, process.platform === 'win32' ? 'tesseract.exe' : 'tesseract'), 'x');
fs.writeFileSync(path.join(tdir, 'tessdata', 'ara.traineddata'), 'y');
const r = B.resolve({ appDir: app, userDir: app, env: { PATH: '/nonexistent' } });
ok(!!r.tesseract, 'المحرك مش متلقط');
ok(r.tesseractData === path.join(tdir, 'tessdata'), 'مجلد tessdata مش متلقط: ' + r.tesseractData);
ok(B.envFor(r).TESSDATA_PREFIX === r.tesseractData, 'TESSDATA_PREFIX مش بيتحط في بيئة العامل');

/* من غير tessdata: مفيش متغيّر، وده مش خطأ */
const app2 = fs.mkdtempSync(path.join(os.tmpdir(), 'tw2-'));
const t2 = path.join(app2, 'vendor', 'tesseract');
fs.mkdirSync(t2, { recursive: true });
fs.writeFileSync(path.join(t2, process.platform === 'win32' ? 'tesseract.exe' : 'tesseract'), 'x');
const r2 = B.resolve({ appDir: app2, userDir: app2, env: { PATH: '/nonexistent' } });
ok(!r2.tesseractData, 'قال فيه tessdata وهو مش موجود');
ok(B.envFor(r2).TESSDATA_PREFIX === undefined, 'حط TESSDATA_PREFIX لمجلد مش موجود');

/* الكود بيقول للمحرك على البيانات بالنص كمان */
const ing = fs.readFileSync(path.join(PATHS.marsadDir, 'ingest.js'), 'utf8');
ok(/--tessdata-dir/.test(ing), 'ingest مابيقولش للمحرك على مجلد البيانات');

console.log('marsad-tessdata-wire.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);
