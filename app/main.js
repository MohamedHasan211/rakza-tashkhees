/* راكزا — العملية الرئيسية. كل حاجة محلية: مفيش سيرفر، مفيش تليمتري.
   البيانات في فولدر بيانات البرنامج، والصوت بيتحول لمكتوب على الجهاز بـ whisper.cpp. */
'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, Menu, Tray, safeStorage, powerMonitor } = require('electron');
const path = require('path');
const fs = require('fs');
const https = require('https');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');
const createGoogle = require('./google');
const updater = require('./updater');

app.setName('Rakza');
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('disable-gpu-compositing');
app.commandLine.appendSwitch('disable-frame-rate-limit');
app.commandLine.appendSwitch('disable-http-cache');

let win = null;
let painted = false;

const USER_DIR = app.getPath('userData');
const DATA_FILE = path.join(USER_DIR, 'rakza-data.json');
const SETTINGS_FILE = path.join(USER_DIR, 'settings.json');
const MODELS_DIR = path.join(USER_DIR, 'models');
const TMP_DIR = path.join(USER_DIR, 'tmp');
/* مسارات صوت اختارها المستخدم بنفسه من نافذة الاختيار (#٢٢) */
const PICKED_AUDIO = {};

const UI_DIR = path.join(__dirname, 'ui');
const UI_FILES = ['index.html', 'ui.js', 'ui.css', 'theme.css', 'theme.js', 'gates.js', 'i18n.js', 'engine.js', 'library.js', 'rules.js', 'training.js', 'reports.js', 'purpose.js', 'definition.js', 'script.js', 'gender.js', 'pack.json'];
let uiProblems = [];

function esc(t) {
  return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function checkUiFiles() {
  const parts = [];
  uiProblems = [];
  UI_FILES.forEach(function (f) {
    const p = path.join(UI_DIR, f);
    try {
      const st = fs.statSync(p);
      parts.push(f + '=' + st.size + 'B');
      if (!st.size) uiProblems.push(f + ' (0 bytes)');
    } catch (e) {
      parts.push(f + '=MISSING');
      uiProblems.push(f + ' (missing)');
    }
  });
  log('ui folder: ' + UI_DIR);
  log('ui files: ' + parts.join(' '));
  return uiProblems;
}

const LOG_FILE = path.join(USER_DIR, 'startup.log');

function log(msg) {
  try {
    ensureDirs();
    try {
      const st = fs.statSync(LOG_FILE);
      if (st.size > 200000) fs.renameSync(LOG_FILE, LOG_FILE + '.old');
    } catch (e) {}
    fs.appendFileSync(LOG_FILE, new Date().toISOString() + '  ' + msg + '\n');
  } catch (e) {}
}

process.on('uncaughtException', function (e) { log('uncaughtException: ' + (e && e.stack || e)); });
process.on('unhandledRejection', function (e) { log('unhandledRejection: ' + (e && e.stack || e)); });
log('--- start Rakza ' + app.getVersion() + ' / electron ' + process.versions.electron + ' / ' + process.platform + ' ' + process.arch);

const MODELS = {
  medium: {
    file: 'ggml-medium.bin',
    label: 'متوسط (١.٥ جيجا)',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-medium.bin',
    bytes: 1533763059
  },
  'large-v3': {
    file: 'ggml-large-v3.bin',
    label: 'دقيق (٣.١ جيجا)',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3.bin',
    bytes: 3095033483
  },
  base: {
    file: 'ggml-base.bin',
    label: 'أسرع (٠.١٥ جيجا)',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin',
    bytes: 147951465
  },
  small: {
    file: 'ggml-small.bin',
    label: 'سريع (٠.٥ جيجا)',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin',
    bytes: 487601967
  }
};

function ensureDirs() {
  [USER_DIR, MODELS_DIR, TMP_DIR].forEach(function (d) {
    try { fs.mkdirSync(d, { recursive: true }); } catch (e) {}
  });
}

function readJson(file, fallback) {
  try {
    const raw = fs.readFileSync(file, 'utf8');
    return JSON.parse(raw);
  } catch (e) { return fallback; }
}

function writeJson(file, obj) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function settings() {
  const s = readJson(SETTINGS_FILE, {}) || {};
  if (!s.model || !MODELS[s.model]) s.model = 'medium';
  /* التعديل مقفول افتراضياً: أي تنصيب جديد مايقدرش يغيّر أي ملف قبل ما محمد يفتحه بنفسه */
  if (s.modsEnabled !== true) s.modsEnabled = false;
  /* بوابة المراجعة: محمد قال بالحرف إنه مش عايز يوافق على كل بند — مادة مرصد بتدخل
     التشخيص على طول بمصدرها، والقرار في شاشة المراجعة بيمنع بس (الرفض بيشيل، القبول مابيزودش).
     البوابة إعداد، ومفتوحة افتراضياً؛ اللي بيقفلها هو الإعداد مش الكود. */
  if (s.marsadReviewGate !== true) s.marsadReviewGate = false;
  /* البحث المدفوع (Brave API) مقفول افتراضياً: مفيش فلوس بتتصرف في السكات. */
  if (s.marsadPaidSearch !== true) s.marsadPaidSearch = false;
  /* السحب الذاتي من النت: مفتوح افتراضياً (ده اللي محمد طلبه)، واللي بيقفله هو الإعداد ده.
     وهو مقفول: مفيش خلاصات، مفيش اكتشاف، مفيش دورات جمع، ومافيش إعادة بذر للمصادر. */
  if (s.marsadFetch !== false) s.marsadFetch = true;
  /* 1.2.53: مرصد بيشتغل والبرنامج مقفول، وبيبدأ مع ويندوز — الاتنين افتراضياً
     شغالين لأنه طلبهم بكلامه، والاتنين ظاهرين في الإعدادات عشان يتقفلوا. */
  if (s.marsadBackground !== false) s.marsadBackground = true;
  if (s.marsadStartWithWindows !== false) s.marsadStartWithWindows = true;
  if (s.marsadWanted !== false) s.marsadWanted = true;
  return s;
}

/* مكان الموديلات: الافتراضي جوه بيانات البرنامج، ولو المستخدم حدّد مسار بنفسه من الإعدادات
   البرنامج بيقرا منه (عشان يقدر ينزّل الملف بإيده من أي مكان). */
function modelsDir() {
  let d = '';
  try { d = String(settings().modelDir || '').trim(); } catch (e) { d = ''; }
  if (d) { try { if (fs.statSync(d).isDirectory()) return d; } catch (e) {} }
  return MODELS_DIR;
}
function modelPath(name) {
  return path.join(modelsDir(), MODELS[name].file);
}
/* أول موديل whisper موجود على القرص — مرصد بيستخدمه بدل ما يطلب تنزيل تاني */
function firstModelOnDisk() {
  const dir = modelsDir();
  const order = ['large-v3', 'medium', 'small', 'base'];
  for (let i = 0; i < order.length; i++) {
    const p = path.join(dir, MODELS[order[i]].file);
    try { if (fs.statSync(p).isFile() && fs.statSync(p).size > 0) return p; } catch (e) {}
  }
  return null;
}

function whisperBinary() {
  if (process.env.RAKZA_WHISPER_BIN) return process.env.RAKZA_WHISPER_BIN;
  const exe = process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli';
  return path.join(__dirname, 'vendor', 'whisper', exe);
}

/* ---------- تنزيل الموديل مرة واحدة ---------- */
/* تنزيل بيكمّل من حيث وقف: لو النت قطع، الملف الناقص (.part) بيفضل على الجهاز،
   والمرة الجاية بنطلب باقيه بـ Range بدل ما نبدأ من الصفر. وبيتحقق من المقاس في الآخر. */
function download(url, dest, onProgress, expectedBytes) {
  const part = dest + '.part';
  const MAX_ATTEMPTS = 6;
  let attempt = 0;

  function one(startAt, redirects) {
    return new Promise(function (resolve, reject) {
      const headers = { 'User-Agent': 'rakza-app' };
      if (startAt > 0) headers.Range = 'bytes=' + startAt + '-';
      const req = https.get(url, { headers: headers }, function (res) {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          if (redirects > 6) return reject(new Error('redirects'));
          return resolve(one(startAt, redirects + 1));
        }
        const resumed = res.statusCode === 206;
        if (res.statusCode !== 200 && res.statusCode !== 206) {
          res.resume();
          return reject(new Error('HTTP ' + res.statusCode));
        }
        if (!resumed && startAt > 0) { try { fs.unlinkSync(part); } catch (e) {} }
        const from = resumed ? startAt : 0;
        const out = fs.createWriteStream(part, { flags: resumed ? 'a' : 'w' });
        let received = from;
        const total = expectedBytes || (Number(res.headers['content-length'] || 0) + from);
        let lastTick = 0;
        res.on('data', function (chunk) {
          received += chunk.length;
          const now = Date.now();
          if (now - lastTick > 400) {
            lastTick = now;
            try { onProgress({ received: received, total: total, resumedFrom: from }); } catch (e) {}
          }
        });
        res.pipe(out);
        out.on('finish', function () { out.close(function () { resolve({ bytes: received, total: total, resumedFrom: from }); }); });
        out.on('error', reject);
        res.on('error', reject);
      });
      req.on('error', reject);
      req.setTimeout(60000, function () { req.destroy(new Error('timeout')); });
    });
  }

  return (async function () {
    let last = null;
    while (attempt < MAX_ATTEMPTS) {
      attempt++;
      let startAt = 0;
      try { startAt = fs.statSync(part).size; } catch (e) { startAt = 0; }
      if (expectedBytes && startAt > expectedBytes) { try { fs.unlinkSync(part); } catch (e) {} startAt = 0; }
      try {
        const r = await one(startAt, 0);
        if (expectedBytes && r.bytes !== expectedBytes) throw new Error('المقاس مش مطابق: ' + r.bytes + ' من ' + expectedBytes);
        fs.renameSync(part, dest);
        try { onProgress({ received: r.bytes, total: r.total || r.bytes, done: true }); } catch (e) {}
        return { bytes: r.bytes, attempts: attempt, resumedFrom: r.resumedFrom };
      } catch (e) {
        last = e;
        log('download attempt ' + attempt + ' failed: ' + (e && e.message || e));
        await new Promise(function (r) { setTimeout(r, Math.min(8000, 800 * attempt)); });
      }
    }
    throw new Error((last && last.message) || 'التنزيل فشل');
  })();
}

/* ---------- نسخة احتياطية من ملف البيانات (#٦) ----------
   ملف واحد بلا نسخة = أول كتابة غلط أو ملف اتلف بتمسح كل العملاء.
   بنحتفظ بـ٣ نسخ متتالية، ولو الملف الحالي مش JSON صالح بننقله جانبًا بدل ما نبدأ فاضي ونكتب فوقه. */
function dataBackupPaths() {
  return ['.bak.json', '.bak2.json', '.bak3.json'].map(function (suf) { return DATA_FILE.replace(/\.json$/, suf); });
}
function rotateDataBackup() {
  try {
    if (!fs.existsSync(DATA_FILE)) return null;
    const paths = dataBackupPaths();
    for (let i = paths.length - 1; i > 0; i--) {
      try { if (fs.existsSync(paths[i - 1])) fs.copyFileSync(paths[i - 1], paths[i]); } catch (e) {}
    }
    fs.copyFileSync(DATA_FILE, paths[0]);
    return paths[0];
  } catch (e) { return null; }
}
let LAST_CORRUPT = '';
function loadDataFile() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    return JSON.parse(raw);
  } catch (e) {
    if (!fs.existsSync(DATA_FILE)) return null;
    /* ملف موجود ومش مقروء: بننقله جانبًا ونقول للمستخدم، بدل ما نفتح فاضي ونكتب فوقه */
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const aside = DATA_FILE.replace(/\.json$/, '.corrupt-' + stamp + '.json');
      fs.renameSync(DATA_FILE, aside);
      LAST_CORRUPT = aside;
      log('state: corrupt data file moved to ' + aside + ' (' + (e && e.message) + ')');
    } catch (e2) {}
    return null;
  }
}

/* ---------- IPC ---------- */
ipcMain.handle('state:load', function () {
  return loadDataFile();
});

ipcMain.handle('state:save', function (evt, state) {
  try {
    rotateDataBackup();
    writeJson(DATA_FILE, state);
    return { ok: true, backup: dataBackupPaths()[0] };
  } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
});

/* حالة البيانات على القرص: آخر نسخة احتياطية، ولو فيه ملف تالف اتلقى عند الفتح */
ipcMain.handle('state:health', function () {
  const paths = dataBackupPaths();
  let backup = null;
  try { const st = fs.statSync(paths[0]); backup = { path: paths[0], bytes: st.size, at: st.mtime.toISOString() }; } catch (e) {}
  return { dataFile: DATA_FILE, backup: backup, corrupt: LAST_CORRUPT || '', backupPaths: paths };
});

ipcMain.handle('settings:get', function () {
  const s = settings();
  return {
    model: s.model,
    /* الترتيب اللي بيظهر لمحمد: من الأكبر للأصغر، مش ترتيب المفاتيح */
    models: ['large-v3', 'medium', 'small', 'base'].filter(function (k) { return !!MODELS[k]; }).map(function (k) {
      return { id: k, label: MODELS[k].label, bytes: MODELS[k].bytes, downloaded: fs.existsSync(modelPath(k)) };
    }),
    dataDir: USER_DIR,
    brandPhone: s.brandPhone || '',
    formIntro: s.formIntro || '',
    pageSize: Number(s.pageSize) > 0 ? Number(s.pageSize) : 5,
    formPaging: s.formPaging === 'single' ? 'single' : 'parts',
    bands: s.bands || null,
    lastRate: s.lastRate || null,
    updateToken: !!s.updateTokenEnc,
    modelDir: String(s.modelDir || ''),
    planMoney: s.planMoney || null,
    bench: Array.isArray(s.bench) ? s.bench : [],
    whisperLang: s.whisperLang === 'en' ? 'en' : 'ar',
    modelProblem: s.modelProblem || null,
    appVersion: app.getVersion()
  };
});

ipcMain.handle('settings:set', function (evt, patch) {
  const s = settings();
  Object.keys(patch || {}).forEach(function (k) { s[k] = patch[k]; });
  if (!MODELS[s.model]) s.model = 'medium';
  writeJson(SETTINGS_FILE, s);
  return { ok: true, model: s.model };
});

/* ---------- التحديث الذاتي ----------
   بيقرا آخر إصدار من جيت هب، بينزّل ملف التطبيق، بيتأكد منه، وبعدين مساعد صغير بيبدّل الفولدر والبرنامج مقفول. */
function updateToken() {
  const s = settings();
  if (!s.updateTokenEnc) return '';
  try {
    return safeStorage.decryptString(Buffer.from(s.updateTokenEnc, 'base64'));
  } catch (e) {
    log('update: cannot decrypt token');
    return '';
  }
}
function appResourcesDir() { return path.dirname(app.getAppPath()); }
let pendingUpdate = null;

ipcMain.handle('update:check', async function () {
  try {
    return await updater.check({ current: app.getVersion(), token: updateToken() });
  } catch (e) {
    return { ok: false, code: 'ERROR', error: String(e && e.message || e) };
  }
});

ipcMain.handle('update:token', function (evt, token) {
  const s = settings();
  const t = String(token || '').trim();
  if (!t) { delete s.updateTokenEnc; writeJson(SETTINGS_FILE, s); return { ok: true, has: false }; }
  if (!safeStorage.isEncryptionAvailable()) return { ok: false, error: 'التشفير مش متاح على الجهاز ده.' };
  s.updateTokenEnc = safeStorage.encryptString(t).toString('base64');
  writeJson(SETTINGS_FILE, s);
  log('update: token saved');
  return { ok: true, has: true };
});

ipcMain.handle('update:fetch', async function (evt, info) {
  const dl = await updater.download(info, { token: updateToken() });
  if (!dl.ok) return dl;
  const ex = await updater.extract(dl.file);
  if (!ex.ok) return ex;
  const appDir = updater.findAppDir(ex.dir);
  const v = updater.verifyTree(appDir, info && info.version);
  if (!v.ok) return v;
  pendingUpdate = { version: v.version, appDir: appDir, file: dl.file };
  log('update: ready ' + v.version);
  return { ok: true, version: v.version, bytes: dl.bytes };
});

ipcMain.handle('update:apply', function () {
  if (!pendingUpdate) return { ok: false, error: 'مفيش تحديث جاهز.' };
  const r = updater.apply({
    resourcesDir: appResourcesDir(),
    exePath: process.execPath,
    newAppDir: pendingUpdate.appDir,
    fromVersion: app.getVersion(),
    toVersion: pendingUpdate.version,
    /* الـPID بنفسه: المساعد بيستنى العملية دي تقف، مش أي عملية اسمها Rakza.exe */
    appPid: process.pid
  });
  if (r.ok) setTimeout(function () { app.quit(); }, 400);
  return r;
});

/* الحالة والتفصيل والتقدّم: الكارت بيعرض آخر نتيجة، ولو فيه تحديث شغال بيعرض
   الخطوة اللي هو فيها وبقاله قد إيه (rakza-update-progress.json). */
ipcMain.handle('update:status', function () {
  return {
    status: updater.readStatus(appResourcesDir()),
    detail: updater.readStatusDetail(appResourcesDir()),
    progress: updater.readProgress(appResourcesDir()),
    deadline_s: updater.SWAP_DEADLINE_S,
    version: app.getVersion()
  };
});

/* ---------------- تقطيع الفيديو (ffmpeg جوّه الباكدج، مفيش نت) ---------------- */
const VideoCore = require('./ui/video.js');

function ffmpegBin(name) {
  const exe = process.platform === 'win32' ? name + '.exe' : name;
  const candidates = [
    path.join(process.resourcesPath || '', 'app', 'vendor', 'ffmpeg', exe),
    path.join(__dirname, 'vendor', 'ffmpeg', exe)
  ];
  for (const p of candidates) { try { if (p && fs.existsSync(p)) return p; } catch (e) {} }
  return null;
}

function runTool(bin, args) {
  return new Promise(function (resolve) {
    let err = '';
    let child;
    try { child = spawn(bin, args, { windowsHide: true }); }
    catch (e) { resolve({ ok: false, code: -1, stderr: String(e && e.message || e) }); return; }
    child.stderr.on('data', function (d) { err += String(d); if (err.length > 4000) err = err.slice(-4000); });
    child.on('error', function (e) { resolve({ ok: false, code: -1, stderr: String(e && e.message || e) }); });
    child.on('close', function (code) { resolve({ ok: code === 0, code: code, stderr: err.trim() }); });
  });
}

ipcMain.handle('video:pick', async function () {
  const r = await dialog.showOpenDialog(win, {
    title: 'اختار فيديو',
    properties: ['openFile'],
    filters: [
      { name: 'فيديو', extensions: ['mp4', 'mov', 'mkv', 'webm', 'm4v', 'avi'] },
      { name: 'كل الملفات', extensions: ['*'] }
    ]
  });
  if (r.canceled || !r.filePaths.length) return null;
  const p = r.filePaths[0];
  let size = 0;
  try { size = fs.statSync(p).size; } catch (e) {}
  PICKED_AUDIO[path.resolve(p)] = Date.now();
  return { path: p, name: path.basename(p), size: size };
});

ipcMain.handle('video:probe', async function (e, file) {
  const bin = ffmpegBin('ffprobe');
  if (!bin) return { ok: false, why: 'ffprobe مش موجود في النسخة دي — التقطيع بيحتاج ملفات ffmpeg في vendor/ffmpeg' };
  if (!file || !fs.existsSync(String(file))) return { ok: false, why: 'الملف مش موجود' };
  const r = await runTool(bin, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', String(file)]);
  if (!r.ok) return { ok: false, why: r.stderr || ('ffprobe خرج بكود ' + r.code) };
  let json = null;
  try { json = JSON.parse(r.stderr || '{}'); } catch (e) { return { ok: false, why: 'مش قادر يقرا نتيجة الفحص' }; }
  return { ok: true, info: VideoCore.probeSummary(json) };
});

ipcMain.handle('video:cut', async function (e, opts) {
  const o = opts || {};
  const bin = ffmpegBin('ffmpeg');
  if (!bin) return { ok: false, why: 'ffmpeg مش موجود في النسخة دي — التقطيع بيحتاج ملفات ffmpeg في vendor/ffmpeg' };
  if (!o.input || !fs.existsSync(String(o.input))) return { ok: false, why: 'ملف الفيديو مش موجود' };
  const output = o.output || VideoCore.outName(o.input, o.start);
  const built = VideoCore.cutArgs({ input: o.input, output: output, start: o.start, end: o.end, duration: o.duration });
  if (!built.ok) return { ok: false, why: built.why };
  const r = await runTool(bin, built.args);
  if (!r.ok) return { ok: false, why: r.stderr || ('ffmpeg خرج بكود ' + r.code) };
  let size = 0;
  try { size = fs.statSync(output).size; } catch (e) {}
  return { ok: true, output: output, size: size, length: built.length };
});

ipcMain.handle('video:reveal', async function (e, file) {
  try { shell.showItemInFolder(String(file)); return { ok: true }; } catch (err) { return { ok: false, why: String(err && err.message || err) }; }
});

ipcMain.handle('audio:pick', async function () {
  const r = await dialog.showOpenDialog(win, {
    title: 'اختار الفويس نوت',
    properties: ['openFile'],
    filters: [
      { name: 'صوت', extensions: ['ogg', 'oga', 'opus', 'mp3', 'm4a', 'aac', 'wav', 'flac', 'amr', 'mp4', 'webm'] },
      { name: 'كل الملفات', extensions: ['*'] }
    ]
  });
  if (r.canceled || !r.filePaths.length) return null;
  const p = r.filePaths[0];
  let size = 0;
  try { size = fs.statSync(p).size; } catch (e) {}
  PICKED_AUDIO[path.resolve(p)] = Date.now();
  return { path: p, name: path.basename(p), size: size };
});

/* #٢٢: قراءة ملف صوت بمسار جاي من الواجهة — بنقبل بس المسارات اللي المستخدم اختارها بنفسه
   من نافذة الاختيار، أو ملفات مؤقتة جوه مجلد البرنامج. مش أي مسار على الجهاز. */
ipcMain.handle('audio:read', function (evt, p) {
  try {
    const full = path.resolve(String(p || ''));
    const inTmp = full.indexOf(path.resolve(TMP_DIR) + path.sep) === 0;
    if (!inTmp && !PICKED_AUDIO[full]) {
      return { ok: false, error: 'المسار ده مش من اللي اخترتهم بنفسك. اختار الملف من نافذة الاختيار.' };
    }
    const b = fs.readFileSync(full);
    return { ok: true, bytes: b };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
});

ipcMain.handle('audio:save-wav', function (evt, payload) {
  ensureDirs();
  const buf = Buffer.from(payload.bytes);
  const name = 'rakza-' + Date.now() + '.wav';
  const dest = path.join(TMP_DIR, name);
  fs.writeFileSync(dest, buf);
  return { path: dest, bytes: buf.length };
});

ipcMain.handle('whisper:model-status', function (evt, name) {
  const key = MODELS[name] ? name : 'small';
  const p = modelPath(key);
  let size = 0;
  try { size = fs.statSync(p).size; } catch (e) {}
  let part = 0;
  try { part = fs.statSync(p + '.part').size; } catch (e) {}
  return { model: key, exists: size > 0, bytes: size, expected: MODELS[key].bytes, path: p, file: MODELS[key].file, part: part };
});

ipcMain.handle('whisper:ensure-model', async function (evt, name) {
  const key = MODELS[name] ? name : 'small';
  ensureDirs();
  const dest = modelPath(key);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return { ok: true, cached: true };
  /* مساحة كافية؟ موديل ٣.١ جيجا على قرص فيه ٢٠٠ ميجا = تنزيل بيفشل بعد ساعة */
  try {
    const st = fs.statfsSync(path.dirname(dest));
    const freeBytes = Number(st.bavail) * Number(st.bsize);
    const need = MODELS[key].bytes + 200 * 1024 * 1024;
    if (freeBytes > 0 && freeBytes < need) {
      return { ok: false, error: 'مساحة القرص مش كفاية: محتاج ' + Math.ceil(need / 1073741824) + ' جيجا فاضي والمتاح ' + Math.floor(freeBytes / 1073741824) + ' جيجا.', file: MODELS[key].file, expected: MODELS[key].bytes };
    }
  } catch (e) {}
  const sender = evt.sender;
  try {
    const r = await download(MODELS[key].url, dest, function (p) {
      try { sender.send('whisper:progress', { phase: 'download', received: p.received, total: p.total || MODELS[key].bytes, resumedFrom: p.resumedFrom || 0 }); } catch (e) {}
    }, MODELS[key].bytes);
    return { ok: true, cached: false, bytes: r.bytes, attempts: r.attempts, file: MODELS[key].file };
  } catch (e) {
    let partial = 0;
    try { partial = fs.statSync(dest + '.part').size; } catch (e2) {}
    return { ok: false, error: String(e && e.message || e), partial: partial, file: MODELS[key].file, expected: MODELS[key].bytes };
  }
});

/* فحص اللغة: لو النص رجع بحروف مش عربية، ده مش كلام العميل — بنرفضه بدل ما نحفظه.
   بيرجع نسبة الحروف العربية من كل الحروف، وبيرفض لو النسبة قليلة أو النص قصير جدًا. */
function scriptOf(text) {
  const t = String(text || '');
  /* حروف عربي بس. البلوك 0600-06FF فيه كمان علامات الترقيم (؟ ، ؛) والأرقام العربية (٠-٩)،
     وكانت بتتحسب «حروف عربية» — فنص فيه «؟ ؟» بس كان بيعدّي الفحص. */
  const arabic = (t.match(/[\u0621-\u064A\u066E-\u06D3\u06FA-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
  const latin = (t.match(/[A-Za-z]/g) || []).length;
  const devanagari = (t.match(/[\u0900-\u097F]/g) || []).length;
  const cjk = (t.match(/[\u3000-\u9FFF]/g) || []).length;
  const letters = arabic + latin + devanagari + cjk;
  return { arabic: arabic, latin: latin, devanagari: devanagari, cjk: cjk, letters: letters,
    ratio: letters ? arabic / letters : 0 };
}

function looksLike(text, lang) {
  const sc = scriptOf(text);
  const want = (lang === 'en') ? 'latin' : 'arabic';
  /* الحد الأدنى كان ٤ حروف، فإجابة عربي قصيرة زي «أه» أو «مفيش» كانت بتترفض بنفس رسالة
     «التسجيل مش واضح». اللي بيمنع الضجة هو نسبة الحروف مش طول النص: لو فيه حروف
     و٥٠٪ منها بلغة التفريغ، ده كلام العميل. النص الفاضي والرموز بس بيترفضوا قبل كده. */
  const ok = sc.letters >= 1 && sc[want] / Math.max(1, sc.letters) >= 0.5;
  return { ok: ok, script: sc, lang: lang };
}

/* توقيت "HH:MM:SS,mmm" بالميلي ثانية */
function tsToMs(v) {
  const m = String(v || '').match(/(\d+):(\d+):(\d+)[,.](\d+)/);
  if (!m) return null;
  return ((+m[1] * 3600) + (+m[2] * 60) + (+m[3])) * 1000 + (+m[4]);
}

/* مقاطع التحويل من JSON بتاع whisper.cpp: كل مقطع له from/to وتكست.
   بنقرا أكتر من شكل ممكن، ولو الشكل مش معروف بنرجع فاضي (والواجهة بتقول إن التوقيت مش متاح). */
function parseJsonSegments(file) {
  let j = null;
  try { j = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return []; }
  const arr = (j && (j.transcription || j.segments || (j.result && (j.result.transcription || j.result.segments)))) || [];
  if (!Array.isArray(arr)) return [];
  const out = [];
  arr.forEach(function (seg) {
    if (!seg) return;
    let from = null, to = null;
    if (seg.offsets && seg.offsets.from !== undefined) { from = Number(seg.offsets.from); to = Number(seg.offsets.to); }
    else if (seg.timestamps) { from = tsToMs(seg.timestamps.from); to = tsToMs(seg.timestamps.to); }
    const text = String(seg.text || seg.content || '').replace(/\s+/g, ' ').trim();
    if (text && from !== null && !isNaN(from)) out.push({ from: Math.round(from), to: Math.round(isNaN(to) || to === null ? from : to), text: text });
  });
  return out;
}

/* احتياطي: SRT. بيشتغل مع أي نسخة whisper بترجع ترجمة موقوتة. */
function parseSrtSegments(file) {
  let s = '';
  try { s = fs.readFileSync(file, 'utf8'); } catch (e) { return []; }
  const out = [];
  s.split(/\r?\n\r?\n/).forEach(function (block) {
    const lines = block.split(/\r?\n/).filter(function (l) { return l.trim(); });
    const ti = lines.findIndex(function (l) { return l.indexOf('-->') > 0; });
    if (ti < 0) return;
    const m = lines[ti].match(/(\d+:\d+:\d+[,.]\d+)\s*-->\s*(\d+:\d+:\d+[,.]\d+)/);
    if (!m) return;
    const from = tsToMs(m[1]), to = tsToMs(m[2]);
    const text = lines.slice(ti + 1).join(' ').replace(/\s+/g, ' ').trim();
    if (text && from !== null) out.push({ from: from, to: to === null ? from : to, text: text });
  });
  return out;
}

/* مكان الموديل: بنشوف مكانين — اللي في الإعدادات/بيانات البرنامج، والمجلد اللي
   التنصيبات القديمة كانت بتنزّل فيه (Rakza\\Rakza\\models). سبب الوجود: الموديل كان
   بيتنزّل في مجلد، والبرنامج بيدوّر في مجلد تاني، فالسطر بيقول «مش متنزّل» والملف موجود.
   بنرجّع الملف اللي لقيناه وأول مسار دوّرنا فيه، عشان الشاشة تقول الحقيقة. */
function modelSearchDirs() {
  const out = [];
  const push = function (d) { if (d && out.indexOf(d) < 0) out.push(d); };
  push(modelsDir());
  try { push(path.join(USER_DIR, 'models')); } catch (e) {}
  try { push(path.join(USER_DIR, 'Rakza', 'models')); } catch (e) {}
  try { push(path.join(app.getPath('appData'), 'Rakza', 'models')); } catch (e) {}
  try { push(path.join(app.getPath('appData'), 'Rakza', 'Rakza', 'models')); } catch (e) {}
  try { push(path.join(app.getPath('userData'), 'Rakza', 'models')); } catch (e) {}
  try { push(path.join(__dirname, 'models')); } catch (e) {}
  return out;
}
function resolveModelFile(key) {
  const file = (MODELS[key] || MODELS.medium).file;
  const dirs = modelSearchDirs();
  for (let i = 0; i < dirs.length; i++) {
    const p = path.join(dirs[i], file);
    try { if (fs.statSync(p).isFile() && fs.statSync(p).size > 0) return { path: p, dir: dirs[i], searched: dirs }; } catch (e) {}
  }
  return { path: path.join(dirs[0] || MODELS_DIR, file), dir: dirs[0] || MODELS_DIR, searched: dirs, missing: true };
}

/* فحص الـWAV: رأس RIFF/WAVE وطول الصوت من الهيدر.
   السبب: الملف كان بيتحفظ باسم .wav مهما كان أصله، والمحرك بيرفض أي حاجة مش WAV
   وبيطلع «ما رجعش نص» من غير سبب. */
function wavInfo(file) {
  let bytes = 0;
  try { bytes = fs.statSync(file).size; } catch (e) { return { bytes: 0, ok: false, why: 'الملف مش موجود' }; }
  let buf = Buffer.alloc(0);
  try { buf = fs.readFileSync(file); } catch (e) { return { bytes: bytes, ok: false, why: 'مش قادر أقرا الملف' }; }
  const riff = buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE';
  if (!riff) return { bytes: bytes, ok: false, sec: 0, peak: 0, why: 'الملف مش WAV (أول ٤ بايت: ' + buf.toString('ascii', 0, 4).replace(/[^\x20-\x7e]/g, '.') + ')' };
  /* بنمشي على الـchunks: الهيدر مش دايمًا ٤٤ بايت — ffmpeg بيحط LIST قبله،
     والقراءة من ٤٤ كانت بتقرا ميتاداتا وتطلع مستوى صوت وهمي. */
  let off = 12, fmt = null, dataOff = -1, dataLen = 0;
  while (off + 8 <= buf.length) {
    const id = buf.toString('ascii', off, off + 4);
    const sz = buf.readUInt32LE(off + 4);
    const body = off + 8;
    if (id === 'fmt ' && body + 16 <= buf.length) {
      fmt = { channels: buf.readUInt16LE(body + 2), rate: buf.readUInt32LE(body + 4), bits: buf.readUInt16LE(body + 14) };
    } else if (id === 'data') {
      dataOff = body; dataLen = Math.min(sz, Math.max(0, buf.length - body)); break;
    }
    off = body + sz + (sz % 2);
  }
  if (!fmt || dataOff < 0) return { bytes: bytes, ok: false, sec: 0, peak: 0, why: 'الـWAV ناقص (مفيش fmt أو data)' };
  const perSec = Math.max(1, fmt.rate * fmt.channels * (fmt.bits / 8));
  const sec = Math.round((dataLen / perSec) * 10) / 10;
  let peak = 0;
  const step = fmt.bits === 16 ? 2 : 0;
  if (step) {
    for (let i = dataOff; i + 1 < dataOff + dataLen; i += step) {
      const v = Math.abs(buf.readInt16LE(i));
      if (v > peak) peak = v;
    }
  }
  return { bytes: bytes, ok: true, sec: sec, peak: peak, rate: fmt.rate, channels: fmt.channels, bits: fmt.bits, why: '' };
}

function whisperRun(evt, opts, key) {
  const sender = evt.sender;
  const wav = opts && opts.wavPath;
  const bin = whisperBinary();
  const model = resolveModelFile(key);
  const diag = {
    engine: bin,
    engineExists: fs.existsSync(bin),
    modelPath: model.path,
    modelExists: !model.missing,
    modelBytes: (function () { try { return fs.statSync(model.path).size; } catch (e) { return 0; } })(),
    modelExpected: Number((MODELS[key] || {}).bytes || 0),
    searchedDirs: model.searched,
    wavPath: wav || '',
    wavBytes: 0, audioSec: 0, wavOk: false, exitCode: null, stderrTail: [], sourceName: (opts && opts.sourceName) || ''
  };
  function fail(reasonAr, extra) {
    log('transcribe failed: ' + reasonAr + ' | engine=' + diag.engine + ' | model=' + diag.modelPath + ' | wav=' + diag.wavPath + ' ' + diag.wavBytes + 'B ' + diag.audioSec + 's');
    return Promise.resolve(Object.assign({ ok: false, reasonAr: reasonAr, error: reasonAr, diag: diag }, extra || {}));
  }
  if (!wav || !fs.existsSync(wav)) return fail('مفيش ملف صوت وصل للمحرك — الرفع مامشيش لآخره.');
  const info = wavInfo(wav);
  diag.wavBytes = info.bytes; diag.audioSec = info.sec || 0; diag.wavOk = info.ok; diag.peak = info.peak || 0;
  if (!info.ok) return fail('الصوت اللي وصل مش WAV (' + info.why + ') — المحرك مايقراهوش.');
  if (info.sec < 0.6) return fail('التسجيل فاضي أو أقصر من ثانية (' + info.sec + ' ثانية). سجّل تاني واتكلم.');
  /* تسجيل سايل: الميكروفون مفتوح ومفيش كلام. من غير الفحص ده whisper بيخترع جملة. */
  if (info.peak < 60) return fail('التسجيل فاضي — مفيش صوت مسجّل (' + info.sec + ' ثانية بمستوى صوت ' + info.peak + ' من ٣٢٧٦٧).');
  if (!diag.engineExists) return fail('محرك التحويل مش موجود في المسار اللي البرنامج بيدوّر فيه.');
  if (model.missing) return fail('موديل التحويل مش موجود في أي مكان دوّرنا فيه.');

  const outBase = wav.replace(/\.wav$/i, '');
  const cores = (os.cpus() || []).length || 4;
  const nThreads = Math.max(1, Math.min(8, cores));
  const lang = String((opts && opts.lang) || settings().whisperLang || 'ar');
  /* من غير --no-prints: إخفاء طبعات المحرك خلّى أي فشل يطلع «ما رجعش نص» من غير سبب.
     الرسائل دي هي اللي بتوصل للشاشة دلوقتي. */
  const args = ['-m', model.path, '-f', wav, '-l', lang, '-t', String(nThreads),
    '-tp', '0', '-nf', '-otxt', '-oj', '-osrt', '-of', outBase, '-nt'];
  if (opts && opts.prompt) args.push('--prompt', String(opts.prompt).slice(0, 400));
  const startedAt = Date.now();
  log('transcribe: model=' + key + ' at ' + model.path + ' (' + diag.modelBytes + 'B), threads=' + nThreads + ' of ' + cores + ', audio=' + info.sec + 's ' + info.bytes + 'B');

  return new Promise(function (resolve) {
    let stderr = '';
    let child;
    try {
      child = spawn(bin, args, { cwd: path.dirname(bin), windowsHide: true });
    } catch (e) {
      return fail('المحرك ماقدرش يشتغل: ' + String(e && e.message || e));
    }
    const timer = setInterval(function () {
      const m = stderr.match(/progress\s*=\s*(\d+)%/g);
      if (m && m.length) {
        const last = m[m.length - 1].match(/(\d+)%/);
        try { sender.send('whisper:progress', { phase: 'transcribe', pct: last ? Number(last[1]) : 0 }); } catch (e) {}
      }
    }, 500);

    child.stderr.on('data', function (d) { stderr += d.toString(); });
    child.stdout.on('data', function () {});
    child.on('error', function (e) {
      clearInterval(timer);
      fail('المحرك ماقدرش يشتغل: ' + String(e && e.message || e)).then(resolve);
    });
    child.on('close', function (code) {
      clearInterval(timer);
      diag.exitCode = code;
      diag.stderrTail = stderr.split('\n').map(function (l) { return l.trim(); }).filter(Boolean).slice(-8);
      const txt = outBase + '.txt';
      let text = '';
      try { text = fs.readFileSync(txt, 'utf8'); } catch (e) {}
      const clean = String(text || '').replace(/\[[^\]]*\]/g, '').trim();
      if (!clean) {
        try { fs.unlinkSync(wav); } catch (e) {}
        if (code !== 0) return fail('المحرك وقف بكود ' + code + '. آخر اللي طبعه فوق.', { stopped: 'engine' }).then(resolve);
        return fail('المحرك اشتغل على التسجيل ورجع فاضي — مفيش كلام مفهوم فيه (' + diag.audioSec + ' ثانية).', { stopped: 'silence' }).then(resolve);
      }
      const ms = Date.now() - startedAt;
      const langCheck = looksLike(clean, lang);
      if (!langCheck.ok) {
        log('transcribe rejected: lang=' + lang + ' ratio=' + langCheck.script.ratio.toFixed(2) + ' letters=' + langCheck.script.letters + ' got=' + JSON.stringify(clean.slice(0, 120)));
        try { fs.unlinkSync(wav); fs.unlinkSync(txt); fs.unlinkSync(outBase + '.json'); fs.unlinkSync(outBase + '.srt'); } catch (e) {}
        return resolve({ ok: false, stopped: 'language', reasonAr: 'النص اللي رجع مش ' + (lang === 'en' ? 'إنجليزي' : 'عربي') + ' — التسجيل مش واضح، جرّب تاني',
          error: 'النص اللي رجع مش ' + (lang === 'en' ? 'إنجليزي' : 'عربي') + ' — التسجيل مش واضح، جرّب تاني', rejected: 'language',
          script: langCheck.script, lang: lang, ms: ms, audioSec: diag.audioSec, diag: diag,
          /* النص اللي رجع فعلًا: من غير السطر ده كل رفض بيبان كأن التسجيل مش واضح */
          gotText: String(clean).slice(0, 200) });
      }
      let segs = parseJsonSegments(outBase + '.json');
      if (!segs.length) segs = parseSrtSegments(outBase + '.srt');
      log('transcribe done: ' + (ms / 1000).toFixed(1) + 's for ' + diag.audioSec + 's audio, segments=' + segs.length);
      const ranBytes = diag.modelBytes;
      const expectBytes = diag.modelExpected;
      try { fs.unlinkSync(wav); fs.unlinkSync(txt); fs.unlinkSync(outBase + '.json'); fs.unlinkSync(outBase + '.srt'); } catch (e) {}
      resolve({ ok: true, text: clean, segs: segs, ms: ms, audioSec: diag.audioSec, threads: nThreads, model: key,
        modelFile: path.basename(model.path), modelPath: model.path, modelBytes: ranBytes, expectedBytes: expectBytes,
        sizeMismatch: !!(expectBytes && ranBytes !== expectBytes),
        promptUsed: (opts && opts.prompt) ? String(opts.prompt).slice(0, 400) : '', diag: diag });
    });
  });
}

/* الافتراضي medium (جهازه ٣٢ جيجا). لو medium ماقدرش يشتغل، بننزل لـ small تلقائيًا
   وبنكتب في الشاشة إنه نزل والسبب — من غير ما نغيّر كلام العميل. */
/* مفيش نزول لموديل تاني. لو الموديل اللي اختاره مش شغال، بنقول له ونقف.
   التحويل بموديل تاني من غير ما يعرف = نص غلط منسوب لموديل مش هو اللي اشتغل. */
ipcMain.handle('whisper:transcribe', function (evt, opts) {
  const key = MODELS[opts && opts.model] ? opts.model : settings().model;
  return whisperRun(evt, opts, key).then(function (r) {
    const s = settings();
    if (r && r.ok) {
      if (s.modelProblem && s.modelProblem.model === key) { delete s.modelProblem; writeJson(SETTINGS_FILE, s); }
      r.model = key;
      return r;
    }
    const why = String((r && (r.reasonAr || r.error)) || 'التحويل فشل');
    s.modelProblem = { model: key, reason: why, at: new Date().toISOString() };
    writeJson(SETTINGS_FILE, s);
    /* السبب الحقيقي بيفضل زي ما هو في reasonAr — الشاشة بتعرضه مع اللي اتجرّب.
       اسم الموديل لوحده مش سبب، وكان بيغطي على السبب اللي جاي من المحرك. */
    return Object.assign({}, r, { ok: false, stopped: true, stoppedAt: (r && r.stopped) || 'transcribe', model: key,
      reasonAr: why, error: why });
  });
});

ipcMain.handle('backup:save', async function (evt, payload) {
  const stamp = new Date().toISOString().slice(0, 10);
  /* الاسم اللي الكارت بيطلبه (لو موجود) بدل الاسم العام — عشان اسم الملف ما يتكررش */
  const asked = String((payload && payload.name) || '').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 60);
  const r = await dialog.showSaveDialog(win, {
    title: 'احفظ نسخة احتياطية',
    defaultPath: path.join(app.getPath('documents'), (asked || ('rakza-backup-' + stamp)) + (payload && payload.ext || '.json')),
    filters: [{ name: payload && payload.ext === '.csv' ? 'CSV' : 'JSON', extensions: [String((payload && payload.ext || '.json').replace('.', ''))] }]
  });
  if (r.canceled || !r.filePath) return { ok: false, canceled: true };
  fs.writeFileSync(r.filePath, payload.content, 'utf8');
  return { ok: true, path: r.filePath };
});

ipcMain.handle('backup:open', async function () {
  const r = await dialog.showOpenDialog(win, {
    title: 'اختار نسخة احتياطية',
    properties: ['openFile'],
    filters: [{ name: 'JSON', extensions: ['json'] }]
  });
  if (r.canceled || !r.filePaths.length) return null;
  try { return { text: fs.readFileSync(r.filePaths[0], 'utf8') }; }
  catch (e) { return { error: String(e && e.message || e) }; }
});

/* تقرير PDF: نافذة مخفية بتحمّل HTML التقرير، وطباعة لملف.
   عشان العربي يتشكل صح، الـ PDF بيتولد من كروم نفسه مش من مكتبة خارجية. */
ipcMain.handle('report:pdf', async function (evt, payload) {
  const stamp = new Date().toISOString().slice(0, 10);
  const safeName = String((payload && payload.name) || 'rakza-report').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 60);
  const r = await dialog.showSaveDialog(win, {
    title: 'احفظ التقرير PDF',
    defaultPath: path.join(app.getPath('documents'), safeName + '-' + stamp + '.pdf'),
    filters: [{ name: 'PDF', extensions: ['pdf'] }]
  });
  if (r.canceled || !r.filePath) return { ok: false, canceled: true };

  const tmpFile = path.join(app.getPath('temp'), 'rakza-report-' + Date.now() + '.html');
  fs.writeFileSync(tmpFile, String((payload && payload.html) || ''), 'utf8');
  const w = new BrowserWindow({
    show: false,
    webPreferences: { offscreen: true, javascript: false, contextIsolation: true }
  });
  try {
    await w.loadFile(tmpFile);
    const data = await w.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      margins: { marginType: 'custom', top: 0.6, bottom: 0.6, left: 0.55, right: 0.55 }
    });
    fs.writeFileSync(r.filePath, data);
    return { ok: true, path: r.filePath };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    try { w.destroy(); } catch (e) {}
    try { fs.unlinkSync(tmpFile); } catch (e) {}
  }
});

ipcMain.handle('app:open-data', function () {
  shell.openPath(USER_DIR);
  return { ok: true };
});

ipcMain.handle('app:print', function () {
  if (win) win.webContents.print({ printBackground: true });
  return { ok: true };
});

/* ---------- حزمة القواعد الموقّعة ----------
   المكتبة (ui/rules.js) معاها ui/pack.json فيه الإصدار والبصمة والتوقيع.
   البرنامج بيتأكد من التوقيع بالمفتاح العام قبل أي تحليل، وبيحفظ نسخة من كل حزمة
   في مجلد البيانات عشان تقدر ترجع للنسخة اللي قبلها في أي وقت. */
const PACK_PUB_B64 = 'MCowBQYDK2VwAyEARO+NzCcvPTS+LcDPGfJclCmUcOP6RE5Mu6yhnpFdBXc=';
const PACK_PUB = crypto.createPublicKey({ key: Buffer.from(PACK_PUB_B64, 'base64'), format: 'der', type: 'spki' });
const PACKS_DIR = path.join(USER_DIR, 'packs');

/* بصمة النص بعد تطبيع نهايات الأسطر: git على ويندوز بيحوّل الملف لـ CRLF وقت الـcheckout،
   والبصمة لازم تفضل نفس البصمة اللي اتوقّعت من ملف بنهايات LF. أي ملف نصي بيتحسب عليه بصمة يمرّ من هنا. */
function sha256Text(buf) {
  const norm = Buffer.from(Buffer.isBuffer(buf) ? buf.toString('utf8') : String(buf || '')).toString('utf8').replace(/\r\n/g, '\n');
  return crypto.createHash('sha256').update(Buffer.from(norm, 'utf8')).digest('hex');
}

function readPackFrom(dir) {
  const rulesPath = path.join(dir, 'rules.js');
  const manPath = path.join(dir, 'pack.json');
  let src = null;
  let man = null;
  try { src = fs.readFileSync(rulesPath); } catch (e) {}
  try { man = JSON.parse(fs.readFileSync(manPath, 'utf8')); } catch (e) {}
  if (!src || !man) {
    return { ok: false, reason: 'missing', version: null, hashOk: false, sigOk: false };
  }
  const sha = sha256Text(src);
  const hashOk = man.sha256 === sha;
  let sigOk = false;
  try {
    sigOk = crypto.verify(null, Buffer.from(sha, 'hex'), PACK_PUB, Buffer.from(String(man.signature || ''), 'base64'));
  } catch (e) { sigOk = false; }
  return {
    ok: hashOk && sigOk,
    hashOk: hashOk,
    sigOk: sigOk,
    sha: sha,
    version: man.version || null,
    date: man.date || null,
    rulesTotal: man.rulesTotal || null,
    keyId: man.keyId || null,
    changelog: Array.isArray(man.changelog) ? man.changelog : [],
    dir: dir
  };
}

function packVersionCmp(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) return x - y;
  }
  return 0;
}

/* كل حزمة بتشتغل على الجهاز بتتحفظ، فتقدر ترجع لها. بنحفظ آخر ٦ بس. */
function packKeepCurrent() {
  try {
    const cur = readPackFrom(UI_DIR);
    if (!cur.ok || !cur.version) return;
    fs.mkdirSync(PACKS_DIR, { recursive: true });
    const dest = path.join(PACKS_DIR, cur.version);
    if (!fs.existsSync(path.join(dest, 'rules.js'))) {
      fs.mkdirSync(dest, { recursive: true });
      fs.copyFileSync(path.join(UI_DIR, 'rules.js'), path.join(dest, 'rules.js'));
      fs.copyFileSync(path.join(UI_DIR, 'pack.json'), path.join(dest, 'pack.json'));
      log('pack saved: ' + cur.version);
    }
    const all = fs.readdirSync(PACKS_DIR).filter(function (v) {
      return fs.existsSync(path.join(PACKS_DIR, v, 'rules.js'));
    }).sort(packVersionCmp);
    while (all.length > 6) {
      const drop = all.shift();
      try { fs.rmSync(path.join(PACKS_DIR, drop), { recursive: true, force: true }); } catch (e) {}
    }
  } catch (e) {
    log('pack save failed: ' + (e && e.message ? e.message : e));
  }
}

function packList() {
  const out = [];
  try {
    fs.readdirSync(PACKS_DIR).forEach(function (v) {
      const p = readPackFrom(path.join(PACKS_DIR, v));
      if (p.version) {
        out.push({ version: p.version, date: p.date, rulesTotal: p.rulesTotal, ok: p.ok });
      }
    });
  } catch (e) {}
  out.sort(function (a, b) { return packVersionCmp(b.version, a.version); });
  return out;
}

ipcMain.handle('pack:info', function () {
  const cur = readPackFrom(UI_DIR);
  return { ok: true, current: cur, packs: packList(), appVersion: app.getVersion() };
});

ipcMain.handle('pack:rollback', function (evt, version) {
  const src = path.join(PACKS_DIR, String(version || ''));
  const p = readPackFrom(src);
  if (!p.version) return { ok: false, error: 'النسخة دي مش محفوظة على الجهاز' };
  try {
    fs.copyFileSync(path.join(src, 'rules.js'), path.join(UI_DIR, 'rules.js'));
    fs.copyFileSync(path.join(src, 'pack.json'), path.join(UI_DIR, 'pack.json'));
    log('pack rolled back to ' + p.version);
    return { ok: true, version: p.version };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
});

ipcMain.handle('app:relaunch', function () {
  setTimeout(function () { app.relaunch(); app.exit(0); }, 150);
  return { ok: true };
});

ipcMain.handle('app:version', function () {
  return { app: app.getVersion(), electron: process.versions.electron, platform: process.platform };
});

/* ---------- النافذة ---------- */
let lastProbe = null;

/* ---------- جوجل فورم ----------
   اختياري بالكامل: البرنامج بيكلّم جوجل بس لما تدوس "حوّله لجوجل فورم".
   التصريح بيتخزن مشفّر على الجهاز (Windows DPAPI عن طريق safeStorage). */
const GOOGLE_FILE = path.join(USER_DIR, 'google.json');
let googleMemoryToken = '';
let googleMemorySecret = '';

function googleStorage() {
  return {
    read: function () {
      const raw = readJson(GOOGLE_FILE, {}) || {};
      let token = '';
      if (raw.refreshTokenEnc) {
        try {
          token = safeStorage.decryptString(Buffer.from(raw.refreshTokenEnc, 'base64'));
        } catch (e) {
          log('google: cannot decrypt stored token: ' + (e && e.message));
        }
      }
      let secret = '';
      if (raw.clientSecretEnc) {
        try {
          secret = safeStorage.decryptString(Buffer.from(raw.clientSecretEnc, 'base64'));
        } catch (e) {
          log('google: cannot decrypt stored client secret: ' + (e && e.message));
        }
      }
      return {
        clientId: raw.clientId || '',
        clientSecret: secret || googleMemorySecret,
        refreshToken: token || googleMemoryToken,
        email: raw.email || ''
      };
    },
    write: function (obj) {
      const out = { clientId: obj.clientId || '', email: obj.email || '' };
      googleMemoryToken = '';
      googleMemorySecret = '';
      if (obj.clientSecret) {
        try {
          if (!safeStorage.isEncryptionAvailable()) throw new Error('encryption unavailable');
          out.clientSecretEnc = safeStorage.encryptString(obj.clientSecret).toString('base64');
        } catch (e) {
          googleMemorySecret = obj.clientSecret;
          log('google: client secret kept in memory for this session only: ' + (e && e.message));
        }
      }
      if (obj.refreshToken) {
        try {
          if (!safeStorage.isEncryptionAvailable()) throw new Error('encryption unavailable');
          out.refreshTokenEnc = safeStorage.encryptString(obj.refreshToken).toString('base64');
        } catch (e) {
          googleMemoryToken = obj.refreshToken;
          log('google: token kept in memory for this session only: ' + (e && e.message));
        }
      }
      writeJson(GOOGLE_FILE, out);
    }
  };
}

function googleEndpoints() {
  const out = {};
  if (process.env.RAKZA_GOOGLE_AUTH_URL) out.auth = process.env.RAKZA_GOOGLE_AUTH_URL;
  if (process.env.RAKZA_GOOGLE_TOKEN_URL) out.token = process.env.RAKZA_GOOGLE_TOKEN_URL;
  if (process.env.RAKZA_GOOGLE_API_URL) out.api = process.env.RAKZA_GOOGLE_API_URL;
  return out;
}

const google = createGoogle({
  storage: googleStorage(),
  log: log,
  openExternal: function (url) { return shell.openExternal(url); },
  endpoints: googleEndpoints()
});

(function () {
  const st = google.status();
  log('google: client id ' + (st.clientId ? 'set' : 'missing') + ', signed in: ' + (st.signedIn ? (st.email || 'yes') : 'no'));
})();

ipcMain.handle('google:status', function () { return google.status(); });

ipcMain.handle('google:client-id', function (evt, id) {
  return google.setClientId(id);
});

ipcMain.handle('google:secret', function (evt, secret) {
  return google.setSecret(secret);
});

ipcMain.handle('google:signin', async function () {
  try {
    const st = await google.signIn();
    return { ok: true, status: st };
  } catch (e) {
    log('google: sign-in error ' + (e && e.code || '') + ' ' + (e && e.message));
    return { ok: false, code: (e && e.code) || 'ERROR', error: (e && e.message) || 'حصل خطأ', status: (e && e.status) || 0 };
  }
});

ipcMain.handle('google:cancel-signin', function () { return { ok: google.cancelSignIn() }; });

ipcMain.handle('google:signout', function () { return google.signOut(); });

ipcMain.handle('google:create-form', async function (evt, spec, options) {
  try {
    const res = await google.createForm(spec || {}, options || {});
    return Object.assign({ ok: true }, res);
  } catch (e) {
    log('google: create-form error ' + (e && e.code || '') + ' ' + (e && e.message));
    return {
      ok: false,
      code: (e && e.code) || 'ERROR',
      error: (e && e.message) || 'حصل خطأ',
      formId: (e && e.formId) || ''
    };
  }
});

ipcMain.handle('google:responses', async function (evt, formId) {
  try {
    const res = await google.listResponses(String(formId || ''));
    return Object.assign({ ok: true }, res);
  } catch (e) {
    log('google: responses error ' + (e && e.code || '') + ' ' + (e && e.message));
    return { ok: false, code: (e && e.code) || 'ERROR', error: (e && e.message) || 'حصل خطأ' };
  }
});

/* ---------- تصدير الفورم كملف ----------
   الطريق اللي مابيعتمدش على أي اعتماد من جوجل: ملف HTML يتطبع (ورق أو PDF)،
   وملف TXT فيه الأسئلة بنوعها واختياراتها يبقى يتحوّل لجوجل فورم في دقيقة.
   السبب: الاعتماد اللي البرنامج بيستخدمه اتقفل من جوجل، والزر المباشر وقف. */
/* أي نص في ورقة العميل لازم يكون كلام: رمز داخلي زي «owner» مابيطلعش في ورقة بتتطبع.
   لو لقينا واحد، بنرفض نبني الملف ونقول أنهي سؤال — أحسن من فورم نصّه لاتيني. */
/* #١٠: الحارس بيمسك الرموز الداخلية المعروفة بس، مش أي كلمة لاتينية.
   «whatsapp» أو «saas» في اختيار مش رمز — والرفض بسببها كان بيمنع تسليم الفورم.
   الرمز الداخلي عندنا: أسماء أنواع العملاء، ومعرّفات الأسئلة (q_، t_، c_، learn_)، وأسماء الحقول الداخلية. */
var KNOWN_IDS = ['owner', 'freelance', 'prelaunch', 'small', 'large', 'client_name', 'client_phone', 'client_type', 'rank_ten'];
var ID_PATTERN = /^(q|t|c|learn)_[a-z0-9_]+$/;
function looksInternalId(text) {
  var v = String(text === undefined || text === null ? '' : text).trim();
  if (!v || /\s/.test(v)) return false;
  var low = v.toLowerCase();
  if (KNOWN_IDS.indexOf(low) >= 0) return true;
  return ID_PATTERN.test(low);
}
function formExportFiles(spec) {
  const esc = function (v) {
    return String(v === undefined || v === null ? '' : v).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  };
  const TYPE_AR = { choice: 'اختيار واحد', multi: 'اختيار متعدد', scale: 'مقياس ١–٥', text: 'كتابة' };
  const title = spec.title || 'فورم تشخيص';
  const desc = spec.description || '';
  const sections = spec.sections || [];

  /* فحص النصوص: عنوان، وصف، عنوان جزء، نص سؤال، اختيارات. أي رمز داخلي = رفض */
  const offenders = [];
  const checkText = function (where, val) {
    const v = String(val === undefined || val === null ? '' : val).trim();
    if (v && looksInternalId(v)) offenders.push(where + ': «' + v + '»');
  };
  checkText('عنوان الفورم', title);
  checkText('وصف الفورم', desc);
  sections.forEach(function (sec, si) {
    checkText('عنوان الجزء ' + (si + 1), sec.title);
    (sec.questions || []).forEach(function (q, qi) {
      checkText('سؤال ' + (qi + 1), q.title);
      checkText('ملاحظة سؤال ' + (qi + 1), q.description);
      (q.options || []).forEach(function (o) { checkText('اختيار في سؤال ' + (qi + 1), o); });
      if (q.lowLabel) checkText('طرف المقياس في سؤال ' + (qi + 1), q.lowLabel);
      if (q.highLabel) checkText('طرف المقياس في سؤال ' + (qi + 1), q.highLabel);
    });
  });
  if (offenders.length) {
    return { refused: true, questions: 0, offenders: offenders,
      error: 'الفورم فيه ' + offenders.length + ' نص طالع بمعرّف داخلي بدل كلام: ' + offenders.slice(0, 4).join(' · ')
        + '. المعرّفات دي بتظهر لما اسم عربي يضيع من مكانه (زي اسم نوع العميل) — صلّح النص ده في الفورم وجرّب تاني.' };
  }

  /* نص للنسخ في جوجل فورم */
  const t = [];
  t.push(title);
  if (desc) t.push(desc);
  t.push('');
  t.push('الأسئلة — كل سؤال بنوعه واختياراته. في جوجل فورم: أنشئ سؤال، اختار النوع، الصق النص، وضيف الاختيارات.');
  t.push('');
  let count = 0;
  sections.forEach(function (sec, si) {
    t.push('— ' + (sec.title || ('الجزء ' + (si + 1))) + ' —');
    (sec.questions || []).forEach(function (q) {
      count++;
      t.push(count + ') ' + (q.title || '') + '   [' + (TYPE_AR[q.type] || q.type) + ']' + (q.required === false ? ' (اختياري)' : ''));
      if (q.description) t.push('   ملاحظة: ' + q.description);
      if (q.type === 'scale') t.push('   من ' + (q.lowLabel || '١') + ' لـ ' + (q.highLabel || '٥'));
      (q.options || []).forEach(function (o) { t.push('   - ' + o); });
    });
    t.push('');
  });
  t.push('عدد الأسئلة: ' + count);

  /* HTML للطباعة أو الـPDF */
  const h = [];
  h.push('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc(title) + '</title>');
  h.push('<style>@page{size:A4;margin:16mm 14mm}body{font-family:"Segoe UI","Tahoma",Arial,sans-serif;font-size:11.5pt;line-height:1.8;color:#222}');
  h.push('h1{font-size:16pt;margin:0 0 4px}h2{font-size:12pt;margin:18px 0 6px;color:#8a4b1f;border-bottom:1px solid #ddd;padding-bottom:3px}');
  h.push('.sub{color:#555;font-size:10pt;white-space:pre-line;margin-bottom:10px}.q{margin:10px 0 14px;page-break-inside:avoid}');
  h.push('.qt{font-weight:600}.opts{margin:4px 18px 0 0;padding:0;list-style:none}.opts li{margin:2px 0}');
  h.push('.box{display:inline-block;width:11px;height:11px;border:1px solid #555;margin-inline-end:6px;vertical-align:middle}');
  h.push('.line{border-bottom:1px dotted #999;height:18px;margin-top:6px}.hint{color:#666;font-size:9.5pt}footer{margin-top:18px;color:#777;font-size:9pt;border-top:1px solid #ddd;padding-top:6px}</style>');
  h.push('</head><body>');
  h.push('<h1>' + esc(title) + '</h1>');
  if (desc) h.push('<div class="sub">' + esc(desc) + '</div>');
  let n = 0;
  sections.forEach(function (sec, si) {
    h.push('<h2>' + esc(sec.title || ('الجزء ' + (si + 1))) + '</h2>');
    (sec.questions || []).forEach(function (q) {
      n++;
      h.push('<div class="q"><div class="qt">' + n + '. ' + esc(q.title || '') + (q.required === false ? ' <span class="hint">(اختياري)</span>' : '') + '</div>');
      if (q.description) h.push('<div class="hint">' + esc(q.description) + '</div>');
      if (q.type === 'scale') {
        h.push('<div class="opts">من ' + esc(q.lowLabel || '١') + ' لـ ' + esc(q.highLabel || '٥') + ' — اكتب رقم من ١ لـ ٥: ______</div>');
      } else if (q.type === 'text') {
        h.push('<div class="line"></div>');
      } else {
        h.push('<ul class="opts">');
        (q.options || []).forEach(function (o) {
          h.push('<li><span class="box"></span>' + esc(o) + '</li>');
        });
        h.push('</ul>');
      }
      h.push('</div>');
    });
  });
  h.push('<footer>عدد الأسئلة: ' + n + ' · اتصدّر من راكزا — يتطبع على ورق أو يتحفظ PDF من نفس المتصفح.</footer>');
  h.push('</body></html>');

  return { html: h.join('\n'), txt: t.join('\n'), questions: count };
}

ipcMain.handle('form:export', async function (evt, spec, name) {
  try {
    const out = formExportFiles(spec || {});
    if (out.refused) return { ok: false, refused: true, offenders: out.offenders || [], error: out.error };
    if (!out.questions) return { ok: false, error: 'مفيش أسئلة في الفورم' };
    /* #٢١: بالثانية وبتاريخ محلي — تصديرين في نفس الدقيقة كانوا بيمسحوا بعض،
       والتاريخ UTC كان بيقلب اليوم حوالين نص الليل. */
    const now = new Date();
    const stamp = now.getFullYear() + String(now.getMonth() + 1).padStart(2, '0') + String(now.getDate()).padStart(2, '0')
      + '-' + String(now.getHours()).padStart(2, '0') + String(now.getMinutes()).padStart(2, '0') + String(now.getSeconds()).padStart(2, '0');
    const base = 'rakza-form-' + stamp;
    const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
    /* تصدير من غير نافذة حفظ (تشغيل آلي/اختبار المسار الحقيقي): RAKZA_EXPORT_DIR */
    if (process.env.RAKZA_EXPORT_DIR) {
      const dir = process.env.RAKZA_EXPORT_DIR;
      try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
      const htmlPath = path.join(dir, base + '.html');
      const txtPath = path.join(dir, base + '.txt');
      fs.writeFileSync(htmlPath, out.html, 'utf8');
      fs.writeFileSync(txtPath, out.txt, 'utf8');
      log('form:export (dir) ' + out.questions + ' questions -> ' + htmlPath);
      return { ok: true, html: htmlPath, txt: txtPath, questions: out.questions };
    }
    const r = await dialog.showSaveDialog(win, {
      title: 'نزّل الفورم كملف',
      defaultPath: path.join(app.getPath('downloads'), base + '.html'),
      filters: [{ name: 'HTML', extensions: ['html'] }]
    });
    if (r.canceled || !r.filePath) return { ok: false, canceled: true };
    const htmlPath = /\.html?$/i.test(r.filePath) ? r.filePath : r.filePath + '.html';
    const txtPath = htmlPath.replace(/\.html?$/i, '') + '.txt';
    fs.writeFileSync(htmlPath, out.html, 'utf8');
    fs.writeFileSync(txtPath, out.txt, 'utf8');
    try { shell.showItemInFolder(htmlPath); } catch (e) {}
    log('form:export ' + out.questions + ' questions -> ' + htmlPath);
    return { ok: true, html: htmlPath, txt: txtPath, questions: out.questions };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
});

ipcMain.handle('google:open-link', function (evt, url) {
  const u = String(url || '');
  if (!/^https:\/\/(docs|forms)\.google\.com\//.test(u) && !/^https:\/\/forms\.gle\//.test(u)) {
    return { ok: false, error: 'bad url' };
  }
  return shell.openExternal(u).then(function () { return { ok: true }; }).catch(function (e) { return { ok: false, error: e.message }; });
});

/* ---------- الموديل المحلي ----------
   المفتاح مقفول افتراضيًا. لو ملف الموديل موجود في مكانه وبحجمه الصح، البرنامج بيستخدمه ومش بينزّل حاجة.
   لو مش موجود، التنزيل بيحصل بس لما هو يدوس، وبعد التحقق من الحجم والبصمة. */
const localmodel = require('./localmodel.js');
const modelAdvice = require('./model-advice.js');
let llmCache = { dir: null, inst: null };
function llm() {
  const s = settings();
  const dir = String(s.modelDir || '');
  if (llmCache.inst && llmCache.dir === dir) return llmCache.inst;
  const inst = localmodel.createLocalModel({
    dir: path.join(__dirname, 'vendor', 'llm'),
    dataDir: USER_DIR,
    modelDir: dir,
    ramGb: Math.round(os.totalmem() / 1073741824),
    cpuCount: (os.cpus() || []).length || 4,
    log: function (m) { log('llm: ' + m); },
    stub: process.env.RAKZA_LLM_STUB ? function (prompt) {
      if (process.env.RAKZA_LLM_STUB !== '1') return process.env.RAKZA_LLM_STUB;
      /* وضع اختبار بس: بياخد آخر رقم في الجملة ويكتب سبب قصير، عشان نتأكد إن المسار شغال من غير موديل حقيقي. */
      const nums = String(prompt || '').match(/[0-9]+(?:[.,][0-9]+)?/g) || [];
      const n = nums.length ? Number(String(nums[nums.length - 1]).replace(',', '')) : null;
      return JSON.stringify({ num: n, why: 'الرقم من الجملة نفسها' });
    } : null
  });
  try { inst.setChosen(s.llmModel && s.llmModel.fileName ? s.llmModel : null); } catch (e) {}
  llmCache = { dir: dir, inst: inst };
  return inst;
}

ipcMain.handle('llm:status', function () { return llm().status(); });
ipcMain.handle('llm:set', function (evt, on) {
  const st = llm().setEnabled(!!on);
  if (st.enabled && st.phase === 'ready') llm().start().catch(function () {});
  return st;
});
ipcMain.handle('llm:plan', function () { return llm().plan(); });
ipcMain.handle('llm:verify', async function () { return llm().verifyDeep(); });
ipcMain.handle('llm:download', async function (evt, what) {
  const inst = llm();
  const progress = function (kind) {
    return function (pr) {
      if (win && !win.isDestroyed()) { try { win.webContents.send('llm:progress', Object.assign({ what: kind }, pr || {})); } catch (e) {} }
    };
  };
  const st0 = inst.status();
  const needRunner = st0.runner.recorded && !st0.runner.installed;
  const wantRunner = what === 'runner' || what === 'auto';
  const wantModel = what === 'model' || what === 'auto';
  if (needRunner && wantRunner) {
    const r = await inst.downloadRunner(progress('runner'));
    if (!r.ok) return r;
  }
  const st1 = inst.status();
  if (wantModel && st1.phase !== 'stopped' && st1.phase !== 'ready') {
    const r = await inst.download(progress('model'));
    if (!r.ok) return r;
  }
  return { ok: true, status: inst.status() };
});
ipcMain.handle('llm:pick-dir', async function () {
  const r = await dialog.showOpenDialog(win, { title: 'فولدر الموديل', properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths || !r.filePaths.length) return { ok: false };
  const dir = r.filePaths[0];
  const s = settings();
  s.modelDir = dir;
  writeJson(SETTINGS_FILE, s);
  llmCache = { dir: null, inst: null };
  return { ok: true, dir: dir, status: llm().status() };
});
ipcMain.handle('llm:compose', async function (evt, req) {
  req = req || {};
  const name = String(req.clientName || '').trim();
  const known = String(req.known || '').trim();
  const fem = String(req.gender || '') === 'f';
  const senderFem = String(req.senderGender || 'm') === 'f';
  const prompt = 'اكتب رسالة واتساب قصيرة بالعربي المصري لعميل' + (name ? ' اسمه ' + name : '') + '.' +
    (fem ? ' العميل ست، فكل الخطاب والضمائر والأفعال بصيغة المؤنث.' : ' العميل راجل، فكل الخطاب بصيغة المذكر.') +
    (senderFem ? ' كاتب الرسالة ست، فصيغة المتكلم مؤنث (عايزة، محتاجة).' : ' كاتب الرسالة راجل، فصيغة المتكلم مذكر (عايز، محتاج).') + '\n' +
    (known ? 'المعلومات المعروفة عنه: ' + known + '\n' : '') +
    'الرسالة بتطلب منه يبعت تسجيل صوتي دقيقتين يجاوب فيه خمس أسئلة: مجاله، خبرته ومستواه، شغله اليومي، حجم شغله، وبيبيع لمين.\n' +
    'الأسئلة بصيغة العميل ومختصرة، والأسلوب ودّي ومباشر من غير مقدمات طويلة.\n' +
    'رد بالرسالة بس، من غير أي شرح ولا عناوين.';
  try {
    const r = await llm().complete(prompt);
    return { ok: true, text: String(r.text || '').trim() };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
});
ipcMain.handle('llm:phrase', async function (evt, req) {
  req = req || {};
  const prompt = 'الجملة من ورقة علمية: "' + String(req.quote || '') + '".\n' +
    'السؤال اللي بنستخدمه: "' + String(req.question || '') + '".\n' +
    'لو الجملة فيها رقم نتيجة واضح، رد بسطر JSON واحد بالشكل ده: {"num": الرقم, "why": "سبب قصير بالمصري في ١٢ كلمة بالكتير"}.\n' +
    'لو مفيش رقم نتيجة واضح، رد: {"num": null, "why": ""}. ممنوع تكتب أي رقم مش موجود في الجملة.';
  try {
    const r = await llm().complete(prompt);
    return { ok: true, text: r.text };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
});

/* ---------- اختيار الموديل من اللي على الجهاز ----------
   البرنامج بيعرض ملفات .gguf اللي في فولدر الموديل بس. مفيش تنزيل من هنا، ومفيش تبديل تلقائي:
   الاختيار بيتخزن في settings.json، وأول ما يختار بنحسب البصمة بنفسنا ونخزنها مع الحجم ووقت الاختيار. */
function llmRecord() {
  const s = settings();
  return s.llmModel && s.llmModel.fileName ? s.llmModel : null;
}
ipcMain.handle('llm:models', async function () {
  const inst = llm();
  const chosen = llmRecord();
  inst.setChosen(chosen);
  const models = inst.listGguf();
  let check = null;
  if (chosen && models.some(function (m) { return m.chosen && m.kind === 'text'; })) {
    try { check = await inst.checkChosen(); } catch (e) { check = { state: 'error', error: String(e && e.message || e) }; }
  }
  const report = modelAdvice.readLatest([path.dirname(appResourcesDir()), __dirname]);
  const recommendation = modelAdvice.suggest(models.map(function (m) { return Object.assign({}, m, {
    chosenSha: m.chosen && check?.state === 'ok' ? check.sha256 || chosen?.sha256 : null
  }); }), report, modelAdvice.currentHost());
  return { dir: inst.modelDir(), chosen: chosen, models: models, check: check, recommendation: recommendation,
    stub: !!process.env.RAKZA_LLM_STUB, status: inst.status() };
});
ipcMain.handle('llm:choose-model', async function (evt, fileName) {
  const inst = llm();
  const name = String(fileName || '');
  if (!name) return { ok: false, error: 'اختار موديل الأول' };
  const installed = inst.listGguf().find(function (m) { return m.fileName === name && m.kind === 'text' && m.bytes > 0; });
  if (!installed) return { ok: false, error: 'اختار موديل تشخيص موجود. موديلات الصور والملفات المساعدة مش للاختيار هنا.' };
  const full = installed.path;
  let stt = null;
  try { stt = fs.statSync(full); } catch (e) { return { ok: false, error: 'الملف مش موجود في فولدر الموديل' }; }
  const send = function (pr) {
    if (win && !win.isDestroyed()) { try { win.webContents.send('llm:progress', Object.assign({ what: 'hash' }, pr || {})); } catch (e) {} }
  };
  try {
    const digest = await localmodel.sha256File(full, function (done) { send({ received: done, total: stt.size }); });
    const rec = { fileName: name, bytes: stt.size, mtimeMs: Math.round(stt.mtimeMs), sha256: digest, pickedAt: new Date().toISOString() };
    const s = settings();
    s.llmModel = rec;
    writeJson(SETTINGS_FILE, s);
    inst.setChosen(rec);
    return { ok: true, record: rec };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
});
ipcMain.handle('llm:compare', async function (evt, req) {
  req = req || {};
  const inst = llm();
  inst.setChosen(llmRecord());
  const all = inst.listGguf().filter(function (m) { return m.kind === 'text' && m.bytes > 0; }).map(function (m) { return m.fileName; });
  const files = Array.isArray(req.files) && req.files.length ? [...new Set(req.files)].filter(function (f) { return all.includes(f); }).slice(0, 2) : all.slice(0, 2);
  if (files.length < 2) return { ok: false, error: 'محتاج موديلين على الأقل في الفولدر عشان المقارنة', rows: [] };
  const prompt = 'السؤال: "' + String(req.question || 'إيه أهم حاجة عايز تتغير في شغلك؟') + '"\n' +
    'النص: "' + String(req.quote || 'الشغل ماشي بس محتاج ترتيب') + '"\n' +
    'رد بسطر واحد بالمصري، من غير أي مقدمة.';
  const t0 = Date.now();
  const r = await inst.compare(prompt, files);
  return { ok: !!r.ok, rows: r.rows || [], files: files, totalMs: Date.now() - t0 };
});

/* ---------- الحاصد: البحث التلقائي في المكتبات العلمية ----------
   أربع عناوين بس، وكلها بيانات منظمة. اللي بيطلع من الجهاز: كلمات مواضيع عامة من مكتبتنا.
   مفيش اسم عميل ولا إجابة ولا نص من ملفاته. الدورة بتحصل بس على الكهربا والجهاز مش مستخدم،
   كل نص ساعة، وبسقف تشغيلات في اليوم. أي مصدر بيفشل بيتخطى بسطر في السجل، مش مودال. */
const harvestnet = require('./harvestnet.js');
const HV_EVERY_MS = 30 * 60 * 1000;
const HV_IDLE_SEC = 90;
const HV_RUNS_DAY = 8;

const hv = { on: false, sources: [], topicIndex: 0, day: '', runs: 0, timer: null, busy: false, last: null };

function hvToday() { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
function hvNote(msg) { log('harvest: ' + msg); }
function hvSend(payload) {
  if (win && !win.isDestroyed()) { try { win.webContents.send('harvest:papers', payload); } catch (e) {} }
}

async function hvRun(reason) {
  if (hv.busy) return { ok: false, error: 'busy' };
  if (!hv.sources.length) return { ok: false, error: 'no sources' };
  if (hv.day !== hvToday()) { hv.day = hvToday(); hv.runs = 0; }
  if (hv.runs >= HV_RUNS_DAY) return { ok: false, error: 'ceiling' };
  hv.busy = true;
  try {
    const topic = harvestnet.TOPICS[hv.topicIndex % harvestnet.TOPICS.length];
    hv.topicIndex = (hv.topicIndex + 1) % harvestnet.TOPICS.length;
    hv.runs++;
    const r = await harvestnet.runOnce({ sources: hv.sources.slice(), perSource: 20, topic: topic });
    hv.last = { at: new Date().toISOString(), topic: topic, papers: r.papers.length, requests: r.requests, log: r.log, reason: reason };
    hvNote('run ' + hv.runs + '/' + HV_RUNS_DAY + ' (' + reason + ') topic="' + topic + '" papers=' + r.papers.length + ' requests=' + r.requests +
      ' ' + (r.log || []).map(function (l) { return l.source + ':' + (l.ok ? l.got : 'x'); }).join(' '));
    hvSend({ topic: topic, papers: r.papers, log: r.log, at: hv.last.at, reason: reason });
    return { ok: true, papers: r.papers.length, topic: topic, runs: hv.runs };
  } catch (e) {
    hvNote('run failed: ' + String(e && e.message || e));
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    hv.busy = false;
  }
}

function hvTick() {
  if (!hv.on || hv.busy || !hv.sources.length) return;
  try {
    if (powerMonitor.isOnBatteryPower()) { hvNote('skip: on battery'); return; }
    if (powerMonitor.getSystemIdleTime() < HV_IDLE_SEC) { hvNote('skip: machine in use'); return; }
  } catch (e) {}
  hvRun('auto');
}

function hvConfigure(cfg) {
  cfg = cfg || {};
  if (typeof cfg.on === 'boolean') hv.on = cfg.on;
  if (Array.isArray(cfg.sources)) {
    const known = ['openalex', 'crossref', 'pubmed', 'arxiv'];
    hv.sources = cfg.sources.map(function (x) { return String(x); }).filter(function (x) { return known.indexOf(x) !== -1; });
  }
  const shouldRun = hv.on && hv.sources.length > 0;
  if (shouldRun && !hv.timer) hv.timer = setInterval(hvTick, HV_EVERY_MS);
  if (!shouldRun && hv.timer) { clearInterval(hv.timer); hv.timer = null; }
  return hvState();
}

function hvState() {
  let onBattery = null, idle = null;
  try { onBattery = powerMonitor.isOnBatteryPower(); idle = powerMonitor.getSystemIdleTime(); } catch (e) {}
  return {
    ok: true, on: hv.on, sources: hv.sources.slice(), runsToday: hv.runs, runsCap: HV_RUNS_DAY,
    nextInMs: hv.timer ? HV_EVERY_MS : null, onBattery: onBattery, idleSeconds: idle,
    last: hv.last ? { at: hv.last.at, topic: hv.last.topic, papers: hv.last.papers, reason: hv.last.reason } : null
  };
}

ipcMain.handle('harvest:config', function (evt, cfg) { return hvConfigure(cfg); });
ipcMain.handle('harvest:status', function () { return hvState(); });
ipcMain.handle('harvest:run', async function (evt, opts) {
  const force = !!(opts && opts.force);
  if (!force) {
    if (!hv.on) return { ok: false, error: 'off' };
    try {
      if (powerMonitor.isOnBatteryPower()) return { ok: false, error: 'battery' };
      if (powerMonitor.getSystemIdleTime() < HV_IDLE_SEC) return { ok: false, error: 'in use' };
    } catch (e) {}
  }
  return hvRun(force ? 'manual' : 'auto');
});

function probeRenderer() {
  if (!win || win.isDestroyed()) return;
  const code = '(function(){try{' +
    'var m=document.getElementById("main");' +
    'return {url:String(location.href),ready:String(document.readyState),' +
    'scripts:Array.prototype.map.call(document.scripts,function(s){return String(s.src).split("/").pop()}).join(","),' +
    'i18n:(typeof window.I18N!=="undefined"),' +
    'mainChildren:(m?m.children.length:-1),' +
    'bodyLen:(document.body?document.body.innerText.length:-1),' +
    'head:(document.body?document.body.innerText.replace(/\\s+/g," ").slice(0,140):"")};' +
    '}catch(e){return {probeError:String(e)}}})()';
  win.webContents.executeJavaScript(code).then(function (r) {
    lastProbe = r || {};
    log('renderer probe: ' + JSON.stringify(lastProbe));
  }).catch(function (e) {
    lastProbe = { probeError: (e && e.message) || String(e) };
    log('renderer probe failed: ' + lastProbe.probeError);
  });
}

function showFailurePage(title, detail, url) {
  try {
    const list = uiProblems.length
      ? '<p>These files are missing or empty in the app folder:</p><ul>' +
        uiProblems.map(function (p) { return '<li><code>' + esc(p) + '</code></li>'; }).join('') + '</ul>'
      : '';
    const html = '<!doctype html><meta charset="utf-8"><title>Rakza</title>' +
      '<style>body{font-family:"Segoe UI",Tahoma,Arial,sans-serif;background:#f4f6f9;color:#111319;margin:0;padding:44px;line-height:1.7}' +
      'h1{font-size:21px;margin:0 0 14px}p{margin:8px 0;max-width:70ch}code{background:#e9edf4;padding:2px 6px;border-radius:6px;font-size:13px}' +
      '.box{background:#fff;border:1px solid #e2e6ee;border-radius:16px;padding:26px 28px;max-width:760px}</style>' +
      '<div class="box"><h1>' + esc(title) + '</h1>' +
      '<p>The window opened, but the interface could not be loaded.</p>' +
      '<p><code>' + esc(detail || '') + '</code></p>' +
      '<p><code>' + esc(url || '') + '</code></p>' + list +
      '<p>Unzip the download again, keeping the whole Rakza folder together, then open Rakza.exe from inside that folder.</p></div>';
    win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    win.show();
  } catch (e) {
    log('showFailurePage failed: ' + (e && e.message || e));
  }
}

/* نصّ التحديث اللي وقف في النص + زرار الرجوع. بيشتغل مرة واحدة عند الفتح. */
/* حارس المساعد: لو التحديث بدأ ومساعدُه مات (نبضة واقفة، مفيش ملف حالة، مفيش
   عملية مساعد)، نكتب الحالة بنفسنا عشان الكارت يقول الحقيقة والخطوة الجاية.
   من غير ده الشاشة تقول "مابقاش يبعت نبضة" للأبد ومحمد مايعرفش إذا كان شغال ولا ميت. */
let updateWatchdogTimer = null;
function startUpdateWatchdog() {
  if (updateWatchdogTimer) return;
  updateWatchdogTimer = setInterval(function () {
    try {
      const rec = updater.markHelperGone(appResourcesDir());
      if (rec) log('update: helper gone — ' + rec.code + ' بعد ' + rec.elapsed_s + ' ثانية سكوت، سجل: ' + (rec.log || ''));
    } catch (e) { log('update watchdog failed: ' + (e && e.message || e)); }
  }, 5000);
  if (updateWatchdogTimer.unref) updateWatchdogTimer.unref();
}

function checkHalfUpdate() {
  let rec = null;
  try { rec = updater.startupRecovery(appResourcesDir()); } catch (e) { log('startup recovery check failed: ' + (e && e.message || e)); return; }
  if (!rec || !rec.needs) return;
  const step = rec.progress ? String(rec.progress.label || rec.progress.step || '') : '';
  log('half update found: prev=' + rec.appPrev + ' step=' + step);
  const detail = 'التحديث اللي فات ماخلصش' + (step ? ' (وقف عند: ' + step + ')' : '') + '.\n\n' +
    'النسخة اللي كانت شغالة محفوظة في: ' + rec.appPrev + '\n\n' +
    'لو دُست "رجّع النسخة القديمة"، البرنامج هيقفل، يرجّعها، ويفتح تاني. مفيش حاجة هتضيع من بياناتك — البيانات مش جوه مجلد البرنامج.';
  let answer = 0;
  try {
    answer = dialog.showMessageBoxSync(win, {
      type: 'warning',
      buttons: ['رجّع النسخة القديمة', 'بعدين'],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
      title: 'التحديث ماخلصش',
      message: 'التحديث اللي فات وقف في النص',
      detail: detail
    });
  } catch (e) { log('recovery dialog failed: ' + (e && e.message || e)); return; }
  if (answer !== 0) return;
  const r = updater.restorePrevious(appResourcesDir(), process.execPath, { appPid: process.pid });
  if (!r || !r.ok) {
    log('restore failed to start: ' + (r && r.error));
    try { dialog.showErrorBox('مش قادر أرجّع النسخة', (r && r.error) || 'الرجوع مابدأش. جرّب Rakza-Recover.bat جنب Rakza.exe.'); } catch (e) {}
    return;
  }
  log('restore started: ' + r.script);
  setTimeout(function () { app.quit(); }, 400);
}

/* ---------- 1.2.53: التربيز — سطح التحكم الحقيقي ----------
   النافذة بقت بتتخفي بدل ما تقفل (لو الإعداد شغال)، والبرنامج بيفضل عايش في
   التربيز عشان يقدر يوقف ويقفل مرصد. القرارات كلها في marsad/tray.js (دوال
   خالصة، متختبرة)، وهنا التنفيذ بس. */
const TRAY = require('./marsad/tray');
let tray = null;
let quitting = false;
let hideNoticeShown = false;
let trayTimer = null;

function loginItemApply() {
  try {
    const on = settings().marsadStartWithWindows !== false;
    if (process.platform === 'win32' && app.isPackaged) {
      app.setLoginItemSettings({ openAtLogin: on, path: process.execPath, args: ['--background'] });
    }
    return on;
  } catch (e) { log('login item failed: ' + (e && e.message || e)); return false; }
}

function trayStatusNow() {
  let st = { state: 'stopped' };
  try { if (marsad) st = marsad.status(); } catch (e) { st = { state: 'failed' }; }
  try {
    if (marsadStore) {
      const jobs = marsadStore.queue().jobs || [];
      st.queue = { pending: jobs.filter(function (j) { return j.state === 'queued'; }).length };
    }
  } catch (e) {}
  return st;
}

/* الإيقاف والتشغيل من الأيقونة بيكتبوا marsadWanted. ده اللي بيخلي «اقفل» قافل
   فعلاً: فتح النافذة تاني مابيرجّعش يشغّله، إلا لو هو دوس تشغيل. */
function setWanted(on) {
  const st = settings();
  st.marsadWanted = !!on;
  writeJson(SETTINGS_FILE, st);
  try {
    if (on) { if (marsad) marsad.start(); }
    else { if (marsad) marsad.stop(); }
  } catch (e) { log('marsad wanted failed: ' + (e && e.message || e)); }
  refreshTray();
  return { ok: true, wanted: !!on };
}

function refreshTray() {
  if (!tray) return;
  const st = trayStatusNow();
  try { tray.setToolTip(TRAY.title(st)); } catch (e) {}
  try {
    tray.setContextMenu(Menu.buildFromTemplate(TRAY.menuTemplate(st, {
      pause: function () { setWanted(false); },
      resume: function () { setWanted(true); },
      open: function () { showWindow(); },
      quitMarsad: function () { setWanted(false); },
      quitApp: function () { quitting = true; try { if (marsad) marsad.stop(); } catch (e) {} app.quit(); }
    })));
  } catch (e) { log('tray menu failed: ' + (e && e.message || e)); }
}

function createTray() {
  if (tray) return tray;
  const iconPath = path.join(__dirname, 'ui', 'assets', 'tray.png');
  try { tray = new Tray(iconPath); }
  catch (e) { log('tray unavailable: ' + (e && e.message || e)); tray = null; return null; }
  try { tray.on('click', function () { showWindow(); }); } catch (e) {}
  refreshTray();
  if (!trayTimer) {
    trayTimer = setInterval(refreshTray, 5000);
    if (trayTimer.unref) trayTimer.unref();
  }
  return tray;
}

function showWindow() {
  if (!win || win.isDestroyed()) { createWindow(); return; }
  try { win.show(); win.focus(); } catch (e) {}
}

function createWindow() {
  win = new BrowserWindow({
    width: 1320,
    height: 880,
    minWidth: 980,
    minHeight: 680,
    backgroundColor: '#f4f6f9',
    title: 'راكزا — التشخيص',
    show: true,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  });
  /* الإغلاق بقى «خفي» مش «اقفل»: البرنامج لازم يفضل عايش عشان الأيقونة تفضل
     موجودة، ومرصد يكمّل. لو الإعداد مقفول، الإغلاق بيقفل زي الأول. */
  win.on('close', function (e) {
    const mode = TRAY.decideClose({ quitting: quitting, background: settings().marsadBackground !== false });
    if (mode !== 'hide') return;
    e.preventDefault();
    try { win.hide(); } catch (e2) {}
    /* مرة واحدة بس، وبكلام عادي: نافذة بتختفي من غير تفسير بتبان كإنها وقعت. */
    if (!hideNoticeShown) {
      hideNoticeShown = true;
      try {
        if (tray && tray.displayBalloon) {
          tray.displayBalloon({ title: 'راكزا لسه شغالة', content: 'مرصد بيكمّل في الخلفية. الأيقونة جنب الساعة فيها التشغيل والإيقاف والخروج.' });
        }
      } catch (e3) {}
      log('window hidden to the tray (marsad keeps working)');
    }
  });
  Menu.setApplicationMenu(null);
  uiProblems = checkUiFiles();
  if (uiProblems.length) {
    log('ui problems: ' + uiProblems.join(', '));
    try {
      dialog.showErrorBox(
        'Rakza: interface files are missing',
        'These files are missing or empty in:\n' + UI_DIR + '\n\n' + uiProblems.join('\n') +
        '\n\nUnzip the download again, keeping the whole Rakza folder together.'
      );
    } catch (e) {}
    /* الحارس: شاشة نص مرسومة مش بتوصل محمد لحاجة. بنقف هنا ونسيب
       showFailurePage تقول الملف الناقص والإصلاح، بدل ما نحمّل index.html
       (اللي حصل في تحديث 1.2.43: الرسالة اتقفلت والشاشة المكسورة فضلت). */
    showFailurePage('Rakza could not open its interface', 'Interface files are missing or empty in ' + UI_DIR, path.join(UI_DIR, 'index.html'));
    return;
  }
  /* مساعد التحديث مات في النص؟ app_prev فيه النسخة اللي كانت شغالة، والقفل أو
     ملف التقدّم بيقولوا إن التحديث ما خلصش. بنسأله، ولو قال آه بيرجّعها له من هنا —
     بدل ما البرنامج يبقى ميت لحد ما يلاقي Rakza-Recover.bat. */
  setTimeout(function () { checkHalfUpdate(); }, 1200);
  startUpdateWatchdog();
  log('window created, loading ui/index.html');
  win.loadFile(path.join(__dirname, 'ui', 'index.html')).then(function () {
    log('loadFile resolved');
  }).catch(function (e) {
    log('loadFile failed: ' + (e && e.message || e));
    showFailurePage('Rakza could not open its interface', (e && e.message) || String(e), path.join(UI_DIR, 'index.html'));
  });
  win.webContents.on('did-fail-load', function (evt, code, desc, url, isMainFrame) {
    log('did-fail-load code=' + code + ' desc=' + desc + ' url=' + url + ' main=' + isMainFrame);
    if (isMainFrame) showFailurePage('Rakza could not open its interface', desc, url);
  });
  win.webContents.on('render-process-gone', function (evt, details) {
    log('render-process-gone ' + JSON.stringify(details));
  });
  win.webContents.on('preload-error', function (evt, p, err) {
    log('preload-error ' + p + ' ' + (err && err.message || err));
  });
  win.webContents.on('console-message', function (evt, level, message, line, source) {
    log('renderer console[' + level + '] ' + source + ':' + line + ' ' + message);
  });
  win.webContents.on('dom-ready', function () { log('dom-ready'); });
  win.webContents.on('did-finish-load', function () { log('did-finish-load url=' + win.webContents.getURL()); });
  win.once('ready-to-show', function () { painted = true; log('ready-to-show: first paint'); });
  win.show();
  setTimeout(probeRenderer, 2500);
  setTimeout(probeRenderer, 5000);
  setTimeout(function () {
    try {
      if (!win) return;
      if (lastProbe && lastProbe.mainChildren === 0) {
        log('interface still empty after 7s: showing the diagnostic page');
        showFailurePage('The window opened but the interface stayed empty', JSON.stringify(lastProbe), win.webContents.getURL());
      } else if (!lastProbe) {
        log('no probe answer after 7s: the renderer is not responding');
        showFailurePage('The renderer did not answer', 'The page never replied to a script call, so it is stuck or blocked.', win.webContents.getURL());
      }
    } catch (e) { log('paint check failed: ' + (e && e.message || e)); }
  }, 7000);
  win.webContents.setWindowOpenHandler(function () { return { action: 'deny' }; });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  log('single-instance lock refused: another Rakza.exe is already running');
  try {
    dialog.showErrorBox(
      'Rakza is already running',
      'Another Rakza window is open, or an earlier copy is still running in the background.\n\n' +
      'Look for Rakza in the taskbar. If you cannot find it, open Task Manager, end Rakza.exe, then open the app again.'
    );
  } catch (e) {}
  app.quit();
} else {
  log('single-instance lock acquired');
  app.on('second-instance', function () {
    log('second-instance: focusing the running window');
    if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
  });
  /* مرصد موديول جوه البرنامج، بس لو ناقص من الباكدج ما يوقّعش البرنامج كله:
     بنحمي الـ require، ولو الموديول مش موجود مرصد بيتعطّل بهدوء والبرنامج بيفتح عادي. */
  let marsad = null;
  try {
    /* نفس موديل الفويس نوت: مرصد مابينزّلش موديل تاني ولا بيسأل محمد ينزّله مرتين.
       لو المختار مش موجود، بنبعت اللي موجود في نفس المجلد — ولو مفيش، مرصد بيقول ناقص. */
    let marsadModel = '';
    try {
      const chosen = settings().model;
      if (chosen && MODELS[chosen]) marsadModel = modelPath(chosen);
      if (!marsadModel || !fs.existsSync(marsadModel)) marsadModel = firstModelOnDisk() || '';
    } catch (e) { marsadModel = ''; }
    marsad = require('./marsad-supervisor').createSupervisor({ app: app, userDir: USER_DIR, appDir: __dirname, log: log, whisperModel: marsadModel || undefined,
      fetchEnabled: function () { return settings().marsadFetch !== false; } });
  } catch (e) {
    log('marsad disabled: ' + String(e && e.message || e));
    marsad = null;
  }
  const marsadOff = { ok: false, disabled: true, why: 'مرصد مش متاح في النسخة دي' };
  ipcMain.handle('marsad:status', function () { return marsad ? marsad.status() : marsadOff; });
  /* الإعدادين الجداد: الشغل والبرنامج مقفول، والبداية مع ويندوز. الاتنين
     بيتطبقوا في اللحظة (اللوجين أيتم والأيقونة)، مش بعد إعادة تشغيل. */
  /* سقف الشغل اليومي بالساعات: الرقم بيتقرا من ملف الدور نفسه اللي العامل بيقراه
     (userDir/marsad/role.json)، والافتراضي ١٨ ساعة من resources.js. الشاشة بتعرض
     المخزَّن مش اللي إحنا عايزينه — لو الملف فيه ١٢، بتقول ١٢. */
  function capFile() { return path.join(USER_DIR, 'marsad', 'role.json'); }
  function capNow() {
    const resources = require('./marsad/resources');
    let minutes = 0, source = 'default';
    try {
      const raw = JSON.parse(fs.readFileSync(capFile(), 'utf8'));
      if (Number(raw && raw.dailyCapMinutes) > 0) { minutes = Number(raw.dailyCapMinutes); source = 'role'; }
    } catch (e) { /* مفيش ملف دور لسه: الافتراضي */ }
    if (!minutes) minutes = resources.DEFAULT_CAP_MINUTES;
    return { minutes: minutes, hours: Math.round(minutes / 6) / 10, text: resources.capText(minutes), source: source };
  }
  function capSetHours(hours) {
    const resources = require('./marsad/resources');
    const h = Number(String(hours).replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); }));
    if (!isFinite(h) || h < 1 || h > 24) return { ok: false, why: 'الساعات لازم تكون بين ١ و٢٤' };
    const minutes = Math.round(h * 60);
    const f = capFile();
    let raw = {};
    try { raw = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { raw = {}; }
    /* نفس شكل الدور اللي المشرف بيكتبه، عشان الملف مايبقاش ناقص لو ده أول مرة */
    if (!raw.name) {
      raw.name = 'rakza';
      raw.storage = '../marsad-data/rakza';
      raw.browserProfile = '../marsad-browser/rakza';
      raw.collectors = ['youtube', 'web', 'books'];
      raw.measures = ['captions', 'transcript', 'scenes', 'ocr', 'motion'];
    }
    raw.dailyCapMinutes = minutes;
    fs.mkdirSync(path.dirname(f), { recursive: true });
    writeJson(f, raw);
    log('marsad cap: ' + minutes + ' min (' + resources.capText(minutes) + ') written to ' + f);
    return Object.assign({ ok: true }, capNow());
  }

  function bgState() {
    const s = settings();
    const cap = capNow();
    return {
      background: s.marsadBackground !== false,
      startWithWindows: s.marsadStartWithWindows !== false,
      wanted: s.marsadWanted !== false,
      capHours: cap.hours,
      capMinutes: cap.minutes,
      capText: cap.text,
      capSource: cap.source,
      loginItem: (function () { try { return app.getLoginItemSettings().openAtLogin === true; } catch (e) { return null; } })()
    };
  }
  ipcMain.handle('marsad:bg-state', function () { return Object.assign({ ok: true }, bgState()); });
  ipcMain.handle('marsad:bg', function (evt, patch) {
    const p = patch || {};
    const s = settings();
    if (typeof p.background === 'boolean') s.marsadBackground = p.background;
    if (typeof p.startWithWindows === 'boolean') s.marsadStartWithWindows = p.startWithWindows;
    writeJson(SETTINGS_FILE, s);
    const applied = loginItemApply();
    refreshTray();
    let capResult = null;
    if (p.capHours !== undefined && p.capHours !== null && p.capHours !== '') {
      capResult = capSetHours(p.capHours);
      if (!capResult.ok) return Object.assign({ ok: false, why: capResult.why }, bgState());
    }
    return Object.assign({ ok: true, loginItemApplied: applied }, bgState(), capResult ? { capSet: true } : {});
  });
  ipcMain.handle('marsad:start', function () { return marsad ? marsad.start() : marsadOff; });
  ipcMain.handle('marsad:stop', function () { return marsad ? marsad.stop() : marsadOff; });

  /* ---------- مرصد: الشاشة بتدخّل شغل وتعرضه ----------
     التخزين نفسه اللي العامل بيكتب فيه (userDir/marsad-data/rakza)، فالواجهة والعامل
     بيشوفوا نفس الطابور ونفس قرارات البوابة. */
  let marsadStore = null;
  try {
    const { Store } = require('./marsad/store');
    marsadStore = new Store(path.join(USER_DIR, 'marsad-data', 'rakza'));
  } catch (e) { log('marsad store unavailable: ' + (e && e.message || e)); marsadStore = null; }
  const marsadNoStore = { ok: false, why: 'مرصد مش متاح في النسخة دي' };

  ipcMain.handle('marsad:add-file', async function (evt, filePath) {
    if (!marsadStore) return marsadNoStore;
    let p = filePath;
    if (!p) {
      const r = await dialog.showOpenDialog(win, {
        title: 'اختار فيديو لمرصد',
        properties: ['openFile'],
        filters: [{ name: 'فيديو', extensions: ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v'] }]
      });
      if (r.canceled || !r.filePaths || !r.filePaths.length) return { ok: false, canceled: true };
      p = r.filePaths[0];
    }
    if (!fs.existsSync(p)) return { ok: false, why: 'الملف مش موجود: ' + p };
    const job = marsadStore.addJob({ source: p, kind: 'local-video' });
    log('marsad: job queued ' + job.id + ' from ' + p);
    return { ok: true, id: job.id, source: p };
  });

  /* الرابط الواحد بيتفرّع على أربع حالات: قناة يوتيوب، مكتبة كتب، كتاب واحد (PDF/EPUB)، أو فيديو.
     كلهم بيدخلوا نفس الطابور — اللي بيختلف المسار اللي العامل بيمشيه. */
  ipcMain.handle('marsad:add-url', function (evt, url) {
    if (!marsadStore) return marsadNoStore;
    const u = String(url || '').trim();
    if (!/^https?:\/\//i.test(u)) return { ok: false, why: 'الرابط لازم يبدأ بـ http أو https' };
    let kind = 'url';
    try {
      const chMod = require('./marsad/channel');
      const bkMod = require('./marsad/books');
      if (chMod.isChannelUrl(u)) kind = 'channel';
      else if (bkMod.isBookUrl(u)) kind = 'book';
      else if (/(books?|library|library|كتب|مكتبة|ebooks?|catalogue|catalog)/i.test(u)) kind = 'catalogue';
    } catch (e) { kind = 'url'; }
    const job = marsadStore.addJob({ source: '', kind: kind, sourceUrl: u });
    log('marsad: job queued ' + job.id + ' (' + kind + ') from ' + u);
    return { ok: true, id: job.id, kind: kind, sourceUrl: u };
  });

  /* مكتبة كتب صريحة: نفس المسار، بس الواجهة تقدر تناديها بالاسم لو حبّت */
  ipcMain.handle('marsad:add-catalogue', function (evt, url) {
    if (!marsadStore) return marsadNoStore;
    const u = String(url || '').trim();
    if (!/^https?:\/\//i.test(u)) return { ok: false, why: 'الرابط لازم يبدأ بـ http أو https' };
    const job = marsadStore.addJob({ source: '', kind: 'catalogue', sourceUrl: u });
    return { ok: true, id: job.id, kind: 'catalogue', sourceUrl: u };
  });

  /* ---------- كتب من الجهاز: ملف واحد أو فولدر كامل ----------
     الفئة بتيجي من اسم الفولدر جوه الفولدر المختار، زي ما هو مكتوب. الكتب اللي في
     الجذر بتتحت «غير مصنّف». مفيش تخمين فئة من اسم الكتاب ولا من محتواه — الفولدر
     هو اللي بيقول. والكتاب بيتنسخ جوه مرصد عشان مايقعش لو الملف الأصلي اتنقل. */
  function queueLocalBooks(list) {
    const booksMod = require('./marsad/books');
    const root = path.join(USER_DIR, 'marsad-data', 'rakza');
    const queued = [], refused = [];
    list.forEach(function (it) {
      try {
        const local = booksMod.copyLocalBook(root, it.file, it.category);
        const job = marsadStore.addJob({
          kind: 'book', source: local.file, sourceUrl: local.file, format: local.format,
          category: local.category, title: local.title,
          collected: { file: local.file, bytes: local.bytes, format: local.format }
        });
        queued.push({ id: job.id, title: local.title, category: local.category, format: local.format });
      } catch (e) {
        refused.push({ file: path.basename(String(it.file || '')), why: String(e && e.message || e) });
      }
    });
    log('marsad: local books queued=' + queued.length + ' refused=' + refused.length);
    return { ok: queued.length > 0, count: queued.length, queued: queued, refused: refused,
      why: queued.length ? '' : 'مفيش كتاب اتضاف' };
  }
  ipcMain.handle('marsad:add-book', async function (evt, filePath) {
    if (!marsadStore) return marsadNoStore;
    const booksMod = require('./marsad/books');
    let p = filePath;
    if (!p) {
      const r = await dialog.showOpenDialog(win, {
        title: 'اختار كتاب',
        properties: ['openFile'],
        filters: [{ name: 'كتب', extensions: ['pdf', 'epub', 'txt'] }]
      });
      if (r.canceled || !r.filePaths || !r.filePaths.length) return { ok: false, canceled: true };
      p = r.filePaths[0];
    }
    if (!fs.existsSync(p)) return { ok: false, why: 'الملف مش موجود: ' + p };
    return queueLocalBooks([{ file: p, category: booksMod.UNCATEGORIZED }]);
  });
  ipcMain.handle('marsad:add-book-folder', async function () {
    if (!marsadStore) return marsadNoStore;
    const r = await dialog.showOpenDialog(win, { title: 'اختار فولدر كتب', properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths || !r.filePaths.length) return { ok: false, canceled: true };
    const booksMod = require('./marsad/books');
    const list = booksMod.scanBookFolder(r.filePaths[0]);
    if (!list.length) return { ok: false, why: 'مفيش كتب (PDF أو EPUB أو TXT) في الفولدر ده' };
    return queueLocalBooks(list);
  });

  /* ---------- مادة مرصد اللي تدخل التشخيص ----------
     نفس المصدر اللي شاشة المراجعة بتقرا منه، وكل بند بمرجعه: رابط + دقيقة أو صفحة.
     البوابة إعداد (مفتوحة افتراضياً)، والرفض الصريح بيتحترم في الحالتين. */
  function evidenceDoc() {
    const { createEvidence } = require('./marsad/evidence');
    const ev = createEvidence({ root: path.join(USER_DIR, 'marsad-data', 'rakza'), reviewGate: settings().marsadReviewGate === true });
    return ev;
  }
  ipcMain.handle('marsad:evidence', function () {
    try {
      const ev = evidenceDoc();
      const items = ev.items();
      return { ok: true, gate: ev.reviewGate ? 'closed' : 'open', count: items.length, items: items };
    } catch (e) { return { ok: false, why: String(e && e.message || e) }; }
  });
  /* مفتاح السحب الذاتي: بيتحفظ في الإعدادات، والعامل بيتعاد تشغيله عشان يقراه من بيئته */
  ipcMain.handle('marsad:fetch', function (evt, on) {
    const st = settings();
    if (on === undefined) return { ok: true, fetch: st.marsadFetch !== false };
    st.marsadFetch = on === true;
    writeJson(SETTINGS_FILE, st);
    try { if (marsad) { marsad.stop(); setTimeout(function () { try { if (marsad && settings().marsadFetch !== false) marsad.start(); } catch (e) {} }, 600); } } catch (e) {}
    return { ok: true, fetch: st.marsadFetch };
  });

  /* البحث المدفوع (Brave): المفتاح بيتحفظ في الإعدادات، والحالة بتتعرض (مفيش مفتاح /
     محفوظ ولسه ماتجربش / مجرّب وشغال / مجرّب ومرفوض). البحث المجاني بيفضل شغال في كل الحالات. */
  ipcMain.handle('marsad:paid', async function (evt, arg) {
    const st = settings();
    const keyOf = function () { return String(st.marsadBraveKey || '').trim(); };
    const view = function () {
      return {
        ok: true, enabled: st.marsadPaidSearch === true, hasKey: !!keyOf(),
        lastTest: st.marsadBraveTest || null
      };
    };
    if (arg === undefined) return view();
    const a = arg || {};
    if (typeof a.key === 'string') {
      const k = a.key.trim();
      if (k !== keyOf()) { st.marsadBraveKey = k; st.marsadBraveTest = null; writeJson(SETTINGS_FILE, st); }
    }
    if (a.test === true) {
      if (!keyOf()) { st.marsadBraveTest = { at: new Date().toISOString(), ok: false, status: 0, why: 'مفيش مفتاح محفوظ' }; writeJson(SETTINGS_FILE, st); return Object.assign(view(), { tested: st.marsadBraveTest }); }
      try {
        const { createDiscover } = require('./marsad/discover');
        const dis = createDiscover({ root: path.join(USER_DIR, 'marsad-data', 'rakza'), paidEnabled: true, braveKey: keyOf() });
        const t = await dis.braveTest(keyOf());
        st.marsadBraveTest = { at: new Date().toISOString(), ok: t.ok === true, status: t.status || 0, why: t.why || '' };
        writeJson(SETTINGS_FILE, st);
        log('marsad paid test: ' + JSON.stringify({ ok: st.marsadBraveTest.ok, status: st.marsadBraveTest.status }));
      } catch (e) {
        st.marsadBraveTest = { at: new Date().toISOString(), ok: false, status: 0, why: String(e && e.message || e) };
        writeJson(SETTINGS_FILE, st);
      }
      return Object.assign(view(), { tested: st.marsadBraveTest });
    }
    if (a.enabled !== undefined) {
      st.marsadPaidSearch = a.enabled === true && !!keyOf();
      writeJson(SETTINGS_FILE, st);
      return Object.assign(view(), { why: st.marsadPaidSearch ? '' : 'المدفوع بيحتاج مفتاح محفوظ الأول' });
    }
    return view();
  });

  ipcMain.handle('marsad:gate', function (evt, on) {
    const st = settings();
    if (on === undefined) return { ok: true, reviewGate: st.marsadReviewGate === true };
    st.marsadReviewGate = on === true;
    writeJson(SETTINGS_FILE, st);
    return { ok: true, reviewGate: st.marsadReviewGate };
  });

  /* القنوات والمكتبات: حالة الشغل — خلص إيه ومستني إيه */
  ipcMain.handle('marsad:channels', function () {
    try {
      const { createChannels } = require('./marsad/channel');
      const ch = createChannels({ root: path.join(USER_DIR, 'marsad-data', 'rakza'), log: function () {} });
      return { ok: true, channels: ch.status() };
    } catch (e) { return { ok: false, why: String(e && e.message || e) }; }
  });
  /* تشغيل قناة موقوفة تاني: الوقفة بتحصل لوحدها بعد ٣ محاولات فاشلة ورا بعض */
  ipcMain.handle('marsad:resume-channel', function (evt, url) {
    try {
      const { createChannels } = require('./marsad/channel');
      const ch = createChannels({ root: path.join(USER_DIR, 'marsad-data', 'rakza'), log: function () {} });
      const r = ch.resume(String(url || ''));
      return r ? { ok: true, channel: r } : { ok: false, why: 'القناة مش موجودة' };
    } catch (e) { return { ok: false, why: String(e && e.message || e) }; }
  });
  ipcMain.handle('marsad:books', function () {
    try {
      const { createBooks } = require('./marsad/books');
      const bk = createBooks({ root: path.join(USER_DIR, 'marsad-data', 'rakza'), log: function () {} });
      return { ok: true, catalogues: bk.status() };
    } catch (e) { return { ok: false, why: String(e && e.message || e) }; }
  });

  /* البحث الذاتي: مرصد بيحكم إنه محتاج مادة أكتر، بيدوّر بنفسه، وبيسجّل كل مصدر اختاره وسببه.
     القراءة بس. المدفوع مقفول إلا لو الإعداد فتحه والمفتاح موجود. */
  ipcMain.handle('marsad:discover', async function (evt, topic) {
    if (settings().marsadFetch === false) return { ok: false, why: 'السحب من النت مقفول من الإعدادات — مفيش بحث ولا جمع' };
    try {
      const { createDiscover } = require('./marsad/discover');
      const { createBrowser } = require('./marsad/browser');
      const st = settings();
      const root = path.join(USER_DIR, 'marsad-data', 'rakza');
      const ev = evidenceDoc();
      const items = ev.items();
      const br = createBrowser({ log: function () {} });
      const dis = createDiscover({
        root: root, log: function (o) { log('discover: ' + JSON.stringify(o)); },
        paidEnabled: st.marsadPaidSearch === true, braveKey: String(st.marsadBraveKey || ''),
        browser: br
      });
      const res = await dis.cycle({ topic: String(topic || '').trim(), items: items });
      return { ok: true, result: res };
    } catch (e) { return { ok: false, why: String(e && e.message || e) }; }
  });
  ipcMain.handle('marsad:discovery', function () {
    try {
      const { createDiscover } = require('./marsad/discover');
      const dis = createDiscover({ root: path.join(USER_DIR, 'marsad-data', 'rakza') });
      return { ok: true, runs: dis.history().slice(-20) };
    } catch (e) { return { ok: false, why: String(e && e.message || e) }; }
  });
  ipcMain.handle('marsad:browser', async function () {
    try {
      const { createBrowser } = require('./marsad/browser');
      const br = createBrowser({ log: function () {} });
      const a = await br.available();
      return { ok: true, available: !!a.ok, why: a.why || '', browser: a.browser || '', port: br.port };
    } catch (e) { return { ok: false, why: String(e && e.message || e) }; }
  });

  /* ترتيب الطابور بإيد محمد: قدّمه للدور الجاي، أو حرّكه خطوة لفوق/لتحت */
  ipcMain.handle('marsad:prioritize', function (evt, id) {
    if (!marsadStore) return marsadNoStore;
    try {
      const j = marsadStore.prioritize(String(id || ''));
      if (!j) return { ok: false, why: 'الشغلانة مش في الطابور' };
      log('marsad: job prioritized ' + j.id);
      return { ok: true, job: { id: j.id, state: j.state } };
    } catch (e) { return { ok: false, why: String(e && e.message || e) }; }
  });
  ipcMain.handle('marsad:move-job', function (evt, id, dir) {
    if (!marsadStore) return marsadNoStore;
    try {
      const j = marsadStore.moveJob(String(id || ''), dir === 'up' ? 'up' : 'down');
      if (!j) return { ok: false, why: 'الشغلانة مش في الطابور المستني' };
      return { ok: true };
    } catch (e) { return { ok: false, why: String(e && e.message || e) }; }
  });

  /* مجلد بيانات مرصد: نفس المسار اللي العامل بيكتب فيه، مرة واحدة. */
  const MARSAD_DATA_ROOT = path.join(USER_DIR, 'marsad-data', 'rakza');

  /* حالة العامل وقت السؤال: القفل + النبضة + آخر سطر في سجله (marsad/view.js).
     الشاشة بتحتاجها جنب المصادر والطابور، لأن الصف اللي مستني لازم يقول
     «مفيش عامل شغال» بدل ما يفضل يقول «في الطابور» للأبد. */
  function marsadWorkerNow() {
    try {
      const view = require('./marsad/view');
      let st = null;
      try { st = marsad ? marsad.status() : null; } catch (e) { st = null; }
      return view.workerState(MARSAD_DATA_ROOT, st);
    } catch (e) { log('marsad worker state failed: ' + (e && e.message || e)); return null; }
  }

  ipcMain.handle('marsad:queue', function () {
    if (!marsadStore) return marsadNoStore;
    try {
      const view = require('./marsad/view');
      return view.queueView({ store: marsadStore, root: MARSAD_DATA_ROOT, worker: marsadWorkerNow() });
    } catch (e) { return { ok: false, why: String(e && e.message || e) }; }
  });

  ipcMain.handle('marsad:review', function () {
    if (!marsadStore) return marsadNoStore;
    const r = marsadStore.review();
    return { ok: true, count: r.count, waiting: r.waiting, items: r.items };
  });

  ipcMain.handle('marsad:decide', function (evt, id, action, note) {
    if (!marsadStore) return marsadNoStore;
    try { return { ok: true, decision: marsadStore.decide(id, action, note) }; }
    catch (e) { return { ok: false, why: String(e && e.message || e) }; }
  });
  ipcMain.handle('marsad:undecide', function (evt, id) {
    if (!marsadStore) return marsadNoStore;
    try { return Object.assign({ ok: true }, marsadStore.undecide(id)); }
    catch (e) { return { ok: false, why: String(e && e.message || e) }; }
  });

  /* المحاور والشواذ: بتتقرا من نواتج الشغلانة، ولو مش موجودة بنقول كده صريح */
  /* ---------- خط التعديل: مقفول افتراضياً، ومفتاح إيقافه في وش الشاشة ----------
     الاختبارات بتتشغّل كعملية منفصلة (نفس اللي بيتشغّل في الريبو) عشان أي تعديل يتوزن بنفس الميزان. */
  let modPipeline = null;
  try {
    const { createPipeline } = require('./marsad/pipeline');
    modPipeline = createPipeline({
      dataRoot: path.join(USER_DIR, 'marsad-data', 'rakza'),
      projectRoot: __dirname,
      enabled: function () { return settings().modsEnabled === true; },
      runTests: function () {
        return new Promise(function (resolve) {
          const { execFile } = require('child_process');
          execFile(process.execPath, [path.join(__dirname, 'test', 'run.js')], { cwd: __dirname, timeout: 300000, maxBuffer: 1 << 24 },
            function (err, stdout, stderr) {
              resolve({ ok: !err, out: String(stdout || '') + String(stderr || '') });
            });
        });
      },
      log: function (o) { log('mod: ' + JSON.stringify(o)); }
    });
  } catch (e) { log('pipeline unavailable: ' + String(e && e.message || e)); modPipeline = null; }
  const modOff = { ok: false, why: 'خط التعديل مش متاح في النسخة دي' };

  /* المصادر: قراءة بس لمحمد — مفيش إدخال ولا زرار */
  /* «عاجل»: المصدر بيتحط في أول الدورة الجاية. الترتيب هو ترتيب المصفوفة
     زي الطابور بالظبط، فاللي محمد قدّمه بيتقرا أول واحد. */
  ipcMain.handle('marsad:source-prioritize', function (evt, url) {
    try {
      const { createSources } = require('./marsad/sources');
      const rec = createSources({ root: MARSAD_DATA_ROOT }).prioritize(String(url || ''));
      if (!rec) return { ok: false, why: 'المصدر مش في القايمة' };
      log('marsad: source prioritized ' + rec.url);
      return { ok: true, source: { url: rec.url, priorityAt: rec.priorityAt } };
    } catch (e) { return { ok: false, why: String(e && e.message || e) }; }
  });

  /* شيل مصدر (عكسي): السجل بيفضل وبيتوسم، والدورة بتتخطاه بسطر مكتوب. */
  ipcMain.handle('marsad:source-drop', function (evt, url, on) {
    try {
      const { createSources } = require('./marsad/sources');
      const rec = createSources({ root: MARSAD_DATA_ROOT }).drop(String(url || ''), on !== false);
      if (!rec) return { ok: false, why: 'المصدر مش في القايمة' };
      log('marsad: source ' + (rec.dropped ? 'dropped' : 'restored') + ' ' + rec.url);
      return { ok: true, source: { url: rec.url, dropped: rec.dropped === true } };
    } catch (e) { return { ok: false, why: String(e && e.message || e) }; }
  });

  ipcMain.handle('marsad:sources', function () {
    try {
      const view = require('./marsad/view');
      let jobs = [];
      try { jobs = (marsadStore ? marsadStore.queue().jobs : []) || []; } catch (e) { jobs = []; }
      let fetchOn = true;
      try { fetchOn = settings().marsadFetch !== false; } catch (e) { fetchOn = true; }
      return view.sourcesView({ root: MARSAD_DATA_ROOT, worker: marsadWorkerNow(), jobs: jobs, fetchOn: fetchOn });
    } catch (e) { return { ok: false, why: String(e && e.message || e) }; }
  });

  ipcMain.handle('marsad:mod-state', function () {
    if (!modPipeline) return modOff;
    const st = modPipeline.state();
    return { ok: true, enabled: st.enabled, killed: st.killed, busy: st.busy, count: st.count };
  });
  ipcMain.handle('marsad:mod-list', function () {
    if (!modPipeline) return modOff;
    return { ok: true, items: modPipeline.list() };
  });
  ipcMain.handle('marsad:mod-enable', function (evt, on) {
    const s = settings();
    s.modsEnabled = on === true;
    writeJson(SETTINGS_FILE, s);
    return { ok: true, enabled: s.modsEnabled };
  });
  ipcMain.handle('marsad:mod-propose', function (evt, change) {
    if (!modPipeline) return modOff;
    try { return { ok: true, proposal: modPipeline.propose(change || {}) }; }
    catch (e) { return { ok: false, why: String(e && e.message || e) }; }
  });
  ipcMain.handle('marsad:mod-apply', function (evt, id) {
    if (!modPipeline) return modOff;
    return modPipeline.apply(id).then(function (p) { return { ok: true, proposal: p }; },
      function (e) { return { ok: false, why: String(e && e.message || e) }; });
  });
  ipcMain.handle('marsad:mod-rollback', function (evt, id) {
    if (!modPipeline) return modOff;
    try { return modPipeline.rollback(id); }
    catch (e) { return { ok: false, why: String(e && e.message || e) }; }
  });
  ipcMain.handle('marsad:mod-kill', function (evt, reason) {
    if (!modPipeline) return modOff;
    return Object.assign({ ok: true }, modPipeline.kill(reason || 'إيقاف من الشاشة'));
  });
  ipcMain.handle('marsad:mod-resume', function () {
    if (!modPipeline) return modOff;
    return Object.assign({ ok: true }, modPipeline.resume());
  });

  ipcMain.handle('marsad:axes', function (evt, jobId) {
    if (!marsadStore) return marsadNoStore;
    try {
      const q = marsadStore.queue();
      const j = (q.jobs || []).filter(function (x) { return x.id === jobId; })[0];
      if (!j) return { ok: false, why: 'مفيش شغلانة بالرقم ده' };
      const a = j.artifacts && j.artifacts.axes ? JSON.parse(fs.readFileSync(j.artifacts.axes, 'utf8')) : null;
      const o = j.artifacts && j.artifacts.outliers ? JSON.parse(fs.readFileSync(j.artifacts.outliers, 'utf8')) : null;
      if (!a) return { ok: false, why: 'الشغلانة دي مالهاش قياس محاور لسه' };
      return { ok: true, axes: a, outliers: o };
    } catch (e) { return { ok: false, why: String(e && e.message || e) }; }
  });

  ipcMain.handle('marsad:timeline', function (evt, jobId) {
    if (!marsadStore) return marsadNoStore;
    try {
      const q = marsadStore.queue();
      const j = (q.jobs || []).filter(function (x) { return x.id === jobId; })[0];
      if (!j || !j.artifacts || !j.artifacts.timeline) return { ok: false, why: 'مفيش تايم لاين للشغلانة دي' };
      return { ok: true, timeline: JSON.parse(fs.readFileSync(j.artifacts.timeline, 'utf8')) };
    } catch (e) { return { ok: false, why: String(e && e.message || e) }; }
  });
  app.on('will-quit', function () { try { if (marsad) marsad.stop(); } catch (e) {} });

  app.whenReady().then(function () {
    log('app ready');
    ensureDirs();
    packKeepCurrent();
    const packNow = readPackFrom(UI_DIR);
    log('pack ' + (packNow.version || 'missing') + ' · ' + (packNow.rulesTotal || 0) + ' rules · signature ' + (packNow.sigOk ? 'ok' : 'FAILED') + ' · hash ' + (packNow.hashOk ? 'ok' : 'MISMATCH'));
    const backgroundStart = process.argv.indexOf('--background') >= 0;
    if (!backgroundStart) createWindow();
    else log('started with --background: tray only, no window');
    createTray();
    loginItemApply();
    if (settings().marsadWanted !== false) {
      try { marsad.start(); } catch (e) { log('marsad start failed: ' + e); }
    } else {
      log('marsad wanted=false: not starting the worker on this open');
    }
    app.on('activate', function () {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
  app.on('window-all-closed', function () {
    /* في وضع الخلفية النافذة بتتخفي مش بتتقفل، فالسطر ده حالات نادرة (نافذة
       اتقفلت بالكود). لو الإعداد شغال، البرنامج بيفضل في التربيز. */
    if (!quitting && settings().marsadBackground !== false) { log('window-all-closed: staying in the tray'); return; }
    log('window-all-closed: quitting');
    app.quit();
  });
}
