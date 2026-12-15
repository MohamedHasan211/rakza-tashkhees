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

  /* ٣) PDF عربي سليم: النص عربي ومفهوم */
  const good = pdf.extract(path.join(FIX, 'ar-book.pdf'));
  ok(good.quality.usable === true, 'PDF عربي سليم اتقال عليه مش مقروء: ' + good.quality.why);
  ok(good.pages.length === 1, 'عدد صفحات الـPDF غلط: ' + good.pages.length);
  const gtext = good.pages[0].text;
  ok(arabic(gtext), 'مفيش عربي في النص المستخرج');
  ok(gtext.indexOf('العرض في السوق المصري') >= 0, 'الجملة العربية مش زي ما هي: ' + gtext.slice(0, 80));
  ok(gtext.indexOf('الخصم بيدفع العميل') >= 0, 'سطر تاني ضاع: ' + gtext);

  /* ٤) PDF طبقة نصه بايظة: بيتقال مش مقروء، ومابيتحولش لمحتوى */
  const bad = pdf.extract(path.join(FIX, 'ar-scrambled.pdf'));
  ok(bad.quality.usable === false, 'الملف البايظ اتقال عليه مقروء');
  ok(String(bad.quality.why).length > 5, 'مفيش سبب مكتوب للملف البايظ');
  ok(!arabic(bad.pages.map(function (p) { return p.text; }).join(' ')), 'الملف البايظ طلّع عربي — يعني النص اتخمّن');

  /* ٥) EPUB: فصول ومقاطع */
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

  console.log('marsad-books.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
  if (fail) process.exit(1);
})();
