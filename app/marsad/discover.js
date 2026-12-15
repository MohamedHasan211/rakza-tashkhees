/* مرصد — البحث الذاتي: لما المادة اللي عنده على موضوع تبقى قليلة، بينزل يدوّر بنفسه.
   القاعدة اللي بتحمي الشغل: بيقرا وبيسجّل بس. مابيعملش أي حاجة على حسابات محمد،
   ومايصرفش فلوس في سكات: مسار البحث المدفوع (Brave API) مقفول افتراضياً ومحتاج مفتاح + إعداد صريح.
   وكل مصدر اختاره بيتسجل بمصدره وسببه في discovery.json — مش في الذاكرة. */
'use strict';
const fs = require('fs');
const path = require('path');
const httpMod = require('./http');
const { arabicWhy } = require('./why');
const atomic = require('./atomic');

function nowIso() { return new Date().toISOString(); }

function norm(s) {
  return String(s || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase();
}
function tokens(text) {
  const out = [];
  norm(text).split(/[^0-9a-z\u0621-\u064A]+/).forEach(function (t) { if (t.length >= 3) out.push(t); });
  return out;
}

function createDiscover(opts) {
  opts = opts || {};
  const root = opts.root;
  const get = opts.get || httpMod.get;
  const log = opts.log || function () {};
  const file = opts.file || path.join(root, 'discovery.json');
  const maxQueries = opts.maxQueries || Number(process.env.MARSAD_SEARCH_QUERIES || 2);
  const maxSources = opts.maxSources || Number(process.env.MARSAD_SEARCH_SOURCES || 4);
  const minItems = opts.minItems || Number(process.env.MARSAD_NEED_MIN || 2);
  /* المدفوع مقفول افتراضياً. الإعداد لازم يقول «افتح» صريح، والمفتاح لازم يكون موجود. */
  const paidEnabled = opts.paidEnabled === true;
  const braveKey = opts.braveKey || process.env.MARSAD_BRAVE_KEY || '';

  function read() {
    try {
      const d = JSON.parse(fs.readFileSync(file, 'utf8'));
      return { runs: Array.isArray(d.runs) ? d.runs : [] };
    } catch (e) { return { runs: [] }; }
  }
  function write(doc) { atomic.writeJson(file, doc); return doc; }

  /* الحكم: الموضوع ده عنده مادة كفاية ولا لأ؟ العدد + المصادر المستقلة، مش إحساس. */
  function judgement(topic, items) {
    const tt = Array.from(new Set(tokens(topic)));
    const hits = (items || []).filter(function (it) {
      const et = new Set(tokens(it.text || ''));
      let shared = 0;
      tt.forEach(function (t) { if (et.has(t)) shared++; });
      return shared >= Math.min(2, tt.length);
    });
    const domains = {};
    hits.forEach(function (h) {
      try { domains[new URL(h.source && h.source.url || '').hostname] = 1; } catch (e) {}
    });
    const independent = Object.keys(domains).length;
    const needed = hits.length < minItems || independent < 2;
    return {
      topic: topic, needed: needed, matched: hits.length, independent: independent,
      minItems: minItems,
      why: needed
        ? 'المادة على «' + topic + '» قليلة: ' + hits.length + ' بند من ' + independent + ' مصدر مستقل (المطلوب ' + minItems + ' بند من مصدرين)'
        : 'المادة كفاية: ' + hits.length + ' بند من ' + independent + ' مصدر مستقل'
    };
  }

  function queriesFor(topic) {
    const t = String(topic || '').trim();
    const out = [t];
    if (/[\u0600-\u06FF]/.test(t)) out.push(t + ' PDF كتاب');
    out.push(t + ' research');
    return out.filter(Boolean).slice(0, maxQueries);
  }

  /* بحث Brave: مدفوع بعد حد معين، فمقفول افتراضياً */
  async function braveSearch(q) {
    const res = await get('https://api.search.brave.com/res/v1/web/search?q=' + encodeURIComponent(q) + '&count=8', {
      maxBytes: 2 * 1024 * 1024, timeoutMs: 20000, headers: { 'X-Subscription-Token': braveKey, Accept: 'application/json' }
    });
    if (res.status === 401 || res.status === 403) throw new Error('Brave رجّع ' + res.status + ' (مفتاح مرفوض)');
    if (res.status !== 200) throw new Error('Brave رجّع ' + res.status);
    const j = JSON.parse(res.body.toString('utf8'));
    return ((j.web && j.web.results) || []).map(function (r) { return { url: r.url, title: r.title || '', snippet: r.description || '' }; });
  }

  /* بحث مجاني بدون مفتاح: صفحة نتائج HTML عادية (GET بس) */
  async function htmlSearch(q) {
    const res = await get('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q), { maxBytes: 3 * 1024 * 1024, timeoutMs: 20000 });
    /* 202 أو صفحة تحقق = البحث رفض الطلب. ده مش عطل تقني، وبيتقال بالاسم. */
    if (res.status === 202) throw new Error('البحث المجاني رفض الطلب (202 bot check)');
    if (res.status !== 200) throw new Error('البحث رجّع ' + res.status);
    const html = res.body.toString('utf8');
    if (!/result__a/.test(html) && /anomaly-modal|captcha|unusual traffic|are you a robot/i.test(html)) {
      throw new Error('البحث المجاني رفض الطلب (صفحة تحقق بدل نتايج)');
    }
    const out = [];
    const seen = {};
    const re = /<a[^>]+class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = re.exec(html))) {
      let href = m[1].replace(/&amp;/g, '&');
      if (href.indexOf('//duckduckgo.com/l/?uddg=') >= 0) {
        const q2 = href.match(/uddg=([^&]+)/);
        if (q2) href = decodeURIComponent(q2[1]);
      }
      if (!/^https?:/i.test(href) || seen[href]) continue;
      seen[href] = 1;
      out.push({ url: href, title: m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(), snippet: '' });
    }
    return out.slice(0, 10);
  }

  async function searchWeb(q, options) {
    const o = options || {};
    const chain = [];
    const paidOn = o.paidEnabled === undefined ? paidEnabled === true : o.paidEnabled === true;
    if (paidOn && (o.braveKey || braveKey)) chain.push({ name: 'brave-api', paid: true, fn: braveSearch });
    chain.push({ name: 'ddg-html', paid: false, fn: htmlSearch });
    const errors = [];
    for (let i = 0; i < chain.length; i++) {
      try {
        const results = await chain[i].fn(q);
        return { provider: chain[i].name, paid: chain[i].paid, results: results, errors: errors };
      } catch (e) { errors.push(chain[i].name + ': ' + arabicWhy(e)); }
    }
    return { provider: null, paid: false, results: [], errors: errors };
  }

  /* قراءة صفحة: جلسة المتصفح الأول (لو متاحة)، وبعدها HTTP عادي. مفيش كتابة ولا فورم. */
  async function readPage(url, options) {
    const o = options || {};
    if (o.browser) {
      const b = await o.browser.available();
      if (b.ok) {
        const r = await o.browser.read(url);
        if (r.ok && !r.blocked) return { ok: true, via: 'browser-session', text: r.text, title: r.title };
        if (r.ok && r.blocked) return { ok: false, via: 'browser-session', why: r.blocked };
        if (!r.ok) return { ok: false, via: 'browser-session', why: r.why };
      }
    }
    try {
      const res = await get(url, { maxBytes: 4 * 1024 * 1024, timeoutMs: 20000 });
      if (res.status === 401 || res.status === 403) return { ok: false, via: 'http', why: 'الموقع رفض الوصول (' + res.status + ') — محتاج تسجيل دخول' };
      if (res.status < 200 || res.status >= 300) return { ok: false, via: 'http', why: 'الموقع رجّع ' + res.status };
      const html = res.body.toString('utf8');
      if (/<input[^>]+type=["']password["']/i.test(html.slice(0, 40000))) return { ok: false, via: 'http', why: 'الصفحة فيها خانة باسورد — محتاجة تسجيل دخول' };
      const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (text.length < 120) return { ok: false, via: 'http', why: 'الصفحة مفيهاش نص يتقرا' };
      return { ok: true, via: 'http', text: text.slice(0, 200000), title: (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '' };
    } catch (e) {
      return { ok: false, via: 'http', why: 'فشل الطلب: ' + arabicWhy(e) };
    }
  }

  /* دورة: حكم → استعلامات → نتايج → اختيار مسجّل بسببه */
  async function cycle(options) {
    const o = options || {};
    const topic = String(o.topic || '').trim();
    const items = o.items || [];
    const j = judgement(topic, items);
    const run = { at: nowIso(), topic: topic, judgement: j, queries: [], provider: null, paid: false, chosen: [], blocked: [], errors: [] };
    if (!j.needed && o.force !== true) {
      atomic.updateJson(file, { runs: [] }, function (doc) { if (!doc.runs) doc.runs = []; doc.runs.push(run); });
      return { skipped: true, judgement: j, run: run };
    }
    const qs = o.queries || queriesFor(topic);
    for (let i = 0; i < qs.length && run.chosen.length < maxSources; i++) {
      const q = qs[i];
      const r = await searchWeb(q, o);
      run.queries.push({ q: q, provider: r.provider, paid: r.paid, results: r.results.length });
      run.provider = run.provider || r.provider;
      run.paid = run.paid || r.paid;
      if (r.errors && r.errors.length) run.errors = run.errors.concat(r.errors);
      for (let k = 0; k < r.results.length && run.chosen.length < maxSources; k++) {
        const cand = r.results[k];
        if (!/^https?:/i.test(cand.url || '')) continue;
        if (/\.(jpe?g|png|gif|css|js|ico|svg|woff2?)(\?|$)/i.test(cand.url)) continue;
        if (run.chosen.some(function (c) { return c.url === cand.url; })) continue;
        const page = await readPage(cand.url, o);
        if (!page.ok) { run.blocked.push({ url: cand.url, why: page.why, via: page.via }); continue; }
        const tt = Array.from(new Set(tokens(topic)));
        const hit = tt.filter(function (t) { return norm(page.text).indexOf(t) >= 0; });
        run.chosen.push({
          url: cand.url, title: cand.title || page.title || '',
          why: 'لقيته في بحث «' + q + '» (' + r.provider + ') وفيه ' + hit.length + ' من ' + tt.length + ' كلمة من الموضوع: ' + hit.slice(0, 6).join('، '),
          via: page.via, matched: hit.length, chars: page.text.length
        });
      }
    }
    atomic.updateJson(file, { runs: [] }, function (doc) { if (!doc.runs) doc.runs = []; doc.runs.push(run); });
    log({ event: 'discover-cycle', topic: topic, needed: j.needed, chosen: run.chosen.length, blocked: run.blocked.length, provider: run.provider });
    return { skipped: false, judgement: j, run: run };
  }

  /* تجربة المفتاح: طلب واحد صغير. بيرجع شغال / مرفوض / مش عارف — عشان الشاشة تقول الحالة،
     مش تسيب المستخدم يخمّن. */
  async function braveTest(key) {
    const k = String(key === undefined ? braveKey : key || '').trim();
    if (!k) return { ok: false, status: 0, why: 'مفيش مفتاح محفوظ' };
    try {
      const res = await get('https://api.search.brave.com/res/v1/web/search?q=rakza&count=1', {
        maxBytes: 512 * 1024, timeoutMs: 15000, headers: { 'X-Subscription-Token': k, Accept: 'application/json' }
      });
      if (res.status === 200) return { ok: true, status: 200, why: 'المفتاح شغال' };
      if (res.status === 401 || res.status === 403) return { ok: false, status: res.status, why: 'المفتاح مرفوض (' + res.status + ')' };
      return { ok: false, status: res.status, why: 'Brave رجّع ' + res.status };
    } catch (e) { return { ok: false, status: 0, why: arabicWhy(e) }; }
  }

  function history() { return read().runs; }

  return { judgement: judgement, queriesFor: queriesFor, searchWeb: searchWeb, readPage: readPage, cycle: cycle, history: history, braveTest: braveTest, file: file, paidEnabled: paidEnabled, hasBraveKey: !!braveKey };
}

module.exports = { createDiscover: createDiscover };
