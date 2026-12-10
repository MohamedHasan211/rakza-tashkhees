/* library.js — مكتبات الأداة: علم السؤال، التسويق العصبي، الأعصاب، والقياسات حسب نوع العميل.
   كل قاعدة مربوطة بمصدر منشور. الأداة بتطبّق المبدأ، مش بتقتبس نصه. */
window.RakzaLib = (function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   *  المصادر
   * ------------------------------------------------------------------ */
  var SOURCES = {
    voice2026: { a: 'محمد حسن', y: 2026, t: 'مراجعة صياغة أسئلة الفورم', p: 'فويس نوت 90787203 و 90790817، ١٠ ديسمبر ٢٠٢٦' },
    rackham1988: { a: 'Neil Rackham', y: 1988, t: 'SPIN Selling', p: 'McGraw-Hill' },
    kahneman2011: { a: 'Daniel Kahneman', y: 2011, t: 'Thinking, Fast and Slow', p: 'Farrar, Straus and Giroux' },
    tk1974: { a: 'Amos Tversky & Daniel Kahneman', y: 1974, t: 'Judgment under Uncertainty: Heuristics and Biases', p: 'Science 185(4157), 1124–1131' },
    tk1979: { a: 'Daniel Kahneman & Amos Tversky', y: 1979, t: 'Prospect Theory: An Analysis of Decision under Risk', p: 'Econometrica 47(2), 263–291' },
    tk1981: { a: 'Amos Tversky & Daniel Kahneman', y: 1981, t: 'The Framing of Decisions and the Psychology of Choice', p: 'Science 211(4481), 453–458' },
    tourangeau2000: { a: 'Roger Tourangeau, Lance Rips & Kenneth Rasinski', y: 2000, t: 'The Psychology of Survey Response', p: 'Cambridge University Press' },
    krosnick2010: { a: 'Jon Krosnick & Stanley Presser', y: 2010, t: 'Question and Questionnaire Design', p: 'Handbook of Survey Research, 2nd ed.' },
    schwarz1999: { a: 'Norbert Schwarz', y: 1999, t: 'Self-Reports: How the Questions Shape the Answers', p: 'American Psychologist 54(2), 93–105' },
    nisbett1977: { a: 'Richard Nisbett & Timothy Wilson', y: 1977, t: 'Telling More Than We Can Know: Verbal Reports on Mental Processes', p: 'Psychological Review 84(3), 231–259' },
    flanagan1954: { a: 'John Flanagan', y: 1954, t: 'The Critical Incident Technique', p: 'Psychological Bulletin 51(4), 327–358' },
    reynolds1988: { a: 'Thomas Reynolds & Jonathan Gutman', y: 1988, t: 'Laddering Theory, Method, Analysis, and Interpretation', p: 'Journal of Advertising Research 28(1), 11–31' },
    zaltman1995: { a: 'Gerald Zaltman & Robin Coulter', y: 1995, t: 'Seeing the Voice of the Customer: Metaphor-based Advertising Research', p: 'Journal of Advertising Research 35(4), 35–51' },
    zaltman2003: { a: 'Gerald Zaltman', y: 2003, t: 'How Customers Think: Essential Insights into the Mind of the Market', p: 'Harvard Business School Press' },
    aron1997: { a: 'Arthur Aron, Edward Melinat, Elaine Aron, Robert Vallone & Renee Bator', y: 1997, t: 'The Experimental Generation of Interpersonal Closeness', p: 'Personality and Social Psychology Bulletin 23(4), 363–377' },
    freedman1966: { a: 'Jonathan Freedman & Scott Fraser', y: 1966, t: 'Compliance without Pressure: The Foot-in-the-Door Technique', p: 'Journal of Personality and Social Psychology 4(3), 195–202' },
    cialdini1984: { a: 'Robert Cialdini', y: 1984, t: 'Influence: The Psychology of Persuasion', p: 'William Morrow' },
    deci2000: { a: 'Edward Deci & Richard Ryan', y: 2000, t: 'The "What" and "Why" of Goal Pursuits: Self-Determination Theory', p: 'Psychological Inquiry 11(4), 227–268' },
    sweller1988: { a: 'John Sweller', y: 1988, t: 'Cognitive Load During Problem Solving', p: 'Cognitive Science 12(2), 257–285' },
    miller1956: { a: 'George Miller', y: 1956, t: 'The Magical Number Seven, Plus or Minus Two', p: 'Psychological Review 63(2), 81–97' },
    hick1952: { a: 'William Hick', y: 1952, t: 'On the Rate of Gain of Information', p: 'Quarterly Journal of Experimental Psychology 4(1), 11–26' },
    iyengar2000: { a: 'Sheena Iyengar & Mark Lepper', y: 2000, t: 'When Choice is Demotivating', p: 'Journal of Personality and Social Psychology 79(6), 995–1006' },
    loewenstein1994: { a: 'George Loewenstein', y: 1994, t: 'The Psychology of Curiosity', p: 'Psychological Bulletin 116(1), 75–98' },
    kang2009: { a: 'Min Jeong Kang et al.', y: 2009, t: 'The Wick in the Candle of Learning: Epistemic Curiosity', p: 'Psychological Science 20(8), 963–973' },
    green2000: { a: 'Melanie Green & Timothy Brock', y: 2000, t: 'The Role of Transportation in the Persuasiveness of Public Narratives', p: 'Journal of Personality and Social Psychology 79(5), 701–721' },
    crowne1960: { a: 'Douglas Crowne & David Marlowe', y: 1960, t: 'A New Scale of Social Desirability Independent of Psychopathology', p: 'Journal of Consulting Psychology 24(4), 349–354' },
    damasio1994: { a: 'Antonio Damasio', y: 1994, t: "Descartes' Error: Emotion, Reason, and the Human Brain", p: 'Putnam' },
    revilla2014: { a: 'Melanie Revilla, Willem Saris & Jon Krosnick', y: 2014, t: 'Choosing the Number of Categories in Agree–Disagree Scales', p: 'Sociological Methods & Research 43(1), 73–97' },
    jourard1971: { a: 'Sidney Jourard', y: 1971, t: 'Self-Disclosure: An Experimental Analysis of the Transparent Self', p: 'Wiley' },
    jordan2012: { a: 'Jason Jordan & Michelle Vazzana', y: 2012, t: 'Cracking the Sales Management Code', p: 'McGraw-Hill' },
    dixon2011: { a: 'Matthew Dixon & Brent Adamson', y: 2011, t: 'The Challenger Sale', p: 'Portfolio / Penguin' },
    pashler2008: { a: 'Harold Pashler, Mark McDaniel, Doug Rohrer & Robert Bjork', y: 2008, t: 'Learning Styles: Concepts and Evidence', p: 'Psychological Science in the Public Interest 9(3), 105–119' },
    roediger2006: { a: 'Henry Roediger & Jeffrey Karpicke', y: 2006, t: 'Test-Enhanced Learning: Taking Memory Tests Improves Long-Term Retention', p: 'Psychological Science 17(3), 249–255' },
    cepeda2006: { a: 'Nicholas Cepeda, Harold Pashler, Edward Vul, John Wixted & Doug Rohrer', y: 2006, t: 'Distributed Practice in Verbal Recall Tasks', p: 'Psychological Bulletin 132(3), 354–380' },
    ericsson1993: { a: 'Anders Ericsson, Ralf Krampe & Clemens Tesch-Römer', y: 1993, t: 'The Role of Deliberate Practice in the Acquisition of Expert Performance', p: 'Psychological Review 100(3), 363–406' },
    locke2002: { a: 'Edwin Locke & Gary Latham', y: 2002, t: 'Building a Practically Useful Theory of Goal Setting and Task Motivation', p: 'American Psychologist 57(9), 705–717' },
    bandura1977: { a: 'Albert Bandura', y: 1977, t: 'Self-efficacy: Toward a Unifying Theory of Behavioral Change', p: 'Psychological Review 84(2), 191–215' },
    kluger1996: { a: 'Avraham Kluger & Angelo DeNisi', y: 1996, t: 'The Effects of Feedback Interventions on Performance', p: 'Psychological Bulletin 119(2), 254–284' },
    hattie2007: { a: 'John Hattie & Helen Timperley', y: 2007, t: 'The Power of Feedback', p: 'Review of Educational Research 77(1), 81–112' },
    baldwin1988: { a: 'Timothy Baldwin & J. Kevin Ford', y: 1988, t: 'Transfer of Training: A Review and Directions for Future Research', p: 'Personnel Psychology 41(1), 63–105' },
    colquitt2000: { a: 'Jason Colquitt, Jeffrey LePine & Raymond Noe', y: 2000, t: 'Toward an Integrative Theory of Training Motivation', p: 'Journal of Applied Psychology 85(5), 678–707' },
    kirkpatrick2006: { a: 'Donald Kirkpatrick & James Kirkpatrick', y: 2006, t: 'Evaluating Training Programs: The Four Levels', p: 'Berrett-Koehler' },
    johnson1999: { a: 'David Johnson & Roger Johnson', y: 1999, t: 'Learning Together and Alone', p: 'Allyn & Bacon' },
    kalyuga2003: { a: 'Slava Kalyuga, Paul Ayres, Paul Chandler & John Sweller', y: 2003, t: 'The Expertise Reversal Effect', p: 'Educational Psychologist 38(1), 23–31' },
    roenneberg2012: { a: 'Till Roenneberg', y: 2012, t: 'Internal Time: Chronotypes, Social Jet Lag, and Why You Are So Tired', p: 'Harvard University Press' },
    vygotsky1978: { a: 'Lev Vygotsky', y: 1978, t: 'Mind in Society', p: 'Harvard University Press' },
    dweck2006: { a: 'Carol Dweck', y: 2006, t: 'Mindset: The New Psychology of Success', p: 'Random House' }
  };

  function src(id) {
    var s = SOURCES[id];
    if (!s) return '';
    return s.a + ' (' + s.y + '). ' + s.t + '. ' + s.p + '.';
  }

  /* ------------------------------------------------------------------ *
   *  علم السؤال: قواعد قابلة للاختبار
   * ------------------------------------------------------------------ */
  /* ------------------------------------------------------------------ *
   *  قاعدة «الكلام العادي»: السؤال بصيغة اللي بيقوله حد، مش صيغة استمارة
   *  المصدر: تصحيح محمد حسن، فويس نوت 90787203 و 90790817 — ١٠ ديسمبر ٢٠٢٦
   * ------------------------------------------------------------------ */
  var FORM_MARKS = /يرجى|يُرجى|الرجاء|رجاءً|ارجو|أرجو|قم ب|قم بـ|قم بت|قم بال|إلى أي مدى|الى اي مدى|ما مدى|مدى رضاك|قيّم|قيم نفسك|حدد |اذكر |اختر |من فضلك|استبيان|درجة |مستوى مهارتك|صف لنا|وضّح|بيّن |هل تعتبر|هل ترى/;
  var SPEECH_FIX = [
    [/يرجى تحديد|يُرجى تحديد|الرجاء تحديد|قم بتحديد|حدد /g, 'قول لي '],
    [/يرجى|يُرجى|الرجاء|رجاءً|أرجو|ارجو|من فضلك/g, ''],
    [/قم بكتابة|قم بذكر|قم بإدخال/g, 'اكتب '],
    [/إلى أي مدى|الى اي مدى|ما مدى|ما هو مدى/g, 'قد إيه '],
    [/قيّم نفسك في|قيم نفسك في/g, 'لو حسبتها بنفسك، إيه الرقم في'],
    [/قيّم|قيم نفسك/g, 'احسب'],
    [/هل تعتبر أن|هل ترى أن/g, 'في رأيك'],
    [/درجة رضاك عن/g, 'رضاك عن'],
    [/استبيان/g, 'كلام'],
    [/\s+/g, ' ']
  ];
  function spokenFix(text) {
    var t = String(text || '');
    var before = t;
    SPEECH_FIX.forEach(function (pair) { t = t.replace(pair[0], pair[1]); });
    t = t.replace(/^\s+|\s+$/g, '').replace(/\s+([؟?])/g, '$1');
    return { text: t, changed: t !== before, ok: !FORM_MARKS.test(t) && t.length > 0 };
  }
  /* تمرير أي قائمة أسئلة على القاعدة: يتصلح اللي يتصلح، ويترفض اللي مش بيتصلح */
  function speakPass(list) {
    var scanned = 0, rephrased = 0, rejected = 0, flagged = 0, log = [], kept = [];
    (list || []).forEach(function (q) {
      scanned++;
      var key = (typeof q === 'string') ? null : (q.q !== undefined ? 'q' : 'label');
      var text = (typeof q === 'string') ? q : String(q[key] || '');
      if (!FORM_MARKS.test(text)) { kept.push(q); return; }
      flagged++;
      var fix = spokenFix(text);
      if (fix.ok) {
        if (key) q[key] = fix.text; else q = fix.text;
        rephrased++; kept.push(q);
        log.push({ from: text, to: fix.text, action: 'rephrased' });
      } else {
        rejected++;
        log.push({ from: text, to: '', action: 'rejected', why: 'لسه فيها صيغة استمارة بعد المحاولة' });
      }
    });
    return { list: kept, scanned: scanned, flagged: flagged, rephrased: rephrased, rejected: rejected, log: log,
      line: 'قاعدة «كلام عادي مش استمارة»: اتفحص ' + scanned + ' — وقع ' + flagged + ' — اتعادت صياغته ' + rephrased + ' — اترفض ' + rejected };
  }

  var CRAFT = [
    {
      id: 'spoken', name: 'بصيغة اللي بيقوله حد، مش صيغة استمارة', sev: 3, source: 'voice2026',
      rule: 'السؤال يتكتب بصيغة حد بيتكلم بيها فعلًا، مش صيغة استمارة. لو الجملة مش حاجة واحد يقولها في كلامه العادي، تترفض أو تتعاد صياغتها.',
      hint: 'اقراها بصوت عالي. لو مش حاجة تقولها لصاحبك، اكتبها تاني بالكلام اللي بيقوله.',
      bad: 'يرجى تحديد درجة رضاك عن مستوى المتابعة', good: 'إيه اللي بيحصل بعد ما تبعت عرض السعر؟',
      test: function (t) { return FORM_MARKS.test(String(t || '')); }
    },
    {
      id: 'double_barreled', name: 'سؤال واحد في كل مرة', sev: 3, source: 'tourangeau2000',
      rule: 'السؤال اللي فيه سؤالين بيتجاوب على واحد ويسيب التاني، والإجابة بتبقى بلا معنى.',
      hint: 'قسّمه لسؤالين، أو اختار الأهم.',
      bad: 'عدد الفريق كام، ومستواهم إيه؟', good: 'عدد فريق البيع كام؟',
      test: function (t) {
        var marks = (t.match(/[؟?]/g) || []).length;
        var qs = ['ايه', 'إيه', 'كام', 'ازاي', 'إزاي', 'مين', 'ليه', 'امتي', 'إمتي', 'فين'];
        var norm = t.replace(/[أإآ]/g, 'ا');
        var hits = 0;
        qs.forEach(function (q) { var nq = q.replace(/[أإآ]/g, 'ا'); if (norm.indexOf(nq) !== -1) hits++; });
        return marks > 1 || hits >= 2;
      }
    },
    {
      id: 'leading', name: 'مش سؤال موجّه', sev: 3, source: 'krosnick2010',
      rule: 'السؤال الموجّه بيقول للعميل الإجابة اللي إنت عايزها، فبيوافقك عشان يخلص.',
      hint: 'شيل الجزء اللي بيقترح الإجابة، واسأل بشكل محايد.',
      bad: 'أكيد المتابعة بعد عرض السعر ضعيفة، صح؟', good: 'إيه اللي بيحصل بعد ما تبعت عرض السعر؟',
      test: function (t) { return /مش كده|مش صح|طبعا|طبعاً|أكيد|اكيد|مش المفروض|مش بتفتكر|صح؟/.test(t); }
    },
    {
      id: 'absolutes', name: 'مفيش كلمات مطلقة', sev: 2, source: 'tourangeau2000',
      rule: 'كلمات زي «دايماً» و«أبداً» بتخلي الإجابة صعب، والعميل بيختار «أحياناً» وخلاص.',
      hint: 'اسأل عن فترة محددة بدل المطلق.',
      bad: 'بتتابع كل العملاء دايماً؟', good: 'من آخر ١٠ عملاء، كام واحد كلمته تاني بعد عرض السعر؟',
      test: function (t) { return /دايما|دائماً|ابدا|أبداً|مستحيل|عمرك ما|كل مرة/.test(t); }
    },
    {
      id: 'jargon', name: 'كلام العميل مش كلام الكتب', sev: 2, source: 'krosnick2010',
      rule: 'المصطلح الإنجليزي أو التسويقي بيخلي العميل يجاوب على حاجة تانية غير اللي إنت قصدها.',
      hint: 'استبدله بالكلام اللي بيقوله هو.',
      bad: 'الـ conversion rate و الـ pipeline عاملين إيه؟', good: 'من كل ١٠ بيسألوا، كم واحد بيدفع؟',
      test: function (t) { return /KPI|ROI|CAC|pipeline|CRM|lead|conversion|quota|forecast/i.test(t); }
    },
    {
      id: 'too_long', name: 'سؤال قصير', sev: 2, source: 'kahneman2011',
      rule: 'السؤال الطويل بيحمّل الذاكرة العاملة، والعميل بيجاوب على آخر جزء بس.',
      hint: 'اختصر لـ ٢٠ كلمة أو أقل.',
      bad: 'عايز أعرف بالتفصيل إيه اللي بيحصل في كل مرحلة من مراحل البيع من أول ما العميل يسأل لحد ما يدفع وأي حد بيعمل إيه في كل مرحلة',
      good: 'امشي معايا في آخر صفقة: إيه اللي حصل خطوة خطوة؟',
      test: function (t) { return t.split(/\s+/).length > 20; }
    },
    {
      id: 'no_episode', name: 'اسأل عن واقعة، مش عن رأي', sev: 3, source: 'flanagan1954',
      rule: 'المواقف اللي حصلت فعلاً بتطلع تفاصيل، والكلام العام بيطلع كلام عام.',
      hint: 'ابدأ بـ «آخر مرة» أو «امشي معايا في آخر صفقة».',
      bad: 'إيه أكبر مشكلة في البيع؟', good: 'آخر صفقة كبيرة خسرتوها: إيه اللي حصل بالترتيب؟',
      test: function (t) {
        var behavior = /بيع|بيبيع|عميل|عملاء|صفقه|صفقات|متابعه|مندوب/.test(t);
        var anchor = /اخر|آخر|مرة|مثال|احكي|امشي معايا|امثله|أمثلة/.test(t);
        return behavior && !anchor;
      }
    },
    {
      id: 'hypothetical', name: 'بلاش «لو» في السلوك', sev: 2, source: 'nisbett1977',
      rule: 'الناس بتتوقع سلوكها غلط. السؤال عن موقف حصل أدق من «هتعمل إيه لو».',
      hint: 'حوّله لموقف حصل.',
      bad: 'لو العميل قال غالي، هتعمل إيه؟', good: 'آخر مرة العميل قال غالي: إيه اللي قلته بالحرف؟',
      test: function (t) { return /هتعمل (ايه|إيه)|هتتصرف|هتقول (ايه|إيه)/.test(t); }
    },
    {
      id: 'why_question', name: 'بلاش «ليه» في السلوك', sev: 2, source: 'nisbett1977',
      rule: 'لما تسأل «ليه عملت كده»، الناس بتخترع سبب مقنع مش بالضرورة حقيقي.',
      hint: 'اسأل «إيه اللي حصل بعدها» بدل «ليه».',
      bad: 'ليه المندوب بيسيب العميل؟', good: 'بعد عرض السعر، المندوب بيعمل إيه بعدها؟',
      test: function (t) { return /(^|\s)ليه(\s|$|\?)/.test(t); }
    },
    {
      id: 'double_negative', name: 'مفيش نفي مزدوج', sev: 2, source: 'tourangeau2000',
      rule: 'النفي المزدوج بيلخبط، والعميل بيجاوب عكس اللي يقصده.',
      hint: 'اسأل بالإيجاب.',
      bad: 'مش مش بتعمل متابعة؟', good: 'بتعمل متابعة بعد عرض السعر إمتى؟',
      test: function (t) { return /مش مش|مش مفيش|مافيش مش/.test(t); }
    },
    {
      id: 'no_unit', name: 'كل رقم له وحدة ووقت', sev: 2, source: 'tourangeau2000',
      rule: '«كام» من غير وحدة ولا فترة بتطلع رقم مالوش معنى.',
      hint: 'حدد الوحدة والفترة (جنيه في الشهر، عدد في الأسبوع).',
      bad: 'المبيعات كام؟', good: 'مبيعات الشهر اللي فات كام جنيه؟',
      test: function (t) {
        if (/رقم كام|كام فيهم|كام واحد فيهم/.test(t)) return false;   // سؤال ترتيب، مقياسه ١–١٠ جوّه السؤال
        if (!/كام|كم /.test(t)) return false;
        return !/جنيه|شهر|سنه|سنة|يوم|اسبوع|أسبوع|ساعه|ساعة|مرة|عميل|صفقه|صفقة|%|٪|في المية/.test(t);
      }
    },
    {
      id: 'yes_no_complex', name: 'السؤال المعقد مش نعم/لا', sev: 2, source: 'krosnick2010',
      rule: 'سؤال مركب بإجابة نعم/لا بيخلي العميل يوافق ويخلص (satisficing).',
      hint: 'افتح الإجابة بدل ما تقفلها.',
      bad: 'هل بتعملوا متابعة منظمة مع كل العملاء بعد عرض السعر وبتقيسوا نتيجتها؟', good: 'إيه اللي بيحصل بعد عرض السعر؟',
      test: function (t) { return /^هل /.test(t) && t.split(/\s+/).length > 8; }
    },
    {
      id: 'social_desirability', name: 'بلاش سؤال بيحكم على الشخص', sev: 3, source: 'crowne1960',
      rule: 'لو السؤال بيحكم، العميل بيجاوب اللي يخليه شكله كويس مش اللي حصل.',
      hint: 'طبّع الإجابة واطلب واقعة.',
      bad: 'بتشتغل بضمير مع العملاء؟', good: 'آخر عميل زعل من حاجة: إيه اللي حصل؟',
      test: function (t) { return /بضمير|بامانه|بأمانة|شاطر|محترف|بتشتغل كويس|ممتاز/.test(t); }
    },
    {
      id: 'unbounded_recall', name: 'فترة تذكّر محددة', sev: 2, source: 'tk1974',
      rule: '«في الغالب» و«عادة» بيفتحوا باب التخمين. الفترة المحددة بتقلل التقدير العشوائي.',
      hint: 'حدد الفترة: آخر ٣٠ يوم، آخر ١٠ عملاء.',
      bad: 'في الغالب بتخسروا كام صفقة؟', good: 'في آخر ٣٠ يوم، كام صفقة خسرتوها؟',
      test: function (t) { return /في الغالب|عادة|بالعادة/.test(t); }
    },
    {
      id: 'options_overload', name: 'اختيارات أقل', sev: 2, source: 'iyengar2000',
      rule: 'الاختيارات الكتير بتوقف القرار. ٥–٧ كافية.',
      hint: 'قلل الاختيارات أو لمّها في مجموعات.',
      bad: '١٥ اختيار في سؤال واحد', good: '٥ اختيارات',
      test: function (t, q) { return !!(q && q.options && q.options.length > 7); }
    },
    {
      id: 'no_scale_anchor', name: 'مقياس له معنى', sev: 1, source: 'revilla2014',
      rule: '«من ١٠» من غير تعريف كل رقم بيطلع أرقام متفرقة ملهاش معنى.',
      hint: 'عرّف طرفي المقياس أو استبدله بسؤال عن واقعة.',
      bad: 'قيّم فريقك من ١٠', good: 'قيّم فريقك: ١ = مفيش متابعة خالص، ٥ = متابعة مع كل عميل',
      test: function (t) { return /من ١٠|من 1 ل|من ١ ل|قيّم|قيم من/.test(t); }
    },
    {
      id: 'no_reason', name: 'قول للعميل السؤال ده ليه', sev: 1, source: 'loewenstein1994',
      rule: 'لما العميل يعرف إجابته هتفتح إيه، فضوله بيزيد واستجابته بتتحسن.',
      hint: 'اكتب سطر «ليه بنسأل» تحت السؤال.',
      bad: 'سؤال من غير توضيح', good: 'سؤال + «بنعرف ده عشان نحدد التدريب»',
      test: function (t, q) { return !!(q && (!q.help || !q.help.trim())); }
    }
  ];

  /* ------------------------------------------------------------------ *
   *  التسويق العصبي والأعصاب: مبادئ بتتحول لطريقة سؤال
   * ------------------------------------------------------------------ */
  var NEURO = [
    { id: 'system12', name: 'نظام ١ ونظام ٢', source: 'kahneman2011', idea: 'العميل بيجاوب بسرعة وبالمزاج (نظام ١) أو ببطء وتفكير (نظام ٢). السؤال السريع البسيط بيجيب النظام ١، واللي محتاج حساب بيجيب النظام ٢.', use: 'الأسئلة الرقمية بتتحط لوحدها بعد ما العميل يبقى دخل في الموضوع، مش في أول الفورم.' },
    { id: 'loss', name: 'الخسارة بتوجع أكتر من المكسب', source: 'tk1979', idea: 'الفقدان بيحرك انتباه وذاكرة أقوى من المكسب المكافئ.', use: 'اسأل عن آخر خسارة، مش بس عن الطموح. الخسارة بتطلع تفاصيل أدق.' },
    { id: 'framing', name: 'الصياغة بتغير الإجابة', source: 'tk1981', idea: 'نفس الحقيقة بصياغتين بتطلع قرارين مختلفين.', use: 'اسأل الرقم بصياغتين: «كام بتكسب» و«كام بتخسر لما الصفقة بتفوت».' },
    { id: 'anchor', name: 'المرساة الرقمية', source: 'tk1974', idea: 'أول رقم بيسمعه العميل بيشد تقديره ناحيته.', use: 'قبل سؤال رقمي، اعرض مدى: «معظم اللي شبهكم بين ٢٠ و٨٠٪، إنتوا فين؟».' },
    { id: 'critical_incident', name: 'الواقعة الحرجة', source: 'flanagan1954', idea: 'الذاكرة للوقائع المحددة أدق بكتير من الذاكرة للتعميمات.', use: 'كل سؤال سلوكي بيبدأ بواقعة: آخر مرة، آخر صفقة، آخر عميل.' },
    { id: 'introspection', name: 'الناس مش بتعرف ليه', source: 'nisbett1977', idea: 'التقرير عن الأسباب الداخلية بيتألف بعد الحدث، مش بيتقرأ منه.', use: 'بلاش «ليه»، اسأل «إيه اللي حصل» و«إيه اللي قلته بالحرف».' },
    { id: 'response_stages', name: 'أربع مراحل لكل إجابة', source: 'tourangeau2000', idea: 'فهم السؤال، استرجاع المعلومة، الحكم عليها، بعدين الإجابة. أي مرحلة تفشل، الإجابة تفشل.', use: 'كل سؤال بيتشاف على الأربع مراحل: مفهوم؟ قابل للتذكر؟ الحكم واضح؟ الإجابة سهلة؟' },
    { id: 'satisficing', name: 'العميل بيخلص بأقل مجهود', source: 'krosnick2010', idea: 'لما السؤال يصعب، العميل بيختار أول إجابة معقولة أو يوافق على أي حاجة.', use: 'قصر الأسئلة، سهّل الاختيارات، وحدد الفترة عشان يقل التخمين.' },
    { id: 'cognitive_load', name: 'حمل الذاكرة العاملة', source: 'sweller1988', idea: 'الذهن بيشتغل على ٣–٤ عناصر في نفس الوقت. الزيادة بتبقى ضوضاء.', use: 'فكرة واحدة في السؤال، وحد أقصى ٧ اختيارات (miller1956).' },
    { id: 'hick', name: 'كل اختيار بياخد وقت', source: 'hick1952', idea: 'زمن القرار بيزيد لوغاريتمياً مع عدد الاختيارات.', use: 'اختك ٥ اختيارات بدل ٩، والاختيار المتعدد بيتقسم لمجموعات.' },
    { id: 'choice_overload', name: 'الاختيارات الكتير بتوقف', source: 'iyengar2000', idea: 'الاختيار الزائد بيقلل الإقدام على القرار.', use: 'في كل سؤال اختيار، خليها من ٣ لـ ٦.' },
    { id: 'curiosity', name: 'فجوة الفضول', source: 'loewenstein1994', idea: 'الإحساس بأن في معلومة ناقصة بيعمل توتر بيدفع للبحث عنها.', use: 'تحت كل سؤال: «بنعرف ده عشان…» — بيدي سبب للإجابة.' },
    { id: 'curiosity_reward', name: 'الفضول بيتحول لمكافأة', source: 'kang2009', idea: 'الفضول بيحفّز دوائر المكافأة وبيحسن التذكّر.', use: 'قول للعميل إيه اللي هيطلع له من الفورم في آخره.' },
    { id: 'self_disclosure', name: 'الإفصاح بيولّد إفصاح', source: 'jourard1971', idea: 'لما حد يفتح عن نفسه، الطرف التاني بيفتح بالمقابل.', use: 'إنت تبدأ: «أنا شفت الشركات اللي شبهكم بتخسر هنا» قبل ما تسأل.' },
    { id: 'closeness_ladder', name: 'تدرّج في العمق', source: 'aron1997', idea: 'الأسئلة المتدرجة من العادي للشخصي بتبني قرب أسرع من القفز للعميق.', use: 'الفورم بيبدأ بالبيانات، وبعدها التشغيل، وبعدها المشكلة والفلوس.' },
    { id: 'foot_in_door', name: 'أول سؤال سهل', source: 'freedman1966', idea: 'الموافقة على طلب صغير بتزود الاستجابة للطلب الكبير.', use: 'أول ٣ أسئلة سهلة وقصيرة، وبعدها الأسئلة التقيلة.' },
    { id: 'commitment', name: 'الالتزام بيشد الالتزام', source: 'cialdini1984', idea: 'لما حد يعلن موقف، بيميل يبقى متسق معاه.', use: 'اسأله في الأول: «إيه اللي عايز يختلف بعد التدريب؟» وارجع للجملة دي في الآخر.' },
    { id: 'autonomy', name: 'الاستقلالية بتزود الدافع', source: 'deci2000', idea: 'الإحساس بالاختيار بيزود الدافع الداخلي، والإجبار بيقلله.', use: '«مش لازم تجاوب على كل حاجة» + إمكانية التخطي في الأسئلة الحساسة.' },
    { id: 'social_desirability', name: 'الناس بتجمّل نفسها', source: 'crowne1960', idea: 'في المواقف الاجتماعية، الناس بتقرّب إجابتها من الصورة المقبولة.', use: 'طبّع الإجابة («معظم اللي شبهكم بيحصلهم كده») واسأل عن واقعة مش عن صفة.' },
    { id: 'narrative', name: 'الحكاية بتشغل الدماغ أكتر', source: 'green2000', idea: 'الاندماج في حكاية بيقلل الدفاع ويزود التصديق والتذكر.', use: 'في الفويس نوت: «احكيلي القصة من أولها»، مش «قيّم».' },
    { id: 'somatic', name: 'الإحساس بيدخل في القرار', source: 'damasio1994', idea: 'المشاعر جزء من القرار، مش طبقة فوقه.', use: 'اسأل: «لما الصفقة دي ضاعت، حسيت بإيه، وعملت إيه بعدها؟»' },
    { id: 'metaphor', name: 'المجاز بيوصل اللي الكلام المباشر بيفوته', source: 'zaltman1995', idea: 'الصور والمجازات بتطلع معاني مخفية عن التفكير المباشر.', use: 'سؤال مجازي: «لو المشكلة دي حاجة مادية، تبقى إيه؟» — اختياري وفي آخره.' },
    { id: 'laddering', name: 'السلّم: من الصفة للقيمة', source: 'reynolds1988', idea: 'السؤال المتكرر «ليه ده مهم لك؟» بيوصل من صفة المنتج للقيمة الشخصية.', use: 'في الفويس نوت الطويل: بعد كل إجابة، سؤال «وليه ده مهم؟» مرة أو مرتين.' },
    { id: 'spin', name: 'الأسئلة الأربعة في بيع الحلول', source: 'rackham1988', idea: 'أبحاث آلاف المكالمات: البائع الناجح بيسأل موقف، مشكلة، تبعة المشكلة، وقيمة الحل — بالترتيب.', use: 'ترتيب الفورم: موقف → مشكلة → تبعة → قيمة. مش مشكلة الأول.' },
    { id: 'implication', name: 'سؤال التبعة', source: 'rackham1988', idea: '«التبعة» بتخلي حجم المشكلة ظاهر للعميل بنفسه.', use: '«الصفقات اللي بتضيع دي معناها كام في السنة؟»' },
    { id: 'challenger', name: 'إعادة التأطير', source: 'dixon2011', idea: 'العميل بيقدر البائع اللي بيوريه حاجة عن شغله هو مش عن المنتج.', use: 'في الملخص: جملة واحدة بتعيد صياغة المشكلة بطريقة مختلفة عن اللي العميل شايفها.' },
    { id: 'peak_end', name: 'آخر الفورم هو اللي بيفضل', source: 'kahneman2011', idea: 'التقييم بيتأثر بأقوى لحظة وبالنهاية.', use: 'الفورم بيقفل بسؤال سهل + «إيه اللي هيحصل بعد كده».' }
  ];

  /* ------------------------------------------------------------------ *
   *  فحص سؤال / فورم
   * ------------------------------------------------------------------ */
  function auditQuestion(q) {
    var text = typeof q === 'string' ? q : (q.label || '');
    var out = [];
    CRAFT.forEach(function (rule) {
      var hit = false;
      try { hit = rule.test(text, typeof q === 'object' ? q : null); } catch (e) { hit = false; }
      if (hit) out.push({ id: rule.id, name: rule.name, severity: rule.sev, source: rule.source, sourceText: src(rule.source), hint: rule.hint, rule: rule.rule });
    });
    return out;
  }

  function auditForm(template) {
    var issues = [];
    var qi = 0;
    var total = 0;
    (template.sections || []).forEach(function (s) {
      (s.questions || []).forEach(function (q) {
        total++;
        auditQuestion(q).forEach(function (iss) {
          issues.push({ qIndex: qi, label: q.label, section: s.title, issue: iss });
        });
        qi++;
      });
    });
    // قاعدة على مستوى الفورم: الحساس في الآخر (SPIN / تدرّج)
    var first = (template.sections || [])[0];
    if (first) {
      var sensitive = (first.questions || []).filter(function (q) {
        return /مبيعات|ايراد|إيراد|فلوس|ميزانيه|ميزانية|خسر|مشكله|مشكلة|سعر/.test(q.label);
      });
      if (sensitive.length) {
        issues.push({
          qIndex: -1, label: sensitive[0].label, section: first.title,
          issue: {
            id: 'sensitive_first', name: 'الأسئلة التقيلة في الآخر', severity: 3, source: 'rackham1988',
            sourceText: src('rackham1988'), rule: 'البداية بموقف، بعدها مشكلة، بعدها تبعة. الأسئلة التقيلة في أول الفورم بتقفل العميل.',
            hint: 'انقل أسئلة الفلوس والمشكلة لقسم متأخر.'
          }
        });
      }
    }
    return { total: total, issues: issues, score: total ? Math.max(0, 100 - Math.round(issues.length / Math.max(1, total) * 100)) : 0 };
  }

  var JARGON_MAP = [
    [/conversion rate/gi, 'نسبة اللي بيدفعوا'],
    [/pipeline/gi, 'العملاء المحتملين'],
    [/lead(s)?/gi, 'عميل محتمل'],
    [/quota/gi, 'الهدف الشهري'],
    [/forecast/gi, 'توقّع المبيعات'],
    [/CRM/gi, 'ملف العملاء'],
    [/KPI/gi, 'الرقم اللي بتقيسه'],
    [/ROI/gi, 'العائد مقابل التكلفة']
  ];

  function fixQuestion(text) {
    var t = String(text || '');
    JARGON_MAP.forEach(function (pair) { t = t.replace(pair[0], pair[1]); });
    t = t.replace(/^(أكيد|اكيد|طبعا|طبعاً)\s*/i, '');
    t = t.replace(/،?\s*(صح|مش كده)\؟?$/i, '؟');
    t = t.replace(/\s+/g, ' ').trim();
    // لو فيه سؤالين: خد الأول
    var m = t.match(/^(.*?)[،,]\s*(وكام|وإيه|وايه|وإزاي|وازاي|ومين|وليه)(.*)$/);
    if (m) t = m[1].trim() + '؟';
    return t;
  }

  /* ------------------------------------------------------------------ *
   *  أنواع العملاء والقياسات
   * ------------------------------------------------------------------ */
  var TYPES = [
    {
      id: 'owner', name: 'صاحب مشروع قائم', short: 'مشروع',
      detect: ['مشروع', 'صاحب المشروع', 'المشروع بتاعي', 'شركتي', 'محلي', 'ورشته', 'مصنعه'],
      measures: [
        { id: 'm_revenue', name: 'الإيراد الشهري', how: 'إجمالي اللي داخل في آخر ٣ شهور ÷ ٣', source: 'jordan2012' },
        { id: 'm_active', name: 'عدد العملاء النشطين', how: 'عملاء اشتروا في آخر ٩٠ يوم', source: 'jordan2012' },
        { id: 'm_repeat', name: 'نسبة العملاء المتكررين', how: 'اللي اشتروا أكتر من مرة ÷ إجمالي العملاء', source: 'jordan2012' },
        { id: 'm_ticket', name: 'متوسط الفاتورة', how: 'الإيراد ÷ عدد الصفقات', source: 'jordan2012' },
        { id: 'm_capacity', name: 'سعة التسليم', how: 'أقصى عدد عملاء تقدر تخدمهم بنفس الجودة', source: null },
        { id: 'm_source', name: 'مصدر العملاء', how: 'توزيع العملاء على القنوات', source: null }
      ],
      questions: [
        'إيراد الشهر اللي فات كام جنيه؟',
        'كام عميل اشترى منك في آخر ٩٠ يوم؟',
        'من آخر ١٠ عملاء، كام واحد كان اشترى منك قبل كده؟',
        'أكبر فاتورة وأصغر فاتورة في آخر شهر كانت كام؟',
        'أقصى عدد عملاء تقدر تخدمهم في نفس الوقت من غير ما الجودة تقع؟',
        'آخر ٥ عملاء جدد جم منين؟'
      ]
    },
    {
      id: 'freelance', name: 'فريلانسر', short: 'فريلانس',
      detect: ['فريلانس', 'فريلانسر', 'شغل حر', 'مستقل', 'بشتغل لوحدي', 'أنا لوحدي'],
      measures: [
        { id: 'm_rate', name: 'سعر الساعة الفعلي', how: 'الإيراد الشهري ÷ عدد ساعات الشغل الفعلية', source: null },
        { id: 'm_concentration', name: 'تركيز العميل', how: 'دخل أكبر عميل ÷ إجمالي الدخل', source: null },
        { id: 'm_referral', name: 'نسبة الترشيحات', how: 'شغل جه بترشيح ÷ كل الشغل', source: null },
        { id: 'm_win', name: 'نسبة قبول العروض', how: 'عروض اتعملت ÷ عروض اتحولت لشغل', source: 'jordan2012' },
        { id: 'm_collection', name: 'أيام التحصيل', how: 'متوسط المدة من التسليم للفلوس', source: null },
        { id: 'm_utilization', name: 'نسبة الشغل المدفوع', how: 'ساعات مدفوعة ÷ كل الساعات', source: null }
      ],
      questions: [
        'في آخر شهر، دخلت كام جنيه من الشغل؟',
        'أكبر عميل بيمثل كام في المية من دخلك؟',
        'آخر ١٠ شغلانات، كام واحدة جت بترشيح؟',
        'آخر ٥ عروض عملتهم، كام واحد اتحول لشغل؟',
        'من التسليم للفلوس، بتستنى كام يوم في المتوسط؟',
        'كام ساعة في الأسبوع بتشتغل مدفوع عليها؟'
      ]
    },
    {
      id: 'prelaunch', name: 'موظف هيبدأ مشروع', short: 'قبل البداية',
      detect: ['هبدأ', 'هبدا', 'ناوي أبدأ', 'موظف', 'وظيفة', 'لسه مبدأتش', 'مشروع جديد'],
      measures: [
        { id: 'm_proof', name: 'دليل الطلب', how: 'عدد الناس اللي دفعوا فعلاً قبل الإطلاق', source: null },
        { id: 'm_first10', name: 'أول ١٠ عملاء', how: 'كام واحد منهم جاهز يدفع النهارده', source: null },
        { id: 'm_runway', name: 'المدى المالي', how: 'المبلغ المتاح ÷ المصاريف الشهرية', source: null },
        { id: 'm_pricetest', name: 'اختبار السعر', how: 'هل في حد دفع السعر المستهدف ولا كله تفاوض', source: null },
        { id: 'm_channel', name: 'قناة مجرّبة', how: 'قناة واحدة جابت استفسار فعلي', source: null },
        { id: 'm_time', name: 'الوقت الأسبوعي', how: 'ساعات فعلية فاضية للبيع', source: null }
      ],
      questions: [
        'كام واحد دفع لك فلوس فعلاً لحد النهارده؟',
        'من الناس اللي حواليك، كام واحد مستعد يدفع السعر اللي إنت عايزه؟',
        'المبلغ المتاح معاك يقعدك كام شهر من غير دخل؟',
        'آخر حد عرضت عليه السعر، قال إيه بالحرف؟',
        'إيه القناة الوحيدة اللي جابت لك استفسار حقيقي؟',
        'كام ساعة في الأسبوع فاضية تقدر تبيع فيها؟'
      ]
    },
    {
      id: 'small', name: 'شركة صغيرة', short: 'صغيرة',
      detect: ['شركة صغيرة', 'فريق صغير', '٦ مندوبين', 'بقالنا سنين'],
      measures: [
        { id: 'm_leads', name: 'العملاء المحتملين شهرياً', how: 'عدد الاستفسارات الجدية في الشهر', source: 'jordan2012' },
        { id: 'm_win', name: 'نسبة الفوز', how: 'صفقات مكسب ÷ صفقات اتقدمت', source: 'jordan2012' },
        { id: 'm_cycle', name: 'طول دورة البيع', how: 'متوسط الأيام من أول تواصل للدفع', source: 'jordan2012' },
        { id: 'm_deal', name: 'متوسط قيمة الصفقة', how: 'إجمالي المبيعات ÷ عدد الصفقات', source: 'jordan2012' },
        { id: 'm_per_rep', name: 'إنتاجية المندوب', how: 'المبيعات ÷ عدد المندوبين', source: 'jordan2012' },
        { id: 'm_turnover', name: 'دوران الفريق', how: 'عدد اللي مشي في السنة ÷ حجم الفريق', source: null }
      ],
      questions: [
        'في الشهر، كام استفسار جدي بيوصلكم؟',
        'من آخر ١٠ صفقات اتعرضت، كام واحدة اتدفعت؟',
        'من أول تواصل لحد الدفع، بتاخد كام يوم في المتوسط؟',
        'متوسط قيمة الصفقة كام جنيه؟',
        'كام مندوب عندكم دلوقتي، ومبيعات الشهر مقسومة عليهم كام؟',
        'كام واحد ساب الفريق في آخر سنة؟'
      ]
    },
    {
      id: 'large', name: 'شركة كبيرة', short: 'كبيرة',
      detect: ['شركة كبيرة', 'مصنع كبير', 'أكثر من ٥٠٠', '٢٠١ – ٥٠٠', 'إدارة مبيعات', 'قطاعات'],
      measures: [
        { id: 'm_coverage', name: 'تغطية المسار', how: 'قيمة الفرص المفتوحة ÷ الهدف (٣× قاعدة شائعة)', source: 'jordan2012' },
        { id: 'm_win', name: 'نسبة الفوز', how: 'مكسب ÷ (مكسب + خسارة)', source: 'jordan2012' },
        { id: 'm_cycle', name: 'طول الدورة', how: 'متوسط الأيام لكل مرحلة، مش الإجمالي بس', source: 'jordan2012' },
        { id: 'm_attainment', name: 'تحقيق الهدف', how: 'المبيعات الفعلية ÷ الهدف لكل مندوب', source: 'jordan2012' },
        { id: 'm_ramp', name: 'وقت تأهيل المندوب', how: 'شهور لحد ما المندوب يوصل للهدف', source: 'jordan2012' },
        { id: 'm_retention', name: 'الاحتفاظ والتجديد', how: 'عملاء جددوا ÷ عملاء كانوا هيخلصوا', source: null }
      ],
      questions: [
        'قيمة الفرص المفتوحة دلوقتي كام، والهدف الشهري كام؟',
        'في آخر ٢٠ فرصة اتقفلت، كام واحدة كسبتوها؟',
        'كل مرحلة في المسار بتاخد كام يوم؟',
        'كام مندوب حقق هدفه في آخر ٣ شهور؟',
        'المندوب الجديد بياخد كام شهر لحد ما يوصل لهدفه؟',
        'من العملاء اللي كانوا هيخلصوا السنة دي، كام واحد جدد؟'
      ]
    }
  ];

  var TYPE_BY_ID = {};
  TYPES.forEach(function (t) { TYPE_BY_ID[t.id] = t; });

  function classifyClient(text, answers) {
    var blob = String(text || '');
    if (answers) {
      Object.keys(answers).forEach(function (k) {
        var v = answers[k];
        blob += ' ' + (Array.isArray(v) ? v.join(' ') : String(v || ''));
      });
    }
    var scores = {};
    TYPES.forEach(function (t) {
      scores[t.id] = 0;
      t.detect.forEach(function (w) { if (blob.indexOf(w) !== -1) scores[t.id] += 2; });
    });
    // إشارات الحجم
    if (/أكثر من ٥٠٠|٢٠١ – ٥٠٠|٢٠١ - ٥٠٠/.test(blob)) scores.large += 4;
    if (/٥١ – ٢٠٠|٥١ - ٢٠٠/.test(blob)) scores.small += 3;
    if (/أقل من ١٠|١٠ – ٥٠/.test(blob)) scores.small += 2;
    if (/فريلانس|فريلانسر|بشتغل لوحدي/.test(blob)) scores.freelance += 3;
    if (/لسه هبدأ|هبدأ مشروع|ناوي أبدأ|موظف/.test(blob)) scores.prelaunch += 3;
    var best = 'owner', bestScore = -1, ties = [];
    Object.keys(scores).forEach(function (k) {
      if (scores[k] > bestScore) { bestScore = scores[k]; best = k; ties = [k]; }
      else if (scores[k] === bestScore) ties.push(k);
    });
    return {
      type: bestScore > 0 ? best : 'owner',
      confidence: bestScore <= 0 ? 'low' : (ties.length > 1 ? 'medium' : 'high'),
      scores: scores,
      alternatives: ties.filter(function (t) { return t !== best; })
    };
  }

  function measuresFor(typeId) {
    var t = TYPE_BY_ID[typeId];
    return t ? t.measures : [];
  }

  function measureQuestionsFor(typeId) {
    var t = TYPE_BY_ID[typeId];
    return t ? t.questions : [];
  }

  /* ------------------------------------------------------------------ *
   *  تشخيص المتدرب: قياسات بتوصف حد بيتعلم، مش عميل بيشتري
   * ------------------------------------------------------------------ */
  var LEARNER = [
    { id: 'style_evidence', name: 'طريقة التعلّم + دليل إنها بتشتغل', source: 'pashler2008',
      why: 'فكرة «أسلوب تعلّم» ثابت لكل واحد دليلها ضعيف. اللي بيفرق هو إيه اللي ثبت بعد التدريب، عشان كده بنسأل عن دليل مش عن تصنيف.',
      items: [
        { type: 'choice', q: 'آخر حاجة اتعلمتها وثبتت معاك، إيه شكلها؟', options: ['اتعلمتها من شغل حقيقي', 'من حد بيعلمني', 'من فيديو أو كورس', 'من قراية', 'من الغلط والتجربة'] },
        { type: 'scale', q: 'قد إيه بيفضل معاك اللي بتتعلمه بعد شهر؟', low: 'ما بيفضلش', high: 'بيفضل وبيتطبق' }
      ] },
    { id: 'past_training', name: 'تدريب سابق: إيه اللي نجح وإيه اللي فشل', source: 'baldwin1988',
      why: 'نقل أثر التدريب للشغل بيعتمد على اللي حصل بعده: دعم المدير وفرصة التطبيق.',
      items: [
        { type: 'choice', q: 'آخر تدريب أخدته، إيه اللي حصل بعده؟', options: ['طبّقت جزء كبير منه', 'طبّقت حاجات بسيطة', 'اتنسي خالص', 'ماخدتش تدريب قبل كده'] },
        { type: 'choice', q: 'أكبر سبب إن التدريب القديم مانفعش؟', options: ['مفيش وقت للتطبيق', 'المدير مش داعم', 'المحتوى بعيد عن شغلي', 'مانفعش من الأول', 'مفيش تدريب قبل كده'] }
      ] },
    { id: 'availability', name: 'الساعات المتاحة وأحسن وقت', source: 'roenneberg2012',
      why: 'الأداء بيتغير على مدار اليوم حسب ساعة الجسم، والتدريب في وقت غلط بيقلل الاستيعاب.',
      items: [
        { type: 'choice', q: 'إيه أحسن وقت في يومك للتفكير والتعلّم؟', options: ['الصبح بدري', 'الضهر', 'بعد العصر', 'بالليل', 'بيتغير يوم بيوم'] },
        { type: 'choice', q: 'كام ساعة في الأسبوع تقدر تدّي للتدريب فعلاً؟', options: ['أقل من ساعة', 'ساعة – ٣', '٣ – ٦', 'أكثر من ٦'] }
      ] },
    { id: 'real_level', name: 'المستوى الحقيقي دلوقتي', source: 'kalyuga2003',
      why: 'الشرح اللي بيفيد المبتدئ بيضر الخبير (انعكاس الخبرة). المستوى بيتقاس من شغل حصل مش من تقييم شخصي.',
      items: [
        { type: 'choice', q: 'آخر مرة عملت الحاجة دي بنفسك، النتيجة كانت إيه؟', options: ['عملتها لوحدي صح', 'عملتها بمساعدة', 'حاولت واتلخبطت', 'ما عملتهاش قبل كده'] }
      ] },
    { id: 'goal_stakes', name: 'الهدف وحجم التبعة', source: 'locke2002',
      why: 'الهدف المحدد الصعب بيرفع الأداء بشرط الالتزام، والتبعة هي اللي بتحدد الجدية.',
      items: [
        { type: 'choice', q: 'إيه اللي لازم يختلف بعد التدريب؟', options: ['أقفل صفقات أكتر', 'أتعامل مع الاعتراضات', 'أوصل لعملاء جدد', 'أظبط فريق أو حد معايا', 'أبني نظام بيع'] },
        { type: 'choice', q: 'لو التدريب منفعش، إيه اللي هيتأثر؟', options: ['دخلي الشهري', 'شغلي أو وظيفتي', 'سمعتي مع العملاء', 'الفريق اللي معايا', 'مفيش حاجة كبيرة'] }
      ] },
    { id: 'motivation_source', name: 'الدافع ومين جابه', source: 'colquitt2000',
      why: 'دافع المتدرب ومين طلب التدريب من أقوى ما بيتنبأ بنتيجة التدريب.',
      items: [
        { type: 'choice', q: 'مين قرر إنك تاخد التدريب؟', options: ['أنا نفسي', 'صاحب الشغل', 'مديري', 'شريك', 'حد تاني'] },
        { type: 'scale', q: 'قد إيه إنت شخصياً متحمس للتدريب؟', low: 'مش متحمس', high: 'متحمس جداً' }
      ] },
    { id: 'obstacles', name: 'العوائق', source: 'baldwin1988',
      why: 'العائق اللي مش متسمّى بيرجع بعد التدريب ويمسح أثره.',
      items: [
        { type: 'choice', q: 'إيه أكتر حاجة هتمنعك تطبّق اللي هتتعلمه؟', options: ['مفيش وقت', 'ضغط الشغل اليومي', 'مفيش صلاحية أغيّر', 'الفريق مش متعاون', 'مفيش عائق'] }
      ] },
    { id: 'attention_span', name: 'مدة الانتباه', source: 'sweller1988',
      why: 'الانتباه بينزل مع الوقت والمحتوى الثقيل، ومدة الجلسة لازم تتبني على مدة انتباهه الحقيقية.',
      items: [
        { type: 'choice', q: 'أطول مدة تقدر تركز فيها على حاجة صعبة؟', options: ['١٥ دقيقة', '٣٠ دقيقة', 'ساعة', 'أكثر من ساعة'] },
        { type: 'choice', q: 'الجلسة الطويلة بتعملك إيه؟', options: ['بفضل مركز', 'بتعب بعد نص الوقت', 'بفقد التركيز خالص', 'باحب الجلسات القصيرة'] }
      ] },
    { id: 'setting_tools', name: 'المكان والأدوات', source: 'sweller1988',
      why: 'التشتيت في المكان بياخد من سعة الذاكرة العاملة اللي المفروض تروح للمحتوى.',
      items: [
        { type: 'choice', q: 'هتتعلم فين؟', options: ['مكتب لوحدي', 'مكتب مشترك', 'من البيت', 'في التنقل', 'بيتغير'] },
        { type: 'multi', q: 'إيه الأدوات اللي معاك؟', options: ['لابتوب', 'موبايل', 'نت ثابت', 'ورق ودفتر', 'مفيش أدوات'] }
      ] },
    { id: 'budget_commitment', name: 'الالتزام بالوقت', source: 'locke2002',
      why: 'الالتزام بيتقاس بالوقت اللي اتحجز والشغل اللي اتعمل، مش بالكلام. (مفيش سؤال فلوس في أي فورم.)',
      items: [
        { type: 'choice', q: 'إيه اللي مستعد تسيبه عشان تحضر؟', options: ['وقت فراغي', 'شغل مدفوع', 'اجتماعات', 'حاجات عائلية', 'مش قادر أسيبه حاجة'] }
      ] },
    { id: 'error_response', name: 'رد الفعل على الغلط', source: 'kluger1996',
      why: 'التغذية الراجعة اللي بتتوجه للشخص بتضر، واللي بتتوجه للمهمة بتنفع. رد فعله على الغلط بيحدد شكل التصحيح.',
      items: [
        { type: 'choice', q: 'لما حد يقولك غلطت، إيه أول حاجة بتحصل معاك؟', options: ['بسأل عن التفاصيل', 'بدافع عن نفسي', 'بزعل وبسكت', 'بحاول أصلح على طول', 'بتضايق وبكمل'] }
      ] },
    { id: 'solo_team', name: 'لوحده ولا فريق', source: 'johnson1999',
      why: 'التعلّم التعاوني والتعلّم الفردي بيدّوا نتايج مختلفة، والاختيار بيتوقف على المهارة والموقف.',
      items: [
        { type: 'choice', q: 'هتتعلم لوحدك ولا مع فريق؟', options: ['لوحدي', 'مع فريق صغير', 'مع الفريق كله', 'مع شريك'] },
        { type: 'choice', q: 'لو مع فريق، مين هيشد الباقي؟', options: ['أنا', 'المدير', 'أقوى واحد فيهم', 'مفيش حد', 'مش مع فريق'] }
      ] }
  ];

  function learnerQuestions() {
    var out = [];
    LEARNER.forEach(function (l) {
      l.items.forEach(function (it) {
        out.push({ measure: l.id, name: l.name, type: it.type, q: it.q, options: it.options || [], low: it.low, high: it.high, source: l.source, why: l.why });
      });
    });
    return out;
  }

  return {
    SOURCES: SOURCES,
    src: src,
    CRAFT: CRAFT,
    NEURO: NEURO,
    TYPES: TYPES,
    TYPE_BY_ID: TYPE_BY_ID,
    auditQuestion: auditQuestion,
    spokenFix: spokenFix, speakPass: speakPass, FORM_MARKS: FORM_MARKS,
    auditForm: auditForm,
    fixQuestion: fixQuestion,
    classifyClient: classifyClient,
    measuresFor: measuresFor,
    measureQuestionsFor: measureQuestionsFor,
    LEARNER: LEARNER,
    learnerQuestions: learnerQuestions
  };
})();
