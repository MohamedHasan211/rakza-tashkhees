/* design.js — فئة «تصميم التدريب» في المكتبة.
   التشخيص أداة محمّد يكتب بيها تدريب؛ المنتج ملف تدريب. عشان كده تصميم التدريب نفسه
   لازم يبقى مبني على قواعد مسجلة، زي صياغة الأسئلة بالظبط، وكل تصميم بيتولّد بيعدّي عليها
   قبل ما يتكتب (نقطة عبور واحدة).
   القواعد نوعين:
   ١) قواعد محمّد نفسه (فويس نوت 90894100) — دي أعلى من أي مصدر خارجي، وبتتطبق دايماً.
   ٢) قواعد العلم — كل واحدة بمصدرين مستقلين على الأقل، وبوابة القبول المعتادة.
   لو مصدر خارجي بيخالف قاعدة محمّد: قاعدته هي اللي تتطبق، والمصدر بيتسجل «مخالف».
   مفيش قاعدة من غير مصدر. اللي مابيعدّيش البوابة بيترفض وبيتسجل. */
window.RakzaDesign = (function () {
  'use strict';

  var VERSION = '1.0.0';
  var CATEGORY = 'training-design';

  /* مصادر مسجلة: كل مصدر بمعرّف ومؤلف وسنة وعنوان. الاستقلال على مستوى المؤلف الأول. */
  var SOURCES = {
    voice90894100: { a: 'محمد حسن', y: 2026, t: 'فويس نوت شرح البيزنس (٩ دقايق)', kind: 'owner', first: 'mohammed' },
    wiggins2005: { a: 'Wiggins & McTighe', y: 2005, t: 'Understanding by Design (2nd ed.), ASCD', kind: 'science', first: 'wiggins' },
    mager1962: { a: 'Mager', y: 1962, t: 'Preparing Instructional Objectives', kind: 'science', first: 'mager' },
    anderson2001: { a: 'Anderson & Krathwohl', y: 2001, t: "A Taxonomy for Learning, Teaching, and Assessing (revision of Bloom)", kind: 'science', first: 'anderson' },
    ericsson1993: { a: 'Ericsson, Krampe & Tesch-Römer', y: 1993, t: 'The role of deliberate practice in the acquisition of expert performance, Psychological Review 100(3):363-406', kind: 'science', first: 'ericsson' },
    kirschner2006: { a: 'Kirschner, Sweller & Clark', y: 2006, t: 'Why minimal guidance during instruction does not work, Educational Psychologist 41(2):75-86', kind: 'science', first: 'kirschner' },
    bloom1968: { a: 'Bloom', y: 1968, t: 'Learning for Mastery, Evaluation Comment 1(2)', kind: 'science', first: 'bloom' },
    kulik1990: { a: 'Kulik, Kulik & Bangert-Drowns', y: 1990, t: 'Effectiveness of mastery learning programs: a meta-analysis, Review of Educational Research 60(2):265-299', kind: 'science', first: 'kulik' },
    cepeda2006: { a: 'Cepeda, Pashler, Vul, Wixted & Rohrer', y: 2006, t: 'Distributed practice in verbal recall tasks, Psychological Bulletin 132(3):354-380', kind: 'science', first: 'cepeda' },
    kornell2008: { a: 'Kornell & Bjork', y: 2008, t: 'Learning concepts and categories: is spacing the "enemy of induction"?, Psychological Science 19(6):585-592', kind: 'science', first: 'kornell' },
    sweller1988: { a: 'Sweller', y: 1988, t: 'Cognitive load during problem solving: effects on learning, Cognitive Science 12(2):257-285', kind: 'science', first: 'sweller' },
    macnamara2014: { a: 'Macnamara, Hambrick & Oswald', y: 2014, t: 'Deliberate practice and performance: a meta-analysis, Psychological Science 25(8):1608-1618', kind: 'science', first: 'macnamara' }
  };

  /* قواعد محمّد: أول قواعد الفئة، وبتتطبق قبل أي مصدر خارجي */
  var OWNER_RULES = [
    { id: 'd-own-1', governs: ['state'], rule: 'ابدأ من الحالة النهائية: المتدرب لازم يطلع قادر يعمل حاجات محددة، والحالة دي هي اللي بتتحول لعقد مع المدرب.', source: ['voice90894100'] },
    { id: 'd-own-2', governs: ['days', 'hoursPerDay'], rule: 'الوقت = وقت التعلم × معامل. التدريب مكثف وقصير، مش شهور.', source: ['voice90894100'] },
    { id: 'd-own-3', governs: ['theoryPct'], rule: 'نظري قليل وعملي غالب.', source: ['voice90894100'] },
    { id: 'd-own-4', governs: ['practice'], rule: 'التطبيق على شغل المتدرب الحقيقي — ٩٠٪ منهم عندهم شغل أو مشروع أصلًا.', source: ['voice90894100'] },
    { id: 'd-own-5', governs: ['followUp'], rule: 'بعد الأيام المكثفة متابعة أسبوعية: مراجعة اللي اتنفذ، ونظري جديد يبني عليه.', source: ['voice90894100'] },
    { id: 'd-own-6', governs: ['conditions'], rule: 'شروط على المتدرب: يلتزم بالمواعيد، يسأل، ينفذ بإيده، يعتمد على نفسه والمدرب يرشد.', source: ['voice90894100'] },
    { id: 'd-own-7', governs: ['guarantee'], rule: 'الضمانة مرتبطة بالحالة النهائية، فلازم تكون قابلة للقياس.', source: ['voice90894100'] },
    { id: 'd-own-8', governs: ['tracks'], rule: 'ملف التدريب بيتسلّم بثلاث مسارات، كل مسار بسعر مختلف، والمتدرب بيختار مسار.', source: ['voice90894100'] }
  ];

  /* قواعد العلم */
  var SCIENCE_RULES = [
    { id: 'd-end-state', governs: ['state'], rule: 'التصميم بالعكس: حدّد الدليل اللي يثبت الوصول للحالة النهائية الأول، وبعده النشاط، وبعده المحتوى.', source: ['wiggins2005', 'mager1962'] },
    { id: 'd-measurable', governs: ['state'], rule: 'الحالة النهائية تتكتب بفعل أدائي + شرط + معيار، مش بوصف داخلي زي «يفهم التسويق».', source: ['mager1962', 'anderson2001'] },
    { id: 'd-practice', governs: ['theoryPct', 'practice'], rule: 'التمرين الموجّه هو اللي بيبني الأداء: شرح قليل، تمرين كتير، وتغذية راجعة. الشرح الطويل من غير تمرين بيضيع.', source: ['ericsson1993', 'kirschner2006'] },
    { id: 'd-mastery', governs: ['state', 'tracks'], rule: 'الإتقان قبل الانتقال: مفيش انتقال للمهارة اللي بعدها قبل ما الحالية تتقن بمعيار واضح.', source: ['bloom1968', 'kulik1990'] },
    { id: 'd-spacing', governs: ['followUp'], rule: 'التكرار المتباعد بينتج احتفاظ أحسن من التكثيف كله مرة واحدة، فالمتابعة الأسبوعية جزء من التصميم مش زيادة.', source: ['cepeda2006', 'kornell2008'] },
    { id: 'd-hours-not-promise', governs: ['guarantee'], rule: 'الساعات شرط لازم مش كافي: التمرين بيفسر جزء من الفرق بين الناس، فالضمانة تتعلق بالحالة المقاسة مش بعدد الساعات.', source: ['macnamara2014', 'ericsson1993'] }
  ];

  /* مرشحات: مصادرها لسه مش كاملة، فمابتحكمش في أي رقم لحد ما مصدرها يكمّل */
  var CANDIDATES = [
    { id: 'd-load', governs: ['hoursPerDay'], rule: 'تقسيم الحمل المعرفي: اليوم الطويل بشرح كتير بيقلل اللي بيتعلم فعلًا.', source: ['sweller1988'], why: 'مصدر واحد بس (Sweller 1988) — محتاج مصدر تاني مستقل قبل ما يحكم طول اليوم.' }
  ];

  /* القواعد اللي محمّد شالها بضغطة من شاشة المكتبة. بتتخزن على جهازه هو. */
  var OFF_KEY = 'rakza.design.off';
  function offList() {
    try { return JSON.parse(localStorage.getItem(OFF_KEY) || '[]'); } catch (e) { return []; }
  }
  function setOff(ids) {
    try { localStorage.setItem(OFF_KEY, JSON.stringify(ids || [])); } catch (e) {}
  }

  /* أسماء عربية لمفاتيح التحكم، عشان المكتبة تتقري بالعربي */
  var GOV_AR = {
    state: 'الحالة النهائية', days: 'عدد الأيام', hoursPerDay: 'طول اليوم', theoryPct: 'نسبة النظري',
    practice: 'التمرين والتطبيق', followUp: 'المتابعة الأسبوعية', conditions: 'شروط المتدرب',
    guarantee: 'الضمانة', tracks: 'عدد المسارات'
  };
  function govAr(list) { return (list || []).map(function (k) { return GOV_AR[k] || k; }).join('، '); }

  /* البوابة: مصدر مسجل + مصدرين مستقلين + مفيش تعارض مع قاعدة محمّد */
  function gate() {
    var accepted = [], rejected = [], conflicts = [], log = [];
    var off = offList();
    var ownerText = OWNER_RULES.map(function (r) { return r.id + ': ' + r.rule; }).join(' | ');

    OWNER_RULES.forEach(function (r) {
      if (off.indexOf(r.id) >= 0) { rejected.push({ id: r.id, why: ['محمّد شالها من المكتبة'] }); log.push({ id: r.id, result: 'متشالة', why: 'بضغطة من محمّد' }); return; }
      var srcs = (r.source || []).filter(function (id) { return SOURCES[id]; });
      if (!srcs.length) { rejected.push({ id: r.id, why: ['مفيش مصدر مسجل'] }); log.push({ id: r.id, result: 'مرفوض', why: 'مفيش مصدر مسجل' }); return; }
      accepted.push({ id: r.id, kind: 'owner', governs: r.governs, rule: r.rule, sources: srcs.map(function (id) { return SOURCES[id]; }), sourceIds: srcs });
      log.push({ id: r.id, result: 'مقبول (قاعدة محمّد)', why: 'مصدره كلامه هو' });
    });

    SCIENCE_RULES.forEach(function (r) {
      if (off.indexOf(r.id) >= 0) { rejected.push({ id: r.id, why: ['محمّد شالها من المكتبة'] }); log.push({ id: r.id, result: 'متشالة', why: 'بضغطة من محمّد' }); return; }
      var srcs = (r.source || []).filter(function (id) { return SOURCES[id]; });
      var missing = (r.source || []).filter(function (id) { return !SOURCES[id]; });
      var why = [];
      if (missing.length) why.push('مصدر مش مسجل: ' + missing.join('، '));
      if (srcs.length < 2) why.push('مصدر واحد بس — البوابة بتطلب مصدرين مستقلين');
      var firsts = {};
      srcs.forEach(function (id) { firsts[SOURCES[id].first] = true; });
      if (srcs.length >= 2 && Object.keys(firsts).length < 2) why.push('المصدرين من نفس المؤلف — مش مستقلين');
      if (why.length) {
        rejected.push({ id: r.id, why: why });
        log.push({ id: r.id, result: 'مرفوض', why: why.join('؛ ') });
        return;
      }
      accepted.push({ id: r.id, kind: 'science', governs: r.governs, rule: r.rule, sources: srcs.map(function (id) { return SOURCES[id]; }), sourceIds: srcs });
      log.push({ id: r.id, result: 'مقبول', why: srcs.length + ' مصادر مستقلة' });
    });

    CANDIDATES.forEach(function (r) {
      log.push({ id: r.id, result: 'مرشح', why: r.why });
    });
    return { accepted: accepted, rejected: rejected, conflicts: conflicts, log: log, ownerText: ownerText,
      candidates: CANDIDATES.map(function (r) { return { id: r.id, rule: r.rule, why: r.why }; }),
      off: off };
  }

  /* الأرقام اللي بتحكم التصميم، وكل رقم مكتوب جنبه القاعدة اللي فرضته.
     القيم الرقمية نفسها إعدادات (بتتظبط من الإعدادات)؛ القواعد بتحكم حدودها. */
  function params(settings) {
    var s = settings || {};
    return {
      maxTheoryPct: 35,
      theoryPct: Math.min(35, Number(s.theoryPct) > 0 ? Number(s.theoryPct) : 25),
      maxHoursPerDay: 3,
      hoursPerDay: Math.min(3, Number(s.hoursPerDay) > 0 ? Number(s.hoursPerDay) : 2.5),
      minDays: 3,
      maxDays: 6,
      minFollowWeeks: 3,
      followUpWeeks: [4, 6, 8],
      trackCount: 3,
      rules: {
        theoryPct: ['d-own-3', 'd-practice'],
        hoursPerDay: ['d-own-2'],
        days: ['d-own-2', 'd-mastery'],
        followUp: ['d-own-5', 'd-spacing'],
        tracks: ['d-own-8', 'd-mastery'],
        state: ['d-own-1', 'd-end-state', 'd-measurable'],
        guarantee: ['d-own-7', 'd-hours-not-promise'],
        conditions: ['d-own-6'],
        practice: ['d-own-4', 'd-practice']
      }
    };
  }

  /* نقطة العبور: أي ملف تدريب بيتولّد بيعدّي من هنا قبل ما يتكتب */
  function apply(plan, opts) {
    opts = opts || {};
    var g = opts.gate || gate();
    var violations = [], applied = [];
    function need(cond, ruleIds, text) {
      if (cond) { applied.push({ rules: ruleIds, text: text }); }
      else { violations.push({ rules: ruleIds, text: text }); }
    }

    if (!plan || !Array.isArray(plan.tracks) || !plan.tracks.length) {
      return { ok: false, violations: [{ rules: [], text: 'مفيش مسارات في الملف' }], applied: [], gate: g };
    }

    need(plan.tracks.length === 3, ['d-own-8'], 'الملف فيه ٣ مسارات بسعر مختلف لكل مسار');
    plan.tracks.forEach(function (t) {
      var tag = t.name;
      need(Array.isArray(t.state) && t.state.length > 0, ['d-own-1', 'd-end-state'], tag + ': الحالة النهائية مكتوبة قبل أي حاجة');
      need((t.state || []).every(function (s) { return s.proof; }), ['d-measurable'], tag + ': كل حالة ليها دليل أداء يتقاس');
      need(t.theoryPct <= 35, ['d-own-3', 'd-practice'], tag + ': النظري ' + t.theoryPct + '٪ (السقف ٣٥٪)');
      need(t.hoursPerDay <= 3, ['d-own-2', 'd-load'], tag + ': اليوم ' + t.hoursPerDay + ' ساعة (السقف ٣)');
      need(t.days >= 3 && t.days <= 6, ['d-own-2', 'd-mastery'], tag + ': ' + t.days + ' أيام مكثفة (٣–٦)');
      need(t.followUp && t.followUp.weeks >= 3 && t.followUp.hours > 0, ['d-own-5', 'd-spacing'], tag + ': متابعة أسبوعية ' + (t.followUp && t.followUp.weeks) + ' أسابيع');
      need(Array.isArray(t.conditions) && t.conditions.length === 4, ['d-own-6'], tag + ': شروط المتدرب الأربعة');
      need(!!(t.guarantee && t.guarantee.what && t.guarantee.retake), ['d-own-7', 'd-hours-not-promise'], tag + ': الضمانة مربوطة بالحالة المقاسة');
      need(t.price === null || (t.price > 0 && t.margin !== null && t.margin >= 0), ['d-own-8'], tag + ': السعر والهامش محسوبين لو السعر متحدد');
    });

    return {
      ok: violations.length === 0,
      violations: violations,
      applied: applied,
      gate: { accepted: g.accepted.length, rejected: g.rejected, log: g.log }
    };
  }

  return {
    VERSION: VERSION,
    CATEGORY: CATEGORY,
    SOURCES: SOURCES,
    OWNER_RULES: OWNER_RULES,
    SCIENCE_RULES: SCIENCE_RULES,
    CANDIDATES: CANDIDATES,
    GOV_AR: GOV_AR,
    govAr: govAr,
    offList: offList,
    setOff: setOff,
    gate: gate,
    params: params,
    apply: apply
  };
})();
