/* راكزا — البداية: رسالة العميل + فحص التسجيل.
   كل سؤال لازم يكون معاه: (١) بيقيس إيه وبيغذّي أنهي قرار، (٢) بيتقارن بإيه بعدين.
   السؤال اللي مالوش مقارنة بيترفض ويتسجل، مش بيتعرض.
   والسؤال نفسه بيعدّي على قواعد صياغة الأسئلة اللي في المكتبة (CRAFT) قبل ما يخرج. */
'use strict';
(function () {
  var CLIENT = [
    {
      id: 'field', q: 'شغلك أو مجالك إيه بالظبط؟', qF: 'شغلك أو مجالك إيه بالظبط؟', short: 'المجال',
      purpose: { measures: 'مجاله الحقيقي', expects: 'جملة قصيرة بمجال واحد', feeds: 'اختيار منهجية التدريب وقائمة القياسات' },
      compares: 'بيتقارن بمحاور التحليل: لو المجال مش بيع، محاور البيع مش هتتحسب'
    },
    {
      id: 'experience', q: 'كام واحد من عشرة في مجالك انت أحسن منه؟', qF: 'كام واحدة من عشرة في مجالك انتي أحسن منها؟', short: 'الخبرة والمستوى',
      purpose: { measures: 'مستواه مقارنة بأهل مجاله، مش رقم في الفراغ', expects: 'عدد من عشرة + سبب', feeds: 'مقارنة مع أدائه الفعلي: مبالغة ولا تقليل من نفسه' },
      compares: 'بيتقارن بأدائه الفعلي في التسجيل والاختبار: الفرق بينهم بيتسمّى مبالغة أو تقليل، وبيظهر في التقرير'
    },
    {
      id: 'daily', q: 'بتعمل إيه في يومك فعلًا من أول ما تصحى؟', qF: 'بتعملي إيه في يومك فعلًا من أول ما تصحّي؟', short: 'الشغل اليومي',
      purpose: { measures: 'شغله اليومي الفعلي', expects: 'حكاية يوم عادي', feeds: 'اختيار التطبيق العملي المناسب لوقته' },
      compares: 'بيتقارن بالمهام اللي الخطة بتطلبها: اللي مش في يومه بيتحول لواجب بسيط'
    },
    {
      id: 'size', q: 'حجم شغلك قد إيه؟ عدد العملاء أو الصفقات في الشهر، وفيه حد بيساعدك؟', qF: 'حجم شغلك قد إيه؟ عدد العملاء أو الصفقات في الشهر، وفيه حد بيساعدك؟', short: 'حجم الشغل',
      purpose: { measures: 'حجم الشغل (عملاء، صفقات، فريق)', expects: 'أرقام تقريبية', feeds: 'حجم الخطة وعدد الجلسات' },
      compares: 'بيتقارن بهدف الخطة وقياس قبل/بعد في التقرير'
    },
    {
      id: 'buyer', q: 'بتبيع لمين بالظبط؟', qF: 'بتبيعي لمين بالظبط؟', short: 'المشتري',
      purpose: { measures: 'المشتري الحقيقي', expects: 'وصف المشتري', feeds: 'نوع الاعتراضات اللي التدريب يستهدفها' },
      compares: 'بيتقارن بالاعتراضات اللي بتظهر في الفورم والاختبار'
    }
  ];

  var FLOOR = [
    { id: 'problem', q: 'إيه أكتر حاجة مضايقاك في شغلك دلوقتي، بمثال حصل قريب؟', floor: true,
      purpose: { measures: 'المشكلة الحقيقية اللي بتوجعه', expects: 'حكاية بمثال حصل قريب', feeds: 'محور التشخيص كله' },
      compares: 'بيتقارن بالإشارات اللي التحليل بيطلعها: لازم المشكلة اللي قالها تظهر في التحليل' },
    { id: 'tried', q: 'إيه اللي جرّبته قبل كده عشان تحلها، وإيه اللي حصل؟', floor: true,
      purpose: { measures: 'المحاولات السابقة ونتايجها', expects: 'حكاية: عملت إيه، وحصل إيه', feeds: 'استبعاد الحلول اللي فشلت واختيار بداية الخطة' },
      compares: 'بيتقارن ببنود الخطة: الحل اللي فشل مايتكررش فيها' },
    { id: 'cost', q: 'لو الحكاية فضلت زي ما هي ٦ شهور، إيه اللي هيحصل؟', floor: true,
      purpose: { measures: 'ثمن بقاء المشكلة زي ما هي', expects: 'سيناريو باللي هيخسره', feeds: 'أولوية المشكلة وهدف القياس قبل/بعد' },
      compares: 'بيتقارن بترتيب أولويات الخطة وهدف القياس في التقرير' }
  ];

  var SIGNALS = {
    field: ['شغلي', 'مجالي', 'بشتغل في', 'ببيع', 'شغلنا', 'المجال', 'بتدريب', 'تدريب', 'تصميم', 'برمجة', 'تجارة', 'مصنع', 'مطعم', 'عقارات', 'تسويق', 'محاسب', 'جيم', 'تمارين', 'تغذية'],
    experience: ['من عشرة', 'من ١٠', 'أحسن', 'احسن', 'مستوايا', 'خبرة', 'بقالي', 'سنين', 'سنة', 'مبتدئ', 'متوسط', 'خبير'],
    daily: ['بشتغل', 'بعمل', 'بقابل', 'بتابع', 'برد على', 'بجهز', 'بزور', 'بكلم', 'كل يوم', 'يومي'],
    size: ['عميل', 'عملاء', 'صفقة', 'صفقات', 'مندوب', 'مندوبين', 'فريق', 'لوحدي', 'طلبات', 'أوردر', 'إيراد', 'ايراد'],
    buyer: ['بعملائي', 'عملائي', 'للشركات', 'شركات', 'أفراد', 'افراد', 'أصحاب', 'اصحاب', 'مصانع', 'متاجر', 'محلات', 'طلبة'],
    problem: ['مشكلة', 'مضايق', 'مش عارف', 'بيتأخر', 'غالي', 'بيضيع', 'بخسر', 'مفيش متابعة', 'بيسيبوا', 'مش بيكمل', 'بيقولوا'],
    tried: ['جربت', 'جربنا', 'حاولت', 'عملت', 'اتعلمت', 'كلمت', 'دفعت', 'استعنت', 'مش نافع', 'منفعش', 'نفع شوية', 'الحل'],
    cost: ['لو فضل', 'لو استمر', 'ست شهور', '٦ شهور', 'ستة شهور', 'هخسر', 'هيبقى', 'السنة الجاية', 'هقفل', 'هسيب', 'خطر', 'هتعب']
  };

  function norm(s) { return String(s == null ? '' : s).replace(/[\u064B-\u0652\u0640]/g, '').replace(/\s+/g, ' ').trim(); }
  function ard(n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }

  /* تخمين الجنس من الاسم — مجرد اقتراح، ومحمّد بيعدّله */
  var FEMALE_NAMES = ['شهد', 'مريم', 'سارة', 'ساره', 'نور', 'هبة', 'هبه', 'فاطمة', 'فاطمه', 'آية', 'ايه', 'منى', 'دعاء', 'ياسمين', 'رانيا', 'سلمى', 'نهى', 'إيمان', 'ايمان', 'أميرة', 'اميره', 'حنان', 'سعاد', 'سمية', 'سميه', 'رنا', 'جنى', 'ملك', 'لمار', 'تالا', 'مي', 'مى'];
  function guessGender(name) {
    var n = norm(name);
    if (!n) return '';
    var first = n.split(' ')[0];
    if (FEMALE_NAMES.indexOf(first) >= 0) return 'f';
    if (/(ة|ه|ى|ا)$/.test(first) && FEMALE_NAMES.indexOf(first) < 0 && /^(شهد|نور)/.test(first)) return 'f';
    if (FEMALE_NAMES.indexOf(first) >= 0) return 'f';
    return 'm';
  }

  /* صياغة الرسالة: جنس المرسل بيحكم صيغة المتكلم، وجنس العميل بيحكم صيغة المخاطب.
     الاتنين مستقلين: محمد بيبعت لعميلة، أو واحدة من فريقه بتبعت لعميل. */
  function clientText(senderG, clientG) {
    var sg = senderG === 'f' ? 'f' : 'm';
    var cg = clientG === 'f' ? 'f' : 'm';
    var S = sg === 'f' ? { want: 'عايزة أفهم شغلك كويس قبل ما نبني أي حاجة، ومحتاجة منك تسجيل صوتي قصير (دقيقتين تقريبًا) تجاوب فيه خمس أسئلة:' }
                        : { want: 'عايز أفهم شغلك كويس قبل ما نبني أي حاجة، ومحتاج منك تسجيل صوتي قصير (دقيقتين تقريبًا) تجاوب فيه خمس أسئلة:' };
    var C = cg === 'f'
      ? { noPrep: 'مش محتاجة تجهزي كلام — اتكلمي بطبيعتك، وبمثال حقيقي لو تقدري.', send: 'ابعتي التسجيل هنا وأنا أراجعه وأرد عليك.' }
      : { noPrep: 'مش محتاج تجهز كلام — اتكلم بطبيعتك، وبمثال حقيقي لو تقدر.', send: 'ابعت التسجيل هنا وأنا أراجعه وأرد عليك.' };
    /* لو المرسل ست والمخاطب ست: «تجاوبي فيه»؛ لو المرسل ست والمخاطب راجل: «تجاوب فيه» */
    var want = S.want.replace('تجاوب فيه', cg === 'f' ? 'تجاوبي فيه' : 'تجاوب فيه');
    var lines = ['مساء الخير،', want, ''];
    CLIENT.forEach(function (c, i) { lines.push(ard(i + 1) + ') ' + ((cg === 'f' && c.qF) ? c.qF : c.q)); });
    lines.push('');
    lines.push(C.noPrep);
    lines.push(C.send);
    var out = lines.join('\n');
    /* نص البداية بيوصل للعميل، فبيعدّي على نقطة العبور زي أي نص تاني.
       لو البوابة رفضت، بيرجع فاضي + السبب، ومابيتبعتش. */
    if (window.RakzaCrossing) {
      var gate = window.RakzaCrossing.cross('begin-message', out);
      if (!gate.ok) {
        clientText.lastBlock = gate;
        return '';
      }
      clientText.lastBlock = null;
    }
    return out;
  }
  clientText.lastBlock = null;

  /* فحص كل سؤال: غرض + مقارنة + قواعد صياغة المكتبة */
  function audit(questions) {
    var kept = [], rejected = [];
    (questions || []).forEach(function (q) {
      var why = [];
      if (!q.purpose || !q.purpose.measures || !q.purpose.feeds) why.push('مالوش غرض مسجل');
      if (!q.compares) why.push('مالوش مقارنة مسجلة (بيتقارن بإيه بعدين)');
      if (window.RakzaLib && window.RakzaLib.auditQuestion) {
        var issues = window.RakzaLib.auditQuestion({ label: q.q, type: 'text' }) || [];
        issues.filter(function (is) { return is.sev >= 3; }).forEach(function (is) { why.push('قاعدة المكتبة: ' + is.name); });
      }
      if (why.length) rejected.push({ id: q.id, q: q.q, why: why });
      else kept.push(q);
    });
    return {
      kept: kept, rejected: rejected,
      line: 'القالب: ' + ard(kept.length + rejected.length) + ' سؤال — عدّى شرط «بيتقارن بإيه»: ' + ard(kept.length) + ' — اترفض: ' + ard(rejected.length),
      library: (window.RakzaLib && window.RakzaLib.CRAFT && window.RakzaLib.CRAFT.length)
        ? 'قواعد صياغة الأسئلة من المكتبة: ' + ard(window.RakzaLib.CRAFT.length) + ' قاعدة'
        : 'المكتبة فاضية — السؤال مامرّش على قواعد صياغة، وده مكتوب صريح مش مدّعى'
    };
  }

  function generate(clientG, senderG) {
    var a = audit(CLIENT);
    return { questions: a.kept, rejected: a.rejected, line: a.line, library: a.library, text: clientText(senderG, clientG) };
  }

  /* فحص التسجيل: كل سؤال اتجاوب ولا لأ، والدليل بكلامه */
  function check(transcript, questions) {
    var t = norm(transcript);
    var answered = [], missing = [];
    (questions || []).forEach(function (q) {
      var hits = (SIGNALS[q.id] || []).filter(function (w) { return t.indexOf(w) >= 0; });
      if (hits.length) answered.push({ id: q.id, q: q.q, evidence: hits.slice(0, 3).join('، ') });
      else missing.push({ id: q.id, q: q.q });
    });
    var total = answered.length + missing.length;
    return {
      total: total, answered: answered, missing: missing, ok: missing.length === 0,
      line: missing.length === 0
        ? 'التسجيل جاوب الأسئلة كلها (' + ard(answered.length) + ' من ' + ard(total) + ')'
        : 'التسجيل جاوب ' + ard(answered.length) + ' من ' + ard(total) + ' — ناقص: ' + missing.map(function (m) { return m.q; }).join(' | ')
    };
  }

  /* التعريف من التسجيل: كل حقل بياخد الجملة اللي فيها أقوى دليل ليه */
  function buildDefinition(transcript) {
    var raw = String(transcript || '');
    var clauses = raw.split(/[.!؟،\n]+/).map(function (x) { return x.trim(); }).filter(function (x) { return x.length > 3; });
    var used = {};
    var out = { field: '', experience: '', daily: '', size: '', buyer: '', evidence: {} };
    CLIENT.forEach(function (c) {
      var hits = SIGNALS[c.id] || [];
      var best = null, bestScore = -1, bestWord = null, bestUsed = true;
      clauses.forEach(function (cl, i) {
        var found = hits.filter(function (h) { return cl.indexOf(h) >= 0; });
        if (!found.length) return;
        var score = found.length, isUsed = !!used[i];
        if (score > bestScore || (score === bestScore && bestUsed && !isUsed)) {
          best = i; bestScore = score; bestWord = found[0]; bestUsed = isUsed;
        }
      });
      if (best !== null) { out[c.id] = clauses[best]; out.evidence[c.id] = bestWord; used[best] = true; }
    });
    /* التقييم الذاتي من التسجيل: رقم جنب «من عشرة» — بيتحسب بعدين مقابل أدائه */
    var ARW = { 'واحد':1,'اتنين':2,'تلات':3,'أربع':4,'اربع':4,'خمس':5,'ست':6,'سبع':7,'تمان':8,'تسع':9,'عشرة':10,'عشره':10 };
    var m = raw.match(/([0-9٠-٩]+|واحد|اتنين|تلات|أربع|اربع|خمس|ست|سبع|تمان|تسع|عشرة|عشره)\s*(?:من|\/)\s*(?:عشرة|١٠|10)/);
    if (m) {
      var rawNum = m[1];
      var val = /[0-9٠-٩]/.test(rawNum)
        ? Number(rawNum.replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }))
        : ARW[rawNum];
      if (val >= 0 && val <= 10) out.selfTen = val;
    }
    return out;
  }

  /* الفرق بين تقييمه لنفسه والأداء الفعلي: مبالغة ولا تقليل */
  function selfGap(selfTen, actualPercent) {
    if (selfTen === null || selfTen === undefined || selfTen === '' || actualPercent === null || actualPercent === undefined) return null;
    var self = Math.max(0, Math.min(10, Number(selfTen))) * 10;
    var actual = Math.max(0, Math.min(100, Number(actualPercent)));
    var gap = Math.round(self - actual);
    var label = gap > 15 ? 'مبالغة في تقييم نفسه' : (gap < -15 ? 'بيقلل من نفسه' : 'تقييمه متسق مع أدائه');
    return { self: self, actual: actual, gap: gap, label: label, line: label + ' (تقييمه ' + ard(self) + ' مقابل أدائه ' + ard(actual) + ')' };
  }

  window.RakzaScript = {
    CLIENT: CLIENT, FLOOR: FLOOR, SIGNALS: SIGNALS,
    clientText: clientText, generate: generate, audit: audit, check: check,
    buildDefinition: buildDefinition, selfGap: selfGap, guessGender: guessGender, norm: norm
  };
})();
