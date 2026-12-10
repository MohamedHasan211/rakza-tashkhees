/* planfile.js — ملف التدريب: اللي بيتسلّم للعميل.
   التشخيص مش منتج؛ التشخيص أداة محمّد يكتب بيها تدريب. المنتج ملف تدريب فيه ٣ مسارات،
   كل مسار فيه الحالة النهائية القابلة للقياس، والأيام والساعات (والبريك منفصل مش محسوب)،
   ونسبة النظري للعملي، وشروط المتدرب، وخطة المتابعة الأسبوعية، والسعر، والضمانة.
   كل الأرقام هنا من كود. مفيش موديل ولا استنتاج في الحساب.
   التسعير: ساعات × سعر ساعة المتدرب = السعر، وسعر ساعة المدرب له سقف.
   الأرقام دي قيم مبدئية — التسعير النهائي محمّد هيقرره. */
window.RakzaPlanFile = (function () {
  'use strict';

  var VERSION = '1.0.0';

  var DEFAULTS = {
    money: {
      traineeHour: null,     /* محمّد لسه ما سعّرش — مفيش رقم افتراضي، والحساب متوقف لحد ما يكتبه */
      trainerCap: null,
      mode: 'fixed',         /* fixed = الهامش = الفرق | half = ٥٠/٥٠ */
      confirmed: false
    },
    /* أسعار ساعة المدرب لكل تخصص: مفيش رقم من عندنا. محمّد هو اللي يكتبها. */
    trainerRates: { offer: null, process: null, team: null, money: null, buyer: null, problem: null },
    breakMinutes: 15,
    hoursPerDay: 2.5,
    theoryPct: 25,
    practicePerGap: 1.5,
    retestHours: 1,
    minDays: 3,
    maxDays: 6,
    followUpMinutes: 60,
    tracks: [
      { id: 'core', name: 'المسار الأساسي', gaps: 3, followWeeks: 4 },
      { id: 'full', name: 'المسار الكامل', gaps: 4, followWeeks: 6 },
      { id: 'deep', name: 'المسار المكثف', gaps: 5, followWeeks: 8 }
    ],
    conditions: [
      'يلتزم بمواعيد الأيام المكثفة والمتابعة',
      'يسأل وقت ما يقف، مش يستنى لحد آخر يوم',
      'ينفذ بإيده على شغله الحقيقي، مش يتفرج',
      'يعتمد على نفسه والمدرب يرشد، مش المدرب ينفذ عنه'
    ],
    guarantee: {
      what: 'الحالة النهائية المكتوبة في المسار، بتتأكد بنفس أسئلة ومعايير الاختبار الأول، وبأثر شغل حقيقي مش برأي.',
      retake: 'إعادة الأيام المكثفة مرة واحدة مجاناً لو المتدرب نفّذ الشروط الأربعة والحالة النهائية ماجاتش.',
      singleCase: 'لو المتدرب التزم بكل الشروط وبرضه ماعرفش يعمل الحالة النهائية: اعتذار ورد الفلوس، والمدرب يتشال من قايمة المدربين.',
      switchTrainer: 'بعد أول حصة: لو المتدرب ما ارتاحش لأي سبب، من حقه يغيّر المدرب على نفس الحالة — من غير ما التشخيص ولا المسار يبدأوا من الأول.',
      refund: 'مبلغ الاسترجاع بيتحدد من محمّد — مش بيحدده البرنامج.'
    },
    notes: {
      money: 'قيمة مبدئية — التسعير النهائي لسه محمّد هيقرره.',
      rates: 'قيمة مبدئية لسعر ساعة المدرب لكل تخصص — محتاجة تأكيد من محمّد.',
      theory: 'قيمة مبدئية (نظري قليل وعملي كتير) — محمّد بيظبطها.',
      guarantee: 'قيمة مبدئية — سياسة الضمان النهائية محمّد هيقررها.'
    }
  };

  var DIM_AR = { offer: 'المنتج والسعر', team: 'الفريق', process: 'طريقة البيع', problem: 'المشكلة', money: 'الأرقام', buyer: 'العميل وقراره' };
  function dimAr(d) { return DIM_AR[d] || d; }

  var SPEC = {
    offer: 'مبيعات وتسعير (عرض القيمة)',
    process: 'مبيعات (مسار الصفقة والمتابعة)',
    team: 'إدارة وتشغيل (شغل من غير صاحب الشغل)',
    problem: 'مبيعات استشارية (استكشاف المشكلة)',
    money: 'أرقام ومحاسبة تشغيلية',
    buyer: 'مبيعات (قرار العميل والاعتراضات)'
  };

  function arN(n) {
    return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; });
  }
  function r1(x) { return Math.round(x * 10) / 10; }
  function htxt(n) {
    n = r1(n);
    if (n === 1.5) return 'ساعة ونص';
    if (n === 2) return 'ساعتين';
    if (n === 2.5) return 'ساعتين ونص';
    if (n <= 10) return arN(n) + ' ساعات';
    return arN(n) + ' ساعة';
  }
  function dtxt(n) {
    n = r1(n);
    if (n === 2) return 'يومين';
    if (n <= 10) return arN(n) + ' أيام';
    return arN(n) + ' يوم';
  }
  function wtxt(n) {
    n = r1(n);
    if (n === 1) return 'أسبوع';
    if (n === 2) return 'أسبوعين';
    if (n <= 10) return arN(n) + ' أسابيع';
    return arN(n) + ' أسبوع';
  }
  function money(n) { return arN(String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')); }

  /* إعدادات: الافتراضي + اللي جاي من الإعدادات، والقيم المبدئية بتفضل معلّمة */
  function normalizeSettings(s) {
    s = s || {};
    var money = {};
    var src = s.money || {};
    money.traineeHour = numOr(src.traineeHour, DEFAULTS.money.traineeHour);
    money.trainerCap = numOr(src.trainerCap, DEFAULTS.money.trainerCap);
    money.mode = (src.mode === 'half' || src.mode === 'fixed') ? src.mode : DEFAULTS.money.mode;
    money.confirmed = src.confirmed === true;
    var rates = {};
    Object.keys(DEFAULTS.trainerRates).forEach(function (k) {
      rates[k] = numOr((s.trainerRates || {})[k], DEFAULTS.trainerRates[k]);
    });
    return {
      money: money,
      trainerRates: rates,
      breakMinutes: numOr(s.breakMinutes, DEFAULTS.breakMinutes),
      hoursPerDay: numOr(s.hoursPerDay, DEFAULTS.hoursPerDay),
      theoryPct: numOr(s.theoryPct, DEFAULTS.theoryPct),
      practicePerGap: numOr(s.practicePerGap, DEFAULTS.practicePerGap),
      retestHours: numOr(s.retestHours, DEFAULTS.retestHours),
      minDays: numOr(s.minDays, DEFAULTS.minDays),
      maxDays: numOr(s.maxDays, DEFAULTS.maxDays),
      followUpMinutes: numOr(s.followUpMinutes, DEFAULTS.followUpMinutes),
      tracks: Array.isArray(s.tracks) && s.tracks.length ? s.tracks : DEFAULTS.tracks,
      conditions: Array.isArray(s.conditions) && s.conditions.length ? s.conditions : DEFAULTS.conditions,
      guarantee: s.guarantee || DEFAULTS.guarantee,
      initial: {
        money: !money.confirmed,
        rates: !(s.trainerRates && s.trainerRates.confirmed === true),
        theory: !(s.theoryPct !== undefined && s.theoryPct !== null),
        guarantee: !(s.guarantee && s.guarantee.confirmed === true)
      }
    };
  }
  function numOr(v, d) {
    var n = Number(v);
    return (v === null || v === undefined || v === '' || isNaN(n) || n <= 0) ? d : n;
  }

  /* الساعات الفاضية في الأسبوع: من إجابة الفورم، أو رقم صريح لو جه من المتابعة */
  function freeHours(answers, opts) {
    answers = answers || {};
    var T = window.RakzaTraining;
    var map = (T && T.MAP && T.MAP.hours) || {};
    var a = answers.c_hours_week;
    if (opts && opts.followHours !== undefined && opts.followHours !== null) {
      return { hours: Number(opts.followHours), label: htxt(Number(opts.followHours)) + ' في الأسبوع', source: 'متابعة' };
    }
    if (a === undefined || a === null || a === '') return { hours: null, label: 'مش معروف', source: null };
    if (typeof a === 'number') return { hours: a, label: htxt(a) + ' في الأسبوع', source: 'الفورم' };
    var v = map[a];
    if (v === undefined) {
      var n = Number(String(a).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }));
      if (!isNaN(n) && n > 0) return { hours: n, label: htxt(n) + ' في الأسبوع', source: 'الفورم' };
      return { hours: null, label: String(a), source: 'الفورم' };
    }
    return { hours: v, label: htxt(v) + ' في الأسبوع', source: 'الفورم', raw: a };
  }

  function compFor(dim) {
    var T = window.RakzaTraining;
    var c = (T && T.COMP && T.COMP[dim]) || null;
    return c || { name: dimAr(dim), drill: '', homework: '' };
  }

  /* الفجوات اللي ليها دليل بس. اللي من غير دليل مابيدخلش ملف التدريب اللي بيروح للعميل،
     وبيفضل ملاحظة داخلية لمحمّد مكتوب جنبها «من غير دليل». */
  function orderedGaps(analysis) {
    var R = analysis || { verdicts: [], dims: [] };
    var out = [];
    var seen = {};
    (R.verdicts || []).forEach(function (v) {
      if (seen[v.dim]) return;
      seen[v.dim] = true;
      out.push({ dim: v.dim, evidence: true, headline: v.headline || '', why: v.why || '', sev: v.sev || 0 });
    });
    return out;
  }
  function gapsWithoutEvidence(analysis) {
    var R = analysis || { dims: [] };
    var have = {};
    orderedGaps(R).forEach(function (g) { have[g.dim] = true; });
    return (R.dims || []).filter(function (d) { return !have[d.id]; }).map(function (d) { return { dim: d.id, name: dimAr(d.id) }; });
  }

  /* الملف كله: التشخيص (الساعات الفاضية + الفجوات + الحالة + مواصفات المدرب) و٣ مسارات */
  function build(analysis, answers, opts) {
    opts = opts || {};
    var S = normalizeSettings(opts.settings);
    /* فئة «تصميم التدريب» في المكتبة بتحكم الأرقام: النسبة، طول اليوم، الأيام، المتابعة، عدد المسارات */
    var D = window.RakzaDesign ? window.RakzaDesign.params(opts.settings) : null;
    if (D) {
      S.theoryPct = D.theoryPct;
      S.hoursPerDay = D.hoursPerDay;
      S.minDays = D.minDays;
      S.maxDays = D.maxDays;
      S.tracks = S.tracks.map(function (t, i) { return Object.assign({}, t, { followWeeks: D.followUpWeeks[i] || t.followWeeks }); });
    }
    var fh = freeHours(answers, opts);
    var gaps = orderedGaps(analysis);
    var warnings = [];
    var notes = [];
    var moneyCfg = S.money;
    /* السعر مابيتحسبش من رقم من عندنا: لو سعر الساعة مش متحدد، السعر والهامش بيقفوا */
    var rate = moneyCfg.traineeHour;
    var cap = moneyCfg.trainerCap;
    var trainerMax = (moneyCfg.mode === 'half') ? (rate ? rate / 2 : null) : cap;
    if (trainerMax && rate && trainerMax > rate) trainerMax = rate;

    var tracks = S.tracks.map(function (t, i) {
      var want = Math.max(1, Number(t.gaps) || 3);
      /* المسار بياخد فجوات ليها دليل، كل واحدة مرة واحدة. لو الدليل أقل من عدد المسار، المسار بيصغر. */
      var picked = gaps.slice(0, want);
      var needed = r1(picked.length * S.practicePerGap + S.retestHours);
      var days = Math.ceil(needed / S.hoursPerDay);
      days = Math.max(S.minDays, Math.min(S.maxDays, days));
      var intensiveHours = r1(days * S.hoursPerDay);
      var followWeeks = Number(t.followWeeks) || 4;
      var followHours = r1((followWeeks * S.followUpMinutes) / 60);
      var totalHours = r1(intensiveHours + followHours);
      var price = rate ? Math.round(totalHours * rate) : null;
      var trainerCost = (price !== null && trainerMax) ? Math.round(totalHours * trainerMax) : null;
      var margin = (price !== null && trainerCost !== null) ? price - trainerCost : null;
      var weeksForIntensive = fh.hours ? Math.max(1, Math.ceil(intensiveHours / fh.hours)) : null;
      var practiceHours = r1(totalHours * (100 - S.theoryPct) / 100);
      var theoryHours = r1(totalHours - practiceHours);

      var stateItems = picked.map(function (p) {
        var c = compFor(p.dim);
        return {
          dim: p.dim,
          dimName: dimAr(p.dim),
          text: c.name,
          proof: c.drill || c.homework || '',
          evidence: !!p.evidence,
          why: p.why || ''
        };
      });

      return {
        id: t.id || ('track-' + (i + 1)),
        name: t.name || ('مسار ' + arN(i + 1)),
        gaps: picked.length,
        evidenceGaps: picked.length,
        dims: picked.map(function (p) { return p.dim; }),
        days: days,
        hoursPerDay: S.hoursPerDay,
        breakMinutes: S.breakMinutes,
        dayCalendarHours: Math.round((S.hoursPerDay + S.breakMinutes / 60) * 100) / 100,
        intensiveHours: intensiveHours,
        followUp: { weeks: followWeeks, minutesPerSession: S.followUpMinutes, hours: followHours },
        totalHours: totalHours,
        theoryHours: theoryHours,
        practiceHours: practiceHours,
        theoryPct: S.theoryPct,
        practicePct: 100 - S.theoryPct,
        weeksForIntensive: weeksForIntensive,
        price: price,
        trainerMaxRate: trainerMax,
        trainerCost: trainerCost,
        margin: margin,
        marginPct: (price && margin !== null) ? Math.round((margin / price) * 100) : null,
        state: stateItems,
        conditions: S.conditions.slice(),
        guarantee: S.guarantee,
        note: 'البريك ' + arN(S.breakMinutes) + ' دقيقة في اليوم، منفصل ومش محسوب من الساعات.'
      };
    });

    var topDims = [];
    gaps.forEach(function (g) { if (topDims.length < 2 && topDims.indexOf(g.dim) < 0) topDims.push(g.dim); });

    var temperament = { kind: 'صبور', why: 'الوقت مفتوح، والبطء في التطبيق مش مشكلة.' };
    if (fh.hours !== null && fh.hours <= 3) temperament = { kind: 'سريع', why: 'الساعات الفاضية قليلة (' + fh.label + ')، فالمدرب لازم يمشي بسرعة من غير ما ياخد وقت في الكلام النظري.' };
    else if (analysis && Array.isArray(analysis.conflicts) && analysis.conflicts.length) temperament = { kind: 'حازم', why: 'فيه تعارض في إجاباته (' + arN(analysis.conflicts.length) + ' تعارض)، فالمدرب لازم يمسك معاه ويقفل التعارض.' };

    /* لو العميل قال الطبع أو الأسلوب اللي عايزه، كلامه هو اللي يمشي — والاستنتاج بيبقى احتياطي */
    var temperReq = (opts.temperament || (answers && answers.c_trainer_temper) || '').toString().trim();
    if (temperReq) temperament = { kind: temperReq, why: 'العميل طلبه بنفسه في الفورم.' };
    var styleReq = (opts.trainerStyle || (answers && answers.c_trainer_style) || '').toString().trim();
    var genderReq = (opts.genderRequested || (answers && answers.c_trainer_gender) || '').toString().trim();
    var gender = genderReq ? { requested: true, value: genderReq } : { requested: false, value: 'مش محدد', why: 'العميل مطلبش جنس مدرب، فالبرنامج مابيفترضش.' };

    var spec = {
      specialty: topDims.map(function (d) { return SPEC[d] || dimAr(d); }),
      temperament: temperament,
      gender: gender,
      style: styleReq || 'مش محدد',
      hours: tracks.map(function (t) { return t.totalHours; }),
      maxHourlyRate: trainerMax,
      rateNote: trainerMax === null
        ? 'سعر الساعة مش متحدد، فالسعر والهامش متوقفين لحد ما محمّد يكتبهم.'
        : ((moneyCfg.mode === 'half')
          ? 'وضع ٥٠/٥٠: المدرب بياخد نص سعر الساعة = ' + money(trainerMax) + ' جنيه.'
          : 'سقف ساعة المدرب ' + money(trainerMax) + ' جنيه، والهامش ' + money(rate - trainerMax) + ' جنيه في الساعة.'),
      gapsCount: gaps.length
    };

    if (!fh.hours) warnings.push({ code: 'free-hours-missing', text: 'الساعات الفاضية في الأسبوع مش معروفة، فطول التدريب تقديري. السؤال: فاضي كام ساعة في الأسبوع؟' });
    else if (fh.hours < S.hoursPerDay) warnings.push({ code: 'free-hours-tight', text: 'الساعات الفاضية (' + fh.label + ') أقل من يوم مكثف واحد (' + htxt(S.hoursPerDay) + '). لازم يوم أقصر أو الأيام تتوزع على أكتر من أسبوع.' });
    if (!gaps.length) warnings.push({ code: 'no-gaps', text: 'مفيش فجوة واحدة ليها دليل، فمفيش ملف تدريب قابل للتسليم. محتاج إجابات أكتر.' });
    if (gapsWithoutEvidence(analysis).length) notes.push('أبعاد من غير دليل (داخلية بس، مش في الملف اللي بيروح للعميل): ' + gapsWithoutEvidence(analysis).map(function (g) { return g.name; }).join('، '));
    if (rate === null) warnings.push({ code: 'money-unset', text: 'سعر الساعة مش متحدد — السعر والهامش متوقفين لحد ما محمّد يكتبهم. مفيش رقم افتراضي من عندنا.' });
    else if (!S.money.confirmed) warnings.push({ code: 'money-initial', text: 'السعر اللي في الحساب من إعدادات محمّد، ومحتاج تأكيده: ' + money(rate) + ' جنيه/ساعة للمتدرب، سقف ' + (trainerMax === null ? 'مش متحدد' : money(trainerMax)) + ' للمدرب.' });

    notes.push('التدريب مكثف: ' + dtxt(3) + '–' + dtxt(S.maxDays) + ' × ' + htxt(S.hoursPerDay) + '، والبريك منفصل ومش محسوب.');
    notes.push('بعد الأيام المكثفة فيه متابعة أسبوعية: مراجعة اللي اتنفذ، ونظري جديد يبني عليه.');
    notes.push('التشخيص مش منتج بيتسوّق؛ هو اللي بيتكتب منه ملف التدريب. التقرير ملحق داخلي لمحمّد.');
    notes.push('التطبيق على شغل المتدرب الحقيقي: ' + arN(90) + '٪ من المتدربين عندهم شغل أو مشروع أصلًا.');

    var planFile = {
      version: VERSION,
      at: opts.at || null,
      diagnosis: {
        freeHoursWeek: fh,
        gaps: gaps,
        gapsWithoutEvidence: gapsWithoutEvidence(analysis),
        requiredState: {
          text: tracks.length
            ? ('يقدر يعمل ' + tracks[tracks.length - 1].state.map(function (s) { return s.text; }).slice(0, 3).join('، ') + ' — بإيده على شغله الحقيقي.')
            : 'مفيش حالة اتحددت.',
          perTrack: tracks.map(function (t) { return { id: t.id, name: t.name, items: t.state }; })
        },
        trainerSpec: spec
      },
      tracks: tracks,
      money: {
        traineeHour: rate,
        trainerCap: cap,
        trainerMaxRate: trainerMax,
        mode: moneyCfg.mode,
        confirmed: moneyCfg.confirmed,
        note: rate === null ? 'مفيش سعر متحدد — التسعير محمّد هيقرره، والبرنامج بيقف لحد ما يكتبه.' : DEFAULTS.notes.money
      },
      guarantee: { what: S.guarantee.what, retake: S.guarantee.retake, singleCase: S.guarantee.singleCase, switchTrainer: S.guarantee.switchTrainer, refund: S.guarantee.refund, confirmed: S.guarantee.confirmed === true },
      warnings: warnings,
      notes: notes,
      initial: S.initial
    };

    /* نقطة العبور: كل ملف تدريب بيعدّي على فئة «تصميم التدريب» قبل ما يتكتب.
       لو فيه مخالفة، الملف بيطلع بس مش قابل للتسليم، والمخالفة بتتكتب صريح. */
    if (window.RakzaDesign) {
      planFile.design = window.RakzaDesign.apply(planFile, {});
      planFile.deliverable = planFile.design.ok;
      if (!planFile.design.ok) {
        planFile.design.violations.forEach(function (v) {
          planFile.warnings.push({ code: 'design-rule', text: 'مخالفة قاعدة تصميم: ' + v.text + ' (' + (v.rules || []).join('، ') + ')' });
        });
      }
      (planFile.design.unbacked || []).forEach(function (u) {
        planFile.warnings.push({ code: 'design-unbacked', text: 'بند بلا سند: ' + u.text + ' — ' + u.why + ' (' + (u.rules || []).join('، ') + ')' });
      });
    } else {
      planFile.design = null;
      planFile.deliverable = false;
      planFile.warnings.push({ code: 'design-missing', text: 'فئة تصميم التدريب مش محمّلة، فالملف مش قابل للتسليم.' });
    }
    return planFile;
  }

  /* نص مسار واحد للعميل: من غير أي كلام داخلي ولا أسماء قواعد ولا مصادر.
     ومفيش سعر ولا هامش ولا وعود فلوس: الأرقام دي معاينة داخلية لمحمّد لحد ما هو يدخل السعر بنفسه. */
  function trackText(track, pf, opts) {
    var internal = !!(opts && opts.mode === 'internal');
    var out = [];
    out.push(track.name);
    out.push('');
    out.push('الحالة اللي هتبقى قادر تعملها في الآخر:');
    track.state.forEach(function (s) { out.push('- ' + s.text); });
    out.push('');
    out.push('الشكل: ' + dtxt(track.days) + ' مكثفة × ' + htxt(track.hoursPerDay) + ' في اليوم، والبريك ' + arN(track.breakMinutes) + ' دقيقة في اليوم مش محسوب من الساعات.');
    out.push('إجمالي ساعات التدريب: ' + htxt(track.totalHours) + ' (' + htxt(track.intensiveHours) + ' مكثفة + ' + htxt(track.followUp.hours) + ' متابعة).');
    out.push('النظري ' + arN(track.theoryPct) + '٪ والعملي ' + arN(track.practicePct) + '٪: العملي هو الأغلب.');
    out.push('');
    out.push('المتابعة الأسبوعية بعد الأيام المكثفة: ' + wtxt(track.followUp.weeks) + '، جلسة ' + arN(track.followUp.minutesPerSession) + ' دقيقة في الأسبوع، نراجع اللي اتنفذ ونبني عليه نظري جديد.');
    out.push('');
    out.push('شروطك:');
    track.conditions.forEach(function (c) { out.push('- ' + c); });
    out.push('');
    /* الضمانة: مابتطلعش للعميل غير لما محمّد يأكد سياستها بنفسه */
    if (internal || (pf && pf.guarantee && pf.guarantee.confirmed === true)) {
      out.push('الضمانة:');
      out.push('- ' + track.guarantee.what);
    }
    if (internal) {
      out.push('- ' + track.guarantee.retake);
      out.push('- ' + track.guarantee.singleCase);
      out.push('');
      out.push('حق تغيير المدرب: ' + track.guarantee.switchTrainer);
      out.push('');
      out.push('السعر: ' + (track.price === null ? 'متوقف — سعر الساعة مش متحدد' : money(track.price) + ' جنيه (معاينة داخلية — مش سعر متقرر).'));
    }
    return out.join('\n');
  }

  /* النص الداخلي: الملف كله + الحساب + اللي مش متأكد منه */
  function toText(pf) {
    var out = [];
    out.push('ملف التدريب — ' + (pf.at || ''));
    out.push('');
    out.push('التشخيص:');
    out.push('- الساعات الفاضية في الأسبوع: ' + pf.diagnosis.freeHoursWeek.label);
    out.push('- الفجوات: ' + (pf.diagnosis.gaps.length ? pf.diagnosis.gaps.map(function (g) { return dimAr(g.dim) + (g.evidence ? '' : ' (مفيش دليل)'); }).join(' · ') : 'مفيش'));
    out.push('- الحالة المطلوب الوصول لها: ' + pf.diagnosis.requiredState.text);
    var sp = pf.diagnosis.trainerSpec;
    out.push('- المدرب المطلوب: تخصص ' + (sp.specialty.join('، ') || 'مش محدد') + ' · طبع ' + sp.temperament.kind + ' (' + sp.temperament.why + ') · جنس ' + sp.gender.value + ' · ساعات ' + sp.hours.join(' / ') + ' · أقصى سعر ساعة ' + money(sp.maxHourlyRate) + ' جنيه');
    out.push('');
    pf.tracks.forEach(function (t) {
      out.push('== ' + t.name + ' ==');
      out.push(trackText(t, pf, { mode: 'internal' }));
      out.push(t.price === null
        ? 'الحساب: ' + arN(t.totalHours) + ' ساعة تدريب، والسعر متوقف لحد ما سعر الساعة يتحدد.'
        : (t.margin === null || t.marginPct === null
          ? 'الحساب: ' + arN(t.totalHours) + ' ساعة × ' + money(pf.money.traineeHour) + ' = ' + money(t.price) + ' جنيه. الهامش مش متحدد — سقف ساعة المدرب مش متحدد.'
          : 'الحساب: ' + arN(t.totalHours) + ' ساعة × ' + money(pf.money.traineeHour) + ' = ' + money(t.price) + ' جنيه. تكلفة المدرب ' + arN(t.totalHours) + ' × ' + money(t.trainerMaxRate) + ' = ' + money(t.trainerCost) + ' جنيه. هامش إجمالي ' + money(t.margin) + ' جنيه (' + arN(t.marginPct) + '٪) — قبل وقتك والتسويق والضمانة، مش مكسب.'));
      if (t.weeksForIntensive && t.weeksForIntensive > 1) out.push('الأيام المكثفة محتاجة ' + wtxt(t.weeksForIntensive) + ' على الساعات الفاضية اللي قالها.');
      out.push('');
    });
    out.push('قابل للتسليم: ' + (pf.deliverable ? 'أيوه — عدّى فئة تصميم التدريب' : 'لأ — فيه مخالفة تصميم'));
    out.push('');
    out.push('اللي مش متأكد منه:');
    pf.warnings.forEach(function (w) { out.push('- ' + w.text); });
    pf.notes.forEach(function (n) { out.push('- ' + n); });
    return out.join('\n');
  }

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* HTML للطبع/الـ PDF. نفس نص المسار، مفيش أرقام جديدة هنا */
  function toHtml(pf, opts) {
    opts = opts || {};
    var brand = opts.brand || 'راكزا';
    var contact = opts.contact || '';
    var which = opts.trackId ? pf.tracks.filter(function (t) { return t.id === opts.trackId; }) : pf.tracks;
    var internal = opts.mode === 'internal';
    var parts = [];
    parts.push('<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>' + esc('ملف التدريب') + '</title>');
    /* نفس متغيّرات الثيم: مفيش لون مكتوب هنا */
    var TB = (typeof window !== 'undefined' && window.RakzaTheme && window.RakzaTheme.rootBlock) ? window.RakzaTheme.rootBlock() : '';
    parts.push('<style>' + TB + 'body{font-family:"Segoe UI",Tahoma,sans-serif;direction:rtl;padding:28px;color:var(--ink)}h1{font-size:22px;margin:0 0 4px}h2{font-size:17px;margin:22px 0 6px;border-bottom:1px solid var(--line);padding-bottom:4px}h3{font-size:14px;margin:14px 0 4px}ul{margin:4px 0 10px 0;padding-inline-start:20px}li{margin:2px 0;font-size:13px}.meta{color:var(--muted);font-size:12px}.money{font-size:15px;font-weight:600;margin-top:6px}</style></head><body>');
    parts.push('<h1>' + esc(brand) + ' — ملف التدريب</h1>');
    parts.push('<div class="meta">' + esc(opts.clientName || '') + (contact ? ' · ' + esc(contact) : '') + '</div>');
    parts.push('<p style="font-size:13px">الحالة المطلوب الوصول لها: ' + esc(pf.diagnosis.requiredState.text) + '</p>');
    which.forEach(function (t) {
      parts.push('<h2>' + esc(t.name) + '</h2>');
      parts.push('<h3>الحالة اللي هتبقى قادر تعملها في الآخر</h3><ul>');
      t.state.forEach(function (s) { parts.push('<li>' + esc(s.text) + '</li>'); });
      parts.push('</ul>');
      parts.push('<h3>الشكل</h3><ul>');
      parts.push('<li>' + esc(dtxt(t.days) + ' مكثفة × ' + htxt(t.hoursPerDay) + ' في اليوم، والبريك ' + arN(t.breakMinutes) + ' دقيقة مش محسوب') + '</li>');
      parts.push('<li>' + esc('إجمالي ' + htxt(t.totalHours) + ': ' + htxt(t.intensiveHours) + ' مكثفة + ' + htxt(t.followUp.hours) + ' متابعة') + '</li>');
      parts.push('<li>' + esc('نظري ' + arN(t.theoryPct) + '٪ · عملي ' + arN(t.practicePct) + '٪') + '</li>');
      parts.push('</ul>');
      parts.push('<h3>المتابعة الأسبوعية</h3><ul><li>' + esc(wtxt(t.followUp.weeks) + '، جلسة ' + arN(t.followUp.minutesPerSession) + ' دقيقة في الأسبوع') + '</li></ul>');
      parts.push('<h3>شروطك</h3><ul>');
      t.conditions.forEach(function (c) { parts.push('<li>' + esc(c) + '</li>'); });
      parts.push('</ul>');
      if (internal || (pf.guarantee && pf.guarantee.confirmed === true)) {
        parts.push('<h3>الضمانة</h3><ul><li>' + esc(t.guarantee.what) + '</li>' + (internal ? '<li>' + esc(t.guarantee.retake) + '</li><li>' + esc(t.guarantee.singleCase) + '</li>' : '') + '</ul>');
      }
      if (internal) {
        parts.push('<h3>حق تغيير المدرب</h3><p style="font-size:13px">' + esc(t.guarantee.switchTrainer) + '</p>');
        parts.push('<div class="money">السعر: ' + esc(t.price === null ? 'متوقف — سعر الساعة مش متحدد' : money(t.price) + ' جنيه (معاينة داخلية — مش سعر متقرر)') + '</div>');
        if (t.margin !== null) parts.push('<div class="meta">هامش إجمالي: ' + esc(money(t.margin)) + ' جنيه — قبل وقتك والتسويق والضمانة، مش مكسب</div>');
      }
    });
    parts.push('</body></html>');
    return parts.join('\n');
  }

  return {
    VERSION: VERSION,
    DEFAULTS: DEFAULTS,
    normalizeSettings: normalizeSettings,
    freeHours: freeHours,
    orderedGaps: orderedGaps,
    build: build,
    trackText: trackText,
    toText: toText,
    toHtml: toHtml,
    arN: arN,
    money: money,
    htxt: htxt,
    dtxt: dtxt,
    wtxt: wtxt,
    dimAr: dimAr
  };
})();
