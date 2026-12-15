/* مرصد — متصفح الجلسة: بيقرا صفحة من متصفح محمد المفتوح (Brave/Chrome) من غير ما ياخد مكانه.
   الطريقة: بروتوكول التنقيح (CDP) على المنفذ اللي المتصفح نفسه بيفتحه. بنفتح تاب جديد في الخلفية،
   بنقرا نصه، وبنسكّره — مابنلمسش التاب اللي هو شغال فيه، ومابنكتبش في أي خانة، ومابناخدش كوكيز.
   المسموح: Page وRuntime (قراءة). الممنوع بالكود: Input (كتابة/كليك)، Network.getAllCookies، Storage.
   لو المتصفح مش مفتوح بالمنفذ ده، الدالة بترجع «مش متاح» — واللي بينادي عليها بيقرا بالـHTTP العادي. */
'use strict';
const net = require('net');
const http = require('http');
const crypto = require('crypto');

const ALLOWED_DOMAINS = ['Page', 'Runtime', 'Target'];

function httpJson(host, port, p, method) {
  return new Promise(function (resolve, reject) {
    const req = http.request({ host: host, port: port, path: p, method: method || 'GET', timeout: 4000 }, function (res) {
      let body = '';
      res.on('data', function (c) { body += c; });
      res.on('end', function () {
        try { resolve(JSON.parse(body)); } catch (e) { reject(new Error('رد مش JSON من المتصفح')); }
      });
    });
    req.on('error', function (e) { reject(new Error('المتصفح مش متاح على ' + host + ':' + port + ' (' + String(e.message || e) + ')')); });
    req.on('timeout', function () { req.destroy(); reject(new Error('المتصفح ماردّش على ' + host + ':' + port)); });
    req.end();
  });
}

/* WebSocket بسيط: المصافحة + فريمات نصية. مفيش مكتبات، زي باقي البرنامج. */
function wsConnect(wsUrl, onEvent) {
  return new Promise(function (resolve, reject) {
    const u = new URL(wsUrl);
    const key = crypto.randomBytes(16).toString('base64');
    const sock = net.connect(Number(u.port || 80), u.hostname);
    let handshook = false;
    let buf = Buffer.alloc(0);
    let pending = '';
    const waiters = {};

    function sendRaw(obj) {
      const data = Buffer.from(JSON.stringify(obj), 'utf8');
      const mask = crypto.randomBytes(4);
      let header;
      if (data.length < 126) header = Buffer.from([0x81, 0x80 | data.length]);
      else if (data.length < 65536) { header = Buffer.alloc(4); header[0] = 0x81; header[1] = 0xfe; header.writeUInt16BE(data.length, 2); }
      else { header = Buffer.alloc(10); header[0] = 0x81; header[1] = 0xff; header.writeBigUInt64BE(BigInt(data.length), 2); }
      const masked = Buffer.from(data);
      for (let i = 0; i < masked.length; i++) masked[i] ^= mask[i % 4];
      sock.write(Buffer.concat([header, mask, masked]));
    }

    function handleFrame(frame) {
      const opcode = frame[0] & 0x0f;
      let len = frame[1] & 0x7f;
      let off = 2;
      if (len === 126) { len = frame.readUInt16BE(2); off = 4; }
      else if (len === 127) { len = Number(frame.readBigUInt64BE(2)); off = 10; }
      const payload = frame.slice(off, off + len);
      if (opcode === 1) {
        pending += payload.toString('utf8');
        let msg;
        try { msg = JSON.parse(pending); } catch (e) { return; }
        pending = '';
        if (msg.id && waiters[msg.id]) { waiters[msg.id](msg); delete waiters[msg.id]; }
        else if (msg.method && onEvent) onEvent(msg);
      } else if (opcode === 8) {
        try { sock.end(); } catch (e) {}
      }
    }

    sock.on('data', function (chunk) {
      buf = Buffer.concat([buf, chunk]);
      if (!handshook) {
        const idx = buf.indexOf('\r\n\r\n');
        if (idx < 0) return;
        const head = buf.slice(0, idx).toString('latin1');
        if (!/101/.test(head)) { reject(new Error('المتصفح رفض اتصال التنقيح')); try { sock.destroy(); } catch (e) {} return; }
        handshook = true;
        buf = buf.slice(idx + 4);
        resolve({
          send: function (method, params) {
            const id = ++send.seq;
            return new Promise(function (res2, rej2) {
              waiters[id] = function (m) { if (m.error) rej2(new Error(m.error.message || 'خطأ من المتصفح')); else res2(m.result || {}); };
              sendRaw({ id: id, method: method, params: params || {} });
              setTimeout(function () { if (waiters[id]) { delete waiters[id]; rej2(new Error('المتصفح ماردّش على ' + method)); } }, 15000);
            });
          },
          close: function () { try { sock.end(); } catch (e) {} }
        });
        send.seq = 0;
      }
      while (buf.length >= 2) {
        let len = buf[1] & 0x7f;
        let off = 2;
        if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
        else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
        if (buf.length < off + len) return;
        handleFrame(buf.slice(0, off + len));
        buf = buf.slice(off + len);
      }
    });
    sock.on('error', function (e) { if (!handshook) reject(new Error('اتصال المتصفح فشل: ' + String(e.message || e))); });
    sock.on('connect', function () {
      sock.write('GET ' + (u.pathname || '/') + (u.search || '') + ' HTTP/1.1\r\n' +
        'Host: ' + u.hostname + ':' + (u.port || 80) + '\r\n' +
        'Upgrade: websocket\r\nConnection: Upgrade\r\n' +
        'Sec-WebSocket-Key: ' + key + '\r\nSec-WebSocket-Version: 13\r\n\r\n');
    });
  });
}

function createBrowser(opts) {
  opts = opts || {};
  const host = opts.host || '127.0.0.1';
  const port = Number(opts.port || process.env.MARSAD_BROWSER_PORT || 9222);
  const connect = opts.connect || wsConnect;
  const json = opts.json || httpJson;
  const log = opts.log || function () {};
  const commands = [];

  function available() {
    return json(host, port, '/json/version').then(function (v) {
      return { ok: true, browser: v.Browser || v['User-Agent'] || 'browser', ws: v.webSocketDebuggerUrl || '' };
    }, function (e) { return { ok: false, why: String(e.message || e) }; });
  }

  /* قراءة صفحة واحدة. كل أمر بيعدي على الحارس: أي domain مش في القايمة بيترمي. */
  async function read(url, options) {
    const o = options || {};
    const ver = await available();
    if (!ver.ok || !ver.ws) return { ok: false, why: ver.why || 'مفيش منفذ تنقيح مفتوح في المتصفح' };
    const session = await connect(ver.ws);
    const send = function (method, params) {
      const domain = method.split('.')[0];
      if (ALLOWED_DOMAINS.indexOf(domain) < 0) throw new Error('أمر ممنوع في وضع القراءة: ' + method);
      commands.push(method);
      return session.send(method, params);
    };
    let targetId = null;
    try {
      /* تاب جديد في الخلفية: تاب محمد ما بيتلمسش */
      const created = await send('Target.createTarget', { url: 'about:blank', background: true });
      targetId = created.targetId;
      const attached = await send('Target.attachToTarget', { targetId: targetId, flatten: true });
      const sessionId = attached.sessionId;
      const s2 = function (method, params) {
        const domain = method.split('.')[0];
        if (ALLOWED_DOMAINS.indexOf(domain) < 0) throw new Error('أمر ممنوع في وضع القراءة: ' + method);
        commands.push(method);
        return session.send(method, Object.assign({ sessionId: sessionId }, params || {}));
      };
      await s2('Page.enable');
      await s2('Runtime.enable');
      let loaded = false;
      session.onEvent = function () {};
      const nav = s2('Page.navigate', { url: url });
      await nav;
      /* بنستنى التحميل بس مش أكتر من ٢٠ ثانية — صفحة معلّقة مابتوقفش الشغل */
      const t0 = Date.now();
      while (!loaded && Date.now() - t0 < 20000) {
        await new Promise(function (r) { setTimeout(r, 250); });
        const st = await s2('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true });
        loaded = st && st.result && st.result.value === 'complete';
      }
      const got = await s2('Runtime.evaluate', {
        expression: '(function(){var b=document.body?document.body.innerText:"";return {text:b.slice(0,200000),title:document.title,href:location.href,login:document.querySelectorAll("input[type=password]").length};})()',
        returnByValue: true
      });
      const v = (got && got.result && got.result.value) || {};
      const text = String(v.text || '');
      let blocked = '';
      if (v.login) blocked = 'الصفحة فيها خانة باسورد — محتاجة تسجيل دخول';
      else if (text.replace(/\s+/g, '').length < 120) blocked = 'الصفحة مفيهاش نص يتقرا (سكربت أو حجب)';
      log({ event: 'browser-read', url: url, chars: text.length, blocked: blocked || null });
      return { ok: true, via: 'browser-session', url: v.href || url, title: v.title || '', text: text, blocked: blocked, commands: commands.slice() };
    } catch (e) {
      return { ok: false, why: String(e && e.message || e).slice(0, 300), commands: commands.slice() };
    } finally {
      if (targetId) { try { await session.send('Target.closeTarget', { targetId: targetId }); } catch (e) {} }
      try { session.close(); } catch (e) {}
    }
  }

  return { available: available, read: read, commands: commands, port: port, host: host };
}

module.exports = { createBrowser: createBrowser, ALLOWED_DOMAINS: ALLOWED_DOMAINS, wsConnect: wsConnect };
