/* bench.js — الجدول المرجعي للمقارنة.
   محمد عايز يقارن أرقام العميل بمدى «طبيعي» لنوعه وحجمه (صفقات شهرية، نسبة إغلاق، مدة الدورة).
   القاعدة الحاكمة: مفيش رقم من عندنا. فالجدول بيبدأ فاضي، وكل مدى لازم يكون له مصدر مسجل،
   أو يتعلّم صريح إنه «مبدئي» — والمقارنة بتقول ده في وش القارئ. مدى من غير مصدر ومش مبدئي بيترفض. */
window.RakzaBench = (function () {
  'use strict';

  var VERSION = '1.0.0';
  var DIMS = { deals: 'صفقات شهرية', close: 'نسبة إغلاق', cycle: 'مدة الدورة' };
  var UNITS = { deals: 'صفقة/شهر', close: '٪', cycle: 'يوم' };
  var SIZES = { small: 'صغير', mid: 'متوسط', big: 'كبير' };
  var VERDICTS = { in: 'جوه المدى', below: 'أقل من المدى', above: 'أعلى من المدى', none: 'مفيش مدى متسجل', missing: 'مفيش رقم' };

  function arN(n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }
  function num(v) { return typeof v === 'number' && isFinite(v); }
  function rows(table) { return Array.isArray(table) ? table : []; }

  /* مدى جديد. بيرجع {ok,row} أو {ok:false,why} — ومابيضيفش حاجة لو فشل */
  function add(table, row) {
    var r = row || {};
    var why = [];
    if (!String(r.type || '').trim()) why.push('مفيش نوع عميل');
    if (!SIZES[r.size]) why.push('الحجم لازم يكون: ' + Object.keys(SIZES).join(' / '));
    if (!DIMS[r.dim]) why.push('البُعد لازم يكون: ' + Object.keys(DIMS).join(' / '));
    if (!num(r.min) || !num(r.max)) why.push('المدى لازم رقمين');
    else {
      if (r.min < 0) why.push('المدى مابيبدأش برقم سالب');
      if (r.min > r.max) why.push('أقل قيمة أكبر من أعلى قيمة');
      if (r.dim === 'close' && r.max > 100) why.push('نسبة الإغلاق مابتعديش ١٠٠');
    }
    var sourced = String(r.source || '').trim().length > 0;
    if (!sourced && r.provisional !== true) why.push('المدى لازم يكون له مصدر مسجل، أو يتعلّم إنه مبدئي — مفيش رقم من غير مصدر');
    if (why.length) return { ok: false, why: why };

    var out = {
      type: String(r.type).trim(), size: r.size, dim: r.dim,
      min: r.min, max: r.max,
      source: sourced ? String(r.source).trim() : '',
      provisional: sourced ? false : true,
      at: r.at || ''
    };
    if (!Array.isArray(table)) return { ok: false, why: ['مفيش جدول'] };
    var i = index(table, out.type, out.size, out.dim);
    if (i >= 0) table[i] = out; else table.push(out);
    return { ok: true, row: out, replaced: i >= 0 };
  }

  function index(table, type, size, dim) {
    var t = rows(table);
    for (var i = 0; i < t.length; i++) {
      if (t[i].type === type && t[i].size === size && t[i].dim === dim) return i;
    }
    return -1;
  }

  function get(table, type, size, dim) {
    var i = index(table, String(type || '').trim(), size, dim);
    return i >= 0 ? rows(table)[i] : null;
  }

  function remove(table, type, size, dim) {
    var i = index(table, String(type || '').trim(), size, dim);
    if (i < 0) return { ok: false, why: ['مفيش مدى مسجل بالوصف ده'] };
    var gone = rows(table).splice(i, 1)[0];
    return { ok: true, row: gone };
  }

  /* مقارنة رقم العميل بالمدى. verdict واحد من VERDICTS، وrangeLabel بيقول المدى بأرقامه */
  function compareOne(table, client, dim, value) {
    var r = get(table, client && client.type, client && client.size, dim);
    var res = { dim: dim, dimAr: DIMS[dim], unit: UNITS[dim], value: num(value) ? value : null, range: r, provisional: !!(r && r.provisional) };
    if (r) res.rangeLabel = arN(r.min) + '–' + arN(r.max) + ' ' + UNITS[dim] + (r.provisional ? ' (مبدئي)' : '');
    else res.rangeLabel = 'مفيش مدى متسجل';
    if (!num(value)) res.verdict = 'missing';
    else if (!r) res.verdict = 'none';
    else if (value < r.min) res.verdict = 'below';
    else if (value > r.max) res.verdict = 'above';
    else res.verdict = 'in';
    res.label = VERDICTS[res.verdict];
    return res;
  }

  function compare(table, client, actual) {
    var a = actual || {};
    return Object.keys(DIMS).map(function (d) { return compareOne(table, client, d, a[d]); });
  }

  function summary(table) {
    var t = rows(table);
    var prov = t.filter(function (r) { return r.provisional; }).length;
    var src = t.length - prov;
    return {
      count: t.length, provisional: prov, sourced: src,
      line: t.length
        ? (arN(t.length) + ' مدى مسجل · بمصدر ' + arN(src) + ' · مبدئي ' + arN(prov))
        : 'مفيش مدى مسجل — مفيش رقم من عندنا، والمقارنة مش هتشتغل غير لما تكتب المدى أو تعلّمه مبدئي'
    };
  }

  /* نص التقرير الداخلي: كل مدى بسطوره، والمقارنة لو فيه أرقام */
  function text(table, client, actual) {
    var t = rows(table);
    var lines = ['الجدول المرجعي — ' + summary(table).line];
    if (!t.length) return lines.join('\n');
    t.forEach(function (r) {
      lines.push('• ' + r.type + ' · ' + SIZES[r.size] + ' · ' + DIMS[r.dim] + ': ' +
        arN(r.min) + '–' + arN(r.max) + ' ' + UNITS[r.dim] +
        (r.provisional ? ' — مبدئي، مش مبني على مصدر مسجل' : ' — مصدر: ' + r.source));
    });
    if (client && actual) {
      lines.push('المقارنة:');
      compare(table, client, actual).forEach(function (c) {
        lines.push('• ' + c.dimAr + ': ' + (c.value === null ? 'مفيش رقم' : arN(c.value) + ' ' + c.unit) +
          ' → ' + c.label + ' (' + c.rangeLabel + ')');
      });
    }
    return lines.join('\n');
  }

  return {
    VERSION: VERSION, DIMS: DIMS, UNITS: UNITS, SIZES: SIZES, VERDICTS: VERDICTS,
    rows: rows, add: add, get: get, remove: remove, compare: compare, compareOne: compareOne,
    summary: summary, text: text, arN: arN
  };
})();
