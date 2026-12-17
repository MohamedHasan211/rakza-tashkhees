/* marsad-progress-and-control.test.js — الخطوة الحقيقية، وإيده على الترتيب، والوصلة للتشخيص.

   من محمد (١٧ ديسمبر ١٧:٠٠): «مرصد مش شغال كويس، عمري ما شايفه بيشتغل، دايماً
   واقف». تلات حاجات مطلوبة، وكل واحدة ليها اختبار هنا:
   ١) تقدّم من الخطوة الحقيقية: العامل بيكتب اسم الخطوة والمصدر ووقتها في
      progress.json، والشاشة بتقراها. مفيش مؤشر بيلف ولا نسبة من الساعة.
   ٢) إيده على الترتيب: «عاجل» بيحط المصدر في أول الدورة الجاية، و«شيله/رجّعه»
      عكسي، والدورة بتتخطى المشغول بسطر مكتوب.
   ٣) الوصلة للتشخيص: كل مصدر بيقول وصل منه كام شغلانة — صفر معناها إنه بيقرا
      ومابيوصلش حاجة، وده اللي محمد بيحسه.

   بيمشي على الكود الحقيقي: createSources الحقيقية، والعامل الحقيقي كعملية،
   ودالة الشاشة (marsad/view.js). */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const PATHS = require('./_paths');

const { createSources } = require(path.join(PATHS.marsadDir, 'sources.js'));
const { Store } = require(path.join(PATHS.marsadDir, 'store.js'));
const view = require(path.join(PATHS.marsadDir, 'view.js'));
const WORKER = path.join(PATHS.marsadDir, 'worker.js');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
function fixture() {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-prog-'));
  fs.mkdirSync(path.join(t, 'marsad'), { recursive: true });
  fs.mkdirSync(path.join(t, 'marsad-data', 'rakza'), { recursive: true });
  fs.writeFileSync(path.join(t, 'marsad', 'role.json'), JSON.stringify({
    name: 'rakza', storage: '../marsad-data/rakza', browserProfile: '../marsad-browser/rakza',
    collectors: ['web'], measures: ['captions', 'transcript', 'scenes', 'ocr', 'motion']
  }, null, 2));
  return { t: t, root: path.join(t, 'marsad-data', 'rakza'), role: path.join(t, 'marsad', 'role.json') };
}
const feed = '<?xml version="1.0"?><rss><channel><title>t</title><item><title>a</title><link>https://ok.example/p1</link></item></channel></rss>';
function mkSources(list) {
  return { sources: list.map(function (u, i) {
    return { url: u, kind: 'feed', state: 'new', reason: '', lastFetchAt: null, items: 0, collected: 0, title: '', addedAt: new Date(Date.now() - 100000 + i * 1000).toISOString() };
  }), requests: [], cursor: 0 };
}

/* ---------- ١) الخطوة الحقيقية: robots ← قراية ← قراءة الرد ← خلص ---------- */
async function progressStepsTest() {
  const f = fixture();
  fs.writeFileSync(path.join(f.root, 'collector.json'), JSON.stringify(mkSources(['https://a.example/1', 'https://b.example/2']), null, 2));
  const seen = [];
  const src = createSources({
    root: f.root,
    progress: function (p) { seen.push({ phase: p.phase, url: p.url, at: p.at }); },
    get: async function (u) {
      return { status: 200, headers: {}, finalUrl: u, contentType: 'application/rss+xml', body: Buffer.from(feed) };
    }
  });
  await src.cycle({ maxAdds: 0 });
  const phases = seen.map(function (x) { return x.phase; });
  ok(phases[0] === 'robots', 'أول خطوة مش robots: ' + phases.join(','));
  ok(phases.indexOf('fetch') > 0, 'مفيش خطوة قراية: ' + phases.join(','));
  ok(phases.indexOf('parse') > phases.indexOf('fetch'), 'قراءة الرد مش بعد القراية: ' + phases.join(','));
  ok(phases[phases.length - 1] === 'idle', 'الدورة ماقفلتش بحالة «خلص»: ' + phases.join(','));
  const fetchStep = seen.filter(function (x) { return x.phase === 'fetch'; })[0];
  ok(fetchStep && /a\.example/.test(fetchStep.url), 'الخطوة مش مسمّية المصدر اللي بتتقرا: ' + (fetchStep && fetchStep.url));
  ok(fetchStep && !!fetchStep.at, 'الخطوة من غير وقت بداية');
  /* خطوتين قراية لمصدرين — العدد من الشغل مش من الساعة */
  ok(seen.filter(function (x) { return x.phase === 'fetch'; }).length === 2, 'عدد خطوات القراية مش بعدد المصادر');
}

/* ---------- ٢) العامل بيكتب الخطوة في الملف، والشاشة بتقراها ---------- */
async function progressFileTest() {
  const f = fixture();
  const srv = http.createServer(function (req, res) {
    setTimeout(function () {
      res.writeHead(200, { 'content-type': 'application/rss+xml' });
      res.end(feed);
    }, 250);
  });
  await new Promise(function (r) { srv.listen(0, '127.0.0.1', r); });
  const port = srv.address().port;
  fs.writeFileSync(path.join(f.root, 'collector.json'), JSON.stringify(mkSources(['http://127.0.0.1:' + port + '/a', 'http://127.0.0.1:' + port + '/b']), null, 2));

  const c = spawn(process.execPath, [WORKER, f.role], { env: Object.assign({}, process.env, { MARSAD_COLLECT_EVERY_MS: '600000', MARSAD_BACKOFF_SEC: '0' }), stdio: ['ignore', 'ignore', 'ignore'] });
  let sawStep = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 15000 && !sawStep) {
    await new Promise(function (r) { setTimeout(r, 50); });
    try {
      const p = JSON.parse(fs.readFileSync(path.join(f.root, 'progress.json'), 'utf8'));
      if (p && (p.phase === 'fetch' || p.phase === 'parse')) sawStep = p;
    } catch (e) { /* لسه ماتكتبش */ }
  }
  ok(!!sawStep, 'العامل ماسجّلش خطوة وقت الشغل');
  ok(sawStep && /127\.0\.0\.1/.test(String(sawStep.url || '')), 'الخطوة المسجلة مش على مصدر: ' + (sawStep && sawStep.url));
  const line = view.progressLine(f.root, { alive: true }, Date.now());
  ok(/دلوقتي/.test(line), 'سطر الشاشة مابيقولش الخطوة الحالية: ' + line);
  try { c.kill('SIGKILL'); } catch (e) {}
  try { srv.close(); } catch (e) {}
  await new Promise(function (r) { setTimeout(r, 300); });

  /* عامل واقف: السطر بيقول كده، مابيدّعيش حركة */
  ok(/مفيش خطوة شغالة/.test(view.progressLine(f.root, { alive: false }, Date.now())), 'العامل الواقف لسه بيقول دلوقتي');
  /* عامل شغال ومستني: بيقول مستني إيه */
  fs.writeFileSync(path.join(f.root, 'progress.json'), JSON.stringify({ at: new Date().toISOString(), phase: 'idle', nextCycleAt: new Date(Date.now() + 300000).toISOString() }));
  const idleLine = view.progressLine(f.root, { alive: true }, Date.now());
  ok(/مستني/.test(idleLine) && /دورة/.test(idleLine), 'المستني مابيقولش مستني إيه: ' + idleLine);
}

/* ---------- ٣) عاجل: المصدر بيتقدّم لأول الدورة الجاية ---------- */
async function prioritizeTest() {
  const f = fixture();
  const doc = mkSources(['https://a.example/1', 'https://b.example/2', 'https://c.example/3']);
  doc.cursor = 1;                     // الدورة الجاية بتبدأ من b
  fs.writeFileSync(path.join(f.root, 'collector.json'), JSON.stringify(doc, null, 2));
  const src = createSources({ root: f.root, get: async function (u) { return { status: 200, headers: {}, finalUrl: u, contentType: 'application/rss+xml', body: Buffer.from(feed) }; } });
  const rec = src.prioritize('https://c.example/3');
  ok(rec && !!rec.priorityAt, 'التقديم ماتسجلش');
  const after = JSON.parse(fs.readFileSync(path.join(f.root, 'collector.json'), 'utf8'));
  ok(after.sources[1].url === 'https://c.example/3', 'المقدَّم مش في مكان بداية الدورة: ' + after.sources.map(function (x) { return x.url.slice(-1); }).join(','));
  ok(Number(after.cursor) === 1, 'المؤشر اتغير — التقديم مش المفروض يحرّكه');
  /* والدورة فعلاً بتبدأ بيه */
  const looked = [];
  const src2 = createSources({
    root: f.root,
    progress: function (p) { if (p.phase === 'fetch') looked.push(p.url); },
    get: async function (u) { return { status: 200, headers: {}, finalUrl: u, contentType: 'application/rss+xml', body: Buffer.from(feed) }; }
  });
  await src2.cycle({ maxSources: 1, maxAdds: 0 });
  ok(looked.length === 1 && /c\.example/.test(looked[0]), 'الدورة مابدأتش بالمقدَّم: ' + looked.join(','));
}

/* ---------- ٤) شيله/رجّعه: عكسي، والدورة بتتخطاه بسطر ---------- */
async function dropTest() {
  const f = fixture();
  fs.writeFileSync(path.join(f.root, 'collector.json'), JSON.stringify(mkSources(['https://a.example/1', 'https://b.example/2']), null, 2));
  const get = async function (u) { return { status: 200, headers: {}, finalUrl: u, contentType: 'application/rss+xml', body: Buffer.from(feed) }; };
  const src = createSources({ root: f.root, get: get });
  src.drop('https://b.example/2', true);
  await src.cycle({ maxAdds: 0 });
  let doc = JSON.parse(fs.readFileSync(path.join(f.root, 'collector.json'), 'utf8'));
  const b = doc.sources.filter(function (x) { return x.url === 'https://b.example/2'; })[0];
  ok(b.dropped === true, 'المصدر ماتوسمش مشغول');
  ok(!!b.lastSkip && b.lastSkip.kind === 'dropped', 'التخطّي ماتسجلش كـdropped: ' + JSON.stringify(b.lastSkip));
  ok(!b.lastAttempt || b.lastAttempt.ok === undefined, 'المصدر المشغول لسه بيتحاول');
  const sv = view.sourcesView({ root: f.root, worker: { alive: true } });
  const rowB = sv.sources.filter(function (x) { return x.url === 'https://b.example/2'; })[0];
  ok(rowB.report.state === 'skipped', 'الصف مش «اتخطّى»: ' + rowB.report.state);
  ok(!sv.order.some(function (o) { return o.url === 'https://b.example/2'; }), 'المشغول لسه في ترتيب الدورة');

  /* رجّعه: يتقرا تاني */
  const src2 = createSources({ root: f.root, get: get });
  src2.drop('https://b.example/2', false);
  await src2.cycle({ maxAdds: 0 });
  doc = JSON.parse(fs.readFileSync(path.join(f.root, 'collector.json'), 'utf8'));
  const b2 = doc.sources.filter(function (x) { return x.url === 'https://b.example/2'; })[0];
  ok(b2.dropped === false, 'الرجوع ماتسجلش');
  ok(b2.lastAttempt && b2.lastAttempt.ok === true, 'بعد الرجوع ماقراش المصدر');
}

/* ---------- ٥) الوصلة للتشخيص: وصل منه كام شغلانة ---------- */
function landedTest() {
  const f = fixture();
  fs.writeFileSync(path.join(f.root, 'collector.json'), JSON.stringify(mkSources(['https://a.example/1', 'https://b.example/2']), null, 2));
  const store = new Store(f.root);
  store.addJob({ kind: 'local-video', source: '/x/one.mp4', collectedFrom: 'https://a.example/1' });
  store.addJob({ kind: 'local-video', source: '/x/two.mp4', collectedFrom: 'https://a.example/1' });
  const sv = view.sourcesView({ root: f.root, worker: { alive: true }, jobs: store.queue().jobs });
  const a = sv.sources.filter(function (x) { return x.url === 'https://a.example/1'; })[0];
  const b = sv.sources.filter(function (x) { return x.url === 'https://b.example/2'; })[0];
  ok(a.landed === 2, 'المصدر اللي وصل منه شغلانة متحسبش: ' + a.landed);
  ok(b.landed === 0, 'مصدر مالوش شغل اتعدّ: ' + b.landed);
  const ui4 = fs.readFileSync(path.join(PATHS.appDir, 'ui', '_parts', 'ui.4.txt'), 'utf8');
  ok(/وصل للتشخيص/.test(ui4), 'الشاشة مابتقولش وصل للتشخيص كام');
  ok(/مابيوصلش حاجة/.test(ui4), 'الشاشة مابتقولش إن المصدر مابيوصلش حاجة');
  /* والزرارين موجودين في القناة والواجهة */
  const mainSrc = fs.readFileSync(PATHS.mainFile, 'utf8');
  const pre = fs.readFileSync(path.join(PATHS.appDir, 'preload.js'), 'utf8');
  ok(/marsad:source-prioritize/.test(mainSrc) && /sourcePrioritize:/.test(pre), 'قناة «عاجل» مش موصولة');
  ok(/marsad:source-drop/.test(mainSrc) && /sourceDrop:/.test(pre), 'قناة «شيله» مش موصولة');
  ok(/sourcePrioritize\(x\.url\)/.test(ui4) && /sourceDrop\(x\.url/.test(ui4), 'الشاشة مابتناديش الزرارين');
}

async function guard(name, fn) {
  try { await fn(); } catch (e) { fail++; console.log('FAIL: ' + name + ': ' + (e && e.message || e)); }
}
(async function () {
  await guard('progress-steps', progressStepsTest);
  await guard('progress-file', progressFileTest);
  await guard('prioritize', prioritizeTest);
  await guard('drop', dropTest);
  await guard('landed', landedTest);
  console.log('marsad-progress-and-control.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
  if (fail) process.exit(1);
})().catch(function (e) { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
