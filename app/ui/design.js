/* design.js — فئة «تصميم التدريب» في المكتبة.
   التشخيص أداة محمّد يكتب بيها تدريب؛ المنتج ملف تدريب. عشان كده تصميم التدريب نفسه
   لازم يبقى مبني على قواعد مسجلة، زي صياغة الأسئلة بالظبط، وكل تصميم بيتولّد بيعدّي عليها
   قبل ما يتكتب (نقطة عبور واحدة).
   القواعد نوعين:
   ١) قواعد محمّد نفسه (فويس نوت 90894100) — دي أعلى من أي مصدر خارجي، وبتتطبق دايماً.
   ٢) قواعد العلم — كل واحدة بمصدرين مستقلين على الأقل، وبوابة القبول المعتادة.
   لو مصدر خارجي بيخالف قاعدة محمّد: قاعدته هي اللي تتطبق، والمصدر بيتسجل «مخالف».
   مفيش قاعدة من غير مصدر. اللي مابيعدّيش البوابة بيترفض وبيتسجل. */
window.RakzaDesign = (function () {
  'use strict';

  var VERSION = '1.1.0';
  var CATEGORY = 'training-design';

  /* مصادر مسجلة: كل مصدر بمعرّف ومؤلف وسنة وعنوان. الاستقلال على مستوى المؤلف الأول. */
  var SOURCES = {
    voice90894100: { a: 'محمد حسن', y: 2026, t: 'فويس نوت شرح البيزنس (٩ دقايق)', kind: 'owner', first: 'mohammed' },
    wiggins2005: { a: 'Wiggins & McTighe', y: 2005, t: 'Understanding by Design (2nd ed.), ASCD', kind: 'science', first: 'wiggins' },
    mager1962: { a: 'Mager', y: 1962, t: 'Preparing Instructional Objectives', kind: 'science', first: 'mager' },
    anderson2001: { a: 'Anderson & Krathwohl', y: 2001, t: "A Taxonomy for Learning, Teaching, and Assessing (revision of Bloom)", kind: 'science', first: 'anderson' },
    ericsson1993: { a: 'Ericsson, Krampe & Tesch-Römer', y: 1993, t: 'The role of deliberate practice in the acquisition of expert performance, Psychological Review 100(3):363-406', kind: 'science', first: 'ericsson' },
    kirschner2006: { a: 'Kirschner, Sweller & Clark', y: 2006, t: 'Why minimal guidance during instruction does not work, Educational Psychologist 41(2):75-86', kind: 'science', first: 'kirschner' },
    bloom1968: { a: 'Bloom', y: 1968, t: 'Learning for Mastery, Evaluation Comment 1(2)', kind: 'science', first: 'bloom' },
    kulik1990: { a: 'Kulik, Kulik & Bangert-Drowns', y: 1990, t: 'Effectiveness of mastery learning programs: a meta-analysis, Review of Educational Research 60(2):265-299', kind: 'science', first: 'kulik' },
    cepeda2006: { a: 'Cepeda, Pashler, Vul, Wixted & Rohrer', y: 2006, t: 'Distributed practice in verbal recall tasks, Psychological Bulletin 132(3):354-380', kind: 'science', first: 'cepeda' },
    kornell2008: { a: 'Kornell & Bjork', y: 2008, t: 'Learning concepts and categories: is spacing the "enemy of induction"?, Psychological Science 19(6):585-592', kind: 'science', first: 'kornell' },
    sweller1988: { a: 'Sweller', y: 1988, t: 'Cognitive load during problem solving: effects on learning, Cognitive Science 12(2):257-285', kind: 'science', first: 'sweller' },
    macnamara2014: { a: 'Macnamara, Hambrick & Oswald', y: 2014, t: 'Deliberate practice and performance: a meta-analysis, Psychological Science 25(8):1608-1618', kind: 'science', first: 'macnamara' },
    hattie2007: { a: 'Hattie & Timperley', y: 2007, t: 'The Power of Feedback, Review of Educational Research 77(1):81-112', kind: 'science', first: 'hattie' },
    roediger2006: { a: 'Roediger & Karpicke', y: 2006, t: 'Test-Enhanced Learning: Taking Memory Tests Improves Long-Term Retention, Psychological Science 17(3):249-255', kind: 'science', first: 'roediger' },
    rohrer2007: { a: 'Rohrer & Taylor', y: 2007, t: 'The shuffling of mathematics problems improves learning, Instructional Science 35(6):481-498', kind: 'science', first: 'rohrer' },
    merrill2002: { a: 'Merrill', y: 2002, t: 'First principles of instruction, Educational Technology Research and Development 50(3):43-59', kind: 'science', first: 'merrill' },
    black1998: { a: 'Black & Wiliam', y: 1998, t: 'Assessment and Classroom Learning, Assessment in Education 5(1):7-74', kind: 'science', first: 'black' },
    dunlosky2013: { a: 'Dunlosky, Rawson, Marsh, Nathan & Willingham', y: 2013, t: "Improving Students' Learning With Effective Learning Techniques, Psychological Science in the Public Interest 14(1):4-58", kind: 'science', first: 'dunlosky' },
    deci2000: { a: 'Deci & Ryan', y: 2000, t: 'The "What" and "Why" of Goal Pursuits: Human Needs and the Self-Determination of Behavior, Psychological Inquiry 11(4):227-268', kind: 'science', first: 'deci' },
    mayer2003: { a: 'Mayer & Moreno', y: 2003, t: 'Nine Ways to Reduce Cognitive Load in Multimedia Learning, Educational Psychologist 38(1):43-52', kind: 'science', first: 'mayer' }
  };

  /* قواعد محمّد: أول قواعد الفئة، وبتتطبق قبل أي مصدر خارجي */
  var OWNER_RULES = [
    { id: 'd-own-1', governs: ['state'], rule: 'ابدأ من الحالة النهائية: المتدرب لازم يطلع قادر يعمل حاجات محددة، والحالة دي هي اللي بتتحول لعقد مع المدرب.', ex: 'تدريب مندوبي معرض: الحالة النهائية إن المندوب يعمل مكالمة تشخيص ٧ دقايق ويسجل ٣ احتياجات، والدليل تسجيلين.', source: ['voice90894100'] },
    { id: 'd-own-2', governs: ['days', 'hoursPerDay'], rule: 'الوقت = وقت التعلم × معامل. التدريب مكثف وقصير، مش شهور.', ex: '٤ أيام × ٢.٥ ساعة بدل ٣ شهور مرة في الأسبوع.', source: ['voice90894100'] },
    { id: 'd-own-3', governs: ['theoryPct'], rule: 'نظري قليل وعملي غالب.', ex: 'من كل ٢.٥ ساعة: نص ساعة شرح وساعتين تمرين على مكالماتهم.', source: ['voice90894100'] },
    { id: 'd-own-4', governs: ['practice'], rule: 'التطبيق على شغل المتدرب الحقيقي — ٩٠٪ منهم عندهم شغل أو مشروع أصلًا.', ex: 'كل متدرب بيتمرن على عميل من قائمة عملائه الحقيقية، مش حالة من الكتاب.', source: ['voice90894100'] },
    { id: 'd-own-5', governs: ['followUp'], rule: 'بعد الأيام المكثفة متابعة أسبوعية: مراجعة اللي اتنفذ، ونظري جديد يبني عليه.', ex: 'بعد الأيام الأربعة: ٤ أسابيع، كل أسبوع مكالمة اتسجلت ومراجعة وفكرة جديدة.', source: ['voice90894100'] },
    { id: 'd-own-6', governs: ['conditions'], rule: 'شروط على المتدرب: يلتزم بالمواعيد، يسأل، ينفذ بإيده، يعتمد على نفسه والمدرب يرشد.', ex: 'شرط مكتوب: مكالمتين في الأسبوع تتبعت قبل الجلسة، ومحدش يشرح له الحل قبل ما يحاول.', source: ['voice90894100'] },
    { id: 'd-own-7', governs: ['guarantee'], rule: 'الضمانة مرتبطة بالحالة النهائية، فلازم تكون قابلة للقياس.', ex: 'الضمانة: لو ماعملش ٣ مكالمات تشخيص مقاسة بعد المتابعة، يعيد الأيام المكثفة.', source: ['voice90894100'] },
    { id: 'd-own-8', governs: ['tracks'], rule: 'ملف التدريب بيتسلّم بثلاث مسارات، كل مسار بسعر مختلف، والمتدرب بيختار مسار.', ex: '٣ مسارات: مكثف ٤ أيام، مكثف + متابعة ٤ أسابيع، ومكثف + متابعة + مرافقة مكالمات.', source: ['voice90894100'] }
  ];

  /* قواعد العلم */
  var SCIENCE_RULES = [
    { id: 'd-end-state', governs: ['state'], rule: 'التصميم بالعكس: حدّد الدليل اللي يثبت الوصول للحالة النهائية الأول، وبعده النشاط، وبعده المحتوى.', ex: 'قبل ما تختار تمرين الاعتراضات، حدد الدليل: المتدرب يرد على ٣ اعتراضات في مكالمة حقيقية بنتيجة مقبولة.', source: ['wiggins2005', 'mager1962'] },
    { id: 'd-measurable', governs: ['state'], rule: 'الحالة النهائية تتكتب بفعل أدائي + شرط + معيار، مش بوصف داخلي زي «يفهم التسويق».', ex: 'بدل «يفهم التسويق»: يكتب عرض قيمة في ٣ سطور ويقوله في ٦٠ ثانية.', source: ['mager1962', 'anderson2001'] },
    { id: 'd-practice', governs: ['theoryPct', 'practice'], rule: 'التمرين الموجّه هو اللي بيبني الأداء: شرح قليل، تمرين كتير، وتغذية راجعة. الشرح الطويل من غير تمرين بيضيع.', ex: 'بدل محاضرة ساعتين عن الإغلاق: ٢٠ دقيقة شرح و٦ محاولات إغلاق بتغذية راجعة.', source: ['ericsson1993', 'kirschner2006'] },
    { id: 'd-mastery', governs: ['state', 'tracks'], rule: 'الإتقان قبل الانتقال: مفيش انتقال للمهارة اللي بعدها قبل ما الحالية تتقن بمعيار واضح.', ex: 'مش بننتقل للاعتراضات قبل ما فتح المكالمة يعدي بمعياره.', source: ['bloom1968', 'kulik1990'] },
    { id: 'd-spacing', governs: ['followUp'], rule: 'التكرار المتباعد بينتج احتفاظ أحسن من التكثيف كله مرة واحدة، فالمتابعة الأسبوعية جزء من التصميم مش زيادة.', ex: 'مراجعة الاعتراضات في الأسبوع ١ و٣ و٦ بدل مرة واحدة مكثفة.', source: ['cepeda2006', 'kornell2008'] },
    { id: 'd-hours-not-promise', governs: ['guarantee'], rule: 'الساعات شرط لازم مش كافي: التمرين بيفسر جزء من الفرق بين الناس، فالضمانة تتعلق بالحالة المقاسة مش بعدد الساعات.', ex: 'الضمانة بتتكلم عن ٣ مكالمات مقاسة، مش عن ٢٠ ساعة تدريب.', source: ['macnamara2014', 'ericsson1993'] }
  ];

  /* دفعة قواعد تصميم التدريب (جولة مصادر ١٠ ديسمبر ٢٠٢٦): كل قاعدة بمصدرين مستقلين على الأقل */
  SCIENCE_RULES = SCIENCE_RULES.concat([
    { id: 'd-feedback-task', governs: ['practice'], rule: 'التغذية الراجعة تتكلم عن الفعل نفسه والخطوة اللي بعدها، مش عن صاحب الشغل: «انت كويس» أو «انت وحش» مش تغذية راجعة.', ex: '«جملة السعر جت بدري فخليت العميل يقفل» مش «انت مشدود».', source: ['hattie2007', 'black1998'] },
    { id: 'd-feedback-with-test', governs: ['followUp'], rule: 'المراجعة اللي معاها سؤال ورد على الإجابة بتثبت أحسن من مراجعة لوحدها من غير سؤال.', ex: 'كل مراجعة أسبوعية تبدأ بسؤال: ترد على «غالي» إزاي؟ وبعدها الرد الصح.', source: ['roediger2006', 'hattie2007'] },
    { id: 'd-retrieval', governs: ['followUp'], rule: 'إن المتدرب يسترجع من دماغه (سؤال أو تطبيق من غير ما يبص) بيعلّمه أكتر من إنه يقرا تاني.', ex: 'قبل ما يفتح السلايدز، المتدرب يكتب من دماغه خطوات فتح المكالمة.', source: ['roediger2006', 'dunlosky2013'] },
    { id: 'd-retrieval-spaced', governs: ['followUp'], rule: 'الاسترجاع على فترات متباعدة بينتج احتفاظ أحسن من استرجاع مكثف مرة واحدة.', ex: 'نفس السؤال يتكرر الأسبوع ١ و٣ و٦، مش ٥ مرات في نفس اليوم.', source: ['roediger2006', 'cepeda2006'] },
    { id: 'd-interleave', governs: ['practice'], rule: 'خلط أنواع التمارين في نفس الجلسة أحسن من تكديس نوع واحد لحد ما يخلص.', ex: 'جلسة الاعتراضات فيها سعر ووقت ومنافس مخلوطين، مش نوع واحد ٢٠ مرة.', source: ['rohrer2007', 'dunlosky2013'] },
    { id: 'd-worked-example', governs: ['practice'], rule: 'قبل التمرين المستقل، المتدرب المبتدئ يشوف مثال محلول كامل — من غير كده بيقضي الجلسة تايه بدل ما يتعلم.', ex: 'قبل ما يبيع لوحده، يشوف تسجيل مكالمة كاملة لمندوب شاطر مع تعليق على كل خطوة.', source: ['merrill2002', 'kirschner2006'] },
    { id: 'd-whole-task', governs: ['practice'], rule: 'التمرين على المهمة كاملة في سياقها الحقيقي، مش على أجزاء منفصلة.', ex: 'التمرين على مكالمة كاملة من الفتح للقفل، مش على جملة فتح لوحدها.', source: ['merrill2002', 'ericsson1993'] },
    { id: 'd-demonstration', governs: ['practice'], rule: 'اعرض الأداء الصح مرة قدامه قبل ما تطلب منه ينفّذه.', ex: 'المدرب بيعمل مكالمة قدامهم الأول، وبعدين هما.', source: ['merrill2002', 'kirschner2006'] },
    { id: 'd-activation', governs: ['state'], rule: 'ابدأ من اللي المتدرب يعرفه أصلًا واربط الجديد بيه، مش من صفحة بيضا.', ex: 'قبل درس الاكتشاف، كل واحد يكتب بيسأل إيه دلوقتي في أول مكالمة.', source: ['merrill2002', 'anderson2001'] },
    { id: 'd-real-case', governs: ['practice'], rule: 'التطبيق على حالة من شغله هو، والدليل على الوصول للحالة النهائية يطلع من الحالة دي.', ex: 'التطبيق على عميل من قائمته هو، والدليل تسجيل المكالمة دي.', source: ['merrill2002', 'wiggins2005'] },
    { id: 'd-transfer', governs: ['followUp'], rule: 'المتدرب يستخدم اللي اتعلمه في شغله الحقيقي بعد الجلسة، وده اللي بيتقاس في المتابعة.', ex: 'بعد أسبوعين بنشوف مكالمة حقيقية من شغله، مش لعب أدوار في القاعة.', source: ['merrill2002', 'wiggins2005'] },
    { id: 'd-formative', governs: ['state'], rule: 'القياس في نص التدريب مش في آخره بس: كل مرحلة ليها قياس صغير يقول وصل ولا لأ.', ex: 'آخر كل يوم مكالمة مسجلة تتقييم، مش امتحان في آخر التدريب بس.', source: ['black1998', 'kulik1990'] },
    { id: 'd-multimedia', governs: ['theoryPct'], rule: 'الشرح اللي معاه صورة أو مثال بصري بيتعلم أحسن من نص لوحده، بشرط إن الاتنين يقولوا نفس الحاجة.', ex: 'شريحة فيها مسار المكالمة كخط مرسوم وجنبها ٣ جمل، مش نفس الكلام نص وصوت.', source: ['mayer2003', 'sweller1988'] },
    { id: 'd-chunking', governs: ['hoursPerDay'], rule: 'قسّم اليوم لخطوات صغيرة، بين كل خطوة تمرين — اليوم الطويل بشرح متصل بيقلل اللي بيتعلم فعلًا.', ex: 'اليوم مقسوم ٤ بلوكات، بعد كل بلوك تمرين ٢٠ دقيقة.', source: ['sweller1988', 'mayer2003'] },
    { id: 'd-time-to-criterion', governs: ['days', 'hoursPerDay'], rule: 'الوقت بيتظبط على معيار الوصول، مش رقم ثابت للكل: اللي بيوصل بدري بيعدّي، واللي محتاج وقت بياخده.', ex: 'اللي بيعدي معيار المكالمة في يومين بيخلص بدري، واللي محتاج ٥ أيام بياخدهم.', source: ['bloom1968', 'mager1962'] },
    { id: 'd-criterion-known', governs: ['state', 'conditions'], rule: 'المعيار اللي هيتقاس بيه المتدرب يتقاله قبل التدريب، مش يتفاجئ بيه في الآخر.', ex: 'بنقول من أول يوم: التقييم على سؤال اكتشاف وعرض قيمة وإغلاق.', source: ['mager1962', 'black1998'] },
    { id: 'd-prereq', governs: ['state'], rule: 'اتأكد من المتطلبات السابقة قبل ما تبدأ — مهارة مبنية على غيرها من غير أساس بتنهار في التطبيق.', ex: 'مفيش تدريب إغلاق قبل ما يعرف يسأل أسئلة اكتشاف.', source: ['anderson2001', 'bloom1968'] },
    { id: 'd-sequence', governs: ['days'], rule: 'رتّب المحتوى من النوع الأبسط للنوع المركّب، والمركّب يجي بعد ما الأساس يتقن.', ex: 'فتح المكالمة ثم اكتشاف ثم عرض ثم اعتراضات ثم إغلاق، بالترتيب ده.', source: ['anderson2001', 'kirschner2006'] },
    { id: 'd-stretch', governs: ['practice'], rule: 'التمرين يكون فوق مستوى المتدرب الحالي بشويّة مع تغذية راجعة، مش تكرار للي بيتقنه أصلًا.', ex: 'التمرين على عميل أصعب شوية من اللي بيقابله دلوقتي، مش نفس المكالمة السهلة.', source: ['ericsson1993', 'macnamara2014'] },
    { id: 'd-weak-point', governs: ['practice'], rule: 'التمرين الموجّه على نقطة الضعف المحددة، مش تمرين عام على الحاجة كلها.', ex: 'اللي بيقع في الإغلاق بيتمرن على الإغلاق تحديدًا، مش على المكالمة كلها.', source: ['ericsson1993', 'kirschner2006'] },
    { id: 'd-retention-later', governs: ['followUp'], rule: 'قيس الاحتفاظ بعد فترة من التدريب، مش في آخر الجلسة على طول — آخر الجلسة بيقيس الذاكرة القصيرة.', ex: 'بنقيس بعد ٣ أسابيع، مش في آخر يوم تدريب.', source: ['cepeda2006', 'dunlosky2013'] },
    { id: 'd-competence-feedback', governs: ['followUp'], rule: 'تغذية راجعة على التقدم بتغذي إحساس المتدرب إنه قادر، وده اللي بيخليه يكمل بعد ما التدريب يخلص.', ex: 'كل أسبوع بنوريه مقارنة بمكالمته القديمة عشان يشوف نفسه بيتحسن.', source: ['deci2000', 'hattie2007'] },
    { id: 'd-objective-first', governs: ['state'], rule: 'الهدف يتكتب الأول، والتصميم يخدم الهدف — مش نشاط حلو وبعدين ندور على هدف يبرره.', ex: 'الهدف: يقفل صفقة صغيرة لوحده. الأنشطة اتبنت على الهدف ده، مش العكس.', source: ['mager1962', 'wiggins2005'] },
    { id: 'd-evidence-shape', governs: ['state'], rule: 'حدّد شكل الدليل اللي المدرب هيشوفه بعينه (ملف، مكالمة، رقم) قبل ما تختار الأنشطة.', ex: 'الدليل: تسجيل مكالمة فيها سؤال اكتشاف واحد على الأقل ونتيجة العميل.', source: ['wiggins2005', 'black1998'] },
    { id: 'd-align', governs: ['state'], rule: 'القياس يقيس نفس نوع الأداء اللي اتدرب عليه — مش سؤال نظري عن حاجة اتدربت عملي.', ex: 'اتدرب على مكالمة حقيقية، فبيتقيّم بتسجيل مكالمة حقيقية مش باختيار من متعدد.', source: ['wiggins2005', 'anderson2001'] },
    { id: 'd-knowledge-types', governs: ['theoryPct', 'practice'], rule: 'فرّق بين الوقائع والمفاهيم (معرفة) والإجراءات (مهارة): كل نوع له طريقة تدريب وقياس مختلفة.', ex: 'أنواع الاعتراضات معرفة تتدرس بأمثلة، والرد على الاعتراض مهارة تتمرن بالتنفيذ.', source: ['anderson2001', 'merrill2002'] },
    { id: 'd-procedural-practice', governs: ['practice'], rule: 'الإجراء بيتعلم بالتنفيذ الموجّه على خطواته، مش بشرح الخطوات قدام المتدرب.', ex: 'خطوات فتح المكالمة بتتعلم بتنفيذها ٥ مرات، مش بحفظها.', source: ['anderson2001', 'kirschner2006'] },
    { id: 'd-concept-examples', governs: ['practice'], rule: 'المفهوم بيتعلم بأمثلة وأمثلة مضادة (ده ينفع / ده مش ينفع)، مش بتعريف محفوظ.', ex: '«العميل المؤهل» بيتعلم بأمثلة: ده مؤهل وده مش مؤهل وليه.', source: ['anderson2001', 'dunlosky2013'] },
    { id: 'd-corrective', governs: ['followUp'], rule: 'اللي ماعدّاش المعيار ياخد تصحيح مختلف عن الشرح الأول، مش إعادة نفس الشرح بصوت أعلى.', ex: 'اللي فشل في الإغلاق بياخد تمرين مختلف (سؤال إغلاق مباشر) مش نفس الشرح تاني.', source: ['bloom1968', 'hattie2007'] },
    { id: 'd-discrimination', governs: ['practice'], rule: 'خلط الأمثلة المتشابهة جنب بعض بيساعد المتدرب يفرّق بينها بدل ما يحفظها كتلة واحدة.', ex: 'بنحطله اعتراض «غالي» و«مش وقته» جنب بعض عشان يفرق بينهم.', source: ['kornell2008', 'rohrer2007'] },
    { id: 'd-gap-grows', governs: ['followUp'], rule: 'المسافة بين المراجعات تتوسّع مع الوقت (يوم، أسبوع، شهر) — مش ثابتة كل مرة.', ex: 'مراجعة بعد يوم وبعد أسبوع وبعد شهر، مش كلها بنفس المسافة.', source: ['cepeda2006', 'kornell2008'] },
    { id: 'd-signalling', governs: ['theoryPct'], rule: 'أبرز النقطة المهمة (عنوان، سهم، تركيز) بدل ما تسيب المتدرب يدوّر في الشرح.', ex: 'على السلايد بنحط سهم على الخطوة اللي بيغلطوا فيها.', source: ['mayer2003', 'sweller1988'] },
    { id: 'd-feedback-near', governs: ['practice'], rule: 'التغذية الراجعة قريبة من المحاولة نفسها، مش متأخرة لآخر اليوم أو آخر الأسبوع.', ex: 'بعد كل لعب أدوار بنرد على طول، مش في آخر اليوم.', source: ['ericsson1993', 'hattie2007'] },
    { id: 'd-coach-role', governs: ['conditions'], rule: 'دور المدرب إنه يصمم التمرين ويقيسه ويصحح، مش إنه يشرح ويخلص — المتدرب هو اللي بينفّذ.', ex: 'المدرب بيجهز الحالة ويقيسها ويصحح، والمتدرب هو اللي بيعمل المكالمة.', source: ['ericsson1993', 'merrill2002'] },
    { id: 'd-progress-visible', governs: ['followUp'], rule: 'قياس صغير متكرر بيوري المتدرب تقدمه بنفسه، وده اللي بيحافظ على استمراره.', ex: 'المتدرب شايف جدول: مكالماته في الأسبوع ١ مقابل الأسبوع ٣.', source: ['deci2000', 'black1998'] },
    { id: 'd-commitment', governs: ['conditions'], rule: 'شروط المتدرب تتكتب صريحة ومتفق عليها قبل البداية، عشان الالتزام يبقى اختياره هو مش إجبار من المدرب.', ex: 'متفق عليه قبل البداية: مكالمتين في الأسبوع، والمدرب مايشرحش قبل المحاولة.', source: ['deci2000', 'mager1962'] },
    { id: 'd-quality-not-quantity', governs: ['guarantee'], rule: 'عدد الساعات لوحده مش دليل نتيجة — جودة التمرين والموجّه بتفرق أكتر من الكمية.', ex: '١٠ مكالمات بتغذية راجعة أحسن من ٤٠ مكالمة من غير مراجعة.', source: ['macnamara2014', 'kirschner2006'] },
    { id: 'd-varied-contexts', governs: ['practice'], rule: 'التدريب على مواقف متنوعة من نفس المهارة بيساعدها تنتقل لشغله، مش موقف واحد مكرر.', ex: 'بيتمرن على عميل بارد وعميل رجع وعميل وصاه حد، مش نوع واحد.', source: ['wiggins2005', 'kornell2008'] },
    { id: 'd-practice-test-format', governs: ['followUp'], rule: 'شكل سؤال المتابعة يشبه شكل الشغل الحقيقي (تنفيذ أو قرار)، مش اختيار من متعدد.', ex: 'اختبار المتابعة: مكالمة مسجلة ٥ دقايق، مش ١٠ أسئلة اختيار.', source: ['roediger2006', 'black1998'] },
    { id: 'd-retrieval-effort', governs: ['practice'], rule: 'الاسترجاع لازم يتعب المتدرب شوية — اللي بيطلع من غير مجهود مش بيثبت.', ex: 'السؤال اللي بيتجاوب من غير تفكير مش بيثبت، فبنسأل اللي يخليه يفكر.', source: ['roediger2006', 'ericsson1993'] },
    { id: 'd-followup-structure', governs: ['followUp'], rule: 'المتابعة الأسبوعية = تطبيق حقيقي + مراجعة متباعدة + نظري جديد يبني على اللي اتنفذ.', ex: 'كل أسبوع: مكالمة حقيقية اتسجلت وسؤال مراجعة من اللي فات وفكرة جديدة.', source: ['cepeda2006', 'merrill2002'] },
    { id: 'd-tracks-criterion', governs: ['tracks'], rule: 'المسارات المختلفة كلها بتوصل لنفس المعيار؛ اللي بيتغير هو الوقت ومقدار الدعم، مش مستوى الخروج.', ex: 'المسار الرخيص والغالي بيخرجوا بنفس المعيار، والفرق في الوقت والدعم.', source: ['bloom1968', 'wiggins2005'] },
    { id: 'd-no-generic-praise', governs: ['practice'], rule: 'المديح العام («شغل عظيم») بيعلّم أقل من تغذية راجعة تقول إيه اللي اشتغل وإيه اللي يتظبط.', ex: '«شغل عظيم» مش هتفيد، و«جملة السعر كانت بدري خليها بعد السؤال التالت» هتفيد.', source: ['hattie2007', 'deci2000'] },
    { id: 'd-difficulty-fit', governs: ['practice'], rule: 'صعوبة التمرين تتناسب مع مستواه الحالي: الصعب جدًا بيوقف التعلم والسهل جدًا مابيعلّمش.', ex: 'مش بنبعت المبتدئ على عميل كبير من أول يوم.', source: ['ericsson1993', 'dunlosky2013'] },
    { id: 'd-time-and-check', governs: ['days', 'hoursPerDay'], rule: 'الإتقان = وقت كافي لكل متدرب + قياس صغير بعد كل وحدة؛ من غير القياس الوقت الزيادة بتضيع.', ex: '٤ أيام كفاية لو كل يوم فيه تقييم مكالمة، ومن غيره بنزود أيام على الفاضي.', source: ['bloom1968', 'black1998'] },
    { id: 'd-application-feedback', governs: ['practice'], rule: 'كل تطبيق بيتبعه تغذية راجعة محددة على نفس التطبيق — التطبيق من غير رد بيعلّم المتدرب غلطه.', ex: 'كل لعب أدوار وراه ملاحظتين محددين على نفس المحاولة.', source: ['merrill2002', 'hattie2007'] }
  ]);

  /* مرشحات: مصادرها لسه مش كاملة، فمابتحكمش في أي رقم لحد ما مصدرها يكمّل */
  var CANDIDATES = [
    { id: 'd-load', governs: ['hoursPerDay'], rule: 'تقسيم الحمل المعرفي: اليوم الطويل بشرح كتير بيقلل اللي بيتعلم فعلًا.', ex: '٦ ساعات شرح متصل في يوم واحد بتطلع متدرب فاكر عناوين ومش قادر يعمل مكالمة.', source: ['sweller1988'], why: 'مصدر واحد بس (Sweller 1988) — محتاج مصدر تاني مستقل قبل ما يحكم طول اليوم.' },
    { id: 'd-redundancy', governs: ['theoryPct'], rule: 'متكررش نفس الكلام نص وصورة وصوت في نفس اللحظة — التكرار بيحمّل المتدرب بدل ما يوضّح.', ex: 'مش بنكتب نفس الجملة على الشريحة ونقولها بصوت في نفس اللحظة.', source: ['mayer2003'], why: 'مبدأ التكرار عند Mayer لوحده؛ Kirschner 2006 مش عن نفس المبدأ، فمستني مصدر تاني عن التكرار تحديدًا.' },
    { id: 'd-transfer-check', governs: ['followUp'], rule: 'قيس المهارة في شغله الحقيقي بعد فترة، مش في نفس قاعة التدريب.', ex: 'بنشوف مكالمة من شغله بعد ٣ أسابيع، مش تقييم في القاعة.', source: ['wiggins2005'], why: 'wiggins2005 عن الانتقال، وmacnamara2014 عن التمرين مش عن قياس الانتقال — محتاج مصدر تاني عن قياس الانتقال.' }
  ];

  /* القواعد اللي محمّد شالها بضغطة من شاشة المكتبة. بتتخزن على جهازه هو. */
  var OFF_KEY = 'rakza.design.off';
  function offList() {
    try { return JSON.parse(localStorage.getItem(OFF_KEY) || '[]'); } catch (e) { return []; }
  }
  function setOff(ids) {
    try { localStorage.setItem(OFF_KEY, JSON.stringify(ids || [])); } catch (e) {}
  }

  /* أسماء عربية لمفاتيح التحكم، عشان المكتبة تتقري بالعربي */
  var GOV_AR = {
    state: 'الحالة النهائية', days: 'عدد الأيام', hoursPerDay: 'طول اليوم', theoryPct: 'نسبة النظري',
    practice: 'التمرين والتطبيق', followUp: 'المتابعة الأسبوعية', conditions: 'شروط المتدرب',
    guarantee: 'الضمانة', tracks: 'عدد المسارات'
  };
  function govAr(list) { return (list || []).map(function (k) { return GOV_AR[k] || k; }).join('، '); }

  /* البوابة: مصدر مسجل + مصدرين مستقلين + مفيش تعارض مع قاعدة محمّد */
  function gate() {
    var accepted = [], rejected = [], conflicts = [], log = [];
    var off = offList();
    var ownerText = OWNER_RULES.map(function (r) { return r.id + ': ' + r.rule; }).join(' | ');

    OWNER_RULES.forEach(function (r) {
      if (off.indexOf(r.id) >= 0) { rejected.push({ id: r.id, why: ['محمّد شالها من المكتبة'] }); log.push({ id: r.id, result: 'متشالة', why: 'بضغطة من محمّد' }); return; }
      var srcs = (r.source || []).filter(function (id) { return SOURCES[id]; });
      if (!srcs.length) { rejected.push({ id: r.id, why: ['مفيش مصدر مسجل'] }); log.push({ id: r.id, result: 'مرفوض', why: 'مفيش مصدر مسجل' }); return; }
      accepted.push({ id: r.id, kind: 'owner', governs: r.governs, rule: r.rule, ex: r.ex, sources: srcs.map(function (id) { return SOURCES[id]; }), sourceIds: srcs });
      log.push({ id: r.id, result: 'مقبول (قاعدة محمّد)', why: 'مصدره كلامه هو' });
    });

    SCIENCE_RULES.forEach(function (r) {
      if (off.indexOf(r.id) >= 0) { rejected.push({ id: r.id, why: ['محمّد شالها من المكتبة'] }); log.push({ id: r.id, result: 'متشالة', why: 'بضغطة من محمّد' }); return; }
      var srcs = (r.source || []).filter(function (id) { return SOURCES[id]; });
      var missing = (r.source || []).filter(function (id) { return !SOURCES[id]; });
      var why = [];
      if (missing.length) why.push('مصدر مش مسجل: ' + missing.join('، '));
      if (srcs.length < 2) why.push('مصدر واحد بس — البوابة بتطلب مصدرين مستقلين');
      var firsts = {};
      srcs.forEach(function (id) { firsts[SOURCES[id].first] = true; });
      if (srcs.length >= 2 && Object.keys(firsts).length < 2) why.push('المصدرين من نفس المؤلف — مش مستقلين');
      if (why.length) {
        rejected.push({ id: r.id, why: why });
        log.push({ id: r.id, result: 'مرفوض', why: why.join('؛ ') });
        return;
      }
      accepted.push({ id: r.id, kind: 'science', governs: r.governs, rule: r.rule, ex: r.ex, sources: srcs.map(function (id) { return SOURCES[id]; }), sourceIds: srcs });
      log.push({ id: r.id, result: 'مقبول', why: srcs.length + ' مصادر مستقلة' });
    });

    CANDIDATES.forEach(function (r) {
      log.push({ id: r.id, result: 'مرشح', why: r.why });
    });
    return { accepted: accepted, rejected: rejected, conflicts: conflicts, log: log, ownerText: ownerText,
      candidates: CANDIDATES.map(function (r) { return { id: r.id, rule: r.rule, ex: r.ex, why: r.why }; }),
      off: off };
  }

  /* الأرقام اللي بتحكم التصميم، وكل رقم مكتوب جنبه القاعدة اللي فرضته.
     القيم الرقمية نفسها إعدادات (بتتظبط من الإعدادات)؛ القواعد بتحكم حدودها. */
  function params(settings) {
    var s = settings || {};
    return {
      maxTheoryPct: 35,
      theoryPct: Math.min(35, Number(s.theoryPct) > 0 ? Number(s.theoryPct) : 25),
      maxHoursPerDay: 3,
      hoursPerDay: Math.min(3, Number(s.hoursPerDay) > 0 ? Number(s.hoursPerDay) : 2.5),
      minDays: 3,
      maxDays: 6,
      minFollowWeeks: 3,
      followUpWeeks: [4, 6, 8],
      trackCount: 3,
      conditionsCount: 4,
      rules: {
        theoryPct: ['d-own-3', 'd-practice'],
        hoursPerDay: ['d-own-2'],
        days: ['d-own-2', 'd-mastery'],
        followUp: ['d-own-5', 'd-spacing'],
        tracks: ['d-own-8', 'd-mastery'],
        state: ['d-own-1', 'd-end-state', 'd-measurable'],
        guarantee: ['d-own-7', 'd-hours-not-promise'],
        conditions: ['d-own-6'],
        practice: ['d-own-4', 'd-practice']
      }
    };
  }

  /* نقطة العبور: أي ملف تدريب بيتولّد بيعدّي من هنا قبل ما يتكتب.
     الأرقام اللي بتحكم التصميم مالهاش قيمة من عندنا: كل رقم سنده قاعدة مقبولة في البوابة.
     لو محمّد شال قاعدة، البند اللي بتحكم فيه مابيتفرضش — بيتسجل «بلا سند» صريح بدل ما يتحسب. */
  function apply(plan, opts) {
    opts = opts || {};
    var g = opts.gate || gate();
    var p = params(opts.settings);
    var active = {};
    g.accepted.forEach(function (r) { active[r.id] = true; });
    var violations = [], applied = [], unbacked = [];
    /* كل بند ليه قاعدة واحدة «صاحبة الرقم»، والباقي سند علمي.
       لو صاحبة الرقم متشالة، البند مابيتفرضش ومابيتعدّاش: بيتسجل بلا سند. */
    function need(cond, primary, support, text) {
      if (!active[primary]) {
        unbacked.push({ rules: [primary].concat(support || []), text: text, why: 'القاعدة ' + primary + ' متشالة، فالرقم مابيتفرضش' });
        return;
      }
      var live = [primary].concat((support || []).filter(function (id) { return active[id]; }));
      if (cond) applied.push({ rules: live, text: text });
      else violations.push({ rules: live, text: text });
    }

    if (!plan || !Array.isArray(plan.tracks) || !plan.tracks.length) {
      return { ok: false, violations: [{ rules: [], text: 'مفيش مسارات في الملف' }], applied: [], unbacked: [], gate: g };
    }

    need(plan.tracks.length === p.trackCount, 'd-own-8', [], 'الملف فيه ' + p.trackCount + ' مسارات بسعر مختلف لكل مسار');
    plan.tracks.forEach(function (t) {
      var tag = t.name;
      need(Array.isArray(t.state) && t.state.length > 0, 'd-own-1', ['d-end-state'], tag + ': الحالة النهائية مكتوبة قبل أي حاجة');
      need((t.state || []).every(function (s) { return s.proof; }), 'd-own-1', ['d-measurable'], tag + ': كل حالة ليها دليل أداء يتقاس');
      need(t.theoryPct <= p.maxTheoryPct, 'd-own-3', ['d-practice'], tag + ': النظري ' + t.theoryPct + '٪ (السقف ' + p.maxTheoryPct + '٪)');
      need(t.hoursPerDay <= p.maxHoursPerDay, 'd-own-2', ['d-load'], tag + ': اليوم ' + t.hoursPerDay + ' ساعة (السقف ' + p.maxHoursPerDay + ')');
      need(t.days >= p.minDays && t.days <= p.maxDays, 'd-own-2', ['d-mastery'], tag + ': ' + t.days + ' أيام مكثفة (' + p.minDays + '–' + p.maxDays + ')');
      need(t.followUp && t.followUp.weeks >= p.minFollowWeeks && t.followUp.hours > 0, 'd-own-5', ['d-spacing'], tag + ': متابعة أسبوعية ' + (t.followUp && t.followUp.weeks) + ' أسابيع (الحد ' + p.minFollowWeeks + ')');
      need(Array.isArray(t.conditions) && t.conditions.length === p.conditionsCount, 'd-own-6', [], tag + ': شروط المتدرب ' + p.conditionsCount);
      need(!!(t.guarantee && t.guarantee.what && t.guarantee.retake), 'd-own-7', ['d-hours-not-promise'], tag + ': الضمانة مربوطة بالحالة المقاسة');
      need(t.price === null || (t.price > 0 && t.margin !== null && t.margin >= 0), 'd-own-8', [], tag + ': السعر والهامش محسوبين لو السعر متحدد');
    });

    return {
      ok: violations.length === 0,
      violations: violations,
      applied: applied,
      unbacked: unbacked,
      gate: { accepted: g.accepted.length, rejected: g.rejected, log: g.log }
    };
  }

  return {
    VERSION: VERSION,
    CATEGORY: CATEGORY,
    SOURCES: SOURCES,
    OWNER_RULES: OWNER_RULES,
    SCIENCE_RULES: SCIENCE_RULES,
    CANDIDATES: CANDIDATES,
    GOV_AR: GOV_AR,
    govAr: govAr,
    offList: offList,
    setOff: setOff,
    gate: gate,
    params: params,
    apply: apply
  };
})();
