/* corrections.js — عدّاد تصحيحات محمّد لكل عميل.
   كل مرة محمّد يعدّل حاجة البرنامج طلّعها (إجابة، سؤال، سعر، نص)، بتتسجل تصحيحة.
   الهدف: الرقم ينزل مع الوقت — يعني البرنامج بيتعلم من تصحيحاته مش بيكرّرها. */
window.RakzaCorrections = (function () {
  'use strict';

  var VERSION = '1.0.0';
  var KINDS = {
    answer: 'إجابة',
    question: 'سؤال',
    price: 'سعر',
    text: 'نص',
    plan: 'خطة'
  };

  function arN(n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }

  function normalise(rec) {
    if (!rec) return null;
    if (!Array.isArray(rec.corrections)) rec.corrections = [];
    return rec;
  }

  /* تسجيل تصحيحة. لازم نوع معروف. الملاحظة اختيارية بس مفيدة */
  function bump(rec, kind, opts) {
    if (!rec) return { ok: false, why: ['مفيش عميل'] };
    if (!KINDS[kind]) return { ok: false, why: ['نوع تصحيح غير معروف: ' + kind] };
    normalise(rec);
    var o = opts || {};
    rec.corrections.push({
      at: o.at || null,
      kind: kind,
      field: o.field ? String(o.field) : null,
      note: o.note ? String(o.note) : null
    });
    return { ok: true, count: rec.corrections.length };
  }

  function count(rec) {
    return (rec && Array.isArray(rec.corrections)) ? rec.corrections.length : 0;
  }

  function byKind(rec) {
    var out = {};
    ((rec && rec.corrections) || []).forEach(function (c) { out[c.kind] = (out[c.kind] || 0) + 1; });
    return out;
  }

  function summary(rec) {
    var n = count(rec);
    var k = byKind(rec);
    return {
      count: n,
      byKind: k,
      line: n === 0
        ? 'مفيش تصحيحات من محمّد على العميل ده'
        : (arN(n) + ' تصحيح: ' + Object.keys(k).map(function (x) { return (KINDS[x] || x) + ' ' + arN(k[x]); }).join(' · '))
    };
  }

  function trend(rec) {
    var rows = (rec && rec.corrections) || [];
    if (rows.length < 2) return { ok: false, why: 'محتاج تصحيحين على الأقل عشان نقول بينزل ولا لأ' };
    var first = rows[0].at, last = rows[rows.length - 1].at;
    return { ok: true, first: first, last: last, count: rows.length, line: arN(rows.length) + ' تصحيح من ' + (first || '؟') + ' لـ ' + (last || '؟') };
  }

  return { VERSION: VERSION, KINDS: KINDS, normalise: normalise, bump: bump, count: count, byKind: byKind, summary: summary, trend: trend };
})();
