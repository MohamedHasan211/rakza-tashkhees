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
    /* عنوان الفصل جزء من الموضع: الكتاب الإلكتروني مافيهوش صفحات، فالقارئ بيلاقي المكان
       بعنوان الفصل + رقم المقطع. العنوان بيتكتب بس لو موجود — مابنخترعش عنوان. */
    const head = rec.chapterTitle ? ' «' + String(rec.chapterTitle) + '»' : '';
    return {
      type: 'chapter', chapter: String(rec.chapter), paragraph: para, chapterTitle: rec.chapterTitle || '',
      label: 'الفصل ' + String(rec.chapter) + head + (para === null ? '' : ' — المقطع ' + arDigits(para))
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
  const where = (s.locator && s.locator.label ? s.locator.label : 'من غير موضع') + (s.note ? ' — ' + s.note : '');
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
  /* البوابة مفتوحة افتراضياً: البند بيدخل التحليل بمصدره على طول. اللي بيقفلها هو الإعداد
     (marsadReviewGate=true)، والقرار في شاشة المراجعة بيمنع بس — الرفض بيشيل، والقبول مابيزودش. */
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
      /* الكتاب اللي فيه صفحات مرفوضة: الإشارة بتحمل ده، عشان «صفحة ٩» ماتبانش صفحة كاملة
         من كتاب اتقري كله وهو ماتقريش كله. */
      let bookNote = '';
      try {
        const jb = store.getJob(it.jobId);
        const pr = jb && jb.pagesRefused;
        if (pr && pr.count) bookNote = 'الكتاب فيه ' + pr.count + ' صفحة مش مقروءة من ' + pr.of + ' (اتشالت من الاقتباس)';
      } catch (e) {}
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
          url: it.source || '', locator: locator, note: bookNote }
      });
    });
    return out;
  }

  /* الربط: نفس الملف اللي المتصفح بيستخدمه (app/ui/claim.js) — معادلة واحدة، مش نسختين. */
  function claimMod() {
    try { return require('../ui/claim.js'); } catch (e) { return null; }
  }

  function match(statement, list) {
    const C = claimMod();
    if (!C) return [];
    const out = [];
    (list || []).forEach(function (e) {
      const j = C.judge(statement, e.text || '');
      if (j.ok) out.push({ id: e.id, score: Math.round(j.coverage * 100) / 100, shared: j.shared, text: e.text, ref: refLine(e), source: e.source });
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return out.slice(0, 1);
  }

  /* بياخد تحليل العميل زي ما هو وبيرجّع نسخة منه وكل إشارة معاها مصادرها من مرصد.
     بيشتغل على أي كائن فيه flags — عشان يشتغل على تحليل راكزا وعلى أي تحليل تاني. */
  function attach(analysis, list) {
    const C = claimMod();
    const ev = list || items();
    const copy = JSON.parse(JSON.stringify(analysis || {}));
    if (!C) {
      copy.marsad = { gate: reviewGate ? 'closed' : 'open', available: ev.length, used: 0, statements: 0, unsourced: [], missing: 'claim.js' };
      return copy;
    }
    const out = C.attach(copy, ev.map(function (e) { return { id: e.id, ref: refLine(e), source: e.source, text: e.text }; }));
    out.marsad.gate = reviewGate ? 'closed' : 'open';
    out.marsad.items = ev.map(function (e) { return { id: e.id, ref: refLine(e), source: e.source, text: e.text.slice(0, 160) }; });
    return out;
  }

  return { items: items, attach: attach, match: match, reviewGate: reviewGate, refLine: refLine, locatorFor: locatorFor };
}

module.exports = { createEvidence: createEvidence, refLine: refLine, locatorFor: locatorFor, tokens: tokens, KEEP_STATES: KEEP_STATES };
