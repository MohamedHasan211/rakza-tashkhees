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

/* الأرقام اللي الاختبار محتاجها من الكود نفسه — بتتكتب في ملف JSON بدل ما تتقرا
   من سطر أوامر. السبب: بناء سطر JS فيه مسار ويندوز بشرطة مائلة عكسية بيكسر
   الاقتباس، واللي حصل فعلاً على الرانر إن node رجّع «Bad character escape
   sequence» والاختبار مات قبل ما يوصل لأي تحقق. ملف JSON مافيهوش اقتباس أصلاً. */
const meta = {
  beat_s: U.HELPER_BEAT_S,
  stale_ms: U.PROGRESS_STALE_MS,
  deadline_s: U.SWAP_DEADLINE_S,
  exit_wait_s: U.APP_EXIT_WAIT_S
};
const metaFile = path.join(path.dirname(out), 'helper-meta.json');
fs.writeFileSync(metaFile, JSON.stringify(meta) + '\n', 'utf8');
process.stdout.write('wrote ' + out + ' (' + fs.statSync(out).size + ' bytes) and ' + metaFile + '\n');
