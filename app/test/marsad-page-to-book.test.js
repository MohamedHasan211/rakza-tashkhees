/* marsad-page-to-book.test.js — صفحة اتقرا نصها لازم تبقى مادة، مش معاينة ٥٠٠ حرف.

   شكوى محمد (٢٩ ديسمبر): «مرصد مش شغال» و«راكزا مجرد تمبلت». السبب في الكود:
   worker.js بيعمل شغلانة من sum.collected بس (ملفات ميديا اتنزلت)، وصفحة الويب
   نصها بيتقرا وبعدين بيتحفظ منه ٥٠٠ حرف في سجل المصدر — مفيش مادة، فمفيش بنود
   مراجعة، فالتشخيص بيشتغل على لا شيء.

   الاختبار ده بيتطلب حاجة واحدة: صفحة فيها نص حقيقي تطلع شغلانة في الطابور،
   والشغلانة دي تطلع بند في المراجعة. وبيتأكد إن الصفحة اللي نصها قليل ماتطلعش
   شغلانة، وإن نفس الصفحة ماتتكررش في الطابور. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const PATHS = require('./_paths');
const { createSources } = require(path.join(PATHS.marsadDir, 'sources.js'));
const { Store } = require(path.join(PATHS.marsadDir, 'store.js'));
const { createEvidence } = require(path.join(PATHS.marsadDir, 'evidence.js'));

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

/* نص حقيقي: فقرتين، كل واحدة أطول من أي حد أدنى معقول */
const LONG = 'المتدرّب بيقول إنه بيلخبط وهو بيشرح الفكرة للفريق، وده بيحصل بعد أول سؤال من حد في الفريق. ' +
  'لما بيتسأل سؤال في نص الشرح بيرجع للنقطة الأولى ويبدأ من جديد، واللي بيسمعه بيحس إن الكلام اتلخبط. ' +
  'المهم إن اللخبطة مش في المعلومة نفسها، هي في ترتيب الكلام وقت المقاطعة.';

function fixture(text) {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-page-'));
  const root = path.join(t, 'marsad-data', 'rakza');
  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(path.join(t, 'marsad'), { recursive: true });
  fs.writeFileSync(path.join(t, 'marsad', 'role.json'), JSON.stringify({
    name: 'rakza', storage: '../marsad-data/rakza', browserProfile: '../marsad-browser/rakza',
    collectors: ['web', 'books'], measures: []
  }));
  fs.writeFileSync(path.join(root, 'collector.json'), JSON.stringify({
    sources: [{ url: 'https://example.org/article', kind: 'page', state: 'new', reason: '', lastFetchAt: null, items: 0, collected: 0 }],
    requests: []
  }));
  const html = '<html><body><article><p>' + text + '</p></article></body></html>';
  return {
    t: t, root: root,
    get: async function () {
      return { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, contentType: 'text/html', body: Buffer.from(html, 'utf8'), finalUrl: 'https://example.org/article' };
    }
  };
}

async function main() {
  /* ---------- ١) صفحة بنص حقيقي = شغلانة في الطابور ---------- */
  const a = fixture(LONG);
  const srcA = createSources({ root: a.root, get: a.get, log: function () {} });
  await srcA.cycle({});

  const jobs = new Store(a.root).queue().jobs || [];
  const book = jobs.filter(function (j) { return j.kind === 'book'; })[0];
  ok(!!book, 'الصفحة اللي فيها نص ماعملتش شغلانة (شغلانات: ' + jobs.length + ')');
  ok(book && book.format === 'txt', 'الشغلانة مش من نوع نص: ' + (book && book.format));
  ok(book && book.sourceUrl === 'https://example.org/article', 'الشغلانة مش مربوطة برابط الصفحة');
  ok(book && book.source && fs.existsSync(book.source), 'ملف النص مش مكتوب على القرص');
  ok(book && fs.readFileSync(book.source, 'utf8').indexOf('بيلخبط') >= 0, 'ملف النص مش فيه كلام الصفحة');

  /* ---------- ٢) الشغلانة بتطلع بند في المراجعة ---------- */
  if (book) {
    try {
      execFileSync(process.execPath, [path.join(PATHS.marsadDir, 'worker.js'), path.join(a.t, 'marsad', 'role.json'), 'once'],
        { encoding: 'utf8', timeout: 60000, env: Object.assign({}, process.env, { MARSAD_FETCH: '0' }) });
    } catch (e) { /* الشغلانة نفسها بتسجل فشلها */ }
    const ev = createEvidence({ root: a.root, reviewGate: false });
    const items = ev.items();
    ok(items.length >= 1, 'الشغلانة ماطلعتش بند مراجعة (البنود: ' + items.length + ')');
    ok(items.length && String(items[0].text || '').length > 20, 'بند المراجعة فاضي من النص');
  }

  /* ---------- ٣) دورة تانية ماتضيفش نفس الصفحة تاني ---------- */
  const srcA2 = createSources({ root: a.root, get: a.get, log: function () {} });
  await srcA2.cycle({});
  const jobs2 = new Store(a.root).queue().jobs || [];
  ok(jobs2.filter(function (j) { return j.kind === 'book'; }).length === 1, 'نفس الصفحة اتضافت مرتين في الطابور');

  /* ---------- ٤) صفحة بنص قليل ماتطلعش شغلانة ---------- */
  const b = fixture('سطر قصير بس.');
  const srcB = createSources({ root: b.root, get: b.get, log: function () {} });
  await srcB.cycle({});
  const jobsB = new Store(b.root).queue().jobs || [];
  ok(jobsB.filter(function (j) { return j.kind === 'book'; }).length === 0, 'صفحة نصها قليل طلعت شغلانة');

  console.log('marsad-page-to-book.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
  if (fail) process.exit(1);
}

main().catch(function (e) { console.log('FAIL: ' + (e && e.message)); process.exit(1); });
