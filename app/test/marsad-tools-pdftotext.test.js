/* marsad-tools-pdftotext.test.js — أداة PDF اللي بتتشحن جوّه البرنامج لازم تتشاف.

   العيب (من جهاز محمد، 1.2.53): البانل بيحط ✓ على كل أداة و✕ على pdftotext، وتحته
   «كل الأدوات المطلوبة موجودة». السبب: `binaries.resolve` مابيدوّرش في
   `vendor/poppler` أصلاً، مع إن الملف بيتشحن هناك — فالأداة موجودة والفحص مش شايفها.
   والأسوأ من العلامة: `MARSAD_PDFTOTEXT` بيتحط للعامل من نفس النتيجة، فقراءة كتب
   PDF في العامل كانت بتفشل رغم إن الأداة على القرص.

   الاختبار بيفشل لو: البحث رجع يتجاهل vendor/poppler، أو الأداة مااتقالتش للعامل،
   أو سطر الملخص رجع يتقال من «المطلوبة» بدل العلامات اللي فوقه. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const PATHS = require('./_paths');
const binsMod = require(path.join(PATHS.marsadDir, 'binaries.js'));

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
const exe = process.platform === 'win32' ? 'pdftotext.exe' : 'pdftotext';
const tmp = function () { return fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-tools-')); };

/* ---------- ١) الأداة جوّه البرنامج: لازم تتلاقى ---------- */
{
  const appDir = tmp();
  fs.mkdirSync(path.join(appDir, 'vendor', 'poppler'), { recursive: true });
  fs.writeFileSync(path.join(appDir, 'vendor', 'poppler', exe), 'x');
  const r = binsMod.resolve({ appDir: appDir, userDir: '', env: { PATH: appDir } });
  ok(r.pdftotext === path.join(appDir, 'vendor', 'poppler', exe), 'pdftotext اللي في vendor/poppler اتلقى: ' + r.pdftotext);
  ok(!(r.optionalMissing || []).some(function (m) { return m.tool === 'pdftotext'; }), 'ومابقاش بيتقال عليه ناقص');
  const env = binsMod.envFor(r);
  ok(env.MARSAD_PDFTOTEXT === r.pdftotext, 'والأداة بتتقال للعامل (MARSAD_PDFTOTEXT) — من غيرها قراءة PDF بتفشل');
}

/* ---------- ٢) مش موجودة فعلاً: تقول كده بصراحة ---------- */
{
  const appDir = tmp();
  /* PATH بيتحط على مجلد فاضي (مش فاضي نص): من غيره الاختبار بيقيس الجهاز اللي
     بيشغّل — لو عنده pdftotext في PATH كان هيعدّي غلط. */
  const empty = tmp();
  const r = binsMod.resolve({ appDir: appDir, userDir: '', env: { PATH: empty } });
  ok(!r.pdftotext, 'من غير الملف: مفيش أداة (' + r.pdftotext + ')');
  const opt = (r.optionalMissing || []).filter(function (m) { return m.tool === 'pdftotext'; })[0];
  ok(!!opt, 'وبيتقال إنها ناقصة مع إنها اختيارية');
  ok(opt && /vendor\/poppler/.test(String(opt.fix || '')), 'والسبب بيقول فين تنزل: ' + (opt && opt.fix));
  ok(opt && /EPUB/.test(String(opt.why || '')), 'وبيقول إن EPUB مابتتأثرش');
}

/* ---------- ٣) الشاشة: الملخص من العلامات نفسها ---------- */
{
  const partsDir = path.join(PATHS.appDir, 'ui', '_parts');
  const ui = fs.readdirSync(partsDir).filter(function (f) { return /^ui\.\d+\.txt$/.test(f); })
    .map(function (f) { return fs.readFileSync(path.join(partsDir, f), 'utf8'); }).join('\n');
  ok(/chipMiss\.push\(pair\[0\]\)/.test(ui), 'العلامات مابتتجمعش في قايمة واحدة');
  ok(/if \(chipMiss\.length\)/.test(ui), 'الملخص مش متبني على العلامات');
  ok(!/else \{\s*tcard\.appendChild\(el\('p', \{ class: 'hint', text: 'كل الأدوات المطلوبة موجودة\.' \}\)\);/.test(ui),
    'لسه فيه سطر «كل الأدوات المطلوبة موجودة» مش مبني على اللي فوقه');
  ok(/كل الأدوات اللي فوق موجودة/.test(ui), 'مفيش سطر صادق للحالة اللي كل حاجة فيها موجودة');
  ok(/chipMiss\.join\(' · '\)/.test(ui), 'الملخص مابيقولش أنهي أدوات ناقصة بالاسم');
}

console.log('marsad-tools-pdftotext.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);
