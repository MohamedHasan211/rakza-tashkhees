/* راكزا — الطبقة التركيبية: فوق المنهجيات.
   القواعد بتشتغل كلها، وكل إشارة معاها منهجيتها. الطبقة دي بتقول لكل محور:
   مين منهجية اتكلمت، هل أكتر من منهجية اتفقت، وفين اختلفوا.
   مفيش أي ذكاء اصطناعي هنا: تجميع وعدّ على مخرجات القواعد. */
window.RakzaSynthesis = (function () {
  'use strict';

  var UNTAGGED = 'غير محددة';

  function methodsOf(verdict) {
    var by = {};
    ((verdict && verdict.signals) || []).forEach(function (s) {
      var m = s.method || UNTAGGED;
      if (!by[m]) by[m] = { method: m, count: 0, rules: [], signals: [] };
      by[m].count++;
      by[m].rules.push(s.id);
      by[m].signals.push(s.signal);
    });
    return Object.keys(by).map(function (k) { return by[k]; });
  }

  /* بنبني على أحكام التحليل: كل محور، منهجياته، اتفاقهم، وقوته */
  function build(R) {
    var dims = [];
    ((R && R.verdicts) || []).forEach(function (v) {
      var ms = methodsOf(v);
      var named = ms.filter(function (m) { return m.method !== UNTAGGED; });
      var agreement = named.length >= 2;
      dims.push({
        dim: v.dim,
        name: v.name,
        headline: v.headline,
        methods: ms,
        methodNames: ms.map(function (m) { return m.method; }),
        agreement: agreement,
        singleMethod: named.length === 1,
        confidence: v.confidence,
        rules: (v.signals || []).map(function (s) { return s.id; })
      });
    });

    var conflicts = [];
    ((R && R.conflicts) || []).forEach(function (c) {
      var ev = (c.evidence || [])[0];
      conflicts.push({ id: c.id, text: c.text, qid: ev ? ev.q : null, value: ev ? ev.value : null });
    });

    return {
      dims: dims,
      agreement: dims.filter(function (d) { return d.agreement; }).map(function (d) { return d.name; }),
      single: dims.filter(function (d) { return d.singleMethod; }).map(function (d) { return d.name; }),
      conflicts: conflicts,
      methodsUsed: (function () {
        var seen = {};
        dims.forEach(function (d) { d.methodNames.forEach(function (m) { seen[m] = true; }); });
        return Object.keys(seen);
      })()
    };
  }

  return { build: build, UNTAGGED: UNTAGGED };
})();
