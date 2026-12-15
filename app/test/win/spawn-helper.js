/* بيشغّل مساعد التحديث الحقيقي من جوه عملية أب بتخرج فورًا.
   الاختبار بيسأل بعد كده سؤال واحد: المساعد كمّل شغله ولا مات مع أبوه؟

   mode=wmi   → نفس طريق البرنامج بالظبط (updater.launchHelper: Win32_Process.Create)
   mode=plain → spawn عادي من غير detached — التحكم. لو ده عاش كمان، يبقى
                الهارنِس مش بيمثل اللي بيحصل جوه البرنامج، والاختبار مالوش معنى. */
'use strict';
const path = require('path');
const { spawn } = require('child_process');

const repo = process.argv[2];
const mode = process.argv[3] || 'wmi';
const helperArgs = process.argv.slice(4);
if (!repo || !helperArgs.length) {
  process.stderr.write('usage: node spawn-helper.js <repo-root> <wmi|plain> <helper args...>\n');
  process.exit(2);
}
const iFile = helperArgs.indexOf('-File');
const workDir = iFile >= 0 && helperArgs[iFile + 1] ? path.dirname(helperArgs[iFile + 1]) : process.cwd();

if (mode === 'plain') {
  const c = spawn('powershell.exe', helperArgs, { windowsHide: true, stdio: 'ignore' });
  c.unref();
  process.stdout.write('plain spawn pid=' + c.pid + '\n');
  process.exit(0);
}

const U = require(path.join(repo, 'app', 'updater.js'));
const r = U.launchHelper(workDir, helperArgs, { cwd: workDir });
if (!r.ok) {
  process.stderr.write('launch failed: ' + r.error + '\n');
  process.exit(1);
}
process.stdout.write('launch how=' + r.how + ' pid=' + (r.pid || 0) + '\n');
