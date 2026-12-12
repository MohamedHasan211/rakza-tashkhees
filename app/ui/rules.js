/* راكزا — طبقة القواعد: كل حكم طالع من قاعدة مكتوبة، ومصدرها، والإجابة اللي شغلتها.
   الملف ده بيانات أولاً (RULES / PAIRS) عشان يتحوّل بعدين لملف مكتبة موقّع.
   مفيش أي ذكاء اصطناعي هنا: مطابقة شروط على إجابات اختيارات ومقاييس. */
window.RakzaRules = (function () {
  'use strict';

  var VERSION = '1.1.0';
  var PACK_DATE = '2026-12-09';

  var DIMS = [
    { id: 'offer', name: 'المنتج والسعر' },
    { id: 'team', name: 'الفريق' },
    { id: 'process', name: 'طريقة البيع' },
    { id: 'problem', name: 'المشكلة' },
    { id: 'money', name: 'الأرقام' },
    { id: 'buyer', name: 'العميل وقراره' }
  ];

  /* كل قاعدة: شرط (أو شروط AND)، إشارة، سبب، خطورة ١–٣، مصدر */
  var RULES = [
    /* ---------- المنتج والسعر ---------- */
    { id: 'سعر ١', dim: 'offer', sev: 3, signal: 'بيبيع بالسعر',
      why: 'لو الفرق الوحيد هو السعر، أول واحد ينزل سعر أكتر بياخد العميل، وساعتها الخصم يبقى الحل الوحيد الفاضل.',
      when: [{ q: 'q_offer_price_vs', in: ['أرخص'] }], source: 'rackham1988', method: 'SPIN' },
    { id: 'سعر ٢', dim: 'offer', sev: 3, signal: 'أغلى بدون فرق واضح',
      why: 'السعر الأعلى محتاج فرق واضح ومقنع. من غير الفرق ده كل صفقة بتتحول لتفاوض على السعر.',
      when: [{ q: 'q_offer_price_vs', in: ['أغلى'] }, { q: 'q_offer_diff', scaleLow: true }], source: 'rackham1988', method: 'SPIN' },
    { id: 'سعر ٣', dim: 'offer', sev: 3, signal: 'أول رد على «غالي» خصم',
      why: 'اللي بيرد بخصم بيعلم العميل إن السعر مش ثابت، والخصم بيوكل من الربح في كل صفقة جاية.',
      when: [{ q: 'q_offer_objection', in: ['بقلل السعر'] }], source: 'dixon2011', method: 'Challenger' },
    { id: 'سعر ٤', dim: 'offer', sev: 2, signal: 'القيمة مش في جملة',
      why: 'لو صاحب الشغل نفسه مش قادر يقول قيمته في جملة، المندوب مش هينقلها والعميل مش هيفتكرها.',
      when: [{ q: 'q_offer_sentence', in: ['بصعوبة', 'مش بعرف'] }], source: 'rackham1988', method: 'SPIN' },
    { id: 'سعر ٥', dim: 'offer', sev: 2, signal: 'المنافس اللي بياخد منه أرخص',
      why: 'نوع المنافس بيقول التدريب يكون على فين: على شرح القيمة مش على مهارات الإغلاق.',
      when: [{ q: 'q_offer_competitors', in: ['منافس أرخص'] }], source: 'rackham1988', method: 'SPIN' },
    { id: 'سعر ٦', dim: 'offer', sev: 1, signal: 'عرض غير ملموس بدون فرق',
      why: 'الخدمات بتتشابه في الوصف، فالمقارنة بتنتهي بالسعر. ده استنتاج من شكل العرض، مش من مصدر.',
      when: [{ q: 'q_offer_what', in: ['خدمة', 'تدريب واستشارة'] }, { q: 'q_offer_diff', scaleLow: true }], source: null, method: 'غير محددة' },

    /* ---------- الفريق ---------- */
    { id: 'فريق ١', dim: 'team', sev: 2, signal: 'البيع كله عليه',
      why: 'مفيش حد تاني بيتعلم من اللي بيحصل، وأي تدريب بيبقى عليه لوحده.',
      when: [{ q: 'q_team_who', in: ['أنا لوحدي'] }], source: 'rackham1988', method: 'SPIN' },
    { id: 'فريق ٢', dim: 'team', sev: 2, signal: 'فريق مبتدئ',
      why: 'نفس المحتوى اللي بيفيد المبتدئ بيضر المحترف، فالمستوى بيحدد المحتوى.',
      when: [{ q: 'q_team_level', in: ['مبتدئين'] }], source: 'kalyuga2003', method: 'تعلّم الخبرة' },
    /* #١٢: إشارة إيجابية — مش مشكلة، فمابتطلعش عنوان حكم */
    { id: 'فريق ٣', dim: 'team', sev: 1, signal: 'فريق محترف', positive: true,
      why: 'المحترف مش محتاج أساسيات، ومحتاج حالات صعبة. وزن الأساسيات بيقل في الخطة.',
      when: [{ q: 'q_team_level', in: ['محترفين'] }], source: 'kalyuga2003', method: 'تعلّم الخبرة' },
    { id: 'فريق ٤', dim: 'team', sev: 2, signal: 'تدريب قبل كده بدون قياس',
      why: 'التدريب اللي مش بيتقاس أثره بيضيع بعد ما يخلص، والمرة الجديدة بتبقى نفس الحكاية.',
      when: [{ q: 'q_team_training', in: ['مرة', 'أكثر من مرة'] }, { q: 'q_team_measure', scaleLow: true }], source: 'baldwin1988', method: 'نقل التدريب' },
    { id: 'فريق ٥', dim: 'team', sev: 3, signal: 'الفريق بيسيح',
      why: 'التدريب بيروح مع اللي بيمشي، فالتكلفة بتتكرر كل مرة من الأول.',
      when: [{ q: 'q_team_turnover', in: ['٣ – ٥', 'أكثر من ٥'] }], source: 'jordan2012', method: 'إدارة المبيعات' },
    { id: 'فريق ٦', dim: 'team', sev: 2, signal: 'مفيش قياس لكل مندوب',
      why: 'اللي مش بيتقاس مش بيتحسن، ومش هتعرف التدريب نفع ولا لأ.',
      when: [{ q: 'q_team_measure', scaleLow: true }], source: 'jordan2012', method: 'إدارة المبيعات' },

    /* ---------- طريقة البيع ---------- */
    { id: 'بيع ١', dim: 'process', sev: 3, signal: 'المتابعة مستنية العميل',
      why: 'أكتر مكان بتضيع فيه الصفقات هو بعد ما السعر يتقال، واللي بيستنى العميل بيفقد أغلبهم.',
      when: [{ q: 'q_proc_followup_when', in: ['لما العميل يرد', 'مفيش متابعة'] }], source: 'rackham1988', method: 'SPIN' },
    { id: 'بيع ٢', dim: 'process', sev: 3, signal: 'محدش مسؤول عن المتابعة',
      why: 'شغل من غير مسؤول بيقع بين الناس، وكل واحد بيفتكر التاني عمله.',
      when: [{ q: 'q_proc_followup_who', in: ['مفيش حد'] }], source: 'rackham1988', method: 'SPIN' },
    { id: 'بيع ٣', dim: 'process', sev: 3, signal: 'نسبة فوز ضعيفة',
      why: 'نسبة الفوز هي الرقم الأساسي في أي تشخيص بيع: بتحول الشغل لمشكلة في العرض ولا في الإغلاق.',
      when: [{ q: 'q_proc_win', in: ['١ – ٢'] }], source: 'jordan2012', method: 'إدارة المبيعات' },
    { id: 'بيع ٤', dim: 'process', sev: 2, signal: 'الانسحاب بعد السعر',
      why: 'مكان الانسحاب هو مكان التدريب. مش محتاج تدريب على أول تواصل لو الكل بيسيب بعد السعر.',
      when: [{ q: 'q_proc_drop', in: ['بعد عرض السعر'] }], source: 'rackham1988', method: 'SPIN' },
    { id: 'بيع ٥', dim: 'process', sev: 2, signal: 'مفيش ملف لكل عميل',
      why: 'من غير ملف مكتوب مفيش متابعة منظمة، والشغل بيمشي بالذاكرة والذاكرة بتخون.',
      when: [{ q: 'q_proc_file', in: ['لأ، كله في دماغي', 'على موبايلات المندوبين'] }], source: 'jordan2012', method: 'إدارة المبيعات' },
    { id: 'بيع ٦', dim: 'process', sev: 2, signal: 'قناة واحدة بس',
      why: 'قناة واحدة معناها مفيش بديل لو وقفت، وكل الخطة معلقة على حاجة واحدة.',
      when: [{ q: 'q_proc_channels', multiMax: 1 }], source: 'jordan2012', method: 'إدارة المبيعات' },
    { id: 'بيع ٧', dim: 'process', sev: 2, signal: 'دورة بيع طويلة',
      why: 'طول الدورة بيحدد كام فرصة محتاج في الشهر عشان توصل لهدفك.',
      when: [{ q: 'q_proc_cycle', in: ['أكثر من ٣ شهور'] }], source: 'jordan2012', method: 'إدارة المبيعات' },

    /* ---------- المشكلة ---------- */
    { id: 'مشكلة ١', dim: 'problem', sev: 3, signal: 'المشكلة في الجذب مش في الإغلاق',
      why: 'دي مشكلة عرض وقنوات، والتدريب على الإغلاق مش هيجيب عملاء مش موجودين.',
      when: [{ q: 'q_prob_shape', in: ['مفيش عملاء جدد'] }], source: 'rackham1988', method: 'SPIN' },
    { id: 'مشكلة ٢', dim: 'problem', sev: 3, signal: 'بيقفل بسعر قليل',
      why: 'الصفقات بتتقفل، بس السعر هو اللي بيدفع التمن. التشخيص بيتحول للسعر والقيمة مش للجذب.',
      when: [{ q: 'q_prob_shape', in: ['بنقفل بسعر قليل'] }], source: 'rackham1988', method: 'SPIN' },
    /* #١٣: اختيارين من خمسة في سؤال المشكلة كانوا من غير أي قاعدة */
    { id: 'مشكلة ٨', dim: 'problem', sev: 3, signal: 'بيجيب عملاء ومابيقفلش',
      why: 'العرض بيشد الناس، والقفل هو اللي واقف. الشغل على خطوات آخر الصفقة والاعتراضات، مش على الجذب.',
      when: [{ q: 'q_prob_shape', in: ['بنجيب ومانقفلش'] }], source: 'rackham1988', method: 'SPIN' },
    { id: 'مشكلة ٩', dim: 'problem', sev: 2, signal: 'بيخسر العملاء القدام',
      why: 'العميل القديم أرخص من الجديد، وفقدانه معناه إن القيمة مش بتوصل بعد أول صفقة. الشغل على المتابعة والتجديد.',
      when: [{ q: 'q_prob_shape', in: ['بنخسر العملاء القدام'] }], source: 'jordan2012', method: 'إدارة المبيعات' },
    { id: 'مشكلة ٣', dim: 'problem', sev: 1, signal: 'فيه واقعة محددة', positive: true,
      why: 'الواقعة المحددة أدق من الوصف العام، والتحليل بيعتمد عليها أكتر من الكلام عن النفس.',
      when: [{ q: 'q_prob_stage', notEmpty: true }], source: 'flanagan1954', method: 'الوقائع الحرجة' },
    { id: 'مشكلة ٤', dim: 'problem', sev: 2, signal: 'القرار مش عند اللي بيتكلم',
      why: 'لو القرار عند حد تاني، الشغل مش على مهارة الإقناع، الشغل على الوصول لصاحب القرار.',
      when: [{ q: 'q_prob_stage', in: ['قرار من فوق'] }], source: 'rackham1988', method: 'SPIN' },
    { id: 'مشكلة ٥', dim: 'problem', sev: 2, signal: 'الأثر كبير',
      why: 'الخسارة اللي بتوجع بتخلي صاحب الشغل جدي في التنفيذ، والتحليل بيرفع أولوية المشكلة.',
      when: [{ q: 'q_prob_impact', scaleHigh: true }], source: 'tk1979', method: 'علم القرار' },
    { id: 'مشكلة ٦', dim: 'problem', sev: 2, signal: 'جرّبوا تدريب قبل كده',
      why: 'الحل اللي فشل بيقول إيه اللي متكررش. لو التدريب جرب وضاع، المشكلة في التنفيذ مش في المعرفة.',
      when: [{ q: 'q_prob_tried', in: ['تدريب'] }], source: 'baldwin1988', method: 'نقل التدريب' },
    { id: 'مشكلة ٧', dim: 'problem', sev: 2, signal: 'مفيش نظام خالص',
      why: 'كل حاجة ماشية بالذاكرة، فأول خطوة نظام بسيط مش تدريب.',
      when: [{ q: 'q_prob_shape', in: ['مفيش نظام خالص'] }], source: 'jordan2012', method: 'إدارة المبيعات' },

    /* ---------- الأرقام ---------- */
    { id: 'أرقام ١', dim: 'money', sev: 1, signal: 'حجم صغير',
      why: 'الحجم الصغير مش محتاج جهاز تدريب كبير؛ محتاج خطوتين بسيطتين. ده اختيار تصميم مش من مصدر.',
      when: [{ q: 'q_money_revenue', bandLow: true, in: ['أقل من ٥٠ ألف جنيه'] }], source: null, method: 'غير محددة' },
    { id: 'أرقام ٢', dim: 'money', sev: 3, signal: 'الهامش مش معروف',
      why: 'اللي مش عارف هامشه بيبقى الخصم عنده أسهل من اللازم، لأن مفيش رقم بيقوله قف.',
      when: [{ q: 'q_money_margin', in: ['مش عارف'] }], source: 'jordan2012', method: 'إدارة المبيعات' },
    { id: 'أرقام ٣', dim: 'money', sev: 3, signal: 'هامش رقيق',
      why: 'مع هامش رقيق أي خصم بيوكل من الربح على طول، والتدريب بيتحول لرفع السعر مش لزيادة الخصم.',
      when: [{ q: 'q_money_margin', in: ['أقل من ١٠٪'] }], source: 'jordan2012', method: 'إدارة المبيعات' },
    { id: 'أرقام ٤', dim: 'money', sev: 2, signal: 'تكلفة العميل الجديد مش معروفة',
      why: 'من غير تكلفة الاكتساب مفيش قرار سعر سليم، ومفيش مقارنة بين القنوات.',
      when: [{ q: 'q_money_cac', in: ['لأ'] }], source: 'jordan2012', method: 'إدارة المبيعات' },
    { id: 'أرقام ٥', dim: 'money', sev: 2, signal: 'مفيش هدف رقمي',
      why: 'الهدف المحدد بيرفع الأداء، والمبهم بيبقى كلام. من غير رقم مفيش قياس.',
      when: [{ q: 'q_money_target', in: ['مش محدد'] }], source: 'locke2002', method: 'الأهداف' },
    { id: 'أرقام ٦', dim: 'money', sev: 1, signal: 'المدى الرقمي محتاج يتبع نوع العميل', positive: true,
      why: 'المدى بيدي حجم الشغل من غير ما نطلب رقم دقيق، بس حدود المدى محتاجة تتبع نوع العميل والسوق.',
      when: [{ q: 'q_money_revenue', notEmpty: true }], source: 'tourangeau2000', method: 'علم الاستبيان' },

    /* ---------- العميل وقراره ---------- */
    { id: 'عميل ١', dim: 'buyer', sev: 3, signal: 'صاحب القرار مش معروف',
      why: 'غلط تحديد صاحب القرار بيطوّل الصفقة، والكلام بيتقال لحد مالوش قرار.',
      when: [{ q: 'q_buyer_who', in: ['مش واضح'] }], source: 'rackham1988', method: 'SPIN' },
    { id: 'عميل ٢', dim: 'buyer', sev: 2, signal: 'التأخير سببه الثقة',
      why: 'لو التأخير ثقة مش سعر، التدريب على الخصم بيضر. المطلوب دليل ومرجع مش تخفيض.',
      when: [{ q: 'q_buyer_delay', in: ['الثقة فينا'] }], source: 'dixon2011', method: 'Challenger' },
    { id: 'عميل ٣', dim: 'buyer', sev: 2, signal: 'التأخير إجراءات جوه الشركة',
      why: 'دي مشكلة مسار وإجراءات، والتدريب على الكلام مش بيحلها.',
      when: [{ q: 'q_buyer_delay', in: ['إجراءات جوه الشركة'] }], source: 'rackham1988', method: 'SPIN' },
    { id: 'عميل ٤', dim: 'buyer', sev: 1, signal: 'بيبيع لشركات',
      why: 'البيع للشركات أطول وأصحاب قرار أكتر، فالخطة بتختلف عن البيع للأفراد.',
      when: [{ q: 'q_buyer_type', in: ['شركات'] }], source: 'rackham1988', method: 'SPIN' },
    { id: 'عميل ٥', dim: 'buyer', sev: 3, signal: 'تركيز عالي في عميل واحد',
      why: 'التركيز العالي خطر على الشغل كله: عميل واحد بيمشي بياخد معاه نص الدخل.',
      when: [{ q: 'q_buyer_concentration', in: ['أكثر من ٥٠٪', 'عندي عميل واحد بس'] }], source: 'jordan2012', method: 'إدارة المبيعات' }
  ];

  /* أزواج التناقض: إجابتين مش بيتركبوا مع بعض → الحكم بيقف ومحتاج توضيح */
  var PAIRS = [
    { id: 'تناقض ١', kind: 'conflict', a: [{ q: 'q_team_who', in: ['أنا لوحدي'] }], b: [{ q: 'q_team_count', in: ['٤ – ١٠', 'أكثر من ١٠'] }],
      text: 'بيقول إنه بيبيع لوحده، وفي نفس الوقت عدد اللي بيبيعوا ٤ أو أكتر. محتاج توضيح: مين بيبيع فعلاً؟' },
    { id: 'تناقض ٢', kind: 'conflict', a: [{ q: 'q_proc_file', in: ['أيوه عندي ملف لكل عميل'] }], b: [{ q: 'q_proc_followup_when', in: ['مفيش متابعة'] }],
      text: 'الملف موجود بس المتابعة مش شغالة. التحليل بيقول الملف موجود والمتابعة مش شغالة، مش بيقول مفيش ملف.' },
    { id: 'تناقض ٣', kind: 'warning', a: [{ q: 'q_money_margin', in: ['أقل من ١٠٪'] }], b: [{ q: 'q_offer_objection', in: ['بقلل السعر'] }],
      text: 'الخصم بياكل من ربح رفيع أصلاً. تحذير على السعر قبل أي نصيحة تانية.' },
    { id: 'تناقض ٤', kind: 'conflict', a: [{ q: 'q_buyer_who', in: ['صاحب الشركة'] }], b: [{ q: 'q_buyer_delay', in: ['إجراءات جوه الشركة'] }],
      text: 'لو الإجراءات هي اللي بتأخر، يبقى اللي بيتكلم معاه مش صاحب القرار فعلاً. محتاج يتأكد مين بيوقّع.' },
    { id: 'تناقض ٥', kind: 'conflict', a: [{ q: 'q_money_revenue', bandHigh: true, in: ['أكثر من ٢ مليون'] }], b: [{ q: 'q_money_cac', in: ['لأ'] }],
      text: 'رقم مبيعات كبير مع تكلفة عميل مش معروفة: الاحتمال الأكبر إن الرقم تقدير مش رقم متابَع. محتاج تأكيد قبل ما يتبني عليه حكم.' },
    { id: 'تناقض ٦', kind: 'warning', a: [{ q: 'q_money_target', in: ['الضعف'] }], b: [{ q: 'q_prob_impact', scaleLow: true }],
      text: 'الهدف ضعف الرقم، وأثر المشكلة عنده بسيط. مش تناقض صريح، بس محتاج سؤال: الهدف ده جاي منين؟' },
    { id: 'تناقض ٧', kind: 'warning', a: [{ q: 'q_proc_win', in: ['٩ – ١٠'] }], b: [{ q: 'q_offer_price_vs', in: ['أغلى'] }],
      text: 'نسبة فوز ٩٠٪ مع سعر أغلى رقم نادر. يا بتبيع لحد صغير جداً، يا سعرك أقل من قيمتك. محتاج أتأكد، مش بحكم.' }
  ];

  /* #٤: كل سؤال بيتسأل في الفورم لازم يكون ليه قاعدة تحكم على محوره، وإلا بيتسأل ومابيدخلش حكم.
     الجدول ده بيربط كل قياس بمحوره وبأسوأ إجابة فيه. المصدر null لأنه استنتاج من القياس نفسه
     مش من كتاب — والصياغة بتقول القياس مش بتدّعي تشخيص أكبر منه. */
  var MEASURE_RULES = [
    /* عدد اللي بيبيعوا: المدى بيتولّد من كلام العميل، فأول مدى هو الشرط (والنص ده احتياطي لو مفيش مدى) */
    { q: 'q_team_count', dim: 'team', worst: 'واحد', sev: 2, signal: 'مفيش فريق بيع', why: 'كل البيع على شخص واحد؛ أي تدريب بيقف عليه لوحده.' },
    { q: 'rank_ten', dim: 'problem', worst: '١ — الأقل فيهم', sev: 2, signal: 'ترتيبه في آخر السوق', why: 'تقييمه لنفسه بين أهل الشغل بيقول إن الفجوة مش تفصيلة.' },

    { q: 't_owner_rev', dim: 'money', worst: 'أقل من ١٥٠ ألف جنيه', sev: 2, signal: 'إيراد صغير للشغل القائم', why: 'حجم الشغل الحالي بيحدد شكل التدريب اللي ينفع.' },
    { q: 't_owner_active', dim: 'process', worst: 'أقل من ١٠', sev: 2, signal: 'عملاء نشطين قليلين', why: 'قاعدة عملاء نشطين صغيرة بتخلّي أي تحسين بيع أبطأ أثر.' },
    { q: 't_owner_repeat', dim: 'process', worst: 'أقل من ١٠٪', sev: 2, signal: 'مفيش شراء متكرر', why: 'العميل بيشتري مرة وبيمشي؛ التكرار أرخص من عميل جديد.' },
    { q: 't_owner_capacity', dim: 'process', worst: 'أقل من ١٠', sev: 1, signal: 'سعة الخدمة سقف النمو', why: 'السقف الحقيقي للنمو هو قدرته يخدم، مش قدرته يجيب عملاء.' },
    { q: 't_owner_source', dim: 'process', worst: 'مش عارف', sev: 2, signal: 'مش عارف عملاءه جايين منين', why: 'قناة مش معروفة مابتتكبرش ومابتتظبطش.' },

    { q: 't_free_income', dim: 'money', worst: 'أقل من ١٠ آلاف جنيه', sev: 2, signal: 'دخل شهر ضعيف', why: 'الدخل أول رقم في التشخيص؛ من غيره الخطة بتبقى تخمين.' },
    { q: 't_free_concentration', dim: 'buyer', worst: 'أكثر من ٧٥٪', sev: 3, signal: 'دخل من عميل واحد', why: 'عميل واحد بيمثل أغلب الدخل = خطر وجودي مش مشكلة بيع.' },
    { q: 't_free_referral', dim: 'process', worst: 'أقل من ٢٥٪', sev: 2, signal: 'الترشيح مش قناة', why: 'الترشيح أرخص وأثبت قناة للفريلانسر، وغيابه بيكلّف كل عميل جديد.' },
    { q: 't_free_win', dim: 'process', worst: 'صفر – ١', sev: 3, signal: 'العروض مش بتتحول لشغل', why: 'قبول العروض هو مهارة البيع الأساسية عند الفريلانسر.' },
    { q: 't_free_collection', dim: 'money', worst: 'أكثر من شهر', sev: 2, signal: 'تحصيل بطيء', why: 'الفلوس اللي بتتأخر بتأثر على الدخل أكتر من السعر نفسه.' },

    { q: 't_pre_paid', dim: 'process', worst: 'مفيش', sev: 3, signal: 'محدش دفع لحد الآن', why: 'من غير أول عميل دافع، مفيش دليل إن العرض بيتقبل.' },
    { q: 't_pre_price', dim: 'offer', worst: 'رفض', sev: 3, signal: 'السعر بيترفض على طول', why: 'الرفض عند السعر أول إشارة إن القيمة مش واضحة قبل الرقم.' },
    { q: 't_pre_runway', dim: 'money', worst: 'أقل من ٣ شهور', sev: 3, signal: 'وقت قصير قبل ضغط الفلوس', why: 'المدى المالي القصير بيحدد إيقاع الخطة، مش محتواها بس.' },
    { q: 't_pre_channel', dim: 'process', worst: 'مفيش قناة لسه', sev: 3, signal: 'مفيش قناة بتجيب استفسار', why: 'من غير قناة واحدة شغالة، مفيش مدخل للعملاء أصلًا.' },
    { q: 't_pre_hours', dim: 'process', worst: 'أقل من ٥', sev: 2, signal: 'وقت البيع قليل جدًا', why: 'الساعات المتاحة للبيع بتحدد شكل التدريب وعدد الجلسات.' },

    { q: 't_small_leads', dim: 'process', worst: 'أقل من ١٠', sev: 3, signal: 'استفسارات قليلة', why: 'المدخل صغير، فتحسين الإغلاق لوحده مش هيبان.' },
    { q: 't_small_win', dim: 'process', worst: '١ – ٢', sev: 3, signal: 'نسبة إغلاق ضعيفة', why: 'الإغلاق الضعيف بيضيّع الفرص اللي بتتصرف فلوس في جلبها.' },
    { q: 't_small_cycle', dim: 'process', worst: 'أكثر من ٣ شهور', sev: 2, signal: 'دورة بيع طويلة', why: 'الدورة الطويلة بتحبس الكاش وبتخلي المتابعة أصعب.' },
    { q: 't_small_reps', dim: 'team', worst: '١ – ٢', sev: 2, signal: 'فريق بيع صغير', why: 'مندوب أو اتنين معناه إن أي تدريب لازم يتوثق قبل ما حد يمشي.' },
    { q: 't_small_turnover', dim: 'team', worst: 'أكثر من ٥', sev: 3, signal: 'الفريق بيسيح', why: 'التدريب بيروح مع اللي بيمشي، والتكلفة بتتكرر من الأول.' },

    { q: 't_large_coverage', dim: 'process', worst: 'أقل من الهدف', sev: 3, signal: 'الفرص المفتوحة أقل من الهدف', why: 'لو خط الفرص أقل من الهدف، المشكلة في الجذب قبل الإغلاق.' },
    { q: 't_large_win', dim: 'process', worst: 'أقل من ٥', sev: 3, signal: 'نسبة كسب منخفضة', why: 'الكسب المنخفض على عدد فرص كبير معناه مشكلة في التأهيل أو العرض.' },
    { q: 't_large_cycle', dim: 'process', worst: 'أكثر من شهر', sev: 2, signal: 'دورة بيع بطيئة', why: 'بطء المراحل بيخلي التوقع والالتزام أصعب على الفريق.' },
    { q: 't_large_attainment', dim: 'money', worst: 'أقل من النص', sev: 3, signal: 'أغلب الفريق تحت الهدف', why: 'الهدف اللي ماحدش بيوصله بيبقى مشكلة تصميم مش مشكلة مجهود.' },
    { q: 't_large_ramp', dim: 'team', worst: 'أقل من ٣', sev: 1, signal: 'المندوب الجديد محتاج وقت', why: 'وقت التأهيل الطويل بياكل نتيجة الفريق كله.' },
    { q: 't_large_retention', dim: 'buyer', worst: 'أقل من النص', sev: 2, signal: 'عملاء قدام بيسيبوا', why: 'فقدان العملاء القدام بيمسح أثر أي جهد بيع جديد.' }
  ];
  MEASURE_RULES.forEach(function (m) {
    /* #٤: المدى الرقمي بيتولّد من كلام العميل وبيتصاعد من الأقل للأعلى، فأسوأ إجابة = أول مدى.
       القايمة الثابتة (زي «ترشيح/سوشيال/…/مش عارف») مابتتصاعدش، فأسوأ إجابة ممكن تكون آخر اختيار —
       فبنستخدم النص الصريح ومابنستخدمش «أول اختيار» عليها. */
    var isBand = !!(window.RakzaEngine && window.RakzaEngine.NUM_METRIC && window.RakzaEngine.NUM_METRIC[m.q]);
    var cond = isBand ? { q: m.q, bandLow: true, in: [m.worst] } : { q: m.q, in: [m.worst] };
    RULES.push({
      id: 'قياس ' + m.q, dim: m.dim, sev: m.sev || 2,
      signal: m.signal, why: m.why + ' (ده استنتاج من القياس نفسه، مش من مصدر.)',
      when: [cond], source: null, method: 'غير محددة'
    });
  });

  /* أزواج التأكيد: إشارتين من محورين مختلفين بيقولوا نفس الحاجة → الثقة بتزيد */
  var CONFIRMS = [
    { id: 'تأكيد ١', a: [{ q: 'q_prob_shape', in: ['بنقفل بسعر قليل'] }], b: [{ q: 'q_offer_price_vs', in: ['أرخص'] }],
      text: 'التشخيص بيتأكد: المشكلة في السعر، ووزن السعر بيزيد في الخطة.' },
    { id: 'تأكيد ٢', a: [{ q: 'q_prob_shape', in: ['مفيش عملاء جدد'] }], b: [{ q: 'q_proc_channels', multiMax: 1 }],
      text: 'التشخيص بيتأكد: المشكلة في القناة مش في الإغلاق.' },
    { id: 'تأكيد ٣', a: [{ q: 'q_prob_stage', in: ['السعر'] }], b: [{ q: 'q_offer_objection', in: ['بقلل السعر'] }],
      text: 'التشغيل على الاعتراض السعري بيبقى أولوية أولى.' }
  ];

  function val(answers, id) { return answers ? answers[id] : undefined; }

  /* محور السؤال من البنك (البادئة بتغلط في q_proc_/q_prob_) */
  function dimOfQuestion(qid) {
    try {
      var E = window.RakzaEngine;
      if (!E) return '';
      var lists = [E.BANK || [], E.CONTEXT || []];
      Object.keys(E.TYPE_QUESTIONS || {}).forEach(function (k) { lists.push(E.TYPE_QUESTIONS[k] || []); });
      for (var i = 0; i < lists.length; i++) {
        for (var j = 0; j < lists[i].length; j++) if (lists[i][j].id === qid) return lists[i][j].dim || '';
      }
    } catch (e) {}
    return '';
  }
  function confirmTouches(c, dim) {
    var ev = c.evidence || [];
    for (var i = 0; i < ev.length; i++) if (dimOfQuestion(ev[i].q) === dim) return true;
    return false;
  }

  /* #١: حدود المدى بتتقرا من حدود الفورم اللي معاه العميل (BANDS)، وبعدها من البنك وجداول الأنواع الثابتة.
     مفيش قراءة من ذاكرة الجلسة، فنفس السجل بيطلع نفس الحكم مهما كان آخر فورم اتصمم. */
  var BANDS = {};
  function bandHit(qid, label) {
    try {
      if (window.RakzaEngine && RakzaEngine.bandIndexAny) return RakzaEngine.bandIndexAny(qid, label, BANDS);
    } catch (e) {}
    return null;
  }
  function bandOf(qid, label) { var h = bandHit(qid, label); return h ? h.i : -1; }

  function isEmptyVal(v) {
    return v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
  }
  /* #٢٠: المقياس ممكن يوصل كنص من نسخة قديمة أو تعديل يدوي */
  function num(v) {
    if (typeof v === 'number') return v;
    if (typeof v === 'string' && /^\s*[0-9٠-٩]+\s*$/.test(v)) {
      return Number(v.replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); }));
    }
    return NaN;
  }

  function condOk(c, answers) {
    var v = val(answers, c.q);
    /* #٨: القايمة الفاضية إجابة ناقصة، مش إجابة */
    if (isEmptyVal(v)) return false;
    if (c.bandLow) return bandOf(c.q, v) === 0 || (c.in ? c.in.indexOf(v) !== -1 : false);
    if (c.bandHigh) {
      var h = bandHit(c.q, v);
      if (h && h.i === h.len - 1) return true;
      return c.in ? c.in.indexOf(v) !== -1 : false;
    }
    if (c.band) return c.band.indexOf(bandOf(c.q, v)) !== -1;
    if (c.in) return c.in.indexOf(v) !== -1;
    if (c.notIn) return c.notIn.indexOf(v) === -1;
    if (c.scaleLow) { var a = num(v); return !isNaN(a) && a <= 2; }
    if (c.scaleHigh) { var b = num(v); return !isNaN(b) && b >= 4; }
    if (c.multiMax) return Array.isArray(v) && v.length <= c.multiMax;
    if (c.notEmpty) return !isEmptyVal(v);
    return false;
  }

  function allOk(conds, answers) {
    if (!conds || !conds.length) return false;
    for (var i = 0; i < conds.length; i++) if (!condOk(conds[i], answers)) return false;
    return true;
  }

  function evidence(conds, answers) {
    return conds.map(function (c) {
      var v = val(answers, c.q);
      return { q: c.q, value: Array.isArray(v) ? v.join('، ') : v };
    });
  }

  function sourceLabel(id) {
    if (!id) return null;
    /* مصدر من كتابه: مكتوب صريح إنه كتابه، مش ورقة علمية */
    if (String(id).indexOf('book:') === 0) {
      var ref = String(id).slice(5);
      if (window.RakzaTraining && window.RakzaTraining.bookLabel) return window.RakzaTraining.bookLabel(ref);
      return 'من كتابه — ' + ref;
    }
    if (window.RakzaLib) {
      if (typeof window.RakzaLib.src === 'function') {
        try { var s = window.RakzaLib.src(id); if (s) return s; } catch (e) {}
      }
      if (window.RakzaLib.SOURCES && window.RakzaLib.SOURCES[id]) {
        var o = window.RakzaLib.SOURCES[id];
        return o.a + ' (' + o.y + '). ' + o.t + '.';
      }
    }
    return id;
  }

  function analyze(answers, opts) {
    opts = opts || {};
    answers = answers || {};
    /* #١: حدود المدى بتيجي مع الطلب (حدود فورم العميل)، مش من ذاكرة الجلسة */
    BANDS = (opts.bands && typeof opts.bands === 'object') ? opts.bands : {};
    var fired = [], byDim = {}, referenced = {};

    RULES.forEach(function (r) {
      (r.when || []).forEach(function (c) { referenced[c.q] = true; });
      if (!allOk(r.when, answers)) return;
      var hit = {
        id: r.id, dim: r.dim, sev: r.sev, signal: r.signal, why: r.why,
        /* #١٢: الإشارة الإيجابية لازم تفضل مع الإشارة، وإلا فلتر الحكم مش شايفها */
        positive: r.positive === true,
        method: methodOf(r),
        source: r.source, sourceLabel: sourceLabel(r.source),
        evidence: evidence(r.when, answers)
      };
      fired.push(hit);
      (byDim[r.dim] = byDim[r.dim] || []).push(hit);
    });

    /* #١١: مش كل «تناقض» تعارض. اللي نصه نفسه بيقول «تحذير» أو «محتاج أتأكد» بيتسجل كتحذير،
       ومابينقصش الثقة ومابيغيّرش توصية المدرب. */
    var conflicts = PAIRS.filter(function (p) { return allOk(p.a, answers) && allOk(p.b, answers); })
      .map(function (p) {
        var dims = [];
        (p.a || []).concat(p.b || []).forEach(function (c) {
          var d = dimOfQuestion(c.q);
          if (d && dims.indexOf(d) < 0) dims.push(d);
        });
        return { id: p.id, kind: p.kind || 'conflict', dims: dims, text: p.text,
          evidence: evidence(p.a, answers).concat(evidence(p.b, answers)) };
      });

    var confirms = CONFIRMS.filter(function (p) { return allOk(p.a, answers) && allOk(p.b, answers); })
      .map(function (p) { return { id: p.id, text: p.text, evidence: evidence(p.a, answers).concat(evidence(p.b, answers)) }; });

    /* الأبعاد: مين عنده إشارات، ومين لأ */
    var dims = DIMS.map(function (d) {
      var list = (byDim[d.id] || []).slice().sort(function (a, b) { return b.sev - a.sev; });
      var top = list.length ? list[0] : null;
      return {
        id: d.id, name: d.name,
        count: list.length,
        topSev: top ? top.sev : 0,
        top: top,
        signals: list
      };
    });

    /* الفراغات: أسئلة اتجاوبت ومفيش لها قاعدة، وأبعاد من غير دليل */
    var answeredNoRule = [];
    Object.keys(answers).forEach(function (qid) {
      if (qid === 'client_name' || qid === 'client_phone' || qid === 'client_type') return;
      if (qid.indexOf('c_') === 0) return;   /* كتلة السياق: مدخلات للخطة، مش أسئلة تشخيص */
      var v = answers[qid];
      if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return;
      if (!referenced[qid]) answeredNoRule.push(qid);
    });
    /* الترتيب مش من ترتيب الإجابات: نفس المدخل بترتيب مختلف لازم يطلع نفس الناتج حرف بحرف */
    answeredNoRule.sort();

    var emptyDims = dims.filter(function (d) { return d.count === 0; }).map(function (d) { return d.name; });

    /* الحكم: أعلى بعد، ومعه السبب والتناقضات */
    var ranked = dims.slice().filter(function (d) { return d.count; }).sort(function (a, b) {
      if (b.topSev !== a.topSev) return b.topSev - a.topSev;
      return b.count - a.count;
    });

    /* #١٢: القواعد اللي إشارتها إيجابية أو ملاحظة على تصميم الأسئلة مابتبقاش عنوان حكم */
    var verdicts = ranked.filter(function (d) {
      return d.signals.some(function (x) { return !x.positive; });
    }).map(function (d) {
      var top = d.signals.filter(function (x) { return !x.positive; })[0] || d.top;
      /* #٥: الثقة بتتحسب من الدليل نفسه: عدد الأدلة + قوة الإشارة + تأكيد على نفس المحور
         - تعارض على نفس المحور. تعارض في محور تاني مابينقصش محور مالوش علاقة. */
      var ev = (top.evidence || []).length;
      var base = 1;
      if (ev >= 2) base = 2;
      if (ev >= 3) base = 3;
      if (top.sev >= 3) base += 1;
      var dimConfirms = confirms.filter(function (c) { return confirmTouches(c, d.id); }).length;
      var dimConflicts = conflicts.filter(function (c) { return c.kind === 'conflict' && c.dims && c.dims.indexOf(d.id) >= 0; }).length;
      var confidence = Math.max(0, Math.min(3, base + (dimConfirms ? 1 : 0) - (dimConflicts ? 1 : 0)));
      return {
        dim: d.id, name: d.name,
        headline: top.signal,
        why: top.why,
        source: top.sourceLabel,
        evidence: top.evidence,
        signals: d.signals,
        confidence: confidence
      };
    });

    return {
      version: VERSION,
      packDate: PACK_DATE,
      analyzedAt: opts.at || null,
      methods: methodCounts(),
      rulesTotal: RULES.length,
      fired: fired,
      dims: dims,
      verdicts: verdicts,
      conflicts: conflicts,
      confirms: confirms,
      gaps: {
        answeredWithoutRule: answeredNoRule,
        dimsWithoutEvidence: emptyDims,
        text: answeredNoRule.length || emptyDims.length
          ? 'فيه أسئلة اتجاوبت ومفيش لها قاعدة، وفيه محاور من غير دليل. التحليل مش هيطلع منها حكم.'
          : ''
      }
    };
  }

  /* فهرس المنهجيات: كل قاعدة موسومة بالمنهجية اللي جت منها، واللي مش واضحة مكتوب عليها «غير محددة» */
  var METHODS = ['SPIN', 'Challenger', 'إدارة المبيعات', 'نقل التدريب', 'تعلّم الخبرة', 'الوقائع الحرجة', 'الأهداف', 'علم القرار', 'علم الاستبيان', 'كتابه', 'غير محددة'];
  function methodOf(rule) {
    if (!rule) return 'غير محددة';
    return rule.method || 'غير محددة';
  }
  function methodCounts() {
    var out = {};
    RULES.forEach(function (r) {
      var m = methodOf(r);
      out[m] = (out[m] || 0) + 1;
    });
    return out;
  }

  return {
    VERSION: VERSION, PACK_DATE: PACK_DATE,
    DIMS: DIMS, RULES: RULES, PAIRS: PAIRS, CONFIRMS: CONFIRMS,
    METHODS: METHODS, methodOf: methodOf, methodCounts: methodCounts,
    analyze: analyze, _condOk: condOk
  };
})();
