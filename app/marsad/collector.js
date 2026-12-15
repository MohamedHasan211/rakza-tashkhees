/* مرصد — الجامع: رابط → ملف على الجهاز.
   الأداة: yt-dlp المستقل (مش باكيدج بايثون، عشان مفيش رَنتايم زيادة في الباكدج).
   اختياري بالكامل: غيابه بيوقف شغلانات الروابط بس، وأي فيديو من الجهاز بيكمل عادي.
   القاعدة: مفيش سكوت — كل فشل بيرجع رسالة عربي فيها السبب وآخر سطر من الأداة. */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const FFMPEG = process.env.MARSAD_FFMPEG || '';
const BIN_DIR = process.env.MARSAD_BIN_DIR || '';

/* مكان الأداة جوّه الباكدج: Rakza/resources/app/vendor/yt-dlp/yt-dlp(.exe)
   — نفس مكان vendor/ffmpeg و vendor/whisper. في التطوير مش موجود، فبترجع ✕ بسببها. */
function packagedPath() {
  const res = process.env.RAKZA_RESOURCES || (typeof process.resourcesPath === 'string' ? process.resourcesPath : '');
  if (!res) return '';
  const exe = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
  return path.join(res, 'app', 'vendor', 'yt-dlp', exe);
}

function candidates() {
  const list = [];
  if (process.env.MARSAD_YTDLP) list.push(process.env.MARSAD_YTDLP);
  const pk = packagedPath();
  if (pk) list.push(pk);
  if (BIN_DIR) list.push(path.join(BIN_DIR, process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp'));
  (process.env.PATH || '').split(path.delimiter).forEach(function (d) {
    if (d) list.push(path.join(d, process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp'));
  });
  return list;
}

function findYtdlp() {
  const c = candidates();
  for (let i = 0; i < c.length; i++) {
    try { if (fs.existsSync(c[i]) && fs.statSync(c[i]).size > 0) return c[i]; } catch (e) {}
  }
  return '';
}

function available() { return !!findYtdlp(); }

/* المسار اللي الأداة اتلقت بيه فعلاً. اللي بيستخدم collector لازم ياخده من هنا،
   مش يفرض إن حد تاني هيوصّله. */
function path_() { return findYtdlp(); }

function whereToPut() {
  const parts = [];
  const pk = packagedPath();
  if (pk) parts.push('جوّه البرنامج في: ' + pk);
  if (BIN_DIR) parts.push('أو في: ' + BIN_DIR);
  return parts.length ? parts.join(' ') : 'حطّه في مجلد bin بتاع مرصد';
}

function missingMessage() {
  return 'محتاج أداة تنزيل للروابط (yt-dlp). ' + whereToPut() + '. الفيديوهات من جهازك مابتتأثرش.';
}

/* ملفات الترجمة اللي نزلت جنب الفيديو. العربي أول، والتلقائي بعده، والإنجليزي آخر الحلول.
   بنرجّع النوع كمان عشان التفريغ يقول من فين جه — مش كل الطرق بنفس الجودة. */
function findSubs(videoFile) {
  const base = String(videoFile || '').replace(/\.[^.]+$/, '');
  const order = [
    { lang: 'ar', auto: false, kind: 'captions-ar' },
    { lang: 'ar-orig', auto: true, kind: 'captions-auto-ar' },
    { lang: 'ar', auto: true, kind: 'captions-auto-ar' },
    { lang: 'en', auto: false, kind: 'captions-en' },
    { lang: 'en', auto: true, kind: 'captions-auto-en' }
  ];
  for (let i = 0; i < order.length; i++) {
    const o = order[i];
    const cands = [base + '.' + o.lang + '.vtt', base + '.' + o.lang + '.srt'];
    for (let k = 0; k < cands.length; k++) {
      try {
        const st = fs.statSync(cands[k]);
        if (st.isFile() && st.size > 0) return { file: cands[k], lang: o.lang, auto: o.auto, kind: o.kind };
      } catch (e) {}
    }
  }
  return null;
}

/* رسالة السبب مش آخر سطرين: yt-dlp بيحط تحذيرات بايثون في الآخر، والسبب الحقيقي
   في سطر بيبدأ بـERROR:. بناخد سطر السبب لو موجود، وبنرجع لآخر السطور لو مفيش. */
function reasonLine(stderr, err) {
  const lines = String(stderr || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
  const hit = lines.filter(function (l) { return /^ERROR:/i.test(l); });
  if (hit.length) return hit[hit.length - 1].replace(/^ERROR:\s*/i, '');
  const tail = lines.slice(-2).join(' ');
  return tail || String((err && err.message) || 'من غير رسالة من الأداة');
}

/* opts: { destDir, timeoutMs, onLine }
   بيرجع { file, bytes, ms } — والملف لازم يكون موجود ومش فاضي، وإلا بيرمي. */
function collect(url, opts) {
  opts = opts || {};
  return new Promise(function (resolve, reject) {
    const u = String(url || '').trim();
    if (!/^https?:\/\//i.test(u)) return reject(new Error('الرابط لازم يبدأ بـ http أو https'));
    const ytdlp = findYtdlp();
    if (!ytdlp) return reject(new Error(missingMessage()));

    const destDir = opts.destDir;
    fs.mkdirSync(destDir, { recursive: true });
    const tpl = path.join(destDir, '%(title).80s-%(id)s.%(ext)s');
    const args = [
      '--no-playlist', '--no-warnings', '--no-progress', '--restrict-filenames',
      '-f', 'bv*+ba/b', '--merge-output-format', 'mp4',
      /* الكابشنز بتنزل مع الفيديو لو موجودة: عربي الأول، وبعده التلقائي، وبعده إنجليزي.
         التفريغ بموديل بيبقى آخر حل، مش أول حل. */
      '--write-subs', '--write-auto-subs',
      '--sub-langs', 'ar.*,ar,en.*,en',
      '--sub-format', 'vtt/srt/best',
      '--print', 'after_move:filepath',
      '-o', tpl, '--', u
    ];
    if (FFMPEG) args.unshift('--ffmpeg-location', path.dirname(FFMPEG));

    const t0 = Date.now();
    /* المشغّل قابل للاستبدال (زي channel.js): الاختبارات بتحقن دالة وبتشوف الأعلام
       اللي بتتبعت، بدل ما تعمل سكربت شل — سكربت شل مابيشتغلش على ويندوز. */
    const run = opts.run || function (a, cb) {
      execFile(ytdlp, a, { maxBuffer: 1 << 24, timeout: opts.timeoutMs || 900000 }, cb);
    };
    run(args, function (err, stdout, stderr) {
      const ms = Date.now() - t0;
      const lines = String(stdout || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
      const file = lines.length ? lines[lines.length - 1] : '';
      if (err) {
        return reject(new Error('التنزيل فشل: ' + reasonLine(stderr, err).slice(0, 240)));
      }
      if (!file) return reject(new Error('التنزيل خلص من غير ما يقول اسم الملف — مفيش ملف نكمل بيه.'));
      let st = null;
      try { st = fs.statSync(file); } catch (e) { st = null; }
      if (!st || !st.isFile() || st.size <= 0) return reject(new Error('الأداة قالت إنها نزّلت ملف مش موجود أو فاضي: ' + file));
      resolve({ file: file, bytes: st.size, ms: ms, subs: findSubs(file) });
    });
  });
}

module.exports = { collect: collect, available: available, path: path_, reasonLine: reasonLine, findSubs: findSubs, missingMessage: missingMessage, whereToPut: whereToPut };
