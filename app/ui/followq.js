/* followq.js — أسئلة المتابعة: كل سؤال مبني على إجابة العميل نفسه، بيقتبسها بالحرف، وبيسأل عن حاجة واحدة.
   مفيش قالب واحد بيتلزق على أي إجابة. أقصى عدد في المرة: ٣ أسئلة. */
window.RakzaFollowQ = (function () {
  'use strict';
  var VERSION = '2.1.0';
  var MAX = 3;

  var DIM_NAMES = { offer: 'المنتج والسعر', team: 'الفريق', process: 'طريقة البيع', problem: 'المشكلة', money: 'الأرقام', buyer: 'العميل وقراره' };

  /* لكل محور: الطلب المحدد اللي بنطلبه بعد الاقتباس — موقف واحد يحكيه بالحرف */
  var ASKS = {
    process: 'آخر واحد كلّمته، فتحت الكلام بإيه بالحرف؟ وهو رد بإيه؟',
    offer: 'آخر واحد سألك بتشتغل إيه، رديت عليه بإيه بالحرف؟',
    team: 'آخر مرة حد من فريقك باع لوحده، حصل إيه بالظبط؟',
    problem: 'آخر مرة المشكلة دي حصلت، حصل إيه بالظبط؟',
    money: 'آخر شهر، الرقم ده جبته منين بالظبط؟',
    buyer: 'آخر صفقة، مين قال الكلمة الأخيرة؟'
  };

  function clean(v) {
    return String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  }

  function label(qid, ev) {
    if (ev && ev.label) return clean(ev.label);
    try {
      if (qid && window.RakzaEngine && window.RakzaEngine.questionText) return clean(window.RakzaEngine.questionText(qid));
    } catch (e) {}
    return '';
  }

  /* build: بياخد verdicts/gaps من التحليل، وبيرجّع ٣ أسئلة بالكتير */
  function build(input) {
    var o = input || {};
    var out = [];
    var used = {};

    function push(dim, value, qLabel) {
      var v = clean(value);
      var ask = ASKS[dim];
      if (!v || !ask) return;
      if (out.length >= MAX) return;
      if (used[dim]) return;
      used[dim] = true;
      var lead = qLabel ? ('سألناك «' + qLabel + '» وانت كتبت «' + v + '». ') : ('انت كتبت «' + v + '». ');
      out.push({ dim: dim, dimName: DIM_NAMES[dim] || dim, quoted: v, question: qLabel || '', ask: ask, text: lead + ask });
    }

    (o.verdicts || []).forEach(function (vd) {
      var ev = (vd && vd.evidence || [])[0];
      if (!vd || !ev) return;
      push(vd.dim, ev.value, label(ev.q, ev));
    });
    (o.gaps || []).forEach(function (g) {
      if (typeof g === 'string') return;
      push(g && (g.dim || g.id), g && (g.value || g.answer), g && g.label);
    });

    /* لو مفيش ولا سؤال متبني على كلامه: سؤال واحد محدد بدل تسعة عامة */
    if (!out.length) {
      out.push({
        dim: null, dimName: null, quoted: '', question: '', ask: '',
        text: 'اكتب آخر موقف حصل في شغلك الأسبوع اللي فات: انت قلت إيه بالحرف، وهو رد بإيه؟'
      });
    }
    return out.slice(0, MAX);
  }

  return { VERSION: VERSION, MAX: MAX, build: build, ASKS: ASKS, DIM_NAMES: DIM_NAMES };
})();
