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
const crypto = require('crypto');

const MANIFEST_NAME = 'ui-manifest.json';
const HASH_LIMIT = 8 * 1024 * 1024;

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

/* فك الضغط: على ويندوز tar.exe الأول (موجود في النظام ومابيفشلش بالسكوت)،
   وExpand-Archive احتياطي. والأهم: النتيجة بتتحقق من الفولدر نفسه، مش من كود
   الخروج. Expand-Archive رجّع 0 وهو فاشل (.NET overload) وساب فولدر فاضي على
   رانر ويندوز حقيقي — «نجح» وهو ماعملش حاجة. */
async function extract(zipFile) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-upd-'));
  const attempts = [];
  if (process.platform === 'win32') {
    attempts.push({ how: 'tar.exe', cmd: 'tar.exe', args: ['-xf', zipFile, '-C', dir] });
    attempts.push({ how: 'Expand-Archive', cmd: 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-Command',
      "Expand-Archive -LiteralPath '" + zipFile.replace(/'/g, "''") + "' -DestinationPath '" + dir.replace(/'/g, "''") + "' -Force"] });
  } else {
    attempts.push({ how: 'unzip', cmd: 'unzip', args: ['-q', '-o', zipFile, '-d', dir] });
  }
  let lastErr = '';
  for (let i = 0; i < attempts.length; i++) {
    const a = attempts[i];
    const r = await runCmd(a.cmd, a.args);
    const check = checkExtracted(dir);
    if (r.code === 0 && check.ok) return { ok: true, dir: dir, how: a.how };
    lastErr = check.ok
      ? (a.how + ': ' + (r.error || ('كود ' + r.code)))
      : (a.how + ': ' + check.why);
    /* فولدر فاضي/ناقص من محاولة فاشلة مايتسابش يلخبط المحاولة اللي بعدها */
    if (!check.ok) { try { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); } catch (e) {} }
  }
  return { ok: false, error: 'فك الضغط فشل — ' + (lastErr || 'سبب مش معروف'), dir: dir };
}

/* التحقق بعد الفك: الفولدر فيه ملفات فعلاً وفيه app/package.json. من غير الشرطين
   دول، أي خطوة بعد كده بتشتغل على الهوا. */
function checkExtracted(dir) {
  let entries = [];
  try { entries = fs.readdirSync(dir); } catch (e) { return { ok: false, why: 'الفولدر مش مقروء: ' + (e && e.message) }; }
  if (!entries.length) return { ok: false, why: 'الفولدر فاضي بعد الفك' };
  /* نفس قاعدة findAppDir بالظبط: الفك مقبول لو فيه app/package.json أو
     package.json في الجذر. قاعدة أضيق من اللي البرنامج بيشتغل بيها كانت هترفض
     فكّ سليم وتوقف تحديث شغال. */
  if (!findAppDir(dir)) {
    return { ok: false, why: 'مفيش app/package.json ولا package.json جوه الفولدر بعد الفك (' + entries.length + ' عنصر)' };
  }
  return { ok: true };
}

function findAppDir(dir) {
  const a = path.join(dir, 'app');
  if (fs.existsSync(path.join(a, 'package.json'))) return a;
  if (fs.existsSync(path.join(dir, 'package.json'))) return dir;
  return null;
}

function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function stripBom(txt) { return String(txt || '').replace(/^\uFEFF/, ''); }

function treeBytes(dir) {
  let total = 0;
  fs.readdirSync(dir, { withFileTypes: true }).forEach(function (d) {
    const f = path.join(dir, d.name);
    if (d.isDirectory()) total += treeBytes(f);
    else if (d.isFile()) { try { total += fs.statSync(f).size; } catch (e) {} }
  });
  return total;
}

function freeBytes(dir) {
  try { const st = fs.statfsSync(dir); return Number(st.bavail) * Number(st.bsize); } catch (e) { return null; }
}

/* التحقق الكامل: package.json + ui-manifest.json + كل ملف في القايمة.
   الحجم لكل ملف، والبصمة لكل ملف لحد ٨ ميجا. السبب في الحد: النسخ (cpSync)
   والنقل (Move-Item) ما بيغيّروش بايتات ملف ١٧٣ ميجا من غير ما يغيّروا حجمه،
   وبصمة ٥١٦ ميجا بتاخد وقت في كل تحديث. ١٣٩ ملف من ١٤٣ بيتحسبوا بالبصمة،
   والأربعة الكبيرة (ffmpeg و ffprobe و tesseract و yt-dlp) بالحجم بالظبط. */
function verifyTree(appDir, expectVersion, opts) {
  opts = opts || {};
  const hashLimit = typeof opts.hashLimit === 'number' ? opts.hashLimit : HASH_LIMIT;
  if (!appDir) return { ok: false, code: 'NO_APP_DIR', error: 'الملف اللي نزل مفيهوش فولدر app.' };
  const pkgFile = path.join(appDir, 'package.json');
  if (!fs.existsSync(pkgFile)) return { ok: false, code: 'NO_PACKAGE', error: 'الملف مفيهوش package.json.' };
  let pkg;
  try { pkg = JSON.parse(stripBom(fs.readFileSync(pkgFile, 'utf8'))); } catch (e) { return { ok: false, code: 'BAD_PACKAGE', error: 'package.json مش مقروء.' }; }
  if (expectVersion && String(pkg.version) !== String(expectVersion)) {
    return { ok: false, code: 'VERSION_MISMATCH', error: 'الإصدار جوه الملف (' + pkg.version + ') مش اللي متوقع (' + expectVersion + ').' };
  }
  const manFile = path.join(appDir, MANIFEST_NAME);
  if (!fs.existsSync(manFile)) {
    return { ok: false, code: 'NO_MANIFEST', error: 'الملف مفيهوش ' + MANIFEST_NAME + '، ومش هنبدّل نسخة من غير قايمة ملفات.' };
  }
  let man;
  try { man = JSON.parse(stripBom(fs.readFileSync(manFile, 'utf8'))); } catch (e) { return { ok: false, code: 'BAD_MANIFEST', error: MANIFEST_NAME + ' مش مقروء.' }; }
  if (!man || !man.files || typeof man.files !== 'object' || Array.isArray(man.files)) {
    return { ok: false, code: 'BAD_MANIFEST', error: MANIFEST_NAME + ' مفيهوش قايمة ملفات.' };
  }
  if (String(man.version) !== String(pkg.version)) {
    return { ok: false, code: 'MANIFEST_VERSION', error: 'قايمة الملفات لإصدار ' + man.version + ' والمجلد ' + pkg.version + '.' };
  }
  const names = Object.keys(man.files).sort();
  if (!names.length) return { ok: false, code: 'BAD_MANIFEST', error: MANIFEST_NAME + ' فاضي.' };
  let hashed = 0;
  for (let i = 0; i < names.length; i++) {
    const rel = names[i];
    const want = man.files[rel] || {};
    const f = path.join(appDir, rel.split('/').join(path.sep));
    if (!fs.existsSync(f)) return { ok: false, code: 'MISSING_FILE', file: rel, error: 'ناقص من النسخة: ' + rel };
    const st = fs.statSync(f);
    if (Number(want.size) !== st.size) {
      return { ok: false, code: 'SIZE_MISMATCH', file: rel, error: 'حجم ' + rel + ' مش زي القايمة (' + st.size + ' ≠ ' + want.size + ').' };
    }
    if (st.size <= hashLimit && want.sha256) {
      if (sha256File(f) !== String(want.sha256)) {
        return { ok: false, code: 'HASH_MISMATCH', file: rel, error: 'بصمة ' + rel + ' مش زي القايمة.' };
      }
      hashed++;
    }
  }
  return { ok: true, version: pkg.version, files: names.length, hashed: hashed };
}

/* ---------- ٤. التطبيق ---------- */
/* ملف الحالة بقى JSON وبيقعد مكانه: آخر تحديث لازم يبان في الكارت بعد يوم أو
   اتنين، مش يتقري مرة واحدة ويتشال. النسخة القديمة كانت بتمسحه أول قراية،
   ولو الكارت مارسمش في اللحظة دي كان محمد مايعرفش إن التحديث فشل. */
function statusFile(resourcesDir) {
  return path.join(path.dirname(resourcesDir), 'rakza-update-status.json');
}
function legacyStatusFile(resourcesDir) {
  return path.join(path.dirname(resourcesDir), 'rakza-update-status.txt');
}
function readStatusDetail(resourcesDir) {
  try {
    const f = statusFile(resourcesDir);
    if (fs.existsSync(f)) {
      const j = JSON.parse(stripBom(fs.readFileSync(f, 'utf8')));
      const result = String(j.result || '').trim();
      if (result !== 'ok' && result !== 'fail' && result !== 'rollback') return null;
      /* الخطوة اللي المساعد وقف عندها مكتوبة في السجل (step/step_label) وكانت
         بتتشال هنا، فالكارت من غير كود كان يقول «السبب مش معروف» والسجل فيه
         الخطوة. وبنسيب failed_step/failed_label كمان: على طريق الرجوع الـstep
         بيبقى rollback/restore واللي فشل فعلاً هو الـfailed_step.
         الليبل بيتقري من السجل، ولو مش موجود بيتترجم من STEPS عشان الكارت
         مايعرضش معرّف إنجليزي زي swap مكان الكلام العربي. */
      const stepText = function (id, given) { return String(given || '') || (id ? stepLabel(id) : ''); };
      const step = String(j.step || '');
      const failedStep = String(j.failed_step || '');
      return { result: result, code: String(j.code || ''), detail: String(j.detail || ''), at: String(j.at || ''), from: String(j.from || ''), to: String(j.to || ''), step: step, step_label: stepText(step, j.step_label), failed_step: failedStep, failed_label: stepText(failedStep, j.failed_label) };
    }
    const old = legacyStatusFile(resourcesDir);
    if (fs.existsSync(old)) {
      const txt = stripBom(fs.readFileSync(old, 'utf8')).trim();
      if (txt === 'ok' || txt === 'fail' || txt === 'rollback') return { result: txt, code: '', detail: '', at: '', from: '', to: '', step: '', step_label: '', failed_step: '', failed_label: '' };
    }
    return null;
  } catch (e) { return null; }
}
function readStatus(resourcesDir) {
  const d = readStatusDetail(resourcesDir);
  return d ? d.result : null;
}

/* ---------- ٤.٥ ملف التقدّم: المساعد بيكتب الخطوة اللي هو فيها والوقت اللي عدّى ---------- */
/* السبب: في 1.2.43–1.2.46 المساعد (update.bat) كان بيستنى Rakza.exe بالاسم من غير أي
   سقف زمني. أي Rakza.exe بيفضل شغال — أو محمد بيفتح البرنامج تاني عشان يجرب —
   كان بيخلي الحلقة تلف للأبد: نافذة سودا مفتوحة، مفيش ملف حالة، والشاشة زي ما هي.
   ده اللي حصل ليلة 13–14 ديسمبر: أربع محاولات، 12 ساعة، ولا حاجة اتركبت.

   اللي بقى هنا: سقف زمني واحد لكل المساعد (SWAP_DEADLINE_S)، استنى العملية نفسها
   بالـPID مش بالاسم، ونبضة في ملف تقدّم الشاشة بتقراه وبتقول الخطوة والوقت. */
const SWAP_DEADLINE_S = 240;       /* أقصى مدة للمساعد كله من أول ما يبدأ لحد آخر ملف حالة */
const APP_EXIT_WAIT_S = 60;        /* جزء من المدة دي: قد إيه نستنى البرنامج يقفل */
/* العتبة اللي الشاشة بتعتبر بعدها المساعد ساكت. كانت ٢٠ ثانية، وده كان أقل من
   الوقت اللي بياخده التحقق من ملف كبير: تحديث شغال زي الفل كان بيبان ميت.
   أطول عملية واحدة في المساعد هي بصمة ملف ٨ ميجا (HASH_LIMIT) — ثواني معدودة
   على أبطأ قرص، فـ٩٠ ثانية عتبة مريحة. */
const PROGRESS_STALE_MS = 90000;
/* النبضة أثناء التحقق بتتكتب كل كام ثانية (بالثواني، للجزء الباور شل). */
const HELPER_BEAT_S = 3;

const STEPS = [
  { id: 'prepare', label: 'بجهّز مساعد التحديث' },
  { id: 'wait_exit', label: 'بستنى البرنامج يقفل' },
  { id: 'disk', label: 'بتأكد من مساحة القرص' },
  { id: 'verify_staged', label: 'بتأكد من ملفات النسخة الجديدة' },
  { id: 'backup', label: 'بنقل النسخة القديمة لـ app_prev' },
  { id: 'swap', label: 'بحط النسخة الجديدة مكانها' },
  { id: 'verify_live', label: 'بتأكد من النسخة الجديدة بعد التبديل' },
  { id: 'rollback', label: 'برجّع النسخة القديمة' },
  { id: 'done', label: 'خلص' }
];
function stepLabel(id) {
  const s = STEPS.filter(function (x) { return x.id === id; })[0];
  return s ? s.label : String(id || '');
}

function progressFile(resourcesDir) {
  return path.join(path.dirname(resourcesDir), 'rakza-update-progress.json');
}

/* الكتابة بملف مؤقت وبعدين نقل: الشاشة بتقرا الملف ده كل ثانيتين، ومايصحّش
   تقرا نص JSON. */
function writeProgress(resourcesDir, rec) {
  const file = progressFile(resourcesDir);
  const tmp = file + '.tmp';
  try {
    fs.writeFileSync(tmp, JSON.stringify(rec) + '\n', 'utf8');
    fs.renameSync(tmp, file);
    return true;
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch (e2) {}
    return false;
  }
}

function readProgress(resourcesDir) {
  try {
    const f = progressFile(resourcesDir);
    if (!fs.existsSync(f)) return null;
    const j = JSON.parse(stripBom(fs.readFileSync(f, 'utf8')));
    if (!j || !j.step) return null;
    j.label = String(j.label || stepLabel(j.step));
    if (j.failed_step) j.failed_label = String(j.failed_label || stepLabel(j.failed_step));
    return j;
  } catch (e) { return null; }
}

/* الشاشة بتحسب منها: الخطوة، بقالها قد إيه، والمساعد لسه بيشتغل ولا وقف.
   running = المساعد لسه ماكتبش نتيجة. stalled = النبضة وقفت. */
function progressView(p, nowMs) {
  if (!p || !p.step) return null;
  const now = Number(nowMs || Date.now());
  const at = Date.parse(String(p.at || ''));
  const stepAt = Date.parse(String(p.step_started_at || p.at || ''));
  const ageS = isFinite(at) ? Math.max(0, Math.round((now - at) / 1000)) : null;
  const stepS = isFinite(stepAt) ? Math.max(0, Math.round((now - stepAt) / 1000)) : null;
  const result = String(p.result || '');
  return {
    step: String(p.step),
    label: String(p.label || stepLabel(p.step)),
    done: result === 'ok',
    failedStep: String(p.failed_step || ''),
    failedLabel: String(p.failed_label || (p.failed_step ? stepLabel(p.failed_step) : '')),
    result: result,
    running: result === '',
    ageS: ageS,
    stepS: stepS,
    stalled: result === '' && (ageS === null || (now - at) > PROGRESS_STALE_MS),
    overtime: result === '' && stepS !== null && stepS > Number(p.deadline_s || SWAP_DEADLINE_S)
  };
}

/* ---------- ٤.٦ الحارس: المساعد اللي مات ---------- */
/* المساعد بيكتب نبضة كل نص ثانية وهو شغال، وبيكتب ملف حالة في أي نهاية. الحالة
   الوحيدة اللي بيفضل فيها ساكت من غير حالة: إنه اتقتل أو اتعلّق. ساعتها الشاشة
   كانت بتفضل تقول "مابقاش يبعت نبضة" للأبد، ومحمد مايعرفش إذا كان شغال ولا ميت،
   والطريق الوحيد كان Rakza-Recover.bat. الحارس ده بيسأل السؤال الصح: النبضة قديمة
   + مفيش حالة نهائية + مفيش عملية مساعد حية = المساعد مش موجود. وبيكتب الحالة
   بنفسه بالكلام اللي بيقول الخطوة الجاية.

   مهم: مساعد حي وساكت (مش بيكتب) مايتقالش عليه ميت — بنسيب الشاشة تقول الحقيقة. */
function helperGone(resourcesDir, nowMs) {
  const now = Number(nowMs || Date.now());
  if (readStatusDetail(resourcesDir)) return null;      /* فيه نتيجة نهائية */
  const p = readProgress(resourcesDir);
  if (!p || !p.step) return null;
  if (String(p.result || '')) return null;              /* المساعد كتب نهاية */
  const at = Date.parse(String(p.at || ''));
  if (!isFinite(at)) return null;
  if (now - at <= PROGRESS_STALE_MS) return null;       /* لسه في وقته */
  const lock = readLock(resourcesDir);
  if (lock && isPidAlive(lock.helper_pid)) return null; /* عايش، بس ساكت */
  return {
    code: 'HELPER_GONE',
    step: String(p.step),
    label: String(p.label || stepLabel(p.step)),
    silent_s: Math.max(0, Math.round((now - at) / 1000)),
    helper_pid: lock ? Number(lock.helper_pid || 0) : 0,
    log: String(p.log || ''),
    from: String(p.from || ''),
    to: String(p.to || '')
  };
}

function markHelperGone(resourcesDir, nowMs) {
  const g = helperGone(resourcesDir, nowMs);
  if (!g) return null;
  const now = new Date(Number(nowMs || Date.now())).toISOString();
  const rec = {
    result: 'fail',
    code: g.code,
    detail: 'المساعد ساكت من ' + g.silent_s + ' ثانية ومفيش عملية شغالة' +
      (g.log ? ' — السجل: ' + g.log : ''),
    at: now,
    from: g.from,
    to: g.to,
    step: g.step,
    step_label: g.label,
    failed_step: g.step,
    failed_label: g.label,
    elapsed_s: g.silent_s,
    log: g.log,
    helper: ''
  };
  try { fs.writeFileSync(statusFile(resourcesDir), JSON.stringify(rec) + '\n', 'utf8'); }
  catch (e) { return null; }
  /* القفل اللي صاحبه مات بيتشال، عشان زرار التحديث يشتغل تاني من غير ما حد
     يمسح ملفات بإيده. */
  if (!lockIsLive(readLock(resourcesDir))) releaseLock(resourcesDir);
  return rec;
}

/* قرار الرجوع: لو app_prev موجود، يبقى النسخة القديمة اتشالت من مكانها، والرجوع
   معناها نشيل اللي في app ونرجّع app_prev. لو مفيش app_prev، مفيش حاجة تترجّع
   ومفيش حاجة تتلمس. الدالة دي هي نفس القاعدة اللي في المساعد، ومكتوبة هنا عشان
   تتختبر من غير ويندوز. */
function rollbackPlan(state) {
  const s = state || {};
  if (!s.appPrevExists) return { restores: false, actions: [] };
  const actions = [];
  if (s.appExists) actions.push('remove_app');
  actions.push('restore_app_prev');
  return { restores: true, actions: actions };
}

/* ---------- ٥. المساعد ---------- */
/* المساعد PowerShell. كل خطوة بتتكتب في ملف التقدّم، والسقف الزمني بيتقاس من أول
   ثانية: أي خطوة تعدّي المدة بتوقف التحديث وترجّع app_prev وتكتب الحالة وتفتح
   البرنامج. مفيش مسار واحد بيخرج من غير ملف حالة وبرنامج مفتوح. */
function helperScript() {
  const ps = [
    'param([string]$Res, [string]$Exe, [string]$Staged, [string]$From, [string]$To, [string]$Log, [string]$Progress, [string]$Lock, [int]$AppPid = 0, [int]$DeadlineSec = 240, [int]$ExitWaitSec = 60)',
    "$ErrorActionPreference = 'Stop'",
    '$parent = Split-Path -Parent $Res',
    /* وقت آخر نبضة. التحقق كان بينبض كل ١٠ ملفات، وملف واحد كبير كان بيخلي
       الشاشة تقول "مابقاش يبعت نبضة" على تحديث شغال. بقى بالوقت مش بالعدد. */
    ('$script:beatEvery = ' + Number(HELPER_BEAT_S)),
    '$script:lastBeat = (Get-Date)',
    "$statusFile = Join-Path $parent 'rakza-update-status.json'",
    "$recover = Join-Path $parent 'Rakza-Recover.bat'",
    /* مكان البرنامج الشغال هو resources/app — مش app جنب resources.
       النسخة اللي قبل كده كانت بتحوّل من $parent (فولدر التثبيت)، و app هناك
       مش موجود، فكل تحديث كان بيقف على MOVE_APP_FAILED والبرنامج مايتغيّرش. */
    '$appLive = Join-Path $Res \'app\'',
    '$appPrev = Join-Path $Res \'app_prev\'',
    '$script:t0 = Get-Date',
    '$script:startedAt = $script:t0.ToUniversalTime().ToString(\'yyyy-MM-ddTHH:mm:ssZ\')',
    '$script:deadline = $script:t0.AddSeconds($DeadlineSec)',
    "$script:step = 'prepare'",
    "$script:label = 'بجهّز مساعد التحديث'",
    '$script:stepStart = $script:startedAt',
    "$script:failedStep = ''",
    "$script:failedLabel = ''",
    "function Stamp { (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ') }",
    'function Log($m) { try { Add-Content -LiteralPath $Log -Value ((Stamp) + "  " + $m) -Encoding UTF8 } catch {} }',
    'function Left { [int][Math]::Floor(($script:deadline - (Get-Date)).TotalSeconds) }',
    'function OutJson($path, $obj) {',
    '  $tmp = $path + ".tmp"',
    '  try { ($obj | ConvertTo-Json -Compress) | Set-Content -LiteralPath $tmp -Encoding UTF8; Move-Item -LiteralPath $tmp -Destination $path -Force }',
    '  catch { Log ("write failed: " + $path + " — " + $_.Exception.Message) }',
    '}',
    'function Beat($result, $code, $detail) {',
    '  $script:lastBeat = (Get-Date)',
    '  $o = [ordered]@{ step = $script:step; label = $script:label; at = (Stamp); step_started_at = $script:stepStart; started_at = $script:startedAt; from = $From; to = $To; app_pid = $AppPid; deadline_s = $DeadlineSec; result = [string]$result; code = [string]$code; detail = [string]$detail; failed_step = $script:failedStep; failed_label = $script:failedLabel; log = $Log; helper = (Split-Path -Parent $Log) }',
    '  OutJson $Progress $o',
    '}',
    /* النبضة بالوقت: كل ما يعدي beatEvery ثانية من غير كتابة، بنكتب. التحقق من
       ١٣٩ ملف وبصمة ملف ٨ ميجا ممكن ياخدوا وقت أطول من عتبة الشاشة، والملف
       كان بينبض كل ١٠ ملفات بس — يعني ملف واحد كبير = شاشة تقول المساعد مات. */
    'function BeatIfDue {',
    '  if (((Get-Date) - $script:lastBeat).TotalSeconds -ge $script:beatEvery) { Beat "" "" "" }',
    '}',
    'function Step($id, $label) { $script:step = $id; $script:label = $label; $script:stepStart = Stamp; Log ("step " + $id + " — " + $label); Beat "" "" "" }',
    'function WriteStatus($result, $code, $detail) {',
    '  $o = [ordered]@{ result = $result; code = $code; detail = $detail; at = (Stamp); from = $From; to = $To; step = $script:step; step_label = $script:label; failed_step = $script:failedStep; failed_label = $script:failedLabel; elapsed_s = [int][Math]::Floor(((Get-Date) - $script:t0).TotalSeconds); log = $Log; helper = (Split-Path -Parent $Log) }',
    '  OutJson $statusFile $o',
    '  # WriteStatus بتتنادى في نهاية كل طريق بس، فالقفل بيتشال هنا مهما كانت النهاية.',
    '  if ($result) { try { Remove-Item -LiteralPath $Lock -Force -ErrorAction SilentlyContinue } catch {} }',
    '}',
    'function StartApp { try { Start-Process -FilePath $Exe -ErrorAction Stop; Log "app started" } catch { Log ("start failed: " + $_.Exception.Message) } }',
    'function TreeBytes($p) { try { [int64]((Get-ChildItem -LiteralPath $p -Recurse -File -ErrorAction Stop | Measure-Object -Property Length -Sum).Sum) } catch { [int64]0 } }',
    'function Verify($dir) {',
    "  $manPath = Join-Path $dir 'ui-manifest.json'",
    "  if (-not (Test-Path -LiteralPath $manPath)) { return 'ui-manifest.json' }",
    '  try { $man = (Get-Content -LiteralPath $manPath -Raw -Encoding UTF8 | ConvertFrom-Json) } catch { return $manPath }',
    '  if (-not $man.files) { return $manPath }',
    '  $n = 0',
    '  foreach ($prop in $man.files.PSObject.Properties) {',
    '    BeatIfDue',
    "    if ((Left) -le 0) { return 'TIMEOUT' }",
    '    $rel = $prop.Name',
    '    $want = $prop.Value',
    '    $f = Join-Path $dir $rel',
    '    if (-not (Test-Path -LiteralPath $f)) { return $rel }',
    '    $len = [int64](Get-Item -LiteralPath $f).Length',
    '    if ($len -ne [int64]$want.size) { return $rel }',
    '    if ($len -le 8388608 -and $want.sha256) {',
    '      BeatIfDue',
    '      $h = (Get-FileHash -LiteralPath $f -Algorithm SHA256).Hash.ToLower()',
    '      if ($h -ne ([string]$want.sha256).ToLower()) { return $rel }',
    '    }',
    '    $n = $n + 1',
    '    BeatIfDue',
    '  }',
    "  return ''",
    '}',
    'function Rollback($code, $detail) {',
    '  if (-not $script:failedStep) { $script:failedStep = $script:step; $script:failedLabel = $script:label }',
    "  Step 'rollback' 'برجّع النسخة القديمة'",
    '  if (-not (Test-Path -LiteralPath $appPrev)) {',
    '    Log "nothing to roll back"',
    '    Beat "fail" $code $detail',
    '    WriteStatus "fail" $code $detail',
    '    StartApp',
    '    return',
    '  }',
    '  Beat "fail" $code $detail',
    '  WriteStatus "fail" $code $detail',
    '  $ok = $false',
    '  try {',
    '    if (Test-Path -LiteralPath $appLive) { Remove-Item -LiteralPath $appLive -Recurse -Force -ErrorAction Stop }',
    '    Move-Item -LiteralPath $appPrev -Destination $appLive -ErrorAction Stop',
    "    $ok = Test-Path -LiteralPath (Join-Path $appLive 'package.json')",
    '  } catch { Log ("rollback failed: " + $_.Exception.Message) }',
    '  if ($ok) { Log "rolled back"; Beat "rollback" $code $detail; WriteStatus "rollback" $code $detail }',
    '  else { Log "rollback failed"; Beat "fail" "ROLLBACK_FAILED" $detail; WriteStatus "fail" "ROLLBACK_FAILED" $detail }',
    '  StartApp',
    '}',
    'function WriteLock { $o = [ordered]@{ app_pid = $AppPid; helper_pid = $PID; at = (Stamp); from = $From; to = $To }; OutJson $Lock $o }',
    "Log 'start'",
    'WriteLock',
    'Beat "" "" ""',
    'try {',
    "  Step 'wait_exit' 'بستنى البرنامج يقفل'",
    '  if ($AppPid -gt 0) {',
    '    $waitUntil = (Get-Date).AddSeconds($ExitWaitSec)',
    '    while ((Get-Date) -lt $waitUntil) {',
    '      if (-not (Get-Process -Id $AppPid -ErrorAction SilentlyContinue)) { break }',
    '      if ((Left) -le 0) { break }',
    '      Start-Sleep -Milliseconds 500',
    '      Beat "" "" ""',
    '    }',
    '  }',
    /* الاسم بيتاخد من مسار الـexe نفسه، مش مكتوب Rakza.exe في الكود: لو الاسم
       اتغيّر، الفحص بيفضل صح. */
    '  $exeName = [System.IO.Path]::GetFileNameWithoutExtension($Exe)',
    '  $grace = (Get-Date).AddSeconds(5)',
    '  $alive = @(Get-Process -Name $exeName -ErrorAction SilentlyContinue | Where-Object { try { $_.Path -eq $Exe } catch { $false } })',
    '  while ($alive.Count -gt 0 -and (Get-Date) -lt $grace) { Start-Sleep -Milliseconds 500; $alive = @(Get-Process -Name $exeName -ErrorAction SilentlyContinue | Where-Object { try { $_.Path -eq $Exe } catch { $false } }) }',
    '  if ($alive.Count -gt 0) {',
    "    Log 'app still running'",
    "    Step 'wait_exit' 'البرنامج لسه شغال — لازم يتقفل'",
    "    Beat 'fail' 'APP_STILL_RUNNING' 'app'",
    "    WriteStatus 'fail' 'APP_STILL_RUNNING' 'app'",
    '    StartApp',
    '    exit 1',
    '  }',
    "  Log 'app exited'",
    "  Step 'disk' 'بتأكد من مساحة القرص'",
    '  $need = (TreeBytes $Staged) + 67108864',
    /* مساحة القرص: لو ماعرفناش نقراها (مسار شبكة مثلاً) بنكمّل، ونقل الملفات
       نفسه هو اللي هيقول لو المساحة مش كفاية — مش نوقف التحديث بسبب قياس فشل. */
    '  $free = $null',
    "  try { $drive = (Split-Path -Qualifier $parent).TrimEnd(':'); if ($drive) { $free = (Get-PSDrive -Name $drive).Free } } catch { $free = $null }",
    '  Log ("free=" + $free + " need=" + $need)',
    "  if ($free -ne $null -and $free -lt $need) { Log 'disk space'; Beat 'fail' 'DISK_SPACE' ''; WriteStatus 'fail' 'DISK_SPACE' ''; StartApp; exit 1 }",
    "  Step 'verify_staged' 'بتأكد من ملفات النسخة الجديدة'",
    '  $bad = Verify $Staged',
    "  if ($bad -eq 'TIMEOUT') { throw 'deadline' }",
    "  if ($bad) { Log ('staged verify failed: ' + $bad); Beat 'fail' 'STAGED_VERIFY' $bad; WriteStatus 'fail' 'STAGED_VERIFY' $bad; StartApp; exit 1 }",
    "  Log 'staged verified'",
    "  Step 'backup' 'بنقل النسخة القديمة لـ app_prev'",
    '  Push-Location -LiteralPath $Res',
    /* نسخة قديمة زيادة: اسم واحد ثابت بدل اسم بالتاريخ. الأسماء بالتاريخ كانت
       بتسيب ~١٧٠ ميجا في كل تحديث ومحدش بيشيلها. */
    "  if (Test-Path -LiteralPath 'app_prev') {",
    "    if (Test-Path -LiteralPath 'app_prev-old') { try { Remove-Item -LiteralPath 'app_prev-old' -Recurse -Force -ErrorAction Stop } catch { Log ('remove old app_prev-old: ' + $_.Exception.Message) } }",
    "    try { Move-Item -LiteralPath 'app_prev' -Destination 'app_prev-old' -ErrorAction Stop; Log 'old app_prev kept as app_prev-old' } catch { Log ('rename old app_prev: ' + $_.Exception.Message) }",
    '  }',
    "  if ((Left) -le 0) { Pop-Location; throw 'deadline' }",
    "  try { Move-Item -LiteralPath 'app' -Destination 'app_prev' -ErrorAction Stop }",
    "  catch { Log ('move app to app_prev: ' + $_.Exception.Message); Pop-Location; Beat 'fail' 'MOVE_APP_FAILED' 'app'; WriteStatus 'fail' 'MOVE_APP_FAILED' 'app'; StartApp; exit 1 }",
    "  Log 'old app moved to app_prev'",
    '  Beat "" "" ""',
    "  Step 'swap' 'بحط النسخة الجديدة مكانها'",
    "  if ((Left) -le 0) { Pop-Location; throw 'deadline' }",
    '  try { Move-Item -LiteralPath $Staged -Destination \'app\' -ErrorAction Stop }',
    '  catch {',
    "    Log ('move staged to app: ' + $_.Exception.Message)",
    '    Pop-Location',
    "    Rollback 'MOVE_STAGED_FAILED' 'app'",
    '    exit 1',
    '  }',
    "  Log 'new app in place'",
    "  Step 'verify_live' 'بتأكد من النسخة الجديدة بعد التبديل'",
    "  $bad2 = Verify (Join-Path $Res 'app')",
    '  if ($bad2) {',
    "    Log ('post-swap verify failed: ' + $bad2)",
    '    Pop-Location',
    "    if ($bad2 -eq 'TIMEOUT') { Rollback 'TIMEOUT' 'verify_live' } else { Rollback 'VERIFY_FAILED' $bad2 }",
    '    exit 1',
    '  }',
    "  Log 'post-swap verified'",
    '  Pop-Location',
    "  Step 'done' 'خلص'",
    "  Beat 'ok' '' ''",
    "  WriteStatus 'ok' '' ''",
    '  # ملف التقدّم بيتشال مع النجاح: لو قعد، الشاشة بتقرا آخر نبضة منه وتقول',
    '  # "التحديث واقف عند خطوة: خلص" — تناقض على الشاشة اللي محمد قعد يبصلها ١٢ ساعة.',
    '  try { Remove-Item -LiteralPath $Progress -Force -ErrorAction SilentlyContinue } catch {}',
    '  try { Remove-Item -LiteralPath $recover -Force -ErrorAction SilentlyContinue } catch {}',
    "  try { Get-ChildItem -LiteralPath $Res -Directory -Filter 'app_prev-old*' -ErrorAction SilentlyContinue | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Recurse -Force -ErrorAction SilentlyContinue } } catch {}",
    "  try { Get-ChildItem -LiteralPath $Res -Directory -Filter 'app_broken-*' -ErrorAction SilentlyContinue | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Recurse -Force -ErrorAction SilentlyContinue } } catch {}",
    '  StartApp',
    '  exit 0',
    '} catch {',
    "  Log ('stopped: ' + $_.Exception.Message)",
    '  Set-Location -LiteralPath $Res',
    '  if ((Left) -le 0) { Rollback \'TIMEOUT\' $script:step }',
    "  else { Rollback 'HELPER_ERROR' $_.Exception.Message }",
    '  exit 1',
    '}',
    ''
  ];
  return ps.join('\n');
}

/* ملف الرجوع اليدوي: بيتكتب جنب Rakza.exe قبل أي تبديل. لو المساعد مات في النص
   والبرنامج مابقاش بيفتح، الضغط على الملف ده بيرجّع النسخة اللي قبله. بيتشال
   لما التحديث ينجح. */
function recoveryScript() {
  return [
    '@echo off',
    'rem Rakza: restore the previous app if an update stopped half way.',
    'set RES=%~dp0resources',
    'if not exist "%RES%\\app_prev" goto nothing',
    'if exist "%RES%\\app" rmdir /s /q "%RES%\\app"',
    'move "%RES%\\app_prev" "%RES%\\app"',
    'start "" "%~dp0Rakza.exe"',
    'exit /b 0',
    ':nothing',
    'echo No app_prev folder next to Rakza.exe - nothing to restore.',
    'pause',
    ''
  ].join('\r\n');
}

function recoveryFile(resourcesDir) {
  return path.join(path.dirname(resourcesDir), 'Rakza-Recover.bat');
}

function installRecovery(resourcesDir) {
  try {
    fs.writeFileSync(recoveryFile(resourcesDir), recoveryScript(), 'ascii');
    return recoveryFile(resourcesDir);
  } catch (e) { return null; }
}

/* ---------- ٦. التطبيق ---------- */
/* مجلد المساعد بقى جوه مجلد التثبيت (LOCALAPPDATA\Rakza\updates) مش %TEMP%.
   السببين: النقل بين app و app_prev لازم يبقى على نفس القرص عشان يبقى إعادة تسمية
   فورية مش نسخ نص-نص، و%TEMP% ممكن يكون متحوّل لـ OneDrive على جهاز فيه OneDrive. */
function updateWorkDir() {
  let base = path.join(os.tmpdir(), 'rakza-updates');
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    base = path.join(process.env.LOCALAPPDATA, 'Rakza', 'updates');
  }
  try { fs.mkdirSync(base, { recursive: true }); } catch (e) {}
  try { return fs.mkdtempSync(path.join(base, 'swap-')); }
  catch (e) { return fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-swap-')); }
}

/* أول سطر تقدّم: بيتكتب من التطبيق قبل ما المساعد يشتغل. لو البرنامج قفل والمساعد
   مات قبل أول سطر، الشاشة لسه عندها حاجة تقولها: "بجهّز مساعد التحديث". */
function beginProgress(resourcesDir, info) {
  const i = info || {};
  const now = new Date().toISOString();
  return writeProgress(resourcesDir, {
    step: 'prepare', label: stepLabel('prepare'), at: now, step_started_at: now, started_at: now,
    from: i.from || '', to: i.to || '', app_pid: Number(i.appPid || 0),
    deadline_s: SWAP_DEADLINE_S, result: '', code: '', detail: '',
    log: i.log || '', helper: i.helper || ''
  });
}

/* ---------- ٤.٦ القفل: تحديث واحد بس في نفس الوقت ---------- */
/* ملف القفل بيتاخد قبل أي نسخ — يعني قبل كوبي الـ١٧٣ ميجا — وبيتشال آخر حاجة.
   مش نافذة "نبضة حديثة": النبضة بتتأخر في النسخ الطويل، ولحظة سكوت معناها مساعد
   تاني يبدأ وينقل نفس الملفات. القفل بيسأل عن العملية نفسها، مش عن الوقت. */
function lockFile(resourcesDir) {
  return path.join(path.dirname(resourcesDir), 'rakza-update.lock.json');
}

function isPidAlive(pid) {
  const n = Number(pid || 0);
  if (!n || n <= 0) return false;
  try { process.kill(n, 0); return true; }
  catch (e) { return !!(e && e.code === 'EPERM'); }
}

function readLock(resourcesDir) {
  try {
    const f = lockFile(resourcesDir);
    if (!fs.existsSync(f)) return null;
    const j = JSON.parse(stripBom(fs.readFileSync(f, 'utf8')));
    return j && typeof j === 'object' ? j : null;
  } catch (e) { return null; }
}

function lockIsLive(lock) {
  return !!lock && (isPidAlive(lock.app_pid) || isPidAlive(lock.helper_pid));
}

function acquireLock(resourcesDir, info) {
  const i = info || {};
  const file = lockFile(resourcesDir);
  const rec = {
    app_pid: Number(i.appPid || 0), helper_pid: 0, at: new Date().toISOString(),
    from: i.from || '', to: i.to || '', host: os.hostname()
  };
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const fd = fs.openSync(file, 'wx');
      fs.writeSync(fd, JSON.stringify(rec) + '\n');
      fs.closeSync(fd);
      return { ok: true, file: file, lock: rec };
    } catch (e) {
      if (e.code !== 'EEXIST') return { ok: false, code: 'LOCK_FAILED', error: 'مش قادر أكتب ملف القفل: ' + e.message };
      const held = readLock(resourcesDir);
      if (lockIsLive(held)) {
        const view = progressView(readProgress(resourcesDir));
        return {
          ok: false, code: 'UPDATE_IN_PROGRESS', lock: held,
          error: 'فيه تحديث شغال دلوقتي' + (view && view.label ? ' — خطوة: ' + view.label + (view.stepS === null ? '' : ' · بقاله ' + view.stepS + ' ثانية') : '') + '. مفيش تحديث تاني بيبدأ قبل ما ده يخلص أو يقف.'
        };
      }
      /* قفل صاحبه مات: بيتشال وبيتاخد مكانه. */
      try { fs.unlinkSync(file); } catch (e2) {}
    }
  }
  return { ok: false, code: 'LOCK_FAILED', error: 'مش قادر أقفل التحديث — جرّب تاني.' };
}

function releaseLock(resourcesDir) {
  try { fs.unlinkSync(lockFile(resourcesDir)); return true; }
  catch (e) { return false; }
}

/* الشاشة عند الفتح: مساعد مات في النص أو التبديل ماخلصش. app_prev موجود
   (النسخة اللي كانت شغالة)، والقفل أو ملف التقدّم بيقولوا إن التحديث ما خلصش،
   ومفيش عملية شغالة بتعمل تحديث دلوقتي → بنسأله يرجّع النسخة القديمة. */
function startupRecovery(resourcesDir) {
  const prevDir = path.join(resourcesDir, 'app_prev');
  const hasPrev = fs.existsSync(path.join(prevDir, 'package.json'));
  const lock = readLock(resourcesDir);
  const live = lockIsLive(lock);
  const prog = readProgress(resourcesDir);
  const bad = !!prog && String(prog.result || '') !== 'ok';
  const needs = hasPrev && !live && (!!lock || bad);
  return {
    needs: needs, hasPrev: hasPrev, live: live, lock: lock, progress: prog,
    appPrev: hasPrev ? prevDir : '', lockFile: lockFile(resourcesDir)
  };
}

/* رجوع النسخة القديمة من جوّه البرنامج: بيستنى البرنامج يقفل (بالـPID)، ينقل
   اللي في app جانباً، يرجّع app_prev مكانه، يشيل القفل والتقدّم، ويفتح. */
function restoreScript() {
  const ps = [
    'param([string]$Res, [string]$Exe, [string]$Status, [string]$Progress, [string]$Lock, [string]$Log, [int]$AppPid = 0, [int]$WaitSec = 60)',
    "$ErrorActionPreference = 'Stop'",
    "$app = Join-Path $Res 'app'",
    "$prev = Join-Path $Res 'app_prev'",
    "$broken = Join-Path $Res ('app_broken-' + (Get-Date).ToString('yyyyMMdd-HHmmss'))",
    'function Stamp { (Get-Date).ToUniversalTime().ToString(\'yyyy-MM-ddTHH:mm:ssZ\') }',
    'function Log($m) { try { Add-Content -LiteralPath $Log -Value ((Stamp) + "  " + $m) -Encoding UTF8 } catch {} }',
    'function Status($result, $code, $detail) { try { ([ordered]@{ result = $result; code = $code; detail = $detail; at = (Stamp); step = \'restore\'; step_label = \'رجّعنا النسخة القديمة\' } | ConvertTo-Json -Compress) | Set-Content -LiteralPath $Status -Encoding UTF8 } catch {} }',
    'function StartApp { try { Start-Process -FilePath $Exe -ErrorAction Stop } catch {} }',
    "Log 'restore start'",
    'if ($AppPid -gt 0) {',
    '  $until = (Get-Date).AddSeconds($WaitSec)',
    '  while ((Get-Date) -lt $until -and (Get-Process -Id $AppPid -ErrorAction SilentlyContinue)) { Start-Sleep -Milliseconds 400 }',
    '}',
    "if (-not (Test-Path -LiteralPath $prev)) { Log 'no app_prev'; Status 'fail' 'NO_PREV' ''; StartApp; exit 1 }",
    "try { if (Test-Path -LiteralPath $app) { Move-Item -LiteralPath $app -Destination $broken -ErrorAction Stop } } catch { Log ('move app aside: ' + $_.Exception.Message) }",
    "try { Move-Item -LiteralPath $prev -Destination $app -ErrorAction Stop } catch { Log ('restore: ' + $_.Exception.Message); Status 'fail' 'RESTORE_FAILED' ''; StartApp; exit 1 }",
    'try { Remove-Item -LiteralPath $Lock -Force -ErrorAction SilentlyContinue } catch {}',
    'try { Remove-Item -LiteralPath $Progress -Force -ErrorAction SilentlyContinue } catch {}',
    "Log 'restored'",
    "Status 'rollback' 'MANUAL_RESTORE' ''",
    'StartApp',
    'exit 0',
    ''
  ];
  return ps.join('\n');
}

/* خيارات تشغيل المساعد، في مكان واحد عشان مايتفرقوش تاني.

   detached:true على ويندوز = عملية بمجموعة عمليات خاصة بيها، مالهاش علاقة بحياة
   البرنامج اللي شغّلها. stdio:'ignore' = مفيش مقابض موروثة (الـunref لوحده بيسمح
   لـnode يقفل، ما بيفصلش العملية الابنة عن الأب).

   السبب: ليلة ١٥ ديسمبر ٢٠٢٦، البرنامج قفل ٤٠٠ مللي بعد ما شغّل المساعد، والنبضة
   وقفت في نفس اللحظة بالظبط: ملف التقدّم فضل عند "بستنى البرنامج يقفل" ومفيش
   ملف حالة اتكتب، فالبرنامج ما فتحش تاني والنسخة فضلت 1.2.50. */
function helperSpawnOptions(extra) {
  return Object.assign({
    detached: true,
    windowsHide: true,
    stdio: 'ignore'
  }, extra || {});
}

/* تهيئة وسيط ويندوز: لو فيه مسافة أو علامة تنصيص بيتلف، وإلا بيمرق زي ما هو.
   مسارات عربية فيها مسافات بتعدّي صح. */
function quoteWinArg(a) {
  const s = String(a === undefined || a === null ? '' : a);
  if (s.length && !/[\s"]/.test(s)) return s;
  return '"' + s.replace(/(\\*)"/g, function (m, b) { return b + b + '\\"'; }).replace(/(\\+)$/, function (m, b) { return b + b; }) + '"';
}

/* سكربت التشغيل عبر WMI.

   ليه مش spawn عادي بس؟ لأن البرنامج (Electron) بيموت ٤٠٠ مللي بعد ما يشغّل
   المساعد، وأي عملية ابن بتتولد منه بتقع معاه لو البرنامج نفسه جوه job object
   بأمر الإغلاق (kill-on-close) — وده اللي بيحصل مع Chromium. Win32_Process.Create
   بيتنفّذ جوّه خدمة WMI، فالعملية الجديدة بتتولد من wmiprvse: بره شجرة البرنامج،
   وبتعيش بعده. لو ده فشل لأي سبب، فيه fallback بـspawn detached تحت. */
function launchScript() {
  return [
    'param([string]$CommandLine, [string]$PidFile)',
    "$ErrorActionPreference = 'Stop'",
    '$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $CommandLine }',
    'if (-not $r -or $r.ReturnValue -ne 0) { throw ("Win32_Process.Create failed: " + $(if ($r) { $r.ReturnValue } else { "no result" })) }',
    'Set-Content -LiteralPath $PidFile -Value ([string]$r.ProcessId) -Encoding ASCII',
    ''
  ].join('\n');
}

/* بيشغّل المساعد ويقول إزاي اشتغل (how): wmi على ويندوز، وإلا spawn detached.
   النتيجة بترجع في apply/restorePrevious عشان السجل يقول الحقيقة. */
/* تشغيل عبر WMI. دالة لوحدها عشان الاختبار يقدر يحط مكانها واحدة بترمي — من غير
   ما يستنتج من اسم المنصة إن WMI مش متاح. على ويندوز الحقيقي WMI بيشتغل، فأي
   اختبار بيفترض العكس بيفشل على ويندوز وبينجح على لينكس، وده اختبار بيكدب. */
function launchViaWmi(workDir, exeArgs, opts) {
  const o = opts || {};
  const execFn = typeof o.exec === 'function' ? o.exec : require('child_process').execFileSync;
  const full = ['powershell.exe'].concat(exeArgs).map(quoteWinArg).join(' ');
  const ps1 = path.join(workDir, 'launch.ps1');
  fs.writeFileSync(ps1, '\uFEFF' + launchScript(), 'utf8');
  const pidFile = path.join(workDir, 'launch.pid');
  try { fs.unlinkSync(pidFile); } catch (e) {}
  execFn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ps1,
    '-CommandLine', full, '-PidFile', pidFile], { windowsHide: true, stdio: 'ignore', timeout: 15000 });
  let pid = 0;
  try { pid = Number(String(fs.readFileSync(pidFile, 'utf8')).trim() || 0); } catch (e) { pid = 0; }
  return { ok: true, pid: pid };
}

function launchHelper(workDir, exeArgs, opts) {
  const o = opts || {};
  const platform = o.platform || process.platform;
  const spawnFn = typeof o.spawn === 'function' ? o.spawn : spawn;
  const wmiFn = typeof o.wmi === 'function' ? o.wmi : launchViaWmi;
  if (platform === 'win32') {
    let started = null;
    try { started = wmiFn(workDir, exeArgs, { exec: o.exec }); } catch (e) { started = null; }
    /* مهم: لو WMI نجح، ممنوع نرجع لـspawn. مساعدين بيتحركوا على نفس التثبيت في
       نفس اللحظة أسوأ من مساعد واحد فشل. الـfallback بس لما التشغيل نفسه يفشل. */
    if (started && started.ok) return { ok: true, how: 'wmi', pid: Number(started.pid || 0) };
  }
  try {
    const child = spawnFn('powershell.exe', exeArgs, helperSpawnOptions({ cwd: o.cwd || workDir }));
    child.on('error', function () {});
    child.unref();
    return { ok: true, how: 'spawn', child: child };
  } catch (e) {
    return { ok: false, how: 'none', error: e && e.message ? e.message : String(e) };
  }
}

function restorePrevious(resourcesDir, exePath, opts) {
  const o = opts || {};
  if (!resourcesDir || path.basename(resourcesDir) !== 'resources') {
    return { ok: false, code: 'NOT_INSTALLED', error: 'مفيش فولدر resources، فالرجوع اليدوي مش من هنا.' };
  }
  const dir = updateWorkDir();
  const ps1 = path.join(dir, 'restore.ps1');
  const logFile = path.join(dir, 'restore.log');
  fs.writeFileSync(ps1, '\uFEFF' + restoreScript(), 'utf8');
  const launch = typeof o.launch === 'function' ? o.launch : launchHelper;
  let started;
  try {
    started = launch(dir, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden',
      '-File', ps1, '-Res', resourcesDir, '-Exe', exePath, '-Status', statusFile(resourcesDir),
      '-Progress', progressFile(resourcesDir), '-Lock', lockFile(resourcesDir), '-Log', logFile,
      '-AppPid', String(Number(o.appPid || 0)), '-WaitSec', '60'], { cwd: dir, spawn: o.spawn });
  } catch (e) { started = { ok: false, error: (e && e.message) || String(e) }; }
  if (!started || !started.ok) {
    return { ok: false, code: 'SPAWN_FAILED', error: 'تشغيل الرجوع فشل: ' + ((started && started.error) || '') };
  }
  return { ok: true, script: ps1, log: logFile, how: started.how };
}

function apply(opts) {
  const resourcesDir = opts.resourcesDir;
  const exePath = opts.exePath;
  const newAppDir = opts.newAppDir;
  const fromVersion = opts.fromVersion || '';
  const toVersion = opts.toVersion || '';
  if (!resourcesDir || path.basename(resourcesDir) !== 'resources') {
    return { ok: false, code: 'NOT_INSTALLED', error: 'البرنامج شغال من مكان مش مثبّت (مفيش فولدر resources)، فالتحديث الذاتي مش متاح.' };
  }
  const liveApp = path.join(resourcesDir, 'app');
  if (!fs.existsSync(path.join(liveApp, 'package.json'))) {
    return { ok: false, code: 'NO_LIVE_APP', error: 'مفيش فولدر app جوه resources.' };
  }
  /* القفل قبل أي شغل، وقبل النسخ بالذات: أربع محاولات في 13 ديسمبر بقوا أربع
     مساعدين بيستنوا على نفس الملفات لأن مافيش حاجة كانت بتقفل. */
  const lock = acquireLock(resourcesDir, { appPid: opts.appPid, from: fromVersion, to: toVersion });
  if (!lock.ok) return lock;
  const unlock = function () { releaseLock(resourcesDir); };

  /* مش بننسخ ولا بنقفل البرنامج قبل ما نتأكد من النسخة اللي نزلت بالكامل */
  const v = verifyTree(newAppDir, toVersion || undefined);
  if (!v.ok) { unlock(); return v; }

  const helperDir = updateWorkDir();
  const stagedApp = path.join(helperDir, 'app');
  const logFile = path.join(helperDir, 'update.log');
  /* التقدّم بيتكتب قبل النسخ: النسخ بياخد وقت، ولازم الشاشة تلاقي حاجة تقولها
     من أول ثانية، مش بعد ١٧٣ ميجا. */
  beginProgress(resourcesDir, { from: fromVersion, to: toVersion, appPid: opts.appPid, log: logFile, helper: helperDir });
  try {
    fs.cpSync(newAppDir, stagedApp, { recursive: true });
  } catch (e) {
    unlock();
    return { ok: false, code: 'COPY_FAILED', error: 'نقل الملفات الجديدة فشل: ' + e.message };
  }
  const again = verifyTree(stagedApp, toVersion || undefined);
  if (!again.ok) {
    unlock();
    return { ok: false, code: 'STAGED_VERIFY', file: again.file || '', error: 'النسخة اللي اتنسخت مش سليمة: ' + again.error };
  }
  const need = treeBytes(stagedApp) + 64 * 1024 * 1024;
  const free = freeBytes(os.tmpdir());
  if (free !== null && free < need) {
    unlock();
    return { ok: false, code: 'DISK_SPACE', error: 'مساحة القرص مش كفاية: محتاج ' + Math.ceil(need / 1048576) + ' ميجا فاضي والمتاح ' + Math.floor(free / 1048576) + ' ميجا.' };
  }
  const ps1 = path.join(helperDir, 'update.ps1');
  fs.writeFileSync(ps1, '\uFEFF' + helperScript(), 'utf8');
  const progress = progressFile(resourcesDir);
  beginProgress(resourcesDir, { from: fromVersion, to: toVersion, appPid: opts.appPid, log: logFile, helper: helperDir });
  installRecovery(resourcesDir);
  let launchedHow = '';
  let launchedPid = 0;
  try {
    const launch = typeof opts.launch === 'function' ? opts.launch : launchHelper;
    const started = launch(helperDir, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden',
      '-File', ps1,
      '-Res', resourcesDir, '-Exe', exePath, '-Staged', stagedApp, '-From', fromVersion, '-To', toVersion,
      '-Log', logFile, '-Progress', progress, '-Lock', lock.file, '-AppPid', String(Number(opts.appPid || 0)),
      '-DeadlineSec', String(SWAP_DEADLINE_S), '-ExitWaitSec', String(APP_EXIT_WAIT_S)],
      { cwd: helperDir, spawn: opts.spawn });
    if (!started || !started.ok) {
      const why = (started && started.error) || 'مش قادر أشغّل المساعد';
      try {
        writeProgress(resourcesDir, {
          step: 'prepare', label: 'المساعد ماشتغلش', at: new Date().toISOString(), step_started_at: new Date().toISOString(),
          started_at: new Date().toISOString(), from: fromVersion, to: toVersion, app_pid: Number(opts.appPid || 0),
          deadline_s: SWAP_DEADLINE_S, result: 'fail', code: 'SPAWN_FAILED', detail: String(why), log: logFile, helper: helperDir
        });
        fs.writeFileSync(statusFile(resourcesDir),
          JSON.stringify({ result: 'fail', code: 'SPAWN_FAILED', detail: String(why), at: new Date().toISOString(), from: fromVersion, to: toVersion, step: 'prepare', step_label: stepLabel('prepare'), elapsed_s: 0, log: logFile, helper: helperDir }) + '\n', 'utf8');
      } catch (e2) {}
      unlock();
      return { ok: false, code: 'SPAWN_FAILED', error: 'تشغيل المساعد فشل: ' + why };
    }
    launchedHow = started.how || '';
    launchedPid = Number(started.pid || 0);
  } catch (e) {
    unlock();
    return { ok: false, code: 'SPAWN_FAILED', error: 'تشغيل المساعد فشل: ' + e.message };
  }
  return { ok: true, helperDir: helperDir, log: logFile, progress: progress, lock: lock.file, deadline_s: SWAP_DEADLINE_S, files: again.files, hashed: again.hashed, bytes: treeBytes(stagedApp), how: launchedHow, helper_pid: launchedPid };
}

module.exports = {
  cmpVer: cmpVer,
  check: check,
  download: download,
  extract: extract,
  checkExtracted: checkExtracted,
  findAppDir: findAppDir,
  verifyTree: verifyTree,
  apply: apply,
  readStatus: readStatus,
  readStatusDetail: readStatusDetail,
  statusFile: statusFile,
  helperScript: helperScript,
  recoveryScript: recoveryScript,
  recoveryFile: recoveryFile,
  installRecovery: installRecovery,
  updateWorkDir: updateWorkDir,
  progressFile: progressFile,
  readProgress: readProgress,
  writeProgress: writeProgress,
  progressView: progressView,
  helperGone: helperGone,
  markHelperGone: markHelperGone,
  helperSpawnOptions: helperSpawnOptions,
  launchHelper: launchHelper,
  launchViaWmi: launchViaWmi,
  launchScript: launchScript,
  quoteWinArg: quoteWinArg,
  beginProgress: beginProgress,
  lockFile: lockFile,
  readLock: readLock,
  lockIsLive: lockIsLive,
  acquireLock: acquireLock,
  releaseLock: releaseLock,
  isPidAlive: isPidAlive,
  startupRecovery: startupRecovery,
  restoreScript: restoreScript,
  restorePrevious: restorePrevious,
  rollbackPlan: rollbackPlan,
  stepLabel: stepLabel,
  STEPS: STEPS,
  SWAP_DEADLINE_S: SWAP_DEADLINE_S,
  APP_EXIT_WAIT_S: APP_EXIT_WAIT_S,
  PROGRESS_STALE_MS: PROGRESS_STALE_MS,
  HELPER_BEAT_S: HELPER_BEAT_S,
  treeBytes: treeBytes,
  freeBytes: freeBytes,
  sha256File: sha256File,
  MANIFEST_NAME: MANIFEST_NAME,
  HASH_LIMIT: HASH_LIMIT,
  REPO: REPO
};
