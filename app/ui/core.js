/* app/ui/core.js — ملف مولّد من core/src. مفيش تعديل بالإيد هنا.
   المصدر: src/core.ts (sha256 8190d3a162f4) · src/price.ts (sha256 32f2540203e8)
   المولّد: build/make-core.js — الفحص: node build/make-core.js --check
   النواة دي هي اللي اتحسب عليها تقرير العميل واتعرض عليه. أي رقم على الشاشة مصدره هنا. */
(function (root) {
  'use strict';
  /* ---------- src/core.ts ---------- */
  /* rakza-core.js — نواة راكزا الحسابية.
     كل الدوال هنا نقية: بتاخد أرقام وبترجّع أرقام. مفيش كلام ومفيش تخمين مخفي.
     المقياس: ٦ قدرات × ٥ مؤشرات، كل مؤشر من ٢ (كامل) / ١ (ناقص) / ٠ (مش موجود) / null (مش متقاس).
     الهدف: طريقة أنجوف — نسبة من الحد الأقصى بيحكمها هو، مش رقم مزاجه.
     الجلسات: منحنى تعلّم أُسّي، ومعاه وقت التطبيق الأسبوعي.
     التوقّع: بيتحسب قبل التدريب، وبيتحقق بعده بفرق أكبر من خطأ القياس (RCI). */

  const CAPABILITIES = [
    { id: 'c1', name: 'تحديد ما يقدمه', what: 'إيه بالظبط، ولمين، وبديل إيه' },
    { id: 'c2', name: 'قراءة اللي قدامه', what: 'مستواه، واللي عايزه فعلاً، والقيد اللي عنده' },
    { id: 'c3', name: 'الوصول إليه', what: 'يحط الحاجة قدامه بشكل بيتصرف عليه' },
    { id: 'c4', name: 'التسعير', what: 'يحوّل القيمة لرقم ويشرحه' },
    { id: 'c5', name: 'التنفيذ باليد', what: 'يعمل الشغل بمعيار مرئي' },
    { id: 'c6', name: 'القياس والتعديل', what: 'يعرف اللي حصل ويغيّر خطوة' },
  ];

  /* المؤشرات: كل واحد بيتقاس على شغل حقيقي، وله قاعدة عدّ مكتوبة.
     من غير قاعدة عدّ، المؤشر ده رأي مش قياس. */
  const INDICATORS = {
    c1: [
      { id: 'c1i1', text: 'بيقول اللي بيقدمه في جملة واحدة بكلامه هو', rule: 'الجملة مكتوبة أو مسجّلة بلفظه، مش «أيوه عندي جملة»' },
      { id: 'c1i2', text: 'بيسمّي اللي بيشتري بالاسم والوظيفة', rule: 'اسم أو وظيفة محددة، ومين بيوقّع، في آخر ٣ عملاء' },
      { id: 'c1i3', text: 'بيسمّي البديل اللي العميل بيستخدمه دلوقتي', rule: 'بديل مذكور بالاسم في كلامه، مش «مفيش حد»' },
      { id: 'c1i4', text: 'موقفه من السعر متسق في مكانين مختلفين', rule: 'قارن الفورم بكلامه: نفس الموقف ولا متناقض' },
      { id: 'c1i5', text: 'بيسمّي فرق واحد العميل يقدر يشوفه', rule: 'فرق ملموس (رقم، وقت، ضمان)، مش «جودة أحسن»' },
    ],
    c2: [
      { id: 'c2i1', text: 'بيسأل عن القيد (فلوس، وقت، سلطة) قبل ما يعرض', rule: 'في تسجيل مكالمة أو ملاحظة مكتوبة، مش في الاستبيان' },
      { id: 'c2i2', text: 'بيعيد اللي العميل عايزه بكلام العميل قبل ما يعرض', rule: 'جملة العميل متكررة بلفظها في التسجيل' },
      { id: 'c2i3', text: 'بيفرّق بين اللي العميل قاله واللي بيحتاجه فعلاً', rule: 'قال الحاجة التانية بصريح لفظه' },
      { id: 'c2i4', text: 'بيعرف مين صاحب القرار', rule: 'قال مين بيوقّع، في آخر صفقة' },
      { id: 'c2i5', text: 'بيعرف حجم العميل قبل ما يعرض', rule: 'رقم أو وصف محدد، مش «شركة كبيرة»' },
    ],
    c3: [
      { id: 'c3i1', text: 'بيوصل لعميل جديد بغير ترشيح', rule: 'قناة مكتوبة بتتكرر، وفيها عميل جديد في آخر ٣ شهور' },
      { id: 'c3i2', text: 'بيعمل متابعة في ميعاد محدد من غير ما يستنى رد', rule: 'ميعاد متفق عليه، مش «لما العميل يرد»' },
      { id: 'c3i3', text: 'كل متابعة بتحرّك خطوة (بتطلب قرار أو بتقفل)', rule: 'آخر ٣ متابعات كل واحدة طلبت حاجة محددة' },
      { id: 'c3i4', text: 'عنده عرض أو رسالة مكتوبة بيسيبها للعميل', rule: 'الملف موجود ومتكرر، مش اتصال بس' },
      { id: 'c3i5', text: 'عنده أكتر من مصدر عملاء', rule: 'مصدرين مختلفين على الأقل بيجيبوا عملاء' },
    ],
    c4: [
      { id: 'c4i1', text: 'بيسعّر حاجة لسه ما سعّرهاش بنفس الطريقة', rule: 'سعر جديد اتقال في آخر شهر، مش سعر ثابت' },
      { id: 'c4i2', text: 'بيشرح الرقم من مكوّناته', rule: 'تكلفة + وقت + مخاطرة + هامش، مقسومة على حاجة' },
      { id: 'c4i3', text: 'بيدافع عن الفرق مش عن السعر', rule: 'في اعتراض سعر مسجّل، رد بفرق مش بخصم' },
      { id: 'c4i4', text: 'بيعرف الحد اللي تحته مايبيعش', rule: 'رقم بيقوله، ومش بيعديه' },
      { id: 'c4i5', text: 'سعره متسق مع موقعه', rule: 'مش أرخص وأغلى في نفس الوقت' },
    ],
    c5: [
      { id: 'c5i1', text: 'بينفّذ الشغل بنفسه قدام العميل', rule: 'اتشاف مرة واحدة على الأقل' },
      { id: 'c5i2', text: 'جودة الشغل متقاسة بمعيار مكتوب', rule: 'قائمة فحص أو عيّنة معتمدة' },
      { id: 'c5i3', text: 'بيسلّم في الميعاد المتفق', rule: 'آخر ٣ تسليمات بميعادها' },
      { id: 'c5i4', text: 'بيعمل الشغل من غير ما حد يعمله معاه', rule: 'اتشاف لوحده' },
      { id: 'c5i5', text: 'الشغل بيعدّي على مراجعة قبل التسليم', rule: 'خطوة مراجعة موجودة ومكتوبة' },
    ],
    c6: [
      { id: 'c6i1', text: 'بيعرف أرقامه الأساسية', rule: 'عملاء، متوسط الصفقة، نسبة اللي بيتحوّل — بأرقام مش وصف' },
      { id: 'c6i2', text: 'بيقيس حاجة واحدة على الأقل كل شهر', rule: 'سجل شهري موجود' },
      { id: 'c6i3', text: 'بيغيّر خطوة واحدة بناءً على الرقم', rule: 'تغيير مذكور بتاريخه بعد قراءة الرقم' },
      { id: 'c6i4', text: 'عنده مكان مكتوب الأرقام فيه', rule: 'ورقة أو ملف بيتفتح' },
      { id: 'c6i5', text: 'بيفرّق بين سبب الخسارة والمرحلة اللي خسر فيها', rule: 'قال السبب، مش بس المرحلة' },
    ],
  };

  const NULL_SCORE = null;

  /* ---------- ٠) الخريطة: رسم بياني موجّه للقدرات ----------
     العقدة قدرة، والحرف "قبل" يعني إن التانية ما تتعلمش قبل الأولى.
     تلات حروف من كلامه في المنهج، وحرفين استنتاج من التصميم (مكتوب على كل واحد). */
  const PREREQUISITES = [
    { from: 'c1', to: 'c2', basis: 'المنهج: ما يُقرأ اللي قدامه قبل ما يعرف هو بيقدم إيه' },
    { from: 'c2', to: 'c4', basis: 'المنهج: ما يتسعّرش اللي ما اتعرفش قيمته عند اللي قدامه' },
    { from: 'c5', to: 'c6', basis: 'المنهج: ما يتقاسش اللي ما اتنفذش' },
    { from: 'c1', to: 'c5', basis: 'استنتاج: اللي بينفّذه بإيده هو اللي حدّده' },
    { from: 'c2', to: 'c3', basis: 'استنتاج: ما يوصلش لحد قبل ما يقراه' },
  ];

  function graphOf(ids, edges = PREREQUISITES) {
    const has = new Set(ids);
    const adj = {}, radj = {};
    ids.forEach((id) => { adj[id] = []; radj[id] = []; });
    edges.forEach((e) => {
      if (has.has(e.from) && has.has(e.to)) { adj[e.from].push(e.to); radj[e.to].push(e.from); }
    });
    return { adj, radj };
  }

  /* كل اللي بعد العقدة في الرسم (بحث بالعرض) */
  function reachableFrom(id, adj) {
    const seen = new Set();
    const queue = [...(adj[id] || [])];
    while (queue.length) {
      const x = queue.shift();
      if (seen.has(x)) continue;
      seen.add(x);
      queue.push(...(adj[x] || []));
    }
    return seen;
  }

  /* كل اللي قبل العقدة (لازم يتحلوا قبلها) */
  function ancestorsOf(id, radj) {
    const seen = new Set();
    const queue = [...(radj[id] || [])];
    while (queue.length) {
      const x = queue.shift();
      if (seen.has(x)) continue;
      seen.add(x);
      queue.push(...(radj[x] || []));
    }
    return seen;
  }

  /* الترتيب: خوارزمية كاهن. لما أكتر من قدرة تبقى متاحة، اللي بيقفل أكتر الأول، وبعدها الأقدم في الترتيب. */
  function topoOrder(rows, edges = PREREQUISITES) {
    const ids = rows.map((r) => r.id);
    const orderOf = new Map(rows.map((r) => [r.id, r.order]));
    const { adj } = graphOf(ids, edges);
    const indeg = {};
    ids.forEach((id) => { indeg[id] = 0; });
    ids.forEach((id) => adj[id].forEach((m) => { indeg[m] += 1; }));
    const score = new Map(blockingScores(rows, edges).map((b) => [b.id, b.blockedGap]));
    const ready = ids.filter((id) => indeg[id] === 0);
    const out = [];
    while (ready.length) {
      ready.sort((a, b) => (score.get(b) || 0) - (score.get(a) || 0) || orderOf.get(a) - orderOf.get(b));
      const n = ready.shift();
      out.push(n);
      adj[n].forEach((m) => { indeg[m] -= 1; if (indeg[m] === 0) ready.push(m); });
    }
    return { order: out, cycle: out.length !== ids.length };
  }

  /* اللي بيقفل أكتر: لكل قدرة عليها فجوة، مجموع فجوات اللي بعدها في الرسم */
  function blockingScores(rows, edges = PREREQUISITES) {
    const { adj } = graphOf(rows.map((r) => r.id), edges);
    const gap = new Map(rows.map((r) => [r.id, r.gap]));
    const name = new Map(rows.map((r) => [r.id, r.name]));
    return rows
      .filter((r) => r.gap !== null && r.gap > 0)
      .map((r) => {
        const down = [...reachableFrom(r.id, adj)].filter((id) => (gap.get(id) || 0) > 0);
        return {
          id: r.id, name: r.name, gap: r.gap,
          blockedCount: down.length,
          blockedGap: round1(down.reduce((a, id) => a + (gap.get(id) || 0), 0)),
          blockedNames: down.map((id) => name.get(id)),
        };
      })
      .sort((a, b) => b.blockedGap - a.blockedGap || b.gap - a.gap);
  }

  /* أطول سلسلة بالجلسات: برمجة ديناميكية على رسم بدون دورات */
  function criticalChain(rows, edges = PREREQUISITES) {
    const { order } = topoOrder(rows, edges);
    const { radj } = graphOf(rows.map((r) => r.id), edges);
    const byId = new Map(rows.map((r) => [r.id, r]));
    const best = {}, prev = {};
    order.forEach((id) => {
      const w = byId.get(id)?.sessions || 0;
      best[id] = w; prev[id] = null;
      (radj[id] || []).forEach((p) => {
        const cand = (best[p] || 0) + w;
        if (cand > best[id]) { best[id] = cand; prev[id] = p; }
      });
    });
    let end = null;
    order.forEach((id) => { if (end === null || best[id] > best[end]) end = id; });
    const chain = [];
    for (let x = end; x; x = prev[x]) chain.unshift(x);
    return { chain, chainNames: chain.map((id) => byId.get(id)?.name || id), sessions: end ? best[end] : 0 };
  }

  /* مجموعة القدرات اللي لازم تتحل: اللي عليها فجوة وكل اللي قبلها */
  function requiredSet(rows, edges = PREREQUISITES) {
    const { radj } = graphOf(rows.map((r) => r.id), edges);
    const need = new Set();
    rows.filter((r) => r.gap !== null && r.gap > 0).forEach((r) => {
      need.add(r.id);
      ancestorsOf(r.id, radj).forEach((id) => need.add(id));
    });
    const order = topoOrder(rows, edges).order.filter((id) => need.has(id));
    return { ids: order, names: order.map((id) => rows.find((r) => r.id === id)?.name || id) };
  }

  /* المدى: كل احتمالات القدرات اللي مش متقاسة (فاضية أو واصلة)، وكل احتمال بيتحسب لوحده */
  function planScenarios(rows, opts) {
    const unknown = rows.filter((r) => r.score === null);
    const out = [];
    for (let mask = 0; mask < (1 << unknown.length); mask++) {
      const filled = rows.map((r) => {
        if (r.score !== null) return r;
        const i = unknown.indexOf(r);
        return { ...r, score: mask & (1 << i) ? 0 : r.target, assumed: true };
      });
      const plan = computePlan({ ...opts, rows: filled });
      out.push({
        mask,
        emptyNames: unknown.filter((_, i) => mask & (1 << i)).map((r) => r.name),
        total: plan.total,
      });
    }
    const totals = out.map((s) => s.total);
    return {
      min: Math.min(...totals), max: Math.max(...totals),
      minCase: out.find((s) => s.total === Math.min(...totals)),
      maxCase: out.find((s) => s.total === Math.max(...totals)),
      scenarios: out, unknownCount: unknown.length,
    };
  }

  /* ---------- ١) درجة القدرة من مؤشراتها ---------- */
  function scoreCapability(points, maxPerIndicator = 2, minMeasured = 3) {
    const measured = points.filter((p) => typeof p === 'number');
    const sum = measured.reduce((a, b) => a + b, 0);
    const ok = measured.length >= minMeasured;
    const score = measured.length ? (100 * sum) / (maxPerIndicator * measured.length) : null;
    return {
      score: ok ? round1(score) : null,
      raw: round1(score),
      sum,
      measured: measured.length,
      missing: points.length - measured.length,
      ok,
    };
  }

  /* ---------- ٢) الهدف بطريقة أنجوف ---------- */
  /* p لكل مؤشر: نسبة اللي واصلين لمستوى الهدف اللي هياخدوا ٢ على المؤشر ده.
     الهدف = ١٠٠ × مجموع(٢×p) ÷ (٢×عدد المؤشرات). */
  function angoffTarget(ps, maxPerIndicator = 2, floor = 70) {
    const max = maxPerIndicator * ps.length;
    const raw = (100 * ps.reduce((a, p) => a + p * maxPerIndicator, 0)) / max;
    return { raw: round1(raw), target: round1(Math.max(raw, floor)), floorApplied: raw < floor };
  }

  /* ---------- ٣) الفجوة ---------- */
  function gapOf(score, target) {
    if (score === null || score === undefined) return null;
    return round1(Math.max(0, target - score));
  }

  /* أول قدرة في الترتيب عليها فجوة = البوابة. الباقي واقف عليها. */
  function blockingCapability(rows, edges = PREREQUISITES) {
    const withGap = rows.map((r) => ({ ...r, gap: r.gap === undefined ? gapOf(r.score, r.target) : r.gap }));
    const top = blockingScores(withGap, edges)[0];
    if (!top) return null;
    return {
      id: top.id, name: top.name, gap: top.gap,
      downstreamGaps: top.blockedGap, downstreamCount: top.blockedCount,
      downstreamNames: top.blockedNames,
    };
  }

  /* ---------- ٤) الساعات اللازمة ثم عدد الجلسات ---------- */
  /* منحنى تعلّم أُسّي: S(h) = M − (M − S₀)·e^(−h/τ)
     ⟹  h* = τ · ln( (M − S₀) / (M − T) ) */
  function hoursToTarget({ score, target, ceiling = 95, tau = 6 }) {
    if (score === null || score === undefined) return null;
    if (score >= target) return 0;
    if (target >= ceiling) return Infinity; /* مستحيل بالسقف ده — بيتحوّل لحالة معلنة في computePlan */
    return round2(tau * Math.log((ceiling - score) / (ceiling - target)));
  }

  /* الساعات الفعّالة في الدورة الواحدة: الجزء العملي من الجلسة + التطبيق الأسبوعي × جودته */
  function effectiveHoursPerCycle({ sessionMinutes = 60, handsOnShare = 0.7, weeklyHours = 3, applicationFactor = 0.5 }) {
    return round2((sessionMinutes * handsOnShare) / 60 + weeklyHours * applicationFactor);
  }

  function sessionsFor({ hours, cycleHours }) {
    if (hours === null || hours === undefined) return null;
    if (hours === 0) return 0;
    if (!isFinite(hours)) return Infinity;
    return Math.ceil(hours / cycleHours - 1e-9);
  }

  /* ---------- ٥) التوقّع ---------- */
  /* الدرجة المتوقعة بعد N جلسة على نفس المقياس */
  function predictScore({ score, ceiling = 95, tau = 6, sessions, cycleHours }) {
    if (score === null || score === undefined) return null;
    const h = sessions * cycleHours;
    return round1(ceiling - (ceiling - score) * Math.exp(-h / tau));
  }

  /* ---------- ٦) ثبات المقياس والفرق اللي يستاهل ---------- */
  /* خطأ القياس من توزيع درجات قياس واحد ومن معامل الثبات r:
     SEM = SD·√(1−r)   و   S_diff = √2·SEM   و   حد التغيّر الحقيقي = 1.96·S_diff
     SD هو توزيع الدرجات في القياس الواحد. توزيع مجمّع على مقيّمين بيضخّم التباين بتأثير المقيّم. */
  function measurementError({ scores, r }) {
    const xs = (scores || []).filter((x) => typeof x === 'number' && isFinite(x));
    if (xs.length < 2) return { ok: false, reason: 'too_few_scores', n: xs.length };
    const sd = sdOf(xs);
    if (!isFinite(sd) || sd === 0) return { ok: false, reason: 'zero_variance', n: xs.length, sd: 0 };
    if (typeof r !== 'number' || !isFinite(r)) return { ok: false, reason: 'no_reliability', n: xs.length, sd: round2(sd) };
    const sem = sd * Math.sqrt(Math.max(0, 1 - r));
    const sdiff = Math.SQRT2 * sem;
    return {
      ok: true, n: xs.length,
      sd: round2(sd), r: round2(r), sem: round2(sem), sdiff: round2(sdiff),
      rciThreshold: round1(1.96 * sdiff),
    };
  }

  function reliabilityBand(r) {
    if (typeof r !== 'number' || !isFinite(r)) return 'مش متحسب';
    return r < 0.5 ? 'ضعيف' : r < 0.75 ? 'متوسط' : r < 0.9 ? 'كويس' : 'ممتاز';
  }

  /* r من مقيّمين على نفس القدرات. SD من القياس الأول، مش مجمّع على الاتنين. */
  function reliability({ raterA, raterB }) {
    const pairs = raterA.map((a, i) => [a, raterB[i]]).filter(([a, b]) => typeof a === 'number' && typeof b === 'number');
    const n = pairs.length;
    if (n < 4) return { ok: false, n, reason: 'too_few_pairs' };
    const r = pearson(pairs);
    if (!isFinite(r)) return { ok: false, n, reason: 'zero_variance' };
    const me = measurementError({ scores: pairs.map((pair) => pair[0]), r });
    if (!me.ok) return { ok: false, n, reason: me.reason };
    return {
      ok: true, n, r: round2(r), band: reliabilityBand(r),
      sd: me.sd, sem: me.sem, sdiff: me.sdiff, rciThreshold: me.rciThreshold,
    };
  }

  function rci({ pre, post, sdiff }) {
    if (pre === null || post === null || !sdiff) return null;
    const rc = (post - pre) / sdiff;
    return { rc: round2(rc), changed: Math.abs(rc) > 1.96 };
  }

  /* إعادة معايرة τ من قياسين: τ = h ÷ ln((M − S₀)/(M − S₁)) */
  function recalibrateTau({ score0, score1, ceiling = 95, hoursUsed }) {
    if (!(score1 > score0) || score1 >= ceiling) return null;
    return round2(hoursUsed / Math.log((ceiling - score0) / (ceiling - score1)));
  }

  /* ---------- أدوات ---------- */
  function round1(x) { return Math.round(x * 10) / 10; }
  function round2(x) { return Math.round(x * 100) / 100; }
  function sdOf(xs) {
    const m = xs.reduce((a, b) => a + b, 0) / xs.length;
    const v = xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1);
    return Math.sqrt(v);
  }
  function pearson(pairs) {
    const xs = pairs.map((p) => p[0]);
    const ys = pairs.map((p) => p[1]);
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    let num = 0, dx = 0, dy = 0;
    for (let i = 0; i < xs.length; i++) {
      num += (xs[i] - mx) * (ys[i] - my);
      dx += (xs[i] - mx) ** 2;
      dy += (ys[i] - my) ** 2;
    }
    return num / Math.sqrt(dx * dy);
  }

  /* ---------- الحساب الكامل لمجموعة قدرات ---------- */
  function computePlan({ rows, ceiling = 95, tau = 6, cycleHours = 2.2, transferSessions = 1, sdiff = null }) {
    const ordered = [...rows].sort((a, b) => a.order - b.order);
    const out = ordered.map((r) => {
      const gap = gapOf(r.score, r.target);
      const hours = r.inScope && gap !== null ? hoursToTarget({ score: r.score, target: r.target, ceiling, tau }) : null;
      const unreachable = hours !== null && !isFinite(hours);
      const sessions = hours === null || unreachable ? null : sessionsFor({ hours, cycleHours });
      const predicted = sessions === null ? null : predictScore({ score: r.score, ceiling, tau, sessions, cycleHours });
      return { ...r, gap, hours, sessions, predicted, unreachable };
    });
    const trained = out.filter((r) => r.sessions !== null && r.sessions > 0);
    const total = trained.reduce((a, r) => a + r.sessions, 0) + (trained.length ? transferSessions : 0);
    const unreachable = out.filter((r) => r.unreachable);
    return {
      rows: out, total, trainedCount: trained.length, transferSessions,
      gate: blockingCapability(out),
      unreachable, unreachableNames: unreachable.map((r) => r.name),
    };
  }


  /* ---------- src/price.ts ---------- */
  /* price.ts — السعر: نفس الحساب اللي كان في scripts/report.mjs (سطر ٤٢–٤٤)، منقول هنا
     عشان السعر يبقى في النواة زي باقي الأرقام، مش في مولّد التقرير.
     سعر الساعة ٤٠٠ جنيه × ١٫٥ ساعة مدرب للجلسة = ٦٠٠
     + ٢٠٪ احتمالية إعادة الجلسة = ١٢٠
     + ٢٥٪ هامش = ١٨٠
     = ٩٠٠ جنيه للجلسة. */

  const PRICE_DEFAULTS = {
    hourly: 400,          // سعر ساعة المدرب — بيغيّره هو في الإعدادات
    retake: 0.2,          // احتمالية إعادة الجلسة (حكم مكتوب، مش رقم من الهوا)
    margin: 0.25,         // الهامش
    hoursPerSession: 1.5, // ساعة جلسة + نص ساعة تحضير ومتابعة
  };

  /* سعر الجلسة الواحدة. من غير سعر ساعة (hourly) مفيش سعر خالص — null، مش صفر. */
  function sessionPrice({ hourly = null, retake = PRICE_DEFAULTS.retake, margin = PRICE_DEFAULTS.margin, hoursPerSession = PRICE_DEFAULTS.hoursPerSession } = {}) {
    if (typeof hourly !== 'number' || !isFinite(hourly) || hourly <= 0) return null;
    if (typeof retake !== 'number' || !isFinite(retake) || retake < 0) return null;
    if (typeof margin !== 'number' || !isFinite(margin) || margin < 0) return null;
    if (typeof hoursPerSession !== 'number' || !isFinite(hoursPerSession) || hoursPerSession <= 0) return null;
    return Math.round(hourly * hoursPerSession * (1 + retake) * (1 + margin));
  }

  /* سعر الخطة: عدد الجلسات × سعر الجلسة. عدد الجلسات جاي من computePlan، مش من هنا. */
  function planPrice({ sessions = null, ...price } = {}) {
    const unit = sessionPrice(price);
    if (unit === null) return null;
    if (sessions === null || sessions === undefined || !isFinite(sessions)) return null;
    return { unit, sessions, total: sessions * unit };
  }


  var API = {
    CAPABILITIES: CAPABILITIES,
    INDICATORS: INDICATORS,
    NULL_SCORE: NULL_SCORE,
    PREREQUISITES: PREREQUISITES,
    graphOf: graphOf,
    reachableFrom: reachableFrom,
    ancestorsOf: ancestorsOf,
    topoOrder: topoOrder,
    blockingScores: blockingScores,
    criticalChain: criticalChain,
    requiredSet: requiredSet,
    planScenarios: planScenarios,
    scoreCapability: scoreCapability,
    angoffTarget: angoffTarget,
    gapOf: gapOf,
    blockingCapability: blockingCapability,
    hoursToTarget: hoursToTarget,
    effectiveHoursPerCycle: effectiveHoursPerCycle,
    sessionsFor: sessionsFor,
    predictScore: predictScore,
    measurementError: measurementError,
    reliabilityBand: reliabilityBand,
    reliability: reliability,
    rci: rci,
    recalibrateTau: recalibrateTau,
    round1: round1,
    round2: round2,
    computePlan: computePlan,
    PRICE_DEFAULTS: PRICE_DEFAULTS,
    sessionPrice: sessionPrice,
    planPrice: planPrice,
    SOURCES: [
      {
        "file": "src/core.ts",
        "sha256": "8190d3a162f4ae57c0bef8d343a1a9acdeaa31d0be80b323dab8de7c2384e634"
      },
      {
        "file": "src/price.ts",
        "sha256": "32f2540203e8b00f6f3d5c608c2d91fe58202c4cca2e51999060424f6d978c64"
      }
    ],
    exported: ["CAPABILITIES","INDICATORS","NULL_SCORE","PREREQUISITES","graphOf","reachableFrom","ancestorsOf","topoOrder","blockingScores","criticalChain","requiredSet","planScenarios","scoreCapability","angoffTarget","gapOf","blockingCapability","hoursToTarget","effectiveHoursPerCycle","sessionsFor","predictScore","measurementError","reliabilityBand","reliability","rci","recalibrateTau","round1","round2","computePlan","PRICE_DEFAULTS","sessionPrice","planPrice"]
  };
  root.RakzaCore = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
