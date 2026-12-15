/* marsad-local-books.test.js — كتب من جهاز محمد: ملف، فولدر، وفئة من اسم الفولدر.

   القاعدة اللي اتفقت عليها (بكلامه): فولدر لكل فئة، واسم الفولدر هو الفئة زي ما هو
   مكتوب، والكتب اللي في الجذر بتبقى «غير مصنّف». مفيش تخمين فئة من اسم الكتاب ولا
   من محتواه — الاختبار بيفشل لو حد خمّن.

   وTXT: محمد قال PDF وEPUB وTXT، فلازم التلاتة يتقروا فعلاً — مش يتقالوا. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const PATHS = require('./_paths');
const books = require(path.join(PATHS.marsadDir, 'books.js'));

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
const tmp = function () { return fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-lb-')); };

/* ---------- ١) قراءة الفولدر: فولدر لكل فئة ---------- */
{
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'loose.pdf'), 'x');
  fs.writeFileSync(path.join(dir, 'loose2.txt'), 'نص');
  fs.writeFileSync(path.join(dir, 'notes.docx'), 'مش كتاب');       // مش صيغة مقروءة
  fs.mkdirSync(path.join(dir, 'فقه'));
  fs.writeFileSync(path.join(dir, 'فقه', 'a.epub'), 'e');
  fs.writeFileSync(path.join(dir, 'فقه', 'b.pdf'), 'p');
  fs.mkdirSync(path.join(dir, 'تفسير'));
  fs.writeFileSync(path.join(dir, 'تفسير', 'c.txt'), 't');
  fs.mkdirSync(path.join(dir, 'فاضل'));
  fs.mkdirSync(path.join(dir, 'فقه', 'جوه-جوه'));
  fs.writeFileSync(path.join(dir, 'فقه', 'جوه-جوه', 'deep.pdf'), 'd');

  const list = books.scanBookFolder(dir);
  const byCat = {};
  list.forEach(function (i) { byCat[i.category] = (byCat[i.category] || 0) + 1; });
  ok(list.length === 5, 'خمس كتب اتقروا (اتنين في الجذر + اتنين في فقه + واحد في تفسير) — لقيت ' + list.length);
  ok(byCat[books.UNCATEGORIZED] === 2, 'الكتب اللي في الجذر تحت «غير مصنّف» — ' + byCat[books.UNCATEGORIZED]);
  ok(byCat['فقه'] === 2, 'فئة «فقه» باسم الفولدر زي ما هو');
  ok(byCat['تفسير'] === 1, 'فئة «تفسير» باسم الفولدر زي ما هو');
  ok(!byCat['فاضل'], 'فولدر فاضي مايدخلش فئة');
  ok(!list.some(function (i) { return /deep\.pdf$/.test(i.file); }), 'الفولدرات المتداخلة مااتقرتش — فولدر واحد لكل فئة');
  ok(!list.some(function (i) { return /notes\.docx$/.test(i.file); }), 'ملف مش كتاب مايدخلش الطابور');
  ok(list.every(function (i) { return i.category && i.file; }), 'كل مدخل له ملف وفئة');
}

/* ---------- ٢) النسخ لمجلد مرصد ---------- */
{
  const root = tmp();
  const src = path.join(tmp(), 'كتابي.txt');
  const body = 'الفقرة الأولى.\n\nالفقرة التانية.';
  fs.writeFileSync(src, body);
  const r = books.copyLocalBook(root, src, '');
  ok(r.format === 'txt', 'الصيغة من الامتداد (' + r.format + ')');
  ok(r.category === books.UNCATEGORIZED, 'من غير فئة = «غير مصنّف»');
  ok(r.title === 'كتابي', 'العنوان من اسم الملف: ' + r.title);
  ok(fs.existsSync(r.file), 'الكتاب اتنسخ جوه مرصد');
  ok(fs.readFileSync(r.file, 'utf8') === body, 'النسخة نفس المحتوى بالحرف');
  ok(r.file.indexOf(path.join(root, 'media', 'books', 'local')) === 0, 'النسخة في media/books/local');
  const again = books.copyLocalBook(root, src, 'فقه');
  ok(again.file === r.file, 'نفس الكتاب مرتين = نسخة واحدة (بالبصمة)');
  ok(again.category === 'فقه', 'الفئة بتتسجل زي ما جت');

  let threw = false;
  try { books.copyLocalBook(root, path.join(root, 'x.mobi'), 'فقه'); } catch (e) { threw = true; }
  ok(threw, 'صيغة مش مقروءة بترمي رسالة واضحة مش بتضيف صامت');
}

/* ---------- ٣) TXT بيتقري فعلاً ---------- */
{
  const dir = tmp();
  const f = path.join(dir, 'b.txt');
  fs.writeFileSync(f, 'فقرة أولى فيها كلام.\r\n\r\nفقرة تانية فيها كلام أكتر.\n\nفقرة تالتة.');
  const doc = books.createBooks({ root: tmp() }).readFile(f, 'txt');
  ok(doc.format === 'txt' && doc.segments.length === 3, 'تلات فقرات من بلوكين فاضيين (' + doc.segments.length + ')');
  ok(doc.segments[0].text.indexOf('\r') < 0, 'أسطر ويندوز اتنضفت');
  ok(doc.segments[1].text === 'فقرة تانية فيها كلام أكتر.', 'النص زي ما هو: ' + doc.segments[1].text);
  ok(doc.quality && doc.quality.ok === true, 'الجودة: مقروء');
  ok(doc.segments.every(function (s) { return s.id && s.paragraph && s.text; }), 'كل مقطع له معرّف ورقم وفقرة');

  const one = path.join(dir, 'one.txt');
  fs.writeFileSync(one, 'سطر أول\nسطر تاني\nسطر تالت');
  const d2 = books.createBooks({ root: tmp() }).readFile(one, 'txt');
  ok(d2.segments.length === 3, 'نص من غير سطور فاضية بيتقسم سطور (' + d2.segments.length + ')');
}

/* ---------- ٤) التوصيل: زرارين، مسارين، ونفس الطابور ---------- */
{
  const main = fs.readFileSync(path.join(PATHS.appDir, 'main.js'), 'utf8');
  ok(/marsad:add-book'/.test(main) && /marsad:add-book-folder'/.test(main), 'مفيش مسارين للكتب من الجهاز');
  ok(/scanBookFolder\(/.test(main) && /copyLocalBook\(/.test(main), 'الفولدر بيتقرا والكتاب بيتنسخ من مكان تاني');
  ok(/kind: 'book'/.test(main) && /collected: \{ file: local\.file/.test(main), 'الكتاب مابيدخلش الطابور ككتاب بملفه');
  ok(/'pdf', 'epub', 'txt'/.test(main), 'فلتر الملفات مش فيه التلات صيغ');
  ok(/category: local\.category/.test(main), 'الفئة مش متسجلة على الشغلانة');

  const preload = fs.readFileSync(path.join(PATHS.appDir, 'preload.js'), 'utf8');
  ok(/addBook:/.test(preload) && /addBookFolder:/.test(preload), 'الواجهة مابتوصلش للزرارين');

  const ui = fs.readdirSync(path.join(PATHS.appDir, 'ui', '_parts')).filter(function (f) { return /^ui\.\d+\.txt$/.test(f); })
    .map(function (f) { return fs.readFileSync(path.join(PATHS.appDir, 'ui', '_parts', f), 'utf8'); }).join('\n');
  ok(/ضيف كتاب من الجهاز/.test(ui), 'زرار الكتاب مش في الشاشة');
  ok(/ضيف فولدر كتب/.test(ui), 'زرار الفولدر مش في الشاشة');
  ok(/غير مصنّف/.test(ui), 'الشاشة مابتقولش إيه اللي يحصل للكتب اللي في الجذر');
  ok(/لازم تتحوّل/.test(ui), 'الشاشة مابتقولش إن الصيغ التانية محتاجة تحويل');

  /* الطابور واحد والعامل بيمشي ورا بعضه: مفيش مسار تاني بيشتغل بالتوازي */
  const worker = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
  ok((worker.match(/for \(;;\)/g) || []).length >= 1 || /await processJob/.test(worker), 'العامل لسه بيمشي شغلانة واحدة في المرة');
}

/* ---------- ٥) كتاب TXT من الجهاز: العامل بيقراه ويخلص عليه فعلاً ----------
   مش مكالمة دالة: العامل بيتشغّل كعملية، بياخد الشغلانة من الطابور، بيقرا الملف
   من مكانه اللي اتنسخ فيه، بيحكم عليه، ويسيب أثره. */
{
  const { execFileSync } = require('child_process');
  const { Store } = require(path.join(PATHS.marsadDir, 'store.js'));
  const tmp = function () { return fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-lb-e2e-')); };
  const dir = tmp();
  const rolePath = path.join(dir, 'role.json');
  fs.writeFileSync(rolePath, JSON.stringify({ name: 'rakza', storage: './data', browserProfile: './prof', collectors: ['books'], measures: [] }));
  const root = path.join(dir, 'data');
  const src = path.join(dir, 'كتاب.txt');
  fs.writeFileSync(src, 'فقرة أولى فيها كلام كتير عن حاجة مهمة جداً في الموضوع ده.\n\nفقرة تانية فيها كلام تاني خالص عن حاجة تانية تماماً ومختلفة.\n\nفقرة تالتة فيها كلام كتير أوي عن موضوع تالت مختلف.');
  const loc = books.copyLocalBook(root, src, 'فقه');
  const store = new Store(root);
  const job = store.addJob({
    kind: 'book', source: loc.file, sourceUrl: loc.file, format: loc.format,
    category: loc.category, title: loc.title, collected: { file: loc.file, bytes: loc.bytes, format: loc.format }
  });
  let workerOut = '';
  try {
    execFileSync(process.execPath, [path.join(PATHS.marsadDir, 'worker.js'), rolePath, 'once'], { stdio: 'pipe', timeout: 120000 });
  } catch (e) { workerOut = String(e.stdout || '') + String(e.stderr || ''); }
  const j = new Store(root).getJob(job.id);
  ok(j.state === 'done' && j.stage === 'done', 'الشغلانة خلصت (state=' + j.state + ' stage=' + j.stage + ') ' + workerOut.slice(-200));
  ok(j.readable === true, 'الكتاب اتقرا كمقروء مش «مش مقروء»');
  ok(j.gate && j.gate.pooled >= 1, 'البوابة حكمت على الفقرات: ' + JSON.stringify(j.gate));
  ok(j.category === 'فقه', 'الفئة فضلت مع الشغلانة بعد القراءة (' + j.category + ')');
  ok(fs.existsSync(path.join(root, 'text', job.id, 'gate.json')), 'أثر البوابة مكتوب على القرص');
}

/* ---------- ٦) PDF من الجهاز: نفس المسار، لو pdftotext موجود ---------- */
{
  const { execFileSync } = require('child_process');
  const { Store } = require(path.join(PATHS.marsadDir, 'store.js'));
  let hasPdf = false;
  try { execFileSync('pdftotext', ['-v'], { stdio: 'ignore' }); hasPdf = true; } catch (e) { hasPdf = false; }
  if (!hasPdf) {
    console.log('      (pdftotext مش موجود هنا — اختبار PDF من الجهاز بيتخطى، والرانر بيشغّله)');
  } else {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-lb-pdf-'));
    const rolePath = path.join(dir, 'role.json');
    fs.writeFileSync(rolePath, JSON.stringify({ name: 'rakza', storage: './data', browserProfile: './prof', collectors: ['books'], measures: [] }));
    const root = path.join(dir, 'data');
    const fixture = path.join(PATHS.appDir, 'test', 'fixtures', 'review', 'I2.pdf');
    const loc = books.copyLocalBook(root, fixture, 'تفسير');
    ok(loc.format === 'pdf', 'الصيغة اتقريت من الامتداد (pdf)');
    const job = new Store(root).addJob({
      kind: 'book', source: loc.file, sourceUrl: loc.file, format: loc.format,
      category: loc.category, title: loc.title, collected: { file: loc.file, bytes: loc.bytes, format: loc.format }
    });
    try { execFileSync(process.execPath, [path.join(PATHS.marsadDir, 'worker.js'), rolePath, 'once'], { stdio: 'pipe', timeout: 120000 }); } catch (e) {}
    const j = new Store(root).getJob(job.id);
    ok(j.state === 'done' && j.stage === 'done', 'كتاب PDF من الجهاز خلص (stage=' + j.stage + ')');
    ok(j.readable === true && j.gate && j.gate.pooled >= 1, 'اتقرا والبوابة حكمت عليه: ' + JSON.stringify(j.gate));
    ok(j.category === 'تفسير', 'الفئة فضلت مع الشغلانة (' + j.category + ')');
  }
}

console.log('marsad-local-books.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);
