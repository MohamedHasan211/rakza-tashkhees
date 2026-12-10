/* progress.js — سجل تقدم المتدرب.
   محمّد بيعمل متابعة مستمرة وبيوثّق التقدم، والتقدم الموثق شرط في الضمانة.
   فالسجل لازم يخلّي «التزم» أو «ما التزمش» قابل للإثبات: تاريخ، جلسة، اللي اتعمل، الدليل، والحكم.
   مفيش حكم من غير دليل — الدليل إجباري، ولو مش موجود البند بيترفض ويتسجل سببه. */
window.RakzaProgress = (function () {
  'use strict';

  var VERSION = '1.0.0';
  var VERDICTS = { up: 'في تطور', flat: 'واقف', down: 'اتأخر' };
  var MIN_FOR_COMMITMENT = 3;   /* أقل عدد بنود موثقة يثبت «التزم» */

  function arN(n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }

  function list(rec) {
    if (!rec || !Array.isArray(rec.progress)) return [];
    return rec.progress;
  }

  /* بند جديد. بيرجع {ok, entry} أو {ok:false, why} — ومابيعدّلش العميل لو فشل */
  function add(rec, entry) {
    var e = entry || {};
    var why = [];
    if (!e.at) why.push('مفيش تاريخ');
    if (!e.session) why.push('مفيش جلسة');
    if (!String(e.did || '').trim()) why.push('مفيش اللي اتعمل');
    if (!String(e.evidence || '').trim()) why.push('مفيش دليل — الحكم من غير دليل مابيتقبلش');
    if (!VERDICTS[e.verdict]) why.push('الحكم لازم يكون: ' + Object.keys(VERDICTS).join(' / '));
    if (why.length) return { ok: false, why: why };
    if (!rec) return { ok: false, why: ['مفيش عميل'] };
    if (!Array.isArray(rec.progress)) rec.progress = [];
    var row = {
      at: String(e.at), session: String(e.session),
      did: String(e.did).trim(), evidence: String(e.evidence).trim(),
      verdict: e.verdict
    };
    rec.progress.push(row);
    return { ok: true, entry: row, count: rec.progress.length };
  }

  /* ملخص: العدد، الحكم الأخير، وهل «التزم» مثبت ولا لأ */
  function summary(rec) {
    var rows = list(rec);
    var up = rows.filter(function (r) { return r.verdict === 'up'; }).length;
    var flat = rows.filter(function (r) { return r.verdict === 'flat'; }).length;
    var down = rows.filter(function (r) { return r.verdict === 'down'; }).length;
    var last = rows.length ? rows[rows.length - 1] : null;
    return {
      count: rows.length,
      up: up, flat: flat, down: down,
      last: last,
      lastVerdict: last ? VERDICTS[last.verdict] : 'مفيش متابعة موثقة',
      committed: rows.length >= MIN_FOR_COMMITMENT,
      line: rows.length
        ? (arN(rows.length) + ' بند موثق · في تطور ' + arN(up) + ' · واقف ' + arN(flat) + ' · اتأخر ' + arN(down) + ' · آخر حكم: ' + VERDICTS[last.verdict])
        : 'مفيش متابعة موثقة — «التزم» مش مثبت لسه'
    };
  }

  /* نص للسجل في التقرير الداخلي */
  function text(rec) {
    var rows = list(rec);
    if (!rows.length) return 'سجل التقدم: مفيش بنود موثقة.';
    var out = ['سجل التقدم (' + arN(rows.length) + ' بند):'];
    rows.forEach(function (r) {
      out.push('- ' + r.at + ' · ' + r.session + ' · ' + r.did + ' · الدليل: ' + r.evidence + ' · ' + VERDICTS[r.verdict]);
    });
    return out.join('\n');
  }

  return {
    VERSION: VERSION,
    VERDICTS: VERDICTS,
    MIN_FOR_COMMITMENT: MIN_FOR_COMMITMENT,
    list: list,
    add: add,
    summary: summary,
    text: text
  };
})();
