# run-quoted.ps1 — نفس قياس bench.ps1 بالحرف، بس بينادي الـCLI بالطريقة اللي بتشتغل.
# السبب: bench.ps1 بيستخدم Start-Process -ArgumentList، والبرومبت فيه مسافات فبيتقسم
# لآرجيومنتس، والـCLI بيرجع "error: invalid argument: what" وبيموت في ٠.٢ ثانية.
# الملف ده مالوش علاقة بكود البرنامج: أداة قياس على فرع vision-bench بس.
param(
  [Parameter(Mandatory=$true)][string]$Cli,
  [Parameter(Mandatory=$true)][string]$Model,
  [Parameter(Mandatory=$true)][string]$Mmproj,
  [string]$Frames = (Join-Path $PSScriptRoot 'frames'),
  [string]$Out = (Join-Path $PSScriptRoot 'results.json'),
  [int]$MaxTokens = 48
)
$ErrorActionPreference = 'Stop'
foreach ($p in @($Cli,$Model,$Mmproj)) { if (-not (Test-Path $p)) { throw "not found: $p" } }
$prompt = 'Describe what you see in this image in one short sentence. No guessing.'
$rows = @()
Get-ChildItem -Path $Frames -Filter 'f*.png' | Sort-Object Name | ForEach-Object {
  $img = $_.FullName
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  $proc = Start-Process -FilePath $Cli -PassThru -NoNewWindow -RedirectStandardOutput "$img.out.txt" -RedirectStandardError "$img.err.txt" `
    -ArgumentList @('-m', ('"' + $Model + '"'), '--mmproj', ('"' + $Mmproj + '"'), '--image', ('"' + $img + '"'), '-p', ('"' + $prompt + '"'), '-n', "$MaxTokens", '--temp', '0')
  $peak = 0
  while (-not $proc.HasExited) {
    try { $proc.Refresh(); if ($proc.PeakWorkingSet64 -gt $peak) { $peak = $proc.PeakWorkingSet64 } } catch {}
    Start-Sleep -Milliseconds 200
  }
  $sw.Stop()
  $text = (Get-Content "$img.out.txt" -Raw -ErrorAction SilentlyContinue)
  $err  = (Get-Content "$img.err.txt" -Raw -ErrorAction SilentlyContinue)
  Remove-Item "$img.out.txt", "$img.err.txt" -ErrorAction SilentlyContinue
  $answer = ''
  if ($text) {
    $lines = $text -split "`r?`n" | Where-Object { $_.Trim() -ne '' -and $_ -notmatch '^(llama|load|clip|mtmd|warning|system_info|print_info|init|main|encode|decode|sampler|generate|ggml)' }
    $answer = ($lines -join ' ').Trim()
  }
  $rows += [pscustomobject]@{
    frame       = $_.Name
    seconds     = [math]::Round($sw.Elapsed.TotalSeconds, 2)
    peak_mb     = [math]::Round($peak / 1MB, 0)
    exit_code   = $proc.ExitCode
    answer      = $answer
    stderr_tail = ($(if ($err) { ($err -split "`r?`n" | Select-Object -Last 3) -join ' | ' } else { '' }))
  }
  Write-Host ("{0}: {1}s · {2} MB · {3}" -f $_.Name, $rows[-1].seconds, $rows[-1].peak_mb, $answer)
}
$rows | ConvertTo-Json -Depth 4 | Set-Content -Path $Out -Encoding UTF8
Write-Host "wrote: $Out"
