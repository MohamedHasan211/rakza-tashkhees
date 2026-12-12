/* fix-ui-guards.test.js — حراسة الأجزاء اللي بتشتغل جوه الشاشة أو جوه البرنامج نفسه،
   فمش ممكن تتقاس من غير نافذة: كل تحقق هنا مربوط بعيب من المراجعة المستقلة على 1.2.41،
   ولو الكود رجع لشكله القديم التحقق بيفشل.
   اللي ليه اختبار سلوك كامل في ملف تاني: #١٢ و#١٣ في fix-12-13-rules، #١٧ و#١٨ في fix-17-18-engine،
   والتلاتة الأوائل (#١ #٢ #٣) في review-*.test.js بتاعة المراجع نفسه. */
'use strict';
const P = require('./_paths');
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

const ui = fs.readFileSync(path.join(P.uiDir, 'ui.js'), 'utf8');
const main = fs.readFileSync(P.mainFile, 'utf8');
const rules = fs.readFileSync(path.join(P.uiDir, 'rules.js'), 'utf8');
const engine = fs.readFileSync(path.join(P.uiDir, 'engine.js'), 'utf8');

/* #٦ — نسخة احتياطية قبل كل كتابة، وملف باظ بيتعزل بدل ما يتمسح */
ok(/function rotateDataBackup\(\)/.test(main), '#٦: مفيش دالة بتدوّر النسخ الاحتياطية');
ok(/rotateDataBackup\(\);/.test(main) && /state:save/.test(main), '#٦: الحفظ مابيستدعيش النسخ الاحتياطية');
ok(/\.corrupt-/.test(main), '#٦: الملف الباظ مابيتعزلش في ملف جانبي');
ok(/ipcMain\.handle\('state:health'/.test(main), '#٦: مفيش قناة بتقول حالة الملفات والنسخ');

/* #١٠ — حارس التصدير بيمنع المعرّفات الداخلية، وبيمرّر الكلمات العادية */
ok(/var KNOWN_IDS = \[/.test(main) && /function looksInternalId/.test(main), '#١٠: مفيش حارس للمعرّفات الداخلية في التصدير');
ok(/var ID_PATTERN = \/\^\(q\|t\|c\|learn\)_/.test(main), '#١٠: مفيش نمط لمعرّفات الأسئلة في الحارس');
ok(/function looksInternalId\(text\) \{\n  var v = String\(text === undefined/.test(main), '#١٠: الحارس لسه بياخد أي كلمة لاتينية، مش الرمز الداخلي بس');
const knownIds = (main.match(/var KNOWN_IDS = \[([^\]]*)\]/) || [])[1] || '';
ok(knownIds.indexOf("'whatsapp'") < 0 && knownIds.indexOf("'saas'") < 0,
  '#١٠: «whatsapp» أو «saas» اتحطوا في قايمة الرموز الداخلية، فالفورم هيتقفل بسبب كلمة عادية');

/* #١١ — التناقضات اللي نصها تحذير مش تعارض */
['تناقض ٣', 'تناقض ٦', 'تناقض ٧'].forEach(function (id) {
  const line = rules.split('\n').filter(function (l) { return l.indexOf("id: '" + id + "'") >= 0; })[0] || '';
  ok(/kind: 'warning'/.test(line), '#١١: ' + id + ' لسه بيتحسب تعارض مش تحذير');
});
ok(/c\.kind === 'conflict' && c\.dims/.test(rules), '#١١: التحذير لسه بينقص الثقة');

/* #٢١ — اسم ملف التصدير بالثانية وبتاريخ محلي */
ok(/now\.getSeconds\(\)\)\.padStart\(2, '0'\)/.test(main), '#٢١: اسم ملف التصدير مش فيه الثواني — تصديرين في نفس الدقيقة بيمسحوا بعض');
ok(/now\.getFullYear\(\)/.test(main) && !/new Date\(\)\.toISOString\(\)\.slice\(0, 19\)\.replace\(\/\[:\.\]\/g, '-'\)/.test(main), '#٢١: التاريخ لسه UTC');

/* #٢٢ — قناة الصوت بترفض أي مسار مش من نافذة الاختيار */
ok(/PICKED_AUDIO\[full\]/.test(main), '#٢٢: قناة قراءة الصوت مابتفلترش المسارات');

/* #٢٣ — زر «التالي: الفورم» بيحسب الحالة وقت الضغط، ومكتوب عليه اسمه دايماً */
const defBlock = ui.slice(ui.indexOf("'data-gate': 'definition'") - 1200, ui.indexOf("'data-gate': 'definition'") + 900);
ok(/var now = window\.RakzaDef \? window\.RakzaDef\.status\(state\.definition \|\| \{\}\)/.test(defBlock),
  '#٢٣: زر التعريف لسه بيقرا حالة وقت الرسم، فالكتابة بالإيد مابتفكّش القفل');
ok(/التالي: الفورم/.test(defBlock), '#٢٣: اسم الزر اتغير — لازم يفضل «التالي: الفورم»');

/* #٢٤ — زر «شوف التحليل» بيحسب الحالة وقت الضغط */
const ansBlock = ui.slice(ui.indexOf('#٢٤'), ui.indexOf('#٢٤') + 1400);
ok(/var now = analysisOf\(rec\)/.test(ansBlock), '#٢٤: زر التحليل لسه بيقرا حالة وقت الرسم');
ok(/toast\(/.test(ansBlock), '#٢٤: الزر مابيقولش ليه مقفول');

/* #٢٥ — الاستعادة بتتأكد إن الملف ملف راكزا، وبتاخد نسخة قبل ما تستبدل */
ok(/function looksLikeRakzaBackup/.test(ui), '#٢٥: الاستعادة مابتفلترش الملفات');
ok(/looksLikeRakzaBackup\(parsed\)/.test(ui), '#٢٥: الفلتر مش مستخدم في مسار الاستعادة');

/* #٢٦ — كارت التلات تحليلات مابيوعدش بحاجة مش مقاسة */
ok(/التحليل ومدخلاته/.test(ui), '#٢٦: اسم الكارت لسه بيوعد بتلات تحليلات مستقلة');
ok(/التحليل ٣ هو التحليل ٢ بعد ما تتسجل نتيجة الاختبار/.test(ui), '#٢٦: الشرح لسه مابيقولش إن التحليل التالت = التاني + الاختبار');
ok(!/تلات تحليلات مستقلة|ثلاث تحليلات مستقلة/.test(ui), '#٢٦: لسه فيه وعد بتلات تحليلات مستقلة');

/* #٢٧ — تقرير العميل بيتفرّغ لو فحص التسريب فشل */
ok(/text = leak\.ok \? RakzaReports\.clientText\(repObj\) : ''/.test(ui), '#٢٧: تقرير العميل لسه بيتكتب وهو فيه تسريب');

/* #٢٨ — تغيير نوع العميل بيقول قبل ما يمسح التعديلات */
ok(/تغيير نوع العميل بيعيد بناء الفورم من الأول/.test(ui), '#٢٨: تغيير النوع لسه بيمسح تعديل نص الأسئلة من غير سؤال');

/* #٢٩ — الاعتماد بيعيد استخدام عميل فاضي بدل ما يكدّس */
ok(/\/\* #٢٩/.test(ui) && /if \(blank\) \{/.test(ui), '#٢٩: كل اعتماد لسه بيعمل عميل فاضي جديد');

/* #٣٢ — مفيش توقيت مخترع بعد تعديل نص فويس نوت */
ok(!/from: i \* 3/.test(ui), '#٣٢: التوقيت المخترع (i * 3) لسه موجود');
ok(/untimed: true/.test(ui), '#٣٢: المقاطع المعدّلة مش متعلّم عليها إنها من غير توقيت');
ok(/if \(ms === null \|\| ms === undefined \|\| ms === ''\) return 'من غير توقيت'/.test(ui), '#٣٢: دالة التوقيت لسه بتطبع ٠:٠٠ للي مالوش وقت');

/* #٣٣ — التوزيع مابيمسحش الإسناد اليدوي */
ok(/if \(!\(q\.answer && q\.answer\.manual\)\) q\.answer = null/.test(ui), '#٣٣: التوزيع لسه بيصفّر اللي اتربط بإيد');

/* #٣٤ — سحب نفس رد الاختبار مرتين مابيتسجلش مرتين */
ok(/String\(t\.responseId \|\| ''\) === rid/.test(ui), '#٣٤: مفيش فحص لرد اتسحب قبل كده');
/* الفحص لازم يبقى قبل الحفظ، وإلا الرد بيتسجل والفحص بعده مايفيدش */
const iCheck = ui.indexOf("String(tg.lastPullResponseId || '') === rid");
const iPush = ui.indexOf('testsOf(rec).push(');
ok(iCheck > 0 && iPush > 0 && iCheck < iPush, '#٣٤: فحص الرد المكرر مش قبل الحفظ');

/* #٣٥ — كل الأحكام بتتعرض، مش أول أربعة */
ok(!/R\.verdicts\.slice\(0, *4\)/.test(ui), '#٣٥: لسه فيه قص لأول ٤ أحكام في شاشة النتيجة');
ok(!/\.verdicts \|\| \[\]\)\.slice\(0, *4\)/.test(ui), '#٣٥: لسه فيه قص لأول ٤ أحكام');

/* #٣٦ — خانات الجدول المرجعي مربوطة بمسودة مش بإنهاء الرسم */
ok(/var benchRows = \{\}/.test(ui) && /function benchRow\(dim\)/.test(ui), '#٣٦: صفوف الجدول المرجعي لسه بتتبني من الأول كل رسم');
ok(/delete benchRows\[dim\]/.test(ui), '#٣٦: المسودة مابتتفضاش بعد الحفظ');

/* #٣٨ — خطأ التحليل بيتسجل بدل ما يختفي */
ok(/LAST_ANALYSIS_ERROR = String/.test(ui), '#٣٨: خطأ التحليل لسه بيضيع');

/* #٣٩ — أي خطأ في الرسم بيطلع كارت بدل شاشة بيضا */
ok(/function renderInner/.test(ui) && /try \{ return renderInner\(\); \}/.test(ui), '#٣٩: الرسم لسه من غير حماية');

/* #٤٠ — createForm بيتقفل بالمودال بتاعه لو رمى استثناء */
ok((ui.match(/attempt\(\)\.catch\(/g) || []).length >= 2, '#٤٠: فيه مكان لسه بينادي createForm من غير catch');

/* #٤١ — كل الردود قابلة للاختيار، مش أول ٦ */
ok(!/list\.slice\(0, 6\)\.map/.test(ui), '#٤١: لسه أول ٦ ردود بس اللي بيتعرضوا');
ok(/الردود اللي بعده/.test(ui), '#٤١: مفيش طريقة توصل للردود اللي بعد الأولى');

/* #٤٢ — سجل جوجل بيتدمج مش بيستبدل */
ok(!/rec\.google = \{\n/.test(ui), '#٤٢: rec.google لسه بيستبدل الكائن كله');
ok((ui.match(/Object\.assign\(\{\}, rec\.google \|\| \{\}/g) || []).length >= 2, '#٤٢: فيه مكان لسه بيستبدل سجل جوجل');

/* #٤٣ — «سجل شكوى» بياخد نص السؤال زي ما الخانة بتقول */
ok(/مفيش سؤال بالنص ده في الفورم/.test(ui), '#٤٣: خانة الشكوى لسه بترفض أي نص حر');
ok(/Q\.log\(state, qid, 'complaint'/.test(ui), '#٤٣: المعرّف المحوّل مش هو اللي بيتسجل');

/* المحرك: الفورم بيمر على التقاعد (#١٧) — الربط الكامل في fix-17-18-engine */
ok(/if \(window\.RakzaQlog\) \{\n      sections\.forEach/.test(engine), '#١٧: التقاعد لسه مش متطبق على كل أسئلة الفورم');

if (fail) { console.log('fix-ui-guards.test.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }
console.log('fix-ui-guards.test.js: ' + pass + ' تحقق');
