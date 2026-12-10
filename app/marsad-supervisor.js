/* مرصد جوه راكزا — مشرف العملية الخلفية.
   بيشغّل worker كعملية منفصلة، بيراقب نبضته، بيقومه لو وقع، وبيوقفه بنظافة لما البرنامج يقفل.
   لو مرصد مقفولة من الإعدادات، مفيش عملية أصلًا والبرنامج شغال عادي. */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

function createSupervisor(opts) {
  const app = opts.app;
  const userDir = opts.userDir;
  const log = opts.log || function () {};
  const rolePath = path.join(userDir, 'marsad', 'role.json');
  const dataRoot = path.join(userDir, 'marsad-data', 'rakza');
  const heartbeatPath = path.join(dataRoot, 'heartbeat.json');
  const workerScript = path.join(opts.appDir, 'marsad', 'worker.js');

  let child = null;
  let state = 'stopped';
  let restarts = 0;
  let startedAt = null;
  let lastError = '';
  let stopping = false;

  function ensureRole() {
    const dir = path.dirname(rolePath);
    fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(rolePath)) {
      fs.writeFileSync(rolePath, JSON.stringify({
        name: 'rakza',
        storage: '../marsad-data/rakza',
        browserProfile: '../marsad-browser/rakza',
        library: '../marsad-data/rakza/library-rakza.json',
        collectors: ['youtube', 'web', 'books'],
        measures: ['captions', 'transcript', 'scenes', 'ocr', 'motion']
      }, null, 2));
    }
    return rolePath;
  }

  function enabled() {
    try {
      const s = JSON.parse(fs.readFileSync(path.join(userDir, 'settings.json'), 'utf8'));
      return s.marsad !== false;                    // الافتراضي: شغالة. الإعدادات تقدر تقفلها
    } catch (e) { return true; }
  }

  function heartbeat() {
    try {
      const h = JSON.parse(fs.readFileSync(heartbeatPath, 'utf8'));
      const age = Date.now() - new Date(h.ts).getTime();
      return { state: h.state, job: h.job, ageMs: age, fresh: age < 30000 };
    } catch (e) { return { state: 'none', ageMs: null, fresh: false }; }
  }

  function start() {
    if (!enabled()) { state = 'off'; log('marsad: مقفولة من الإعدادات'); return status(); }
    if (!fs.existsSync(workerScript)) { state = 'failed'; lastError = 'worker.js مش موجود'; log('marsad: ' + lastError); return status(); }
    if (child) return status();
    stopping = false;
    const role = ensureRole();
    try {
      child = spawn(process.execPath, [workerScript, role], {
        cwd: path.dirname(workerScript),
        windowsHide: true,
        env: Object.assign({}, process.env, { ELECTRON_RUN_AS_NODE: '1' })
      });
      startedAt = new Date().toISOString();
      state = 'running';
      log('marsad: worker started pid ' + child.pid);
      child.stdout.on('data', function (b) { log('marsad-out: ' + String(b).trim().slice(0, 300)); });
      child.stderr.on('data', function (b) { log('marsad-err: ' + String(b).trim().slice(0, 300)); });
      child.on('exit', function (code, sig) {
        log('marsad: worker exited code=' + code + ' sig=' + sig);
        child = null;
        if (stopping) { state = 'stopped'; return; }
        if (restarts < 3) {
          restarts++;
          state = 'restarting';
          setTimeout(function () { if (!stopping) start(); }, 5000);
        } else {
          state = 'failed';
          lastError = 'وقعت ٣ مرات ورا بعض';
        }
      });
    } catch (e) {
      state = 'failed';
      lastError = String(e && e.message || e);
      log('marsad: فشل التشغيل ' + lastError);
    }
    return status();
  }

  function stop() {
    stopping = true;
    if (!child) { state = 'stopped'; return status(); }
    try { child.kill('SIGTERM'); } catch (e) {}
    setTimeout(function () { try { if (child) child.kill('SIGKILL'); } catch (e) {} }, 3000);
    state = 'stopped';
    return status();
  }

  function status() {
    const hb = heartbeat();
    return {
      enabled: enabled(),
      state: state,
      pid: child ? child.pid : null,
      restarts: restarts,
      startedAt: startedAt,
      lastError: lastError,
      heartbeat: hb,
      dataRoot: dataRoot
    };
  }

  return { start, stop, status, heartbeat, rolePath, dataRoot };
}

module.exports = { createSupervisor };
