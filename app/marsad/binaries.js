/* مرصد — مكان الأدوات الخارجية مرة واحدة.
   ffmpeg/ffprobe: تقطيع الصوت والمشاهد والحركة. whisper: التفريغ. tesseract: النص على الشاشة.
   القاعدة: مفيش سكوت. كل أداة ناقصة بترجع سبب عربي + الأماكن اللي دوّرنا فيها + فين يحطها. */
'use strict';
const fs = require('fs');
const path = require('path');

function exe(name) {
  return process.platform === 'win32' ? name + '.exe' : name;
}

function onPath(name, env) {
  const dirs = String((env && env.PATH) || process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (let i = 0; i < dirs.length; i++) {
    const p = path.join(dirs[i], exe(name));
    try { if (fs.statSync(p).isFile()) return p; } catch (e) {}
  }
  return null;
}

/* كل الأماكن اللي بنشوف فيها: المتغيّر، جوه الباكدج، مجلد المستخدم، وبعدها PATH */
function candidates(name, opts) {
  const out = [];
  if (opts.env && opts.env[name.toUpperCase()]) out.push(opts.env[name.toUpperCase()]);
  (opts.dirs || []).forEach(function (d) { if (d) out.push(path.join(d, exe(name))); });
  return out;
}

function find(name, opts) {
  const tried = candidates(name, opts);
  for (let i = 0; i < tried.length; i++) {
    try { if (fs.statSync(tried[i]).isFile()) return { path: tried[i], tried: tried }; } catch (e) {}
  }
  const p = onPath(name, opts.env);
  if (p) return { path: p, tried: tried.concat(['PATH']) };
  return { path: null, tried: tried };
}

/* opts: { appDir, userDir, env, whisperModel } */
/* ترتيب الموديلات: الأكبر الأول. الأسماء زي ggml-medium.bin و ggml-large-v3.bin */
function modelRank(p) {
  const n = String(p).toLowerCase();
  if (/large-v3|large-v2|large/.test(n)) return 5;
  if (/medium/.test(n)) return 4;
  if (/small/.test(n)) return 3;
  if (/base/.test(n)) return 2;
  if (/tiny/.test(n)) return 1;
  return 0;
}
function sizeOf(p) { try { return fs.statSync(p).size; } catch (e) { return 0; } }

function resolve(opts) {
  opts = opts || {};
  const appDir = opts.appDir || process.cwd();
  const userDir = opts.userDir || '';
  const env = opts.env || process.env;
  const dirs = [
    path.join(appDir, 'vendor', 'ffmpeg'),
    path.join(appDir, 'vendor', 'marsad'),
    path.join(appDir, 'vendor', 'tesseract'),
    path.join(appDir, 'vendor', 'yt-dlp'),
    /* poppler: pdftotext للكتب. كان ناقص من القايمة دي، والملف بيتشحن جوّه البرنامج —
       فالبانل كان بيحط ✕ على أداة موجودة، والأسوأ: الملف ماكانش بيتقال للعامل
       (MARSAD_PDFTOTEXT)، فقراءة كتب PDF كانت بتفشل في العامل رغم إن الأداة موجودة. */
    path.join(appDir, 'vendor', 'poppler'),
    path.join(appDir, 'marsad', 'vendor'),
    userDir ? path.join(userDir, 'marsad', 'bin') : ''
  ];

  const ffmpeg = find('ffmpeg', { env: { FFMPEG: env.MARSAD_FFMPEG, PATH: env.PATH }, dirs: dirs });
  const ffprobe = find('ffprobe', { env: { FFPROBE: env.MARSAD_FFPROBE, PATH: env.PATH }, dirs: dirs });
  const tesseract = find('tesseract', { env: { TESSERACT: env.MARSAD_TESSERACT, PATH: env.PATH }, dirs: dirs });
  /* pdftotext من poppler: قراءة الكتب. مابيوقفش الفيديو لو مش موجود — بيوقف الكتب بس. */
  const pdftotext = find('pdftotext', { env: { PDFTOTEXT: env.MARSAD_PDFTOTEXT, PATH: env.PATH }, dirs: dirs });

  /* whisper: متغيّر، أو الملف اللي الباكدج بيشيله أصلاً */
  const wExe = exe('whisper-cli');
  const wCands = [];
  if (env.RAKZA_WHISPER_BIN) wCands.push(env.RAKZA_WHISPER_BIN);
  if (env.MARSAD_WHISPER_BIN) wCands.push(env.MARSAD_WHISPER_BIN);
  wCands.push(path.join(appDir, 'vendor', 'whisper', wExe), path.join(appDir, 'vendor', 'whisper', 'main' + (process.platform === 'win32' ? '.exe' : '')));
  let whisper = null;
  for (let i = 0; i < wCands.length; i++) { try { if (fs.statSync(wCands[i]).isFile()) { whisper = wCands[i]; break; } } catch (e) {} }
  if (!whisper) whisper = onPath('whisper-cli', env);

  /* الموديل: اللي البرنامج بيستخدمه للفويس نوت، وإلا أي ggml-*.bin في نفس مجلد الموديلات.
     مرصد مابيطلبش تنزيل تاني لنفس الموديل. */
  let model = opts.whisperModel && fs.existsSync(opts.whisperModel) ? opts.whisperModel : null;
  const modelDirs = [opts.whisperModel ? path.dirname(opts.whisperModel) : '', opts.modelsDir || '', env.RAKZA_MODELS_DIR || ''];
  for (let i = 0; !model && i < modelDirs.length; i++) {
    if (!modelDirs[i]) continue;
    let names = [];
    try { names = fs.readdirSync(modelDirs[i]); } catch (e) { names = []; }
    /* الأكبر هو الأحسن للعربي: بنختار بالموديل مش بالترتيب الأبجدي،
       وبعدين بالحجم لو فيه أكتر من واحد من نفس الفئة. */
    const pick = names.filter(function (n) { return /^ggml-.*\.bin$/.test(n); })
      .map(function (n) { return path.join(modelDirs[i], n); })
      .filter(function (p) { try { return fs.statSync(p).isFile() && fs.statSync(p).size > 0; } catch (e) { return false; } })
      .sort(function (a, b) { return modelRank(b) - modelRank(a) || sizeOf(b) - sizeOf(a); })[0];
    if (pick) model = pick;
  }

  const missing = [];
  const where = 'حطّه في: ' + (userDir ? path.join(userDir, 'marsad', 'bin') : 'مجلد bin بتاع مرصد');
  if (!ffmpeg.path) missing.push({ tool: 'ffmpeg', why: 'مفيش ffmpeg — من غيره مفيش صوت ولا مشاهد ولا حركة.', tried: ffmpeg.tried, fix: where });
  if (!ffprobe.path) missing.push({ tool: 'ffprobe', why: 'مفيش ffprobe — من غيره مفيش قياس للملف (المدة والأبعاد).', tried: ffprobe.tried, fix: where });
  if (!tesseract.path) missing.push({ tool: 'tesseract', why: 'مفيش tesseract — من غيره مفيش قراءة النص اللي على الشاشة.', tried: tesseract.tried, fix: 'لازم يتشحن جوّه البرنامج في vendor/tesseract (المحرك + tessdata)' });
  if (!whisper) missing.push({ tool: 'whisper', why: 'مفيش محرك تفريغ — من غيره مفيش كلام مكتوب من الصوت.', tried: wCands, fix: where });
  if (!model) missing.push({ tool: 'whisper-model', why: 'موديل التفريغ مش متنزّل — نزّله من إعدادات البرنامج الأول.', tried: [opts.whisperModel || ''], fix: 'إعدادات البرنامج → موديل التحويل → نزّل' });

  /* yt-dlp اختياري: بيفتح الروابط بس. غيابه مايمنعش أي شغلانة ملف،
     وبيتقال لوحده عشان الشغلانة من رابط تفشل برسالة تسمّيه. */
  const ytdlp = find('yt-dlp', { dirs: dirs, env: { YT_DLP: env.MARSAD_YTDLP, PATH: env.PATH } });
  const optionalMissing = [];
  if (!ytdlp.path) {
    optionalMissing.push({
      tool: 'yt-dlp',
      optional: true,
      why: 'مفيش أداة تنزيل للروابط. الفيديوهات من جهازك بتشتغل عادي؛ الروابط بس هي اللي بتقف.',
      fix: 'yt-dlp لازم يتشحن جوّه البرنامج في vendor/yt-dlp. ' + where,
      tried: ytdlp.tried
    });
  }
  /* بيانات اللغة اللي بتتشحن جنب المحرك: vendor/tesseract/tessdata */
  let tesseractData = '';
  if (tesseract.path) {
    const cand = path.join(path.dirname(tesseract.path), 'tessdata');
    try { if (fs.statSync(cand).isDirectory()) tesseractData = cand; } catch (e) {}
  }
  /* pdftotext اختياري للفيديو: غيابه بيوقف كتب PDF بس، ومابيتحطش قبل yt-dlp عشان ترتيب الرسائل يفضل زي ما هو */
  if (!pdftotext.path) optionalMissing.push({ tool: 'pdftotext', optional: true, why: 'مفيش pdftotext (poppler) — من غيره مفيش قراءة كتب PDF. الكتب بصيغة EPUB مابتتأثرش.', tried: pdftotext.tried, fix: 'لازم يتشحن جوّه البرنامج في vendor/poppler' });

  return {
    ffmpeg: ffmpeg.path, ffprobe: ffprobe.path, tesseract: tesseract.path, tesseractData: tesseractData,
    pdftotext: pdftotext.path,
    whisper: whisper, whisperModel: model,
    ytdlp: ytdlp.path,
    missing: missing,
    optionalMissing: optionalMissing,
    /* التفريغ ممكن بالكابشن لو الملف معاه srt/vtt، فغياب whisper مش بيمنع الشغل كله */
    canRun: !!(ffmpeg.path && ffprobe.path)
  };
}

/* اللي بيتحط في بيئة العامل */
function envFor(bins) {
  const env = {};
  if (bins.ffmpeg) env.MARSAD_FFMPEG = bins.ffmpeg;
  if (bins.pdftotext) env.MARSAD_PDFTOTEXT = bins.pdftotext;
  if (bins.ffprobe) env.MARSAD_FFPROBE = bins.ffprobe;
  if (bins.tesseract) env.MARSAD_TESSERACT = bins.tesseract;
  if (bins.tesseractData) env.TESSDATA_PREFIX = bins.tesseractData;
  if (bins.whisper) env.MARSAD_WHISPER_BIN = bins.whisper;
  if (bins.whisperModel) env.MARSAD_WHISPER_MODEL = bins.whisperModel;
  if (bins.ytdlp) env.MARSAD_YTDLP = bins.ytdlp;
  return env;
}

module.exports = { resolve: resolve, envFor: envFor, find: find, onPath: onPath };
