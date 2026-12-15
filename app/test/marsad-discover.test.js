/* marsad-discover.test.js — البحث الذاتي ومتصفح الجلسة.
   الاختبار بيفشل لو:
   ١) مرصد بيقرر إنه محتاج مادة من غير مقياس (أو بيدوّر وهو عنده مادة كفاية).
   ٢) المصدر اللي اختاره مش مسجّل بسببه في discovery.json.
   ٣) البحث المدفوع اشتغل من غير ما محمد يفتحه (فلوس في السكات).
   ٤) متصفح الجلسة بيعمل أي حاجة غير القراءة: كتابة، كليك، كوكيز، أو لمس تاب محمد.
   ٥) صفحة محتاجة دخول بتتحول لمحتوى بدل ما تتسجل «مرفوضة». */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const { createDiscover } = require(path.join(PATHS.marsadDir, 'discover.js'));
const { createBrowser, ALLOWED_DOMAINS } = require(path.join(PATHS.marsadDir, 'browser.js'));

/* ١) الحكم: مادة قليلة = محتاج، مادة كفاية = لأ */
{
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dis-'));
  const d = createDiscover({ root: root, log: function () {} });
  const thin = d.judgement('إغلاق الصفقات', [
    { text: 'إغلاق الصفقات بيعتمد على التأهيل', source: { url: 'https://a.example/x' } }
  ]);
  ok(thin.needed === true, 'مادة قليلة ماتعرفتش إنها قليلة');
  ok(/قليلة/.test(thin.why) && thin.matched === 1, 'سبب الحاجة مش مقاس: ' + thin.why);
  const rich = d.judgement('إغلاق الصفقات', [
    { text: 'إغلاق الصفقات بيعتمد على التأهيل', source: { url: 'https://a.example/x' } },
    { text: 'إغلاق الصفقات بيتحسم في أول مكالمة', source: { url: 'https://b.example/y' } }
  ]);
  ok(rich.needed === false, 'مادة كفاية وبرضه محتاج بحث');
  ok(rich.independent === 2, 'عدد المصادر المستقلة غلط: ' + rich.independent);
}

/* ٢) البحث: المجاني افتراضي، والمدفوع لازم يتفتح صريح + مفتاح */
(async function () {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dis2-'));
  const html = '<html><body><a class="result__a" href="https://good.example/article">مقال</a>' +
    '<a class="result__a" href="https://locked.example/paid">صفحة مقفولة</a></body></html>';
  const get = function (url) {
    if (url.indexOf('api.search.brave.com') >= 0) {
      return Promise.resolve({ status: 200, body: Buffer.from(JSON.stringify({ web: { results: [{ url: 'https://brave.example/a', title: 'ب' }] } })), headers: {} });
    }
    if (url.indexOf('html.duckduckgo.com') >= 0) return Promise.resolve({ status: 200, body: Buffer.from(html), headers: {} });
    if (url === 'https://good.example/article') return Promise.resolve({ status: 200, body: Buffer.from('<html><title>مقال</title><body>' + 'إغلاق الصفقات بيتحسم في أول مكالمة وتأهيل العميل قبل العرض. '.repeat(6) + '</body></html>'), headers: {} });
    if (url === 'https://locked.example/paid') return Promise.resolve({ status: 200, body: Buffer.from('<html><body><input type="password"></body></html>'), headers: {} });
    return Promise.reject(new Error('مفيش صفحة ' + url));
  };

  const free = createDiscover({ root: root, get: get, log: function () {} });
  const s1 = await free.searchWeb('إغلاق الصفقات');
  ok(s1.provider === 'ddg-html', 'البحث الافتراضي مش مجاني: ' + s1.provider);
  ok(s1.paid === false, 'البحث الافتراضي بيتصرف فلوس');

  const paid = createDiscover({ root: root, get: get, paidEnabled: true, braveKey: 'k', log: function () {} });
  const s2 = await paid.searchWeb('إغلاق الصفقات');
  ok(s2.provider === 'brave-api' && s2.paid === true, 'البحث المدفوع مابيشتغلش لما يتفتح صريح: ' + s2.provider);
  const noKey = createDiscover({ root: root, get: get, paidEnabled: true, log: function () {} });
  const s3 = await noKey.searchWeb('إغلاق الصفقات');
  ok(s3.provider === 'ddg-html', 'المدفوع اشتغل من غير مفتاح: ' + s3.provider);

  /* ٣) دورة كاملة: مصدر مختار بسببه، ومصدر مقفول بسببه */
  const res = await free.cycle({ topic: 'إغلاق الصفقات', items: [], queries: ['إغلاق الصفقات'] });
  ok(res.skipped === false, 'الدورة اتخطت وهي محتاجة مادة');
  ok(res.run.chosen.length === 1, 'عدد المصادر المختارة ' + res.run.chosen.length);
  ok(/إغلاق الصفقات/.test(res.run.chosen[0].why), 'سبب الاختيار مش مكتوب: ' + JSON.stringify(res.run.chosen[0]));
  ok(res.run.blocked.length === 1 && /باسورد/.test(res.run.blocked[0].why), 'الصفحة المقفولة ماتسجلتش: ' + JSON.stringify(res.run.blocked));
  ok(res.run.paid === false, 'دورة عادية صرفت فلوس');
  const saved = JSON.parse(fs.readFileSync(free.file, 'utf8'));
  ok(saved.runs.length === 1 && saved.runs[0].chosen.length === 1, 'الدورة ماتسجلتش على القرص');
  ok(saved.runs[0].judgement && saved.runs[0].judgement.why, 'الحكم مش مسجّل مع الدورة');

  /* ٤) متصفح الجلسة: تاب جديد في الخلفية، قراءة بس، ويتقفل */
  ok(ALLOWED_DOMAINS.indexOf('Input') < 0, 'Input مسموح في وضع القراءة');
  ok(ALLOWED_DOMAINS.indexOf('Network') < 0, 'Network (كوكيز) مسموح في وضع القراءة');
  const seen = [];
  const fakeConnect = function () {
    return Promise.resolve({
      send: function (method, params) {
        seen.push(method);
        if (method === 'Target.createTarget') { ok(params.background === true, 'التاب الجديد مش في الخلفية'); return Promise.resolve({ targetId: 't1' }); }
        if (method === 'Target.attachToTarget') return Promise.resolve({ sessionId: 's1' });
        if (method === 'Page.navigate') return Promise.resolve({ frameId: 'f1' });
        if (method === 'Runtime.evaluate') {
          if (/readyState/.test(params.expression)) return Promise.resolve({ result: { value: 'complete' } });
          return Promise.resolve({ result: { value: { text: 'نص الصفحة المقروءة من جلسة محمد', title: 'صفحة', href: params.expression ? 'https://x.example/a' : '', login: 0 } } });
        }
        return Promise.resolve({});
      },
      close: function () {}
    });
  };
  const br = createBrowser({ connect: fakeConnect, json: function () { return Promise.resolve({ ok: true }); }, log: function () {} });
  /* json بيرجع {ok:true} مش webSocketDebuggerUrl → بنحقن نسخة بتوفر الرابط */
  const br2 = createBrowser({
    connect: fakeConnect,
    json: function () { return Promise.resolve({ Browser: 'Brave', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/browser/x' }); },
    log: function () {}
  });
  const page = await br2.read('https://x.example/a');
  ok(page.ok === true, 'قراية الجلسة فشلت: ' + page.why);
  ok(/جلسة محمد/.test(page.text || ''), 'نص الصفحة مش راجع');
  ok(seen.indexOf('Target.createTarget') >= 0 && seen.indexOf('Target.closeTarget') >= 0, 'التاب مافتحش أو مقفلش');
  ok(!seen.some(function (m) { return /^(Input|Network|Storage|Fetch|DOMDebugger)\./.test(m); }), 'أمر ممنوع اتنفّذ: ' + seen.join(','));
  ok(page.via === 'browser-session', 'القراية مش من الجلسة');

  /* صفحة فيها باسورد = مقفولة، مش محتوى */
  const fakeLogin = function () {
    return Promise.resolve({
      send: function (method, params) {
        if (method === 'Target.createTarget') return Promise.resolve({ targetId: 't2' });
        if (method === 'Target.attachToTarget') return Promise.resolve({ sessionId: 's2' });
        if (method === 'Runtime.evaluate') {
          if (/readyState/.test(params.expression)) return Promise.resolve({ result: { value: 'complete' } });
          return Promise.resolve({ result: { value: { text: 'سجل دخولك', title: 'دخول', href: 'https://x.example/login', login: 1 } } });
        }
        return Promise.resolve({});
      },
      close: function () {}
    });
  };
  const br3 = createBrowser({ connect: fakeLogin, json: function () { return Promise.resolve({ webSocketDebuggerUrl: 'ws://127.0.0.1:9222/x' }); }, log: function () {} });
  const locked = await br3.read('https://x.example/login');
  ok(locked.ok === true && /باسورد|دخول/.test(locked.blocked || ''), 'صفحة الدخول ماتسجلتش مقفولة: ' + JSON.stringify(locked.blocked));
  const viaSession = await free.readPage('https://x.example/login', { browser: br3 });
  ok(viaSession.ok === false && /باسورد|دخول/.test(viaSession.why), 'readPage ماحترمتش الحجب');

  /* ٥) الوصلات في التطبيق */
  const main = fs.readFileSync(PATHS.mainFile, 'utf8');
  ok(/marsad:discover/.test(main) && /marsad:browser/.test(main), 'مفيش قناة للبحث أو للمتصفح');
  ok(/marsadPaidSearch/.test(main), 'المدفوع مش إعداد');
  ok(/paidEnabled: st\.marsadPaidSearch === true/.test(main), 'المدفوع مش مربوط بالإعداد');
  const pre = fs.readFileSync(path.join(PATHS.appDir, 'preload.js'), 'utf8');
  ok(/discover: \(topic\)/.test(pre) && /browser: \(\)/.test(pre), 'preload ناقص');

  /* ٦) السحب من النت: إعداد مفتوح افتراضياً، ومقفول = مفيش جمع ولا بذر ولا بحث */
  ok(/marsadFetch !== false/.test(main), 'السحب من النت مش إعداد مفتوح افتراضياً');
  ok(/marsad:fetch/.test(main) && /fetch: \(on\)/.test(pre), 'مفتاح السحب من النت مش موصول');
  ok(/settings\(\)\.marsadFetch === false\) return \{ ok: false/.test(main), 'البحث الذاتي مابيتقفلش بالسحب');
  ok(/fetchEnabled: function \(\) \{ return settings\(\)\.marsadFetch !== false; \}/.test(main), 'العامل مابياخدش الإعداد وقت التشغيل');
  ok(/MARSAD_FETCH/.test(fs.readFileSync(path.join(PATHS.appDir, 'marsad-supervisor.js'), 'utf8')), 'الإعداد مابيوصلش للعامل');
  const worker = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
  ok(/const FETCH_ON = process\.env\.MARSAD_FETCH !== '0'/.test(worker), 'العامل مابيقراش المفتاح');
  ok(/if \(!FETCH_ON\)/.test(worker) && /collect-off/.test(worker), 'دورة الجمع مابتقفش لما الإعداد مقفول');
  ok(!/seedIfEmpty\(\)/.test(worker.split('async function collectOnce')[1].split('return null')[0]), 'البذر بيحصل قبل فحص المفتاح');
  if (!fs.existsSync(path.join(PATHS.uiDir, 'ui.js'))) {
    require('child_process').execFileSync(process.execPath, [path.join(PATHS.root, 'build', 'assemble-ui.js')], { stdio: 'ignore' });
  }
  const ui = fs.readFileSync(path.join(PATHS.uiDir, 'ui.js'), 'utf8');
  ok(/api\.marsad\.fetch\(/.test(ui), 'الشاشة مافيهاش مفتاح السحب');
  ok(/مابيبعتش أي حاجة عنك/.test(ui), 'الشاشة مابتقولش الحقيقة عن اللي بيطلع');

  /* ٧) الوعد الغلط اتشال من الوثائق */
  ['README.md', path.join('build', 'README-root.md')].forEach(function (f) {
    const txt = fs.readFileSync(path.join(PATHS.root, f), 'utf8');
    ok(txt.indexOf('مفيش نت، مفيش تسجيل') < 0, f + ': لسه بيقول مفيش نت');
    ok(/مصادر عامة على النت|مفيش اسم عميل/.test(txt), f + ': مابيقولش اللي بيحصل فعلاً');
  });

  console.log('marsad-discover.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
  if (fail) process.exit(1);
})();
