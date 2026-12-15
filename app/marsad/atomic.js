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
/* التنازع على القفل حالة عادية مش استثناء: البرنامج والعامل بيكتبوا نفس الملف.
   فالمستني بيستنى صاحبه الحيّ (بمهل واسعة)، ومابيرميش غير لو صاحبه مات أو الملف عالق
   بجد. الرمي على أول احتكاك كان بيقتل العملية ومعاها شغلها اللي في الذاكرة. */
const DEFAULT_TIMEOUT = 120000;
const HARD_TIMEOUT = 600000;

/* قفل متداخل: نفس العملية اللي ماسكة القفل بتنادي write() وهي جوه updateJson — قبل كده
   كانت بتحاول تاخد القفل تاني، وبعد المهلة كانت بتشيل قفلها هي وتكتب في نص كتابة تانية.
   ده كان بيضيع بيانات على ويندوز بالذات (الأقفال هناك إجبارية فالتنازع بيطول). */
const held = new Set();

/* على ويندوز، الـrename والـunlink بيفشلوا بـEPERM/EACCES/EBUSY لو حد فاتح الملف في اللحظة
   دي — Defender بيفتح الملفات اللي لسه بتتكتب، وقارئ بيقرا الملف في نفس اللحظة.
   على لينكس ده مش بيحصل أصلاً. فبنعيد المحاولة عدد محدود بدل ما الكتابة تضيع. */
const RETRY_CODES = { EPERM: 1, EACCES: 1, EBUSY: 1, EMFILE: 1, ENFILE: 1 };
/* ميزانية إعادة المحاولة على ويندوز: Defender والقارئ بيمسكوا الملف اللي لسه
   بيتكتب. ٤٠ محاولة كانت حوالي ١.٢ ثانية — رقم اتقاس على لينكس اللي مافيهوش
   المشكلة دي أصلاً. ١٢٠ محاولة ≈ ٦ ثواني: أطول من أي مسك عابر، وأقصر بكتير من
   أي سقف بيشوفه المستخدم. الرقم ده بيظهر في رسالة الفشل كـattempts. */
const RENAME_TRIES = 120;
function retrySync(fn, tries) {
  const n = tries || 40;
  let last = null;
  for (let i = 0; i < n; i++) {
    try { return fn(); } catch (e) {
      last = e;
      if (!RETRY_CODES[e.code]) throw e;
      sleepSync(5 + Math.min(50, i * 2));
    }
  }
  throw last;
}

function sleepSync(ms) {
  try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch (e) { /* بيئة مش بتدعم */ }
}

/* فتح القفل: على ويندوز، `open 'x.lock' wx` بيرجع EPERM/EACCES لما Defender
   أو فاحص تاني يبقى فاتح الملف في نفس اللحظة — والقفل هو أصغر ملف وأكتر ملف
   بيتعمل ويتشال في البرنامج، فهو بالظبط اللي الفاحص بيلمسه. الفشل ده مؤقت
   بطبيعته، فبنعيد المحاولة بنفس ميزانية الـrename.

   القيد اللي ممنوع يتكسر: كل محاولة لسه `wx` — إنشاء حصري. إعادة المحاولة
   على الفتح مش على الحق، فاتنين مايقدروش يفتكروا إنهم ماسكين القفل. وEEXIST
   مابيتعادش عليها: دي معناها حد تاني ماسك القفل فعلاً، واللي فوق بيعرف يستنى.

   اللي فشل بعد الميزانية بيطلع بكوده واسم الملف وعدد المحاولات، زي الـrename. */
function openLockSync(lock) {
  let last = null;
  for (let i = 0; i < RENAME_TRIES; i++) {
    try { return fs.openSync(lock, 'wx'); }
    catch (e) {
      if (e && e.code === 'EEXIST') throw e;
      if (!RETRY_CODES[e.code]) throw e;
      last = e;
      sleepSync(5 + Math.min(50, i * 2));
    }
  }
  if (last) {
    last.attempts = RENAME_TRIES;
    if (!last.file) last.file = path.basename(String(lock));
  }
  throw last;
}

function withLock(file, fn, opts) {
  if (held.has(file)) return fn();
  const o = opts || {};
  const lock = file + '.lock';
  const timeout = o.timeout || DEFAULT_TIMEOUT;
  const t0 = Date.now();
  let isHeld = false;
  let lockOwner = '';
  fs.mkdirSync(path.dirname(file), { recursive: true });
  for (;;) {
    try {
      const fd = openLockSync(lock);
      /* القفل بيحمل هوية صاحبه، عشان محدش يشيل قفل مش بتاعه */
      try { fs.writeSync(fd, String(process.pid) + ':' + crypto.randomBytes(6).toString('hex')); } catch (e) {}
      fs.closeSync(fd);
      isHeld = true;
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
      if (stale) { try { retrySync(function () { fs.unlinkSync(lock); }); } catch (e3) {} continue; }
      const waited = Date.now() - t0;
      if (waited > timeout && waited <= HARD_TIMEOUT) {
        /* صاحبه حيّ ولسه بيكتب: نستنى. مفيش حاجة اتكسرت ولا اتسرقت. */
        let aliveNow = true;
        try {
          const raw3 = fs.readFileSync(lock, 'utf8');
          const pid3 = parseInt(String(raw3).split(':')[0], 10);
          if (isFinite(pid3) && pid3 > 0) { try { process.kill(pid3, 0); aliveNow = true; } catch (e7) { aliveNow = (e7.code === 'EPERM'); } }
        } catch (e8) { continue; }
        if (aliveNow) { sleepSync(20 + Math.floor(Math.random() * 40)); continue; }
      }
      if (waited > HARD_TIMEOUT) {
        /* قفل عالق: بنشيله بس لو صاحبه مات أو القفل قديم بجد. شيل قفل صاحبه حيّ هو نفسه
           العيب الأصلي (كتابة بتضيع) — وعلى ويندوز الأقفال إجبارية فالتنازع بيطول،
           وده اللي كان بيخلي الشغل يتسرق في السكات. */
        let owner = { alive: true, age: Date.now() };
        try {
          const st2 = fs.statSync(lock);
          owner.age = Date.now() - st2.mtimeMs;
          const raw2 = fs.readFileSync(lock, 'utf8');
          const pid2 = parseInt(String(raw2).split(':')[0], 10);
          let alive2 = false;
          if (isFinite(pid2) && pid2 > 0) {
            try { process.kill(pid2, 0); alive2 = true; } catch (e5) { alive2 = (e5.code === 'EPERM'); }
          }
          owner.alive = alive2;
        } catch (e6) { continue; } /* القفل اتشال: نعيد المحاولة */
        if (!owner.alive || owner.age > STALE_MS * 6) {
          try { retrySync(function () { fs.unlinkSync(lock); }); } catch (e4) {}
          continue;
        }
        throw new Error('القفل مش فاضي: ' + path.basename(lock) + ' محتجز من عملية شغالة (' + Math.round(owner.age / 1000) + ' ثانية) — مفيش كتابة اتعملت عشان مايضيعش شغل');
      }
      sleepSync(2 + Math.floor(Math.random() * 10));
    }
  }
  held.add(file);
  try {
    return fn();
  } finally {
    held.delete(file);
    if (isHeld) {
      /* بنشيل القفل بس لو لسه بتاعنا (محدش شاله واستولى عليه) */
      try { if (fs.readFileSync(lock, 'utf8') === lockOwner) retrySync(function () { fs.unlinkSync(lock); }); } catch (e) {}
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
    /* الـrename فوق ملف موجود: على ويندوز بيفشل لو الملف مفتوح في اللحظة دي */
    retrySync(function () { fs.renameSync(tmp, file); }, RENAME_TRIES);
  } catch (e) {
    try { retrySync(function () { fs.unlinkSync(tmp); }); } catch (e2) {}
    /* اللي فوق محتاج يعرف: فشل في أنهي ملف، بكود إيه، وبعد كام محاولة. من غير
       التلاتة دول الرسالة بتبقى «حاجة فشلت» ومحدش يعرف يصلح إيه. */
    try {
      if (e && typeof e === 'object') {
        if (!e.file) e.file = path.basename(String(file));
        if (!e.attempts) e.attempts = RENAME_TRIES;
      }
    } catch (e3) {}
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

module.exports = {
  RENAME_TRIES: RENAME_TRIES,
  openLockSync: openLockSync, retrySync: retrySync, withLock: withLock, writeJson: writeJson, readJson: readJson, readJsonBackup: readJsonBackup, updateJson: updateJson, tmpName: tmpName, STALE_MS: STALE_MS };
