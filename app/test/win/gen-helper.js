/* بيكتب update.ps1 اللي app/updater.js بيولّده.
   الاختبار بيشغّل السكربت الحقيقي — مش نسخة مكتوبة بإيد في مكان تاني، لأن النسخة
   المكتوبة بإيد بتفضل شغالة بعد ما الأصلي يتغيّر، وده بالظبط اللي خلى كل الكلام
   عن المساعد كلام عن نص مش عن برنامج بيشتغل. */
'use strict';
const fs = require('fs');
const path = require('path');

const repo = process.argv[2];
const out = process.argv[3];
if (!repo || !out) {
  process.stderr.write('usage: node gen-helper.js <repo-root> <out.ps1>\n');
  process.exit(2);
}
const U = require(path.join(repo, 'app', 'updater.js'));
fs.writeFileSync(out, '\uFEFF' + U.helperScript(), 'utf8');
process.stdout.write('wrote ' + out + ' (' + fs.statSync(out).size + ' bytes)\n');
