/* راكزا — الاختبار المخصّص: أسئلة سيناريو بتتبني من الفجوات اللي التحليل طلعها،
   بتتصحح بنسبة، وبتتقاس تاني بعد ٣٠ يوم بنفس الأسئلة عشان الفرق يبقى رقم مش رأي.
   كل سؤال وراه مصدره، ومفيش سؤال بيتولد من غير مصدر. */
window.RakzaTest = (function () {
  'use strict';

  var VERSION = '1.0.0';
  var RETEST_DAYS = 30;

  /* كل سؤال: سيناريو، ٣ اختيارات، رقم الصح (من الصفر)، ليه، والمصدر */
  var BANK = {
    offer: [
      { id: 'offer_1', q: 'عميل قال «السعر غالي» بعد ما عرضت. أول حاجة تعملها إيه؟',
        options: ['تنزّل السعر على طول عشان متخسرهوش', 'تسأله بيقارن بإيه، وإيه اللي ناقص في القيمة', 'تقوله السعر ده نهائي ومش محل نقاش'],
        correct: 1, why: 'الرد بخصم بيعلم العميل إن السعر مش ثابت، والخصم بيوكل من ربح كل صفقة جاية.', source: 'dixon2011' },
      { id: 'offer_2', q: 'منافس أرخص منك بياخد عملاء. أفضل رد؟',
        options: ['تنزل تحت سعره', 'تشرح فرق واحد ملموس العميل يقدر يقيسه', 'تقول إنك الأفضل في السوق من غير رقم'],
        correct: 1, why: 'السعر الأعلى محتاج فرق واضح ومقنع، ومن غير الفرق ده كل صفقة بتتحول لتفاوض على السعر.', source: 'rackham1988' },
      { id: 'offer_3', q: 'قيمة عرضك لازم تتقال في جملة واحدة. امتى؟',
        options: ['وقت الإغلاق بس', 'في العرض المكتوب بس', 'من أول مكالمة، بلغة العميل'],
        correct: 2, why: 'لو صاحب الشغل نفسه مش قادر يقول قيمته في جملة، المندوب مش هينقلها والعميل مش هيفتكرها.', source: 'rackham1988' }
    ],
    team: [
      { id: 'team_1', q: 'فريق فيه مبتدئ ومحترف في نفس الجلسة. المحتوى يمشي إزاي؟',
        options: ['نفس المحتوى للكل', 'المبتدئ محتاج أساسيات والمحترف حالات صعبة، فالمستوى بيحدد المحتوى', 'نسيب كل واحد يختار'],
        correct: 1, why: 'نفس المحتوى اللي بيفيد المبتدئ بيضر المحترف، فالمستوى بيحدد المحتوى.', source: 'kalyuga2003' },
      { id: 'team_2', q: 'بعد ما التدريب يخلص، إيه اللي لازم يحصل؟',
        options: ['قياس الأثر بعد ٣٠ يوم على أرقامه', 'شهادة حضور وخلاص', 'مفيش، التدريب خلص'],
        correct: 0, why: 'التدريب اللي مش بيتقاس أثره بيضيع بعد ما يخلص، والمرة الجديدة بتبقى نفس الحكاية.', source: 'baldwin1988' },
      { id: 'team_3', q: 'مندوبين بيسيبوا الشركة كل شهور. أخطر حاجة في التدريب؟',
        options: ['مفيش خطر', 'المشكلة في التدريب نفسه', 'التكلفة بتتكرر من الأول مع كل واحد جديد'],
        correct: 2, why: 'التدريب بيروح مع اللي بيمشي، فالتكلفة بتتكرر كل مرة من الأول.', source: 'jordan2012' }
    ],
    process: [
      { id: 'process_1', q: 'أول مكالمة مع عميل جديد، الهدف الصح إيه؟',
        options: ['تعرض السعر بسرعة', 'تفهم المشكلة وتتأكد إن فيه سبب يتكلم', 'تقفل الصفقة في المكالمة'],
        correct: 1, why: 'من غير مشكلة واضحة مفيش سبب للعميل إنه يغيّر حاجة، والعرض بيبقى كلام.', source: 'rackham1988' },
      { id: 'process_2', q: 'المتابعة بعد عرض السعر تكون إزاي؟',
        options: ['تستنى هو يكلمك', 'متابعة في وقت متفق عليه، ومعاها سبب واضح للكلام', 'تكلمه كل يوم لحد ما يرد'],
        correct: 1, why: 'المتابعة اللي معاها سبب جديد بتفتح الكلام، واللي بتكرر «ها؟» بتقفل الباب.', source: 'jordan2012' },
      { id: 'process_3', q: 'الصفقة وقفت عند «هفكر». تعمل إيه؟',
        options: ['تسيبه لحد ما يرجع', 'تقلل السعر', 'تسأل: إيه اللي ناقص عشان تقرر، ومين تاني بيدخل في القرار'],
        correct: 2, why: '«هفكر» غالباً معناها إن فيه معلومة ناقصة أو حد تاني في القرار، والسؤال بيكشفها.', source: 'rackham1988' }
    ],
    problem: [
      { id: 'problem_1', q: 'إزاي تتأكد إن المشكلة اللي شايفها هي المشكلة الحقيقية؟',
        options: ['من خبرتك في نفس النوع', 'تسأل على اللي بيحصل بالظبط، وتسمع المثال اللي هو بيقوله', 'تفتكرها من أول كلمة'],
        correct: 1, why: 'المثال اللي العميل بيقوله هو الدليل، والخبرة لوحدها بتخليك تحل مشكلة مش موجودة.', source: 'rackham1988' },
      { id: 'problem_2', q: 'العميل بيقول «الدنيا ماشية». ده معناه إيه؟',
        options: ['مفيش مشكلة، خلاص', 'تبيعله على طول', 'محتاج أسئلة على تفاصيل وأرقام لحد ما الفجوة تبان'],
        correct: 2, why: '«ماشية» جواب عام، والفجوة بتظهر لما تتحول لأرقام وتفاصيل.', source: 'rackham1988' },
      { id: 'problem_3', q: 'الحل اللي تقترحه يبقى مقنع إمتى؟',
        options: ['لما يكون مربوط بمشكلة العميل بكلامه هو', 'لما يكون فيه خصم', 'لما تقول إنه الأفضل في السوق'],
        correct: 0, why: 'الحل المقنع بيسمع فيه كلام العميل نفسه عن المشكلة، مش كلام البايع عنها.', source: 'rackham1988' }
    ],
    money: [
      { id: 'money_1', q: 'أهم رقم صاحب الشغل لازم يشوفه على شغله؟',
        options: ['عدد المكالمات بس', 'نسبة الفوز وقيمة الصفقة والهامش', 'عدد الزيارات'],
        correct: 1, why: 'الأرقام اللي بتتحرك من التدريب هي نسبة الفوز وقيمة الصفقة والهامش.', source: 'jordan2012' },
      { id: 'money_2', q: 'هدف تدريب مكتوب صح شكله إيه؟',
        options: ['«نبيع أكتر»', '«نشتغل أحسن»', '«نوصل نسبة الفوز من ٢٠٪ لـ ٣٠٪ في ٣ شهور»'],
        correct: 2, why: 'الهدف اللي فيه رقم ومدة بيبقى قابل للقياس، والكلام العام مش هدف.', source: 'locke2002' },
      { id: 'money_3', q: 'قياس مندوب واحد بس من الفريق كفاية؟',
        options: ['كافي، هو الأفضل', 'لازم كل مندوب يتقاس بنفس المعايير عشان المقارنة تبقى عادلة', 'القياس مش مهم'],
        correct: 1, why: 'من غير نفس المعايير لكل مندوب مفيش مقارنة، والرقم يبقى رأي.', source: 'jordan2012' }
    ],
    buyer: [
      { id: 'buyer_1', q: 'مين اللي بيقرر في الشركة؟',
        options: ['اللي بتكلمه', 'لازم تسأل: مين بيستخدم، مين بيأثر، مين بيوقّع', 'مش مهم، المهم العرض'],
        correct: 1, why: 'القرار غالباً مش عند شخص واحد، والسؤال بيكشف اللي بيمشي القرار.', source: 'rackham1988' },
      { id: 'buyer_2', q: 'سؤال «مين تاني بيدخل في القرار؟» بيتسأل امتى؟',
        options: ['بعد ما يرفض', 'وقت التوقيع', 'من أول مكالمة، جزء من فهم القرار'],
        correct: 2, why: 'لو عرفت شكل القرار من الأول، العرض بيتبني للناس الصح من البداية.', source: 'rackham1988' },
      { id: 'buyer_3', q: 'اللي بتكلمه مش هو اللي بياخد القرار. أفضل حاجة؟',
        options: ['تكمّل معاه عادي', 'تجهزله مادة بسيطة يعرض بيها على اللي بيقرر', 'تسيبه'],
        correct: 1, why: 'اللي في النص محتاج حاجة يعرض بيها، وإلا الكلام بيوصل لصاحب القرار ناقص.', source: 'rackham1988' }
    ]
  };

  function arN(n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }

  /* الاختبار بيتولد من محاور الفجوات: كل محور فيه حكم = فجوة، وبناخد من كل محور سؤالين.
     وكل سؤال اختبار لازم يشيل الإجابة اللي جابته: محور من غير دليل = مفيش سؤال فيه. */
  function build(analysis, opts) {
    opts = opts || {};
    var perDim = opts.perDim || 2;
    var R = analysis || { verdicts: [] };

    /* محور + الإجابة اللي طلّعته. حكم من غير دليل مابيدخلش */
    var picks = [], seen = {};
    (R.verdicts || []).forEach(function (v) {
      if (!v || seen[v.dim]) return;
      var ev = (v.evidence || []).filter(function (e) {
        return e && e.value !== undefined && e.value !== null && String(e.value).trim();
      })[0];
      if (!ev) return;
      seen[v.dim] = true;
      picks.push({ dim: v.dim, from: { q: ev.q, value: String(ev.value), headline: v.headline || '' } });
    });

    if (!picks.length) {
      var none = { id: opts.id || ('test-' + Date.now().toString(36)), at: opts.at || new Date().toISOString(), version: VERSION, dims: [], items: [] };
      none.reason = 'مفيش حكم واحد في التحليل معاه الإجابة اللي طلّعته، فمفيش سؤال اختبار يتكتب. اعمل التحليل الأول.';
      return none;
    }

    var items = [];
    picks.forEach(function (p) {
      var pool = BANK[p.dim] || [];
      pool.slice(0, perDim).forEach(function (it) {
        items.push({ id: it.id, dim: p.dim, q: it.q, options: it.options.slice(), correct: it.correct,
          why: it.why, source: it.source, from: p.from });
      });
    });
    /* المعرّف والوقت بيتحددوا من بره لو اتبعتوا (الاختبارات بتستخدم ده)، وإلا من الساعة */
    return {
      id: opts.id || ('test-' + Date.now().toString(36)),
      at: opts.at || new Date().toISOString(),
      version: VERSION,
      dims: picks.map(function (p) { return p.dim; }),
      items: items
    };
  }

  /* التصحيح: عدد صح، ونسبة، ومحور بمحور */
  function score(test, answers) {
    var items = (test && test.items) || [];
    var by = {};
    var correct = 0;
    items.forEach(function (it) {
      var a = answers ? answers[it.id] : null;
      var ok = a !== undefined && a !== null && Number(a) === it.correct;
      if (ok) correct++;
      if (!by[it.dim]) by[it.dim] = { dim: it.dim, correct: 0, total: 0 };
      by[it.dim].total++;
      if (ok) by[it.dim].correct++;
    });
    var total = items.length;
    var pct = total ? Math.round(correct / total * 100) : 0;
    var byDim = Object.keys(by).map(function (k) {
      var d = by[k];
      return { dim: d.dim, correct: d.correct, total: d.total, pct: d.total ? Math.round(d.correct / d.total * 100) : 0 };
    });
    return { total: total, correct: correct, pct: pct, byDim: byDim, at: new Date().toISOString() };
  }

  /* المقارنة: خط الأساس مقابل إعادة الاختبار بعد ٣٠ يوم.
     الفرق الخام رقم، مش حكم: جزء منه ضجيج القياس. الحكم على الفرق من النواة (RCI):
     الفرق لازم يعدّي ١٫٩٦ × فرق القياس (sdiff). من غير sdiff مفيش حكم، والبرنامج بيقول كده
     بدل ما يطبع فرق كأنه نتيجة تدريب. */
  function compare(baseline, retest, opts) {
    if (!baseline || !retest) return null;
    var d0 = new Date(baseline.at).getTime();
    var d1 = new Date(retest.at).getTime();
    var days = Math.max(0, Math.round((d1 - d0) / 86400000));
    var delta = (retest.pct || 0) - (baseline.pct || 0);
    var byDim = [];
    (baseline.byDim || []).forEach(function (b) {
      var r = (retest.byDim || []).filter(function (x) { return x.dim === b.dim; })[0];
      if (r) byDim.push({ dim: b.dim, before: b.pct, after: r.pct, delta: r.pct - b.pct });
    });
    var sdiff = (opts && typeof opts.sdiff === 'number' && opts.sdiff > 0) ? opts.sdiff : null;
    var judge = null;
    if (window.RakzaCapability && sdiff !== null) {
      var ch = window.RakzaCapability.change(baseline.pct || 0, retest.pct || 0, sdiff);
      if (ch.ok) judge = ch;
    }
    var verdict = judge
      ? (judge.changed
        ? 'الفرق أكبر من حد التغيّر (' + arN(judge.threshold) + ' نقطة) — تغيير حقيقي مش ضجيج.'
        : 'الفرق جوه حد التغيّر (' + arN(judge.threshold) + ' نقطة) — ضجيج قياس، مش تغيير.')
      : 'مفيش حد تغيّر محسوب لسه (محتاج معامل ثبات)، فالفرق ده مش حكم على التدريب.';
    return {
      days: days,
      before: baseline.pct || 0,
      after: retest.pct || 0,
      delta: delta,
      byDim: byDim,
      change: judge,
      sdiff: sdiff,
      verdict: verdict,
      line: 'قبل: ' + arN(baseline.pct || 0) + '٪ · بعد ' + arN(days) + ' يوم: ' + arN(retest.pct || 0) + '٪ · الفرق ' + (delta >= 0 ? '+' : '−') + arN(Math.abs(delta)) + ' نقطة · ' + verdict
    };
  }

  return { VERSION: VERSION, RETEST_DAYS: RETEST_DAYS, BANK: BANK, build: build, score: score, compare: compare };
})();
