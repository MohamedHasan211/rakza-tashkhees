/* مرصد — الجامع: بيجيب الفيديوهات والمصادر بنفسه، من غير أي دور لمحمد.
   كل حاجة HTTP عادي: بدون كوكيز، بدون متصفح، بدون تسجيل دخول.
   اللي محتاج دخول بيترفض بسببه، وبيتحط في قايمة «مطلوب من برّه» — مش بنحاول نلتف على الحجب. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const httpMod = require('./http');
const { arabicWhy } = require('./why');
const { groupWhy, whyLine } = require('./whygroup');
const atomic = require('./atomic');
const { Store } = require('./store');

/* أقل نص يستاهل يبقى مادة: ١٢٠ حرف. الرقم مش مستدير من عندي: discover.js:149
   بيقيس بيه «الصفحة فيها نص يتقرا ولا لأ»، والبوابة بتتخطى أي مقطع أقصر من
   ٢٠ حرف (worker.js:686) — فالنص لازم يعدّي الحدين. */
const PAGE_TEXT_MIN = 120;

/* أقل نص يخلي الصفحة «سكربت» مش «فاضية»: ٢٠ حرف. نفس حد البوابة اللي بتتخطى أي
   مقطع أقصر من ٢٠ حرف (worker.js:686): أقل من كده مفيش كلام أصلاً، يعني شِل
   بيدوّر على جافاسكربت. قبل كده كان الحد ١٢٠ — نفس حد القراية — فأي صفحة فيها
   سطرين كانت بتتسمّى «كلها سكربت» وهي مش كده. */
const SCRIPT_ONLY_MAX = 20;

function nowIso() { return new Date().toISOString(); }
function sha8(buf) { return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12); }

/* مهلة كل طلب: سقف زمني كامل (DNS + اتصال + هيدرز + جسم)، مش «سكون» بس. */
const FETCH_DEADLINE_MS = 20000;

const MEDIA_EXT = /\.(mp4|webm|mov|m4v|mkv|m4a|mp3)(\?|$)/i;
/* صور وأصول مش مصادر: الفيد بيحط صور كـ«link» في بعض الأحيان، وده كان بيملا القايمة بالصور */
const ASSET_EXT = /\.(jpg|jpeg|png|gif|webp|svg|ico|css|js|woff2?|ttf)(\?|$)/i;

function createSources(opts) {
  opts = opts || {};
  const root = opts.root;                       // فولدر بيانات مرصد
  const mediaDir = opts.mediaDir || path.join(root, 'media');
  /* ملف الجامع منفصل عن sources.json بتاع البوابة:
     ده سجل أدوات (كائن فيه sources/requests)، وده سجل أدلة (مصفوفة).
     خلطهم كان بيخلّي البوابة تقع على أول شغلانة حقيقية. */
  const file = opts.file || path.join(root, 'collector.json');
  const get = opts.get || httpMod.get;
  const log = opts.log || function () {};
  const now = opts.now || nowIso;
  /* خطوة حقيقية بتتقال وقت حصولها: العامل بيكتبها في progress.json، والشاشة
     بتقراها. مفيش مؤشر بيلف ولا نسبة مخترعة — اسم الخطوة والمصدر ووقت بدايتها. */
  const step = typeof opts.progress === 'function' ? opts.progress : function () {};

  /* آخر محاولة = الحقيقة اللي الشاشة بتعرضها. الحالة (state) بتقول صحة المصدر
     بشكل عام، وممكن تفضل 'ok' بعد محاولة فاشلة واحدة عشان مصدر شغال مايتقلبش
     «مرفوض» من زلّة شبكة — بس الكلام المعروض لازم يقول آخر محاولة حصل فيها إيه.
     السجلات القديمة (١.٢.٥٥ وقبلها) مافيهاش lastAttempt، وواحد منها ممكن يكون
     state='ok' و lastError متسجل: ده بالظبط التناقض اللي محمد شافه، فبنسشتق
     المحاولة الأخيرة من الحقول القديمة مرة واحدة. */
  function migrate(rec) {
    if (!rec || typeof rec !== 'object') return rec;
    if (rec.lastAttempt) return rec;
    if (!rec.lastFetchAt) return rec;
    const why = rec.lastError || rec.reason || '';
    if (rec.lastError) {
      /* فشل متسجل جنب حالة شغالة. السجل القديم مافيهوش وقت للفشل، فمش معروف
         هو قبل آخر نجاح ولا بعده: بنقول «مش معروفة» بدل ما نخترع آخر نتيجة.
         لو فيه وقت للفشل (failedAt/lastErrorAt) الترتيب معروف وبنستخدمه. */
      const at = rec.lastErrorAt || rec.failedAt || null;
      rec.lastAttempt = at ? { at: at, ok: false, why: why } : { at: null, ok: null, why: why, unknown: true };
    } else if (rec.state === 'refused') {
      rec.lastAttempt = { at: rec.lastFetchAt, ok: false, why: why };
    } else if (rec.state === 'ok') {
      rec.lastAttempt = { at: rec.lastFetchAt, ok: true, why: '' };
    }
    return rec;
  }

  function readAll() {
    try {
      const d = JSON.parse(fs.readFileSync(file, 'utf8'));
      const sources = (Array.isArray(d.sources) ? d.sources : []).map(migrate);
      /* cursor = من فين تبدأ الدورة الجاية. من غيره الدورة كانت بتبدأ من أول
         القايمة كل مرة، والمصادر اللي في آخرها مابتتقراش أبدًا. */
      const cursor = Number(d.cursor) || 0;
      return { sources: sources, requests: Array.isArray(d.requests) ? d.requests : [], cursor: cursor };
    } catch (e) { return { sources: [], requests: [], cursor: 0 }; }
  }
  function writeAll(doc) { atomic.writeJson(file, doc); return doc; }
  function list() { return readAll(); }

  function add(src) {
    const url = String(src.url || '').trim();
    if (!/^https?:\/\//i.test(url)) throw new Error('المصدر لازم يبدأ بـ http أو https');
    return atomic.updateJson(file, { sources: [], requests: [] }, function (doc) {
    if (!doc.sources) doc.sources = [];
    if (doc.sources.some(function (s) { return s.url === url; })) return doc.sources.filter(function (s) { return s.url === url; })[0];
    const rec = {
      url: url, kind: src.kind || classify(url), addedBy: src.addedBy || 'مرصد',
      state: 'new', reason: '', lastFetchAt: null, items: 0, collected: 0,
      title: src.title || '', addedAt: now()
    };
    doc.sources.push(rec);
    log({ event: 'source-added', url: url, kind: rec.kind });
    return rec;
    });
  }

  /* نقطة البداية: قايمة صغيرة جوّه البرنامج (marsad/seeds.js)، كل رابط فيها
     اتجاب فعلاً واتحسب عناصره. MARSAD_SEED_URLS بتغلبها (للتجربة والبرهان بس).
     مفيش تخمين: اللي بيفشل بيبان بسببه في «المصادر». */
  function seedIfEmpty(urls) {
    const doc = readAll();
    if (doc.sources.length) return 0;
    const env = String(process.env.MARSAD_SEED_URLS || '').trim();
    const base = env ? env : require('./seeds').seedUrls().join(',');
    const raw = (urls === undefined) ? base : String(urls || '');
    const list = raw.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    let added = 0;
    list.forEach(function (u) { try { add({ url: u, addedBy: 'مرصد (بداية)' }); added++; } catch (e) {} });
    return added;
  }

  function classify(url) {
    if (MEDIA_EXT.test(url)) return 'media';
    if (/\.(xml|rss|atom)(\?|$)/i.test(url) || /\/feeds?\//i.test(url)) return 'feed';
    return 'page';
  }

  /* «عاجل»: المصدر بيتحط في المكان اللي الدورة الجاية هتبدأ منه (الـcursor)،
     فبيتقرا أول واحد. الترتيب هو ترتيب المصفوفة — نفس قاعدة الطابور. */
  function prioritize(url) {
    const u = String(url || '');
    return atomic.updateJson(file, { sources: [], requests: [], cursor: 0 }, function (doc) {
      const list = doc.sources || [];
      const i = list.findIndex(function (s) { return s.url === u; });
      if (i < 0) return null;
      const rec = list.splice(i, 1)[0];
      rec.priorityAt = now();
      const at = Math.min(Number(doc.cursor) || 0, list.length);
      list.splice(at, 0, rec);
      doc.sources = list;
      return rec;
    });
  }
  /* شيل مصدر (عكسي): السجل بيفضل، بيتوسم dropped، والدورة بتتخطاه بسطر مكتوب. */
  function drop(url, on) {
    const u = String(url || '');
    return atomic.updateJson(file, { sources: [], requests: [], cursor: 0 }, function (doc) {
      const rec = (doc.sources || []).filter(function (s) { return s.url === u; })[0];
      if (!rec) return null;
      rec.dropped = on !== false;
      rec.droppedAt = rec.dropped ? now() : null;
      return rec;
    });
  }

  function noteRequest(url, why, kind) {
    const doc = readAll();
    const hit = doc.requests.filter(function (r) { return r.url === url; })[0];
    if (hit) { hit.why = why; hit.at = now(); hit.tries = (hit.tries || 1) + 1; }
    else doc.requests.push({ url: url, why: why, kind: kind || classify(url), at: now(), tries: 1 });
    writeAll(doc);
    log({ event: 'source-refused', url: url, why: why });
  }

  /* هل الصفحة محتاجة دخول؟ الحكم من علامات صريحة، مش تخمين */
  function loginWall(res) {
    if (res.status === 401 || res.status === 403) return 'الموقع رفض الوصول (' + res.status + ') — محتاج تسجيل دخول أو إذن';
    if (/(^|\/)(login|signin|sign-in|auth|accounts?)(\/|\?|$)/i.test(res.finalUrl)) return 'بيحوّلك لصفحة تسجيل دخول';
    const head = res.body.slice(0, 40000).toString('utf8');
    if (/<input[^>]+type=["']password["']/i.test(head)) return 'الصفحة فيها خانة باسورد — محتاجة تسجيل دخول';
    return '';
  }

  /* الكلام الظاهر على الصفحة بعد شيل الوسوم والسكربتات — الرقم اللي بيتقاس
     عليه «فيها كلام ولا لأ». */
  function visibleText(res) {
    const txt = res.body.toString('utf8');
    const noScript = txt.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
    return noScript.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  /* «كلها سكربت» = مفيش كلام ظاهر خالص، مش «نصها قليل». */
  function looksScriptOnly(res) {
    return visibleText(res).length < SCRIPT_ONLY_MAX;
  }

  /* الفيدات اللي الصفحة بتعلن عنها: <link rel="alternate" type="application/rss+xml" href="...">.
     ده اللي بيخلّي القايمة تكبر من الصفحات اللي الجامع بيقراها، مش من قايمة إحنا مختارينها. */
  function extractFeedUrls(html, baseUrl) {
    const txt = String(html);
    const out = [];
    const re = /<link[^>]*>/gi;
    let m;
    while ((m = re.exec(txt))) {
      const tag = m[0];
      if (!/rel=["']?alternate/i.test(tag)) continue;
      if (!/type=["']?application\/(rss|atom)\+xml/i.test(tag)) continue;
      const h = tag.match(/href=["']([^"']+)["']/i);
      if (!h || !h[1]) continue;
      try {
        const abs = new URL(h[1], baseUrl).toString();
        if (out.indexOf(abs) < 0) out.push(abs);
      } catch (e) {}
    }
    return out;
  }

  function extractMediaUrl(html, baseUrl) {
    const txt = String(html);
    const pats = [
      /<meta[^>]+property=["']og:video(?::url)?["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:video/i,
      /<video[^>]*\ssrc=["']([^"']+)["']/i,
      /<source[^>]*\ssrc=["']([^"']+)["']/i,
      /"contentUrl"\s*:\s*"([^"]+)"/i
    ];
    for (let i = 0; i < pats.length; i++) {
      const m = txt.match(pats[i]);
      if (m && m[1]) { try { return new URL(m[1], baseUrl).toString(); } catch (e) {} }
    }
    return null;
  }

  function extractFeedItems(xml) {
    const out = [];
    const re = /<(item|entry)\b[\s\S]*?<\/\1>/gi;
    let m;
    while ((m = re.exec(xml))) {
      const block = m[0];
      const link = (block.match(/<link[^>]*href=["']([^"']+)["']/i) || [])[1]
        || (block.match(/<link>([^<]+)<\/link>/i) || [])[1] || '';
      const enc = (block.match(/<enclosure[^>]+url=["']([^"']+)["']/i) || [])[1] || '';
      const title = ((block.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '').trim();
      if (link || enc) out.push({ link: link, media: enc, title: title });
    }
    return out;
  }

  function extractPageText(html) {
    const noScript = String(html).replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
    return noScript.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 4000);
  }

  /* صفحة اتقرا نصها = مادة. بتتكتب ملف نصي في مجلد كتب مرصد، وبتدخل الطابور
     ككتاب نص — نفس المسار اللي بيعمل بنود المراجعة. قبل كده كان بيتحفظ ٥٠٠ حرف
     للمعاينة بس، فالصفحة تتقرا وتضيع من غير أي أثر. */
  function storePageText(src, text) {
    const clean = String(text || '').trim();
    if (clean.length < PAGE_TEXT_MIN) return null;
    const dir = path.join(root, 'media', 'books', 'local');
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { return null; }
    const name = crypto.createHash('sha256').update(String(src.url)).digest('hex').slice(0, 12) + '.txt';
    const file = path.join(dir, name);
    try {
      if (!fs.existsSync(file)) fs.writeFileSync(file, clean + '\n', 'utf8');
      const store = new Store(root);
      const dup = (store.queue().jobs || []).filter(function (j) { return j.sourceUrl === src.url; })[0];
      if (dup) return { job: dup, file: file, dup: true };
      /* collected.file معناه «الملف موجود على القرص» — worker بيقراه من غير
         ما يحاول ينزّله تاني (processBook بيسأل عليه الأول). sourceUrl بيفضل
         على الشغلانة عشان تعرف الصفحة اللي جابت النص. */
      const bytes = (function () { try { return fs.statSync(file).size; } catch (e) { return clean.length; } })();
      const job = store.addJob({
        kind: 'book', source: file, format: 'txt', sourceUrl: src.url, title: src.title || '',
        collected: { file: file, format: 'txt', bytes: bytes, url: src.url }
      });
      log({ event: 'page-stored', url: src.url, job: job.id, chars: clean.length, file: name });
      return { job: job, file: file };
    } catch (e) {
      log({ event: 'page-store-failed', url: src.url, error: String((e && e.message) || e).slice(0, 160) });
      return null;
    }
  }

  async function robotsFor(url) {
    try {
      const u = new URL(url);
      const res = await get(u.origin + '/robots.txt', { maxBytes: 256 * 1024, timeoutMs: 8000 });
      if (res.status !== 200) return { disallow: [] };
      return httpMod.parseRobots(res.body.toString('utf8'));
    } catch (e) { return { disallow: [] }; }
  }

  /* ---------- سياسة المحاولة: مين بيتوقف ومين بيتعاد ----------
     مصدر بيرفضنا (401/403/404/410، تسجيل دخول، robots) = قراره، فبيتوقف بعد
     كام محاولة. عطل مؤقت (5xx، 408، 429، مهلة، DNS، قطع اتصال) = مش قراره،
     فبيتعاد بفارق زمني متزايد بدل ما يتوقف للأبد. قبل كده الاتنين كانوا
     «مرفوض» وبيتوقفوا بعد ٤ محاولات — وwamda اتوقف بـ504، وده غلط: السيرفر
     كان واقع في اللحظة دي مش رافضنا. */
  function parkPolicy(why) {
    const w = String(why || '');
    if (/robots\.txt/.test(w)) return 'park';
    if (/\b(401|403|404|410)\b/.test(w)) return 'park';
    if (/تسجيل دخول|باسورد|رفض الوصول/.test(w)) return 'park';
    return 'retry';
  }
  /* الفارق: ٥ دقايق، ١٠، ٢٠، ٤٠… لحد ٦ ساعات. الرقم بيتكتب في السطر، فمحمد
     يشوف المحاولة الجاية إمتى مش بس إنها اتأجلت. */
  function backoffMs(fails) {
    const n = Math.max(1, Number(fails) || 1);
    return Math.min(6 * 60 * 60 * 1000, Math.pow(2, Math.min(n, 10)) * 5 * 60 * 1000);
  }

  /* دورة جمع واحدة. بترجّع أرقام حقيقية: كم مصدر اتقرا، كم عنصر اتجمع، كم اترفض وليه. */
  async function cycle(opts2) {
    opts2 = opts2 || {};
    /* ٢٤ مش ١٢: بقايمة ٤٠ مصدر، ١٢ في الدورة معناه لفّة كاملة كل ٣٥ دقيقة —
       والمصادر اللي بتتضاف من الفيدات كانت بتفضل «لسه ما اتحاولتش» نص ساعة. */
    const maxSources = opts2.maxSources || 24;
    const maxItems = opts2.maxItems || 6;
    /* ٤ مش ٨: القايمة كانت بتكبر أسرع من اللفّة عليها، فاللي في آخرها بيتجوّع */
    const maxAdds = opts2.maxAdds || 4;
    let addedThisCycle = 0;
    const doc = readAll();
    const summary = { at: now(), sources: 0, items: 0, collected: [], refused: [], jobs: [] };
    /* التحديثات بتتجمّع وتتكتب مرة واحدة في الآخر على قراءة حديثة —
       لأن `add()` بيكتب الملف بنفسه، ولو كتبنا نسخة قديمة فوقه هنمسح المصادر الجديدة. */
    const updates = {};
    const refusals = [];
    /* المصادر اللي الدورة دي شافتها ومااتحاولتش (مرفوضة كتير) — بتتسجل بسببها
       عشان الصف مايفضلش بنفس الكلام من غير تفسير. */
    const skips = [];
    const attempted = {};
    /* كل محاولة سحب بتتسجل بنتيجتها (نجحت/فشلت وليه). من غير كده، عامل بدأ ومات
       قبل أي نتيجة كان بيبان كإنه ماعملش حاجة، والسجل مافيهوش سطر يقول إنه حاول. */
    const attempts = [];
    fs.mkdirSync(mediaDir, { recursive: true });

    /* الدورة بتبدأ من الـcursor وتلف على القايمة كلها، مش من أولها كل مرة:
       قبل كده أول ١٢ مصدر كانوا بياخدوا الميزانية كلها، والمصادر الجديدة
       (اللي بتتضاف من الفيدات) كانت بتفضل «لسه ما اتحاولتش» للأبد.
       `looked` سقف المصادر اللي الدورة بتشوفها (اتحاولت أو اتخطّت)، عشان
       الدورة تفضل محدودة الوقت حتى لو كل المصادر مرفوضة. */
    const total = doc.sources.length;
    let start = Number(doc.cursor) || 0;
    if (start >= total) start = 0;
    let looked = 0;
    let lastIdx = start;
    summary.looked = 0;
    summary.skipped = [];
    for (let k = 0; k < total && looked < maxSources; k++) {
      const i = (start + k) % total;
      const src = doc.sources[i];
      lastIdx = i;
      looked++;
      summary.looked = looked;
      /* كل مصدر بتشوفه الدورة بيتكتب له وقت «اتشاف» — حتى لو ماتحاولش. */
      const seenAt = now();
      updates[src.url] = Object.assign({}, updates[src.url], { lastLookedAt: seenAt });
      /* وقفة متعمَّدة (المصدر رافضنا) أو تأجيل بعد عطل مؤقت — الاتنين بيتكتبوا
         بوقتهم وسببهم، والفرق بينهم واضح في السطر. */
      if (src.dropped === true) {
        const skipWhy = 'مشغول من الشاشة بإيدك — مش بيتقرا';
        updates[src.url] = Object.assign({}, updates[src.url], { lastSkip: { at: seenAt, why: skipWhy, kind: 'dropped' } });
        summary.skipped.push({ url: src.url, why: skipWhy });
        skips.push({ url: src.url, why: skipWhy });
        continue;
      }
      const parked = (src.state === 'refused' || src.state === 'empty') && src.park === true && (src.tries || 0) > 3;
      const retryAt = src.nextTryAt ? new Date(src.nextTryAt).getTime() : 0;
      if (parked || (retryAt && retryAt > Date.now())) {
        let skipWhy;
        if (parked && src.state === 'empty') skipWhy = 'اتقرت ' + (src.tries || 0) + ' مرة ومفيش فيها حاجة تتقرا — مش بيتحاول تاني لحد ما يترجّع بإيدك';
        else if (parked) skipWhy = 'مرفوض ' + (src.tries || 0) + ' مرة — مش بيتحاول تاني لحد ما يترجّع بإيدك';
        else skipWhy = 'مؤجل بعد فشل متكرر — المحاولة الجاية بعد ' + Math.max(1, Math.round((retryAt - Date.now()) / 60000)) + ' دقيقة';
        updates[src.url] = Object.assign({}, updates[src.url], { lastSkip: { at: seenAt, why: skipWhy, kind: parked ? 'refused' : 'backoff' } });
        summary.skipped.push({ url: src.url, why: skipWhy });
        skips.push({ url: src.url, why: skipWhy });
        continue;
      }
      attempted[src.url] = true;
      step({ phase: 'robots', url: src.url, at: now(), startedAt: seenAt });
      const robots = await robotsFor(src.url);
      let pathname = '/';
      try { pathname = new URL(src.url).pathname; } catch (e) {}
      if (!httpMod.robotsAllows(robots, pathname)) {
        const why = 'robots.txt بيمنع المسار ده';
        const attempt = { at: now(), ok: false, why: why, code: 'ROBOTS', op: 'robots', status: null };
        attempts.push({ url: src.url, ok: false, why: why, code: 'ROBOTS', status: null });
        updates[src.url] = Object.assign({}, updates[src.url], { state: 'refused', reason: why, lastFetchAt: now(), tries: (src.tries || 0) + 1, lastAttempt: attempt, fails: (src.fails || 0) + 1, park: true, nextTryAt: null });
        summary.refused.push({ url: src.url, why: why });
        refusals.push({ url: src.url, why: why, kind: src.kind });
        continue;
      }
      let res;
      /* السطر ده قبل الطلب نفسه: عامل واقف على طلب بيبان في السجل، مش بيختفي.
         قبل كده كان السطر بيتكتب بعد ما الدورة تخلص، فالوقفة مكانتوش باينة. */
      step({ phase: 'fetch', url: src.url, at: now(), startedAt: now() });
      log({ event: 'fetch-start', url: src.url, deadlineMs: FETCH_DEADLINE_MS });
      try { res = await get(src.url, { timeoutMs: FETCH_DEADLINE_MS }); }
      catch (e) {
        /* مصدر كان شغال وفشلت محاولة واحدة (الشبكة قطعت مثلًا) مابيتقلبش «مرفوض»:
           بنسجّل آخر خطأ جنبه، والحالة تفضل زي ما هي. الرفض لللي ماعمرهوش نجح. */
        const why = 'فشل الطلب: ' + arabicWhy(e);
        /* التفاصيل اللي بتخلّي السجل يجاوب بعد كده: نوع الخطأ، العملية، والكود.
           من غيرها كان مكتوب «حصل خطأ تقني — التفاصيل في السجل» ٧٢ مرة. */
        const code = String((e && (e.code || e.cause_code)) || '');
        const attempt = { at: now(), ok: false, why: why, code: code, op: 'fetch', status: null };
        attempts.push({ url: src.url, ok: false, why: why, code: code, status: null });
        const fails = (src.fails || 0) + 1;
        const park = parkPolicy(why) === 'park';
        const patch = { lastFetchAt: now(), tries: (src.tries || 0) + 1, lastAttempt: attempt, fails: fails, park: park,
          nextTryAt: park ? null : new Date(Date.now() + backoffMs(fails)).toISOString() };
        if (src.state === 'ok') {
          updates[src.url] = Object.assign({}, patch, { lastError: why });
        } else {
          updates[src.url] = Object.assign({}, patch, { state: 'refused', reason: why });
          summary.refused.push({ url: src.url, why: why });
          refusals.push({ url: src.url, why: why, kind: src.kind });
        }
        continue;
      }
      summary.sources++;
      step({ phase: 'parse', url: src.url, at: now(), startedAt: now() });
      updates[src.url] = Object.assign({}, updates[src.url], { lastFetchAt: now(), tries: (src.tries || 0) + 1 });
      const wall = loginWall(res);
      if (wall) {
        /* ده محاولة كمان: قبل كده كان بيتكتب «مرفوض» من غير lastAttempt،
           فالصف كان بيفضل يقول نتيجة المحاولة اللي قبلها. */
        const attempt = { at: now(), ok: false, why: wall, code: 'LOGINWALL', op: 'fetch', status: res.status };
        attempts.push({ url: src.url, ok: false, why: wall, code: 'LOGINWALL', status: res.status });
        updates[src.url] = Object.assign({}, updates[src.url], { state: 'refused', reason: wall, lastAttempt: attempt, fails: (src.fails || 0) + 1, park: true, nextTryAt: null });
        summary.refused.push({ url: src.url, why: wall });
        refusals.push({ url: src.url, why: wall, kind: src.kind });
        continue;
      }
      if (res.status < 200 || res.status >= 300) {
        const why = 'الموقع رجّع ' + res.status;
        /* 504 سيرفر واقع، 403 رفض. الاتنين كانوا «مرفوض» وبيتوقفوا بعد ٤ محاولات. */
        const park = parkPolicy(why) === 'park';
        const fails = (src.fails || 0) + 1;
        const attempt = { at: now(), ok: false, why: why, code: 'HTTP', op: 'fetch', status: res.status };
        attempts.push({ url: src.url, ok: false, why: why, code: 'HTTP', status: res.status });
        updates[src.url] = Object.assign({}, updates[src.url], { state: 'refused', reason: why, lastAttempt: attempt, fails: fails, park: park,
          nextTryAt: park ? null : new Date(Date.now() + backoffMs(fails)).toISOString() });
        summary.refused.push({ url: src.url, why: why });
        refusals.push({ url: src.url, why: why, kind: src.kind });
        continue;
      }

      /* ميديا مباشرة */
      if (/^(video|audio)\//i.test(res.contentType) || (src.kind === 'media' && MEDIA_EXT.test(src.url))) {
        const name = sha8(res.body) + '-' + (path.basename(new URL(src.url).pathname) || 'media');
        const dest = path.join(mediaDir, name);
        /* نفس الملف مابيتكتبش ولا بيتحط في الطابور مرتين: البصمة اسمها، ولو موجود بنعديه */
        const already = fs.existsSync(dest);
        if (!already) fs.writeFileSync(dest, res.body);
        attempts.push({ url: src.url, ok: true, why: '' });
        updates[src.url] = Object.assign({}, updates[src.url], { state: 'ok', reason: '', lastError: '', fails: 0, park: false, nextTryAt: null, lastAttempt: { at: now(), ok: true, why: '' }, file: dest, collected: (src.collected || 0) + (already ? 0 : 1) });
        if (already) { summary.items++; continue; }
        summary.collected.push({ url: src.url, file: dest, bytes: res.body.length, sha256: crypto.createHash('sha256').update(res.body).digest('hex') });
        summary.items++;
        continue;
      }

      const body = res.body.toString('utf8');
      const isFeed = /(rss|atom|xml)/i.test(res.contentType) || src.kind === 'feed';
      if (isFeed) {
        const items = extractFeedItems(body).slice(0, maxItems);
        attempts.push({ url: src.url, ok: true, why: '' });
        updates[src.url] = Object.assign({}, updates[src.url], { state: 'ok', reason: '', lastError: '', fails: 0, park: false, nextTryAt: null, lastAttempt: { at: now(), ok: true, why: '' }, items: items.length });
        summary.items += items.length;
        for (let k = 0; k < items.length; k++) {
          const it = items[k];
          const target = it.media || it.link;
          if (!target) continue;
          /* عنصر الفيد: بيدخل مصدر جديد لو رابط ميديا، أو بيفضل مصدر صفحة */
          const abs = new URL(target, src.url).toString();
          if (ASSET_EXT.test(abs)) continue;                     // صورة أو ملف مش مصدر
          if (addedThisCycle >= maxAdds) break;
          add({ url: abs, kind: MEDIA_EXT.test(abs) ? 'media' : 'page', addedBy: 'مرصد (من فيد)', title: it.title });
          addedThisCycle++;
        }
        continue;
      }

      /* صفحة: لو كلها سكربت أو مفيهاش حاجة نستعملها = مرفوضة */
      const media = extractMediaUrl(body, res.finalUrl);
      const pageFeeds = extractFeedUrls(body, res.finalUrl);
      const text = extractPageText(body);
      const visibleLen = visibleText(res).length;
      /* صفحة بتعلن عن فيد بتاعها مش «صفحة سكربت» — ليها حاجة نستعملها */
      if (!media && !pageFeeds.length && visibleLen < SCRIPT_ONLY_MAX) {
        const why = 'الصفحة كلها سكربت — مفيش نص ولا رابط ميديا يتقرا بدون متصفح';
        const attempt = { at: now(), ok: false, why: why, code: 'SCRIPTONLY', op: 'parse', status: res.status };
        attempts.push({ url: src.url, ok: false, why: why, code: 'SCRIPTONLY', status: res.status });
        updates[src.url] = Object.assign({}, updates[src.url], { state: 'refused', reason: why, lastAttempt: attempt, fails: (src.fails || 0) + 1, park: true, nextTryAt: null });
        summary.refused.push({ url: src.url, why: why });
        refusals.push({ url: src.url, why: why, kind: src.kind });
        continue;
      }
      /* اتقرت، بس مفيهاش حاجة تتقرا: ٢٠٠ وكلمتين ومالهاش ميديا ولا فيد.
         مش نجاح — العلامة الخضرا على لا شيء هي اللي خلّت محمد يقول «تمبلت».
         ومش فشل — الموقع رد ومفيش خطأ. ليها حالتها وجملتها، وسطر المحاولة في
         السجل بيقول نفس الجملة عشان اللي يقرا اللوج يشوف اللي الشاشة بتقوله. */
      if (!media && !pageFeeds.length && visibleLen < PAGE_TEXT_MIN) {
        const why = 'اتقرت ومفيش فيها حاجة تتقرا';
        const attempt = { at: now(), ok: true, empty: true, why: why, code: 'EMPTY', op: 'parse', status: res.status };
        attempts.push({ url: src.url, ok: true, empty: true, why: why, code: 'EMPTY', status: res.status });
        updates[src.url] = Object.assign({}, updates[src.url], { state: 'empty', reason: why, lastError: '', fails: (src.fails || 0) + 1, park: true, nextTryAt: null, lastAttempt: attempt, text: text.slice(0, 500) });
        summary.empty = (summary.empty || 0) + 1;
        refusals.push({ url: src.url, why: why, kind: src.kind });
        continue;
      }
      attempts.push({ url: src.url, ok: true, why: '' });
      updates[src.url] = Object.assign({}, updates[src.url], { state: 'ok', reason: '', lastError: '', fails: 0, park: false, nextTryAt: null, lastAttempt: { at: now(), ok: true, why: '' }, text: text.slice(0, 500) });
      /* النص نفسه بقى مادة في الطابور، مش معاينة بس */
      storePageText(src, text);
      if (media && !ASSET_EXT.test(media) && addedThisCycle < maxAdds) {
        add({ url: media, kind: 'media', addedBy: 'مرصد (من صفحة)', title: src.title || '' });
        summary.items++; addedThisCycle++;
      }
      pageFeeds.slice(0, 3).forEach(function (f) {
        if (ASSET_EXT.test(f) || addedThisCycle >= maxAdds) return;
        try { add({ url: f, kind: 'feed', addedBy: 'مرصد (من صفحة)' }); summary.items++; addedThisCycle++; } catch (e) {}
      });
    }
    step({ phase: 'idle', url: '', at: now(), done: true });
    const fresh = readAll();
    /* محاولة حقيقية بتمسح أثر التخطّي القديم: الصف بيقول آخر حاجة حصلت فعلاً. */
    Object.keys(attempted).forEach(function (u) { if (updates[u]) updates[u].lastSkip = null; });
    fresh.sources.forEach(function (rec) {
      if (updates[rec.url]) Object.assign(rec, updates[rec.url]);
    });
    fresh.cursor = total ? ((lastIdx + 1) % total) : 0;
    refusals.forEach(function (r) {
      const hit = fresh.requests.filter(function (x) { return x.url === r.url; })[0];
      if (hit) { hit.why = r.why; hit.at = now(); hit.tries = (hit.tries || 1) + 1; }
      else fresh.requests.push({ url: r.url, why: r.why, kind: r.kind, at: now(), tries: 1 });
    });
    writeAll(fresh);
    attempts.forEach(function (a) { log({ event: 'fetch-attempt', url: a.url, ok: a.ok, why: a.why || '', code: a.code || '', empty: a.empty === true }); });
    skips.forEach(function (s2) { log({ event: 'source-skipped', url: s2.url, why: s2.why }); });
    /* ---------- تجميع أسباب الفشل ----------
       المحاولات هي المصدر: كل محاولة فاشلة معاها كودها وحالتها، فالتجميع بيتحسب
       من اللي حصل فعلاً. «فشل ٣» لوحده كان رقم من غير سبب. */
    const failedList = attempts.filter(function (a) { return !a.ok; }).map(function (a) {
      return { url: a.url, why: a.why, code: a.code, status: a.status };
    });
    summary.failed = failedList.length;
    summary.fails = failedList;
    summary.groupWhy = groupWhy(failedList);
    summary.whyText = whyLine(summary.groupWhy);
    log({ event: 'collect-cycle', sources: summary.sources, looked: summary.looked || 0, skipped: (summary.skipped || []).length, items: summary.items, collected: summary.collected.length, refused: summary.refused.length, empty: summary.empty || 0, failed: summary.failed, why: summary.groupWhy, whyText: summary.whyText });
    return summary;
  }

  return { list: list, add: add, cycle: cycle, classify: classify, noteRequest: noteRequest, seedIfEmpty: seedIfEmpty, prioritize: prioritize, drop: drop, _internals: { extractFeedItems: extractFeedItems, extractFeedUrls: extractFeedUrls, extractMediaUrl: extractMediaUrl, extractPageText: extractPageText, visibleText: visibleText, loginWall: loginWall, looksScriptOnly: looksScriptOnly } };
}

module.exports = { createSources: createSources, MEDIA_EXT: MEDIA_EXT };
