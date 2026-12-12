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

const SCOPES = 'openid email https://www.googleapis.com/auth/forms.body https://www.googleapis.com/auth/forms.responses.readonly';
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
      if (res.status === 400) {
        err.code = apiCode || 'BAD_REQUEST';
        err.message = 'جوجل رفضت الطلب: ' + msg;
        log('google: 400 from ' + method + ' ' + url + ' — ' + String(text).slice(0, 300));
      }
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

      /* #١٤: الصفحة دي بتفتح في المتصفح من رابط محلي، والـnote بتيجي من ?error= في الرابط.
         أي حد يقدر يبعت رابط فيه HTML؛ التهريب مش رفاهية هنا. */
      function escHtml(v) {
        return String(v === undefined || v === null ? '' : v).replace(/[&<>"']/g, function (c) {
          return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
      }
      function page(res, title, note) {
        title = escHtml(title); note = escHtml(note);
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
  function questionRequest(q, index) {
    const question = { required: !!q.required };
    const choices = (q.options || []).map(function (o) { return { value: String(o) }; })
      .filter(function (o) { return o.value.trim() !== ''; });
    if (q.type === 'text') {
      question.textQuestion = { paragraph: !!q.paragraph };
    } else if (q.type === 'scale') {
      let low = parseInt(q.low, 10);
      let high = parseInt(q.high, 10);
      if (!isFinite(low)) low = 1;
      if (!isFinite(high) || high <= low) high = low + 4;
      question.scaleQuestion = {
        low: low,
        high: high,
        lowLabel: String(q.lowLabel || ''),
        highLabel: String(q.highLabel || '')
      };
    } else if (choices.length) {
      question.choiceQuestion = {
        type: q.type === 'multi' ? 'CHECKBOX' : 'RADIO',
        options: choices
      };
    } else {
      // جوجل بيرفض سؤال اختيارات من غير اختيارات، فبنبعته سؤال كتابة قصير
      log('google: question with no options sent as a short text question: ' + String(q.title || q.q || ''));
      question.textQuestion = { paragraph: false };
    }
    return {
      createItem: {
        item: {
          title: String(q.title || q.q || ''),
          description: String(q.description || ''),
          questionItem: { question: question }
        },
        location: { index: index }
      }
    };
  }

  function buildRequests(spec) {
    const requests = [];
    let index = 0; // رقم العنصر جوه الفورم، جوجل بيطلبه في كل createItem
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
          },
          location: { index: index++ }
        }
      });
      (sec.questions || []).forEach(function (q) { requests.push(questionRequest(q, index++)); });
    });
    return requests;
  }

  async function batch(token, formId, requests) {
    for (let i = 0; i < requests.length; i += BATCH_CHUNK) {
      await apiJson('POST', endpoints.api + '/v1/forms/' + formId + ':batchUpdate',
        { requests: requests.slice(i, i + BATCH_CHUNK) }, token);
    }
  }

  async function createForm(spec, options) {
    const opts = options || {};
    const token = await accessToken();
    const title = String((spec && spec.title) || 'فورم تشخيص');
    let formId = opts.reuseFormId ? String(opts.reuseFormId) : '';
    let created = null;

    if (formId) {
      // فورم مسودة فضل من محاولة فاشلة: بنفضيه ونبني عليه بدل ما نعمل فورم جديد كل مرة
      try {
        const current = await apiJson('GET', endpoints.api + '/v1/forms/' + formId, null, token);
        const count = ((current && current.items) || []).length;
        if (count) {
          const del = [];
          for (let i = count - 1; i >= 0; i--) del.push({ deleteItem: { location: { index: i } } });
          await batch(token, formId, del);
        }
        await apiJson('POST', endpoints.api + '/v1/forms/' + formId + ':batchUpdate', {
          requests: [{ updateFormInfo: { info: { title: title, description: String((spec && spec.description) || '') }, updateMask: 'title,description' } }]
        }, token);
        log('google: reusing draft form ' + formId + ' (cleared ' + count + ' items)');
      } catch (e) {
        log('google: cannot reuse draft form, creating a new one: ' + ((e && e.message) || e));
        formId = '';
      }
    }

    if (!formId) {
      created = await apiJson('POST', endpoints.api + '/v1/forms?unpublished=true', {
        info: { title: title, documentTitle: title }
      }, token);
      formId = created && created.formId;
      if (!formId) throw new Error('جوجل مارجّعتش رقم الفورم');
    }

    const requests = buildRequests(spec || {});
    try {
      await batch(token, formId, requests);
    } catch (e) {
      if (e && !e.formId) e.formId = formId;
      throw e;
    }

    const out = {
      formId: formId,
      responderUrl: (created && created.responderUri) || ('https://docs.google.com/forms/d/' + formId + '/viewform'),
      editUrl: 'https://docs.google.com/forms/d/' + formId + '/edit',
      items: requests.length
    };
    log('google: form ' + (opts.reuseFormId ? 'completed in draft ' : 'created ') + formId + ' (' + requests.length + ' requests)');
    return out;
  }

  /* ---------------- قراءة إجابات الفورم ----------------
     بنقرا أسئلة الفورم نفسه (عشان نعرف كل itemId بيقابل أنهي سؤال عندنا بالعنوان)،
     وبعدين الردود. بيرجّع الردود جاهزة: كل رد فيه إجابات بالعنوان وبرقم السؤال. */
  async function readForm(formId) {
    const token = await accessToken();
    const form = await apiJson('GET', endpoints.api + '/v1/forms/' + String(formId), null, token);
    const items = [];
    let itemsTotal = 0, noTitle = 0, noQuestion = 0;
    ((form && form.items) || []).forEach(function (it) {
      itemsTotal++;
      const q = it && it.questionItem && it.questionItem.question;
      if (!q) { noQuestion++; return; }
      /* العنوان بيتقرا من العنصر نفسه (it.title)، مش من السؤال.
         الحقل القديم questionRow مش موجود في Google Forms API، وكان بيرجّع عنوان فاضي لكل سؤال. */
      const rowTitle = (q.rowQuestion && q.rowQuestion.title) ? String(q.rowQuestion.title) : '';
      const title = String(it.title || rowTitle || q.title || '').trim();
      if (!title) noTitle++;
      items.push({
        itemId: it.itemId,
        questionId: q.questionId || '',
        title: title,
        type: (q.choiceQuestion ? 'choice' : q.textQuestion ? 'text' : q.scaleQuestion ? 'scale' : 'other'),
        options: (q.choiceQuestion && q.choiceQuestion.options || []).map(function (o) { return o.value; })
      });
    });
    const diag = {
      formTitle: (form && form.info && form.info.title) || '',
      itemsTotal: itemsTotal,
      itemsQuestions: items.length,
      itemsNonQuestion: noQuestion,
      itemsWithTitle: items.length - noTitle,
      itemsWithoutTitle: noTitle
    };
    log('google: form read — items ' + diag.itemsTotal + ', questions ' + diag.itemsQuestions + ', with title ' + diag.itemsWithTitle + ', without title ' + diag.itemsWithoutTitle);
    return { formId: String(formId), title: diag.formTitle, items: items, diag: diag };
  }

  async function listResponses(formId, opts) {
    const token = await accessToken();
    const meta = opts && opts.meta ? opts.meta : await readForm(formId);
    const byQuestionId = {};
    meta.items.forEach(function (it) { if (it.questionId) byQuestionId[it.questionId] = it; });
    const out = [];
    let pageToken = '';
    /* #١٥: بنكمّل لحد آخر صفحة. لو وقفنا عند حد أقصى، بنقول ده صريح بدل ما الردود تختفي. */
    const MAX_PAGES = 400;
    let pages = 0, truncated = false;
    for (let page = 0; page < MAX_PAGES; page++) {
      pages++;
      const url = endpoints.api + '/v1/forms/' + String(formId) + '/responses?pageSize=50' +
        (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
      const res = await apiJson('GET', url, null, token);
      ((res && res.responses) || []).forEach(function (r) {
        const answers = [];
        Object.keys(r.answers || {}).forEach(function (qid) {
          const a = r.answers[qid] || {};
          const it = byQuestionId[qid] || {};
          const val = a.textAnswers && a.textAnswers.answers
            ? a.textAnswers.answers.map(function (x) { return x.value; }).join(' · ')
            : '';
          answers.push({ questionId: qid, itemId: it.itemId || '', title: it.title || '', value: val });
        });
        out.push({
          responseId: r.responseId,
          submittedAt: r.lastSubmittedTime || r.createTime || '',
          answers: answers
        });
      });
      pageToken = (res && res.nextPageToken) || '';
      if (!pageToken) break;
      if (page === MAX_PAGES - 1) truncated = true;
    }
    out.sort(function (a, b) { return String(b.submittedAt).localeCompare(String(a.submittedAt)); });
    return { formId: String(formId), title: meta.title, items: meta.items, diag: meta.diag || null, responses: out,
      pages: pages, truncated: truncated,
      truncatedNote: truncated ? ('في ردود أكتر من ' + out.length + ' ومقدرناش نقراها كلها — الفورم كبير أكتر من الحد.') : '' };
  }

  return {
    status: status,
    setClientId: setClientId,
    setSecret: setSecret,
    signIn: signIn,
    cancelSignIn: cancelSignIn,
    signOut: signOut,
    createForm: createForm,
    readForm: readForm,
    listResponses: listResponses,
    buildRequests: buildRequests,
    accessToken: accessToken
  };
};
