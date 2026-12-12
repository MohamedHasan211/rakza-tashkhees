/* google-export.test.js — الفورم لازم يطلع منه ملف من غير جوجل.
   العيب اللي حصل: زر «حوّله لجوجل فورم» وقف بـ «The OAuth client was disabled» —
   اعتماد جوجل اللي البرنامج بيستخدمه اتقفل، والرسالة وصلت إنجليزي جوه نافذة عربية،
   ومكانش قدام محمد أي طريق تاني. الاختبار بيمسك:
   ١) تصدير الفورم كملف (HTML للطباعة + TXT للأسئلة) — من غير نت ولا حساب.
   ٢) إن رسالة جوجل الإنجليزي مابتعدّيش للشاشة زي ما هي.
   ٣) إن التصدير موجود في نفس الكارت، مش مخبّي في مكان تاني. */
const P = require('./_paths');
const fs = require('fs');
const path = require('path');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const main = fs.readFileSync(P.mainFile, 'utf8');
const ui = fs.readFileSync(path.join(P.uiDir, 'ui.js'), 'utf8');
const preload = fs.readFileSync(path.join(path.dirname(P.mainFile), 'preload.js'), 'utf8');

/* ---------- ١) التصدير نفسه ---------- */
ok(main.indexOf("ipcMain.handle('form:export'") >= 0, 'مفيش تصدير فورم كملف في main');
ok(preload.indexOf('exportForm:') >= 0, 'الواجهة مالهاش طريق للتصدير');

const a = main.indexOf('var BARE_ID =');
const b = main.indexOf("ipcMain.handle('form:export'");
ok(a > 0 && b > a, 'مفيش دالة بناء ملف التصدير');
const build = new Function(main.slice(a, b).trim() + '\nreturn formExportFiles;')();

const spec = {
  title: 'فورم تشخيص — تجربة',
  description: 'سطر وصف',
  sections: [
    { title: 'الجزء ١', questions: [
      { type: 'choice', title: 'سؤال اختيار؟', options: ['أ', 'ب'], required: true },
      { type: 'text', title: 'سؤال كتابة؟', required: true }
    ] },
    { title: 'الجزء ٢', questions: [
      { type: 'scale', title: 'سؤال مقياس؟', lowLabel: 'ضعيف', highLabel: 'قوي', required: true }
    ] }
  ]
};
const out = build(spec);
ok(out.questions === 3, 'عدد الأسئلة في الملف ' + out.questions + ' مش ٣');
ok(/<html lang="ar" dir="rtl">/.test(out.html), 'ملف الطباعة مش عربي RTL');
ok(out.html.indexOf('سؤال اختيار؟') >= 0 && out.html.indexOf('سؤال مقياس؟') >= 0, 'الأسئلة مش في ملف الطباعة');
ok(out.html.indexOf('ضعيف') >= 0 && out.html.indexOf('قوي') >= 0, 'أطراف المقياس مش في ملف الطباعة');
ok(out.html.indexOf('page-break-inside:avoid') >= 0, 'السؤال ممكن يتقطع بين صفحتين في الطباعة');
ok(out.txt.indexOf('1) سؤال اختيار؟') >= 0 && out.txt.indexOf('   - أ') >= 0, 'ملف الأسئلة مش فيه السؤال واختياراته');
ok(out.txt.indexOf('[اختيار واحد]') >= 0 && out.txt.indexOf('[مقياس ١–٥]') >= 0, 'نوع السؤال مش مكتوب في ملف الأسئلة');
/* مفيش أسئلة = مفيش ملف */
ok(build({ title: 'فاضي', sections: [] }).questions === 0, 'فورم من غير أسئلة طلّع ملف');
/* الملف بيتكتب جنب بعضه: HTML و TXT */
ok(main.indexOf("htmlPath.replace(/\\.html?$/i, '') + '.txt'") >= 0, 'ملف الأسئلة مش بيتكتب جنب ملف الطباعة');

/* ---------- ١-ب) ممنوع رمز داخلي في ورقة العميل ---------- */
const BARE = /^[a-z][a-z0-9_.-]*$/;
const withId = build({ title: 'فورم', sections: [{ title: 'الجزء ١', questions: [{ type: 'choice', title: 'نوع العميل', options: ['owner'], required: true }] }] });
ok(withId.refused === true, 'اختيار برمز داخلي (owner) عدّى وبني ملف');
ok(withId.questions === 0, 'اتبنى ملف رغم الرفض');
ok(/[\u0600-\u06FF]/.test(withId.error || ''), 'سبب الرفض مش عربي: ' + withId.error);
ok((withId.error || '').indexOf('owner') >= 0, 'سبب الرفض مابيقولش أنهي رمز: ' + withId.error);
ok((withId.offenders || []).length === 1, 'عدد الرموز الداخلية المتعلَّمة ' + (withId.offenders || []).length + ' مش ١');

/* الملف النضيف: مفيش ولا كلمة لاتينية صغيرة في الأسئلة/الاختيارات */
const bodyOnly = out.html.replace(/<style>[\s\S]*?<\/style>/g, '');
const cleanHtmlText = (bodyOnly.match(/>([^<>]+)</g) || []).map(function (t) { return t.slice(1, -1).trim(); }).filter(Boolean);
const badWords = cleanHtmlText.filter(function (t) { return t.split(/\s+/).some(function (w) { return BARE.test(w); }); });
ok(badWords.length === 0, 'فيه كلمة لاتينية صغيرة في ملف الطباعة: ' + badWords.slice(0, 3).join(' | '));
const badTxt = out.txt.split('\n').filter(function (l) { return /^\s*[-\d)]*\s*[a-z][a-z0-9_.-]*\s*$/.test(l); });
ok(badTxt.length === 0, 'فيه سطر برمز داخلي في ملف الأسئلة: ' + badTxt.slice(0, 3).join(' | '));

/* ---------- ٢) رسالة جوجل الإنجليزي ---------- */
const g1 = ui.indexOf('function googleArError(');
const g2 = ui.indexOf('function googleLooksDead(');
ok(g1 > 0 && g2 > g1, 'مفيش تحويل لرسالة جوجل');
const map = new Function('GOOGLE_DEAD_RE', 'return (' + ui.slice(g1, g2).trim() + ')')(/disabled_client|OAuth client was disabled|client.*disabled|unauthorized_client/i);
const dead = map({ error: 'The OAuth client was disabled' });
ok(/[\u0600-\u06FF]/.test(dead), 'رسالة الاعتماد المقفول مش عربية');
ok(!/OAuth client was disabled/.test(dead), 'الرسالة الإنجليزية الخام لسه بتوصل للشاشة: ' + dead);
ok(dead.indexOf('نزّل الفورم كملف') >= 0, 'الرسالة مابتقولش الطريق اللي شغال');
const other = map({ error: 'something else' });
ok(other === 'something else', 'رسالة مش معروفة اتلغت بدل ما تتعدى زي ما هي');

/* مفيش نافذة جوجل بتعرض res.error خام */
const rawGoogle = (ui.match(/text: \(res && res\.error\)/g) || []).length;
ok(rawGoogle === 0, 'فيه ' + rawGoogle + ' نافذة جوجل لسه بتعرض الخطأ الإنجليزي زي ما هو');

/* ---------- ٣) التصدير في نفس الكارت ---------- */
ok(ui.indexOf('نزّل الفورم كملف') >= 0, 'مفيش زر تصدير في كارت جوجل');
ok(ui.indexOf('زر جوجل المباشر واقف دلوقتي') >= 0, 'مفيش سطر بيقول إن زر جوجل واقف وليه');
ok(ui.indexOf('نزّل الاختبار كملف') >= 0, 'اختبار الجوجل مالوش تصدير كملف (هيفشل بنفس الاعتماد)');

console.log('google-export.test.js: ' + n + ' تحقق');
if (fail) process.exit(1);
