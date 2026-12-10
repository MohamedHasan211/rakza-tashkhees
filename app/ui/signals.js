/* signals.js — إشارات من كلام العميل.
   بنطلّع من الفويس نوت جمل قالها هو بنفسه، وبنربطها بالبُعد اللي بتتكلم عنه.
   كل إشارة لازم معاها الجملة زي ما قالها بالحرف — مفيش إشارة من غير نص.
   الإشارة **مرشح** مش حكم: مابتتحولش لحكم غير لما القواعد تلاقي دليل عليها. */
window.RakzaSignals = (function () {
  'use strict';

  var VERSION = '1.0.0';
  var MAX_PER_DIM = 3;

  /* كلمات مفتاحية لكل بُعد. الكلمة لوحدها مش دليل — الجملة اللي فيها هي الدليل. */
  var MARKERS = {
    offer: ['سعر', 'أسعار', 'أغلى', 'ارخص', 'أرخص', 'عرض', 'قيمة', 'بيقولي غالي', 'بيقول غالي'],
    process: ['متابعة', 'بتابع', 'بعد ما', 'بيسيب', 'بيسيبوني', 'مبيردش', 'مش بيرد', 'بيعرض', 'بعرض'],
    team: ['مندوب', 'مندوبين', 'فريق', 'حد معايا', 'لوحدي', 'بعتمد على نفسي'],
    problem: ['مشكلة', 'المشكلة', 'بيحصل', 'بيفقد', 'بيضيع', 'مش عارف'],
    money: ['حسابات', 'مصاريف', 'تكلفة', 'مكسب', 'أرباح', 'ايراد', 'إيراد'],
    buyer: ['العميل', 'بيقرر', 'قرار', 'بيوافق', 'بيرفض', 'بياخد وقت']
  };

  var DIM_AR = { offer: 'المنتج والسعر', team: 'الفريق', process: 'طريقة البيع', problem: 'المشكلة', money: 'الأرقام', buyer: 'العميل وقراره' };
  function dimAr(d) { return DIM_AR[d] || d; }
  function arN(n) { return String(n).replace(/[0-9]/g, function (x) { return '٠١٢٣٤٥٦٧٨٩'[+x]; }); }

  function norm(s) {
    return String(s || '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
  }

  function sentences(text) {
    return String(text || '')
      .split(/[.!؟\n]+/)
      .map(function (s) { return s.trim(); })
      .filter(function (s) { return s.length >= 12; });
  }

  /* استخراج: كل إشارة {dim, quote, keyword, index}. الجملة بترجع زي ما هي من النص الأصلي. */
  function extract(text) {
    var src = String(text || '');
    if (!src.trim()) return [];
    var out = [];
    var perDim = {};
    sentences(src).forEach(function (raw) {
      var n = norm(raw);
      Object.keys(MARKERS).forEach(function (dim) {
        if ((perDim[dim] || 0) >= MAX_PER_DIM) return;
        for (var i = 0; i < MARKERS[dim].length; i++) {
          var kw = MARKERS[dim][i];
          if (n.indexOf(norm(kw)) < 0) continue;
          /* الجملة لازم تكون موجودة بالحرف في النص الأصلي */
          if (src.indexOf(raw) < 0) return;
          if (out.some(function (x) { return x.quote === raw && x.dim === dim; })) return;
          out.push({ dim: dim, quote: raw, keyword: kw, at: src.indexOf(raw) });
          perDim[dim] = (perDim[dim] || 0) + 1;
          return;
        }
      });
    });
    out.sort(function (a, b) { return a.at - b.at; });
    return out;
  }

  /* تجميع بالجملة: الجملة تظهر مرة واحدة، وتحتها كل الأبعاد اللي بتخصها.
     الرقم اللي بيتعرض = عدد الجمل المختلفة، مش عدد التعلقات. */
  function groups(text) {
    var list = extract(text);
    var byQuote = {};
    var order = [];
    list.forEach(function (x) {
      if (!byQuote[x.quote]) {
        byQuote[x.quote] = { quote: x.quote, dims: [], keywords: [], at: x.at };
        order.push(x.quote);
      }
      var g = byQuote[x.quote];
      if (g.dims.indexOf(x.dim) < 0) g.dims.push(x.dim);
      if (g.keywords.indexOf(x.keyword) < 0) g.keywords.push(x.keyword);
    });
    order.sort(function (a, b) { return byQuote[a].at - byQuote[b].at; });
    return order.map(function (q) { return byQuote[q]; });
  }

  function summary(text) {
    var gs = groups(text);
    var byDim = {};
    gs.forEach(function (g) { g.dims.forEach(function (d) { byDim[d] = (byDim[d] || 0) + 1; }); });
    return {
      count: gs.length,
      groups: gs,
      byDim: byDim,
      line: gs.length === 0
        ? 'مفيش إشارة من كلام العميل'
        : (arN(gs.length) + (gs.length === 1 ? ' جملة فيها إشارة' : ' جمل فيها إشارات') + ': ' +
           Object.keys(byDim).map(function (d) { return dimAr(d) + ' ' + arN(byDim[d]); }).join(' · '))
    };
  }

  function text(s) {
    var s2 = summary(s);
    if (!s2.groups.length) return s2.line;
    var out = [s2.line, ''];
    s2.groups.forEach(function (g) {
      out.push('«' + g.quote + '»');
      out.push('  ' + g.dims.map(dimAr).join(' · '));
    });
    out.push('');
    out.push('دي إشارات من كلامه، مش أحكام. الحكم بيطلع من القواعد بدليل.');
    return out.join('\n');
  }

  return { VERSION: VERSION, MARKERS: MARKERS, DIM_AR: DIM_AR, dimAr: dimAr, extract: extract, groups: groups, summary: summary, text: text };
})();
