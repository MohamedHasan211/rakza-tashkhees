# vision-bench — قياس MiniCPM-V على إطارات حقيقية، على ويندوز CI.
# بيقيس: ثانية/إطار · ذروة الرام · نص الوصف. مابيقررش حاجة، بيطلّع أرقام.
#
# المتطلبات في الرَنَر:
#   - llama.cpp مبني بـ mtmd (llama-mtmd-cli.exe)
#   - الموديل: MiniCPM-V-4_5-Q4_K_M.gguf  +  mmproj-model-f16.gguf
#     (تنزيل من openbmb/MiniCPM-V-4_5-gguf — ترخيص الموديل الأساسي apache-2.0)
#
# مثال:
#   .\bench.ps1 -Cli C:\llama\llama-mtmd-cli.exe -Model C:\m\Q4_K_M.gguf -Mmproj C:\m\mmproj-f16.gguf

param(
  [Parameter(Mandatory=$true)][string]$Cli,
  [Parameter(Mandatory=$true)][string]$Model,
  [Parameter(Mandatory=$true)][string]$Mmproj,
  [string]$Frames = (Join-Path $PSScriptRoot 'frames'),
  [string]$Out = (Join-Path $PSScriptRoot 'results.json'),
  [int]$MaxTokens = 48
)

$ErrorActionPreference = 'Stop'
foreach ($p in @($Cli,$Model,$Mmproj)) { if (-not (Test-Path $p)) { throw "مش لاقي: $p" } }

$prompt = 'Describe what you see in this image in one short sentence. No guessing.'
$rows = @()

Get-ChildItem -Path $Frames -Filter 'f*.png' | Sort-Object Name | ForEach-Object {
  $img = $_.FullName
  $tmpOut = [System.IO.Path]::GetTempFileName()
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  $proc = Start-Process -FilePath $Cli -PassThru -NoNewWindow -RedirectStandardOutput $tmpOut -RedirectStandardError "$tmpOut.err" `
    -ArgumentList @('-m', $Model, '--mmproj', $Mmproj, '--image', $img, '-p', $prompt, '-n', "$MaxTokens", '--temp', '0')
  $peak = 0
  while (-not $proc.HasExited) {
    try { $proc.Refresh(); if ($proc.PeakWorkingSet64 -gt $peak) { $peak = $proc.PeakWorkingSet64 } } catch {}
    Start-Sleep -Milliseconds 200
  }
  $sw.Stop()
  $text = (Get-Content $tmpOut -Raw -ErrorAction SilentlyContinue)
  $err  = (Get-Content "$tmpOut.err" -Raw -ErrorAction SilentlyContinue)
  Remove-Item $tmpOut, "$tmpOut.err" -ErrorAction SilentlyContinue

  # نص الموديل بعد الـprompt: آخر جزء من الخرج
  $answer = ''
  if ($text) {
    $lines = $text -split "`r?`n" | Where-Object { $_.Trim() -ne '' -and $_ -notmatch '^(llama|load|clip|mtmd|warning|system_info)' }
    $answer = ($lines -join ' ').Trim()
  }

  $rows += [pscustomobject]@{
    frame        = $_.Name
    seconds      = [math]::Round($sw.Elapsed.TotalSeconds, 2)
    peak_mb      = [math]::Round($peak / 1MB, 0)
    exit_code    = $proc.ExitCode
    answer       = $answer
    stderr_tail  = ($(if ($err) { ($err -split "`r?`n" | Select-Object -Last 3) -join ' | ' } else { '' }))
  }
  Write-Host ("{0}: {1}s · {2} MB · {3}" -f $_.Name, $rows[-1].seconds, $rows[-1].peak_mb, $answer)
}

$rows | ConvertTo-Json -Depth 4 | Set-Content -Path $Out -Encoding UTF8
Write-Host "كتبت النتايج في: $Out"
