/* trainers.js — عدّاد تبديل المدرب.
   الفكرة: العميل اللي بيطلب تغيير المدرب، السبب بيتسجل. المدرب اللي بيتغيّر كتير
   بيخرج من الترشيح تلقائياً — بالعدّاد والسبب، مش برأي حد.
   مفيش حذف للتاريخ: كل تبديل بيفضل مسجل بسببه وتاريخه. */
window.RakzaTrainers = (function () {
  'use strict';

  var VERSION = '1.0.0';
  var MIN_SWITCHES_FOR_EXCLUDE = 2;   /* كام تبديل يخرج المدرب من الترشيح */

  function arN(n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }

  function normalise(state) {
    var s = state || {};
    if (!Array.isArray(s.trainers)) s.trainers = [];
    s.trainers.forEach(function (t) {
      if (!Array.isArray(t.switches)) t.switches = [];
      if (!Array.isArray(t.specialties)) t.specialties = [];
      if (!t.id) t.id = 'tr-' + (s.trainers.indexOf(t) + 1);
    });
    return s;
  }

  function list(state) { return normalise(state).trainers; }

  function byId(state, id) {
    return list(state).filter(function (t) { return t.id === id; })[0] || null;
  }

  function add(state, trainer) {
    var s = normalise(state);
    var t = trainer || {};
    var name = String(t.name || '').trim();
    if (!name) return { ok: false, why: ['مفيش اسم'] };
    var row = {
      id: 'tr-' + Date.now() + '-' + (s.trainers.length + 1),
      name: name,
      specialties: Array.isArray(t.specialties) ? t.specialties.slice() : [],
      hourlyRate: (typeof t.hourlyRate === 'number' && t.hourlyRate > 0) ? t.hourlyRate : null,
      switches: []
    };
    s.trainers.push(row);
    return { ok: true, trainer: row };
  }

  /* تبديل: لازم سبب مكتوب. مفيش تبديل من غير سبب، ومفيش حذف للتاريخ */
  function recordSwitch(state, trainerId, entry) {
    var s = normalise(state);
    var t = byId(s, trainerId);
    if (!t) return { ok: false, why: ['المدرب مش موجود'] };
    var e = entry || {};
    var why = [];
    if (!String(e.reason || '').trim()) why.push('مفيش سبب مكتوب للتبديل');
    if (!e.at) why.push('مفيش تاريخ');
    if (why.length) return { ok: false, why: why };
    t.switches.push({
      at: String(e.at),
      clientId: e.clientId ? String(e.clientId) : null,
      reason: String(e.reason).trim()
    });
    return { ok: true, trainer: t, count: t.switches.length, excluded: isExcluded(t) };
  }

  function isExcluded(t) {
    return !!(t && Array.isArray(t.switches) && t.switches.length >= MIN_SWITCHES_FOR_EXCLUDE);
  }

  function status(t) {
    var n = (t && t.switches) ? t.switches.length : 0;
    var last = n ? t.switches[n - 1] : null;
    return {
      id: t ? t.id : null,
      name: t ? t.name : '',
      switches: n,
      excluded: isExcluded(t),
      lastReason: last ? last.reason : null,
      line: n === 0
        ? 'مفيش تبديل مسجل'
        : (arN(n) + ' تبديل مسجل' + (isExcluded(t) ? ' — مش بيترشح' : ' — لسه بيترشح') + (last ? ' · آخر سبب: ' + last.reason : ''))
    };
  }

  function summary(state) {
    var all = list(state).map(status);
    var excluded = all.filter(function (x) { return x.excluded; });
    return {
      count: all.length,
      excludedCount: excluded.length,
      rows: all,
      line: all.length
        ? (arN(all.length) + ' مدرب مسجل · ' + arN(excluded.length) + ' مش بيترشح')
        : 'مفيش مدربين مسجلين'
    };
  }

  /* الترشيح: بيستبعد اللي اتشال، وبيرشح حسب التخصص لو اتحدد */
  function candidates(state, specialty) {
    return list(state).filter(function (t) {
      if (isExcluded(t)) return false;
      if (specialty && t.specialties.length && t.specialties.indexOf(specialty) < 0) return false;
      return true;
    });
  }

  return {
    VERSION: VERSION,
    MIN_SWITCHES_FOR_EXCLUDE: MIN_SWITCHES_FOR_EXCLUDE,
    normalise: normalise,
    list: list,
    add: add,
    recordSwitch: recordSwitch,
    isExcluded: isExcluded,
    status: status,
    summary: summary,
    candidates: candidates
  };
})();
