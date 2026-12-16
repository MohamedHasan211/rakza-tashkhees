/* مرصد — تشغيل العامل كعملية مستقلة عن البرنامج.

   المشكلة: العامل كان `spawn(process.execPath, [worker.js], {windowsHide})` — ابن
   لعملية البرنامج. لما البرنامج يقفل، العامل بيقفل معاه (ونفس الحكاية اللي
   وقّفت تحديث 1.2.51 ليلة ١٥ ديسمبر: عملية ابن بتتولد من البرنامج بتقع معاه لو
   البرنامج جوه job object بأمر الإغلاق).

   الحل: Win32_Process.Create عبر WMI — العملية بتتولد من wmiprvse، بره شجرة
   عمليات البرنامج، فبتعيش بعده. ولو WMI رفض لأي سبب، فيه fallback بـspawn
   detached (أحسن من إن الوظيفة كلها تفشل).

   ملاحظة مهمة: العملية اللي بتتولد من WMI مابتورثش بيئة البرنامج، فالإعدادات
   بتروح في سكربت تشغيل مكتوب على القرص (run.ps1) بيظبط المتغيرات وبيكتب
   المخرجات في ملف سجل — مفيش pipes، لأن الـpipe بيربط حياة الابن بالأب. */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

function quoteWinArg(a) {
  const s = String(a === undefined || a === null ? '' : a);
  if (s.length && !/[\s"]/.test(s)) return s;
  return '"' + s.replace(/(\\*)"/g, function (m, b) { return b + b + '\\"'; }).replace(/(\\+)$/, function (m, b) { return b + b; }) + '"';
}

function launchScript() {
  return [
    'param([string]$CommandLine, [string]$PidFile)',
    "$ErrorActionPreference = 'Stop'",
    '$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $CommandLine }',
    'if (-not $r -or $r.ReturnValue -ne 0) { throw ("Win32_Process.Create failed: " + $(if ($r) { $r.ReturnValue } else { "no result" })) }',
    'Set-Content -LiteralPath $PidFile -Value ([string]$r.ProcessId) -Encoding ASCII',
    ''
  ].join('\n');
}

/* سكربت التشغيل: بيظبط البيئة، بيلفّ السجل لو كبر، وبيشغّل العامل بمخرجاته في
   الملف. PowerShell مش cmd لأن المسارات ممكن تكون عربية. */
function runnerScript(opts) {
  const o = opts || {};
  const env = o.env || {};
  const lines = [];
  lines.push('# ملف بيتولّد وقت التشغيل — مش جزء من الشيفرة. بيعيد تشغيل العامل بمفرده.');
  lines.push("$ErrorActionPreference = 'Stop'");
  const logFile = String(o.logFile || '');
  if (logFile) {
    /* سجل بيكبر للأبد مش سجل. قبل كل تشغيل: لو عدّى ٢ ميجا، بيتشال ويتحول لـ.1 */
    lines.push('$log = ' + psQuote(logFile));
    lines.push("if ((Test-Path -LiteralPath $log) -and ((Get-Item -LiteralPath $log).Length -gt 2097152)) {");
    lines.push("  try { Move-Item -LiteralPath $log -Destination ($log + '.1') -Force } catch {}");
    lines.push('}');
  }
  Object.keys(env).forEach(function (k) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) return;
    lines.push('$env:' + k + ' = ' + psQuote(String(env[k] === undefined || env[k] === null ? '' : env[k])));
  });
  const exe = psQuote(String(o.nodePath || process.execPath));
  const args = [o.workerScript, o.role].filter(Boolean).map(function (a) { return psQuote(String(a)); }).join(' ');
  if (logFile) lines.push('& ' + exe + ' ' + args + ' *>> $log');
  else lines.push('& ' + exe + ' ' + args);
  lines.push('');
  return lines.join('\r\n');
}

function psQuote(s) {
  return "'" + String(s).replace(/'/g, "''") + "'";
}

function spawnOptions(extra) {
  return Object.assign({ detached: true, windowsHide: true, stdio: 'ignore' }, extra || {});
}


function runWmi(workDir, exeArgs, opts) {
  const o = opts || {};
  const execFn = typeof o.exec === 'function' ? o.exec : require('child_process').execFileSync;
  const full = [exeArgs[0]].concat(exeArgs.slice(1)).map(quoteWinArg).join(' ');
  const ps1 = path.join(workDir, 'launch.ps1');
  fs.writeFileSync(ps1, '\uFEFF' + launchScript(), 'utf8');
  const pidFile = path.join(workDir, 'launch.pid');
  try { fs.unlinkSync(pidFile); } catch (e) {}
  execFn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ps1,
    '-CommandLine', full, '-PidFile', pidFile], { windowsHide: true, stdio: 'ignore', timeout: 15000 });
  let pid = 0;
  try { pid = Number(String(fs.readFileSync(pidFile, 'utf8')).trim() || 0); } catch (e) { pid = 0; }
  return { ok: true, pid: pid };
}

/* بيرجّع {ok, how:'wmi'|'spawn', pid?, child?}. how بيسجل في السجل عشان نعرف
   العامل اتولد إزاي على جهاز محمد لو حصلت مشكلة. */
function launchBackground(exeArgs, opts) {
  const o = opts || {};
  const platform = o.platform || process.platform;
  const spawnFn = typeof o.spawn === 'function' ? o.spawn : spawn;
  if (platform === 'win32') {
    const wmiFn = typeof o.wmi === 'function' ? o.wmi : runWmi;
    let started = null;
    try { started = wmiFn(o.workDir || o.cwd || process.cwd(), exeArgs, o); } catch (e) { started = null; }
    if (started && started.ok) return { ok: true, how: 'wmi', pid: Number(started.pid || 0) };
  }
  try {
    /* السجل في ملف على المسار ده كمان، مش على ويندوز بس: من غير كده العامل
       بيشتغل أعمى على أي جهاز تاني (مفيش pipes، والـstdout بيروح في الهوا). */
    let stdio = 'ignore';
    let fd = null;
    if (o.logFile) {
      try {
        if (fs.existsSync(o.logFile) && fs.statSync(o.logFile).size > 2 * 1024 * 1024) {
          try { fs.renameSync(o.logFile, o.logFile + '.1'); } catch (e) {}
        }
        fd = fs.openSync(o.logFile, 'a');
        stdio = ['ignore', fd, fd];
      } catch (e) { stdio = 'ignore'; fd = null; }
    }
    const child = spawnFn(exeArgs[0], exeArgs.slice(1), spawnOptions({ cwd: o.cwd || o.workDir, env: o.env, stdio: stdio }));
    if (fd !== null) { try { fs.closeSync(fd); } catch (e) {} }   // الابن خد نسخته
    child.on('error', function () {});
    child.unref();
    return { ok: true, how: 'spawn', child: child, pid: child.pid || 0 };
  } catch (e) {
    return { ok: false, how: 'none', error: String((e && e.message) || e) };
  }
}

module.exports = {
  quoteWinArg: quoteWinArg,
  launchScript: launchScript,
  runnerScript: runnerScript,
  spawnOptions: spawnOptions,
  runWmi: runWmi,
  launchBackground: launchBackground
};
