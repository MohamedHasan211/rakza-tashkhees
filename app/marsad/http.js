/* مرصد — طلبات HTTP عادية بس: بدون كوكيز، بدون متصفح، بدون أي تسجيل دخول.
   القاعدة: صفحة محتاجة دخول = مرفوضة بسببها، ومش بنحاول نلتف على الحجب. */
'use strict';
const http = require('http');
const https = require('https');
const { URL } = require('url');

const UA = 'RakzaCollector/1.0 (+local analysis tool)';

function get(url, opts) {
  opts = opts || {};
  const maxBytes = opts.maxBytes || (8 * 1024 * 1024);
  const timeoutMs = opts.timeoutMs || 15000;
  const maxRedirects = opts.maxRedirects === undefined ? 3 : opts.maxRedirects;
  return new Promise(function (resolve, reject) {
    let hops = 0;
    function go(u) {
      let parsed;
      try { parsed = new URL(u); } catch (e) { return reject(new Error('رابط مش صالح: ' + u)); }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return reject(new Error('البروتوكول مش http/https: ' + parsed.protocol));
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
          try { return go(new URL(loc, parsed).toString()); } catch (e) { return reject(new Error('تحويل لرابط مش صالح')); }
        }
        const chunks = [];
        let size = 0;
        res.on('data', function (c) {
          size += c.length;
          if (size > maxBytes) { req.destroy(); return reject(new Error('المحتوى أكبر من السقف (' + Math.round(maxBytes / 1048576) + ' ميجا)')); }
          chunks.push(c);
        });
        res.on('end', function () {
          resolve({
            status: status, headers: res.headers || {}, finalUrl: parsed.toString(),
            body: Buffer.concat(chunks), contentType: String(res.headers['content-type'] || '')
          });
        });
      });
      req.setTimeout(timeoutMs, function () { req.destroy(); reject(new Error('الطلب خد وقت أطول من ' + Math.round(timeoutMs / 1000) + ' ثانية')); });
      req.on('error', function (e) { reject(new Error('فشل الطلب: ' + String(e && e.message || e))); });
      req.end();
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
