/* book-epub.test.js — قراءة EPUB من غير ما نضيّع ولا مقطع من غير ما نقول.
   اللي الاختبار بيحرسه:
   1. الترتيب من الـspine، مش من أسماء الملفات (كتاب فيه ch10 قبل ch2 مايتقلبش).
   2. الموضع فصل + مقطع + عنوان الفصل، ومفيش رقم صفحة مخترع.
   3. كتاب محمي بـDRM أو بمقاس ثابت بيترفض بجملة واحدة، مش بيتراق نصه.
   4. المقاطع اللي بتتشال بتتعد وتتسمّى زي صفحات الـPDF. */
'use strict';
const P = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

const epub = require(path.join(P.root, 'app', 'marsad', 'epub.js'));
const books = require(path.join(P.root, 'app', 'marsad', 'books.js'));
const evidence = require(path.join(P.root, 'app', 'marsad', 'evidence.js'));

/* ---------- كاتب ZIP صغير (stored) عشان الاختبار يبني كتب حقيقية بنفسه ---------- */
function crc32(buf) {
  let c, crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    c = (crc ^ buf[i]) & 0xFF;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function makeZip(entries) {
  const locals = [], centrals = [];
  let off = 0;
  entries.forEach(function (e) {
    const name = Buffer.from(e[0], 'utf8');
    const data = Buffer.from(e[1], 'utf8');
    const crc = crc32(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt16LE(0, 8); lh.writeUInt16LE(0, 10); lh.writeUInt16LE(0, 12);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28);
    locals.push(lh, name, data);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(0, 10); ch.writeUInt16LE(0, 12); ch.writeUInt16LE(0, 14);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(off, 42);
    centrals.push(ch, name);
    off += 30 + name.length + data.length;
  });
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(off, 16);
  return Buffer.concat(locals.concat([cd, eocd]));
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'epubtest-'));

function container(opfPath) {
  return '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">' +
    '<rootfiles><rootfile full-path="' + opfPath + '" media-type="application/oebps-package+xml"/></rootfiles></container>';
}
function chapter(title, paras) {
  return '<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>' + title + '</title></head><body>' +
    '<h1>' + title + '</h1>' + paras.map(function (t) { return '<p>' + t + '</p>'; }).join('') + '</body></html>';
}
function build(file, opts) {
  const items = opts.items, spine = opts.spine;
  const opf = '<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">' +
    '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>' + (opts.title || 'كتاب') + '</dc:title>' +
    (opts.extraMeta || '') + '</metadata><manifest>' +
    items.map(function (it, i) { return '<item id="' + it.id + '" href="' + it.href + '" media-type="application/xhtml+xml"/>'; }).join('') +
    '</manifest><spine>' + spine.map(function (id) { return '<itemref idref="' + id + '"/>'; }).join('') + '</spine></package>';
  const entries = [['mimetype', 'application/epub+zip'], ['META-INF/container.xml', container('OEBPS/content.opf')], ['OEBPS/content.opf', opf]];
  items.forEach(function (it) { entries.push(['OEBPS/' + it.href, it.html]); });
  (opts.extra || []).forEach(function (e) { entries.push(e); });
  const buf = makeZip(entries);
  const p = path.join(tmp, file);
  fs.writeFileSync(p, buf);
  return p;
}

/* ---------- 1) الترتيب من الـspine مش أبجديًا ---------- */
const P1 = 'الجملة بتتكتب مرة واحدة وبتتكرر في الفصل اللي بعدها عشان النص يبقى طويل كفاية للبوابة.';
const book = build('order.epub', {
  title: 'كتاب الترتيب',
  items: [
    { id: 'c1', href: 'ch10.xhtml', html: chapter('المقدمة', [P1, P1]) },
    { id: 'c2', href: 'ch2.xhtml', html: chapter('الأساس', [P1, P1, P1]) },
    { id: 'c3', href: 'ch1.xhtml', html: chapter('الختام', [P1]) }
  ],
  spine: ['c1', 'c2', 'c3']
});
const r1 = epub.extract(book);
ok(r1.chapters.length === 3, 'الكتاب اتقري بثلاث فصول (' + r1.chapters.length + ')');
ok(r1.chapters.map(function (c) { return c.title; }).join('|') === 'المقدمة|الأساس|الختام',
  'الترتيب زي الـspine: ' + r1.chapters.map(function (c) { return c.title; }).join('|'));
/* عنوان الفصل بيتعد مقطع زي الأول (العنوان سطر من نص الفصل)، فالفصل الأول ٣ والتاني ٤ */
ok(r1.chapters[0].paragraphs.length === 3 && r1.chapters[1].paragraphs.length === 4, 'عدد المقاطع لكل فصل صح');
ok(r1.chapters[1].paragraphs[2].paragraph === 3, 'ترقيم المقطع جوه الفصل متصل');
ok(r1.locator === 'chapter', 'الموضع «فصل ومقطع» مش صفحة');
ok(!/page/i.test(JSON.stringify(r1.chapters[0])), 'مفيش رقم صفحة مخترع في الفصل');
ok(r1.quality.usable === true, 'الكتاب العربي السليم مقروء: ' + r1.quality.why);

/* ---------- 2) الموضع بيوصل لسطر مصدر بيتقري ---------- */
const bk = books.createBooks({ root: tmp, log: function () {} });
const doc = bk.readFile(book, 'epub');
ok(doc.format === 'epub' && doc.locator === 'chapter', 'readFile بيرجّع epub بموضع فصل');
const seg = doc.segments.filter(function (s) { return s.id === 'c2.3'; })[0];
ok(!!seg && seg.chapter === 2 && seg.paragraph === 3 && seg.chapterTitle === 'الأساس',
  'المقطع c2.3 شايل الفصل والمقطع وعنوان الفصل');
const loc = evidence.locatorFor(seg);
ok(loc.type === 'chapter' && loc.chapter === '2' && loc.paragraph === 3, 'locatorFor بيرجّع فصل ومقطع');
ok(loc.label.indexOf('الأساس') >= 0 && loc.label.indexOf('٣') >= 0,
  'عنوان الفصل ورقم المقطع في نفس السطر: ' + loc.label);
ok(loc.label.indexOf('صفحة') < 0, 'السطر مابيقولش صفحة');

/* ---------- 3) كتاب محمي بـDRM: رفض بجملة واحدة ---------- */
const drmBook = build('drm.epub', {
  items: [{ id: 'c1', href: 'ch1.xhtml', html: chapter('فصل', [P1]) }],
  spine: ['c1'],
  extra: [['META-INF/encryption.xml', '<?xml version="1.0"?><encryption xmlns:enc="http://www.w3.org/2001/04/xmlenc#">' +
    '<enc:EncryptedData><enc:CipherData><enc:CipherReference URI="OEBPS/ch1.xhtml"/></enc:CipherData></enc:EncryptedData></encryption>']]
});
const r2 = epub.extract(drmBook);
ok(r2.refused && r2.refused.kind === 'drm', 'الكتاب المشفّر اترفض كـDRM');
ok(r2.quality.usable === false, 'المشفّر مش مقروء');
ok(r2.chapters.length === 0, 'المشفّر مافيش منه ولا فصل اتقري');
ok(/DRM/.test(r2.quality.why) && r2.quality.why.split('.').length <= 2, 'سبب الرفض جملة واحدة: ' + r2.quality.why);
const doc2 = bk.readFile(drmBook, 'epub');
ok(doc2.segments.length === 0 && doc2.refused && doc2.refused.kind === 'drm', 'readFile مابيطلّعش مقاطع من كتاب مشفّر');

/* ---------- 4) كتاب بمقاس ثابت: رفض بجملة واحدة ---------- */
const fixedBook = build('fixed.epub', {
  items: [{ id: 'c1', href: 'ch1.xhtml', html: chapter('فصل', [P1]) }],
  spine: ['c1'],
  extraMeta: '<meta property="rendition:layout">pre-paginated</meta>'
});
const r3 = epub.extract(fixedBook);
ok(r3.refused && r3.refused.kind === 'fixed', 'كتاب المقاس الثابت اترفض');
ok(r3.quality.usable === false && r3.chapters.length === 0, 'المقاس الثابت مافيش منه نص اتقري');
ok(/fixed layout/.test(r3.quality.why), 'سبب الرفض بيقول مقاس ثابت: ' + r3.quality.why);

/* كتاب عادي مافيهوش الميتا دي لازم يفضل مقروء (الفحص مابيرفضش كتاب سليم) */
ok(r1.refused === undefined, 'الكتاب العادي مرفضش بالغلط');

/* ---------- 5) المقاطع اللي بتتشال بتتعد وتتسمّى ---------- */
const withImages = '<?xml version="1.0" encoding="utf-8"?><html><head><title>صور</title></head><body>' +
  '<h1>فصل فيه صور</h1><p>' + P1 + '</p><p><img src="a.png" alt=""/></p><div> </div><p>ا</p><p>' + P1 + '</p></body></html>';
const dropBook = build('drop.epub', {
  items: [{ id: 'c1', href: 'ch1.xhtml', html: withImages }],
  spine: ['c1']
});
const r4 = epub.extract(dropBook);
ok(r4.quality.usable === true, 'الكتاب اللي فيه صور لسه مقروء');
ok(r4.chapters[0].paragraphs.length === 3, 'المقاطع المقروءة ٣: العنوان وكلامين (' + r4.chapters[0].paragraphs.length + ')');
ok(r4.dropped && r4.dropped.count === 3, 'اتشال ٣ مقاطع (' + (r4.dropped && r4.dropped.count) + ')');
ok(r4.dropped.of === 6, 'الإجمالي ٦ مقاطع (' + (r4.dropped && r4.dropped.of) + ')');
const whys = r4.dropped.reasons.map(function (x) { return x.why; }).join(' · ');
ok(/صورة|فراغ/.test(whys), 'سبب الصور مكتوب: ' + whys);
ok(/حرفين/.test(whys), 'سبب السطر القصير مكتوب: ' + whys);
const doc4 = bk.readFile(dropBook, 'epub');
ok(doc4.dropped && doc4.dropped.count === 3, 'readFile بينقل عدّ المقاطع المشالة');

/* ---------- 6) مفيش إسناد مخترع: الموضع بيقول اللي يعرفه بس ---------- */
const noTitle = build('notitle.epub', {
  items: [{ id: 'c1', href: 'x1.xhtml', html: '<?xml version="1.0"?><html><body><p>' + P1 + '</p></body></html>' }],
  spine: ['c1']
});
const r5 = epub.extract(noTitle);
ok(r5.chapters.length === 1 && r5.chapters[0].title === 'فصل 1', 'فصل من غير عنوان بياخد رقمه مش عنوان مخترع');
const loc5 = evidence.locatorFor({ chapter: 1, paragraph: 1, chapterTitle: '' });
ok(loc5.label.indexOf('«') < 0, 'من غير عنوان مافيش أقواس فاضية: ' + loc5.label);

/* ---------- 7) EPUB مقطوع (مش ZIP) بيتقال عليه مش بيتقرا غلط ---------- */
const bad = path.join(tmp, 'bad.epub');
fs.writeFileSync(bad, 'not a zip at all');
let threw = false;
try { epub.extract(bad); } catch (e) { threw = true; }
ok(threw, 'ملف مش ZIP بيرمي خطأ صريح بدل ما يرجّع كتاب فاضي');

console.log((pass + fail) + ' فحص: ' + pass + ' عدّى، ' + fail + ' فشل');
if (fail) process.exit(1);
