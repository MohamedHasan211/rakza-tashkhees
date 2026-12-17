/* claim.js — قاعدة واحدة لربط جملة التحليل بمادة مرصد. بتشتغل في المتصفح وفي Node بنفس الكود
   (window.RakzaClaim أو module.exports)، عشان ميبقاش فيه نسختين من نفس المعادلة.
   الشرط مش «كلمتين مشتركين»: لازم كلمات الجملة المميزة نفسها تكون في جملة المصدر (نصفها على الأقل)،
   ولو الجملة فيها أرقام لازم نفس الأرقام تكون في المصدر. اللي مايعدّيش الشرط بيتكتب «من غير مصدر»
   ومابيتحسبش — مرجع غلط أخطر من مفيش مرجع. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RakzaClaim = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var STOP = {};
  ('في من على عن الى إلى مع ان أن إن اللي التي الذي هو هي هم احنا انا انت كان كانت يكون تكون مش عشان علشان لكن بس كمان كده كدا ' +
   'جدا قوي اوي أو او ثم بعد قبل كل بعض اي فين ازاي ايه إيه ليه ليش دا ده دي دول زي لحد عنده عندها عندهم فيه فيها فيهم عليه ' +
   'عليها عليهم منه منها منهم له لها لهم بين لما لو يعني خلاص طيب تمام لا نعم حاجة حاجه كلام مرة جدا نفس غير حتى ده').split(/\s+/).forEach(function (w) { STOP[w] = 1; });

  function norm(s) {
    return String(s || '')
      .replace(/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[ؤئ]/g, 'ء')
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .toLowerCase();
  }

  function words(text) {
    var out = [];
    norm(text).split(/[^0-9a-z\u0621-\u064A]+/).forEach(function (t) {
      if (t.length < 3) return;
      if (STOP[t]) return;
      if (out.indexOf(t) < 0) out.push(t);
    });
    return out;
  }

  /* الأرقام: ١٢٥٠ و1250 و1,250 كلهم نفس الرقم؛ ٤٠٪ نسبة. */
  function numbers(text) {
    var s = norm(text);
    var out = [];
    var re = /(\d+(?:[.,]\d+)?)\s*(%|في الميه|في المية|بالميه)?/g;
    var m;
    while ((m = re.exec(s))) {
      var v = parseFloat(String(m[1]).replace(/,/g, ''));
      if (!isFinite(v)) continue;
      var pct = !!m[2];
      out.push((pct ? 'pct:' : 'num:') + v);
    }
    return out;
  }

  function sameNumbers(a, b) {
    var na = numbers(a), nb = numbers(b);
    if (!na.length) return true;
    for (var i = 0; i < na.length; i++) { if (nb.indexOf(na[i]) < 0) return false; }
    return true;
  }

  /* هل جملة المصدر بتقول جملة التحليل فعلاً؟ */
  function judge(claim, source) {
    var cw = words(claim), sw = words(source);
    if (!cw.length || !sw.length) return { ok: false, why: 'مفيش كلمات للمقارنة' };
    var shared = cw.filter(function (w) { return sw.indexOf(w) >= 0; });
    var coverage = shared.length / cw.length;
    if (shared.length < 2) return { ok: false, why: 'كلمة مشتركة واحدة بس (' + shared.join('، ') + ')', shared: shared, coverage: coverage };
    if (coverage < 0.5) return { ok: false, why: 'الكلمات المشتركة ' + shared.length + ' من ' + cw.length + ' (' + Math.round(coverage * 100) + '٪) — أقل من نص الجملة', shared: shared, coverage: coverage };
    if (!sameNumbers(claim, source)) return { ok: false, why: 'الأرقام في الجملة مش في المصدر', shared: shared, coverage: coverage };
    return { ok: true, why: 'الكلمات المشتركة ' + shared.length + ' من ' + cw.length, shared: shared, coverage: coverage };
  }

  /* الربط: مصدر واحد لكل جملة، ومن غير تكرار لنفس السطر، واللي مالوش مطابقة بيتكتب «من غير مصدر» */
  function attach(analysis, entries) {
    var list = entries || [];
    var used = {};
    (analysis.flags || []).forEach(function (f) {
      var claim = (f.text || '') + ' ' + ((f.from && f.from.value) || '');
      var best = null;
      var seen = {};
      list.forEach(function (e) {
        if (e && (e.rejected === true || e.state === 'rejected')) return;   /* المرفوض عمره ما بيدخل */
        var key = norm(e.text || '');
        var j = judge(claim, e.text || '');
        if (!j.ok) return;
        if (seen[key]) { seen[key].duplicates++; return; }
        var hit = { id: e.id, ref: e.ref || '', source: e.source || null, text: e.text || '', score: Math.round(j.coverage * 100) / 100, shared: j.shared, duplicates: 0 };
        seen[key] = hit;
        if (!best || hit.score > best.score) best = hit;
      });
      f.sources = best ? [best] : [];
      f.fromMarsad = !!best;
      f.sourceNote = best ? '' : 'من غير مصدر';
      if (best) used[best.id] = 1;
    });
    analysis.marsad = {
      available: list.length,
      used: Object.keys(used).length,
      statements: (analysis.flags || []).filter(function (f) { return f.fromMarsad; }).length,
      unsourced: (analysis.flags || []).filter(function (f) { return !f.fromMarsad; }).map(function (f) { return f.code; })
    };
    return analysis;
  }

  return { attach: attach, judge: judge, words: words, numbers: numbers, sameNumbers: sameNumbers, norm: norm, STOP: STOP };
});
