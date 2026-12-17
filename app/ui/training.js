/* training.js — قالب الجلسة ومولّد الخطة.
   القاعدة: التمرين على شغل العميل الحقيقي هو على الأقل نص الجلسة، أي كانت مدتها.
   مدة الجلسة مش ثابتة: بتتظبط على وقته هو. والخطة بتتحسب من أربع مدخلات:
   الفجوة × الوقت المتاح في الأسبوع × الموعد اللي عايز النتيجة فيه. (مفيش ميزانية: الفلوس مش في الفورم.)
   لما الأربعة يتعارضوا، البرنامج بيوري الحساب والاختيار لصاحب الشغل، مش بيقرر عنه. */
window.RakzaTraining = (function () {
  'use strict';

  var VERSION = '1.0.0';
  var DEFAULT_MINUTES = 120;
  var MIN_MINUTES = 45;

  /* مدخلات كتلة السياق: الإجابة ← الرقم اللي بنحسب بيه */
  var MAP = {
    hours: {
      'أقل من ساعتين': 1.5, '٢ – ٤ ساعات': 3, '٤ – ٦ ساعات': 5, 'أكثر من ٦ ساعات': 8
    },
    session: {
      '٦٠ دقيقة': 60, '٩٠ دقيقة': 90, '١٢٠ دقيقة': 120, '١٨٠ دقيقة': 180, 'حسب اللي يتفق': DEFAULT_MINUTES
    },
    deadline: {
      'أسبوعين': 2, '٣ أسابيع': 3, 'شهر': 4, 'شهرين': 8, 'مش محدد': null
    },
    budget: {
      'أقل من ١٠ آلاف جنيه': 10000, '١٠ – ٢٠ ألف': 20000, '٢٠ – ٤٠ ألف': 40000, 'أكثر من ٤٠ ألف': 60000, 'مش محدد': null
    }
  };

  var DIM_AR = { offer: 'المنتج والسعر', team: 'الفريق', process: 'طريقة البيع', problem: 'المشكلة', money: 'الأرقام', buyer: 'العميل وقراره' };
  function dimAr(d) { return DIM_AR[d] || d; }

  function round5(x) { return Math.max(5, Math.round(x / 5) * 5); }

  /* أرقام وصيغ عربية مقروءة */
  function arN(n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }
  function weeksTxt(n) {
    n = Math.round(n * 10) / 10;
    if (n === 2) return 'أسبوعين';
    if (n <= 10) return arN(n) + ' أسابيع';
    return arN(n) + ' أسبوع';
  }
  function hoursTxt(n) {
    if (n === 1.5) return 'ساعة ونص';
    if (n === 2) return 'ساعتين';
    if (n <= 10) return arN(n) + ' ساعات';
    return arN(n) + ' ساعة';
  }
  function sessTxt(n) {
    if (n === 2) return 'جلستين';
    if (n <= 10) return arN(n) + ' جلسات';
    return arN(n) + ' جلسة';
  }
  function gapTxt(n) {
    if (n === 2) return 'أهم فجوتين';
    if (n <= 10) return 'أهم ' + arN(n) + ' فجوات';
    return 'أهم ' + arN(n) + ' فجوة';
  }

  /* تقسيم الجلسة: التمرين نص المدة أو أكتر، والباقي بيتوزع بنفس نسب القالب الأصلي
     (مراجعة ٢٠٪، شرح ٢٧٪، بريك ٢٠٪، تسليم الباقي) من الجزء اللي مش تمرين. */
  function splitBlocks(minutes) {
    minutes = Math.max(MIN_MINUTES, round5(minutes || DEFAULT_MINUTES));
    var practice = Math.ceil(minutes / 2);
    if (practice % 5) practice += 5 - (practice % 5);
    var rest = minutes - practice;
    var review = round5(rest * 0.20);
    var teach = round5(rest * 0.27);
    var breaks = Math.max(5, round5(rest * 0.20));
    var handoff = rest - review - teach - breaks;
    if (handoff < 5) { teach = Math.max(5, teach - 5); handoff = rest - review - teach - breaks; }

    var blocks = [
      { id: 'review', kind: 'review', label: 'مراجعة واجب الأسبوع اللي فات', min: review },
      { id: 'teach', kind: 'teach', label: 'شرح قصير ومثال', min: teach }
    ];
    if (minutes >= 90) {
      var b = Math.round(breaks / 2 / 5) * 5;
      blocks.push({ id: 'break1', kind: 'break', label: 'بريك', min: b });
      blocks.push({ id: 'practice', kind: 'practice', label: 'تمرين على حالته الحقيقية', min: practice });
      blocks.push({ id: 'break2', kind: 'break', label: 'بريك', min: breaks - b });
    } else {
      blocks.push({ id: 'break1', kind: 'break', label: 'بريك', min: breaks });
      blocks.push({ id: 'practice', kind: 'practice', label: 'تمرين على حالته الحقيقية', min: practice });
    }
    blocks.push({ id: 'handoff', kind: 'handoff', label: 'تسليم الواجب وخطة الأسبوع', min: handoff });

    return {
      minutes: minutes,
      blocks: blocks,
      practice: practice,
      practiceShare: Math.round((practice / minutes) * 100),
      total: blocks.reduce(function (s, x) { return s + x.min; }, 0)
    };
  }

  /* الكفاءة اللي بتتدرب، والتمرين اللي بيتنفذ على شغله هو */
  var COMP = {
    offer: {
      name: 'يعرض قيمته في جملة',
      drill: 'يكتب جملة قيمته (مشكلة العميل + الفرق + دليل) ويقولها في مكالمة حقيقية قدامي.',
      homework: 'يقول الجملة في ٣ مكالمات، ويكتب رد العميل بالحرف.',
      source: 'rackham1988'
    },
    team: {
      name: 'يشتغل من غير ما يكون هو كل حاجة',
      drill: 'ياخد صفقة شغالة ويكتب خطواتها: إيه اللي هو بيعمله بنفسه، وإيه اللي ينفع يتكتب ويتمشي من غيره.',
      homework: 'يمشي صفقة واحدة بالخطوات المكتوبة، ويكتب فين اتوقف لما حاجة كانت معتمدة عليه هو بس.',
      source: 'jordan2012'
    },
    process: {
      name: 'يمشي صفقة بخطوات',
      drill: 'يرسم مسار الصفقة من أول تاتش للفلوس، ويحدد خطوة واحدة بتتوه.',
      homework: 'يمشي صفقة واحدة بالمسار المكتوب، ويسجل فين وقف.',
      source: 'jordan2012'
    },
    problem: {
      name: 'يوصل لمشكلة العميل',
      drill: 'مكالمة استكشاف حقيقية: أسئلة مشكلة قبل أي كلام عن السعر.',
      homework: '٣ مكالمات استكشاف، ويكتب المشكلة بكلام العميل نفسه.',
      source: 'rackham1988'
    },
    money: {
      name: 'يعرف أرقامه',
      drill: 'يحسب هامش صفقة واحدة وطولها ونسبة الفوز من دفاتره.',
      homework: 'يبدأ يسجل ٣ أرقام لكل صفقة من الأسبوع ده.',
      source: 'jordan2012'
    },
    buyer: {
      name: 'يعرف مين بياخد القرار',
      drill: 'ياخد صفقة ويحدد: مين بياخد القرار، ومين بيقول لأ، وإيه اللي محتاجه كل واحد.',
      homework: 'يسأل السؤال ده في كل مكالمة الأسبوع ده.',
      source: 'dixon2011'
    }
  };

  function srcLabel(id) {
    if (!id) return '';
    if (id.indexOf('book:') === 0) return bookLabel(id.slice(5));
    try {
      if (window.RakzaLib && window.RakzaLib.src) return window.RakzaLib.src(id);
    } catch (e) { /* noop */ }
    return '';
  }

  /* ---------------- كتاب صاحب الشغل كمصدر ----------------
     الكتاب مصدر تمارين وترتيب مواضيع ومصطلحاته هو. مش مصدر قياس ولا أرقام سوق،
     وده مكتوب في كل مكان بيستعمل فيه. كل تمرين لازم يقول الفصل اللي جه منه. */
  var BOOK = null;

  function bookLabel(ref) {
    var n = arN(ref);
    if (!BOOK) return 'من كتابه — فصل ' + n;
    var ch = (BOOK.chapters || []).filter(function (c) { return String(c.n) === String(ref); })[0];
    return 'من كتابه — فصل ' + n + (ch && ch.title ? ': ' + ch.title : '');
  }

  function setBook(book) {
    BOOK = (book && Array.isArray(book.chapters)) ? book : null;
    return BOOK;
  }

  function book() { return BOOK; }

  function bookChapters() { return BOOK ? (BOOK.chapters || []) : []; }

  /* تمارين الكتاب لبعد معين، مرتبة بترتيب الفصول */
  function exercisesFor(dim) {
    if (!BOOK) return [];
    var out = [];
    bookChapters().forEach(function (c) {
      var dims = c.dims || [];
      if (dims.indexOf(dim) < 0) return;
      (c.exercises || []).forEach(function (ex) {
        out.push({ chapter: c.n, chapterTitle: c.title || '', task: ex.task, why: ex.why || '', terms: c.terms || [] });
      });
    });
    return out;
  }

  /* تحقق من ملف الكتاب قبل ما يتخزن */
  function validateBook(obj) {
    var problems = [];
    if (!obj || typeof obj !== 'object') return { ok: false, problems: ['الملف مش JSON صالح'] };
    if (!Array.isArray(obj.chapters)) return { ok: false, problems: ['مفيش chapters في الملف'] };
    obj.chapters.forEach(function (c, i) {
      if (c.n === undefined || c.n === null) problems.push('فصل رقم ' + (i + 1) + ': مفيش رقم فصل');
      if (!c.title) problems.push('فصل ' + (c.n || i + 1) + ': مفيش عنوان');
      if (!Array.isArray(c.exercises) || !c.exercises.length) {
        if (!Array.isArray(c.terms) || !c.terms.length) problems.push('فصل ' + (c.n || i + 1) + ': مفيش تمرين ولا مصطلحات');
      }
      (c.exercises || []).forEach(function (ex, j) {
        if (!ex.task) problems.push('فصل ' + (c.n || i + 1) + ' تمرين ' + (j + 1) + ': مفيش نص التمرين');
      });
    });
    return { ok: problems.length === 0, problems: problems.slice(0, 10), chapters: obj.chapters.length };
  }

  function num(map, answer, dflt) {
    if (answer === undefined || answer === null || answer === '') return dflt;
    var v = MAP[map][answer];
    return v === undefined ? dflt : v;
  }

  /* المدخلات الأربعة من إجابات كتلة السياق، وأي واحد ناقص بيبان في notes */
  function readContext(answers, opts) {
    answers = answers || {};
    opts = opts || {};
    var hours = num('hours', answers.c_hours_week, null);
    var sessionMinutes = num('session', answers.c_session_len, opts.sessionMinutes || DEFAULT_MINUTES);
    var deadlineWeeks = num('deadline', answers.c_deadline, null);
    /* إجابات المتابعة أحدث من الفورم: لو قال ساعاته أو موعده في فويس نوت متابعة، بنستخدم الأحدث
       والقديم بيفضل محفوظ كدليل «قبل». المصدر بيتكتب في التتبّع. */
    var followUsed = {};
    var fl = opts.follow || null;
    if (fl && fl.hours !== null && fl.hours !== undefined) { hours = fl.hours; followUsed.hours = true; }
    if (fl && fl.deadline !== null && fl.deadline !== undefined) { deadlineWeeks = fl.deadline; followUsed.deadline = true; }
    var budget = null;   /* مفيش سؤال ميزانية في الفورم — السعر بيتقال في التقرير والكلام، مش في التشخيص */
    var pricePerSession = opts.pricePerSession || null;
    var missing = [];
    if (hours === null) missing.push('الساعات المتاحة في الأسبوع');
    if (deadlineWeeks === null) missing.push('الموعد اللي عايز النتيجة فيه');
    return {
      hoursWeek: hours,
      sessionMinutes: sessionMinutes,
      deadlineWeeks: deadlineWeeks,
      budget: budget,
      pricePerSession: pricePerSession,
      timeOfDay: answers.c_time_of_day || null,
      mode: 'أونلاين',   /* التدريب أونلاين دايماً — مفيش سؤال حضور في الفورم */
      people: 'أنا لوحدي',   /* التدريب فردي: واحد بس، مفيش سؤال حضور */
      missing: missing,
      followUsed: followUsed,
      raw: {
        hours: answers.c_hours_week || null,
        session: answers.c_session_len || null,
        deadline: answers.c_deadline || null,
        budget: null
      }
    };
  }

  /* الخطة: العدد والسعر من النواة الحسابية (app/ui/core.js) على مؤشرات القدرات اللي اتقاست.
     البرنامج مابيعدّش جلسات بنفسه: بياخد اللي النواة طلعته، وبيكتبه بالتمرين والواجب من مكتبته.
     لو مفيش قياس، مفيش عدد — الحالة بتتقال، ومابيتحطّش رقم بديل. */
  function buildPlan(analysis, answersOrCtx, opts) {
    opts = opts || {};
    var R = analysis || { verdicts: [], dims: [] };
    var ctx = (answersOrCtx && answersOrCtx.hoursWeek !== undefined)
      ? answersOrCtx
      : readContext(answersOrCtx, opts);

    /* النواة: هي اللي بتحسب الدرجة والهدف والفجوة والساعات والعدد والسعر.
       البرنامج بيبني مدخلاتها من القياس المحفوظ على العميل، وبيرجّع ناتجها زي ما هو. */
    var CAP = (typeof window !== 'undefined' && window.RakzaCapability) ? window.RakzaCapability : null;

    /* مدة الجلسة: من إجابته لو قالها، وإلا من إعدادات النواة المكتوبة. نفس الرقم بيروح
       لتقسيم الجلسة وللحساب، عشان مايبقاش فيه رقمين مختلفين لنفس الحاجة على الشاشة. */
    var sessionMinutes = (ctx.raw && ctx.raw.session) ? ctx.sessionMinutes
      : (CAP ? CAP.DEFAULTS.sessionMinutes : DEFAULT_MINUTES);
    var split = splitBlocks(sessionMinutes);
    var testPct = opts.testPct || null;

    /* القياس: خط الأساس (أول اختبار) وإعادة الاختبار (آخر اختبار)، لكل محور لوحده */
    var basePct = opts.baselinePct || null;
    var retestPct = opts.retestPct || null;
    function measureFor(dim) {
      var before = (basePct && basePct[dim] !== undefined && basePct[dim] !== null) ? basePct[dim] : null;
      var after = (retestPct && retestPct[dim] !== undefined && retestPct[dim] !== null) ? retestPct[dim] : null;
      return {
        dim: dim,
        before: before,
        after: after,
        label: before === null ? 'مفيش قياس قبل لسه: محتاج اختبار خط أساس للمحور ده'
          : (after === null ? 'قبل: ' + arN(before) + '٪ · بعد: لسه — إعادة الاختبار بعد التدريب'
            : 'قبل: ' + arN(before) + '٪ · بعد: ' + arN(after) + '٪ · الفرق: ' + arN(after - before) + ' نقطة')
      };
    }

    /* المحوّل: لو مفيش سجل قياس مكتوب بإيد، بنبنيه من التشخيص (أحكام + اختبار + مرصد).
       السجل المحسوب معلَّم `computedFrom: 'diagnosis'` عشان يبان إنه محسوب مش مكتوب. */
    var capRec = opts.capability || ctx.capability
      || ((CAP && CAP.fromDiagnosis) ? CAP.fromDiagnosis((R && R.verdicts) || [], opts.testPct || null, (R && R.marsad) || null) : null);
    var cap = null;
    var capWhy = null;
    if (!CAP) capWhy = 'no_core';
    else if (!capRec) capWhy = 'no_measurement';
    else {
      /* مدة الجلسة وساعات الأسبوع بيدخلوا النواة لو هو قالهم (فورم أو متابعة).
         لو ماقلهمش، النواة بتشيل إعداداتها المكتوبة — مفيش افتراضي من عندنا بيدخل الحساب. */
      var fromForm = (ctx.raw && (ctx.raw.session || ctx.raw.hours)) || (ctx.followUsed && ctx.followUsed.hours) || null;
      cap = CAP.compute(capRec, {
        sessionMinutes: sessionMinutes,
        weeklyHours: (fromForm && ctx.hoursWeek) ? ctx.hoursWeek : null
      });
      capWhy = cap.reason;
    }
    var totalSessions = (cap && cap.ok && cap.totalSessions !== null) ? cap.totalSessions : null;

    var sessions = [];
    if (totalSessions !== null) {
      (cap.units || []).forEach(function (u) {
        var c = COMP[u.dim] || null;
        var ex = exercisesFor(u.dim);
        var fromBook = ex.length > 0;
        var src = fromBook ? bookLabel(ex[0].chapter) : (c ? srcLabel(c.source) : null);
        for (var k = 1; k <= u.sessions; k++) {
          sessions.push({
            n: sessions.length + 1,
            of: u.sessions,
            dim: u.dim || u.id,
            capability: u.id,
            competency: u.name,
            evidence: true,
            why: 'فجوة ' + arN(u.gap) + ' نقطة (من ' + arN(u.score) + ' لـ ' + arN(u.target) + '): ' +
              arN(u.hours) + ' ساعة على منحنى التعلّم ÷ ' + arN(cap.cycleHours) + ' ساعة في الدورة = ' + sessTxt(u.sessions) + '.',
            source: src,
            basis: { rules: [], source: src || null, inference: !src },
            measure: measureFor(u.dim),
            drill: fromBook ? ex[0].task : (c ? c.drill : ''),
            homework: (fromBook && ex[1]) ? ex[1].task : (c ? c.homework : ''),
            fromBook: fromBook,
            minutes: split.minutes
          });
        }
      });
      /* جلسة الانتقال: حملة كاملة من أولها لآخرها، عشان الفرق يبان على شغل حقيقي */
      for (var t = 0; t < (cap.settings.transferSessions || 0); t++) {
        sessions.push({
          n: sessions.length + 1,
          dim: 'transfer',
          capability: 'transfer',
          competency: 'جلسة الانتقال',
          evidence: true,
          why: 'حملة كاملة من أولها لآخرها، وهو مش بينفّذ فيها حاجة — عشان الفرق يبان على شغل حقيقي مش على تمرين.',
          source: 'النواة: جلسة انتقال واحدة بعد ما القدرات توصل لهدفها.',
          basis: { rules: [], source: null, inference: false },
          measure: { dim: 'transfer', before: null, after: null, label: 'إعادة الاختبار هي القياس البعدي لكل المحاور' },
          drill: 'حملة جديدة كاملة، بنفس الورقة اللي اتدرب عليها.',
          homework: 'قياس ٣ أرقام: نسبة الفوز، طول الصفقة، الهامش.',
          minutes: split.minutes
        });
      }
    }

    var totalMinutes = totalSessions === null ? null : totalSessions * split.minutes;
    var weeklyMinutes = ctx.hoursWeek ? Math.round(ctx.hoursWeek * 60) : null;
    var weeksNeeded = (totalMinutes !== null && weeklyMinutes) ? Math.round((totalMinutes / weeklyMinutes) * 10) / 10 : null;
    var tradeoffs = [];

    /* تعارض الوقت مع الموعد */
    if (weeksNeeded !== null && ctx.deadlineWeeks) {
      if (weeksNeeded > ctx.deadlineWeeks) {
        var hoursNeeded = Math.ceil((totalMinutes / (ctx.deadlineWeeks * 60)) * 2) / 2;
        var sessionsFit = Math.floor((ctx.deadlineWeeks * weeklyMinutes) / split.minutes);
        var fit = sessionsFit > 0 ? sessionsFit : 1;
        tradeoffs.push({
          kind: 'deadline',
          text: 'بالوقت اللي قاله، الخطة بتاخد ' + weeksTxt(weeksNeeded) + '. وهو عايز النتيجة في ' + weeksTxt(ctx.deadlineWeeks) + '.',
          arithmetic: sessTxt(totalSessions) + ' × ' + arN(split.minutes) + ' دقيقة = ' + arN(totalMinutes) + ' دقيقة ÷ ' + hoursTxt(ctx.hoursWeek) + ' في الأسبوع (' + arN(weeklyMinutes) + ' دقيقة) = ' + weeksTxt(weeksNeeded) + '.',
          options: [
            'يزوّد الوقت لـ ' + hoursTxt(hoursNeeded) + ' في الأسبوع، ويخلص في ' + weeksTxt(ctx.deadlineWeeks) + '.',
            'نمد الموعد لـ ' + weeksTxt(weeksNeeded) + ' بنفس الوقت المتاح.',
            'العدد مش بيتقص من عندنا: العدد طالع من منحنى التعلّم على الفجوة. اللي يتغيّر هو الوقت اللي يتوفر.',
            'نقصّر الجلسة: التمرين مش بينزل عن نص المدة، فالشرح هو اللي بيتقص.'
          ]
        });
      }
    }

    /* سطور النواة: من إيه جت الأرقام، ولو مفيش رقم، ليه */
    var coreNotes = [];
    if (cap && cap.ok) {
      coreNotes.push('الحساب من النواة: منحنى تعلّم S(h) = M − (M − S₀)·e^(−h/τ)، τ = ' + arN(cap.settings.tau) +
        '، السقف ' + arN(cap.settings.ceiling) + '، والساعات الفعّالة في الدورة ' + arN(cap.cycleHours) +
        ' (جلسة ' + arN(cap.settings.sessionMinutes) + ' دقيقة، تطبيق ' + arN(cap.settings.weeklyHours) + ' ساعة في الأسبوع).');
      coreNotes.push('الهدف لكل قدرة بطريقة أنجوف: نسبة اللي واصلين لمستوى الهدف، وأرضية ' + arN(cap.settings.floor) + '.');
      if (cap.reliability && cap.reliability.ok) {
        coreNotes.push('ثبات المقياس: SD ' + arN(cap.reliability.sd) + ' · SEM ' + arN(cap.reliability.sem) +
          ' · فرق لازم يتعدى ' + arN(cap.reliability.threshold) + ' نقطة عشان يبقى تغيير مش ضجيج.');
      } else {
        coreNotes.push('ثبات المقياس مش محسوب: ' + CAP.why(cap.reliability && cap.reliability.reason));
      }
      if (cap.unmeasured && cap.unmeasured.length) {
        coreNotes.push('قدرات مش متقاسة (مش صفر): ' + cap.unmeasured.map(function (id) {
          var row = cap.rows.filter(function (x) { return x.id === id; })[0];
          return row ? row.name : id;
        }).join('، ') + ' — محتاجة قياس عشان تدخل الخطة.');
      }
      /* المصدر بيتقال صريح: السجل محسوب من التشخيص ولا مكتوب بإيد، وأنهي سطور من غير دليل */
      if (capRec && capRec.computedFrom === 'diagnosis') {
        coreNotes.push('سجل القياس محسوب من التشخيص (أحكام + اختبار + مرصد)، مش مكتوب بإيد.');
        var noEv = (cap.rows || []).filter(function (r) { return r.noAngoff; }).map(function (r) { return r.name; });
        if (noEv.length) {
          coreNotes.push('قدرات من غير بند مرصد مستقل على مؤشراتها (مفيش سقف، فمش محسوبة): ' + noEv.join('، ') +
            ' — محتاجة مصدر مستقل مربوط بالمؤشر عشان تتحسب.');
        }
        if (capRec.marsad && capRec.marsad.available === 0) coreNotes.push('مرصد: اتسأل ومالقاش مادة (available ٠) — مش إنه مااتسألش.');
      }
    } else {
      coreNotes.push('الخطة مش محسوبة: ' + (CAP ? CAP.why(capWhy) : 'النواة الحسابية مش محمّلة.'));
    }

    return {
      version: VERSION,
      sources: { form: true, follow: ctx.followUsed || {}, test: !!(testPct && Object.keys(testPct).length) },
      ctx: ctx,
      sessions: sessions,
      totalSessions: totalSessions,
      units: (cap && cap.ok) ? cap.units : [],
      price: (cap && cap.ok) ? cap.price : null,
      unitPrice: (cap && cap.ok) ? cap.unitPrice : null,
      priceReason: (cap && cap.ok) ? cap.priceReason : 'no_measurement',
      core: (cap && cap.ok) ? {
        cycleHours: cap.cycleHours, settings: cap.settings, tau: cap.settings.tau, ceiling: cap.settings.ceiling,
        reliability: cap.reliability, sdiff: cap.sdiff, threshold: cap.threshold, rows: cap.rows, reason: cap.reason
      } : { reason: capWhy },
      measures: sessions.filter(function (x) { return x.dim !== 'retest' && x.dim !== 'transfer'; }).map(function (x) { return x.measure; }),
      split: split,
      totalMinutes: totalMinutes,
      weeksNeeded: weeksNeeded,
      sessionsPerWeek: (weeksNeeded && totalSessions) ? Math.round((totalSessions / weeksNeeded) * 10) / 10 : null,
      tradeoffs: tradeoffs,
      feasible: tradeoffs.filter(function (t) { return t.kind !== 'budget-unknown'; }).length === 0,
      notes: [
        BOOK ? 'التمارين اللي جاية من كتابه مكتوب جنبها رقم الفصل. الكتاب مصدر تمارين وترتيب ومصطلح، مش مصدر قياس ولا أرقام سوق.' : null,
        'التمرين على شغله الحقيقي ' + arN(split.practice) + ' دقيقة من ' + arN(split.minutes) + ' (' + arN(split.practiceShare) + '٪) — مش بينزل عن النص.',
        'مدة الجلسة بتتظبط على وقته، ومفيش مدة ثابتة.'
      ].concat(coreNotes).concat([
        onlineNote(ctx),
        'التدريب فردي: واحد بس هو اللي بيتدرب، والواجب واجبه هو لوحده. مفيش تدريب فريق.'
      ]).filter(Boolean)
    };
  }

  /* الجلسة أونلاين: مفيش قاعة، فالتمرين بيعتمد على الشاشة والتسجيل والملفات */
  function onlineNote(ctx) {
    return 'الجلسة أونلاين: مفيش قاعة. التمرين بيتم على شغله الحقيقي على الشاشة (مشاركة شاشة)، ' +
      'والجلسة بتتسجل لو وافق، والواجب بيتبعت ملف بعد الجلسة، والمراجعة بتتم على الملف مش في القاعة.';
  }

  function blocksLine(split) {
    return split.blocks.map(function (b) { return arN(b.min) + ' ' + b.label; }).join(' · ');
  }

  function planText(plan, clientName) {
    var out = [];
    var ctx = plan.ctx || {};
    out.push('خطة التدريب — ' + (clientName || ''));
    out.push('المدخلات: ' + (ctx.hoursWeek ? hoursTxt(ctx.hoursWeek) + ' في الأسبوع' : 'الوقت مش محدد') +
      ' · جلسة ' + arN(plan.split.minutes) + ' دقيقة' +
      (ctx.deadlineWeeks ? ' · الموعد ' + weeksTxt(ctx.deadlineWeeks) : ' · مفيش موعد محدد'));
    out.push('الجلسة: ' + blocksLine(plan.split));
    out.push('التمرين ' + arN(plan.split.practice) + ' دقيقة (' + arN(plan.split.practiceShare) + '٪ من الجلسة).');
    /* العدد والسعر من النواة: لو مفيش قياس، بيتقال إنها مش محسوبة — مفيش رقم بديل */
    if (plan.totalSessions === null || plan.totalSessions === undefined) {
      out.push('الخطة مش محسوبة: ' + (window.RakzaCapability ? window.RakzaCapability.why(plan.core && plan.core.reason) : 'النواة الحسابية مش محمّلة.'));
    } else {
      out.push('الخطة: ' + sessTxt(plan.totalSessions) + ' × ' + arN(plan.split.minutes) + ' دقيقة = ' + arN(plan.totalMinutes) + ' دقيقة' +
        (plan.weeksNeeded ? ' ≈ ' + weeksTxt(plan.weeksNeeded) : ''));
      if (plan.price) {
        out.push('السعر: ' + sessTxt(plan.price.sessions) + ' × ' + arN(plan.price.unit) + ' جنيه للجلسة = ' + arN(plan.price.total) + ' جنيه.');
      } else {
        out.push('السعر مش محسوب: ' + (window.RakzaCapability ? window.RakzaCapability.why(plan.priceReason) : 'النواة الحسابية مش محمّلة.'));
      }
    }
    (plan.tradeoffs || []).forEach(function (t) {
      out.push('');
      out.push('تعارض: ' + t.text);
      out.push('الحساب: ' + t.arithmetic);
      (t.options || []).forEach(function (o, i) { out.push('  ' + (i + 1) + '. ' + o); });
    });
    (plan.sessions || []).forEach(function (s) {
      out.push('');
      out.push('جلسة ' + arN(s.n) + (s.of ? ' من ' + arN(s.of) : '') + ' — ' + s.competency);
      out.push('ليه: ' + s.why);
      if (s.basis && s.basis.rules && s.basis.rules.length) out.push('القواعد: ' + s.basis.rules.join('، '));
      if (s.source) out.push('المصدر: ' + s.source);
      else out.push('المصدر: استنتاج — مفيش مصدر في المكتبة للبند ده');
      if (s.measure && s.measure.label) out.push('القياس: ' + s.measure.label);
      out.push('التمرين: ' + s.drill);
      out.push('الواجب: ' + s.homework);
    });
    if ((plan.measures || []).length) {
      out.push('');
      out.push('قياس قبل/بعد لكل محور:');
      plan.measures.forEach(function (m) { out.push('• ' + dimAr(m.dim) + ' — ' + m.label); });
    }
    out.push('');
    (plan.notes || []).forEach(function (n) { out.push('• ' + n); });
    return out.join('\n');
  }

  return {
    VERSION: VERSION,
    DEFAULT_MINUTES: DEFAULT_MINUTES,
    MAP: MAP,
    COMP: COMP,
    splitBlocks: splitBlocks,
    onlineNote: onlineNote,
    readContext: readContext,
    buildPlan: buildPlan,
    setBook: setBook,
    book: book,
    bookChapters: bookChapters,
    exercisesFor: exercisesFor,
    validateBook: validateBook,
    bookLabel: bookLabel,
    blocksLine: blocksLine,
    arN: arN,
    weeksTxt: weeksTxt,
    hoursTxt: hoursTxt,
    sessTxt: sessTxt,
    planText: planText
  };
})();
