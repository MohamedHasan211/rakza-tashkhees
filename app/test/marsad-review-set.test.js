/* marsad-review-set.test.js — مجموعة المراجع الخارجي: ملفات حقيقية من برامج مختلفة،
   مش من مولّد الفيكستشر بتاعنا. كل ملف هنا بيثبت صنف عيب، والاختبار بيفشل لو الصنف عدّى.
   الأصناف الأربعة:
   ١) حرف واحد بيرسم حروف ورا بعض (لا-ألف، لله) والقارئ بيقلبهم.
   ٢) الخط بيرمي الحرف بدل ما يرسمه (كلمات ناقصة).
   ٣) نص مشكّل اتفرّق حروف (كل حرف سطر لوحده).
   ٤) أعمدة متشابكة (السطور بتتبدّل بين العمودين).
   ومعاها: الملفات السليمة لازم تفضل مقبولة، وكتاب فيه صفحات بايظة بيفضل مقتبس من الباقي. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const path = require('path');
const pdf = require(path.join(PATHS.marsadDir, 'pdf.js'));
const books = require(path.join(PATHS.marsadDir, 'books.js'));
const epub = require(path.join(PATHS.marsadDir, 'epub.js'));
const FIX = path.join(PATHS.appDir, 'test', 'fixtures');
const R = path.join(FIX, 'review');

let n = 0;
function ok(c, m) { if (!c) { console.error('FAIL: ' + m); process.exitCode = 1; } else n++; }
function read(name) { return pdf.extract(path.join(R, name)); }

/* ٠) الأداة نفسها: لو poppler مش متسطّب على الجهاز، الاختبارات دي بتفشل بصوت عالي
   بدل ما تنزل بهدوء لاختبارات من غير معنى. */
const pdftotextBin = pdf.findPdfToText();
ok(!!pdftotextBin, 'pdftotext مش موجود على الجهاز — الاختبارات دي محتاجة poppler، نصّبه في الـCI (خطوة Get poppler في build-windows.yml)');

/* ١) حرف واحد = حروف كتير: لله. أصغر ملف في المجموعة، وكل كلمة فيه مقلوبة. */
const allah = read('C_allah.pdf');
ok(allah.quality.usable === false, 'ملف «لله» عدّى: ' + allah.quality.why);
ok(/لله/.test(allah.quality.why), 'سبب رفض «لله» مش بيقول الشكل: ' + allah.quality.why);

/* ١ب) لا-ألف: لسه بيترفض، ومعاه أسبابه */
const lo = read('libre-ar.pdf');
ok(lo.quality.usable === false, 'ملف LibreOffice عدّى');
ok(/لا|لأ|لإ/.test(lo.quality.why), 'سبب رفض LibreOffice مش بيقول الشكل: ' + lo.quality.why);

/* ٢) حروف متمسوحة: نفس الصفحة من wkhtmltopdf بخط بيرمي الشكل بدل ما يقلبه */
const dropped = read('wk-ar.pdf');
ok(dropped.quality.usable === false, 'صفحة الحروف المتمسوحة عدّت');
ok(/حروف محذوفة|بتتشال/.test(dropped.quality.why), 'سبب الرفض مش بيقول الحروف المتمسوحة: ' + dropped.quality.why);

/* ٣) نص مشكّل اتفرّق حروف */
const vocal = read('D_vocal.pdf');
ok(vocal.quality.usable === false, 'الصفحة المشكّلة المتفرّقة عدّت');
ok(/حروف|متفرّقة/.test(vocal.quality.why), 'سبب رفض المشكّل مش بيقول التفريق: ' + vocal.quality.why);

/* ٤) أعمدة متشابكة */
const cols = read('G_2col.pdf');
ok(cols.quality.usable === false, 'صفحة الأعمدة المتشابكة عدّت');
ok(/أعمدة/.test(cols.quality.why), 'سبب الرفض مش بيقول الأعمدة: ' + cols.quality.why);

/* الملفات السليمة: لازم تفضل مقبولة، والنص نفسه هو الحكم */
const init = read('A_init.pdf');
ok(init.quality.usable === true, '«لا» في أول الكلمة اترفضت غلط: ' + init.quality.why);
ok(init.pages[0].text.indexOf('لازم') >= 0, 'كلمة «لازم» اتلغبطت: ' + init.pages[0].text.slice(0, 80));

const hamza = read('B_hamza.pdf');
ok(hamza.quality.usable === true, 'صفحة الهمزات اترفضت غلط: ' + hamza.quality.why);
ok(hamza.pages[0].text.indexOf('الآن') >= 0, '«الآن» اتلغبطت: ' + hamza.pages[0].text.slice(0, 80));

const names = read('E_names.pdf');
ok(names.quality.usable === true, 'قايمة الأسماء اترفضت (bigram ضيّق زيادة): ' + names.quality.why);

/* كتاب فيه صفحات بايظة: بيتقتبس من الصفحات السليمة، والمرفوضة بتتقال بأرقامها */
const mixed = read('F_mixed.pdf');
ok(mixed.quality.pagesTotal === 2, 'عدد صفحات الملف المشترك اتقاس غلط: ' + mixed.quality.pagesTotal);
ok((mixed.quality.refusedPages || []).length >= 1, 'الصفحة البايظة في الملف المشترك مابتتشافش');

/* ٥) EPUB مابياخدش أي بوابة من بتاعة الـPDF، والنص المشكّل فيه سليم */
const ep = epub.extract(path.join(R, 'D_vocal.epub'));
ok(ep.quality.usable === true, 'EPUB مشكّل اترفض: ' + ep.quality.why);
const epText = ep.chapters.map(function (c) { return c.text; }).join(' ');
const epBare = epText.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '');
ok(epBare.indexOf('الحمد') >= 0 && epText.indexOf('الْحَمْدُ') >= 0, 'نص EPUB المشكّل مش سليم (التشكيل لازم يفضل): ' + epText.slice(0, 80));

/* ٦) الكتاب اللي فيه صفحات مرفوضة بيدخل المكتبة بمقاطعه السليمة بس */
const bk = books.createBooks({ root: require('fs').mkdtempSync(path.join(require('os').tmpdir(), 'bk-review-')) });
const doc = bk.readFile(path.join(R, 'F_mixed.pdf'), 'pdf');
ok(doc.quality.usable === true || (doc.quality.refusedPages || []).length === doc.quality.pagesTotal,
  'حكم الكتاب مش متسق مع صفحاته: ' + JSON.stringify({ usable: doc.quality.usable, bad: (doc.quality.refusedPages || []).length }));
const pagesInSegments = {};
(doc.segments || []).forEach(function (s) { pagesInSegments[s.page] = 1; });
(doc.refusedPages || []).forEach(function (r) {
  ok(!pagesInSegments[r.page], 'صفحة مرفوضة دخلت المقاطع: ' + r.page);
});

/* ٧) الحقيقة بتنزل مع الاقتباس: صفحة من كتاب فيه صفحات مرفوضة مابتدّعيش إن الكتاب اتقري كله */
const evidence = require(path.join(PATHS.marsadDir, 'evidence.js'));
const line = evidence.refLine({ source: { url: 'https://example.com/book.pdf', locator: { label: 'صفحة ٩' }, note: 'الكتاب فيه ٥ صفحة مش مقروءة من ٢٣' } });
ok(line.indexOf('صفحة ٩') >= 0 && line.indexOf('٥ صفحة مش مقروءة') >= 0, 'سطر المصدر مابيقولش الصفحات الناقصة: ' + line);
const workerSrc = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
ok(/pagesRefused: \{ count: refusedPages\.length/.test(workerSrc), 'الصفحات المرفوضة مش متسجلة على الشغلانة');
ok(/bk\.markBook\(bookUrl, \{ pagesRefused/.test(workerSrc), 'الصفحات المرفوضة مش متسجلة على الكتاب');
const evSrc = fs.readFileSync(path.join(PATHS.marsadDir, 'evidence.js'), 'utf8');
ok(/pagesRefused/.test(evSrc) && /note: bookNote/.test(evSrc), 'الاقتباس مابياخدش ملاحظة الصفحات الناقصة');
const booksSrc = fs.readFileSync(path.join(PATHS.marsadDir, 'books.js'), 'utf8');
ok(/pagesRefused: b\.pagesRefused \|\| null/.test(booksSrc), 'حالة الكتاب مابتقولش الصفحات المرفوضة');

/* ٧ب) مجموعة الجولة التانية: نفس القواعد، ملفات جديدة */
const xobj = read('M_xobj.pdf');
ok(xobj.quality.usable === false, 'محتوى جوّه XObject عدّى (الخط بايظ ومفيش صفحة ادّعت إنها بترسمه)');
ok(/لله|باهلل/.test(xobj.quality.why), 'سبب رفض XObject مش بيسمّي الشكل: ' + xobj.quality.why);

const grade = read('H_grade.pdf');
ok(grade.quality.usable === true, 'كشف درجات اترفض (خلايا أ/ب/ج/د): ' + grade.quality.why);

const names115 = read('I2.pdf');
ok(names115.quality.usable === true, 'صفحة ١١٥ اسم اترفضت: ' + names115.quality.why);

const la = read('L_la.pdf');
ok(la.quality.usable === false, 'ملف «ال» بدل «لا» عدّى');
ok(/لا|الخط/.test(la.quality.why) && !/أعمدة/.test(la.quality.why), 'سبب رفض «ال» غلط: ' + la.quality.why);

/* K2: الحذف جوّه كلمة طويلة بيسيب حرفين على كل ناحية، فمابيبانش كحرف مفرد — العيب
   معروف ومكتوب في STATE.md، والاختبار بيثبّت الحالة الحالية عشان أي تغيير يبان. */
const k2 = read('K2.pdf');
ok(k2.quality.usable === true, 'K2 بقى بيترفض — راجع القاعدة والملاحظة في STATE.md');

/* ٨) مفيش رفض لشكل سليم: الحرف المفرد في خلية جدول مش عيب، وصندوق المعلومات مش عمودين */
const pdfSrc = fs.readFileSync(path.join(PATHS.marsadDir, 'pdf.js'), 'utf8');
ok(/aloneInCell/.test(pdfSrc), 'الحرف المفرد في خلية جدول لسه بيتحسب عيب');
ok(/splitInside >= 8 && share > 0\.12/.test(pdfSrc), 'عتبة الحروف المفردة ضيّقة (هترفض جداول درجات)');
ok(/median\(bandCells\[0\]\) < 30/.test(pdfSrc), 'قاعدة الأعمدة مابتفرّقش بين مقال وصندوق معلومات');
const fmSrc = fs.readFileSync(path.join(PATHS.marsadDir, 'fontmap.js'), 'utf8');
ok(/claimed\[b\.num\]/.test(fmSrc), 'مفيش حكم متحفظ لما الخط البايظ ماحدش بيدّعي إنه بيرسمه (XObject)');

/* ٩) البوابة: مفتوحة افتراضياً، والرفض بيشيل بس، وكل بند بيتتبّع بمصدره */
const mainSrc2 = fs.readFileSync(PATHS.mainFile, 'utf8');
ok(/if \(s\.marsadReviewGate !== true\) s\.marsadReviewGate = false;/.test(mainSrc2), 'البوابة مش مفتوحة افتراضياً');
ok(/reviewGate: settings\(\)\.marsadReviewGate === true/.test(mainSrc2), 'main مابيوصلش البوابة صح');
ok(!/emptyReason/.test(mainSrc2), 'لسه فيه «مفيش مادة معتمدة» اللي محمد رفضها');
const evSrc2 = fs.readFileSync(path.join(PATHS.marsadDir, 'evidence.js'), 'utf8');
ok(/if \(reviewGate && !\(decision && decision\.action === 'accept'\)\) return;/.test(evSrc2), 'الرفض مش بيشيل لما البوابة مقفولة');
ok(!/emptyReason/.test(evSrc2), 'evidence لسه بيبعت «مفيش مادة معتمدة»');
const uiAll = fs.readFileSync(path.join(PATHS.uiDir, 'ui.js'), 'utf8');
ok(!/البوابة شاملة/.test(uiAll), 'الواجهة لسه بتقول إن البوابة شاملة');
ok(/البوابة مفتوحة \(الافتراضي\)/.test(uiAll), 'الواجهة مابتقولش إن البوابة مفتوحة افتراضياً');
ok(/كلها مرفوضة منك/.test(uiAll), 'مفيش جملة للحالة «المادة اتجمعت وكلها مرفوضة»');

console.log('marsad-review-set.test.js: ' + n + ' تحقق');
