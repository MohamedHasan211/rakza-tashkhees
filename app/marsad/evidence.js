/* مرصد — مادة المرصد اللي تدخل التشخيص، ومصدر كل جملة.
   القاعدة اللي مابتتغيّرش: كل بند بيدخل التحليل بمرجعه — رابط + الدقيقة في الفيديو، أو رابط + الصفحة في الكتاب.
   البوابة بقت إعداد: مفتوحة افتراضياً (المادة بتدخل على طول)، ولو محمد قفلها يبقى مفيش بند بيدخل
   غير بقرار «يدخل» منه. وقرار «يترفض» بيتحترم في الحالتين — الرفض الصريح مش بيتلغي بفتح البوابة.
   مفيش هنا أي قراءة من الذاكرة: كل حاجة من الطابور ومن gate.json ومن review.json على القرص. */
'use strict';
const fs = require('fs');
const path = require('path');
const { Store } = require('./store');

/* حالات البوابة اللي معناها «البند اتقاس واتكتب بمصدره».
   rejected = اتشال (نسخة منسوخة أو مصدر واحد مش كفاية) فمابيدخلش التحليل. */
const KEEP_STATES = { accepted: 1, escalate: 1, pooled: 1 };

function arDigits(x) { return String(x).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[Number(d)]; }); }

function clock(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  const mm = h ? (m < 10 ? '0' + m : String(m)) : String(m);
  const pad = function (n) { return n < 10 ? '0' + n : String(n); };
  return (h ? h + ':' : '') + mm + ':' + pad(ss);
}

/* المرجع: كائن واحد لكل بند، وبيتكتب في التحليل زي ما هو.
   النوع بيحدد شكل الموضع: فيديو = ثانية، كتاب = صفحة، كتاب إلكتروني = فصل ومقطع. */
function locatorFor(rec) {
  const kind = rec.kind || '';
  if (rec.page !== undefined && rec.page !== null && rec.page !== '') {
    return { type: 'page', page: Number(rec.page), label: 'صفحة ' + arDigits(rec.page) };
  }
  if (rec.chapter !== undefined && rec.chapter !== null && rec.chapter !== '') {
    const para = rec.paragraph === undefined || rec.paragraph === null ? null : Number(rec.paragraph);
    return {
      type: 'chapter', chapter: String(rec.chapter), paragraph: para,
      label: 'الفصل ' + String(rec.chapter) + (para === null ? '' : ' — المقطع ' + arDigits(para))
    };
  }
  if (rec.start !== undefined && rec.start !== null) {
    return { type: 'time', seconds: Number(rec.start), label: 'الدقيقة ' + arDigits(clock(rec.start)) };
  }
  return { type: 'none', label: 'من غير موضع محدد' };
}

/* سطر المصدر اللي بيتطبع جنب أي جملة في التحليل */
function refLine(entry) {
  if (!entry || !entry.source) return '';
  const s = entry.source;
  const where = s.locator && s.locator.label ? s.locator.label : 'من غير موضع';
  return (s.url || 'من غير رابط') + ' — ' + where;
}

function norm(s) {
  return String(s || '')
    .replace(/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[ؤئ]/g, 'ء')
    .toLowerCase();
}
function tokens(text) {
  const out = [];
  norm(text).split(/[^0-9a-z\u0621-\u064A]+/).forEach(function (t) {
    if (t.length >= 3) out.push(t);
  });
  return out;
}

function createEvidence(opts) {
  opts = opts || {};
  const root = opts.root;
  /* البوابة مفتوحة افتراضياً. اللي بيقفلها هو الإعداد، مش الكود. */
  const reviewGate = opts.reviewGate === true;
  const store = new Store(root);

  function readJson(p, dflt) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return dflt; } }

  /* البنود من نفس مصدر شاشة المراجعة: الطابور + gate.json + review.json.
     مفيش نسخة تانية من الحقيقة، عشان اللي بيظهر في الشاشة هو اللي بيدخل التحليل. */
  function items() {
    const rv = store.review();
    const out = [];
    (rv.items || []).forEach(function (it) {
      const state = it.state;
      if (!KEEP_STATES[state]) return;                       // rejected عمره ما بيدخل
      const decision = it.decision || null;
      if (decision && decision.action === 'reject') return;  // الرفض الصريح بيتحترم
      if (reviewGate && !(decision && decision.action === 'accept')) return; // البوابة مقفولة: لازم قرار «يدخل»
      const locator = locatorFor(it);
      out.push({
        id: it.id,
        jobId: it.jobId,
        kind: it.kind || 'local-video',
        text: String(it.text || ''),
        state: state,
        reasons: it.reasons || [],
        approvedBy: decision && decision.action === 'accept' ? 'محمد' : null,
        gate: reviewGate ? 'closed' : 'open',
        source: { type: locator.type === 'time' ? 'video' : (locator.type === 'none' ? 'unknown' : 'book'),
          url: it.source || '', locator: locator }
      });
    });
    return out;
  }

  /* ربط جملة التحليل بمادة المرصد: تشابه كلمات، وحد أدنى ٢ كلمة مشتركة.
     اللي مالوش مصدر بيتكتب من غير مصدر — مابنتخترعش مرجع. */
  function match(statement, list) {
    const st = tokens(statement);
    if (!st.length) return [];
    const uniq = Array.from(new Set(st));
    const hits = [];
    (list || []).forEach(function (e) {
      const et = new Set(tokens(e.text));
      if (!et.size) return;
      let shared = 0;
      uniq.forEach(function (t) { if (et.has(t)) shared++; });
      const score = shared / Math.min(uniq.length, et.size || 1);
      if (shared >= 2 && score >= 0.3) hits.push({ entry: e, score: Math.round(score * 100) / 100, shared: shared });
    });
    hits.sort(function (a, b) { return b.score - a.score || (a.entry.id < b.entry.id ? -1 : 1); });
    return hits.slice(0, 3).map(function (h) {
      return { id: h.entry.id, score: h.score, shared: h.shared, text: h.entry.text, ref: refLine(h.entry), source: h.entry.source };
    });
  }

  /* بياخد تحليل العميل زي ما هو وبيرجّع نسخة منه وكل إشارة معاها مصادرها من مرصد.
     بيشتغل على أي كائن فيه flags — عشان يشتغل على تحليل راكزا وعلى أي تحليل تاني. */
  function attach(analysis, list) {
    const ev = list || items();
    const copy = JSON.parse(JSON.stringify(analysis || {}));
    const used = [];
    (copy.flags || []).forEach(function (f) {
      const hits = match((f.text || '') + ' ' + ((f.from && f.from.value) || ''), ev);
      f.sources = hits;
      f.fromMarsad = hits.length > 0;
      hits.forEach(function (h) { used.push(h.id); });
    });
    const uniq = Array.from(new Set(used));
    copy.marsad = {
      gate: reviewGate ? 'closed' : 'open',
      available: ev.length,
      used: uniq.length,
      statements: (copy.flags || []).filter(function (f) { return f.fromMarsad; }).length,
      unsourced: (copy.flags || []).filter(function (f) { return !f.fromMarsad; }).map(function (f) { return f.code || f.text; }),
      items: ev.map(function (e) { return { id: e.id, ref: refLine(e), source: e.source, text: e.text.slice(0, 160) }; })
    };
    return copy;
  }

  return { items: items, attach: attach, match: match, reviewGate: reviewGate, refLine: refLine, locatorFor: locatorFor };
}

module.exports = { createEvidence: createEvidence, refLine: refLine, locatorFor: locatorFor, tokens: tokens, KEEP_STATES: KEEP_STATES };
