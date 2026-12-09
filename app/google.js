/* google.js — ربط جوجل فورم من جوه البرنامج.
   كل حاجة محلية إلا لحظة ما تدوس "حوّله لجوجل فورم": ساعتها بس بنكلم جوجل.
   الوحدة دي ملهاش أي اعتماد على electron عشان تتختبر لوحدها. */
'use strict';

const http = require('http');
const crypto = require('crypto');

const DEFAULT_ENDPOINTS = {
  auth: 'https://accounts.google.com/o/oauth2/v2/auth',
  token: 'https://oauth2.googleapis.com/token',
  api: 'https://forms.googleapis.com'
};

const SCOPES = 'openid email https://www.googleapis.com/auth/forms.body';
const SIGNIN_TIMEOUT_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 25000;
const BATCH_CHUNK = 60;

function b64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeJwtPayload(jwt) {
  try {
    const part = String(jwt || '').split('.')[1];
    if (!part) return {};
    const json = Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    return JSON.parse(json);
  } catch (e) { return {}; }
}

const ERROR_TEXT = {
  access_denied: 'جوجل رفضت الدخول. الحساب غالباً مش مضاف كـ test user في المشروع، أو التطبيق لسه مش منشور. ضيف الحساب في Test users من OAuth consent screen، أو انشر التطبيق.',
  invalid_client: 'جوجل عايز الـ Client secret كمان. الصقه في الإعدادات وجرب تاني.',
  unauthorized_client: 'الـ OAuth client مش مسموح له بالعملية دي. اتأكد إن نوعه Desktop app.',
  redirect_uri_mismatch: 'الـ OAuth client لازم يكون نوعه Desktop app عشان يقبل 127.0.0.1.',
  invalid_grant: 'التصريح مرفوض أو منتهي. جرب تسجّل دخول تاني. لو المشروع في وضع Testing، جوجل بتنهي الدخول كل 7 أيام.',
  invalid_scope: 'الصلاحية المطلوبة مش مفعّلة في المشروع. اتأكد إن Google Forms API مفعّل.',
  admin_policy_enforced: 'سياسة حساب جوجل بتمنع التطبيق ده.',
  invalid_request: 'الطلب ناقص حاجة. راجع الـ Client ID وجرب تاني.'
};

function friendly(code, fallback) {
  if (code && ERROR_TEXT[code]) return ERROR_TEXT[code];
  return fallback || 'حصل خطأ في الاتصال بجوجل';
}

function httpError(status, message, body) {
  const err = new Error(message || ('HTTP ' + status));
  err.status = status;
  err.body = body;
  return err;
}

module.exports = function createGoogle(options) {
  const opts = options || {};
  const storage = opts.storage;
  const openExternal = opts.openExternal || function () { return Promise.resolve(); };
  const log = opts.log || function () {};
  const fetchImpl = opts.fetchImpl || global.fetch;
  const endpoints = Object.assign({}, DEFAULT_ENDPOINTS, opts.endpoints || {});

  if (!storage) throw new Error('google: storage is required');

  let pending = null;

  /* ---------------- الحالة ---------------- */
  function status() {
    const s = storage.read() || {};
    return {
      clientId: !!s.clientId,
      clientIdValue: s.clientId || '',
      hasSecret: !!s.clientSecret,
      signedIn: !!s.refreshToken,
      email: s.email || ''
    };
  }

  function setClientId(id) {
    const s = storage.read() || {};
    s.clientId = String(id || '').trim();
    storage.write(s);
    log('google: client id ' + (s.clientId ? 'saved (' + s.clientId.slice(0, 14) + '...)' : 'cleared'));
    return status();
  }

  function setSecret(secret) {
    const s = storage.read() || {};
    s.clientSecret = String(secret || '').trim();
    storage.write(s);
    log('google: client secret ' + (s.clientSecret ? 'saved' : 'cleared'));
    return status();
  }

  function signOut() {
    const s = storage.read() || {};
    s.refreshToken = '';
    s.email = '';
    storage.write(s);
    log('google: signed out');
    return status();
  }

  /* ---------------- طلبات ---------------- */
  async function fetchWithTimeout(url, init) {
    const ctrl = new AbortController();
    const timer = setTimeout(function () { ctrl.abort(); }, REQUEST_TIMEOUT_MS);
    try {
      return await fetchImpl(url, Object.assign({}, init, { signal: ctrl.signal }));
    } finally {
      clearTimeout(timer);
    }
  }

  async function tokenRequest(params) {
    const cur = storage.read() || {};
    if (cur.clientSecret) params.client_secret = cur.clientSecret;
    const res = await fetchWithTimeout(endpoints.token, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params).toString()
    });
    const text = await res.text();
    let json = {};
    try { json = JSON.parse(text); } catch (e) {}
    if (!res.ok) {
      const code = json && json.error;
      // بنكتب سبب الرفض بس (مفيش أي سر أو توكن في اللوج)
      log('google: token error status=' + res.status + ' error=' + (code || '-') +
        ' desc=' + ((json && json.error_description) || '-') +
        ' sent_secret=' + (cur.clientSecret ? 'yes' : 'no') +
        ' sent_verifier=' + (params.code_verifier ? 'yes' : 'no'));
      const err = httpError(res.status, friendly(code, (json && json.error_description || json.error) || 'token request failed'), text);
      err.code = code;
      throw err;
    }
    return json;
  }

  async function accessToken() {
    const s = storage.read() || {};
    if (!s.clientId) {
      throw Object.assign(new Error('مفيش Client ID متسجل في الإعدادات'), { code: 'NEEDS_CLIENT_ID' });
    }
    if (!s.refreshToken) {
      throw Object.assign(new Error('محتاج تسجّل دخول جوجل مرة واحدة'), { code: 'NEEDS_SIGNIN' });
    }
    try {
      const json = await tokenRequest({
        grant_type: 'refresh_token',
        client_id: s.clientId,
        refresh_token: s.refreshToken
      });
      return json.access_token;
    } catch (e) {
      if (e.code === 'invalid_grant') {
        const cur = storage.read() || {};
        cur.refreshToken = '';
        cur.email = '';
        storage.write(cur);
        log('google: refresh token rejected, sign-in required again');
        throw Object.assign(new Error('تسجيل الدخول بتاع جوجل انتهى، سجّل دخول تاني. لو المشروع في وضع Testing، جوجل بتنهي الدخول كل 7 أيام.'), { code: 'NEEDS_SIGNIN' });
      }
      if (e.code === 'invalid_client') {
        throw Object.assign(new Error(ERROR_TEXT.invalid_client), { code: 'NEEDS_SECRET' });
      }
      throw e;
    }
  }

  async function apiJson(method, url, body, token) {
    const res = await fetchWithTimeout(url, {
      method: method,
      headers: Object.assign(
        { authorization: 'Bearer ' + token },
        body ? { 'content-type': 'application/json' } : {}
      ),
      body: body ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    let json = {};
    try { json = text ? JSON.parse(text) : {}; } catch (e) {}
    if (!res.ok) {
      const msg = (json && json.error && (json.error.message || json.error.status)) || ('HTTP ' + res.status);
      const apiCode = json && json.error && json.error.status;
      const err = httpError(res.status, msg, text);
      if (res.status === 401) err.code = 'NEEDS_SIGNIN';
      if (res.status === 403) {
        err.code = 'FORBIDDEN';
        err.message = 'جوجل رفضت الطلب: ' + msg + '. اتأكد إن Google Forms API مفعّل في المشروع.';
      }
      if (apiCode === 'PERMISSION_DENIED' && res.status !== 403) err.message = 'جوجل رفضت الطلب: ' + msg;
      throw err;
    }
    return json;
  }

  /* ---------------- تسجيل الدخول ---------------- */
  function cancelSignIn() {
    if (!pending) return false;
    const p = pending;
    pending = null;
    p.done(Object.assign(new Error('اتلغى تسجيل الدخول'), { code: 'CANCELED' }));
    return true;
  }

  function signIn() {
    const s = storage.read() || {};
    if (!s.clientId) {
      return Promise.reject(Object.assign(new Error('محتاج Client ID الأول من الإعدادات'), { code: 'NEEDS_CLIENT_ID' }));
    }
    if (pending) cancelSignIn();

    return new Promise(function (resolve, reject) {
      const verifier = b64url(crypto.randomBytes(48));
      const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
      const state = b64url(crypto.randomBytes(16));
      let redirectUri = '';
      let settled = false;

      function done(err, data) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { server.close(); } catch (e) {}
        pending = null;
        if (err) { log('google: sign-in failed: ' + err.message); reject(err); }
        else resolve(data);
      }

      function page(res, title, note) {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end('<!doctype html><html dir="rtl" lang="ar"><meta charset="utf-8"><title>' + title + '</title>' +
          '<body style="font-family:Segoe UI,Tahoma,sans-serif;background:#f4f6f9;margin:0;display:flex;' +
          'align-items:center;justify-content:center;height:100vh"><div style="background:#fff;border:1px solid #dfe6ee;' +
          'border-radius:14px;padding:28px 32px;text-align:center;max-width:440px">' +
          '<h2 style="margin:0 0 10px;color:#0f5132">' + title + '</h2>' +
          '<p style="margin:0;color:#5b6675;line-height:1.8">' + note + '</p></div></body></html>');
      }

      const server = http.createServer(function (req, res) {
        const u = new URL(req.url, 'http://127.0.0.1');
        if (u.pathname !== '/' && u.pathname !== '/oauth2callback') {
          res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
          res.end('not found');
          return;
        }
        const errParam = u.searchParams.get('error');
        if (errParam) {
          const msg = friendly(errParam, 'جوجل رجّعت: ' + errParam);
          page(res, 'ماحصلش الربط', msg);
          done(Object.assign(new Error(msg), { code: errParam }));
          return;
        }
        const code = u.searchParams.get('code');
        if (!code) {
          page(res, 'الصفحة دي جزء من الربط', 'كمّل من المتصفح وارجع للبرنامج.');
          return;
        }
        if (u.searchParams.get('state') !== state) {
          page(res, 'الطلب مش متطابق', 'اقفل الصفحة وابدأ الربط تاني من البرنامج.');
          done(Object.assign(new Error('state mismatch'), { code: 'AUTH_ERROR' }));
          return;
        }
        const cur = storage.read() || {};
        tokenRequest({
          grant_type: 'authorization_code',
          code: code,
          client_id: cur.clientId,
          code_verifier: verifier,
          redirect_uri: redirectUri
        }).then(function (tok) {
          if (!tok.refresh_token) {
            throw Object.assign(new Error('جوجل مارجّعتش تصريح دائم. افصل الربط ووصّله تاني.'), { code: 'NO_REFRESH_TOKEN' });
          }
          const s2 = storage.read() || {};
          s2.refreshToken = tok.refresh_token;
          const claims = decodeJwtPayload(tok.id_token);
          if (claims.email) s2.email = claims.email;
          storage.write(s2);
          page(res, 'تم ربط جوجل', 'ارجع لبرنامج راكزا. تقدر تقفل الصفحة دي.');
          log('google: signed in' + (s2.email ? ' as ' + s2.email : ''));
          done(null, status());
        }).catch(function (e) {
          log('google: code exchange failed: ' + ((e && e.code) || '-') + ' / ' + ((e && e.message) || '-'));
          page(res, 'ماحصلش الربط', friendly(e && e.code, 'حصل خطأ في تبادل التصريح. ارجع للبرنامج وجرب تاني.'));
          if (e && e.code === 'invalid_client') {
            done(Object.assign(new Error(ERROR_TEXT.invalid_client), { code: 'NEEDS_SECRET' }));
            return;
          }
          done(e);
        });
      });

      const timer = setTimeout(function () {
        done(Object.assign(new Error('خلص وقت تسجيل الدخول'), { code: 'AUTH_TIMEOUT' }));
      }, SIGNIN_TIMEOUT_MS);

      server.on('error', function (e) {
        done(Object.assign(new Error('مش قادر أفتح منفذ محلي: ' + e.message), { code: 'AUTH_SERVER' }));
      });

      pending = { done: done };

      server.listen(0, '127.0.0.1', function () {
        const port = server.address().port;
        redirectUri = 'http://127.0.0.1:' + port;
        const authUrl = endpoints.auth + '?' + new URLSearchParams({
          client_id: s.clientId,
          redirect_uri: redirectUri,
          response_type: 'code',
          scope: SCOPES,
          code_challenge: challenge,
          code_challenge_method: 'S256',
          access_type: 'offline',
          prompt: 'consent',
          include_granted_scopes: 'true',
          state: state
        }).toString();
        log('google: opening consent screen, loopback 127.0.0.1:' + port);
        Promise.resolve(openExternal(authUrl)).catch(function (e) {
          done(Object.assign(new Error('مش قادر أفتح المتصفح: ' + e.message), { code: 'AUTH_OPEN' }));
        });
      });
    });
  }

  /* ---------------- تحويل الفورم المعتمد لطلبات جوجل ---------------- */
  function questionRequest(q) {
    const question = { required: !!q.required };
    if (q.type === 'text') {
      question.textQuestion = { paragraph: !!q.paragraph };
    } else if (q.type === 'multi') {
      question.choiceQuestion = {
        type: 'CHECKBOX',
        options: (q.options || []).map(function (o) { return { value: String(o) }; })
      };
    } else if (q.type === 'scale') {
      question.scaleQuestion = {
        low: Number(q.low || 1),
        high: Number(q.high || 5),
        lowLabel: String(q.lowLabel || ''),
        highLabel: String(q.highLabel || '')
      };
    } else {
      question.choiceQuestion = {
        type: 'RADIO',
        options: (q.options || []).map(function (o) { return { value: String(o) }; })
      };
    }
    return {
      createItem: {
        item: {
          title: String(q.title || q.q || ''),
          description: String(q.description || ''),
          questionItem: { question: question }
        }
      }
    };
  }

  function buildRequests(spec) {
    const requests = [];
    if (spec && spec.description) {
      requests.push({ updateFormInfo: { info: { description: String(spec.description) }, updateMask: 'description' } });
    }
    ((spec && spec.sections) || []).forEach(function (sec) {
      requests.push({
        createItem: {
          item: {
            title: String(sec.title || ''),
            description: String(sec.description || ''),
            pageBreakItem: {}
          }
        }
      });
      (sec.questions || []).forEach(function (q) { requests.push(questionRequest(q)); });
    });
    return requests;
  }

  async function createForm(spec) {
    const token = await accessToken();
    const title = String((spec && spec.title) || 'فورم تشخيص');
    const created = await apiJson('POST', endpoints.api + '/v1/forms?unpublished=true', {
      info: { title: title, documentTitle: title }
    }, token);
    const formId = created.formId;
    if (!formId) throw new Error('جوجل مارجّعتش رقم الفورم');

    const requests = buildRequests(spec || {});
    for (let i = 0; i < requests.length; i += BATCH_CHUNK) {
      await apiJson('POST', endpoints.api + '/v1/forms/' + formId + ':batchUpdate',
        { requests: requests.slice(i, i + BATCH_CHUNK) }, token);
    }

    const out = {
      formId: formId,
      responderUrl: created.responderUri || ('https://docs.google.com/forms/d/' + formId + '/viewform'),
      editUrl: 'https://docs.google.com/forms/d/' + formId + '/edit',
      items: requests.length
    };
    log('google: form created ' + formId + ' (' + requests.length + ' requests)');
    return out;
  }

  return {
    status: status,
    setClientId: setClientId,
    setSecret: setSecret,
    signIn: signIn,
    cancelSignIn: cancelSignIn,
    signOut: signOut,
    createForm: createForm,
    buildRequests: buildRequests,
    accessToken: accessToken
  };
};
