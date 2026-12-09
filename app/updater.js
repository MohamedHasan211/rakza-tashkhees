/* راكزا — التحديث الذاتي (self-update) — ناحية العملية الرئيسية.
   الفكرة: البرنامج بيقرا آخر إصدار من جيت هب، بينزّل ملف التطبيق، بيتأكد إنه ملف سليم فيه ui/ui.js وpackage.json،
   وبعدين مساعد صغير (update.bat) بيستنى البرنامج يقفل، بينقل app لـ app_prev، بيحط الجديد مكانه، وبيشغّل البرنامج تاني.
   لو أي خطوة فشلت بيرجّع app_prev زي ما كان. البرنامج بيقرا ملف الحالة ويقول لمحمد لو حصل رجوع. */
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const https = require('https');
const http = require('http');
const { spawn } = require('child_process');

const REPO = { owner: 'MohamedHasan211', repo: 'rakza-tashkhees' };
const API_BASE = process.env.RAKZA_UPDATE_API || 'https://api.github.com';
const ASSET_RE = /^Rakza-App-(\d+\.\d+\.\d+)\.zip$/;

/* ---------- أدوات صغيرة ---------- */
function cmpVer(a, b) {
  const pa = String(a || '0').replace(/^v/i, '').split('.').map(function (x) { return parseInt(x, 10) || 0; });
  const pb = String(b || '0').replace(/^v/i, '').split('.').map(function (x) { return parseInt(x, 10) || 0; });
  for (let i = 0; i < 3; i++) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

function request(url, opts, redirects) {
  opts = opts || {};
  redirects = redirects === undefined ? 5 : redirects;
  return new Promise(function (resolve, reject) {
    const u = new URL(url);
    const mod = u.protocol === 'http:' ? http : https;
    const headers = Object.assign({ 'User-Agent': 'Rakza-Updater', 'Accept': 'application/vnd.github+json' }, opts.headers || {});
    if (opts.token) headers['Authorization'] = 'Bearer ' + opts.token;
    const req = mod.request({
      protocol: u.protocol, hostname: u.hostname, port: u.port || undefined,
      path: u.pathname + u.search, method: opts.method || 'GET', headers: headers, timeout: 30000
    }, function (res) {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects > 0) {
        res.resume();
        const next = new URL(res.headers.location, url).toString();
        return resolve(request(next, opts, redirects - 1));
      }
      if (opts.toFile) {
        if (res.statusCode !== 200) {
          res.resume();
          return reject(Object.assign(new Error('HTTP ' + res.statusCode), { status: res.statusCode }));
        }
        const tmp = opts.toFile + '.part';
        const out = fs.createWriteStream(tmp);
        let bytes = 0;
        res.on('data', function (c) { bytes += c.length; if (opts.onProgress) opts.onProgress(bytes, Number(res.headers['content-length'] || 0)); });
        res.pipe(out);
        out.on('finish', function () {
          out.close(function () {
            try { fs.renameSync(tmp, opts.toFile); } catch (e) { return reject(e); }
            resolve({ status: 200, bytes: bytes, file: opts.toFile });
          });
        });
        out.on('error', reject);
        return;
      }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', function (c) { body += c; });
      res.on('end', function () { resolve({ status: res.statusCode, body: body }); });
    });
    req.on('timeout', function () { req.destroy(new Error('انتهى وقت الاتصال بجيت هب')); });
    req.on('error', reject);
    req.end();
  });
}

/* ---------- ١. الفحص ---------- */
async function check(opts) {
  opts = opts || {};
  const current = opts.current || '0.0.0';
  const url = API_BASE + '/repos/' + REPO.owner + '/' + REPO.repo + '/releases?per_page=20';
  let res;
  try {
    res = await request(url, { token: opts.token });
  } catch (e) {
    return { ok: false, code: 'NETWORK', error: 'مش قادر أوصل لجيت هب: ' + (e.message || 'خطأ شبكة') };
  }
  if (res.status === 401 || res.status === 403) {
    return { ok: false, code: 'AUTH', status: res.status, error: 'جيت هب رفض الطلب (' + res.status + '). لازم تصريح قراءة للإصدارات، أو المستودع يبقى عام.' };
  }
  if (res.status === 404) {
    return { ok: false, code: 'NOT_FOUND', status: 404, error: 'جيت هب مش لاقي المستودع أو الإصدارات (404). المستودع خاص، والفحص من غير تصريح مش شايفه.' };
  }
  if (res.status !== 200) {
    return { ok: false, code: 'HTTP', status: res.status, error: 'جيت هب رجّع ' + res.status };
  }
  let list;
  try { list = JSON.parse(res.body); } catch (e) { return { ok: false, code: 'PARSE', error: 'رد جيت هب مش مفهوم' }; }
  if (!Array.isArray(list)) return { ok: false, code: 'PARSE', error: 'رد جيت هب مش قائمة إصدارات' };
  let best = null;
  list.forEach(function (rel) {
    if (!rel || rel.draft) return;
    const v = String(rel.tag_name || '').replace(/^v/i, '');
    if (!/^\d+\.\d+\.\d+$/.test(v)) return;
    if (cmpVer(v, current) <= 0) return;
    const asset = (rel.assets || []).filter(function (a) { return ASSET_RE.test(String(a.name || '')); })[0];
    if (!asset) return;
    if (!best || cmpVer(v, best.version) > 0) {
      best = { version: v, tag: rel.tag_name, name: rel.name || '', size: asset.size || 0, url: asset.browser_download_url, publishedAt: rel.published_at || '' };
    }
  });
  return { ok: true, current: current, update: best };
}

/* ---------- ٢. التنزيل ---------- */
async function download(info, opts) {
  opts = opts || {};
  if (!info || !info.url) return { ok: false, error: 'مفيش ملف للتحديث' };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-dl-'));
  const file = path.join(dir, 'Rakza-App-' + info.version + '.zip');
  let r;
  try {
    r = await request(info.url, { token: opts.token, toFile: file, onProgress: opts.onProgress });
  } catch (e) {
    return { ok: false, error: 'التنزيل فشل: ' + (e.message || 'خطأ'), file: null };
  }
  if (r.bytes < 1000000) return { ok: false, error: 'الملف اللي نزل صغير أوي (' + r.bytes + ' بايت)، مش تطبيق كامل.' };
  const fd = fs.openSync(file, 'r');
  const head = Buffer.alloc(2);
  fs.readSync(fd, head, 0, 2, 0);
  fs.closeSync(fd);
  if (head[0] !== 0x50 || head[1] !== 0x4b) return { ok: false, error: 'الملف اللي نزل مش ملف zip.' };
  return { ok: true, file: file, bytes: r.bytes, dir: dir };
}

/* ---------- ٣. فك الضغط والتحقق ---------- */
function runCmd(cmd, args) {
  return new Promise(function (resolve) {
    const p = spawn(cmd, args, { windowsHide: true });
    let err = '';
    p.stderr.on('data', function (d) { err += d.toString(); });
    p.on('error', function (e) { resolve({ code: -1, error: e.message }); });
    p.on('close', function (code) { resolve({ code: code, error: err }); });
  });
}

async function extract(zipFile) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-upd-'));
  let r;
  if (process.platform === 'win32') {
    r = await runCmd('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      "Expand-Archive -LiteralPath '" + zipFile.replace(/'/g, "''") + "' -DestinationPath '" + dir.replace(/'/g, "''") + "' -Force"]);
  } else {
    r = await runCmd('unzip', ['-q', '-o', zipFile, '-d', dir]);
  }
  if (r.code !== 0) return { ok: false, error: 'فك الضغط فشل: ' + (r.error || ('كود ' + r.code)), dir: dir };
  return { ok: true, dir: dir };
}

function findAppDir(dir) {
  const a = path.join(dir, 'app');
  if (fs.existsSync(path.join(a, 'package.json'))) return a;
  if (fs.existsSync(path.join(dir, 'package.json'))) return dir;
  return null;
}

function verifyTree(appDir, expectVersion) {
  if (!appDir) return { ok: false, error: 'الملف اللي نزل مفيهوش فولدر app.' };
  const pkgFile = path.join(appDir, 'package.json');
  const uiFile = path.join(appDir, 'ui', 'ui.js');
  const htmlFile = path.join(appDir, 'ui', 'index.html');
  if (!fs.existsSync(uiFile) || fs.statSync(uiFile).size < 50000) return { ok: false, error: 'الملف مفيهوش ui/ui.js سليم.' };
  if (!fs.existsSync(htmlFile)) return { ok: false, error: 'الملف مفيهوش ui/index.html.' };
  if (!fs.existsSync(pkgFile)) return { ok: false, error: 'الملف مفيهوش package.json.' };
  let pkg;
  try { pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8')); } catch (e) { return { ok: false, error: 'package.json مش مقروء.' }; }
  if (expectVersion && String(pkg.version) !== String(expectVersion)) {
    return { ok: false, error: 'الإصدار جوه الملف (' + pkg.version + ') مش اللي متوقع (' + expectVersion + ').' };
  }
  return { ok: true, version: pkg.version };
}

/* ---------- ٤. التطبيق ---------- */
function statusFile(resourcesDir) {
  return path.join(path.dirname(resourcesDir), 'rakza-update-status.txt');
}
function readStatus(resourcesDir) {
  try {
    const f = statusFile(resourcesDir);
    if (!fs.existsSync(f)) return null;
    const txt = fs.readFileSync(f, 'utf8').trim();
    fs.unlinkSync(f);
    return txt || null;
  } catch (e) { return null; }
}

function helperScript() {
  return [
    '@echo off',
    'setlocal',
    'set RES=%~1',
    'set EXE=%~2',
    'set STATUS=%RES%\\..\\rakza-update-status.txt',
    'set LOG=%~dp0update.log',
    'echo start %DATE% %TIME% >> "%LOG%"',
    ':wait',
    'tasklist /FI "IMAGENAME eq Rakza.exe" 2>nul | find /I "Rakza.exe" >nul',
    'if not errorlevel 1 (',
    '  timeout /t 1 /nobreak >nul',
    '  goto wait',
    ')',
    'echo app exited >> "%LOG%"',
    'cd /d "%RES%"',
    'if errorlevel 1 goto fail',
    'if exist app_prev rmdir /s /q app_prev',
    'move app app_prev >> "%LOG%" 2>&1',
    'if errorlevel 1 goto fail',
    'move "%~dp0app" app >> "%LOG%" 2>&1',
    'if errorlevel 1 goto rollback',
    'echo ok > "%STATUS%"',
    'start "" "%EXE%"',
    'exit /b 0',
    ':rollback',
    'echo rollback > "%STATUS%"',
    'if exist app rmdir /s /q app',
    'move app_prev app >> "%LOG%" 2>&1',
    'start "" "%EXE%"',
    'exit /b 2',
    ':fail',
    'echo fail > "%STATUS%"',
    'start "" "%EXE%"',
    'exit /b 1',
    ''
  ].join('\r\n');
}

function apply(opts) {
  const resourcesDir = opts.resourcesDir;
  const exePath = opts.exePath;
  const newAppDir = opts.newAppDir;
  if (!resourcesDir || path.basename(resourcesDir) !== 'resources') {
    return { ok: false, error: 'البرنامج شغال من مكان مش مثبّت (مفيش فولدر resources)، فالتحديث الذاتي مش متاح.' };
  }
  if (!fs.existsSync(path.join(resourcesDir, 'app', 'package.json'))) {
    return { ok: false, error: 'مفيش فولدر app جوه resources.' };
  }
  const helperDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-swap-'));
  try {
    fs.cpSync(newAppDir, path.join(helperDir, 'app'), { recursive: true });
  } catch (e) {
    return { ok: false, error: 'نقل الملفات الجديدة فشل: ' + e.message };
  }
  const bat = path.join(helperDir, 'update.bat');
  fs.writeFileSync(bat, helperScript(), 'utf8');
  try {
    const child = spawn('cmd.exe', ['/c', bat, resourcesDir, exePath], { detached: true, stdio: 'ignore', windowsHide: true, cwd: helperDir });
    child.unref();
  } catch (e) {
    return { ok: false, error: 'تشغيل المساعد فشل: ' + e.message };
  }
  return { ok: true, helperDir: helperDir };
}

module.exports = { cmpVer: cmpVer, check: check, download: download, extract: extract, findAppDir: findAppDir, verifyTree: verifyTree, apply: apply, readStatus: readStatus, statusFile: statusFile, helperScript: helperScript, REPO: REPO };
