/* engine.js — محرك الأداة: تصميم الفورم من النص، والتحليل.
   محلي بالكامل، بدون أي مكتبة خارجية، وبدون أي اتصال بالنت.
   الفورم كله اختيارات ومقاييس (مفيش كتابة إلا الاسم والتليفون). */
window.RakzaEngine = (function () {
  'use strict';

  /* ---------------- تطبيع عربي ---------------- */
  var STOP = {};
  ('في من على عن الى إلى مع ان أن إن اللي التي الذي هو هي هم احنا إحنا انا أنا انت إنت كان كانت يكون تكون ' +
   'مش عشان علشان لكن بس كمان كده كدا جدا قوي قوى اوي أو او ثم بعد قبل كل بعض اي أي فين ازاي إزاي ايه إيه ' +
   'ليه ليش دا ده دي دول زي لحد عنده عندها عندهم فيه فيها فيهم عليه عليها عليهم منه منها منهم له لها لهم ' +
   'بين لما لو كانو كانوا حاجة حاجه حاجات شوية شويه برضه برضو يعني خلاص طيب تمام لا نعم شيئ شيء اكتر أكثر ' +
   'اقل أقل اول أول تاني تانيه تالت بقى بقا').split(/\s+/).forEach(function (w) { STOP[norm(w)] = 1; });
  /* #١٨: المفاتيح بتتطبع بنفس تطبيع الكلام، وإلا «على» و«الى» و«أكثر» و«بقى» تفضل كلمات مفتاحية */

  function norm(s) {
    return String(s || '')
      .replace(/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[ؤئ]/g, 'ء')
      .toLowerCase();
  }

  function tokens(text) {
    var out = [];
    norm(text).split(/[^0-9a-z\u0621-\u064A]+/).forEach(function (t) {
      if (t.length < 3) return;
      if (STOP[t]) return;
      out.push(t);
    });
    return out;
  }

  function freq(list) {
    var m = {};
    list.forEach(function (t) { m[t] = (m[t] || 0) + 1; });
    return m;
  }

  function topKeywords(text, n) {
    var counts = freq(tokens(text));
    var arr = Object.keys(counts).map(function (t) { return { word: t, count: counts[t] }; });
    arr.sort(function (a, b) { return b.count - a.count || b.word.length - a.word.length; });
    return arr.slice(0, n || 12);
  }

  /* ---------------- الأبعاد ---------------- */
  /* #٧: أسئلة المكتبة اسمها q_proc_ وq_prob_، والمحاور اسمها process وproblem.
     المقارنة بالبادئة الحرفية كانت بتخلّي محورين من ستة «صفر سؤال» مهما اتجاوبوا. */
  var DIM_PREFIX = { offer: 'q_offer_', team: 'q_team_', process: 'q_proc_', problem: 'q_prob_', money: 'q_money_', buyer: 'q_buyer_' };
  var DIMENSIONS = [
    { id: 'offer', name: 'المنتج والسعر' },
    { id: 'team', name: 'الفريق' },
    { id: 'process', name: 'طريقة البيع' },
    { id: 'problem', name: 'المشكلة' },
    { id: 'money', name: 'الأرقام' },
    { id: 'buyer', name: 'العميل وقراره' }
  ];

  /* ---------------- بنك الأسئلة ----------------
     كل سؤال: البعد، النوع (choice / multi / scale)، الاختيارات، الكلمات اللي بتفعّله،
     سبب السؤال، والمصدر اللي اتبنى عليه. البنك ده بيكبر: أي سؤال بتضيفه بيتحفظ ويتوزن. */
  var BANK = [
    { id: 'q_offer_what', dim: 'offer', type: 'choice', q: 'إيه أقرب وصف للي بتبيعه؟',
      options: ['منتج مادي', 'خدمة', 'منتج وخدمة مع بعض', 'تدريب واستشارة', 'توزيع أو وكالة'],
      kw: ['منتج', 'بضاعه', 'خدمه', 'توريد', 'تصنيع', 'متجر'], why: 'شكل العرض بيحدد نوع الاعتراضات المتوقعة.', source: 'rackham1988' },
    { id: 'q_offer_price_vs', dim: 'offer', type: 'choice', q: 'سعرك مقارنة بالمنافس؟',
      options: ['أرخص', 'نفس المستوى', 'أغلى', 'مش عارف'],
      kw: ['سعر', 'منافس', 'ارخص', 'اغلي', 'تسعير'], why: 'موقع السعر هو أول تفسير لخسارة الصفقات.', source: 'rackham1988' },
    { id: 'q_offer_objection', dim: 'offer', type: 'choice', q: 'لما العميل يقول «غالي»، إيه أقرب رد بتقوله؟',
      options: ['بشرح القيمة', 'بقلل السعر', 'بسأله عن مقارنته', 'بسكت وبكمل', 'بسيبه يمشي'],
      kw: ['غالي', 'خصم', 'تفاوض', 'اعتراض', 'سعر'], why: 'رد البائع على الاعتراض بيوضح لو المشكلة في السعر ولا في الشرح.', source: 'dixon2011' },
    { id: 'q_offer_diff', dim: 'offer', type: 'scale', q: 'قد إيه اللي بتبيعه مختلف عن اللي جنبه؟',
      low: 'مفيش فرق', high: 'فرق واضح', kw: ['ميزه', 'مختلف', 'منافس', 'جوده'], why: 'غياب الفرق بيرجع المشكلة للسعر دايماً.', source: 'dixon2011' },
    { id: 'q_offer_sentence', dim: 'offer', type: 'choice', q: 'بتقدر تفسر قيمتك في جملة واحدة؟',
      options: ['أيوه في جملة', 'بحتاج وقت', 'بصعوبة', 'مش بعرف'],
      kw: ['قيمه', 'عرض', 'تقديم', 'شرح'], why: 'لو القيمة مش في جملة، المندوب مش هينقلها.', source: 'rackham1988' },
    { id: 'q_offer_competitors', dim: 'offer', type: 'choice', q: 'مين أكتر منافس بياخد منك عملاء؟',
      options: ['منافس أرخص', 'منافس أكبر', 'منافس محلي صغير', 'مفيش منافسة واضحة', 'مش عارف'],
      kw: ['منافس', 'منافسين', 'منافسه'], why: 'نوع المنافس بيحدد نوع التدريب المطلوب.', source: 'rackham1988' },

    { id: 'q_team_who', dim: 'team', type: 'choice', q: 'مين بيبيع دلوقتي؟',
      options: ['أنا لوحدي', 'فريق داخلي', 'موزعين أو وكلاء', 'أونلاين بس', 'مختلط'],
      kw: ['فريق', 'مندوب', 'موزع', 'بيبيع', 'انا لوحدي'], why: 'مين بيبيع بيحدد مين هيتدرب.', source: 'rackham1988' },
    { id: 'q_team_count', dim: 'team', type: 'choice', q: 'عدد اللي بيبيعوا؟',
      options: ['واحد', '٢ – ٣', '٤ – ١٠', 'أكثر من ١٠'],
      kw: ['مندوب', 'مندوبين', 'عدد', 'فريق'], why: 'حجم الفريق بيحدد شكل التدريب وميزانيته.', source: 'jordan2012' },
    { id: 'q_team_level', dim: 'team', type: 'choice', q: 'مستوى الفريق في البيع؟',
      options: ['مبتدئين', 'متوسط', 'محترفين', 'مختلط'],
      kw: ['خبره', 'مبتدئ', 'محترف', 'مستوي'], why: 'المحتوى اللي بيفيد المبتدئ بيضر المحترف.', source: 'kalyuga2003' },
    { id: 'q_team_training', dim: 'team', type: 'choice', q: 'الفريق أخد تدريب بيع قبل كده؟',
      options: ['لا', 'مرة', 'أكثر من مرة'],
      kw: ['تدريب', 'كورس', 'دوره'], why: 'التدريب السابق ونتيجته بيقولوا إيه اللي اشتغل.', source: 'baldwin1988' },
    { id: 'q_team_turnover', dim: 'team', type: 'choice', q: 'كام واحد ساب الفريق في آخر سنة؟',
      options: ['مفيش', '١ – ٢', '٣ – ٥', 'أكثر من ٥'],
      kw: ['ساب', 'استقاله', 'دوران', 'مشي'], why: 'التدريب بيروح مع اللي بيمشي.', source: 'jordan2012' },
    { id: 'q_team_measure', dim: 'team', type: 'scale', q: 'قد إيه بتقيس شغل المندوب بأرقام؟',
      low: 'مفيش قياس', high: 'كل حاجة بأرقام', kw: ['قياس', 'هدف', 'تارجت', 'متابعه'], why: 'اللي مش بيتقاس مش بيتحسن.', source: 'jordan2012' },

    { id: 'q_proc_channels', dim: 'process', type: 'multi', q: 'القنوات اللي بتجيب منها عملاء؟',
      options: ['زيارات ميدانية', 'تليفون', 'واتساب', 'سوشيال ميديا', 'ترشيحات', 'معارض'],
      kw: ['قناه', 'زيارات', 'واتساب', 'فيسبوك', 'تليفون', 'سوشيال'], why: 'قناة واحدة معناها مفيش بديل لو وقفت.', source: 'jordan2012' },
    { id: 'q_proc_followup_who', dim: 'process', type: 'choice', q: 'بعد عرض السعر، مين بيكلم العميل تاني؟',
      options: ['أنا', 'المندوب', 'مفيش حد', 'حسب العميل'],
      kw: ['عرض سعر', 'متابعه', 'بعد', 'بيسيب'], why: 'المتابعة هي أكتر مكان بتضيع فيه الصفقات.', source: 'rackham1988' },
    { id: 'q_proc_followup_when', dim: 'process', type: 'choice', q: 'أول متابعة بتحصل بعد قد إيه؟',
      options: ['نفس اليوم', '١ – ٢ يوم', 'أسبوع', 'لما العميل يرد', 'مفيش متابعة'],
      kw: ['متابعه', 'بيرجع', 'بيختفي', 'وقت'], why: 'سرعة المتابعة بتفرق أكتر من نص الكلام.', source: 'jordan2012' },
    { id: 'q_proc_win', dim: 'process', type: 'choice', q: 'من كل ١٠ بيسألوا، كام بيدفعوا؟',
      options: ['١ – ٢', '٣ – ٤', '٥ – ٦', '٧ – ٨', '٩ – ١٠'],
      kw: ['تحويل', 'نسبه', 'بيدفع', 'صفقه'], why: 'نسبة الفوز هي الرقم الأساسي في أي تشخيص بيع.', source: 'jordan2012' },
    { id: 'q_proc_cycle', dim: 'process', type: 'choice', q: 'مدة الصفقة من أول تواصل للدفع؟',
      options: ['أقل من أسبوع', '٢ – ٤ أسابيع', '١ – ٣ شهور', 'أكثر من ٣ شهور'],
      kw: ['مده', 'شهر', 'دوره', 'صفقه'], why: 'طول الدورة بيحدد عدد الفرص المطلوبة.', source: 'jordan2012' },
    { id: 'q_proc_drop', dim: 'process', type: 'choice', q: 'العملاء بيسيبوكم في أنهي خطوة؟',
      options: ['أول تواصل', 'بعد عرض السعر', 'في التفاوض', 'عند الدفع', 'مفيش خطوة واضحة'],
      kw: ['بيسيب', 'بيختفي', 'بينسحب', 'خطوه'], why: 'مكان الانسحاب هو مكان التدريب.', source: 'rackham1988' },
    { id: 'q_proc_file', dim: 'process', type: 'choice', q: 'عندك ملف مكتوب لكل عميل؟',
      options: ['أيوه عندي ملف لكل عميل', 'جزء منه', 'لأ، كله في دماغي', 'على موبايلات المندوبين'],
      kw: ['ملف', 'سيستم', 'نظام', 'متابعه'], why: 'غياب الملف معناه مفيش متابعة منظمة.', source: 'jordan2012' },

    { id: 'q_prob_shape', dim: 'problem', type: 'choice', q: 'إيه أقرب وصف للمشكلة؟',
      options: ['مفيش عملاء جدد', 'بنجيب ومانقفلش', 'بنقفل بسعر قليل', 'بنخسر العملاء القدام', 'مفيش نظام خالص'],
      kw: ['مشكله', 'مشاكل', 'خساره', 'بخسر'], why: 'شكل المشكلة بيحدد البعد اللي التدريب هيركز عليه.', source: 'rackham1988' },
    { id: 'q_prob_stage', dim: 'problem', type: 'choice', q: 'آخر صفقة كبيرة ضاعت، كانت واقفة عند إيه؟',
      options: ['السعر', 'الثقة فينا', 'التأخير في الرد', 'قرار من فوق', 'منافس سبقنا'],
      kw: ['خسرنا', 'صفقه', 'ضاعت', 'خساره'], why: 'الواقعة المحددة أدق من الوصف العام.', source: 'flanagan1954' },
    { id: 'q_prob_impact', dim: 'problem', type: 'scale', q: 'قد إيه المشكلة دي بتأثر على دخلك؟',
      low: 'أثر بسيط', high: 'أثر كبير', kw: ['مشكله', 'تاثير', 'دخل'], why: 'حجم التبعة هو اللي بيحدد الجدية.', source: 'tk1979' },
    { id: 'q_prob_tried', dim: 'problem', type: 'choice', q: 'جربتوا حل قبل كده؟',
      options: ['تدريب', 'شخص جديد', 'خصومات', 'إعلانات', 'مفيش'],
      kw: ['جربنا', 'حل', 'قبل'], why: 'الحل اللي فشل بيقولك إيه اللي متكررش.', source: 'baldwin1988' },

    { id: 'q_money_revenue', dim: 'money', type: 'choice', q: 'مبيعات الشهر اللي فات كانت في أنهي مدى؟',
      options: ['أقل من ٥٠ ألف جنيه', '٥٠ – ٢٠٠ ألف', '٢٠٠ – ٥٠٠ ألف', 'نصف – ٢ مليون', 'أكثر من ٢ مليون'],
      kw: ['مبيعات', 'ايراد', 'جنيه', 'الف', 'مليون'], why: 'المدى الرقمي بيدي حجم الشغل من غير ما نطلب أرقام دقيقة.', source: 'tourangeau2000' },
    { id: 'q_money_target', dim: 'money', type: 'choice', q: 'الهدف في ٦ شهور؟',
      options: ['نفس الرقم', 'زيادة ٢٥٪', 'زيادة ٥٠٪', 'الضعف', 'مش محدد'],
      kw: ['هدف', 'تارجت', 'مبيعات'], why: 'الهدف المحدد بيرفع الأداء، والمبهم بيخليه كلام.', source: 'locke2002', help: 'إزاي تحسبها: هات مبيعاتك الشهرية الحالية، واضربها في النسبة اللي عايز توصلها، واقسم على ١٠٠، وزوّدها على الرقم الحالي.\nمثال بالأرقام: مبيعاتك ١٠٠ ألف، وعايز زيادة ٢٥٪: ١٠٠ ألف × ٢٥ ÷ ١٠٠ = ٢٥ ألف. يعني الهدف ١٢٥ ألف في الشهر.\n«زيادة ٢٥٪» يعني الربع زياد، و«الضعف» يعني المبيعات × ٢.' },
    { id: 'q_money_margin', dim: 'money', type: 'choice', q: 'هامش الربح في الصفقة؟',
      options: ['أقل من ١٠٪', '١٠ – ٢٥٪', '٢٥ – ٤٠٪', 'أكثر من ٤٠٪', 'مش عارف'],
      kw: ['هامش', 'ربح', 'تكلفه'], why: 'لو الهامش مش معروف، الخصم بيبقى أسهل من اللازم.', source: 'jordan2012', help: 'إزاي تحسبها: خد سعر البيع، واطرح منه تكلفتك المباشرة (الخامات + الشحن + عمولة البيع)، واقسم الباقي على سعر البيع، واضرب في ١٠٠.\nمثال بالأرقام: بتبيع بـ ١٠٠٠ جنيه، وتكلفتك ٧٠٠: ١٠٠٠ − ٧٠٠ = ٣٠٠. ٣٠٠ ÷ ١٠٠٠ × ١٠٠ = ٣٠٪.\nلو مش عارف التكلفة بالظبط، اختار «مش عارف» — ده أنفع من رقم متخمّن.\n«١٠ – ٢٥٪» معناها من عُشر لحد ربع سعر البيع.' },
    { id: 'q_money_cac', dim: 'money', type: 'choice', q: 'بتعرف تكلفة إنك تجيب عميل جديد؟',
      options: ['أيوه بأرقام', 'تقدير تقريبي', 'لأ'],
      kw: ['تكلفه', 'اعلانات', 'تسويق'], why: 'من غير تكلفة الاكتساب مفيش قرار سعر سليم.', source: 'jordan2012' },

    { id: 'q_buyer_who', dim: 'buyer', type: 'choice', q: 'مين بياخد القرار عند عميلك؟',
      options: ['صاحب الشركة', 'مدير مشتريات', 'فريق أو لجنة', 'أنا بسأل وأقرر', 'مش واضح'],
      kw: ['قرار', 'مدير', 'مالك', 'مشتريات'], why: 'غلط تحديد صاحب القرار بيطوّل الصفقة.', source: 'rackham1988' },
    { id: 'q_buyer_delay', dim: 'buyer', type: 'choice', q: 'قرار العميل بيتأخر أكتر بسبب إيه؟',
      options: ['السعر', 'الثقة فينا', 'المقارنة بغيره', 'إجراءات جوه الشركة', 'مفيش تأخير'],
      kw: ['قرار', 'تاخير', 'مقارنه', 'ثقه'], why: 'سبب التأخير بيحدد نوع الاعتراض اللي التدريب هيعالجه.', source: 'dixon2011' },
    { id: 'q_buyer_type', dim: 'buyer', type: 'choice', q: 'بتتعامل مع شركات ولا أفراد؟',
      options: ['شركات', 'أفراد', 'الاتنين'],
      kw: ['شركه', 'مصنع', 'تاجر', 'فرد'], why: 'نوع العميل بيغير طول الدورة وشكل الاعتراض.', source: 'rackham1988' },
    { id: 'q_buyer_concentration', dim: 'buyer', type: 'choice', q: 'أهم عميل بيمثل كام من شغلك؟',
      options: ['أقل من ١٠٪', '١٠ – ٢٥٪', '٢٥ – ٥٠٪', 'أكثر من ٥٠٪', 'عندي عميل واحد بس'],
      kw: ['عميل', 'عملاء', 'تركيز'], why: 'التركيز العالي في عميل واحد خطر على الشغل كله.', source: 'jordan2012', help: 'إزاي تحسبها: خد إجمالي اللي دخل لك في آخر ١٢ شهر، وخد اللي جالك من أكبر عميل لوحده، واقسم التاني على الأول، واضرب في ١٠٠.\nمثال بالأرقام: دخل السنة ٢٠٠ ألف، وأكبر عميل دفع ٦٠ ألف: ٦٠ ÷ ٢٠٠ × ١٠٠ = ٣٠٪.\n«٢٥ – ٥٠٪» معناها أكبر عميل بيمثل ربع شغلك لحد نصه.' },
    /* الترتيب بين أهل الشغل: سؤال ثابت في كل فورم، ومكانه في البنك عشان قاعدته تلاقيه */
    { id: 'rank_ten', dim: 'problem', type: 'choice', q: 'تخيّل عشر أشخاص بيشتغلوا نفس شغلك. انت رقم كام فيهم؟',
      options: ['١ — الأقل فيهم', '٢ – ٣', '٤ – ٦', '٧ – ٩', '١٠ — الأعلى فيهم', 'مش عارف أقيّم'],
      kw: ['ترتيب', 'الترتيب'], weight: 1, why: 'الترتيب بين شغلانة زي شغلك بيقول فين المشكلة، والتقييم المجرد بيقول إحساس.', source: 'voice2026' }
  ];

  /* أسئلة القياس حسب نوع العميل — كلها اختيارات ومقاييس */
  /* ---------------- كتلة السياق الثابتة ----------------
     دي بتتحط في كل فورم، أي كان نوع العميل: وقته، ومدة الجلسة اللي يفضّلها، وموعده، ومعاه مين،
     والموعد اللي عايز النتيجة فيه. التدريب أونلاين دايماً، ومفيش سؤال عن الفلوس في فورم التشخيص.
     إجاباته هنا مدخلات للخطة، مش حقائق مسلّمة: لو قال حاجة والواقع غير كده، الخطة بتتحسب على اللي يتفق عليه. */
  var CONTEXT = [
    { id: 'c_hours_week', type: 'choice', q: 'كام ساعة في الأسبوع متاح لك للتدريب؟',
      options: ['أقل من ساعتين', '٢ – ٤ ساعات', '٤ – ٦ ساعات', 'أكثر من ٦ ساعات'],
      why: 'الوقت المتاح هو أول حاجة بتحكم شكل الخطة.', source: 'colquitt2000' },
    { id: 'c_session_len', type: 'choice', q: 'مدة الجلسة اللي تريحك؟',
      options: ['٦٠ دقيقة', '٩٠ دقيقة', '١٢٠ دقيقة', '١٨٠ دقيقة', 'حسب اللي يتفق'],
      why: 'مدة الجلسة بتتظبط على وقته، ومفيش مدة ثابتة.', source: 'krosnick2010' },
    { id: 'c_time_of_day', type: 'choice', q: 'إمتى تحب الجلسة؟',
      options: ['صباح', 'مسائي', 'أي وقت'],
      why: 'الموعد بيرفع الحضور الفعلي.', source: 'colquitt2000' },
    { id: 'c_deadline', type: 'choice', q: 'محتاج النتيجة في خلال قد إيه؟',
      options: ['أسبوعين', '٣ أسابيع', 'شهر', 'شهرين', 'مش محدد'],
      why: 'الموعد هو اللي بيحدد كثافة الخطة.', source: 'locke2002' },
    /* مواصفات المدرب: دي مدخلات تصميم للاختيار، مش قواعد من مصادر.
       بتتسأل عشان الملف يحدد المدرب المطلوب بدل ما البرنامج يخترع. */
    { id: 'c_trainer_temper', type: 'choice', q: 'المدرب يبقى إزاي معاك؟',
      options: ['صبور', 'حازم', 'سريع'],
      why: 'طبع المدرب بيتحدد من وقته وإيقاعه: وقت قليل = إيقاع أسرع، وتعارض في الإجابات = حسم.', design: true },
    { id: 'c_trainer_style', type: 'choice', q: 'عايز المدرب يشتغل معاك إزاي؟',
      options: ['أمثلة من شغلي', 'تمارين وتطبيق', 'شرح نظر الأول'],
      why: 'أسلوب الشغل اللي قاله هو اللي يمشي، مش استنتاج من عندنا.', design: true },
    { id: 'c_trainer_gender', type: 'choice', q: 'تحب المدرب يبقى راجل ولا ست؟',
      options: ['راجل', 'ست', 'مش مهم'],
      why: 'ده طلبه هو، ومابيتستنتجش من اسمه ولا من أي حاجة تانية.', design: true },

  ];

  var TYPE_QUESTIONS = {
    owner: [
      { id: 't_owner_rev', type: 'choice', q: 'إيراد آخر ٣ شهور كان في أنهي مدى؟', options: ['أقل من ١٥٠ ألف جنيه', '١٥٠ – ٦٠٠ ألف', '٦٠٠ ألف – ٢ مليون', 'أكثر من ٢ مليون'], why: 'حجم الشغل بيحدد شكل التدريب.', source: 'jordan2012' },
      { id: 't_owner_active', type: 'choice', q: 'كام عميل اشترى منك في آخر ٩٠ يوم؟', options: ['أقل من ١٠', '١٠ – ٣٠', '٣١ – ١٠٠', 'أكثر من ١٠٠'], why: 'العملاء النشطين أدق من إجمالي العملاء.', source: 'jordan2012' },
      { id: 't_owner_repeat', type: 'choice', q: 'نسبة اللي بيرجع يشتري تاني؟', options: ['أقل من ١٠٪', '١٠ – ٣٠٪', '٣٠ – ٦٠٪', 'أكثر من ٦٠٪', 'مش عارف'], why: 'التكرار أرخص من عميل جديد.', source: 'jordan2012', help: 'إزاي تحسبها: خد عدد العملاء اللي اشتروا منك في آخر سنة، وخد منهم اللي اشتروا تاني، واقسم التاني على الأول، واضرب في ١٠٠.\nمثال بالأرقام: ٤٠ عميل، منهم ١٢ اشتروا تاني: ١٢ ÷ ٤٠ × ١٠٠ = ٣٠٪.\n«١٠ – ٣٠٪» معناها من كل ١٠ عملاء، واحد لـ ٣ بيرجعوا.' },
      { id: 't_owner_capacity', type: 'choice', q: 'أقصى عدد عملاء تقدر تخدمهم بنفس الجودة؟', options: ['أقل من ١٠', '١٠ – ٣٠', '٣١ – ١٠٠', 'أكثر من ١٠٠'], why: 'السعة هي السقف الحقيقي للنمو.', source: null },
      { id: 't_owner_source', type: 'choice', q: 'آخر ٥ عملاء جدد جم منين؟', options: ['ترشيح', 'سوشيال', 'زيارات', 'إعلانات', 'مش عارف'], why: 'مصدر العملاء بيحدد قناة النمو.', source: 'jordan2012' }
    ],
    freelance: [
      { id: 't_free_income', type: 'choice', q: 'دخل آخر شهر كان في أنهي مدى؟', options: ['أقل من ١٠ آلاف جنيه', '١٠ – ٣٠ ألف', '٣٠ – ٧٠ ألف', 'أكثر من ٧٠ ألف'], why: 'الدخل هو أول رقم في التشخيص.', source: null },
      { id: 't_free_concentration', type: 'choice', q: 'أكبر عميل بيمثل كام من دخلك؟', options: ['أقل من ٢٥٪', '٢٥ – ٥٠٪', '٥٠ – ٧٥٪', 'أكثر من ٧٥٪'], why: 'التركيز في عميل واحد خطر.', source: null, help: 'إزاي تحسبها: خد دخلك في آخر ١٢ شهر، وخد اللي جالك من أكبر عميل، واقسم التاني على الأول، واضرب في ١٠٠.\nمثال بالأرقام: دخلك ١٢٠ ألف، وأكبر عميل دفع ٣٠ ألف: ٣٠ ÷ ١٢٠ × ١٠٠ = ٢٥٪.\n«٢٥ – ٥٠٪» معناها أكبر عميل بيمثل ربع دخلك لحد نصه.' },
      { id: 't_free_referral', type: 'choice', q: 'نسبة الشغل اللي جالك بترشيح؟', options: ['أقل من ٢٥٪', '٢٥ – ٥٠٪', '٥٠ – ٧٥٪', 'أكثر من ٧٥٪'], why: 'الترشيحات أرخص قناة وأثبتها للفريلانسر.', source: null, help: 'إزاي تحسبها: خد عدد الشغلانات اللي عملتها في آخر سنة، وخد منهم اللي جالك بترشيح من حد، واقسم التاني على الأول، واضرب في ١٠٠.\nمثال بالأرقام: ١٢ شغلانة، ٣ منهم جُم بترشيح: ٣ ÷ ١٢ × ١٠٠ = ٢٥٪.\n«٢٥ – ٥٠٪» معناها ربع الشغل لحد نصه جالك بترشيح.' },
      { id: 't_free_win', type: 'choice', q: 'آخر ٥ عروض، كام واحد اتحول لشغل؟', options: ['صفر – ١', '٢ – ٣', '٤', '٥'], why: 'نسبة قبول العروض هي مهارة البيع الأساسية.', source: 'jordan2012' },
      { id: 't_free_collection', type: 'choice', q: 'من التسليم للفلوس، بتستنى كام يوم؟', options: ['نفس اليوم', 'أسبوع', 'شهر', 'أكثر من شهر'], why: 'التحصيل بيأثر على الدخل أكثر من السعر.', source: null }
    ],
    prelaunch: [
      { id: 't_pre_paid', type: 'choice', q: 'كام واحد دفع لك فلوس فعلاً لحد النهارده؟', options: ['مفيش', '١ – ٣', '٤ – ١٠', 'أكثر من ١٠'], why: 'الدفع الفعلي هو دليل الطلب الوحيد.', source: null },
      { id: 't_pre_price', type: 'choice', q: 'آخر حد عرضت عليه سعرك، عمل إيه؟', options: ['دفع كامل', 'دفع بعد تفاوض', 'قال هيفكر', 'رفض'], why: 'رد السعر بيقول لو الفكرة مسنودة ولا لأ.', source: null },
      { id: 't_pre_runway', type: 'choice', q: 'المبلغ المتاح معاك يقعدك كام شهر من غير دخل؟', options: ['أقل من ٣ شهور', '٣ – ٦ شهور', '٦ – ١٢ شهر', 'أكثر من سنة'], why: 'المدى المالي بيحدد سرعة القرار.', source: null },
      { id: 't_pre_channel', type: 'choice', q: 'إيه القناة الوحيدة اللي جابت استفسار حقيقي؟', options: ['ترشيح', 'سوشيال', 'واتساب', 'معارض', 'مفيش قناة لسه'], why: 'قناة واحدة مجرّبة أهم من خمسة مخططات.', source: null },
      { id: 't_pre_hours', type: 'choice', q: 'كام ساعة في الأسبوع فاضية للبيع؟', options: ['أقل من ٥', '٥ – ١٠', '١٠ – ٢٠', 'أكثر من ٢٠'], why: 'الوقت المتاح بيحدد خطة البيع.', source: null }
    ],
    small: [
      { id: 't_small_leads', type: 'choice', q: 'في الشهر، كام استفسار جدي بيوصلكم؟', options: ['أقل من ١٠', '١٠ – ٣٠', '٣١ – ١٠٠', 'أكثر من ١٠٠'], why: 'بداية المسار بتحدد نهايته.', source: 'jordan2012' },
      { id: 't_small_win', type: 'choice', q: 'من آخر ١٠ صفقات اتعرضت، كام واحدة اتدفعت؟', options: ['١ – ٢', '٣ – ٤', '٥ – ٦', '٧ وأكثر'], why: 'نسبة الفوز هي المقياس الأساسي.', source: 'jordan2012' },
      { id: 't_small_cycle', type: 'choice', q: 'من أول تواصل للدفع، بتاخد كام يوم؟', options: ['أقل من أسبوعين', '٢ – ٤ أسابيع', '١ – ٣ شهور', 'أكثر من ٣ شهور'], why: 'طول الدورة بيحدد حجم المسار المطلوب.', source: 'jordan2012' },
      { id: 't_small_reps', type: 'choice', q: 'كام مندوب عندكم دلوقتي؟', options: ['١ – ٢', '٣ – ٥', '٦ – ١٠', 'أكثر من ١٠'], why: 'إنتاجية المندوب بتتقاس بعددهم.', source: 'jordan2012' },
      { id: 't_small_turnover', type: 'choice', q: 'كام واحد ساب الفريق في آخر سنة؟', options: ['مفيش', '١ – ٢', '٣ – ٥', 'أكثر من ٥'], why: 'الدوران بيمسح أثر أي تدريب.', source: null }
    ],
    large: [
      { id: 't_large_coverage', type: 'choice', q: 'قيمة الفرص المفتوحة دلوقتي مقارنة بالهدف الشهري؟', options: ['أقل من الهدف', 'الهدف × ١', 'الهدف × ٢', 'الهدف × ٣ أو أكثر', 'مش عارف'], why: 'تغطية المسار هي اللي بتحدد لو الهدف واقعي.', source: 'jordan2012' },
      { id: 't_large_win', type: 'choice', q: 'في آخر ٢٠ فرصة، كام واحدة كسبتوها؟', options: ['أقل من ٥', '٥ – ٩', '١٠ – ١٤', 'أكثر من ١٤'], why: 'نسبة الفوز على عدد حقيقي مش تقدير.', source: 'jordan2012' },
      { id: 't_large_cycle', type: 'choice', q: 'كل مرحلة في المسار بتاخد كام يوم؟', options: ['أقل من أسبوع', '١ – ٢ أسبوع', '٢ – ٤ أسابيع', 'أكثر من شهر'], why: 'المرحلة هي اللي بتتقاس مش الدورة كلها.', source: 'jordan2012' },
      { id: 't_large_attainment', type: 'choice', q: 'كام مندوب حقق هدفه في آخر ٣ شهور؟', options: ['أقل من النص', 'حوالي النص', 'أكثر من النص', 'الكل'], why: 'تحقيق الهدف بيوزع المشكلة بين الفريق والنظام.', source: 'jordan2012' },
      { id: 't_large_ramp', type: 'choice', q: 'المندوب الجديد بياخد كام شهر لحد ما يوصل لهدفه؟', options: ['أقل من ٣', '٣ – ٦', '٦ – ٩', 'أكثر من ٩'], why: 'وقت التأهيل بيكشف ضعف التدريب الأولي.', source: 'jordan2012' },
      { id: 't_large_retention', type: 'choice', q: 'من العملاء اللي كانوا هيخلصوا، كام واحد جدد؟', options: ['أقل من النص', 'حوالي النص', 'أكثر من النص', 'الكل'], why: 'التجديد أرخص من عميل جديد.', source: 'jordan2012' }
    ]
  };

  /* ---------------- اختيار الأسئلة بالأوزان ---------------- */
  function scoreBank(transcript, library) {
    var counts = freq(tokens(transcript));
    var normKw = {};
    Object.keys(counts).forEach(function (t) { normKw[t] = counts[t]; });

    return library.map(function (item) {
      var score = 0, why = [];
      (item.kw || []).forEach(function (k) {
        var nk = norm(k);
        var hit = normKw[nk] || 0;
        // مطابقة جزئية: كلمة في النص بتبدأ بجذر الكلمة
        if (!hit) {
          Object.keys(normKw).forEach(function (t) {
            if (t.length > 3 && t.indexOf(nk) === 0) hit += normKw[t] * 0.5;
          });
        }
        if (hit) { score += hit * (item.weight || 1); why.push(k); }
      });
      return { item: item, score: score, why: why };
    });
  }

  /* ---------------- المدى الرقمي بيتظبط على نوع العميل ----------------
     المشكلة اللي اتصلحت: سؤال الإيراد كان بيوري فريلانسر مدى لحد «أكثر من ٢ مليون».
     الحل: كل سؤال رقمي ليه «مقياس» (revenue/clients/ticket/sellers/leads)، ولكل نوع عميل مداه،
     ولو اتقال رقم في الفويس نوت بنبني المدى حواليه.
     المدى ده اختيار تصميم مش من مصدر علمي، وبيتكتب جنبه كده، وبيتعدل من الإعدادات. */
  var BAND_REGISTRY = {};

  var NUM_METRIC = {
    q_money_revenue: 'revenue',
    t_owner_rev: 'revenue', t_free_income: 'revenue',
    t_owner_active: 'clients', t_owner_capacity: 'clients', t_pre_paid: 'clients',
    q_team_count: 'sellers', t_small_reps: 'sellers',
    t_small_leads: 'leads'
  };

  var TYPE_BANDS = {
    freelancer: {
      revenue: ['أقل من ١٠ آلاف جنيه', '١٠ – ٢٥ ألف', '٢٥ – ٦٠ ألف', '٦٠ – ١٢٠ ألف', 'أكثر من ١٢٠ ألف'],
      clients: ['أقل من ٣', '٣ – ٨', '٩ – ١٥', '١٦ – ٣٠', 'أكثر من ٣٠']
    },
    owner: {
      revenue: ['أقل من ١٠٠ ألف جنيه', '١٠٠ – ٣٠٠ ألف', '٣٠٠ – ٧٥٠ ألف', '٧٥٠ ألف – ٢ مليون', 'أكثر من ٢ مليون'],
      clients: ['أقل من ١٠', '١٠ – ٣٠', '٣١ – ١٠٠', 'أكثر من ١٠٠'],
      sellers: ['واحد', '٢ – ٣', '٤ – ١٠', 'أكثر من ١٠']
    },
    prelaunch: {
      revenue: ['مفيش دخل لسه', 'أقل من ١٠ آلاف جنيه', '١٠ – ٣٠ ألف', '٣٠ – ٧٠ ألف', 'أكثر من ٧٠ ألف'],
      clients: ['مفيش', '١ – ٣', '٤ – ١٠', 'أكثر من ١٠']
    },
    small: {
      revenue: ['أقل من ٥٠٠ ألف جنيه', '٥٠٠ ألف – ٢ مليون', '٢ – ٥ مليون', '٥ – ١٥ مليون', 'أكثر من ١٥ مليون'],
      sellers: ['١ – ٢', '٣ – ٥', '٦ – ١٠', 'أكثر من ١٠'],
      leads: ['أقل من ١٠', '١٠ – ٣٠', '٣١ – ١٠٠', 'أكثر من ١٠٠']
    },
    large: {
      revenue: ['أقل من ١٠ مليون جنيه', '١٠ – ٥٠ مليون', '٥٠ – ١٥٠ مليون', '١٥٠ – ٥٠٠ مليون', 'أكثر من ٥٠٠ مليون'],
      sellers: ['أقل من ١٠', '١٠ – ٣٠', '٣١ – ١٠٠', 'أكثر من ١٠٠']
    }
  };

  /* أي نوع عميل في المكتبة ممكن ياخد مدى من الجدول فوق؛ لو مفيش، بنرجع للفريلانسر */
  function typeKey(typeId) {
    if (TYPE_BANDS[typeId]) return typeId;
    if (typeId === 'owner') return 'owner';
    return 'freelancer';
  }

  var BAND_OVERRIDES = {};

  /* الإعدادات بتقدر تغيّر المدى لكل نوع عميل: { owner: { revenue: ['…','…'] } } */
  function setBandOverrides(obj) {
    BAND_OVERRIDES = {};
    if (!obj || typeof obj !== 'object') return;
    Object.keys(obj).forEach(function (t) {
      var perType = obj[t] || {};
      Object.keys(perType).forEach(function (metric) {
        var list = perType[metric];
        if (Object.prototype.toString.call(list) === '[object Array]' && list.length >= 3) {
          BAND_OVERRIDES[t] = BAND_OVERRIDES[t] || {};
          BAND_OVERRIDES[t][metric] = list.map(function (x) { return String(x).trim(); }).filter(Boolean);
        }
      });
    });
  }

  function bandsFor(metric, typeId) {
    var key = typeKey(typeId);
    if (BAND_OVERRIDES[key] && BAND_OVERRIDES[key][metric] && BAND_OVERRIDES[key][metric].length >= 3) {
      return BAND_OVERRIDES[key][metric].slice();
    }
    var t = TYPE_BANDS[key] || {};
    return (t[metric] || (TYPE_BANDS.freelancer[metric] || null));
  }

  function defaultBands(metric, typeId) {
    var t = TYPE_BANDS[typeKey(typeId)] || {};
    return (t[metric] || TYPE_BANDS.freelancer[metric] || []).slice();
  }

  function registerBands(qid, labels) { BAND_REGISTRY[qid] = (labels || []).slice(); }
  /* #١: حدود المدى مايصحّش تيجي من ذاكرة الجلسة. الترتيب: حدود الفورم اللي معاه (مخزّنة مع العميل)،
     وبعدها اختيارات السؤال نفسه في البنك، وبعدها جداول الأنواع الثابتة. كلها ثابتة، فنفس السجل = نفس الحكم. */
  function bandIndexAny(qid, label, extra) {
    var sets = [];
    if (extra && extra[qid] && extra[qid].length) sets.push(extra[qid]);
    var bank = null;
    for (var i = 0; i < BANK.length; i++) { if (BANK[i].id === qid) { bank = BANK[i]; break; } }
    if (bank && bank.options && bank.options.length) sets.push(bank.options);
    var metric = NUM_METRIC[qid];
    if (metric) {
      Object.keys(TYPE_BANDS).forEach(function (t) {
        var arr = TYPE_BANDS[t] && TYPE_BANDS[t][metric];
        if (arr && arr.length) sets.push(arr);
      });
    }
    for (var j = 0; j < sets.length; j++) {
      var k = sets[j].indexOf(label);
      if (k >= 0) return { i: k, len: sets[j].length, set: sets[j] };
    }
    return null;
  }
  /* حدود المدى المحفوظة مع سجل العميل: من سجله، أو من فورمته، أو مفيش */
  function bandsFromRecord(rec) {
    if (!rec || typeof rec !== 'object') return {};
    if (rec.bands && typeof rec.bands === 'object' && Object.keys(rec.bands).length) return rec.bands;
    if (rec.template && rec.template.bands && typeof rec.template.bands === 'object') return rec.template.bands;
    return {};
  }
  function bandLabels(qid) { return BAND_REGISTRY[qid] || []; }
  function bandIndex(qid, label) { return bandLabels(qid).indexOf(label); }

  /* رقم اتقال في الفويس نوت: عربي أو إنجليزي، بفواصل آلاف أو عشرية، وبألف/مليون بالكلام.
     #١٩: «٢٠٠،٠٠٠» كانت بتتقري ٢٠٠، و«١٫٥ مليون» كانت بتتقري ١ و٥٠٠٠٠٠، و«مليون ونص» مكانتش بتتقري خالص.
     و#٣: السنة اللي بعد «سنة/عام» مش رقم شغل، فبتتشال قبل أي حساب. */
  function spokenNumbers(text) {
    var src = String(text || '')
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/\u066B/g, '.')
      .replace(/(\d)[\u066C\u060C](\d{3})/g, '$1$2')
      .replace(/(\d),(\d{3})(?!\d)/g, '$1$2');
    var out = [];
    /* #١٩: «مليونين» و«مليون ونص» و«نص مليون» و«ألفين» مالهمش رقم قبلهم، فماكانوش بيتقروا خالص */
    var WORDS = [
      [/نص\s*مليون/, 500000], [/مليون\s*(?:و\s*)?نص(?:ف)?/, 1500000], [/مليونين/, 2000000],
      [/مليون/, 1000000], [/نص\s*الف/, 500], [/الف\s*(?:و\s*)?نص(?:ف)?/, 1500], [/ألفين|الفين/, 2000]
    ];
    var out = [];
    var spans = [];
    WORDS.forEach(function (w) {
      var re2 = new RegExp(w[0].source, 'g');
      var mm;
      while ((mm = re2.exec(src))) {
        var a = mm.index, b = mm.index + mm[0].length;
        /* الرقم اللي قبل الكلمة بيتحسب في المسار العادي، فبنتخطاه هنا */
        if (/\d\s*$/.test(src.slice(Math.max(0, a - 12), a))) continue;
        /* «مليون» جوه «مليونين» أو «مليون ونص» مش رقم تاني */
        var overlap = spans.some(function (sp) { return a < sp[1] && b > sp[0]; });
        if (overlap) continue;
        spans.push([a, b]);
        if (out.indexOf(w[1]) < 0) out.push(w[1]);
      }
    });
    var re = /(\d+(?:\.\d+)?)\s*(مليون|ألف|الف|آلاف|الاف|k|K|m|M)?(?:\s*(ونص|ونصف))?/g;
    var m;
    while ((m = re.exec(src))) {
      var n = parseFloat(m[1]);
      if (!isFinite(n)) continue;
      var unit = m[2] || '';
      var half = m[3] || '';
      if (/مليون/.test(unit) || /^[mM]$/.test(unit)) n *= 1000000;
      else if (/ألف|الف|آلاف|الاف/.test(unit) || /^[kK]$/.test(unit)) n *= 1000;
      if (half) n += (unit && /مليون/.test(unit)) ? 500000 : (/ألف|الف/.test(unit) ? 500 : 0.5);
      var before = src.slice(Math.max(0, m.index - 8), m.index);
      if (!unit && !half && n >= 1900 && n <= 2100 && /(سنة|عام|سنه)\s*$/.test(before)) continue;
      if (n > 0) out.push(Math.round(n));
    }
    return out;
  }

  function arDigits(x) {
    return String(x).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[Number(d)]; }).replace('.', '٫');
  }

  function nice(n) {
    if (n >= 1000000) {
      var m = Math.round(n / 100000) / 10;
      return arDigits(m % 1 === 0 ? String(m) : String(m).replace('.', '٫')) + ' مليون';
    }
    if (n >= 1000) {
      var k = Math.round(n / 100) / 10;
      return arDigits(k % 1 === 0 ? String(k) : String(k).replace('.', '٫')) + ' ألف';
    }
    return arDigits(Math.round(n));
  }

  /* مدى حوالين رقم اتقال: نصه، أقل منه شوية، حواليه، أكبر، وأكبر بكتير */
  /* مدى حوالين رقم اتقال. #٩: الطرفين مايطلعوش نفس الرقم (كان بيطلع «٢ ألف – ٢ ألف جنيه»)،
     والخانات مايتداخلوش، والخمس خانات كلهم بيمشوا تصاعدي. */
  function bandsAround(n, withCurrency) {
    var cur = withCurrency ? ' جنيه' : '';
    var raw = [Math.round(n * 0.5), Math.round(n * 0.85), Math.round(n * 1.2), Math.round(n * 2)];
    var steps = [1000000, 100000, 10000, 1000, 100, 10, 1];
    function round(nn) {
      for (var i = 0; i < steps.length; i++) { if (nn >= steps[i] * 2) return Math.round(nn / steps[i]) * steps[i]; }
      return Math.max(1, Math.round(nn));
    }
    var edges = [];
    raw.forEach(function (v, i) {
      var r = round(v);
      var prev = i ? edges[i - 1] : 0;
      if (r <= prev) r = prev + Math.max(1, round(Math.max(1, prev * 0.25)));
      /* الحد لازم يبان مختلف عن اللي قبله بعد التقريب للعرض، وإلا الخانة تبقى فاضية */
      var guard = 0;
      while (i && nice(r) === nice(edges[i - 1]) && guard++ < 20) {
        r = Math.round(r * 1.3) + 1;
      }
      edges.push(r);
    });
    return [
      'أقل من ' + nice(edges[0]) + cur,
      nice(edges[0]) + ' – ' + nice(edges[1]) + cur,
      nice(edges[1]) + ' – ' + nice(edges[2]) + cur,
      nice(edges[2]) + ' – ' + nice(edges[3]) + cur,
      'أكثر من ' + nice(edges[3]) + cur
    ];
  }

  /* #٣: الرقم بيتحسب للمقياس اللي هو فيه بس. «المبيعات ٢٠٠ ألف» مش عدد مندوبين،
     وسنة زي ٢٠١٩ مش إيراد. لكل مقياس مدى معقول، وخارج المدى يبقى الرقم مش بتاعه. */
  var METRIC_PLAUSIBLE = {
    revenue: { min: 1000, max: 500000000 },
    clients: { min: 1, max: 5000 },
    sellers: { min: 1, max: 200 },
    leads: { min: 1, max: 100000 }
  };
  function numberForMetric(spoken, metric) {
    var lim = METRIC_PLAUSIBLE[metric];
    if (!spoken || !spoken.length || !lim) return null;
    var ok = spoken.filter(function (n) { return n >= lim.min && n <= lim.max; });
    if (!ok.length) return null;
    return ok.sort(function (a, b) { return b - a; })[0];
  }

  /* المدى النهائي لسؤال: رقم من الفويس نوت لو الرقم ده بتاع المقياس ده، وبعده نوع العميل */
  function numericOptions(q, typeId, spoken) {
    var metric = NUM_METRIC[q.id];
    if (!metric) return null;
    var n = numberForMetric(spoken, metric);
    if (n) return bandsAround(n, metric === 'revenue');
    return bandsFor(metric, typeId);
  }

  /* قاعدة ثابتة: فورم التشخيص مابيسألش عن فلوس أبداً — لا ميزانية ولا سعر ولا «تقدر تدفع قد إيه»،
     لا مباشرة ولا بلفّة. أي سؤال بيتولد (من البنك أو من نوع العميل أو من أي مولّد جديد) بيعدي على الفلتر ده،
     ولو اتكلم عن فلوس بيتشال قبل ما يوصل للفورم. الأرقام المالية زي الإيراد مش داخلة هنا: دي قياس شغله، مش سؤاله عن فلوسه. */
  var MONEY_ASK = /(ميزاني|الميزاني|بكام|سعر التدريب|سعر الجلسة|تكلفة التدريب|تكلفة الجلسة|تقدر تدفع|تقدر تصرف|هتدفع|استثمار في التدريب|budget|how much.*(pay|invest)|price of (the )?training)/i;

  function isMoneyQuestion(q) {
    if (!q) return false;
    /* بنبص على نص السؤال اللي العميل بيقراه بس — مش على سبب السؤال الداخلي */
    var text = String(q.q || '');
    return MONEY_ASK.test(text);
  }

  /* أي مولّد أسئلة بيمر من هنا: بيرجّع الأسئلة النضيفة بس */
  function withoutMoneyQuestions(list) {
    var kept = [];
    (list || []).forEach(function (q) {
      if (isMoneyQuestion(q)) {
        try { console.warn('rakza: dropped a money question from the form: ' + q.id); } catch (e) {}
        return;
      }
      kept.push(q);
    });
    return kept;
  }

  /* سطر «إزاي تحسبها» — بيتولد من بنك الأسئلة، وبيظهر للعميل تحت سؤال النسبة بس */
  function howtoOf(q) {
    var h = q && q.help ? String(q.help) : '';
    return h.indexOf('إزاي تحسبها') === 0 ? h : null;
  }

  /* نص السؤال بالعربي من مفتاحه — عشان الواجهة ماتعرضش مفاتيح إنجليزية */
  function questionText(id) {
    var key = String(id || '');
    if (!key) return null;
    var found = null;
    function scan(list) {
      (list || []).forEach(function (q) { if (q && q.id === key && q.q) found = q.q; });
    }
    scan(CONTEXT);
    Object.keys(TYPE_QUESTIONS || {}).forEach(function (k) { scan(TYPE_QUESTIONS[k]); });
    scan(BANK);
    if (!found && window.RakzaLib && window.RakzaLib.QUESTIONS) scan(window.RakzaLib.QUESTIONS);
    return found;
  }

  /* اسم نوع العميل بالعربي من غير مكتبة: احتياطي بس.
     لو RakzaLib مش محمّلة، الفورم مايطلعش بـid لاتيني زي «owner» — الفورم ده بيتطبع وبيوصل لعميل.
     اختبار `type-labels.test.js` بيتأكد إن كل اسم هنا مطابق لاسم المكتبة، فمفيش انحراف. */
  var TYPE_LABEL_FALLBACK = { owner: 'صاحب مشروع قائم', freelance: 'فريلانسر', prelaunch: 'موظف هيبدأ مشروع', small: 'شركة صغيرة', large: 'شركة كبيرة' };
  function typeLabel(id) {
    var fromLib = window.RakzaLib && window.RakzaLib.TYPE_BY_ID && window.RakzaLib.TYPE_BY_ID[id]
      ? String(window.RakzaLib.TYPE_BY_ID[id].name || '') : '';
    if (fromLib) return fromLib;
    return TYPE_LABEL_FALLBACK[id] || '';
  }

  function designForm(transcript, opts) {
    opts = opts || {};
    var FORM_BANDS = {};
    /* حالة التعريف شرط قبل أي فورم: مفيش افتراض ومفيش قيمة افتراضية */
    if (window.RakzaDef) {
      var ds = window.RakzaDef.status(opts.definition);
      if (!ds.ok) return { refused: true, definition: ds, missing: ds.missing, reason: ds.line };
    }
    var perDim = opts.perDimension || 3;
    var library = opts.library && opts.library.length ? opts.library : BANK;
    var scored = scoreBank(transcript || '', library);
    var spoken = spokenNumbers(transcript || '');

    var sections = [];
    /* السؤال المتقاعد مابيدخلش أي فورم (التقاعد بالعدّاد في qlog.js) */
    var keepActive = function (list) {
      if (!window.RakzaQlog) return list;
      var s = { qlog: opts.qlog || {} };
      return window.RakzaQlog.filter(s, list);
    };

    // ١. بيانات العميل: الحقلين الوحيدين اللي بيتكتبوا
    sections.push({
      id: 'sec-client', title: '١. بيانات العميل', hint: 'الحقلين الوحيدين اللي بيتكتبوا في الفورم.',
      questions: [
        { id: 'client_name', type: 'text', q: 'اسم العميل', required: true, why: 'ضروري للملف.', source: null, help: 'الحقلين الوحيدين اللي بيتكتبوا.' },
        { id: 'client_phone', type: 'text', q: 'تليفون العميل', required: true, why: 'ضروري للتواصل.', source: null, help: 'بيستخدم للتواصل بعد الفورم.' }
      ]
    });

    // ٢. نوع العميل: بيحدد القياسات
    var typeId = opts.clientType || null;
    if (!typeId) {
      sections.push({
        id: 'sec-type', title: '٢. نوع العميل', hint: 'الإجابة دي بتختار القياسات اللي بعدها.',
        questions: [{
          id: 'client_type', type: 'choice', q: 'إيه أقرب وصف للعميل؟',
          options: ['صاحب مشروع قائم', 'فريلانسر', 'موظف هيبدأ مشروع', 'شركة صغيرة', 'شركة كبيرة'],
          required: true, why: 'القياسات بتختلف حسب نوع العميل.', source: 'jordan2012', help: 'القياسات اللي بعدها بتتبني على الإجابة دي.'
        }]
      });
    } else {
      sections.push({
        id: 'sec-type', title: '٢. نوع العميل',
        hint: 'محدد: ' + (typeLabel(typeId) || 'نوع محدد مسبقًا'),
        questions: [{ id: 'client_type', type: 'choice', q: 'نوع العميل', options: [typeLabel(typeId) || 'نوع محدد مسبقًا'], required: true, why: 'محدد من المصمم.', source: 'jordan2012', help: 'النوع محدد قبل ما الفورم يتبعت.' }]
      });
    }

    // ٣. السياق الثابت: وقته وموعده — في كل فورم، أي كان النوع
    sections.push({
      id: 'sec-context', title: '٣. وقته وموعده', hint: 'الكتلة دي ثابتة في كل فورم، وإجاباته هنا هي اللي بتتحسب عليها الخطة.',
      questions: keepActive(withoutMoneyQuestions(CONTEXT)).map(function (q) {
        return { id: q.id, type: q.type, q: q.q, options: q.options, required: true, why: q.why, source: q.source, help: q.why };
      })
    });

    // ٤. القياسات الأساسية لنوع العميل
    if (typeId && TYPE_QUESTIONS[typeId]) {
      sections.push({
        id: 'sec-measures', title: '٤. القياسات الأساسية',
        hint: 'القياسات اللي بتتقاس عند كل ' + (typeLabel(typeId) || 'عميل') + '.',
        questions: withoutMoneyQuestions(TYPE_QUESTIONS[typeId]).map(function (q) {
          var opts = numericOptions(q, typeId, spoken) || q.options || [];
          registerBands(q.id, opts);
          FORM_BANDS[q.id] = (opts || []).slice();
          return { id: q.id, type: q.type, q: q.q, options: opts, low: q.low, high: q.high, required: true, why: q.why, source: q.source, help: q.why, howto: howtoOf(q), bandsBasis: NUM_METRIC[q.id] ? 'design' : null };
        })
      });
    }

    // ٤. أبعاد الشغل: الأوزان على كلامه
    var byDim = {};
    DIMENSIONS.forEach(function (d) { byDim[d.id] = []; });
    scored.forEach(function (s) { if (byDim[s.item.dim]) byDim[s.item.dim].push(s); });
    DIMENSIONS.forEach(function (d) { byDim[d.id].sort(function (a, b) { return b.score - a.score; }); });

    var dimTotals = {};
    DIMENSIONS.forEach(function (d) {
      dimTotals[d.id] = byDim[d.id].reduce(function (s, x) { return s + x.score; }, 0);
    });
    var dimOrder = DIMENSIONS.slice().sort(function (a, b) { return dimTotals[b.id] - dimTotals[a.id]; });

    /* كل سؤال لازم يشاور على الكلمات اللي جابته. سؤال مالوش كلمة = مايدخلش الفورم. */
    /* التغطية بتحصل بعد ما نتأكد إن كلامه اختار سؤال واحد على الأقل:
       فورم من كلام مالوش ولا كلمة من المكتبة بيتفضل مرفوض زي ما هو. */
    var realPicks = dimOrder.map(function (d) {
      return byDim[d.id].filter(function (x) { return x.score > 0 && (x.why || []).length; }).slice(0, perDim);
    });
    var realTotal = realPicks.reduce(function (a, p) { return a + p.length; }, 0);
    if (!realTotal) {
      return {
        refused: true,
        reason: 'كلام العميل مافيهوش كلمة واحدة تختار سؤال من المكتبة. مفيش فورم هيتعمل من غير دليل من كلامه — ارجع للتسجيل وزوّد الكلام.',
        signals: { dimensions: dimTotals, keywords: topKeywords(transcript || '', 12), words: tokens(transcript || '').length, questions: 0 }
      };
    }

    var pickedTotal = 0;
    var coverageDims = [];
    dimOrder.forEach(function (d, idx) {
      /* أسئلة القواعد للمحور ده: سؤال مالوش قاعدة في المحور بيتسأل ويفضل «مش مقاس» */
      var ruleQs = {};
      var RR = window.RakzaRules && window.RakzaRules.RULES;
      if (RR) RR.forEach(function (r) {
        if (r.dim !== d.id) return;
        (r.when || []).forEach(function (c) { if (c && c.q) ruleQs[c.q] = true; });
      });
      var scoredDim = byDim[d.id].filter(function (x) { return x.score > 0 && (x.why || []).length; })
        .sort(function (a, b) {
          var ra = ruleQs[a.item.id] ? 1 : 0, rb = ruleQs[b.item.id] ? 1 : 0;
          if (ra !== rb) return rb - ra;
          return b.score - a.score;
        });
      var picks = scoredDim.slice(0, perDim);
      var coverageIds = {};
      var coverage = false;
      if (!picks.length) {
        /* محور مالوش كلمة في كلامه: أقل حاجة عشان يتقاس، وبتتعلّم عليه صريح */
        var pool = byDim[d.id].slice().sort(function (a, b) {
          var ra = ruleQs[a.item.id] ? 1 : 0, rb = ruleQs[b.item.id] ? 1 : 0;
          if (ra !== rb) return rb - ra;
          return (b.item.weight || 1) - (a.item.weight || 1);
        });
        picks = pool.slice(0, Math.min(2, perDim));
        picks.forEach(function (p) { coverageIds[p.item.id] = true; });
        coverage = picks.length > 0;
      } else if (!picks.some(function (p) { return ruleQs[p.item.id]; })) {
        /* المحور اتسأل، بس ولا سؤال من أسئلته بيشغّل قاعدة: بنزوّد سؤال قاعدة واحد
           وبيتعلّم عليه إنه تغطية، عشان المحور مايفضلش «مش مقاس» وهو متسأل */
        var extra = byDim[d.id].filter(function (x) { return ruleQs[x.item.id]; })
          .sort(function (a, b) { return (b.item.weight || 1) - (a.item.weight || 1); })[0];
        if (extra) { picks = picks.concat([extra]); coverageIds[extra.item.id] = true; coverage = true; }
      }
      /* ضمان القياس: لازم في الفورم سؤال (أو أسئلة) تكفي لتشغيل قاعدة واحدة على الأقل
         للمحور ده — وإلا المحور بيتسأل ويفضل «مش مقاس» مهما جاوب. */
      if (RR) {
        var bankById = {};
        BANK.forEach(function (b) { bankById[b.id] = b; });
        var have = {};
        picks.forEach(function (p) { have[p.item.id] = true; });
        var rulesOfDim = RR.filter(function (r) { return r.dim === d.id; });
        function ruleMissing(r) {
          var miss = [];
          (r.when || []).forEach(function (c) {
            if (!c || !c.q || have[c.q]) return;
            if (!bankById[c.q]) { miss.push(null); return; }   /* سؤال مش في البنك: القاعدة دي مش قابلة */
            miss.push(c.q);
          });
          return miss;
        }
        var okRule = rulesOfDim.some(function (r) { var m = ruleMissing(r); return m.length === 0; });
        if (!okRule && rulesOfDim.length) {
          var best = null;
          rulesOfDim.forEach(function (r) {
            var m = ruleMissing(r);
            if (m.indexOf(null) >= 0 || !m.length) return;
            if (!best || m.length < best.miss.length) best = { rule: r, miss: m };
          });
          if (best) {
            best.miss.forEach(function (qid) {
              var it = bankById[qid];
              if (!it) return;
              picks = picks.concat([{ item: it, score: 0, why: [] }]);
              coverageIds[qid] = true;
            });
            coverage = true;
          }
        }
      }

      if (!picks.length) return;
      if (coverage) coverageDims.push(d.name);
      pickedTotal += picks.length;
      sections.push({
        id: 'sec-' + d.id,
        title: (5 + idx) + '. ' + d.name,
        hint: coverage
          ? 'المحور ده ناقص في كلامه — فيه سؤال تغطية عشان المحور يتقاس بدل ما يفضل «مش مقاس»'
          : ('أوزان البعد ده في كلامه: ' + dimTotals[d.id]),
        questions: withoutMoneyQuestions(picks.map(function (p) {
          var it = p.item;
          var isCov = !!coverageIds[it.id];
          var opts2 = numericOptions(it, typeId, spoken) || it.options || [];
          registerBands(it.id, opts2);
          FORM_BANDS[it.id] = (opts2 || []).slice();
          return {
            id: it.id, type: it.type, q: it.q, options: opts2, low: it.low, high: it.high,
            required: true, why: it.why, source: it.source,
            /* الرابط المنظم: الكلمات من كلام العميل اللي اختارت السؤال، ووزنه.
               سؤال التغطية مالوش كلمة، وبيتعلّم عليه بدل ما يزعم رابط مش موجود. */
            pickedBy: isCov ? [] : p.why.slice(), pickedScore: isCov ? 0 : p.score,
            coverage: isCov || null,
            coverageWhy: isCov ? 'سؤال تغطية: المحور مالوش كلمة في كلامه، والسؤال ده اللي بيشغّل قاعدته' : null,
            help: isCov
              ? (it.why + ' (سؤال تغطية: مش جاي من كلمة في كلامه، والسؤال ده اللي بيشغّل قاعدة المحور)')
              : (it.why + ' (ظهر في كلامه: ' + p.why.join('، ') + ')'),
            howto: howtoOf(it)
          };
        }))
      });
    });

    // ٥. تشخيص المتدرب
    if (opts.learner !== false && window.RakzaLib) {
      var lq = withoutMoneyQuestions(RakzaLib.learnerQuestions());
      var seen = {};
      lq.forEach(function (item) {
        if (seen[item.measure]) return;   // سؤال واحد لكل قياس عشان الفورم يقصر
        seen[item.measure] = true;
        sections.push({
          id: 'sec-learn-' + item.measure,
          title: 'المتدرب: ' + item.name,
          hint: item.why,
          questions: [{
            id: 'learn_' + item.measure,
            type: item.type, q: item.q, options: item.options || [], low: item.low, high: item.high,
            required: false, why: item.why, source: item.source, help: item.why
          }]
        });
      });
    }

    /* سجل الغرض: أي سؤال مالوش غرض مسجل بيتشال من الفورم، والسبب بيتسجل ويتعرض */
    var dropped = [];
    if (window.RakzaPurpose) {
      sections.forEach(function (s) {
        var g = window.RakzaPurpose.guard(s.questions);
        s.questions = g.kept;
        g.dropped.forEach(function (d) { dropped.push({ section: s.id, text: d.text, why: d.why }); });
      });
      sections = sections.filter(function (s) { return s.questions.length > 0; });
    }

    /* #١٧: التقاعد بالعدّاد بيتطبق على كل أسئلة الفورم — قبل كده كان على السياق الثابت بس،
       فالسؤال اللي بيفشل ٣ مرات من ٥ كان بيفضل جاي من البنك ومن القياسات زي ما هو */
    if (window.RakzaQlog) {
      sections.forEach(function (sec) { sec.questions = keepActive(sec.questions || []); });
      sections = sections.filter(function (sec) { return (sec.questions || []).length > 0; });
    }

    /* سؤال الترتيب: ثابت في كل فورم. لو اختير كمان بالكلمات، بنشيل النسخة التانية عشان ما يتسألش مرتين */
    sections.forEach(function (sec) {
      sec.questions = (sec.questions || []).filter(function (q) { return q.id !== 'rank_ten'; });
    });
    sections = sections.filter(function (sec) { return (sec.questions || []).length > 0; });

    /* سؤال الترتيب: ثابت في كل فورم، مش في القسم اللي بيتفتح ويقفل — وبيتقاعد برضه لو اتقاعد (#١٧) */
    if (!window.RakzaQlog || window.RakzaQlog.isActive({ qlog: opts.qlog || {} }, 'rank_ten')) sections.unshift({
      id: 'sec-rank',
      title: 'مكانه بين اللي بيشتغلوا نفس الشغل',
      hint: 'مقارنة مش رقم مطلق: الترتيب بين أهل الشغل بيقول فين المشكلة.',
      questions: [{
        id: 'rank_ten', type: 'choice', required: true,
        q: 'تخيّل عشر أشخاص بيشتغلوا نفس شغلك. انت رقم كام فيهم؟',
        options: ['١ — الأقل فيهم', '٢ – ٣', '٤ – ٦', '٧ – ٩', '١٠ — الأعلى فيهم', 'مش عارف أقيّم'],
        why: 'الترتيب بين شغلانة زي شغلك بيقول فين المشكلة، والتقييم المجرد بيقول إحساس.',
        source: 'voice2026'
      }]
    });

    /* قاعدة الكلام العادي على كل سؤال في الفورم (بيتولد أو من البنك) */
    var speech = { scanned: 0, flagged: 0, rephrased: 0, rejected: 0, log: [] };
    if (window.RakzaLib && window.RakzaLib.speakPass) {
      sections.forEach(function (s) {
        var r = window.RakzaLib.speakPass(s.questions);
        s.questions = r.list;
        speech.scanned += r.scanned; speech.flagged += r.flagged;
        speech.rephrased += r.rephrased; speech.rejected += r.rejected;
        r.log.forEach(function (l) { speech.log.push({ section: s.id, from: l.from, to: l.to, action: l.action }); });
      });
      sections = sections.filter(function (s) { return s.questions.length > 0; });
    }

    var qcount = 0;
    sections.forEach(function (s) { qcount += s.questions.length; });

    /* مفيش ولا كلمة من كلام العميل اختارت سؤال → مفيش فورم. مفيش اختيار افتراضي من البنك. */
    if (!pickedTotal) {
      return {
        refused: true,
        reason: 'كلام العميل مافيهوش كلمة واحدة تختار سؤال من المكتبة. مفيش فورم هيتعمل من غير دليل من كلامه — ارجع للتسجيل وزوّد الكلام.',
        signals: { dimensions: dimTotals, keywords: topKeywords(transcript || '', 12), words: tokens(transcript || '').length, questions: 0 }
      };
    }

    return {
      template: { version: 2, title: 'فورم تشخيص — متولّد من الفويس نوت', sections: sections, bands: FORM_BANDS },
      signals: {
        dimensions: dimTotals,
        keywords: topKeywords(transcript || '', 12),
        words: tokens(transcript || '').length,
        questions: qcount,
        droppedNoPurpose: dropped,
        coverageDims: coverageDims,
        speech: speech,
        speechLine: 'قاعدة «كلام عادي مش استمارة»: اتفحص ' + speech.scanned + ' سؤال — وقع ' + speech.flagged + ' — اتعادت صياغته ' + speech.rephrased + ' — اترفض ' + speech.rejected
      }
    };
  }

  /* ---------------- تحليل ---------------- */
  function isEmpty(v) { return v === undefined || v === null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length); }

  /* ---------------- مادة مرصد في التحليل ----------------
     كل جملة التحليل بتاخد مصادرها من مرصد لو فيه بند بيقولها، والمصدر بيتطبع زي ما هو:
     رابط + دقيقة (فيديو) أو صفحة (كتاب). اللي مالوش مصدر بيفضل من غير مصدر — مفيش اختراع مرجع. */
  function attachMarsad(analysis, entries) {
    if (!analysis || !entries || !entries.length) return analysis;
    var evTokens = entries.map(function (e) {
      var set = {};
      tokens(e.text || '').forEach(function (t) { set[t] = 1; });
      return { entry: e, set: set };
    });
    var used = {};
    (analysis.flags || []).forEach(function (f) {
      var mine = Array.from(new Set(tokens((f.text || '') + ' ' + ((f.from && f.from.value) || ''))));
      var hits = [];
      if (mine.length) {
        evTokens.forEach(function (x) {
          var shared = 0;
          mine.forEach(function (t) { if (x.set[t]) shared++; });
          var score = shared / Math.min(mine.length, Object.keys(x.set).length || 1);
          if (shared >= 2 && score >= 0.3) hits.push({ score: score, shared: shared, entry: x.entry });
        });
      }
      hits.sort(function (a, b) { return b.score - a.score; });
      f.sources = hits.slice(0, 3).map(function (h) {
        return { id: h.entry.id, score: Math.round(h.score * 100) / 100, ref: h.entry.ref || '', source: h.entry.source || null, text: h.entry.text || '' };
      });
      f.fromMarsad = f.sources.length > 0;
      f.sources.forEach(function (s) { used[s.id] = 1; });
    });
    analysis.marsad = {
      available: entries.length,
      used: Object.keys(used).length,
      statements: (analysis.flags || []).filter(function (f) { return f.fromMarsad; }).length,
      unsourced: (analysis.flags || []).filter(function (f) { return !f.fromMarsad; }).map(function (f) { return f.code; })
    };
    return analysis;
  }

  function analyzeClient(rec, template, marsadEvidence) {
    var answers = rec.answers || {};
    var flags = [];
    var req = 0, done = 0, empty = [];

    (template.sections || []).forEach(function (s) {
      (s.questions || []).forEach(function (q) {
        var v = answers[q.id];
        if (q.required) { req++; if (!isEmpty(v)) done++; }
        if (isEmpty(v) && q.id !== 'client_name' && q.id !== 'client_phone') empty.push(q.q);
      });
    });

    function a(id) { var v = answers[id]; return Array.isArray(v) ? v.join(' ') : String(v === undefined || v === null ? '' : v); }

    /* كل إشارة لازم تكون معاها الإجابة اللي طلّعتها: من غير إجابة، مفيش إشارة */
    function fire(code, sev, text, triggers) {
      for (var i = 0; i < triggers.length; i++) {
        var q = triggers[i][0], want = triggers[i][1];
        if (a(q) === want) { flags.push({ code: code, sev: sev, text: text, from: { q: q, value: want } }); return true; }
      }
      return false;
    }

    /* السعر الغالي والخصم حالتين مختلفين: كل واحدة إشارة لوحدها، وكل واحدة سؤالها مختلف */
    fire('price_higher', 3, 'سعرك أغلى من المنافس. التدريب لازم يبني القيمة قبل ما السعر يتكلم.',
      [['q_offer_price_vs', 'أغلى']]);
    fire('discounting', 3, 'الرد على الاعتراض خصم. كل خصم بيدفع العميل يطلب تاني.',
      [['q_offer_objection', 'بقلل السعر']]);
    fire('no_followup', 3, 'مفيش متابعة بعد عرض السعر. ده أرخص تغيير في المسار كله.',
      [['q_proc_followup_when', 'مفيش متابعة'], ['q_proc_followup_who', 'مفيش حد']]);
    fire('low_win', 3, 'نسبة الفوز ١٠–٢٠٪. المشكلة في التأهيل أو في العرض مش في عدد العملاء.', [['q_proc_win', '١ – ٢']]);
    fire('turnover', 2, 'دوران عالي في الفريق. أي تدريب محتاج يتوثق قبل ما الناس تمشي.',
      [['q_team_turnover', '٣ – ٥'], ['q_team_turnover', 'أكثر من ٥'], ['t_small_turnover', '٣ – ٥'], ['t_small_turnover', 'أكثر من ٥']]);
    fire('no_training', 1, 'مفيش تدريب قبل كده. الأساسيات هتفرق بسرعة.', [['q_team_training', 'لا']]);

    fire('owner_sells', 2, 'صاحب الشغل هو اللي بيبيع لوحده. التدريب لازم يبني مندوب مش يعلّم المالك بس.', [['q_team_who', 'أنا لوحدي']]);
    fire('concentration', 3, 'دخل مركّز في عميل واحد. ده خطر وجودي مش مشكلة بيع.',
      [['q_buyer_concentration', 'أكثر من ٥٠٪'], ['q_buyer_concentration', 'عندي عميل واحد بس'], ['t_free_concentration', '٥٠ – ٧٥٪'], ['t_free_concentration', 'أكثر من ٧٥٪']]);
    fire('no_target', 2, 'مفيش هدف رقمي. مفيش طريقة نقيس بيها نجاح التدريب.', [['q_money_target', 'مش محدد']]);
    fire('no_system', 2, 'مفيش نظام بيع. التدريب لوحده مش هيحل ده، محتاج إجراءات مكتوبة.', [['q_prob_shape', 'مفيش نظام خالص']]);
    fire('external_motivation', 2, 'التدريب جاي من فوق. دافع المتدرب نفسه لازم يتظبط قبل المحتوى.',
      [['learn_motivation_source', 'مديري'], ['learn_motivation_source', 'صاحب الشغل']]);
    fire('no_time', 2, 'الوقت هو العائق الأول. الجلسات لازم تبقى قصيرة ومتقطعة.',
      [['learn_obstacles', 'مفيش وقت'], ['learn_obstacles', 'ضغط الشغل اليومي']]);

    var dims = {};
    DIMENSIONS.forEach(function (d) {
      var total = 0, answered = 0;
      (template.sections || []).forEach(function (s) {
        (s.questions || []).forEach(function (q) {
          if (q.dim === d.id || (q.id && q.id.indexOf(DIM_PREFIX[d.id] || ('q_' + d.id)) === 0)) {
            total++; if (!isEmpty(answers[q.id])) answered++;
          }
        });
      });
      dims[d.id] = { name: d.name, total: total, answered: answered, score: total ? Math.round(answered / total * 100) : null };
    });

    var out = {
      completion: req ? Math.round(done / req * 100) : 0,
      requiredDone: done, requiredTotal: req,
      flags: flags, dimensions: dims, emptyQuestions: empty
    };
    /* مادة مرصد بتتعلق بالجمل اللي بتقولها. من غيرها التحليل شغال زي الأول — الربط مش شرط للتحليل. */
    if (marsadEvidence && marsadEvidence.length) attachMarsad(out, marsadEvidence);
    return out;
  }

  function analyzeAll(clients, template) {
    var per = clients.map(function (c) { return { client: c, analysis: analyzeClient(c, template) }; });
    var flagCount = {};
    per.forEach(function (p) { p.analysis.flags.forEach(function (f) { flagCount[f.code] = (flagCount[f.code] || 0) + 1; }); });
    var emptyCount = {};
    per.forEach(function (p) { p.analysis.emptyQuestions.forEach(function (q) { emptyCount[q] = (emptyCount[q] || 0) + 1; }); });
    return {
      count: clients.length,
      averageCompletion: per.length ? Math.round(per.reduce(function (s, p) { return s + p.analysis.completion; }, 0) / per.length) : 0,
      per: per,
      flags: Object.keys(flagCount).map(function (k) { return { code: k, count: flagCount[k] }; }).sort(function (a, b) { return b.count - a.count; }),
      weakestQuestions: Object.keys(emptyCount).map(function (k) { return { label: k, count: emptyCount[k] }; }).sort(function (a, b) { return b.count - a.count; }).slice(0, 5)
    };
  }

  /* ---------------- أسئلة المرحلة التانية: فويس نوت طويل ----------------
     كل سؤال هنا مابيتنشرش غير لو فيه كلام من العميل نفسه يختاره:
     - إما إشارة (flag) طلعت من إجابة محددة، والسؤال بياخد الإجابة دي كاقتباس
     - أو إجابة واحدة على الأقل من أسئلته (from) متسجلة، والسؤال بيقتبسها
     مفيش كلام = مفيش سؤال. والسؤال بيتبني حوالين كلامه هو، مش حوالين قالب جاهز. */
  var STAGE2 = [
    { dim: 'process', flag: 'no_followup', from: ['q_proc_followup_when', 'q_proc_followup_who'],
      asks: 'امشي معايا في آخر ٣ صفقات اتأخرت: العميل كان واقف في أنهي خطوة، ومين كان المفروض يتحرك، وإيه اللي حصل فعلاً؟' },
    { dim: 'offer', flag: 'price_higher', from: ['q_offer_price_vs'],
      asks: 'احكيلي آخر مرة العميل قال «غالي»: إيه اللي قلته بالحرف، وإيه اللي رد عليه؟' },
    { dim: 'offer', flag: 'discounting', from: ['q_offer_objection'],
      asks: 'آخر مرة نزّلت السعر: إيه اللي كان في العرض قبل الخصم، وإيه اللي العميل قاله بعد ما نزّلت؟' },
    { dim: 'team', flag: 'owner_sells', from: ['q_team_who'],
      asks: 'لما بتسيب الصفقة لمندوب لوحده، إيه أول حاجة بتختلف عن طريقة شغلك إنت؟' },
    { dim: 'team', flag: 'turnover', from: ['q_team_turnover', 't_small_turnover'],
      asks: 'احكيلي عن آخر مندوب مشي: كان شغال إزاي، وإيه اللي اتغير بعد ما مشي؟' },
    { dim: 'problem', flag: 'no_target', from: ['q_money_target'],
      asks: 'لو حطينا رقم لنجاح التدريب، إيه الرقم اللي إنت نفسك تشوفه بعد ٣ شهور؟' },
    { dim: 'buyer', flag: 'concentration', from: ['q_buyer_concentration', 't_free_concentration'],
      asks: 'أكبر عميل عندك: إزاي بدأ، وإيه اللي ممكن يحصل لو مشي؟' },
    { dim: 'learner', flag: 'external_motivation', from: ['learn_motivation_source'],
      asks: 'مين طلب التدريب، وإنت شخصياً عايز تطلع منه بإيه؟' },
    { dim: 'learner', flag: 'no_time', from: ['learn_obstacles'],
      asks: 'إزاي أسبوعك بيمشي فعلاً؟ إمتى بتبقى فاضي وقادر تركز؟' }
  ];

  function designStage2(rec, template) {
    var analysis = analyzeClient(rec, template);
    var byCode = {};
    analysis.flags.forEach(function (f) { if (f.from) byCode[f.code] = f; });
    var answers = (rec && rec.answers) || {};
    function val(id) {
      var v = answers[id];
      if (v === undefined || v === null) return '';
      if (Array.isArray(v)) return v.filter(function (x) { return String(x).trim(); }).join('، ');
      return String(v).trim();
    }

    var picked = [];
    STAGE2.forEach(function (s) {
      /* الشرط: إشارة طلعت من إجابة محددة. مفيش إشارة = مفيش سؤال، حتى لو فيه إجابات */
      var f = byCode[s.flag];
      if (!f) return;
      var src = (f.from && val(f.from.q)) ? { q: f.from.q, value: val(f.from.q) } : null;
      if (!src) {
        for (var i = 0; i < (s.from || []).length; i++) {
          if (val(s.from[i])) { src = { q: s.from[i], value: val(s.from[i]) }; break; }
        }
      }
      if (!src) return;                     /* إشارة من غير كلام محفوظ = مفيش سؤال */
      picked.push({ item: s, from: src, score: 3 });
    });

    if (!picked.length) {
      var none = [];
      none.reason = 'مفيش ولا إجابة من كلامه تختار سؤال مرحلة تانية. املا الإجابات الأول.';
      none.droppedNoPurpose = [];
      return none;
    }
    picked.sort(function (a, b) { return b.score - a.score; });

    var out = picked.slice(0, 8).map(function (s, i) {
      return {
        n: i + 1,
        asks: s.item.asks,
        question: 'إنت قلت «' + s.from.value + '» — ' + s.item.asks,
        why: 'من إجابتك: «' + s.from.value + '»',
        pickedBy: [s.from.value],
        from: s.from,
        flag: s.item.flag || null
      };
    });
    /* نفس قاعدة الفورم: بند من غير غرض مسجل مايدخلش الاختبار النصفي */
    var dropped = [];
    if (window.RakzaPurpose) {
      out = out.filter(function (x) {
        var r = window.RakzaPurpose.check(x.asks || x.question);
        if (r.ok) { x.purpose = r.purpose; return true; }
        dropped.push({ text: x.question, why: r.why });
        return false;
      });
      out.droppedNoPurpose = dropped;
    }
    return out;
  }

  return {
    DIMENSIONS: DIMENSIONS,
    /* خريطة السؤال → المقياس: القواعد بتعرف بيها إن السؤال مدى رقمي (بيتولّد من كلام العميل) */
    NUM_METRIC: NUM_METRIC,
    BANK: BANK,
    TYPE_QUESTIONS: TYPE_QUESTIONS,
    CONTEXT: CONTEXT,
    questionText: questionText,
    designForm: designForm,
    bandsFor: bandsFor,
    defaultBands: defaultBands,
    setBandOverrides: setBandOverrides,
    TYPE_BANDS: TYPE_BANDS,
    bandLabels: bandLabels,
    bandIndexAny: bandIndexAny,
    bandsFromRecord: bandsFromRecord,
    bandIndex: bandIndex,
    registerBands: registerBands,
    spokenNumbers: spokenNumbers,
    numericOptions: numericOptions,
    isMoneyQuestion: isMoneyQuestion,
    withoutMoneyQuestions: withoutMoneyQuestions,
    analyzeClient: analyzeClient,
    analyzeAll: analyzeAll,
    attachMarsad: attachMarsad,
    designStage2: designStage2,
    topKeywords: topKeywords,
    tokens: tokens,
    scoreBank: scoreBank
  };
})();
