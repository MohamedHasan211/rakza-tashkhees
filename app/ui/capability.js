/* capability.js — سطح الإدخال الوحيد للنواة الحسابية (app/ui/core.js).
   القاعدة اللي الملف ده موجود عشانها: البرنامج مابيحسبش أي رقم من عنده.
   الملف بيلمّ اللي اتقاس على مؤشرات القدرات (٢ كامل / ١ ناقص / ٠ مش موجود / مش متقاس)،
   وحكم أنجوف لكل مؤشر (نسبة اللي واصلين لمستوى الهدف)، وسعر ساعة المدرب، وبينده النواة،
   وبيرجّع ناتجها زي ما هو. أي رقم بيظهر على الشاشة مصدره core.js.
   اللي مش متقاس بيفضل null، مش صفر — والنواة بتقول ساعتها إن الحساب مش ممكن، وبتقول ليه. */
window.RakzaCapability = (function () {
  'use strict';

  var VERSION = '1.0.0';

  /* إعدادات الحساب: دي نفس قيم core/src/case-manager.ts (SETTINGS) اللي اتحسب بيها تقرير العميل.
     اللي مكتوب «حكم» رقم بتاعه هو، وبيتغير من الشاشة، ومش بيتخمّن هنا. */
  var DEFAULTS = {
    ceiling: 95,            /* سقف المقياس العملي */
    tau: 6,                 /* ثابت الزمن بالساعات الفعّالة */
    sessionMinutes: 60,     /* مدة الجلسة الافتراضية (بتتظبط على إجابته هو) */
    handsOnShare: 0.7,      /* نسبة الجزء العملي من الجلسة */
    weeklyHours: 3,         /* ساعات التطبيق في الأسبوع */
    applicationFactor: 0.5, /* نسبة وقت التطبيق اللي بيبقى تدريب حقيقي */
    floor: 70,              /* أرضية الإتقان في أنجوف */
    transferSessions: 1,    /* جلسة الانتقال */
    reliabilityR: null      /* معامل الثبات: بيتحسب من تقييمين، أو بيتكتب صريح كحكم مؤقت */
  };

  /* سعر الجلسة من مكوّناته (نفس أرقام core/src/price.ts). من غير سعر ساعة مفيش سعر. */
  var PRICE_DEFAULTS = { hourly: null, retake: 0.2, margin: 0.25, hoursPerSession: 1.5 };

  /* خريطة نص بس: قدرة النواة ← محور البرنامج، عشان تمرين وواجب الجلسة يفضلوا من مكتبته.
     الخريطة دي مابتدخلش في أي رقم: العدد والسعر والنسب كلها من النواة. */
  var TEXT_DIM = { c1: 'offer', c2: 'buyer', c3: 'process', c4: 'offer', c5: 'team', c6: 'money' };

  function core() { return (typeof window !== 'undefined' && window.RakzaCore) ? window.RakzaCore : null; }
  function need() {
    var C = core();
    if (!C) throw new Error('النواة الحسابية (app/ui/core.js) مش محمّلة: مفيش حساب');
    return C;
  }

  /* ---------- شكل السجل ---------- */
  function empty() {
    return { version: VERSION, points: {}, p: {}, settings: {}, price: {}, raterB: null };
  }

  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }

  /* نقطة المؤشر: ٢ / ١ / ٠، وأي حاجة تانية = مش متقاس (null). مفيش تحويل مخفي. */
  function pointOf(v) {
    var n = num(v);
    if (n === null) return null;
    if (n === 2 || n === 1 || n === 0) return n;
    return null;
  }

  /* حكم أنجوف: نسبة من ٠ لـ ١. اللي بره المدى = مش محسوب (null)، مش بيتقصّ. */
  function pOf(v) {
    var n = num(v);
    if (n === null) return null;
    if (n > 1 && n <= 100) n = n / 100;   /* لو اتدخل بالنسب المئوية */
    if (n < 0 || n > 1) return null;
    return n;
  }

  function normalise(rec) {
    var r = rec || {};
    return {
      version: r.version || VERSION,
      points: (r.points && typeof r.points === 'object') ? r.points : {},
      p: (r.p && typeof r.p === 'object') ? r.p : {},
      settings: (r.settings && typeof r.settings === 'object') ? r.settings : {},
      price: (r.price && typeof r.price === 'object') ? r.price : {},
      inScope: (r.inScope && typeof r.inScope === 'object') ? r.inScope : null,
      raterB: Array.isArray(r.raterB) ? r.raterB : null
    };
  }

  /* المؤشرات اللي على الشاشة: من النواة نفسها، مش من قائمة مكتوبة هنا. */
  function indicators() {
    var C = need();
    var out = [];
    C.CAPABILITIES.forEach(function (cap, i) {
      (C.INDICATORS[cap.id] || []).forEach(function (ind) {
        out.push({ capId: cap.id, capOrder: i + 1, capName: cap.name, id: ind.id, text: ind.text, rule: ind.rule });
      });
    });
    return out;
  }

  function settingsOf(rec, ctx) {
    var s = {}, k;
    for (k in DEFAULTS) if (Object.prototype.hasOwnProperty.call(DEFAULTS, k)) s[k] = DEFAULTS[k];
    for (k in rec.settings) if (Object.prototype.hasOwnProperty.call(rec.settings, k) && rec.settings[k] !== null && rec.settings[k] !== undefined && rec.settings[k] !== '') s[k] = num(rec.settings[k]) === null ? rec.settings[k] : num(rec.settings[k]);
    /* اللي جاي من الفورم بيغلب الافتراضي: مدة الجلسة وساعات الأسبوع بتاعته هو */
    if (ctx) {
      if (num(ctx.sessionMinutes) > 0) s.sessionMinutes = num(ctx.sessionMinutes);
      if (num(ctx.weeklyHours) > 0) s.weeklyHours = num(ctx.weeklyHours);
      if (num(ctx.tau) > 0) s.tau = num(ctx.tau);
      if (num(ctx.ceiling) > 0) s.ceiling = num(ctx.ceiling);
    }
    return s;
  }

  /* ---------- الصفوف: الحساب كله من النواة ---------- */
  function rowsOf(rec, s) {
    var C = need();
    return C.CAPABILITIES.map(function (cap, i) {
      var inds = C.INDICATORS[cap.id] || [];
      var points = inds.map(function (ind) { return pointOf(rec.points[ind.id]); });
      var ps = inds.map(function (ind) { return pOf(rec.p[ind.id]); });
      var sc = C.scoreCapability(points, 2, 3);
      var allP = ps.length > 0 && ps.every(function (x) { return x !== null; });
      var t = allP ? C.angoffTarget(ps, 2, s.floor) : { raw: null, target: null, floorApplied: false };
      return {
        id: cap.id, order: i + 1, name: cap.name,
        score: sc.score, raw: sc.raw, sum: sc.sum, measured: sc.measured, missing: sc.missing, enough: sc.ok,
        target: t.target, targetRaw: t.raw, floorApplied: t.floorApplied, noAngoff: !allP,
        inScope: rec.inScope && rec.inScope[cap.id] === false ? false : true
      };
    });
  }

  function unitsOf(plan) {
    return plan.rows.filter(function (r) { return r.sessions !== null && r.sessions > 0; })
      .map(function (r) {
        return { id: r.id, order: r.order, name: r.name, sessions: r.sessions, score: r.score, target: r.target,
          gap: r.gap, hours: r.hours, predicted: r.predicted, dim: TEXT_DIM[r.id] || null };
      });
  }

  function reliabilityOf(rec, rows, s) {
    var C = need();
    var scores = rows.filter(function (r) { return r.score !== null; }).map(function (r) { return r.score; });
    if (rec.raterB && rec.raterB.length === scores.length && rec.raterB.length >= 4) {
      var rel = C.reliability({ raterA: scores, raterB: rec.raterB.map(num) });
      if (rel.ok) return { ok: true, source: 'two_raters', n: rel.n, r: rel.r, band: rel.band, sd: rel.sd, sem: rel.sem, sdiff: rel.sdiff, threshold: rel.rciThreshold };
      return { ok: false, source: 'two_raters', reason: rel.reason, n: rel.n };
    }
    if (typeof s.reliabilityR !== 'number') return { ok: false, reason: 'no_r' };
    var me = C.measurementError({ scores: scores, r: s.reliabilityR });
    if (!me.ok) return { ok: false, reason: me.reason, n: me.n };
    return { ok: true, source: 'declared_r', n: me.n, r: me.r, band: C.reliabilityBand(me.r), sd: me.sd, sem: me.sem, sdiff: me.sdiff, threshold: me.rciThreshold };
  }

  /* سعر الخطة من النواة: سعر الجلسة × عدد الجلسات اللي النواة حسبتها. من غير سعر ساعة = null. */
  function priceParams(pr) {
    pr = pr || {};
    return {
      hourly: num(pr.hourly),
      retake: num(pr.retake) === null ? PRICE_DEFAULTS.retake : num(pr.retake),
      margin: num(pr.margin) === null ? PRICE_DEFAULTS.margin : num(pr.margin),
      hoursPerSession: num(pr.hoursPerSession) === null ? PRICE_DEFAULTS.hoursPerSession : num(pr.hoursPerSession)
    };
  }
  function priceOf(rec, sessions) {
    var C = need();
    var p = priceParams(rec.price);
    p.sessions = sessions;
    return C.planPrice(p);
  }

  /* ---------- من التشخيص لسجل القياس (المحوّل) ----------
     المشكلة اللي بتحلها: النواة بتقرا سجل قياس، والتشخيص بيطلّع أحكام — ومفيش حاجة
     بتوصل الاتنين، فالتقدير بيقف على «مفيش قياس» أو على رقم مكتوب بإيد.
     القاعدة:
     - points لكل مؤشر: من نتيجة اختبار المحور لو موجودة (>=٧٥ → ٢، >=٥٠ → ١، أقل → ٠)،
       وإلا من حكم مقاس على المحور (١: فيه فجوة بدليل)، وإلا null — **مش صفر**.
       صفر معناه «مقيس وواطي»، وnull معناه «مفيش دليل»؛ خلطهم بيدّي رقم من غير دليل.
     - p لكل مؤشر: بس من بند مرصد مقبول ومصدره مستقل وبيتوصل بالمؤشر صريح
       (`item.indicator`). الرقم في البند نسبة ٠–١٠٠، بتتحول لكسر. مفيش بند → null
       والصف بيتكتب عليه noAngoff، والنواة بترفض تحسبه بدل ما تخمّن.
     - كل صف بيشيل مصدره: measured (من اختبار/حكم) أو evidence (من مرصد) أو none.
     - غياب مرصد بيتكتب available: 0 — مش الحقل يختفي. */
  var TEXT_DIM_REV = (function () {
    var out = {};
    Object.keys(TEXT_DIM).forEach(function (cap) { (out[TEXT_DIM[cap]] = out[TEXT_DIM[cap]] || []).push(cap); });
    return out;
  })();

  function fromDiagnosis(verdicts, test, marsad) {
    var C = core();
    var cap = empty();
    cap.computedFrom = 'diagnosis';
    var items = Array.isArray(marsad) ? marsad : ((marsad && marsad.items) || []);
    cap.marsad = { available: Array.isArray(marsad) ? items.length : (marsad && typeof marsad.available === 'number' ? marsad.available : items.length) };
    cap.provenance = {};
    if (!C) { cap.computedNote = 'no_core'; return cap; }

    /* الإشارة الجاية من حكم المحور بتتسجل «موروثة» ومابتتحولش لنقطة مؤشر:
       المؤشر بيتقاس بقاعدته هو، والحكم على المحور مش قياس للمؤشر. */
    cap.inherited = {};
    var byDim = {};
    (verdicts || []).forEach(function (v) {
      if (v && v.dim && !byDim[v.dim]) byDim[v.dim] = v;
    });

    /* بند مرصد مربوط بمؤشر: لازم مصدر مستقل + رقم */
    var evidenceFor = {};
    items.forEach(function (it) {
      if (!it || !it.indicator) return;
      if (it.independent === false) return;
      var n = Number(it.targetPct);
      if (!isFinite(n)) return;
      var p = Math.max(0, Math.min(1, n / 100));
      if (!evidenceFor[it.indicator]) evidenceFor[it.indicator] = { p: p, url: it.url || '', text: String(it.text || '').slice(0, 160) };
    });

    (C.CAPABILITIES || []).forEach(function (cp) {
      var dim = TEXT_DIM[cp.id] || null;
      var v = dim ? byDim[dim] : null;
      var pct = (test && dim && test[dim] !== undefined && test[dim] !== null) ? Number(test[dim]) : null;
      (C.INDICATORS[cp.id] || []).forEach(function (ind) {
        /* نقطة المؤشر من قياسه هو بس — مفيش قياس مؤشر في التشخيص، فالنقطة null (مش صفر).
           الاختبار والأحكام على مستوى المحور، فبيتسجلوا موروثين للمراجعة، مش نقطة. */
        var pts = null;
        cap.points[ind.id] = pts;
        cap.inherited[ind.id] = (pct !== null && isFinite(pct)) ? { from: 'test', pct: pct }
          : (v ? { from: 'axis', dim: dim, point: 1 } : null);
        var ev = evidenceFor[ind.id];
        cap.p[ind.id] = ev ? ev.p : null;
        cap.provenance[ind.id] = ev ? 'evidence' : (cap.inherited[ind.id] ? 'inherited' : 'none');
      });
    });
    return cap;
  }

  /* ---------- الحساب ---------- */
  /* بيرجّع ناتج النواة زي ما هو، ومعاه الحالات المعلنة (ليه مفيش رقم) */
  function compute(record, ctx) {
    var C = core();
    var r = normalise(record);
    if (!C) {
      return { ok: false, reason: 'no_core', rows: [], units: [], plan: null, totalSessions: null,
        price: null, priceReason: 'no_core', reliability: { ok: false, reason: 'no_core' }, missing: { core: true } };
    }
    var s = settingsOf(r, ctx);
    var rows = rowsOf(r, s);
    var E = C.effectiveHoursPerCycle(s);
    var plan = C.computePlan({ rows: rows, ceiling: s.ceiling, tau: s.tau, cycleHours: E, transferSessions: s.transferSessions });
    var measured = plan.rows.filter(function (x) { return x.score !== null; });
    var noAngoff = plan.rows.filter(function (x) { return x.noAngoff; }).map(function (x) { return x.id; });
    var unitPrice = C.sessionPrice(priceParams(r.price));
    var reliability = reliabilityOf(r, plan.rows, s);
    /* البوابة: قدرة متقاسة من غير هدف أنجوف = حساب مالوش مدخل، مش صفر جلسة.
       بنوقف قبل أي عدد وقبل أي سعر، والسبب هو الهدف الناقص نفسه. */
    var noTarget = plan.rows.filter(function (x) { return x.score !== null && x.noAngoff; }).map(function (x) { return x.id; });
    if (noTarget.length) {
      return {
        ok: false, reason: 'no_angoff', blockedBy: noTarget,
        settings: s, cycleHours: E,
        rows: plan.rows, plan: plan, units: unitsOf(plan),
        measuredCount: measured.length,
        unmeasured: plan.rows.filter(function (x) { return x.score === null; }).map(function (x) { return x.id; }),
        noAngoff: noAngoff,
        totalSessions: null,
        price: null, priceReason: null,
        unitPrice: unitPrice,
        reliability: reliability,
        sdiff: reliability.ok ? reliability.sdiff : null,
        threshold: reliability.ok ? reliability.threshold : null
      };
    }
    var totalSessions = measured.length ? plan.total : null;
    var priceOut = priceOf(r, totalSessions);
    return {
      ok: true,
      reason: measured.length ? null : 'no_measurement',
      settings: s, cycleHours: E,
      rows: plan.rows, plan: plan, units: unitsOf(plan),
      measuredCount: measured.length, unmeasured: plan.rows.filter(function (x) { return x.score === null; }).map(function (x) { return x.id; }),
      noAngoff: noAngoff,
      totalSessions: totalSessions,
      price: priceOut,
      /* السبب الأهم الأول: مفيش قياس = مفيش تقدير، حتى لو سعر الساعة كمان مش متحدد */
      priceReason: priceOut ? null : (!measured.length ? 'no_measurement' : (unitPrice === null ? 'no_hourly' : 'no_measurement')),
      unitPrice: unitPrice,
      reliability: reliability,
      sdiff: reliability.ok ? reliability.sdiff : null,
      threshold: reliability.ok ? reliability.threshold : null
    };
  }

  /* نص الحالة: ليه مفيش رقم، وإيه الناقص بالظبط. البرنامج بيقولها بدل ما يملأ رقم. */
  var WHY = {
    no_core: 'النواة الحسابية مش محمّلة، فمفيش أي رقم بيتحسب.',
    no_measurement: 'مفيش مؤشرات متقاسة، فمفيش درجة ولا فجوة ولا عدد جلسات. املا القياس الأول.',
    /* السبب الحقيقي لما يبقى فيه قياس ومالوش هدف: الهدف الناقص، مش سعر الساعة */
    no_angoff: 'فيه قدرة متقاسة من غير هدف أنجوف: مؤشراتها مش مربوطة ببند مرصد مستقل بيحدد الهدف، فمفيش عدد جلسات. السبب هو الهدف الناقص.',
    no_hourly: 'سعر ساعة المدرب مش متحدد، فمفيش سعر.',
    no_r: 'مفيش معامل ثبات (تقييم تاني أو حكم مكتوب)، فمفيش خطأ قياس ولا حد تغيّر.',
    too_few_scores: 'الدرجات المقاسة أقل من إنها تطلع توزيع، فمفيش خطأ قياس.',
    zero_variance: 'الدرجات كلها زي بعضها، فالتباين صفر ومفيش خطأ قياس يتحسب.',
    too_few_pairs: 'التقييمين أقل من ٤ قدرات، فالثبات مش محسوب.',
    no_reliability: 'معامل الثبات ناقص.'
  };
  function why(code) { return WHY[code] || String(code || ''); }

  /* التغيّر: النواة بتحكم عليه بـ RCI. من غير sdiff مفيش حكم — والفرق الخام مش حكم. */
  function change(pre, post, sdiff) {
    var C = need();
    if (sdiff === null || sdiff === undefined) return { ok: false, reason: 'no_threshold' };
    var rc = C.rci({ pre: pre, post: post, sdiff: sdiff });
    if (!rc) return { ok: false, reason: 'no_values' };
    return { ok: true, rc: rc.rc, changed: rc.changed, threshold: C.round1(1.96 * sdiff) };
  }

  return {
    VERSION: VERSION,
    DEFAULTS: DEFAULTS,
    fromDiagnosis: fromDiagnosis,
    PRICE_DEFAULTS: PRICE_DEFAULTS,
    TEXT_DIM: TEXT_DIM,
    empty: empty,
    pointOf: pointOf,
    pOf: pOf,
    indicators: indicators,
    settingsOf: settingsOf,
    rowsOf: rowsOf,
    compute: compute,
    why: why,
    change: change
  };
})();
