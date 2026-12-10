# تثبيت راكزا على ويندوز: ينزّل النسخة الأخيرة، يتحقق من البصمة، يفك الضغط، يعمل اختصار على الديسكتوب، ويفتح البرنامج.
# مفيش أدمن. كل حاجة بتتحط في مجلد المستخدم.
$ErrorActionPreference = 'Stop'
$repo = 'MohamedHasan211/rakza-tashkhees'
$api = "https://api.github.com/repos/$repo/releases/latest"
$target = Join-Path $env:LOCALAPPDATA 'Rakza'
$tmp = Join-Path $env:TEMP ('rakza-' + [guid]::NewGuid().ToString('N'))

function Fail($msg) {
  Write-Host ''
  Write-Host "مش هينفع نكمّل: $msg" -ForegroundColor Red
  Write-Host 'مفيش حاجة اتغيرت على جهازك. ابعت الرسالة دي لمحمّد زي ما هي.' -ForegroundColor Yellow
  exit 1
}

try {
  Write-Host 'بنجيب آخر نسخة…' -ForegroundColor Cyan
  $rel = Invoke-RestMethod -Uri $api -Headers @{ 'User-Agent' = 'rakza-installer' }
} catch {
  Fail 'مش قادر أوصل لجيت هب. اتأكد من النت وجرب تاني.'
}

$zipAsset = $rel.assets | Where-Object { $_.name -eq 'Rakza-Windows.zip' } | Select-Object -First 1
$shaAsset = $rel.assets | Where-Object { $_.name -eq 'Rakza-Windows.zip.sha256' } | Select-Object -First 1
if (-not $zipAsset) { Fail 'مفيش ملف Rakza-Windows.zip في آخر نسخة.' }
if (-not $shaAsset) { Fail 'مفيش ملف البصمة (sha256) في آخر نسخة، ومش هنزّل من غير تحقق.' }

New-Item -ItemType Directory -Force $tmp | Out-Null
$zip = Join-Path $tmp 'Rakza-Windows.zip'
$shaFile = Join-Path $tmp 'Rakza-Windows.zip.sha256'

try {
  Write-Host 'بننزّل الملف…' -ForegroundColor Cyan
  Invoke-WebRequest -Uri $zipAsset.browser_download_url -OutFile $zip -UseBasicParsing
  Invoke-WebRequest -Uri $shaAsset.browser_download_url -OutFile $shaFile -UseBasicParsing
} catch {
  Fail 'النزول وقف في النص. جرب تاني، والملف مش هيتحسب ناقص.'
}

$expected = ((Get-Content $shaFile -Raw) -split '\s+')[0].ToLower()
$actual = (Get-FileHash -Path $zip -Algorithm SHA256).Hash.ToLower()
if ($expected -ne $actual) {
  Remove-Item $zip -Force -ErrorAction SilentlyContinue
  Fail 'الملف اللي نزل مش مطابق للبصمة. اتمسح ومش هيتفتح.'
}
Write-Host 'البصمة مطابقة.' -ForegroundColor Green

$exe = Join-Path $target 'Rakza\Rakza.exe'
if (Test-Path $exe) {
  $backup = Join-Path $target ('نسخة-قديمة-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
  Write-Host 'فيه نسخة قديمة — بنعمل نسخة احتياطية قبل ما نحدّث.' -ForegroundColor Yellow
  Move-Item -Path (Join-Path $target 'Rakza') -Destination $backup
}

New-Item -ItemType Directory -Force $target | Out-Null
try {
  Expand-Archive -Path $zip -DestinationPath $target -Force
} catch {
  Fail 'فك الضغط فشل. جرب تاني.'
}
if (-not (Test-Path $exe)) { Fail 'بعد فك الضغط مفيش Rakza.exe. النسخة نفسها فيها مشكلة.' }

$desktop = [Environment]::GetFolderPath('Desktop')
$lnk = Join-Path $desktop 'راكزا.lnk'
try {
  $ws = New-Object -ComObject WScript.Shell
  $sc = $ws.CreateShortcut($lnk)
  $sc.TargetPath = $exe
  $sc.WorkingDirectory = Split-Path $exe
  $sc.IconLocation = $exe
  $sc.Save()
  Write-Host 'الاختصار اتعمل على الديسكتوب.' -ForegroundColor Green
} catch {
  Write-Host 'الاختصار ما اتعملش، بس البرنامج متثبت. افتحه من المسار ده:' -ForegroundColor Yellow
  Write-Host $exe
}

Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
Write-Host 'بنفتح البرنامج…' -ForegroundColor Cyan
Start-Process -FilePath $exe
Write-Host ''
Write-Host 'خلص. لو حصل أي حاجة غريبة، قول لمحمّد النص اللي ظهر هنا.' -ForegroundColor Green
