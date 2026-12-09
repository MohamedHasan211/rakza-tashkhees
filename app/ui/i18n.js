/* راكزا — طبقة اللغة / language layer
   English is the default UI. Arabic stays available from Settings.
   Speech recognition is always Arabic (whisper -l ar). */
(function () {
  var KEY = 'rakza.lang';
  var lang = 'ar';   /* البرنامج عربي من أول تشغيل؛ الإنجليزي اختياري من الإعدادات */
  try { var s = localStorage.getItem(KEY); if (s === 'ar' || s === 'en') lang = s; } catch (e) {}

  var D = {
    /* ---------- شاشة عامة / chrome ---------- */
    'راكزا': 'Rakza',
    'راكزا — التشخيص': 'Rakza — Diagnosis',
    'التشخيص · المرحلة الأولى': 'Diagnosis · Stage one',
    'العملاء': 'Clients',
    'الإعدادات': 'Settings',
    'الفويس نوت': 'Voice note',
    'الفورم': 'Form',
    'الإجابات': 'Answers',
    'التحليل': 'Analysis',
    'لحظة…': 'One moment…',
    'ابدأ بأول عميل': 'Start with your first client',
    'دوس الزرار الكبير، حط الفويس نوت اللي بتتكلم فيه عن العميل، والبرنامج يجهّز الفورم.':
      'Press the big button, drop the voice note where you talk about the client, and the app prepares the form.',
    'لسه مفيش عملاء': 'No clients yet',
    'بدون اسم': 'No name',
    'عميل جديد': 'New client',
    '+ عميل جديد': '+ New client',
    'عميل جديد على الفورم المعتمد': 'New client on the approved form',
    'اختار عميل الأول': 'Pick a client first',
    'اختار عميل من قايمة العملاء.': 'Pick a client from the list.',
    'عميل محفوظ على الجهاز': 'clients stored on this device',
    'مفيش عميل مفتوح': 'No client open',
    'اتصدّر:': 'Exported:',
    'صدّر العميل': 'Export client',
    'صدّر الكل CSV': 'Export all (CSV)',
    'صدّر التحليل (JSON)': 'Export analysis (JSON)',
    'احفظ الخطة (TXT)': 'Save the plan (TXT)',
    'انسخ الخطة': 'Copy the plan',
    'الخطة اتحفظت': 'Plan saved',
    'الخطة اتنسخت': 'Plan copied',
    'مش قادر ينسخ': 'Could not copy',
    'النسخ مش متاح': 'Copy is not available',
    'مش قادر أحفظ:': 'Could not save:',
    'مش قادر أقرا الملف': 'Could not read the file',
    'الملف مش نسخة صالحة': 'That file is not a valid backup',
    'حصلت مشكلة': 'Something went wrong',
    'تمام': 'OK',
    'إلغاء': 'Cancel',
    'شيل': 'Remove',
    'اطبع': 'Print',
    'متنزّل على الجهاز': 'Downloaded on this device',
    'هينزل أول مرة تحوّل صوت': 'Downloads the first time you transcribe',
    'مش مضمّن': 'Not included',
    'مضمّن (١٢ قياس)': 'Included (12 measures)',
    'أسئلة المتدرب في الفورم': 'Trainee questions in the form',
    'داخلة الفورم (١٢ قياس)': 'Included in the form (12 measures)',
    'مش داخلة الفورم': 'Not in the form',
    'مش محدد': 'Not set',
    'جيجا': 'GB',
    'ميجا': 'MB',
    '٪': '%',
    'اختيار': 'Choice',
    'كتابة': 'Typed',
    'مقياس': 'Scale',
    'متعدد': 'Multi',
    'تلقائي': 'Automatic',
    'جاهز': 'Ready',
    'سؤال': 'question',
    'حرف': 'chars',
    'من': 'of',
    'آخر تحديث': 'Last update',

    /* ---------- ١. الفويس نوت ---------- */
    'حط الفويس نوت أو النص، والبرنامج يختار الأسئلة من المكتبة بالأوزان.':
      'Add the voice note or the text, and the app picks the questions from the library by weight.',
    'اسحب الفويس نوت هنا': 'Drag the voice note here',
    'أو اختاره من الجهاز — ogg / mp3 / m4a / wav': 'or pick it from this device — ogg / mp3 / m4a / wav',
    'اختار الفويس نوت': 'Choose the voice note',
    'نص الفويس نوت: العميل عنده ٦ مندوبين، بيبيع مضخات، المشكلة إن المندوب بيسيب العميل بعد عرض السعر…':
      'Voice note text: the client has 6 reps, sells pumps, and the rep drops the client after the quote…',
    'نص الفويس نوت': 'Voice note text',
    'لو حوّلت الصوت لمكتوب، النص بينزل هنا. تقدر تعدل فيه قبل التصميم.':
      'Once the audio is transcribed, the text lands here. You can edit it before the form is designed.',
    '\nتقدر تكتب النص بإيدك تحت.': '\nYou can also type the text below.',
    'حوّل الصوت لمكتوب': 'Transcribe the audio',
    'اتحوّل لمكتوب': 'Transcribed',
    'بجهّز الصوت': 'Preparing the audio',
    'بفك ضغط الفويس نوت وأحوّله لمقاس الموديل…': 'Unpacking the voice note and resampling for the model…',
    'بيحوّل الصوت لمكتوب…': 'Transcribing the audio…',
    'بيشتغل على المعالج. الفويس نوت الطويل بياخد وقت.': 'Runs on the CPU. A long voice note takes a while.',
    'التحويل وقف:': 'Transcription stopped:',
    'التحويل ماقدرش يكمل': 'Transcription could not finish',
    'محتاج فويس نوت الأول': 'A voice note is needed first',
    'محتاج كلام أكتر': 'Needs more speech',
    'النص قصير، محتاج كلام أكتر عن العميل': 'The text is short, it needs more about the client',
    'مش قادر أحفظ الصوت المؤقت': 'Could not save the temporary audio',
    'التالي: صمّم الفورم': 'Next: design the form',
    'ارجع للخطوة ١ وحط نص كلامك عن العميل.': 'Go back to step 1 and add the text about the client.',
    'موديل تحويل الصوت': 'Transcription model',
    'موديل التحويل': 'Transcription model',
    'بينزّل الموديل…': 'Downloading the model…',
    'بيتنزّل:': 'Downloading:',
    'نزّل دلوقتي': 'Download now',
    'تنزيل موديل التحويل مرة واحدة': 'Download the transcription model once',
    'التحويل بيشتغل على الجهاز. محتاج ينزّل ملف الموديل (': 'Transcription runs on this device. It needs to download the model file (',
    ') مرة واحدة بس، وبعد كده البرنامج بيشتغل من غير نت.': ') once, and after that the app runs without internet.',
    'التنزيل ماقدرش يكمل': 'The download could not finish',
    'اتأكد إن فيه نت، وبعدين جرّب تاني. (': 'Check the internet connection, then try again. (',
    'سيبه شغال. مرة واحدة بس.': 'Leave it running. Just once.',
    'اتغيّر الموديل': 'Model changed',

    /* ---------- hint card ---------- */
    'من تيليجرام للكمبيوتر': 'From Telegram Desktop',

    /* ---------- ٢. الفورم ---------- */
    'متصمّم من نص الفويس نوت. عدّل أي سؤال قبل ما تعتمده.': 'Built from the voice note text. Edit any question before approving it.',
    'اعتمد الفورم وابدأ الإجابات': 'Approve the form and start the answers',
    'أسئلة المرحلة التانية': 'Stage two questions',
    'أسئلة الفويس نوت الطويلة اللي تسألها للعميل بعد الفورم، وكل سؤال وسببه.':
      'The long voice-note questions you ask the client after the form, each with its reason.',
    'إعدادات الفورم': 'Form settings',
    'أقسام': 'Sections',
    'نوع العميل': 'Client type',
    'نوع العميل بيحدد القياسات. المتوقع من النص: ': 'The client type sets the measures. Expected from the text: ',
    'الحقلين المكتوبين بس. الباقي كله اختيارات ومقاييس.': 'Only two typed fields. Everything else is choices and scales.',
    'اسم العميل': 'Client name',
    'الاسم': 'Name',
    'تليفون العميل': 'Client phone',
    'التليفون': 'Phone',
    'لسه مفيش فورم متصمّم.': 'No form designed yet.',
    'مفيش فورم معتمد': 'No approved form',
    'بيانات العميل': 'Client details',
    'العميل': 'Client',
    'النوع': 'Type',
    'البيانات': 'Data',
    /* ---------- بيانات البراند ---------- */
    'بيانات البراند': 'Brand details',
    'التليفون والوصف دول اللي بيتكتبوا في أول الفورم اللي بيتبعت للعميل.': 'The phone and description are what appear at the top of the form you send the client.',
    'تليفون البراند': 'Brand phone',
    'حفظ بيانات البراند': 'Save brand details',
    'اتحفظت بيانات البراند': 'Brand details saved',
    /* ---------- جوجل فورم ---------- */
    'جوجل فورم': 'Google Form',
    'بيحوّل الفورم المعتمد لملف جاهز على جوجل، عشان العميل يملاه من اللينك. البرنامج بيكلّم جوجل في اللحظة دي بس.':
      'Turns the approved form into a ready Google Form so the client can fill it from a link. The app only talks to Google at that moment.',
    'الفورم مقفول لحد ما تنشره من جوجل.': 'The form stays closed until you publish it in Google.',
    'افتح الفورم في جوجل': 'Open the form in Google',
    'انسخ لينك الإرسال': 'Copy the sending link',
    'اعمل نسخة جديدة': 'Make a new copy',
    'حوّله لجوجل فورم': 'Turn it into a Google Form',
    'أول مرة هيفتح جوجل تسجّل دخول مرة واحدة بس.': 'The first time, Google opens and you sign in once.',
    'اعتمد الفورم الأول': 'Approve the form first',
    'مفيش أسئلة في الفورم': 'The form has no questions',
    'بجهّز الفورم على جوجل…': 'Preparing the form on Google…',
    'لو جوجل طلبت تسجيل دخول، كمّل في المتصفح وارجع للبرنامج.':
      'If Google asks you to sign in, finish in the browser and come back to the app.',
    'افتح المتصفح وسجّل دخول جوجل، وبعدها نكمّل لوحدنا.': 'Open the browser and sign in to Google; we continue on our own after that.',
    'محتاج Client ID': 'Client ID needed',
    'افتح الإعدادات والصق Client ID من Google Cloud، وبعدها جرّب تاني.':
      'Open Settings, paste the Client ID from Google Cloud, then try again.',
    'افتح الإعدادات': 'Open Settings',
    'الفورم جاهز على جوجل': 'The form is ready on Google',
    'افتح في جوجل': 'Open in Google',
    'انسخ اللينك': 'Copy the link',
    'اتنسخ اللينك': 'Link copied',
    'مش قادر أنسخ': 'Could not copy',
    'اتربط جوجل': 'Google connected',
    'ماحصلش الربط': 'The connection did not complete',
    'بنربط جوجل…': 'Connecting Google…',
    'افتح المتصفح وسجّل دخول، وبعدها ارجع للبرنامج.': 'Open the browser and sign in, then come back to the app.',
    'مش متوصل. الربط مرة واحدة، والبرنامج بيكلّم جوجل بس لما تحوّل فورم.':
      'Not connected. You connect once, and the app only talks to Google when you turn a form into one.',
    'حفظ الـ Client ID': 'Save the Client ID',
    'حفظ بيانات جوجل': 'Save Google details',
    'اتحفظت بيانات جوجل': 'Google details saved',
    'Client secret (اختياري)': 'Client secret (optional)',
    'Client secret محفوظ — سيبه فاضي عشان يفضل زي ما هو': 'Client secret saved — leave it empty to keep it',
    'الـ Client secret اختياري، ولو جوجل طلبته الصقه في الخانة التانية. بيتخزن مشفّر على الجهاز ومش بيتكتب في اللوج.':
      'The Client secret is optional; paste it in the second field if Google asks for it. It is stored encrypted on this device and never written to the log.',
    'جوجل عايز الـ Client secret كمان. افتح الإعدادات والصقه، وبعدها جرّب تاني.':
      'Google also needs the Client secret. Open Settings, paste it, then try again.',
    'اتحفظ الـ Client ID': 'Client ID saved',
    'اتمسح الـ Client ID': 'Client ID cleared',
    'افصل الربط': 'Disconnect',
    'اتفصل الربط': 'Disconnected',
    'اربط جوجل': 'Connect Google',
    'الإعداد مرة واحدة: مشروع في Google Cloud، تفعيل Forms API، و OAuth client نوعه Desktop app. بعدها الصق الـ Client ID هنا واربط.':
      'One-time setup: a Google Cloud project, the Forms API enabled, and an OAuth client of type Desktop app. Then paste the Client ID here and connect.',
    'Client ID من Google Cloud': 'Client ID from Google Cloud',
    'رجوع للفويس نوت': 'Back to the voice note',
    'روح للفويس نوت': 'Go to the voice note',

    /* ---------- ٣. الإجابات ---------- */
    'الفورم معتمد، ابدأ الإجابات': 'The form is approved, start the answers',
    'رجوع للإجابات': 'Back to the answers',
    'إكمال الفورم': 'Form completion',
    'الإكمال': 'Completion',
    'متوسط إكمال الكل': 'Average completion, all clients',
    'خلصت — شوف التحليل': 'Done — see the analysis',

    /* ---------- ٤. التحليل ---------- */
    'إشارات': 'Signals',
    'الإشارات': 'Signals',
    'إشارات متكررة على كل العملاء': 'Signals that repeat across all clients',
    'كل إشارة طالعة من إجابة محددة في الفورم.': 'Every signal comes from a specific answer in the form.',
    'مفيش إشارات واضحة.': 'No clear signals.',
    'كلمات مفتاحية من كلامه': 'Keywords from what he said',
    'تشخيص المتدرب': 'Trainee questions',
    'ملاحظات على الصياغة': 'Wording notes',
    'جودة الصياغة': 'Wording quality',
    'كل ملاحظة مربوطة بقاعدة ومصدرها.': 'Every note is tied to a rule and its source.',

    /* ---------- الإعدادات ---------- */
    'البرنامج محلي بالكامل. مفيش بيانات بتطلع من الجهاز.': 'The app is fully local. No data leaves this device.',
    'البرنامج محلي بالكامل. مفيش بيانات بتطلع من الجهاز، إلا لما تحوّل فورم لجوجل بنفسك.':
      'The app is fully local. Nothing leaves this device except when you turn a form into a Google Form yourself.',
    'المتوسط أسرع على المعالج، والدقيق أبطأ وأدق في العربي. التنزيل مرة واحدة بس.':
      'Medium is faster on the CPU; large is slower and more accurate in Arabic. One download only.',
    'كل العملاء والإجابات محفوظين على الجهاز في الفولدر ده.': 'All clients and answers are stored on this device in this folder.',
    'نسخة احتياطية': 'Back up',
    'نسخة احتياطية للبيانات': 'Back up the data',
    'استرجاع نسخة': 'Restore a backup',
    'اتحفظت النسخة:': 'Backup saved:',
    'اترجعت النسخة:': 'Backup restored:',
    'افتح فولدر البيانات': 'Open the data folder',
    'عن البرنامج': 'About',
    'راكزا — المرحلة الأولى من التشخيص. الفورم اختيارات ومقاييس، والمكتبة مبنية على مصادر مذكورة جوه البرنامج. مفيش أي ذكاء اصطناعي على النت.':
      'Rakza — stage one of the diagnosis. The form is choices and scales, and the library is built on sources cited inside the app. No online AI.',

    /* ---------- أبعاد / dimensions ---------- */
    'العرض': 'Offer',
    'الفريق': 'Team',
    'العملية': 'Process',
    'المشكلة': 'Problem',
    'الفلوس': 'Money',
    'المشتري': 'Buyer',

    /* ---------- أنواع العملاء ---------- */
    'صاحب مشروع': 'Business owner',
    'فريلانسر': 'Freelancer',
    'مبتدئ': 'About to start',
    'شركة صغيرة': 'Small business',
    'شركة كبيرة': 'Large business',

    /* ---------- flags ---------- */
    'مفيش متابعة': 'No follow-up',
    'ضغط على السعر': 'Price pressure',
    'صاحب الشغل بيبيع لوحده': 'The owner sells alone',
    'دوران في الفريق': 'Team turnover',
    'مفيش هدف رقمي': 'No numeric target',
    'دخل مركّز في عميل واحد': 'Revenue concentrated in one client',
    'دافع خارجي': 'External motivation',
    'مفيش وقت': 'No time',
    'مفيش نظام بيع': 'No sales system',
    'نسبة فوز ضعيفة': 'Weak win rate',
    'مفيش تدريب قبل كده': 'No prior training',

    /* ---------- measures ---------- */
    'النظام الأول والتاني': 'System 1 and 2',
    'كره الخسارة': 'Loss aversion',
    'التأطير': 'Framing',
    'الارتكاز': 'Anchoring',
    'الموقف الحرج': 'Critical incident',
    'الاستبطان': 'Introspection',
    'مراحل الإجابة': 'Response stages',
    'الإرضاء': 'Satisficing',
    'الحمل المعرفي': 'Cognitive load',
    'قانون هيك': "Hick's law",
    'إرهاق الاختيار': 'Choice overload',
    'الفضول': 'Curiosity',
    'مكافأة الفضول': 'Curiosity reward',
    'الإفصاح عن الذات': 'Self-disclosure',
    'سلم القرب': 'Closeness ladder',
    'القدم في الباب': 'Foot in the door',
    'الالتزام': 'Commitment',
    'الاستقلالية': 'Autonomy',
    'الرغبة الاجتماعية': 'Social desirability',
    'الحكي': 'Narrative',
    'الإحساس الجسدي': 'Somatic markers',
    'الاستعارة': 'Metaphor',
    'السلم': 'Laddering',
    'SPIN': 'SPIN',
    'التضمين': 'Implication',
    'التحدي': 'Challenger',
    'القمة والنهاية': 'Peak and end',
    'دليل الأسلوب': 'Style evidence',
    'التدريب السابق': 'Past training',
    'التوفر': 'Availability',
    'المستوى الحقيقي': 'Real level',
    'حجم الهدف': 'Goal stakes',
    'مصدر الدافع': 'Motivation source',
    'العوائق': 'Obstacles',
    'مدى التركيز': 'Attention span',
    'مكان وأدوات': 'Setting and tools',
    'التزام الميزانية': 'Budget commitment',
    'الرد على الخطأ': 'Response to error',
    'لوحده ولا فريق': 'Solo or team',

    /* ---------- audit rules ---------- */
    'سؤال مزدوج': 'Double-barreled',
    'سؤال موجّه': 'Leading',
    'حكم مطلق': 'Absolutes',
    'مصطلح غامض': 'Jargon',
    'طويل': 'Too long',
    'مفيش واقعة': 'No episode',
    'افتراضي': 'Hypothetical',
    'سؤال ليه؟': 'Why question',
    'نفي مزدوج': 'Double negative',
    'مفيش وحدة': 'No unit',
    'أيوه/لأ معقد': 'Complex yes/no',
    'رغبة اجتماعية': 'Social desirability',
    'تذكر مفتوح': 'Unbounded recall',
    'اختيارات كتير': 'Options overload',
    'مقياس بدون أطراف': 'No scale anchor',
    'مفيش سبب': 'No reason'
  };

  var D2 = {
    '1. بيانات العميل': '1. Client details',
    '2. نوع العميل': '2. Client type',
    '3. القياسات الأساسية': '3. Core measures',
    '4. الفريق': '4. Team',
    '5. طريقة البيع': '5. How selling works',
    '6. الأرقام': '6. Numbers',
    '7. المنتج والسعر': '7. Product and price',
    '8. المشكلة': '8. Problem',
    '9. العميل وقراره': '9. The client and the decision',
    'صاحب مشروع قائم': 'Business owner (established)',
    'موظف هيبدأ مشروع': 'Employee about to start',
    'عملاء على الجهاز': 'clients on this device',
    'بيكمّل بعد ناقص في الفورم': 'Fills in after a gap in the form',
    'كل حاجة بأرقام': 'Everything in numbers',
    'مفيش قياس': 'No measurement',
    'محدد من المصمم.': 'Set by the designer.',
    'ضروري للتواصل.': 'Required to contact him.',
    'ضروري للملف.': 'Required for the file.',
    'النوع محدد قبل ما الفورم يتبعت.': 'The type is fixed before the form goes out.',
    'نوع العميل بيحدد القياسات.': 'The client type sets the measures.',
    'القياسات اللي بتتقاس عند كل شركة صغيرة.': 'The measures taken for every small business.',
    'إنتاجية المندوب بتتقاس بعددهم.': 'Rep productivity is measured by headcount.',
    'الدوران بيمسح أثر أي تدريب.': 'Turnover wipes out the effect of any training.',
    'اللي مش بيتقاس مش بيتحسن.': 'What is not measured does not improve.',
    'المتابعة هي أكتر مكان بتضيع فيه الصفقات.': 'Follow-up is where deals are lost most.',
    'بداية المسار بتحدد نهايته.': 'Where the pipeline starts decides where it ends.',
    'طول الدورة بيحدد حجم المسار المطلوب.': 'Cycle length sets the pipeline you need.',
    'نسبة الفوز هي المقياس الأساسي.': 'Win rate is the core measure.',
    'مين بيبيع بيحدد مين هيتدرب.': 'Who sells decides who gets trained.',
    'موقع السعر هو أول تفسير لخسارة الصفقات.': 'Price position is the first explanation for lost deals.',
    'لو القيمة مش في جملة، المندوب مش هينقلها.': 'If the value is not in one sentence, the rep will not carry it.',
    'غلط تحديد صاحب القرار بيطوّل الصفقة.': 'Getting the decision maker wrong lengthens the deal.',
    'سبب التأخير بيحدد نوع الاعتراض اللي التدريب هيعالجه.': 'The reason for delay sets the objection the training has to handle.',
    'شكل المشكلة بيحدد البعد اللي التدريب هيركز عليه.': 'The shape of the problem decides which dimension the training focuses on.',
    'المدى الرقمي بيدي حجم الشغل من غير ما نطلب أرقام دقيقة.': 'The range gives the size of the work without demanding exact numbers.',
    'سرعة المتابعة بتفرق أكتر من نص الكلام.': 'Speed of follow-up matters more than half the script.',
    'الهدف المحدد بيرفع الأداء، والمبهم بيخليه كلام.': 'A specific goal raises performance; a vague one is just talk.',
    'الهدف المحدد الصعب بيرفع الأداء بشرط الالتزام، والتبعة هي اللي بتحدد الجدية.': 'A hard specific goal raises performance if there is commitment; the stakes decide how serious it is.',
    'الواقعة المحددة أدق من الوصف العام.': 'A specific incident is more accurate than a general description.',
    'الحقلين الوحيدين اللي بيتكتبوا في الفورم.': 'The only two typed fields on the form.',
    'المتدرب': 'Learner',
    'الدافع ومين جابه': 'Motivation and who asked',
    'الساعات المتاحة وأحسن وقت': 'Available hours and best time',
    'العوائق': 'Obstacles',
    'المستوى الحقيقي دلوقتي': 'Real level today',
    'المكان والأدوات': 'Setting and tools',
    'الميزانية والالتزام': 'Budget and commitment',
    'الهدف وحجم التبعة': 'Goal and stakes',
    'تدريب سابق: إيه اللي نجح وإيه اللي فشل': 'Past training: what worked and what did not',
    'رد الفعل على الغلط': 'Response to error',
    'طريقة التعلّم + دليل إنها بتشتغل': 'How he learns + proof it works',
    'لوحده ولا فريق': 'Solo or team',
    'مدة الانتباه': 'Attention span',
    'الأداء بيتغير على مدار اليوم حسب ساعة الجسم، والتدريب في وقت غلط بيقلل الاستيعاب.': 'Performance shifts across the day with the body clock; training at the wrong hour lowers uptake.',
    'الالتزام بيتقاس بالثمن اللي اتدفع والوقت اللي اتحجز، مش بالكلام.': 'Commitment is measured by what was paid and what was booked, not by talk.',
    'الانتباه بينزل مع الوقت والمحتوى الثقيل، ومدة الجلسة لازم تتبني على مدة انتباهه الحقيقية.': 'Attention drops with time and heavy content; session length must match his real attention span.',
    'التشتيت في المكان بياخد من سعة الذاكرة العاملة اللي المفروض تروح للمحتوى.': 'Distraction in the room eats the working memory that should go to the content.',
    'التعلّم التعاوني والتعلّم الفردي بيدّوا نتايج مختلفة، والاختيار بيتوقف على المهارة والموقف.': 'Collaborative and solo learning give different results; the choice depends on the skill and the situation.',
    'التغذية الراجعة اللي بتتوجه للشخص بتضر، واللي بتتوجه للمهمة بتنفع. رد فعله على الغلط بيحدد شكل التصحيح.': 'Feedback aimed at the person hurts; feedback aimed at the task helps. His response to error decides the shape of the correction.',
    'الشرح اللي بيفيد المبتدئ بيضر الخبير (انعكاس الخبرة). المستوى بيتقاس من شغل حصل مش من تقييم شخصي.': 'Explanation that helps a beginner hurts an expert (expertise reversal). Level is measured from work done, not self-rating.',
    'العائق اللي مش متسمّى بيرجع بعد التدريب ويمسح أثره.': 'An unnamed obstacle comes back after the training and wipes it out.',
    'دافع المتدرب ومين طلب التدريب من أقوى ما بيتنبأ بنتيجة التدريب.': 'The trainee motivation and who asked for the training are among the strongest predictors of the result.',
    'فكرة «أسلوب تعلّم» ثابت لكل واحد دليلها ضعيف. اللي بيفرق هو إيه اللي ثبت بعد التدريب، عشان كده بنسأل عن دليل مش عن تصنيف.': 'A fixed "learning style" has weak evidence. What matters is what stuck after the training, so we ask for evidence, not a label.',
    'نقل أثر التدريب للشغل بيعتمد على اللي حصل بعده: دعم المدير وفرصة التطبيق.': 'Carrying training to the job depends on what follows: manager support and a chance to apply.',
    'جنيه': 'EGP',
    'الف': 'k',
    'هدف': 'target',
    'متابعه': 'follow-up',
    'اغلي': 'more expensive',
    'مندوب': 'rep',
    'بيبيع': 'sells',
    'بيسيب': 'drops',
    'عرض': 'quote'
  };
  for (var _k in D2) D[_k] = D2[_k];

  /* ---------- رسائل جوجل / google form errors ---------- */
  var D3 = {
    'مفيش Client ID متسجل في الإعدادات': 'No Client ID saved in Settings',
    'محتاج Client ID الأول من الإعدادات': 'The Client ID is needed first, from Settings',
    'محتاج تسجّل دخول جوجل مرة واحدة': 'You need to sign in to Google once',
    'تسجيل الدخول بتاع جوجل انتهى، سجّل دخول تاني. لو المشروع في وضع Testing، جوجل بتنهي الدخول كل 7 أيام.':
      'The Google sign-in expired. Sign in again. If the project is in Testing mode, Google ends the sign-in every 7 days.',
    'جوجل رفضت الدخول. الحساب غالباً مش مضاف كـ test user في المشروع، أو التطبيق لسه مش منشور. ضيف الحساب في Test users من OAuth consent screen، أو انشر التطبيق.':
      'Google refused the sign-in. The account is probably not added as a test user on the project, or the app is not published yet. Add the account under Test users on the OAuth consent screen, or publish the app.',
    'جوجل عايز الـ Client secret كمان. الصقه في الإعدادات وجرب تاني.':
      'Google also needs the Client secret. Paste it in Settings and try again.',
    'الـ OAuth client مش مسموح له بالعملية دي. اتأكد إن نوعه Desktop app.':
      'This OAuth client is not allowed to do that. Make sure its type is Desktop app.',
    'الـ OAuth client لازم يكون نوعه Desktop app عشان يقبل 127.0.0.1.':
      'The OAuth client must be of type Desktop app to accept 127.0.0.1.',
    'التصريح مرفوض أو منتهي. جرب تسجّل دخول تاني. لو المشروع في وضع Testing، جوجل بتنهي الدخول كل 7 أيام.':
      'The grant was refused or expired. Try signing in again. If the project is in Testing mode, Google ends the sign-in every 7 days.',
    'الصلاحية المطلوبة مش مفعّلة في المشروع. اتأكد إن Google Forms API مفعّل.':
      'The requested scope is not enabled on the project. Make sure the Google Forms API is enabled.',
    'سياسة حساب جوجل بتمنع التطبيق ده.': 'The Google account policy blocks this app.',
    'الطلب ناقص حاجة. راجع الـ Client ID وجرب تاني.': 'The request is missing something. Check the Client ID and try again.',
    'حصل خطأ في الاتصال بجوجل': 'Could not reach Google',
    'محتاج Client secret': 'Client secret needed',
    'ماحصلش': 'That did not work',
    'سطر قصير بيظهر للعميل تحت اسم راكزا (اختياري)': 'A short line the client sees under the Rakza name (optional)',
    'عدد الأسئلة في كل صفحة من صفحات الفورم. أقل رقم = صفحات أقل ودوس Next أقل.':
      'Questions per page in the form. A smaller number means fewer pages and fewer Next clicks.',
    'ماحصلش الربط': 'The connection did not finish',
    'اتعمل فورم مسودة على جوجل وما اكتملش. جرّب تاني وهنكمّل على نفس الفورم بدل ما نعمل واحد جديد.':
      'A draft form was created on Google and did not finish. Try again and we will finish that same form instead of making a new one.',
    'مش قادر أفتح منفذ محلي: ': 'Could not open a local port: ',
    'جوجل مارجّعتش تصريح دائم. افصل الربط ووصّله تاني.':
      'Google did not return a lasting grant. Disconnect and connect again.',
    'خلص وقت تسجيل الدخول': 'The sign-in timed out',
    'جوجل رجّعت: ': 'Google returned: ',
    'جوجل رفضت الطلب: ': 'Google rejected the request: '
  };
  for (var _k3 in D3) D[_k3] = D3[_k3];

  /* ---------- أسئلة المكتبة / library questions ---------- */
  var Q = {
    'إيه أقرب وصف للي بتبيعه؟': 'Which is closest to what you sell?',
    'سعرك مقارنة بالمنافس؟': 'Your price against the competitor?',
    'لما العميل يقول «غالي»، إيه أقرب رد بتقوله؟': 'When the client says "too expensive", which reply is closest to yours?',
    'قد إيه اللي بتبيعه مختلف عن اللي جنبه؟': 'How different is what you sell from the alternative next to it?',
    'بتقدر تفسر قيمتك في جملة واحدة؟': 'Can you explain your value in one sentence?',
    'مين أكتر منافس بياخد منك عملاء؟': 'Which competitor takes the most clients from you?',
    'مين بيبيع دلوقتي؟': 'Who sells right now?',
    'عدد اللي بيبيعوا؟': 'How many people sell?',
    'مستوى الفريق في البيع؟': 'The team level in selling?',
    'الفريق أخد تدريب بيع قبل كده؟': 'Has the team had sales training before?',
    'كام واحد ساب الفريق في آخر سنة؟': 'How many left the team in the last year?',
    'قد إيه بتقيس شغل المندوب بأرقام؟': 'How much do you measure the rep\'s work in numbers?',
    'القنوات اللي بتجيب منها عملاء؟': 'Channels that bring you clients?',
    'بعد عرض السعر، مين بيكلم العميل تاني؟': 'After the quote, who calls the client again?',
    'أول متابعة بتحصل بعد قد إيه؟': 'When does the first follow-up happen?',
    'من كل ١٠ بيسألوا، كام بيدفعوا؟': 'Out of every 10 who ask, how many pay?',
    'مدة الصفقة من أول تواصل للدفع؟': 'Deal length from first contact to payment?',
    'العملاء بيسيبوكم في أنهي خطوة؟': 'At which step do clients drop you?',
    'عندك ملف مكتوب لكل عميل؟': 'Do you keep a written file for each client?',
    'إيه أقرب وصف للمشكلة؟': 'Which is closest to the problem?',
    'آخر صفقة كبيرة ضاعت، كانت واقفة عند إيه؟': 'The last big deal you lost, where did it stall?',
    'قد إيه المشكلة دي بتأثر على دخلك؟': 'How much does this problem hit your income?',
    'جربتوا حل قبل كده؟': 'Have you tried a fix before?',
    'مبيعات الشهر اللي فات كانت في أنهي مدى؟': 'Last month\'s sales were in which range?',
    'الهدف في ٦ شهور؟': 'The goal in 6 months?',
    'هامش الربح في الصفقة؟': 'The profit margin per deal?',
    'بتعرف تكلفة إنك تجيب عميل جديد؟': 'Do you know the cost of acquiring a new client?',
    'مين بياخد القرار عند عميلك؟': 'Who decides at your client?',
    'قرار العميل بيتأخر أكتر بسبب إيه؟': 'What delays the client\'s decision most?',
    'بتتعامل مع شركات ولا أفراد؟': 'Do you deal with companies or individuals?',
    'أهم عميل بيمثل كام من شغلك؟': 'How much of your work is your top client?',
    'إيراد آخر ٣ شهور كان في أنهي مدى؟': 'Revenue for the last 3 months was in which range?',
    'كام عميل اشترى منك في آخر ٩٠ يوم؟': 'How many clients bought in the last 90 days?',
    'نسبة اللي بيرجع يشتري تاني؟': 'Share of clients who buy again?',
    'أقصى عدد عملاء تقدر تخدمهم بنفس الجودة؟': 'Most clients you can serve at the same quality?',
    'آخر ٥ عملاء جدد جم منين؟': 'Where did the last 5 new clients come from?',
    'دخل آخر شهر كان في أنهي مدى؟': 'Last month\'s income was in which range?',
    'أكبر عميل بيمثل كام من دخلك؟': 'How much of your income is your biggest client?',
    'نسبة الشغل اللي جالك بترشيح؟': 'Share of work that came by referral?',
    'آخر ٥ عروض، كام واحد اتحول لشغل؟': 'Of the last 5 quotes, how many became work?',
    'من التسليم للفلوس، بتستنى كام يوم؟': 'From delivery to cash, how many days do you wait?',
    'كام واحد دفع لك فلوس فعلاً لحد النهارده؟': 'How many people have actually paid you so far?',
    'آخر حد عرضت عليه سعرك، عمل إيه؟': 'The last person you quoted, what did they do?',
    'المبلغ المتاح معاك يقعدك كام شهر من غير دخل؟': 'How many months can your savings cover with no income?',
    'إيه القناة الوحيدة اللي جابت استفسار حقيقي؟': 'Which single channel brought a real enquiry?',
    'كام ساعة في الأسبوع فاضية للبيع؟': 'How many free hours a week for selling?',
    'في الشهر، كام استفسار جدي بيوصلكم؟': 'Per month, how many serious enquiries reach you?',
    'من آخر ١٠ صفقات اتعرضت، كام واحدة اتدفعت؟': 'Of the last 10 deals quoted, how many were paid?',
    'من أول تواصل للدفع، بتاخد كام يوم؟': 'From first contact to payment, how many days?',
    'كام مندوب عندكم دلوقتي؟': 'How many reps do you have now?',
    'قيمة الفرص المفتوحة دلوقتي مقارنة بالهدف الشهري؟': 'Open pipeline value against the monthly target?',
    'في آخر ٢٠ فرصة، كام واحدة كسبتوها؟': 'Of the last 20 opportunities, how many did you win?',
    'كل مرحلة في المسار بتاخد كام يوم؟': 'How many days does each pipeline stage take?',
    'كام مندوب حقق هدفه في آخر ٣ شهور؟': 'How many reps hit target in the last 3 months?',
    'المندوب الجديد بياخد كام شهر لحد ما يوصل لهدفه؟': 'How many months until a new rep hits target?',
    'من العملاء اللي كانوا هيخلصوا، كام واحد جدد؟': 'Of the clients up for renewal, how many renewed?',

    /* options */
    'منتج مادي': 'A physical product',
    'خدمة': 'A service',
    'منتج وخدمة مع بعض': 'Product and service together',
    'تدريب واستشارة': 'Training and consulting',
    'توزيع أو وكالة': 'Distribution or agency',
    'أرخص': 'Cheaper',
    'نفس المستوى': 'Same level',
    'أغلى': 'More expensive',
    'مش عارف': 'Don\'t know',
    'بشرح القيمة': 'I explain the value',
    'بقلل السعر': 'I cut the price',
    'بسأله عن مقارنته': 'I ask what he is comparing to',
    'بسكت وبكمل': 'I say nothing and carry on',
    'بسيبه يمشي': 'I let him walk',
    'أيوه في جملة': 'Yes, one sentence',
    'بحتاج وقت': 'I need time',
    'بصعوبة': 'With difficulty',
    'مش بعرف': 'I can\'t',
    'منافس أرخص': 'A cheaper competitor',
    'منافس أكبر': 'A bigger competitor',
    'منافس محلي صغير': 'A small local competitor',
    'مفيش منافسة واضحة': 'No clear competition',
    'أنا لوحدي': 'Me alone',
    'فريق داخلي': 'In-house team',
    'موزعين أو وكلاء': 'Distributors or agents',
    'أونلاين بس': 'Online only',
    'مختلط': 'Mixed',
    'واحد': 'One',
    '٢ – ٣': '2 – 3',
    '٤ – ١٠': '4 – 10',
    'أكثر من ١٠': 'More than 10',
    'مبتدئين': 'Beginners',
    'متوسط': 'Medium',
    'محترفين': 'Professionals',
    'لا': 'No',
    'مرة': 'Once',
    'أكثر من مرة': 'More than once',
    'مفيش': 'None',
    '١ – ٢': '1 – 2',
    '٣ – ٥': '3 – 5',
    'أكثر من ٥': 'More than 5',
    'زيارات ميدانية': 'Field visits',
    'تليفون': 'Phone',
    'واتساب': 'WhatsApp',
    'سوشيال ميديا': 'Social media',
    'ترشيحات': 'Referrals',
    'معارض': 'Trade shows',
    'المندوب': 'The rep',
    'مفيش حد': 'Nobody',
    'حسب العميل': 'Depends on the client',
    'نفس اليوم': 'Same day',
    '١ – ٢ يوم': '1 – 2 days',
    'أسبوع': 'A week',
    'لما العميل يرد': 'When the client replies',
    '٣ – ٤': '3 – 4',
    '٥ – ٦': '5 – 6',
    '٧ – ٨': '7 – 8',
    '٩ – ١٠': '9 – 10',
    'أقل من أسبوع': 'Under a week',
    '٢ – ٤ أسابيع': '2 – 4 weeks',
    '١ – ٣ شهور': '1 – 3 months',
    'أكثر من ٣ شهور': 'More than 3 months',
    'أول تواصل': 'First contact',
    'بعد عرض السعر': 'After the quote',
    'في التفاوض': 'In negotiation',
    'عند الدفع': 'At payment',
    'مفيش خطوة واضحة': 'No clear step',
    'أيوه عندي ملف لكل عميل': 'Yes, a file per client',
    'جزء منه': 'Part of it',
    'لأ، كله في دماغي': 'No, it\'s all in my head',
    'على موبايلات المندوبين': 'On the reps\' phones',
    'مفيش عملاء جدد': 'No new clients',
    'بنجيب ومانقفلش': 'We get them but don\'t close',
    'بنقفل بسعر قليل': 'We close too cheap',
    'بنخسر العملاء القدام': 'We lose old clients',
    'مفيش نظام خالص': 'No system at all',
    'السعر': 'Price',
    'الثقة فينا': 'Trust in us',
    'التأخير في الرد': 'Slow reply',
    'قرار من فوق': 'A decision from above',
    'منافس سبقنا': 'A competitor got there first',
    'تدريب': 'Training',
    'شخص جديد': 'A new hire',
    'خصومات': 'Discounts',
    'إعلانات': 'Ads',
    'أقل من ٥٠ ألف جنيه': 'Under EGP 50k',
    '٥٠ – ٢٠٠ ألف': 'EGP 50 – 200k',
    '٢٠٠ – ٥٠٠ ألف': 'EGP 200 – 500k',
    'نصف – ٢ مليون': 'EGP 500k – 2m',
    'أكثر من ٢ مليون': 'Over EGP 2m',
    'نفس الرقم': 'The same number',
    'زيادة ٢٥٪': 'Up 25%',
    'زيادة ٥٠٪': 'Up 50%',
    'الضعف': 'Double',
    'أقل من ١٠٪': 'Under 10%',
    '١٠ – ٢٥٪': '10 – 25%',
    '٢٥ – ٤٠٪': '25 – 40%',
    'أكثر من ٤٠٪': 'Over 40%',
    'أيوه بأرقام': 'Yes, with numbers',
    'تقدير تقريبي': 'A rough estimate',
    'لأ': 'No',
    'صاحب الشركة': 'The company owner',
    'مدير مشتريات': 'A purchasing manager',
    'فريق أو لجنة': 'A team or committee',
    'أنا بسأل وأقرر': 'I ask and decide',
    'مش واضح': 'Not clear',
    'المقارنة بغيره': 'Comparing with someone else',
    'إجراءات جوه الشركة': 'Internal company process',
    'مفيش تأخير': 'No delay',
    'شركات': 'Companies',
    'أفراد': 'Individuals',
    'الاتنين': 'Both',
    '٢٥ – ٥٠٪': '25 – 50%',
    'أكثر من ٥٠٪': 'Over 50%',
    'عندي عميل واحد بس': 'Only one client',
    'أقل من ١٥٠ ألف جنيه': 'Under EGP 150k',
    '١٥٠ – ٦٠٠ ألف': 'EGP 150 – 600k',
    '٦٠٠ ألف – ٢ مليون': 'EGP 600k – 2m',
    'أقل من ١٠': 'Under 10',
    '١٠ – ٣٠': '10 – 30',
    '٣١ – ١٠٠': '31 – 100',
    'أكثر من ١٠٠': 'Over 100',
    '١٠ – ٣٠٪': '10 – 30%',
    '٣٠ – ٦٠٪': '30 – 60%',
    'أكثر من ٦٠٪': 'Over 60%',
    'ترشيح': 'Referral',
    'سوشيال': 'Social',
    'زيارات': 'Visits',
    'أقل من ١٠ آلاف جنيه': 'Under EGP 10k',
    '١٠ – ٣٠ ألف': 'EGP 10 – 30k',
    '٣٠ – ٧٠ ألف': 'EGP 30 – 70k',
    'أكثر من ٧٠ ألف': 'Over EGP 70k',
    'أقل من ٢٥٪': 'Under 25%',
    '٥٠ – ٧٥٪': '50 – 75%',
    'أكثر من ٧٥٪': 'Over 75%',
    'صفر – ١': '0 – 1',
    '٢ – ٣': '2 – 3',
    '٤': '4',
    '٥': '5',
    'شهر': 'A month',
    'أكثر من شهر': 'More than a month',
    '٣ – ١٠': '3 – 10',
    'دفع كامل': 'Paid in full',
    'دفع بعد تفاوض': 'Paid after negotiating',
    'قال هيفكر': 'Said he would think',
    'رفض': 'Refused',
    'أقل من ٣ شهور': 'Under 3 months',
    '٣ – ٦ شهور': '3 – 6 months',
    '٦ – ١٢ شهر': '6 – 12 months',
    'أكثر من سنة': 'Over a year',
    'مفيش قناة لسه': 'No channel yet',
    'أقل من ٥': 'Under 5',
    '٥ – ١٠': '5 – 10',
    '١٠ – ٢٠': '10 – 20',
    'أكثر من ٢٠': 'Over 20',
    '٧ وأكثر': '7 or more',
    'أقل من أسبوعين': 'Under 2 weeks',
    '٦ – ١٠': '6 – 10',
    'أقل من الهدف': 'Below target',
    'الهدف × ١': 'Target × 1',
    'الهدف × ٢': 'Target × 2',
    'الهدف × ٣ أو أكثر': 'Target × 3 or more',
    '٥ – ٩': '5 – 9',
    '١٠ – ١٤': '10 – 14',
    'أكثر من ١٤': 'Over 14',
    '١ – ٢ أسبوع': '1 – 2 weeks',
    'أقل من النص': 'Under half',
    'حوالي النص': 'About half',
    'أكثر من النص': 'Over half',
    'الكل': 'All',
    'أقل من ٣': 'Under 3',
    '٣ – ٦': '3 – 6',
    '٦ – ٩': '6 – 9',
    'أكثر من ٩': 'Over 9',

    /* ---------- stage two ---------- */
    'امشي معايا في آخر ٣ صفقات اتأخرت: العميل كان واقف في أنهي خطوة، ومين كان المفروض يتحرك، وإيه اللي حصل فعلاً؟':
      'Walk me through the last 3 deals that stalled: which step was the client stuck on, who was supposed to move, and what actually happened?',
    'احكيلي آخر مرة العميل قال «غالي»: إيه اللي قلته بالحرف، وإيه اللي رد عليه؟':
      'Tell me about the last time a client said "too expensive": what did you say word for word, and how did he answer?',
    'لما بتسيب الصفقة لمندوب لوحده، إيه أول حاجة بتختلف عن طريقة شغلك إنت؟':
      'When you leave a deal to a rep alone, what is the first thing that differs from how you work?',
    'احكيلي عن آخر مندوب مشي: كان شغال إزاي، وإيه اللي اتغير بعد ما مشي؟':
      'Tell me about the last rep who left: how did he work, and what changed after he left?',
    'لو حطينا رقم لنجاح التدريب، إيه الرقم اللي إنت نفسك تشوفه بعد ٣ شهور؟':
      'If we put a number on the training\'s success, which number do you want to see after 3 months?',
    'أكبر عميل عندك: إزاي بدأ، وإيه اللي ممكن يحصل لو مشي؟':
      'Your biggest client: how did it start, and what happens if he leaves?',
    'مين طلب التدريب، وإنت شخصياً عايز تطلع منه بإيه؟': 'Who asked for the training, and what do you personally want out of it?',
    'إزاي أسبوعك بيمشي فعلاً؟ إمتى بتبقى فاضي وقادر تركز؟': 'How does your week actually run? When are you free and able to focus?',
    'اتكلم ٣ دقايق عن مسار الصفقة عندكم من أول لمسة لحد الفلوس، بمثال حقيقي.':
      'Talk for 3 minutes about your deal path from first touch to cash, with a real example.',
    'إيه أقوى حجة عندكم بتبني قيمة المنتج، وليه مش بتتقال كل مرة؟':
      'What is your strongest argument that builds product value, and why isn\'t it said every time?',
    'أوصفلي المشكلة بمثال واحد حصل الشهر ده: الموقف، كلام العميل، اللي عملتوه، والنتيجة.':
      'Describe the problem with one example from this month: the situation, what the client said, what you did, and the result.',
    'اقرالي الأرقام اللي في دماغك: مبيعات الشهر، عدد الصفقات، ونسبة اللي بيدفعوا. تقريبي مش مشكلة.':
      'Give me the numbers in your head: this month\'s sales, deal count, and the share who pay. Rough is fine.',

    /* ---------- learner questions ---------- */
    'آخر حاجة اتعلمتها وثبتت معاك، إيه شكلها؟': 'The last thing you learned that stuck, what did it look like?',
    'اتعلمتها من شغل حقيقي': 'From real work',
    'من حد بيعلمني': 'From someone teaching me',
    'من فيديو أو كورس': 'From a video or course',
    'من قراية': 'From reading',
    'من الغلط والتجربة': 'From mistakes and trial',
    'قد إيه بيفضل معاك اللي بتتعلمه بعد شهر؟': 'How much of what you learn stays with you after a month?',
    'آخر تدريب أخدته، إيه اللي حصل بعده؟': 'The last training you took, what happened after it?',
    'طبّقت جزء كبير منه': 'I applied a good part of it',
    'طبّقت حاجات بسيطة': 'I applied small things',
    'اتنسي خالص': 'Forgotten entirely',
    'ماخدتش تدريب قبل كده': 'I never took training before',
    'أكبر سبب إن التدريب القديم مانفعش؟': 'The biggest reason the old training did not work?',
    'مفيش وقت للتطبيق': 'No time to apply it',
    'المدير مش داعم': 'The manager does not support it',
    'المحتوى بعيد عن شغلي': 'The content was far from my work',
    'مانفعش من الأول': 'It never worked to begin with',
    'مفيش تدريب قبل كده': 'No training before',
    'إيه أحسن وقت في يومك للتفكير والتعلّم؟': 'The best time in your day for thinking and learning?',
    'الصبح بدري': 'Early morning',
    'الضهر': 'Midday',
    'بعد العصر': 'Late afternoon',
    'بالليل': 'At night',
    'بيتغير يوم بيوم': 'Changes day to day',
    'كام ساعة في الأسبوع تقدر تدّي للتدريب فعلاً؟': 'How many hours a week can you really give to training?',
    'أقل من ساعة': 'Under an hour',
    'ساعة – ٣': '1 – 3 hours',
    '٣ – ٦': '3 – 6 hours',
    'أكثر من ٦': 'Over 6 hours',
    'آخر مرة عملت الحاجة دي بنفسك، النتيجة كانت إيه؟': 'The last time you did this yourself, what was the result?',
    'عملتها لوحدي صح': 'Did it alone, right',
    'عملتها بمساعدة': 'Did it with help',
    'حاولت واتلخبطت': 'Tried and got lost',
    'ما عملتهاش قبل كده': 'Never did it before',
    'قيّم نفسك في المهارة دي النهارده': 'Rate yourself on this skill today',
    'إيه اللي لازم يختلف بعد التدريب؟': 'What has to be different after the training?',
    'أقفل صفقات أكتر': 'Close more deals',
    'أتعامل مع الاعتراضات': 'Handle objections',
    'أوصل لعملاء جدد': 'Reach new clients',
    'أظبط فريق أو حد معايا': 'Fix a team or someone with me',
    'أبني نظام بيع': 'Build a sales system',
    'لو التدريب منفعش، إيه اللي هيتأثر؟': 'If the training fails, what gets hit?',
    'دخلي الشهري': 'My monthly income',
    'شغلي أو وظيفتي': 'My job',
    'سمعتي مع العملاء': 'My reputation with clients',
    'الفريق اللي معايا': 'The team with me',
    'مفيش حاجة كبيرة': 'Nothing major',
    'مين قرر إنك تاخد التدريب؟': 'Who decided you take the training?',
    'أنا نفسي': 'Me myself',
    'صاحب الشغل': 'The business owner',
    'مديري': 'My manager',
    'شريك': 'A partner',
    'حد تاني': 'Someone else',
    'قد إيه إنت شخصياً متحمس للتدريب؟': 'How personally keen are you on the training?',
    'إيه أكتر حاجة هتمنعك تطبّق اللي هتتعلمه؟': 'What will most stop you applying what you learn?',
    'ضغط الشغل اليومي': 'Daily work pressure',
    'مفيش صلاحية أغيّر': 'No authority to change',
    'الفريق مش متعاون': 'The team does not cooperate',
    'مفيش عائق': 'No obstacle',
    'أطول مدة تقدر تركز فيها على حاجة صعبة؟': 'The longest you can focus on something hard?',
    '١٥ دقيقة': '15 minutes',
    '٣٠ دقيقة': '30 minutes',
    'ساعة': 'An hour',
    'أكثر من ساعة': 'Over an hour',
    'الجلسة الطويلة بتعملك إيه؟': 'What does a long session do to you?',
    'بفضل مركز': 'I stay focused',
    'بتعب بعد نص الوقت': 'I tire halfway',
    'بفقد التركيز خالص': 'I lose focus completely',
    'باحب الجلسات القصيرة': 'I prefer short sessions',
    'هتتعلم فين؟': 'Where will you learn?',
    'مكتب لوحدي': 'My own office',
    'مكتب مشترك': 'Shared office',
    'من البيت': 'From home',
    'في التنقل': 'On the move',
    'بيتغير': 'It changes',
    'إيه الأدوات اللي معاك؟': 'What tools do you have?',
    'لابتوب': 'Laptop',
    'موبايل': 'Phone',
    'نت ثابت': 'Stable internet',
    'ورق ودفتر': 'Paper and notebook',
    'مفيش أدوات': 'No tools',
    'الميزانية المخصصة للتدريب؟': 'Budget set aside for training?',
    'أقل من ٥ آلاف': 'Under EGP 5k',
    '٥ – ٢٠ ألف': 'EGP 5 – 20k',
    '٢٠ – ٥٠ ألف': 'EGP 20 – 50k',
    'أكثر من ٥٠ ألف': 'Over EGP 50k',
    'إيه اللي مستعد تسيبه عشان تحضر؟': 'What are you ready to drop to attend?',
    'وقت فراغي': 'My free time',
    'شغل مدفوع': 'Paid work',
    'اجتماعات': 'Meetings',
    'حاجات عائلية': 'Family things',
    'مش قادر أسيبه حاجة': 'I can\'t drop anything',
    'لما حد يقولك غلطت، إيه أول حاجة بتحصل معاك؟': 'When someone tells you that you got it wrong, what happens first?',
    'بسأل عن التفاصيل': 'I ask for details',
    'بدافع عن نفسي': 'I defend myself',
    'بزعل وبسكت': 'I get upset and go quiet',
    'بحاول أصلح على طول': 'I try to fix it straight away',
    'بتضايق وبكمل': 'I get annoyed and carry on',
    'هتتعلم لوحدك ولا مع فريق؟': 'Will you learn alone or with a team?',
    'لوحدي': 'Alone',
    'مع فريق صغير': 'With a small team',
    'مع الفريق كله': 'With the whole team',
    'مع شريك': 'With a partner',
    'لو مع فريق، مين هيشد الباقي؟': 'If with a team, who pulls the rest?',
    'أنا': 'Me',
    'المدير': 'The manager',
    'أقوى واحد فيهم': 'The strongest of them',
    'مش مع فريق': 'Not with a team'
  };

  function norm(s) { return digits(String(s)).replace(/\u060C/g, ','); }

  var DN = null;
  function buildDict() {
    DN = {};
    var k;
    for (k in D) DN[norm(k)] = D[k];
    for (k in Q) DN[norm(k)] = Q[k];
  }

  function dict(s) {
    if (!DN) buildDict();
    var k = norm(s).trim();
    var hit = DN[k];
    return hit === undefined ? null : hit;
  }

  var DIG = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' };
  function digits(s) { return s.replace(/[٠-٩]/g, function (c) { return DIG[c] || c; }); }

  var PAT = [
    [/^([\d\u0660-\u0669]+)\s*من\s*([\d\u0660-\u0669]+)\s*سؤال\s*·\s*([\d\u0660-\u0669]+)٪$/, '$1 of $2 questions · $3%'],
    [/^أوزان البعد ده في كلامه:\s*(.*)$/, 'Weight of this dimension in his words: $1'],
    [/^محدد:\s*(.*)$/, 'Set: $1'],
    [/\s*\(ظهر في كلامه:\s*(.*)\)$/, function (m, words) {
      var map = { 'هدف': 'target', 'متابعه': 'follow-up', 'اغلي': 'more expensive', 'مندوب': 'rep',
        'بيبيع': 'sells', 'بيسيب': 'drops', 'عرض': 'quote', 'جنيه': 'EGP', 'الف': 'k', 'متابعة': 'follow-up' };
      var out = words.split(/[,\u060C]/).map(function (w) {
        var t = w.trim();
        return map[t] || t;
      }).join(', ');
      return ' (found in his words: ' + out + ')';
    }],
    [/٪/g, '%'], [/،/g, ','],
    [/^جوجل رفضت الطلب:\s*(.*)$/, 'Google rejected the request: $1'],
    [/ديسمبر/g, 'December'], [/يناير/g, 'January'], [/فبراير/g, 'February'], [/مارس/g, 'March'],
    [/أبريل/g, 'April'], [/مايو/g, 'May'], [/يونيو/g, 'June'], [/يوليو/g, 'July'],
    [/أغسطس/g, 'August'], [/سبتمبر/g, 'September'], [/أكتوبر/g, 'October'], [/نوفمبر/g, 'November'],
    [/[\d\u0660-\u0669]+\s*عميل محفوظ على الجهاز/, '$1 clients stored on this device'],
    [/^([\d\u0660-\u0669]+)\s*من\s*([\d\u0660-\u0669]+)$/, '$1 of $2'],
    [/سؤال\s*(\d+)\s*من\s*(\d+)/, 'Question $1 of $2'],
    [/·\s*ديسمبر\s*/, '· December '], [/·\s*يناير\s*/, '· January '], [/·\s*فبراير\s*/, '· February '],
    [/·\s*مارس\s*/, '· March '], [/·\s*أبريل\s*/, '· April '], [/·\s*مايو\s*/, '· May '],
    [/·\s*يونيو\s*/, '· June '], [/·\s*يوليو\s*/, '· July '], [/·\s*أغسطس\s*/, '· August '],
    [/·\s*سبتمبر\s*/, '· September '], [/·\s*أكتوبر\s*/, '· October '], [/·\s*نوفمبر\s*/, '· November '],
    [/\sم$/, ' PM'], [/\sص$/, ' AM'],
    [/^(متوسط|دقيق|سريع)\s*\(([^)]*)\)/, function (m, name, size) {
      var n = { 'متوسط': 'Medium', 'دقيق': 'Large', 'سريع': 'Fast' }[name] || name;
      return n + ' (' + size + ')';
    }],
    [/^([\d\u0660-\u0669]+)\s*حرف/, '$1 chars'], [/جيجا/, 'GB'], [/ميجا/, 'MB'],
    [/^(متوسط|دقيق|سريع)/, function (m) { return ({'متوسط': 'Medium', 'دقيق': 'Large', 'سريع': 'Fast'})[m] || m; }],
    [/^شركة صغيرة/, 'Small business'], [/^شركة كبيرة/, 'Large business'],
    [/^صاحب مشروع/, 'Business owner'], [/^فريلانسر/, 'Freelancer'], [/^مبتدئ/, 'About to start']
  ];
  function patt(s) {
    var out = s;
    for (var i = 0; i < PAT.length; i++) out = out.replace(PAT[i][0], PAT[i][1]);
    return out === s ? null : out;
  }

  var KEYS = null;
  function sub(s) {
    if (!KEYS) {
      if (!DN) buildDict();
      KEYS = Object.keys(DN).filter(function (k) { return k.length >= 4; });
      KEYS.sort(function (a, b) { return b.length - a.length; });
    }
    var out = s;
    for (var i = 0; i < KEYS.length; i++) {
      if (out.indexOf(KEYS[i]) >= 0) out = out.split(KEYS[i]).join(DN[KEYS[i]]);
    }
    return out;
  }

  var busy = false;
  var mo = null;
  var applyCount = 0;
  var applyWindowStart = 0;

  function apply(root) {
    if (lang !== 'en' || busy) return;
    var now = Date.now();
    if (now - applyWindowStart > 1000) { applyWindowStart = now; applyCount = 0; }
    if (++applyCount > 60) {
      if (mo) { try { mo.disconnect(); } catch (e) {} mo = null; }
      return;
    }
    busy = true;
    if (mo) { try { mo.disconnect(); } catch (e) {} }
    try {
      var w = document.createTreeWalker(root || document.body, NodeFilter.SHOW_TEXT, null);
      var n, list = [];
      while ((n = w.nextNode())) list.push(n);
      list.forEach(function (node) {
        var v = node.nodeValue;
        if (!v || !v.trim()) return;
        // النصوص اللي عليها data-no-i18n بتفضل زي ما هي (نصوص التحليل والمصادر)
        var par = node.parentElement;
        if (par && par.closest && par.closest('[data-no-i18n]')) return;
        var base = norm(v);
        var hit = dict(base);
        var out = hit ? base.replace(base.trim(), hit) : (patt(base) || base);
        out = sub(out);
        if (/[٠-٩]/.test(out)) out = digits(out);
        if (out !== v) node.nodeValue = out;
      });
      var nodes = (root || document.body).querySelectorAll('[placeholder]');
      for (var i = 0; i < nodes.length; i++) {
        var ph = nodes[i].getAttribute('placeholder');
        var t = dict(ph);
        if (t && t !== ph) nodes[i].setAttribute('placeholder', t);
      }
    } catch (e) {} finally {
      busy = false;
      if (mo) { try { mo.observe(document.body, { childList: true, subtree: true }); } catch (e) {} }
    }
  }

  function setLang(l) {
    lang = (l === 'ar') ? 'ar' : 'en';
    try { localStorage.setItem(KEY, lang); } catch (e) {}
    var h = document.documentElement;
    h.setAttribute('lang', lang === 'en' ? 'en' : 'ar');
    h.setAttribute('dir', lang === 'en' ? 'ltr' : 'rtl');
    if (lang === 'ar') { location.reload(); return; }
    apply(document.body);
  }

  function telegramHint(el) {
    var en = lang === 'en';
    var lines = en ? [
      '1. Open the chat with the client in Telegram Desktop.',
      '2. Right-click the voice message and choose "Save As…".',
      '3. Drag the saved file into the box above.'
    ] : [
      '١. افتح الشات مع العميل على تيليجرام للكمبيوتر.',
      '٢. كليك يمين على الرسالة الصوتية واختار «حفظ باسم».',
      '٣. اسحب الملف اللي اتحفظ فوق في الصندوق.'
    ];
    var card = el('div', { class: 'card hint-card' }, [
      el('h2', { text: en ? 'From Telegram Desktop' : 'من تيليجرام للكمبيوتر' })
    ]);
    lines.forEach(function (t) { card.appendChild(el('div', { class: 'hint', text: t, style: 'margin:4px 0' })); });
    return card;
  }

  window.I18N = {
    get lang() { return lang; },
    set: setLang,
    apply: apply,
    tr: function (s) { return (lang === 'en' && dict(s)) || s; },
    telegramHint: telegramHint,
    _loc: function (s) {
      var base = norm(s);
      var hit = dict(base);
      var out = hit ? base.replace(base.trim(), hit) : (patt(base) || base);
      out = sub(out);
      return digits(out);
    }
  };

  document.addEventListener('DOMContentLoaded', function () {
    var h = document.documentElement;
    h.setAttribute('lang', lang === 'en' ? 'en' : 'ar');
    h.setAttribute('dir', lang === 'en' ? 'ltr' : 'rtl');
    if (lang !== 'en') return;
    apply(document.body);
    mo = new MutationObserver(function () {
      if (busy) return;
      apply(document.body);
    });
    mo.observe(document.body, { childList: true, subtree: true });
  });
})();
