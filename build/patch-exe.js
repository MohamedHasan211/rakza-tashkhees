/* بيسطّم أيقونة واسم البرنامج على ملف Rakza.exe بعد ما اتبني في الـ workflow.
   لو حصلت أي مشكلة، السكربت بيسيب الملف زي ما هو وبيكمل. */
const fs = require('fs');
const path = require('path');

const exePath = process.argv[2] || path.join('Rakza', 'Rakza.exe');
const icoPath = process.argv[3] || path.join('build', 'icon.ico');

try {
  const ResEdit = require('resedit');
  if (!fs.existsSync(exePath)) throw new Error('exe not found: ' + exePath);
  if (!fs.existsSync(icoPath)) throw new Error('ico not found: ' + icoPath);

  const data = fs.readFileSync(exePath);
  const exe = ResEdit.NtExecutable.from(data, { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);

  const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync(icoPath));
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
    res.entries, 1, 1033, iconFile.icons.map(function (i) { return i.data; })
  );

  try {
    const viList = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
    const vi = viList[0];
    const langs = vi.getAllLanguagesForStringValues();
    const lang = langs.length ? langs[0] : { lang: 1033, codepage: 1200 };
    vi.setStringValues(lang, {
      ProductName: 'راكزا',
      FileDescription: 'راكزا — التشخيص',
      CompanyName: 'Rakza',
      LegalCopyright: 'Rakza',
      OriginalFilename: 'Rakza.exe',
      InternalName: 'Rakza'
    });
    vi.outputToResourceEntries(res.entries);
  } catch (e) {
    console.log('version info skipped:', e.message);
  }

  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  console.log('icon + version info set on', exePath);
} catch (e) {
  console.log('icon step skipped:', e && e.message ? e.message : e);
  process.exit(0);
}
