/* راكزا — الحاصد (harvester) — المحرّك النقي.
   بياخد مرشّح قاعدة (جملة من ورقة) ويقرر: تعدّي البوابات التسعة وتتحوّل قاعدة،
   ولا تروح طابور «محتاج مراجعة»، ولا تترمي (تكرار).
   مفيش أي موديل ولا نت هنا: بوابات نصية وحسابية بس. كل قاعدة آلية بتفضل معلمة «آلية»
   وجنبها الجملة اللي اتولدت منها، ومحمد هو اللي بيعتمد اللي يدخل التحليل. */
window.RakzaHarvest = (function () {
  var VERSION = '2.0.0';
  var DIMS = ['offer', 'team', 'process', 'problem', 'money', 'buyer'];
  var CEIL_DAY = 20, CEIL_DIM = 5;

  var GATES = {
    1: 'المصدر معرّف',
    2: 'جملة مقتبسة حرفياً',
    3: 'الرقم بوحدتنا',
    4: 'الاتجاه واضح',
    5: 'فيه سؤال موجود',
    6: 'مفيش تكرار',
    7: 'مفيش تناقض',
    8: 'السقف اليومي',
    9: 'العينة تناسب العميل',
    10: 'رقم الموديل هو رقم الجملة',
    11: 'السبب مش بيضيف معلومة',
    12: 'التصنيف من المكتبة مش من الموديل'
  };

  /* ---------------- تطبيع ---------------- */
  function norm(s) {
    return String(s == null ? '' : s)
      .replace(/[\u064B-\u0652\u0640]/g, '')
      .replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); })
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }
  function words(s) { return norm(s).split(' ').filter(Boolean); }
  function digit(s) { return /[0-9٠-٩]/.test(String(s || '')); }
  function toAscii(n) { return String(n == null ? '' : n).replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); }); }

  /* ---------------- الوحدات ---------------- */
  var PCT_RE = /([0-9٠-٩]+(?:[.,][0-9٠-٩]+)?)\s*(٪|%|في الميه|فى الميه|في المية|percent)/i;
  var MONEY_EGP_RE = /([0-9٠-٩][0-9٠-٩.,]*)\s*(جنيه|ج\.م|egp)/i;
  var MONEY_FOREIGN_RE = /(\$|€|£|دولار|يورو|ريال|درهم|usd|eur|gbp|sar|aed)/i;
  var DUR_RE = /([0-9٠-٩][0-9٠-٩.,]*)\s*(يوم|أيام|ايام|شهر|شهور|سنه|سنين|سنة|أسبوع|اسبوع|أسابيع|اسابيع|day|days|week|weeks|month|months|year|years)/i;
  var COUNT_RE = /([0-9٠-٩][0-9٠-٩.,]*)\s*(عميل|عملاء|شركه|شركات|شخص|أشخاص|اشخاص|موظف|موظفين|صفقه|صفقات|متدرب|متدربين|مشروع|مشاريع|customers?|clients?|companies|employees?|deals?|people|participants?)/i;

  function unitsIn(text) {
    var t = String(text || '');
    return {
      pct: PCT_RE.test(t),
      egp: MONEY_EGP_RE.test(t),
      foreign: MONEY_FOREIGN_RE.test(t),
      dur: DUR_RE.test(t),
      count: COUNT_RE.test(t)
    };
  }
  function ourUnits(text) {
    var u = unitsIn(text);
    return !!(u.pct || u.egp || u.dur || u.count);
  }

  /* ---------------- الاتجاه ---------------- */
  var UP_RE = /(زاد|زياده|ارتفع|ارتفاع|أعلى من|اعلي من|أكبر من|اكبر من|أكتر من|اكثر من|أكثر من|بيزيد|increas|higher|more than|grew|rose|improv|gain|boost)/i;
  var DOWN_RE = /(قل|أقل|اقل|انخفض|انخفاض|أصغر من|اصغر من|أقل من|اقل من|بيقل|decreas|lower|less than|fewer|dropped|fell)/i;
  var N_RE = /\bn\s*=\s*[0-9٠-٩]+|\bعدد العينه\b|\bحجم العينه\b|\bsample size\b|\bparticipants\b/i;
  function hasDirection(text) {
    var t = String(text || '');
    return UP_RE.test(t) || DOWN_RE.test(t) || N_RE.test(t);
  }

  /* ---------------- الجمل ---------------- */
  function sentences(text) {
    return String(text || '')
      .replace(/([.!?؟؛])\s+/g, '$1\n')
      .split('\n')
      .map(function (s) { return s.replace(/\s+/g, ' ').trim(); })
      .filter(function (s) { return s.length >= 40; });
  }
  /* أقوى الجمل اللي فيها رقم ووحدة واتجاه، الأعلى نتيجة الأول (٣ جمل بالكتير).
     الجملة اللي بتتكلم عن موضوع سؤال عندنا بتاخد نقطتين زيادة. */
  function quoteCandidates(abstract) {
    var out = [];
    sentences(abstract).forEach(function (s) {
      if (!digit(s)) return;
      if (!ourUnits(s)) return;
      var score = 0;
      if (hasDirection(s)) score += 3;
      if (unitsIn(s).pct) score += 2;
      if (unitsIn(s).egp) score += 2;
      if (words(s).length >= 12) score += 1;
      if (words(s).length >= 18) score += 1;
      var n = norm(s), kw = false;
      Object.keys(Q_TERMS).forEach(function (k) {
        var t = termsOf(k);
        for (var i = 0; i < t.length; i++) { if (n.indexOf(t[i]) !== -1) { kw = true; return; } }
      });
      if (kw) score += 2;
      if (score >= 5) out.push({ text: s, score: score });
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return out.slice(0, 3).map(function (x) { return x.text; });
  }
  function pickQuote(abstract) {
    var c = quoteCandidates(abstract);
    return c.length ? c[0] : null;
  }

  /* الرقم والوحدة من جملة. بناخد آخر رقم بوحدة في الجملة (النتيجة، مش نقطة البداية):
     «زادت من ٢٠٪ لـ ٣١٪» -> ٣١٪.  وبنوحّد الوحدة لكود ثابت. */
  var UNIT_CODES = [
    [/^(يوم|أيام|ايام|day|days)$/, 'يوم'],
    [/^(شهر|شهور|month|months)$/, 'شهر'],
    [/^(سنه|سنة|سنين|year|years)$/, 'سنة'],
    [/^(أسبوع|اسبوع|أسابيع|اسابيع|week|weeks)$/, 'أسبوع']
  ];
  function unitCode(u) {
    var n = norm(u);
    for (var i = 0; i < UNIT_CODES.length; i++) if (UNIT_CODES[i][0].test(n)) return UNIT_CODES[i][1];
    return n;
  }
  function numberIn(text) {
    var t = String(text || '');
    var best = null;
    function scan(re, kind) {
      var r = new RegExp(re.source, re.flags.indexOf('g') === -1 ? re.flags + 'g' : re.flags);
      var m;
      while ((m = r.exec(t)) !== null) {
        if (!best || m.index > best.index) {
          best = {
            index: m.index,
            num: Number(toAscii(m[1]).replace(/,/g, '')),
            unit: kind === 'pct' ? '%' : (kind === 'egp' ? 'جنيه' : unitCode(m[2])),
            raw: m[0]
          };
        }
      }
    }
    scan(PCT_RE, 'pct'); scan(MONEY_EGP_RE, 'egp'); scan(DUR_RE, 'dur'); scan(COUNT_RE, 'count');
    if (!best) return null;
    return { num: best.num, unit: best.unit, raw: best.raw };
  }

  /* ---------------- البوابات ---------------- */
  function sourceId(s) {
    s = s || {};
    var doi = String(s.doi || '').trim();
    var pmid = String(s.pmid || '').trim();
    var arx = String(s.arxiv || '').trim();
    if (!doi && !pmid && !arx) return '';
    return doi ? ('doi:' + doi) : (pmid ? ('pmid:' + pmid) : ('arxiv:' + arx));
  }
  function sourceOk(c) {
    var s = (c && c.source) || {};
    if (!sourceId(s)) return false;
    if (!s.title || String(s.title).trim().length < 4) return false;
    if (!/^(19|20)\d{2}$/.test(String(s.year || ''))) return false;
    return true;
  }
  function quoteIsVerbatim(c) {
    var q = norm(c && c.quote), src = norm(c && c.sourceText);
    if (words(q).length < 12) return false;
    if (!src) return false;
    return src.indexOf(q) !== -1;
  }
  function quoteHasNumber(c) {
    var q = String((c && c.quote) || '');
    if (!digit(q)) return false;
    if (ourUnits(q)) return true;
    return false;
  }
  /* الشرط لازم يتركب على سؤال موجود بالحرف: نص شرط + اختيار من اختيارات السؤال */
  function questionFits(c, questions) {
    if (!c || !c.qid) return false;
    var q = (questions || {})[c.qid];
    if (!q) return false;
    var cond = norm(c.condition);
    if (!cond) return false;
    var opts = (q.options || []).map(norm).filter(Boolean);
    for (var i = 0; i < opts.length; i++) if (cond.indexOf(opts[i]) !== -1) return true;
    return false;
  }
  function similar(a, b) {
    var A = words(a), B = words(b);
    if (!A.length || !B.length) return 0;
    var seen = {}, hit = 0;
    B.forEach(function (w) { seen[w] = (seen[w] || 0) + 1; });
    A.forEach(function (w) { if (seen[w]) { hit++; seen[w]--; } });
    return (2 * hit) / (A.length + B.length);
  }

  /* gate: بيرجّع القرار. verdict = 'pass' | 'queue' | 'reject' | 'hold' */
  function gate(c, opts) {
    opts = opts || {};
    var rules = opts.rules || [];
    if (!sourceOk(c)) {
      return { verdict: 'queue', gateId: 1, gate: GATES[1], reason: 'الورقة ملهاش DOI ولا رقم PubMed ولا arXiv، أو ناقصة سنة/عنوان.' };
    }
    if (!quoteIsVerbatim(c)) {
      return { verdict: 'queue', gateId: 2, gate: GATES[2], reason: 'مفيش جملة منسوخة حرفياً من الملخص، أو أقل من ١٢ كلمة.' };
    }
    if (!quoteHasNumber(c)) {
      var u = unitsIn(c.quote);
      if (u.foreign && !u.pct && !u.egp && !u.dur && !u.count) {
        return { verdict: 'queue', gateId: 3, gate: GATES[3], reason: 'الرقم بعملة مش من وحداتنا (مش جنيه ولا نسبة).' };
      }
      return { verdict: 'queue', gateId: 3, gate: GATES[3], reason: 'الجملة مفيهاش رقم بوحداتنا (نسبة، عدد، مدة، أو جنيه).' };
    }
    if (!hasDirection(c.quote)) {
      return { verdict: 'queue', gateId: 4, gate: GATES[4], reason: 'الرقم من غير اتجاه: مفيش مقارنة صريحة (زاد/قل) ولا حجم عينة.' };
    }
    if (!questionFits(c, opts.questions)) {
      return { verdict: 'queue', gateId: 5, gate: GATES[5], reason: 'الشرط مش مركّب على سؤال واختيار موجودين في الفورم.' };
    }
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (r.qid === c.qid && norm(r.condition) === norm(c.condition) && String(r.num) === String((numberIn(c.quote) || {}).num)) {
        return { verdict: 'reject', gateId: 6, gate: GATES[6], reason: 'فيه قاعدة بنفس الشرط ونفس الرقم.' };
      }
      if (similar(r.quote, c.quote) >= 0.9) {
        return { verdict: 'reject', gateId: 6, gate: GATES[6], reason: 'الجملة متشابهة ٩٠٪ مع قاعدة موجودة.' };
      }
    }
    var n = numberIn(c.quote);
    for (var j = 0; j < rules.length; j++) {
      var r2 = rules[j];
      if (r2.qid === c.qid && norm(r2.condition) === norm(c.condition) && n && String(r2.num) !== String(n.num)) {
        return { verdict: 'queue', gateId: 7, gate: GATES[7], reason: 'رقمها بيخالف قاعدة موجودة على نفس الشرط (' + r2.num + (r2.unit || '') + ').' };
      }
    }
    if (!c.sample) {
      return { verdict: 'queue', gateId: 9, gate: GATES[9], reason: 'الورقة مش محددة عينتها (شركات، أفراد، موظفين، أو عامة).' };
    }
    if (c.sample === 'other') {
      return { verdict: 'queue', gateId: 9, gate: GATES[9], reason: 'عينة الورقة مختلفة عن نوع العميل اللي القاعدة هتتطبق عليه.' };
    }
    return { verdict: 'pass', gateId: 0, gate: 'عدّت البوابات ١–٩', reason: 'عدّت البوابات التسعة.' };
  }

  /* بوابات الموديل (١٠–١٢). بتشتغل بس لما الموديل يبقى دخل في القاعدة (صياغة أو ترشيح).
     من غير موديل، مفيش أي تغيير في المسار القديم. */
  var NEUTRAL = {};
  ('وده ده دي هو هي يعني الرقم رقم الجملة الورقة ورقة دراسة بحث نتيجة النتيجة مع في من على ان إن أن بس كمان اكتر أكثر اقل أقل ' +
   'بين بعد قبل حوالين حوالي تقريبا تقريبًا نسبة معدل حالة بيقول بتقول بيّنت بينت ذكرت بتذكر بيوضح توضح واضح واضحة ' +
   'بيحصل بيحصلوا النتيجة مؤشر دليل بيبين بيشير لان لأن عشان لما لو').split(' ').forEach(function (w) { if (w) NEUTRAL[norm(w)] = 1; });
  function wordsSet(t) { var o = {}; words(t).forEach(function (w) { if (w.length > 1) o[w] = 1; }); return o; }
  function gateModel(c) {
    if (!c || !c.model || !c.model.used) return { verdict: 'pass', gateId: 0, gate: 'مفيش موديل في القاعدة', reason: '' };
    var n = numberIn(c.quote);
    if (!n) return { verdict: 'reject', gateId: 10, gate: GATES[10], reason: 'الجملة المقتبسة مفيهاش رقم بوحداتنا.' };
    if (c.model.num !== null && c.model.num !== undefined && String(c.model.num) !== String(n.num)) {
      return { verdict: 'reject', gateId: 10, gate: GATES[10], reason: 'رقم الموديل (' + c.model.num + ') مش هو رقم الجملة (' + n.num + ').' };
    }
    if (c.model.qid && c.qid && String(c.model.qid) !== String(c.qid)) {
      return { verdict: 'reject', gateId: 12, gate: GATES[12], reason: 'الموديل حط الورقة على سؤال تاني؛ المحور والشرط لازم يطابقوا سؤال موجود في المكتبة.' };
    }
    var why = String(c.why || '').trim();
    if (why) {
      if (words(why).length > 30) return { verdict: 'reject', gateId: 11, gate: GATES[11], reason: 'السبب طويل زيادة عن اللزوم، والسبب لازم يكون جملة واحدة قصيرة.' };
      var qnums = {}, qa = String(c.quote || '');
      var qre = /[0-9٠-٩]+(?:[.,][0-9٠-٩]+)?/g, qm;
      while ((qm = qre.exec(qa)) !== null) { qnums[String(Number(toAscii(qm[0]).replace(/,/g, '')))] = 1; }
      var wre = /[0-9٠-٩]+(?:[.,][0-9٠-٩]+)?/g, wm, extra = [];
      while ((wm = wre.exec(why)) !== null) {
        var k = String(Number(toAscii(wm[0]).replace(/,/g, '')));
        if (!qnums[k]) extra.push(wm[0]);
      }
      if (extra.length) return { verdict: 'reject', gateId: 11, gate: GATES[11], reason: 'السبب فيه رقم مش في الجملة: ' + extra.slice(0, 3).join('، ') };
    }
    return { verdict: 'pass', gateId: 0, gate: 'عدّت بوابات الموديل', reason: '' };
  }

  /* ---------------- تركيب الرقم على سؤال موجود ----------------
     بنقرا مدى كل اختيار من نصه (٢٥–٥٠٪، أقل من ٢٥٪، أكثر من ٥٠٪، ٣٠–٦٠ يوم، ٢٠ ألف)،
     وبندور على الاختيار اللي الرقم واقع جواه. لو مفيش ولا اختيار واحد، مفيش تركيب. */
  function toNum(s) {
    var t = toAscii(String(s || '')).replace(/[^0-9.,]/g, '');
    if (!t) return null;
    t = t.replace(/,/g, '');
    var n = Number(t);
    return isNaN(n) ? null : n;
  }
  function parseRange(text) {
    var t = norm(text);
    var pct = /%|٪|في الميه|في المية|percent/.test(t);
    var lo = null, hi = null, open = false;
    var nums = [];
    var re = /[0-9][0-9.,]*/g, m;
    var ascii = toAscii(t);
    while ((m = re.exec(ascii)) !== null) { var n = toNum(m[0]); if (n !== null) nums.push(n); }
    if (!nums.length) return null;
    /* مدى: رقمين */
    if (nums.length >= 2) { lo = Math.min(nums[0], nums[1]); hi = Math.max(nums[0], nums[1]); }
    else if (/(اقل من|أقل من|تحت|less than|under|below)/.test(t)) { hi = nums[0]; lo = 0; }
    else if (/(اكتر من|اكثر من|اكبر من|فوق|اعلي من|أعلى من|more than|over|above)/.test(t)) { lo = nums[0]; hi = null; open = true; }
    else { lo = nums[0]; hi = nums[0]; }
    return { lo: lo, hi: hi, open: open, pct: pct };
  }
  /* كلمات كل سؤال رقمي: الرقم ما يتنسبش لسؤال إلا لو جملته نفسها بتتكلم عن موضوعه.
     من غير ده، أي نسبة في أي ورقة بتقع في «هامش الربح» و«أكبر عميل» مع بعض. */
  var Q_TERMS = {
    q_proc_win: ['win rate', 'win-rate', 'close rate', 'closing rate', 'conversion rate', 'conversion rates', 'closure rate', 'معدل الفوز', 'نسبه الاغلاق', 'نسبة الإغلاق', 'معدل التحويل'],
    q_team_turnover: ['turnover', 'attrition', 'employee churn', 'staff churn', 'resignation', 'دوران', 'استقاله', 'استقالة'],
    q_proc_cycle: ['sales cycle', 'cycle time', 'cycle length', 'time to close', 'days to close', 'deal cycle', 'مده الصفقه', 'مدة الصفقة', 'دوره البيع', 'دورة البيع'],
    q_proc_followup_when: ['follow-up', 'followup', 'follow up', 'response time', 'reply time', 'time to respond', 'متابعه', 'متابعة', 'وقت الرد'],
    q_money_margin: ['gross margin', 'profit margin', 'margin percentage', 'هامش', 'هامش الربح'],
    q_buyer_concentration: ['concentration', 'largest customer', 'top customer', 'largest client', 'top client', 'customer dependence', 'revenue dependence', 'تركيز', 'اكبر عميل', 'أكبر عميل'],
    q_team_count: ['salespeople', 'sales reps', 'sales representatives', 'team size', 'headcount', 'مندوبين', 'عدد الفريق'],
    q_money_target: ['growth target', 'revenue target', 'sales target', 'هدف', 'نمو المبيعات']
  };
  function termsOf(qid) {
    var t = Q_TERMS[qid] || [];
    return t.map(function (x) { return norm(x); });
  }
  /* بيرجّع {qid, condition, dim} أو null.
     لازم (١) جملة الرقم تتكلم عن موضوع السؤال، (٢) الاختيار اللي بيغطي الرقم يكون واحد بس. */
  function mapToQuestion(num, unit, questions, context) {
    if (num === null || num === undefined) return null;
    var ctx = context === undefined || context === null ? null : norm(context);
    var wantPct = unit === '%';
    var hits = [];
    (questions || []).forEach(function (q) {
      var terms = termsOf(q.id);
      if (ctx !== null) {
        if (!terms.length) return;
        var said = false;
        for (var i = 0; i < terms.length; i++) { if (ctx.indexOf(terms[i]) !== -1) { said = true; break; } }
        if (!said) return;
      }
      (q.options || []).forEach(function (opt) {
        var r = parseRange(opt);
        if (!r) return;
        if (wantPct !== r.pct) return;
        var inside = r.open ? num >= r.lo : (num >= r.lo && num <= r.hi);
        if (inside) hits.push({ qid: q.id, condition: String(opt), dim: q.dim || '' });
      });
    });
    if (hits.length !== 1) return null;
    return hits[0];
  }

  /* بيرجّع السؤال الوحيد اللي جملة الرقم بتتكلم عن موضوعه، حتى لو الرقم مش واقع في اختيار من اختياراته.
     ده مش قبول: البوابة ٥ هي اللي بتحوّله لطابور مراجعة، عشان محمد يشوفه ويقرر بنفسه. */
  function mapToDimension(num, unit, questions, context) {
    if (num === null || num === undefined) return null;
    var ctx = norm(context);
    var hits = [];
    (questions || []).forEach(function (q) {
      var terms = termsOf(q.id);
      if (!terms.length) return;
      for (var i = 0; i < terms.length; i++) {
        if (ctx.indexOf(terms[i]) !== -1) { hits.push({ qid: q.id, dim: q.dim || '', condition: '' }); return; }
      }
    });
    if (hits.length !== 1) return null;
    return hits[0];
  }

  /* ---------------- المخزن ---------------- */
  function defaultSources() {
    return [
      { id: 'openalex', name: 'OpenAlex', url: 'https://api.openalex.org/works', on: false, count: 0, lastAt: null },
      { id: 'crossref', name: 'Crossref', url: 'https://api.crossref.org/works', on: false, count: 0, lastAt: null },
      { id: 'pubmed', name: 'PubMed', url: 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils', on: false, count: 0, lastAt: null },
      { id: 'arxiv', name: 'arXiv', url: 'https://export.arxiv.org/api/query', on: false, count: 0, lastAt: null }
    ];
  }
  function emptyStore() {
    return {
      version: VERSION, seq: 0,
      rules: [], queue: [], rejected: [], history: [], seen: [],
      counters: {}, log: {},
      settings: { on: false, reviewEverything: false, useAuto: false, ceiling: CEIL_DAY, sources: defaultSources() }
    };
  }
  function normaliseStore(s) {
    var out = emptyStore();
    if (!s || typeof s !== 'object') return out;
    ['rules', 'queue', 'rejected', 'history', 'seen'].forEach(function (k) { if (Array.isArray(s[k])) out[k] = s[k]; });
    out.seq = Number(s.seq) || 0;
    out.counters = (s.counters && typeof s.counters === 'object') ? s.counters : {};
    out.log = (s.log && typeof s.log === 'object') ? s.log : {};
    var st = (s.settings && typeof s.settings === 'object') ? s.settings : {};
    out.settings.on = !!st.on;
    out.settings.reviewEverything = !!st.reviewEverything;
    out.settings.useAuto = !!st.useAuto;
    out.settings.ceiling = Math.max(1, Math.min(100, Number(st.ceiling) || CEIL_DAY));
    if (Array.isArray(st.sources)) {
      var defs = defaultSources();
      out.settings.sources = defs.map(function (d) {
        var f = null;
        st.sources.forEach(function (x) { if (x && x.id === d.id) f = x; });
        return f ? { id: d.id, name: f.name || d.name, url: f.url || d.url, on: !!f.on, count: Number(f.count) || 0, lastAt: f.lastAt || null } : d;
      });
      st.sources.forEach(function (x) {
        if (x && x.id && !defs.some(function (d) { return d.id === x.id; }) && /^https?:\/\//.test(String(x.url || ''))) {
          out.settings.sources.push({ id: String(x.id), name: String(x.name || x.url), url: x.url, on: !!x.on, count: Number(x.count) || 0, lastAt: x.lastAt || null });
        }
      });
    }
    return out;
  }

  function dayKey(iso) { return String(iso || new Date().toISOString()).slice(0, 10); }
  function usedToday(store, iso) { return Number((store && store.counters && store.counters[dayKey(iso)]) || 0); }
  function dimUsedToday(store, dim, iso) {
    var k = dayKey(iso);
    return (store.rules || []).filter(function (r) { return r.dim === dim && dayKey(r.at) === k; }).length;
  }
  function fingerprint(c) {
    var s = (c && c.source) || {};
    return norm(sourceId(s) + '|' + (c && c.quote)).slice(0, 400);
  }
  function isDuplicate(store, c) {
    var fp = fingerprint(c);
    return (store.seen || []).indexOf(fp) !== -1;
  }

  /* ---------------- الاستقبال ---------------- */
  function nextId(store) {
    store.seq = (Number(store.seq) || 0) + 1;
    return 'auto-' + store.seq;
  }
  function entryOf(c, g, id, at) {
    var n = numberIn(c.quote) || {};
    return {
      id: id, auto: true, at: at, dim: c.dim || '', qid: c.qid || '',
      condition: c.condition || '', signal: c.signal || '', why: c.why || '',
      num: n.num === undefined ? null : n.num, unit: n.unit || '',
      quote: c.quote || '', source: c.source || {}, sourceText: c.sourceText || '',
      sample: c.sample || '', gate: g.gate || '', gateId: g.gateId || 0, gateReason: g.reason || '',
      model: c.model && c.model.used ? { name: c.model.name || '', version: c.model.version || '', at: c.model.at || '', num: c.model.num } : null,
      origin: c.model && c.model.used ? 'model' : 'direct'
    };
  }

  /* accept: بياخد المخزن (كوبي) + المرشّح، ويرجّع {store, action, reason, gateId} */
  function accept(store, candidate, opts) {
    opts = opts || {};
    var s = normaliseStore(store);
    var now = opts.now || new Date().toISOString();
    var c = candidate || {};
    var g = gate(c, { rules: s.rules, questions: opts.questions });
    if (g.verdict === 'pass') { var gm = gateModel(c); if (gm.verdict !== 'pass') g = gm; }

    if (g.verdict === 'reject') {
      s.seen = s.seen.concat([fingerprint(c)]);
      s.rejected = s.rejected.concat([Object.assign(entryOf(c, g, 'rej-' + (s.seq + 1), now), { rejectedAt: now })]);
      s.seq = Number(s.seq) + 1;
      return { store: s, action: 'reject', reason: g.reason, gateId: g.gateId };
    }
    if (isDuplicate(s, c)) {
      return { store: s, action: 'skip', reason: 'الورقة دي اتقريت قبل كده.', gateId: 6 };
    }
    s.seen = s.seen.concat([fingerprint(c)]);

    var ceiling = Number(opts.ceiling || s.settings.ceiling || CEIL_DAY);
    if (g.verdict === 'pass' && !opts.reviewEverything && !s.settings.reviewEverything) {
      if (usedToday(s, now) >= ceiling) {
        var h = entryOf(c, { gate: GATES[8], gateId: 8, reason: 'السقف اليومي اتقفل (' + usedToday(s, now) + ' من ' + ceiling + ')، بتستنى بكره.' }, nextId(s), now);
        h.held = true;
        s.queue = s.queue.concat([h]);
        return { store: s, action: 'hold', reason: h.gateReason, gateId: 8 };
      }
      if (dimUsedToday(s, c.dim, now) >= CEIL_DIM) {
        var h2 = entryOf(c, { gate: GATES[8], gateId: 8, reason: 'السقف لكل محور اتقفل (٥ في اليوم)، بتستنى بكره.' }, nextId(s), now);
        h2.held = true;
        s.queue = s.queue.concat([h2]);
        return { store: s, action: 'hold', reason: h2.gateReason, gateId: 8 };
      }
    }
    if (g.verdict === 'pass' && !opts.reviewEverything && !s.settings.reviewEverything) {
      var rule = entryOf(c, g, nextId(s), now);
      rule.gates = ['1', '2', '3', '4', '5', '6', '7', '9'];
      s.rules = s.rules.concat([rule]);
      var k = dayKey(now);
      s.counters[k] = (Number(s.counters[k]) || 0) + 1;
      return { store: s, action: 'accept', reason: g.reason, gateId: 0, rule: rule };
    }
    var q = entryOf(c, g.verdict === 'pass'
      ? { gate: 'راجع كل حاجة', gateId: 0, reason: 'عدّت البوابات، ومستنية موافقتك.' }
      : g, nextId(s), now);
    q.needsReview = true;
    s.queue = s.queue.concat([q]);
    return { store: s, action: 'queue', reason: q.gateReason, gateId: q.gateId };
  }

  /* الموافقة بالإيد: عنصر من الطابور يدخل المكتبة */
  function approve(store, id, opts) {
    opts = opts || {};
    var s = normaliseStore(store);
    var now = opts.now || new Date().toISOString();
    var q = null;
    s.queue = s.queue.filter(function (x) { if (x.id === id) { q = x; return false; } return true; });
    if (!q) return { store: s, action: 'missing' };
    var rule = Object.assign({}, q, { at: now, byHand: true, needsReview: false, held: false, gate: 'اعتمدتها بإيدك', gateId: 0 });
    s.rules = s.rules.concat([rule]);
    var k = dayKey(now);
    s.counters[k] = (Number(s.counters[k]) || 0) + 1;
    return { store: s, action: 'approved', rule: rule };
  }
  /* الرفض: من الطابور لسجل الرفض (٣٠ يوم) */
  function reject(store, id, opts) {
    opts = opts || {};
    var s = normaliseStore(store);
    var now = opts.now || new Date().toISOString();
    var q = null;
    s.queue = s.queue.filter(function (x) { if (x.id === id) { q = x; return false; } return true; });
    if (!q) return { store: s, action: 'missing' };
    s.rejected = s.rejected.concat([Object.assign({}, q, { rejectedAt: now, rejectWhy: opts.why || '' })]);
    return { store: s, action: 'rejected' };
  }
  /* شيل قاعدة آلية: بتروح الطابور، والسجل بيفضل */
  function removeRule(store, id, opts) {
    opts = opts || {};
    var s = normaliseStore(store);
    var now = opts.now || new Date().toISOString();
    var r = null;
    s.rules = s.rules.filter(function (x) { if (x.id === id) { r = x; return false; } return true; });
    if (!r) return { store: s, action: 'missing' };
    s.history = s.history.concat([Object.assign({}, r, { removedAt: now })]);
    var back = Object.assign({}, r, { needsReview: true, gate: 'شلتها بإيدك', gateId: 0, gateReason: opts.why || 'اتشالت من المكتبة، ورجعت الطابور.' });
    s.queue = s.queue.concat([back]);
    return { store: s, action: 'removed' };
  }
  /* تنظيف سجل الرفض بعد ٣٠ يوم */
  function pruneRejected(store, nowIso) {
    var s = normaliseStore(store);
    var t = new Date(nowIso || Date.now()).getTime();
    s.rejected = s.rejected.filter(function (r) {
      var d = new Date(r.rejectedAt || r.at || 0).getTime();
      return !(d && (t - d) > 30 * 24 * 3600 * 1000);
    });
    return s;
  }

  function stats(store, iso) {
    var s = normaliseStore(store);
    return {
      rules: s.rules.length,
      queue: s.queue.length,
      today: usedToday(s, iso),
      ceiling: s.settings.ceiling,
      rejected: s.rejected.length,
      reviewEverything: s.settings.reviewEverything,
      on: s.settings.on,
      useAuto: s.settings.useAuto
    };
  }

  /* سجل الأيام السبعة الأخيرة */
  function logDay(store, day, patch) {
    var s = normaliseStore(store);
    var k = String(day || dayKey());
    s.log[k] = Object.assign({ ran: false, requests: 0, added: 0, queued: 0 }, s.log[k] || {}, patch || {});
    var keys = Object.keys(s.log).sort();
    while (keys.length > 14) { delete s.log[keys.shift()]; }
    return s;
  }

  return {
    VERSION: VERSION, DIMS: DIMS, GATES: GATES, CEIL_DAY: CEIL_DAY, CEIL_DIM: CEIL_DIM,
    norm: norm, unitsIn: unitsIn, ourUnits: ourUnits, hasDirection: hasDirection,
    sentences: sentences, pickQuote: pickQuote, numberIn: numberIn,
    sourceId: sourceId, sourceOk: sourceOk, quoteIsVerbatim: quoteIsVerbatim, quoteHasNumber: quoteHasNumber,
    questionFits: questionFits, similar: similar, gate: gate,
    parseRange: parseRange, mapToQuestion: mapToQuestion, mapToDimension: mapToDimension, quoteCandidates: quoteCandidates,
    emptyStore: emptyStore, normaliseStore: normaliseStore, defaultSources: defaultSources,
    dayKey: dayKey, usedToday: usedToday, dimUsedToday: dimUsedToday,
    fingerprint: fingerprint, isDuplicate: isDuplicate,
    accept: accept, approve: approve, reject: reject, removeRule: removeRule, gateModel: gateModel, NEUTRAL: NEUTRAL,
    pruneRejected: pruneRejected, stats: stats, logDay: logDay
  };
})();
