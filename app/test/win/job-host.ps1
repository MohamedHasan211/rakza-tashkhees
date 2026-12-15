param(
  [Parameter(Mandatory = $true)][string]$RepoRoot,
  [string]$Mode = 'wmi',
  [Parameter(Mandatory = $true)][string]$Helper,
  [Parameter(Mandatory = $true)][string]$Res,
  [Parameter(Mandatory = $true)][string]$Exe,
  [Parameter(Mandatory = $true)][string]$Staged,
  [Parameter(Mandatory = $true)][string]$Log,
  [Parameter(Mandatory = $true)][string]$Progress,
  [Parameter(Mandatory = $true)][string]$Lock,
  [string]$From = '1.2.51',
  [string]$To = '1.2.52',
  [int]$AppPid = 0
)

# أب وهمي بيعمل زي البرنامج بالظبط: بيبقى جوه job object بأمر الإغلاق
# (kill-on-close)، بيشغّل المساعد، وبعدين بيخرج فورًا.
#
# من غير الـjob ده الاختبار مالوش معنى: أي عملية بتعيش لو الأب خرج عادي، فالنجاح
# مايثبتش حاجة. مع الـjob، اللي بيعيش هو بس اللي اتولد بره شجرة عمليات الأب —
# وده اللي المساعد محتاجه.

$ErrorActionPreference = 'Stop'

Add-Type -Namespace RakzaJob -Name Native -MemberDefinition @'
[DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
public static extern IntPtr CreateJobObject(IntPtr lpJobAttributes, string lpName);
[DllImport("kernel32.dll", SetLastError = true)]
public static extern bool SetInformationJobObject(IntPtr hJob, int infoClass, IntPtr info, uint infoLength);
[DllImport("kernel32.dll", SetLastError = true)]
public static extern bool AssignProcessToJobObject(IntPtr hJob, IntPtr hProcess);
[DllImport("kernel32.dll", SetLastError = true)]
public static extern IntPtr GetCurrentProcess();
'@

$size = 144   # JOBOBJECT_EXTENDED_LIMIT_INFORMATION على x64
$buf = [Runtime.InteropServices.Marshal]::AllocHGlobal($size)
for ($i = 0; $i -lt $size; $i++) { [Runtime.InteropServices.Marshal]::WriteByte($buf, $i, 0) }
# LimitFlags في JOBOBJECT_BASIC_LIMIT_INFORMATION عند الإزاحة 16، وقيمته
# JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE = 0x2000
[Runtime.InteropServices.Marshal]::WriteInt32($buf, 16, 0x2000)

$job = [RakzaJob.Native]::CreateJobObject([IntPtr]::Zero, $null)
if ($job -eq [IntPtr]::Zero) { throw 'CreateJobObject failed' }
# JobObjectExtendedLimitInformation = 9
if (-not [RakzaJob.Native]::SetInformationJobObject($job, 9, $buf, [uint32]$size)) { throw 'SetInformationJobObject failed' }
if (-not [RakzaJob.Native]::AssignProcessToJobObject($job, [RakzaJob.Native]::GetCurrentProcess())) { throw 'AssignProcessToJobObject failed' }

Write-Host ("job-host: في job بأمر الإغلاق، هشغّل المساعد بالطريقة: " + $Mode)

$nodeArgs = @(
  (Join-Path $RepoRoot 'app\test\win\spawn-helper.js'), $RepoRoot, $Mode,
  '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden',
  '-File', $Helper, '-Res', $Res, '-Exe', $Exe, '-Staged', $Staged, '-From', $From, '-To', $To,
  '-Log', $Log, '-Progress', $Progress, '-Lock', $Lock, '-AppPid', [string]$AppPid,
  '-DeadlineSec', '240', '-ExitWaitSec', '60'
)
& node @nodeArgs
if ($LASTEXITCODE -ne 0) { throw ("spawn-helper.js خرج بكود " + $LASTEXITCODE) }

# بنخرج من غير ما نقفل الـjob بإيدنا: القفل بيحصل لما العملية تموت، وده اللي
# بيقتل كل حاجة لسه جوه — بالظبط زي البرنامج لما بيقفل.
Write-Host 'job-host: الأب بيخرج دلوقتي'
exit 0
