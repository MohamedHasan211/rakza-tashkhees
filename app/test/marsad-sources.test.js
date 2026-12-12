/* marsad-sources.test.js — الجامع: بيجيب بنفسه، HTTP عادي، ومابيلتفّش على الحجب.
   الاختبار بيشتغل على سيرفر محلي (127.0.0.1) — مفيش نت، ومفيش كوكيز، ومفيش دخول. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
function arabic(t) { return typeof t === 'string' && /[\u0600-\u06FF]/.test(t); }

const httpMod = require(path.join(PATHS.marsadDir, 'http.js'));
const { createSources } = require(path.join(PATHS.marsadDir, 'sources.js'));

/* robots */
{
  const r = httpMod.parseRobots("User-agent: *\nDisallow: /private\nDisallow: /tmp\n");
  ok(r.disallow.length === 2, 'robots ماقراش القواعد');
  ok(httpMod.robotsAllows(r, '/public') === true, 'منع مسار مسموح');
  ok(httpMod.robotsAllows(r, '/private/x') === false, 'سمح مسار ممنوع');
}

/* سيرفر محلي: فيد · صفحة فيها og:video · ملف ميديا · 401 · صفحة كلها سكربت · robots */
const MEDIA = Buffer.from('FAKEMP4DATA-0123456789');
const SEEN = [];
function server() {
  return new Promise(function (resolve) {
    const srv = http.createServer(function (req, res) {
      const u = req.url.split('?')[0];
      SEEN.push({ url: u, headers: req.headers });
      if (u === '/robots.txt') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('User-agent: *\nDisallow: /blocked\n'); }
      if (u === '/feed.xml') {
        res.writeHead(200, { 'content-type': 'application/rss+xml' });
        return res.end('<?xml version="1.0"?><rss><channel>'
          + '<item><title>فيديو واحد</title><link>http://HOST/video.mp4</link></item>'
          + '<item><title>صفحة تانية</title><link>http://HOST/page2</link></item>'
          + '</channel></rss>'.replace(/HOST/g, req.headers.host));
      }
      if (u === '/feedimages.xml') {
        res.writeHead(200, { 'content-type': 'application/rss+xml' });
        return res.end('<rss><channel>'
          + '<item><title>خبر</title><link>http://' + req.headers.host + '/img/a.jpg</link></item>'
          + '<item><title>خبر ٢</title><link>http://' + req.headers.host + '/img/b.webp</link></item>'
          + '</channel></rss>');
      }
      if (u === '/feedmany.xml') {
        res.writeHead(200, { 'content-type': 'application/rss+xml' });
        let body = '<rss><channel>';
        for (let k = 0; k < 20; k++) body += '<item><title>ع' + k + '</title><link>http://' + req.headers.host + '/p/' + k + '</link></item>';
        return res.end(body + '</channel></rss>');
      }
      if (u === '/pagewithfeed') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        return res.end('<html><head><link rel="alternate" type="application/rss+xml" href="/feed.xml"><title>صفحة فيها فيد</title></head><body><p>صفحة بتعلن عن فيد بتاعها، والجامع بيلاقيه ويضيفه لوحده من غير ما حد يقوله.</p></body></html>');
      }
      if (u === '/page') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        return res.end('<html><head><meta property="og:video" content="/clip.mp4"><title>صفحة فيها فيديو</title></head><body><p>كلام كتير عن الفيديو ده ووصفه بالتفصيل عشان الصفحة تبقى فيها نص مفهوم يتقرا.</p></body></html>');
      }
      if (u === '/clip.mp4') { res.writeHead(200, { 'content-type': 'video/mp4' }); return res.end(MEDIA); }
      if (u === '/login') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<html><body><input type="password" name="p"></body></html>'); }
      if (u === '/scriptonly') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<html><body><div id="app"></div><script>var a=1;</script></body></html>'); }
      if (u === '/blocked/x') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<html><body>مش المفروض نوصل هنا</body></html>'); }
      if (u === '/secret') { res.writeHead(401, { 'content-type': 'text/html' }); return res.end('<html><body>login</body></html>'); }
      res.writeHead(404, { 'content-type': 'text/plain' }); res.end('nope');
    });
    srv.listen(0, '127.0.0.1', function () { resolve({ srv: srv, base: 'http://127.0.0.1:' + srv.address().port }); });
  });
}

(async function () {
  const s = await server();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'src-'));
  const src = createSources({ root: root });
  src.add({ url: s.base + '/feed.xml' });
  src.add({ url: s.base + '/page' });
  src.add({ url: s.base + '/secret' });
  src.add({ url: s.base + '/login' });
  src.add({ url: s.base + '/scriptonly' });
  src.add({ url: s.base + '/blocked/x' });
  ok(src.list().sources.length === 6, 'المصادر ماتسجلتش');

  /* دورة أولى: الفيد والصفحة بيكبروا القايمة */
  const r1 = await src.cycle({ maxSources: 6, maxItems: 4 });
  ok(r1.sources >= 4, 'عدد المصادر اللي اتقرت قليل: ' + r1.sources);
  ok(r1.refused.length >= 3, 'المرفوضين قليلين: ' + JSON.stringify(r1.refused));
  const reasons = r1.refused.map(function (x) { return x.why; }).join(' | ');
  ok(/401|رفض الوصول/.test(reasons), '401 مش متسجل بسبب: ' + reasons);
  ok(/باسورد|تسجيل دخول/.test(reasons), 'صفحة الدخول مش متسجلة بسببها: ' + reasons);
  ok(/سكربت/.test(reasons), 'الصفحة اللي كلها سكربت مش متسجلة: ' + reasons);
  ok(/robots/.test(reasons), 'منع robots مش متسجل: ' + reasons);
  ok(r1.refused.every(function (x) { return arabic(x.why); }), 'سبب مرفوض مش عربي');

  /* دورة تانية: الميديا المباشرة بتتجمع على القرص */
  const r2 = await src.cycle({ maxSources: 12, maxItems: 4 });
  const got = (r1.collected || []).concat(r2.collected || []);
  ok(got.length >= 1, 'مفيش ملف ميديا اتجمع: ' + JSON.stringify(r2.collected));
  const f = got[0];
  ok(fs.existsSync(f.file), 'الملف مش على القرص: ' + f.file);
  ok(fs.readFileSync(f.file).equals(MEDIA), 'الملف اللي على القرص مش هو اللي اتجاب');
  ok(f.bytes === MEDIA.length && /^[a-f0-9]{64}$/.test(f.sha256), 'الحجم أو البصمة غلط');

  /* القايمة على القرص وقابلة للقراءة تاني */
  const doc = JSON.parse(fs.readFileSync(path.join(root, 'collector.json'), 'utf8'));
  ok(doc.sources.length > 6, 'القايمة ماكبرتش بالمصادر الجديدة');
  ok(doc.requests.length >= 3, 'قايمة الطلبات مفيش فيها المرفوضين');
  ok(doc.requests.every(function (x) { return x.url && x.why && x.at; }), 'طلب ناقص بياناته');

  /* مفيش كوكيز ولا مصادقة: الكود مايبعتش الهيدرز دي أصلاً */
  /* الدليل من السيرفر نفسه: الهيدرز اللي وصلته فعلاً */
  ok(SEEN.length >= 5, 'الطلبات اللي وصلت السيرفر قليلة: ' + SEEN.length);
  const withCookie = SEEN.filter(function (x) { return x.headers.cookie || x.headers.authorization; });
  ok(withCookie.length === 0, 'طلب وصل وفيه كوكي أو مصادقة: ' + JSON.stringify(withCookie.map(function (x) { return x.url; })));
  const httpSrc = fs.readFileSync(path.join(PATHS.marsadDir, 'http.js'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  ok(!/Cookie/i.test(httpSrc), 'الكود بيبعت كوكيز');
  ok(!/Authorization/i.test(httpSrc), 'الكود بيبعت مصادقة');
  ok(!/playwright|puppeteer|selenium|chrome/i.test(httpSrc), 'الكود بيفتح متصفح');

  s.srv.close();
  console.log('marsad-sources.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
  if (fail) process.exit(1);
})();

/* البداية: مفيش مصادر من غير قايمة بداية، ومفيش تخمين */
(async function () {
  const root3 = fs.mkdtempSync(path.join(os.tmpdir(), 'seed-'));
  const s3 = createSources({ root: root3 });
  const zero = s3.seedIfEmpty('');
  ok(zero === 0 && s3.list().sources.length === 0, 'زرع مصادر من غير قايمة');
  const one = s3.seedIfEmpty('https://example.invalid/a.xml,https://example.invalid/b');
  ok(one === 2 && s3.list().sources.length === 2, 'قايمة البداية ماتسجلتش');
  ok(s3.list().sources.every(function (x) { return /بداية/.test(x.addedBy); }), 'المصدر مش معلّم إنه بداية');
  console.log('seed: ' + (zero === 0 && one === 2 ? 'ok' : 'fail'));
})();

/* نفس الملف مابيتجمعش مرتين */
(async function () {
  const root4 = fs.mkdtempSync(path.join(os.tmpdir(), 'dup-'));
  const srv4 = await server();
  const s4 = createSources({ root: root4 });
  s4.add({ url: srv4.base + '/clip.mp4', kind: 'media' });
  const a = await s4.cycle({});
  const b = await s4.cycle({});
  const twice = (a.collected || []).length + (b.collected || []).length;
  ok(twice === 1, 'نفس الملف اتجمع ' + twice + ' مرة');
  const files = fs.readdirSync(path.join(root4, 'media'));
  ok(files.length === 1, 'الملف اتكتب ' + files.length + ' مرة على القرص');
  srv4.srv.close();
  console.log('dup: ' + (twice === 1 && files.length === 1 ? 'ok' : 'fail'));
})();

/* فشل بعد نجاح: الحالة تفضل شغالة، وآخر خطأ يتسجل جنبها */
(async function () {
  const root5 = fs.mkdtempSync(path.join(os.tmpdir(), 'blip-'));
  const srv5 = await server();
  const s5 = createSources({ root: root5 });
  s5.add({ url: srv5.base + '/page', kind: 'page' });
  const ok1 = await s5.cycle({});
  const before = s5.list().sources[0];
  ok(before.state === 'ok', 'المصدر مابقاش شغال بعد أول قراءة: ' + before.state);
  srv5.srv.close();
  await new Promise(function (r) { setTimeout(r, 120); });
  const ok2 = await s5.cycle({});
  const after = s5.list().sources[0];
  ok(after.state === 'ok', 'محاولة فاشلة قلبت مصدر شغال لـ«مرفوض»');
  ok(!!after.lastError, 'الخطأ ماتسجلش جنب المصدر');
  ok((ok2.refused || []).filter(function (x) { return x.url === srv5.base + '/page'; }).length === 0, 'الفشل العابر دخل قايمة المرفوضين للمصدر الشغال');
  console.log('blip: ' + (after.state === 'ok' && !!after.lastError ? 'ok' : 'fail'));
})();

/* عبر التشغيلات: نفس المصدر ونفس الملف مابيتكرروش لما البرنامج يقفل ويفتح */
(async function () {
  const root6 = fs.mkdtempSync(path.join(os.tmpdir(), 'runs-'));
  const srv6 = await server();
  const run1 = createSources({ root: root6 });
  run1.add({ url: srv6.base + '/feed.xml' });
  run1.add({ url: srv6.base + '/clip.mp4', kind: 'media' });
  await run1.cycle({});
  const snap1 = run1.list();
  const run2 = createSources({ root: root6 });          // تشغيل جديد
  await run2.cycle({});
  await run2.cycle({});
  const snap2 = run2.list();
  const urls1 = snap1.sources.map(function (x) { return x.url; }).sort().join(',');
  const urls2 = snap2.sources.map(function (x) { return x.url; }).sort().join(',');
  ok(urls1 === urls2, 'القايمة اتغيّرت بين تشغيلين من غير سبب:\n' + urls1 + '\n' + urls2);
  const files = fs.readdirSync(path.join(root6, 'media'));
  ok(files.length === 1, 'عدد الملفات عبر تشغيلين: ' + files.length);
  srv6.srv.close();
  console.log('runs: ' + (urls1 === urls2 && files.length === 1 ? 'ok' : 'fail'));
})();

/* الفيد اللي بيتلاقى في صفحة بيتضاف كفيد، ومرة واحدة، وبيفضل عبر التشغيلات */
(async function () {
  const root7 = fs.mkdtempSync(path.join(os.tmpdir(), 'feeddisc-'));
  const srv7 = await server();
  const s7 = createSources({ root: root7 });
  s7.add({ url: srv7.base + '/pagewithfeed', kind: 'page' });
  const r = await s7.cycle({});
  const feeds = s7.list().sources.filter(function (x) { return x.kind === 'feed'; });
  ok(feeds.length === 1, 'الفيد اللي في الصفحة ماتضافش: ' + JSON.stringify(s7.list().sources.map(function (x) { return x.kind + ' ' + x.url; })));
  ok(feeds.length && /من صفحة/.test(feeds[0].addedBy), 'الفيد مش معلّم إنه من صفحة');
  const s7b = createSources({ root: root7 });
  await s7b.cycle({});
  ok(s7b.list().sources.filter(function (x) { return x.kind === 'feed'; }).length === 1, 'الفيد اتضاف مرتين عبر التشغيلات');
  srv7.srv.close();
  console.log('feed-discovery: ' + (feeds.length === 1 ? 'ok' : 'fail'));
})();

/* صور الفيد مش مصادر، والنمو في الدورة ليه سقف */
(async function () {
  const root8 = fs.mkdtempSync(path.join(os.tmpdir(), 'assets-'));
  const srv8 = await server();
  const s8 = createSources({ root: root8 });
  s8.add({ url: srv8.base + '/feedimages.xml', kind: 'feed' });
  await s8.cycle({});
  const urls = s8.list().sources.map(function (x) { return x.url; });
  ok(!urls.some(function (u) { return /\.(jpg|png|webp)(\?|$)/i.test(u); }), 'صورة دخلت القايمة: ' + urls.join(','));
  srv8.srv.close();
  console.log('assets: ' + (urls.length === 1 ? 'ok' : 'fail'));
})();

(async function () {
  const root9 = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-'));
  const srv9 = await server();
  const s9 = createSources({ root: root9 });
  s9.add({ url: srv9.base + '/feedmany.xml', kind: 'feed' });
  const r = await s9.cycle({ maxAdds: 3 });
  const added = s9.list().sources.length - 1;
  ok(added <= 3, 'النمو عدّى السقف: ' + added);
  srv9.srv.close();
  console.log('cap: ' + (added <= 3 ? 'ok' : 'fail'));
})();
