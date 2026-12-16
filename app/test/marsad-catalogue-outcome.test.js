/* marsad-catalogue-outcome.test.js — «مفيش كتب» مش «الموقع رفضنا».

   العيب (من سجل محمد، ١١:١٦ م): مكتبة كتب رجّعت تحويل وبعدها HTTP 513، والشغلانة
   خلصت بحالة «تمّ» ومكتوب فيها «مفيش كتب اتلاقت». يعني الطابور قال لمحمد إن البحث
   نجح، والحقيقة إن المصدر رفض الطلب. ده أسوأ من رسالة فشل: بيخليه يفتكر إن المكتبة
   فاضية وهو بيدوّر في المكان الغلط.

   الاختبار بيفشل لو: الرفض رجع «تمّ»، أو الصفحة الفاضية بقت «فشل»، أو رد الموقع
   رجع يتقال كرقم من غير معنى. */
'use strict';
const fs = require('fs');
const path = require('path');
const PATHS = require('./_paths');
const books = require(path.join(PATHS.marsadDir, 'books.js'));

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

/* ---------- ١) رد الموقع بكلام ---------- */
{
  ok(/رفض الوصول \(403\)/.test(books.statusWhy(403)), '403 = رفض وصول: ' + books.statusWhy(403));
  ok(/رفض الوصول \(401\)/.test(books.statusWhy(401)), '401 = رفض وصول');
  ok(/بيحدّ عدد الطلبات \(429\)/.test(books.statusWhy(429)), '429 = تحديد طلبات');
  ok(/رفض الطلب \(513\)/.test(books.statusWhy(513)), '513 = رفض طلب (اللي شافه محمد): ' + books.statusWhy(513));
  ok(/حماية من البوتات/.test(books.statusWhy(503)), '5xx بيقول إنها حماية/موقع واقع');
  ok(/مش موجودة \(404\)/.test(books.statusWhy(404)), '404 = مش موجودة');
  ok(/رجّع 302/.test(books.statusWhy(302)), 'أي كود تاني بيتقال زي ما هو');
}

/* ---------- ٢) نتيجة المكتبة: رفض ≠ فاضي ---------- */
{
  const url = 'https://example.invalid/library';
  const refused = books.catalogueOutcome({ url: url, books: [], blocked: [{ url: url, why: books.statusWhy(513) }], found: 0 });
  ok(refused.state === 'failed', 'مكتبة رفضتنا = شغلانة فاشلة مش ناجحة (' + refused.state + ')');
  ok(/رفض الطلب \(513\)/.test(refused.reason || ''), 'السبب بيقول 513: ' + refused.reason);
  ok(/مش إن الصفحة فاضية/.test(refused.reason || ''), 'وبيفرّق بين الرفض والفاضي');
  ok(refused.ok === false, 'ok=false');

  const empty = books.catalogueOutcome({ url: url, books: [], blocked: [], found: 0 });
  ok(empty.state === 'done', 'صفحة اتفتحت ومفيش كتب = تمّ بصفر (' + empty.state + ')');
  ok(/مفيش كتب/.test(empty.note || ''), 'وبتقول إن مفيش كتب');

  const found = books.catalogueOutcome({ url: url, books: [{ url: 'a.pdf' }, { url: 'b.epub' }], blocked: [], found: 2 });
  ok(found.state === 'done' && found.count === 2, 'مكتبة فيها كتب = تمّ بعددها');
  ok(/اتلاقى 2 كتاب/.test(found.note || ''), 'والملاحظة بتقول العدد: ' + found.note);

  /* الصفحة اتفتحت، وصفحة جواها اترفضت، ومفيش كتب: دي «تمّ» بس بتقول الصفحة المرفوضة */
  const partial = books.catalogueOutcome({ url: url, books: [], blocked: [{ url: url + '/p2', why: books.statusWhy(403) }], found: 0 });
  ok(partial.state === 'done', 'الصفحة الأساسية اتفتحت = تمّ حتى لو صفحة جواها اترفضت');
  ok(/صفحة جواها اترفضت/.test(partial.note || ''), 'وبتذكر الصفحة اللي اترفضت: ' + partial.note);
}

/* ---------- ٣) العامل بيسأل الدالة دي، مش بيقرر بنفسه ---------- */
{
  const worker = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
  ok(/catalogueOutcome\(found\)/.test(worker), 'العامل لسه بيقرر لوحده بدل ما يسأل catalogueOutcome');
  ok(/state: outcome\.state/.test(worker), 'حالة الشغلانة مش جاية من النتيجة');
  ok(!/state: 'done', stage: 'done', note: 'مفيش كتب اتلاقت/.test(worker), 'لسه بيكتب «تمّ» على مكتبة رفضتنا');
  const src = fs.readFileSync(path.join(PATHS.marsadDir, 'books.js'), 'utf8');
  ok(/statusWhy\(res\.status\)/.test(src), 'رد الموقع في discover لسه بيتقال كرقم');
}

console.log('marsad-catalogue-outcome.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);
