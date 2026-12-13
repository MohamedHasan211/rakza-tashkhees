/* followq.js — أسئلة المتابعة من جملة العميل نفسه، مش من محور.
   القاعدة اللي محمد اعتمدها: العميل كتب «المصاريف كانت ٨٠٪ من الدخل بسبب عدم تنظيمي للمرتب»،
   والسؤال الصح «الـ٨٠٪ دي شاملة الإيجار؟» — مش «الرقم ده جبته منين بالظبط؟».
   يعني البرنامج بيدوّر في الجملة على غموض واحد بعينه، وبيسأل عنه سؤال أقصر من الجملة
   وبيشاور على كلام العميل بالحرف. كل سؤال بيسأل عن حاجة واحدة.
   مفيش موديل ومفيش توليد حر هنا: مطابقة على نص الجملة، فنفس الكلام بيدّي نفس السؤال.
   المحاور (offer/team/…) سياق بس: بتتسجل مع السؤال عشان الإجابة ترجع لمحورها،
   ومابتحددش نص السؤال ولا ترتيبه. */
window.RakzaFollowQ = (function () {
  'use strict';

  var VERSION = '3.0.0';
  var MAX = 3;

  var DIM_NAMES = { offer: 'المنتج والسعر', team: 'الفريق', process: 'طريقة البيع', problem: 'المشكلة', money: 'الأرقام', buyer: 'العميل وقراره' };
  /* كلمات المحور — سياق للسؤال، مش مصدره */
  var DIM_WORDS = {
    money: ['دخل', 'مرتب', 'راتب', 'فلوس', 'مصاريف', 'إيجار', 'ايجار', 'ميزانية', 'تكلفة', 'ربح', 'هامش', 'مبيعات', 'إيراد', 'ايراد', 'أقساط', 'اقساط', 'سعر'],
    process: ['عميل', 'عملاء', 'متابعة', 'مكالمة', 'عرض', 'صفقة', 'بيبيع', 'واتساب', 'زيارة', 'بيوصل'],
    team: ['فريق', 'مندوب', 'موظف', 'موظفين', 'بيسيبوا', 'معايا في الشغل'],
    offer: ['منتج', 'خدمة', 'قيمة', 'منافس'],
    buyer: ['قرار', 'مدير', 'صاحب الشركة', 'بيوقّع', 'بيوقع'],
    problem: ['مشكلة', 'مشاكل']
  };

  /* مكوّنات المصاريف: بنسأل عليها لما العميل يقول نسبة من الدخل */
  var COSTS = ['الإيجار', 'الأقساط', 'المواصلات', 'الأكل', 'فواتير البيت', 'المدارس', 'العلاج'];

  /* كلمات بتخلّي السبب وصف عام مش فعل */
  var VAGUE_CAUSE = ['عدم', 'مش منظم', 'مش منظمة', 'مفيش', 'مش عارف', 'مابعرفش', 'مش بعرف', 'إهمال', 'اهمال', 'بهمال', 'نسيان', 'تأجيل'];

  /* السبب المبهم → الحاجة الوحيدة اللي لسه مش واضحة فيه */
  var CAUSE_ASKS = [
    { re: /تنظيم|ميزاني|مرتب|راتب|مصاريف|فلوس|دخل/, ask: 'يعني مفيش ميزانية مكتوبة؟' },
    { re: /وقت|مشغول|مشغولية|زحمة/, ask: 'يعني مفيش وقت محدد للشغل؟' },
    { re: /متابع|رد|كلام/, ask: 'يعني مفيش وقت محدد للمتابعة؟' }
  ];

  /* أسماء بتتحسب مرة فلوس ومرة معدّل (دخل شهري / مبلغ معاك) */
  var STOCK_FLOW = ['دخل', 'مرتب', 'راتب', 'إيراد', 'ايراد', 'مبلغ'];
  var PERIOD = /(شهر|شهور|أسبوع|اسبوع|سنة|سنه|سنين|يوم|أيام|ايام)/;

  function clean(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function len(s) { return clean(s).length; }
  function words(s) { return clean(s).split(/\s+/).filter(Boolean); }
  function cut(s, n) { var w = words(s); return w.length <= n ? clean(s) : w.slice(0, n).join(' '); }

  /* الجمل: تقسيم على علامات الوقف والسطر الجديد. السطر اللي أقل من ٣ كلمات مش جملة. */
  function sentences(text) {
    return clean(text).split(/[.؟?!…\n]+/).map(clean).filter(function (s) { return words(s).length >= 3; });
  }
  /* المقطع اللي فيه الغموض: من الفاصلة اللي قبله للفاصلة اللي بعده — عشان الاقتباس يبقى جزء من كلامه */
  function clauseOf(sentence, index) {
    var parts = [], at = 0;
    String(sentence).split('،').forEach(function (p) { parts.push({ text: p, start: at }); at += p.length + 1; });
    var hit = parts.filter(function (p) { return index >= p.start && index <= p.start + p.text.length; })[0];
    return clean(hit ? hit.text : sentence);
  }
  function dimOf(text) {
    var t = clean(text);
    var ids = Object.keys(DIM_WORDS);
    for (var i = 0; i < ids.length; i++) {
      var ws = DIM_WORDS[ids[i]];
      for (var j = 0; j < ws.length; j++) if (t.indexOf(ws[j]) >= 0) return ids[i];
    }
    return null;
  }

  /* ١) نسبة من غير مكوّناتها: «حوالي ٨٠٪ من الدخل» → «الـ٨٠٪ دي شاملة الإيجار؟» */
  var PCT = /([٠-٩0-9]+(?:\.[٠-٩0-9]+)?)\s*(?:٪|%)/;
  function ratio(sentence, allText) {
    var m = PCT.exec(sentence);
    if (!m) return null;
    var figure = m[1] + '٪';
    var mentioned = COSTS.filter(function (c) { return allText.indexOf(c) >= 0; })[0];
    var component = mentioned || COSTS[0];
    return {
      type: 'ratio', priority: 1, figure: figure,
      quote: clauseOf(sentence, m.index),
      question: 'الـ' + figure + ' دي شاملة ' + component + '؟',
      why: 'النسبة في كلامه مش بتقول إيه اللي داخل فيها'
    };
  }

  /* ٢) سبب مبهم: «بسبب عدم تنظيمي للمرتب» → ««عدم تنظيمي للمرتب» يعني مفيش ميزانية مكتوبة؟» */
  var CAUSE = /(?:بسبب|علشان|عشان|لأن|لان|لأنه)\s+([^،.؟!\n]{3,60})/;
  function vagueCause(sentence) {
    var m = CAUSE.exec(sentence);
    if (!m) return null;
    var cause = clean(m[1]);
    var vague = VAGUE_CAUSE.some(function (w) { return cause.indexOf(w) >= 0; });
    if (!vague) return null;
    var pick = CAUSE_ASKS.filter(function (c) { return c.re.test(cause) || c.re.test(sentence); })[0];
    var ask = pick ? pick.ask : 'يعني إيه بالظبط؟';
    var quote = cut(cause, 6);
    return {
      type: 'cause', priority: 2, figure: '',
      quote: quote,
      question: '«' + quote + '» ' + ask,
      why: 'السبب اللي كتبه وصف عام، مش فعل تقدر تقيسه'
    };
  }

  /* ٣) اسم بيتحسب مرة فلوس ومرة معدّل: «دخلي كان أقل من تلات شهور» → ««دخلي» مبلغ ولا دخل؟» */
  function unitMix(sentence) {
    var w = words(sentence);
    var noun = w.filter(function (x) {
      var bare = x.replace(/[^\u0621-\u064A]/g, '');
      return STOCK_FLOW.some(function (s0) { return bare.indexOf(s0) === 0; });
    })[0];
    if (!noun) return null;
    if (!PERIOD.test(sentence)) return null;
    if (PCT.test(sentence)) return null;
    return {
      type: 'unit', priority: 3, figure: '',
      quote: noun,
      question: '«' + noun + '» مبلغ ولا دخل؟',
      why: 'نفس الكلمة بتتقال على الفلوس اللي معاه وعلى اللي بيقبضه في الشهر'
    };
  }

  /* ٤) مقارنة من غير الطرف التاني: «المصاريف كانت أكتر» → ««…» أكتر من إيه؟» */
  var CMP = /(أكتر|اكتر|أكثر|أقل|اقل|أغلى|اغلى|أرخص|ارخص)/;
  function vagueCompare(sentence) {
    var m = CMP.exec(sentence);
    if (!m) return null;
    var after = sentence.slice(m.index + m[1].length);
    if (/^\s*(من|عن)\s+\S/.test(after)) return null;   /* فيه طرف تاني — مفيش غموض */
    var quote = cut(clauseOf(sentence, m.index), 6);
    return {
      type: 'compare', priority: 4, figure: '',
      quote: quote,
      question: '«' + quote + '» ' + m[1] + ' من إيه؟',
      why: 'بيقول أكتر أو أقل من غير ما يقول بالنسبة لإيه'
    };
  }

  /* ٤ب) نفي روتين: «مفيش متابعة» → ««مفيش متابعة» مفيش خالص، ولا أحيانًا؟» */
  var NEG = /(مفيش|مش\s+فيه|مش\s+موجود|مفيش\s+حد)\s+([\u0621-\u064A]{3,}(?:\s+[\u0621-\u064A]{3,})?)/;
  function bareNegation(sentence) {
    var m = NEG.exec(sentence);
    if (!m) return null;
    var quote = clean(m[0]);
    return {
      type: 'never', priority: 2, figure: '',
      quote: quote,
      question: '«' + quote + '» مفيش خالص، ولا أحيانًا؟',
      why: 'النفي في كلامه مابيقولش نفي كامل ولا مرة ورا مرة'
    };
  }

  /* ٥) رقم من غير فترة: «آخر رقم ده جبته من شغلي» → ««آخر رقم» ده لشهر واحد؟» */
  var FIGREF = /((?:آخر|اخر)\s+رقم|الرقم\s+ده|المبلغ\s+ده)/;
  function bareFigure(sentence) {
    var m = FIGREF.exec(sentence);
    if (!m) return null;
    if (PCT.test(sentence) || PERIOD.test(sentence)) return null;
    var quote = clean(m[1]);
    return {
      type: 'period', priority: 5, figure: '',
      quote: quote,
      question: '«' + quote + '» ده لشهر واحد؟',
      why: 'الرقم من غير فترة: مش معروف على شهر ولا على سنة'
    };
  }

  function bestInSentence(s, allText) {
    var cands = [ratio(s, allText), vagueCause(s), bareNegation(s), unitMix(s), vagueCompare(s), bareFigure(s)]
      .filter(Boolean);
    if (!cands.length) return null;
    cands.sort(function (a, b) { return a.priority - b.priority; });
    return cands[0];
  }

  /* build: بياخد كلام العميل (texts) وبيرجّع لحد ٣ أسئلة، كل واحد على جملة.
     الشرط اللي مفيش سؤال بيعده: السؤال أقصر من الجملة اللي بيرد عليها. */
  function build(input) {
    var o = input || {};
    var texts = Array.isArray(o.texts) ? o.texts : (o.text ? [o.text] : []);
    texts = texts.map(clean).filter(Boolean);
    var asked = {};
    (o.asked || []).forEach(function (t) { asked[clean(t)] = 1; });
    var all = texts.join(' . ');
    var out = [], usedType = {};

    texts.forEach(function (t, ti) {
      sentences(t).forEach(function (s, si) {
        var c = bestInSentence(s, all);
        if (!c) return;
        if (len(c.question) >= len(s)) return;        /* مش أقصر من الجملة → مش سؤال */
        if (asked[clean(c.question)]) return;         /* اتسأل قبل كده */
        if (usedType[c.type]) return;                 /* نوع واحد لكل سؤال */
        usedType[c.type] = true;
        var dim = dimOf(s);
        out.push({
          dim: dim, dimName: dim ? DIM_NAMES[dim] : '', type: c.type,
          quote: c.quote, figure: c.figure, sentence: s,
          question: c.question, text: c.question, why: c.why,
          method: 'غموض في جملة العميل', at: [ti, si]
        });
      });
    });

    /* الأقوى الأول: نسبة قبل سبب قبل نفي قبل اسم ملتبس، وبعدهم ترتيب الكلام */
    var PRI = { ratio: 1, cause: 2, never: 2, unit: 3, compare: 4, period: 5 };
    out.sort(function (a, b) {
      var d = (PRI[a.type] || 9) - (PRI[b.type] || 9);
      if (d !== 0) return d;
      if (a.at[0] !== b.at[0]) return a.at[0] - b.at[0];
      return a.at[1] - b.at[1];
    });
    return out.slice(0, MAX);
  }

  /* شرط القبول لأي سؤال جاي من بره (موديل مثلاً): لازم يشاور على كلام العميل، ويبقى أقصر من جملته */
  function accepts(question, sentence) {
    var q = clean(question), s = clean(sentence);
    if (!q || !s) return false;
    if (q.indexOf('؟') < 0 && q.indexOf('?') < 0) return false;
    if (len(q) >= len(s)) return false;
    if (q.indexOf('«') < 0) return false;
    return true;
  }

  return {
    VERSION: VERSION, MAX: MAX, COSTS: COSTS,
    build: build, accepts: accepts, sentences: sentences, dimOf: dimOf, DIM_NAMES: DIM_NAMES
  };
})();
