/* marsad-attempt-record.test.js — المصدر والشغلانة مابيفضلوش ساكتين.

   من كلام محمد (١٧ ديسمبر): «المصادر والطابور مابيتقدموش ولا بيورّوا فشل — قاعدين
   زي ما هم». التشخيص من الكود: الشاشة كان عندها تلات قراءات بس (نجحت / فشلت /
   لسه ما اتحاولتش)، والدورة كانت بتبدأ من أول القايمة كل مرة، والمصدر المرفوض
   كتير كان بيتخطّى من غير ما يتكتب له سطر، والسبب المسجّل كان بيتقال «مش معروف»
   والسجل فيه السبب.

   الاختبار بيمشي على الطريق الحقيقي: العامل نفسه بيتشغّل كعملية، والدورة بتتندى
   على createSources الحقيقية، والشكل اللي الشاشة بتقراه بيتجمّع من نفس الدالة اللي
   main.js بيناديها (marsad/view.js). مفيش حقن نتيجة ولا grep على الكود، إلا حارس
   واحد في الآخر إن main.js بيستعمل الدالة دي فعلاً.

   بيفشل على كود ٣cedac6 لإن:
   - مفيش marsad/view.js أصلاً (يعني الشاشة مابتعرفش حالة العامل ولا بتقرا السبب من السجل)،
   - المصدر المرفوض كتير بيتخطّى من غير lastSkip،
   - الدورة بتبدأ من أول القايمة كل مرة فاللي في آخرها مابيتشافش. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const PATHS = require('./_paths');

const WORKER = path.join(PATHS.marsadDir, 'worker.js');
const { Store } = require(path.join(PATHS.marsadDir, 'store.js'));
const { createSources } = require(path.join(PATHS.marsadDir, 'sources.js'));

let view = null;
let viewErr = '';
try { view = require(path.join(PATHS.marsadDir, 'view.js')); } catch (e) { view = null; viewErr = String(e && e.message || e); }

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
function fixture() {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-attempt-'));
  fs.mkdirSync(path.join(t, 'marsad'), { recursive: true });
  fs.mkdirSync(path.join(t, 'marsad-data', 'rakza'), { recursive: true });
  fs.writeFileSync(path.join(t, 'marsad', 'role.json'), JSON.stringify({
    name: 'rakza', storage: '../marsad-data/rakza', browserProfile: '../marsad-browser/rakza',
    collectors: ['web'], measures: ['captions', 'transcript', 'scenes', 'ocr', 'motion']
  }, null, 2));
  return { t: t, root: path.join(t, 'marsad-data', 'rakza'), role: path.join(t, 'marsad', 'role.json') };
}
function writeCollector(root, doc) {
  fs.writeFileSync(path.join(root, 'collector.json'), JSON.stringify(doc, null, 2));
}
function readCollector(root) {
  return JSON.parse(fs.readFileSync(path.join(root, 'collector.json'), 'utf8'));
}

/* ---------- ١) الدورة بتمشي على القايمة كلها (cursor) ---------- */
async function cursorTest() {
  const f = fixture();
  const urls = ['https://a.example/one', 'https://b.example/two', 'https://c.example/three'];
  writeCollector(f.root, { sources: urls.map(function (u) { return { url: u, kind: 'page', state: 'new', reason: '', lastFetchAt: null, items: 0, collected: 0, title: '', addedAt: new Date().toISOString() }; }), requests: [] });
  const src = createSources({
    root: f.root,
    get: async function () { return { status: 500, headers: {}, finalUrl: 'https://x/', contentType: 'text/html', body: Buffer.from('<html><body>err</body></html>') }; }
  });
  await src.cycle({ maxSources: 2, maxAdds: 0 });
  let doc = readCollector(f.root);
  const looked = function (d) { return (d.sources || []).filter(function (s) { return !!s.lastLookedAt; }).map(function (s) { return s.url; }); };
  const first = looked(doc);
  ok(first.length === 2, 'الدورة الأولى ماشافتش مصدرين بس: ' + first.length);
  ok(first.indexOf(urls[2]) < 0, 'الدورة الأولى شافت التالت برضه — الميزانية مش شغالة');
  ok(Number(doc.cursor) === 2, 'مفيش مؤشر للدورة الجاية (cursor=' + doc.cursor + ')');

  await src.cycle({ maxSources: 2, maxAdds: 0 });
  doc = readCollector(f.root);
  ok(!!doc.sources[2].lastLookedAt, 'الدورة التانية مارجعتش للمصدر التالت — اللي في آخر القايمة مابيتشافش أبدًا');
  ok(Number(doc.cursor) === 1, 'المؤشر مابيلفش صح بعد الدورة التانية (cursor=' + doc.cursor + ')');
}

/* ---------- ٢) المصدر المرفوض كتير بيتكتب له تخطّي بسببه ووقته ---------- */
async function skipTest() {
  const f = fixture();
  const dead = 'https://dead.example/feed';
  /* park: true = المصدر رفضنا (404/403/دخول). ده اللي بيتوقف بعد كام محاولة. */
  writeCollector(f.root, { sources: [
    { url: dead, kind: 'feed', state: 'refused', park: true, reason: 'الموقع رجّع 404', lastFetchAt: '2026-12-10T09:00:00.000Z', tries: 5, items: 0, collected: 0, title: '', addedAt: '2026-12-09T09:00:00.000Z' },
    { url: 'https://live.example/feed', kind: 'feed', state: 'new', reason: '', lastFetchAt: null, items: 0, collected: 0, title: '', addedAt: new Date().toISOString() }
  ], requests: [] });
  const src = createSources({
    root: f.root,
    get: async function () { return { status: 500, headers: {}, finalUrl: 'https://x/', contentType: 'text/html', body: Buffer.from('<html><body>err</body></html>') }; }
  });
  await src.cycle({ maxSources: 12, maxAdds: 0 });
  const rec = readCollector(f.root).sources.filter(function (s) { return s.url === dead; })[0];
  ok(!!rec.lastSkip, 'المصدر اللي بيتخطّى مفيش له أي سطر — الصف بيفضل بنفس الكلام للأبد');
  ok(rec.lastSkip && !!rec.lastSkip.at, 'التخطّي من غير وقت');
  ok(rec.lastSkip && /مرفوض/.test(String(rec.lastSkip.why || '')), 'التخطّي من غير سبب مسمّى: ' + (rec.lastSkip && rec.lastSkip.why));
  ok(!!rec.lastLookedAt, 'المصدر ماتسجلش إن الدورة شافته');
  ok(view ? view.sourceReport(f.root, rec, Date.now()).state === 'skipped' : false, 'الشاشة مابتقراش التخطّي كحالة');
  ok(view ? /ماتحاولش/.test(view.sourceReport(f.root, rec, Date.now()).word) : false, 'كلمة الصف مش بتقول إنه ماتحاولش');
}

/* ---------- ٢ب) التوقف على الرفض بس، والعطل المؤقت بيتعاد ----------
   wamda رجّع 504 واتوقف بعد ١١ محاولة: السيرفر كان واقع، مش رافضنا. */
async function parkTest() {
  const f = fixture();
  const mk = function (url, extra) { return Object.assign({ url: url, kind: 'feed', state: 'refused', reason: '', lastFetchAt: null, tries: 9, items: 0, collected: 0, title: '', addedAt: '2026-12-10T09:00:00.000Z' }, extra || {}); };
  writeCollector(f.root, { sources: [
    mk('https://e504.example/feed'),                                   // 504: سيرفر واقع
    mk('https://e403.example/feed'),                                   // 403: رفض
    mk('https://e404.example/feed')                                    // 404: مش موجود
  ], requests: [] });
  const src = createSources({
    root: f.root,
    get: async function (u) {
      if (/e504/.test(u)) return { status: 504, headers: {}, finalUrl: u, contentType: 'text/html', body: Buffer.from('<html><body>down</body></html>') };
      if (/e403/.test(u)) return { status: 403, headers: {}, finalUrl: u, contentType: 'text/html', body: Buffer.from('<html><body>no</body></html>') };
      return { status: 404, headers: {}, finalUrl: u, contentType: 'text/html', body: Buffer.from('<html><body>gone</body></html>') };
    }
  });
  await src.cycle({ maxSources: 12, maxAdds: 0 });
  const by = function (h) { return readCollector(f.root).sources.filter(function (x) { return x.url.indexOf(h) >= 0; })[0]; };
  const w504 = by('e504'), w403 = by('e403'), w404 = by('e404');
  ok(w504.park === false, '504 لسه بيتوقف — ده سيرفر واقع مش رفض');
  ok(!!w504.nextTryAt && new Date(w504.nextTryAt).getTime() > Date.now(), '504 من غير موعد إعادة');
  ok(w504.lastAttempt && w504.lastAttempt.status === 504, 'حالة 504 مش متسجلة في المحاولة');
  ok(w504.lastAttempt && w504.lastAttempt.code === 'HTTP', 'نوع المحاولة مش متسجل');
  const rep504 = view.sourceReport(f.root, w504, Date.now());
  ok(rep504.code === 'HTTP' && rep504.status === 504, 'الكود والحالة مش واصلين للشاشة: ' + rep504.code + '/' + rep504.status);
  ok(rep504.op === 'fetch', 'العملية مش واصلة للشاشة: ' + rep504.op);
  ok(w403.park === true, '403 مش متوقف');
  ok(w404.park === true, '404 مش متوقف');
  ok(!w403.nextTryAt && !w404.nextTryAt, 'اللي رفضنا ليه موعد إعادة؟');
  /* واللي بيتأجل بيتكتب له ليه، مش بيسكت */
  const src2 = createSources({
    root: f.root,
    get: async function (u) { return { status: 504, headers: {}, finalUrl: u, contentType: 'text/html', body: Buffer.from('<html><body>down</body></html>') }; }
  });
  await src2.cycle({ maxSources: 12, maxAdds: 0 });
  const w504b = by('e504');
  ok(!!w504b.lastSkip && /مؤجل/.test(w504b.lastSkip.why), 'التأجيل مش مكتوب في الصف: ' + (w504b.lastSkip && w504b.lastSkip.why));
}

/* ---------- ٢د) اللفّة الكاملة على القايمة محدودة ----------
   في ملف محمد ٤ مصادر مالهاش محاولة خالص: اتضافوا ١٢:٥٩ والدورة اللي بعدهم
   شافت ١٢ مصدر بس من ٤٠. يعني اللفّة الكاملة كانت بتاخد أكتر من نص ساعة،
   والمصادر اللي في آخر القايمة بتفضل «لسه ما اتحاولتش» لحد ما يجي دورها. */
async function sweepTest() {
  const f = fixture();
  const sources = [];
  for (let i = 0; i < 40; i++) sources.push({ url: 'https://s' + i + '.example/feed', kind: 'feed', state: 'new', reason: '', lastFetchAt: null, items: 0, collected: 0, title: '', addedAt: new Date().toISOString() });
  writeCollector(f.root, { sources: sources, requests: [] });
  const src = createSources({
    root: f.root,
    get: async function () { return { status: 500, headers: {}, finalUrl: 'https://x/', contentType: 'text/html', body: Buffer.from('<html><body>err</body></html>') }; }
  });
  await src.cycle({ maxAdds: 0 });
  let looked = readCollector(f.root).sources.filter(function (x) { return !!x.lastLookedAt; }).length;
  ok(looked >= 24, 'الدورة ماشافتش غير ' + looked + ' من ٤٠');
  await src.cycle({ maxAdds: 0 });
  looked = readCollector(f.root).sources.filter(function (x) { return !!x.lastLookedAt; }).length;
  ok(looked === 40, 'بعد دورتين لسه ' + (40 - looked) + ' مصدر ماشافهمش حد — ده اللي كان بيخلي ٤ مصادر «لسه ما اتحاولتش»');
}

/* ---------- ٢ج) مهلة الشبكة ليها اسم، مش «حصل خطأ تقني» ----------
   أربع مصادر في ملف محمد فشلت ٦٠–٧٢ مرة والسبب مكتوب «حصل خطأ تقني — التفاصيل
   في السجل». السبب إن http.get كان بيرمي رسالة عربي من غير كود. */
async function timeoutNameTest() {
  const httpMod = require(path.join(PATHS.marsadDir, 'http.js'));
  const whyMod = require(path.join(PATHS.marsadDir, 'why.js'));
  const srv = http.createServer(function () { /* بياخد الطلب ومابيردش */ });
  await new Promise(function (r) { srv.listen(0, '127.0.0.1', r); });
  const port = srv.address().port;
  let err = null;
  try { await httpMod.get('http://127.0.0.1:' + port + '/hang', { timeoutMs: 300 }); } catch (e) { err = e; }
  try { srv.close(); } catch (e) {}
  ok(!!err, 'الطلب الواقف مارجعش خطأ خالص');
  ok(err && err.code === 'ETIMEDOUT', 'الخطأ من غير كود مهلة: ' + (err && err.code));
  const txt = whyMod.arabicWhy(err);
  ok(/اتأخر|ماردّش/.test(txt), 'المهلة لسه بتطلع «حصل خطأ تقني»: ' + txt);
  ok(!/التفاصيل في السجل/.test(txt), 'الرسالة العامة لسه هي اللي بتطلع: ' + txt);
  /* وكود الشبكة بيتحفظ لما الطلب يفشل */
  const dead = httpMod.get('http://127.0.0.1:1/none', { timeoutMs: 500 }).catch(function (e) { return e; });
  const e2 = await dead;
  ok(e2 && !!e2.code && e2.code !== 'EREQUEST', 'كود الخطأ الأصلي ضاع: ' + (e2 && e2.code));
}

/* ---------- ٣) السبب بيتقرا من سجل العامل لما المسجّل رسالة عامة ---------- */
function causeTest() {
  const f = fixture();
  const url = 'https://cause.example/feed';
  writeCollector(f.root, { sources: [{
    url: url, kind: 'feed', state: 'refused', reason: '', items: 0, collected: 0, title: '', addedAt: '2026-12-15T09:00:00.000Z',
    lastFetchAt: '2026-12-15T10:00:00.000Z', tries: 2,
    lastAttempt: { at: '2026-12-15T10:00:00.000Z', ok: false, why: 'فشل الطلب: حصل خطأ تقني — التفاصيل في السجل' }
  }], requests: [] });
  fs.writeFileSync(path.join(f.root, 'worker.log'), [
    JSON.stringify({ ts: '2026-12-15T10:00:00.000Z', pid: 11, event: 'fetch-start', url: url, deadlineMs: 20000 }),
    JSON.stringify({ ts: '2026-12-15T10:00:03.000Z', pid: 11, event: 'fetch-attempt', url: url, ok: false, why: 'فشل الطلب: مش لاقي عنوان الموقع (النت أو الاسم)' })
  ].join('\n') + '\n');
  if (!view) { ok(false, 'مفيش marsad/view.js: ' + viewErr); return; }
  const rep = view.sourceReport(f.root, readCollector(f.root).sources[0], Date.now());
  ok(rep.state === 'fail', 'حالة المحاولة مش فشل: ' + rep.state);
  ok(rep.whyFrom === 'log', 'السبب ماتقراش من السجل (whyFrom=' + rep.whyFrom + ')');
  ok(/مش لاقي عنوان/.test(rep.why), 'السبب لسه «مش معروف» والسجل فيه السبب: ' + rep.why);
  ok(!/التفاصيل في السجل/.test(rep.why), 'الرسالة العامة لسه هي المعروضة');
  ok(rep.at === '2026-12-15T10:00:00.000Z', 'وقت آخر محاولة مش من المحاولة نفسها: ' + rep.at);
}

/* ---------- ٣أ) سبب أقدم من المحاولة ممنوع يتقدّم كإنه سببها ----------
   المراجع (١٧ ديسمبر): لو أحدث سطر في السجل للمصدر ده نجاح، والمحاولة المسجّلة
   فاشلة، الكود كان بينزل لسطر فشل أقدم ويقدّمه كإنه سبب المحاولة دي — سبب قديم
   بلافتة «من السجل». الحالة كانت صح والجملة غلط، وده نفس العيب اللي بنصلحه. */
function staleCauseTest() {
  const f = fixture();
  const url = 'https://stale.example/feed';
  writeCollector(f.root, { sources: [{
    url: url, kind: 'feed', state: 'ok', reason: '', items: 0, collected: 0, title: '', addedAt: '2026-12-15T08:00:00.000Z',
    lastFetchAt: '2026-12-15T10:00:00.000Z', tries: 3,
    lastAttempt: { at: '2026-12-15T10:00:00.000Z', ok: false, why: 'فشل الطلب: حصل خطأ تقني — التفاصيل في السجل' }
  }], requests: [] });
  fs.writeFileSync(path.join(f.root, 'worker.log'), [
    /* فشل قديم، قبل المحاولة بساعة */
    JSON.stringify({ ts: '2026-12-15T09:00:00.000Z', pid: 11, event: 'fetch-attempt', url: url, ok: false, why: 'فشل الطلب: الاتصال اتقطع في النص' }),
    /* وأحدث سطر للمصدر ده نجاح — مش سبب فشل */
    JSON.stringify({ ts: '2026-12-15T10:05:00.000Z', pid: 11, event: 'fetch-attempt', url: url, ok: true, why: '' })
  ].join('\n') + '\n');
  if (!view) { ok(false, 'مفيش marsad/view.js: ' + viewErr); return; }
  const rep = view.sourceReport(f.root, readCollector(f.root).sources[0], Date.now());
  ok(rep.state === 'fail', 'حالة المحاولة اتغيرت: ' + rep.state);
  ok(rep.whyFrom !== 'log', 'سبب أقدم من المحاولة اتقدّم كإنه منها (whyFrom=log)');
  ok(!/اتقطع في النص/.test(rep.why), 'سبب فشل قديم اتطبع كإنه سبب المحاولة الأخيرة: ' + rep.why);
  ok(rep.why === view.NO_CAUSE, 'مفيش جملة صريحة إن مفيش سبب متسجل: ' + rep.why);

  /* ونفس المصدر لما السطر الفاشل يبقى بعد المحاولة: السبب منه، ومكتوب منين */
  fs.writeFileSync(path.join(f.root, 'worker.log'), [
    JSON.stringify({ ts: '2026-12-15T09:00:00.000Z', pid: 11, event: 'fetch-attempt', url: url, ok: false, why: 'فشل الطلب: سبب قديم' }),
    JSON.stringify({ ts: '2026-12-15T10:00:02.000Z', pid: 11, event: 'fetch-attempt', url: url, ok: false, why: 'فشل الطلب: شهادة الموقع مش مقبولة' })
  ].join('\n') + '\n');
  const rep2 = view.sourceReport(f.root, readCollector(f.root).sources[0], Date.now());
  ok(rep2.whyFrom === 'log', 'السبب الجديد اللي بعد المحاولة ماتقراش من السجل');
  ok(/شهادة الموقع/.test(rep2.why), 'السبب اللي بعد المحاولة مش هو اللي انقال: ' + rep2.why);
}

/* ---------- ٣ج) التخطّي المتعمَّد محايد، والأحمر للفشل الحقيقي ---------- */
function toneTest() {
  const f = fixture();
  const rec = function (extra) {
    return Object.assign({ url: 'https://t.example/x', kind: 'page', state: 'new', reason: '', items: 0, collected: 0, title: '', addedAt: '2026-12-15T08:00:00.000Z', lastFetchAt: null }, extra || {});
  };
  if (!view) { ok(false, 'مفيش marsad/view.js: ' + viewErr); return; }
  const skipped = view.sourceReport(f.root, rec({ state: 'refused', tries: 9, lastLookedAt: '2026-12-15T10:00:00.000Z', lastSkip: { at: '2026-12-15T10:00:00.000Z', why: 'مرفوض ٩ مرة — مش بيتحاول تاني لحد ما يترجّع بإيدك' } }), Date.now());
  const failed = view.sourceReport(f.root, rec({ lastAttempt: { at: '2026-12-15T10:00:00.000Z', ok: false, why: 'الموقع رجّع 500' } }), Date.now());
  const fine = view.sourceReport(f.root, rec({ lastAttempt: { at: '2026-12-15T10:00:00.000Z', ok: true, why: '' } }), Date.now());
  const never = view.sourceReport(f.root, rec({}), Date.now());
  ok(skipped.state === 'skipped' && skipped.tone === 'neutral', 'التخطّي المتعمَّد مش محايد: ' + skipped.tone);
  ok(failed.tone === 'bad', 'الفشل الحقيقي مش أحمر: ' + failed.tone);
  ok(fine.tone === 'ok', 'النجاح مش أخضر: ' + fine.tone);
  ok(never.tone === 'neutral', 'اللي لسه ما اتشافش مش محايد: ' + never.tone);
  /* والشاشة بتاخد اللون من tone، مش من state */
  const ui4 = fs.readFileSync(path.join(PATHS.appDir, 'ui', '_parts', 'ui.4.txt'), 'utf8');
  ok(/rep\.tone === 'bad' \? ' bad'/.test(ui4), 'الشاشة مابتاخدش الأحمر من tone');
  ok(/rep\.tone === 'neutral' \? ' skip'/.test(ui4), 'الشاشة مابتاخدش المحايد من tone');
  const css = fs.readFileSync(path.join(PATHS.appDir, 'ui', 'ui.css'), 'utf8');
  ok(/\.ms-state\.skip\{/.test(css), 'مفيش ستايل محايد للتخطّي (.ms-state.skip)');
}

/* ---------- ٣د) عدّاد المصادر تقسيم، مش تلات عدّادات مستقلة ----------
   محمد شاف على شاشته «٤٠ مصدر · ٣٤ آخر محاولة نجحت · ٢٠ آخر محاولة فشلت».
   مجموعهم ٥٤ وده مستحيل لقايمة فيها ٤٠. الشاشة كانت بتحسب تلات عدّادات من نفس
   المصفوفة، فمفيش حاجة كانت بتمنع رقم مستحيل. بعد: العدّاد بيتحسب مرة واحدة في
   marsad/view.js كتقسيم (كل مصدر في خانة واحدة)، فمجموع الأرقام = العدد. */
function headerTest() {
  const f = fixture();
  const mk = function (url, extra) {
    return Object.assign({ url: url, kind: 'page', state: 'new', reason: '', items: 0, collected: 0, title: '', addedAt: '2026-12-15T08:00:00.000Z', lastFetchAt: null }, extra || {});
  };
  writeCollector(f.root, { sources: [
    mk('https://a.example/1', { lastAttempt: { at: '2026-12-15T10:00:00.000Z', ok: true, why: '' } }),
    mk('https://a.example/2', { lastAttempt: { at: '2026-12-15T10:00:00.000Z', ok: true, why: '' } }),
    mk('https://b.example/3', { lastAttempt: { at: '2026-12-15T10:00:00.000Z', ok: false, why: 'الموقع رجّع 500' } }),
    mk('https://c.example/4', { state: 'refused', tries: 7, lastLookedAt: '2026-12-15T10:00:00.000Z', lastSkip: { at: '2026-12-15T10:00:00.000Z', why: 'مرفوض ٧ مرة — مش بيتحاول تاني لحد ما يترجّع بإيدك' } }),
    mk('https://d.example/5', { lastAttempt: { at: null, ok: null, why: 'فشل قديم من غير وقت', unknown: true } }),
    mk('https://e.example/6', {})
  ], requests: [] });
  if (!view) { ok(false, 'مفيش marsad/view.js: ' + viewErr); return; }
  const sv = view.sourcesView({ root: f.root, worker: { alive: true }, fetchOn: true });
  const sum = sv.summary;
  ok(sum.total === 6, 'عدد المصادر غلط: ' + sum.total);
  ok(sum.ok === 2 && sum.fail === 1 && sum.skipped === 1 && sum.unknown === 1 && sum.never === 1,
    'التقسيم غلط: ' + JSON.stringify(sum));
  ok(sum.partitioned === true, 'التقسيم مابيساويش العدد');
  ok((sum.ok + sum.fail + sum.skipped + sum.unknown + sum.never) === sum.total, 'مجموع الخانات مش عدد المصادر');

  /* والسطر اللي بيتعرض: الرقم الأول هو العدد، وباقي الأرقام مجموعهم = العدد */
  const toLatin = function (t) { return String(t).replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); }); };
  ok(!!sv.header && /مصدر في القايمة/.test(sv.header), 'مفيش سطر عدّاد: ' + sv.header);
  const nums = (toLatin(sv.header).match(/\d+/g) || []).map(Number);
  ok(nums[0] === 6, 'أول رقم في السطر مش عدد المصادر: ' + sv.header);
  ok(nums.slice(1).reduce(function (a, b) { return a + b; }, 0) === 6,
    'أرقام السطر مجموعها مش عدد المصادر: ' + sv.header);
  /* ومفيش رقم أكبر من العدد نفسه */
  ok(nums.every(function (x) { return x <= 6; }), 'فيه رقم أكبر من عدد المصادر: ' + sv.header);
  /* ولما السحب مقفول، السطر بيقول كده */
  ok(/مقفول من الإعدادات/.test(view.sourcesView({ root: f.root, worker: { alive: true }, fetchOn: false }).header), 'حالة السحب مش في السطر');

  /* الشاشة بتطبع السطر الجاهز، ومابتحسبش عدّادات لوحدها */
  const ui4 = fs.readFileSync(path.join(PATHS.appDir, 'ui', '_parts', 'ui.4.txt'), 'utf8');
  ok(/marsadView\.sourcesHeader/.test(ui4), 'الشاشة مابتطبعش سطر العدّاد الجاهز');
  ok(!/var okCount = srcs\.filter/.test(ui4), 'الشاشة لسه بتحسب عدّاد لوحدها');
}

/* ---------- ٣ب) قفل ماسكه عملية حية ونبضتها قديمة = واقف، مش شغال ----------
   ده الشكل اللي بيخلّي الشاشة تقول «شغال» والشغل واقف: القفل موجود والـpid حي،
   ومفيش نبضة جديدة من دقيقة. */
function wedgedTest() {
  const f = fixture();
  fs.writeFileSync(path.join(f.root, 'worker.lock'), process.pid + ':' + Date.now() + ':role.json');
  fs.writeFileSync(path.join(f.root, 'heartbeat.json'), JSON.stringify({
    pid: process.pid, ts: new Date(Date.now() - 10 * 60 * 1000).toISOString(), state: 'working', job: 'job-x'
  }));
  if (!view) { ok(false, 'مفيش marsad/view.js: ' + viewErr); return; }
  const w = view.workerState(f.root, null);
  ok(w.lockAlive === true, 'القفل اللي ماسكه عملية حية ماتقريش كده');
  ok(w.wedged === true, 'نبضة عمرها ١٠ دقايق ماتقريتش كإن العامل واقف');
  ok(w.alive === false, 'عامل مابيبعتش نبضة من ١٠ دقايق لسه بيتقال عليه شغال');
  ok(w.heartbeat && w.heartbeat.ageMs > 60000, 'عمر النبضة مش محسوب للشاشة');
  /* والشغلانة اللي «بتشتغل» على العامل ده بتتقري مسيبة */
  const store = new Store(f.root);
  const j = store.addJob({ kind: 'local-video', source: 'x.mp4' });
  store.updateJob(j.id, { state: 'running', stage: 'probe' });
  const qv = view.queueView({ store: store, root: f.root, worker: w });
  ok(qv.jobs[0].report.stalled === true, 'شغلانة على عامل واقف مش متقريّة مسيبة');
  fs.unlinkSync(path.join(f.root, 'worker.lock'));
}

/* ---------- ٤) العامل الحقيقي: مفيش مصدر ومفيش شغلانة بيفضلوا ساكتين ---------- */
function runWorker(f, env) {
  return new Promise(function (resolve) {
    const c = spawn(process.execPath, [WORKER, f.role, 'once'], {
      env: Object.assign({}, process.env, env || {}), stdio: ['ignore', 'pipe', 'pipe']
    });
    let out = '';
    c.stdout.on('data', function (d) { out += d; });
    c.stderr.on('data', function (d) { out += d; });
    const kill = setTimeout(function () { try { c.kill('SIGKILL'); } catch (e) {} }, 90000);
    c.on('exit', function (code) { clearTimeout(kill); resolve({ code: code, out: out }); });
  });
}

async function liveTest() {
  const f = fixture();
  const feed = '<?xml version="1.0"?><rss><channel><title>t</title>' +
    '<item><title>a</title><link>https://ok.example/post1</link></item></channel></rss>';
  const srv = http.createServer(function (req, res) {
    if (req.url === '/ok.xml') { res.writeHead(200, { 'content-type': 'application/rss+xml' }); return res.end(feed); }
    if (req.url === '/bad') { res.writeHead(500, { 'content-type': 'text/html' }); return res.end('<html><body>err</body></html>'); }
    if (req.url === '/gone') { res.writeHead(404, { 'content-type': 'text/html' }); return res.end('<html><body>gone</body></html>'); }
    res.writeHead(404); res.end('no');
  });
  await new Promise(function (r) { srv.listen(0, '127.0.0.1', r); });
  const port = srv.address().port;
  const okUrl = 'http://127.0.0.1:' + port + '/ok.xml';
  const badUrl = 'http://127.0.0.1:' + port + '/bad';
  const deadUrl = 'http://127.0.0.1:' + port + '/gone';
  writeCollector(f.root, { sources: [
    { url: okUrl, kind: 'feed', state: 'new', reason: '', lastFetchAt: null, items: 0, collected: 0, title: '', addedAt: new Date().toISOString() },
    { url: badUrl, kind: 'page', state: 'new', reason: '', lastFetchAt: null, items: 0, collected: 0, title: '', addedAt: new Date().toISOString() },
    /* مصدر رفضنا (404) ومتوقف من قبل: لازم يتخطّى ويتكتب له سطر، مش يتعاد */
    { url: deadUrl, kind: 'page', state: 'refused', park: true, reason: 'الموقع رجّع 404', lastFetchAt: '2026-12-10T09:00:00.000Z', tries: 6, items: 0, collected: 0, title: '', addedAt: '2026-12-09T09:00:00.000Z' }
  ], requests: [] });
  const store = new Store(f.root);
  const job = store.addJob({ kind: 'local-video', source: path.join(f.t, 'not-there.mp4') });

  const res = await runWorker(f, { MARSAD_SEED_URLS: '', MARSAD_BACKOFF_SEC: '0' });
  srv.close();
  ok(res.code === 0 || res.code === null, 'العامل خرج بكود ' + res.code + ': ' + res.out.slice(-300));

  if (!view) { ok(false, 'مفيش marsad/view.js — الشاشة مابتعرفش حالة العامل'); return; }
  const worker = view.workerState(f.root, null);
  ok(worker.alive === false, 'العامل خلص المفروض مش شغال، والحالة بتقول شغال');
  ok(worker.lastEvent === 'worker-exited', 'آخر سطر في سجل العامل مش مقروء للشاشة: ' + worker.lastEvent);
  ok(!!worker.lastTs, 'آخر سطر في السجل من غير وقت');

  const sv = view.sourcesView({ root: f.root, worker: worker, jobs: store.queue().jobs });
  /* الفيد بيضيف مصدر جديد أثناء الدورة، فالعدد ٣ أو أكتر — المهم التلاتة اللي حطّيناهم */
  ok(sv.ok === true && sv.sources.length >= 3, 'المصادر مش راجعة كاملة: ' + sv.sources.length);
  /* القاعدة اللي العيب كان بيكسرها: كل صف إما له وقت آخر مرة اتشاف، أو بيقول
     صريح إنه لسه ما دخلش دورة جمع ومعاه وقت ما اتضاف. مفيش صف من غير تاريخ. */
  sv.sources.forEach(function (s) {
    ok(!!s.report && !!s.report.word, 'صف مصدر من غير كلمة حالة: ' + s.url);
    ok(!!s.report && (!!s.report.at || (s.report.state === 'never' && !!s.report.since)),
      'صف مصدر من غير أي تاريخ: ' + s.url);
  });
  const okRow = sv.sources.filter(function (s) { return s.url === okUrl; })[0];
  const badRow = sv.sources.filter(function (s) { return s.url === badUrl; })[0];
  const deadRow = sv.sources.filter(function (s) { return s.url === deadUrl; })[0];
  ok(okRow.report.state === 'ok', 'المصدر اللي رجّع 200 مش «نجح»: ' + okRow.report.state);
  ok(badRow.report.state === 'fail', 'المصدر اللي رجّع 500 مش «فشل»: ' + badRow.report.state);
  ok(/500/.test(badRow.report.why), 'سبب فشل المصدر مش مسمّى: ' + badRow.report.why);
  ok(deadRow.report.state === 'skipped', 'المصدر المرفوض كتير مش «اتخطّى»: ' + deadRow.report.state);
  ok(/مرفوض/.test(deadRow.report.why), 'سبب التخطّي مش مكتوب: ' + deadRow.report.why);
  ok(sv.summary.ok === 1 && sv.summary.fail === 1 && sv.summary.skipped === 1, 'عدّاد المصادر غلط: ' + JSON.stringify(sv.summary));

  const qv = view.queueView({ store: store, root: f.root, worker: worker });
  const jr = qv.jobs.filter(function (j) { return j.id === job.id; })[0];
  ok(!!jr, 'الشغلانة مش في الطابور');
  ok(jr.state === 'failed', 'الشغلانة اللي ناقصة أدوات مش فاشلة: ' + jr.state);
  ok(!!jr.report.at, 'الشغلانة من غير وقت محاولة');
  ok(!!jr.report.why && !/^$/.test(jr.report.why), 'الشغلانة فاشلة من غير سبب مسمّى');
  ok(jr.report.attempts >= 1, 'عدد المحاولات مش متسجل');

  /* ---------- ٥) شغلانة «بتشتغل» وعاملها واقف: بتتقري كده ---------- */
  store.updateJob(job.id, { state: 'running', stage: 'probe' });
  const qv2 = view.queueView({ store: store, root: f.root, worker: worker });
  const jr2 = qv2.jobs.filter(function (j) { return j.id === job.id; })[0];
  ok(jr2.report.stalled === true, 'شغلانة سايبها العامل ومش متسجلة كده');
  ok(/سايبها العامل/.test(jr2.report.word), 'كلمة الصف مش بتقول إن العامل سايبها: ' + jr2.report.word);
  ok(qv2.summary.stalled === 1, 'عدّاد الشغلانات المسيبة مش مظبوط');

  /* ---------- ٦) شغلانة مستنية: من إمتى ---------- */
  const job2 = store.addJob({ kind: 'local-video', source: path.join(f.t, 'second.mp4') });
  const qv3 = view.queueView({ store: store, root: f.root, worker: worker });
  const jr3 = qv3.jobs.filter(function (j) { return j.id === job2.id; })[0];
  ok(typeof jr3.report.waitingMs === 'number', 'الشغلانة المستنية مالهاش مدة انتظار');
  ok(qv3.worker.alive === false, 'الطابور مابيقولش إن العامل واقف');
}

/* ---------- ٧) حارس واحد: main.js بيستعمل نفس الدالة، والشاشة بتقرا اللي جاي منها ---------- */
function wiringTest() {
  const main = fs.readFileSync(PATHS.mainFile, 'utf8');
  const ui = fs.readFileSync(path.join(PATHS.uiDir, 'ui.js'), 'utf8');
  ok(/view\.sourcesView\(/.test(main), 'main.js مابيجيبش المصادر من marsad/view.js');
  ok(/view\.queueView\(/.test(main), 'main.js مابيجيبش الطابور من marsad/view.js');
  ok(/view\.workerState\(/.test(main), 'main.js مابيبعتش حالة العامل مع الشاشة');
  ok(/x\.report/.test(ui), 'شاشة المصادر مابتقراش نتيجة آخر مرة');
  ok(/marsadView\.worker/.test(ui), 'الشاشة مابتقراش حالة العامل');
  ok(/مفيش عامل شغال/.test(ui), 'الشاشة مابتقولش إن العامل واقف');
  ok(/سايبها العامل/.test(ui), 'الشاشة مابتقولش إن العامل ساب شغلانة');
  ok(/آخر مرة العامل شاف المصدر/.test(ui), 'الشاشة مابتقولش إمتى شافت المصدر آخر مرة');
}

(async function () {
  if (!view) ok(false, 'مفيش marsad/view.js — الشاشة مابتعرفش حالة العامل ولا بتقرا السبب من السجل: ' + viewErr);
  await cursorTest();
  await skipTest();
  causeTest();
  await parkTest();
  await sweepTest();
  await timeoutNameTest();
  staleCauseTest();
  toneTest();
  headerTest();
  wedgedTest();
  await liveTest();
  wiringTest();
  console.log('marsad-attempt-record.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
  if (fail) process.exit(1);
})().catch(function (e) { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
