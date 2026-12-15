/* مرصد — كتابة آمنة على الملفات: قفل حقيقي + اسم مؤقت فريد.
   المشكلة اللي بتحلها: البرنامج والعامل بيكتبوا نفس الملفات (queue.json، books.json، channels.json،
   discovery.json). الاسم المؤقت الواحد p+'.tmp' معناه إن اتنين بيكتبوا نفس الملف في نفس اللحظة،
   واحد بيرنّم فوق التاني والملف بيضيع أو الـrename بيرمي ENOENT.
   القاعدة: قفل بالإنشاء الحصري (wx) حوالين كل قراءة-وتعديل-كتابة، والاسم المؤقت فيه PID ورقم متسلسل وعشوائي. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

let counter = 0;
const STALE_MS = 10000;          // قفل أقدم من ١٠ ثواني = صاحبه مات
const DEFAULT_TIMEOUT = 8000;

function sleepSync(ms) {
  try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch (e) { /* بيئة مش بتدعم */ }
}

function withLock(file, fn, opts) {
  const o = opts || {};
  const lock = file + '.lock';
  const timeout = o.timeout || DEFAULT_TIMEOUT;
  const t0 = Date.now();
  let held = false;
  let lockOwner = '';
  fs.mkdirSync(path.dirname(file), { recursive: true });
  for (;;) {
    try {
      const fd = fs.openSync(lock, 'wx');
      /* القفل بيحمل هوية صاحبه، عشان محدش يشيل قفل مش بتاعه */
      try { fs.writeSync(fd, String(process.pid) + ':' + crypto.randomBytes(6).toString('hex')); } catch (e) {}
      fs.closeSync(fd);
      held = true;
      lockOwner = fs.readFileSync(lock, 'utf8');
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      /* قفل قديم = نتأكد إن صاحبه مات فعلاً (PID مش شغال)، مش نمسحه بالساعة بس.
         مسح قفل صاحبه حي هو نفس العيب الأصلي: كتابة بتضيع. */
      let stale = false;
      try {
        const st = fs.statSync(lock);
        const raw = fs.readFileSync(lock, 'utf8');
        const pid = parseInt(String(raw).split(':')[0], 10);
        let alive = false;
        if (isFinite(pid) && pid > 0) {
          try { process.kill(pid, 0); alive = true; } catch (e) { alive = (e.code === 'EPERM'); }
        }
        stale = (Date.now() - st.mtimeMs > STALE_MS) && !alive;
      } catch (e2) { stale = false; }       // القفل اتشال بين اللحظتين: نعيد المحاولة
      if (stale) { try { fs.unlinkSync(lock); } catch (e3) {} continue; }
      if (Date.now() - t0 > timeout) {
        /* ما نضيّعش كتابة عشان قفل عالق: بنشيله ونكمّل — أفضل من شغلانة تختفي في السكات */
        try { fs.unlinkSync(lock); } catch (e4) {}
        continue;
      }
      sleepSync(2 + Math.floor(Math.random() * 10));
    }
  }
  try {
    return fn();
  } finally {
    if (held) {
      /* بنشيل القفل بس لو لسه بتاعنا (محدش شاله واستولى عليه) */
      try { if (fs.readFileSync(lock, 'utf8') === lockOwner) fs.unlinkSync(lock); } catch (e) {}
    }
  }
}

function tmpName(file) {
  counter++;
  return file + '.' + process.pid + '.' + counter + '.' + crypto.randomBytes(4).toString('hex') + '.tmp';
}

function writeJsonLocked(file, obj) {
  const tmp = tmpName(file);
  try {
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
    fs.renameSync(tmp, file);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch (e2) {}
    throw e;
  }
  return true;
}

/* كتابة كاملة داخل قفل */
function writeJson(file, obj) {
  return withLock(file, function () { return writeJsonLocked(file, obj); });
}

/* قراءة آمنة: ملف بايظ بيتحفظ بنسخة .corrupt-<time> قبل أي كتابة جديدة —
   سجل الأدلة بتاع البوابة مايتشالش في السكات لو الملف اتقطع. */
function readJsonBackup(file, dflt) {
  let raw = '';
  try { raw = fs.readFileSync(file, 'utf8'); } catch (e) { return { doc: dflt, corrupt: false }; }
  try { return { doc: JSON.parse(raw), corrupt: false }; }
  catch (e) {
    let backup = '';
    try {
      backup = file + '.corrupt-' + Date.now();
      fs.writeFileSync(backup, raw);
    } catch (e2) { backup = ''; }
    return { doc: dflt, corrupt: true, backup: backup, bytes: raw.length };
  }
}

function readJson(file, dflt) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return dflt; }
}

/* قراءة → تعديل → كتابة، كلها جوه قفل واحد. ده اللي بيمنع إن تعديل يمسح إضافة حصلت في نفس اللحظة. */
function updateJson(file, dflt, mutate) {
  return withLock(file, function () {
    let doc;
    try { doc = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { doc = dflt; }
    const out = mutate(doc);
    writeJsonLocked(file, doc);
    return out === undefined ? doc : out;
  });
}

module.exports = { withLock: withLock, writeJson: writeJson, readJson: readJson, readJsonBackup: readJsonBackup, updateJson: updateJson, tmpName: tmpName, STALE_MS: STALE_MS };
