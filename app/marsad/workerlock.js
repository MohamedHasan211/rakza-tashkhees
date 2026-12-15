/* مرصد — قفل العامل: عامل واحد بس على نفس مجلد البيانات.

   السبب: العامل بقى عملية مستقلة عن نافذة البرنامج. أول ما يحصل ده، بقى ممكن
   يتشغّل مرتين بسهولة: البرنامج بيفتحه عند الدخول، ومحمد بيدوس «شغّل»، ونسخة
   قديمة لسه عايشة. عاملين على طابور واحد = شغل بيتكتب فوق بعضه وبيضيع — ده
   اللي حصل فعلاً في التنازع على الملفات قبل كده.

   القاعدة زي قفل الكتابة في atomic.js بالظبط: قفل صاحبه حي مايتكسرش أبداً،
   وقفل صاحبه مات بيتشال ويتاخد مكانه. والملف بيتعمل بإنشاء حصري (wx) عشان
   عمليتين مايقدروش ياخدوا نفس القفل في نفس اللحظة. */
'use strict';
const fs = require('fs');
const path = require('path');

function lockPath(root) {
  return path.join(String(root || ''), 'worker.lock');
}

function alive(pid) {
  const n = Number(pid || 0);
  if (!n || n <= 0) return false;
  try { process.kill(n, 0); return true; }
  catch (e) { return !!(e && e.code === 'EPERM'); }
}

/* شكل الملف: pid:startedAtMs:role */
function readLock(root) {
  try {
    const raw = fs.readFileSync(lockPath(root), 'utf8').trim();
    const parts = raw.split(':');
    const pid = parseInt(parts[0], 10);
    const startedAt = parseInt(parts[1], 10);
    return {
      raw: raw,
      pid: isFinite(pid) ? pid : 0,
      startedAt: isFinite(startedAt) ? startedAt : 0,
      role: parts.slice(2).join(':')
    };
  } catch (e) { return null; }
}

function take(root, opts) {
  const o = opts || {};
  const file = lockPath(root);
  const me = Number(o.pid || process.pid);
  try { fs.mkdirSync(String(root), { recursive: true }); } catch (e) {}
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const fd = fs.openSync(file, 'wx');
      try { fs.writeSync(fd, me + ':' + Date.now() + ':' + String(o.role || '')); } finally { fs.closeSync(fd); }
      return { ok: true, file: file, pid: me };
    } catch (e) {
      if (!e || e.code !== 'EEXIST') return { ok: false, code: (e && e.code) || 'LOCK_FAILED', error: String((e && e.message) || e) };
      const held = readLock(root);
      /* صاحبه حي: ممنوع يتكسر. ده الفرق بين عامل واحد وعاملين على نفس الطابور. */
      if (held && alive(held.pid)) return { ok: false, code: 'ALREADY_RUNNING', holder: held, file: file };
      /* صاحبه مات: بيتشال ويتاخد مكانه */
      try { fs.unlinkSync(file); } catch (e2) {}
    }
  }
  return { ok: false, code: 'LOCK_FAILED', error: 'مش قادر آخد قفل العامل' };
}

/* بيتشال بس لو هو بتاعنا — عامل تاني ماسك القفل ممنوع يتشال بإيد غلط */
function release(root, pid) {
  const held = readLock(root);
  if (!held) return false;
  const me = Number(pid || process.pid);
  if (held.pid && held.pid !== me) return false;
  try { fs.unlinkSync(lockPath(root)); return true; } catch (e) { return false; }
}

/* هل فيه عامل حي؟ ده اللي البرنامج بيسأله قبل ما يشغّل واحد جديد. */
function running(root) {
  const held = readLock(root);
  if (!held || !alive(held.pid)) return { running: false, holder: held };
  return { running: true, holder: held };
}

module.exports = {
  lockPath: lockPath,
  alive: alive,
  readLock: readLock,
  take: take,
  release: release,
  running: running
};
