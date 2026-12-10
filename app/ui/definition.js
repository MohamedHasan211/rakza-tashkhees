/* راكزا — حالة التعريف.
   قبل أي فورم، الحالة لازم تكون معرّفة: مجاله، خبرته ومستواه، اللي بيعمله كل يوم،
   حجم شغله، وبيبيع لمين. الحاجات دي حقائق عن الشخص مش أسئلة تشخيص.
   بتتاخد من الفويس نوت لو قالها، أو تتسأل مباشرة. مفيش افتراض ولا قيمة افتراضية. */
'use strict';
(function () {
  var FIELDS = [
    { id: 'field', name: 'المجال', ask: 'شغله أو مجاله إيه بالظبط؟', hint: 'مثال: تدريب مبيعات، تصميم، تجارة أدوات كهربائية.' },
    { id: 'experience', name: 'الخبرة والمستوى', ask: 'بقاله قد إيه في المجال ده، ومستواه إيه؟', hint: 'مثال: ٤ سنين، متوسط، بدأ من سنة.' },
    { id: 'daily', name: 'اللي بيعمله كل يوم', ask: 'بيعمل إيه في يومه فعلًا؟', hint: 'مثال: بيقابل عملاء، بيرد على واتساب، بيعمل عروض.' },
    { id: 'size', name: 'حجم الشغل', ask: 'حجم شغله قد إيه؟', hint: 'مثال: لوحده، أو فريق ٣ مندوبين، أو ٤٠ عميل في الشهر.' },
    { id: 'buyer', name: 'بيبيع لمين', ask: 'بيبيع لمين؟', hint: 'مثال: شركات صغيرة، أفراد، أصحاب مصانع.' }
  ];

  /* كلمات الدليل لكل حقل — كود، مش موديل. اللي مالقاش دليل يبقى ناقص، مش مفترض. */
  var SIGNALS = {
    field: ['بتدريب', 'تدريب', 'مبيعات', 'بيع', 'تصميم', 'برمجة', 'تجارة', 'محل', 'مصنع', 'مطعم', 'عقارات', 'تعليم', 'استشار', 'تسويق', 'محاسب', 'كوشة', 'جيم', 'تمارين', 'تغذية', 'كمال', 'أثقال', 'طبخ', 'حلاق', 'نقل', 'مقاولات', 'زراعة'],
    experience: ['سنة', 'سنين', 'سنوات', 'خبرة', 'بقالي', 'منذ', 'مبتدئ', 'متوسط', 'خبير', 'محترف', 'بدأت', 'لسه بادئ'],
    daily: ['بشتغل', 'بعمل', 'شغلي', 'كل يوم', 'يومي', 'ببيع', 'بتابع', 'بقابل', 'برد على', 'بجهز', 'بزور', 'بكلم'],
    size: ['عميل', 'عملاء', 'صفقة', 'صفقات', 'مبيعات', 'إيراد', 'ايراد', 'فريق', 'مندوب', 'مندوبين', 'لوحدي', 'لوحدى', 'موظف', 'شغلانة', 'طلبات', 'أوردر'],
    buyer: ['بعملائي', 'عملائي', 'للشركات', 'شركات', 'أفراد', 'افراد', 'أصحاب', 'اصحاب', 'مصانع', 'متاجر', 'محلات', 'طلبة', 'سيدات', 'شباب']
  };

  function norm(s) { return String(s == null ? '' : s).replace(/[\u064B-\u0652\u0640]/g, '').replace(/\s+/g, ' ').trim(); }

  function hasNumber(s) { return /[0-9٠-٩]/.test(s) || /واحد|اتنين|تلات|ثلاث|أربع|اربع|خمس|ست|سبع|تمان|تسع|عشر/.test(s); }

  /* يستخرج من الفويس نوت: كل حقل معاه الدليل اللي جابه، والباقي ناقص */
  function extract(transcript) {
    var t = norm(transcript);
    var found = {}, evidence = {};
    FIELDS.forEach(function (f) {
      var hit = (SIGNALS[f.id] || []).filter(function (w) { return t.indexOf(w) >= 0; });
      if (!hit.length) return;
      /* الحقول اللي بتتقاس بالحجم أو الخبرة محتاجة رقم أو كلمة مقدار معاها */
      if ((f.id === 'size' || f.id === 'experience') && !hasNumber(t)) return;
      found[f.id] = true;
      evidence[f.id] = hit.slice(0, 3).join('، ');
    });
    return { found: found, evidence: evidence, from: 'الفويس نوت' };
  }

  function status(def) {
    def = def || {};
    var missing = [], done = {}, evidence = def.evidence || {};
    FIELDS.forEach(function (f) {
      var v = norm(def[f.id]);
      if (v) { done[f.id] = v; } else { missing.push({ id: f.id, name: f.name, ask: f.ask, hint: f.hint }); }
    });
    return {
      ok: missing.length === 0,
      done: done,
      missing: missing,
      evidence: evidence,
      line: missing.length === 0
        ? 'الحالة معرّفة بالكامل (٥ من ٥)'
        : 'الحالة ناقصة: ' + missing.map(function (m) { return m.name; }).join('، ') + ' — الفورم مش هيتولد قبل ما تكتمل'
    };
  }

  /* الفورم لازم يبني على التعريف: كل سؤال يتأكد إن له علاقة بالمجال أو اللي بيعمله */
  function groundedIn(question, def) {
    var t = norm((question && (question.q || question.question)) || '');
    var words = [];
    ['field', 'daily', 'buyer'].forEach(function (k) { if (def && def[k]) words = words.concat(norm(def[k]).split(' ')); });
    var hits = words.filter(function (w) { return w.length > 2 && t.indexOf(w) >= 0; });
    return { ok: hits.length > 0, hits: hits };
  }

  window.RakzaDef = { FIELDS: FIELDS, SIGNALS: SIGNALS, extract: extract, status: status, groundedIn: groundedIn, norm: norm };
})();
