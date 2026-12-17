/* reports.js — تقريرين من نفس التحليل: داخلي لصاحب الشغل، وتقرير للعميل.
   القاعدة اللي بتحمي الشغل: تقرير العميل بيتبني من قائمة مسموح بها (allowlist)،
   مش بفلترة تقرير داخلي. أي حاجة مش في القائمة مش بتوصل للعميل، حتى لو اتحسبت.
   وكل تقرير للعميل بيعدّي على فحص تسريب قبل ما يطلع. */
window.RakzaReports = (function () {
  'use strict';

  var VERSION = '1.0.0';

  /* اللي مسموح يظهر في تقرير العميل — بالاسم، مش بالنفي */
  var CLIENT_ALLOW = {
    /* غلاف داخلي: بيتبني في الكود وبس، ومش بيترسم في التقرير */
    kind: true,
    version: true,
    brand: true,
    clientName: true,
    date: true,
    goal: true,          /* الهدف اللي هو نفسه كتبه في الفورم */
    competencies: ['name', 'level', 'quote', 'question'],
    /* كل محور اتقاس بياخد سطره، والمحاور اللي مااتقاستش بتظهر «مش مقاس» */
    axes: ['name', 'question', 'quote', 'meaning', 'evidenceCount'],
    notMeasured: ['name', 'why'],
    measured: ['count', 'total'],
    plan: ['sessions', 'minutes', 'weeks', 'startNote', 'practiceShare', 'covers', 'uncovered'],
    covers: ['n', 'competency', 'axis', 'measure'],
    homework: true,
    signature: true
  };

  /* كلمات وأرقام داخلية ممنوعة في أي تقرير للعميل */
  var FORBIDDEN_WORDS = ['قاعدة', 'القواعد', 'قواعد', 'المصدر', 'مصدر', 'تناقض', 'تناقضات', 'إشارة', 'إشارات',
    'خطورة', 'ثقة', 'هامش', 'خصم', 'متوسط السوق', 'مكتبة القواعد', 'rule', 'source', 'confidence', 'severity'];
  var FORBIDDEN_PATTERNS = [/\bsev[-_ ]?\d/i, /rackham|jordan|dixon|kahneman|cialdini|locke|kalyuga|cepeda|baldwin|hattie|flanagan|reynolds/i];

  var LEVEL_NAMES = ['مبتدئ', 'متوسط', 'متقدم'];

  var DIM_AR = { offer: 'المنتج والسعر', team: 'الفريق', process: 'طريقة البيع', problem: 'المشكلة', money: 'الأرقام', buyer: 'العميل وقراره' };
  function dimAr(d) { return DIM_AR[d] || d; }

  function fmt(kind, n) {
    var T = window.RakzaTraining;
    if (T) {
      if (kind === 'weeks' && T.weeksTxt) return T.weeksTxt(n);
      if (kind === 'sess' && T.sessTxt) return T.sessTxt(n);
      if (kind === 'n' && T.arN) return T.arN(n);
    }
    return String(n);
  }

  /* نص السؤال من المفتاح: التقرير بيتكلم بالمتن اللي العميل شافه، مش بكود داخلي */
  function qText(qid) {
    var id = String(qid || '');
    if (!id) return '';
    var E = window.RakzaEngine;
    if (E && E.BANK) {
      for (var i = 0; i < E.BANK.length; i++) { if (E.BANK[i].id === id) return String(E.BANK[i].q); }
    }
    var L = window.RakzaLib;
    if (L && L.questions) {
      var q = L.questions[id];
      if (q && q.q) return String(q.q);
    }
    return id;
  }

  /* توقيت الفويس نوت اللي جت منه الإجابة، لو محفوظ مع العميل */
  var AR_D = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  function arNum(n) { return String(n).replace(/[0-9]/g, function (d) { return AR_D[+d]; }); }
  var AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  /* تاريخ للعميل بالعربي: ١٠ ديسمبر ٢٠٢٦ — مفيش أرقام لاتينية في ورقة بتطلع بره */
  function dateAr(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').slice(0, 10));
    if (!m) return String(iso || '');
    return arNum(+m[3]) + ' ' + AR_MONTHS[+m[2] - 1] + ' ' + arNum(+m[1]);
  }
  function mmssTxt(ms) {
    var sec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
    return arNum(Math.floor(sec / 60)) + ':' + arNum(('0' + (sec % 60)).slice(-2));
  }
  function voiceOfQid(rec, qid) {
    var v = rec && rec.voice && rec.voice.byQuestion ? rec.voice.byQuestion[qid] : null;
    if (!v || !v.cite) return null;
    return { at: mmssTxt(v.cite.from), text: String(v.cite.text || ''), more: Number(v.cite.more) || 0 };
  }

  function levelWord(score) {
    var n = Number(score);
    if (isNaN(n)) return 'مفيش دليل';
    return LEVEL_NAMES[Math.max(0, Math.min(2, Math.round(n)))] || 'مفيش دليل';
  }

  /* ---------- التقرير الداخلي: كل حاجة، لحد اللي مكتوب ليه ---------- */
  function buildInternal(rec, R, plan, opts) {
    opts = opts || {};
    var ctx = (plan && plan.ctx) || {};
    /* الإسناد: لو التحليل (بالمواد المربوطة) وصل، كل حكم بياخد مصاديره من نفس محوره،
       واللي مفيش له مصدر بيتكتب «من غير مصدر» — مفيش إسناد لمصدر قريب. */
    var CITE = (typeof window !== 'undefined' && window.RakzaCitations) ? window.RakzaCitations : null;
    var verdictsIn = (R && R.verdicts) || [];
    var citationIndex = {};
    var citations = [];
    if (CITE && opts.analysis) {
      verdictsIn = CITE.attach(verdictsIn, opts.analysis);
      citationIndex = CITE.index(opts.analysis);
      citations = CITE.appendix(verdictsIn, opts.analysis);
    }
    var rep = {
      kind: 'internal',
      version: VERSION,
      brand: 'راكزا — التشخيص',
      clientName: rec.name || 'بدون اسم',
      date: (opts.at || new Date().toISOString()).slice(0, 10),
      pack: { version: (R && R.version) || '', date: (R && R.packDate) || '', rules: (R && R.rulesTotal) || 0 },
      methods: (R && R.methods) || null,
      /* سطر التحويل: أي موديل حوّل، وكام مقطع اترفض — بيظهر في التقرير الداخلي */
      transcribe: (function () {
        var f = rec && rec.follow;
        if (!f || !Array.isArray(f.notes) || !f.notes.length) return null;
        var models = {};
        var ms = 0;
        f.notes.forEach(function (n) {
          var label = n && n.model ? String(n.model) : 'غير معروف';
          if (n && n.sizeMismatch) label += ' — الملف اللي في مكانه مقاسه ' + Math.round(Number(n.modelBytes || 0) / 1048576) + ' ميجا بدل ' + Math.round(Number(n.expectedBytes || 0) / 1048576) + ' ميجا';
          if (n && n.fellBack) label += ' (المطلوب ' + String(n.requestedModel || '') + '، نزل تلقائي: ' + String(n.fallbackReason || '').slice(0, 80) + ')';
          models[label] = (models[label] || 0) + 1;
          ms += Number(n.ms || 0);
        });
        var rejected = (f.review || []).filter(function (rv) { return rv && rv.rejected; }).length;
        return { models: Object.keys(models).map(function (k) { return k + ' (' + models[k] + ')'; }).join('، '), ms: ms, rejected: rejected, notes: f.notes.length };
      })(),
      goal: (rec.answers && rec.answers.q_goal) || '',
      citations: citations,
      citationIndex: citationIndex,
      verdicts: verdictsIn.map(function (v) {
        return {
          dim: v.name, headline: v.headline, why: v.why, source: v.source, confidence: v.confidence,
          citations: v.citations || [], unsourced: !!v.unsourced, citationNote: v.citationNote || '',
          evidence: (v.evidence || []).map(function (e) {
            return { q: qText(e.q), qid: e.q, a: String(e.value), voice: voiceOfQid(rec, e.q) };
          })
        };
      }),
      voiceStats: (function () {
        var total = 0, withVoice = 0;
        (R && R.verdicts || []).forEach(function (v) {
          (v.evidence || []).forEach(function (e) { total++; if (voiceOfQid(rec, e.q)) withVoice++; });
        });
        return { total: total, withVoice: withVoice };
      })(),
      conflicts: (R && R.conflicts || []).map(function (c) { return { id: c.id, text: c.text }; }),
      inferred: (R && R.verdicts || []).filter(function (v) { return !v.source; }).map(function (v) { return v.name; }),
      confirms: (R && R.confirms || []).map(function (c) { return { id: c.id, text: c.text }; }),
      gaps: (R && R.gaps) || { answeredWithoutRule: [], dimsWithoutEvidence: [] },
      signals: (R && R.fired || []).map(function (f) { return { id: f.id, signal: f.signal, sev: f.sev }; }),
      plan: plan ? { split: plan.split, sessions: plan.sessions, totalSessions: plan.totalSessions,
        units: plan.units || [], price: plan.price || null, priceReason: plan.priceReason || null,
        core: plan.core || null, weeks: plan.weeksNeeded, tradeoffs: plan.tradeoffs,
        sources: plan.sources || null, measures: plan.measures || [], practiceShare: plan.split ? plan.split.practiceShare : null } : null,
      analyses: opts.analyses || null,
      diffs: opts.diffs || null,
      roast: opts.roast || null,
      synthesis: opts.synthesis || null,
      analysisUsed: opts.analysisUsed || null,
      ctx: ctx
    };
    return rep;
  }

  /* ---------- إجابة المبيعات: بتتسجل داخليًا، ومابتتكتبش في ورقة العميل ----------
     سؤالين بس في البنك إجابتهم مدى فلوس للشغل نفسه: مبيعات الشهر (٥ مدايات) وإيراد آخر ٣ شهور
     (٤ مدايات). التسعة دول هما اللي ممكن يطلعوا في تقرير العميل كإجابة على السؤال، فبيتحولوا
     لجملة واحدة. دخل صاحب الشغل الشخصي (t_free_income) مش منهم: ده خط أساس وبيفضل زي ما هو. */
  var SALES_QIDS = { q_money_revenue: true, t_owner_rev: true };
  var SALES_KEPT = 'تم تسجيل إجابة المبيعات في التقرير الداخلي، ومش ظاهرة في النسخة دي.';
  function isSalesQ(id) { return !!SALES_QIDS[String(id || '')]; }

  /* ---------- تقرير العميل: من القائمة المسموح بها بس ---------- */
  function buildClient(rec, R, plan, opts) {
    opts = opts || {};
    var answers = rec.answers || {};
    /* كل محور اتقاس بياخد سطره: مفيش حذف ومفيش «أول دليل وبس».
       وكل جملة هنا لازم تكون متتبَّعة لإجابة العميل أو لنص القاعدة اللي طلعت منها. */
    /* إجابة العميل زي ما تتقال: المقياس رقم من ٥ بيتكتب «٢ من ٥» مش «2» */
    function answerText(v) {
      if (typeof v === 'number') return arNum(v) + ' من ٥';
      return String(v === undefined || v === null ? '' : v);
    }
    var axes = (R && R.verdicts || []).map(function (v) {
      var ev = (v.evidence || [])[0];
      return {
        name: v.name || dimAr(v.dim),
        question: ev ? qText(ev.q) : '',
        quote: ev ? (isSalesQ(ev.q) ? SALES_KEPT : answerText(ev.value)) : '',
        meaning: v.headline || '',
        evidenceCount: (v.evidence || []).length
      };
    });
    var seenDims = {};
    (R && R.verdicts || []).forEach(function (v) { seenDims[v.dim] = true; });

    /* أسئلة كل محور: من الفورم اللي اتعرض عليه فعلًا لو معانا، وإلا من بنك الأسئلة.
       الفرق مهم: «الفورم ماسألش» مشكلة عندنا، و«جاوبت والإجابة مش كفاية» مشكلة في المحور. */
    /* أسئلة البنك هي اللي شايلة المحور؛ أسئلة الفورم مش شايلة dim، فبناخده من البنك بالـid */
    function bankDim(qid) {
      var E = window.RakzaEngine;
      if (!E || !E.BANK) return '';
      for (var i = 0; i < E.BANK.length; i++) if (E.BANK[i].id === qid) return E.BANK[i].dim || '';
      return '';
    }
    var askedDims = null;
    if (opts.template && opts.template.sections) {
      askedDims = {};
      opts.template.sections.forEach(function (sec) {
        (sec.questions || []).forEach(function (q) {
          var d = q && q.id ? bankDim(q.id) : '';
          if (d) askedDims[d] = true;
        });
      });
    }
    function questionsForDim(dim) {
      var out = [], seen = {};
      if (opts.template && opts.template.sections) {
        opts.template.sections.forEach(function (sec) {
          (sec.questions || []).forEach(function (q) {
            if (q && q.id && !seen[q.id] && bankDim(q.id) === dim) { seen[q.id] = 1; out.push(q.id); }
          });
        });
      }
      if (!out.length) {
        var E = window.RakzaEngine;
        if (E && E.BANK) E.BANK.forEach(function (b) { if (b.dim === dim && b.id && !seen[b.id]) { seen[b.id] = 1; out.push(b.id); } });
      }
      return out;
    }
    function answeredVal(qid) {
      var v = answers[qid];
      if (v === undefined || v === null) return '';
      if (Array.isArray(v)) return v.join('، ');
      return String(v).trim();
    }
    /* سبب «مش مقاس» لكل محور: بالسؤال اللي اتسأل، أو إن الفورم ماسألش أصلًا */
    function whyNotMeasured(dim) {
      if (askedDims && !askedDims[dim]) {
        return 'الفورم ماسألش على المحور ده أصلًا — النقص عندنا إحنا، مش عندك';
      }
      var qs = questionsForDim(dim);
      var answeredQs = qs.filter(function (id) { return answeredVal(id); });
      if (!qs.length || !answeredQs.length) {
        var q0 = qs[0] ? qText(qs[0]) : '';
        return q0 ? ('مفيش إجابة على سؤالك: «' + q0 + '»') : 'مفيش إجابة كافية على المحور ده';
      }
      var q1 = answeredQs[0];
      /* إجابة سؤال المبيعات مابتتكتبش هنا كمان: هي متسجلة عند صاحب الشغل، مش في ورقة العميل */
      if (isSalesQ(q1)) return 'جاوبت على «' + qText(q1) + '» — والإجابة دي متسجلة في التقرير الداخلي، ومش مكتوبة في النسخة دي';
      return 'جاوبت على «' + qText(q1) + '» بـ«' + answeredVal(q1) + '» — والإجابة دي مش كفاية لحكم على المحور ده';
    }

    /* المحاور اللي مااتقاستش: تتكتب «مش مقاس» في نفس المكان، مش تتشال */
    var notMeasured = Object.keys(DIM_AR).filter(function (d) { return !seenDims[d]; }).map(function (d) {
      return { name: DIM_AR[d], why: whyNotMeasured(d) };
    });
    var measuredByDim = {};
    (R && R.verdicts || []).forEach(function (v) {
      var ev = (v.evidence || [])[0];
      /* إجابة سؤال المبيعات بتتحول لجملة كاملة في نسخة العميل، والدليل الداخلي زي ما هو */
      var quote = ev ? answerText(ev.value) : '';
      if (ev && isSalesQ(ev.q)) quote = SALES_KEPT;
      measuredByDim[v.dim] = { quote: quote, question: ev ? qText(ev.q) : '' };
    });
    var total = axes.length + notMeasured.length;
    /* الخطة ممكن تطلع أقصر من عدد المحاور المقاسة: بنقول أنهي محور مقاس ومش داخل جلسة،
       بدل ما الصفحة تسيب القارئ يفهم إن كل حاجة اتغطت. */
    var covers = plan ? plan.sessions.map(function (s) {
      var axis = s.dim === 'retest' ? 'كل المحاور' : (s.dim && DIM_AR[s.dim] ? DIM_AR[s.dim] : '');
      var m = measuredByDim[s.dim];
      var measure = m
        ? ('مبني على اللي اتقاس فوق: «' + m.quote + '»')
        : ((s.measure && s.measure.label) || '');
      return { n: s.n, competency: s.competency, axis: axis, measure: measure, coversAll: s.dim === 'retest' };
    }) : [];
    /* جلسة إعادة الاختبار بتقيس كل المحاور، فأي محور مش في جلسة مرقّمة بيبقى متقاس فيها.
       مفيش سطر «محور مش داخل الخطة» في تقرير عميل: يا إما الجلسة دي بتغطيه (وده الصح)،
       يا إما الخطة فعلاً ناقصة — وساعتها الحل مش سطر في ورقة العميل. */
    var coveredNames = {};
    var hasAll = false;
    covers.forEach(function (c) {
      if (c.coversAll) hasAll = true;
      else if (c.axis) coveredNames[c.axis] = true;
    });
    var uncovered = hasAll ? [] : axes.filter(function (a) { return !coveredNames[a.name]; }).map(function (a) { return a.name; });
    var rep = {
      kind: 'client',
      version: VERSION,
      brand: 'راكزا — التشخيص',
      clientName: rec.name || '',
      date: (opts.at || new Date().toISOString()).slice(0, 10),
      goal: answers.q_goal || '',
      axes: axes,
      notMeasured: notMeasured,
      measured: { count: axes.length, total: total },
      plan: plan ? {
        sessions: (plan.totalSessions === null || plan.totalSessions === undefined) ? plan.sessions.length : plan.totalSessions,
        minutes: plan.split.minutes,
        weeks: plan.weeksNeeded,
        practiceShare: plan.split.practiceShare,
        startNote: opts.startNote || 'المواعيد بتتحدد معاك',
        covers: covers,
        uncovered: uncovered
      } : null,
      homework: plan ? plan.sessions.slice(0, -1).map(function (s) { return { competency: s.competency, task: s.homework, from: s.fromBook ? s.source : '' }; }) : [],
      signature: opts.signature || ''
    };
    /* سطر السعر بيتشال من نسخة العميل هنا، مرة واحدة قبل ما النص والـHTML يتولّدوا.
       القاعدة نفسها في البوابة زي ما هي، والنص الداخلي مش من هنا. */
    return stripPriceLinesDeep(rep);
  }

  /* بيمشي على نصوص التقرير وبيشيل منها سطور «السعر: …» والمصطلح الداخلي، ومايلمسش أي حاجة تانية.
     لو اللي فضل من سطر بعد شيل المصطلح مقطوع، السطر بيرجع فاضي والرندر بيتخطاه. */
  function stripPriceLinesDeep(obj) {
    var C = window.RakzaCrossing;
    if (!C || !C.stripPriceLines) return obj;
    function cleanOne(s) {
      var t = C.stripPriceLines(s).text;
      if (C.cleanClientTerms) {
        var c = C.cleanClientTerms(t);
        if (!c.keep) return '';
        t = c.text;
      }
      return t;
    }
    function walk(v) {
      if (typeof v === 'string') return cleanOne(v);
      if (Array.isArray(v)) {
        var items = v.map(walk);
        /* عنصر كل نصوصه اتشالت = مفيش نقطة فاضية في ورقة العميل */
        return items.filter(function (x) {
          if (x === null || x === undefined) return false;
          if (typeof x === 'string') return x !== '';
          if (typeof x === 'object') return Object.keys(x).some(function (k) {
            var y = x[k];
            return typeof y === 'string' ? y !== '' : true;
          });
          return true;
        });
      }
      if (v && typeof v === 'object') {
        var o = {};
        Object.keys(v).forEach(function (k) { o[k] = walk(v[k]); });
        return o;
      }
      return v;
    }
    return walk(obj);
  }

  /* ---------- فحص التسريب ---------- */
  function allText(obj) {
    var out = [];
    (function walk(v, path) {
      if (v === null || v === undefined) return;
      if (typeof v === 'string' || typeof v === 'number') { out.push({ path: path, val: String(v) }); return; }
      if (Array.isArray(v)) { v.forEach(function (x, i) { walk(x, path + '[' + i + ']'); }); return; }
      if (typeof v === 'object') { Object.keys(v).forEach(function (k) { walk(v[k], path + '.' + k); }); }
    })(obj, '');
    return out;
  }

  /* مسار الحقل بالإنجليزي مابيظهرش في الواجهة: بيتحوّل لعربي قبل أي عرض */
  var FIELD_AR = {
    kind: 'نوع التقرير', version: 'الإصدار', brand: 'الاسم التجاري', clientName: 'اسم العميل',
    date: 'التاريخ', goal: 'الهدف', competencies: 'الكفايات', name: 'اسم الكفاءة',
    level: 'المستوى', quote: 'جملة من كلامه', question: 'السؤال اللي اتسأل',
    plan: 'الخطة', sessions: 'الجلسات', minutes: 'الدقايق', weeks: 'الأسابيع',
    startNote: 'ملاحظة البداية', practiceShare: 'نسبة التمرين', homework: 'الواجب',
    competency: 'الكفاءة', task: 'المهمة', from: 'من الكتاب', signature: 'التوقيع'
  };
  function fieldAr(path) {
    var keys = String(path).split(/[.\[\]]+/).filter(Boolean);
    var out = [];
    keys.forEach(function (k) {
      if (/^\d+$/.test(k)) return;
      out.push(FIELD_AR[k] || 'حقل');
    });
    return out.length ? out.join(' · ') : 'حقل';
  }

  function leakTest(clientReport, opts) {
    opts = opts || {};
    var hits = [];
    var lines = allText(clientReport);
    lines.forEach(function (line) {
      var where = fieldAr(line.path) + ': ' + line.val.slice(0, 120);
      FORBIDDEN_WORDS.forEach(function (w) {
        if (line.val.indexOf(w) >= 0) hits.push({ why: 'كلمة داخلية: ' + w, at: where });
      });
      FORBIDDEN_PATTERNS.forEach(function (re) {
        if (re.test(line.val)) hits.push({ why: 'اسم مصدر أو خطورة', at: where });
      });
      (opts.otherNames || []).forEach(function (n) {
        if (n && n !== clientReport.clientName && line.val.indexOf(n) >= 0) hits.push({ why: 'اسم عميل تاني: ' + n, at: where });
      });
    });
    /* أي مفتاح مش في القائمة المسموح بها */
    Object.keys(clientReport).forEach(function (k) {
      if (!(k in CLIENT_ALLOW)) hits.push({ why: 'حقل مش في القائمة المسموح بها', at: fieldAr(k) });
    });
    return { ok: hits.length === 0, hits: hits };
  }

  /* ---------- نص عادي للطباعة أو الحفظ ---------- */
  function internalText(rep) {
    var out = [];
    out.push(rep.brand + ' — تقرير داخلي');
    out.push(rep.clientName + ' · ' + dateAr(rep.date));
    out.push('مكتبة القواعد ' + rep.pack.version + ' · ' + rep.pack.date + ' · ' + rep.pack.rules + ' قاعدة');
    if (rep.methods) {
      var names = Object.keys(rep.methods);
      var tagged = 0;
      names.forEach(function (m) { if (m !== 'غير محددة') tagged += rep.methods[m]; });
      out.push('الوسوم: ' + arNum(tagged) + ' قاعدة من ' + arNum(rep.pack.rules) + ' موسومة بـ ' + arNum(names.filter(function (m) { return m !== 'غير محددة'; }).length) + ' منهجية' +
        (rep.methods['غير محددة'] ? ' · ' + arNum(rep.methods['غير محددة']) + ' غير محددة' : '') +
        ' (' + names.map(function (m) { return m + ': ' + arNum(rep.methods[m]); }).join(' · ') + ')');
    }
    if (rep.analysisUsed) {
      var names = { 1: 'الفورم', 2: 'الفورم + المتابعة', 3: 'الفورم + المتابعة + الاختبار' };
      out.push('');
      out.push('التدريب مبني على تحليل ' + arNum(rep.analysisUsed.n) + ' (' + (names[rep.analysisUsed.n] || '') + ')' +
        (rep.analysisUsed.at ? ' · آخر تحديث ' + String(rep.analysisUsed.at).slice(0, 16).replace('T', ' ') : ''));
      (rep.analyses || []).forEach(function (x) {
        var parts = ['الفورم'];
        if (x.inputs && x.inputs.follow) parts.push('المتابعة');
        if (x.inputs && x.inputs.test) parts.push('الاختبار');
        out.push('  تحليل ' + arNum(x.n) + ': ' + parts.join(' + ') + ' · ' + arNum(x.verdicts) + ' حكم' +
          (x.at ? ' · ' + String(x.at).slice(0, 16).replace('T', ' ') : ' · لسه ماتحسبش'));
      });
      if (rep.analysisUsed.changed) out.push('  المتابعة غيّرت ' + arNum(rep.analysisUsed.changed) + ' إجابة دخلت التحليل.');
      if (rep.diffs && rep.diffs.length) {
        out.push('  فحص الاتساق: ' + arNum(rep.diffs.length) + ' حكم اتغيّر بين التحليلات:');
        rep.diffs.forEach(function (d) {
          var line = d.kind === 'changed' ? ('اتغيّر «' + dimAr(d.dim) + '»: ' + d.from + ' ← ' + d.to)
            : d.kind === 'new' ? ('ظهر حكم في «' + dimAr(d.dim) + '»: ' + d.to)
            : ('اتشال حكم «' + dimAr(d.dim) + '»: ' + d.from);
          out.push('   • ' + line + (d.why ? ' — ' + d.why : ''));
        });
      } else {
        out.push('  فحص الاتساق: مفيش حكم اتغيّر بين التحليلات.');
      }
      if (rep.transcribe) {
        out.push('  التحويل تم بموديل ' + (rep.transcribe.models || 'غير معروف') + ' · ' + arNum(rep.transcribe.notes) + ' فويس نوت · ' + arNum(Math.round(rep.transcribe.ms / 1000)) + ' ثانية إجمالي، والمقاطع اللي اترفضت عددها ' + arNum(rep.transcribe.rejected) + '.');
        if (rep.transcribe.rejected) out.push('  المقاطع المرفوضة مش محسوبة على إنها كلام العميل، ومش داخلة التحليل ولا خطة التدريب.');
      }
      if (rep.analysisUsed.conflicts) out.push('  تناقض بين المتابعة والفورم: ' + arNum(rep.analysisUsed.conflicts) + ' نقطة.');
      if (rep.analysisUsed.test) out.push('  الاختبار: ' + arNum(rep.analysisUsed.test.pct) + '٪ (' + arNum(rep.analysisUsed.test.correct) + ' من ' + arNum(rep.analysisUsed.test.total) + ') — دخل ترتيب الجلسات.');
      else out.push('  مفيش نتيجة اختبار مسجلة.');
    }
    out.push('');
    out.push('الأحكام:');
    rep.verdicts.forEach(function (v, i) {
      out.push((i + 1) + '. ' + v.dim + ' — ' + v.headline);
      out.push('   ليه: ' + v.why);
      (v.evidence || []).forEach(function (e) {
        out.push('   دليل: ' + e.q + ' ← ' + e.a);
        if (e.voice) out.push('   من الفويس نوت ' + e.voice.at + ': «' + e.voice.text + '»' + (e.voice.more ? ' (وفي ' + arNum(e.voice.more) + ' مقطع تاني)' : ''));
      });
      /* المصدر: لو الحكم معاه مصادير من مرصد، بنكتبها بـid يقدر يتفتح؛ ولو مفيش، بنقول كده
         صريح — مفيش إسناد لمصدر قريب عشان الشكل يبقى كامل. */
      if (v.citations && v.citations.length) {
        out.push('   المصادر من مرصد: ' + arNum(v.citations.length) + ' — ' +
          (window.RakzaCitations ? window.RakzaCitations.lineFor(v, rep.citationIndex || {}) : v.citations.join('، ')));
      } else if (v.unsourced) {
        out.push('   المصدر: من غير مصدر في مرصد — الحكم ده مبني على إجاباته، ومفيش مادة اتربطت بيه');
      }
      out.push('   المصدر الداخلي: ' + (v.source || 'استنتاج من إجاباته — مفيش مصدر في المكتبة للقاعدة دي'));
      out.push('   الثقة: ' + v.confidence + ' من ٣');
    });
    if (rep.voiceStats && rep.voiceStats.total) {
      out.push('');
      out.push('توقيت الأدلة: ' + arNum(rep.voiceStats.withVoice) + ' من ' + arNum(rep.voiceStats.total) +
        ' دليل موقوت من فويس نوت. الباقي إجابات مكتوبة أو من غير مقاطع موقوتة.');
    }
    if (rep.conflicts.length) {
      out.push('');
      out.push('تناقضات بتوقف الحكم:');
      rep.conflicts.forEach(function (c) { out.push('• ' + c.id + ' — ' + c.text); });
    }
    if (rep.confirms.length) {
      out.push('');
      out.push('تأكيدات: ' + rep.confirms.map(function (c) { return c.id; }).join('، '));
    }
    out.push('');
    if (rep.plan && (rep.plan.totalSessions === null || rep.plan.totalSessions === undefined) && rep.plan.core) {
      out.push('');
      out.push('الخطة مش محسوبة: ' + (window.RakzaCapability ? window.RakzaCapability.why(rep.plan.core.reason) : 'النواة الحسابية مش محمّلة.'));
    }
    if (rep.plan && rep.plan.sessions) {
      out.push('');
      out.push('الخطة: ' + arNum(rep.plan.totalSessions === null || rep.plan.totalSessions === undefined ? rep.plan.sessions.length : rep.plan.totalSessions) + ' جلسة · ' + arNum(rep.plan.split.minutes) + ' دقيقة للجلسة' +
        (rep.plan.weeks ? ' · ' + arNum(rep.plan.weeks) + ' أسبوع بالوقت المتاح' : ''));
      if (rep.plan.price) {
        out.push('السعر: ' + arNum(rep.plan.price.sessions) + ' × ' + arNum(rep.plan.price.unit) + ' جنيه للجلسة = ' + arNum(rep.plan.price.total) + ' جنيه.');
      } else if (rep.plan.priceReason) {
        out.push('السعر مش محسوب: ' + (window.RakzaCapability ? window.RakzaCapability.why(rep.plan.priceReason) : 'النواة الحسابية مش محمّلة.'));
      }
      if (rep.plan.core && rep.plan.core.reliability && rep.plan.core.reliability.ok) {
        out.push('ثبات المقياس: SD ' + arNum(rep.plan.core.reliability.sd) + ' · SEM ' + arNum(rep.plan.core.reliability.sem) + ' · حد التغيّر ' + arNum(rep.plan.core.reliability.threshold) + ' نقطة.');
      }
      if (rep.plan.practiceShare) out.push('التمرين على شغله الحقيقي: ' + arNum(rep.plan.practiceShare) + '٪ من وقت الجلسة.');
      rep.plan.sessions.forEach(function (x) {
        out.push('  جلسة ' + arNum(x.n) + ' — ' + x.competency);
        if (x.basis && x.basis.rules && x.basis.rules.length) out.push('     القواعد: ' + x.basis.rules.join('، '));
        out.push('     المصدر: ' + (x.source || 'استنتاج — مفيش مصدر في المكتبة للبند ده'));
        if (x.measure && x.measure.label) out.push('     القياس: ' + x.measure.label);
        out.push('     التمرين: ' + x.drill);
        out.push('     الواجب: ' + x.homework);
      });
    }
    if (rep.inferred && rep.inferred.length) {
      out.push('');
      out.push('أحكام استنتاج من غير مصدر في المكتبة (مكتوب عليها كده): ' + rep.inferred.join('، '));
    }
    if (rep.synthesis) {
      out.push('');
      out.push('المنهجيات في التحليل:');
      (rep.synthesis.dims || []).forEach(function (d) {
        out.push('• ' + d.name + ': ' + (d.methods || []).map(function (m) { return m.method + ' (' + arNum(m.count) + ')'; }).join('، ') + (d.agreement ? ' — اتفاق أكتر من منهجية' : ''));
      });
      if ((rep.synthesis.conflicts || []).length) out.push('  تعارضات في الإجابات: ' + arNum(rep.synthesis.conflicts.length));
    }
    if (rep.roast && rep.roast.length) {
      out.push('');
      out.push('الروست (' + arNum(rep.roast.length) + ' بند، كل بند بمكانه):');
      rep.roast.forEach(function (it, i) {
        out.push('  ' + arNum(i + 1) + '. ' + it.kind + ' — تحليل ' + arNum(it.analysis));
        out.push('     المكان: ' + it.where);
        out.push('     العيب: ' + it.defect);
        out.push('     الثغرة: ' + it.gap);
        out.push('     الإصلاح المقترح: ' + it.fix);
        out.push('     المصدر: ' + it.source);
      });
    } else {
      out.push('');
      out.push('الروست: مفيش بند مكانه محدد بالظبط.');
    }
    if (rep.citations && rep.citations.length) {
      out.push('');
      out.push('فهرس المصادر (كل حكم بيرجع لواحد من دول بالـid):');
      rep.citations.forEach(function (c) {
        out.push('  [' + c.id + '] ' + (c.ref || 'من غير موضع') + (c.url ? ' · ' + c.url : ''));
        if (c.text) out.push('      «' + String(c.text).slice(0, 180) + '»');
      });
    }
    out.push('مفيش قاعدة لهذا:');
    if (rep.gaps.dimsWithoutEvidence && rep.gaps.dimsWithoutEvidence.length) {
      out.push('• محاور من غير دليل: ' + rep.gaps.dimsWithoutEvidence.join('، '));
    }
    if (rep.gaps.answeredWithoutRule && rep.gaps.answeredWithoutRule.length) {
      out.push('• أسئلة اتجاوبت ومفيش لها قاعدة: ' + rep.gaps.answeredWithoutRule.length + ' سؤال');
    }
    return out.join('\n');
  }

  function clientText(rep) {
    var out = [];
    out.push(rep.brand);
    out.push(rep.clientName + ' · ' + dateAr(rep.date));
    out.push('');
    if (rep.goal) out.push('الهدف اللي كتبته: ' + rep.goal);
    out.push('');
    out.push('اللي اتقاس: ' + fmt('n', rep.measured.count) + ' من ' + fmt('n', rep.measured.total) + ' محاور');
    (rep.axes || []).forEach(function (c) {
      out.push('• ' + c.name);
      if (c.question) out.push('   سؤالك: ' + c.question);
      if (c.quote) out.push('   إجابتك: ' + c.quote);
      if (c.meaning) out.push('   يعني إيه: ' + c.meaning);
    });
    if (rep.notMeasured && rep.notMeasured.length) {
      out.push('');
      out.push('محاور مش مقاسة (مش مقاس):');
      rep.notMeasured.forEach(function (x) { out.push('• ' + x.name + ' — ' + x.why); });
    }
    if (rep.plan) {
      out.push('');
      out.push('الخطة: ' + fmt('sess', rep.plan.sessions) + ' × ' + fmt('n', rep.plan.minutes) + ' دقيقة' +
        (rep.plan.weeks ? ' على ' + fmt('weeks', rep.plan.weeks) : '') + '.');
      out.push('التمرين على شغلك الحقيقي ' + fmt('n', rep.plan.practiceShare) + '٪ من كل جلسة.');
      (rep.plan.covers || []).forEach(function (s) {
        out.push('• جلسة ' + fmt('n', s.n) + ': ' + s.competency + (s.axis ? ' — محور: ' + s.axis : '') + (s.measure ? ' (' + s.measure + ')' : ''));
      });
      out.push(rep.plan.startNote + '.');
    }
    if (rep.homework && rep.homework.length) {
      out.push('');
      out.push('الواجب بعد كل جلسة:');
      rep.homework.forEach(function (h) { out.push('• ' + h.competency + ': ' + h.task + (h.from ? ' (' + h.from + ')' : '')); });
    }
    out.push('');
    if (rep.signature) out.push(rep.signature);
    var txt = out.join('\n');
    if (window.RakzaCrossing) {
      var gate = window.RakzaCrossing.cross('client-report-text', txt);
      if (!gate.ok) { clientText.lastBlock = gate; return ''; }
      clientText.lastBlock = null;
    }
    return txt;
  }
  clientText.lastBlock = null;


  /* ---------- صفحة PDF: A4، من اليمين للشمال، بترويسة وتذييل وتوقيع ---------- */
  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function toHtml(rep, opts) {
    opts = opts || {};
    var isClient = rep.kind === 'client';
    var title = isClient ? 'تقرير تدريب' : 'تقرير داخلي';
    var body = [];

    body.push('<header class="brand">');
    body.push('<div class="mark">ر</div>');
    body.push('<div><div class="bn">' + esc(rep.brand) + '</div><div class="bs">' + esc(title) + '</div></div>');
    body.push('</header>');

    body.push('<section class="meta">');
    body.push('<div><b>العميل:</b> ' + esc(rep.clientName || '') + '</div>');
    body.push('<div><b>التاريخ:</b> ' + esc(dateAr(rep.date)) + '</div>');
    if (!isClient) body.push('<div><b>مكتبة القواعد:</b> ' + esc(rep.pack.version) + ' · ' + esc(rep.pack.date) + ' · ' + esc(fmt('n', rep.pack.rules)) + ' قاعدة</div>');
    body.push('</section>');

    if (rep.goal) body.push('<section><h2>الهدف</h2><p>' + esc(rep.goal) + '</p></section>');

    if (isClient) {
      body.push('<section><h2>اللي اتقاس: ' + esc(fmt('n', rep.measured.count)) + ' من ' + esc(fmt('n', rep.measured.total)) + ' محاور</h2><ul>');
      (rep.axes || []).forEach(function (c) {
        body.push('<li><b>' + esc(c.name) + '</b>' +
          (c.question ? '<br><span class="q">سؤالك: ' + esc(c.question) + '</span>' : '') +
          (c.quote ? '<br><span class="a">إجابتك: ' + esc(c.quote) + '</span>' : '') +
          (c.meaning ? '<br><span class="m">يعني إيه: ' + esc(c.meaning) + '</span>' : '') + '</li>');
      });
      body.push('</ul>');
      if (rep.notMeasured && rep.notMeasured.length) {
        body.push('<h3>محاور مش مقاسة (مش مقاس)</h3><ul>');
        rep.notMeasured.forEach(function (x) { body.push('<li>' + esc(x.name) + ' — ' + esc(x.why) + '</li>'); });
        body.push('</ul>');
      }
      body.push('</section>');
      if (rep.plan) {
        body.push('<section><h2>الخطة</h2><p>' + esc(fmt('sess', rep.plan.sessions)) + ' × ' + esc(fmt('n', rep.plan.minutes)) + ' دقيقة' +
          (rep.plan.weeks ? ' على ' + esc(fmt('weeks', rep.plan.weeks)) : '') + '. التمرين على شغلك الحقيقي ' +
          esc(fmt('n', rep.plan.practiceShare)) + '٪ من كل جلسة. ' + esc(rep.plan.startNote) + '.</p>');
        if (rep.plan.covers && rep.plan.covers.length) {
          body.push('<ul>');
          rep.plan.covers.forEach(function (x) {
            body.push('<li>جلسة ' + esc(fmt('n', x.n)) + ': ' + esc(x.competency) +
              (x.axis ? ' — محور: ' + esc(x.axis) : '') +
              (x.measure ? ' <span class="cite">(' + esc(x.measure) + ')</span>' : '') + '</li>');
          });
          body.push('</ul>');
        }
        body.push('</section>');
      }
      if (rep.homework && rep.homework.length) {
        body.push('<section><h2>الواجب بعد كل جلسة</h2><ul>');
        rep.homework.forEach(function (h) {
          body.push('<li><b>' + esc(h.competency) + '</b>: ' + esc(h.task) + (h.from ? ' <span class="cite">(' + esc(h.from) + ')</span>' : '') + '</li>');
        });
        body.push('</ul></section>');
      }
    } else {
      body.push('<section><h2>الأحكام</h2>');
      (rep.verdicts || []).forEach(function (v, i) {
        body.push('<div class="verdict"><h3>' + (i + 1) + '. ' + esc(v.dim) + ' — ' + esc(v.headline) + '</h3>');
        body.push('<p class="why">' + esc(v.why) + '</p>');
        (v.evidence || []).forEach(function (e) {
          body.push('<p class="ev">دليل: ' + esc(e.q) + ' ← ' + esc(e.a) + '</p>');
          if (e.voice) body.push('<p class="ev">من الفويس نوت ' + esc(e.voice.at) + ': «' + esc(e.voice.text) + '»' + (e.voice.more ? ' (وفي ' + esc(arNum(e.voice.more)) + ' مقطع تاني)' : '') + '</p>');
        });
        if (v.source) body.push('<p class="src">المصدر: ' + esc(v.source) + '</p>');
        body.push('<p class="src">الثقة: ' + esc(fmt('n', v.confidence)) + ' من ٣</p></div>');
      });
      body.push('</section>');
      if (rep.voiceStats && rep.voiceStats.total) {
        body.push('<section><h2>توقيت الأدلة</h2><p>' + esc(arNum(rep.voiceStats.withVoice)) + ' من ' + esc(arNum(rep.voiceStats.total)) +
          ' دليل موقوت من فويس نوت. الباقي إجابات مكتوبة أو من غير مقاطع موقوتة.</p></section>');
      }
      if (rep.conflicts && rep.conflicts.length) {
        body.push('<section><h2>تناقضات بتوقف الحكم</h2><ul>');
        rep.conflicts.forEach(function (c) { body.push('<li>' + esc(c.id) + ' — ' + esc(c.text) + '</li>'); });
        body.push('</ul></section>');
      }
      if (rep.gaps && ((rep.gaps.dimsWithoutEvidence || []).length || (rep.gaps.answeredWithoutRule || []).length)) {
        body.push('<section><h2>مفيش قاعدة لهذا</h2><ul>');
        if ((rep.gaps.dimsWithoutEvidence || []).length) body.push('<li>محاور من غير دليل: ' + esc(rep.gaps.dimsWithoutEvidence.join('، ')) + '</li>');
        if ((rep.gaps.answeredWithoutRule || []).length) body.push('<li>أسئلة اتجاوبت ومفيش لها قاعدة: ' + esc(rep.gaps.answeredWithoutRule.length) + '</li>');
        body.push('</ul></section>');
      }
    }

    body.push('<section class="sign">');
    body.push('<div class="line">التوقيع: ______________________</div>');
    body.push('<div class="line">التاريخ: ______________________</div>');
    body.push('</section>');

    /* نفس متغيّرات الثيم: مفيش لون مكتوب هنا */
    var TB = (typeof window !== 'undefined' && window.RakzaTheme && window.RakzaTheme.rootBlock) ? window.RakzaTheme.rootBlock() : '';
    var css = [
      '@page { size: A4; margin: 14mm 12mm 20mm 12mm; }',
      'body { font-family: "Segoe UI", "Tahoma", "Arial", sans-serif; direction: rtl; color: var(--ink); font-size: 11pt; line-height: 1.55; }',
      '.brand { display: flex; gap: 10px; align-items: center; border-bottom: 2px solid var(--accent); padding-bottom: 8px; margin-bottom: 12px; }',
      '.mark { width: 34px; height: 34px; border-radius: 8px; background: var(--accent); color: var(--on-accent); text-align: center; line-height: 34px; font-weight: 700; font-size: 18px; }',
      '.bn { font-weight: 700; font-size: 14pt; } .bs { font-size: 10pt; color: var(--muted); }',
      '.meta { display: flex; gap: 18px; flex-wrap: wrap; font-size: 10.5pt; color: var(--ink-soft); border-bottom: 1px solid var(--line); padding-bottom: 6px; margin-bottom: 10px; }',
      'h2 { font-size: 12pt; margin: 12px 0 4px; color: var(--accent); break-after: avoid; }',
      'h3 { font-size: 11.5pt; margin: 12px 0 4px; }',
      'ul { padding-inline-start: 18px; margin: 4px 0; } li { break-inside: avoid; }',
      '.why { margin: 2px 0; } .ev { margin: 2px 0; color: var(--ink-soft); }',
      '.src { margin: 2px 0; color: var(--muted); font-size: 9.5pt; }',
      '.cite { color: var(--muted); font-size: 9.5pt; }',
      '.verdict { border-bottom: 1px dotted var(--line); padding-bottom: 8px; }',
      '.sign { margin-top: 14px; display: flex; gap: 24px; font-size: 10.5pt; break-inside: avoid; }',
      '.sign .line { flex: 1; }',
      'footer { margin-top: 18px; font-size: 9pt; color: var(--muted); border-top: 1px solid var(--line); padding-top: 4px; display: flex; justify-content: space-between; }'
    ].join('\n');

    return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc(title) + '</title><style>' + TB + css + '</style></head><body>' +
      body.join('') +
      '<footer><span>' + esc(rep.brand) + ' · ' + esc(rep.clientName || '') + '</span><span>' + esc(dateAr(rep.date)) + '</span></footer>' +
      '</body></html>';
  }

  return {
    qText: qText,
    isSalesQ: isSalesQ,
    VERSION: VERSION,
    CLIENT_ALLOW: CLIENT_ALLOW,
    FORBIDDEN_WORDS: FORBIDDEN_WORDS,
    buildInternal: buildInternal,
    buildClient: buildClient,
    leakTest: leakTest,
    internalText: internalText,
    clientText: clientText,
    levelWord: levelWord,
    toHtml: toHtml
  };
})();
