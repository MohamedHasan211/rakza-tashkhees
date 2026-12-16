/* marsad-source-status.test.js — حالة آخر محاولة في شاشة المصادر.

   محمد (١٦ ديسمبر، 148475266، ومعه صورة): نفس المصدر مكتوب فوقه «آخر محاولة نجحت»
   وتحته «آخر محاولة فشلت» ونفس رسالة الخطأ مرتين. السبب في الكود: الحالة العامة
   للمصدر (state) كانت هي اللي بتكتب العنوان، بينما lastError من محاولة قديمة كان
   بيتطبع كل مرة بلا شرط. الاختبار بيثبت إن الحقيقة بقت واحدة: آخر محاولة. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const PATHS = require('./_paths');
const { createSources } = require(path.join(PATHS.marsadDir, 'sources.js'));
const why = require(path.join(PATHS.marsadDir, 'why.js'));

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
const tmp = function () { return fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-src-')); };

/* ---------- ١) سجل قديم: state='ok' و lastError متسجل — ده شكل التناقض ---------- */
{
  const root = tmp();
  const file = path.join(root, 'collector.json');
  fs.writeFileSync(file, JSON.stringify({
    sources: [{
      url: 'https://example.org/feed/', kind: 'feed', state: 'ok', reason: '',
      lastError: 'فشل الطلب: حصل خطأ تقني — التفاصيل في السجل',
      lastFetchAt: '2026-12-15T09:30:00.000Z', tries: 70, items: 5, collected: 0
    }],
    requests: []
  }));
  const src = createSources({ root: root, file: file, get: async function () { throw new Error('unused'); } });
  const rec = src.list().sources[0];
  ok(!!rec.lastAttempt, 'السجل القديم ماترحّلش لآخر محاولة');
  /* السجل القديم مافيهوش وقت للفشل: الترتيب مش معروف، فالنتيجة «مش معروفة» —
     مش «فشلت» ومش «نجحت». اختراع ترتيب هو نفس نوع الغلط اللي محمد شافه. */
  ok(rec.lastAttempt.ok === null && rec.lastAttempt.unknown === true,
    'سجل قديم من غير ترتيب اتحسب نتيجة معروفة (' + rec.lastAttempt.ok + ')');
  ok(rec.lastAttempt.at === null, 'وقت مخترع لمحاولة مش معروفة');
  ok(/خطأ تقني/.test(rec.lastAttempt.why), 'سبب آخر محاولة مش متسجل');
  ok(rec.state === 'ok', 'الحالة العامة اتغيرت — المصدر نجح قبل كده فعلاً');
}

/* ---------- ٢) فشل بعد نجاح: المحاولة الأخيرة هي اللي تتحسب ---------- */
async function main() {
  {
    const root = tmp();
    const file = path.join(root, 'collector.json');
    fs.writeFileSync(file, JSON.stringify({
      sources: [{ url: 'https://example.org/feed/', kind: 'feed', state: 'ok', reason: '', lastFetchAt: '2026-12-15T09:00:00.000Z', tries: 2, items: 5, collected: 0 }],
      requests: []
    }));
    const src = createSources({
      root: root, file: file,
      get: async function () { throw Object.assign(new Error('getaddrinfo ENOTFOUND example.org'), { code: 'ENOTFOUND' }); }
    });
    await src.cycle();
    const rec = src.list().sources[0];
    ok(rec.lastAttempt && rec.lastAttempt.ok === false, 'فشل بعد نجاح ماسجّلش آخر محاولة فاشلة');
    ok(/مش لاقي عنوان/.test(rec.lastAttempt.why), 'سبب الفشل مش مفهوم بالعربي: ' + rec.lastAttempt.why);
    ok(rec.state === 'ok', 'مصدر كان شغال اتقلب مرفوض من محاولة واحدة');
    ok(rec.fails === 1, 'عدد المحاولات الفاشلة مش بيتعد');
  }

  /* ---------- ٣) نجاح بعد فشل: رسالة الفشل القديمة بتتشال ---------- */
  {
    const root = tmp();
    const file = path.join(root, 'collector.json');
    fs.writeFileSync(file, JSON.stringify({
      sources: [{ url: 'https://example.org/feed/', kind: 'feed', state: 'ok', reason: '', lastError: 'فشل الطلب: قديم', lastFetchAt: '2026-12-15T09:00:00.000Z', tries: 3, items: 5, collected: 0 }],
      requests: []
    }));
    const src = createSources({
      root: root, file: file,
      get: async function () {
        return { status: 200, headers: {}, contentType: 'application/rss+xml',
          body: '<?xml version="1.0"?><rss><channel><item><title>a</title><link>https://example.org/a</link></item></channel></rss>' };
      }
    });
    await src.cycle();
    const rec = src.list().sources[0];
    ok(rec.lastAttempt && rec.lastAttempt.ok === true, 'نجاح ماسجّلش آخر محاولة ناجحة');
    ok(!rec.lastError, 'رسالة فشل قديمة فضلت بعد نجاح — دي اللي بتطلع «فشلت» تحت «نجحت»');
    ok(rec.fails === 0, 'عدّاد الفشل ماتصفّرش بعد النجاح');
  }

  /* ---------- ٤) الشاشة: العنوان من آخر محاولة، وسبب واحد مرة واحدة ---------- */
  {
    const ui4 = fs.readFileSync(path.join(PATHS.appDir, 'ui', '_parts', 'ui.4.txt'), 'utf8');
    const block = ui4.slice(ui4.indexOf('srcs.slice().reverse()'), ui4.indexOf("el('h2', { text: 'مطلوب من برّه' })"));
    ok(/x\.lastAttempt/.test(block), 'الشاشة مابتقراش آخر محاولة');
    ok(!/var lastOk = x\.state === 'ok'/.test(block), 'العنوان لسه من الحالة العامة');
    const prints = (block.match(/why\.slice\(0, 180\)/g) || []).length;
    ok(prints === 1, 'سبب الفشل بيتطبع ' + prints + ' مرة');
    ok(!/آخر محاولة فشلت: ' \+ x\.lastError/.test(block), 'سطر «آخر محاولة فشلت» القديم لسه موجود');
    ok(/نجح قبل كده/.test(block), 'مفيش سطر بيفرّق بين «المصدر شغال» و«آخر محاولة فشلت»');
    ok(/مش معروفة/.test(block), 'مفيش حالة «مش معروفة» لما الترتيب مش معروف');
    ok(!/بطّلنا نجرّبه/.test(block), 'سياسة وقف المحاولة لسه في الشاشة — المفروض تتحط لوحدها');
  }

  /* ---------- ٥) الأخطاء المش معروفة بتتسمّى ---------- */
  {
    ok(/مش مفهوم/.test(why.arabicWhy(new Error('Parse Error: Expected HTTP/'))), 'رد مش مفهوم لسه «خطأ تقني»');
    ok(/اتقطع|ECONNRESET/.test(why.arabicWhy(Object.assign(new Error('boom'), { code: 'ECONNRESET' }))), 'كود الخطأ مش ظاهر لما الرسالة مش معروفة');
  }

  console.log('marsad-source-status.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
  if (fail) process.exit(1);
}

main().catch(function (e) { console.log('FAIL: ' + (e && e.message)); process.exit(1); });
