/* راكزا — الموديل المحلي (llama.cpp) — كل حاجة على الجهاز.
   التنزيل بيحصل بس لما محمد يدوس، وبيتحقق من الحجم والبصمة SHA-256 قبل ما يتقبل.
   الموديل بيشتغل على 127.0.0.1 ببورت وتوكن عشوائيين، ومفيش أي نت في المسار ده.
   لو الملف ناقص أو باظ أو المشغّل مش موجود، بيرجع للطريقة القديمة ويقول السبب في سطر واحد. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const http = require('http');
const https = require('https');
const { spawn } = require('child_process');
const { fileRole, ggufMetadata } = require('./model-advice');

function readMeta(dir) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, 'model.json'), 'utf8')); }
  catch (e) { return null; }
}
function pickModel(meta, ramGb) {
  if (!meta || !meta.models) return null;
  const list = Object.keys(meta.models).map(function (k) { return meta.models[k]; })
    .filter(function (m) { return m && m.url && m.sha256 && m.bytes > 0; });
  if (!list.length) return null;
  const fit = list.filter(function (m) { return Number(m.minRamGb || 0) <= Number(ramGb || 0); });
  const pool = fit.length ? fit : list;
  pool.sort(function (a, b) { return b.bytes - a.bytes; });
  return pool[0];
}
function sha256File(file, onProgress) {
  return new Promise(function (resolve, reject) {
    const h = crypto.createHash('sha256');
    let done = 0;
    const st = fs.createReadStream(file);
    st.on('data', function (d) { h.update(d); done += d.length; if (onProgress) onProgress(done); });
    st.on('end', function () { resolve(h.digest('hex')); });
    st.on('error', reject);
  });
}
function freeBytes(dir) {
  try { const s = fs.statfsSync ? fs.statfsSync(dir) : null; return s ? Number(s.bavail) * Number(s.bsize) : null; }
  catch (e) { return null; }
}

/* فك ضغط الزيب: على ويندوز بنجرب tar المدمج وبعده PowerShell، وعلى لينكس/ماك unzip. */
function extractZip(zipPath, destDir) {
  const { spawnSync } = require('child_process');
  const tries = [];
  if (process.platform === 'win32') {
    tries.push(['tar', ['-xf', zipPath, '-C', destDir]]);
    tries.push(['powershell', ['-NoProfile', '-NonInteractive', '-Command', 'Expand-Archive -LiteralPath \'' + zipPath + '\' -DestinationPath \'' + destDir + '\' -Force']]);
  } else {
    tries.push(['unzip', ['-o', '-q', zipPath, '-d', destDir]]);
    tries.push(['tar', ['-xf', zipPath, '-C', destDir]]);
  }
  for (let i = 0; i < tries.length; i++) {
    try {
      const r = spawnSync(tries[i][0], tries[i][1], { windowsHide: true, timeout: 120000 });
      if (r && r.status === 0) return true;
    } catch (e) {}
  }
  return false;
}

/* تنزيل بيتابع التحويلات (Hugging Face وGitHub بيحوّلوا على سيرفر تاني) بحد أقصى ٥ تحويلات. */
function fetchStream(url, onRes, hops, extraHeaders) {
  hops = hops || 0;
  if (hops > 5) return Promise.reject(new Error('too many redirects'));
  const headers = Object.assign({ 'User-Agent': 'Rakza/1.0 (+mailto:rakzaegypt@gmail.com)' }, extraHeaders || {});
  return new Promise(function (resolve, reject) {
    const req = https.get(url, { headers: headers }, function (res) {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        let next = '';
        try { next = new URL(res.headers.location, url).toString(); } catch (e) { return reject(new Error('bad redirect')); }
        return fetchStream(next, onRes, hops + 1, extraHeaders).then(resolve, reject);
      }
      if (res.statusCode !== 200 && res.statusCode !== 206) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
      onRes(res);
      resolve(res);
    });
    req.setTimeout(120000, function () { req.destroy(new Error('timeout')); });
    req.on('error', reject);
  });
}

function createLocalModel(opts) {
  opts = opts || {};
  const dir = opts.dir || __dirname;
  const dataDir = opts.dataDir || dir;
  const log = opts.log || function () {};
  const meta = readMeta(dir) || {};
  const limits = meta.limits || {};
  const DEFAULT_DIR = process.platform === 'win32' ? 'C:\\RakzaModels' : path.join(dataDir, 'models');
  function modelDir() { return String(opts.modelDir || '') || DEFAULT_DIR; }
  function fileName(m) { return (m && (m.fileName || (m.url || '').split('/').pop())) || 'model.gguf'; }
  function modelPathFor(m) { return path.join(modelDir(), fileName(m)); }
  let modelPath = modelPathFor(pickModel(meta, opts.ramGb || 0));
  const binName = 'llama-server' + (process.platform === 'win32' ? '.exe' : '');
  const binPath = path.join(dir, binName);
  function binInstalled() { return fs.existsSync(binPath) || fs.existsSync(path.join(dir, 'llama-server.exe')); }

  /* ---------- قايمة ملفات .gguf اللي في فولدر الموديل ----------
     البرنامج بيعرض اللي موجود على الجهاز بس. مفيش تنزيل، ومفيش تحويل تلقائي لموديل جديد. */
  let chosen = null;
  function setChosen(rec) { chosen = rec && rec.fileName ? rec : null; return chosen; }
  function getChosen() { return chosen; }
  function chosenPath() { return chosen && chosen.fileName ? path.join(modelDir(), chosen.fileName) : ''; }
  let roleCache = new Map();
  function roleOf(file, bytes, mtimeMs) {
    const key = `${bytes}/${mtimeMs}`;
    const old = roleCache.get(file);
    if (old && old.key === key) return old.role;
    const role = fileRole(file, ggufMetadata(file));
    if (roleCache.size > 256) roleCache = new Map();
    roleCache.set(file, { key, role });
    return role;
  }
  function listGguf() {
    let names = [];
    try { names = fs.readdirSync(modelDir()).filter(function (f) { return /\.gguf$/i.test(f); }); } catch (e) { return []; }
    const registered = {};
    Object.keys(meta.models || {}).forEach(function (k) {
      const m = meta.models[k];
      if (m && m.url) registered[fileName(m)] = { id: m.id, label: m.label, sha256: m.sha256 || '' };
    });
    return names.map(function (f) {
      const full = path.join(modelDir(), f);
      let sz = 0, mt = 0;
      try { const stt = fs.statSync(full); sz = stt.size; mt = Math.round(stt.mtimeMs); } catch (e) {}
      return { fileName: f, path: full, bytes: sz, mtimeMs: mt, ...roleOf(full, sz, mt),
        registered: registered[f] || null, chosen: !!(chosen && chosen.fileName === f) };
    }).filter(function (m) { return m.kind === 'text' || m.kind === 'vision';
    }).sort(function (a, b) { return b.bytes - a.bytes; });
  }
  async function checkChosen(rec) {
    rec = rec || chosen;
    if (!rec || !rec.fileName) return { state: 'none' };
    const full = path.join(modelDir(), rec.fileName);
    let stt = null;
    try { stt = fs.statSync(full); } catch (e) { return { state: 'absent', fileName: rec.fileName, path: full }; }
    const mt = Math.round(stt.mtimeMs);
    if (Number(rec.bytes) === stt.size && Number(rec.mtimeMs || 0) === mt) {
      return { state: 'ok', fileName: rec.fileName, bytes: stt.size, sha256: rec.sha256, how: 'same-size-and-time' };
    }
    const digest = await sha256File(full);
    if (rec.sha256 && digest === rec.sha256) {
      return { state: 'ok', fileName: rec.fileName, bytes: stt.size, sha256: digest, how: 'hash-same', mtimeMs: mt };
    }
    return { state: 'changed', fileName: rec.fileName, bytes: stt.size, was: rec.sha256 || '', now: digest, mtimeMs: mt };
  }


  const st = { enabled: false, phase: 'off', model: null, error: '', port: 0, token: '', pid: 0, progress: 0, used: 0, lastAt: null };

  function cacheFile() { return path.join(dataDir, 'model-verify.json'); }
  function readCache() { try { return JSON.parse(fs.readFileSync(cacheFile(), 'utf8')) || {}; } catch (e) { return {}; } }
  function writeCache(o) { try { fs.writeFileSync(cacheFile(), JSON.stringify(o), 'utf8'); } catch (e) {} }

  /* التحقق من الملف الموجود: الحجم على طول، والبصمة مرة واحدة وبتتخزن (٤ جيجا مش تتقرا كل مرة).
     بيرجع { state: 'ok' | 'absent' | 'size' | 'hash' | 'hashing', path, bytes, expected } */
  function verify(opts2) {
    opts2 = opts2 || {};
    const model = pickModel(meta, opts.ramGb || 0);
    if (!model) return { state: 'absent', reason: 'no-model-record' };
    const mp = modelPathFor(model);
    let sz = 0;
    try { sz = fs.statSync(mp).size; } catch (e) { return { state: 'absent', path: mp, expected: Number(model.bytes) }; }
    if (Number(model.bytes) && sz !== Number(model.bytes)) return { state: 'size', path: mp, bytes: sz, expected: Number(model.bytes) };
    let mt = 0; try { mt = Math.round(fs.statSync(mp).mtimeMs); } catch (e) {}
    const key = mp + '|' + sz + '|' + mt;
    const cache = readCache();
    if (cache[key] === model.sha256) return { state: 'ok', path: mp, bytes: sz, verified: 'cached' };
    if (!opts2.deep) return { state: 'ok', path: mp, bytes: sz, verified: 'size', needsHash: true };
    return { state: 'hashing', path: mp, bytes: sz };
  }
  /* بصمة الملف في الخلفية: لو طلعت غلط بنقفل الموديل ونرجع للطريقة القديمة. */
  async function verifyDeep() {
    const model = pickModel(meta, opts.ramGb || 0);
    if (!model) return { state: 'absent' };
    const mp = modelPathFor(model);
    let sz = 0;
    try { sz = fs.statSync(mp).size; } catch (e) { return { state: 'absent', path: mp }; }
    if (Number(model.bytes) && sz !== Number(model.bytes)) return { state: 'size', path: mp, bytes: sz, expected: Number(model.bytes) };
    let mt = 0; try { mt = Math.round(fs.statSync(mp).mtimeMs); } catch (e) {}
    const key = mp + '|' + sz + '|' + mt;
    const cache = readCache();
    if (cache[key] === model.sha256) return { state: 'ok', path: mp, verified: 'cached' };
    const digest = await sha256File(mp);
    if (digest !== model.sha256) { st.phase = 'error'; st.error = 'الملف اللي في الفولدر مش هو الملف الصح'; return { state: 'hash', path: mp, digest }; }
    cache[key] = model.sha256;
    writeCache(cache);
    return { state: 'ok', path: mp, verified: 'hash' };
  }

  function status() {
    const model = pickModel(meta, opts.ramGb || 0);
    modelPath = modelPathFor(model);
    const v = verify({});
    const have = v.bytes || 0;
    const binRecorded = !!meta.runtime && !!meta.runtime.binUrl;
    const binOk = binRecorded && binInstalled();
    const modelOk = !!model && (v.state === 'ok' || v.state === 'hashing');
    let phase = 'off';
    if (st.enabled) {
      if (!model) phase = 'no-model-record';
      else if (!binRecorded) phase = 'no-runner';
      else if (st.phase === 'downloading-runner') phase = 'downloading-runner';
      else if (st.phase === 'downloading-model') phase = 'downloading-model';
      else if (!binOk) phase = 'needs-runner';
      else if (!modelOk) phase = 'needs-download';
      else if (st.phase === 'ready') phase = 'ready';
      else if (st.phase === 'error') phase = 'error';
      else phase = 'stopped';
    }
    if (st.enabled && opts.stub) phase = 'ready';
    return {
      enabled: st.enabled, phase: phase, model: model ? { id: model.id, label: model.label, name: model.name, bytes: Number(model.bytes), sha256: model.sha256, url: model.url, source: model.source } : null,
      runner: { ok: binOk, recorded: binRecorded, installed: binInstalled(), url: (meta.runtime && meta.runtime.binUrl) || '',
        bytes: Number((meta.runtime && meta.runtime.binBytes) || 0), sha256: (meta.runtime && meta.runtime.binSha256) || '' },
      have: have, free: freeBytes(dataDir), needFree: Number(limits.needFreeBytes || 0),
      progress: st.progress, port: st.port, used: st.used, lastAt: st.lastAt, error: st.error
    };
  }

  /* قبل أي تنزيل: لازم مساحة كفاية، ومفيش تنزيل غير لما هو يدوس. */
  function plan() {
    const s = status();
    if (!s.model) return { ok: false, code: 'no-model-record', message: 'بيانات الموديل مش متسجلة في النسخة دي.' };
    if (!s.runner.recorded) return { ok: false, code: 'no-runner', message: 'مشغّل llama.cpp لسه مش متسجل في النسخة دي.' };
    const need = Number(s.model.bytes) + (s.runner.installed ? 0 : Number(s.runner.bytes || 0)) + Number(s.needFree || 0);
    if (s.free !== null && s.free < need) {
      return { ok: false, code: 'no-space', message: 'المساحة مش كفاية: محتاج ' + gb(need) + ' وفاضي ' + gb(s.free) + '.' };
    }
    return { ok: true, bytes: Number(s.model.bytes), sha256: s.model.sha256, url: s.model.url, free: s.free, need: need };
  }
  function gb(n) { return (Number(n) / 1073741824).toFixed(1) + ' جيجا'; }

  function download(onProgress) {
    const p = plan();
    if (!p.ok) return Promise.resolve(p);
    return new Promise(function (resolve) {
      const part = modelPath + '.part';
      try { fs.mkdirSync(path.dirname(modelPath), { recursive: true }); } catch (e) {}
      let file = null;
      try { file = fs.createWriteStream(part); } catch (e) { return resolve({ ok: false, code: 'io', message: String(e.message) }); }
      const h = crypto.createHash('sha256');
      let got = 0;
      st.phase = 'downloading-model';
      fetchStream(p.url, function (res) {
        res.on('data', function (d) {
          got += d.length; h.update(d);
          st.progress = p.bytes ? Math.min(99, Math.round(got / p.bytes * 100)) : 0;
          if (onProgress) onProgress({ received: got, total: p.bytes, pct: st.progress });
        });
        res.pipe(file);
        file.on('finish', function () {
          file.close(function () {
            const digest = h.digest('hex');
            if (digest !== p.sha256) {
              try { fs.unlinkSync(part); } catch (e) {}
              st.progress = 0;
              return resolve({ ok: false, code: 'sha256', message: 'البصمة مش مطابقة، اتمسح الملف.' });
            }
            try { fs.renameSync(part, modelPath); } catch (e) { return resolve({ ok: false, code: 'io', message: String(e.message) }); }
            st.progress = 100;
            st.phase = '';
            log('model downloaded and verified');
            resolve({ ok: true, bytes: got, sha256: digest });
          });
        });
      }).catch(function (e) {
        st.phase = 'error'; st.error = String(e && e.message || e);
        try { file.close(); fs.unlinkSync(part); } catch (x) {}
        resolve({ ok: false, code: 'net', message: String(e.message) });
      });
    });
  }

  /* تنزيل المشغّل (٢٤.٥ ميجا) وفك ضغطه جوه فولدر البرنامج. بيتحقق من البصمة قبل الفك. */
  function downloadRunner(onProgress) {
    const rt = meta.runtime || {};
    if (!rt.binUrl) return Promise.resolve({ ok: false, code: 'no-runner', message: 'المشغّل مش متسجل في النسخة دي.' });
    if (binInstalled()) return Promise.resolve({ ok: true, already: true });
    const zipPath = path.join(dir, 'runner.zip');
    return new Promise(function (resolve) {
      let file = null;
      try { file = fs.createWriteStream(zipPath); } catch (e) { return resolve({ ok: false, code: 'io', message: String(e.message) }); }
      const h = crypto.createHash('sha256');
      let got = 0;
      st.phase = 'downloading-runner';
      fetchStream(rt.binUrl, function (res) {
        res.on('data', function (d) { got += d.length; h.update(d); if (onProgress) onProgress({ received: got, total: Number(rt.binBytes || 0) }); });
        res.pipe(file);
        file.on('finish', function () {
          file.close(function () {
            const digest = h.digest('hex');
            if (rt.binSha256 && digest !== rt.binSha256) {
              try { fs.unlinkSync(zipPath); } catch (e) {}
              return resolve({ ok: false, code: 'sha256', message: 'بصمة المشغّل مش مطابقة، اتمسح الملف.' });
            }
            const okZip = extractZip(zipPath, dir);
            if (!okZip || !binInstalled()) {
              st.phase = 'error'; st.error = 'فك ضغط المشغّل مكملش';
              try { fs.unlinkSync(zipPath); } catch (e) {}
              return resolve({ ok: false, code: 'unzip', message: 'فك ضغط المشغّل مكملش' });
            }
            try { fs.unlinkSync(zipPath); } catch (e) {}
            st.phase = '';
            log('runner installed');
            resolve({ ok: true, bytes: got });
          });
        });
      }).catch(function (e) {
        st.phase = 'error'; st.error = String(e && e.message || e);
        try { file.close(); fs.unlinkSync(zipPath); } catch (x) {}
        resolve({ ok: false, code: 'net', message: String(e.message) });
      });
    });
  }

  function httpJson(method, p, body, token, timeoutMs) {
    return new Promise(function (resolve, reject) {
      const data = body ? Buffer.from(JSON.stringify(body)) : null;
      const req = http.request({ host: '127.0.0.1', port: st.port, path: p, method: method,
        headers: Object.assign({ 'Authorization': 'Bearer ' + token }, data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}) },
        function (res) {
          let b = '';
          res.on('data', function (d) { b += d; });
          res.on('end', function () { resolve({ status: res.statusCode, body: b }); });
        });
      req.setTimeout(timeoutMs || 30000, function () { req.destroy(new Error('timeout')); });
      req.on('error', reject);
      if (data) req.write(data);
      req.end();
    });
  }

  async function start(opts3) {
    const wantPath = (opts3 && opts3.modelPath) || chosenPath() || modelPath;
    try {
      const f = fs.statSync(wantPath);
      if (roleOf(wantPath, f.size, Math.round(f.mtimeMs)).kind !== 'text') return { ok: false, code: 'not-text', message: 'الملف ده مش موديل تشخيص قابل للتشغيل.' };
    } catch (_) {}
    if (st.phase === 'ready' && modelPath === wantPath) return { ok: true, port: st.port };
    if (st.phase === 'ready') stop();
    if (opts3 && opts3.modelPath) {
      if (!binInstalled()) return { ok: false, code: 'needs-runner', message: 'مشغّل llama.cpp مش متسطّب على الجهاز.' };
      if (!fs.existsSync(wantPath)) return { ok: false, code: 'missing', message: 'ملف الموديل مش موجود على الجهاز.' };
      modelPath = wantPath;
      return spawnServer(wantPath);
    }
    const s = status();
    if (s.phase === 'no-model-record') return { ok: false, code: 'no-model-record', message: 'بيانات الموديل مش متسجلة.' };
    if (s.phase === 'no-runner') return { ok: false, code: 'no-runner', message: 'مشغّل llama.cpp مش متسجل.' };
    if (s.phase === 'needs-runner') return { ok: false, code: 'needs-runner', message: 'مشغّل llama.cpp لسه ما اتنزلش على الجهاز.' };
    const v = await verifyDeep();
    if (v.state === 'absent') return { ok: false, code: 'missing', message: 'ملف الموديل مش موجود على الجهاز.' };
    if (v.state === 'size') return { ok: false, code: 'size', message: 'حجم الملف مختلف عن الملف الأصلي، فمش هحمّله. البرنامج شغال بالطريقة العادية.' };
    if (v.state === 'hash') return { ok: false, code: 'hash', message: 'الملف اللي في الفولدر مش هو الملف الصح، فمش هحمّله. البرنامج شغال بالطريقة العادية.' };
    modelPath = v.path;
    return spawnServer(v.path);
  }

  let childExit = Promise.resolve();
  async function spawnServer(pathToUse) {
    st.port = 20000 + Math.floor(Math.random() * 20000);
    st.token = crypto.randomBytes(24).toString('hex');
    const threads = Math.max(2, Math.min(8, (opts.cpuCount || 4) - 1));
    const args = ['-m', pathToUse, '--host', '127.0.0.1', '--port', String(st.port), '--api-key', st.token,
      '-c', '2048', '-t', String(threads), '--no-webui'];
    try {
      const child = spawn(binPath, args, { cwd: opts.runnerCwd || dir, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
      st.pid = child.pid;
      childExit = new Promise(function (resolve) { child.once('close', resolve); });
      if (opts.runnerCwd) child.on('error', function () { st.phase = 'error'; st.pid = 0; });
      child.stdout.on('data', function (d) { log('llm: ' + String(d).trim().slice(0, 200)); });
      child.stderr.on('data', function (d) { log('llm: ' + String(d).trim().slice(0, 200)); });
      child.on('exit', function (code) { st.phase = 'stopped'; st.pid = 0; log('llm exit ' + code); });
    } catch (e) {
      st.phase = 'error'; st.error = String(e.message);
      return { ok: false, code: 'spawn', message: st.error };
    }
    for (let i = 0; i < 60; i++) {
      await new Promise(function (r) { setTimeout(r, 1000); });
      if (opts.runnerCwd && !st.pid) { await childExit; return { ok: false, code: 'spawn', message: 'مشغّل النموذج وقف قبل ما يجهز.' }; }
      try {
        const h = await httpJson('GET', '/health', null, st.token, 4000);
        if (h.status === 200) { st.phase = 'ready'; st.error = ''; return { ok: true, port: st.port }; }
      } catch (e) {}
    }
    stop();
    st.phase = 'error'; st.error = 'الموديل مقالش جاهز في الوقت';
    return { ok: false, code: 'health', message: st.error };
  }

  function stop() {
    if (st.pid) { try { process.kill(st.pid); } catch (e) {} }
    st.pid = 0; st.phase = 'stopped'; st.port = 0; st.token = '';
  }

  async function stopAndWait() {
    const exit = childExit;
    stop();
    await exit;
  }

  /* سؤال واحد للموديل. بيرجع نص أو بيرمي. مفيش أي نت: 127.0.0.1 بس. */
  async function complete(prompt, o) {
    o = o || {};
    if (opts.stub) return { text: String(opts.stub(prompt) || '') };
    if (o.modelPath) { const r0 = await start({ modelPath: o.modelPath }); if (!r0.ok) throw new Error(r0.message || r0.code); }
    else if (st.phase !== 'ready' || (chosenPath() && modelPath !== chosenPath())) { const r = await start(); if (!r.ok) throw new Error(r.message || r.code); }
    const body = {
      model: 'local', temperature: 0, top_p: 1, stream: false,
      max_tokens: Number(o.maxTokens || limits.maxTokens || 220),
      messages: [{ role: 'system', content: o.system || 'انت بتساعد في تصنيف ورقة علمية. رد بالعربي المصري بس، وماتضيفش معلومة مش في النص.' }, { role: 'user', content: prompt }]
    };
    const r = await httpJson('POST', '/v1/chat/completions', body, st.token, Number(o.timeoutMs || limits.timeoutMs || 90000));
    if (r.status !== 200) throw new Error('HTTP ' + r.status);
    const d = JSON.parse(r.body);
    st.used++; st.lastAt = new Date().toISOString();
    const msg = ((d.choices || [])[0] || {}).message || {};
    const result = { text: String((msg && msg.content) || ((d.choices || [])[0] || {}).text || '') };
    if (o.telemetry) {
      const choice = (d.choices || [])[0] || {};
      const usage = d.usage || {}, timings = d.timings || {};
      result.metrics = { finishReason: choice.finish_reason || null,
        promptTokens: usage.prompt_tokens ?? timings.prompt_n ?? null,
        outputTokens: usage.completion_tokens ?? timings.predicted_n ?? null,
        tokensPerSecond: timings.predicted_per_second ?? null };
    }
    return result;
  }

  /* مقارنة: نفس النص ونفس الطلب على موديلين، واحد ورا التاني (مش مع بعض، عشان الرام).
     كل واحد بوقته بالثانية. الاختيار بيفضل بإيده — مفيش تبديل تلقائي. */
  async function compare(prompt, files, o) {
    o = o || {};
    const list = (files || []).filter(Boolean).slice(0, 2);
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      const full = path.join(modelDir(), f);
      const t0 = Date.now();
      let row = { fileName: f, bytes: 0, ms: 0, text: '', error: '' };
      try { row.bytes = fs.statSync(full).size; } catch (e) { row.error = 'الملف مش موجود'; row.ms = 0; out.push(row); continue; }
      try {
        stop();
        const r = await start({ modelPath: full });
        if (!r.ok) { row.error = r.message || r.code; }
        else {
          const res = await complete(prompt, Object.assign({}, o, { modelPath: full }));
          row.text = String(res && res.text || '');
        }
      } catch (e) {
        row.error = String(e && e.message || e);
      }
      row.ms = Date.now() - t0;
      stop();
      out.push(row);
    }
    return { ok: out.some(function (r) { return !r.error; }), rows: out };
  }

  return {
    status: status, plan: plan, download: download, start: start, stop: stop, stopAndWait: stopAndWait, complete: complete,
    listGguf: listGguf, setChosen: setChosen, getChosen: getChosen, checkChosen: checkChosen, compare: compare,
    verify: verify, verifyDeep: verifyDeep, modelDir: modelDir, modelPath: function () { return modelPath; }, downloadRunner: downloadRunner,
    setEnabled: function (v) { st.enabled = !!v; if (!st.enabled) stop(); return status(); },
    paths: function () { return { modelPath: modelPath, binPath: binPath, dir: dir }; }
  };
}

module.exports = { createLocalModel: createLocalModel, pickModel: pickModel, sha256File: sha256File, freeBytes: freeBytes, fetchStream: fetchStream, extractZip: extractZip };
