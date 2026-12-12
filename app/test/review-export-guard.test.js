/* review-export-guard.test.js — حارس تصدير الفورم (main.js: formExportFiles).
   بيثبت عيب: الحارس بيرفض أي نص كله حروف لاتينية صغيرة، فكلمة زي «whatsapp» أو «saas»
   في اختيار بتمنع تصدير الفورم كله، والرسالة بتقول إن مكتبة الأنواع مش محمّلة — سبب غلط.
   وبالمقابل بيسيب رمز زي «Owner» بحرف كبير يعدي. */
const fs = require('fs'), vm = require('vm'), path = require('path');
const P = require('./_paths');
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

/* بنقرا الدالة من main.js نفسه، مش نسخة منها */
const src = fs.readFileSync(P.mainFile, 'utf8');
const a = src.indexOf('var KNOWN_IDS');
const b = src.indexOf("ipcMain.handle('form:export'");
ok(a > 0 && b > a, 'مش لاقي formExportFiles جوه main.js');
const ctx = { console: console };
vm.createContext(ctx);
vm.runInContext(src.slice(a, b) + '\n;globalThis.formExportFiles = formExportFiles;', ctx);
const F = ctx.formExportFiles;
function spec(options) {
  return { title: 'فورم تشخيص', sections: [{ title: 'الجزء الأول', questions: [{ type: 'choice', title: 'القنوات اللي بتجيب منها عملاء؟', options: options }] }] };
}
const plain = F(spec(['واتساب', 'تليفون']));
ok(!plain.refused, 'الفورم العربي العادي اترفض: ' + (plain.error || ''));
const wa = F(spec(['واتساب', 'whatsapp']));
ok(!wa.refused, 'كلمة لاتينية صغيرة في اختيار («whatsapp») منعت تصدير الفورم كله: ' + (wa.error || ''));
const saas = F(spec(['خدمة', 'saas']));
ok(!saas.refused, 'كلمة «saas» منعت تصدير الفورم كله: ' + (saas.error || ''));
const real = F(spec(['owner', 'خدمة']));
ok(real.refused, 'رمز داخلي حقيقي («owner») عدّى من غير رفض');

if (fail) { console.log('review-export-guard.test.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }
console.log('review-export-guard.test.js: ' + pass + ' تحقق');
