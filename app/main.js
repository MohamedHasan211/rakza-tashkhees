/* راكزا — العملية الرئيسية. كل حاجة محلية: مفيش سيرفر، مفيش تليمتري.
   البيانات في فولدر بيانات البرنامج، والصوت بيتحول لمكتوب على الجهاز بـ whisper.cpp. */
'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, Menu, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const https = require('https');
const os = require('os');
const { spawn } = require('child_process');
const createGoogle = require('./google');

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

const UI_DIR = path.join(__dirname, 'ui');
const UI_FILES = ['index.html', 'ui.js', 'ui.css', 'i18n.js', 'engine.js', 'library.js'];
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
  return s;
}

function modelPath(name) {
  return path.join(MODELS_DIR, MODELS[name].file);
}

function whisperBinary() {
  if (process.env.RAKZA_WHISPER_BIN) return process.env.RAKZA_WHISPER_BIN;
  const exe = process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli';
  return path.join(__dirname, 'vendor', 'whisper', exe);
}

/* ---------- تنزيل الموديل مرة واحدة ---------- */
function download(url, dest, onProgress) {
  return new Promise(function (resolve, reject) {
    const part = dest + '.part';
    let out;
    try { out = fs.createWriteStream(part); } catch (e) { return reject(e); }
    let received = 0;
    let lastTick = 0;

    function get(u, redirects) {
      if (redirects > 6) return reject(new Error('redirects'));
      https.get(u, { headers: { 'User-Agent': 'rakza-app' } }, function (res) {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return get(res.headers.location, redirects + 1);
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error('HTTP ' + res.statusCode));
        }
        const total = Number(res.headers['content-length'] || 0);
        res.on('data', function (chunk) {
          received += chunk.length;
          const now = Date.now();
          if (now - lastTick > 400) {
            lastTick = now;
            onProgress({ received: received, total: total });
          }
        });
        res.pipe(out);
        out.on('finish', function () {
          out.close(function () {
            try { fs.renameSync(part, dest); } catch (e) { return reject(e); }
            onProgress({ received: received, total: total || received });
            resolve({ bytes: received });
          });
        });
        res.on('error', reject);
      }).on('error', function (err) {
        try { out.close(); } catch (e) {}
        reject(err);
      });
    }
    get(url, 0);
  });
}

/* ---------- IPC ---------- */
ipcMain.handle('state:load', function () {
  return readJson(DATA_FILE, null);
});

ipcMain.handle('state:save', function (evt, state) {
  try { writeJson(DATA_FILE, state); return { ok: true }; }
  catch (e) { return { ok: false, error: String(e && e.message || e) }; }
});

ipcMain.handle('settings:get', function () {
  const s = settings();
  return {
    model: s.model,
    models: Object.keys(MODELS).map(function (k) {
      return { id: k, label: MODELS[k].label, bytes: MODELS[k].bytes, downloaded: fs.existsSync(modelPath(k)) };
    }),
    dataDir: USER_DIR,
    brandPhone: s.brandPhone || '',
    formIntro: s.formIntro || '',
    pageSize: Number(s.pageSize) > 0 ? Number(s.pageSize) : 5,
    formPaging: s.formPaging === 'single' ? 'single' : 'parts',
    bands: s.bands || null,
    lastRate: s.lastRate || null
  };
});

ipcMain.handle('settings:set', function (evt, patch) {
  const s = settings();
  Object.keys(patch || {}).forEach(function (k) { s[k] = patch[k]; });
  if (!MODELS[s.model]) s.model = 'medium';
  writeJson(SETTINGS_FILE, s);
  return { ok: true, model: s.model };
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
  return { path: p, name: path.basename(p), size: size };
});

ipcMain.handle('audio:read', function (evt, p) {
  try {
    const b = fs.readFileSync(p);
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
  const key = MODELS[name] ? name : 'medium';
  const p = modelPath(key);
  let size = 0;
  try { size = fs.statSync(p).size; } catch (e) {}
  return { model: key, exists: size > 0, bytes: size, expected: MODELS[key].bytes, path: p };
});

ipcMain.handle('whisper:ensure-model', async function (evt, name) {
  const key = MODELS[name] ? name : 'medium';
  ensureDirs();
  const dest = modelPath(key);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return { ok: true, cached: true };
  const sender = evt.sender;
  try {
    await download(MODELS[key].url, dest, function (p) {
      try { sender.send('whisper:progress', { phase: 'download', received: p.received, total: p.total || MODELS[key].bytes }); } catch (e) {}
    });
    return { ok: true, cached: false };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
});

ipcMain.handle('whisper:transcribe', function (evt, opts) {
  const key = MODELS[opts && opts.model] ? opts.model : 'medium';
  const wav = opts && opts.wavPath;
  const sender = evt.sender;
  if (!wav || !fs.existsSync(wav)) return Promise.resolve({ ok: false, error: 'مفيش ملف صوت' });
  const bin = whisperBinary();
  if (!fs.existsSync(bin)) return Promise.resolve({ ok: false, error: 'محرك التحويل مش موجود: ' + bin });
  const mpath = modelPath(key);
  if (!fs.existsSync(mpath)) return Promise.resolve({ ok: false, error: 'موديل التحويل مش متنزّل' });

  const outBase = wav.replace(/\.wav$/i, '');
  /* عدد الخيوط: بنستخدم كل أنوية الجهاز (بحد أقصى ٨) بدل الافتراضي ٤ بتاع whisper.cpp.
     على لابتوب ٤ أنوية / ٨ خيوط ده بيقلل الوقت لحوالي النص. */
  const cores = (os.cpus() || []).length || 4;
  const nThreads = Math.max(1, Math.min(8, cores));
  const args = ['-m', mpath, '-f', wav, '-l', 'ar', '-t', String(nThreads), '-otxt', '-of', outBase, '-nt', '--no-prints'];
  const startedAt = Date.now();
  /* طول الصوت: الملف WAV ١٦ كيلو هرتز، قناة واحدة، ١٦ بت = ٣٢٠٠٠ بايت في الثانية */
  let audioSec = 0;
  try { audioSec = Math.max(1, Math.round((fs.statSync(wav).size - 44) / 32000)); } catch (e) {}
  log('transcribe: model=' + key + ' threads=' + nThreads + ' of ' + cores + ' cores, audio=' + audioSec + 's');

  return new Promise(function (resolve) {
    let stderr = '';
    let child;
    try {
      child = spawn(bin, args, { cwd: path.dirname(bin), windowsHide: true });
    } catch (e) {
      return resolve({ ok: false, error: String(e && e.message || e) });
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
      resolve({ ok: false, error: String(e && e.message || e) });
    });
    child.on('close', function (code) {
      clearInterval(timer);
      const txt = outBase + '.txt';
      let text = '';
      try { text = fs.readFileSync(txt, 'utf8'); } catch (e) {}
      if (!text) {
        const err = (stderr.split('\n').filter(function (l) { return l.trim(); }).slice(-3).join(' ') || ('exit ' + code)).slice(0, 400);
        return resolve({ ok: false, error: err });
      }
      const ms = Date.now() - startedAt;
      log('transcribe done: ' + (ms / 1000).toFixed(1) + 's for ' + audioSec + 's audio (x' + (ms / 1000 / Math.max(1, audioSec)).toFixed(2) + ')');
      resolve({ ok: true, text: text.trim(), ms: ms, audioSec: audioSec, threads: nThreads, model: key });
      try { fs.unlinkSync(wav); fs.unlinkSync(txt); } catch (e) {}
    });
  });
});

ipcMain.handle('backup:save', async function (evt, payload) {
  const stamp = new Date().toISOString().slice(0, 10);
  const r = await dialog.showSaveDialog(win, {
    title: 'احفظ نسخة احتياطية',
    defaultPath: path.join(app.getPath('documents'), 'rakza-backup-' + stamp + (payload && payload.ext || '.json')),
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
    return { ok: false, code: (e && e.code) || 'ERROR', error: (e && e.message) || 'حصل خطأ' };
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

ipcMain.handle('google:open-link', function (evt, url) {
  const u = String(url || '');
  if (!/^https:\/\/(docs|forms)\.google\.com\//.test(u) && !/^https:\/\/forms\.gle\//.test(u)) {
    return { ok: false, error: 'bad url' };
  }
  return shell.openExternal(u).then(function () { return { ok: true }; }).catch(function (e) { return { ok: false, error: e.message }; });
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
  }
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
  app.whenReady().then(function () {
    log('app ready');
    ensureDirs();
    createWindow();
    app.on('activate', function () {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
  app.on('window-all-closed', function () { log('window-all-closed: quitting'); app.quit(); });
}
