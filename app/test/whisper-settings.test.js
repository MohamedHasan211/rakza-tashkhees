/* whisper-settings.test.js — إعدادات التحويل اللي لازم تفضل ثابتة:
   ١) الحرارة مثبتة على صفر والـfallback مقفول (-tp 0 و -nf) في كل مسار تحويل.
   ٢) مفيش نزول صامت لموديل تاني: الموديل اللي اختاره هو اللي بيشتغل أو مفيش تحويل.
   ٣) الافتراضي medium، ومفيش مكان بيقع على small.
   ٤) تنزيل موديل كبير بيفحص مساحة القرص الأول.
   ٥) الواجهة بتعرض سطر ثابت لما الموديل المختار يفشل، مش توست بيختفي. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const path = require('path');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const main = fs.readFileSync(PATHS.mainFile, 'utf8');
const ui = fs.readFileSync(path.join(PATHS.uiDir, 'ui.js'), 'utf8');

/* ١) الحرارة */
ok(/'-tp',\s*'0',\s*'-nf'/.test(main), 'الحرارة مش مثبتة: لازم -tp 0 و -nf مع بعض');
ok(main.indexOf("'-tpi'") < 0, 'فيه -tpi متظبط — الزيادة بتخلي نفس الصوت يطلع نص مختلف');
const argsLine = (main.match(/const args = \[[^\]]*\];/s) || [''])[0];
ok(argsLine.indexOf("'-tp'") >= 0 && argsLine.indexOf("'-nf'") >= 0, 'الأعلام مش في نفس أمر التشغيل');
ok(argsLine.indexOf("'-l', lang") >= 0, 'اللغة اتشالت من الأمر');

/* ٢) مفيش fallback لموديل تاني */
ok(main.indexOf("whisperRun(evt, opts, 'small')") < 0, 'لسه فيه نزول صامت لـsmall');
ok(/stopped:\s*true/.test(main), 'مفيش علامة إن التحويل وقف بدل ما ينزل لموديل تاني');
ok(/modelProblem/.test(main), 'الفشل مش بيتسجل في الإعدادات');

/* ٣) الافتراضي medium */
ok(main.indexOf("s.model = 'small'") < 0, 'لسه فيه وقوع على small في main.js');
ok(/if \(!s\.model \|\| !MODELS\[s\.model\]\) s\.model = 'medium'/.test(main), 'الافتراضي مش medium');

/* ٤) مساحة القرص قبل التنزيل */
ok(main.indexOf('statfsSync') >= 0, 'مفيش فحص مساحة قبل تنزيل موديل');
ok(/مساحة القرص مش كفاية/.test(main), 'رسالة المساحة مش موجودة');

/* ٥) الواجهة: سطر ثابت */
ok(ui.indexOf('appSettings.modelProblem') >= 0, 'الواجهة مش بتقرا modelProblem');
ok(/الموديل المختار مش شغال على الجهاز ده/.test(ui), 'مفيش سطر ثابت بيقول إن الموديل مش شغال');

/* ٦) كل مسارات التحويل بتمر على نفس الدالة (مفيش مسار بيبني أمر لوحده) */
const calls = (ui.match(/api\.transcribe\(/g) || []).length;
ok(calls >= 2, 'عدد مسارات التحويل قليل: ' + calls);

if (fail) { console.log('whisper-settings.test.js: ' + fail + ' فشل من ' + (n + fail)); process.exit(1); }
console.log('whisper-settings.test.js: ' + n + ' تحقق');
