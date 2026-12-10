/* followup.js — متابعة الـ٣ شهور.
   القاعدة اللي محمد قررها: التشخيص بيتكرر بعد ٣ شهور بنفس الأسئلة، والبرنامج بيفكّره قبل الميعاد بأسبوعين.
   والبيع بيتم في آخر جلسة تدريب مش بعد ٣ شهور — فالسعر مش هنا ومش مخزّن في البرنامج.
   الورقة اللي بتطلع من هنا هي ورقة المقارنة بس: الأرقام قبل وبعد. مفيش سعر ولا وعد. */
window.RakzaFollowup = (function () {
  'use strict';

  var VERSION = '1.0.0';
  var MONTHS = 3;
  var WARN_DAYS = 14;          /* يفكّره قبل الميعاد بأسبوعين */

  function arN(n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function dayOf(iso) {
    var s = String(iso || '').slice(0, 10);
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return null;
    return { y: +m[1], m: +m[2], d: +m[3] };
  }
  function isoOf(y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }

  /* تاريخ + شهور، مع تثبيت يوم الشهر: ٣١ يناير + شهر = ٢٨/٢٩ فبراير مش ٣ مارس */
  function addMonths(iso, n) {
    var p = dayOf(iso);
    if (!p) return '';
    var total = (p.m - 1) + n;
    var y = p.y + Math.floor(total / 12);
    var m = (total % 12 + 12) % 12 + 1;
    var lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return isoOf(y, m, Math.min(p.d, lastDay));
  }

  function toUTC(iso) {
    var p = dayOf(iso);
    return p ? Date.UTC(p.y, p.m - 1, p.d) : null;
  }
  /* فرق الأيام بين تاريخين (يوم كامل) — من غير تأثير التوقيت الصيفي */
  function daysBetween(fromISO, toISO) {
    var a = toUTC(fromISO), b = toUTC(toISO);
    if (a === null || b === null) return null;
    return Math.round((b - a) / 86400000);
  }

  var MONTH_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  /* تاريخ بالعربي: ١٢ ديسمبر ٢٠٢٦ — مفيش أرقام لاتينية ولا شرطة في وش العميل */
  function fmtDateAr(iso) {
    var p = dayOf(iso);
    if (!p) return String(iso || '');
    return arN(p.d) + ' ' + MONTH_AR[p.m - 1] + ' ' + arN(p.y);
  }

  function diagnoses(rec) { return (rec && Array.isArray(rec.diagnoses)) ? rec.diagnoses : []; }

  function last(rec) {
    var d = diagnoses(rec);
    return d.length ? d[d.length - 1] : null;
  }

  /* الميعاد الجاي: آخر تشخيص محفوظ + ٣ شهور */
  function due(rec) {
    var l = last(rec);
    if (!l || !l.at) return { ok: false, why: 'مفيش تشخيص محفوظ — مفيش ميعاد' };
    return { ok: true, from: l.at, at: addMonths(l.at, MONTHS) };
  }

  var STATES = { none: 'مفيش ميعاد', far: 'بعيد', soon: 'قرب الميعاد', due: 'الميعاد النهاردة', late: 'فات الميعاد' };

  /* حالة المتابعة النهاردة */
  function status(rec, todayISO) {
    var d = due(rec);
    if (!d.ok) return { state: 'none', daysLeft: null, at: '', from: '', line: d.why };
    var left = daysBetween(todayISO, d.at);
    var st;
    if (left === null) st = 'none';
    else if (left < 0) st = 'late';
    else if (left === 0) st = 'due';
    else if (left <= WARN_DAYS) st = 'soon';
    else st = 'far';
    var line;
    if (st === 'late') line = 'فات الميعاد بـ' + arN(Math.abs(left)) + ' يوم — آخر تشخيص ' + fmtDateAr(d.from) + '، والميعاد كان ' + fmtDateAr(d.at);
    else if (st === 'due') line = 'الميعاد النهاردة: ' + fmtDateAr(d.at);
    else if (st === 'soon') line = 'فاضل ' + arN(left) + ' يوم على الميعاد (' + fmtDateAr(d.at) + ') — ده وقت ما تكلمه';
    else if (st === 'far') line = 'الميعاد ' + fmtDateAr(d.at) + ' — فاضل ' + arN(left) + ' يوم';
    else line = 'مفيش ميعاد';
    return { state: st, daysLeft: left, at: d.at, from: d.from, label: STATES[st], line: line };
  }

  /* «محمد شاف العميل ده» — التذكير مابيرجعش غير عند الميعاد اللي بعده */
  function acked(rec, dueAt) {
    var a = rec && rec.fuAck;
    return !!(a && a.forDue && a.forDue === dueAt);
  }

  /* التذكير اللي يستاهل يبان في الشاشة الأولى: مستحق أو قريب، ومحدش قفله للميعاد ده */
  function attention(rec, todayISO) {
    var st = status(rec, todayISO);
    if (st.state !== 'late' && st.state !== 'due' && st.state !== 'soon') return null;
    if (acked(rec, st.at)) return null;
    return st;
  }

  /* اللي محتاج انتباه النهاردة: المتأخر الأول، وبعده اللي قرب، وبعده النهاردة */
  function reminders(clients, todayISO) {
    var order = { late: 0, due: 1, soon: 2 };
    return (Array.isArray(clients) ? clients : []).map(function (c) {
      var s = status(c, todayISO);
      return { id: c.id, name: c.name || '', status: s };
    }).filter(function (x) { return order[x.status.state] !== undefined; })
      .sort(function (a, b) {
        var d = order[a.status.state] - order[b.status.state];
        return d !== 0 ? d : (a.status.daysLeft - b.status.daysLeft);
      });
  }

  /* ورقة المقارنة للعميل: قبل وبعد بس. مفيش سعر، ومفيش وعد، ومفيش كلام داخلي. */
  function sheet(opts) {
    var o = opts || {};
    var H = window.RakzaHistory;
    var rec = o.rec || {};
    var lines = ['ورقة متابعة الـ٣ شهور' + (rec.name ? ' — ' + rec.name : ''), ''];
    if (!H) return 'ورقة متابعة الـ٣ شهور\n\nمفيش مقارنة جاهزة';
    var cmp = H.compare(diagnoses(rec));
    if (!cmp.ok) {
      lines.push('مفيش مقارنة جاهزة: ' + cmp.why);
      return lines.join('\n');
    }
    lines.push('التشخيص الأول: ' + fmtDateAr(cmp.from));
    lines.push('التشخيص التاني: ' + fmtDateAr(cmp.to));
    lines.push('');
    lines.push('اللي اتغير:');
    cmp.rows.forEach(function (r) {
      var b = (r.before === null || r.before === undefined) ? 'مفيش' : arN(r.before);
      var a = (r.after === null || r.after === undefined) ? 'مفيش' : arN(r.after);
      lines.push('• ' + r.label + ': كان ' + b + ' · بقى ' + a + ' · ' + H.TREND_AR[r.trend]);
    });
    lines.push('');
    lines.push('اتحسن ' + arN(cmp.better) + ' · نزل ' + arN(cmp.worse) + ' · وقف ' + arN(cmp.flat));
    return lines.join('\n');
  }

  return {
    VERSION: VERSION, MONTHS: MONTHS, WARN_DAYS: WARN_DAYS, STATES: STATES,
    addMonths: addMonths, daysBetween: daysBetween, due: due, status: status,
    reminders: reminders, sheet: sheet, arN: arN, fmtDateAr: fmtDateAr, acked: acked, attention: attention
  };
})();
