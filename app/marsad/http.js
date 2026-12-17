/* مرصد — طلبات HTTP عادية بس: بدون كوكيز، بدون متصفح، بدون أي تسجيل دخول.
   القاعدة: صفحة محتاجة دخول = مرفوضة بسببها، ومش بنحاول نلتف على الحجب. */
'use strict';
const http = require('http');
const https = require('https');
const { URL } = require('url');

const UA = 'RakzaCollector/1.0 (+local analysis tool)';

/* كل خطأ بيطلع من هنا ليه كود. من غيره، الخطأ بيوصل للجامع كرسالة نصية،
   وarabicWhy مابتعرفش تقرا النص العربي فبتقول «حصل خطأ تقني — التفاصيل في
   السجل» — وده اللي كان متسجل على أربع مصادر فشلت ٦٠–٧٢ مرة. */
function fail(message, code, extra) {
  const e = new Error(message);
  e.code = code;
  if (extra) Object.keys(extra).forEach(function (k) { e[k] = extra[k]; });
  return e;
}

function get(url, opts) {
  opts = opts || {};
  const maxBytes = opts.maxBytes || (8 * 1024 * 1024);
  const timeoutMs = opts.timeoutMs || 15000;
  const maxRedirects = opts.maxRedirects === undefined ? 3 : opts.maxRedirects;
  return new Promise(function (resolveRaw, rejectRaw) {
    let hops = 0;
    let settled = false;
    let deadlineTimer = null;
    const done = function (err, val) {
      if (settled) return;
      settled = true;
      if (deadlineTimer) { clearTimeout(deadlineTimer); deadlineTimer = null; }
      if (err) rejectRaw(err); else resolveRaw(val);
    };
    const resolve = function (v) { done(null, v); };
    const reject = function (e) { done(e); };
    function go(u) {
      let parsed;
      try { parsed = new URL(u); } catch (e) { return reject(fail('رابط مش صالح: ' + u, 'EBADURL')); }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return reject(fail('البروتوكول مش http/https: ' + parsed.protocol, 'EBADURL'));
      const mod = parsed.protocol === 'https:' ? https : http;
      const req = mod.request({
        protocol: parsed.protocol, hostname: parsed.hostname, port: parsed.port || undefined,
        path: parsed.pathname + parsed.search, method: 'GET',
        headers: { 'User-Agent': UA, 'Accept': '*/*', 'Accept-Language': 'ar,en;q=0.8' }
        /* مفيش Cookie ولا Authorization — بالتصميم */
      }, function (res) {
        const status = res.statusCode || 0;
        const loc = res.headers.location;
        if (status >= 300 && status < 400 && loc && hops < maxRedirects) {
          hops++;
          res.resume();
          try { return go(new URL(loc, parsed).toString()); } catch (e) { return reject(fail('تحويل لرابط مش صالح', 'EBADURL')); }
        }
        const chunks = [];
        let size = 0;
        res.on('data', function (c) {
          size += c.length;
          if (size > maxBytes) { req.destroy(); return reject(fail('المحتوى أكبر من السقف (' + Math.round(maxBytes / 1048576) + ' ميجا)', 'ETOOBIG')); }
          chunks.push(c);
        });
        res.on('end', function () {
          resolve({
            status: status, headers: res.headers || {}, finalUrl: parsed.toString(),
            body: Buffer.concat(chunks), contentType: String(res.headers['content-type'] || '')
          });
        });
      });
      req.setTimeout(timeoutMs, function () { req.destroy(); done(fail('الطلب خد وقت أطول من ' + Math.round(timeoutMs / 1000) + ' ثانية', 'ETIMEDOUT')); });
      /* كود الخطأ الأصلي بيتحفظ: قبل كده كان بيتشال، واللي فوق كان بيشوف رسالة
         نصية بس ومش عارف يقول نوع المشكلة. */
      req.on('error', function (e) { done(fail('فشل الطلب: ' + String(e && e.message || e), String((e && e.code) || 'EREQUEST'))); });
      req.end();
      /* سقف زمني كامل: setTimeout بتاع السوكيت بيقيس السكون بس، فسيرفر بيرسل
         بايت كل شوية أو DNS واقف بيخلي الطلب يفضل مفتوح للأبد — والعامل يبان
         كإنه مات من غير سبب. المهلة دي بتقفل الطلب مهما حصل. */
      const deadline = setTimeout(function () {
        try { req.destroy(); } catch (e) {}
        done(fail('الطلب عدّى المهلة الكاملة (' + Math.round(timeoutMs / 1000) + ' ثانية)', 'ETIMEDOUT'));
      }, timeoutMs + 1000);
      deadlineTimer = deadline;
      if (deadline.unref) deadline.unref();
    }
    go(url);
  });
}

/* robots.txt: بنقراه الأول، ولو المسار ممنوع بنرفض المصدر بسببه */
function parseRobots(txt) {
  const disallow = [];
  let applies = false;
  String(txt || '').split('\n').forEach(function (line) {
    const l = line.replace(/#.*$/, '').trim();
    const m = l.match(/^user-agent:\s*(.+)$/i);
    if (m) { applies = (m[1].trim() === '*' || /rakza/i.test(m[1])); return; }
    const d = l.match(/^disallow:\s*(.*)$/i);
    if (d && applies) { const p = d[1].trim(); if (p) disallow.push(p); }
  });
  return { disallow: disallow };
}

function robotsAllows(robots, pathname) {
  if (!robots || !robots.disallow.length) return true;
  return !robots.disallow.some(function (p) { return pathname.indexOf(p) === 0; });
}

module.exports = { get: get, parseRobots: parseRobots, robotsAllows: robotsAllows, UA: UA };
