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
      '--print', 'after_move:filepath',
      '-o', tpl, '--', u
    ];
    if (FFMPEG) args.unshift('--ffmpeg-location', path.dirname(FFMPEG));

    const t0 = Date.now();
    execFile(ytdlp, args, { maxBuffer: 1 << 24, timeout: opts.timeoutMs || 900000 }, function (err, stdout, stderr) {
      const ms = Date.now() - t0;
      const lines = String(stdout || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
      const file = lines.length ? lines[lines.length - 1] : '';
      if (err) {
        const tail = String(stderr || err.message || '').split('\n').filter(Boolean).slice(-2).join(' ');
        return reject(new Error('التنزيل فشل: ' + (tail || 'من غير رسالة من الأداة').slice(0, 240)));
      }
      if (!file) return reject(new Error('التنزيل خلص من غير ما يقول اسم الملف — مفيش ملف نكمل بيه.'));
      let st = null;
      try { st = fs.statSync(file); } catch (e) { st = null; }
      if (!st || !st.isFile() || st.size <= 0) return reject(new Error('الأداة قالت إنها نزّلت ملف مش موجود أو فاضي: ' + file));
      resolve({ file: file, bytes: st.size, ms: ms });
    });
  });
}

module.exports = { collect: collect, available: available, missingMessage: missingMessage, whereToPut: whereToPut };
