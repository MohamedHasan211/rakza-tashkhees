/* qlog.js — سجل كل سؤال والتقاعد التلقائي.
   كل سؤال بيتسجل له نتيجة كل مرة بيتسأل. لو فشل ٣ مرات من آخر ٥، أو حد اشتكى منه مباشرة،
   السؤال بيتقاعد (مابيتسألش تاني) — بالعدّاد مش بالرأي. والتقاعد بيتسجل بسببه، وممكن يترجع بإيد محمّد. */
window.RakzaQlog = (function () {
  'use strict';

  var VERSION = '1.0.0';
  var WINDOW = 5;              /* آخر كام مرة بنبص عليهم */
  var FAILS_TO_RETIRE = 3;     /* كام فشل يخرج السؤال */
  var OUTCOMES = { answered: 'اتجاوب', unclear: 'مش واضح', skipped: 'اتخطى', complaint: 'شكوى مباشرة' };
  var FAILS = { unclear: true, skipped: true, complaint: true };

  function arN(n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }

  function normalise(state) {
    var s = state || {};
    if (!s.qlog || typeof s.qlog !== 'object') s.qlog = {};
    Object.keys(s.qlog).forEach(function (id) {
      var r = s.qlog[id];
      if (!Array.isArray(r.log)) r.log = [];
      if (typeof r.retired !== 'boolean') r.retired = false;
      if (!r.reason) r.reason = null;
    });
    return s;
  }

  function entry(state, qid) {
    var s = normalise(state);
    if (!s.qlog[qid]) s.qlog[qid] = { log: [], retired: false, reason: null };
    return s.qlog[qid];
  }

  /* تسجيل نتيجة. بترجع {ok, retired, reason, count} */
  function log(state, qid, outcome, opts) {
    var id = String(qid || '').trim();
    if (!id) return { ok: false, why: ['مفيش سؤال'] };
    if (!OUTCOMES[outcome]) return { ok: false, why: ['نتيجة غير معروفة: ' + outcome] };
    var e = entry(state, id);
    e.log.push({ at: (opts && opts.at) || null, outcome: outcome });
    var recent = e.log.slice(-WINDOW);
    var fails = recent.filter(function (x) { return FAILS[x.outcome]; }).length;

    if (outcome === 'complaint') {
      e.retired = true;
      e.reason = 'شكوى مباشرة من العميل';
    } else if (fails >= FAILS_TO_RETIRE && !e.retired) {
      e.retired = true;
      e.reason = arN(fails) + ' فشل من آخر ' + arN(recent.length) + ' مرات';
    }
    return { ok: true, retired: e.retired, reason: e.reason, count: e.log.length, fails: fails };
  }

  function isActive(state, qid) {
    var s = normalise(state);
    var e = s.qlog[qid];
    return !(e && e.retired);
  }

  function status(state, qid) {
    var s = normalise(state);
    var e = s.qlog[qid] || { log: [], retired: false, reason: null };
    var recent = e.log.slice(-WINDOW);
    return {
      id: qid,
      asked: e.log.length,
      fails: recent.filter(function (x) { return FAILS[x.outcome]; }).length,
      retired: !!e.retired,
      reason: e.reason,
      line: e.log.length === 0
        ? 'لسه ما اتسألش'
        : (arN(e.log.length) + ' مرة · ' + arN(recent.filter(function (x) { return FAILS[x.outcome]; }).length) + ' فشل من آخر ' + arN(recent.length) + (e.retired ? ' — متقاعد: ' + e.reason : ' — شغال'))
    };
  }

  function retired(state) {
    var s = normalise(state);
    return Object.keys(s.qlog).filter(function (id) { return s.qlog[id].retired; }).map(function (id) {
      return { id: id, reason: s.qlog[id].reason, asked: s.qlog[id].log.length };
    });
  }

  /* فلترة أي قايمة أسئلة: المتقاعد بيشيل */
  function filter(state, list) {
    var s = normalise(state);
    return (list || []).filter(function (q) { return isActive(s, q && q.id); });
  }

  /* رجوع بإيد محمّد: بيشيل التقاعد ويسيب التاريخ */
  function revive(state, qid) {
    var e = entry(state, qid);
    e.retired = false;
    e.reason = null;
    return { ok: true, id: qid };
  }

  function summary(state) {
    var s = normalise(state);
    var ids = Object.keys(s.qlog);
    var ret = retired(s);
    return {
      questions: ids.length,
      retiredCount: ret.length,
      rows: ret,
      line: ids.length === 0
        ? 'مفيش سؤال اتسجل لسه'
        : (arN(ids.length) + ' سؤال متسجل · ' + arN(ret.length) + ' متقاعد')
    };
  }

  return {
    VERSION: VERSION, WINDOW: WINDOW, FAILS_TO_RETIRE: FAILS_TO_RETIRE, OUTCOMES: OUTCOMES,
    normalise: normalise, log: log, isActive: isActive, status: status, retired: retired,
    filter: filter, revive: revive, summary: summary
  };
})();
