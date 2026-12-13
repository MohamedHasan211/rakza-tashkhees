/* crossing.js — نقطة العبور الواحدة لكل نص بيوصل للعميل.
   أي ملف أو تقرير بيتسلّم للعميل لازم يعدّي من هنا قبل ما يتكتب.
   الفحص مبني على قواعد صريحة: ممنوع فلوس، ممنوع هامش، ممنوع وعود استرداد،
   ممنوع كلام داخلي عن القواعد والمصادر، وممنوع أسماء قواعد إنجليزية.
   لو حاجة منهم ظهرت، الملف ما يتسلّمش، والسبب بيرجع بالعربي. */
window.RakzaCrossing = (function () {
  'use strict';

  var VERSION = '1.0.0';

  /* الاسترداد والتعويض: القاعدة بتحجب الكلام عن الاسترداد أو التعويض، مش أي ذكر لكلمة «فلوس».
     «فلوس» لوحدها مش وعد، والمبالغ محجوبة أصلاً بقاعدة money بسبب واضح.
     والنفي بيتحسب: «مفيش تعويض» مش زي «فيه تعويض» — النافي لازم يبقى قبل الكلمة على طول. */
  var REFUND_RE = /استرجاع|استرداد|رد\s*الفلوس|تعويض/g;
  function negatedBefore(t, i) {
    var pre = String(t).slice(Math.max(0, i - 24), i).replace(/\s+$/, '');
    return /(^|[\s،.:؛"'«(])(?:و)?(?:مفيش|بدون|بلا|مش|غير|لا)(?:\s+(?:أي|أى|اى))?$/.test(pre);
  }
  function hasRefundPromise(t) {
    var s = String(t === undefined || t === null ? '' : t);
    var m;
    REFUND_RE.lastIndex = 0;
    while ((m = REFUND_RE.exec(s))) {
      if (!negatedBefore(s, m.index)) return true;
    }
    return false;
  }

  /* كل قاعدة: اسم بالعربي + اختبار + سبب */
  var RULES = [
    { id: 'money', why: 'فيه مبلغ فلوس', test: function (t) { return /جنيه|ريال|دولار|ج\.م|EGP/.test(t); } },
    { id: 'margin', why: 'فيه هامش', test: function (t) { return /هامش/.test(t); } },
    { id: 'price-line', why: 'فيه سطر سعر', test: function (t) { return /(^|\n)\s*السعر\s*[:：]/.test(t); } },
    { id: 'refund', why: 'فيه كلام عن استرداد أو تعويض', test: function (t) { return hasRefundPromise(t); } },
    { id: 'internal', why: 'فيه كلام داخلي عن القواعد أو المصادر', test: function (t) { return /المصادر|مصدر\s*[:：]|القواعد|قاعدة\s|q_[a-z]|rackham|dixon|kalyuga|jordan|baldwin|sweller|cepada|kornell|ericsson/i.test(t); } },
    { id: 'margin-note', why: 'فيه كلام داخلي عن التسعير', test: function (t) { return /معاينة داخلية|التسعير النهائي|قيمة مبدئية/.test(t); } }
  ];

  /* ---------- سطر السعر: بيتشال من نسخة العميل بدل ما يوقف التقرير ----------
     قرار محمد (١٣ ديسمبر ٢٠٢٦): سطر السعر يتشال من اللي بيشوفه العميل، وباقي التقرير
     يمشي زي ما هو. القاعدة نفسها في RULES مابتتغيّرش، فالنص الداخلي بيتفحص بيها زي الأول. */
  var PRICE_LINE = /(^|\n)[ \t]*السعر[ \t]*[:：][^\n]*/g;
  function stripPriceLines(text) {
    var t = String(text === undefined || text === null ? '' : text);
    var n = 0;
    var out = t.replace(PRICE_LINE, function (m, lead) { n++; return lead; });
    return { text: out, count: n };
  }

  /* ---------- مصطلح داخلي في عنوان حكم: السطر بيتشال من نسخة العميل، والتقرير بيكمّل ----------
     نفس قرار سطر السعر. القاعدة في RULES مابتتغيّرش، فالنص الداخلي بيتفحص بيها زي الأول.
     السطر اللي فيه مصطلح داخلي بيتشال بالكامل، مش بنحاول نلزق باقي الجملة: «الهامش مش معروف»
     لو شيلنا منها الكلمة تبقى «مش معروف» — نص مكسور. ومفيش صياغة بديلة من عندنا.
     لو السطر ده كان كل محتوى عنصر في قايمة، العنصر كله بيتشال، فمافيش نقطة فاضية. */
  var INTERNAL_TERMS = /(الهامش|هامش|مكتبة القواعد|القواعد|قواعد|المصادر|مصدر\s*[:：])/;
  function cleanClientTerms(text) {
    var t = String(text === undefined || text === null ? '' : text);
    if (!INTERNAL_TERMS.test(t)) return { text: t, removed: 0, keep: true };
    return { text: '', removed: 1, keep: false };
  }

  function scan(text) {
    var t = String(text || '');
    var hits = [];
    RULES.forEach(function (r) {
      if (r.test(t)) hits.push({ id: r.id, why: r.why });
    });
    return hits;
  }

  /* cross: بياخد نص جاهز للعميل وبيرجّع قرار */
  function cross(kind, text, opts) {
    var t = String(text || '');
    if (!t.trim()) return { ok: false, kind: kind, why: ['مفيش نص'], hits: [] };
    var hits = scan(t);
    return {
      ok: hits.length === 0,
      kind: kind || 'text',
      hits: hits,
      why: hits.map(function (h) { return h.why; }),
      line: hits.length === 0
        ? 'عدّى نقطة العبور'
        : ('مش بيتسلّم: ' + hits.map(function (h) { return h.why; }).join(' · '))
    };
  }

  function assert(kind, text) {
    var r = cross(kind, text);
    if (!r.ok) {
      var e = new Error(r.line);
      e.crossing = r;
      throw e;
    }
    return r;
  }

  return { VERSION: VERSION, RULES: RULES, scan: scan, cross: cross, assert: assert, stripPriceLines: stripPriceLines, cleanClientTerms: cleanClientTerms };
})();
