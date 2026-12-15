param([string]$RepoRoot = '')

# helper-e2e.ps1 — بيشغّل مساعد التحديث الحقيقي (اللي app/updater.js بيولّده، مش نسخة
# مكتوبة بإيد) على تثبيت وهمي في فولدر مؤقت، وبيتأكد من أربع حاجات:
#   ١) التبديل حصل فعلاً: app بقى 1.2.52 و app_prev فيه 1.2.51، والحالة ok.
#   ٢) كل خطوة اتسجلت في update.log، والبرنامج اتشغّل تاني (app started).
#   ٣) نسخة ناقصة بتوقف التحديث بحالة STAGED_VERIFY من غير ما تلمس النسخة الشغالة.
#   ٤) المساعد بيعيش بعد ما الأب يموت — من جوه job object بأمر الإغلاق زي البرنامج،
#      مع تحكم بيثبت إن الـspawn العادي بيموت في نفس الظرف (وإلا الاختبار مالوش معنى).
#
# مابيعتمدش على أي حاجة على الرانر غير PowerShell و node، وبيشيل وراه في الآخر.

$ErrorActionPreference = 'Stop'
$fail = 0

function Check([bool]$cond, [string]$msg) {
  if ($cond) { Write-Host ('ok: ' + $msg) }
  else { Write-Host ('FAIL: ' + $msg); $script:fail++ }
}
function New-File([string]$p, [string]$text) {
  $dir = Split-Path -Parent $p
  if ($dir -and -not (Test-Path $dir)) { New-Item -ItemType Directory -Force $dir | Out-Null }
  [IO.File]::WriteAllText($p, $text, (New-Object System.Text.UTF8Encoding($false)))
}
function Hash([string]$p) { (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash.ToLower() }

# تثبيت وهمي: resources\app فيه package.json وui\index.html وui-manifest.json
# بالحجم والبصمة، بالظبط زي اللي المساعد بيتحقق منه.
function New-Install([string]$root, [string]$version, [int]$fileCount = 0) {
  $res = Join-Path $root 'resources'
  $app = Join-Path $res 'app'
  New-File (Join-Path $app 'ui\index.html') ('<html>' + $version + '</html>' + "`n")
  New-File (Join-Path $app 'package.json') ('{"name":"rakza","version":"' + $version + '"}')
  $files = [ordered]@{}
  $files['ui/index.html'] = [ordered]@{ size = (Get-Item -LiteralPath (Join-Path $app 'ui\index.html')).Length; sha256 = (Hash (Join-Path $app 'ui\index.html')) }
  $files['package.json'] = [ordered]@{ size = (Get-Item -LiteralPath (Join-Path $app 'package.json')).Length; sha256 = (Hash (Join-Path $app 'package.json')) }
  # ملفات زيادة عشان التحقق ياخد وقت أطول من نبضة واحدة (سيناريو ج). من غيرها
  # التحديث السليم بيخلص في أقل من ٣ ثواني، فمفيش غير نبضة واحدة تتعد.
  if ($fileCount -gt 0) {
    $many = Join-Path $app 'many'
    New-Item -ItemType Directory -Force $many | Out-Null
    for ($i = 0; $i -lt $fileCount; $i++) {
      $rel = 'many\f' + $i + '.txt'
      $p = Join-Path $app $rel
      [IO.File]::WriteAllText($p, ('file ' + $i + "`n"), (New-Object System.Text.UTF8Encoding($false)))
      $files['many/f' + $i + '.txt'] = [ordered]@{ size = (Get-Item -LiteralPath $p).Length; sha256 = (Hash $p) }
    }
  }
  $man = [ordered]@{ version = $version; files = $files }
  New-File (Join-Path $app 'ui-manifest.json') (($man | ConvertTo-Json -Depth 6) + "`n")
  return @{ root = $root; res = $res; app = $app }
}

function Version-In([string]$appDir) {
  try { return (Get-Content -LiteralPath (Join-Path $appDir 'package.json') -Raw | ConvertFrom-Json).version } catch { return '' }
}

function Invoke-Helper([string]$helper, [string]$res, [string]$exe, [string]$staged, [string]$log, [string]$progress, [string]$lock, [int]$appPid, [string]$from, [string]$to) {
  $a = @('-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden',
    '-File', $helper, '-Res', $res, '-Exe', $exe, '-Staged', $staged, '-From', $from, '-To', $to,
    '-Log', $log, '-Progress', $progress, '-Lock', $lock, '-AppPid', [string]$appPid,
    '-DeadlineSec', '240', '-ExitWaitSec', '60')
  $p = Start-Process -FilePath 'powershell.exe' -ArgumentList $a -Wait -PassThru -WindowStyle Hidden
  return $p.ExitCode
}

function Read-Json([string]$p) {
  try { if (Test-Path $p) { return (Get-Content -LiteralPath $p -Raw | ConvertFrom-Json) } } catch {}
  return $null
}

if (-not $RepoRoot) { $RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..')).Path }
$work = Join-Path $env:TEMP ('rakza-helper-e2e-' + [guid]::NewGuid().ToString('N'))

try {
  New-Item -ItemType Directory -Force $work | Out-Null
  $helper = Join-Path $work 'update.ps1'
  & node (Join-Path $RepoRoot 'app\test\win\gen-helper.js') $RepoRoot $helper
  # مدة النبضة من الكود نفسه، مش رقم مكتوب هنا. بتتقرا من ملف JSON كتبه
  # gen-helper.js، مش من سطر أوامر: مسار ويندوز بشرطة مائلة عكسية جوه سطر JS
  # بيكسر الاقتباس، والاختبار كان بيموت بخطأ صياغة قبل أي تحقق.
  $meta = Read-Json (Join-Path $work 'helper-meta.json')
  $BeatSeconds = 0
  if ($meta) { $BeatSeconds = [int]$meta.beat_s }
  Check ($BeatSeconds -gt 0) ('مدة النبضة من app/updater.js: ' + $BeatSeconds + ' ثانية')
  Check ($meta -and [int]$meta.stale_ms -ge 60000) ('عتبة «ساكت» من الكود: ' + $(if ($meta) { $meta.stale_ms } else { 'مفيش' }) + ' مللي')
  Check ((Test-Path $helper) -and ((Get-Item $helper).Length -gt 5000)) 'توليد update.ps1 من app/updater.js'
  $b = [IO.File]::ReadAllBytes($helper)
  Check ($b.Length -ge 3 -and $b[0] -eq 0xEF -and $b[1] -eq 0xBB -and $b[2] -eq 0xBF) 'update.ps1 مكتوب UTF-8 مع BOM (ويندوز PowerShell 5.1 محتاجه للعربي)'

  # ---------- أ) الطريق السليم ----------
  Write-Host "`n== أ) تحديث سليم من الأول للآخر"
  $a = Join-Path $work 'A'
  $inst = New-Install $a '1.2.51'
  $stagedInst = New-Install (Join-Path $work 'A-staged') '1.2.52'
  Copy-Item -LiteralPath (Join-Path $env:SystemRoot 'System32\whoami.exe') -Destination (Join-Path $a 'Rakza.exe') -Force
  # البرنامج بيكتب ملف الرجوع قبل أي تبديل — المساعد لازم يشيله مع النجاح
  New-File (Join-Path $a 'Rakza-Recover.bat') ("@echo off`r`n")
  $logA = Join-Path $a 'update.log'
  $progA = Join-Path $a 'rakza-update-progress.json'
  $lockA = Join-Path $a 'rakza-update.lock.json'
  $statA = Join-Path $a 'rakza-update-status.json'
  # عملية وهمية بتمثل البرنامج: بتقعد ثانية وبعدين تخرج
  $fake = Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\cmd.exe') -ArgumentList '/c', 'timeout /t 1 >nul' -PassThru -WindowStyle Hidden
  $codeA = Invoke-Helper $helper $inst.res (Join-Path $a 'Rakza.exe') $stagedInst.app $logA $progA $lockA $fake.Id '1.2.51' '1.2.52'
  Check ($codeA -eq 0) ('المساعد خرج بكود 0 (طلع ' + $codeA + ')')
  $stA = Read-Json $statA
  Check ($stA -and $stA.result -eq 'ok') ('ملف الحالة: ok (طلع ' + $(if ($stA) { $stA.result } else { 'مفيش' }) + ')')
  Check ((Version-In $inst.app) -eq '1.2.52') ('app بقى 1.2.52 (طلع ' + (Version-In $inst.app) + ')')
  Check ((Version-In (Join-Path $inst.res 'app_prev')) -eq '1.2.51') ('app_prev فيه 1.2.51 (طلع ' + (Version-In (Join-Path $inst.res 'app_prev')) + ')')
  Check (-not (Test-Path $progA)) 'ملف التقدّم اتشال بعد النجاح (مش يفضل يقول «واقف عند خطوة: خلص»)'
  Check (-not (Test-Path $lockA)) 'القفل اتشال بعد النجاح'
  Check (-not (Test-Path (Join-Path $a 'Rakza-Recover.bat'))) 'ملف الرجوع اليدوي اتشال بعد النجاح'
  $logText = ''
  if (Test-Path $logA) { $logText = (Get-Content -LiteralPath $logA -Raw) }
  foreach ($m in @('start', 'step wait_exit', 'app exited', 'step disk', 'step verify_staged', 'staged verified', 'step backup', 'old app moved to app_prev', 'step swap', 'new app in place', 'step verify_live', 'post-swap verified', 'app started')) {
    Check ($logText.Contains($m)) ('السجل فيه: ' + $m)
  }

  # ---------- ب) نسخة ناقصة ----------
  Write-Host "`n== ب) نسخة ناقصة: لازم توقف قبل أي تبديل"
  $bdir = Join-Path $work 'B'
  $instB = New-Install $bdir '1.2.51'
  $stagedB = New-Install (Join-Path $work 'B-staged') '1.2.52'
  Copy-Item -LiteralPath (Join-Path $env:SystemRoot 'System32\whoami.exe') -Destination (Join-Path $bdir 'Rakza.exe') -Force
  $manB = Read-Json (Join-Path $stagedB.app 'ui-manifest.json')
  $manB.files.PSObject.Properties['ui/index.html'].Value.sha256 = ('0' * 64)
  New-File (Join-Path $stagedB.app 'ui-manifest.json') (($manB | ConvertTo-Json -Depth 6) + "`n")
  $logB = Join-Path $bdir 'update.log'
  $progB = Join-Path $bdir 'rakza-update-progress.json'
  $lockB = Join-Path $bdir 'rakza-update.lock.json'
  $statB = Join-Path $bdir 'rakza-update-status.json'
  $codeB = Invoke-Helper $helper $instB.res (Join-Path $bdir 'Rakza.exe') $stagedB.app $logB $progB $lockB 0 '1.2.51' '1.2.52'
  $stB = Read-Json $statB
  Check ($stB -and $stB.code -eq 'STAGED_VERIFY') ('الحالة: STAGED_VERIFY (طلع ' + $(if ($stB) { $stB.code } else { 'مفيش' }) + ')')
  Check ((Version-In $instB.app) -eq '1.2.51') 'النسخة الشغالة ماتلمستش'
  Check (-not (Test-Path (Join-Path $instB.res 'app_prev'))) 'مفيش app_prev اتعمل — التبديل مابدأش'
  Check ($codeB -ne 0) ('المساعد خرج بكود غير صفر (طلع ' + $codeB + ')')

  # ---------- ج) المساعد بيعيش بعد موت الأب ----------
  Write-Host "`n== ج) المساعد بيعيش بعد ما الأب يموت (job object بأمر الإغلاق)"
  $c = Join-Path $work 'C'
  $instC = New-Install $c '1.2.51'
  $stagedC = New-Install (Join-Path $work 'C-staged') '1.2.52' 1500
  Copy-Item -LiteralPath (Join-Path $env:SystemRoot 'System32\whoami.exe') -Destination (Join-Path $c 'Rakza.exe') -Force
  $logC = Join-Path $c 'update.log'
  $progC = Join-Path $c 'rakza-update-progress.json'
  $lockC = Join-Path $c 'rakza-update.lock.json'
  $statC = Join-Path $c 'rakza-update-status.json'
  & powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'job-host.ps1') `
    -RepoRoot $RepoRoot -Mode 'wmi' -Helper $helper -Res $instC.res -Exe (Join-Path $c 'Rakza.exe') `
    -Staged $stagedC.app -Log $logC -Progress $progC -Lock $lockC -From '1.2.51' -To '1.2.52' -AppPid 0
  Check ($LASTEXITCODE -eq 0) ('job-host خرج بكود 0 (طلع ' + $LASTEXITCODE + ') — يعني الأب شغّل المساعد وخرج')

  # بنسجّل كل نبضة شفناها والمساعد لسه شغال (مفيش ملف حالة). ده اللي بيثبت إن
  # النبضة بتتكتب — مش عدد النبضات، لأن التحديث السليم ممكن يخلص في أقل من نبضة.
  $beats = @{}
  $steps = @{}
  $sawWhileWorking = 0
  $t0 = Get-Date
  $limit = (Get-Date).AddSeconds(150)
  while ((Get-Date) -lt $limit) {
    $p = Read-Json $progC
    if (-not (Test-Path $statC)) {
      if ($p -and $p.at -and $p.step) {
        $beats[[string]$p.at] = 1
        $steps[[string]$p.step] = 1
        $sawWhileWorking++
      }
    }
    if (Test-Path $statC) { break }
    Start-Sleep -Milliseconds 400
  }
  $elapsedC = ((Get-Date) - $t0).TotalSeconds
  $stC = Read-Json $statC
  Check ($stC -and $stC.result -eq 'ok') ('بعد موت الأب: المساعد كمّل وبدّل (النتيجة: ' + $(if ($stC) { $stC.result } else { 'مفيش حالة — يعني مات' }) + ')')
  Check ((Version-In $instC.app) -eq '1.2.52') ('app بقى 1.2.52 بعد موت الأب (طلع ' + (Version-In $instC.app) + ')')
  Check ((Version-In (Join-Path $instC.res 'app_prev')) -eq '1.2.51') 'app_prev فيه النسخة القديمة بعد موت الأب'
  Check ($sawWhileWorking -ge 1) ('التقدّم كان بيتكتب والمساعد شغال بعد موت الأب (عدد المرات اللي شفناه: ' + $sawWhileWorking + '، الخطوات: ' + (($steps.Keys | Sort-Object) -join ',') + ')')
  # الخطوة اللي شفناها وهو شغال لازم تكون خطوة شغل حقيقية، والحالة النهائية خطوة
  # تانية (خلص) — يعني التقدّم اتغيّر من أول التشغيل لآخره، مش نبضة واحدة واقفة.
  $workSteps = @('wait_exit', 'disk', 'verify_staged', 'backup', 'swap', 'verify_live')
  $sawWorkStep = $false
  foreach ($k in $steps.Keys) { if ($workSteps -contains [string]$k) { $sawWorkStep = $true } }
  Check $sawWorkStep ('شفنا المساعد في خطوة شغل حقيقية وهو شغال (' + (($steps.Keys | Sort-Object) -join ',') + ')')
  Check ($stC -and [string]$stC.step -eq 'done') ('والتقدّم اتغيّر لآخره: الخطوة النهائية done (طلع ' + $(if ($stC) { $stC.step } else { 'مفيش' }) + ')')
  # نبضتين مختلفتين اختبار حقيقي، بس بيتطلب بس لما التشغيل ياخد أطول من نبضة
  # واحدة. تشغيل سريع في أقل من ٣ ثواني مش ممكن يطلع نبضتين، والفشل هنا كان
  # بيعاقب السرعة مش بيثبت عيب. النبضة نفسها (٣ ثواني) رقم بيشوفه المستخدم —
  # ممنوع نطوّله عشان اختبار يعدّي.
  if ($elapsedC -gt $BeatSeconds) {
    Check ($beats.Count -ge 2) ('التشغيل خد ' + [math]::Round($elapsedC, 1) + ' ثانية (أكتر من نبضة واحدة)، فالمفروض نشوف نبضتين على الأقل — شفنا ' + $beats.Count)
  } else {
    Write-Host ('ok: التشغيل خد ' + [math]::Round($elapsedC, 1) + ' ثانية — أسرع من نبضة واحدة (' + $BeatSeconds + ' ثانية)، فشرط النبضتين ماينطبقش')
  }
  $logCtext = ''
  if (Test-Path $logC) { $logCtext = (Get-Content -LiteralPath $logC -Raw) }
  Check ($logCtext.Contains('app started')) 'البرنامج اتشغّل تاني في الآخر (app started)'

  # ---------- د) التحكم: spawn عادي لازم يموت ----------
  Write-Host "`n== د) التحكم: نفس السيناريو بـspawn عادي (لازم يموت مع الأب)"
  $d = Join-Path $work 'D'
  $instD = New-Install $d '1.2.51'
  $stagedD = New-Install (Join-Path $work 'D-staged') '1.2.52'
  Copy-Item -LiteralPath (Join-Path $env:SystemRoot 'System32\whoami.exe') -Destination (Join-Path $d 'Rakza.exe') -Force
  $logD = Join-Path $d 'update.log'
  $progD = Join-Path $d 'rakza-update-progress.json'
  $lockD = Join-Path $d 'rakza-update.lock.json'
  $statD = Join-Path $d 'rakza-update-status.json'
  & powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'job-host.ps1') `
    -RepoRoot $RepoRoot -Mode 'plain' -Helper $helper -Res $instD.res -Exe (Join-Path $d 'Rakza.exe') `
    -Staged $stagedD.app -Log $logD -Progress $progD -Lock $lockD -From '1.2.51' -To '1.2.52' -AppPid 0
  Start-Sleep -Seconds 20
  $stD = Read-Json $statD
  Check ($null -eq $stD) 'التحكم: الـspawn العادي مات مع الأب فمفيش حالة اتكتبت (لو طلعت حالة، يبقى الاختبار مش بيثبت حاجة)'
  Check ((Version-In $instD.app) -eq '1.2.51') 'التحكم: النسخة ماتبدلتش (المساعد مات في النص)'
}
finally {
  # عمليات المساعد اللي لسه عايشة من التحكم أو من السيناريوهات
  try {
    Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" -ErrorAction SilentlyContinue |
      Where-Object { $_.CommandLine -and $_.CommandLine.Contains($work) } |
      ForEach-Object { try { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } catch {} }
  } catch {}
  # لو فشل، السجلات بتتحفظ بره الفولدر المؤقت عشان الوركفلو يرفعها
  if ($fail -gt 0 -and $env:GITHUB_WORKSPACE) {
    try {
      $keep = Join-Path $env:GITHUB_WORKSPACE 'helper-e2e-artifacts'
      New-Item -ItemType Directory -Force $keep | Out-Null
      Copy-Item -Path (Join-Path $work '*') -Destination $keep -Recurse -Force -ErrorAction SilentlyContinue
    } catch {}
  }
  try { Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue } catch {}
  if ($fail -gt 0) {
    Write-Host ('helper-e2e: ' + $fail + ' فشل')
    exit 1
  }
  Write-Host 'helper-e2e: كل التحققات عدّت'
}
