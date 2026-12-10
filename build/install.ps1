# تثبيت راكزا على ويندوز من ملف zip موجود على الجهاز.
# مفيش أي تنزيل من النت: محمد بينزّل الـzip بنفسه من صفحة النسخة، والسكربت بيثبّته من الجهاز.
# بيفحص البصمة لو ملف الـsha256 جنبه، بيفك الضغط في مجلد المستخدم، بيعمل اختصار، وبيفتح البرنامج. مفيش أدمن.
param(
  [string]$ZipPath = '',
  [string]$ShaPath = ''
)

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
$target = Join-Path $env:LOCALAPPDATA 'Rakza'

function Fail($msg) {
  Write-Host ''
  Write-Host "مش هينفع نكمّل: $msg" -ForegroundColor Red
  Write-Host 'مفيش حاجة اتغيرت على جهازك. ابعت الرسالة دي لمحمد زي ما هي.' -ForegroundColor Yellow
  exit 1
}

# ١) نلاقي الملف
if ([string]::IsNullOrWhiteSpace($ZipPath)) {
  $guess = Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) 'Rakza-Windows.zip'
  if (Test-Path $guess) { $ZipPath = $guess }
  else { Fail 'مفيش ملف Rakza-Windows.zip جنب السكربت. حطّه جنبه، أو اكتب مساره: -ZipPath "D:\path\Rakza-Windows.zip"' }
}
if (-not (Test-Path $ZipPath)) { Fail "الملف مش موجود في المسار ده: $ZipPath" }
$ZipPath = (Resolve-Path $ZipPath).Path
Write-Host "بلاقي الملف: $ZipPath" -ForegroundColor Cyan

# ٢) البصمة لو موجودة جنبه
if ([string]::IsNullOrWhiteSpace($ShaPath)) {
  $shaGuess = "$ZipPath.sha256"
  if (Test-Path $shaGuess) { $ShaPath = $shaGuess }
}
if (-not [string]::IsNullOrWhiteSpace($ShaPath) -and (Test-Path $ShaPath)) {
  $expected = ((Get-Content $ShaPath -Raw) -split '\s+')[0].ToLower()
  $actual = (Get-FileHash -Path $ZipPath -Algorithm SHA256).Hash.ToLower()
  if ($expected -ne $actual) { Fail 'الملف مش مطابق للبصمة اللي جنبه. مش هيتفك ولا هيتثبت.' }
  Write-Host 'البصمة مطابقة.' -ForegroundColor Green
} else {
  Write-Host 'مفيش ملف بصمة (sha256) جنب الملف — هيكمّل من غير تحقق.' -ForegroundColor Yellow
}

# ٣) نسخة احتياطية قبل أي تبديل
$exe = Join-Path $target 'Rakza\Rakza.exe'
if (Test-Path (Join-Path $target 'Rakza')) {
  $backup = Join-Path $target ('نسخة-قديمة-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
  Write-Host 'فيه نسخة قديمة — بنعمل نسخة احتياطية قبل ما نحدّث.' -ForegroundColor Yellow
  try { Move-Item -Path (Join-Path $target 'Rakza') -Destination $backup }
  catch { Fail 'مش قادر أعمل نسخة احتياطية من النسخة القديمة. قفل البرنامج الأول وجرب تاني.' }
}

# ٤) فك الضغط
New-Item -ItemType Directory -Force $target | Out-Null
try {
  Expand-Archive -Path $ZipPath -DestinationPath $target -Force
} catch {
  Fail 'فك الضغط فشل. اتأكد إن الملف كامل (نزّله تاني) وجرب.'
}
if (-not (Test-Path $exe)) {
  $found = Get-ChildItem -Path $target -Filter 'Rakza.exe' -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($found) { $exe = $found.FullName } else { Fail 'بعد فك الضغط مفيش Rakza.exe جوه الملف. النسخة نفسها فيها مشكلة.' }
}

# ٥) الاختصار: الديسكتوب الأول، ولو مش متاح (سيرفر أو بروفايل خاص) قايمة ابدأ
function New-RakzaShortcut([string]$folder) {
  if ([string]::IsNullOrWhiteSpace($folder)) { throw 'المجلد مش متاح على الجهاز ده' }
  if (-not (Test-Path $folder)) { throw "المجلد مش موجود: $folder" }
  Write-Host ("مجلد الاختصار: " + $folder + " | موجود: " + (Test-Path $folder))
  $tmp = Join-Path $folder 'Rakza.lnk'
  $ws = New-Object -ComObject WScript.Shell
  $sc = $ws.CreateShortcut($tmp)
  $sc.TargetPath = $exe
  $sc.WorkingDirectory = Split-Path $exe
  $sc.IconLocation = $exe
  $sc.Save()
  $final = Join-Path $folder 'راكزا.lnk'
  try {
    if (Test-Path $final) { Remove-Item $final -Force }
    Rename-Item -Path $tmp -NewName 'راكزا.lnk' -ErrorAction Stop
    return $final
  } catch {
    Write-Host "الاختصار اتعمل باسم Rakza.lnk — تغيير الاسم للعربي مكمّلش: $($_.Exception.Message)" -ForegroundColor Yellow
    return $tmp
  }
}

$shortcutErrors = @()
$shortcutMade = $null

$desktop = [Environment]::GetFolderPath('Desktop')
try {
  $shortcutMade = New-RakzaShortcut $desktop
  Write-Host "الاختصار اتعمل على الديسكتوب: $shortcutMade" -ForegroundColor Green
} catch {
  $shortcutErrors += "الديسكتوب: $($_.Exception.Message)"
  Write-Host "اختصار الديسكتوب ما اتعملش — السبب: $($_.Exception.Message)" -ForegroundColor Yellow
}

if (-not $shortcutMade) {
  $programs = [Environment]::GetFolderPath('Programs')
  $startDir = if ([string]::IsNullOrWhiteSpace($programs)) { '' } else { Join-Path $programs 'راكزا' }
  try {
    if ($startDir) { New-Item -ItemType Directory -Force -Path $startDir | Out-Null }
    $shortcutMade = New-RakzaShortcut $startDir
    Write-Host "الاختصار اتعمل في قايمة ابدأ: $shortcutMade" -ForegroundColor Green
  } catch {
    $shortcutErrors += "قايمة ابدأ: $($_.Exception.Message)"
    Write-Host "اختصار قايمة ابدأ ما اتعملش — السبب: $($_.Exception.Message)" -ForegroundColor Yellow
  }
}

if (-not $shortcutMade) {
  Write-Host 'الاختصار ما اتعملش في أي مكان، بس البرنامج متثبت وشغال. أسباب المحاولتين:' -ForegroundColor Yellow
  foreach ($e in $shortcutErrors) { Write-Host "  - $e" -ForegroundColor Yellow }
  Write-Host "افتح البرنامج من المسار ده: $exe" -ForegroundColor Yellow
}

Write-Host 'بنفتح البرنامج…' -ForegroundColor Cyan
Start-Process -FilePath $exe
Write-Host ''
Write-Host 'خلص. لو حصل أي حاجة غريبة، قول لمحمد النص اللي ظهر هنا.' -ForegroundColor Green
