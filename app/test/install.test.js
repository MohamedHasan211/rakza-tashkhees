/* install.test.js — سكربت التثبيت مابيكتبش أي اسم ملف أو مجلد بالعربي.
   العيب اللي حصل: الاختصار كان بيتعمل باسم عربي، والاسم وصل للشل كعلامات استفهام،
   وويندوز رفض الحفظ (UnauthorizedAccess). العربي في الرسائل عادي — العربي في مسار هو العيب.
   الاختبار بيفشل البيلد لو أي نص جوه مسار/اسم ملف/اسم مجلد فيه حرف مش ASCII. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const path = require('path');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const file = path.join(PATHS.root, 'build', 'install.ps1');
const raw = fs.readFileSync(file);
const src = raw.toString('utf8').replace(/^\uFEFF/, '');

/* ٠) الملف نفسه UTF-8 بـBOM — الوركفلو بيفحص ده، وبنفحصه هنا كمان */
ok(raw[0] === 0xEF && raw[1] === 0xBB && raw[2] === 0xBF, 'install.ps1 مش UTF-8 بـBOM');

/* ١) أي نص بيستعمله السكربت كمسار أو اسم ملف/مجلد وفيه حرف مش ASCII = فشل.
   الرسائل بتتكلم عن مسارات عادي؛ اللي بيتفحص هو النص اللي بيتحط في مسار فعلاً:
   Join-Path · -Path · -DestinationPath · -NewName · -Filter · CreateShortcut ·
   وأي إسناد لمتغيّر اسمه بيقول إنه مسار ($exe · $target · $startDir · $backup …). */
const NONASCII = /[^\x00-\x7F]/;
const bad = [];
function quoted(line) { return line.match(/'[^']*'|"[^"]*"/g) || []; }
function unq(lit) { return lit.slice(1, -1); }
const CTX = [
  /Join-Path[^\n]*?('[^']*'|"[^"]*")/,
  /-Path\s+('[^']*'|"[^"]*")/,
  /-DestinationPath\s+('[^']*'|"[^"]*")/,
  /-NewName\s+('[^']*'|"[^"]*")/,
  /-Filter\s+('[^']*'|"[^"]*")/,
  /CreateShortcut\(\s*('[^']*'|"[^"]*")/
];
const VAR = /^\s*\$[A-Za-z_]*(path|dir|folder|lnk|exe|target|backup|start|file|zip|sha)[A-Za-z_]*\s*=\s*('[^']*'|"[^"]*")/i;
src.split('\n').forEach(function (line, i) {
  const code = line.replace(/^\s*#.*$/, '');          /* تعليقات مش كود */
  const found = [];
  CTX.forEach(function (re) { const m = code.match(re); if (m) found.push(m[1]); });
  const vm = code.match(VAR); if (vm) found.push(vm[1]);
  /* Join-Path ممكن يبقى فيه أكتر من نص: خد كل النصوص اللي بعده */
  if (/Join-Path/.test(code)) quoted(code).forEach(function (l) { found.push(l); });
  found.forEach(function (lit) {
    if (NONASCII.test(unq(lit))) bad.push('install.ps1:' + (i + 1) + ' ' + lit);
  });
});
ok(bad.length === 0, 'اسم مسار فيه حروف مش ASCII — ' + bad.slice(0, 5).join(' | '));

/* ٢) أسماء الملفات اللي بيكتبها السكربت إنجليزي */
ok(src.indexOf("'Rakza.lnk'") >= 0, 'اسم الاختصار مش Rakza.lnk');
ok(src.indexOf('راكزا.lnk') < 0, 'لسه فيه محاولة تسمية الاختصار بالعربي');
ok(/NewName\s+'[^']*[^\x00-\x7F]/.test(src) === false, 'فيه إعادة تسمية لاسم عربي');
ok(/'backup-'/.test(src) && src.indexOf('نسخة-قديمة-') < 0, 'اسم مجلد النسخة الاحتياطية لسه عربي');
ok(src.indexOf('$programs') < 0, 'لسه بيعمل مجلد في قايمة ابدأ — القرار: محاولة واحدة على الديسكتوب');
ok(src.indexOf('راكزا.lnk') < 0 && src.indexOf("'راكزا'") < 0, 'لسه فيه اسم عربي بيتكتب على القرص');

/* ٣) العربي في الوصف مسموح ومطلوب، ومابيلمسش أي مسار */
ok(/\.Description\s*=\s*'[^']*[^\x00-\x7F][^']*'/.test(src), 'وصف الاختصار مفيهوش عربي (العربي لازم يبقى في الوصف)');

/* ٤) لو الاختصار فشل: رسالة واحدة واضحة، والبرنامج بيفتح برضه */
ok(/Start-Process -FilePath \$exe/.test(src), 'السكربت مش بيفتح البرنامج');
ok(src.indexOf('بس البرنامج متثبت وشغال') >= 0, 'مفيش رسالة عربية واحدة لما الاختصار يفشل');
const redLines = (src.match(/-ForegroundColor Red/g) || []).length;
ok(redLines <= 1, 'فيه ' + redLines + ' سطر أحمر — المفروض رسالة واحدة بس (ودي بتاعة الفشل الكامل)');

/* ٥) الاختصار بيتعمل مرة واحدة بمحاولة واحدة لكل مكان، مش سلسلة محاولات بأسماء مختلفة */
ok((src.match(/New-RakzaShortcut \$/g) || []).length === 1, 'عدد محاولات الاختصار مش ١ — القرار: محاولة واحدة بس');

/* ٦) أي سكربت PowerShell في الشجرة لازم يكون UTF-8 بـBOM.
   الريبو بيرفض أي .ps1 من غير BOM، والبيلد بيقف عند البوابة دي.
   حصل فعلًا مع vision-lab/bench/bench.ps1: عدّى عندي وفشل في الريبو. */
(function () {
  const root = PATHS.root;                     /* جذر الشجرة: build/ و ui/ و vision-lab/ جنب بعض */
  const found = [];
  (function walk(dir, depth) {
    if (depth > 4) return;
    let items = [];
    try { items = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    items.forEach(function (it) {
      if (it.name === '.git' || it.name === 'node_modules') return;
      const full = path.join(dir, it.name);
      if (it.isDirectory()) walk(full, depth + 1);
      else if (/\.ps1$/i.test(it.name)) found.push(full);
    });
  })(root, 0);
  ok(found.length > 0, 'مفيش ولا سكربت PowerShell في الشجرة — الفحص مش بيفحص حاجة');
  found.forEach(function (f) {
    const b = fs.readFileSync(f);
    ok(b[0] === 0xEF && b[1] === 0xBB && b[2] === 0xBF, 'سكربت PowerShell من غير BOM (الريبو هيرفضه): ' + path.relative(root, f));
  });
})();

if (fail) { console.log('install.test.js: ' + fail + ' فشل من ' + (n + fail)); process.exit(1); }
console.log('install.test.js: ' + n + ' تحقق');
