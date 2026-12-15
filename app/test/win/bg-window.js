/* bg-window.js — «نافذة» محاكاة للاختبار الشامل، من غير إلكترون.
   بتعمل نفس اللي main.js بيعمله وقت الفتح: تعمل مشرف، تنادي start()، وتفضل عايشة.
   الاختبار بيقتلها عشان يمثل «محمد قفل النافذة»، وبعدها بيشغّل واحدة تانية عشان
   يشوف هل بتتصل بالعامل الشغال ولا بتشغّل واحد تاني.

   الاستخدام: node bg-window.js <userDir> <appDir> [--stop]
   --stop: تنادي stop() وتخرج (للتنضيف). */
'use strict';
const path = require('path');

const userDir = process.argv[2];
const appDir = process.argv[3];
const STOP = process.argv.indexOf('--stop') >= 0;
if (!userDir || !appDir) {
  process.stderr.write('الاستخدام: node bg-window.js <userDir> <appDir> [--stop]\n');
  process.exit(64);
}

const { createSupervisor } = require(path.join(appDir, 'marsad-supervisor.js'));
const sup = createSupervisor({
  appDir: appDir,
  userDir: userDir,
  log: function (m) { process.stderr.write('window: ' + m + '\n'); }
});

if (STOP) {
  const st = sup.stop();
  process.stdout.write('WINDOW_STOP ' + JSON.stringify({ state: st && st.state, pid: st && st.pid }) + '\n');
  process.exit(0);
}

const st = sup.start();
process.stdout.write('WINDOW_START ' + JSON.stringify({
  state: st.state, pid: st.pid, attached: st.attached === true, error: st.lastError || ''
}) + '\n');
/* النافذة عايشة: زي برنامج مفتوح. الاختبار هو اللي بيقتلها. */
setInterval(function () {}, 1000);
