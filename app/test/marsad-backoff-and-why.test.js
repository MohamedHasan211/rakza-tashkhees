/* marsad-backoff-and-why.test.js — ليلة بتحاول بدل ما تستسلم، وفشل بيقول سببه.

   من محمد (١٧ ديسمبر): «مرصد بيستسلم». الاتنين اللي بيتثبتوا هنا:
   ١) المشرف: بعد ٣ محاولات كان بيقف للأبد. دلوقتي بيحاول بفوارق متزايدة
      (١٠ ثواني ← ٣٠ دقيقة)، بسقف ١٢ محاولة في ٣ ساعات، وبيقف بسطر واحد فيه
      آخر سبب. لو عدّت النافذة بيرجع يبدأ من ١٠ ثواني تاني.
   ٢) كل دورة جمع بتكتب أسباب فشلها مجمّعة: «سيرفر: 2 · مهلة: 1» بدل رقم فاضي.
      المجموع من المحاولات اللي حصلت فعلاً (كود + حالة)، مش من تقدير.

   الاختبار بيمشي على الدالة الحقيقية اللي المشرف بيناديها، وعلى العامل الحقيقي
   كعملية، وعلى نفس ملف السجل اللي محمد بيبعتّه. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const PATHS = require('./_paths');

const SUP = require(path.join(PATHS.appDir, 'marsad-supervisor.js'));
const { createSources } = require(path.join(PATHS.marsadDir, 'sources.js'));
const { groupWhy, whyLine } = require(path.join(PATHS.marsadDir, 'whygroup.js'));
const WORKER = path.join(PATHS.marsadDir, 'worker.js');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

/* ---------- ١) ليلة كاملة من إعادة المحاولة ---------- */
function nightTest() {
  ok(typeof SUP.nextRestart === 'function', 'مفيش سياسة إعادة تشغيل متاحة للاختبار');
  if (typeof SUP.nextRestart !== 'function') return;
  const CEIL = SUP.RESTART_CEILING;
  ok(CEIL === 12, 'السقف ' + CEIL + ' مش ١٢');

  let st = { restarts: 0, windowStart: 1000000, nextRestartAt: 0 };
  let now = 1000000;
  const delays = [];
  let gaveUp = 0, attempts = 0;
  /* العامل بيموت كل مرة: ٤٠ لفة كفاية لنهاية الليلة */
  for (let i = 0; i < 40; i++) {
    const d = SUP.nextRestart(st, now);
    if (d.action === 'wait') { now += d.delayMs; continue; }
    if (d.action === 'give-up') { gaveUp++; break; }
    attempts++;
    delays.push(d.delayMs);
    st = { restarts: d.restarts, windowStart: d.windowStart, nextRestartAt: d.nextRestartAt };
    now += d.delayMs;
  }
  ok(attempts === 12, 'المحاولات قبل التوقف ' + attempts + ' مش ١٢');
  ok(gaveUp === 1, 'مفيش توقف معلن بعد السقف');
  ok(delays[0] === 10000, 'أول فارق مش ١٠ ثواني: ' + delays[0]);
  let growing = true;
  for (let i = 1; i < delays.length; i++) if (delays[i] < delays[i - 1]) growing = false;
  ok(growing, 'الفوارق مش متزايدة: ' + delays.map(function (x) { return x / 1000; }).join(','));
  ok(Math.max.apply(null, delays) <= SUP.RESTART_MAX_MS, 'فارق أكبر من السقف');
  ok(delays[delays.length - 1] === SUP.RESTART_MAX_MS, 'آخر فارق مش ٣٠ دقيقة: ' + delays[delays.length - 1]);
  const totalH = delays.reduce(function (a, b) { return a + b; }, 0) / 3600000;
  ok(totalH >= 1 && totalH <= 4, 'مدة الليلة قبل التوقف ' + totalH.toFixed(1) + ' ساعة — مش ليلة');

  /* السقف بيقف بسطر واحد فيه آخر سبب معروف، وبيرجع في status() */
  const supSrc = fs.readFileSync(path.join(PATHS.appDir, 'marsad-supervisor.js'), 'utf8');
  ok(/record\('gave-up'/.test(supSrc), 'التوقف مابيتسجلش كحدث مسمّى');
  ok(/وقفت بعد ' \+ RESTART_CEILING/.test(supSrc), 'سطر التوقف مابيقولش السقف');
  ok(/lastError = 'وقفت بعد[^\n]*why/.test(supSrc), 'سطر التوقف مابيضمّش آخر سبب');
  ok(/restartCeiling: RESTART_CEILING/.test(supSrc), 'status() مابيقولش السقف');

  /* بعد ما النافذة تعدي: بيرجع يبدأ من ١٠ ثواني، مش يقف للأبد */
  const after = SUP.nextRestart({ restarts: CEIL, windowStart: 1000000, nextRestartAt: 0 }, 1000000 + SUP.RESTART_WINDOW_MS + 1000);
  ok(after.action === 'restart' && after.restarts === 1 && after.delayMs === 10000,
    'بعد النافذة مش بيرجع من ١٠ ثواني: ' + after.action + '/' + after.restarts + '/' + after.delayMs);
  /* و«wait» بيمنع إعادة تشغيل قبل معاده */
  const waiting = SUP.nextRestart({ restarts: 1, windowStart: 1000000, nextRestartAt: 1000000 + 5000 }, 1000000 + 1000);
  ok(waiting.action === 'wait', 'الفارق مش محترم: ' + waiting.action);
}

/* ---------- ٢) التجميع من محاولة حقيقية (وحدة) ---------- */
async function groupUnitTest() {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-why-'));
  fs.writeFileSync(path.join(t, 'collector.json'), JSON.stringify({ sources: [
    { url: 'https://a.example/1', kind: 'page', state: 'new', addedAt: new Date().toISOString() },
    { url: 'https://b.example/2', kind: 'page', state: 'new', addedAt: new Date().toISOString() },
    { url: 'https://c.example/3', kind: 'page', state: 'new', addedAt: new Date().toISOString() }
  ], requests: [] }, null, 2));
  const src = createSources({
    root: t,
    get: async function (u) {
      if (/a\.example/.test(u)) return { status: 503, headers: {}, finalUrl: u, contentType: 'text/html', body: Buffer.from('<html>x</html>') };
      if (/b\.example/.test(u)) { const e = new Error('timeout'); e.code = 'ETIMEDOUT'; throw e; }
      return { status: 404, headers: {}, finalUrl: u, contentType: 'text/html', body: Buffer.from('no') };
    }
  });
  const sum = await src.cycle({ maxAdds: 0 });
  ok(sum.failed === 3, 'عدد الفشل ' + sum.failed + ' مش ٣');
  ok(sum.groupWhy && sum.groupWhy['سيرفر'] === 1, 'السيرفر مش مجمّع: ' + JSON.stringify(sum.groupWhy));
  ok(sum.groupWhy && sum.groupWhy['مهلة'] === 1, 'المهلة مش مجمّعة: ' + JSON.stringify(sum.groupWhy));
  ok(sum.groupWhy && sum.groupWhy['مش موجود'] === 1, 'المش موجود مش مجمّع: ' + JSON.stringify(sum.groupWhy));
  ok(/سيرفر: 1/.test(sum.whyText) && /مهلة: 1/.test(sum.whyText), 'السطر مش مجمّع: ' + sum.whyText);
  /* كل محاولة فاشلة معاها كودها — التجميع مش تخمين من نص */
  ok((sum.fails || []).every(function (f) { return !!f.code; }), 'محاولة فاشلة من غير كود');
}

/* ---------- ٣) العامل الحقيقي بيكتب السطر المجمّع في السجل ---------- */
function fixture() {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-night-'));
  fs.mkdirSync(path.join(t, 'marsad'), { recursive: true });
  fs.mkdirSync(path.join(t, 'marsad-data', 'rakza'), { recursive: true });
  fs.writeFileSync(path.join(t, 'marsad', 'role.json'), JSON.stringify({
    name: 'rakza', storage: '../marsad-data/rakza', browserProfile: '../marsad-browser/rakza',
    collectors: ['web'], measures: ['captions', 'transcript', 'scenes', 'ocr', 'motion']
  }, null, 2));
  return { t: t, root: path.join(t, 'marsad-data', 'rakza'), role: path.join(t, 'marsad', 'role.json') };
}

function runWorker(f) {
  return new Promise(function (resolve) {
    const c = spawn(process.execPath, [WORKER, f.role, 'once'], {
      env: Object.assign({}, process.env, { MARSAD_BACKOFF_SEC: '0' }), stdio: ['ignore', 'ignore', 'ignore']
    });
    const kill = setTimeout(function () { try { c.kill('SIGKILL'); } catch (e) {} }, 60000);
    c.on('exit', function (code) { clearTimeout(kill); resolve(code); });
  });
}

async function workerLogTest() {
  const f = fixture();
  const feed = '<?xml version="1.0"?><rss><channel><title>t</title><item><title>a</title><link>https://ok.example/p1</link></item></channel></rss>';
  const srv = http.createServer(function (req, res) {
    if (req.url === '/ok.xml') { res.writeHead(200, { 'content-type': 'application/rss+xml' }); return res.end(feed); }
    if (req.url === '/bad') { res.writeHead(500, { 'content-type': 'text/html' }); return res.end('<html><body>err</body></html>'); }
    res.writeHead(404, { 'content-type': 'text/html' }); res.end('no');
  });
  await new Promise(function (r) { srv.listen(0, '127.0.0.1', r); });
  const port = srv.address().port;
  const nowIso = new Date().toISOString();
  const mk = function (url, kind) { return { url: url, kind: kind || 'page', state: 'new', reason: '', lastFetchAt: null, items: 0, collected: 0, title: '', addedAt: nowIso }; };
  fs.writeFileSync(path.join(f.root, 'collector.json'), JSON.stringify({ sources: [
    mk('http://127.0.0.1:' + port + '/ok.xml', 'feed'),
    mk('http://127.0.0.1:' + port + '/bad'),
    mk('http://127.0.0.1:' + port + '/gone'),
    mk('http://127.0.0.1:1/closed')            // بورت مقفول: الاتصال اترفض
  ], requests: [] }, null, 2));

  const code = await runWorker(f);
  try { srv.close(); } catch (e) {}
  ok(code === 0 || code === null, 'العامل خرج بكود ' + code);

  const logPath = path.join(f.root, 'worker.log');
  ok(fs.existsSync(logPath), 'مفيش سجل من العامل');
  const lines = fs.readFileSync(logPath, 'utf8').split('\n').filter(Boolean).map(function (l) {
    try { return JSON.parse(l); } catch (e) { return null; }
  }).filter(Boolean);
  const cyc = lines.filter(function (l) { return l.event === 'collect-cycle'; })[0];
  ok(!!cyc, 'مفيش سطر دورة في السجل');
  if (!cyc) return;
  ok(cyc.failed === 3, 'سطر الدورة بيقول فشل ' + cyc.failed + ' مش ٣');
  ok(cyc.why && cyc.why['سيرفر'] === 1, 'السيرفر مش مجمّع في السطر: ' + JSON.stringify(cyc.why));
  ok(cyc.why && cyc.why['مش موجود'] === 1, 'المش موجود مش مجمّع في السطر: ' + JSON.stringify(cyc.why));
  ok(cyc.why && cyc.why['الاتصال اترفض'] === 1, 'الاتصال المرفوض مش مجمّع في السطر: ' + JSON.stringify(cyc.why));
  ok(typeof cyc.whyText === 'string' && /سيرفر: 1/.test(cyc.whyText), 'السطر مفيش فيه نص مجمّع: ' + cyc.whyText);
  /* نفس التجميع على سطر collect-done، عشان اللي بيقرا السجل يلاقيه في المكانين */
  const done = lines.filter(function (l) { return l.event === 'collect-done'; })[0];
  ok(done && done.failed === 3, 'collect-done مابيقولش فشل ٣: ' + (done && done.failed));
  ok(done && done.why && done.why['سيرفر'] === 1, 'collect-done من غير تجميع');
  /* والمصادر اللي نجحت مش داخلة في التجميع */
  ok(cyc.why && !cyc.why['سبب تاني'], 'فيه سبب مش معروف: ' + JSON.stringify(cyc.why));
}

/* ---------- ٤) دوال التجميع نفسها ---------- */
function pureTest() {
  ok(JSON.stringify(groupWhy([])) === '{}', 'قايمة فاضية مش {}');
  ok(whyLine({}) === '', 'سطر فاضي مش فاضي');
  const g = groupWhy([{ code: 'HTTP', status: 403 }, { code: 'HTTP', status: 401 }, { code: 'ROBOTS' }]);
  ok(g['دخول/رفض'] === 2 && g['robots'] === 1, 'التصنيف غلط: ' + JSON.stringify(g));
  ok(/دخول\/رفض: 2/.test(whyLine(g)), 'الأكتر مش الأول: ' + whyLine(g));
}

(async function () {
  nightTest();
  await groupUnitTest();
  await workerLogTest();
  pureTest();
  console.log('marsad-backoff-and-why.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
  if (fail) process.exit(1);
})().catch(function (e) { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
