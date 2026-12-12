# راكزا — برنامج التشخيص (المرحلة الأولى)

برنامج ويندوز، نافذة واحدة، خطوة ورا خطوة. بيشتغل على الجهاز لوحده: مفيش نت، مفيش تسجيل، ومفيش أي بيانات بتطلع من الجهاز.
المكتبة اللي بيختار منها الأسئلة مبنية على مصادر مذكورة جوه البرنامج نفسه.

## التثبيت — سطر واحد في PowerShell

افتح PowerShell عادي (مش أدمن) والصق السطر ده. بينزّل النسخة الحالية، بيتحقق من البصمة، ويثبّتها في `%LOCALAPPDATA%\Rakza`، ويعمل اختصار `Rakza.lnk` على الديسكتوب ويفتح البرنامج:

```
$d="$env:TEMP\rakza-v1.2.42"; New-Item -ItemType Directory -Force $d | Out-Null; $ProgressPreference='SilentlyContinue'; $b='https://github.com/MohamedHasan211/rakza-tashkhees/releases/download/v1.2.42'; Invoke-WebRequest "$b/Rakza-Windows.zip" -OutFile "$d\Rakza-Windows.zip" -UseBasicParsing; Invoke-WebRequest "$b/Rakza-Windows.zip.sha256" -OutFile "$d\Rakza-Windows.zip.sha256" -UseBasicParsing; Invoke-WebRequest "$b/install.ps1" -OutFile "$d\install.ps1" -UseBasicParsing; powershell -NoProfile -ExecutionPolicy Bypass -File "$d\install.ps1"
```

`v1.2.42` هي النسخة الحالية — لو نزلت أحدث، غيّرها في السطر وفي المسار.

المثبّت بيعمل نسخة احتياطية من النسخة القديمة (مجلد `backup-<التاريخ>` جوه `%LOCALAPPDATA%\Rakza`) قبل ما يبدّلها، ومابيمسحش `%APPDATA%\Rakza` اللي فيها التشخيص.

أو يدوي: من **Releases** نزّل `Rakza-Windows.zip`، فك الضغط، ودبل كليك على `Rakza.exe` جوه فولدر `Rakza`.

أول مرة تحوّل فويس نوت، البرنامج بينزّل موديل التحويل مرة واحدة (محتاج نت في المرة دي بس). بعد كده كله أوفلاين.

## الخطوات جوه البرنامج

1. **الفويس نوت** — اسحب الفويس نوت أو حط النص، والبرنامج يحوّله لمكتوب على جهازك.
2. **الفورم** — البرنامج يختار الأسئلة من المكتبة بالأوزان على كلامك، وإنت تراجع وتعدّل قبل الاعتماد.
3. **الإجابات** — الفورم كله اختيارات ومقاييس. الحقلين المكتوبين بس: اسم العميل وتليفونه.
4. **التحليل** — إشارات العميل، مقارنة بين كل العملاء، وأسئلة المرحلة التانية (الفويس نوت الطويل).

## البيانات

كل حاجة محفوظة على الجهاز في `%APPDATA%\Rakza`. من جوه البرنامج فيه «نسخة احتياطية» و«استرجاع نسخة».

## السورس

- `app/` — البرنامج (Electron): `main.js` نافذة وملفات وتحويل الصوت، `app/ui/` الواجهة.
- `engine.js` و `library.js` — المحرك والمكتبة المصدرية (نفس الملفات اللي البرنامج بيستخدمها).
- `build/` — سكربت الأيقونة والملفات اللي بتتحط جوه الفولدر.
- `.github/workflows/build-windows.yml` — بيبني نسخة ويندوز جاهزة (Electron + whisper.cpp) ويحطها في Releases.

## ملاحظة

النسخة القديمة اللي كانت صفحة HTML في المتصفح لسه موجودة في الجذر (`index.html`، `app.js`، `styles.css`، `tools/`) للمرجع بس. البرنامج هو `app/`.
