/* history.js — الفرق بين تشخيص النهارده وتشخيص تاني لنفس العميل عبر الزمن.
   مش مقارنة الجلسات التلاتة في نفس اليوم (دي موجودة في التحليل) — دي مقارنة بين تشخيص
   وتشخيص بعده بأسبوع أو ٣ شهور: كل رقم كان كام، بقى كام، واتحسن ولا وقف ولا نزل.
   كل الأرقام محسوبة من التشخيصين المحفوظين، مفيش أي استنتاج. */
window.RakzaHistory = (function () {
  'use strict';

  var VERSION = '1.0.0';
  var DIM_AR = { offer: 'المنتج والسعر', team: 'الفريق', process: 'طريقة البيع', problem: 'المشكلة', money: 'الأرقام', buyer: 'العميل وقراره' };
  function dimAr(d) { return DIM_AR[d] || d; }
  function arN(n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }

  /* trend: أعلى أحسن (up) أو أقل أحسن (down) */
  function trendOf(before, after, better) {
    if (before === null || before === undefined || after === null || after === undefined) return 'unknown';
    if (after === before) return 'flat';
    var up = after > before;
    if (better === 'higher') return up ? 'better' : 'worse';
    return up ? 'worse' : 'better';
  }
  var TREND_AR = { better: 'اتحسن', flat: 'وقف زي ما هو', worse: 'نزل', unknown: 'مفيش قياس' };

  /* snapshots: [{at, R, scorePct}] مرتبة بالتاريخ */
  function compare(snapshots) {
    var list = (snapshots || []).filter(function (s) { return s && s.R; }).slice().sort(function (a, b) {
      return String(a.at || '').localeCompare(String(b.at || ''));
    });
    if (list.length < 2) return { ok: false, why: 'محتاج تشخيصين على الأقل لنفس العميل', rows: [], snapshots: list.length };
    var first = list[0], last = list[list.length - 1];
    var rows = [];

    /* نتيجة الاختبار لو موجودة في الاتنين */
    rows.push({
      key: 'score', label: 'نتيجة الاختبار (٪)',
      before: (first.scorePct === undefined ? null : first.scorePct),
      after: (last.scorePct === undefined ? null : last.scorePct),
      trend: trendOf(first.scorePct, last.scorePct, 'higher')
    });

    /* عدد الإشارات في كل بعد */
    var dims = {};
    [first, last].forEach(function (s) {
      ((s.R && s.R.dims) || []).forEach(function (d) { dims[d.id] = true; });
    });
    Object.keys(dims).forEach(function (id) {
      function count(s) {
        var d = ((s.R && s.R.dims) || []).filter(function (x) { return x.id === id; })[0];
        return d ? (d.count || 0) : null;
      }
      rows.push({
        key: 'dim:' + id, label: 'إشارات: ' + dimAr(id),
        before: count(first), after: count(last),
        trend: trendOf(count(first), count(last), 'lower')
      });
    });

    /* عدد الفجوات اللي ليها دليل */
    function gaps(s) { return ((s.R && s.R.verdicts) || []).length; }
    rows.push({ key: 'gaps', label: 'فجوات ليها دليل', before: gaps(first), after: gaps(last), trend: trendOf(gaps(first), gaps(last), 'lower') });

    var better = rows.filter(function (r) { return r.trend === 'better'; }).length;
    var worse = rows.filter(function (r) { return r.trend === 'worse'; }).length;
    var flat = rows.filter(function (r) { return r.trend === 'flat'; }).length;

    return {
      ok: true,
      from: first.at || '', to: last.at || '',
      rows: rows,
      better: better, worse: worse, flat: flat,
      line: 'من ' + (first.at || '؟') + ' لـ ' + (last.at || '؟') + ': اتحسن ' + arN(better) + ' · نزل ' + arN(worse) + ' · وقف ' + arN(flat)
    };
  }

  function text(cmp) {
    if (!cmp || !cmp.ok) return 'مقارنة الزمن: ' + ((cmp && cmp.why) || 'مفيش بيانات');
    var out = [cmp.line];
    cmp.rows.forEach(function (r) {
      var b = (r.before === null ? 'مفيش' : arN(r.before));
      var a = (r.after === null ? 'مفيش' : arN(r.after));
      out.push('- ' + r.label + ': كان ' + b + ' · بقى ' + a + ' · ' + TREND_AR[r.trend]);
    });
    return out.join('\n');
  }

  return { VERSION: VERSION, compare: compare, text: text, TREND_AR: TREND_AR, trendOf: trendOf };
})();
