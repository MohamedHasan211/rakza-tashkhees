/* مرصد — وصف إطار واحد بموديل رؤية. **مش قياس، ومفيش حاجة بعده بتقراه.**
   اتعمل بعد قياس: الموديل بيوصف ٦ من ١٠ إطارات صح، واتنين بيثبتوا غلط بثقة (سلحفاة ببدلة).
   عشان كده: زر يدوي على إطار واحد يختاره محمد، والنتيجة مكتوب عليها إنها وصف + اسم الموديل + الوقت.
   الموديل نفسه **مش** في التنزيل الأساسي: بيتنزّل أول استخدام زي موديل التفريغ. */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const PROMPT = 'Describe what you see in this image in one short sentence. No guessing.';

function cliCandidates(env) {
  const exe = process.platform === 'win32' ? 'llama-mtmd-cli.exe' : 'llama-mtmd-cli';
  const out = [];
  if (env.MARSAD_MTMD_CLI) out.push(env.MARSAD_MTMD_CLI);
  if (env.MARSAD_BIN_DIR) out.push(path.join(env.MARSAD_BIN_DIR, exe));
  (String(env.PATH || '').split(path.delimiter).filter(Boolean)).forEach(function (d) { out.push(path.join(d, exe)); });
  return out;
}

function findCli(env) {
  const c = cliCandidates(env || process.env);
  for (let i = 0; i < c.length; i++) {
    try { if (fs.statSync(c[i]).isFile() && fs.statSync(c[i]).size > 0) return c[i]; } catch (e) {}
  }
  return '';
}

/* مسارات الموديل: ملف الوزن + ملف mmproj (اللي بيشوف الصورة) */
function modelPaths(env, modelsDir) {
  env = env || process.env;
  const dirs = [env.MARSAD_VISION_DIR || '', modelsDir || '', path.join(env.USERPROFILE || env.HOME || '', '.config', 'Rakza', 'models')].filter(Boolean);
  const pick = function (re) {
    for (let i = 0; i < dirs.length; i++) {
      let names = [];
      try { names = fs.readdirSync(dirs[i]); } catch (e) { names = []; }
      const hit = names.filter(function (n) { return re.test(n); }).map(function (n) { return path.join(dirs[i], n); })
        .filter(function (p) { try { return fs.statSync(p).size > 0; } catch (e) { return false; } })[0];
      if (hit) return hit;
    }
    return '';
  };
  return {
    model: env.MARSAD_VISION_MODEL || pick(/^MiniCPM.*\.gguf$/i),
    mmproj: env.MARSAD_VISION_MMPROJ || pick(/^mmproj.*\.gguf$/i)
  };
}

function missingReason(env, modelsDir) {
  const cli = findCli(env);
  const m = modelPaths(env, modelsDir);
  if (!cli) return 'محرك الرؤية (llama-mtmd-cli) مش موجود في النسخة دي.';
  if (!m.model || !m.mmproj) return 'موديل وصف الإطار مش متنزّل. نزّله من إعدادات البرنامج الأول.';
  return '';
}

/* بيرجع { ok, text, ms, model } — والملف لازم يكون صورة موجودة جوه مجلد إطارات الشغلانة */
function describeOne(imagePath, opts) {
  opts = opts || {};
  const env = opts.env || process.env;
  return new Promise(function (resolve, reject) {
    const why = missingReason(env, opts.modelsDir);
    if (why) return reject(new Error(why));
    if (!imagePath || !fs.existsSync(imagePath)) return reject(new Error('الإطار مش موجود على الجهاز.'));
    const cli = findCli(env);
    const m = modelPaths(env, opts.modelsDir);
    const t0 = Date.now();
    execFile(cli, ['-m', m.model, '--mmproj', m.mmproj, '--image', imagePath, '-p', PROMPT, '-n', '48', '--temp', '0'],
      { maxBuffer: 1 << 24, timeout: (opts.timeoutMs || 900000) }, function (err, stdout, stderr) {
        const ms = Date.now() - t0;
        const raw = String(stdout || '');
        /* ناخد آخر سطر مفيد: llama.cpp بيطبع سطور تحميل قبله */
        const lines = raw.split(/\r?\n/).map(function (s) { return s.trim(); })
          .filter(function (s) { return s && !/^(llama|load|clip|mtmd|warning|system_info|ggml)/i.test(s); });
        const text = (lines.length ? lines[lines.length - 1] : '').replace(/\s+/g, ' ').trim();
        if (err && !text) return reject(new Error('الموديل مارجّعش وصف: ' + String((stderr || err.message || '')).slice(0, 160)));
        if (!text) return reject(new Error('الموديل مارجّعش وصف.'));
        resolve({ ok: true, text: text, ms: ms, model: path.basename(m.model), isDescription: true });
      });
  });
}

module.exports = { describeOne: describeOne, missingReason: missingReason, findCli: findCli, modelPaths: modelPaths, PROMPT: PROMPT };
