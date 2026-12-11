/* marsad-screen.test.js — شاشة مرصد مربوطة بالسلسلة كلها:
   ١) كل قناة في main.js ليها دالة في preload.js، وكل دالة في preload ليها قناة.
   ٢) الشاشة مابتكلّمش قناة مش موجودة (لا تقدم في السكوت).
   ٣) زرار «مرصد» موجود والراوتر بيوصل للشاشة.
   ٤) نصوص الشاشة عربي، مفيش إنجليزي في الواجهة.
   ٥) الشاشة بتقرا من نفس التخزين اللي العامل بيكتب فيه. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const path = require('path');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const main = fs.readFileSync(path.join(PATHS.root, 'main.js'), 'utf8');
const pre = fs.readFileSync(path.join(PATHS.root, 'preload.js'), 'utf8');
const ui = fs.readFileSync(path.join(PATHS.uiDir, 'ui.js'), 'utf8');
const html = fs.readFileSync(path.join(PATHS.uiDir, 'index.html'), 'utf8');

/* ١) القنوات */
const chans = [];
main.replace(/ipcMain\.handle\('(marsad:[a-z-]+)'/g, function (_, c) { chans.push(c); return _; });
ok(chans.length >= 6, 'قنوات مرصد أقل من المتوقع: ' + chans.length);
['marsad:add-file', 'marsad:add-url', 'marsad:queue', 'marsad:review', 'marsad:decide', 'marsad:timeline'].forEach(function (c) {
  ok(chans.indexOf(c) >= 0, 'قناة ناقصة في main.js: ' + c);
});
function camel(c) { return c.replace(/^marsad:/, '').replace(/-([a-z])/g, function (_, l) { return l.toUpperCase(); }); }
chans.forEach(function (c) {
  const m = camel(c);
  ok(pre.indexOf("invoke('" + c + "'") >= 0, 'preload مابيستدعيش القناة: ' + c);
  ok(new RegExp('\\b' + m + '\\s*:').test(pre), 'preload مافيش دالة: ' + m);
});

/* ٢) الشاشة مابتكلّمش قناة مش موجودة */
const allowed = chans.map(camel);
const used = (ui.match(/api\.marsad\.([a-zA-Z]+)/g) || []).map(function (x) { return x.split('.')[2]; });
ok(used.length > 0, 'الشاشة مابتكلّمش مرصد خالص');
Array.from(new Set(used)).forEach(function (m) {
  ok(allowed.indexOf(m) >= 0, 'الشاشة بتنادي دالة مش موجودة في preload: ' + m);
});

/* ٣) الزرار والراوتر */
ok(/id="btn-marsad"/.test(html), 'زرار مرصد مش في الشريط');
ok(/view === 'marsad'\) return screenMarsad\(\)/.test(ui), 'الراوتر مابيوصلش لشاشة مرصد');
ok(/mbBtn\.addEventListener\('click', function \(\) \{ view = 'marsad'/.test(ui), 'الزرار مش مربوط');
ok(/function screenMarsad\(\)/.test(ui), 'الدالة screenMarsad مش موجودة');

/* ٤) نصوص الشاشة عربي */
const start = ui.indexOf('function screenMarsad()');
const end = ui.indexOf('function marsadCard()', start);
ok(start > 0 && end > start, 'مش لاقي حدود الشاشة');
const block = ui.slice(start, end);
const lits = [];
block.replace(/text:\s*'([^']*)'/g, function (_, t) { lits.push(t); return _; });
block.replace(/createTextNode\('([^']*)'\)/g, function (_, t) { lits.push(t); return _; });
block.replace(/toast\('([^']*)'\)/g, function (_, t) { lits.push(t); return _; });
ok(lits.length >= 8, 'نصوص الشاشة قليلة — يمكن الشاشة فاضية: ' + lits.length);
lits.forEach(function (t) {
  const latin = t.replace(/https?:\/\/|…/g, '').replace(/\b(ffmpeg|ffprobe|whisper|tesseract)\b/g, '').match(/[A-Za-z]{2,}/g);
  ok(!latin, 'نص إنجليزي في الواجهة: ' + JSON.stringify(t));
});
['ضيف فيديو', 'الطابور', 'المراجعة', 'التايم لاين'].forEach(function (w) {
  ok(block.indexOf(w) >= 0, 'قسم ناقص في الشاشة: ' + w);
});
/* القرار بيروح للقناة الصح */
ok(/api\.marsad\.decide\(it\.id, 'accept'\)/.test(block), 'زرار القبول مش بيرسل قرار accept');
ok(/api\.marsad\.decide\(it\.id, 'reject'\)/.test(block), 'زرار الرفض مش بيرسل قرار reject');

/* ٥) نفس التخزين اللي العامل بيكتب فيه */
ok(/marsadStore\.review\(\)/.test(main), 'قناة المراجعة مابتقراش من التخزين');
ok(/marsadStore\.decide\(/.test(main), 'قناة القرار مابتكتبش في التخزين');
ok(/path\.join\(USER_DIR, 'marsad-data', 'rakza'\)/.test(main), 'مسار التخزين مش مسار العامل');
ok(/marsadNoStore/.test(main), 'مفيش رسالة عربي لما التخزين يقع');

console.log('marsad-screen.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);
