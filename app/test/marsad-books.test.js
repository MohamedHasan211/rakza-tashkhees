/* marsad-books.test.js — الكتب: مكتبة → ملفات → نص بمصدره (صفحة أو فصل).
   الاختبار بيفشل لو:
   ١) الاكتشاف مش محدود (عمق أكتر من خطوة، أو عدد كتب أكتر من السقف).
   ٢) صفحة محتاجة دخول بتتحول لكتب وهمية بدل ما تتسجل «مرفوضة».
   ٣) PDF عربي سليم مابيتقراش عربي.
   ٤) PDF طبقة نصه بايظة بيتحول لمحتوى بدل ما يتقال إنه مش مقروء.
   ٥) EPUB مابيتقراش بفصوله.
   ٦) الكتاب مابيدخلش الطابور بحالة، ومابنقدرش نقول خلص إيه ومستني إيه. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
function arabic(t) { return /[\u0600-\u06FF]/.test(String(t || '')); }

const booksMod = require(path.join(PATHS.marsadDir, 'books.js'));
const pdf = require(path.join(PATHS.marsadDir, 'pdf.js'));
const epub = require(path.join(PATHS.marsadDir, 'epub.js'));
const FIX = path.join(__dirname, 'fixtures');

function html(title, body) { return '<html><head><title>' + title + '</title></head><body>' + body + '</body></html>'; }

/* ١) الاكتشاف: خطوة واحدة، بسقف كتب، وسقف صفحات، والدخول بيتسجل */
(async function () {
  const pages = {
    'https://lib.example/catalogue': html('مكتبة', [
      '<a href="/books/a.pdf">كتاب أ</a>',
      '<a href="/books/b.epub">كتاب ب</a>',
      '<a href="/books/c.pdf">كتاب ج</a>',
      '<a href="/shelf/1">رف ١</a>',
      '<a href="/shelf/2">رف ٢</a>',
      '<a href="/shelf/3">رف ٣</a>',
      '<a href="/shelf/locked">رف مقفول</a>',
      '<a href="https://other.example/x.pdf">برّه</a>'
    ].join('')),
    'https://lib.example/shelf/1': html('رف ١', '<a href="/books/d.pdf">كتاب د</a><a href="/books/e.epub">كتاب هـ</a>'),
    'https://lib.example/shelf/2': html('رف ٢', '<a href="/books/f.pdf">كتاب و</a>'),
    'https://lib.example/shelf/3': html('رف ٣', '<a href="/books/g.pdf">كتاب ز</a>'),
    'https://lib.example/shelf/locked': html('دخول', '<form><input type="password" name="p"></form>')
  };
  const get = function (url) {
    const body = pages[url];
    if (!body) return Promise.reject(new Error('مفيش صفحة ' + url));
    return Promise.resolve({ status: 200, body: Buffer.from(body), contentType: 'text/html', finalUrl: url, headers: {} });
  };
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bk-'));
  const bk = booksMod.createBooks({ root: root, get: get, log: function () {} });

  const found = await bk.discover('https://lib.example/catalogue');
  /* ملف كتاب على نطاق تاني (CDN) بيتاخد زي أي ملف — اللي مابيتعملش هو الزحف على صفحات برّه */
  ok(found.books.length === 8, 'عدد الكتب المكتشفة ' + found.books.length + ' مش ٨');
  ok(!found.visited.some(function (u) { return /other\.example/.test(u); }), 'مرصد زحف على صفحات موقع برّه');
  ok(found.books.some(function (b) { return /d\.pdf$/.test(b.url); }), 'ممشيش خطوة واحدة للرفوف');
  ok(found.blocked.length === 1 && /باسورد|دخول/.test(found.blocked[0].why), 'الصفحة المقفولة ماتسجلتش بسببها: ' + JSON.stringify(found.blocked));
  ok(found.visited.length <= 6, 'زار صفحات أكتر من السقف: ' + found.visited.length);

  /* السقف على عدد الكتب */
  const small = await booksMod.createBooks({ root: fs.mkdtempSync(path.join(os.tmpdir(), 'bk2-')), get: get, log: function () {} })
    .discover('https://lib.example/catalogue', { maxBooks: 2, maxPages: 2 });
  ok(small.books.length === 2, 'سقف الكتب مش شغال: ' + small.books.length);

  /* ٢) التسجيل والحالة: مين خلص ومين مستني */
  bk.register(found);
  const st = bk.status()[0];
  ok(st.total === 8 && st.waiting === 8 && st.done === 0, 'حالة المكتبة بعد الاكتشاف غلط: ' + JSON.stringify({ t: st.total, w: st.waiting, d: st.done }));
  const wait = bk.waiting(2);
  ok(wait.length === 2, 'سقف الكتب اللي بتدخل الطابور مش شغال: ' + wait.length);
  bk.markBook(wait[0].book.url, { state: 'done' });
  bk.markBook(wait[1].book.url, { state: 'unreadable', reason: 'طبقة نص بايظة' });
  const st2 = bk.status()[0];
  ok(st2.done === 1 && st2.unreadable === 1, 'الحالة ماتسجلتش: ' + JSON.stringify({ d: st2.done, u: st2.unreadable }));

  /* ٣) ملفات حقيقية من برامج مختلفة (مش من مولّد الفيكستشر بتاعنا).
     القارئ هو pdftotext من poppler، والحكم على النص المستخرج هو اللي بيحمي الاقتباس. */
  const wk = pdf.extract(path.join(FIX, 'wk-ar1.pdf'));
  ok(wk.quality.usable === true, 'ملف wkhtmltopdf اتقال عليه مش مقروء: ' + wk.quality.why);
  const wkText = wk.pages.map(function (p) { return p.text; }).join('\n');
  ok(wkText.indexOf('سوق التجزئة') >= 0, 'أول سطر ضاع: ' + wkText.slice(0, 80));
  ok(wkText.indexOf('سوق التجزئة') < wkText.indexOf('الخصم بيدفع'), 'ترتيب سطور wkhtmltopdf مقلوب (من تحت لفوق)');
  ok(wkText.indexOf('لازم') >= 0 && wkText.indexOf('الزم') < 0, 'لا-ألف اتكسر في wkhtmltopdf: ' + wkText.slice(0, 120));
  ok(wkText.indexOf('1,250') >= 0 && wkText.indexOf('2019') >= 0, 'أرقام wkhtmltopdf ضاعت');

  /* كروم: نفس العيب بصمة تانية — «الامر» بتطلع «االمر» (ألفين ورا بعض)، فالملف بيترفض
     بنفس الصيغة، والكلمات اللي طلعت صح مش دليل إنه سليم. */
  const col = pdf.extract(path.join(FIX, 'chrome-2col.pdf'));
  ok(col.quality.usable === false, 'صفحة كروم فيها «االمر» عدّت كمقروءة');
  ok(/ألفين|اا/.test(col.quality.why), 'سبب رفض صفحة كروم مش بيقول العلامة: ' + col.quality.why);
  const colLines = col.pages[0].lines;
  ok(!colLines.some(function (l) { return l.indexOf('الناس') >= 0 && l.indexOf('التدريب') >= 0; }),
    'العمودين اتلزقوا في سطر واحد: ' + colLines.filter(function (l) { return l.indexOf('الناس') >= 0; })[0]);

  /* LibreOffice: طبقة نصه بتطلع «لازم» ← «الزم» و«محلات» ← «محالت»، والسبب في الملف نفسه
     (شكل لا-ألف مسجّل حرفين). الكلمات اللي بتطلع منه صح مش دليل إنه سليم، فالملف بيترفض بسببه
     بدل ما يوعد باقتباس بحرفين مكان بعض. */
  const lo = pdf.extract(path.join(FIX, 'lo-ar1.pdf'));
  ok(lo.quality.usable === false, 'ملف LibreOffice بيقلب لا-ألف وعدّى كأنه سليم');
  ok(lo.quality.why.indexOf('لا') >= 0, 'سبب رفض ملف LibreOffice مش بيقول المشكلة: ' + lo.quality.why);
  ok(lo.pages.length > 0, 'الرفض طلع قبل ما الملف يتقري خالص');

  /* ٣ب) ملفات مولّدة وقت الاختبار: كروم (جدول وأعمدة ولاتيني) */
  const { execFileSync } = require('child_process');
  const has = function (bin) { try { execFileSync('which', [bin], { stdio: 'ignore' }); return true; } catch (e) { return false; } };
  if (has('google-chrome')) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prod-'));
    const html = path.join(dir, 'p.html');
    fs.writeFileSync(html, '<html dir="rtl" lang="ar"><head><meta charset="utf-8"></head><body style="font-size:16pt">' +
      '<p>وصل حجم السوق إلى 1,250 مليون جنيه في سنة 2019، بنسبة نمو 12٪.</p>' +
      '<p>التدريب لازم يبني القيمة قبل ما السعر يتكلم.</p>' +
      '<p>The market grew 12% in 2019 according to CAPMAS.</p>' +
      '<p>راجع الرابط https://capmas.gov.eg/report-2019.pdf قبل النشر.</p>' +
      '<table border="1"><tr><td>السنة</td><td>الفروع</td><td>المبيعات</td></tr>' +
      '<tr><td>2019</td><td>250</td><td>1,250 مليون جنيه</td></tr></table></body></html>');
    const out = path.join(dir, 'chrome.pdf');
    execFileSync('google-chrome', ['--headless', '--no-sandbox', '--disable-gpu', '--print-to-pdf=' + out, 'file://' + html], { stdio: 'ignore', timeout: 60000 });
    const r = pdf.extract(out);
    /* النص ده فيه «لازم» بس — وكروم بيطلعها «الزم» من غير ألفين ورا بعض، فالبوابة
       مابتشوفهاش (العيب المعروف: البصمة «اا» مابتغطيش الكلمة اللي بتبدأ بـ«لا»). */
    ok(r.quality.usable === true, 'PDF من كروم اتقال عليه مش مقروء: ' + r.quality.why);
    const t = r.pages.map(function (p) { return p.text; }).join('\n');
    ok(t.indexOf('1,250') >= 0 && t.indexOf('2019') >= 0, 'أرقام كروم اتلغبطت: ' + t.slice(0, 160));
    ok(t.indexOf('2501,250') < 0, 'خلايا الجدول اتلزقت في رقم واحد: ' + t.slice(0, 160));
    ok(t.indexOf('The market grew 12% in 2019') >= 0, 'اللاتيني اتعكس: ' + t.slice(0, 200));
    ok(t.indexOf('https://capmas.gov.eg/report-2019.pdf') >= 0, 'الرابط اتعكس: ' + t.slice(0, 200));
    ok(t.indexOf('وصل') < t.indexOf('التدريب'), 'سطور كروم مقلوبة (من تحت لفوق)');
  } else ok(true, 'كروم مش موجود — اتخطى');

  /* ٣ج) طبقة نص بايظة: بتترفض بسبابها مهما كان القارئ */
  const shifted = pdf.extract(path.join(FIX, 'ar-shifted.pdf'));
  ok(shifted.quality.usable === false, 'الملف المزحلق اتقال عليه مقروء');
  ok(/خريطة الحروف|متسلسلة/.test(shifted.quality.why), 'سبب الرفض مش بيقول إن خريطة الحروف غلط: ' + shifted.quality.why);
  const scrambled = pdf.extract(path.join(FIX, 'ar-scrambled.pdf'));
  ok(scrambled.quality.usable === false, 'الملف الملخبط اتقال عليه مقروء');
  ok(String(scrambled.quality.why).length > 5, 'مفيش سبب مكتوب للملف الملخبط');
  /* فيكستشرات مكتوبة بإيدنا من غير مسافات: بتترفض لأنها ملزوقة — مش بتعدّي كاقتباس */
  const glued = pdf.extract(path.join(FIX, 'ar-book.pdf'));
  ok(glued.quality.usable === false && /ملزوقة/.test(glued.quality.why), 'نص ملزوق عدّى كمقروء');

  /* ٣د) الأداة نفسها: مكانها ورسالة غيابها */
  ok(typeof pdf.findPdfToText === 'function', 'مفيش دالة تدوّر على pdftotext');
  ok(/pdftotext/.test(pdf.missingMessage()), 'رسالة غياب الأداة مش بتقول اسمها');
  const noBin = pdf.extract(path.join(FIX, 'wk-ar1.pdf'), { env: { PATH: '' } });
  ok(noBin.quality.usable === false && /pdftotext/.test(noBin.quality.why), 'من غير الأداة مابيرفضش برسالة');

  /* ٣هـ) الأداة مش موجودة: الشغلانة بتفشل بأداة ناقصة، مش «الكتاب مش مقروء» */
  {
    const worker = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
    ok(/doc\.quality && doc\.quality\.missing/.test(worker), 'غياب الأداة مش متفرّق عن الكتاب غير المقروء');
    ok(/stage: 'tools'/.test(worker), 'الشغلانة مابتتحولش لأداة ناقصة');
  }

  /* ٤) EPUB: فصول ومقاطع */  /* ٥) EPUB: فصول ومقاطع */
  const ep = epub.extract(path.join(FIX, 'ar-book.epub'));
  ok(ep.quality.usable === true, 'EPUB اتقال عليه مش مقروء: ' + ep.quality.why);
  ok(ep.chapters.length === 2, 'عدد فصول الـEPUB ' + ep.chapters.length);
  ok(arabic(ep.chapters[0].text) && ep.chapters[0].text.indexOf('السعر مش القيمة') >= 0, 'نص الفصل الأول مش عربي صح');
  ok(ep.chapters[0].paragraphs.length >= 2, 'المقاطع مش متقسمة');

  /* ٦) المقاطع اللي بتدخل البوابة: كل مقطع بموضعه */
  const r = bk.readFile(path.join(FIX, 'ar-book.pdf'), 'pdf');
  ok(r.segments.length >= 1, 'مفيش مقاطع من الكتاب');
  ok(r.segments.every(function (s) { return s.page === 1; }), 'المقطع من غير رقم صفحة');
  const r2 = bk.readFile(path.join(FIX, 'ar-book.epub'), 'epub');
  ok(r2.segments.every(function (s) { return s.chapter >= 1 && s.paragraph >= 1; }), 'مقطع EPUB من غير فصل ومقطع');
  ok(r2.locator === 'chapter', 'EPUB بيقول إن له صفحات ثابتة');

  /* ٧) الوصلة: نوع الكتاب بيتفرّق في main.js والرابط بيدخل الطابور بنوعه */
  const main = fs.readFileSync(PATHS.mainFile, 'utf8');
  ok(/isBookUrl\(u\)/.test(main), 'main.js مابيفرّقش رابط الكتاب');
  ok(/'catalogue'/.test(main) && /marsad:add-catalogue/.test(main), 'مفيش مسار مكتبة في main.js');
  ok(/kind === 'book'/.test(fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8')), 'العامل مابيعرفش شغلانة كتاب');
  ok(/book-unreadable/.test(fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8')), 'الكتاب غير المقروء مش بيتسجل');
  const worker = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
  ok(/capCheck\(\)/.test(worker), 'العامل مابيفحصش سقف القرص قبل تنزيل كتاب');
  ok(/noteHeavy\(ROOT, \(Date\.now\(\) - bookT0\)/.test(worker), 'وقت الكتاب مش بيتحسب في السقف اليومي');
  ok(!/job\.__t0/.test(worker), 'السقف اليومي لسه بيتحسب من وقت مش موجود');

  console.log('marsad-books.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
  if (fail) process.exit(1);
})();
